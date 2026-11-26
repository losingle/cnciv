// Left 18-Lens drawer + interactive histogram legend drag-brush.
import { esc } from "../format.js";
import { parseHex, rampColor, css } from "../color.js";
import { uiIcon } from "./icon.js";

function formatLensVal(lens, v) {
  if (v == null || !Number.isFinite(v)) return "–";
  switch (lens.format) {
    case "signed1": return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
    case "pct1": return `${v.toFixed(1)}%`;
    case "pct2": return `${v.toFixed(2)}%`;
    case "dec1": return v.toFixed(1);
    case "dec2": return v.toFixed(2);
    default: return Math.round(v).toLocaleString("zh-CN");
  }
}

export function initLensesPanel(el, app) {
  const { data, state } = app;

  el.innerHTML = `
    <div class="drawer-head">
      <h2>山川舆图 · 十八般滤镜</h2>
      <button class="icon-btn" id="closeLensDrawerBtn" title="收起">✕</button>
    </div>
    <div class="lens-scroll" id="lensListScroll">
      <div class="lens-group">
        <div class="lens-group-title">${uiIcon("terrain", "grp-ico")}<span>本底风貌</span></div>
        <button class="lens-btn ${state.lensId === "terrain" ? "active" : ""}" data-lens-id="terrain">
          <span>青绿山河全境</span>
          <span class="lens-tag-est">默认</span>
        </button>
      </div>
      ${data.lensGroups.map((g) => `
        <div class="lens-group">
          <div class="lens-group-title">${uiIcon(g.id, "grp-ico")}<span>${esc(g.label)}</span></div>
          ${data.lenses.filter((l) => l.group === g.id).map((l) => `
            <button class="lens-btn ${state.lensId === l.id ? "active" : ""}" data-lens-id="${esc(l.id)}">
              <span>${esc(l.name)}</span>
              ${l.estimated ? `<span class="lens-tag-est" title="含模型估算">≈</span>` : ""}
            </button>
          `).join("")}
        </div>
      `).join("")}
    </div>
    <div class="legend-box" id="lensLegendBox"></div>
  `;

  el.querySelector("#closeLensDrawerBtn").addEventListener("click", () => app.toggleLensDrawer(false));
  el.querySelectorAll(".lens-btn").forEach((btn) =>
    btn.addEventListener("click", () => app.selectLens(btn.dataset.lensId))
  );

  function renderLegend() {
    const box = el.querySelector("#lensLegendBox");
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    if (!lens) {
      box.innerHTML = `
        <div class="legend-head"><strong>青绿山水 · 物理地形</strong><span>25 km 六边形</span></div>
        <div class="legend-ramp" style="background:linear-gradient(90deg,#255d6e,#4e8454,#bcb056,#2b6b5c,#eef4f6)"></div>
        <div class="legend-ticks"><span>浅海</span><span>平原沃野</span><span>林区</span><span>雪峰</span></div>
        <div class="legend-desc">融合 ETOPO1 海拔、MODIS 覆被与宋代矿彩设色。任选上方专题滤镜，还可在直方图上拖拽刷选数值区间。</div>
      `;
      return;
    }

    const rampCss = `linear-gradient(90deg, ${lens.palette.join(", ")})`;
    const [d0, d1] = lens.domain;
    box.innerHTML = `
      <div class="legend-head">
        <strong>${esc(lens.name)}${lens.estimated ? " ≈" : ""}</strong>
        <span>${esc(lens.unit)}</span>
      </div>
      <canvas id="legendHistCanvas" width="224" height="52" title="在直方图上横向拖拽，即可在地图上刷选突出该区间格网"></canvas>
      <div class="legend-ramp" style="background:${rampCss}"></div>
      <div class="legend-ticks">
        <span>${formatLensVal(lens, d0)}</span>
        <span>中位 ${formatLensVal(lens, lens.median)}</span>
        <span>${formatLensVal(lens, d1)}</span>
      </div>
      ${state.brushRange ? `
        <button class="brush-clear" id="clearBrushBtn">清除刷选 (${formatLensVal(lens, state.brushRange[0])} – ${formatLensVal(lens, state.brushRange[1])})</button>
      ` : ""}
      <div class="legend-desc">${esc(lens.description)}</div>
    `;

    drawHistogram(box.querySelector("#legendHistCanvas"), lens, d0, d1, state.brushRange, app.renderer);

    const clr = box.querySelector("#clearBrushBtn");
    if (clr) clr.addEventListener("click", () => app.setBrushRange(null));
  }

  function drawHistogram(canvas, lens, d0, d1, brushRange, renderer) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const BINS = 28;
    const counts = new Array(BINS).fill(0);
    for (let i = 0; i < lens.values.length; i++) {
      const v = lens.values[i];
      if (v == null || !Number.isFinite(v)) continue;
      const t = renderer.lensNormValue(lens, v);
      const bi = Math.max(0, Math.min(BINS - 1, Math.floor(t * (BINS - 1))));
      counts[bi]++;
    }
    const maxC = Math.max(1, ...counts);
    const stops = lens.palette.map(parseHex);
    const bw = w / BINS;

    for (let b = 0; b < BINS; b++) {
      const t = (b + 0.5) / BINS;
      const bh = Math.max(2, (counts[b] / maxC) * (h - 6));
      ctx.fillStyle = css(rampColor(stops, t), 0.92);
      ctx.fillRect(b * bw + 0.6, h - bh, Math.max(1, bw - 1.2), bh);
    }

    if (brushRange) {
      const t0 = renderer.lensNormValue(lens, brushRange[0]);
      const t1 = renderer.lensNormValue(lens, brushRange[1]);
      const x0 = Math.min(t0, t1) * w;
      const x1 = Math.max(t0, t1) * w;
      ctx.fillStyle = "rgba(8, 16, 20, 0.68)";
      ctx.fillRect(0, 0, x0, h);
      ctx.fillRect(x1, 0, w - x1, h);
      ctx.strokeStyle = "#f5db94";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, 0.5, Math.max(2, x1 - x0), h - 1);
    }

    // Bind drag-brush interaction
    const xToVal = (px) => {
      const t = Math.max(0, Math.min(1, px / w));
      if (lens.log) {
        const a = Math.log1p(Math.max(0, d0));
        const b = Math.log1p(Math.max(0, d1));
        return Math.expm1(a + t * (b - a));
      }
      return d0 + t * (d1 - d0);
    };

    let dragStartPx = null;
    canvas.onmousedown = (e) => {
      const rect = canvas.getBoundingClientRect();
      dragStartPx = e.clientX - rect.left;
      const onMove = (ev) => {
        const curPx = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
        if (Math.abs(curPx - dragStartPx) < 4) return;
        const vA = xToVal((Math.min(dragStartPx, curPx) / rect.width) * w);
        const vB = xToVal((Math.max(dragStartPx, curPx) / rect.width) * w);
        app.setBrushRange([vA, vB], false);
      };
      const onUp = (ev) => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        const curPx = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
        if (Math.abs(curPx - dragStartPx) < 4) {
          app.setBrushRange(null);
        } else {
          renderLegend();
        }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };
  }

  return {
    update() {
      el.querySelectorAll(".lens-btn").forEach((btn) =>
        btn.classList.toggle("active", btn.dataset.lensId === state.lensId)
      );
      renderLegend();
    },
  };
}
