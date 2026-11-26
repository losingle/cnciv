// 驿传 (Ministry of Transport): 49 MOT Coastal/River Ports, 42 CAAC Airports, and 20 HSR Corridors.
import { esc } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderYichuan(data, app) {
  const { ports, airports, hsr_lines, summary } = data.infrastructure;
  const apTop = airports.filter((a) => a.pax_10k).slice(0, 12);

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">交通运输部亿吨大港名录</div><div class="kv num" style="color:#4ea5a3">${summary.ports} 座港口</div></div>
      <div class="kpi-card"><div class="kl">全国民用运输机场</div><div class="kv num">${summary.airports} 座 (${summary.caac_top_airports}重点统计)</div></div>
      <div class="kpi-card"><div class="kl">八纵八横高铁大通道</div><div class="kv num">${summary.hsr_corridors} 条走廊</div></div>
      <div class="kpi-card"><div class="kl">全球第一货物吞吐大港</div><div class="kv">${esc(ports[0]?.name || "宁波舟山港")} (${ports[0]?.tonnage_mt || 1377}百万吨)</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">港口货物吞吐量十强 (2024 百万吨)</div>
        ${hBarChartHtml(ports.slice(0, 10).map((pt) => ({ label: pt.name, value: pt.tonnage_mt })), {
          color: "#3d8792", fmtVal: (v) => `${v.toLocaleString("zh-CN")} Mt`,
        })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">民航机场旅客吞吐量十二强 (2024 万人次)</div>
        ${hBarChartHtml(apTop.map((a) => ({ label: `${a.city}(${a.iata})`, value: a.pax_10k })), {
          color: "#d8a446", fmtVal: (v) => `${v.toLocaleString("zh-CN")} 万人`,
        })}
      </div>
    </div>
    <div id="ycTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      renderSortableTable(el.querySelector("#ycTableBox"), {
        initialSortKey: "tonnage_mt",
        columns: [
          { key: "name", label: "港口名称", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "city", label: "城市" },
          { key: "kind", label: "类型", render: (v) => (v === "coastal" ? "海港" : "河港") },
          { key: "tonnage_mt", label: "吞吐量(百万吨)" },
          { key: "teu_10k", label: "集装箱(万标箱)" },
        ],
        rows: ports,
        onRowClick: (r) => { app.closeModal(); app.flyToCell(r.cell, 1.5); },
      });
    },
  };
}
