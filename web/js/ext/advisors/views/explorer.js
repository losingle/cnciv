// 舆图探索器 (Interactive Multi-Scale Explorer): Switch between 34 Provinces, 370 Cities & 2,875 Counties,
// with Canvas 2D scatter plot drag-box brushing linked two-way to the map hex highlights & sortable table!
import { compact, esc, money } from "../../../format.js";
import { getEntityProfile } from "../../../ui/compare.js";
import { renderSortableTable } from "../core/table.js";

const METRICS = [
  { key: "gdp_100m", label: "GDP (亿元)", fmt: (v) => (v != null ? `${v.toFixed(1)}亿` : "–"), logDefault: true },
  { key: "pop", label: "常住人口", fmt: (v) => compact(v), logDefault: true },
  { key: "gdp_per_capita", label: "人均 GDP (元)", fmt: (v) => (v != null ? `¥${Math.round(v).toLocaleString("zh-CN")}` : "–"), logDefault: true },
  { key: "civ_score", label: "综合文明评分", fmt: (v) => (v != null ? `${v.toFixed(1)}分` : "–") },
  { key: "pop_density", label: "人口密度 (/km²)", fmt: (v) => (v != null ? Math.round(v).toLocaleString("zh-CN") : "–"), logDefault: true },
  { key: "pop_growth_5y", label: "5年人口增速 (%)", fmt: (v) => (v != null ? `${v > 0 ? "+" : ""}${v.toFixed(1)}%` : "–") },
  { key: "age_65_pct", label: "65+ 老龄化率 (%)", fmt: (v) => (v != null ? `${v.toFixed(1)}%` : "–") },
  { key: "college_pct", label: "大专及以上学历", fmt: (v) => (v != null ? `${(v * 100).toFixed(1)}%` : "–") },
  { key: "schooling_yrs", label: "平均受教育年限", fmt: (v) => (v != null ? `${v.toFixed(2)}年` : "–") },
  { key: "tertiary_share", label: "第三产业占比 (%)", fmt: (v) => (v != null ? `${v.toFixed(1)}%` : "–") },
  { key: "transport_idx", label: "立体交通指数", fmt: (v) => (v != null ? v.toFixed(1) : "–") },
  { key: "clean_pct", label: "清洁电力占比 (%)", fmt: (v) => (v != null ? `${v.toFixed(1)}%` : "–") },
  { key: "nightlight", label: "夜间灯光 (DN)", fmt: (v) => (v != null ? v.toFixed(1) : "–") },
  { key: "elev_m", label: "海拔 (m)", fmt: (v) => (v != null ? `${Math.round(v)}m` : "–") },
  { key: "power_mw", label: "电力装机 (MW)", fmt: (v) => (v != null ? Math.round(v).toLocaleString("zh-CN") : "–"), logDefault: true },
  { key: "universities_n", label: "高校点位数", fmt: (v) => String(Math.round(v || 0)) },
  { key: "area_km2", label: "区域面积 (km²)", fmt: (v) => (v != null ? `${Math.round(v).toLocaleString("zh-CN")}` : "–"), logDefault: true },
];

export function renderExplorer(data, app) {
  let scale = "county"; // province | city | county
  let xKey = "pop_density";
  let yKey = "gdp_per_capita";
  let filterText = "";
  let brushedIds = new Set();

  function rowsForScale() {
    if (scale === "province") {
      return data.provinces.map((p) => {
        const prof = getEntityProfile("province", p.adcode, data);
        return {
          id: p.adcode, name: p.short, parent: p.capital, kind: "省级",
          cell: p.center_cell, cells: null,
          gdp_100m: p.gdp_100m, pop: p.pop_10k * 1e4, gdp_per_capita: p.gdp_per_capita || 0,
          pop_density: (p.pop_10k * 1e4) / Math.max(1, p.area_km2),
          nightlight: p.nightlight_mean || 0, elev_m: p.terrain.mean_elev_m,
          power_mw: p.power_mw, universities_n: p.universities, area_km2: p.area_km2,
          civ_score: prof?.civ_score ?? null, college_pct: prof?.college_pct ?? null,
          schooling_yrs: prof?.schooling_yrs ?? null, transport_idx: prof?.transport_idx ?? null,
          tertiary_share: prof?.tertiary_share ?? null, clean_pct: prof?.clean_pct ?? null,
          age_65_pct: prof?.age_65_pct ?? null, pop_growth_5y: prof?.pop_growth_5y ?? null,
          est: false,
        };
      });
    }
    if (scale === "city") {
      return data.cities.map((c) => {
        const prof = getEntityProfile("city", c.adcode, data);
        return {
          id: c.adcode, name: c.short, parent: c.province, kind: c.tier === 1 ? "一线市" : "城市",
          cell: c.cell,
          gdp_100m: c.gdp_100m, pop: c.pop, gdp_per_capita: c.gdp_per_capita || 0,
          pop_density: c.pop / Math.max(1, c.area_km2),
          nightlight: c.nightlight || 0, elev_m: c.elev_m,
          power_mw: c.power_mw, universities_n: c.universities, area_km2: c.area_km2,
          civ_score: prof?.civ_score ?? null, college_pct: prof?.college_pct ?? null,
          schooling_yrs: prof?.schooling_yrs ?? null, transport_idx: prof?.transport_idx ?? null,
          tertiary_share: prof?.tertiary_share ?? null, clean_pct: prof?.clean_pct ?? null,
          age_65_pct: prof?.age_65_pct ?? null, pop_growth_5y: prof?.pop_growth_5y ?? null,
          est: !!c.gdp_estimated,
        };
      });
    }
    return data.counties.map((co) => ({
      id: co.adcode, name: co.name, parent: `${co.prov_name}·${co.city_name}`, kind: co.kind,
      cell: co.cell, idx: co.idx,
      gdp_100m: co.gdp_100m, pop: co.pop, gdp_per_capita: co.gdp_per_capita,
      pop_density: co.pop_density, nightlight: co.nightlight, elev_m: co.elev_m,
      power_mw: co.power_mw, universities_n: co.universities_n, area_km2: co.area_km2,
      civ_score: co.civ_score ?? null, college_pct: co.college_pct ?? null,
      schooling_yrs: co.schooling_yrs ?? null, transport_idx: co.transport_idx ?? null,
      tertiary_share: co.tertiary_share ?? null, clean_pct: co.clean_pct ?? null,
      age_65_pct: co.age_65_pct ?? null, pop_growth_5y: co.pop_growth_5y ?? null,
      est: !!co.gdp_estimated,
    }));
  }

  const html = `
    <div class="exp-controls">
      <div class="exp-seg" id="expScaleSeg">
        <button data-sc="province">省级 (${data.provinces.length})</button>
        <button data-sc="city">地级市 (${data.cities.length})</button>
        <button class="active" data-sc="county">区县 (${data.counties.length.toLocaleString("zh-CN")})</button>
      </div>
      <label>X轴 <select id="expX" class="exp-select">${METRICS.map((m) => `<option value="${m.key}" ${m.key === xKey ? "selected" : ""}>${m.label}</option>`).join("")}</select></label>
      <label>Y轴 <select id="expY" class="exp-select">${METRICS.map((m) => `<option value="${m.key}" ${m.key === yKey ? "selected" : ""}>${m.label}</option>`).join("")}</select></label>
      <input id="expFilter" class="search-input" style="max-width:190px;height:28px" placeholder="过滤名称/所属省市…" />
      <button id="expClearBrush" class="tiny-btn hidden" style="padding:4px 8px">清除框选并同步地图</button>
    </div>

    <div class="exp-split">
      <div>
        <div class="section-title" style="margin-top:0">
          <span>关系散点图 (在图上拖拽框选 → 联动高亮地图区县)</span>
          <span id="expBrushCount" style="font-size:11px;color:var(--gold-bright)"></span>
        </div>
        <canvas id="expScatterCanvas" width="520" height="320"></canvas>
      </div>
      <div id="expTableContainer"></div>
    </div>
  `;

  return {
    html,
    mount(el) {
      const scCanvas = el.querySelector("#expScatterCanvas");
      const tableBox = el.querySelector("#expTableContainer");
      const clearBtn = el.querySelector("#expClearBrush");
      const countLabel = el.querySelector("#expBrushCount");

      function filteredRows() {
        const all = rowsForScale();
        if (!filterText) return all;
        const q = filterText.toLowerCase();
        return all.filter((r) => r.name.toLowerCase().includes(q) || r.parent.toLowerCase().includes(q));
      }

      function syncMapHighlight(activeRows) {
        if (brushedIds.size === 0) {
          app.setHighlight(null);
          countLabel.textContent = `${activeRows.length.toLocaleString("zh-CN")} 单元`;
          clearBtn.classList.add("hidden");
          return;
        }
        const cells = new Set();
        const picked = activeRows.filter((r) => brushedIds.has(r.id));
        if (scale === "county") {
          const pickedIdx = new Set(picked.map((r) => r.idx));
          const cArr = data.world.county;
          for (let i = 0; i < cArr.length; i++) if (pickedIdx.has(cArr[i])) cells.add(i);
          for (const r of picked) if (r.cell >= 0) cells.add(r.cell);
        } else if (scale === "province") {
          const pickedAd = new Set(picked.map((r) => data.provByAd.get(r.id)?.idx));
          const ow = data.world.owner;
          for (let i = 0; i < ow.length; i++) if (pickedAd.has(ow[i])) cells.add(i);
        } else {
          for (const r of picked) if (r.cell >= 0) cells.add(r.cell);
        }
        app.setHighlight(cells, scale);
        countLabel.textContent = `已框选 ${picked.length} 项（已联动高亮地图 ${cells.size} 格）`;
        clearBtn.classList.remove("hidden");
      }

      const finVal = (v) => typeof v === "number" && Number.isFinite(v);

      function drawAndBind() {
        const rows = filteredRows();
        const xm = METRICS.find((m) => m.key === xKey) || METRICS[0];
        const ym = METRICS.find((m) => m.key === yKey) || METRICS[2];
        const useLogX = !!xm.logDefault;
        const useLogY = !!ym.logDefault;
        const tx = (v) => (useLogX ? Math.log1p(Math.max(0, v || 0)) : (v || 0));
        const ty = (v) => (useLogY ? Math.log1p(Math.max(0, v || 0)) : (v || 0));

        const pts = rows.filter((r) => finVal(r[xKey]) && finVal(r[yKey])).map((r) => ({ r, xv: tx(r[xKey]), yv: ty(r[yKey]) }));
        const xs = pts.map((p) => p.xv).sort((a, b) => a - b);
        const ys = pts.map((p) => p.yv).sort((a, b) => a - b);
        const q = (arr, t) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(t * (arr.length - 1))))] ?? 0;
        const minX = q(xs, 0.01), maxX = Math.max(minX + 1e-6, q(xs, 0.99));
        const minY = q(ys, 0.01), maxY = Math.max(minY + 1e-6, q(ys, 0.99));

        const W = scCanvas.width, H = scCanvas.height;
        const padL = 46, padR = 16, padT = 20, padB = 32;
        const pw = W - padL - padR, ph = H - padT - padB;
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const toPx = (v) => padL + clamp((v - minX) / (maxX - minX), 0, 1) * pw;
        const toPy = (v) => padT + ph - clamp((v - minY) / (maxY - minY), 0, 1) * ph;

        for (const p of pts) { p.sx = toPx(p.xv); p.sy = toPy(p.yv); }

        function renderScatter(dragBox = null) {
          const ctx = scCanvas.getContext("2d");
          ctx.clearRect(0, 0, W, H);
          ctx.fillStyle = "#0b171d";
          ctx.fillRect(0, 0, W, H);

          // Axes
          ctx.strokeStyle = "rgba(214,177,98,0.22)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padL, padT);
          ctx.lineTo(padL, padT + ph);
          ctx.lineTo(padL + pw, padT + ph);
          ctx.stroke();

          ctx.fillStyle = "#9b927d";
          ctx.font = "11px sans-serif";
          ctx.fillText(`${xm.label}${useLogX ? " [对数]" : ""}`, padL + pw / 2 - 40, H - 8);
          ctx.fillText(ym.label, 8, 12);

          const hasBrush = brushedIds.size > 0;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const inSel = brushedIds.has(p.r.id);
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, inSel ? 3.8 : scale === "county" ? 2.1 : 3.6, 0, Math.PI * 2);
            ctx.fillStyle = inSel
              ? "#f5db94"
              : hasBrush
                ? "rgba(69,155,153,0.16)"
                : "rgba(91,164,117,0.62)";
            ctx.fill();
            if (inSel) {
              ctx.strokeStyle = "#c63d2d";
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }

          if (dragBox) {
            ctx.fillStyle = "rgba(245, 219, 148, 0.14)";
            ctx.strokeStyle = "#f5db94";
            ctx.lineWidth = 1.4;
            ctx.fillRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h);
            ctx.strokeRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h);
          }
        }

        renderScatter();
        syncMapHighlight(rows);

        const tableRows = brushedIds.size > 0 ? rows.filter((r) => brushedIds.has(r.id)) : rows;
        const extraCol = !["gdp_100m", "pop", "gdp_per_capita"].includes(yKey)
          ? { key: ym.key, label: ym.label, render: (v) => ym.fmt(v) }
          : { key: "civ_score", label: "综合文明", render: (v) => (finVal(v) ? `${v.toFixed(1)}分` : "–") };
        renderSortableTable(tableBox, {
          initialSortKey: "gdp_100m",
          selectedSet: brushedIds,
          columns: [
            { key: "name", label: "名称", render: (v, r) => `<strong>${esc(v)}</strong><br/><small style="color:var(--ink-dim)">${esc(r.parent)}</small>` },
            { key: "gdp_100m", label: "GDP", render: (v, r) => money(v * 1e8, r.est) },
            { key: "pop", label: "人口", render: (v) => compact(v) },
            { key: "gdp_per_capita", label: "人均GDP", render: (v) => `¥${Math.round(v).toLocaleString("zh-CN")}` },
            extraCol,
          ],
          rows: tableRows,
          onRowClick: (r) => {
            app.closeModal();
            if (scale === "province") app.focusProvince(r.id);
            else if (scale === "city") app.focusCity(r.id);
            else app.focusCounty(r.id);
          },
        });

        // Drag-box brushing
        let sx0 = null, sy0 = null;
        scCanvas.onmousedown = (e) => {
          const rect = scCanvas.getBoundingClientRect();
          sx0 = (e.clientX - rect.left) * (W / rect.width);
          sy0 = (e.clientY - rect.top) * (H / rect.height);
          const onMove = (ev) => {
            const cx = (ev.clientX - rect.left) * (W / rect.width);
            const cy = (ev.clientY - rect.top) * (H / rect.height);
            renderScatter({ x: Math.min(sx0, cx), y: Math.min(sy0, cy), w: Math.abs(cx - sx0), h: Math.abs(cy - sy0) });
          };
          const onUp = (ev) => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            const cx = (ev.clientX - rect.left) * (W / rect.width);
            const cy = (ev.clientY - rect.top) * (H / rect.height);
            if (Math.hypot(cx - sx0, cy - sy0) < 6) {
              brushedIds.clear();
            } else {
              const x0 = Math.min(sx0, cx), x1 = Math.max(sx0, cx);
              const y0 = Math.min(sy0, cy), y1 = Math.max(sy0, cy);
              brushedIds = new Set(pts.filter((p) => p.sx >= x0 && p.sx <= x1 && p.sy >= y0 && p.sy <= y1).map((p) => p.r.id));
            }
            drawAndBind();
          };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        };
      }

      el.querySelectorAll("#expScaleSeg button").forEach((btn) => {
        btn.addEventListener("click", () => {
          scale = btn.dataset.sc;
          brushedIds.clear();
          el.querySelectorAll("#expScaleSeg button").forEach((b) => b.classList.toggle("active", b === btn));
          drawAndBind();
        });
      });
      el.querySelector("#expX").addEventListener("change", (e) => { xKey = e.target.value; drawAndBind(); });
      el.querySelector("#expY").addEventListener("change", (e) => { yKey = e.target.value; drawAndBind(); });
      el.querySelector("#expFilter").addEventListener("input", (e) => { filterText = e.target.value.trim(); drawAndBind(); });
      clearBtn.addEventListener("click", () => { brushedIds.clear(); drawAndBind(); });

      drawAndBind();
    },
  };
}
