import { Land } from "@/types";
import { formatNumber, parseNumeric, polygonAreaSquareMeters } from "./area";

export function isCadastralLand(land: Partial<Pick<Land, "cadastralCode" | "source">>) {
  return !!land.cadastralCode || land.source === "maps.gov.ge";
}

export function normalizedLandAreaSquareMeters(
  land?: Partial<Pick<Land, "area" | "boundary" | "cadastralCode" | "source">>,
) {
  const parsed = parseNumeric(land?.area);
  if (parsed && parsed >= 10) return parsed;

  const boundaryArea = polygonAreaSquareMeters(land?.boundary);
  if (boundaryArea && boundaryArea >= 10) return boundaryArea;

  if (parsed && parsed > 0 && isCadastralLand(land ?? {})) {
    return parsed * 10000;
  }

  return parsed;
}

export function formatLandArea(
  land: Pick<Land, "area" | "boundary" | "cadastralCode" | "source">,
  areaLabel: string,
) {
  const parsed = normalizedLandAreaSquareMeters(land);
  if (!parsed) return land.area || "";

  return `${formatNumber(parsed)} ${areaLabel}`;
}
