import AsyncStorage from "@react-native-async-storage/async-storage";
import { Land } from "@/types";

const CACHE_KEY = "agrosi.landEnvironment.v2";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const LOOKBACK_DAYS = 120;
const LOG_PREFIX = "[land-env]";

type SourceStatus = "ok" | "error" | "skipped";

interface NasaPowerDailyResponse {
  properties?: {
    parameter?: Record<string, Record<string, number | null | undefined>>;
  };
}

interface OpenMeteoArchiveResponse {
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_sum?: number[];
  };
}

interface SoilGridsResponse {
  properties?: {
    layers?: {
      name: string;
      depths?: {
        values?: {
          mean?: number | null;
        };
      }[];
    }[];
  };
}

export interface LandEnvironmentProfile {
  landId: string;
  latitude: number;
  longitude: number;
  fetchedAt: number;
  range: {
    startDate: string;
    endDate: string;
    days: number;
  };
  weather?: {
    avgTempC?: number;
    minTempC?: number;
    maxTempC?: number;
    precipitationMm?: number;
    rainyDays?: number;
    avgHumidity?: number;
    avgSolarRadiation?: number;
    avgWindSpeed?: number;
  };
  soil?: {
    ph?: number;
    clayPercent?: number;
    sandPercent?: number;
    siltPercent?: number;
    organicCarbon?: number;
    bulkDensity?: number;
  };
  derived: {
    heatIndex?: number;
    moistureIndex?: number;
    humidityIndex?: number;
    soilSuitability?: number;
    confidence: number;
  };
  sources: {
    nasaPower: SourceStatus;
    openMeteo: SourceStatus;
    soilGrids: SourceStatus;
  };
}

export type LandEnvironmentMap = Record<string, LandEnvironmentProfile>;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function debugLandEnvironmentLog(message: string, payload?: unknown) {
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.info(LOG_PREFIX, message, payload ?? "");
  }
}

function errorMessage(result: PromiseSettledResult<unknown>) {
  if (result.status === "fulfilled") return undefined;
  return result.reason instanceof Error ? result.reason.message : String(result.reason);
}

function validValue(value: number | null | undefined, min: number, max: number) {
  if (value === null || value === undefined || !Number.isFinite(value)) return undefined;
  return value >= min && value <= max ? value : undefined;
}

function filterValues(values: (number | null | undefined)[], min: number, max: number) {
  return values
    .map((value) => validValue(value, min, max))
    .filter((value): value is number => value !== undefined);
}

function average(values: (number | null | undefined)[]) {
  const usable = values.filter((value): value is number => Number.isFinite(value));
  if (!usable.length) return undefined;
  return usable.reduce((sum, value) => sum + value, 0) / usable.length;
}

function sum(values: (number | null | undefined)[]) {
  const usable = values.filter((value): value is number => Number.isFinite(value));
  if (!usable.length) return undefined;
  return usable.reduce((total, value) => total + value, 0);
}

function toISODate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toNasaDate(date: string) {
  return date.replace(/-/g, "");
}

function buildQuery(params: Record<string, string | number>) {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
}

function recentDateRange(yearsAgo = 0) {
  const end = new Date();
  end.setFullYear(end.getFullYear() - yearsAgo);
  end.setDate(end.getDate() - 2);
  const start = new Date(end);
  start.setDate(start.getDate() - LOOKBACK_DAYS);
  return {
    startDate: toISODate(start),
    endDate: toISODate(end),
    days: LOOKBACK_DAYS,
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 9000): Promise<T> {
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("Request timed out")), timeoutMs);
  });
  const response = await Promise.race([fetch(url), timeout]);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json() as Promise<T>;
}

function valuesFor(
  data: NasaPowerDailyResponse | undefined,
  parameter: string,
  min: number,
  max: number,
) {
  return filterValues(Object.values(data?.properties?.parameter?.[parameter] ?? {}), min, max);
}

async function fetchNasaPower(
  latitude: number,
  longitude: number,
  range: ReturnType<typeof recentDateRange>,
) {
  const url =
    "https://power.larc.nasa.gov/api/temporal/daily/point?" +
    buildQuery({
      parameters: "T2M,PRECTOTCORR,RH2M,ALLSKY_SFC_SW_DWN,WS2M",
      community: "AG",
      latitude,
      longitude,
      start: toNasaDate(range.startDate),
      end: toNasaDate(range.endDate),
      format: "JSON",
  });
  const data = await fetchJsonWithTimeout<NasaPowerDailyResponse>(url);
  const result = {
    avgTempC: average(valuesFor(data, "T2M", -45, 55)),
    precipitationMm: sum(valuesFor(data, "PRECTOTCORR", 0, 500)),
    avgHumidity: average(valuesFor(data, "RH2M", 0, 100)),
    avgSolarRadiation: average(valuesFor(data, "ALLSKY_SFC_SW_DWN", 0, 40)),
    avgWindSpeed: average(valuesFor(data, "WS2M", 0, 80)),
  };
  if (
    result.avgTempC === undefined &&
    result.precipitationMm === undefined &&
    result.avgHumidity === undefined
  ) {
    throw new Error("NASA POWER returned no valid weather values.");
  }
  return result;
}

async function fetchOpenMeteo(
  latitude: number,
  longitude: number,
  range: ReturnType<typeof recentDateRange>,
) {
  const url =
    "https://archive-api.open-meteo.com/v1/archive?" +
    buildQuery({
      latitude,
      longitude,
      start_date: range.startDate,
      end_date: range.endDate,
      daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
      timezone: "auto",
    });
  const data = await fetchJsonWithTimeout<OpenMeteoArchiveResponse>(url);
  const maxTemps = filterValues(data.daily?.temperature_2m_max ?? [], -45, 55);
  const minTemps = filterValues(data.daily?.temperature_2m_min ?? [], -55, 45);
  const precipitation = filterValues(data.daily?.precipitation_sum ?? [], 0, 500);
  const avgMax = average(maxTemps);
  const avgMin = average(minTemps);
  const result = {
    avgTempC: avgMax !== undefined && avgMin !== undefined ? (avgMax + avgMin) / 2 : undefined,
    minTempC: average(minTemps),
    maxTempC: average(maxTemps),
    precipitationMm: sum(precipitation),
    rainyDays: precipitation.filter((value) => Number.isFinite(value) && value > 1).length,
  };
  if (result.avgTempC === undefined && result.precipitationMm === undefined) {
    throw new Error("Open-Meteo returned no valid weather values.");
  }
  return result;
}

function layerMean(data: SoilGridsResponse | undefined, name: string) {
  const layer = data?.properties?.layers?.find((item) => item.name === name);
  return average(layer?.depths?.map((depth) => depth.values?.mean) ?? []);
}

async function fetchSoilGrids(latitude: number, longitude: number) {
  const url =
    "https://rest.isric.org/soilgrids/v2.0/properties/query?" +
    buildQuery({
      lon: longitude,
      lat: latitude,
      property: "phh2o",
      depth: "0-5cm",
      value: "mean",
    }) +
    "&property=clay&property=sand&property=silt&property=soc&property=bdod&depth=5-15cm";
  const data = await fetchJsonWithTimeout<SoilGridsResponse>(url, 11000);
  return {
    ph: normalizeSoilValue("phh2o", layerMean(data, "phh2o")),
    clayPercent: normalizeSoilValue("clay", layerMean(data, "clay")),
    sandPercent: normalizeSoilValue("sand", layerMean(data, "sand")),
    siltPercent: normalizeSoilValue("silt", layerMean(data, "silt")),
    organicCarbon: normalizeSoilValue("soc", layerMean(data, "soc")),
    bulkDensity: normalizeSoilValue("bdod", layerMean(data, "bdod")),
  };
}

function normalizeSoilValue(property: string, value?: number) {
  if (value === undefined) return undefined;
  if (property === "phh2o") return value / 10;
  if (property === "clay" || property === "sand" || property === "silt") return value / 10;
  if (property === "soc") return value / 100;
  if (property === "bdod") return value / 100;
  return value;
}

function soilSuitability(soil?: LandEnvironmentProfile["soil"]) {
  if (!soil) return undefined;
  let score = 1;
  if (soil.ph !== undefined) {
    if (soil.ph < 5.2) score -= 0.12;
    else if (soil.ph > 8) score -= 0.1;
    else if (soil.ph >= 5.8 && soil.ph <= 7.4) score += 0.05;
  }
  if ((soil.clayPercent ?? 0) > 45) score -= 0.08;
  if ((soil.sandPercent ?? 0) > 70) score -= 0.08;
  if ((soil.organicCarbon ?? 0) > 2) score += 0.05;
  if ((soil.organicCarbon ?? 0) < 0.8) score -= 0.06;
  return clamp(score, 0.72, 1.12);
}

function deriveProfile(
  weather: LandEnvironmentProfile["weather"] | undefined,
  soil: LandEnvironmentProfile["soil"] | undefined,
  sourceCount: number,
) {
  const heatIndex =
    weather?.avgTempC !== undefined ? clamp((weather.avgTempC - 10) / 20, 0, 1) : undefined;
  const moistureFromRain =
    weather?.precipitationMm !== undefined ? clamp(weather.precipitationMm / 360, 0, 1) : undefined;
  const humidityIndex =
    weather?.avgHumidity !== undefined ? clamp(weather.avgHumidity / 100, 0, 1) : undefined;
  const moistureIndex =
    moistureFromRain !== undefined && humidityIndex !== undefined
      ? clamp(moistureFromRain * 0.75 + humidityIndex * 0.25, 0, 1)
      : moistureFromRain ?? humidityIndex;
  return {
    heatIndex,
    moistureIndex,
    humidityIndex,
    soilSuitability: soilSuitability(soil),
    confidence: clamp(0.42 + sourceCount * 0.18, 0.42, 0.96),
  };
}

function mergeWeather(
  nasa?: Awaited<ReturnType<typeof fetchNasaPower>>,
  openMeteo?: Awaited<ReturnType<typeof fetchOpenMeteo>>,
): LandEnvironmentProfile["weather"] | undefined {
  if (!nasa && !openMeteo) return undefined;
  return {
    avgTempC: average([nasa?.avgTempC, openMeteo?.avgTempC]),
    minTempC: openMeteo?.minTempC,
    maxTempC: openMeteo?.maxTempC,
    precipitationMm: average([nasa?.precipitationMm, openMeteo?.precipitationMm]),
    rainyDays: openMeteo?.rainyDays,
    avgHumidity: nasa?.avgHumidity,
    avgSolarRadiation: nasa?.avgSolarRadiation,
    avgWindSpeed: nasa?.avgWindSpeed,
  };
}

export function hasLandCoordinates(land: Land) {
  return Number.isFinite(land.latitude) && Number.isFinite(land.longitude);
}

export function isEnvironmentFresh(profile?: LandEnvironmentProfile) {
  return !!profile && isEnvironmentUsable(profile) && Date.now() - profile.fetchedAt < CACHE_TTL_MS;
}

function isEnvironmentUsable(profile: LandEnvironmentProfile) {
  const weather = profile.weather;
  if (weather) {
    if (weather.avgTempC !== undefined && validValue(weather.avgTempC, -45, 55) === undefined) return false;
    if (weather.precipitationMm !== undefined && validValue(weather.precipitationMm, 0, 60000) === undefined) return false;
    if (weather.avgHumidity !== undefined && validValue(weather.avgHumidity, 0, 100) === undefined) return false;
    if (weather.avgSolarRadiation !== undefined && validValue(weather.avgSolarRadiation, 0, 40) === undefined) return false;
    if (weather.avgWindSpeed !== undefined && validValue(weather.avgWindSpeed, 0, 80) === undefined) return false;
  }
  return true;
}

async function fetchWeatherWithFallback(
  latitude: number,
  longitude: number,
) {
  let lastNasaResult: PromiseSettledResult<Awaited<ReturnType<typeof fetchNasaPower>>> | undefined;
  let lastOpenMeteoResult: PromiseSettledResult<Awaited<ReturnType<typeof fetchOpenMeteo>>> | undefined;

  for (const yearsAgo of [0, 1]) {
    const range = recentDateRange(yearsAgo);
    const [nasaResult, openMeteoResult] = await Promise.allSettled([
      fetchNasaPower(latitude, longitude, range),
      fetchOpenMeteo(latitude, longitude, range),
    ]);
    lastNasaResult = nasaResult;
    lastOpenMeteoResult = openMeteoResult;
    if (nasaResult.status === "fulfilled" || openMeteoResult.status === "fulfilled") {
      if (yearsAgo > 0) {
        debugLandEnvironmentLog("weather fallback range used", { yearsAgo, range });
      }
      return { range, nasaResult, openMeteoResult };
    }
  }

  return {
    range: recentDateRange(1),
    nasaResult: lastNasaResult,
    openMeteoResult: lastOpenMeteoResult,
  };
}

export async function fetchLandEnvironmentProfile(land: Land): Promise<LandEnvironmentProfile | null> {
  if (!hasLandCoordinates(land)) return null;
  const latitude = land.latitude as number;
  const longitude = land.longitude as number;
  const initialRange = recentDateRange();
  debugLandEnvironmentLog("fetch start", {
    landId: land.id,
    landName: land.name,
    latitude,
    longitude,
    range: initialRange,
  });

  const [weatherResults, soilResult] = await Promise.all([
    fetchWeatherWithFallback(latitude, longitude),
    Promise.resolve(fetchSoilGrids(latitude, longitude)).then(
      (value): PromiseSettledResult<Awaited<ReturnType<typeof fetchSoilGrids>>> => ({
        status: "fulfilled",
        value,
      }),
      (reason): PromiseSettledResult<Awaited<ReturnType<typeof fetchSoilGrids>>> => ({
        status: "rejected",
        reason,
      }),
    ),
  ]);
  const { range, nasaResult, openMeteoResult } = weatherResults;

  const nasa = nasaResult?.status === "fulfilled" ? nasaResult.value : undefined;
  const openMeteo = openMeteoResult?.status === "fulfilled" ? openMeteoResult.value : undefined;
  const soil = soilResult.status === "fulfilled" ? soilResult.value : undefined;
  const sourceCount = [nasa, openMeteo, soil].filter(Boolean).length;
  if (!sourceCount) {
    debugLandEnvironmentLog("fetch failed", {
      landId: land.id,
      nasaPower: nasaResult ? errorMessage(nasaResult) : "not attempted",
      openMeteo: openMeteoResult ? errorMessage(openMeteoResult) : "not attempted",
      soilGrids: errorMessage(soilResult),
    });
    return null;
  }

  const weather = mergeWeather(nasa, openMeteo);
  const profile: LandEnvironmentProfile = {
    landId: land.id,
    latitude,
    longitude,
    fetchedAt: Date.now(),
    range,
    weather,
    soil,
    derived: deriveProfile(weather, soil, sourceCount),
    sources: {
      nasaPower: nasaResult?.status === "fulfilled" ? "ok" : "error",
      openMeteo: openMeteoResult?.status === "fulfilled" ? "ok" : "error",
      soilGrids: soilResult.status === "fulfilled" ? "ok" : "error",
    },
  };
  debugLandEnvironmentLog("fetch success", {
    landId: profile.landId,
    sources: profile.sources,
    weather: profile.weather,
    soil: profile.soil,
    derived: profile.derived,
    errors: {
      nasaPower: nasaResult ? errorMessage(nasaResult) : "not attempted",
      openMeteo: openMeteoResult ? errorMessage(openMeteoResult) : "not attempted",
      soilGrids: errorMessage(soilResult),
    },
  });
  return profile;
}

export async function loadLandEnvironmentCache() {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const rawCache = JSON.parse(raw) as LandEnvironmentMap;
    const cache = Object.fromEntries(
      Object.entries(rawCache).filter(([, profile]) => isEnvironmentUsable(profile)),
    );
    debugLandEnvironmentLog("cache loaded", {
      landIds: Object.keys(cache),
    });
    return cache;
  } catch {
    return {};
  }
}

export async function saveLandEnvironmentCache(cache: LandEnvironmentMap) {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Cache is only an optimization; ignore storage failures.
  }
}
