// Left 26-Lens drawer + top quick-lens ribbon + floating bottom-right interactive histogram card.
import { esc, fin } from "../format.js";
import { parseHex, rampColor, css } from "../color.js";
import { uiIcon } from "./icon.js";

const QUICK_LENSES = [
  { id: "terrain", icon: "terrain", label: "青绿山河" },
  { id: "civ_index", icon: "society", label: "综合文明" },
  { id: "gdp_per_capita", icon: "gold", label: "人均GDP" },
  { id: "nightlights", icon: "infra", label: "夜间灯光" },
  { id: "college_rate", icon: "science", label: "高学历" },
  { id: "transport_hub", icon: "compare", label: "立体交通" },
];

function formatLensVal(lens, v) {
  if (!fin(v)) return "–";
  switch (lens.format) {
    case "signed1": return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
    case "pct1": return `${v.toFixed(1)}%`;
    case "pct2": return `${v.toFixed(2)}%`;
    case "dec1": return v.toFixed(1);
    case "dec2": return v.toFixed(2);
    default: return Math.round(v).toLocaleString("zh-CN");
  }
}

function polarityBadgeHtml(lens) {
  if (!lens?.polarity_label) return "";
  const map = {
    higher_better: ["good", "up"],
    higher_worse: ["warn", "down"],
    neutral: ["neutral", "layers"],
  };
  const [cls, ico] = map[lens.polarity] || map.neutral;
  return `<div class="fl-pol ${cls}">${uiIcon(ico, "kl-ico")}<span>${esc(lens.polarity_label)}</span></div>`;
}

export function initLensesPanel(el, app) {
  const { data, state } = app;
  const quickEl = document.getElementById("quickLensBar");
  const floatEl = document.getElementById("floatingLensCard");

  el.innerHTML = `
    <div class="drawer-head">
      <h2>山川舆图 · 二十六般滤镜</h2>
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

  if (quickEl) {
    quickEl.innerHTML = QUICK_LENSES.map((q) => `
      <button class="ql-btn ${state.lensId === q.id ? "active" : ""}" data-quick-lens="${esc(q.id)}">
        ${uiIcon(q.icon, "ql-ico")}<span>${esc(q.label)}</span>
      </button>
    `).join("");
    quickEl.querySelectorAll("[data-quick-lens]").forEach((btn) =>
      btn.addEventListener("click", () => app.selectLens(btn.dataset.quickLens))
    );
  }

  el.querySelector("#closeLensDrawerBtn").addEventListener("click", () => app.toggleLensDrawer(false));
  el.querySelectorAll(".lens-btn").forEach((btn) =>
    btn.addEventListener("click", () => app.selectLens(btn.dataset.lensId))
  );

  function computeTelemetry(lens, brushRange) {
    if (!brushRange) {
      return {
        summary: "拖拽直方图刷选地图高光集群",
        rangeText: lens.unit || "",
      };
    }
    const lo = Math.min(brushRange[0], brushRange[1]);
    const hi = Math.max(brushRange[0], brushRange[1]);
    const owner = data.world.owner;
    const countyArr = data.world.county;
    const vals = lens.values;
    let hitCells = 0;
    const hitCounties = new Set();
    for (let i = 0; i < vals.length; i++) {
      if (owner[i] < 0) continue;
      const v = vals[i];
      if (fin(v) && v >= lo && v <= hi) {
        hitCells++;
        if (countyArr[i] >= 0) hitCounties.add(countyArr[i]);
      }
    }
    return {
      summary: `已筛 ${hitCells.toLocaleString("zh-CN")} 格 · ${hitCounties.size} 区县`,
      rangeText: `${formatLensVal(lens, lo)} – ${formatLensVal(lens, hi)}`,
    };
  }

  function paintHistogram(canvas, lens, brushRange, renderer) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const BINS = 28;
    const counts = new Array(BINS).fill(0);
    for (let i = 0; i < lens.values.length; i++) {
      const v = lens.values[i];
      if (!fin(v)) continue;
      const t = renderer.lensNormValue(lens, v);
      const bi = Math.max(0, Math.min(BINS - 1, Math.floor(t * (BINS - 1))));
      counts[bi]++;
    }
    const maxC = Math.max(1, ...counts);
    const stops = lens.palette.map(parseHex);
    const bw = w / BINS;

    for (let b = 0; b < BINS; b++) {
      const t = (b + 0.5) / BINS;
      const bh = Math.max(2, (counts[b] / maxC) * (h - 7));
      ctx.fillStyle = css(rampColor(stops, t), 0.94);
      ctx.fillRect(b * bw + 0.6, h - bh, Math.max(1, bw - 1.2), bh);
    }

    if (brushRange) {
      const t0 = renderer.lensNormValue(lens, brushRange[0]);
      const t1 = renderer.lensNormValue(lens, brushRange[1]);
      const x0 = Math.min(t0, t1) * w;
      const x1 = Math.max(t0, t1) * w;
      ctx.fillStyle = "rgba(7, 14, 18, 0.72)";
      ctx.fillRect(0, 0, x0, h);
      ctx.fillRect(x1, 0, w - x1, h);
      ctx.fillStyle = "rgba(245, 219, 148, 0.14)";
      ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);
      ctx.strokeStyle = "#fbe295";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x0, 0.8, Math.max(2, x1 - x0), h - 1.6);
      ctx.fillStyle = "#fff5d2";
      ctx.fillRect(Math.max(0, x0 - 1.5), 0, 3, 6);
      ctx.fillRect(Math.min(w - 3, x1 - 1.5), 0, 3, 6);
    }
  }

  function bindHistogramDrag(canvas, lens, d0, d1) {
    if (!canvas) return;
    const w = canvas.width;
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
    let lastRange = null;
    canvas.onmousedown = (e) => {
      const rect = canvas.getBoundingClientRect();
      dragStartPx = e.clientX - rect.left;
      lastRange = null;
      const onMove = (ev) => {
        const curPx = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
        if (Math.abs(curPx - dragStartPx) < 4) return;
        const vA = xToVal((Math.min(dragStartPx, curPx) / rect.width) * w);
        const vB = xToVal((Math.max(dragStartPx, curPx) / rect.width) * w);
        lastRange = [vA, vB];
        app.setBrushRange(lastRange, false);
      };
      const onUp = (ev) => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        const curPx = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
        if (Math.abs(curPx - dragStartPx) < 4 || !lastRange) {
          app.setBrushRange(null, true);
        } else {
          app.setBrushRange(lastRange, true);
        }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };
  }

  function renderLegend() {
    const box = el.querySelector("#lensLegendBox");
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    if (!lens) {
      box.innerHTML = `
        <div class="legend-head"><strong>青绿山水 · 物理地形</strong><span>25 km 六边形</span></div>
        <div class="legend-ramp" style="background:linear-gradient(90deg,#255d6e,#4e8454,#bcb056,#2b6b5c,#eef4f6)"></div>
        <div class="legend-ticks"><span>浅海</span><span>平原沃野</span><span>林区</span><span>雪峰</span></div>
        <div class="legend-desc">融合 ETOPO1 海拔、MODIS 覆被与宋代矿彩设色。任选上方 26 项专题滤镜，还可在直方图上拖拽刷选数值区间。</div>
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
      ${polarityBadgeHtml(lens)}
      ${state.brushRange ? `
        <button class="brush-clear" id="clearBrushBtn">清除刷选 (${formatLensVal(lens, state.brushRange[0])} – ${formatLensVal(lens, state.brushRange[1])})</button>
      ` : ""}
      <div class="legend-desc">${esc(lens.description)}</div>
    `;

    const c = box.querySelector("#legendHistCanvas");
    paintHistogram(c, lens, state.brushRange, app.renderer);
    bindHistogramDrag(c, lens, d0, d1);
    box.querySelector("#clearBrushBtn")?.addEventListener("click", () => app.setBrushRange(null, true));
  }

  function renderFloatingCard() {
    if (!floatEl) return;
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    if (!lens) {
      floatEl.classList.add("hidden");
      floatEl.innerHTML = "";
      return;
    }
    floatEl.classList.remove("hidden");
    const rampCss = `linear-gradient(90deg, ${lens.palette.join(", ")})`;
    const [d0, d1] = lens.domain;
    const tel = computeTelemetry(lens, state.brushRange);

    floatEl.innerHTML = `
      <div class="fl-head">
        <div class="fl-title-row">
          ${uiIcon(lens.group || "society", "grp-ico")}
          <strong>${esc(lens.name)}${lens.estimated ? " ≈" : ""}</strong>
        </div>
        <button class="icon-btn" id="closeFloatLensBtn" title="切回青绿山河">✕</button>
      </div>
      <div class="fl-desc">${esc(lens.description)}</div>
      <canvas id="floatHistCanvas" width="266" height="58" title="横向拖拽刷选数值区间 · 单击清空"></canvas>
      <div class="legend-ramp" style="background:${rampCss}"></div>
      <div class="legend-ticks">
        <span>${formatLensVal(lens, d0)}</span>
        <span>中位 ${formatLensVal(lens, lens.median)}</span>
        <span>${formatLensVal(lens, d1)}</span>
      </div>
      ${polarityBadgeHtml(lens)}
      <div class="fl-telemetry">
        <span id="floatTelemetryText">${esc(tel.summary)}</span>
        <span id="floatRangeText" class="num" style="color:var(--gold-bright)">${esc(tel.rangeText)}</span>
      </div>
      <div class="fl-actions">
        <button class="fl-btn ${state.brushRange ? "danger" : ""}" id="floatResetBrushBtn">${state.brushRange ? "清除刷选" : "全区间展示"}</button>
        <button class="fl-btn" id="floatOpenDrawerBtn">全部 ${data.lenses.length} 滤镜</button>
        <button class="fl-btn" id="floatOpenExpBtn">探索器</button>
      </div>
    `;

    const c = floatEl.querySelector("#floatHistCanvas");
    paintHistogram(c, lens, state.brushRange, app.renderer);
    bindHistogramDrag(c, lens, d0, d1);
    floatEl.querySelector("#closeFloatLensBtn")?.addEventListener("click", () => app.selectLens("terrain"));
    floatEl.querySelector("#floatResetBrushBtn")?.addEventListener("click", () => app.setBrushRange(null, true));
    floatEl.querySelector("#floatOpenDrawerBtn")?.addEventListener("click", () => app.toggleLensDrawer(true));
    floatEl.querySelector("#floatOpenExpBtn")?.addEventListener("click", () => app.openAdvisors("explorer"));
  }

  function updateBrush() {
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    if (!lens) return;
    paintHistogram(el.querySelector("#legendHistCanvas"), lens, state.brushRange, app.renderer);
    paintHistogram(floatEl?.querySelector("#floatHistCanvas"), lens, state.brushRange, app.renderer);
    if (floatEl) {
      const tel = computeTelemetry(lens, state.brushRange);
      const tEl = floatEl.querySelector("#floatTelemetryText");
      const rEl = floatEl.querySelector("#floatRangeText");
      if (tEl) tEl.textContent = tel.summary;
      if (rEl) rEl.textContent = tel.rangeText;
    }
  }

  return {
    update() {
      el.querySelectorAll(".lens-btn").forEach((btn) =>
        btn.classList.toggle("active", btn.dataset.lensId === state.lensId)
      );
      quickEl?.querySelectorAll(".ql-btn").forEach((btn) =>
        btn.classList.toggle("active", btn.dataset.quickLens === state.lensId)
      );
      renderLegend();
      renderFloatingCard();
    },
    updateBrush,
  };
}
