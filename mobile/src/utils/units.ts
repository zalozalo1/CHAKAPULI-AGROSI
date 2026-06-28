import { Language } from "@/types";
import { formatNumber } from "./area";

export type Quantity = {
  amount: number;
  unit: string;
};

export function unitLabel(unit: string, lang: Language) {
  const normalized = unit.toLowerCase().replace(/\./g, "").trim();
  if (["kg", "kgs", "kilogram", "kilograms", "კგ"].includes(normalized)) {
    return lang === "ka" ? "კგ" : "kg";
  }
  if (["ton", "tons", "tonne", "tonnes", "ტ", "ტონა"].includes(normalized)) {
    return lang === "ka" ? "ტონა" : "tons";
  }
  if (["sq m", "sqm", "sqმ", "კვმ", "კვ მ"].includes(normalized)) {
    return lang === "ka" ? "კვ.მ." : "sq.m.";
  }
  return unit;
}

export function parseQuantity(value?: string): Quantity | null {
  if (!value) return null;
  const match = value.trim().match(/(-?\d+(?:[\.,]\d+)?)/);
  if (!match) return null;
  const amount = Number(match[1].replace(",", "."));
  if (!Number.isFinite(amount)) return null;
  const unit = value
    .replace(match[1], "")
    .trim()
    .replace(/^[-/:]+/, "")
    .trim();
  return { amount, unit };
}

export function formatQuantity(value: string | undefined, lang: Language) {
  const quantity = parseQuantity(value);
  if (!quantity) return value || "-";
  const unit = unitLabel(quantity.unit, lang);
  return `${formatNumber(quantity.amount)}${unit ? ` ${unit}` : ""}`;
}

export function formatYieldKg(value: number, lang: Language) {
  if (value >= 1000) {
    const tons = value / 1000;
    return `${formatNumber(tons)} ${lang === "ka" ? "ტონა" : "tons"}`;
  }
  return `${Math.round(value)} ${lang === "ka" ? "კგ" : "kg"}`;
}
