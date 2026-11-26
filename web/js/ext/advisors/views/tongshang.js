// 通商 (Ministry of Commerce & UHV Corridors): 40 Major Inter-City Trade, Yangtze Shipping & Power Flows.
import { esc, money } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderTongshang(data, app) {
  const { routes, modes, total_value_100m } = data.trade;
  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">国家级重点城际走廊</div><div class="kv num" style="color:#dfc053">${routes.length} 条</div></div>
      <div class="kpi-card"><div class="kl">走廊年货运与流通规模参考</div><div class="kv num">${money(total_value_100m * 1e8, true)}</div></div>
      <div class="kpi-card"><div class="kl">第一黄金贸易线</div><div class="kv">${esc(routes[0]?.corridor || "京沪黄金大通道")}</div></div>
      <div class="kpi-card"><div class="kl">提示</div><div class="kv" style="font-size:12px">点击下方商路自动飞往并开启商路网层</div></div>
    </div>
    <div class="adv-chart-card">
      <div class="section-title" style="margin-top:0">城际商贸与西电东送通道十强</div>
      ${hBarChartHtml(routes.slice(0, 10).map((r) => ({ label: `${r.from}⇄${r.to}`, value: r.value_100m, color: modes[r.mode]?.color })), {
        fmtVal: (v) => `${v.toLocaleString("zh-CN")} 亿规模指数`,
      })}
    </div>
    <div id="tsTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      renderSortableTable(el.querySelector("#tsTableBox"), {
        initialSortKey: "value_100m",
        columns: [
          { key: "corridor", label: "通道名称", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "from", label: "枢纽甲" },
          { key: "to", label: "枢纽乙" },
          { key: "mode_label", label: "运输方式" },
          { key: "value_100m", label: "流通规模参考" },
        ],
        rows: routes.map((r) => ({ ...r, mode_label: modes[r.mode]?.label || r.mode })),
        onRowClick: (r) => {
          app.layerRegistry.set("trade", true);
          app.closeModal();
          app.flyToCell(r.from_cell, 0.7);
        },
      });
    },
  };
}
