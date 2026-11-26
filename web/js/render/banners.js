// Civ VI-style angled chevron-shield city banners, specialty bronze coins, smart context dimming & click hit-boxes.
import { compact, money } from "../format.js";
import { fade } from "./art/lod.js";

const BANNER_CACHE = new Map();
const MAX_BANNER_CACHE = 520;

function formatYieldShort(val, isMoneyLike) {
  if (val == null || !Number.isFinite(val)) return "–";
  if (isMoneyLike) {
    if (val >= 1e12) return `${(val / 1e12).toFixed(1)}万亿`;
    if (val >= 1e8) return `${(val / 1e8).toFixed(0)}亿`;
    return `${(val / 1e4).toFixed(0)}万`;
  }
  return compact(val);
}

function shieldColors(g5) {
  if (g5 == null || !Number.isFinite(g5)) return { top: "#6b6352", bot: "#423c31", arr: "#e8dcb8", mode: 0 };
  if (g5 >= 8) return { top: "#2fbb76", bot: "#146e42", arr: "#d4ffe8", mode: 2 };
  if (g5 >= 2) return { top: "#3889e3", bot: "#194a99", arr: "#d6ebff", mode: 1 };
  if (g5 >= -1) return { top: "#dca43a", bot: "#8c6014", arr: "#fff3c8", mode: 0 };
  return { top: "#7d547c", bot: "#462947", arr: "#f2c9eb", mode: -1 };
}

function specialtyKind(c) {
  if (c.adcode === "110000" || c.adcode === "310000" || c.is_municipality) return "palace";
  if ((c.universities || 0) >= 25 || c.adcode === "440300") return "tech";
  if ((c.ports_mt || 0) >= 80) return "port";
  if (c.gdp_100m > 0 && c.p2_100m / c.gdp_100m >= 0.42) return "industry";
  if ((c.unesco || 0) >= 1 || (c.scenic_5a || 0) >= 4) return "culture";
  return c.is_capital ? "palace" : "finance";
}

function drawChevronGlyph(ctx, x, y, mode, col) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (mode === 2) {
    for (const dy of [-2.2, 1.4]) {
      ctx.beginPath();
      ctx.moveTo(x - 3, y + dy + 2);
      ctx.lineTo(x, y + dy - 1);
      ctx.lineTo(x + 3, y + dy + 2);
      ctx.stroke();
    }
  } else if (mode === 1) {
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 1.5);
    ctx.lineTo(x, y - 1.5);
    ctx.lineTo(x + 3, y + 1.5);
    ctx.stroke();
  } else if (mode === -1) {
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 1.5);
    ctx.lineTo(x, y + 1.5);
    ctx.lineTo(x + 3, y - 1.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y - 2.6);
    ctx.lineTo(x + 2.6, y);
    ctx.lineTo(x, y + 2.6);
    ctx.lineTo(x - 2.6, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCoinEmblem(ctx, cx, cy, kind, color = "#f4db98") {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kind === "palace") {
    ctx.beginPath();
    ctx.moveTo(cx - 4.2, cy - 1.2);
    ctx.lineTo(cx, cy - 4.4);
    ctx.lineTo(cx + 4.2, cy - 1.2);
    ctx.closePath();
    ctx.stroke();
    for (const dx of [-2.4, 0, 2.4]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - 1.0);
      ctx.lineTo(cx + dx, cy + 3.2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 4.4, cy + 3.4);
    ctx.lineTo(cx + 4.4, cy + 3.4);
    ctx.stroke();
  } else if (kind === "tech") {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 4.4, 1.9, 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 4.4, 1.9, -0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "port") {
    ctx.beginPath();
    ctx.arc(cx, cy - 2.6, 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 1.4);
    ctx.lineTo(cx, cy + 3.6);
    ctx.moveTo(cx - 2.6, cy + 0.4);
    ctx.lineTo(cx + 2.6, cy + 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 0.6, 3.3, 0.25, Math.PI - 0.25);
    ctx.stroke();
  } else if (kind === "industry") {
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
    ctx.stroke();
    for (let a = 0; a < 6; a++) {
      const th = (a / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(th) * 2.6, cy + Math.sin(th) * 2.6);
      ctx.lineTo(cx + Math.cos(th) * 4.2, cy + Math.sin(th) * 4.2);
      ctx.stroke();
    }
  } else if (kind === "culture") {
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.quadraticCurveTo(cx, cy - 2, cx, cy - 4.4);
    ctx.quadraticCurveTo(cx, cy - 2, cx + 4, cy);
    ctx.stroke();
    ctx.fillRect(cx - 2.5, cy + 0.4, 5, 3);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(cx - 1.3, cy - 1.3, 2.6, 2.6);
  }
  ctx.restore();
}

function getChevronBanner(c, mode, isSelected, isHovered, dpr) {
  // mode: 'pano' | 'compact' | 'rich' | 'full'
  const key = `${c.adcode}:${mode}:${isSelected ? 1 : 0}:${isHovered ? 1 : 0}:${dpr.toFixed(1)}`;
  const hit = BANNER_CACHE.get(key);
  if (hit) {
    BANNER_CACHE.delete(key);
    BANNER_CACHE.set(key, hit);
    return hit;
  }

  const mc = getChevronBanner._mc || (getChevronBanner._mc = document.createElement("canvas"));
  const mctx = mc.getContext("2d");

  const popTxt = c.pop >= 1e4 ? `${Math.round(c.pop / 1e4)}万` : compact(c.pop);
  const sh = shieldColors(c.pop_growth_5y);
  const showGdp = mode !== "pano" || c.adcode === "110000" || c.adcode === "310000" || c.adcode === "440300" || c.adcode === "710000" || isSelected;
  const gdpTxt = showGdp ? money(c.gdp_100m * 1e8, c.gdp_estimated) : "";

  const fsPop = mode === "pano" ? 9.5 : 10.2;
  const fsName = mode === "pano" ? 11.2 : 12.0;
  const mainH = mode === "pano" ? 19.5 : 22.5;
  const chevronTip = mode === "pano" ? 5 : 6.5;

  mctx.font = `700 ${fsPop}px "PingFang SC","Microsoft YaHei",sans-serif`;
  const popW = Math.ceil(mctx.measureText(popTxt).width);
  const capW = popW + 17;

  mctx.font = `700 ${fsName}px "Songti SC","Noto Serif SC",serif`;
  const nameW = Math.ceil(mctx.measureText(c.short).width);

  let gdpW = 0;
  if (gdpTxt && mode !== "pano") {
    mctx.font = `600 10px "PingFang SC","Microsoft YaHei",sans-serif`;
    gdpW = Math.ceil(mctx.measureText(gdpTxt).width + 6);
  } else if (gdpTxt && mode === "pano") {
    mctx.font = `500 9.2px "PingFang SC","Microsoft YaHei",sans-serif`;
    gdpW = Math.ceil(mctx.measureText(gdpTxt).width + 5);
  }

  const coinR = mode === "pano" ? 7.5 : 9.0;
  const coinReserve = coinR * 2 + 5;
  let mainW = Math.max(82, capW + chevronTip + 7 + nameW + gdpW + coinReserve + 4);

  let badgeTxt = "";
  if ((mode === "rich" || mode === "full" || isSelected) && c.badge) {
    badgeTxt = c.badge;
    mctx.font = `600 9.2px "Songti SC","Noto Serif SC",serif`;
    mainW = Math.max(mainW, Math.ceil(mctx.measureText(badgeTxt).width + 20));
  }

  let yieldItems = null;
  let yieldW = 0;
  if ((mode === "full" || isSelected || isHovered) && c.yields) {
    const y = c.yields;
    yieldItems = [
      { col: "#8ac95c", t: `粮${formatYieldShort(y.food, true)}` },
      { col: "#e0944c", t: `产${formatYieldShort(y.production, true)}` },
      { col: "#f0c954", t: `财${formatYieldShort(y.gold, true)}` },
      { col: "#5fd2cc", t: `科${formatYieldShort(y.science, false)}` },
      { col: "#c494e8", t: `文${formatYieldShort(y.culture, false)}` },
    ];
    mctx.font = `600 9px "PingFang SC","Microsoft YaHei",sans-serif`;
    let sum = 0;
    for (let j = 0; j < yieldItems.length; j++) {
      const it = yieldItems[j];
      const wItem = 7 + mctx.measureText(it.t).width;
      it.w = wItem;
      sum += wItem + (j > 0 ? 5 : 0);
    }
    yieldW = Math.ceil(sum);
    mainW = Math.max(mainW, yieldW + 18);
  }

  const topH = badgeTxt ? 13 : 0;
  const botH = yieldItems ? 16 : 0;
  const pad = 4;
  const w = mainW + pad * 2;
  const h = topH + mainH + botH + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const bx = pad;
  const by = pad + topH;

  // 1. Optional Top Role Tab
  if (badgeTxt) {
    const bw = Math.min(mainW - 18, mctx.measureText(badgeTxt).width + 14);
    const tx = bx + (mainW - bw) / 2;
    ctx.fillStyle = isSelected ? "rgba(138, 34, 24, 0.96)" : "rgba(22, 38, 43, 0.94)";
    ctx.beginPath();
    ctx.roundRect(tx, pad + 0.5, bw, topH + 2, [4, 4, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = isSelected ? "#fce39a" : "rgba(214, 177, 98, 0.62)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#f2dca0";
    ctx.font = `600 9.2px "Songti SC","Noto Serif SC",serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeTxt, bx + mainW / 2, pad + topH * 0.54);
  }

  // 2. Main Dark Bevelled Plate
  ctx.save();
  ctx.shadowColor = "rgba(4, 9, 13, 0.72)";
  ctx.shadowBlur = isSelected || isHovered ? 8 : 5;
  ctx.shadowOffsetY = 2;
  const plateGrad = ctx.createLinearGradient(bx, by, bx, by + mainH);
  if (isSelected) {
    plateGrad.addColorStop(0, "#7c261c");
    plateGrad.addColorStop(1, "#3f120d");
  } else if (c.adcode === "110000") {
    plateGrad.addColorStop(0, "#3a291b");
    plateGrad.addColorStop(1, "#1b130d");
  } else {
    plateGrad.addColorStop(0, "#1d2e35");
    plateGrad.addColorStop(1, "#0d161b");
  }
  ctx.fillStyle = plateGrad;
  ctx.beginPath();
  ctx.roundRect(bx, by, mainW, mainH, mainH / 2);
  ctx.fill();
  ctx.restore();

  // Outer Metallic Bevel Ring
  const rimGrad = ctx.createLinearGradient(bx, by, bx, by + mainH);
  if (isSelected || isHovered) {
    rimGrad.addColorStop(0, "#fff2c2");
    rimGrad.addColorStop(0.5, "#dfb558");
    rimGrad.addColorStop(1, "#856222");
  } else {
    rimGrad.addColorStop(0, "#f2cf7e");
    rimGrad.addColorStop(0.55, "#ab853e");
    rimGrad.addColorStop(1, "#574018");
  }
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = isSelected ? 1.65 : 1.25;
  ctx.beginPath();
  ctx.roundRect(bx, by, mainW, mainH, mainH / 2);
  ctx.stroke();

  // 3. Left Angled Chevron Population Shield
  ctx.save();
  const sy0 = by + 1.2;
  const sy1 = by + mainH - 1.2;
  const smy = (sy0 + sy1) / 2;
  const sxL = bx + 1.2;
  const sxR = bx + capW;
  const tipX = sxR + chevronTip;
  const rCap = (sy1 - sy0) / 2;
  ctx.beginPath();
  ctx.moveTo(sxL + rCap, sy0);
  ctx.lineTo(sxR, sy0);
  ctx.lineTo(tipX, smy);
  ctx.lineTo(sxR, sy1);
  ctx.lineTo(sxL + rCap, sy1);
  ctx.arc(sxL + rCap, smy, rCap, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();

  const sg = ctx.createLinearGradient(sxL, sy0, sxL, sy1);
  sg.addColorStop(0, sh.top);
  sg.addColorStop(1, sh.bot);
  ctx.fillStyle = sg;
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 240, 195, 0.58)";
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.font = `700 ${fsPop}px "PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(popTxt, bx + 7.5, smy + 0.5);
  drawChevronGlyph(ctx, bx + 7.5 + popW + 5.5, smy + 0.3, sh.mode, sh.arr);
  ctx.restore();

  // 4. Center City Name & Compact GDP
  const nameX = tipX + 7;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 ${fsName}px "Songti SC","Noto Serif SC",serif`;
  ctx.fillStyle = "#fbf2dc";
  ctx.fillText(c.short, nameX, by + mainH / 2 + 0.5);

  if (gdpTxt) {
    ctx.font = mode === "pano" ? `500 9.2px "PingFang SC","Microsoft YaHei",sans-serif` : `600 10px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.fillStyle = c.gdp_estimated ? "#e3c37a" : "#8ce0d2";
    ctx.fillText(gdpTxt, nameX + nameW + 5, by + mainH / 2 + 0.5);
  }

  // 5. Right Specialty Bronze Medallion Coin
  const coinCx = bx + mainW - coinR - 2.2;
  const coinCy = by + mainH / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(coinCx, coinCy, coinR, 0, Math.PI * 2);
  const cg = ctx.createRadialGradient(coinCx - 2, coinCy - 2, 1, coinCx, coinCy, coinR);
  cg.addColorStop(0, "#243d46");
  cg.addColorStop(1, "#0d171c");
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = c.adcode === "110000" ? "#ffda74" : "#d9b45d";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  drawCoinEmblem(ctx, coinCx, coinCy, specialtyKind(c), c.adcode === "110000" ? "#ffe38e" : "#eed18b");
  ctx.restore();

  // 6. Optional Expanded 5-Yield Sub-Bar (On hover, selection, or deep close-up)
  if (yieldItems) {
    const sy = by + mainH;
    const sw = mainW - 14;
    const sx = bx + 7;
    ctx.fillStyle = "rgba(10, 20, 25, 0.94)";
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, botH, [0, 0, 5, 5]);
    ctx.fill();
    ctx.strokeStyle = "rgba(214, 177, 98, 0.48)";
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.font = `600 9px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    let cx = bx + Math.max(10, (mainW - yieldW) / 2);
    for (const it of yieldItems) {
      ctx.fillStyle = it.col;
      ctx.beginPath();
      ctx.arc(cx + 2.5, sy + botH / 2 + 0.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8e0cc";
      ctx.fillText(it.t, cx + 6.5, sy + botH / 2 + 0.5);
      cx += it.w + 5;
    }
  }

  const entry = {
    canvas,
    w,
    h,
    anchorY: pad + topH + mainH * 0.5,
  };
  BANNER_CACHE.set(key, entry);
  if (BANNER_CACHE.size > MAX_BANNER_CACHE) BANNER_CACHE.delete(BANNER_CACHE.keys().next().value);
  return entry;
}

export function drawProvinceLabels(ctx, view, data, provLabels, rPx, inLens = false) {
  const alpha = fade(rPx, 2.4, 4.2) * (1 - fade(rPx, 11.5, 22));
  if (alpha <= 0.02 || !provLabels?.length) return;
  const { x0, y0, x1, y1 } = view;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < provLabels.length; i++) {
    const lb = provLabels[i];
    if (!lb) continue;
    const p = data.provinces[i];
    if (p.area_km2 < 25000) continue;
    if (lb.x < x0 - 160 || lb.x > x1 + 160 || lb.y < y0 - 120 || lb.y > y1 + 120) continue;

    const scrTarget = Math.max(12, Math.min(20, (p.area_km2 > 450000 ? 18 : p.area_km2 > 140000 ? 15 : 13)));
    const worldFs = scrTarget / Math.max(0.14, rPx / 25);
    const spaced = lb.name.length <= 3 ? lb.name.split("").join(" ") : lb.name;

    ctx.save();
    ctx.translate(lb.x, lb.y);
    ctx.rotate(lb.angle);
    ctx.font = `700 ${worldFs}px "Songti SC","Noto Serif SC",serif`;
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(10, 20, 24, ${(alpha * (inLens ? 0.55 : 0.72)).toFixed(3)})`;
    ctx.lineWidth = worldFs * 0.24;
    ctx.strokeText(spaced, 0, 0);
    ctx.fillStyle = `rgba(244, 226, 178, ${(alpha * (inLens ? 0.62 : 0.84)).toFixed(3)})`;
    ctx.fillText(spaced, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export function drawCityBanners(ctx, cam, grid, data, state, dpr = 1, matchedCells = null) {
  const scale = cam.scale;
  const rPx = grid.R * scale;
  const placed = [];
  const hitBoxes = [];

  const overlaps = (x, y, w, h, padX = 7, padY = 5) => {
    for (let i = 0; i < placed.length; i++) {
      const b = placed[i];
      if (Math.abs(x - b.x) * 2 < w + b.w + padX && Math.abs(y - b.y) * 2 < h + b.h + padY) return true;
    }
    return false;
  };

  const lensOpen = typeof document !== "undefined" && document.body?.classList?.contains("lens-open");
  const inspOpen = typeof document !== "undefined" && document.body?.classList?.contains("inspector-open");
  const hasFloatCard = !lensOpen && state.lensId && state.lensId !== "terrain";
  const hitsHud = (x, topY, w, h) => {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = topY + h;
    if (topY < 56 || y1 > cam.h - 54) return true;
    if (lensOpen && x0 < 268) return true;
    if (!lensOpen && x0 < 560 && topY < 100) return true;
    if (inspOpen && x1 > cam.w - 360) return true;
    if (x0 < (lensOpen ? 464 : 210) && y1 > cam.h - 210) return true;
    if (hasFloatCard && x1 > (inspOpen ? cam.w - 664 : cam.w - 308) && y1 > cam.h - 245) return true;
    if (x1 > (inspOpen ? cam.w - 524 : cam.w - 172) && y1 > cam.h - 235) return true;
    return false;
  };

  // Prioritize cities inside focused province or matched brush cluster so they stay sharp & visible
  const selProvAd = state.selected?.kind === "province" ? state.selected.id : null;
  let orderedCities = data.cities;
  if (selProvAd || matchedCells) {
    const hi = [], lo = [];
    for (let i = 0; i < data.cities.length; i++) {
      const c = data.cities[i];
      const boost = (selProvAd && c.prov_adcode === selProvAd) || (matchedCells && matchedCells.has(c.cell));
      if (boost) hi.push(c);
      else lo.push(c);
    }
    orderedCities = hi.concat(lo);
  }

  ctx.save();
  for (let i = 0; i < orderedCities.length; i++) {
    const c = orderedCities[i];
    if (c.tier === 3 && !c.is_capital && rPx < 13) continue;
    if (c.tier === 2 && !c.is_capital && rPx < 5.6) continue;

    const wx = grid.cx(c.cell);
    const wy = grid.cy(c.cell);
    const [sx, sy] = cam.toScreen(wx, wy);
    if (sx < -170 || sx > cam.w + 170 || sy < -85 || sy > cam.h + 85) continue;

    const isSelected = state.selected?.kind === "city" && state.selected?.id === c.adcode;
    const isHovered = state.hoverCityAdcode === c.adcode;
    const mode = isSelected || isHovered || rPx >= 40 ? "full"
      : rPx >= 19 ? "rich"
      : rPx >= 7.2 ? "compact"
      : "pano";

    const sp = getChevronBanner(c, mode, isSelected, isHovered, dpr);
    const yOff = mode === "pano" ? Math.max(9, rPx * 1.4) : Math.max(12, Math.min(34, rPx * 0.56));
    const centerY = sy + yOff;
    const drawTopY = centerY - sp.anchorY;
    if (centerY < 70 || centerY > cam.h - 52) continue;

    if (!isSelected && !isHovered && c.adcode !== "110000" && (hitsHud(sx, drawTopY, sp.w, sp.h) || overlaps(sx, centerY, sp.w, sp.h, mode === "pano" ? 6 : 8, mode === "pano" ? 4 : 6))) continue;
    placed.push({ x: sx, y: centerY, w: sp.w, h: sp.h });

    let bannerAlpha = 1.0;
    if (matchedCells) {
      bannerAlpha = matchedCells.has(c.cell) || isSelected || isHovered ? 1.0 : 0.34;
    } else if (selProvAd && !isHovered) {
      bannerAlpha = c.prov_adcode === selProvAd ? 1.0 : 0.46;
    }

    ctx.save();
    ctx.globalAlpha = bannerAlpha;
    ctx.drawImage(sp.canvas, sx - sp.w / 2, drawTopY, sp.w, sp.h);
    ctx.restore();

    hitBoxes.push({
      adcode: c.adcode,
      cell: c.cell,
      x0: sx - sp.w / 2,
      y0: drawTopY,
      x1: sx + sp.w / 2,
      y1: drawTopY + sp.h,
    });
  }

  // Micro County Tags at near/close zoom
  if (rPx >= 30) {
    const view = cam.view();
    const R = grid.R;
    const { r0, r1, c0, c1 } = grid.range(view.x0 - R, view.y0 - R, view.x1 + R, view.y1 + R);
    const countyArr = data.world.county;
    const seen = new Set();
    const candidates = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * grid.cols + c;
        const ci = countyArr[idx];
        if (ci < 0 || seen.has(ci)) continue;
        seen.add(ci);
        const co = data.counties[ci];
        if (co) candidates.push(co);
      }
    }
    candidates.sort((a, b) => (b.gdp_100m || 0) - (a.gdp_100m || 0));

    ctx.font = `600 10.5px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let drawn = 0;
    for (let i = 0; i < candidates.length && drawn < 28; i++) {
      const co = candidates[i];
      const [sx, sy] = cam.toScreen(grid.cx(co.cell), grid.cy(co.cell));
      if (sx < 10 || sx > cam.w - 10 || sy < 56 || sy > cam.h - 20) continue;
      const isSelCo = state.selected?.kind === "county" && state.selected?.id === co.adcode;
      const tw = Math.ceil(ctx.measureText(co.name).width + 14);
      const th = 17;
      if (!isSelCo && (hitsHud(sx, sy + 6 - th / 2, tw, th) || overlaps(sx, sy + 6, tw, th, 12, 8))) continue;
      placed.push({ x: sx, y: sy + 6, w: tw, h: th });

      ctx.fillStyle = isSelCo ? "rgba(176, 48, 36, 0.92)" : "rgba(13, 25, 30, 0.80)";
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, sy + 6 - th / 2, tw, th, 3.5);
      ctx.fill();
      ctx.strokeStyle = isSelCo ? "#fae08e" : "rgba(214, 177, 98, 0.35)";
      ctx.lineWidth = isSelCo ? 1.2 : 0.8;
      ctx.stroke();
      ctx.fillStyle = isSelCo ? "#fff5da" : "#d8d0ba";
      ctx.fillText(co.name, sx, sy + 6.5);
      drawn++;
    }
  }
  ctx.restore();
  return hitBoxes;
}
