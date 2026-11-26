// 1080p Cinema Motion-Graphics, Song Scroll Framing, Blade Transitions & Seal Compositors (zero external assets/emojis).

const SERIF = `"Noto Serif SC", "STSong", "SimSun", serif`;
const SANS = `"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
const MONO = `ui-monospace, "Cascadia Mono", Consolas, monospace`;

const DUST = Array.from({ length: 72 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin((i + 7) * 78.233) * 19341.217;
  const s3 = Math.sin((i + 19) * 45.164) * 9871.13;
  return {
    x: s1 - Math.floor(s1),
    y: s2 - Math.floor(s2),
    r: 0.9 + (s3 - Math.floor(s3)) * 2.1,
    vx: 0.008 + ((i * 17) % 13) * 0.0018,
    vy: -0.012 - ((i * 23) % 11) * 0.0022,
    phase: i * 0.67,
  };
});

function easeOutCubic(u) {
  const t = Math.max(0, Math.min(1, u));
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(u) {
  const t = Math.max(0, Math.min(1, u));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function drawGoldDust(ctx, w, h, tSec, intensity = 1) {
  if (intensity <= 0.02) return;
  const s = w / 1920;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of DUST) {
    const px = ((p.x + tSec * p.vx) % 1.04 - 0.02) * w;
    const py = ((p.y + tSec * p.vy + 10) % 1.04 - 0.02) * h;
    const tw = 0.45 + 0.55 * Math.sin(tSec * 2.4 + p.phase);
    const a = (0.14 + 0.28 * tw) * intensity;
    ctx.fillStyle = `rgba(248, 220, 146, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, p.r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawLetterboxAndFrame(ctx, w, h, barRatio, frameAlpha, tSec, coordText = "") {
  const s = w / 1920;
  ctx.save();

  // Subtle dark outer cinema vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.26, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,10,14,0.52)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Retractable cinema letterbox bars
  if (barRatio > 0.002) {
    const bh = Math.round(h * barRatio);
    ctx.fillStyle = "#050c10";
    ctx.fillRect(0, 0, w, bh);
    ctx.fillRect(0, h - bh, w, bh);
    ctx.fillStyle = "rgba(214, 177, 98, 0.32)";
    ctx.fillRect(0, bh - 1, w, 1.2 * s);
    ctx.fillRect(0, h - bh, w, 1.2 * s);
  }

  // Gilded Song Scroll Corners
  if (frameAlpha > 0.02) {
    const m = 24 * s;
    const arm = 34 * s;
    ctx.globalAlpha = frameAlpha;
    ctx.strokeStyle = "rgba(240, 206, 126, 0.78)";
    ctx.lineWidth = 2.2 * s;
    const corners = [
      [m, m, 1, 1],
      [w - m, m, -1, 1],
      [m, h - m, 1, -1],
      [w - m, h - m, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();

      ctx.strokeStyle = "rgba(214, 177, 98, 0.28)";
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.moveTo(cx + sx * (arm * 0.75), cy + sy * 6 * s);
      ctx.lineTo(cx + sx * 6 * s, cy + sy * 6 * s);
      ctx.lineTo(cx + sx * 6 * s, cy + sy * (arm * 0.75));
      ctx.stroke();
      ctx.strokeStyle = "rgba(240, 206, 126, 0.78)";
      ctx.lineWidth = 2.2 * s;
    }

    // Discrete top-left Albers Cartographic Telemetry
    if (coordText) {
      ctx.font = `600 ${Math.round(15 * s)}px ${MONO}`;
      ctx.fillStyle = "rgba(232, 212, 162, 0.74)";
      ctx.fillText(coordText, 50 * s, 52 * s);
      const tc = `TC ${tSec.toFixed(2).padStart(5, "0")}s · 60FPS · 1080P`;
      const tw = ctx.measureText(tc).width;
      ctx.fillText(tc, w - 50 * s - tw, 52 * s);
    }
  }
  ctx.restore();
}

export function drawImpactFlashAndRing(ctx, w, h, tSec, dropTimes) {
  const s = w / 1920;
  for (const dt of dropTimes) {
    const age = tSec - dt;
    if (age >= 0 && age < 0.55) {
      const u = age / 0.55;
      // Subtle brief additive gold bloom on exact drop
      if (age < 0.14) {
        const fa = (1 - age / 0.14) * 0.20;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = `rgba(255, 228, 158, ${fa.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      // Expanding golden shockwave ring
      ctx.save();
      const rad = (70 + Math.pow(u, 0.65) * 920) * s;
      const alpha = (1 - u) * 0.45;
      ctx.strokeStyle = `rgba(245, 219, 148, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, (3.2 * (1 - u)) * s);
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawColdOpen(ctx, w, h, tSec) {
  const s = w / 1920;
  ctx.save();

  // Deep lacquer curtain that parts into China panorama between 2.0s and 4.0s
  const veilAlpha = tSec < 1.9 ? 1.0 : Math.max(0, 1 - easeOutCubic((tSec - 1.9) / 1.95));
  if (veilAlpha > 0.005) {
    ctx.fillStyle = `rgba(7, 17, 22, ${veilAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Procedural drawing compass astrolabe rings
  const ringU = Math.min(1, tSec / 1.8);
  const fadeOut = tSec > 2.8 ? Math.max(0, 1 - (tSec - 2.8) / 1.1) : 1;
  ctx.globalAlpha = fadeOut * 0.72;
  const cx = w * 0.5, cy = h * 0.5;
  ctx.strokeStyle = "rgba(214, 177, 98, 0.52)";
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, 290 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * easeOutCubic(ringU));
  ctx.stroke();

  ctx.strokeStyle = "rgba(72, 162, 159, 0.44)";
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, 240 * s, Math.PI / 2, Math.PI / 2 - Math.PI * 2 * easeOutCubic(Math.max(0, ringU - 0.15) / 0.85), true);
  ctx.stroke();

  // Radial astrolabe tick marks
  ctx.strokeStyle = "rgba(247, 223, 153, 0.40)";
  for (let i = 0; i < 24; i++) {
    if (i / 24 > ringU) break;
    const a = (i / 24) * Math.PI * 2;
    const r0 = (i % 6 === 0 ? 256 : 272) * s;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * 290 * s, cy + Math.sin(a) * 290 * s);
    ctx.stroke();
  }

  // Kinetic serif flashes: 0.45..1.25 and 1.25..2.35
  const beatPhrases = [
    { t0: 0.45, t1: 1.30, big: "十六部公开典籍", small: "NATIONAL STATS · ETOPO1 · VIIRS · WORLDPOP" },
    { t0: 1.25, t1: 2.35, big: "二千八百七十五郡县", small: "ZERO-DRIFT PROVINCIAL & COUNTY CONSERVATION GRID" },
  ];
  for (const ph of beatPhrases) {
    if (tSec >= ph.t0 && tSec < ph.t1) {
      const u = (tSec - ph.t0) / (ph.t1 - ph.t0);
      const sc = 1.16 - 0.16 * easeOutCubic(Math.min(1, u * 3));
      const a = Math.min(1, u * 4.5) * (u > 0.72 ? (1 - u) / 0.28 : 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.textAlign = "center";
      ctx.font = `700 ${Math.round(74 * s)}px ${SERIF}`;
      ctx.fillStyle = "#f9e6b3";
      ctx.shadowColor = "rgba(214, 177, 98, 0.35)";
      ctx.shadowBlur = 24 * s;
      ctx.fillText(ph.big, 0, 8 * s);
      ctx.shadowBlur = 0;
      ctx.font = `600 ${Math.round(20 * s)}px ${MONO}`;
      ctx.fillStyle = "#5cc8c2";
      ctx.fillText(ph.small, 0, 56 * s);
      ctx.restore();
    }
  }

  // 2.25..3.95 prelude title rise before drop
  if (tSec >= 2.25 && tSec < 3.98) {
    const u = (tSec - 2.25) / 1.73;
    const a = Math.min(1, u * 3.0) * (u > 0.78 ? (1 - u) / 0.22 : 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(32 * s)}px ${SERIF}`;
    ctx.fillStyle = "#e8d6ab";
    ctx.fillText("青绿千里 · 山河入画", cx, cy + 14 * s);
    ctx.restore();
  }
  ctx.restore();
}

export function drawHeroTitleCard(ctx, w, h, chap, localU, isOpeningHero = false) {
  const s = w / 1920;
  const inA = Math.min(1, localU * 4.5);
  const outA = Math.min(1, (1 - localU) * 5.2);
  const alpha = Math.max(0, Math.min(inA, outA));
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Deep smooth lower scrim
  const g = ctx.createLinearGradient(0, h * 0.62, 0, h);
  g.addColorStop(0, "rgba(7, 17, 22, 0)");
  g.addColorStop(0.55, "rgba(7, 17, 22, 0.58)");
  g.addColorStop(1, "rgba(7, 17, 22, 0.92)");
  ctx.fillStyle = g;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  const slideX = (1 - easeOutCubic(Math.min(1, localU * 3.4))) * -48 * s;
  const x = (88 * s) + slideX;
  const baseY = h - 132 * s;

  // Vermilion + Gold vertical accent bar
  ctx.fillStyle = "#c84031";
  ctx.fillRect(x, baseY - 62 * s, 9 * s, 102 * s);
  ctx.fillStyle = "#f7df99";
  ctx.fillRect(x, baseY - 62 * s, 9 * s, 16 * s);

  if (chap.badge) {
    ctx.font = `600 ${Math.round(18 * s)}px ${MONO}`;
    ctx.fillStyle = "#5cc8c2";
    ctx.fillText(chap.badge, x + 26 * s, baseY - 46 * s);
  }

  const grad = ctx.createLinearGradient(x, baseY - 40 * s, x, baseY + 12 * s);
  grad.addColorStop(0, "#fff6d8");
  grad.addColorStop(1, "#dfb85f");
  ctx.font = `700 ${Math.round((isOpeningHero ? 64 : 56) * s)}px ${SERIF}`;
  ctx.fillStyle = grad;
  ctx.fillText(chap.title, x + 26 * s, baseY + 6 * s);

  ctx.font = `500 ${Math.round(25 * s)}px ${SANS}`;
  ctx.fillStyle = "#e6dcc3";
  ctx.fillText(chap.sub, x + 26 * s, baseY + 46 * s);

  ctx.restore();
}

export function drawBladeEdge(ctx, w, h, sweepProgress, angleRad, wipeInfo, lensData) {
  const s = w / 1920;
  ctx.save();

  if (sweepProgress > 0 && sweepProgress < 1.15) {
    const dx = Math.tan(angleRad) * h;
    const xTop = sweepProgress * (w + Math.abs(dx)) - Math.max(0, dx) * 0.4;
    const xBot = xTop + dx;

    // Luminous trailing auric sheen + 3-layer crisp cutting blade
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glowGrad = ctx.createLinearGradient(xTop - 90 * s, 0, xTop + 26 * s, 0);
    glowGrad.addColorStop(0, "rgba(214, 177, 98, 0)");
    glowGrad.addColorStop(0.82, "rgba(247, 223, 153, 0.28)");
    glowGrad.addColorStop(1, "rgba(255, 250, 228, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.moveTo(xTop - 100 * s, 0);
    ctx.lineTo(xTop + 24 * s, 0);
    ctx.lineTo(xBot + 24 * s, h);
    ctx.lineTo(xBot - 100 * s, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 246, 210, 0.95)";
    ctx.lineWidth = 4.2 * s;
    ctx.shadowColor = "#f7df99";
    ctx.shadowBlur = 22 * s;
    ctx.beginPath();
    ctx.moveTo(xTop, -10);
    ctx.lineTo(xBot, h + 10);
    ctx.stroke();
    ctx.restore();
  }

  // Top-right editorial Lens Counter & Live Color Ramp Card
  const cardW = 470 * s, cardH = 128 * s;
  const cx = w - cardW - 48 * s, cy = 74 * s;
  ctx.fillStyle = "rgba(10, 22, 27, 0.88)";
  ctx.strokeStyle = "rgba(214, 177, 98, 0.62)";
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cardW, cardH, 8 * s);
  ctx.fill();
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = "#5cc8c2";
  ctx.fillRect(cx + 14 * s, cy + 16 * s, 5 * s, 52 * s);

  ctx.font = `700 ${Math.round(18 * s)}px ${MONO}`;
  ctx.fillStyle = "#f7df99";
  ctx.fillText(`LENS ${wipeInfo.badge}`, cx + 30 * s, cy + 34 * s);

  ctx.font = `700 ${Math.round(30 * s)}px ${SERIF}`;
  ctx.fillStyle = "#f8f0db";
  ctx.fillText(wipeInfo.name, cx + 30 * s, cy + 68 * s);

  ctx.font = `500 ${Math.round(17 * s)}px ${SANS}`;
  ctx.fillStyle = "#bdb39b";
  ctx.fillText(wipeInfo.sub, cx + 30 * s, cy + 96 * s);

  // Miniature Palette Ramp inside lens HUD
  if (lensData?.palette?.length) {
    const rx = cx + 30 * s, ry = cy + 108 * s, rw = cardW - 60 * s, rh = 6 * s;
    const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    lensData.palette.forEach((hex, idx) => {
      rg.addColorStop(idx / Math.max(1, lensData.palette.length - 1), hex);
    });
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.restore();
}

export function drawRapidCutHud(ctx, w, h, cut, localU) {
  const s = w / 1920;
  ctx.save();

  // Giant low-opacity Song watermark character
  const wmAlpha = Math.max(0, 0.14 * (1 - localU * 0.45));
  ctx.fillStyle = `rgba(247, 223, 153, ${wmAlpha.toFixed(3)})`;
  ctx.font = `700 ${Math.round(360 * s)}px ${SERIF}`;
  ctx.textAlign = "right";
  ctx.fillText(cut.watermark, w - 90 * s, h - 105 * s);
  ctx.textAlign = "left";

  // Crisp left-bottom title slam
  const sc = 1.07 - 0.07 * easeOutCubic(Math.min(1, localU * 4));
  ctx.translate(88 * s, h - 118 * s);
  ctx.scale(sc, sc);
  ctx.fillStyle = "#c84031";
  ctx.fillRect(0, -48 * s, 8 * s, 84 * s);
  ctx.font = `700 ${Math.round(52 * s)}px ${SERIF}`;
  ctx.fillStyle = "#f9e6b3";
  ctx.fillText(cut.title, 24 * s, -4 * s);
  ctx.font = `500 ${Math.round(24 * s)}px ${SANS}`;
  ctx.fillStyle = "#e6dcc3";
  ctx.fillText(cut.tag, 24 * s, 32 * s);
  ctx.restore();
}

export function drawTriptychOverlay(ctx, w, h, cols, tSec) {
  const s = w / 1920;
  const colW = w / 3;
  ctx.save();

  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    if (tSec < col.enterAt) {
      ctx.fillStyle = "#061015";
      ctx.fillRect(i * colW, 0, colW + 2, h);
      continue;
    }
    const localAge = tSec - col.enterAt;
    const labelAlpha = Math.min(1, localAge * 4.5);

    // Bottom plaque per column
    const x0 = i * colW;
    const g = ctx.createLinearGradient(0, h - 220 * s, 0, h);
    g.addColorStop(0, "rgba(7, 17, 22, 0)");
    g.addColorStop(1, "rgba(7, 17, 22, 0.92)");
    ctx.fillStyle = g;
    ctx.fillRect(x0, h - 220 * s, colW, 220 * s);

    ctx.save();
    ctx.globalAlpha = labelAlpha;
    ctx.fillStyle = "#c84031";
    ctx.fillRect(x0 + 36 * s, h - 122 * s, 7 * s, 68 * s);
    ctx.font = `700 ${Math.round(38 * s)}px ${SERIF}`;
    ctx.fillStyle = "#f7df99";
    ctx.fillText(col.title, x0 + 56 * s, h - 88 * s);
    ctx.font = `500 ${Math.round(21 * s)}px ${SANS}`;
    ctx.fillStyle = "#d9d0b8";
    ctx.fillText(col.metric, x0 + 56 * s, h - 54 * s);
    ctx.restore();

    // Glowing gold vertical divider on left edge of column 1 & 2
    if (i > 0) {
      ctx.strokeStyle = "rgba(247, 223, 153, 0.85)";
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0, h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMockUiFallback(ctx, x, y, cw, ch, title, s) {
  ctx.fillStyle = "#0c181d";
  ctx.fillRect(x, y, cw, ch);
  ctx.fillStyle = "rgba(214, 177, 98, 0.14)";
  ctx.fillRect(x, y, cw, 44 * s);
  ctx.font = `700 ${Math.round(22 * s)}px ${SERIF}`;
  ctx.fillStyle = "#f7df99";
  ctx.fillText(title, x + 28 * s, y + 30 * s);
}

function drawShowcaseCard(ctx, img, fallbackTitle, cx, cy, cw, ch, sheenU, alpha, s) {
  const x = cx - cw / 2, y = cy - ch / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 46 * s;
  ctx.shadowOffsetY = 18 * s;
  ctx.fillStyle = "#0b161b";
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 12 * s);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 12 * s);
  ctx.clip();
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, cw, ch);
  } else {
    drawMockUiFallback(ctx, x, y, cw, ch, fallbackTitle, s);
  }

  // Diagonal Specular Sheen Sweep
  if (sheenU > -0.2 && sheenU < 1.3) {
    const sx0 = x + (sheenU * 1.4 - 0.2) * cw;
    const sg = ctx.createLinearGradient(sx0 - 110 * s, y, sx0 + 110 * s, y + ch * 0.4);
    sg.addColorStop(0, "rgba(255, 244, 210, 0)");
    sg.addColorStop(0.5, "rgba(255, 244, 210, 0.16)");
    sg.addColorStop(1, "rgba(255, 244, 210, 0)");
    ctx.fillStyle = sg;
    ctx.fillRect(x, y, cw, ch);
  }
  ctx.restore();

  // Gilded double-line border
  ctx.strokeStyle = "rgba(247, 223, 153, 0.78)";
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 12 * s);
  ctx.stroke();
  ctx.strokeStyle = "rgba(214, 177, 98, 0.25)";
  ctx.lineWidth = 1.0 * s;
  ctx.beginPath();
  ctx.roundRect(x + 6 * s, y + 6 * s, cw - 12 * s, ch - 12 * s, 8 * s);
  ctx.stroke();
  ctx.restore();
}

export function drawUiShowcase(ctx, w, h, shots, tSec) {
  const s = w / 1920;
  ctx.save();
  ctx.fillStyle = "rgba(6, 14, 18, 0.62)";
  ctx.fillRect(0, 0, w, h);

  if (tSec < 21.0) {
    const u = tSec - 20.0;
    const sc = 0.74 + 0.05 * easeOutCubic(u);
    const cw = 1920 * sc * s, ch = 1080 * sc * s;
    const alpha = Math.min(1, u * 4) * Math.min(1, (1 - u) * 5 + 0.15);
    drawShowcaseCard(
      ctx, shots?.panels, "御制四栏协同视图",
      w * 0.5, h * 0.47 - (1 - easeOutCubic(Math.min(1, u * 3))) * 22 * s,
      cw, ch, u * 1.15, alpha, s
    );
    drawHeroTitleCard(ctx, w, h, {
      badge: "UI · 御制宋画鎏金漆器",
      title: "四栏零重叠 · 十八滤镜实时刷选",
      sub: "全景舆图、方志详查司、省市县三级指标与南海十段线同屏优雅联动",
    }, u);
  } else {
    const u = tSec - 21.0;
    const e = easeOutCubic(Math.min(1, u * 2.5));
    const alpha = Math.min(1, u * 4.5) * Math.min(1, (1 - u) * 4.5 + 0.15);
    drawShowcaseCard(
      ctx, shots?.advisors, "内阁九部政要",
      w * 0.36 - (1 - e) * 60 * s, h * 0.44,
      1080 * s, 608 * s, u * 1.1, alpha * 0.92, s
    );
    drawShowcaseCard(
      ctx, shots?.cityview, "城邑志 · 上海市",
      w * 0.64 + (1 - e) * 60 * s, h * 0.52,
      1100 * s, 619 * s, u * 1.25 - 0.15, alpha, s
    );
    drawHeroTitleCard(ctx, w, h, {
      badge: "ANALYTICS · 政要榜与城廓志",
      title: "内阁九部政要 · 城邑天际线 · 区县探索器",
      sub: "34 省榜 · 370 城功能区与工种分解 · 2,875 区县散点双向框选",
    }, u);
  }
  ctx.restore();
}

export function drawStatSlam(ctx, w, h, stat) {
  const s = w / 1920;
  // u inside 0..1 of the 0.5s beat window
  return (localU) => {
    const slam = localU < 0.25 ? (1.30 - 0.30 * easeOutCubic(localU / 0.25)) : (1.0 - localU * 0.03);
    const alpha = Math.min(1, localU * 7) * (localU > 0.82 ? (1 - localU) / 0.18 : 1);
    ctx.save();
    ctx.fillStyle = "rgba(5, 13, 17, 0.56)";
    ctx.fillRect(0, 0, w, h);

    ctx.globalAlpha = alpha;
    ctx.translate(w * 0.5, h * 0.48);
    ctx.scale(slam, slam);
    ctx.textAlign = "center";

    // Luminous number
    const ng = ctx.createLinearGradient(0, -110 * s, 0, 20 * s);
    ng.addColorStop(0, "#fff8df");
    ng.addColorStop(0.55, "#f5d784");
    ng.addColorStop(1, "#c8963e");
    ctx.font = `700 ${Math.round(138 * s)}px ${SERIF}`;
    ctx.fillStyle = ng;
    ctx.shadowColor = "rgba(245, 215, 132, 0.42)";
    ctx.shadowBlur = 32 * s;
    ctx.fillText(stat.num, 0, 0);
    ctx.shadowBlur = 0;

    // Gold divider rule
    ctx.strokeStyle = "rgba(214, 177, 98, 0.65)";
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(-220 * s, 30 * s);
    ctx.lineTo(220 * s, 30 * s);
    ctx.stroke();

    ctx.font = `700 ${Math.round(34 * s)}px ${SERIF}`;
    ctx.fillStyle = "#f2e8cf";
    ctx.fillText(stat.label, 0, 78 * s);

    ctx.font = `500 ${Math.round(20 * s)}px ${SANS}`;
    ctx.fillStyle = "#5cc8c2";
    ctx.fillText(stat.note, 0, 114 * s);
    ctx.restore();
  };
}

export function drawFinaleLockup(ctx, w, h, tSec) {
  const s = w / 1920;
  const local = Math.max(0, tSec - 28.0);
  const bgAlpha = Math.min(0.95, easeOutCubic(local / 0.55) * 0.95);

  ctx.save();
  ctx.fillStyle = `rgba(6, 15, 20, ${bgAlpha.toFixed(3)})`;
  ctx.fillRect(0, 0, w, h);

  if (tSec >= 28.5) {
    const age = tSec - 28.5;
    const stampU = Math.min(1, age / 0.24);
    const stampScale = 1.95 - 0.95 * easeOutCubic(stampU);
    const fadeTail = tSec > 31.15 ? Math.max(0, 1 - (tSec - 31.15) / 0.85) : 1;

    ctx.save();
    ctx.globalAlpha = fadeTail;

    // 2x2 Carved Cinnabar Imperial Seal ("青绿九州")
    const cx = w * 0.5, cy = h * 0.38;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(stampScale, stampScale);
    const sz = 112 * s;
    const sg = ctx.createLinearGradient(-sz / 2, -sz / 2, sz / 2, sz / 2);
    sg.addColorStop(0, "#d64836");
    sg.addColorStop(1, "#942217");
    ctx.fillStyle = sg;
    ctx.shadowColor = "rgba(214, 72, 54, 0.45)";
    ctx.shadowBlur = 28 * s;
    ctx.beginPath();
    ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 10 * s);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(250, 224, 150, 0.72)";
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 10 * s);
    ctx.stroke();

    ctx.strokeStyle = "rgba(68, 14, 10, 0.55)";
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(-sz / 2 + 6 * s, -sz / 2 + 6 * s, sz - 12 * s, sz - 12 * s);

    ctx.fillStyle = "#fcf0d4";
    ctx.font = `700 ${Math.round(36 * s)}px ${SERIF}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("青", -24 * s, -22 * s);
    ctx.fillText("绿", 24 * s, -22 * s);
    ctx.fillText("九", -24 * s, 24 * s);
    ctx.fillText("州", 24 * s, 24 * s);
    ctx.restore();

    // Title Lockup rising smoothly after stamp
    if (age > 0.25) {
      const tu = easeOutCubic(Math.min(1, (age - 0.25) / 0.65));
      ctx.globalAlpha = fadeTail * tu;
      ctx.textAlign = "center";

      const titleGrad = ctx.createLinearGradient(0, cy + 95 * s, 0, cy + 175 * s);
      titleGrad.addColorStop(0, "#fff8e2");
      titleGrad.addColorStop(1, "#d9b056");
      ctx.font = `700 ${Math.round(78 * s)}px ${SERIF}`;
      ctx.fillStyle = titleGrad;
      ctx.fillText("青 绿 九 州", cx, cy + 158 * s + (1 - tu) * 18 * s);

      ctx.font = `600 ${Math.round(20 * s)}px ${MONO}`;
      ctx.fillStyle = "#5cc8c2";
      ctx.fillText("CNCIV  ·  CHINA  CIVILIZATION  INTERACTIVE  ATLAS", cx, cy + 206 * s);

      ctx.font = `500 ${Math.round(24 * s)}px ${SANS}`;
      ctx.fillStyle = "#dfd5bc";
      ctx.fillText("34 省区  ·  370 地市  ·  2,875 区县  ·  18 专题滤镜  ·  零依赖开源可复现", cx, cy + 258 * s);
    }
    ctx.restore();
  }

  // Final fade to pure obsidian blackout at 31.3..32.0
  if (tSec > 31.3) {
    const ba = Math.min(1, (tSec - 31.3) / 0.7);
    ctx.fillStyle = `rgba(4, 10, 14, ${ba.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
