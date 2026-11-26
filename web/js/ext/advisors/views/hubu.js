// 户部 (Ministry of Revenue & Population): 7th Census demographics, aging, pop growth across 34 provinces & 2,844+ counties.
import { compact, esc, pct, signedPct } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderHubu(data, app) {
  const sortedPop = [...data.provinces].sort((a, b) => b.pop_10k - a.pop_10k);
  const growthTop = [...data.provinces].filter((p) => p.pop_growth_5y != null).sort((a, b) => b.pop_growth_5y - a.pop_growth_5y);
  const agingTop = [...data.provinces].filter((p) => p.census.age_65_plus != null).sort((a, b) => b.census.age_65_plus - a.census.age_65_plus);
  const nat = data.nation.stats;

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">全国常住人口 (2024)</div><div class="kv num">${compact(nat.pop_10k * 1e4)}</div></div>
      <div class="kpi-card"><div class="kl">全国城镇化率</div><div class="kv num">${pct(nat.urbanization)}</div></div>
      <div class="kpi-card"><div class="kl">最高人口大省</div><div class="kv">${esc(sortedPop[0].short)} (${compact(sortedPop[0].pop_10k * 1e4)})</div></div>
      <div class="kpi-card"><div class="kl">七普老龄化最高 (65+)</div><div class="kv">${esc(agingTop[0]?.short || "–")} (${pct(agingTop[0]?.census.age_65_plus)})</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">人口规模十强省份</div>
        ${hBarChartHtml(sortedPop.map((p) => ({ label: p.short, value: p.pop_10k * 1e4, attr: `data-fly-prov="${esc(p.adcode)}"` })), {
          color: "#5ba475", fmtVal: (v) => compact(v),
        })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">2015–2020 五年人口增速前列 (WorldPop)</div>
        ${hBarChartHtml(growthTop.map((p) => ({ label: p.short, value: p.pop_growth_5y, color: p.pop_growth_5y >= 0 ? "#459b99" : "#c63d2d" })), {
          fmtVal: (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`,
        })}
      </div>
    </div>
    <div id="hubuTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      el.querySelectorAll("[data-fly-prov]").forEach((n) =>
        n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.flyProv); })
      );
      renderSortableTable(el.querySelector("#hubuTableBox"), {
        initialSortKey: "pop_10k",
        columns: [
          { key: "short", label: "省区市", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "pop_10k", label: "2024人口", render: (v) => compact(v * 1e4) },
          { key: "urbanization", label: "城镇化", render: (v) => pct(v) },
          { key: "age_65", label: "65+老龄", render: (v) => (v != null ? pct(v) : "–") },
          { key: "college", label: "大专每十万", render: (v) => (v ? v.toLocaleString("zh-CN") : "–") },
          { key: "pop_growth_5y", label: "5年增速", render: (v) => (v != null ? signedPct(v / 100) : "–") },
        ],
        rows: data.provinces.map((p) => ({
          id: p.adcode, short: p.short, pop_10k: p.pop_10k, urbanization: p.urbanization,
          age_65: p.census.age_65_plus, college: p.census.college_per_100k, pop_growth_5y: p.pop_growth_5y,
        })),
        onRowClick: (r) => { app.closeModal(); app.focusProvince(r.id); },
      });
    },
  };
}
