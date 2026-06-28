import { Ionicons } from "@expo/vector-icons";
import { ProductSearchIntent } from "@/api/products";
import { Harvest, Land, Language } from "@/types";
import { landToLatLon } from "@/utils/mapTiles";

type ForecastDay = {
  date: string;
  rainProbability: number;
  precipitationMm: number;
  maxWindKph: number;
  maxTempC: number;
  minTempC: number;
};

export type LandSprayForecast = {
  landId: string;
  days: ForecastDay[];
  avgHumidity?: number;
  rainNext48Mm: number;
  rainNext72Mm: number;
  maxRainProbability72h: number;
  maxWindKph72h: number;
  dryWindowDays: number;
};

type OpenMeteoSprayForecast = {
  current?: {
    relative_humidity_2m?: number;
  };
  daily?: {
    time?: string[];
    precipitation_sum?: number[];
    precipitation_probability_max?: number[];
    wind_speed_10m_max?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
};

const CROP_NAME_KA_FALLBACKS: Record<string, string> = {
  grapevine: "ვაზი",
  hazelnut: "თხილი",
  tea: "ჩაი",
  citrus: "ციტრუსი",
  wheat: "ხორბალი",
  tomato: "პომიდორი",
  maize: "სიმინდი",
  blueberry: "მოცვი",
};

export type FarmAlertInput = {
  harvest: Harvest;
  land?: Land;
};

export type FarmTreatmentAlert = {
  id: string;
  severity: "danger" | "warning" | "success" | "info";
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  landId?: string;
  harvestId?: string;
  productQuery?: string;
  productIntent?: ProductSearchIntent;
};

function landCoordinates(land: Land) {
  if (typeof land.latitude === "number" && typeof land.longitude === "number") {
    return { latitude: land.latitude, longitude: land.longitude };
  }
  const point = landToLatLon(land.x, land.y);
  return { latitude: point.lat, longitude: point.lon };
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function dryWindow(days: ForecastDay[]) {
  let count = 0;
  for (const day of days) {
    if (day.precipitationMm <= 1.5 && day.rainProbability < 45 && day.maxWindKph <= 24) {
      count += 1;
      continue;
    }
    break;
  }
  return count;
}

function daysSince(value?: string) {
  if (!value) return null;
  const planted = new Date(`${value}T00:00:00`);
  if (Number.isNaN(planted.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((today.getTime() - planted.getTime()) / 86400000));
}

function cropName(harvest: Harvest, lang: Language) {
  if (lang !== "ka") return harvest.cropName;
  const fallback = CROP_NAME_KA_FALLBACKS[harvest.cropId];
  if (fallback && (!harvest.cropNameKa || harvest.cropNameKa === harvest.cropName)) return fallback;
  return harvest.cropNameKa || fallback || harvest.cropName;
}

function landName(land: Land | undefined, lang: Language) {
  if (!land) return lang === "ka" ? "ნაკვეთი" : "land";
  return land.region || land.name || land.cadastralCode || (lang === "ka" ? "ნაკვეთი" : "land");
}

function cropRule(harvest: Harvest) {
  const key = `${harvest.cropId} ${harvest.cropName} ${harvest.cropNameKa}`.toLowerCase();
  if (/hazelnut|თხილ/.test(key)) {
    return { intervalDays: 28, query: "თხილი სოკოვანი ფუნგიციდი", riskQuery: "თხილი სოკოვანი ფუნგიციდი", intent: "fungicide" as const };
  }
  if (/grape|vine|ყურძ|ვენახ/.test(key)) {
    return { intervalDays: 18, query: "ვაზ ყურძ ჭრაქ ნაცარ ფუნგიციდ", riskQuery: "ვაზ ჭრაქ ნაცარ ფუნგიციდ", intent: "fungicide" as const };
  }
  if (/tomato|პომიდ/.test(key)) {
    return { intervalDays: 14, query: "პომიდორი ფიტოფტორა ფუნგიციდი", riskQuery: "პომიდორი ფიტოფტორა ფუნგიციდი", intent: "fungicide" as const };
  }
  if (/potato|კარტოფ/.test(key)) {
    return { intervalDays: 16, query: "კარტოფილი ფიტოფტორა ფუნგიციდი", riskQuery: "კარტოფილი ფიტოფტორა ფუნგიციდი", intent: "fungicide" as const };
  }
  if (/citrus|ციტრუს|ლიმონ|მანდარ/.test(key)) {
    return { intervalDays: 30, query: "ციტრუსი სოკოვანი ფუნგიციდი", riskQuery: "ციტრუსი სოკოვანი ფუნგიციდი", intent: "fungicide" as const };
  }
  if (/blueberry|მოცვ/.test(key)) {
    return { intervalDays: 21, query: "მოცვი სოკოვანი ფუნგიციდი", riskQuery: "მოცვი სოკოვანი ფუნგიციდი", intent: "fungicide" as const };
  }
  return { intervalDays: 24, query: `${harvest.cropNameKa || harvest.cropName} სოკოვანი ფუნგიციდი`, riskQuery: "სოკოვანი ფუნგიციდი", intent: "fungicide" as const };
}

export async function fetchLandSprayForecast(land: Land): Promise<LandSprayForecast> {
  const { latitude, longitude } = landCoordinates(land);
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "relative_humidity_2m",
    daily: "precipitation_sum,precipitation_probability_max,wind_speed_10m_max,temperature_2m_max,temperature_2m_min",
    forecast_days: "5",
    timezone: "auto",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!response.ok) throw new Error("Could not load field forecast.");
  const data = (await response.json()) as OpenMeteoSprayForecast;
  const daily = data.daily;
  if (!daily?.time?.length) throw new Error("Forecast is empty.");

  const days = daily.time.map((date, index) => ({
    date,
    rainProbability: Math.round(daily.precipitation_probability_max?.[index] ?? 0),
    precipitationMm: Number((daily.precipitation_sum?.[index] ?? 0).toFixed(1)),
    maxWindKph: Math.round(daily.wind_speed_10m_max?.[index] ?? 0),
    maxTempC: Math.round(daily.temperature_2m_max?.[index] ?? 0),
    minTempC: Math.round(daily.temperature_2m_min?.[index] ?? 0),
  }));
  const next72 = days.slice(0, 3);
  return {
    landId: land.id,
    days,
    avgHumidity: data.current?.relative_humidity_2m,
    rainNext48Mm: sum(days.slice(0, 2).map((day) => day.precipitationMm)),
    rainNext72Mm: sum(next72.map((day) => day.precipitationMm)),
    maxRainProbability72h: Math.max(...next72.map((day) => day.rainProbability), 0),
    maxWindKph72h: Math.max(...next72.map((day) => day.maxWindKph), 0),
    dryWindowDays: dryWindow(days),
  };
}

export function buildFarmTreatmentAlerts({
  items,
  forecasts,
  lang,
}: {
  items: FarmAlertInput[];
  forecasts: Record<string, LandSprayForecast>;
  lang: Language;
}) {
  const alerts: FarmTreatmentAlert[] = [];
  const activeItems = items.filter((item) => item.harvest.status !== "harvested");
  const landsWithActiveCrops = new Map<string, FarmAlertInput[]>();
  for (const item of activeItems) {
    if (!item.land) continue;
    const group = landsWithActiveCrops.get(item.land.id) ?? [];
    group.push(item);
    landsWithActiveCrops.set(item.land.id, group);
  }

  for (const [landId, group] of landsWithActiveCrops) {
    const land = group[0]?.land;
    const forecast = forecasts[landId];
    if (!land || !forecast) continue;

    if (forecast.rainNext48Mm >= 8 || forecast.maxRainProbability72h >= 75) {
      alerts.push({
        id: `${landId}_rain_wash`,
        severity: "danger",
        icon: "rainy-outline",
        title: lang === "ka" ? "წვიმა შეწამვლას ჩამორეცხავს" : "Rain may wash spray away",
        detail:
          lang === "ka"
            ? `${landName(land, lang)}: მომდევნო 48 საათში მოსალოდნელია ${forecast.rainNext48Mm.toFixed(1)} მმ ნალექი. შეწამვლა გადადე მშრალ ფანჯრამდე.`
            : `${landName(land, lang)} expects ${forecast.rainNext48Mm.toFixed(1)} mm rain in 48h. Delay spraying until a dry window.`,
        landId,
      });
    }

    if (forecast.dryWindowDays >= 2 && forecast.maxWindKph72h <= 24) {
      const firstCrop = group[0]?.harvest;
      alerts.push({
        id: `${landId}_spray_window`,
        severity: "success",
        icon: "sunny-outline",
        title: lang === "ka" ? "კარგი ფანჯარა შეწამვლისთვის" : "Good spray window",
        detail:
          lang === "ka"
            ? `${landName(land, lang)}: ${forecast.dryWindowDays} მშრალი დღეა მოსალოდნელი და ქარი მისაღებია. თუ მცენარეს სჭირდება მკურნალობა, ეს კარგი დროა.`
            : `${landName(land, lang)} has ${forecast.dryWindowDays} dry days and acceptable wind. If treatment is needed, this is a good window.`,
        landId,
        harvestId: firstCrop?.id,
        productQuery: firstCrop ? cropRule(firstCrop).query : "ფუნგიციდი",
        productIntent: "fungicide",
      });
    }
  }

  for (const item of activeItems) {
    const { harvest, land } = item;
    const forecast = land ? forecasts[land.id] : undefined;
    const rule = cropRule(harvest);
    const plantedDays = daysSince(harvest.plantedDate);
    if (plantedDays !== null) {
      const daysToTreatment = rule.intervalDays - (plantedDays % rule.intervalDays);
      if (daysToTreatment <= 7) {
        alerts.push({
          id: `${harvest.id}_care_window`,
          severity: "warning",
          icon: "medical-outline",
          title:
            lang === "ka"
              ? `${cropName(harvest, lang)}: მოვლის პერიოდი ახლოვდება`
              : `${cropName(harvest, lang)} care window is close`,
          detail:
            lang === "ka"
              ? `${daysToTreatment} დღეში შეამოწმე მცენარე და საჭიროების შემთხვევაში დაგეგმე შეწამვლა. პროდუქტი შეარჩიე სიმპტომისა და ეტიკეტის მიხედვით.`
              : `In ${daysToTreatment} days, inspect the crop and plan treatment if symptoms or schedule require it. Choose products by symptom and label.`,
          landId: land?.id,
          harvestId: harvest.id,
          productQuery: rule.query,
          productIntent: rule.intent,
        });
      }
    }

    const avgTemp =
      forecast?.days?.length
        ? forecast.days.slice(0, 3).reduce((total, day) => total + (day.maxTempC + day.minTempC) / 2, 0) /
          Math.min(3, forecast.days.length)
        : undefined;
    const fungalWeather =
      forecast &&
      (forecast.avgHumidity ?? 0) >= 75 &&
      forecast.rainNext72Mm >= 5 &&
      avgTemp !== undefined &&
      avgTemp >= 12 &&
      avgTemp <= 28;
    if (fungalWeather) {
      alerts.push({
        id: `${harvest.id}_disease_risk`,
        severity: "warning",
        icon: "bug-outline",
        title:
          lang === "ka"
            ? `${cropName(harvest, lang)}: სოკოვანი რისკი იზრდება`
            : `${cropName(harvest, lang)} fungal risk is rising`,
        detail:
          lang === "ka"
            ? `ტენიანობა ${Math.round(forecast.avgHumidity ?? 0)}%, ნალექი ${forecast.rainNext72Mm.toFixed(1)} მმ. შეამოწმე ფოთლები და პროფილაქტიკა მხოლოდ ეტიკეტის დაცვით დაგეგმე.`
            : `Humidity is ${Math.round(forecast.avgHumidity ?? 0)}%, rain ${forecast.rainNext72Mm.toFixed(1)} mm. Inspect leaves and plan prevention only by product label.`,
        landId: land?.id,
        harvestId: harvest.id,
        productQuery: rule.riskQuery,
        productIntent: rule.intent,
      });
    }
  }

  const priority = { danger: 0, warning: 1, success: 2, info: 3 };
  return alerts
    .sort((a, b) => priority[a.severity] - priority[b.severity])
    .slice(0, 8);
}
