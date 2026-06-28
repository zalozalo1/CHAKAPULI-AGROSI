export const MAP_ATTRIBUTION = 'Imagery (C) Esri, Maxar, Earthstar Geographics';

export const GEORGIA_BOUNDS = {
  north: 43.65,
  south: 41.05,
  west: 39.95,
  east: 46.75,
};

// Esri World Imagery satellite tiles. Note the {z}/{y}/{x} ordering (y before x).
export function getTileUrl(zoom: number, x: number, y: number) {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`;
}

export function landToLatLon(x: number, y: number) {
  const lon = GEORGIA_BOUNDS.west + x * (GEORGIA_BOUNDS.east - GEORGIA_BOUNDS.west);
  const lat = GEORGIA_BOUNDS.north - y * (GEORGIA_BOUNDS.north - GEORGIA_BOUNDS.south);
  return { lat, lon };
}

export function latLonToTileFloat(lat: number, lon: number, zoom: number) {
  const scale = 2 ** zoom;
  const latRad = (lat * Math.PI) / 180;

  return {
    x: ((lon + 180) / 360) * scale,
    y: ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale,
  };
}

export function tileFloatToLatLon(x: number, y: number, zoom: number) {
  const scale = 2 ** zoom;
  const lon = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lon };
}

export function latLonToLandPosition(lat: number, lon: number) {
  const x = (lon - GEORGIA_BOUNDS.west) / (GEORGIA_BOUNDS.east - GEORGIA_BOUNDS.west);
  const y = (GEORGIA_BOUNDS.north - lat) / (GEORGIA_BOUNDS.north - GEORGIA_BOUNDS.south);

  return {
    x: Math.min(0.96, Math.max(0.04, x)),
    y: Math.min(0.96, Math.max(0.04, y)),
  };
}

export function latLonToTile(lat: number, lon: number, zoom: number) {
  const tile = latLonToTileFloat(lat, lon, zoom);
  return {
    x: Math.floor(tile.x),
    y: Math.floor(tile.y),
    offsetX: 16.6667 - (tile.x - Math.floor(tile.x)) * 33.3333,
    offsetY: 16.6667 - (tile.y - Math.floor(tile.y)) * 33.3333,
  };
}
