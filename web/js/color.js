// Color utilities and Song-painting mineral-pigment palettes.

export function parseHex(hex) {
  const s = String(hex || "").replace("#", "");
  if (s.length === 3) {
    return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
  }
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const css = (rgb, a = 1) =>
  a >= 1
    ? `rgb(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0})`
    : `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a.toFixed(3)})`;

export const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function shade(rgb, k) {
  if (k >= 0) return mix(rgb, [255, 250, 236], Math.min(1, k));
  return mix(rgb, [14, 24, 28], Math.min(1, -k));
}

export function desaturate(rgb, f) {
  const g = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return mix(rgb, [g, g, g], f);
}

export const luminance = (rgb) => (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;

export const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1)));
  return t * t * (3 - 2 * t);
};

export function rampColor(stops, t) {
  if (!stops || !stops.length) return [128, 128, 128];
  const u = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return mix(stops[i], stops[i + 1], u - i);
}

// Mineral-pigment provincial border palette (石青/石绿/赭石/藤黄/朱膘/青莲)
export const PROVINCE_PALETTE = [
  "#5ba482", "#4e96a8", "#c8a358", "#c86c52", "#7a9e58",
  "#5e85b8", "#b8824c", "#8a7ab8", "#4f9b90", "#b8687a",
].map(parseHex);
