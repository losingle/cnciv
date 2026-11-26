// Bespoke painted miniature sprites for Chinese Wonders, National Parks, Mega-Projects, UNESCO & Universities.
import { getSprite, stampSprite } from "../sprites.js";

function drawGroundPad(ctx, col = "rgba(218, 198, 146, 0.25)", w = 0.44, h = 0.18) {
  ctx.fillStyle = "rgba(8, 18, 22, 0.30)";
  ctx.beginPath();
  ctx.ellipse(0.05, 0.06, w, h, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(0, 0.02, w * 0.88, h * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintLandmarkById(ctx, lm) {
  const id = lm.id || "";
  drawGroundPad(ctx, lm.kind === "national_park" ? "rgba(62, 138, 102, 0.28)" : "rgba(224, 194, 118, 0.28)");

  if (id === "lm-greatwall") {
    // Winding stone rampart across ridge + two square beacon watchtowers
    ctx.strokeStyle = "#d9caa6";
    ctx.lineWidth = 0.085;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-0.42, 0.06);
    ctx.bezierCurveTo(-0.18, -0.20, 0.16, 0.08, 0.42, -0.14);
    ctx.stroke();
    ctx.strokeStyle = "#483f33";
    ctx.lineWidth = 0.02;
    ctx.stroke();
    for (const [bx, by, h] of [[-0.22, -0.05, 0.18], [0.22, -0.08, 0.22]]) {
      ctx.fillStyle = "#b5a382";
      ctx.fillRect(bx - 0.07, by - h, 0.14, h);
      ctx.fillStyle = "#62533e";
      ctx.fillRect(bx - 0.085, by - h - 0.03, 0.17, 0.035);
      ctx.strokeStyle = "#30271e";
      ctx.lineWidth = 0.015;
      ctx.strokeRect(bx - 0.07, by - h, 0.14, h);
    }
    return;
  }

  if (id === "lm-potala") {
    // Stepped white monastic walls ascending to crimson palace & golden roof
    ctx.fillStyle = "#f0ead8";
    ctx.beginPath();
    ctx.moveTo(-0.36, 0.04); ctx.lineTo(-0.24, -0.22); ctx.lineTo(0.24, -0.22); ctx.lineTo(0.36, 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#982722";
    ctx.fillRect(-0.16, -0.34, 0.32, 0.14);
    ctx.fillStyle = "#f2c64b";
    ctx.fillRect(-0.14, -0.38, 0.28, 0.045);
    ctx.strokeStyle = "#34201c";
    ctx.lineWidth = 0.015;
    ctx.strokeRect(-0.16, -0.34, 0.32, 0.14);
    return;
  }

  if (id === "lm-gugong" || id === "lm-terracotta") {
    const isTerr = id === "lm-terracotta";
    ctx.fillStyle = isTerr ? "#6c6f6d" : "#9c241b";
    ctx.fillRect(-0.28, -0.18, 0.56, 0.20);
    ctx.fillStyle = isTerr ? "#a4a296" : "#f5c94c";
    ctx.beginPath();
    if (isTerr) {
      ctx.arc(0, -0.18, 0.28, Math.PI, 0);
    } else {
      ctx.moveTo(-0.35, -0.18);
      ctx.quadraticCurveTo(-0.18, -0.36, 0, -0.44);
      ctx.quadraticCurveTo(0.18, -0.36, 0.35, -0.18);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#482618";
    ctx.lineWidth = 0.015;
    ctx.stroke();
    return;
  }

  if (id === "lm-lujiazui") {
    // Oriental Pearl spire + Pudong towers
    ctx.fillStyle = "#76b2ba";
    ctx.fillRect(0.10, -0.38, 0.12, 0.40);
    ctx.fillRect(-0.22, -0.28, 0.10, 0.30);
    ctx.strokeStyle = "#f2eaf0";
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(-0.02, 0.04); ctx.lineTo(-0.02, -0.58);
    ctx.stroke();
    for (const [y, r] of [[-0.18, 0.068], [-0.36, 0.05]]) {
      ctx.fillStyle = "#e0587a";
      ctx.beginPath(); ctx.arc(-0.02, y, r, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }

  if (id === "lm-hzmb") {
    // Turquoise sea channel + dual cable-stayed pylons
    ctx.fillStyle = "#267a8a";
    ctx.beginPath();
    ctx.ellipse(0, 0.02, 0.42, 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f0ead2";
    ctx.lineWidth = 0.032;
    ctx.beginPath();
    ctx.moveTo(-0.42, 0.02); ctx.quadraticCurveTo(0, -0.06, 0.42, 0.02);
    ctx.stroke();
    ctx.strokeStyle = "#f6cf6e";
    ctx.lineWidth = 0.026;
    for (const px of [-0.15, 0.15]) {
      ctx.beginPath(); ctx.moveTo(px, 0.03); ctx.lineTo(px, -0.32); ctx.stroke();
      ctx.strokeStyle = "rgba(255,244,210,0.65)";
      ctx.lineWidth = 0.01;
      ctx.beginPath();
      ctx.moveTo(px, -0.28); ctx.lineTo(px - 0.14, -0.01);
      ctx.moveTo(px, -0.28); ctx.lineTo(px + 0.14, -0.01);
      ctx.stroke();
      ctx.strokeStyle = "#f6cf6e";
      ctx.lineWidth = 0.026;
    }
    return;
  }

  if (id === "lm-mogao") {
    // Sandstone cliff wall + vermilion nine-story wooden pagoda facade
    ctx.fillStyle = "#c29258";
    ctx.beginPath();
    ctx.moveTo(-0.38, 0.04); ctx.lineTo(-0.30, -0.32); ctx.lineTo(0.32, -0.28); ctx.lineTo(0.38, 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2a1f16";
    for (const gx of [-0.22, 0.18, 0.27]) {
      ctx.beginPath(); ctx.arc(gx, 0.01, 0.038, Math.PI, 0); ctx.fill();
    }
    ctx.fillStyle = "#a63022";
    ctx.fillRect(-0.08, -0.34, 0.16, 0.36);
    ctx.fillStyle = "#e8b94c";
    for (let e = 0; e < 3; e++) {
      const y = -0.10 - e * 0.11;
      const w = 0.15 - e * 0.02;
      ctx.beginPath();
      ctx.moveTo(-w, y); ctx.lineTo(0, y - 0.06); ctx.lineTo(w, y); ctx.closePath(); ctx.fill();
    }
    return;
  }

  if (id === "lm-dujiangyan") {
    // Twin turquoise river fork split by jade embankment + river temple
    ctx.strokeStyle = "#3db0b8";
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(-0.38, -0.10); ctx.quadraticCurveTo(-0.08, -0.06, 0.36, -0.18);
    ctx.moveTo(-0.10, -0.06); ctx.quadraticCurveTo(0.10, 0.04, 0.36, 0.12);
    ctx.stroke();
    ctx.fillStyle = "#d9c89e";
    ctx.beginPath();
    ctx.moveTo(-0.18, -0.05); ctx.lineTo(0.06, -0.10); ctx.lineTo(0.04, 0.02); ctx.closePath(); ctx.fill();
    return;
  }

  if (id === "lm-sanxingdui") {
    // Golden bronze mask + sacred tree crown
    ctx.fillStyle = "#3f7d68";
    ctx.fillRect(-0.14, -0.16, 0.28, 0.18);
    ctx.fillStyle = "#f2c64d";
    ctx.beginPath();
    ctx.ellipse(0, -0.26, 0.16, 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#16262a";
    ctx.fillRect(-0.08, -0.29, 0.05, 0.025);
    ctx.fillRect(0.03, -0.29, 0.05, 0.025);
    return;
  }

  if (id === "lm-guilin" || id === "lm-huangshan" || id === "lm-everest" || id === "lm-alishan") {
    const isEv = id === "lm-everest";
    const cols = isEv ? ["#eff6f8", "#3d7a80"] : id === "lm-guilin" ? ["#429d86", "#236256"] : ["#498a78", "#245448"];
    for (const [px, mw, mh, sh] of [[-0.14, 0.16, 0.42, 0], [0.14, 0.18, 0.36, 0.03], [0, 0.22, isEv ? 0.56 : 0.46, 0]]) {
      ctx.fillStyle = cols[1];
      ctx.beginPath();
      ctx.moveTo(px - mw, sh); ctx.quadraticCurveTo(px - mw * 0.35, sh - mh * 0.75, px, sh - mh);
      ctx.quadraticCurveTo(px + mw * 0.35, sh - mh * 0.75, px + mw, sh);
      ctx.closePath();
      ctx.fill();
      if (isEv) {
        ctx.fillStyle = "#f5fafb";
        ctx.beginPath();
        ctx.moveTo(px, sh - mh); ctx.lineTo(px - mw * 0.45, sh - mh * 0.52); ctx.lineTo(px + mw * 0.4, sh - mh * 0.58);
        ctx.closePath();
        ctx.fill();
      }
    }
    return;
  }

  if (id === "lm-tianchi" || id === "lm-jiuzhaigou") {
    ctx.fillStyle = "#3a6e60";
    ctx.beginPath();
    ctx.moveTo(-0.34, 0.03); ctx.lineTo(-0.18, -0.26); ctx.lineTo(0.18, -0.26); ctx.lineTo(0.34, 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#4fd2cf";
    ctx.beginPath();
    ctx.ellipse(0, -0.22, 0.15, 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // National Parks (np-*)
  ctx.fillStyle = "#2b6f55";
  ctx.beginPath();
  ctx.moveTo(0, -0.44); ctx.lineTo(0.28, 0.02); ctx.lineTo(-0.28, 0.02); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#54aa78";
  ctx.beginPath();
  ctx.moveTo(-0.16, -0.26); ctx.lineTo(-0.02, 0.02); ctx.lineTo(-0.30, 0.02); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f2d684";
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.arc(0, -0.14, 0.28, 0, Math.PI * 2);
  ctx.stroke();
}

function paintMegaProject(ctx, mp) {
  const id = mp.id || "";
  const cat = mp.category || "engineering";
  drawGroundPad(ctx, "rgba(78, 178, 184, 0.24)", 0.40, 0.16);

  if (cat === "space") {
    // Launch gantry tower + orbital rocket silhouette
    ctx.strokeStyle = "#95b2b8";
    ctx.lineWidth = 0.024;
    ctx.beginPath();
    ctx.moveTo(-0.14, 0.02); ctx.lineTo(-0.10, -0.44);
    ctx.moveTo(-0.02, 0.02); ctx.lineTo(-0.06, -0.44);
    ctx.moveTo(-0.13, -0.22); ctx.lineTo(0.02, -0.22);
    ctx.stroke();
    ctx.fillStyle = "#f2eee2";
    ctx.beginPath();
    ctx.moveTo(0.06, -0.52); ctx.lineTo(0.11, -0.34); ctx.lineTo(0.11, -0.02); ctx.lineTo(0.01, -0.02); ctx.lineTo(0.01, -0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e05b40";
    ctx.beginPath();
    ctx.arc(0.06, 0.01, 0.055, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (cat === "hydro" || cat === "water") {
    // Arch gravity dam with reservoir behind & white foaming spillway
    ctx.fillStyle = "#2b8290";
    ctx.beginPath();
    ctx.ellipse(0, -0.20, 0.30, 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ded8c8";
    ctx.beginPath();
    ctx.moveTo(-0.32, -0.16); ctx.quadraticCurveTo(0, -0.04, 0.32, -0.16);
    ctx.lineTo(0.32, -0.02); ctx.quadraticCurveTo(0, 0.10, -0.32, -0.02);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#484e52";
    ctx.lineWidth = 0.016;
    ctx.stroke();
    ctx.fillStyle = "rgba(224, 248, 250, 0.85)";
    ctx.fillRect(-0.14, -0.02, 0.28, 0.09);
    return;
  }

  if (id === "mp-fast") {
    // 500m Aperture Spherical Telescope silver dish
    ctx.fillStyle = "#366858";
    ctx.beginPath(); ctx.ellipse(0, -0.08, 0.34, 0.18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cfdce0";
    ctx.beginPath(); ctx.ellipse(0, -0.10, 0.27, 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#627f88";
    ctx.lineWidth = 0.014;
    ctx.stroke();
    ctx.fillStyle = "#e46a4a";
    ctx.beginPath(); ctx.arc(0, -0.22, 0.036, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (cat === "science") {
    // EAST Tokamak glowing fusion ring / Synchrotron torus
    ctx.fillStyle = "#284048";
    ctx.beginPath(); ctx.ellipse(0, -0.08, 0.28, 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8cebf0";
    ctx.lineWidth = 0.055;
    ctx.beginPath(); ctx.ellipse(0, -0.12, 0.18, 0.09, 0, 0, Math.PI * 2); ctx.stroke();
    return;
  }

  if (cat === "uhv") {
    // UHV high-voltage lattice pylon
    ctx.strokeStyle = "#f2c652";
    ctx.lineWidth = 0.024;
    ctx.beginPath();
    ctx.moveTo(-0.12, 0.02); ctx.lineTo(0, -0.46); ctx.lineTo(0.12, 0.02);
    ctx.moveTo(-0.22, -0.26); ctx.lineTo(0.22, -0.26);
    ctx.moveTo(-0.16, -0.38); ctx.lineTo(0.16, -0.38);
    ctx.stroke();
    return;
  }

  // Engineering (solar matrix, Qinghai-Tibet viaduct, Yangshan cranes, etc.)
  ctx.fillStyle = "#285866";
  ctx.fillRect(-0.24, -0.18, 0.48, 0.16);
  ctx.strokeStyle = "#f2cb64";
  ctx.lineWidth = 0.02;
  ctx.strokeRect(-0.24, -0.18, 0.48, 0.16);
  ctx.fillStyle = "#f2cb64";
  ctx.beginPath(); ctx.arc(0, -0.10, 0.055, 0, Math.PI * 2); ctx.fill();
}

export function collectSiteStamps(view, grid, data, layers, rPx, occupiedCells, out) {
  if (!layers.isOn("wonders")) return;
  const R = grid.R;
  const { x0, y0, x1, y1 } = view;
  const scaleR = rPx >= 12 ? R * 0.96 : R * 1.15;

  // 1. 20 Bespoke Chinese Landmarks & National Parks
  for (const lm of data.wonders.landmarks) {
    if (lm.x < x0 - R * 2 || lm.x > x1 + R * 2 || lm.y < y0 - R * 2 || lm.y > y1 + R * 2) continue;
    if (occupiedCells) occupiedCells.add(lm.cell);
    const sp = getSprite(`lm:${lm.id}`, Math.max(18, rPx), [-0.55, -0.68, 0.55, 0.24], (ctx) => paintLandmarkById(ctx, lm));
    out.push({ z: lm.y + R * 0.14, sp, x: lm.x, y: lm.y, r: scaleR });
  }

  // 2. 20 Mega-Projects (大国重器)
  for (const mp of data.projects.projects) {
    if (mp.x < x0 - R * 2 || mp.x > x1 + R * 2 || mp.y < y0 - R * 2 || mp.y > y1 + R * 2) continue;
    if (occupiedCells) occupiedCells.add(mp.cell);
    const ox = mp.x + (rPx >= 18 ? R * 0.22 : 0);
    const oy = mp.y + (rPx >= 18 ? R * 0.14 : 0);
    const sp = getSprite(`mp:${mp.id}`, Math.max(18, rPx), [-0.50, -0.62, 0.50, 0.22], (ctx) => paintMegaProject(ctx, mp));
    out.push({ z: oy + R * 0.14, sp, x: ox, y: oy, r: scaleR * 0.92 });
  }

  // 3. 61 UNESCO sites at mid-near zoom (subtle crimson-gold pagoda seal)
  if (rPx >= 17) {
    const landmarkCells = new Set(data.wonders.landmarks.map((l) => l.cell));
    for (const u of data.wonders.unesco) {
      if (landmarkCells.has(u.cell)) continue;
      if (u.x < x0 - R || u.x > x1 + R || u.y < y0 - R || u.y > y1 + R) continue;
      const sp = getSprite("unesco-seal", Math.max(16, rPx * 0.72), [-0.28, -0.44, 0.28, 0.14], (ctx) => {
        ctx.fillStyle = "rgba(10, 20, 22, 0.28)";
        ctx.beginPath(); ctx.ellipse(0.03, 0.03, 0.18, 0.08, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#b33b2c";
        ctx.strokeStyle = "#f2d682";
        ctx.lineWidth = 0.025;
        ctx.beginPath();
        ctx.moveTo(0, -0.34); ctx.lineTo(-0.14, -0.14); ctx.lineTo(-0.08, -0.14);
        ctx.lineTo(-0.12, 0.02); ctx.lineTo(0.12, 0.02); ctx.lineTo(0.08, -0.14); ctx.lineTo(0.14, -0.14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      out.push({ z: u.y + R * 0.08, sp, x: u.x - R * 0.24, y: u.y + R * 0.16, r: R * 0.85 });
    }
  }

  // 4. 26 Top C9 / Double-First-Class Universities at near zoom (古雅学府牌坊)
  if (rPx >= 24) {
    for (const uni of data.wonders.top_universities || []) {
      if (uni.x < x0 - R || uni.x > x1 + R || uni.y < y0 - R || uni.y > y1 + R) continue;
      const sp = getSprite("uni-gate", Math.max(16, rPx * 0.72), [-0.26, -0.34, 0.26, 0.12], (ctx) => {
        ctx.fillStyle = "rgba(18, 42, 48, 0.88)";
        ctx.strokeStyle = "#62d2cc";
        ctx.lineWidth = 0.022;
        ctx.beginPath(); ctx.arc(0, -0.10, 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f5df9c";
        ctx.fillRect(-0.07, -0.14, 0.025, 0.10);
        ctx.fillRect(0.045, -0.14, 0.025, 0.10);
        ctx.fillRect(-0.095, -0.16, 0.19, 0.032);
      });
      out.push({ z: uni.y + R * 0.1, sp, x: uni.x - R * 0.28, y: uni.y - R * 0.18, r: R * 0.8 });
    }
  }
}

// Preserved exports for /dev/art.html gallery compatibility
export function drawWonderSite(ctx, x, y, r, kind = "landmark", id = null) {
  ctx.save();
  ctx.translate(x, y + r * 0.15);
  ctx.scale(r * 2.1, r * 2.1);
  paintLandmarkById(ctx, { id: id || (kind === "national_park" ? "np-wuyi" : kind === "modern" ? "lm-lujiazui" : "lm-greatwall"), kind });
  ctx.restore();
}

export function drawMegaProjectSite(ctx, x, y, r, category = "engineering", id = "") {
  ctx.save();
  ctx.translate(x, y + r * 0.15);
  ctx.scale(r * 2.1, r * 2.1);
  paintMegaProject(ctx, { id, category });
  ctx.restore();
}
