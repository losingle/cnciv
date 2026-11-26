// Fast sortable table controller for Cabinet Advisors & 2,844+ Explorer.
import { esc } from "../../../format.js";

export function renderSortableTable(container, { columns, rows, initialSortKey, onRowClick, selectedSet, maxRows = 300 }) {
  let sortKey = initialSortKey || columns[0].key;
  let sortDir = -1;

  function render() {
    const sorted = [...rows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "string" || typeof bv === "string") {
        return sortDir * String(av).localeCompare(String(bv), "zh-CN");
      }
      return sortDir * (av - bv);
    });
    const view = sorted.slice(0, maxRows);

    container.innerHTML = `
      <div class="adv-table-wrap">
        <table class="adv-table">
          <thead>
            <tr>
              <th>#</th>
              ${columns.map((col) => `
                <th data-sort-key="${esc(col.key)}">
                  ${esc(col.label)} ${sortKey === col.key ? (sortDir < 0 ? "▼" : "▲") : ""}
                </th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            ${view.map((r, i) => `
              <tr data-row-id="${esc(r.id)}" class="${selectedSet && selectedSet.has(r.id) ? "selected" : ""}">
                <td class="num">${i + 1}</td>
                ${columns.map((col) => `<td class="num">${col.render ? col.render(r[col.key], r) : esc(r[col.key] ?? "–")}</td>`).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      ${rows.length > maxRows ? `<div style="font-size:11px;color:var(--ink-dim);margin-top:4px">当前排序显示前 ${maxRows} 条（共 ${rows.length.toLocaleString("zh-CN")} 条，可使用散点图框选或搜索精确筛选）</div>` : ""}
    `;

    container.querySelectorAll("th[data-sort-key]").forEach((th) => {
      th.addEventListener("click", () => {
        const k = th.dataset.sortKey;
        if (sortKey === k) sortDir = -sortDir;
        else { sortKey = k; sortDir = -1; }
        render();
      });
    });

    if (onRowClick) {
      const byId = new Map(view.map((r) => [String(r.id), r]));
      container.querySelectorAll("tbody tr[data-row-id]").forEach((tr) => {
        tr.addEventListener("click", () => {
          const r = byId.get(tr.dataset.rowId);
          if (r) onRowClick(r);
        });
      });
    }
  }

  render();
  return { refresh: render };
}
