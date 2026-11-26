// Multi-renderer 1080p cinema stage: log-scale parabolic flight, continuous lens wipes & unfurling triptychs.
import { makeGrid } from "../../js/hex.js";
import { Camera } from "../../js/camera.js";
import { MapRenderer } from "../../js/render/map.js";
import { LayerRegistry } from "../../js/render/overlays.js";
import {
  CLIMAX_PANORAMA, DURATION_SEC, FLIGHT_SEGMENTS, LANDING_BEATS,
  LENS_GLIDE, LENS_WIPES, MAJOR_DROPS, METRIC_RIBBON,
  SICHUAN_SWOOP, TRIPTYCH_COLS, UI_SHOWCASE,
} from "./storyboard.js";
import {
  drawBladeEdge, drawClimaxMetricRibbon, drawColdOpen, drawFinaleLockup,
  drawFlightSwoopAura, drawGoldDust, drawHeroTitleCard,
  drawImpactFlashAndRing, drawLetterboxAndFrame, drawTriptychOverlay,
  drawUiShowcase, easeOutCubic,
} from "./overlays.js";

function albersProjectLonLat(lon, lat, proj) {
  const { lat1, lat2, lat0, lon0, min_x, max_y, margin } = proj;
  const rad = Math.PI / 180;
  const phi1 = lat1 * rad, phi2 = lat2 * rad, phi0 = lat0 * rad, lam0 = lon0 * rad;
  const n = (Math.sin(phi1) + Math.sin(phi2)) / 2;
  const C = Math.cos(phi1) ** 2 + 2 * n * Math.sin(phi1);
  const rho0 = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(phi0))) / n;
  const R = 6371.0;
  const rho = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(lat * rad))) / n;
  const theta = n * (lon * rad - lam0);
  const ax = R * rho * Math.sin(theta);
  const ay = R * (rho0 - rho * Math.cos(theta));
  return [ax - min_x + margin, max_y - ay + margin];
}

// Buttery S-curve with fast center velocity & gentle cushioned landing
function easeSwoop(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Continuous dive velocity bell [0..1]
function bellSpeed(u) {
  const s = Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
  return s * s;
}

function computeCameraShake(tSec) {
  let sx = 0, sy = 0;
  for (const dt of MAJOR_DROPS) {
    const age = tSec - dt;
    if (age >= 0 && age < 0.28) {
      const mag = (1 - age / 0.28) ** 2 * 8.0;
      sx += Math.sin(age * 92 + dt * 13) * mag;
      sy += Math.cos(age * 108 + dt * 7) * mag * 0.8;
    }
  }
  for (const lb of LANDING_BEATS) {
    const age = tSec - lb;
    if (age >= 0 && age < 0.20) {
      const mag = (1 - age / 0.20) ** 2 * 2.6;
      sx += Math.sin(age * 70 + lb) * mag;
      sy += Math.cos(age * 82 + lb) * mag;
    }
  }
  return [sx, sy];
}

export class TrailerStage {
  constructor(canvas, data) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.data = data;
    this.grid = makeGrid(data.world.grid);
    this.uiShots = {};

    this.surfaceA = document.createElement("canvas");
    this.surfaceA.width = canvas.width;
    this.surfaceA.height = canvas.height;
    this.slotA = this._createSlot(this.surfaceA);

    this.surfaceB = null;
    this.slotB = null;
    this.splitSlots = null;
  }

  _createSlot(targetCanvas) {
    const cam = new Camera(this.data.world.width, this.data.world.height);
    cam.resize(targetCanvas.width, targetCanvas.height);
    const layers = new LayerRegistry();
    const state = { lensId: "terrain", hoverCell: -1, selectedCell: -1, selected: null };
    const renderer = new MapRenderer(targetCanvas, cam, this.grid, this.data, state, layers);
    renderer.dpr = 1;
    return { canvas: targetCanvas, cam, layers, state, renderer };
  }

  _ensureSlotB() {
    if (!this.slotB) {
      this.surfaceB = document.createElement("canvas");
      this.surfaceB.width = this.canvas.width;
      this.surfaceB.height = this.canvas.height;
      this.slotB = this._createSlot(this.surfaceB);
    }
    return this.slotB;
  }

  _ensureSplitSlots() {
    if (!this.splitSlots) {
      const colW = Math.round(this.canvas.width / 3);
      const colH = this.canvas.height;
      this.splitSlots = [0, 1, 2].map(() => {
        const c = document.createElement("canvas");
        c.width = colW;
        c.height = colH;
        return this._createSlot(c);
      });
    }
    return this.splitSlots;
  }

  async loadUiShots(urls) {
    const entries = await Promise.all(
      Object.entries(urls).map(([key, url]) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve([key, img]);
        img.onerror = () => resolve([key, null]);
        img.src = url;
      }))
    );
    for (const [k, img] of entries) {
      if (img) this.uiShots[k] = img;
    }
  }

  _applyAndDrawSlot(slot, cfg, tSec, u, refDim = "width") {
    slot.state.lensId = cfg.lens || "terrain";
    slot.state.selected = cfg.selected || null;
    slot.state.selectedCell = -1;
    for (const l of slot.layers.layers) {
      if (cfg.layers && Object.prototype.hasOwnProperty.call(cfg.layers, l.id)) {
        slot.layers.set(l.id, cfg.layers[l.id]);
      } else if (l.id !== "provinces") {
        slot.layers.set(l.id, false);
      }
    }

    const [x0, y0] = albersProjectLonLat(cfg.camStart.lon, cfg.camStart.lat, this.data.world.projection);
    const [x1, y1] = albersProjectLonLat(cfg.camEnd.lon, cfg.camEnd.lat, this.data.world.projection);
    const pxScale = refDim === "height"
      ? (slot.canvas.height / 800)
      : (slot.canvas.width / 1280);

    const e = cfg.mode === "hold" ? Math.max(0, Math.min(1, u)) : easeSwoop(u);
    slot.cam.x = x0 + (x1 - x0) * e;
    slot.cam.y = y0 + (y1 - y0) * e;

    const ln0 = Math.log(cfg.camStart.scale);
    const ln1 = Math.log(cfg.camEnd.scale);
    let lnS = ln0 + (ln1 - ln0) * e;
    if (cfg.mode === "swoop" && cfg.arcScale) {
      const lnArc = Math.log(cfg.arcScale);
      const midAvg = 0.5 * (ln0 + ln1);
      const dip = Math.max(0, midAvg - lnArc);
      lnS -= dip * 4 * e * (1 - e);
    }
    slot.cam.scale = Math.exp(lnS) * pxScale;

    const r = slot.renderer;
    const zoomDrift = r.snap ? Math.abs(Math.log2(slot.cam.scale / r.snap.scale)) : 99;
    if (!r._canBlit() || zoomDrift > 0.11) {
      r._renderStatic();
    }
    r.draw(false, tSec * 1000);
  }

  renderAt(tSec) {
    const t = Math.max(0, Math.min(DURATION_SEC - 0.001, tSec));
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height;
    const [sx, sy] = computeCameraShake(t);

    let barRatio = 0.036;
    let frameAlpha = 0.85;
    let dustIntensity = 0.65;
    let coordTelemetry = "";
    let swoopSpeed = 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#061015";
    ctx.fillRect(0, 0, W, H);

    // 1. Cold Open (0.0 -> 2.0s before map curtain lifts; 2.0 -> 5.0s continues smoothly into Descent)
    if (t < 2.0) {
      barRatio = 0.115;
      frameAlpha = 0.35;
      drawColdOpen(ctx, W, H, t);
      coordTelemetry = "INIT · ALBERS EQUAL-AREA PROJECTION";
    }
    // 2. Continuous Unbroken Geographic Flight (2.0 -> 16.4s)
    else if (t < 16.4) {
      const seg = FLIGHT_SEGMENTS.find((s) => t >= s.t0 && t < s.t1) || FLIGHT_SEGMENTS[FLIGHT_SEGMENTS.length - 1];
      const u = Math.max(0, Math.min(1, (t - seg.t0) / (seg.t1 - seg.t0)));
      this._applyAndDrawSlot(this.slotA, seg, t, u);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      ctx.restore();

      if (t < 5.0) {
        barRatio = 0.115 - Math.max(0, (t - 2.3) / 2.5) * 0.079;
        frameAlpha = 0.35 + Math.max(0, (t - 2.3) / 2.5) * 0.50;
        drawColdOpen(ctx, W, H, t);
        coordTelemetry = "DESCENT · 青绿九州全景俯瞰";
      } else {
        if (seg.mode === "swoop") swoopSpeed = bellSpeed(u);
        if (seg.title) {
          drawHeroTitleCard(ctx, W, H, seg, u, Boolean(seg.hero));
        }
        coordTelemetry = seg.badge || "AERIAL FLIGHT · 一镜纵览九州";
      }
    }
    // 3. Rhythmic Lens-Blade Gallery (16.4 -> 20.4s)
    else if (t < 20.4) {
      const wipe = LENS_WIPES.find((w) => t >= w.t0 && t < w.t1) || LENS_WIPES[LENS_WIPES.length - 1];
      const u = (t - LENS_GLIDE.t0) / (LENS_GLIDE.t1 - LENS_GLIDE.t0);
      const localAge = t - wipe.t0;
      const sweepP = Math.max(0, Math.min(1.18, (localAge / wipe.sweepDur) * 1.18));

      this._applyAndDrawSlot(this.slotA, { ...LENS_GLIDE, mode: "hold", lens: wipe.fromLens }, t, u);
      const slotB = this._ensureSlotB();
      this._applyAndDrawSlot(slotB, { ...LENS_GLIDE, mode: "hold", lens: wipe.toLens }, t, u);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);

      const angleRad = (wipe.angleDeg * Math.PI) / 180;
      const dx = Math.tan(angleRad) * H;
      const xTop = sweepP * (W + Math.abs(dx)) - Math.max(0, dx) * 0.4;
      const xBot = xTop + dx;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-200, -10);
      ctx.lineTo(xTop, -10);
      ctx.lineTo(xBot, H + 10);
      ctx.lineTo(-200, H + 10);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(this.surfaceB, 0, 0, W, H);
      ctx.restore();

      const lensData = this.data.lensById.get(wipe.toLens);
      drawBladeEdge(ctx, W, H, sweepP, angleRad, wipe, lensData);
      ctx.restore();
      coordTelemetry = "SCANNER · MULTI-LENS WIPE";
    }
    // 4. Continuous Swoop into Sichuan Marching-Ants Spotlight (20.4 -> 21.8s)
    else if (t < 21.8) {
      const u = (t - SICHUAN_SWOOP.t0) / (SICHUAN_SWOOP.t1 - SICHUAN_SWOOP.t0);
      swoopSpeed = bellSpeed(u) * 0.55;
      this._applyAndDrawSlot(this.slotA, SICHUAN_SWOOP, t, u);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      ctx.restore();
      drawHeroTitleCard(ctx, W, H, SICHUAN_SWOOP, u, false);
      coordTelemetry = SICHUAN_SWOOP.badge;
    }
    // 5. Unfurling Scroll 3-Way Split Screen (21.8 -> 24.0s)
    else if (t < 24.0) {
      const slots = this._ensureSplitSlots();
      const colW = W / 3;
      const u = (t - 21.8) / 2.2;
      // Darkened backdrop underneath unfurling columns
      ctx.fillStyle = "#061015";
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 3; i++) {
        const col = TRIPTYCH_COLS[i];
        if (t < col.enterAt) continue;
        const unfurl = easeOutCubic(Math.min(1, (t - col.enterAt) / 0.42));
        this._applyAndDrawSlot(slots[i], { ...col, mode: "hold" }, t, u, "height");
        ctx.save();
        ctx.beginPath();
        const revH = H * unfurl;
        const yClip = (i % 2 === 0) ? 0 : (H - revH);
        ctx.rect(i * colW, yClip, colW + 1, revH);
        ctx.clip();
        ctx.drawImage(slots[i].canvas, i * colW, 0, colW, H);
        ctx.restore();
      }
      drawTriptychOverlay(ctx, W, H, TRIPTYCH_COLS, t);
      barRatio = 0.028;
      coordTelemetry = "TRIPTYCH · THREE MEGA-CLUSTERS";
    }
    // 6. Floating v3 UI Showcase (24.0 -> 26.2s)
    else if (t < 26.2) {
      const u = (t - 24.0) / 2.2;
      this._applyAndDrawSlot(this.slotA, {
        mode: "hold", lens: "terrain",
        layers: { provinces: true, hsr: true, trade: true, wonders: true },
        camStart: { lon: 109.2, lat: 33.0, scale: 0.33 },
        camEnd: { lon: 106.8, lat: 34.4, scale: 0.27 },
      }, t, u);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      drawUiShowcase(ctx, W, H, this.uiShots, t);
      barRatio = 0.025;
      frameAlpha = 0.65;
      coordTelemetry = "HUD · SONG LACQUERWARE SYSTEM";
    }
    // 7. Grand Climax Panorama + Bottom 4-Metric Ribbon (26.2 -> 29.0s)
    else if (t < 29.0) {
      const u = (t - CLIMAX_PANORAMA.t0) / (CLIMAX_PANORAMA.t1 - CLIMAX_PANORAMA.t0);
      this._applyAndDrawSlot(this.slotA, { ...CLIMAX_PANORAMA, mode: "hold" }, t, easeOutCubic(u));
      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      ctx.restore();
      drawClimaxMetricRibbon(ctx, W, H, METRIC_RIBBON, t);
      coordTelemetry = CLIMAX_PANORAMA.badge;
    }
    // 8. Imperial Seal Finale (29.0 -> 32.0s)
    else {
      const u = (t - 29.0) / 3.0;
      this._applyAndDrawSlot(this.slotA, {
        mode: "hold", lens: "terrain",
        layers: { provinces: true, hsr: true, trade: true, wonders: true },
        camStart: { lon: 104.8, lat: 35.5, scale: 0.22 },
        camEnd: { lon: 104.2, lat: 35.8, scale: 0.20 },
      }, t, u);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      ctx.restore();
      barRatio = 0.040 + Math.min(0.06, u * 0.06);
      frameAlpha = Math.max(0, 1 - (t - 30.9) / 1.0);
      dustIntensity = Math.max(0.15, 0.9 - Math.max(0, t - 29.4) * 0.25);
      drawFinaleLockup(ctx, W, H, t);
    }

    drawFlightSwoopAura(ctx, W, H, swoopSpeed);
    drawGoldDust(ctx, W, H, t, dustIntensity);
    drawImpactFlashAndRing(ctx, W, H, t, MAJOR_DROPS);
    drawLetterboxAndFrame(ctx, W, H, barRatio, frameAlpha, t, coordTelemetry);
  }
}
