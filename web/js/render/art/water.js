// Organic Chaikin-smoothed coastlines, seamless bathymetry, China Great Lakes & tapered Qinglv rivers.
import { makePattern, wrapDraw } from "../sprites.js";
import { rng } from "./lod.js";

const E_VEC = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
];

function projectLonLat(lon, lat, proj) {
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

// Chaikin corner cutting on a closed ring while tracking whether each segment is a real sea coast
function chaikinClosed(pts, flags, iterations = 3) {
  let cur = pts;
  let curFlags = flags;
  for (let it = 0; it < iterations; it++) {
    const n = cur.length;
    const next = [];
    const nextFlags = [];
    for (let i = 0; i < n; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      const f = curFlags[i];
      const fNext = curFlags[(i + 1) % n];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      nextFlags.push(f);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
      nextFlags.push(f && fNext);
    }
    cur = next;
    curFlags = nextFlags;
  }
  return { pts: cur, flags: curFlags };
}

function chaikinSimple(pts, iterations = 2) {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    const n = cur.length;
    const next = [];
    for (let i = 0; i < n; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    cur = next;
  }
  return cur;
}

// Six major named Chinese inland lakes projected directly in Albers km coords
const GREAT_LAKES_RAW = [
  {
    name: "青海湖",
    pts: [[99.65, 37.08], [100.08, 37.24], [100.54, 37.14], [100.78, 36.88], [100.68, 36.58], [100.25, 36.52], [99.82, 36.66], [99.58, 36.88]],
  },
  {
    name: "鄱阳湖",
    pts: [[116.12, 29.68], [116.32, 29.52], [116.45, 29.22], [116.62, 29.02], [116.58, 28.72], [116.32, 28.68], [116.10, 28.94], [116.05, 29.36]],
  },
  {
    name: "洞庭湖",
    pts: [[112.18, 29.05], [112.56, 29.18], [112.92, 29.42], [113.18, 29.36], [113.08, 29.02], [112.78, 28.82], [112.34, 28.85]],
  },
  {
    name: "太湖",
    pts: [[119.92, 31.32], [120.22, 31.46], [120.52, 31.32], [120.46, 30.98], [120.12, 30.94], [119.90, 31.12]],
  },
  {
    name: "呼伦湖",
    pts: [[117.18, 49.08], [117.48, 49.26], [117.66, 49.05], [117.56, 48.62], [117.32, 48.58], [117.14, 48.84]],
  },
  {
    name: "纳木错",
    pts: [[90.24, 30.82], [90.68, 30.90], [90.98, 30.76], [90.88, 30.60], [90.42, 30.62], [90.18, 30.72]],
  },
];

function buildSeaCoastRuns(pts, flags) {
  const runs = [];
  const n = pts.length;
  let allSea = true;
  for (let i = 0; i < n; i++) {
    if (!flags[i]) { allSea = false; break; }
  }
  if (allSea) {
    runs.push({ closed: true, pts });
    return runs;
  }
  let start = 0;
  for (let i = 0; i < n; i++) {
    if (!flags[i] && flags[(i + 1) % n]) {
      start = (i + 1) % n;
      break;
    }
  }
  let cur = null;
  for (let s = 0; s < n; s++) {
    const i = (start + s) % n;
    if (flags[i]) {
      if (!cur) cur = [pts[i]];
      cur.push(pts[(i + 1) % n]);
    } else if (cur) {
      if (cur.length >= 2) runs.push({ closed: false, pts: cur });
      cur = null;
    }
  }
  if (cur && cur.length >= 2) runs.push({ closed: false, pts: cur });
  return runs;
}

/**
 * One-time startup geometry build:
 * - Organic Chaikin-smoothed landClipPath & seaCoastPaths
 * - Coast sea cell indices for soft shelf gradient
 * - Albers-projected Chinese Great Lakes
 * - River bounding boxes & China residency test
 */
export function buildWaterGeometry(grid, world) {
  const water = world.water;
  const owner = world.owner;
  const size = grid.size;
  const vKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;

  // 1. Collect clockwise land boundary half-edges around water===0 cells
  const edges = [];
  const byStart = new Map();
  const addEdge = (x0, y0, x1, y1, isSea) => {
    const k0 = vKey(x0, y0);
    const id = edges.length;
    edges.push({ x0, y0, x1, y1, k0, k1: vKey(x1, y1), isSea, used: false });
    let arr = byStart.get(k0);
    if (!arr) { arr = []; byStart.set(k0, arr); }
    arr.push(id);
  };

  const coastCells = [];
  for (let i = 0; i < size; i++) {
    if (water[i] === 2) coastCells.push(i);
    if (water[i] !== 0) continue; // Only land cells generate landmass contour
    const wx = grid.cx(i);
    const wy = grid.cy(i);
    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(i, d);
      const isSeaEdge = nb >= 0 && water[nb] > 0;
      const isFrameEdge = nb < 0;
      if (!isSeaEdge && !isFrameEdge) continue;
      const [c0, c1] = E_VEC[d];
      addEdge(
        wx + grid.corners[c0][0],
        wy + grid.corners[c0][1],
        wx + grid.corners[c1][0],
        wy + grid.corners[c1][1],
        isSeaEdge
      );
    }
  }

  // 2. Chain directed half-edges into closed loops & apply 3x Chaikin smoothing
  const landClipPath = new Path2D();
  const seaCoastPath = new Path2D();
  const seaRuns = [];

  for (let eIdx = 0; eIdx < edges.length; eIdx++) {
    if (edges[eIdx].used) continue;
    const pts = [];
    const flags = [];
    let cur = edges[eIdx];
    const startKey = cur.k0;
    let guard = 0;
    while (cur && !cur.used && guard++ < edges.length + 4) {
      cur.used = true;
      pts.push([cur.x0, cur.y0]);
      flags.push(cur.isSea);
      if (cur.k1 === startKey) break;
      const cand = byStart.get(cur.k1);
      cur = null;
      if (cand) {
        for (let j = 0; j < cand.length; j++) {
          const nxt = edges[cand[j]];
          if (!nxt.used) { cur = nxt; break; }
        }
      }
    }
    if (pts.length < 3) continue;

    const sm = chaikinClosed(pts, flags, 3);
    landClipPath.moveTo(sm.pts[0][0], sm.pts[0][1]);
    for (let i = 1; i < sm.pts.length; i++) {
      landClipPath.lineTo(sm.pts[i][0], sm.pts[i][1]);
    }
    landClipPath.closePath();

    const runs = buildSeaCoastRuns(sm.pts, sm.flags);
    for (const run of runs) {
      seaRuns.push(run);
      seaCoastPath.moveTo(run.pts[0][0], run.pts[0][1]);
      for (let i = 1; i < run.pts.length; i++) {
        seaCoastPath.lineTo(run.pts[i][0], run.pts[i][1]);
      }
      if (run.closed) seaCoastPath.closePath();
    }
  }

  // 3. Project Great Lakes & smooth into Path2Ds
  const lakes = GREAT_LAKES_RAW.map((lk) => {
    const raw = lk.pts.map(([lon, lat]) => projectLonLat(lon, lat, world.projection));
    const sm = chaikinSimple(raw, 2);
    const p = new Path2D();
    p.moveTo(sm[0][0], sm[0][1]);
    let sx = 0, sy = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < sm.length; i++) {
      const [x, y] = sm[i];
      if (i > 0) p.lineTo(x, y);
      sx += x; sy += y;
      if (x < x0) x0 = x; if (y < y0) y0 = y;
      if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    p.closePath();
    return {
      name: lk.name,
      path: p,
      cx: sx / sm.length,
      cy: sy / sm.length,
      rx: Math.max(8, (x1 - x0) * 0.55),
      ry: Math.max(8, (y1 - y0) * 0.55),
      bbox: [x0 - 10, y0 - 10, x1 + 10, y1 + 10],
    };
  });

  // 4. Precompute river bboxes + whether majority lies in/near China
  const rivers = (world.rivers || []).map((rv) => {
    const pts = rv.pts || [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let cnHits = 0, samples = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], y = pts[i + 1];
      if (x < x0) x0 = x; if (y < y0) y0 = y;
      if (x > x1) x1 = x; if (y > y1) y1 = y;
      if (((i >> 1) & 3) === 0 || pts.length <= 8) {
        const cell = grid.cellAt(x, y);
        if (cell >= 0 && owner[cell] >= 0) cnHits++;
        samples++;
      }
    }
    return {
      ...rv,
      inChina: cnHits > 0 || samples === 0,
      bbox: [x0 - 20, y0 - 20, x1 + 20, y1 + 20],
    };
  });

  // 5. Two prime-sized seamless ocean textures (wave crests & mineral indigo mottle)
  const waveTile = makePattern("ocean-waves", 137, (ctx, sz) => {
    const rand = rng(4049);
    ctx.strokeStyle = "rgba(130, 198, 204, 0.14)";
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const x = rand() * sz;
      const y = rand() * sz;
      const w = 12 + rand() * 18;
      const h = 2.0 + rand() * 1.8;
      wrapDraw(ctx, sz, (c) => {
        c.beginPath();
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x - w * 0.35, y - h, x, y);
        c.quadraticCurveTo(x + w * 0.35, y + h, x + w, y);
        c.stroke();
      });
    }
    ctx.strokeStyle = "rgba(218, 245, 240, 0.08)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 14; i++) {
      const x = rand() * sz;
      const y = rand() * sz;
      const w = 7 + rand() * 10;
      wrapDraw(ctx, sz, (c) => {
        c.beginPath();
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x, y - 1.6, x + w, y);
        c.stroke();
      });
    }
  });

  const mottleTile = makePattern("ocean-mottle", 223, (ctx, sz) => {
    const rand = rng(7919);
    for (let i = 0; i < 36; i++) {
      const x = rand() * sz;
      const y = rand() * sz;
      const r = 18 + rand() * 34;
      const light = rand() > 0.45;
      wrapDraw(ctx, sz, (c) => {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, light ? "rgba(44, 108, 122, 0.09)" : "rgba(6, 20, 28, 0.12)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      });
    }
  });

  return {
    landClipPath,
    seaCoastPath,
    seaRuns,
    coastCells,
    lakes,
    rivers,
    waveTile,
    mottleTile,
  };
}

/**
 * Draw deep ocean background, seamless continental shelf bloom, dual ocean textures,
 * sandy coastal rim, surf foam lines & sunlit glints — all purely outside landClipPath.
 */
export function drawWaterLayer(ctx, view, grid, geo, rPx) {
  const { x0, y0, x1, y1 } = view;
  const R = grid.R;

  // 1. Deep Indigo Abyss base
  ctx.fillStyle = "#0b222f";
  ctx.fillRect(x0 - 40, y0 - 40, x1 - x0 + 80, y1 - y0 + 80);

  // 2. Seamless radial shallow-shelf glow (blends across hexes with zero tile seams)
  const padR = R * 2.4;
  for (let i = 0; i < geo.coastCells.length; i++) {
    const idx = geo.coastCells[i];
    const wx = grid.cx(idx);
    const wy = grid.cy(idx);
    if (wx < x0 - padR || wx > x1 + padR || wy < y0 - padR || wy > y1 + padR) continue;
    const rad = R * 2.05;
    const g = ctx.createRadialGradient(wx, wy, R * 0.2, wx, wy, rad);
    g.addColorStop(0, "rgba(38, 106, 122, 0.56)");
    g.addColorStop(0.55, "rgba(25, 76, 94, 0.26)");
    g.addColorStop(1, "rgba(11, 34, 47, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(wx, wy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Coastal Turquoise Halo along Chaikin sea curves
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(56, 148, 158, 0.34)";
  ctx.lineWidth = R * 1.15;
  ctx.stroke(geo.seaCoastPath);
  ctx.strokeStyle = "rgba(86, 178, 180, 0.30)";
  ctx.lineWidth = R * 0.48;
  ctx.stroke(geo.seaCoastPath);

  // 4. Dual world-anchored prime-sized Ma Yuan water patterns
  const pScale = rPx < 12 ? 1.55 : rPx < 36 ? 0.92 : 0.48;
  const patMottle = ctx.createPattern(geo.mottleTile, "repeat");
  if (patMottle) {
    patMottle.setTransform(new DOMMatrix().scale(pScale, pScale));
    ctx.fillStyle = patMottle;
    ctx.fillRect(x0 - 40, y0 - 40, x1 - x0 + 80, y1 - y0 + 80);
  }
  if (rPx >= 6.5) {
    const patWave = ctx.createPattern(geo.waveTile, "repeat");
    if (patWave) {
      patWave.setTransform(new DOMMatrix().scale(pScale, pScale));
      ctx.fillStyle = patWave;
      ctx.fillRect(x0 - 40, y0 - 40, x1 - x0 + 80, y1 - y0 + 80);
    }
  }

  // 5. Sandy shoal beach + double white surf foam at medium/close zoom
  if (rPx >= 11) {
    // Warm coastal shoal
    ctx.strokeStyle = "rgba(218, 198, 148, 0.52)";
    ctx.lineWidth = Math.max(0.9, R * 0.14);
    ctx.stroke(geo.seaCoastPath);
  }
  if (rPx >= 22) {
    ctx.strokeStyle = "rgba(232, 246, 244, 0.42)";
    ctx.lineWidth = Math.max(0.6, R * 0.06);
    ctx.setLineDash([R * 0.45, R * 0.25]);
    ctx.stroke(geo.seaCoastPath);
    ctx.setLineDash([]);
  }

  // 6. Subtle Ancient Chart Graticule + Classical Gilded Compass Rose in Open East Sea
  if (rPx < 28) {
    const grAlpha = rPx < 10 ? 0.065 : 0.035;
    ctx.strokeStyle = `rgba(214, 177, 98, ${grAlpha})`;
    ctx.lineWidth = Math.max(1.2, 0.8 * (25 / Math.max(6, rPx)));
    const step = 420;
    const gx0 = Math.floor(Math.max(0, x0) / step) * step;
    const gy0 = Math.floor(Math.max(0, y0) / step) * step;
    ctx.beginPath();
    for (let x = gx0; x <= x1; x += step) {
      ctx.moveTo(x, y0); ctx.lineTo(x, y1);
    }
    for (let y = gy0; y <= y1; y += step) {
      ctx.moveTo(x0, y); ctx.lineTo(x1, y);
    }
    ctx.stroke();

    // Open Pacific Ocean Compass Rose (east of Zhejiang/Fujian, north-east of Taiwan)
    const cx = 4740, cy = 2920, cr = 215;
    if (cx + cr > x0 && cx - cr < x1 && cy + cr > y0 && cy - cr < y1) {
      const ca = rPx < 10 ? 0.24 : 0.14;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = `rgba(232, 200, 118, ${ca})`;
      ctx.fillStyle = `rgba(232, 200, 118, ${ca * 0.85})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, cr, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, cr * 0.86, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, cr * 0.22, 0, Math.PI * 2); ctx.stroke();

      // 8 compass points (cardinal longer, intercardinal shorter)
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4 - Math.PI / 2;
        const tip = k % 2 === 0 ? cr * 1.06 : cr * 0.68;
        const side = cr * 0.10;
        const nx = Math.cos(ang), ny = Math.sin(ang);
        const px = -ny, py = nx;
        ctx.beginPath();
        ctx.moveTo(nx * tip, ny * tip);
        ctx.lineTo(px * side, py * side);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(nx * tip, ny * tip);
        ctx.lineTo(-px * side, -py * side);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.font = `700 ${Math.round(cr * 0.22)}px "Songti SC","Noto Serif SC",serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("北", 0, -cr * 1.24);
      ctx.fillText("南", 0, cr * 1.24);
      ctx.fillText("东", cr * 1.24, 0);
      ctx.fillText("西", -cr * 1.24, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawCoastRim(ctx, geo, rPx) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Delicate Song-map ink-gold coastline outline
  ctx.strokeStyle = "rgba(240, 222, 174, 0.46)";
  ctx.lineWidth = rPx < 10 ? 2.2 : rPx < 30 ? 1.5 : 0.9;
  ctx.stroke(geo.seaCoastPath);
  ctx.restore();
}

/**
 * Draw the 6 major Chinese Great Lakes over terrain ground layer.
 */
export function drawGreatLakes(ctx, view, geo, rPx, inLens = false) {
  const { x0, y0, x1, y1 } = view;
  ctx.save();
  for (const lk of geo.lakes) {
    const [bx0, by0, bx1, by1] = lk.bbox;
    if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;

    // Warm sandy bank at close zoom
    if (rPx >= 12) {
      ctx.strokeStyle = inLens ? "rgba(210, 196, 150, 0.32)" : "rgba(216, 198, 148, 0.58)";
      ctx.lineWidth = Math.max(1.2, lk.rx * 0.11);
      ctx.stroke(lk.path);
    }

    const g = ctx.createRadialGradient(
      lk.cx - lk.rx * 0.2,
      lk.cy - lk.ry * 0.2,
      lk.rx * 0.08,
      lk.cx,
      lk.cy,
      Math.max(lk.rx, lk.ry) * 1.15
    );
    g.addColorStop(0, inLens ? "#367f8c" : "#4eaab2");
    g.addColorStop(0.7, inLens ? "#26616f" : "#2e7f8c");
    g.addColorStop(1, "#1b5564");
    ctx.fillStyle = g;
    ctx.fill(lk.path);

    ctx.strokeStyle = "rgba(218, 244, 240, 0.52)";
    ctx.lineWidth = rPx < 12 ? 1.4 : 0.85;
    ctx.stroke(lk.path);

    // Subtle interior Ma Yuan ripples at mid/close zoom
    if (rPx >= 14) {
      ctx.save();
      ctx.clip(lk.path);
      ctx.strokeStyle = "rgba(220, 248, 245, 0.34)";
      ctx.lineWidth = 0.9;
      for (let k = -1; k <= 1; k++) {
        const y = lk.cy + k * lk.ry * 0.35;
        const w = lk.rx * 0.45;
        ctx.beginPath();
        ctx.moveTo(lk.cx - w, y);
        ctx.quadraticCurveTo(lk.cx, y - lk.ry * 0.08, lk.cx + w, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function strokeSmoothThirds(ctx, pts, baseW, color, bankColor, sheenColor) {
  const nPairs = pts.length >> 1;
  if (nPairs < 2) return;
  const split1 = Math.max(1, Math.floor(nPairs * 0.34));
  const split2 = Math.max(split1 + 1, Math.floor(nPairs * 0.68));
  const segs = [
    [0, split1, 0.52],
    [Math.max(0, split1 - 1), split2, 0.85],
    [Math.max(0, split2 - 1), nPairs - 1, 1.22],
  ];

  const traceRange = (i0, i1) => {
    ctx.beginPath();
    ctx.moveTo(pts[i0 * 2], pts[i0 * 2 + 1]);
    if (i1 - i0 === 1) {
      ctx.lineTo(pts[i1 * 2], pts[i1 * 2 + 1]);
      return;
    }
    for (let i = i0; i < i1 - 1; i++) {
      const x0 = pts[i * 2], y0 = pts[i * 2 + 1];
      const x1 = pts[(i + 1) * 2], y1 = pts[(i + 1) * 2 + 1];
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    ctx.lineTo(pts[i1 * 2], pts[i1 * 2 + 1]);
  };

  if (bankColor) {
    ctx.strokeStyle = bankColor;
    for (const [a, b, mult] of segs) {
      if (b <= a) continue;
      traceRange(a, b);
      ctx.lineWidth = baseW * mult * 1.48;
      ctx.stroke();
    }
  }

  ctx.strokeStyle = color;
  for (const [a, b, mult] of segs) {
    if (b <= a) continue;
    traceRange(a, b);
    ctx.lineWidth = baseW * mult;
    ctx.stroke();
  }

  if (sheenColor) {
    ctx.strokeStyle = sheenColor;
    for (const [a, b, mult] of segs) {
      if (b <= a) continue;
      traceRange(a, b);
      ctx.lineWidth = Math.max(0.4, baseW * mult * 0.34);
      ctx.stroke();
    }
  }
}

/**
 * Tapered, banked Qinglv calligraphic rivers inside world coordinate space.
 */
export function drawRivers(ctx, view, geo, rPx, inLens = false) {
  const { x0, y0, x1, y1 } = view;
  const maxRank = rPx < 7 ? 4 : rPx < 15 ? 6 : rPx < 30 ? 8 : 9;
  const detailed = rPx >= 14;
  const sheen = rPx >= 28;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (let i = 0; i < geo.rivers.length; i++) {
    const rv = geo.rivers[i];
    if (rv.rank > maxRank) continue;
    const [bx0, by0, bx1, by1] = rv.bbox;
    if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;

    // In Natural Earth scalerank: 1 = Yangtze/major stem, 9 = smaller tributary
    const tierW = rv.rank <= 2 ? 4.4 : rv.rank <= 4 ? 3.2 : rv.rank <= 6 ? 2.2 : 1.5;
    const baseW = tierW * (rPx < 8 ? 1.45 : rPx < 25 ? 1.0 : 0.72);
    const alpha = rv.inChina ? (inLens ? 0.56 : 0.86) : 0.24;
    const mainCol = rv.inChina
      ? `rgba(76, 178, 186, ${alpha})`
      : `rgba(52, 114, 126, ${alpha})`;
    const bankCol = detailed && rv.inChina
      ? `rgba(12, 34, 42, ${inLens ? 0.35 : 0.62})`
      : null;
    const sheenCol = sheen && rv.inChina
      ? "rgba(196, 245, 240, 0.55)"
      : null;

    strokeSmoothThirds(ctx, rv.pts, baseW, mainCol, bankCol, sheenCol);
  }
  ctx.restore();
}

// Preserved procedural water sample card for /dev/art.html
export function drawWaterTile(ctx, cx, cy, r, waterKind, seed, tier) {
  const g = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r * 1.05);
  if (waterKind === 1) {
    g.addColorStop(0, "#143546");
    g.addColorStop(1, "#0b1e29");
  } else if (waterKind === 2) {
    g.addColorStop(0, "#2f7a8b");
    g.addColorStop(1, "#184655");
  } else {
    g.addColorStop(0, "#4eaab2");
    g.addColorStop(1, "#266c7a");
  }
  ctx.fillStyle = g;
  ctx.fill();

  if (tier < 1) return;

  const count = tier >= 2 ? 4 : 2;
  ctx.strokeStyle = waterKind === 2
    ? "rgba(216, 242, 238, 0.32)"
    : waterKind === 3
      ? "rgba(220, 246, 242, 0.38)"
      : "rgba(112, 174, 190, 0.18)";
  ctx.lineWidth = Math.max(0.8, r * 0.032);
  ctx.lineCap = "round";
  for (let k = 0; k < count; k++) {
    const ox = (((seed * (k + 3)) % 100) / 100 - 0.5) * r * 0.72;
    const oy = (k - (count - 1) / 2) * r * 0.34;
    const w = r * (0.28 + 0.12 * ((k + seed) % 2));
    ctx.beginPath();
    ctx.moveTo(cx + ox - w, cy + oy);
    ctx.quadraticCurveTo(cx + ox - w * 0.3, cy + oy - r * 0.08, cx + ox, cy + oy);
    ctx.quadraticCurveTo(cx + ox + w * 0.3, cy + oy + r * 0.08, cx + ox + w, cy + oy);
    ctx.stroke();
  }
  if (waterKind === 2 && tier >= 2) {
    ctx.strokeStyle = "rgba(232, 246, 244, 0.35)";
    ctx.lineWidth = Math.max(0.9, r * 0.045);
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.35, r * 0.72, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
}
