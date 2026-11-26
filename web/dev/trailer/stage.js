// Multi-renderer 1080p cinema stage: speed-ramped camera dives, live blade lens wipes, 3-way triptych splits & UI showcase.
import { makeGrid } from "../../js/hex.js";
import { Camera } from "../../js/camera.js";
import { MapRenderer } from "../../js/render/map.js";
import { LayerRegistry } from "../../js/render/overlays.js";
import {
  BEAT_DROPS, CHAPTERS, DURATION_SEC, LENS_WIPES,
  RAPID_CUTS, STAT_SLAMS, TRIPTYCH_COLS, UI_SHOWCASE, WHIP_CUTS,
} from "./storyboard.js";
import {
  drawBladeEdge, drawColdOpen, drawFinaleLockup, drawGoldDust,
  drawHeroTitleCard, drawImpactFlashAndRing, drawLetterboxAndFrame,
  drawRapidCutHud, drawStatSlam, drawTriptychOverlay, drawUiShowcase,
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

function easeSmooth(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

// Fast-in dive -> slow-mo hold -> crisp out ramp
function speedRamp(u) {
  const t = Math.max(0, Math.min(1, u));
  if (t < 0.42) {
    const p = t / 0.42;
    return 0.72 * (1 - Math.pow(1 - p, 2.6));
  }
  return 0.72 + 0.28 * ((t - 0.42) / 0.58);
}

function computeImpactShake(tSec) {
  let sx = 0, sy = 0;
  for (const dt of BEAT_DROPS) {
    const age = tSec - dt;
    if (age >= 0 && age < 0.28) {
      const mag = (1 - age / 0.28) ** 2 * 9.5;
      sx += Math.sin(age * 95 + dt * 13) * mag;
      sy += Math.cos(age * 112 + dt * 7) * mag * 0.8;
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

  _configureSlot(slot, cfg, tSec, ease, zoomMul = 1.0, refDim = "width") {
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

    slot.cam.x = x0 + (x1 - x0) * ease;
    slot.cam.y = y0 + (y1 - y0) * ease;
    slot.cam.scale = (cfg.camStart.scale + (cfg.camEnd.scale - cfg.camStart.scale) * ease) * pxScale * zoomMul;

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
    const [sx, sy] = computeImpactShake(t);

    let barRatio = 0.036;
    let frameAlpha = 0.85;
    let dustIntensity = 0.65;
    let coordTelemetry = "";

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#061015";
    ctx.fillRect(0, 0, W, H);

    // 1. ACT III: Diagonal Golden Blade Lens Wipes (12.0 - 16.0s)
    if (t >= 12.0 && t < 16.0) {
      const wipe = LENS_WIPES.find((w) => t >= w.t0 && t < w.t1) || LENS_WIPES[LENS_WIPES.length - 1];
      const baseChap = CHAPTERS.find((c) => c.id === "lens_glide");
      const u = (t - baseChap.t0) / (baseChap.t1 - baseChap.t0);
      const localAge = t - wipe.t0;
      const sweepP = Math.max(0, Math.min(1.18, (localAge / wipe.sweepDur) * 1.18));

      this._configureSlot(this.slotA, { ...baseChap, lens: wipe.fromLens }, t, easeSmooth(u));
      const slotB = this._ensureSlotB();
      this._configureSlot(slotB, { ...baseChap, lens: wipe.toLens }, t, easeSmooth(u));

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
    // 2. ACT IVb: 3-Way Vertical Split-Screen Triptych (18.0 - 20.0s)
    else if (t >= 18.0 && t < 20.0) {
      const slots = this._ensureSplitSlots();
      const colW = W / 3;
      const u = (t - 18.0) / 2.0;
      for (let i = 0; i < 3; i++) {
        const col = TRIPTYCH_COLS[i];
        if (t < col.enterAt) continue;
        const punch = 1 + 0.05 * Math.exp(-(t - col.enterAt) * 14);
        this._configureSlot(slots[i], col, t, easeSmooth(u), punch, "height");
        ctx.drawImage(slots[i].canvas, i * colW + sx * 0.4, sy * 0.4, colW, H);
      }
      drawTriptychOverlay(ctx, W, H, TRIPTYCH_COLS, t);
      barRatio = 0.028;
      coordTelemetry = "TRIPTYCH · THREE MEGA-CLUSTERS";
    }
    // 3. ACT IVa: Rapid Staccato Beat Cuts (16.0 - 18.0s)
    else if (t >= 16.0 && t < 18.0) {
      const cut = RAPID_CUTS.find((c) => t >= c.t0 && t < c.t1) || RAPID_CUTS[RAPID_CUTS.length - 1];
      const u = (t - cut.t0) / (cut.t1 - cut.t0);
      const punch = 1 + 0.085 * Math.exp(-(t - cut.t0) * 15);
      this._configureSlot(this.slotA, cut, t, easeSmooth(u), punch);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.drawImage(this.surfaceA, 0, 0, W, H);
      ctx.restore();
      drawRapidCutHud(ctx, W, H, cut, u);
      barRatio = 0.042;
      coordTelemetry = `RAPID CUT · ${cut.title}`;
    }
    // 4. All Other Continuous Acts (I Cold Open, II Landmarks, IVc UI Showcase, V Stats + Climax, VI Finale)
    else {
      const chap = CHAPTERS.find((c) => t >= c.t0 && t < c.t1) || CHAPTERS[CHAPTERS.length - 1];
      const u = Math.max(0, Math.min(1, (t - chap.t0) / (chap.t1 - chap.t0)));
      const ease = chap.speedRamp ? speedRamp(u) : easeSmooth(u);

      if (t >= 1.75) {
        this._configureSlot(this.slotA, chap, t, ease);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.drawImage(this.surfaceA, 0, 0, W, H);
        ctx.restore();
      }

      if (t < 4.0) {
        barRatio = 0.115 - Math.max(0, (t - 2.2) / 1.8) * 0.079;
        frameAlpha = 0.35 + Math.max(0, (t - 2.0) / 2.0) * 0.5;
        drawColdOpen(ctx, W, H, t);
        coordTelemetry = "INIT · ALBERS EQUAL-AREA PROJECTION";
      } else if (t < 12.0) {
        // Directional whip-pan ghost streaks near 8.0s & 10.0s transitions
        for (const wc of WHIP_CUTS) {
          const dist = Math.abs(t - wc);
          if (dist < 0.14) {
            ctx.save();
            ctx.globalAlpha = (1 - dist / 0.14) * 0.42;
            ctx.drawImage(this.surfaceA, (t < wc ? -70 : 70) * (1 - dist / 0.14), 0, W, H);
            ctx.restore();
          }
        }
        drawHeroTitleCard(ctx, W, H, chap, u, chap.id === "pano");
        coordTelemetry = chap.badge || "PANORAMA · 青绿九州";
      } else if (t >= 20.0 && t < 22.0) {
        barRatio = 0.025;
        frameAlpha = 0.65;
        drawUiShowcase(ctx, W, H, this.uiShots, t);
        coordTelemetry = "HUD · SONG LACQUERWARE SYSTEM";
      } else if (t >= 22.0 && t < 24.0) {
        const stat = STAT_SLAMS.find((s) => t >= s.t0 && t < s.t1) || STAT_SLAMS[STAT_SLAMS.length - 1];
        const su = (t - stat.t0) / (stat.t1 - stat.t0);
        drawStatSlam(ctx, W, H, stat)(su);
        barRatio = 0.048;
        coordTelemetry = "METRICS · NATIONAL & COUNTY AUDIT";
      } else if (t >= 24.0 && t < 28.0) {
        barRatio = 0.036;
        drawHeroTitleCard(ctx, W, H, chap, u, true);
        coordTelemetry = chap.badge || "CLIMAX · 九州宏图";
      } else if (t >= 28.0) {
        barRatio = 0.045 + Math.min(0.06, ((t - 28.0) / 4.0) * 0.06);
        frameAlpha = Math.max(0, 1 - (t - 30.8) / 1.1);
        dustIntensity = Math.max(0.15, 0.9 - (t - 28.5) * 0.22);
        drawFinaleLockup(ctx, W, H, t);
        coordTelemetry = "";
      }
    }

    drawGoldDust(ctx, W, H, t, dustIntensity);
    drawImpactFlashAndRing(ctx, W, H, t, BEAT_DROPS);
    drawLetterboxAndFrame(ctx, W, H, barRatio, frameAlpha, t, coordTelemetry);
  }
}
