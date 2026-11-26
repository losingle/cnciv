// Smooth HSR corridors, real roads & railways with zoom sleepers, ports, runways & pip-ring resource medallions.
import { getSprite, stampSprite } from "../sprites.js";

/**
 * Precompute fast Path2Ds / bboxes for road & rail polyline segments from infrastructure.json.
 */
export function buildTransportGeometry(infra) {
  const toSegs = (arr) =>
    (arr || []).map((pts) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        const x = pts[i], y = pts[i + 1];
        if (x < x0) x0 = x; if (y < y0) y0 = y;
        if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
      const p = new Path2D();
      const n = pts.length >> 1;
      if (n >= 2) {
        p.moveTo(pts[0], pts[1]);
        if (n === 2) {
          p.lineTo(pts[2], pts[3]);
        } else {
          for (let i = 1; i < n - 1; i++) {
            const xc = (pts[i * 2] + pts[(i + 1) * 2]) * 0.5;
            const yc = (pts[i * 2 + 1] + pts[(i + 1) * 2 + 1]) * 0.5;
            p.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], xc, yc);
          }
          p.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
        }
      }
      return { pts, path: p, bbox: [x0 - 20, y0 - 20, x1 + 20, y1 + 20] };
    });

  const hsr = (infra.hsr_lines || []).map((line) => {
    const pts = line.pts || [];
    const p = new Path2D();
    if (pts.length >= 4) {
      p.moveTo(pts[0], pts[1]);
      const n = pts.length >> 1;
      if (n === 2) {
        p.lineTo(pts[2], pts[3]);
      } else {
        for (let i = 1; i < n - 1; i++) {
          const xc = (pts[i * 2] + pts[(i + 1) * 2]) * 0.5;
          const yc = (pts[i * 2 + 1] + pts[(i + 1) * 2 + 1]) * 0.5;
          p.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], xc, yc);
        }
        p.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
      }
    }
    return { ...line, path: p };
  });

  return {
    roads: toSegs(infra.roads),
    rail: toSegs(infra.rail),
    hsr,
  };
}

export function drawTransportNetwork(ctx, view, data, transGeo, layers, grid, rPx) {
  const { x0, y0, x1, y1 } = view;
  const R = grid.R;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Real national highway & trunk road network (visible mid -> close)
  if (rPx >= 10) {
    const rw = Math.max(0.45, Math.min(2.6, R * 0.08 * (24 / Math.max(12, rPx))));
    const visibleRoad = new Path2D();
    for (let i = 0; i < transGeo.roads.length; i++) {
      const s = transGeo.roads[i];
      const [bx0, by0, bx1, by1] = s.bbox;
      if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
      visibleRoad.addPath(s.path);
    }
    ctx.strokeStyle = "rgba(18, 28, 30, 0.52)";
    ctx.lineWidth = rw * 1.65;
    ctx.stroke(visibleRoad);
    ctx.strokeStyle = "rgba(188, 158, 108, 0.62)";
    ctx.lineWidth = rw * 0.85;
    ctx.stroke(visibleRoad);
  }

  // 2. Real conventional railway network (+ sleepers at close zoom)
  if (rPx >= 12) {
    const tw = Math.max(0.55, Math.min(2.4, R * 0.075 * (24 / Math.max(12, rPx))));
    const visibleRail = new Path2D();
    for (let i = 0; i < transGeo.rail.length; i++) {
      const s = transGeo.rail[i];
      const [bx0, by0, bx1, by1] = s.bbox;
      if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
      visibleRail.addPath(s.path);
    }
    ctx.strokeStyle = "rgba(22, 26, 30, 0.72)";
    ctx.lineWidth = tw * 1.35;
    ctx.stroke(visibleRail);
    if (rPx >= 28) {
      ctx.strokeStyle = "rgba(220, 224, 214, 0.58)";
      ctx.lineWidth = tw * 1.15;
      ctx.setLineDash([tw * 0.9, tw * 1.8]);
      ctx.stroke(visibleRail);
      ctx.setLineDash([]);
    }
  }

  // 3. Smooth Eight-Vertical & Eight-Horizontal HSR Corridors
  if (layers.isOn("hsr")) {
    const hw = Math.max(1.2, R * 0.14 * (25 / Math.max(10, Math.sqrt(rPx * 25))));
    for (const line of transGeo.hsr) {
      ctx.strokeStyle = "rgba(14, 24, 28, 0.62)";
      ctx.lineWidth = hw * 1.75;
      ctx.stroke(line.path);
      ctx.strokeStyle = line.group === "八纵" ? "rgba(235, 96, 68, 0.92)" : "rgba(246, 198, 78, 0.92)";
      ctx.lineWidth = hw;
      ctx.stroke(line.path);
      ctx.strokeStyle = "rgba(255, 248, 226, 0.75)";
      ctx.lineWidth = hw * 0.42;
      ctx.setLineDash([hw * 3.5, hw * 3.2]);
      ctx.stroke(line.path);
      ctx.setLineDash([]);
    }
  }

  // 4. Curved Trade & UHV Corridors
  if (layers.isOn("trade")) {
    for (const tr of data.trade.routes) {
      const pts = tr.pts;
      if (!pts || pts.length < 4) continue;
      const sx0 = pts[0], sy0 = pts[1];
      const sx1 = pts[pts.length - 2], sy1 = pts[pts.length - 1];
      const mx = (sx0 + sx1) * 0.5, my = (sy0 + sy1) * 0.5;
      const dx = sx1 - sx0, dy = sy1 - sy0;
      const len = Math.hypot(dx, dy) || 1;
      const bow = Math.min(80, len * 0.12);
      const cx = mx - (dy / len) * bow, cy = my + (dx / len) * bow;
      const mcol = data.trade.modes[tr.mode]?.color || "#d8a446";
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(cx, cy, sx1, sy1);
      ctx.strokeStyle = mcol;
      ctx.globalAlpha = 0.76;
      ctx.lineWidth = Math.max(1.4, Math.sqrt(tr.value_100m / 2500) * (rPx < 10 ? 2.4 : 1.6));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 5. Urban Functional Districts
  if (layers.isOn("districts") && rPx >= 8) {
    for (const d of data.districts.districts) {
      const wx = grid.cx(d.cell);
      const wy = grid.cy(d.cell);
      if (wx < x0 - R || wx > x1 + R || wy < y0 - R || wy > y1 + R) continue;
      const col = data.districts.types[d.kind]?.color || "#d6b162";
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const px = wx + grid.corners[k][0] * 0.72;
        const py = wy + grid.corners[k][1] * 0.72;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `${col}36`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = R * 0.055;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintPortDiorama(ctx, isRiver) {
  // Harbour water apron & quay
  ctx.fillStyle = isRiver ? "rgba(42, 114, 128, 0.42)" : "rgba(26, 78, 98, 0.48)";
  ctx.beginPath(); ctx.ellipse(0, 0.05, 0.36, 0.16, 0, 0, Math.PI * 2); ctx.fill();

  // Concrete pier
  ctx.fillStyle = "#8a867c";
  ctx.fillRect(-0.28, -0.02, 0.56, 0.09);

  // Twin crimson-gold container gantry cranes
  for (const gx of [-0.14, 0.08]) {
    ctx.strokeStyle = "#d9503b";
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(gx, -0.01); ctx.lineTo(gx, -0.24);
    ctx.moveTo(gx + 0.07, -0.01); ctx.lineTo(gx + 0.07, -0.24);
    ctx.moveTo(gx - 0.04, -0.20); ctx.lineTo(gx + 0.16, -0.22);
    ctx.stroke();
  }
  // Stacked ISO containers
  ctx.fillStyle = "#e6b84a"; ctx.fillRect(-0.24, -0.07, 0.07, 0.05);
  ctx.fillStyle = "#489ea8"; ctx.fillRect(-0.16, -0.07, 0.07, 0.05);

  // Moored freighter hull
  ctx.fillStyle = "#26363c";
  ctx.beginPath();
  ctx.moveTo(-0.08, 0.11); ctx.lineTo(0.24, 0.11); ctx.lineTo(0.28, 0.05); ctx.lineTo(-0.04, 0.05);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2eee2";
  ctx.fillRect(0.14, 0.0, 0.07, 0.05);
}

function paintAirportDiorama(ctx) {
  ctx.fillStyle = "rgba(44, 54, 52, 0.85)";
  ctx.beginPath(); ctx.ellipse(0, 0, 0.34, 0.22, -0.2, 0, Math.PI * 2); ctx.fill();
  // Crossed runways
  ctx.strokeStyle = "#20272a";
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.moveTo(-0.30, 0.12); ctx.lineTo(0.30, -0.12);
  ctx.moveTo(-0.16, -0.18); ctx.lineTo(0.22, 0.16);
  ctx.stroke();
  ctx.strokeStyle = "rgba(244, 240, 224, 0.8)";
  ctx.lineWidth = 0.012;
  ctx.setLineDash([0.04, 0.04]);
  ctx.beginPath();
  ctx.moveTo(-0.28, 0.11); ctx.lineTo(0.28, -0.11);
  ctx.stroke();
  ctx.setLineDash([]);
  // Curved terminal concourse
  ctx.fillStyle = "#77b4ba";
  ctx.strokeStyle = "#f0e6ca";
  ctx.lineWidth = 0.015;
  ctx.beginPath(); ctx.arc(0, -0.08, 0.09, Math.PI, 0); ctx.fill(); ctx.stroke();
}

export function collectHubStamps(view, grid, data, layers, rPx, out) {
  const showAllHubs = layers.isOn("hubs");
  if (!showAllHubs && rPx < 20) return;
  const R = grid.R;
  const { x0, y0, x1, y1 } = view;

  // Ports
  for (const pt of data.infrastructure.ports) {
    if (!showAllHubs && pt.tonnage_mt < 300) continue;
    if (showAllHubs && rPx < 9 && pt.tonnage_mt < 220) continue;
    if (pt.x < x0 - R || pt.x > x1 + R || pt.y < y0 - R || pt.y > y1 + R) continue;
    const ox = pt.x - R * 0.22, oy = pt.y + R * 0.20;
    const sp = getSprite(`port:${pt.kind}`, Math.max(16, rPx * 0.85), [-0.42, -0.32, 0.42, 0.22], (c) => paintPortDiorama(c, pt.kind === "river"));
    out.push({ z: oy + R * 0.08, sp, x: ox, y: oy, r: R * 0.88 });
  }

  // Airports (filtered gracefully by pax volume & zoom)
  const minPax = showAllHubs ? (rPx < 10 ? 2500 : rPx < 22 ? 600 : 0) : (rPx < 24 ? 3200 : 1200);
  for (const ap of data.infrastructure.airports || []) {
    if ((ap.pax_10k || 0) < minPax && ap.type !== "large_airport") continue;
    if (ap.x < x0 - R || ap.x > x1 + R || ap.y < y0 - R || ap.y > y1 + R) continue;
    const ox = ap.x + R * 0.26, oy = ap.y - R * 0.16;
    const sp = getSprite("airport", Math.max(16, rPx * 0.78), [-0.38, -0.28, 0.38, 0.26], (c) => paintAirportDiorama(c));
    out.push({ z: oy + R * 0.04, sp, x: ox, y: oy, r: R * 0.82 });
  }
}

const RES_COLORS = {
  hydro: "#47a8b4", nuclear: "#62c48c", solar: "#f0c94d", wind: "#7ec8b6",
  coal_mine: "#948e86", oil: "#b47d4a", gas: "#e48c3f", rare_earths: "#de5542",
  lithium: "#4bc2cc", iron: "#a49488", copper: "#d67e48", gold: "#f4ce52",
  coal_plant: "#9e7e64", gas_plant: "#c29054",
};

function paintResourceMedallion(ctx, type, pips) {
  const col = RES_COLORS[type] || "#d6b162";
  // Drop shadow + circular bronze seal
  ctx.fillStyle = "rgba(8, 18, 22, 0.38)";
  ctx.beginPath(); ctx.arc(0.03, 0.04, 0.23, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(12, 24, 30, 0.94)";
  ctx.beginPath(); ctx.arc(0, 0, 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.036;
  ctx.stroke();

  // Value pips along bottom arc
  for (let i = 0; i < pips; i++) {
    const ang = Math.PI * 0.5 + (i - (pips - 1) / 2) * 0.32;
    const px = Math.cos(ang) * 0.22;
    const py = Math.sin(ang) * 0.22;
    ctx.fillStyle = "#fae08e";
    ctx.beginPath(); ctx.arc(px, py, 0.032, 0, Math.PI * 2); ctx.fill();
  }

  // Distinct resource glyph
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.028;
  if (type === "oil") {
    // Derrick tower
    ctx.beginPath(); ctx.moveTo(-0.08, 0.11); ctx.lineTo(0, -0.12); ctx.lineTo(0.08, 0.11); ctx.stroke();
    ctx.fillRect(-0.09, 0.09, 0.18, 0.03);
  } else if (type === "gas" || type === "gas_plant") {
    ctx.beginPath(); ctx.moveTo(0, -0.12); ctx.quadraticCurveTo(0.11, 0.02, 0, 0.12); ctx.quadraticCurveTo(-0.11, 0.02, 0, -0.12); ctx.fill();
  } else if (type === "rare_earths" || type === "lithium" || type === "gold") {
    ctx.beginPath(); ctx.moveTo(0, -0.13); ctx.lineTo(0.11, 0); ctx.lineTo(0, 0.13); ctx.lineTo(-0.11, 0); ctx.closePath(); ctx.fill();
  } else if (type === "wind") {
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 0.13, Math.sin(a) * 0.13); ctx.stroke();
    }
  } else if (type === "solar") {
    ctx.beginPath(); ctx.arc(0, 0, 0.085, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(0, 0, 0.09, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawResourceMedallions(ctx, view, grid, data, layers, rPx) {
  if (!layers.isOn("resources")) return;
  const R = grid.R;
  const { x0, y0, x1, y1 } = view;
  const radius = Math.max(0.45, Math.min(1.0, 12 / Math.max(8, rPx))) * R;

  for (const [cell, list] of data.atCell.resources) {
    if (!list.length) continue;
    const primary = list[0];
    if (primary.kind === "power" && rPx < 7.5 && (primary.value || 0) < 1800) continue;
    const wx = grid.cx(cell);
    const wy = grid.cy(cell);
    if (wx < x0 - R || wx > x1 + R || wy < y0 - R || wy > y1 + R) continue;

    const px = wx + R * 0.30, py = wy - R * 0.24;
    const val = primary.value || 1000;
    const pips = Math.max(1, Math.min(5, Math.ceil(Math.log10(Math.max(10, val)) - 1)));
    const sp = getSprite(`res:${primary.type}:${pips}`, Math.max(14, rPx * 0.72), [-0.30, -0.30, 0.30, 0.32], (c) => paintResourceMedallion(c, primary.type, pips));
    stampSprite(ctx, sp, px, py, radius);

    if (list.length > 1) {
      const br = radius * 0.16;
      const bx = px + radius * 0.22;
      const by = py - radius * 0.20;
      ctx.fillStyle = "#c83c2b";
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fae090";
      ctx.lineWidth = Math.max(0.6, br * 0.25);
      ctx.stroke();
      ctx.fillStyle = "#fff4d6";
      ctx.font = `700 ${Math.max(5, br * 1.35)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`+${list.length - 1}`, bx, by);
    }
  }
}

// Legacy exports for /dev/art.html
export function drawResourceGlyph(ctx, x, y, r, type) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r * 4.2, r * 4.2);
  paintResourceMedallion(ctx, type, 3);
  ctx.restore();
}

export function drawPortIcon(ctx, x, y, r, isRiver) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r * 2.8, r * 2.8);
  paintPortDiorama(ctx, isRiver);
  ctx.restore();
}
