// 度支 (Ministry of Finance): National/Provincial/City GDP, Per Capita Output, and Disposable Income.
import { compact, esc, money } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderDuzhi(data, app) {
  const citiesTop = data.cities.slice(0, 12);
  const pcTop = [...data.provinces].sort((a, b) => (b.gdp_per_capita || 0) - (a.gdp_per_capita || 0));
  const nat = data.nation.stats;

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">2024 全国 GDP</div><div class="kv num" style="color:#e5be53">${money(nat.gdp_100m * 1e8)}</div></div>
      <div class="kpi-card"><div class="kl">全国人均可支配收入</div><div class="kv num">¥${nat.disposable_income.toLocaleString("zh-CN")}</div></div>
      <div class="kpi-card"><div class="kl">万亿 GDP 城市数量</div><div class="kv num">${data.cities.filter((c) => c.gdp_100m >= 10000).length} 座</div></div>
      <div class="kpi-card"><div class="kl">守恒区县总数</div><div class="kv num">${data.counties.length.toLocaleString("zh-CN")} 个</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">全国城市 GDP 十二强 (2024公报)</div>
        ${hBarChartHtml(citiesTop.map((c) => ({ label: c.short, value: c.gdp_100m * 1e8, attr: `data-fly-city="${esc(c.adcode)}"` })), {
          color: "#d6b162", fmtVal: (v) => money(v),
        })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">省级人均 GDP 前列</div>
        ${hBarChartHtml(pcTop.map((p) => ({ label: p.short, value: p.gdp_per_capita || 0, attr: `data-fly-prov="${esc(p.adcode)}"` })), {
          color: "#4ea5a3", fmtVal: (v) => `¥${Math.round(v).toLocaleString("zh-CN")}`,
        })}
      </div>
    </div>
    <div id="duzhiTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      el.querySelectorAll("[data-fly-city]").forEach((n) => n.addEventListener("click", () => { app.closeModal(); app.focusCity(n.dataset.flyCity); }));
      el.querySelectorAll("[data-fly-prov]").forEach((n) => n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.flyProv); }));
      renderSortableTable(el.querySelector("#duzhiTableBox"), {
        initialSortKey: "gdp_100m",
        columns: [
          { key: "short", label: "城市", render: (v, r) => `<strong>${esc(v)}</strong> <small style="color:var(--ink-dim)">${esc(r.province)}</small>` },
          { key: "gdp_100m", label: "GDP (≈估算标示)", render: (v, r) => money(v * 1e8, !!r.gdp_estimated) },
          { key: "gdp_per_capita", label: "人均 GDP", render: (v) => `¥${(v || 0).toLocaleString("zh-CN")}` },
          { key: "income_est", label: "估算收入", render: (v) => `≈¥${(v || 0).toLocaleString("zh-CN")}` },
          { key: "pop", label: "人口(≈)", render: (v) => `≈${compact(v)}` },
        ],
        rows: data.cities.map((c) => ({ ...c, id: c.adcode })),
        onRowClick: (r) => { app.closeModal(); app.focusCity(r.id); },
      });
    },
  };
}
