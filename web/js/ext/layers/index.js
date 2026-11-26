// Layer Toggle Bar extension: segmented bronze scroll ribbon with glowing diamond indicators.
import { esc } from "../../format.js";

export function initLayerBarExtension(app) {
  const bar = document.getElementById("layerBar");
  if (!bar) return;

  function render() {
    bar.innerHTML = app.layerRegistry.layers.map((l) => `
      <button class="layer-chip ${l.on ? "on" : ""}" data-layer-id="${esc(l.id)}" title="${esc(l.tip || "")}">
        <i class="layer-dot" aria-hidden="true"></i>
        <span>${esc(l.label)}</span>
      </button>
    `).join("");

    bar.querySelectorAll("[data-layer-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        app.layerRegistry.toggle(btn.dataset.layerId);
        app.renderer.requestDraw();
        render();
      });
    });
  }

  render();
  return { refresh: render };
}
