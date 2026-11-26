// Clean Canvas / SVG chart helpers for Cabinet Advisors.
import { esc } from "../../../format.js";

export function hBarChartHtml(rows, { color = "#459b99", fmtVal = (v) => String(v), maxItems = 12 } = {}) {
  const list = rows.slice(0, maxItems);
  const maxV = Math.max(1e-9, ...list.map((r) => Math.abs(r.value || 0)));
  return `
    <div style="display:flex;flex-direction:column;gap:5px">
      ${list.map((r) => {
        const w = Math.max(2, (Math.abs(r.value || 0) / maxV) * 100);
        return `
          <div style="display:grid;grid-template-columns:110px 1fr 90px;align-items:center;gap:8px;font-size:11.5px;cursor:pointer" ${r.attr || ""}>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink)">${esc(r.label)}</span>
            <div style="height:10px;background:rgba(255,255,255,0.06);border-radius:4px;overflow:hidden">
              <div style="width:${w.toFixed(1)}%;height:100%;background:${r.color || color};border-radius:4px"></div>
            </div>
            <span class="num" style="text-align:right;color:var(--gold-bright)">${esc(fmtVal(r.value))}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}
