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
import { renderCompareModal, getEntityProfile } from "./ui/compare.js";
import { esc } from "./format.js";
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
    hoverCityAdcode: null,
    selectedCell: -1,
    selected: null,
    clickPulse: null,
    compareSel: null,
    comparePending: null,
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
  const compareTrayEl = document.getElementById("compareTray");

  function syncCompareTray() {
    if (!compareTrayEl) return;
    if (state.comparePending) {
      const { kind, id } = state.comparePending;
      const prof = getEntityProfile(kind, id, data);
      const kindLbl = kind === "province" ? "省区" : kind === "city" ? "城邑" : "区县";
      compareTrayEl.classList.remove("hidden");
      compareTrayEl.innerHTML = `
        <span>已锁定对比基准 <strong style="color:#e8c25a">${esc(prof?.shortName || id)}</strong> — 请点选地图另一${kindLbl}</span>
        <button class="fl-btn" id="cmpTrayQuickBtn" style="flex:0 0 auto;padding:2px 9px">直接进入对比</button>
        <button class="fl-btn danger" id="cmpTrayClearBtn" style="flex:0 0 auto;padding:2px 9px">取消</button>
      `;
      compareTrayEl.querySelector("#cmpTrayQuickBtn")?.addEventListener("click", () => app.openCompare(kind, id));
      compareTrayEl.querySelector("#cmpTrayClearBtn")?.addEventListener("click", () => app.clearCompare());
      return;
    }
    if (state.compareSel?.length === 2) {
      const pA = getEntityProfile(state.compareSel[0].kind, state.compareSel[0].id, data);
      const pB = getEntityProfile(state.compareSel[1].kind, state.compareSel[1].id, data);
      compareTrayEl.classList.remove("hidden");
      compareTrayEl.innerHTML = `
        <span>双域连线：<strong style="color:#e8c25a">${esc(pA?.shortName || "")}</strong> ⇄ <strong style="color:#5cc8c2">${esc(pB?.shortName || "")}</strong></span>
        <button class="fl-btn" id="cmpTrayOpenBtn" style="flex:0 0 auto;padding:2px 9px">打开雷达对比</button>
        <button class="fl-btn danger" id="cmpTrayClearBtn" style="flex:0 0 auto;padding:2px 9px">清除连线</button>
      `;
      compareTrayEl.querySelector("#cmpTrayOpenBtn")?.addEventListener("click", () =>
        app.openCompare(state.compareSel[0].kind, state.compareSel[0].id, state.compareSel[1].id)
      );
      compareTrayEl.querySelector("#cmpTrayClearBtn")?.addEventListener("click", () => app.clearCompare());
      return;
    }
    compareTrayEl.classList.add("hidden");
    compareTrayEl.innerHTML = "";
  }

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

    flyToCell(cell, targetZoomKmScale = 1.65, exact = false) {
      if (cell < 0 || cell >= grid.size) return;
      const targetS = exact ? targetZoomKmScale : Math.max(cam.scale, targetZoomKmScale);
      const shiftX = document.body.classList.contains("inspector-open") ? 172 / targetS : 0;
      cam.flyTo(grid.cx(cell) + shiftX, grid.cy(cell), targetS, 720);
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
      else lensPanel.updateBrush();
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
      if (kind === "county") state.selectedCell = data.countyByAd.get(id)?.cell ?? -1;
      else if (kind === "city") state.selectedCell = data.cityByAd.get(id)?.cell ?? -1;
      else if (kind === "province") state.selectedCell = data.provByAd.get(id)?.center_cell ?? -1;
      else if (item) state.selectedCell = item.cell ?? -1;
      infoPanel.update();

      if (fly) {
        if (kind === "county") {
          const co = data.countyByAd.get(id);
          if (co) app.flyToCell(co.cell, 2.2);
        } else if (kind === "city") {
          const c = data.cityByAd.get(id);
          if (c) app.flyToCell(c.cell, 1.65, true);
        } else if (kind === "province") {
          const p = data.provByAd.get(id);
          if (p) {
            const targetS = p.area_km2 > 900000 ? 0.34 : p.area_km2 > 300000 ? 0.48 : p.area_km2 > 80000 ? 0.72 : 1.3;
            app.flyToCell(p.center_cell, targetS, true);
          }
        } else if (item?.cell != null) {
          app.flyToCell(item.cell, 1.85);
        }
      }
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
    openCompare(kind = "city", idA, idB) {
      state.comparePending = null;
      syncCompareTray();
      const modal = renderCompareModal(kind, idA, idB, data);
      app.showModal(modal.html, modal.mount);
    },
    pinCompare(kind, id) {
      if (state.comparePending && state.comparePending.kind === kind && state.comparePending.id !== id) {
        app.openCompare(kind, state.comparePending.id, id);
        return;
      }
      state.comparePending = { kind, id };
      syncCompareTray();
    },
    focusComparePair(kind, idA, idB) {
      state.comparePending = null;
      state.compareSel = [{ kind, id: idA }, { kind, id: idB }];
      state.selected = null;
      state.selectedCell = -1;
      infoPanel.update();
      syncCompareTray();
      const pA = getEntityProfile(kind, idA, data);
      const pB = getEntityProfile(kind, idB, data);
      if (pA && pB && pA.cell >= 0 && pB.cell >= 0) {
        const ax = grid.cx(pA.cell), ay = grid.cy(pA.cell);
        const bx = grid.cx(pB.cell), by = grid.cy(pB.cell);
        const span = Math.max(220, Math.hypot(bx - ax, by - ay));
        const targetScale = cam.clampScale(Math.min(cam.w * 0.54, cam.h * 0.54) / span);
        cam.flyTo((ax + bx) * 0.5, (ay + by) * 0.5, targetScale, 720);
      }
      renderer.requestDraw();
    },
    clearCompare() {
      state.comparePending = null;
      state.compareSel = null;
      syncCompareTray();
      renderer.requestOverlay();
    },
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

  function findBannerHit(sx, sy) {
    const boxes = renderer.bannerHitBoxes;
    if (!boxes?.length) return null;
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) return b;
    }
    return null;
  }

  // Controls: Smooth Drag Pan, Damped Cursor-Zoom, Banner Hover/Click & Zoom-Aware Drill-Down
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
      mapCanvas.style.cursor = "grabbing";
      cam.panBy(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.requestDraw();
      return;
    }
    if (e.target !== mapCanvas) {
      if (state.hoverCityAdcode !== null) {
        state.hoverCityAdcode = null;
        renderer.requestOverlay();
      }
      mapCanvas.style.cursor = "";
      tooltipCtrl.hide();
      return;
    }
    const rect = mapCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = findBannerHit(sx, sy);
    if (hit) {
      mapCanvas.style.cursor = "pointer";
      if (state.hoverCityAdcode !== hit.adcode || state.hoverCell !== hit.cell) {
        state.hoverCityAdcode = hit.adcode;
        state.hoverCell = hit.cell;
        renderer.requestOverlay();
      }
      tooltipCtrl.show(e.clientX, e.clientY, hit.cell);
      return;
    }
    let needOverlay = false;
    if (state.hoverCityAdcode !== null) {
      state.hoverCityAdcode = null;
      needOverlay = true;
    }
    const [wx, wy] = cam.toWorld(sx, sy);
    const cell = grid.cellAt(wx, wy);
    mapCanvas.style.cursor = (cell >= 0 && data.world.owner[cell] >= 0) ? "pointer" : "grab";
    if (cell !== state.hoverCell) {
      state.hoverCell = cell;
      needOverlay = true;
    }
    if (needOverlay) renderer.requestOverlay();
    tooltipCtrl.show(e.clientX, e.clientY, cell);
  });

  window.addEventListener("mouseup", (e) => {
    if (!dragging) return;
    dragging = false;
    mapCanvas.style.cursor = "";
    if (moved) {
      writeUrlState(state, cam);
      return;
    }
    if (e.target !== mapCanvas) return;
    const rect = mapCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const [wx, wy] = cam.toWorld(sx, sy);

    state.clickPulse = { wx, wy, ts: performance.now() };
    renderer.requestOverlay();

    const hit = findBannerHit(sx, sy);
    if (hit) {
      if (state.comparePending) {
        if (state.comparePending.kind === "city" && state.comparePending.id !== hit.adcode) {
          app.openCompare("city", state.comparePending.id, hit.adcode);
          return;
        }
        if (state.comparePending.kind === "province") {
          const cObj = data.cityByAd.get(hit.adcode);
          if (cObj && cObj.prov_adcode !== state.comparePending.id) {
            app.openCompare("province", state.comparePending.id, cObj.prov_adcode);
            return;
          }
        }
      }
      app.selectEntity("city", hit.adcode, false);
      return;
    }

    const cell = grid.cellAt(wx, wy);
    if (cell < 0 || data.world.owner[cell] < 0) {
      app.clearSelection();
      if (state.compareSel) app.clearCompare();
      return;
    }

    const p = data.provinces[data.world.owner[cell]];
    const ci = data.world.county[cell];
    const co = ci >= 0 ? data.counties[ci] : null;
    const citiesHere = data.atCell.cities.get(cell);
    const cityAd = citiesHere?.[0]?.adcode || co?.city_adcode;

    if (state.comparePending) {
      const pk = state.comparePending.kind;
      const targetId = pk === "province" ? p?.adcode : pk === "city" ? cityAd : co?.adcode;
      if (targetId && targetId !== state.comparePending.id) {
        app.openCompare(pk, state.comparePending.id, targetId);
        return;
      }
    }

    if (cam.scale * grid.R >= 10) {
      const wonder = data.atCell.wonders.get(cell)?.[0];
      if (wonder) { app.selectEntity("wonder", wonder.id, false, wonder); return; }
      const proj = data.atCell.projects.get(cell)?.[0];
      if (proj) { app.selectEntity("project", proj.id, false, proj); return; }
    }

    if (cam.scale < 0.62) {
      if (state.selected?.kind === "province" && state.selected.id === p?.adcode && (cityAd || co)) {
        app.selectEntity(cityAd ? "city" : "county", cityAd || co.adcode, false);
      } else if (p) {
        app.selectEntity("province", p.adcode, false);
      }
    } else if (cam.scale < 1.35) {
      if (state.selected?.kind === "city" && state.selected.id === cityAd && co) {
        app.selectEntity("county", co.adcode, false);
      } else if (cityAd) {
        app.selectEntity("city", cityAd, false);
      } else if (p) {
        app.selectEntity("province", p.adcode, false);
      }
    } else {
      if (co) app.selectEntity("county", co.adcode, false);
      else if (cityAd) app.selectEntity("city", cityAd, false);
      else if (p) app.selectEntity("province", p.adcode, false);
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
    else if (k === "v") app.openCompare("city");
    else if (k === "r") app.resetCamera();
    else if (k === "escape") {
      if (!modalRoot.classList.contains("hidden")) app.closeModal();
      else if (state.comparePending || state.compareSel) app.clearCompare();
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
      if (!cam.moving) scheduleUrlSync();
    }
    if (renderer.dirty || renderer.overlayDirty) {
      renderer.draw(false, ts);
      minimapCtrl.draw();
      updateScaleBar();
    } else if (renderer.needsSettle(ts)) {
      renderer.draw(true, ts);
      minimapCtrl.draw();
      updateScaleBar();
    } else if (state.selected || state.compareSel || (state.clickPulse && ts - state.clickPulse.ts < 580)) {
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
