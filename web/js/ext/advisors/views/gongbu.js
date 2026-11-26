// 工部 (Ministry of Works): Secondary manufacturing output, WRI power capacity & clean energy transition.
import { esc, money } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderGongbu(data, app) {
  const resSum = data.resources.summary;
  const provByPwr = [...data.provinces].sort((a, b) => b.power_mw - a.power_mw);
  const fuelRows = Object.entries(resSum.by_fuel_mw || {}).map(([k, mw]) => ({
    label: data.resources.types[k]?.label || k,
    value: mw,
    color: data.resources.types[k]?.color || "#d88d42",
  }));

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">全国第二产业增加值</div><div class="kv num" style="color:#d88d42">${money(data.nation.stats.secondary_100m * 1e8)}</div></div>
      <div class="kpi-card"><div class="kl">WRI 收录中国电厂</div><div class="kv num">${(resSum.total_plants || 0).toLocaleString("zh-CN")} 座</div></div>
      <div class="kpi-card"><div class="kl">WRI 合计装机样本</div><div class="kv num">${Math.round((resSum.total_mw || 0) / 1000).toLocaleString("zh-CN")} GW</div></div>
      <div class="kpi-card"><div class="kl">战略能源与矿产基地</div><div class="kv num">18 处</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">能源装机结构 (WRI 全球电厂库中国子集)</div>
        ${hBarChartHtml(fuelRows, { fmtVal: (v) => `${Math.round(v).toLocaleString("zh-CN")} MW` })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">省级电力装机与二产重镇</div>
        ${hBarChartHtml(provByPwr.map((p) => ({ label: p.short, value: p.power_mw, attr: `data-fly-prov="${esc(p.adcode)}"` })), {
          color: "#459b99", fmtVal: (v) => `${Math.round(v).toLocaleString("zh-CN")} MW`,
        })}
      </div>
    </div>
    <div id="gongbuTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      el.querySelectorAll("[data-fly-prov]").forEach((n) => n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.flyProv); }));
      renderSortableTable(el.querySelector("#gongbuTableBox"), {
        initialSortKey: "p2_100m",
        columns: [
          { key: "short", label: "省区市", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "p2_100m", label: "第二产业增加值", render: (v) => money(v * 1e8) },
          { key: "power_mw", label: "WRI装机(MW)", render: (v) => Math.round(v).toLocaleString("zh-CN") },
          { key: "clean_mw", label: "清洁能源(MW)", render: (v) => Math.round(v).toLocaleString("zh-CN") },
          { key: "clean_pct", label: "清洁占比", render: (v) => `${v}%` },
        ],
        rows: data.provinces.map((p) => ({ ...p, id: p.adcode })),
        onRowClick: (r) => { app.closeModal(); app.focusProvince(r.id); },
      });
    },
  };
}
