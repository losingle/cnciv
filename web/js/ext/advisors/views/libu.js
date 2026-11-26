// 礼部 (Ministry of Rites): 61 UNESCO World Heritage Sites, 5 National Parks, 15 Wonders & 370+ 5A Scenic Areas.
import { esc } from "../../../format.js";
import { renderSortableTable } from "../core/table.js";

export function renderLibu(data, app) {
  const { landmarks, unesco, scenic_5a } = data.wonders;
  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">UNESCO 世界遗产</div><div class="kv num" style="color:#b47ec8">${unesco.length} 处</div></div>
      <div class="kpi-card"><div class="kl">首批国家公园</div><div class="kv num">${landmarks.filter((l) => l.kind === "national_park").length} 座</div></div>
      <div class="kpi-card"><div class="kl">国家 5A 级旅游景区</div><div class="kv num">${scenic_5a.length} 处</div></div>
      <div class="kpi-card"><div class="kl">重点中华名胜奇观</div><div class="kv num">${landmarks.length} 处</div></div>
    </div>
    <div id="libuTableBox"></div>
  `;

  return {
    html,
    mount(el) {
      renderSortableTable(el.querySelector("#libuTableBox"), {
        initialSortKey: "year",
        columns: [
          { key: "name", label: "世界遗产 / 奇观名称", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "category", label: "类别" },
          { key: "province", label: "所在省区" },
          { key: "year", label: "申遗年份", render: (v) => (v ? String(v) : "–") },
        ],
        rows: [
          ...landmarks.map((l) => ({ id: `lm:${l.id}`, cell: l.cell, name: l.name, category: l.kind === "national_park" ? "国家公园" : "重点奇观", province: l.province, year: 2024, item: l })),
          ...unesco.map((u) => ({ id: `whc:${u.id}`, cell: u.cell, name: u.name, category: `UNESCO ${u.category}`, province: u.province, year: u.year, item: u })),
        ],
        onRowClick: (r) => {
          app.closeModal();
          app.flyToCell(r.cell, 1.5);
          app.focusSpecial("wonder", r.item);
        },
      });
    },
  };
}
