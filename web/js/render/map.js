// Dual-layer HTML5 Canvas renderer: cached offscreen diorama + Texas-grade spotlight, hover rims, trade arcs & hitboxes.
import { css, parseHex, PROVINCE_PALETTE } from "../color.js";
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

function edgePathFromEdges(rawEdges) {
  const p = new Path2D();
  for (let i = 0; i < rawEdges.length; i++) {
    const e = rawEdges[i];
    p.moveTo(e[0], e[1]);
    p.lineTo(e[2], e[3]);
  }
  return p;
}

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
    this.bannerHitBoxes = [];
    this.activeMatchedCells = null;

    this.staticCanvas = document.createElement("canvas");
    this.staticCtx = this.staticCanvas.getContext("2d");
    this.snap = null;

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

    const provBands = data.provinces.map(() => new Path2D());
    const provOutlines = data.provinces.map(() => []);
    const provBorderPath = new Path2D();
    const intlBorderPath = new Path2D();

    const stats = data.provinces.map(() => ({ n: 0, sx: 0, sy: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }));
    for (let i = 0; i < size; i++) {
      const ow = owner[i];
      if (ow < 0) continue;
      const wx = grid.cx(i);
      const wy = grid.cy(i);
      const st = stats[ow];
      if (st) {
        st.n++; st.sx += wx; st.sy += wy;
        if (wx < st.x0) st.x0 = wx;
        if (wy < st.y0) st.y0 = wy;
        if (wx > st.x1) st.x1 = wx;
        if (wy > st.y1) st.y1 = wy;
      }

      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        const nOw = nb >= 0 ? owner[nb] : -1;
        if (nOw === ow) continue;

        const [k0, k1] = E_VEC[d];
        const c0x = grid.corners[k0][0], c0y = grid.corners[k0][1];
        const c1x = grid.corners[k1][0], c1y = grid.corners[k1][1];
        const px0 = wx + c0x, py0 = wy + c0y;
        const px1 = wx + c1x, py1 = wy + c1y;

        const band = provBands[ow];
        if (band) {
          band.moveTo(px0, py0);
          band.lineTo(px1, py1);
          band.lineTo(wx + c1x * 0.80, wy + c1y * 0.80);
          band.lineTo(wx + c0x * 0.80, wy + c0y * 0.80);
          band.closePath();
        }
        const out = provOutlines[ow];
        if (out) out.push([px0, py0, px1, py1]);

        if (nOw === -2) {
          intlBorderPath.moveTo(px0, py0);
          intlBorderPath.lineTo(px1, py1);
        } else if (nOw >= 0 && d < 3) {
          provBorderPath.moveTo(px0, py0);
          provBorderPath.lineTo(px1, py1);
        }
      }
    }

    const covStats = stats.map((s) => ({
      mx: s.n ? s.sx / s.n : 0,
      my: s.n ? s.sy / s.n : 0,
      cxx: 0, cxy: 0, cyy: 0, n: s.n,
      spanW: s.n ? Math.max(80, s.x1 - s.x0) : 200,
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
      return { x: st.mx, y: st.my, angle: clampedAng, name: p.short, spanW: st.spanW };
    });

    this.borderGeo = {
      provBands,
      provOutlines,
      provBorderPath,
      intlBorderPath,
      provLabels,
    };

    this._selCache = { key: "", paths: null };
    this._hoverCache = { key: "", path: null };
    this._brushCache = { key: "", path: null, cells: null };
    this._cmpCache = { key: "", items: null };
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
    return Math.abs(Math.log2(this.cam.scale / this.snap.scale)) > 0.04;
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

    drawWaterLayer(sctx, worldView, grid, this.waterGeo, rPx);
    drawGroundLayer(sctx, worldView, grid, data.world, this.waterGeo, this.terrainGeo, rPx, lensOpts);
    drawCoastRim(sctx, this.waterGeo, rPx);
    drawGreatLakes(sctx, worldView, this.waterGeo, rPx, !!lens);
    drawRivers(sctx, worldView, this.waterGeo, rPx, !!lens);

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

    drawTransportNetwork(sctx, worldView, data, this.transGeo, layers, grid, rPx);

    const occupiedCells = new Set();
    const upright = [];
    collectCityStamps(worldView, grid, data, rPx, occupiedCells, upright);
    collectSiteStamps(worldView, grid, data, layers, rPx, occupiedCells, upright);
    collectHubStamps(worldView, grid, data, layers, rPx, upright);
    collectTerrainStamps(worldView, grid, data.world, this.terrainGeo, rPx, occupiedCells, upright, !!lens);
    drawStamps(sctx, upright);

    if (rPx < 9.5) drawFarCityDots(sctx, worldView, grid, data, rPx);
    drawResourceMedallions(sctx, worldView, grid, data, layers, rPx);
    drawProvinceLabels(sctx, worldView, data, this.borderGeo.provLabels, rPx, !!lens);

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
    if (!rawEdges || !rawEdges.length) return { strokePath, dimPath, cx: 0, cy: 0, spanW: 100 };

    const vKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
    const byStart = new Map();
    const used = new Uint8Array(rawEdges.length);
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, sumX = 0, sumY = 0;

    for (let i = 0; i < rawEdges.length; i++) {
      const e = rawEdges[i];
      sumX += e[0]; sumY += e[1];
      if (e[0] < minX) minX = e[0];
      if (e[1] < minY) minY = e[1];
      if (e[0] > maxX) maxX = e[0];
      if (e[1] > maxY) maxY = e[1];
      const k0 = vKey(e[0], e[1]);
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
    return {
      strokePath,
      dimPath,
      cx: sumX / rawEdges.length,
      cy: sumY / rawEdges.length,
      spanW: Math.max(60, maxX - minX),
      spanH: Math.max(60, maxY - minY),
    };
  }

  _extractEntityEdges(kind, id) {
    const { grid, data } = this;
    const owner = data.world.owner;
    const countyArr = data.world.county;
    if (kind === "province") {
      const p = data.provByAd.get(id);
      return p ? this.borderGeo.provOutlines[p.idx] || [] : [];
    }

    const matchSet = new Set();
    let fallbackCell = -1;
    if (kind === "county") {
      const co = data.countyByAd.get(id);
      if (!co) return [];
      fallbackCell = co.cell;
      for (let i = 0; i < grid.size; i++) if (countyArr[i] === co.idx) matchSet.add(i);
    } else if (kind === "city") {
      const ci = data.cityByAd.get(id);
      if (!ci) return [];
      fallbackCell = ci.cell;
      const children = data.countiesByCity.get(id) || [];
      const coIdxSet = new Set(children.map((x) => x.idx));
      for (let i = 0; i < grid.size; i++) {
        if (owner[i] >= 0 && coIdxSet.has(countyArr[i])) matchSet.add(i);
      }
    }
    if (matchSet.size === 0 && fallbackCell >= 0) matchSet.add(fallbackCell);

    const edges = [];
    for (const i of matchSet) {
      const wx = grid.cx(i), wy = grid.cy(i);
      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        if (nb >= 0 && matchSet.has(nb)) continue;
        const [k0, k1] = E_VEC[d];
        edges.push([wx + grid.corners[k0][0], wy + grid.corners[k0][1], wx + grid.corners[k1][0], wy + grid.corners[k1][1]]);
      }
    }
    return edges;
  }

  _getSelectionPath(sel = this.state.selected) {
    if (!sel) return null;
    if (sel !== this.state.selected) {
      return this._buildEntityPaths(sel.kind, sel.id);
    }
    const key = `${sel.kind}:${sel.id}`;
    if (this._selCache.key === key) return this._selCache.paths;
    const paths = this._buildEntityPaths(sel.kind, sel.id);
    this._selCache = { key, paths };
    return paths;
  }

  _buildEntityPaths(kind, id) {
    const edges = this._extractEntityEdges(kind, id);
    if (!edges.length) return null;
    const chained = this._chainEdgesToClosedPath(edges);
    if (kind === "province") {
      const p = this.data.provByAd.get(id);
      const lb = p ? this.borderGeo.provLabels[p.idx] : null;
      if (lb) {
        chained.cx = lb.x;
        chained.cy = lb.y;
        chained.label = p.short;
        chained.angle = lb.angle;
        chained.spanW = lb.spanW;
      }
    } else if (kind === "city") {
      chained.label = this.data.cityByAd.get(id)?.short || "";
    } else if (kind === "county") {
      chained.label = this.data.countyByAd.get(id)?.name || "";
    }
    return chained;
  }

  _getBrushBoundaryPath() {
    const { state, grid, data } = this;
    const lens = state.lensId !== "terrain" ? data.lensById.get(state.lensId) : null;
    const brush = lens ? state.brushRange : null;
    const hl = state.highlightCells;
    const hasBrush = !!brush;
    const hasHl = !!(hl && hl.size > 0);
    if (!hasBrush && !hasHl) {
      this.activeMatchedCells = null;
      return null;
    }

    const keys = this._stateKeys();
    const key = `${keys.lensKey}|${keys.brushKey}|${keys.hlKey}`;
    if (this._brushCache.key === key) {
      this.activeMatchedCells = this._brushCache.cells;
      return this._brushCache.path;
    }

    const matched = new Set();
    const owner = data.world.owner;
    for (let i = 0; i < grid.size; i++) {
      if (owner[i] < 0) continue;
      if (hasHl && !hl.has(i)) continue;
      if (hasBrush) {
        const v = lens.values[i];
        if (v == null || !Number.isFinite(v) || v < brush[0] || v > brush[1]) continue;
      }
      matched.add(i);
    }

    const edges = [];
    for (const i of matched) {
      const wx = grid.cx(i), wy = grid.cy(i);
      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        if (nb >= 0 && matched.has(nb)) continue;
        const [k0, k1] = E_VEC[d];
        edges.push([wx + grid.corners[k0][0], wy + grid.corners[k0][1], wx + grid.corners[k1][0], wy + grid.corners[k1][1]]);
      }
    }
    const path = edgePathFromEdges(edges);
    this._brushCache = { key, path, cells: matched };
    this.activeMatchedCells = matched;
    return path;
  }

  _getHoverBoundaryPath() {
    const { state, data, cam } = this;
    const cell = state.hoverCell;
    if (cell < 0 || data.world.owner[cell] < 0) return null;

    const rPx = this.grid.R * cam.scale;
    const ci = data.world.county[cell];
    const co = ci >= 0 ? data.counties[ci] : null;
    const p = data.provinces[data.world.owner[cell]];

    let kind = "province";
    let id = p?.adcode;
    if (rPx >= 15 && co) {
      kind = "county";
      id = co.adcode;
    } else if (rPx >= 6.5 && co?.city_adcode) {
      kind = "city";
      id = co.city_adcode;
    }
    if (!id) return null;
    if (state.selected && state.selected.kind === kind && state.selected.id === id) return null;

    const key = `${kind}:${id}`;
    if (this._hoverCache.key === key) return this._hoverCache.path;
    const edges = this._extractEntityEdges(kind, id);
    const path = edgePathFromEdges(edges);
    this._hoverCache = { key, path };
    return path;
  }

  _strokeGoldBevel(strokePath, ts, colorHex = "#fce7a2", auraColor = "rgba(255, 224, 128, 0.78)") {
    const { ctx, cam } = this;
    const s = cam.scale;
    const breath = 0.88 + 0.12 * Math.sin(ts * 0.0028);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Pass 1: Warm Outer Aura
    ctx.save();
    ctx.shadowColor = auraColor;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = auraColor;
    ctx.globalAlpha = 0.45 * breath;
    ctx.lineWidth = 7.4 / s;
    ctx.stroke(strokePath);
    ctx.restore();

    // Pass 2: Obsidian Ink Dark Frame
    ctx.strokeStyle = "#141008";
    ctx.lineWidth = 5.4 / s;
    ctx.stroke(strokePath);

    // Pass 3: Luminous Solid Gold Rim
    ctx.save();
    ctx.strokeStyle = colorHex;
    ctx.globalAlpha = breath;
    ctx.lineWidth = 2.9 / s;
    ctx.stroke(strokePath);
    ctx.restore();

    // Pass 4: Specular Ivory Core Highlight
    ctx.strokeStyle = "rgba(255, 252, 236, 0.65)";
    ctx.lineWidth = 1.05 / s;
    ctx.stroke(strokePath);
  }

  _drawTradeAndCompareArcs(ts) {
    const { ctx, cam, grid, data, state } = this;
    const sel = state.selected;

    // 1. Compare pair dual territories & geodesic bridge arc
    const cmp = state.compareSel;
    if (cmp && cmp.length === 2 && cmp[0] && cmp[1]) {
      const key = `${cmp[0].kind}:${cmp[0].id}|${cmp[1].kind}:${cmp[1].id}`;
      if (this._cmpCache.key !== key) {
        this._cmpCache = {
          key,
          items: [
            this._buildEntityPaths(cmp[0].kind, cmp[0].id),
            this._buildEntityPaths(cmp[1].kind, cmp[1].id),
          ],
        };
      }
      const [pA, pB] = this._cmpCache.items;
      if (pA && pB) {
        ctx.save();
        ctx.setTransform(this.dpr * cam.scale, 0, 0, this.dpr * cam.scale, this.dpr * (cam.w / 2 - cam.x * cam.scale), this.dpr * (cam.h / 2 - cam.y * cam.scale));
        this._strokeGoldBevel(pA.strokePath, ts, "#fce7a2", "rgba(255, 224, 128, 0.78)");
        this._strokeGoldBevel(pB.strokePath, ts, "#6de0d8", "rgba(92, 200, 194, 0.72)");
        ctx.restore();

        const [sxA, syA] = cam.toScreen(pA.cx, pA.cy);
        const [sxB, syB] = cam.toScreen(pB.cx, pB.cy);
        const getEnt = (c) => (c.kind === "province" ? data.provByAd.get(c.id) : c.kind === "city" ? data.cityByAd.get(c.id) : data.countyByAd.get(c.id));
        const eA = getEnt(cmp[0]), eB = getEnt(cmp[1]);
        const latA = eA?.center_lat ?? eA?.lat, lonA = eA?.center_lon ?? eA?.lon;
        const latB = eB?.center_lat ?? eB?.lat, lonB = eB?.center_lon ?? eB?.lon;
        let distKm = Math.round(Math.hypot(pB.cx - pA.cx, pB.cy - pA.cy));
        if (latA != null && lonA != null && latB != null && lonB != null) {
          const r = Math.PI / 180;
          const h = Math.sin(((latB - latA) * r) / 2) ** 2 + Math.cos(latA * r) * Math.cos(latB * r) * Math.sin(((lonB - lonA) * r) / 2) ** 2;
          distKm = Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
        }
        const mx = (sxA + sxB) * 0.5;
        const my = (syA + syB) * 0.5 - Math.min(120, Math.hypot(sxB - sxA, syB - syA) * 0.24);
        ctx.save();
        ctx.strokeStyle = "rgba(250, 224, 142, 0.85)";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(sxA, syA);
        ctx.quadraticCurveTo(mx, my, sxB, syB);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        const lx = 0.25 * sxA + 0.5 * mx + 0.25 * sxB;
        const ly = 0.25 * syA + 0.5 * my + 0.25 * syB;
        return { x: lx, y: ly, text: `直线 ${distKm.toLocaleString("zh-CN")} km` };
      }
      return null;
    }

    // 2. Active City Connected Trade Corridors & Travelling Light Beads
    let activeCity = null;
    if (sel?.kind === "city") activeCity = data.cityByAd.get(sel.id);
    else if (sel?.kind === "county") {
      const co = data.countyByAd.get(sel.id);
      if (co) activeCity = data.cityByAd.get(co.city_adcode);
    }
    if (!activeCity || !data.trade?.routes?.length) return null;

    const routes = data.trade.routes.filter((r) => r.from === activeCity.short || r.to === activeCity.short);
    if (!routes.length) return null;

    ctx.save();
    for (let i = 0; i < routes.length; i++) {
      const rt = routes[i];
      const [sx0, sy0] = cam.toScreen(grid.cx(rt.from_cell), grid.cy(rt.from_cell));
      const [sx1, sy1] = cam.toScreen(grid.cx(rt.to_cell), grid.cy(rt.to_cell));
      const span = Math.hypot(sx1 - sx0, sy1 - sy0);
      if (span < 12) continue;
      const mx = (sx0 + sx1) * 0.5 - (sy1 - sy0) * 0.14;
      const my = (sy0 + sy1) * 0.5 + (sx1 - sx0) * 0.14 - Math.min(48, span * 0.08);

      ctx.strokeStyle = "rgba(247, 223, 153, 0.48)";
      ctx.lineWidth = Math.max(1.4, Math.min(3.0, Math.sqrt(rt.value_100m / 1800)));
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(mx, my, sx1, sy1);
      ctx.stroke();

      // Travelling luminous bead
      const dir = rt.from === activeCity.short ? 1 : -1;
      const rawT = (ts * 0.00042 + i * 0.21) % 1;
      const u = dir > 0 ? rawT : (1 - rawT);
      const bx = (1 - u) * (1 - u) * sx0 + 2 * (1 - u) * u * mx + u * u * sx1;
      const by = (1 - u) * (1 - u) * sy0 + 2 * (1 - u) * u * my + u * u * sy1;
      ctx.fillStyle = "#fff6cf";
      ctx.shadowColor = "#f7df99";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  drawOverlay(ts = performance.now()) {
    if (!this.snap) return;
    const { ctx, cam, grid, data, state, dpr } = this;
    const s = this.snap;
    const W = cam.w, H = cam.h;

    // 1. Affine blit cached offscreen diorama
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = OCEAN_DEEP_CSS;
    ctx.fillRect(0, 0, W, H);

    const k = cam.scale / s.scale;
    const dx = (s.x - cam.x) * cam.scale + W / 2 - (s.w / 2) * k;
    const dy = (s.y - cam.y) * cam.scale + H / 2 - (s.h / 2) * k;
    ctx.drawImage(this.staticCanvas, dx, dy, s.w * k, s.h * k);

    const rPx = grid.R * cam.scale;

    // 2. Brushed / Explorer Cluster Gold Outer Hex Perimeter (like Screenshot #2!)
    const brushPath = this._getBrushBoundaryPath();
    if (brushPath) {
      ctx.save();
      ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * (W / 2 - cam.x * cam.scale), dpr * (H / 2 - cam.y * cam.scale));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#11161b";
      ctx.lineWidth = 4.2 / cam.scale;
      ctx.stroke(brushPath);
      ctx.shadowColor = "rgba(251, 226, 149, 0.72)";
      ctx.shadowBlur = 12;
      ctx.strokeStyle = "#fbe295";
      ctx.lineWidth = 2.2 / cam.scale;
      ctx.stroke(brushPath);
      ctx.restore();
    }

    // 3. Hover Territory Preview Rim + Close-Zoom Hex Ring
    const hoverPath = this._getHoverBoundaryPath();
    if (hoverPath) {
      ctx.save();
      ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * (W / 2 - cam.x * cam.scale), dpr * (H / 2 - cam.y * cam.scale));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(250, 232, 168, 0.56)";
      ctx.lineWidth = 2.0 / cam.scale;
      ctx.stroke(hoverPath);
      ctx.restore();
    }
    if (state.hoverCell >= 0 && data.world.owner[state.hoverCell] !== -2 && rPx >= 14) {
      const [hx, hy] = cam.toScreen(grid.cx(state.hoverCell), grid.cy(state.hoverCell));
      hexPath(ctx, hx, hy, rPx - 0.5);
      ctx.strokeStyle = "rgba(255, 245, 210, 0.72)";
      ctx.lineWidth = Math.max(1.2, Math.min(2.8, rPx * 0.05));
      ctx.stroke();
    }

    // 4. Illuminated Selected Territory Spotlight ("Texas Effect" — Solid Gilded Bevel + Carved Label)
    const sel = state.selected;
    if (sel) {
      if (sel.kind === "province" || sel.kind === "city" || sel.kind === "county") {
        const spaths = this._getSelectionPath(sel);
        if (spaths) {
          ctx.save();
          ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * (W / 2 - cam.x * cam.scale), dpr * (H / 2 - cam.y * cam.scale));
          ctx.fillStyle = "rgba(4, 10, 15, 0.56)";
          ctx.fill(spaths.dimPath, "evenodd");
          this._strokeGoldBevel(spaths.strokePath, ts);
          ctx.restore();

          // Carved grand spaced Song serif name directly over focused Province
          if (sel.kind === "province" && spaths.label) {
            const [lcx, lcy] = cam.toScreen(spaths.cx, spaths.cy);
            const screenSpan = spaths.spanW * cam.scale;
            if (screenSpan > 110) {
              const txt = spaths.label.length <= 3 ? spaths.label.split("").join("  ") : spaths.label;
              const fs = Math.round(Math.max(24, Math.min(62, screenSpan * 0.145)));
              ctx.save();
              ctx.translate(lcx, lcy);
              ctx.rotate(Math.max(-0.22, Math.min(0.22, spaths.angle || 0)));
              ctx.font = `700 ${fs}px "Songti SC","Noto Serif SC",serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.lineJoin = "round";
              ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
              ctx.shadowBlur = 12;
              ctx.strokeStyle = "#16110a";
              ctx.lineWidth = Math.max(4, fs * 0.14);
              ctx.strokeText(txt, 0, 0);
              ctx.shadowBlur = 0;
              const tg = ctx.createLinearGradient(0, -fs * 0.45, 0, fs * 0.45);
              tg.addColorStop(0, "rgba(252, 246, 224, 0.96)");
              tg.addColorStop(1, "rgba(216, 198, 154, 0.90)");
              ctx.fillStyle = tg;
              ctx.fillText(txt, 0, 0);
              ctx.restore();
            }
          }
        }
      } else if (state.selectedCell >= 0) {
        const [sx, sy] = cam.toScreen(grid.cx(state.selectedCell), grid.cy(state.selectedCell));
        const pulse = 0.88 + 0.12 * Math.sin(ts * 0.005);
        ctx.save();
        ctx.strokeStyle = "#fae08e";
        ctx.lineWidth = 2.4;
        ctx.shadowColor = "rgba(250, 224, 142, 0.7)";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(14, Math.min(38, rPx * 0.76)) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Connected City Trade Flow Arcs & Compare Pair Bridge
    const compareBadge = this._drawTradeAndCompareArcs(ts);

    // 6. Tactile Click Shockwave Ripple
    if (state.clickPulse && (ts - state.clickPulse.ts) < 550) {
      const age = (ts - state.clickPulse.ts) / 550;
      const [px, py] = cam.toScreen(state.clickPulse.wx, state.clickPulse.wy);
      ctx.save();
      ctx.strokeStyle = `rgba(252, 231, 162, ${((1 - age) * 0.82).toFixed(3)})`;
      ctx.lineWidth = 2.2 * (1 - age * 0.5);
      ctx.beginPath();
      ctx.arc(px, py, 8 + Math.pow(age, 0.6) * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Crisp Civ VI Angled Chevron-Shield City Banners & Context Dimming + Hitboxes
    this.bannerHitBoxes = drawCityBanners(ctx, cam, grid, data, state, dpr, this.activeMatchedCells);

    // 8. Compare geodesic distance badge layered cleanly above city banners
    if (compareBadge) {
      ctx.save();
      ctx.font = `700 11px "PingFang SC","Microsoft YaHei",sans-serif`;
      const bw = Math.max(88, Math.ceil(ctx.measureText(compareBadge.text).width + 18));
      ctx.fillStyle = "rgba(9, 18, 23, 0.95)";
      ctx.strokeStyle = "#f5db94";
      ctx.lineWidth = 1.3;
      ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(compareBadge.x - bw / 2, compareBadge.y - 11, bw, 22, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.fillStyle = "#fce7a2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(compareBadge.text, compareBadge.x, compareBadge.y + 0.5);
      ctx.restore();
    }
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
