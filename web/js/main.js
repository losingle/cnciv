// 青绿九州 entrypoint: data fetch, map renderer, camera controls, search, scale dock, panels & extensions.
import { makeGrid } from "./hex.js";
import { Camera } from "./camera.js";
import { fetchAllData } from "./world.js";
import { MapRenderer } from "./render/map.js";
import { LayerRegistry } from "./render/overlays.js";
import { drawSouthChinaSeaInset } from "./render/inset.js";
import { initTopbar } from "./ui/topbar.js";
import { initLensesPanel } from "./ui/lenses.js";
import { initInfoPanel } from "./ui/infoPanel.js";
import { initMinimap } from "./ui/minimap.js";
import { initTooltip } from "./ui/tooltip.js";
import { renderYieldReportModal } from "./ui/yieldReport.js";
import { renderPediaModal } from "./ui/pedia.js";
import { renderHelpModal } from "./app/help.js";
import { createPublicApi } from "./app/api.js";
import { readUrlState, writeUrlState } from "./app/urlstate.js";
import { exportMapPng } from "./app/share.js";
import { initExtensions } from "./ext/index.js";

class Emitter {
  constructor() { this.map = new Map(); }
  on(k, fn) { let s = this.map.get(k); if (!s) { s = new Set(); this.map.set(k, s); } s.add(fn); }
  emit(k, v) { const s = this.map.get(k); if (s) for (const fn of s) fn(v); }
}

const NICE_STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];

async function boot() {
  const statusEl = document.getElementById("loadingStatus");
  const progEl = document.getElementById("loadingProg");
  const data = await fetchAllData((p, txt) => {
    if (statusEl) statusEl.textContent = txt;
    if (progEl) progEl.style.width = `${Math.round(15 + p * 85)}%`;
  });

  const grid = makeGrid(data.world.grid);
  const cam = new Camera(data.world.width, data.world.height);
  const layerRegistry = new LayerRegistry();
  const state = {
    lensId: "terrain",
    brushRange: null,
    highlightCells: null,
    hoverCell: -1,
    selectedCell: -1,
    selected: null,
  };

  const mapCanvas = document.getElementById("mapCanvas");
  const renderer = new MapRenderer(mapCanvas, cam, grid, data, state, layerRegistry);
  renderer.resize();

  initMinimap(document.getElementById("minimapCanvas"), cam, grid, data.world, null);
  const insetCanvas = document.getElementById("insetCanvas");
  drawSouthChinaSeaInset(insetCanvas, data.world.inset);

  const modalRoot = document.getElementById("modalRoot");
  initTooltip(document.getElementById("tooltip"), null);

  const scaleLabelEl = document.getElementById("scaleLabel");
  const scaleLineEl = document.getElementById("scaleLine");
  const lensPillText = document.getElementById("lensPillText");

  function updateScaleBar() {
    if (!scaleLabelEl || !scaleLineEl) return;
    const targetKm = 68 / Math.max(0.05, cam.scale);
    let best = NICE_STEPS[0];
    let bestDiff = Infinity;
    for (const s of NICE_STEPS) {
      const diff = Math.abs(Math.log(s / targetKm));
      if (diff < bestDiff) { bestDiff = diff; best = s; }
    }
    const px = Math.round(Math.max(24, Math.min(110, best * cam.scale)));
    scaleLabelEl.textContent = `${best} km`;
    scaleLineEl.style.width = `${px}px`;
  }

  let urlWriteTimer = 0;
  function scheduleUrlSync() {
    if (urlWriteTimer) clearTimeout(urlWriteTimer);
    urlWriteTimer = setTimeout(() => {
      urlWriteTimer = 0;
      writeUrlState(state, cam);
    }, 180);
  }

  function syncLensUi() {
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    if (lensPillText) lensPillText.textContent = lens ? lens.name : "青绿山河全境";
    const isOpen = document.body.classList.contains("lens-open");
    document.getElementById("toggleLensBtn")?.classList.toggle("active", isOpen);
  }

  const app = {
    data,
    grid,
    cam,
    state,
    layerRegistry,
    renderer,
    extensions: [],
    events: new Emitter(),

    resetCamera(ms = 600) {
      const lensOpen = document.body.classList.contains("lens-open");
      const marginX = lensOpen ? 290 : 120;
      const fit = Math.min((cam.w - marginX) / (data.world.width * 0.94), (cam.h - 125) / (data.world.height * 0.94));
      const cx = data.world.width * (lensOpen ? 0.49 : 0.515);
      const cy = data.world.height * 0.50;
      cam.flyTo(cx, cy, Math.max(cam.minScale, fit), ms);
      renderer.requestDraw();
      scheduleUrlSync();
    },

    flyToCell(cell, targetZoomKmScale = 1.65) {
      if (cell < 0 || cell >= grid.size) return;
      cam.flyTo(grid.cx(cell), grid.cy(cell), Math.max(cam.scale, targetZoomKmScale), 720);
      renderer.requestDraw();
      scheduleUrlSync();
    },

    selectLens(lensId) {
      state.lensId = lensId || "terrain";
      state.brushRange = null;
      lensPanel.update();
      syncLensUi();
      renderer.requestDraw(true);
      writeUrlState(state, cam);
      app.events.emit("lens", state.lensId);
    },

    setBrushRange(range, redrawLegend = true) {
      state.brushRange = range;
      if (redrawLegend) lensPanel.update();
      renderer.requestDraw(true);
    },

    setHighlight(cellSet) {
      state.highlightCells = cellSet && cellSet.size > 0 ? cellSet : null;
      renderer.requestDraw(true);
    },

    toggleLensDrawer(force) {
      const open = force != null ? force : !document.body.classList.contains("lens-open");
      document.body.classList.toggle("lens-open", open);
      syncLensUi();
      renderer.requestOverlay();
    },

    selectEntity(kind, id, fly = true, item = null) {
      state.selected = { kind, id, item };
      if (kind === "county") {
        const co = data.countyByAd.get(id);
        state.selectedCell = co?.cell ?? -1;
        if (fly && co) app.flyToCell(co.cell, 2.2);
      } else if (kind === "city") {
        const c = data.cityByAd.get(id);
        state.selectedCell = c?.cell ?? -1;
        if (fly && c) app.flyToCell(c.cell, 1.65);
      } else if (kind === "province") {
        const p = data.provByAd.get(id);
        state.selectedCell = p?.center_cell ?? -1;
        if (fly && p) {
          const targetS = p.area_km2 > 900000 ? 0.34 : p.area_km2 > 300000 ? 0.48 : p.area_km2 > 80000 ? 0.72 : 1.3;
          app.flyToCell(p.center_cell, targetS);
        }
      } else if (item) {
        state.selectedCell = item.cell ?? -1;
        if (fly && item.cell != null) app.flyToCell(item.cell, 1.85);
      }
      infoPanel.update();
      renderer.requestDraw();
      writeUrlState(state, cam);
    },

    focusCounty(adcode) { app.selectEntity("county", adcode, true); },
    focusCity(adcode) { app.selectEntity("city", adcode, true); },
    focusProvince(adcode) { app.selectEntity("province", adcode, true); },
    focusSpecial(kind, item) { app.selectEntity(kind, item.id, true, item); },
    clearSelection() {
      state.selected = null;
      state.selectedCell = -1;
      infoPanel.update();
      renderer.requestDraw();
      writeUrlState(state, cam);
    },

    showModal(html, mount) {
      modalRoot.innerHTML = html;
      modalRoot.classList.remove("hidden");
      modalRoot.querySelectorAll("[data-close-modal]").forEach((btn) =>
        btn.addEventListener("click", () => app.closeModal())
      );
      if (mount) mount(modalRoot, app);
    },

    closeModal() {
      modalRoot.classList.add("hidden");
      modalRoot.innerHTML = "";
    },

    openYieldReport() {
      app.showModal(renderYieldReportModal(data), (root) => {
        root.querySelectorAll("[data-jump-prov]").forEach((n) =>
          n.addEventListener("click", () => { app.closeModal(); app.focusProvince(n.dataset.jumpProv); })
        );
        root.querySelectorAll("[data-jump-county]").forEach((n) =>
          n.addEventListener("click", () => { app.closeModal(); app.focusCounty(n.dataset.jumpCounty); })
        );
      });
    },

    openPedia() { app.showModal(renderPediaModal(data)); },
    openHelp() { app.showModal(renderHelpModal()); },
    exportPng() { exportMapPng(renderer); },
  };

  // Wire UI modules
  const tooltipCtrl = initTooltip(document.getElementById("tooltip"), app);
  const minimapCtrl = initMinimap(document.getElementById("minimapCanvas"), cam, grid, data.world, app);
  initTopbar(document.getElementById("topbar"), app);
  const lensPanel = initLensesPanel(document.getElementById("lensDrawer"), app);
  const infoPanel = initInfoPanel(document.getElementById("infoPanel"), app);
  lensPanel.update();

  initExtensions(app);
  createPublicApi(app);

  // Restore URL hash or frame full China overview
  const url = readUrlState();
  if (url.lens && (url.lens === "terrain" || data.lensById.has(url.lens))) {
    state.lensId = url.lens;
    lensPanel.update();
  }
  syncLensUi();

  if (url.x && url.y && url.z) {
    cam.x = Number(url.x);
    cam.y = Number(url.y);
    cam.scale = cam.clampScale(Number(url.z));
  } else {
    app.resetCamera(0);
  }
  updateScaleBar();

  if (url.sel && url.sel.includes(":")) {
    const [sk, sid] = url.sel.split(":");
    if (sk === "county" || sk === "city" || sk === "province") app.selectEntity(sk, sid, false);
  }

  document.getElementById("lensPillBtn")?.addEventListener("click", () => app.toggleLensDrawer(true));
  document.getElementById("zoomInBtn")?.addEventListener("click", () => {
    cam.zoomBy(1.38, cam.w / 2, cam.h / 2);
    renderer.requestDraw();
    scheduleUrlSync();
  });
  document.getElementById("zoomOutBtn")?.addEventListener("click", () => {
    cam.zoomBy(1 / 1.38, cam.w / 2, cam.h / 2);
    renderer.requestDraw();
    scheduleUrlSync();
  });

  // Controls: Smooth Drag Pan, Damped Cursor-Zoom, DblClick Zoom & WASD
  let dragging = false, moved = false, lastX = 0, lastY = 0;
  mapCanvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    moved = false;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener("mousemove", (e) => {
    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.hypot(dx, dy) > 3) moved = true;
      cam.panBy(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.requestDraw();
      return;
    }
    if (e.target !== mapCanvas) {
      tooltipCtrl.hide();
      return;
    }
    const rect = mapCanvas.getBoundingClientRect();
    const [wx, wy] = cam.toWorld(e.clientX - rect.left, e.clientY - rect.top);
    const cell = grid.cellAt(wx, wy);
    if (cell !== state.hoverCell) {
      state.hoverCell = cell;
      renderer.requestOverlay();
    }
    tooltipCtrl.show(e.clientX, e.clientY, cell);
  });

  window.addEventListener("mouseup", (e) => {
    if (!dragging) return;
    dragging = false;
    if (moved) {
      writeUrlState(state, cam);
      return;
    }
    if (e.target !== mapCanvas) return;
    const rect = mapCanvas.getBoundingClientRect();
    const [wx, wy] = cam.toWorld(e.clientX - rect.left, e.clientY - rect.top);
    const cell = grid.cellAt(wx, wy);
    if (cell < 0 || data.world.owner[cell] < 0) {
      app.clearSelection();
      return;
    }

    const citiesHere = data.atCell.cities.get(cell);
    const ci = data.world.county[cell];
    if (citiesHere?.length && cam.scale < 1.05) {
      app.selectEntity("city", citiesHere[0].adcode, false);
    } else if (ci >= 0 && data.counties[ci]) {
      app.selectEntity("county", data.counties[ci].adcode, false);
    } else {
      const p = data.provinces[data.world.owner[cell]];
      if (p) app.selectEntity("province", p.adcode, false);
    }
  });

  mapCanvas.addEventListener("dblclick", (e) => {
    const rect = mapCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const [wx, wy] = cam.toWorld(sx, sy);
    const ns = cam.clampScale(cam.scale * 2.25);
    cam.flyTo(wx, wy, ns, 420);
    renderer.requestDraw();
    scheduleUrlSync();
  });

  mapCanvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 18;
    else if (e.deltaMode === 2) dy *= 240;
    const factor = Math.exp(-dy * 0.0016);
    const rect = mapCanvas.getBoundingClientRect();
    cam.zoomBy(factor, e.clientX - rect.left, e.clientY - rect.top);
    renderer.requestDraw();
    scheduleUrlSync();
  }, { passive: false });

  document.getElementById("resetCamBtn")?.addEventListener("click", () => app.resetCamera());
  document.getElementById("insetBox")?.addEventListener("click", () => {
    const hainan = data.provByAd.get("460000");
    if (hainan) app.focusProvince(hainan.adcode);
  });
  modalRoot.addEventListener("click", (e) => { if (e.target === modalRoot) app.closeModal(); });

  window.addEventListener("resize", () => renderer.resize());

  const pressedKeys = new Set();
  const updateKeyPan = () => {
    const kx = (pressedKeys.has("d") || pressedKeys.has("arrowright") ? 1 : 0) -
               (pressedKeys.has("a") || pressedKeys.has("arrowleft") ? 1 : 0);
    const ky = (pressedKeys.has("s") || pressedKeys.has("arrowdown") ? 1 : 0) -
               (pressedKeys.has("w") || pressedKeys.has("arrowup") ? 1 : 0);
    cam.setKeyPan(kx, ky);
  };

  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    if (k === "/") {
      e.preventDefault();
      document.getElementById("globalSearchInput")?.focus();
      return;
    }
    if (k === "w" || k === "a" || k === "s" || k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") {
      if (k === "a" && e.shiftKey) {
        app.openAdvisors("hubu");
        return;
      }
      pressedKeys.add(k);
      updateKeyPan();
      renderer.requestDraw();
      return;
    }
    if (k === "d" && !e.ctrlKey && !e.metaKey) {
      pressedKeys.add(k);
      updateKeyPan();
      renderer.requestDraw();
      return;
    }
    if (k === "=" || k === "+") {
      cam.zoomBy(1.32, cam.w / 2, cam.h / 2);
      renderer.requestDraw();
      scheduleUrlSync();
    } else if (k === "-") {
      cam.zoomBy(1 / 1.32, cam.w / 2, cam.h / 2);
      renderer.requestDraw();
      scheduleUrlSync();
    } else if (k === "l") app.toggleLensDrawer();
    else if (k === "c") app.openCityView();
    else if (k === "q") app.openAdvisors("hubu");
    else if (k === "e") app.openAdvisors("explorer");
    else if (k === "r") app.resetCamera();
    else if (k === "escape") {
      if (!modalRoot.classList.contains("hidden")) app.closeModal();
      else app.clearSelection();
    }
  });

  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (pressedKeys.delete(k)) updateKeyPan();
  });
  window.addEventListener("blur", () => {
    if (pressedKeys.size) {
      pressedKeys.clear();
      updateKeyPan();
    }
  });

  // Main render loop (blits cached static map + updates scalebar + animates lightweight overlay)
  let prevTs = performance.now();
  function frame(ts) {
    const dt = (ts - prevTs) / 1000;
    prevTs = ts;
    if (cam.moving) {
      cam.step(dt);
      renderer.requestDraw();
    }
    if (renderer.dirty || renderer.overlayDirty) {
      renderer.draw(false, ts);
      minimapCtrl.draw();
      updateScaleBar();
    } else if (renderer.needsSettle(ts)) {
      renderer.draw(true, ts);
      minimapCtrl.draw();
      updateScaleBar();
    } else if (state.selected) {
      renderer.drawOverlay(ts);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Dismiss loading curtain
  const curtain = document.getElementById("loadingCurtain");
  if (curtain) {
    curtain.classList.add("done");
    setTimeout(() => curtain.remove(), 400);
  }
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById("loadingStatus");
  if (el) el.textContent = `加载出错：${err.message}`;
});
