import { Land, Language, Plant } from "@/types";
import { parseNumeric } from "./area";
import { unitLabel } from "./units";
import { LandEnvironmentProfile } from "@/services/landEnvironment";

type Rule = {
  days: { min: number; max: number };
  yieldKgPerSqm: { min: number; max: number };
  waterNeed: number;
  idealHeat: number;
  humiditySensitivity: number;
  perennial?: boolean;
};

const DEFAULT_RULE: Rule = {
  days: { min: 95, max: 150 },
  yieldKgPerSqm: { min: 1.6, max: 3.4 },
  waterNeed: 0.55,
  idealHeat: 0.55,
  humiditySensitivity: 0.25,
};

const CROP_RULES: Record<string, Rule> = {
  grapevine: {
    days: { min: 140, max: 190 },
    yieldKgPerSqm: { min: 0.8, max: 1.6 },
    waterNeed: 0.35,
    idealHeat: 0.72,
    humiditySensitivity: 0.55,
    perennial: true,
  },
  hazelnut: {
    days: { min: 180, max: 240 },
    yieldKgPerSqm: { min: 0.15, max: 0.35 },
    waterNeed: 0.68,
    idealHeat: 0.52,
    humiditySensitivity: 0.18,
    perennial: true,
  },
  tea: {
    days: { min: 45, max: 90 },
    yieldKgPerSqm: { min: 0.35, max: 0.75 },
    waterNeed: 0.9,
    idealHeat: 0.52,
    humiditySensitivity: 0.04,
    perennial: true,
  },
  citrus: {
    days: { min: 180, max: 240 },
    yieldKgPerSqm: { min: 1.5, max: 2.8 },
    waterNeed: 0.76,
    idealHeat: 0.62,
    humiditySensitivity: 0.12,
    perennial: true,
  },
  wheat: {
    days: { min: 220, max: 280 },
    yieldKgPerSqm: { min: 0.3, max: 0.6 },
    waterNeed: 0.4,
    idealHeat: 0.45,
    humiditySensitivity: 0.16,
  },
  tomato: {
    days: { min: 80, max: 120 },
    yieldKgPerSqm: { min: 5, max: 8 },
    waterNeed: 0.72,
    idealHeat: 0.68,
    humiditySensitivity: 0.45,
  },
  maize: {
    days: { min: 110, max: 150 },
    yieldKgPerSqm: { min: 0.6, max: 1.2 },
    waterNeed: 0.6,
    idealHeat: 0.7,
    humiditySensitivity: 0.12,
  },
  blueberry: {
    days: { min: 90, max: 140 },
    yieldKgPerSqm: { min: 0.5, max: 1.1 },
    waterNeed: 0.8,
    idealHeat: 0.5,
    humiditySensitivity: 0.2,
    perennial: true,
  },
  potato: {
    days: { min: 85, max: 120 },
    yieldKgPerSqm: { min: 2.4, max: 4 },
    waterNeed: 0.7,
    idealHeat: 0.42,
    humiditySensitivity: 0.38,
  },
};

type RegionProfile = {
  patterns: RegExp[];
  annualPrecipitationMm: number;
  growingSeasonTempC: number;
  moistureIndex: number;
  heatIndex: number;
  terrainStress: number;
  seasonShiftDays: number;
  baseYieldFactor: number;
  label: string;
};

const DEFAULT_REGION_PROFILE: RegionProfile = {
  patterns: [],
  annualPrecipitationMm: 900,
  growingSeasonTempC: 21,
  moistureIndex: 0.56,
  heatIndex: 0.56,
  terrainStress: 0.08,
  seasonShiftDays: 0,
  baseYieldFactor: 1,
  label: "Georgia baseline",
};

const REGION_PROFILES: RegionProfile[] = [
  {
    patterns: [/kakheti|კახეთ/i],
    annualPrecipitationMm: 550,
    growingSeasonTempC: 23.5,
    moistureIndex: 0.32,
    heatIndex: 0.78,
    terrainStress: 0.08,
    seasonShiftDays: -6,
    baseYieldFactor: 0.98,
    label: "Kakheti dry warm continental",
  },
  {
    patterns: [/kvemo\s*kartli|ქვემო\s*ქართლ/i],
    annualPrecipitationMm: 500,
    growingSeasonTempC: 24,
    moistureIndex: 0.3,
    heatIndex: 0.82,
    terrainStress: 0.06,
    seasonShiftDays: -7,
    baseYieldFactor: 0.95,
    label: "Kvemo Kartli hot dry lowland",
  },
  {
    patterns: [/shida\s*kartli|შიდა\s*ქართლ|kartli|ქართლ/i],
    annualPrecipitationMm: 650,
    growingSeasonTempC: 22,
    moistureIndex: 0.45,
    heatIndex: 0.66,
    terrainStress: 0.07,
    seasonShiftDays: -3,
    baseYieldFactor: 1,
    label: "Shida Kartli dry continental valley",
  },
  {
    patterns: [/tbilisi|თბილის/i],
    annualPrecipitationMm: 500,
    growingSeasonTempC: 24.5,
    moistureIndex: 0.28,
    heatIndex: 0.86,
    terrainStress: 0.05,
    seasonShiftDays: -7,
    baseYieldFactor: 0.9,
    label: "Tbilisi hot dry urban valley",
  },
  {
    patterns: [/mtskheta|mtianeti|მცხეთა|მთიანეთ/i],
    annualPrecipitationMm: 750,
    growingSeasonTempC: 20,
    moistureIndex: 0.52,
    heatIndex: 0.5,
    terrainStress: 0.16,
    seasonShiftDays: 4,
    baseYieldFactor: 0.93,
    label: "Mtskheta-Mtianeti mixed mountain",
  },
  {
    patterns: [/samtskhe|javakheti|სამცხე|ჯავახეთ/i],
    annualPrecipitationMm: 650,
    growingSeasonTempC: 18,
    moistureIndex: 0.42,
    heatIndex: 0.4,
    terrainStress: 0.2,
    seasonShiftDays: 9,
    baseYieldFactor: 0.88,
    label: "Samtskhe-Javakheti cool highland",
  },
  {
    patterns: [/imereti|იმერეთ/i],
    annualPrecipitationMm: 1300,
    growingSeasonTempC: 21,
    moistureIndex: 0.74,
    heatIndex: 0.56,
    terrainStress: 0.08,
    seasonShiftDays: 2,
    baseYieldFactor: 1.03,
    label: "Imereti humid subtropical valleys",
  },
  {
    patterns: [/samegrelo|სამეგრელ/i],
    annualPrecipitationMm: 1600,
    growingSeasonTempC: 20.5,
    moistureIndex: 0.84,
    heatIndex: 0.54,
    terrainStress: 0.12,
    seasonShiftDays: 4,
    baseYieldFactor: 1.02,
    label: "Samegrelo humid western lowland",
  },
  {
    patterns: [/guria|გური/i],
    annualPrecipitationMm: 1800,
    growingSeasonTempC: 21,
    moistureIndex: 0.9,
    heatIndex: 0.56,
    terrainStress: 0.1,
    seasonShiftDays: 4,
    baseYieldFactor: 0.98,
    label: "Guria very humid subtropical hills",
  },
  {
    patterns: [/adjara|აჭარ/i],
    annualPrecipitationMm: 1900,
    growingSeasonTempC: 22,
    moistureIndex: 0.92,
    heatIndex: 0.62,
    terrainStress: 0.12,
    seasonShiftDays: 5,
    baseYieldFactor: 0.98,
    label: "Adjara very humid warm coast",
  },
  {
    patterns: [/racha|lechkhumi|svaneti|რაჭ|ლეჩხუმ|სვანეთ/i],
    annualPrecipitationMm: 1000,
    growingSeasonTempC: 18.5,
    moistureIndex: 0.68,
    heatIndex: 0.38,
    terrainStress: 0.24,
    seasonShiftDays: 10,
    baseYieldFactor: 0.88,
    label: "Racha-Lechkhumi-Svaneti cool mountain",
  },
  {
    patterns: [/abkhazia|აფხაზ/i],
    annualPrecipitationMm: 1400,
    growingSeasonTempC: 21,
    moistureIndex: 0.82,
    heatIndex: 0.58,
    terrainStress: 0.14,
    seasonShiftDays: 4,
    baseYieldFactor: 1,
    label: "Abkhazia humid Black Sea profile",
  },
];

function parseDate(value?: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toISODate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function regionProfile(region?: string) {
  if (!region) return DEFAULT_REGION_PROFILE;
  return REGION_PROFILES.find((profile) =>
    profile.patterns.some((pattern) => pattern.test(region)),
  ) ?? DEFAULT_REGION_PROFILE;
}

function climateAdjustment(
  rule: Rule,
  profile: RegionProfile,
  environment?: LandEnvironmentProfile,
) {
  const liveWeight = environment ? 0.68 : 0;
  const moistureIndex = environment?.derived.moistureIndex !== undefined
    ? profile.moistureIndex * (1 - liveWeight) + environment.derived.moistureIndex * liveWeight
    : profile.moistureIndex;
  const heatIndex = environment?.derived.heatIndex !== undefined
    ? profile.heatIndex * (1 - liveWeight) + environment.derived.heatIndex * liveWeight
    : profile.heatIndex;
  const humidityIndex = environment?.derived.humidityIndex ?? moistureIndex;
  const soilSuitability = environment?.derived.soilSuitability ?? 1;
  const confidence = environment?.derived.confidence ?? 0.5;
  const waterDeficit = Math.max(0, rule.waterNeed - moistureIndex);
  const excessHumidity = Math.max(0, humidityIndex - 0.72) * rule.humiditySensitivity;
  const heatMismatch = Math.abs(rule.idealHeat - heatIndex);
  const coolDelay = Math.max(0, rule.idealHeat - heatIndex) * 10;
  const heatAcceleration = Math.max(0, heatIndex - rule.idealHeat) * -5;
  const stressDelay = waterDeficit * 8 + excessHumidity * 6 + profile.terrainStress * 8;
  const days = Math.round(profile.seasonShiftDays + coolDelay + heatAcceleration + stressDelay);
  const yieldPenalty =
    waterDeficit * 0.34 +
    excessHumidity * 0.22 +
    heatMismatch * 0.12 +
    profile.terrainStress * 0.1;
  const yieldFactor = clamp(profile.baseYieldFactor * soilSuitability * (1 - yieldPenalty), 0.56, 1.24);
  const uncertainty = clamp(
    1 + waterDeficit * 0.18 + excessHumidity * 0.14 + profile.terrainStress * 0.08 - confidence * 0.08,
    0.94,
    1.22,
  );
  return { days, yieldFactor, uncertainty, confidence };
}

function midpointDate(planted: Date, minDays: number, maxDays: number) {
  const midpoint = Math.round((minDays + maxDays) / 2);
  return toISODate(new Date(planted.getFullYear(), planted.getMonth(), planted.getDate() + midpoint));
}

function formatDurationRange(minDays: number, maxDays: number, lang: Language) {
  if (maxDays <= 150) {
    const min = Math.max(1, Math.round(minDays / 7));
    const max = Math.max(min, Math.round(maxDays / 7));
    const unit = lang === "ka" ? "კვირა" : "weeks";
    return min === max ? `${min} ${unit}` : `${min}-${max} ${unit}`;
  }
  if (maxDays < 60) {
    const min = Math.max(1, Math.round(minDays));
    const max = Math.max(min, Math.round(maxDays));
    const unit = lang === "ka" ? "დღე" : "days";
    return min === max ? `${min} ${unit}` : `${min}-${max} ${unit}`;
  }
  const minMonths = Math.max(1, Math.floor(minDays / 30));
  const maxMonths = Math.max(minMonths, Math.ceil(maxDays / 30));
  const unit = lang === "ka" ? "თვე" : "months";
  return minMonths === maxMonths ? `${minMonths} ${unit}` : `${minMonths}-${maxMonths} ${unit}`;
}

function formatYieldRange(minValue: number, maxValue: number, lang: Language) {
  if (minValue >= 1000 && maxValue >= 1000) {
    const minTons = minValue / 1000;
    const maxTons = maxValue / 1000;
    const min = Number.isInteger(minTons) ? String(minTons) : minTons.toFixed(1);
    const max = Number.isInteger(maxTons) ? String(maxTons) : maxTons.toFixed(1);
    return `${min}-${max} ${unitLabel("tons", lang)}`;
  }
  return `${Math.round(minValue)}-${Math.round(maxValue)} ${unitLabel("kg", lang)}`;
}

function narrowRange(low: number, high: number, confidence: number, hasLiveData: boolean) {
  const center = (low + high) / 2;
  const half = (high - low) / 2;
  const confidenceFactor = hasLiveData ? 0.62 - confidence * 0.24 : 0.72;
  const nextHalf = Math.max(half * confidenceFactor, center * 0.08);
  return {
    low: center - nextHalf,
    high: center + nextHalf,
  };
}

export function estimateHarvest({
  plant,
  land,
  plantedDate,
  areaSquareMeters,
  environment,
  lang = "ka",
}: {
  plant?: Plant;
  land?: Land;
  plantedDate?: string;
  areaSquareMeters?: string;
  environment?: LandEnvironmentProfile;
  lang?: Language;
}) {
  if (!plant) return null;
  const planted = parseDate(plantedDate);
  const area = parseNumeric(areaSquareMeters);
  const rule = CROP_RULES[plant.id] ?? DEFAULT_RULE;
  const profile = regionProfile(land?.region);
  const adjustment = climateAdjustment(rule, profile, environment);
  const dayRangeCenter = (rule.days.min + rule.days.max) / 2 + adjustment.days;
  const dayRangeHalf = ((rule.days.max - rule.days.min) / 2) * adjustment.uncertainty;
  const narrowedDays = narrowRange(
    dayRangeCenter - dayRangeHalf,
    dayRangeCenter + dayRangeHalf,
    adjustment.confidence,
    Boolean(environment),
  );
  const daysRange = {
    low: Math.max(20, narrowedDays.low),
    high: Math.max(20, narrowedDays.high),
  };
  const yieldRange = area && area > 0
    ? narrowRange(
        Math.max(1, area * rule.yieldKgPerSqm.min * adjustment.yieldFactor),
        Math.max(1, area * rule.yieldKgPerSqm.max * adjustment.yieldFactor),
        adjustment.confidence,
        Boolean(environment),
      )
    : null;
  const days = Math.round((daysRange.low + daysRange.high) / 2);

  const suggestedDate = planted ? midpointDate(planted, daysRange.low, daysRange.high) : undefined;
  const suggestedDateLabel = planted
    ? formatDurationRange(daysRange.low, daysRange.high, lang)
    : undefined;
  const suggestedYield = yieldRange ? formatYieldRange(yieldRange.low, yieldRange.high, lang) : undefined;

  return {
    days,
    suggestedDate,
    suggestedDateLabel,
    suggestedYield,
    note: rule.perennial
      ? `შეფასება ეყრდნობა ${land?.region ?? "საქართველოს"} რეგიონის კლიმატურ პროფილს${environment ? ", ცოცხალ ამინდის/ნიადაგის მონაცემებს" : ""} და მრავალწლოვანი კულტურის სეზონურ მოსავალს.`
      : `შეფასება ეყრდნობა ${land?.region ?? "საქართველოს"} რეგიონის კლიმატურ პროფილს${environment ? ", ცოცხალ ამინდის/ნიადაგის მონაცემებს" : ""}, კულტურას და დარგულ ფართობს.`,
  };
}
