// Chinese number, currency, density, and HTML escaping formatters.

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const fin = (v) => typeof v === "number" && Number.isFinite(v);

export function int(v) {
  return fin(v) ? Math.round(v).toLocaleString("zh-CN") : "–";
}

export function compact(v) {
  if (!fin(v)) return "–";
  const a = Math.abs(v);
  if (a >= 1e8) return `${(v / 1e8).toFixed(a >= 1e10 ? 1 : 2)}亿`;
  if (a >= 1e4) return `${(v / 1e4).toFixed(a >= 1e6 ? 0 : 1)}万`;
  return Math.round(v).toLocaleString("zh-CN");
}

export function compactShort(v) {
  if (!fin(v)) return "–";
  const a = Math.abs(v);
  if (a >= 1e8) return `${(v / 1e8).toFixed(a >= 1e9 ? 1 : 2)}亿`;
  if (a >= 1e4) return `${(v / 1e4).toFixed(a >= 1e6 ? 0 : 1)}万`;
  return String(Math.round(v));
}

export function money(v, approx = false) {
  if (!fin(v)) return "–";
  const p = approx ? "≈" : "";
  const a = Math.abs(v);
  if (a >= 1e12) return `${p}¥${(v / 1e12).toFixed(2)}万亿`;
  if (a >= 1e8) return `${p}¥${(v / 1e8).toFixed(a >= 1e10 ? 0 : 1)}亿`;
  if (a >= 1e4) return `${p}¥${(v / 1e4).toFixed(1)}万`;
  return `${p}¥${Math.round(v).toLocaleString("zh-CN")}`;
}

export function moneyExact(v, approx = false) {
  if (!fin(v)) return "–";
  return `${approx ? "≈" : ""}¥${Math.round(v).toLocaleString("zh-CN")}`;
}

export function pct(v, digits = 1) {
  return fin(v) ? `${(v * 100).toFixed(digits)}%` : "–";
}

export function signedPct(v, digits = 1) {
  if (!fin(v)) return "–";
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${Math.abs(v * 100).toFixed(digits)}%`;
}

export function formatField(fmt, v, { approx = false } = {}) {
  if (!fin(v)) return v != null && v !== "" ? String(v) : "–";
  const p = approx ? "≈" : "";
  switch (fmt) {
    case "cny":
    case "money":
      return money(v, approx);
    case "cny_pc":
      return `${p}¥${Math.round(v).toLocaleString("zh-CN")}`;
    case "pct":
      return pct(v, 1);
    case "signed":
      return signedPct(v, 1);
    case "km2":
      return `${Math.round(v).toLocaleString("zh-CN")} km²`;
    case "float":
      return `${p}${v.toFixed(1)}`;
    case "temp":
      return `${v.toFixed(1)}°C`;
    case "ratio":
      return `${p}${v.toFixed(2)}`;
    case "int":
      return `${p}${compact(v)}`;
    default:
      return `${p}${Math.round(v).toLocaleString("zh-CN")}`;
  }
}
