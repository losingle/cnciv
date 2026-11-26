// Dual-layer HTML5 Canvas renderer: cached offscreen world-space diorama + 60fps overlay & marching-ants selection.
import { css, parseHex, rampColor, PROVINCE_PALETTE } from "../color.js";
import { OCEAN_DEEP_CSS } from "../terrain.js";
import { buildWaterGeometry, drawCoastRim, drawGreatLakes, drawRivers, drawWaterLayer } from "./art/water.js";
import { buildTerrainGeometry, collectTerrainStamps, drawGroundLayer, drawStamps } from "./art/terrain.js";
import { collectCityStamps, drawFarCityDots } from "./art/city.js";
import { collectSiteStamps } from "./art/sites.js";
import { buildTransportGeometry, collectHubStamps, drawResourceMedallions, drawTransportNetwork } from "./art/improvements.js";
import { drawCityBanners, drawProvinceLabels } from "./banners.js";
import { hexPath } from "./art/lod.js";
import { exportMapWithCartouche } from "./snapshot.js";

const E_VEC = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
];

export class MapRenderer {
  constructor(canvas, cam, grid, data, state, layers) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cam = cam;
    this.grid = grid;
    this.data = data;
    this.state = state;
    this.layers = layers;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.dirty = true;
    this.overlayDirty = true;
    this.lastDrawMs = 0;
    this.lastMoveTs = performance.now();

    this.provTints = data.provinces.map((p, i) => parseHex(p.color) || PROVINCE_PALETTE[i % PROVINCE_PALETTE.length]);
    this.rampCache = new Map();

    // Offscreen static world buffer
    this.staticCanvas = document.createElement("canvas");
    this.staticCtx = this.staticCanvas.getContext("2d");
    this.snap = null;

    // Precompute cartographic & diorama geometry once
    this._prepareGeometry();
  }

  _prepareGeometry() {
    const { grid, data } = this;
    const world = data.world;
    const owner = world.owner;
    const size = grid.size;

    this.waterGeo = buildWaterGeometry(grid, world);
    this.terrainGeo = buildTerrainGeometry(grid, world, this.provTints);
    this.transGeo = buildTransportGeometry(data.infrastructure);

    // Build Civ-style inner provincial color bands + consolidated border Path2Ds + inertia labels
    const provBands = data.provinces.map(() => new Path2D());
    const provOutlines = data.provinces.map(() => []);
    const provBorderPath = new Path2D();
    const intlBorderPath = new Path2D();

    const stats = data.provinces.map(() => ({ n: 0, sx: 0, sy: 0 }));
    for (let i = 0; i < size; i++) {
      const ow = owner[i];
      if (ow < 0) continue;
      const wx = grid.cx(i);
      const wy = grid.cy(i);
      const st = stats[ow];
      if (st) { st.n++; st.sx += wx; st.sy += wy; }

      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        const nOw = nb >= 0 ? owner[nb] : -1;
        if (nOw === ow) continue;

        const [k0, k1] = E_VEC[d];
        const c0x = grid.corners[k0][0], c0y = grid.corners[k0][1];
        const c1x = grid.corners[k1][0], c1y = grid.corners[k1][1];
        const px0 = wx + c0x, py0 = wy + c0y;
        const px1 = wx + c1x, py1 = wy + c1y;

        // Inner color band trapezoid
        const band = provBands[ow];
        if (band) {
          band.moveTo(px0, py0);
          band.lineTo(px1, py1);
          band.lineTo(wx + c1x * 0.80, wy + c1y * 0.80);
          band.lineTo(wx + c0x * 0.80, wy + c0y * 0.80);
          band.closePath();
        }
        const out = provOutlines[ow];
        if (out) {
          out.push([px0, py0, px1, py1]);
        }

        if (nOw === -2) {
          intlBorderPath.moveTo(px0, py0);
          intlBorderPath.lineTo(px1, py1);
        } else if (nOw >= 0 && d < 3) {
          provBorderPath.moveTo(px0, py0);
          provBorderPath.lineTo(px1, py1);
        }
      }
    }

    // Principal inertia angle for tilted Song province labels
    const covStats = stats.map((s) => ({
      mx: s.n ? s.sx / s.n : 0,
      my: s.n ? s.sy / s.n : 0,
      cxx: 0, cxy: 0, cyy: 0, n: s.n,
    }));
    for (let i = 0; i < size; i++) {
      const ow = owner[i];
      if (ow < 0) continue;
      const st = covStats[ow];
      if (!st) continue;
      const dx = grid.cx(i) - st.mx;
      const dy = grid.cy(i) - st.my;
      st.cxx += dx * dx;
      st.cxy += dx * dy;
      st.cyy += dy * dy;
    }

    const provLabels = data.provinces.map((p, idx) => {
      const st = covStats[idx];
      if (!st || !st.n) return null;
      const rawAng = 0.5 * Math.atan2(2 * st.cxy, st.cxx - st.cyy);
      const clampedAng = Math.max(-0.42, Math.min(0.42, rawAng));
      return { x: st.mx, y: st.my, angle: clampedAng, name: p.short };
    });

    this.borderGeo = {
      provBands,
      provOutlines,
      provBorderPath,
      intlBorderPath,
      provLabels,
    };

    this._selCache = { key: "", path: null };
  }

  requestDraw(forceStatic = false) {
    if (forceStatic) this.snap = null;
    this.dirty = true;
    this.lastMoveTs = performance.now();
  }

  requestOverlay() {
    this.overlayDirty = true;
  }

  needsSettle(ts) {
    if (!this.snap || this.dirty || this.cam.moving) return false;
    if (ts - this.lastMoveTs < 110) return false;
    const zoomDrift = Math.abs(Math.log2(this.cam.scale / this.snap.scale));
    return zoomDrift > 0.04;
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(h * this.dpr));
    this.cam.resize(w, h);
    this.snap = null;
    this.dirty = true;
  }

  _rampStops(lens) {
    let stops = this.rampCache.get(lens.id);
    if (!stops) {
      stops = lens.palette.map(parseHex);
      this.rampCache.set(lens.id, stops);
    }
    return stops;
  }

  lensNormValue(lens, v) {
    if (v == null || !Number.isFinite(v)) return null;
    const [d0, d1] = lens.domain;
    if (lens.log) {
      const a = Math.log1p(Math.max(0, d0));
      const b = Math.log1p(Math.max(0, d1));
      const x = Math.log1p(Math.max(0, v));
      return b > a ? Math.max(0, Math.min(1, (x - a) / (b - a))) : 0.5;
    }
    return d1 > d0 ? Math.max(0, Math.min(1, (v - d0) / (d1 - d0))) : 0.5;
  }

  _stateKeys() {
    const { state, layers } = this;
    const lKey =
      layers.layers.map((l) => (l.on ? "1" : "0")).join("") +
      ":" +
      layers.customDrawers.map((d) => (d.on ? "1" : "0")).join("");
    const bKey = state.brushRange ? `${state.brushRange[0]}:${state.brushRange[1]}` : "";
    const hKey = state.highlightCells ? `${state.highlightCells.size}:${state.highlightCells.values().next().value}` : "";
    return {
      lensKey: state.lensId || "terrain",
      layerKey: lKey,
      brushKey: bKey,
      hlKey: hKey,
    };
  }

  _canBlit() {
    const s = this.snap;
    if (!s) return false;
    const keys = this._stateKeys();
    if (keys.lensKey !== s.lensKey || keys.layerKey !== s.layerKey || keys.brushKey !== s.brushKey || keys.hlKey !== s.hlKey) {
      return false;
    }
    if (Math.abs(Math.log2(this.cam.scale / s.scale)) > 0.56) return false;
    const v = this.cam.view();
    const sv = s.worldView;
    return v.x0 >= sv.x0 + 2 && v.x1 <= sv.x1 - 2 && v.y0 >= sv.y0 + 2 && v.y1 <= sv.y1 - 2;
  }

  _renderStatic() {
    const t0 = performance.now();
    const { cam, grid, data, state, layers, dpr } = this;
    const bufW = Math.ceil(cam.w * 1.44);
    const bufH = Math.ceil(cam.h * 1.44);
    const bufDpr = Math.min(dpr, 3000 / Math.max(1, bufW), 2200 / Math.max(1, bufH));
    const pxW = Math.max(2, Math.round(bufW * bufDpr));
    const pxH = Math.max(2, Math.round(bufH * bufDpr));

    if (this.staticCanvas.width !== pxW || this.staticCanvas.height !== pxH) {
      this.staticCanvas.width = pxW;
      this.staticCanvas.height = pxH;
    }

    const sctx = this.staticCtx;
    const sc = cam.scale;
    const rPx = grid.R * sc;
    const sx = cam.x;
    const sy = cam.y;
    const hw = bufW / (2 * sc);
    const hh = bufH / (2 * sc);
    const worldView = { x0: sx - hw, y0: sy - hh, x1: sx + hw, y1: sy + hh };

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.fillStyle = OCEAN_DEEP_CSS;
    sctx.fillRect(0, 0, pxW, pxH);

    // Transform directly into Albers km world coordinates!
    sctx.setTransform(bufDpr * sc, 0, 0, bufDpr * sc, bufDpr * (bufW / 2 - sx * sc), bufDpr * (bufH / 2 - sy * sc));

    const lens = state.lensId && state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    const stops = lens ? this._rampStops(lens) : null;
    const lensOpts = {
      lens,
      stops,
      normFn: (l, v) => this.lensNormValue(l, v),
      brush: state.brushRange,
      hlCells: state.highlightCells,
    };

    // 1. Organic Sea Bathymetry, Dual Wave/Mottle Patterns, Shoals & Surf Foam
    drawWaterLayer(sctx, worldView, grid, this.waterGeo, rPx);

    // 2. Clipped Landmask Ground, World-Anchored Textures, Seamless Croplands/Terraces & Lens
    drawGroundLayer(sctx, worldView, grid, data.world, this.waterGeo, this.terrainGeo, rPx, lensOpts);
    drawCoastRim(sctx, this.waterGeo, rPx);

    // 3. China Great Lakes & Tapered Banked Rivers
    drawGreatLakes(sctx, worldView, this.waterGeo, rPx, !!lens);
    drawRivers(sctx, worldView, this.waterGeo, rPx, !!lens);

    // 4. Civ-Style Provincial Color Bands, Borders & Mid-Zoom County Borders
    const drawProvs = layers.isOn("provinces");
    const drawCounties = layers.isOn("counties") && rPx >= 10.5;
    if (drawProvs) {
      for (let i = 0; i < this.borderGeo.provBands.length; i++) {
        sctx.fillStyle = css(this.provTints[i], lens ? 0.16 : 0.24);
        sctx.fill(this.borderGeo.provBands[i]);
      }
      sctx.lineCap = "round";
      sctx.lineJoin = "round";
      sctx.strokeStyle = "rgba(242, 214, 148, 0.56)";
      sctx.lineWidth = Math.max(0.85, grid.R * 0.068 * Math.min(1.6, Math.max(0.45, 22 / Math.max(6, rPx))));
      sctx.stroke(this.borderGeo.provBorderPath);

      sctx.strokeStyle = "rgba(222, 180, 96, 0.82)";
      sctx.lineWidth = Math.max(1.0, grid.R * 0.088 * Math.min(1.6, Math.max(0.45, 22 / Math.max(6, rPx))));
      sctx.stroke(this.borderGeo.intlBorderPath);
    }

    if (drawCounties) {
      const { r0, r1, c0, c1 } = grid.range(worldView.x0 - grid.R, worldView.y0 - grid.R, worldView.x1 + grid.R, worldView.y1 + grid.R);
      const owner = data.world.owner;
      const countyArr = data.world.county;
      const cp = new Path2D();
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const idx = r * grid.cols + c;
          const ow = owner[idx];
          const co = countyArr[idx];
          if (ow < 0 || co < 0) continue;
          const wx = grid.cx(idx), wy = grid.cy(idx);
          for (let d = 0; d < 3; d++) {
            const nb = grid.neighbour(idx, d);
            if (nb < 0 || owner[nb] !== ow) continue;
            const nCo = countyArr[nb];
            if (nCo >= 0 && nCo !== co) {
              const [k0, k1] = E_VEC[d];
              cp.moveTo(wx + grid.corners[k0][0], wy + grid.corners[k0][1]);
              cp.lineTo(wx + grid.corners[k1][0], wy + grid.corners[k1][1]);
            }
          }
        }
      }
      sctx.strokeStyle = "rgba(224, 230, 212, 0.30)";
      sctx.lineWidth = Math.max(0.35, 0.85 / sc);
      sctx.stroke(cp);
    }

    // 5. Real Roads, Railways (+ Close-Zoom Sleepers), Smooth HSR, Trade & Districts
    drawTransportNetwork(sctx, worldView, data, this.transGeo, layers, grid, rPx);

    // 6. Global Y-Sorted Diorama Composition:
    //    Cross-hex Mountain Chains, Hills, Forests, Towns, 3D Skylines, Wonders, Mega-Projects, Ports & Airports
    const occupiedCells = new Set();
    const upright = [];
    collectCityStamps(worldView, grid, data, rPx, occupiedCells, upright);
    collectSiteStamps(worldView, grid, data, layers, rPx, occupiedCells, upright);
    collectHubStamps(worldView, grid, data, layers, rPx, upright);
    collectTerrainStamps(worldView, grid, data.world, this.terrainGeo, rPx, occupiedCells, upright, !!lens);

    drawStamps(sctx, upright);

    // Far-zoom city markers when rPx < 9.5
    if (rPx < 9.5) drawFarCityDots(sctx, worldView, grid, data, rPx);

    // Resource medallions with value pips & +N overflow pills
    drawResourceMedallions(sctx, worldView, grid, data, layers, rPx);

    // 7. World-integrated Province Watermark Labels (fade out cleanly as rPx > 12..22)
    drawProvinceLabels(sctx, worldView, data, this.borderGeo.provLabels, rPx, !!lens);

    // 8. Extension layers
    for (const ext of layers.customDrawers) {
      if (ext.on) ext.draw(sctx, cam, grid, data, state);
    }

    const keys = this._stateKeys();
    this.snap = {
      x: sx,
      y: sy,
      scale: sc,
      w: bufW,
      h: bufH,
      dpr: bufDpr,
      worldView,
      ...keys,
    };
    this.lastDrawMs = Math.round(performance.now() - t0);
  }

  _chainEdgesToClosedPath(rawEdges) {
    const strokePath = new Path2D();
    const dimPath = new Path2D();
    dimPath.rect(-4000, -4000, this.grid.W * this.grid.cols + 8000, this.grid.H * this.grid.rows + 8000);
    if (!rawEdges || !rawEdges.length) return { strokePath, dimPath };

    const vKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
    const byStart = new Map();
    const used = new Uint8Array(rawEdges.length);
    for (let i = 0; i < rawEdges.length; i++) {
      const k0 = vKey(rawEdges[i][0], rawEdges[i][1]);
      let arr = byStart.get(k0);
      if (!arr) { arr = []; byStart.set(k0, arr); }
      arr.push(i);
    }

    for (let i = 0; i < rawEdges.length; i++) {
      if (used[i]) continue;
      const pts = [];
      let idx = i;
      const startKey = vKey(rawEdges[i][0], rawEdges[i][1]);
      let guard = 0;
      while (idx >= 0 && !used[idx] && guard++ < rawEdges.length + 4) {
        used[idx] = 1;
        const e = rawEdges[idx];
        pts.push([e[0], e[1]]);
        const endKey = vKey(e[2], e[3]);
        if (endKey === startKey) break;
        const cand = byStart.get(endKey);
        idx = -1;
        if (cand) {
          for (let j = 0; j < cand.length; j++) {
            if (!used[cand[j]]) { idx = cand[j]; break; }
          }
        }
      }
      if (pts.length >= 3) {
        strokePath.moveTo(pts[0][0], pts[0][1]);
        dimPath.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          strokePath.lineTo(pts[k][0], pts[k][1]);
          dimPath.lineTo(pts[k][0], pts[k][1]);
        }
        strokePath.closePath();
        dimPath.closePath();
      }
    }
    return { strokePath, dimPath };
  }

  _getSelectionPath() {
    const sel = this.state.selected;
    if (!sel) return null;
    const key = `${sel.kind}:${sel.id}`;
    if (this._selCache.key === key) return this._selCache.paths;

    const { grid, data } = this;
    let paths = null;
    if (sel.kind === "province") {
      const p = data.provByAd.get(sel.id);
      if (p && this.borderGeo.provOutlines[p.idx]) {
        paths = this._chainEdgesToClosedPath(this.borderGeo.provOutlines[p.idx]);
      }
    } else if (sel.kind === "county") {
      const co = data.countyByAd.get(sel.id);
      if (co) {
        const countyArr = data.world.county;
        const edges = [];
        for (let i = 0; i < grid.size; i++) {
          if (countyArr[i] !== co.idx) continue;
          const wx = grid.cx(i), wy = grid.cy(i);
          for (let d = 0; d < 6; d++) {
            const nb = grid.neighbour(i, d);
            if (nb >= 0 && countyArr[nb] === co.idx) continue;
            const [k0, k1] = E_VEC[d];
            edges.push([
              wx + grid.corners[k0][0],
              wy + grid.corners[k0][1],
              wx + grid.corners[k1][0],
              wy + grid.corners[k1][1],
            ]);
          }
        }
        if (edges.length === 0 && co.cell >= 0) {
          const wx = grid.cx(co.cell), wy = grid.cy(co.cell);
          for (let d = 0; d < 6; d++) {
            const [k0, k1] = E_VEC[d];
            edges.push([
              wx + grid.corners[k0][0],
              wy + grid.corners[k0][1],
              wx + grid.corners[k1][0],
              wy + grid.corners[k1][1],
            ]);
          }
        }
        paths = this._chainEdgesToClosedPath(edges);
      }
    }
    this._selCache = { key, paths };
    return paths;
  }

  drawOverlay(ts = performance.now()) {
    if (!this.snap) return;
    const { ctx, cam, grid, data, state, dpr } = this;
    const s = this.snap;
    const W = cam.w, H = cam.h;

    // 1. Affine blit cached offscreen diorama onto screen
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = OCEAN_DEEP_CSS;
    ctx.fillRect(0, 0, W, H);

    const k = cam.scale / s.scale;
    const dx = (s.x - cam.x) * cam.scale + W / 2 - (s.w / 2) * k;
    const dy = (s.y - cam.y) * cam.scale + H / 2 - (s.h / 2) * k;
    ctx.drawImage(this.staticCanvas, dx, dy, s.w * k, s.h * k);

    const rPx = grid.R * cam.scale;

    // 2. Hovered Hex Ring
    if (state.hoverCell >= 0 && data.world.owner[state.hoverCell] !== -2) {
      const [hx, hy] = cam.toScreen(grid.cx(state.hoverCell), grid.cy(state.hoverCell));
      hexPath(ctx, hx, hy, rPx - 0.5);
      ctx.strokeStyle = "rgba(255, 245, 210, 0.85)";
      ctx.lineWidth = Math.max(1.3, Math.min(3.5, rPx * 0.065));
      ctx.stroke();
    }

    // 3. Selected Province / County even-odd Outside Dimming & Marching-Ants Glow OR City Selection Ring
    const sel = state.selected;
    if (sel) {
      if (sel.kind === "province" || sel.kind === "county") {
        const spaths = this._getSelectionPath();
        if (spaths) {
          ctx.save();
          ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * (W / 2 - cam.x * cam.scale), dpr * (H / 2 - cam.y * cam.scale));
          // Subtle evenodd outside dim highlights the focused region immediately
          ctx.fillStyle = "rgba(6, 15, 20, 0.30)";
          ctx.fill(spaths.dimPath, "evenodd");

          const dash = Math.max(6, 10 / cam.scale);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = "rgba(18, 28, 30, 0.78)";
          ctx.lineWidth = 4.6 / cam.scale;
          ctx.stroke(spaths.strokePath);
          ctx.strokeStyle = "#fae08e";
          ctx.lineWidth = 2.4 / cam.scale;
          ctx.setLineDash([dash, dash * 0.8]);
          ctx.lineDashOffset = -(ts * 0.03) / cam.scale;
          ctx.stroke(spaths.strokePath);
          ctx.strokeStyle = "#d94e3c";
          ctx.lineWidth = 1.6 / cam.scale;
          ctx.lineDashOffset = -(ts * 0.03 + 9) / cam.scale;
          ctx.stroke(spaths.strokePath);
          ctx.restore();
        }
      } else if (state.selectedCell >= 0) {
        const [sx, sy] = cam.toScreen(grid.cx(state.selectedCell), grid.cy(state.selectedCell));
        const pulse = 0.88 + 0.12 * Math.sin(ts * 0.005);
        ctx.save();
        ctx.strokeStyle = "#fae08e";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(12, Math.min(36, rPx * 0.72)) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Crisp native-DPR Civ VI two-tier city banners & close-zoom county tags
    drawCityBanners(ctx, cam, grid, data, state, dpr);
    this.overlayDirty = false;
  }

  draw(forceStatic = false, ts = performance.now()) {
    if (forceStatic || !this._canBlit()) {
      this._renderStatic();
    }
    this.drawOverlay(ts);
    this.dirty = false;
  }

  exportPngDataUrl() {
    this.draw(true);
    const lens = this.data.lensById.get(this.state.lensId);
    return exportMapWithCartouche(this.canvas, lens ? lens.name : "青绿山河全境");
  }

  getStats() {
    return {
      lastDrawMs: this.lastDrawMs,
      scale: Number(this.cam.scale.toFixed(4)),
      rPx: Number((this.grid.R * this.cam.scale).toFixed(2)),
      cachedSnapScale: this.snap ? Number(this.snap.scale.toFixed(4)) : null,
      riversCount: this.waterGeo.rivers.length,
      bridgesCount: this.terrainGeo.bridges.length,
    };
  }
}
