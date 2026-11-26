// Pseudo-isometric 3D Chinese city dioramas, Beijing Forbidden City/Temple of Heaven axial complex, & metro sprawl.
import { getSprite, stampSprite } from "../sprites.js";
import { rng } from "./lod.js";

export function citySizeClass(c) {
  if (!c) return "city";
  if (c.adcode === "110000") return "capital";
  if (
    (c.pop && c.pop >= 12000000) ||
    c.adcode === "310000" ||
    c.adcode === "440300" ||
    c.adcode === "440100"
  ) {
    return "megalopolis";
  }
  if ((c.pop && c.pop >= 4500000) || c.is_capital || c.tier === 1) return "metropolis";
  if ((c.pop && c.pop >= 1500000) || c.tier === 2) return "city";
  return "town";
}

// Isometric extruded 3-face box anchored at footprint center (cx, cy) in R=1 units
function drawIsoBox(ctx, cx, cy, w, d, h, topCol, leftCol, rightCol, winStyle, bpx) {
  const vWx = w * 0.86, vWy = w * 0.44;
  const vDx = -d * 0.86, vDy = d * 0.44;
  const pBackX = cx - 0.5 * (vWx + vDx), pBackY = cy - 0.5 * (vWy + vDy);
  const pRightX = pBackX + vWx, pRightY = pBackY + vWy;
  const pFrontX = pRightX + vDx, pFrontY = pRightY + vDy;
  const pLeftX = pBackX + vDx, pLeftY = pBackY + vDy;

  // Cast shadow down-right onto street deck
  const shX = h * 0.48, shY = h * 0.24;
  ctx.fillStyle = "rgba(8, 18, 22, 0.28)";
  ctx.beginPath();
  ctx.moveTo(pRightX, pRightY);
  ctx.lineTo(pRightX + shX, pRightY + shY);
  ctx.lineTo(pFrontX + shX, pFrontY + shY);
  ctx.lineTo(pLeftX + shX * 0.55, pLeftY + shY * 0.55);
  ctx.lineTo(pLeftX, pLeftY);
  ctx.lineTo(pFrontX, pFrontY);
  ctx.closePath();
  ctx.fill();

  // Left sunlit wall (pLeft -> pFront)
  ctx.fillStyle = leftCol;
  ctx.beginPath();
  ctx.moveTo(pLeftX, pLeftY);
  ctx.lineTo(pFrontX, pFrontY);
  ctx.lineTo(pFrontX, pFrontY - h);
  ctx.lineTo(pLeftX, pLeftY - h);
  ctx.closePath();
  ctx.fill();

  // Right shaded wall (pFront -> pRight)
  ctx.fillStyle = rightCol;
  ctx.beginPath();
  ctx.moveTo(pFrontX, pFrontY);
  ctx.lineTo(pRightX, pRightY);
  ctx.lineTo(pRightX, pRightY - h);
  ctx.lineTo(pFrontX, pFrontY - h);
  ctx.closePath();
  ctx.fill();

  // Windows at close/near zoom
  if (winStyle && bpx >= 32 && h > 0.14) {
    const rows = Math.max(2, Math.min(9, Math.floor(h / 0.052)));
    ctx.strokeStyle = winStyle === "gold" ? "rgba(255, 226, 146, 0.52)" : "rgba(182, 238, 240, 0.45)";
    ctx.lineWidth = Math.max(0.008, 0.65 / bpx);
    for (let r = 1; r < rows; r++) {
      const f = r / rows;
      const yyL0 = pLeftY - h * f, yyF = pFrontY - h * f, yyR0 = pRightY - h * f;
      ctx.beginPath();
      ctx.moveTo(pLeftX + (pFrontX - pLeftX) * 0.16, yyL0 + (yyF - yyL0) * 0.16);
      ctx.lineTo(pLeftX + (pFrontX - pLeftX) * 0.84, yyL0 + (yyF - yyL0) * 0.84);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pFrontX + (pRightX - pFrontX) * 0.16, yyF + (yyR0 - yyF) * 0.16);
      ctx.lineTo(pFrontX + (pRightX - pFrontX) * 0.84, yyF + (yyR0 - yyF) * 0.84);
      ctx.stroke();
    }
  }

  // Roof top face
  ctx.fillStyle = topCol;
  ctx.beginPath();
  ctx.moveTo(pBackX, pBackY - h);
  ctx.lineTo(pRightX, pRightY - h);
  ctx.lineTo(pFrontX, pFrontY - h);
  ctx.lineTo(pLeftX, pLeftY - h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(12, 24, 28, 0.45)";
  ctx.lineWidth = 0.012;
  ctx.stroke();

  return { topX: cx, topY: cy - h };
}

function drawSweptPavilion(ctx, cx, cy, scale, wallCol = "#9c281e", roofCol = "#eab848") {
  const s = scale;
  ctx.fillStyle = "rgba(10, 20, 22, 0.30)";
  ctx.beginPath();
  ctx.ellipse(cx + 0.04 * s, cy + 0.03 * s, 0.36 * s, 0.14 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Plinth & vermilion wall
  ctx.fillStyle = "#e6dcc2";
  ctx.fillRect(cx - 0.28 * s, cy - 0.06 * s, 0.56 * s, 0.08 * s);
  ctx.fillStyle = wallCol;
  ctx.fillRect(cx - 0.22 * s, cy - 0.20 * s, 0.44 * s, 0.14 * s);

  // Double swept eave glazed roof
  for (let tier = 0; tier < 2; tier++) {
    const ty = cy - (0.20 + tier * 0.12) * s;
    const hw = (0.34 - tier * 0.08) * s;
    const rh = (0.14 - tier * 0.02) * s;
    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(cx - hw, ty);
    ctx.quadraticCurveTo(cx - hw * 0.45, ty - rh * 0.5, cx, ty - rh);
    ctx.quadraticCurveTo(cx + hw * 0.45, ty - rh * 0.5, cx + hw, ty);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#5b2412";
    ctx.lineWidth = 0.014 * s;
    ctx.stroke();
  }
}

export function paintBeijingComplex(ctx, bpx) {
  // Soft warm radial halo
  const halo = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.08);
  halo.addColorStop(0, "rgba(244, 206, 108, 0.36)");
  halo.addColorStop(1, "rgba(244, 206, 108, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 1.08, 0, Math.PI * 2);
  ctx.fill();

  // Imperial grid apron (长安街 & 护城河青砖广场)
  ctx.fillStyle = "rgba(42, 48, 46, 0.85)";
  ctx.strokeStyle = "#d9b765";
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(0, -0.56); ctx.lineTo(0.84, 0); ctx.lineTo(0, 0.56); ctx.lineTo(-0.84, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Surrounding CBD skyscrapers (Guomao East + Zhongguancun NW) painted in back first
  const towers = [
    [-0.48, -0.18, 0.12, 0.11, 0.28, "#7ab0b4", "#558b92", "#2d5760", "cyan"],
    [0.44, -0.22, 0.14, 0.14, 0.56, "#a4d4da", "#6ea5ad", "#38646e", "cyan"],
    [0.56, -0.06, 0.13, 0.12, 0.42, "#92c4c8", "#5f939a", "#2f575f", "gold"],
    [0.36, 0.04, 0.11, 0.11, 0.34, "#8ab8bc", "#58868d", "#2c4f57", "gold"],
  ];
  for (const [tx, ty, w, d, h, tC, lC, rC, ws] of towers) {
    drawIsoBox(ctx, tx, ty, w, d, h, tC, lC, rC, ws, bpx);
  }

  // Jade moat (筒子河) & Forbidden City vermilion compound
  ctx.fillStyle = "#2b7382";
  ctx.fillRect(-0.38, -0.26, 0.72, 0.44);
  ctx.fillStyle = "#982419";
  ctx.strokeStyle = "#f2ce6e";
  ctx.lineWidth = 0.022;
  ctx.fillRect(-0.32, -0.21, 0.60, 0.34);
  ctx.strokeRect(-0.32, -0.21, 0.60, 0.34);

  // Corner turrets & central Hall of Supreme Harmony (太和殿)
  drawSweptPavilion(ctx, -0.02, 0.04, 0.92, "#a3291d", "#f5ca52");

  // Circular Temple of Heaven (天坛祈年殿) in south park quadrant
  ctx.fillStyle = "#2e6b54";
  ctx.beginPath();
  ctx.arc(0.18, 0.26, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#efe5cb";
  ctx.beginPath();
  ctx.ellipse(0.18, 0.26, 0.10, 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#256696";
  ctx.beginPath();
  ctx.moveTo(0.10, 0.25);
  ctx.lineTo(0.18, 0.08);
  ctx.lineTo(0.26, 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f5d77c";
  ctx.lineWidth = 0.014;
  ctx.stroke();
}

export function paintCityDiorama(ctx, cls, seed, isShanghai, bpx) {
  const rand = rng(seed * 73 + 91);
  const deckScale = cls === "megalopolis" ? 0.88 : cls === "metropolis" ? 0.76 : cls === "city" ? 0.60 : 0.46;

  // Urban ground plinth diamond + radial boulevard grid
  ctx.fillStyle = cls === "town" ? "rgba(62, 68, 64, 0.78)" : "rgba(38, 48, 52, 0.86)";
  ctx.strokeStyle = cls === "megalopolis" || cls === "metropolis" ? "rgba(232, 198, 118, 0.72)" : "rgba(182, 174, 146, 0.55)";
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(0, -0.52 * deckScale);
  ctx.lineTo(0.88 * deckScale, 0);
  ctx.lineTo(0, 0.52 * deckScale);
  ctx.lineTo(-0.88 * deckScale, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Isometric street avenues + park patch
  ctx.strokeStyle = "rgba(194, 188, 166, 0.28)";
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.moveTo(-0.44 * deckScale, -0.26 * deckScale); ctx.lineTo(0.44 * deckScale, 0.26 * deckScale);
  ctx.moveTo(-0.44 * deckScale, 0.26 * deckScale); ctx.lineTo(0.44 * deckScale, -0.26 * deckScale);
  ctx.stroke();

  // Green riverside garden block
  ctx.fillStyle = "rgba(66, 134, 94, 0.78)";
  ctx.beginPath();
  ctx.ellipse(-0.24 * deckScale, 0.14 * deckScale, 0.15 * deckScale, 0.08 * deckScale, -0.3, 0, Math.PI * 2);
  ctx.fill();

  const count = cls === "megalopolis" ? 13 : cls === "metropolis" ? 9 : cls === "city" ? 5 : 3;
  const maxH = cls === "megalopolis" ? 0.56 : cls === "metropolis" ? 0.42 : cls === "city" ? 0.26 : 0.15;

  const buildings = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 0.54 * deckScale;
    const x = Math.cos(a) * rad * 1.15;
    const y = Math.sin(a) * rad * 0.56;
    const w = (0.09 + rand() * 0.07) * (cls === "town" ? 1.15 : 1);
    const d = (0.08 + rand() * 0.07) * (cls === "town" ? 1.15 : 1);
    const centralBoost = Math.max(0.32, 1.0 - rad / (0.62 * deckScale));
    const h = (0.10 + rand() * maxH) * centralBoost + (i === 0 ? maxH * 0.35 : 0);
    const tone = rand();
    let cols;
    if (tone < 0.45) cols = ["#9bd2d6", "#649da3", "#2b5862", "cyan"]; // Modern glass jade tower
    else if (tone < 0.8) cols = ["#e2d0a8", "#b39c70", "#665842", "gold"]; // Warm sandstone tower
    else cols = ["#c4cbd0", "#8e9ba4", "#4b5963", "cyan"]; // Silver-slate monolith
    buildings.push({ x, y, w, d, h, cols, hasSpire: i < 2 && cls !== "town" });
  }
  buildings.sort((a, b) => a.y - b.y);

  for (const b of buildings) {
    const top = drawIsoBox(ctx, b.x, b.y, b.w, b.d, b.h, b.cols[0], b.cols[1], b.cols[2], b.cols[3], bpx);
    if (b.hasSpire && b.h > 0.25) {
      drawIsoBox(ctx, b.x, b.y - b.h + 0.01, b.w * 0.55, b.d * 0.55, b.h * 0.28, b.cols[0], b.cols[1], b.cols[2], null, bpx);
      ctx.strokeStyle = "#f2d88c";
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      ctx.moveTo(top.topX, top.topY - b.h * 0.28);
      ctx.lineTo(top.topX, top.topY - b.h * 0.45);
      ctx.stroke();
    }
  }

  // Heritage landmark pavilion (飞檐阁楼) in the historic core
  drawSweptPavilion(
    ctx,
    cls === "town" ? 0 : -0.18 * deckScale,
    cls === "town" ? 0.05 : 0.16 * deckScale,
    cls === "megalopolis" ? 0.58 : cls === "metropolis" ? 0.56 : 0.52,
    "#7e3124",
    cls === "megalopolis" || cls === "metropolis" ? "#dfb24c" : "#44817c"
  );

  // Shanghai iconic Oriental Pearl needle silhouette
  if (isShanghai) {
    const px = 0.22, py = 0.02;
    ctx.strokeStyle = "#e8d6df";
    ctx.lineWidth = 0.024;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - 0.84);
    ctx.moveTo(px - 0.07, py); ctx.lineTo(px, py - 0.34);
    ctx.moveTo(px + 0.07, py); ctx.lineTo(px, py - 0.34);
    ctx.stroke();
    for (const [sy, sr] of [[py - 0.26, 0.055], [py - 0.52, 0.042], [py - 0.70, 0.022]]) {
      ctx.fillStyle = "#e0587a";
      ctx.beginPath();
      ctx.arc(px, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fce4ee";
      ctx.lineWidth = 0.008;
      ctx.stroke();
    }
  }
}

export function drawFarCityDots(ctx, view, grid, data, rPx) {
  const { x0, y0, x1, y1 } = view;
  const cities = data.cities;
  for (let i = cities.length - 1; i >= 0; i--) {
    const c = cities[i];
    if (c.tier === 3 && !c.is_capital && rPx < 7.5) continue;
    const wx = grid.cx(c.cell);
    const wy = grid.cy(c.cell);
    if (wx < x0 - 60 || wx > x1 + 60 || wy < y0 - 60 || wy > y1 + 60) continue;

    const rWorld = (c.adcode === "110000" ? 13 : c.tier === 1 ? 10 : c.is_capital ? 8.5 : 6.2) / Math.max(0.18, rPx / 25);
    if (c.adcode === "110000") {
      ctx.fillStyle = "rgba(246, 206, 98, 0.36)";
      ctx.beginPath();
      ctx.arc(wx, wy, rWorld * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c83828";
      ctx.strokeStyle = "#fae08c";
      ctx.lineWidth = rWorld * 0.28;
      ctx.beginPath();
      ctx.arc(wx, wy, rWorld, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fae08c";
      ctx.beginPath();
      ctx.arc(wx, wy, rWorld * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.is_capital || c.tier === 1) {
      ctx.fillStyle = c.tier === 1 ? "#eab949" : "#d94f3e";
      ctx.strokeStyle = "#122024";
      ctx.lineWidth = rWorld * 0.3;
      ctx.beginPath();
      ctx.arc(wx, wy, rWorld * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(220, 204, 158, 0.9)";
      ctx.strokeStyle = "#122024";
      ctx.lineWidth = rWorld * 0.25;
      ctx.beginPath();
      ctx.arc(wx, wy, rWorld * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function collectCityStamps(view, grid, data, rPx, occupiedCells, out) {
  if (rPx < 9.5) return;
  const R = grid.R;
  const { x0, y0, x1, y1 } = view;
  const cities = data.cities;
  const world = data.world;

  for (let i = 0; i < cities.length; i++) {
    const c = cities[i];
    if (c.tier === 3 && !c.is_capital && rPx < 13) continue;
    const wx = grid.cx(c.cell);
    const wy = grid.cy(c.cell);
    if (wx < x0 - R * 2 || wx > x1 + R * 2 || wy < y0 - R * 2 || wy > y1 + R * 2) continue;

    if (occupiedCells) occupiedCells.add(c.cell);
    const cls = citySizeClass(c);
    const detailPx = rPx >= 28 ? rPx : 20;

    if (cls === "capital") {
      const sp = getSprite(`city-bj@${detailPx >= 28 ? "hi" : "mid"}`, detailPx * 1.15, [-1.12, -1.12, 1.12, 0.72], (ctx, bpx) => paintBeijingComplex(ctx, bpx));
      out.push({ z: wy + R * 0.2, sp, x: wx, y: wy, r: R * 1.08 });
    } else {
      const v6 = c.idx % 6;
      const isSh = c.adcode === "310000";
      const spKey = `city-${cls}-${isSh ? "sh" : v6}-${detailPx >= 28 ? "hi" : "mid"}`;
      const sp = getSprite(spKey, detailPx, [-1.0, -1.0, 1.0, 0.62], (ctx, bpx) => paintCityDiorama(ctx, cls, v6, isSh, bpx));
      out.push({ z: wy + R * 0.18, sp, x: wx, y: wy, r: R });

      // Metro sprawl into adjacent non-water Chinese hexes for megalopolis/metropolis
      if ((cls === "megalopolis" || cls === "metropolis") && rPx >= 15) {
        const spillLim = cls === "megalopolis" ? 6 : 3;
        for (let d = 0; d < spillLim; d++) {
          const nb = grid.neighbour(c.cell, d);
          if (nb < 0 || world.owner[nb] < 0) continue;
          if (occupiedCells && occupiedCells.has(nb)) continue;
          if (occupiedCells) occupiedCells.add(nb);
          const nx = grid.cx(nb), ny = grid.cy(nb);
          const spSub = getSprite(`city-sub-${d % 3}`, detailPx * 0.72, [-0.65, -0.55, 0.65, 0.4], (ctx, bpx) => paintCityDiorama(ctx, "town", d + 11, false, bpx));
          out.push({ z: ny + R * 0.12, sp: spSub, x: nx, y: ny, r: R * 0.85 });
        }
      }
    }
  }
}

// Standalone compatibility painters used by /dev/art.html and cityView/panorama.js
export function drawBeijingPalace(ctx, cx, cy, r, tier = 2) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r, r);
  paintBeijingComplex(ctx, tier >= 2 ? 48 : 20);
  ctx.restore();
}

export function drawCitySprite(ctx, cx, cy, r, cityTier = 2, tier = 2) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r, r);
  const cls = cityTier === 1 ? "megalopolis" : cityTier === 2 ? "metropolis" : "city";
  paintCityDiorama(ctx, cls, cityTier, false, tier >= 2 ? 48 : 20);
  ctx.restore();
}
