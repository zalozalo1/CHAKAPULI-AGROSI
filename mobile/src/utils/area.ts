export function parseNumeric(value?: string | null) {
  const normalized = value?.trim().replace(",", ".");
  if (!normalized || normalized === "-") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatNumber(value: number) {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(/\.?0+$/, "");
}

export function hectaresToSquareMeters(value?: number | null) {
  return value === null || value === undefined ? null : value * 10000;
}

export function squareMetersToHectares(value?: number | null) {
  return value === null || value === undefined ? null : value / 10000;
}

export function formatSquareMeters(value?: number | null, unitLabel = "sq.m.") {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  return `${formatNumber(value)} ${unitLabel}`;
}

export function squareMetersStringFromHectares(value?: number | null) {
  const squareMeters = hectaresToSquareMeters(value);
  return squareMeters === null ? "" : formatNumber(squareMeters);
}

export function landAreaSquareMeters(areaSquareMeters?: string) {
  return parseNumeric(areaSquareMeters);
}

type CoordinatePoint = {
  latitude: number;
  longitude: number;
};

export function polygonAreaSquareMeters(points?: CoordinatePoint[] | null) {
  if (!points || points.length < 3) return null;
  const validPoints = points.filter(
    (point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude),
  );
  if (validPoints.length < 3) return null;

  const meanLatitude =
    validPoints.reduce((sum, point) => sum + point.latitude, 0) / validPoints.length;
  const metersPerDegreeLat = 111_320;
  const metersPerDegreeLon = 111_320 * Math.cos((meanLatitude * Math.PI) / 180);
  const projected = validPoints.map((point) => ({
    x: point.longitude * metersPerDegreeLon,
    y: point.latitude * metersPerDegreeLat,
  }));

  let sum = 0;
  for (let index = 0; index < projected.length; index += 1) {
    const current = projected[index];
    const next = projected[(index + 1) % projected.length];
    sum += current.x * next.y - next.x * current.y;
  }
  const area = Math.abs(sum) / 2;
  return Number.isFinite(area) && area > 0 ? area : null;
}

export function normalizeLandAreaSquareMeters({
  areaHectares,
  boundary,
  cadastralCode,
  source,
}: {
  areaHectares?: number | null;
  boundary?: CoordinatePoint[] | null;
  cadastralCode?: string | null;
  source?: string | null;
}) {
  const fromHectares = hectaresToSquareMeters(areaHectares);
  const fromBoundary = polygonAreaSquareMeters(boundary);
  const isCadastral = Boolean(cadastralCode) || source === "maps.gov.ge";

  if (fromHectares !== null && Number.isFinite(fromHectares) && fromHectares > 0) {
    if (fromHectares < 10 && fromBoundary && fromBoundary >= 10) {
      return fromBoundary;
    }
    if (fromHectares < 10 && isCadastral) {
      return fromHectares * 10000;
    }
    return fromHectares;
  }

  return fromBoundary;
}
