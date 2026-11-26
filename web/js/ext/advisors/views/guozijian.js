// 国子监 (Imperial Academy): R&D Intensity, 8,000+ University Campuses, and 7th Census Education Attainment.
import { esc, money, pct } from "../../../format.js";
import { hBarChartHtml } from "../core/charts.js";
import { renderSortableTable } from "../core/table.js";

export function renderGuozijian(data, app) {
  const rdTop = [...data.provinces].sort((a, b) => b.rd_intensity - a.rd_intensity);
  const colTop = [...data.provinces].filter((p) => p.census.college_per_100k).sort((a, b) => b.census.college_per_100k - a.census.college_per_100k);

  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">全国研发经费强度</div><div class="kv num" style="color:#4ea5a3">${pct(data.nation.stats.rd_intensity, 2)}</div></div>
      <div class="kpi-card"><div class="kl">最高研发强度省市</div><div class="kv">${esc(rdTop[0].short)} (${pct(rdTop[0].rd_intensity, 2)})</div></div>
      <div class="kpi-card"><div class="kl">入选空间高校记录</div><div class="kv num">${data.provinces.reduce((s, p) => s + p.universities, 0).toLocaleString("zh-CN")} 校区点</div></div>
      <div class="kpi-card"><div class="kl">双一流/顶尖高校样本</div><div class="kv num">${data.wonders.top_universities.length} 所</div></div>
    </div>
    <div class="exp-split">
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">研发 (R&D) 经费投入强度十强</div>
        ${hBarChartHtml(rdTop.map((p) => ({ label: p.short, value: p.rd_intensity * 100, attr: `data-fly-prov="${esc(p.adcode)}"` })), {
          color: "#4ea5a3", fmtVal: (v) => `${v.toFixed(2)}%`,
        })}
      </div>
      <div class="adv-chart-card">
        <div class="section-title" style="margin-top:0">七普每十万人口大专以上受教育人数</div>
        ${hBarChartHtml(colTop.map((p) => ({ label: p.short, value: p.census.college_per_100k })), {
          color: "#6ba266", fmtVal: (v) => `${Math.round(v).toLocaleString("zh-CN")} 人`,
        })}
      </div>
    </div>
    <div id="gzjTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      el.querySelectorAll("[data-fly-prov]").forEach((n) => n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.flyProv); }));
      renderSortableTable(el.querySelector("#gzjTableBox"), {
        initialSortKey: "rd_100m",
        columns: [
          { key: "name", label: "重点高校 / 学府", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "city", label: "驻地城市" },
          { key: "tier", label: "序列" },
          { key: "rd_100m", label: "年度科研预算参考", render: (v) => money(v * 1e8) },
        ],
        rows: data.wonders.top_universities.map((u) => ({ ...u, id: u.id })),
        onRowClick: (r) => { app.closeModal(); app.flyToCell(r.cell, 1.8); },
      });
    },
  };
}
