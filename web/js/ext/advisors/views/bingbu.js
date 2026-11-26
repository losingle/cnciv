// 兵部 (Ministry of Works & Strategic Projects): 20 National Mega-Projects, Spaceports, Hydro & UHV.
import { esc } from "../../../format.js";
import { renderSortableTable } from "../core/table.js";

export function renderBingbu(data, app) {
  const { projects, by_category, categories } = data.projects;
  const html = `
    <div class="adv-kpis">
      <div class="kpi-card"><div class="kl">收录超级工程与重器</div><div class="kv num" style="color:#e57558">${projects.length} 项</div></div>
      <div class="kpi-card"><div class="kl">四大航天发射场</div><div class="kv num">${by_category.space || 0} 座 (酒泉/太原/西昌/文昌)</div></div>
      <div class="kpi-card"><div class="kl">大科学装置与四代核电</div><div class="kv num">${by_category.science || 0} 座 (FAST/EAST/散裂/石岛湾)</div></div>
      <div class="kpi-card"><div class="kl">千万千瓦巨型水电群</div><div class="kv num">${by_category.hydro || 0} 座 (三峡/白鹤滩等)</div></div>
    </div>
    <div id="bingbuTableBox"></div>
  `;
  return {
    html,
    mount(el) {
      renderSortableTable(el.querySelector("#bingbuTableBox"), {
        initialSortKey: "province",
        columns: [
          { key: "name", label: "国家重大工程 / 装置名称", render: (v) => `<strong>${esc(v)}</strong>` },
          { key: "category_label", label: "工程领域" },
          { key: "province", label: "所在省区" },
          { key: "detail", label: "工程亮点" },
        ],
        rows: projects.map((p) => ({ ...p, color: categories[p.category]?.color })),
        onRowClick: (r) => {
          app.closeModal();
          app.flyToCell(r.cell, 1.5);
          app.focusSpecial("project", r);
        },
      });
    },
  };
}
