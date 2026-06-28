import { weather as baseWeather } from "@/data/weather";
import { Land, Weather } from "@/types";
import { landToLatLon } from "./mapTiles";

interface OpenMeteoForecast {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
  };
}

function hashLand(land: Land) {
  const input = `${land.id}:${land.latitude ?? land.y}:${land.longitude ?? land.x}`;
  return input.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function landCoordinates(land: Land) {
  if (typeof land.latitude === "number" && typeof land.longitude === "number") {
    return { latitude: land.latitude, longitude: land.longitude };
  }
  const point = landToLatLon(land.x, land.y);
  return { latitude: point.lat, longitude: point.lon };
}

function conditionForCode(code?: number) {
  if (code === 0)
    return { condition: "Sunny", conditionKa: "მზიანი", emoji: "☀️" };
  if (code === 1 || code === 2)
    return {
      condition: "Partly cloudy",
      conditionKa: "ნაწილობრივ ღრუბლიანი",
      emoji: "⛅",
    };
  if (code === 3)
    return { condition: "Cloudy", conditionKa: "ღრუბლიანი", emoji: "☁️" };
  if (code === 45 || code === 48)
    return { condition: "Foggy", conditionKa: "ნისლიანი", emoji: "🌫️" };
  if (code && code >= 51 && code <= 67)
    return { condition: "Drizzle", conditionKa: "ჟინჟღლი", emoji: "🌦️" };
  if (code && code >= 71 && code <= 77)
    return { condition: "Snow", conditionKa: "თოვლი", emoji: "🌨️" };
  if (code && code >= 80 && code <= 82)
    return { condition: "Rain showers", conditionKa: "წვიმა", emoji: "🌧️" };
  if (code && code >= 95)
    return {
      condition: "Thunderstorm",
      conditionKa: "ჭექა-ქუხილი",
      emoji: "⛈️",
    };
  return { condition: "Mild", conditionKa: "რბილი ამინდი", emoji: "🌤️" };
}

export function weatherForLand(land: Land): Weather {
  const hash = hashLand(land);
  const tempDelta = (hash % 7) - 3;
  const rainDelta = ((hash >> 2) % 21) - 10;
  const windDelta = ((hash >> 1) % 7) - 3;
  const location = land.region || land.name;

  return {
    ...baseWeather,
    location,
    locationKa: location,
    temp: baseWeather.temp + tempDelta,
    humidity: clamp(baseWeather.humidity + ((hash >> 3) % 13) - 6, 20, 95),
    wind: clamp(baseWeather.wind + windDelta, 1, 40),
    rainChance: clamp(baseWeather.rainChance + rainDelta, 0, 100),
    forecast: baseWeather.forecast.map((day, index) => ({
      ...day,
      high: day.high + tempDelta + (index % 2),
      low: day.low + tempDelta,
    })),
  };
}

export async function fetchWeatherForLand(land: Land): Promise<Weather> {
  const fallback = weatherForLand(land);
  const { latitude, longitude } = landCoordinates(land);
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    forecast_days: "5",
    timezone: "auto",
  });

  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
  );
  if (!response.ok) return fallback;
  const data = (await response.json()) as OpenMeteoForecast;
  const current = data.current;
  const daily = data.daily;
  if (!current || !daily) return fallback;

  const currentCondition = conditionForCode(current.weather_code);
  const forecast = fallback.forecast.map((day, index) => {
    const condition = conditionForCode(daily.weather_code?.[index]);
    return {
      day: daily.time?.[index]
        ? new Date(`${daily.time[index]}T00:00:00`).toLocaleDateString(
            "en-US",
            { weekday: "short" },
          )
        : day.day,
      dayKa: day.dayKa,
      emoji: condition.emoji,
      high: Math.round(daily.temperature_2m_max?.[index] ?? day.high),
      low: Math.round(daily.temperature_2m_min?.[index] ?? day.low),
    };
  });

  return {
    ...fallback,
    temp: Math.round(current.temperature_2m ?? fallback.temp),
    condition: currentCondition.condition,
    conditionKa: currentCondition.conditionKa,
    emoji: currentCondition.emoji,
    humidity: Math.round(current.relative_humidity_2m ?? fallback.humidity),
    wind: Math.round(current.wind_speed_10m ?? fallback.wind),
    rainChance: Math.round(
      daily.precipitation_probability_max?.[0] ?? fallback.rainChance,
    ),
    forecast,
  };
}
