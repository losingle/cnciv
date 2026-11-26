// Continuous Qinglv Shanshui diorama terrain:
// - Layer 1: Clipped seamless biome ground, world-anchored cropland patchworks & rice terraces, lens wash
// - Layer 2: Global Y-sorted (z-ordered) mountains, cross-hex ridge bridges, hills, forests, dunes & suburban towns
import { COVER } from "../../terrain.js";
import { hash01 } from "../../hex.js";
import { css, mix, parseHex, rampColor } from "../../color.js";
import { fade, rng } from "./lod.js";
import { getSprite, makePattern, stampSprite, wrapDraw } from "../sprites.js";

const COVER_BASE = {
  [COVER.NONE]: [88, 126, 98],
  [COVER.DECIDUOUS]: [74, 128, 82],
  [COVER.EVERGREEN]: [40, 96, 76],
  [COVER.MIXED]: [58, 114, 84],
  [COVER.SCRUB]: [172, 148, 100],
  [COVER.GRASS]: [132, 162, 86],
  [COVER.PASTURE]: [106, 146, 84],
  [COVER.CROP]: [168, 162, 78],
  [COVER.WETLAND]: [62, 134, 118],
  [COVER.URBAN]: [130, 126, 116],
  [COVER.BARREN]: [188, 164, 122],
  [COVER.ICE]: [224, 234, 238],
};

function addOversizedHex(path, cx, cy, corners, mult = 1.12) {
  path.moveTo(cx + corners[0][0] * mult, cy + corners[0][1] * mult);
  for (let k = 1; k < 6; k++) {
    path.lineTo(cx + corners[k][0] * mult, cy + corners[k][1] * mult);
  }
  path.closePath();
}

/**
 * Precompute seamless biome patterns + cross-hex mountain & hill bridge links across adjacent Chinese hexes.
 */
export function buildTerrainGeometry(grid, world, provTints) {
  // 0. Build river-valley cell mask so major rivers (rank <= 5) carve clear gorges through ranges
  const riverCells = new Set();
  for (const rv of world.rivers || []) {
    if ((rv.rank || 9) > 5) continue;
    const pts = rv.pts || [];
    for (let i = 0; i < pts.length; i += 2) {
      const c = grid.cellAt(pts[i], pts[i + 1]);
      if (c >= 0) riverCells.add(c);
      if (i + 2 < pts.length) {
        const mc = grid.cellAt((pts[i] + pts[i + 2]) * 0.5, (pts[i + 1] + pts[i + 3]) * 0.5);
        if (mc >= 0) riverCells.add(mc);
      }
    }
  }

  // 1. Precompute bridge stamps between adjacent mountainous/hilly Chinese cells
  const bridges = [];
  const owner = world.owner;
  const relief = world.relief;
  const elev = world.elev;
  const elevMax = world.elev_max || elev;

  for (let i = 0; i < grid.size; i++) {
    if (owner[i] < 0 || relief[i] < 1) continue;
    if (riverCells.has(i)) continue;
    const x0 = grid.cx(i);
    const y0 = grid.cy(i);
    for (let d = 0; d < 3; d++) {
      const nb = grid.neighbour(i, d);
      if (nb < 0 || owner[nb] < 0 || relief[nb] < 1) continue;
      if (riverCells.has(nb)) continue;
      const rMin = Math.min(relief[i], relief[nb]);
      const rMax = Math.max(relief[i], relief[nb]);
      const x1 = grid.cx(nb);
      const y1 = grid.cy(nb);
      const em = Math.max(elevMax[i], elevMax[nb]);
      const ea = 0.5 * (elev[i] + elev[nb]);
      bridges.push({
        id: i * 3 + d,
        x: 0.5 * (x0 + x1),
        y: 0.5 * (y0 + y1),
        relief: rMin >= 2 ? 2 : rMax >= 2 && rMin === 1 ? 2 : 1,
        snow: em >= 4650,
        alpine: em >= 3600 || ea >= 2600,
        seed: ((i * 2654435761) ^ (nb * 1597334677)) >>> 0,
      });
    }
  }

  // 2. Precompute per-province mineral tint CSS strings
  const provTintWash = provTints.map((c) => css(c, 0.11));

  // 3. Seamless world-anchored textures (drawn with wrapDraw)
  const canopyPat = makePattern("tex-canopy", 149, (ctx, sz) => {
    const rand = rng(1009);
    for (let i = 0; i < 48; i++) {
      const x = rand() * sz, y = rand() * sz, r = 6 + rand() * 14;
      const light = rand() > 0.45;
      wrapDraw(ctx, sz, (c) => {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, light ? "rgba(104, 168, 114, 0.16)" : "rgba(16, 46, 36, 0.18)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      });
    }
  });

  const grassPat = makePattern("tex-grass", 139, (ctx, sz) => {
    const rand = rng(2029);
    ctx.lineCap = "round";
    for (let i = 0; i < 90; i++) {
      const x = rand() * sz, y = rand() * sz;
      const len = 5 + rand() * 9;
      ctx.strokeStyle = rand() > 0.5 ? "rgba(176, 198, 108, 0.18)" : "rgba(58, 92, 48, 0.14)";
      ctx.lineWidth = 0.9 + rand() * 0.8;
      wrapDraw(ctx, sz, (c) => {
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + len * 0.4, y - 2.4, x + len, y - 0.5);
        c.stroke();
      });
    }
  });

  const aridPat = makePattern("tex-arid", 163, (ctx, sz) => {
    const rand = rng(3037);
    ctx.strokeStyle = "rgba(128, 92, 52, 0.18)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const x = rand() * sz, y = rand() * sz, w = 16 + rand() * 24;
      wrapDraw(ctx, sz, (c) => {
        c.beginPath();
        c.moveTo(x - w, y);
        c.bezierCurveTo(x - w * 0.3, y - 4, x + w * 0.3, y + 4, x + w, y - 1);
        c.stroke();
      });
    }
    for (let i = 0; i < 55; i++) {
      const x = rand() * sz, y = rand() * sz;
      ctx.fillStyle = rand() > 0.5 ? "rgba(235, 214, 168, 0.16)" : "rgba(98, 74, 48, 0.16)";
      wrapDraw(ctx, sz, (c) => c.fillRect(x, y, 2.2, 1.6));
    }
  });

  // Plain cropland patchwork (阡陌田畴) that flows continuously across hex edges
  const cropPlainPat = makePattern("tex-crop-plain", 192, (ctx, sz) => {
    const rand = rng(5101);
    const cols = [
      "rgba(166, 184, 78, 0.34)",
      "rgba(132, 164, 74, 0.34)",
      "rgba(198, 178, 86, 0.34)",
      "rgba(110, 148, 88, 0.32)",
      "rgba(182, 148, 90, 0.28)",
    ];
    const step = 32;
    for (let gy = 0; gy < sz; gy += step) {
      for (let gx = 0; gx < sz; gx += step) {
        ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
        ctx.fillRect(gx + 1.2, gy + 1.2, step - 2.4, step - 2.4);
        // Sub-plots
        if (rand() > 0.38) {
          ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
          ctx.fillRect(gx + 1.2, gy + step * 0.52, step - 2.4, step * 0.44);
        }
        // Subtle furrow lines
        ctx.strokeStyle = "rgba(86, 102, 46, 0.22)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        if (rand() > 0.5) {
          ctx.moveTo(gx + 3, gy + step * 0.32); ctx.lineTo(gx + step - 3, gy + step * 0.32);
          ctx.moveTo(gx + 3, gy + step * 0.68); ctx.lineTo(gx + step - 3, gy + step * 0.68);
        } else {
          ctx.moveTo(gx + step * 0.35, gy + 3); ctx.lineTo(gx + step * 0.35, gy + step - 3);
          ctx.moveTo(gx + step * 0.68, gy + 3); ctx.lineTo(gx + step * 0.68, gy + step - 3);
        }
        ctx.stroke();
      }
    }
    // Crisp dark-loam field bunds
    ctx.strokeStyle = "rgba(62, 74, 38, 0.26)";
    ctx.lineWidth = 1.4;
    for (let p = 0; p <= sz; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, 0); ctx.lineTo(p, sz);
      ctx.moveTo(0, p); ctx.lineTo(sz, p);
      ctx.stroke();
    }
  });

  // Hilly terraced rice paddies (青绿水墨梯田)
  const cropHillPat = makePattern("tex-crop-hill", 160, (ctx, sz) => {
    ctx.strokeStyle = "rgba(222, 236, 198, 0.36)";
    ctx.lineWidth = 1.3;
    for (let y = 0; y < sz + 24; y += 14) {
      ctx.beginPath();
      for (let x = -20; x <= sz + 20; x += 10) {
        const yy = y + Math.sin((x / sz) * Math.PI * 2) * 8;
        if (x === -20) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(44, 78, 56, 0.24)";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let x = -20; x <= sz + 20; x += 10) {
        const yy = y + 3 + Math.sin((x / sz) * Math.PI * 2) * 8;
        if (x === -20) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(182, 218, 206, 0.28)";
      ctx.lineWidth = 1.2;
    }
  });

  return {
    riverCells,
    bridges,
    provTintWash,
    canopyPat,
    grassPat,
    aridPat,
    cropPlainPat,
    cropHillPat,
  };
}

/**
 * Layer 1: Clip everything strictly to smooth Chaikin landClipPath, draw foreign misty silk +
 * Chinese Qinglv ground, continuous world-anchored textures/croplands, lens wash, and subtle close-zoom grid.
 */
export function drawGroundLayer(ctx, view, grid, world, waterGeo, geo, rPx, lensOpts) {
  const { x0, y0, x1, y1 } = view;
  const R = grid.R;
  const { r0, r1, c0, c1 } = grid.range(x0 - R * 2, y0 - R * 2, x1 + R * 2, y1 + R * 2);
  const owner = world.owner;
  const water = world.water;
  const cover = world.cover;
  const elev = world.elev;
  const relief = world.relief;
  const pctCrop = world.pct?.crop;

  const { lens, stops, normFn, brush, hlCells } = lensOpts || {};
  const inLens = !!lens;

  ctx.save();
  if (waterGeo?.landClipPath) ctx.clip(waterGeo.landClipPath);

  // Soft base foreign land fill so nothing inside clip can ever leak ocean blue
  ctx.fillStyle = "#162b30";
  ctx.fillRect(x0 - 40, y0 - 40, x1 - x0 + 80, y1 - y0 + 80);

  const forestPath = new Path2D();
  const grassPath = new Path2D();
  const aridPath = new Path2D();
  const cropPlainPath = new Path2D();
  const cropHillPath = new Path2D();
  const tintPaths = inLens ? null : geo.provTintWash.map(() => new Path2D());

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const idx = r * grid.cols + c;
      if (water[idx] > 0) continue;
      const ow = owner[idx];
      const wx = grid.cx(idx);
      const wy = grid.cy(idx);

      if (ow === -2) {
        // Slightly warmer, legible misty Song-silk tone on neighboring landmass vs deep sea
        const e = elev[idx] || 100;
        const lum = Math.min(22, Math.round(e / 200));
        ctx.beginPath();
        addOversizedHex(ctx, wx, wy, grid.corners, 1.15);
        ctx.fillStyle = `rgb(${26 + lum},${49 + Math.round(lum * 0.9)},${52 + Math.round(lum * 0.7)})`;
        ctx.fill();
        continue;
      }

      // Chinese landmass base color or quantitative lens
      ctx.beginPath();
      addOversizedHex(ctx, wx, wy, grid.corners, 1.14);

      if (inLens && stops) {
        const val = lens.values[idx];
        const t = normFn(lens, val);
        if (t == null) {
          ctx.fillStyle = "#1b2e33";
        } else {
          const col = rampColor(stops, t);
          const dimmed =
            (brush && (val == null || val < brush[0] || val > brush[1])) ||
            (hlCells && hlCells.size > 0 && !hlCells.has(idx));
          ctx.fillStyle = css(dimmed ? mix(col, [18, 30, 34], 0.72) : col);
        }
        ctx.fill();
        if (hlCells && hlCells.has(idx)) {
          ctx.strokeStyle = "rgba(246, 222, 148, 0.9)";
          ctx.lineWidth = Math.max(1.5, R * 0.08);
          ctx.stroke();
        }
        continue;
      }

      const cov = cover[idx];
      let base = COVER_BASE[cov] || COVER_BASE[COVER.CROP];
      const el = elev[idx] || 0;
      if (el > 1500 && cov !== COVER.ICE) {
        const t = Math.min(0.48, (el - 1500) / 4800);
        base = mix(base, [64, 126, 114], t);
      }
      if (relief[idx] >= 2 && cov !== COVER.BARREN && cov !== COVER.ICE) {
        base = mix(base, [48, 108, 92], 0.25);
      }
      ctx.fillStyle = css(base);
      ctx.fill();

      // Add to provincial wash batch & continuous seamless texture batches
      if (tintPaths && ow >= 0 && tintPaths[ow]) {
        addOversizedHex(tintPaths[ow], wx, wy, grid.corners, 1.04);
      }
      if (cov === COVER.DECIDUOUS || cov === COVER.EVERGREEN || cov === COVER.MIXED) {
        addOversizedHex(forestPath, wx, wy, grid.corners, 1.08);
      } else if (cov === COVER.GRASS || cov === COVER.PASTURE) {
        addOversizedHex(grassPath, wx, wy, grid.corners, 1.08);
      } else if (cov === COVER.BARREN || cov === COVER.SCRUB) {
        addOversizedHex(aridPath, wx, wy, grid.corners, 1.08);
      }
      const cropPctVal = pctCrop ? pctCrop[idx] : 0;
      if (cov === COVER.CROP || cropPctVal >= 24) {
        addOversizedHex(relief[idx] >= 1 ? cropHillPath : cropPlainPath, wx, wy, grid.corners, 1.08);
      }
    }
  }

  // Batch-fill subtle provincial mineral tint washes & seamless world-anchored textures (1 draw call per family!)
  if (!inLens) {
    for (let p = 0; p < tintPaths.length; p++) {
      ctx.fillStyle = geo.provTintWash[p];
      ctx.fill(tintPaths[p]);
    }
    const texScale = rPx < 10 ? 1.55 : rPx < 28 ? 0.9 : 0.45;
    const applyPat = (tile, path, mult = 1) => {
      const pat = ctx.createPattern(tile, "repeat");
      if (!pat) return;
      pat.setTransform(new DOMMatrix().scale(texScale * mult, texScale * mult));
      ctx.fillStyle = pat;
      ctx.fill(path);
    };
    applyPat(geo.grassPat, grassPath, 1.0);
    applyPat(geo.canopyPat, forestPath, 1.0);
    applyPat(geo.aridPat, aridPath, 1.0);
    applyPat(geo.cropPlainPat, cropPlainPath, 0.72);
    applyPat(geo.cropHillPat, cropHillPath, 0.75);
  }

  // Faint tactical hex grid only deep up close
  if (rPx >= 26) {
    const a = 0.08 * fade(rPx, 26, 52);
    ctx.strokeStyle = inLens ? `rgba(255,250,235,${(a * 1.4).toFixed(3)})` : `rgba(232,216,174,${a.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.5, R * 0.016);
    ctx.beginPath();
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * grid.cols + c;
        if (owner[idx] < 0) continue;
        const wx = grid.cx(idx);
        const wy = grid.cy(idx);
        ctx.moveTo(wx + grid.corners[0][0], wy + grid.corners[0][1]);
        for (let k = 1; k < 6; k++) ctx.lineTo(wx + grid.corners[k][0], wy + grid.corners[k][1]);
        ctx.closePath();
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}

// ---------- Cached Paint Functions in R=1 Unit Space (for global Y-sorted diorama stamps) ----------

function paintMountain(ctx, kind, variant, bridge, farOverview = false) {
  const rand = rng(variant * 139 + (bridge ? 5003 : 29));
  const snow = kind === "snow";
  const alpine = kind === "alpine";
  const peaks = bridge ? 1 + (variant & 1) : 1 + (variant % 3 === 0 ? 1 : 0);
  const baseSpan = bridge ? 0.88 : 1.04;

  const shGrad = ctx.createRadialGradient(0.14, 0.06, 0.08, 0.14, 0.06, baseSpan * 0.90);
  shGrad.addColorStop(0, farOverview ? "rgba(10, 24, 24, 0.16)" : "rgba(10, 24, 24, 0.28)");
  shGrad.addColorStop(1, "rgba(10, 24, 24, 0)");
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(0.14, 0.06, baseSpan * 0.90, 0.22, 0.10, 0, Math.PI * 2);
  ctx.fill();

  for (let p = 0; p < peaks; p++) {
    const isMain = p === 0;
    const ox = peaks === 1 ? (rand() - 0.5) * 0.24 : (p - (peaks - 1) / 2) * (bridge ? 0.38 : 0.44) + (rand() - 0.5) * 0.14;
    const oy = (rand() - 0.42) * 0.16 + (isMain ? 0.04 : -0.05);
    const mw = (isMain ? 0.68 : 0.48) * (0.86 + rand() * 0.28);
    const mh = (isMain ? 0.78 : 0.52) * (snow ? 1.14 : alpine ? 1.02 : 0.84) * (0.82 + rand() * 0.30);
    const skew = (rand() - 0.5) * 0.24;
    const apexX = ox + skew;
    const apexY = oy - mh;

    const lx = ox - mw, ly = oy - 0.04;
    const rx = ox + mw, ry = oy - 0.02;
    const bx = ox + mw * 0.08, by = oy + 0.12;

    const g = ctx.createLinearGradient(apexX, apexY, ox, by);
    if (snow) {
      g.addColorStop(0, "#eef6f8");
      g.addColorStop(0.28, "#72b0b0");
      g.addColorStop(0.68, "#2b6e6c");
      g.addColorStop(0.88, "rgba(156, 122, 78, 0.84)");
      g.addColorStop(1, "rgba(156, 122, 78, 0)");
    } else if (alpine) {
      g.addColorStop(0, "#629e9a");
      g.addColorStop(0.24, "#3b7e7f");
      g.addColorStop(0.64, "#245759");
      g.addColorStop(0.88, "rgba(150, 118, 76, 0.82)");
      g.addColorStop(1, "rgba(150, 118, 76, 0)");
    } else {
      g.addColorStop(0, "#4ea088");
      g.addColorStop(0.58, "#2b6e5c");
      g.addColorStop(0.86, "rgba(164, 126, 76, 0.82)");
      g.addColorStop(1, "rgba(164, 126, 76, 0)");
    }

    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.bezierCurveTo(lx + mw * 0.35, oy - mh * 0.32, apexX - mw * 0.25, apexY + mh * 0.22, apexX, apexY);
    ctx.bezierCurveTo(apexX + mw * 0.24, apexY + mh * 0.20, rx - mw * 0.32, oy - mh * 0.34, rx, ry);
    ctx.quadraticCurveTo(bx, by, lx, ly);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    const sg = ctx.createLinearGradient(apexX, apexY, ox + mw * 0.3, by);
    sg.addColorStop(0, snow ? "rgba(16, 46, 58, 0.44)" : "rgba(14, 36, 40, 0.42)");
    sg.addColorStop(0.82, "rgba(14, 36, 40, 0.22)");
    sg.addColorStop(1, "rgba(14, 36, 40, 0)");
    ctx.beginPath();
    ctx.moveTo(apexX, apexY);
    ctx.quadraticCurveTo(apexX - mw * 0.10, oy - mh * 0.44, bx, by);
    ctx.quadraticCurveTo(ox + mw * 0.52, by * 0.65, rx, ry);
    ctx.bezierCurveTo(rx - mw * 0.32, oy - mh * 0.34, apexX + mw * 0.24, apexY + mh * 0.20, apexX, apexY);
    ctx.closePath();
    ctx.fillStyle = sg;
    ctx.fill();

    ctx.strokeStyle = farOverview ? "rgba(16, 34, 30, 0.20)" : "rgba(16, 34, 30, 0.54)";
    ctx.lineWidth = farOverview ? 0.018 : 0.026;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lx + mw * 0.08, ly - 0.03);
    ctx.bezierCurveTo(lx + mw * 0.38, oy - mh * 0.35, apexX - mw * 0.25, apexY + mh * 0.22, apexX, apexY);
    ctx.bezierCurveTo(apexX + mw * 0.24, apexY + mh * 0.20, rx - mw * 0.35, oy - mh * 0.36, rx - mw * 0.08, ry - 0.02);
    ctx.stroke();

    if (!farOverview) {
      ctx.strokeStyle = "rgba(16, 40, 36, 0.35)";
      ctx.lineWidth = 0.02;
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.quadraticCurveTo(apexX - mw * 0.08, oy - mh * 0.44, ox + mw * 0.06, oy - 0.02);
      ctx.stroke();
      for (const s of [-1.4, -0.7, 0.7, 1.4]) {
        ctx.beginPath();
        const sx0 = apexX + s * mw * 0.11;
        const sy0 = oy - mh * (0.70 - Math.abs(s) * 0.14);
        ctx.moveTo(sx0, sy0);
        ctx.quadraticCurveTo(sx0 + s * 0.05, oy - mh * 0.35, ox + s * mw * 0.22, oy - 0.04);
        ctx.stroke();
      }
    }

    if (snow) {
      const cap = isMain ? 0.36 : 0.26;
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(apexX - mw * cap * 0.95, apexY + mh * cap);
      ctx.lineTo(apexX - mw * cap * 0.30, apexY + mh * (cap * 0.74));
      ctx.lineTo(apexX + mw * cap * 0.18, apexY + mh * (cap * 1.08));
      ctx.lineTo(apexX + mw * cap * 0.88, apexY + mh * (cap * 0.88));
      ctx.closePath();
      ctx.fillStyle = "rgba(244, 250, 252, 0.90)";
      ctx.fill();
    }
  }
}

function paintHill(ctx, variant) {
  const rand = rng(variant * 131 + 41);
  const w = 0.72 + rand() * 0.18;
  const h = 0.34 + rand() * 0.12;
  const skew = (rand() - 0.5) * 0.22;

  const g = ctx.createLinearGradient(skew, -h, 0, 0.12);
  g.addColorStop(0, "#4c9878");
  g.addColorStop(0.55, "#34725a");
  g.addColorStop(0.85, "rgba(156, 126, 80, 0.65)");
  g.addColorStop(1, "rgba(156, 126, 80, 0)");
  ctx.beginPath();
  ctx.moveTo(-w, 0.0);
  ctx.bezierCurveTo(-w * 0.42, -h * 0.95, skew - w * 0.15, -h, skew, -h * 0.92);
  ctx.bezierCurveTo(skew + w * 0.22, -h * 0.95, w * 0.46, -h * 0.78, w, 0.02);
  ctx.quadraticCurveTo(0, 0.14, -w, 0.0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  // Gentle shaded slope & ridge accent
  ctx.strokeStyle = "rgba(18, 40, 32, 0.38)";
  ctx.lineWidth = 0.022;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-w * 0.84, -0.02);
  ctx.bezierCurveTo(-w * 0.40, -h * 0.94, skew - w * 0.15, -h, skew, -h * 0.92);
  ctx.bezierCurveTo(skew + w * 0.22, -h * 0.95, w * 0.44, -h * 0.74, w * 0.84, 0.0);
  ctx.stroke();
}

function paintTreeCluster(ctx, style, variant) {
  const rand = rng(variant * 193 + (style === "conifer" ? 7 : style === "evergreen" ? 19 : 31));
  const count = 3 + (variant % 2);
  for (let i = 0; i < count; i++) {
    const ox = (i - (count - 1) / 2) * 0.22 + (rand() - 0.5) * 0.08;
    const oy = (rand() - 0.5) * 0.1;
    const sc = 0.85 + rand() * 0.32;
    ctx.fillStyle = "rgba(12, 26, 22, 0.26)";
    ctx.beginPath();
    ctx.ellipse(ox + 0.06 * sc, oy + 0.03, 0.14 * sc, 0.06 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.strokeStyle = "#4c3828";
    ctx.lineWidth = 0.036 * sc;
    ctx.beginPath();
    ctx.moveTo(ox, oy + 0.02);
    ctx.lineTo(ox, oy - 0.16 * sc);
    ctx.stroke();

    if (style === "conifer") {
      for (let t = 0; t < 2; t++) {
        const bw = (0.15 - t * 0.035) * sc;
        const by = oy - (0.06 + t * 0.12) * sc;
        const tip = by - 0.20 * sc;
        ctx.beginPath();
        ctx.moveTo(ox, tip);
        ctx.lineTo(ox - bw, by);
        ctx.lineTo(ox + bw, by);
        ctx.closePath();
        ctx.fillStyle = t === 0 ? "#245848" : "#32705a";
        ctx.fill();
        ctx.strokeStyle = "rgba(12, 30, 24, 0.45)";
        ctx.lineWidth = 0.018;
        ctx.stroke();
      }
    } else {
      const colMain = style === "evergreen" ? "#26624e" : "#4a8652";
      const colHi = style === "evergreen" ? "#3b8064" : "#6ca868";
      const colSh = style === "evergreen" ? "#194336" : "#2f5f3c";
      const cy = oy - 0.2 * sc;
      const cr = 0.13 * sc;
      ctx.fillStyle = colSh;
      ctx.beginPath();
      ctx.arc(ox + cr * 0.32, cy + cr * 0.12, cr * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colMain;
      ctx.beginPath();
      ctx.arc(ox, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colHi;
      ctx.beginPath();
      ctx.arc(ox - cr * 0.28, cy - cr * 0.24, cr * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(14, 34, 24, 0.42)";
      ctx.lineWidth = 0.018;
      ctx.beginPath();
      ctx.arc(ox, cy, cr, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function paintTownSprawl(ctx, variant) {
  const rand = rng(variant * 257 + 11);
  // Courtyard houses with grey tiles (白墙黛瓦小聚落)
  const n = 3;
  for (let i = 0; i < n; i++) {
    const ox = (i - 1) * 0.24 + (rand() - 0.5) * 0.08;
    const oy = (rand() - 0.5) * 0.14;
    const w = 0.16, h = 0.11;
    ctx.fillStyle = "rgba(10, 20, 22, 0.24)";
    ctx.fillRect(ox - w * 0.4, oy - h * 0.4, w, h);
    // Warm grey-ochre wall
    ctx.fillStyle = "#c8beaa";
    ctx.fillRect(ox - w * 0.5, oy - h, w, h * 0.8);
    // Slate pitched roof
    ctx.fillStyle = "#3a4d54";
    ctx.beginPath();
    ctx.moveTo(ox - w * 0.62, oy - h * 0.9);
    ctx.lineTo(ox, oy - h * 1.45);
    ctx.lineTo(ox + w * 0.62, oy - h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Layer 2: Push Y-sorted diorama terrain stamps (bridges, mountains, hills, forests, towns) into shared `out` array.
 */
export function collectTerrainStamps(view, grid, world, geo, rPx, occupiedCells, out, inLens = false) {
  if (rPx < 2.8) return;
  const R = grid.R;
  const { x0, y0, x1, y1 } = view;
  const { r0, r1, c0, c1 } = grid.range(x0 - R * 2, y0 - R * 2, x1 + R * 2, y1 + R * 2);
  const owner = world.owner;
  const relief = world.relief;
  const cover = world.cover;
  const elev = world.elev;
  const elevMax = world.elev_max || elev;
  const pctDev = world.pct?.developed;
  const pctForest = world.pct?.forest;
  const farOverview = rPx < 7.5;
  const baseAlpha = inLens ? 0.32 : farOverview ? 0.62 : 1.0;

  // 1. Sparse selective ridge bridges (continuous chains without wall-to-wall cone saturation)
  if (rPx >= 8.5) {
    for (let i = 0; i < geo.bridges.length; i++) {
      const b = geo.bridges[i];
      if (b.x < x0 - R * 1.6 || b.x > x1 + R * 1.6 || b.y < y0 - R * 1.6 || b.y > y1 + R * 1.6) continue;
      if (hash01(b.id, 91) > 0.42) continue;
      if (b.relief === 1 && rPx < 12) continue;
      if (b.relief >= 2) {
        const kind = b.snow ? "snow" : b.alpine ? "alpine" : "qinglv";
        const v12 = b.seed % 12;
        const sp = getSprite(`mt-b:${kind}:${v12}`, rPx * 0.9, [-1.18, -1.25, 1.18, 0.36], (c) => paintMountain(c, kind, v12, true, false));
        out.push({ z: b.y + R * 0.14, sp, x: b.x, y: b.y, r: R * 0.80, alpha: baseAlpha });
      } else {
        const v4 = b.seed % 4;
        const sp = getSprite(`hl-b:${v4}`, rPx * 0.85, [-0.96, -0.62, 0.96, 0.24], (c) => paintHill(c, v4 + 8));
        out.push({ z: b.y + R * 0.08, sp, x: b.x, y: b.y, r: R * 0.78, alpha: baseAlpha });
      }
    }
  }

  // 2. Per-cell mountains, hills, forest clusters & suburban town sprawl
  const drawHills = rPx >= 8.5;
  const drawTrees = rPx >= 11.5;
  const drawTowns = rPx >= 15;
  const riverCells = geo.riverCells;

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const idx = r * grid.cols + c;
      if (owner[idx] < 0) continue;
      const wx = grid.cx(idx);
      const wy = grid.cy(idx);
      const rel = relief[idx];
      const cov = cover[idx];
      const hasMajorSite = occupiedCells && occupiedCells.has(idx);
      const inRiver = riverCells && riverCells.has(idx);

      if (rel >= 2 && !hasMajorSite) {
        // Let major river gorges stay open & visible through ranges; skip dense overview tiles
        if (inRiver && hash01(idx, 67) > 0.25) continue;
        if (farOverview && rel < 3 && hash01(idx, 71) > 0.56) continue;
        const isSnow = (elevMax[idx] || 0) >= 4650 || (rel === 3 && (elev[idx] || 0) >= 4350);
        const isAlp = !isSnow && ((elevMax[idx] || 0) >= 3600 || (elev[idx] || 0) >= 2600);
        const kind = isSnow ? "snow" : isAlp ? "alpine" : "qinglv";
        const v16 = Math.floor(hash01(idx, 53) * 16);
        const ox = (hash01(idx, 11) - 0.5) * R * 0.76;
        const oy = (hash01(idx, 13) - 0.5) * R * 0.56;
        const scVar = farOverview ? 1.06 : (inRiver ? 0.68 : 0.84 + hash01(idx, 59) * 0.34);
        const fKey = farOverview ? "far" : "hi";
        const sp = getSprite(`mt:${kind}:${v16}:${fKey}`, rPx, [-1.32, -1.35, 1.32, 0.38], (ctx) => paintMountain(ctx, kind, v16, false, farOverview));
        out.push({ z: wy + oy + R * 0.22, sp, x: wx + ox, y: wy + oy, r: R * scVar, alpha: baseAlpha });
      } else if (rel === 1 && drawHills && !hasMajorSite && !inRiver) {
        const v4 = Math.floor(hash01(idx, 61) * 8);
        const ox = (hash01(idx, 17) - 0.5) * R * 0.42;
        const oy = (hash01(idx, 19) - 0.5) * R * 0.30;
        const sp = getSprite(`hl:${v4}`, rPx, [-0.96, -0.62, 0.96, 0.24], (ctx) => paintHill(ctx, v4));
        out.push({ z: wy + oy + R * 0.1, sp, x: wx + ox, y: wy + oy, r: R * 0.92, alpha: baseAlpha });
      }

      if (drawTrees && !hasMajorSite && !inLens) {
        const fPct = pctForest ? pctForest[idx] : 0;
        const isFor = cov === COVER.DECIDUOUS || cov === COVER.EVERGREEN || cov === COVER.MIXED || fPct >= 28;
        if (isFor && rel < 3) {
          const style = cov === COVER.MIXED || (elev[idx] > 1800) ? "conifer" : cov === COVER.EVERGREEN ? "evergreen" : "deciduous";
          const v4 = Math.floor(hash01(idx, 73) * 4);
          const ox = (hash01(idx, 23) - 0.5) * R * 0.65;
          const oy = (hash01(idx, 29) - 0.5) * R * 0.52;
          const sp = getSprite(`tr:${style}:${v4}`, rPx * 0.9, [-0.55, -0.52, 0.55, 0.22], (ctx) => paintTreeCluster(ctx, style, v4));
          out.push({ z: wy + oy + R * 0.14, sp, x: wx + ox, y: wy + oy, r: R * 0.92 });
        }
      }

      if (drawTowns && !hasMajorSite && !inLens) {
        const dev = pctDev ? pctDev[idx] : 0;
        if (dev >= 6 || cov === COVER.URBAN) {
          const v3 = idx % 3;
          const ox = (hash01(idx, 37) - 0.5) * R * 0.5;
          const oy = (hash01(idx, 41) - 0.5) * R * 0.4;
          const sp = getSprite(`town:${v3}`, rPx * 0.85, [-0.55, -0.42, 0.55, 0.20], (ctx) => paintTownSprawl(ctx, v3));
          out.push({ z: wy + oy + R * 0.1, sp, x: wx + ox, y: wy + oy, r: R * 0.95 });
        }
      }
    }
  }
}

export function drawStamps(ctx, list) {
  list.sort((a, b) => a.z - b.z);
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const hasAlpha = it.alpha != null && it.alpha < 0.99;
    if (hasAlpha) {
      ctx.save();
      ctx.globalAlpha = it.alpha;
    }
    if (it.sp) {
      stampSprite(ctx, it.sp, it.x, it.y, it.r);
    } else if (it.fn) {
      it.fn(ctx);
    }
    if (hasAlpha) ctx.restore();
  }
}

// Preserved individual hex showcase tile for /dev/art.html
export function drawLandTile(ctx, cx, cy, r, { relief = 0, cover = 7, elev = 200, variant = 0 }, tier = 2) {
  let base = COVER_BASE[cover] || COVER_BASE[COVER.CROP];
  if (elev > 1500 && cover !== COVER.ICE) {
    base = mix(base, parseHex("#407e72"), Math.min(0.45, (elev - 1500) / 4800));
  }
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, css(mix(base, [242, 232, 200], 0.12)));
  grad.addColorStop(1, css(mix(base, [20, 42, 36], 0.16)));
  ctx.fillStyle = grad;
  ctx.fill();

  if (tier >= 1 && cover === COVER.CROP) {
    ctx.strokeStyle = relief >= 1 ? "rgba(222, 236, 198, 0.48)" : "rgba(86, 102, 46, 0.36)";
    ctx.lineWidth = Math.max(0.7, r * 0.032);
    for (let k = -2; k <= 2; k++) {
      const y = cy + k * r * 0.2;
      ctx.beginPath();
      if (relief >= 1) {
        ctx.moveTo(cx - r * 0.65, y);
        ctx.quadraticCurveTo(cx, y - r * 0.16, cx + r * 0.65, y);
      } else {
        ctx.moveTo(cx - r * 0.6, y); ctx.lineTo(cx + r * 0.6, y);
        ctx.moveTo(cx + k * r * 0.22, cy - r * 0.55); ctx.lineTo(cx + k * r * 0.22, cy + r * 0.55);
      }
      ctx.stroke();
    }
  } else if (tier >= 1 && (cover === COVER.BARREN || cover === COVER.SCRUB)) {
    ctx.strokeStyle = "rgba(128, 92, 52, 0.42)";
    ctx.lineWidth = Math.max(0.7, r * 0.032);
    for (let k = -1; k <= 1; k++) {
      const y = cy + k * r * 0.24;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.58, y + r * 0.06);
      ctx.bezierCurveTo(cx - r * 0.18, y - r * 0.14, cx + r * 0.18, y + r * 0.14, cx + r * 0.58, y - r * 0.04);
      ctx.stroke();
    }
  }
  if (relief >= 2) {
    ctx.save();
    ctx.translate(cx, cy + r * 0.16);
    ctx.scale(r * 0.72, r * 0.72);
    paintMountain(ctx, relief === 3 || elev >= 3800 ? "snow" : elev >= 2200 ? "alpine" : "qinglv", variant, false);
    ctx.restore();
  } else if (relief === 1 && tier >= 1) {
    ctx.save();
    ctx.translate(cx, cy + r * 0.18);
    ctx.scale(r * 0.78, r * 0.78);
    paintHill(ctx, variant);
    ctx.restore();
  }
  if (tier >= 1 && (cover === COVER.DECIDUOUS || cover === COVER.EVERGREEN || cover === COVER.MIXED)) {
    ctx.save();
    ctx.translate(cx, cy + r * 0.26);
    ctx.scale(r * 0.85, r * 0.85);
    paintTreeCluster(ctx, cover === COVER.MIXED ? "conifer" : cover === COVER.EVERGREEN ? "evergreen" : "deciduous", variant);
    ctx.restore();
  }
}
