// 司农 (Ministry of Agriculture): 2024 Grain Production, Primary Sector Output & MODIS Cropland/Forest Cover.
import { compact, esc, money } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderSinong(data, app) {
  const grainTop = [...data.provinces].filter((p) => p.grain_10kt != null).sort((a, b) => b.grain_10kt - a.grain_10kt);
  const forestTop = [...data.provinces].sort((a, b) => b.terrain.forest_pct - a.terrain.forest_pct);

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">2024 全国粮食总产量</div><div class="kv num" style="color:#7bb661">${compact(data.nation.stats.grain_10kt * 1e4)} 吨</div></div>
      <div class="kpi-card"><div class="kl">第一产业总增加值</div><div class="kv num">${money(data.nation.stats.primary_100m * 1e8)}</div></div>
      <div class="kpi-card"><div class="kl">全国第一产粮大省</div><div class="kv">${esc(grainTop[0].short)} (${grainTop[0].grain_10kt.toLocaleString("zh-CN")} 万吨)</div></div>
      <div class="kpi-card"><div class="kl">林草覆盖最高省份</div><div class="kv">${esc(forestTop[0].short)} (${forestTop[0].terrain.forest_pct}%)</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">2024 粮食产量十强省份 (万吨)</div>
        ${hBarChartHtml(grainTop.map((p) => ({ label: p.short, value: p.grain_10kt, attr: `data-fly-prov="${esc(p.adcode)}"` })), {
          color: "#7bb661", fmtVal: (v) => `${Math.round(v).toLocaleString("zh-CN")} 万吨`,
        })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">MODIS 森林覆盖占比前列省份</div>
        ${hBarChartHtml(forestTop.map((p) => ({ label: p.short, value: p.terrain.forest_pct })), {
          color: "#3b8464", fmtVal: (v) => `${v.toFixed(1)}%`,
        })}
      </div>
    </div>
    <div id="sinongTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      el.querySelectorAll("[data-fly-prov]").forEach((n) => n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.flyProv); }));
      renderSortableTable(el.querySelector("#sinongTableBox"), {
        initialSortKey: "grain_10kt",
        columns: [
          { key: "short", label: "省区市", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "grain_10kt", label: "粮食产量(万吨)", render: (v) => (v != null ? v.toLocaleString("zh-CN") : "–") },
          { key: "p1_100m", label: "一产增加值", render: (v) => money(v * 1e8) },
          { key: "crop_pct", label: "MODIS耕地%", render: (v) => `${v}%` },
          { key: "forest_pct", label: "MODIS林地%", render: (v) => `${v}%` },
        ],
        rows: data.provinces.map((p) => ({
          id: p.adcode, short: p.short, grain_10kt: p.grain_10kt, p1_100m: p.p1_100m,
          crop_pct: p.terrain.crop_pct, forest_pct: p.terrain.forest_pct,
        })),
        onRowClick: (r) => { app.closeModal(); app.focusProvince(r.id); },
      });
    },
  };
}
