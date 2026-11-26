// Shared UI badge & crisp SVG icon HTML helpers.
import { ICONS } from "../icons.js";

export function iconSvg(name) {
  return ICONS[name] || "";
}

export function uiIcon(name, extraClass = "", color = "") {
  const svg = ICONS[name] || "";
  if (!svg) return "";
  const style = color ? ` style="color:${color}"` : "";
  return `<span class="ui-ico ${extraClass}" aria-hidden="true"${style}>${svg}</span>`;
}

export function yieldPill(y, valText) {
  return `
    <div class="kpi-card">
      <div class="kl">${uiIcon(y.key || y.id, "kl-ico", y.color)}<span>${y.label} <span style="opacity:.65">(${y.en})</span></span></div>
      <div class="kv num" style="color:${y.color}">${valText}</div>
    </div>
  `;
}
