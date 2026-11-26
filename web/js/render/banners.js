// Civ VI-style bevelled bronze/gold two-tier city banners, rotated spaced province watermarks & close-zoom county tags.
import { compact, money } from "../format.js";
import { fade } from "./art/lod.js";

const BANNER_CACHE = new Map();
const MAX_BANNER_CACHE = 450;

function formatYieldShort(val, isMoneyLike) {
  if (val == null || !Number.isFinite(val)) return "—";
  if (isMoneyLike) {
    if (val >= 1e12) return `${(val / 1e12).toFixed(1)}万亿`;
    if (val >= 1e8) return `${(val / 1e8).toFixed(0)}亿`;
    return `${(val / 1e4).toFixed(0)}万`;
  }
  return compact(val);
}

function growthMeta(g5) {
  if (g5 == null || !Number.isFinite(g5)) return { sym: "◆", col: "#dec684" };
  if (g5 >= 10) return { sym: "▲▲", col: "#66e29c" };
  if (g5 >= 2) return { sym: "▲", col: "#9ce4b2" };
  if (g5 <= -2) return { sym: "▼", col: "#eb7c6c" };
  return { sym: "◆", col: "#dfd2aa" };
}

function getPanoramicPill(c, isSelected, dpr) {
  const key = `pano:${c.adcode}:${isSelected ? 1 : 0}:${dpr.toFixed(1)}`;
  const hit = BANNER_CACHE.get(key);
  if (hit) {
    BANNER_CACHE.delete(key);
    BANNER_CACHE.set(key, hit);
    return hit;
  }
  const mc = getBannerSprite._mc || (getBannerSprite._mc = document.createElement("canvas"));
  const mctx = mc.getContext("2d");
  const isImperial = c.adcode === "110000";
  const showShortGdp = isImperial || isSelected || c.adcode === "310000" || c.adcode === "440300" || c.adcode === "440100" || c.adcode === "710000";
  const gdpTxt = showShortGdp ? money(c.gdp_100m * 1e8, c.gdp_estimated) : "";

  mctx.font = `${isImperial ? 700 : 600} 11px "Songti SC","Noto Serif SC",serif`;
  const nameW = Math.ceil(mctx.measureText(c.short).width);
  let gdpW = 0;
  if (gdpTxt) {
    mctx.font = `500 9.8px "PingFang SC","Microsoft YaHei",sans-serif`;
    gdpW = Math.ceil(mctx.measureText(gdpTxt).width + 5);
  }
  const sealOff = isImperial || c.is_capital ? 9 : 0;
  const w = Math.max(44, nameW + gdpW + sealOff + 14);
  const h = 19;
  const pad = 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((w + pad * 2) * dpr);
  canvas.height = Math.ceil((h + pad * 2) * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  ctx.fillStyle = isSelected ? "rgba(154, 38, 28, 0.90)" : isImperial ? "rgba(38, 24, 16, 0.88)" : "rgba(11, 21, 26, 0.78)";
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, 3.5);
  ctx.fill();
  ctx.strokeStyle = isSelected ? "#f7df99" : isImperial ? "#ecc35a" : "rgba(214, 177, 98, 0.42)";
  ctx.lineWidth = isImperial || isSelected ? 1.1 : 0.8;
  ctx.stroke();

  let tx = pad + 7;
  if (isImperial) {
    ctx.fillStyle = "#f2c84e";
    ctx.beginPath(); ctx.arc(tx + 2.5, pad + h / 2, 3, 0, Math.PI * 2); ctx.fill();
    tx += 9;
  } else if (c.is_capital) {
    ctx.fillStyle = "#c94230";
    ctx.fillRect(tx, pad + 5, 3, 9);
    tx += 7;
  }
  ctx.font = `${isImperial ? 700 : 600} 11px "Songti SC","Noto Serif SC",serif`;
  ctx.fillStyle = "#faf0d4";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(c.short, tx, pad + h / 2 + 0.5);

  if (gdpTxt) {
    ctx.font = `500 9.8px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.fillStyle = c.gdp_estimated ? "#dfbe78" : "#87d6ca";
    ctx.fillText(gdpTxt, tx + nameW + 5, pad + h / 2 + 0.5);
  }

  const entry = { canvas, w: w + pad * 2, h: h + pad * 2, anchorY: (h + pad * 2) / 2 };
  BANNER_CACHE.set(key, entry);
  if (BANNER_CACHE.size > MAX_BANNER_CACHE) BANNER_CACHE.delete(BANNER_CACHE.keys().next().value);
  return entry;
}

function getBannerSprite(c, tierMode, isSelected, dpr) {
  const key = `${c.adcode}:${tierMode}:${isSelected ? 1 : 0}:${dpr.toFixed(1)}`;
  const hit = BANNER_CACHE.get(key);
  if (hit) {
    BANNER_CACHE.delete(key);
    BANNER_CACHE.set(key, hit);
    return hit;
  }

  const measureCanvas = getBannerSprite._mc || (getBannerSprite._mc = document.createElement("canvas"));
  const mctx = measureCanvas.getContext("2d");

  const popTxt = c.pop >= 1e4 ? `${Math.round(c.pop / 1e4)}万` : compact(c.pop);
  const gr = growthMeta(c.pop_growth_5y);
  const gdpTxt = tierMode >= 1 || isSelected || c.adcode === "110000" || c.tier === 1
    ? money(c.gdp_100m * 1e8, c.gdp_estimated)
    : "";

  mctx.font = `700 10px "PingFang SC","Microsoft YaHei",sans-serif`;
  const capW = Math.ceil(mctx.measureText(`${popTxt}${gr.sym}`).width + 13);

  mctx.font = `700 11.5px "Songti SC","Noto Serif SC",serif`;
  const nameW = Math.ceil(mctx.measureText(c.short).width);

  let gdpW = 0;
  if (gdpTxt) {
    mctx.font = `600 10.5px "PingFang SC","Microsoft YaHei",sans-serif`;
    gdpW = Math.ceil(mctx.measureText(gdpTxt).width + 7);
  }

  const starOff = c.adcode === "110000" ? 13 : c.is_capital ? 9 : 0;
  let mainW = Math.max(76, capW + starOff + nameW + gdpW + 14);
  let badgeTxt = "";
  if (tierMode >= 1 && c.badge) {
    badgeTxt = c.badge;
    mctx.font = `600 9.5px "Songti SC","Noto Serif SC",serif`;
    mainW = Math.max(mainW, Math.ceil(mctx.measureText(badgeTxt).width + 18));
  }

  let yieldItems = null;
  let yieldW = 0;
  if (tierMode >= 2 && c.yields) {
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

  const topH = badgeTxt ? 14 : 0;
  const mainH = 22;
  const botH = yieldItems ? 16 : 0;
  const pad = 3;
  const w = mainW + pad * 2;
  const h = topH + mainH + botH + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const bx = pad;
  const by = pad + topH;

  // 1. Top title crest tab (城市定位头衔签)
  if (badgeTxt) {
    const bw = Math.min(mainW - 10, mctx.measureText(badgeTxt).width + 16);
    const tx = bx + (mainW - bw) / 2;
    ctx.fillStyle = isSelected ? "rgba(138, 34, 24, 0.96)" : "rgba(24, 42, 46, 0.95)";
    ctx.beginPath();
    ctx.roundRect(tx, pad + 1, bw, topH + 2, [4, 4, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = isSelected ? "#fce39a" : "rgba(214, 177, 98, 0.65)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#f2dca0";
    ctx.font = `600 9.5px "Songti SC","Noto Serif SC",serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeTxt, bx + mainW / 2, pad + topH * 0.55);
  }

  // 2. Main Bevelled Bronze/Obsidian Plate
  ctx.save();
  ctx.shadowColor = "rgba(4, 10, 14, 0.62)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  const g = ctx.createLinearGradient(bx, by, bx, by + mainH);
  if (isSelected) {
    g.addColorStop(0, "#aa3224");
    g.addColorStop(1, "#6c1c14");
  } else if (c.adcode === "110000") {
    g.addColorStop(0, "#38281c");
    g.addColorStop(1, "#1d1510");
  } else {
    g.addColorStop(0, "#1c333a");
    g.addColorStop(1, "#0f1d22");
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(bx, by, mainW, mainH, 4.5);
  ctx.fill();
  ctx.restore();

  // Inner metallic border + top bevel sheen
  ctx.strokeStyle = isSelected ? "#fae39c" : c.adcode === "110000" ? "#f0c858" : c.tier === 1 || c.is_capital ? "#d6b162" : "rgba(214, 177, 98, 0.55)";
  ctx.lineWidth = isSelected ? 1.5 : 1.1;
  ctx.beginPath();
  ctx.roundRect(bx, by, mainW, mainH, 4.5);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 244, 210, 0.22)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(bx + 4, by + 1.5);
  ctx.lineTo(bx + mainW - 4, by + 1.5);
  ctx.stroke();

  // 3. Left Population & Growth Cap
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx + 1.5, by + 1.5, capW, mainH - 3, [3.5, 1.5, 1.5, 3.5]);
  const capGrad = ctx.createLinearGradient(bx, by, bx, by + mainH);
  if (c.adcode === "110000" || isSelected) {
    capGrad.addColorStop(0, "#c84632");
    capGrad.addColorStop(1, "#84261a");
  } else if (c.tier === 1) {
    capGrad.addColorStop(0, "#2f7882");
    capGrad.addColorStop(1, "#1b4b54");
  } else {
    capGrad.addColorStop(0, "#2b5c58");
    capGrad.addColorStop(1, "#193a38");
  }
  ctx.fillStyle = capGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 212, 134, 0.45)";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 10px "PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = "#fcf2d8";
  const pw = ctx.measureText(popTxt).width;
  ctx.fillText(popTxt, bx + 6, by + mainH / 2 + 0.5);
  ctx.font = `700 8.5px sans-serif`;
  ctx.fillStyle = gr.col;
  ctx.fillText(gr.sym, bx + 6 + pw + 2, by + mainH / 2 + 0.5);
  ctx.restore();

  // 4. Capital emblem, City serif name & GDP readout
  let tx = bx + capW + 7;
  if (c.adcode === "110000") {
    ctx.fillStyle = "#f4cb54";
    ctx.beginPath();
    ctx.arc(tx + 4, by + mainH / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    tx += 12;
  } else if (c.is_capital) {
    ctx.fillStyle = "#c93f2e";
    ctx.fillRect(tx, by + 6, 4.5, 10);
    tx += 9;
  }

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 11.5px "Songti SC","Noto Serif SC",serif`;
  ctx.fillStyle = "#faf0d4";
  ctx.fillText(c.short, tx, by + mainH / 2 + 0.5);

  if (gdpTxt) {
    ctx.font = `600 10.5px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.fillStyle = c.gdp_estimated ? "#dfbe78" : "#87d6ca";
    ctx.fillText(gdpTxt, tx + nameW + 6, by + mainH / 2 + 0.5);
  }

  // 5. Expanded Second-Tier 5-Yield Strip (zoomed in or selected)
  if (yieldItems) {
    const sy = by + mainH - 1;
    const sw = mainW - 6;
    const sx = bx + 3;
    ctx.fillStyle = "rgba(11, 22, 26, 0.94)";
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, botH + 1, [0, 0, 4, 4]);
    ctx.fill();
    ctx.strokeStyle = "rgba(214, 177, 98, 0.45)";
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.font = `600 9px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    let cx = bx + Math.max(8, (mainW - yieldW) / 2);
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
  if (BANNER_CACHE.size > MAX_BANNER_CACHE) {
    BANNER_CACHE.delete(BANNER_CACHE.keys().next().value);
  }
  return entry;
}

/**
 * Draw spaced, slightly tilted Song-serif province watermarks directly in world coordinates
 * inside staticCanvas so they move tightly with the parchment map and fade cleanly past rPx=11..22.
 */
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
    // Skip tiny municipalities (handled directly by city plates) until close
    if (p.area_km2 < 25000) continue;
    if (lb.x < x0 - 160 || lb.x > x1 + 160 || lb.y < y0 - 120 || lb.y > y1 + 120) continue;

    // World-space font size scaled so screen size stays legible (~12..19px) yet feels cartographically integrated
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

/**
 * Draw razor-sharp screen-space Civ VI two-tier city banners + deep-zoom county tags.
 */
export function drawCityBanners(ctx, cam, grid, data, state, dpr = 1) {
  const scale = cam.scale;
  const rPx = grid.R * scale;
  const placed = [];

  const overlaps = (x, y, w, h, padX = 8, padY = 5) => {
    for (let i = 0; i < placed.length; i++) {
      const b = placed[i];
      if (Math.abs(x - b.x) * 2 < w + b.w + padX && Math.abs(y - b.y) * 2 < h + b.h + padY) return true;
    }
    return false;
  };

  const lensOpen = typeof document !== "undefined" && document.body?.classList?.contains("lens-open");
  const inspOpen = typeof document !== "undefined" && document.body?.classList?.contains("inspector-open");
  const hitsHud = (x, topY, w, h) => {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = topY + h;
    if (topY < 56 || y1 > cam.h - 54) return true;
    if (lensOpen && x0 < 268) return true;
    if (!lensOpen && x0 < 230 && topY < 102) return true;
    if (inspOpen && x1 > cam.w - 360) return true;
    if (x0 < (lensOpen ? 464 : 210) && y1 > cam.h - 210) return true;
    if (x1 > (inspOpen ? cam.w - 524 : cam.w - 172) && y1 > cam.h - 235) return true;
    return false;
  };

  ctx.save();
  // 1. Cities in importance order (Silk micro-tags at panoramic overview -> full Civ VI bevelled plates when zooming in!)
  for (let i = 0; i < data.cities.length; i++) {
    const c = data.cities[i];
    if (c.tier === 3 && !c.is_capital && rPx < 13) continue;
    if (c.tier === 2 && !c.is_capital && rPx < 6.0) continue;

    const wx = grid.cx(c.cell);
    const wy = grid.cy(c.cell);
    const [sx, sy] = cam.toScreen(wx, wy);
    if (sx < -160 || sx > cam.w + 160 || sy < -80 || sy > cam.h + 80) continue;

    const isSelected = state.selected?.kind === "city" && state.selected?.id === c.adcode;
    const isPano = rPx < 7.8 && !isSelected;
    const tierMode = isSelected || rPx >= 24 ? 2 : (rPx >= 14 || c.tier === 1 || c.adcode === "110000") ? 1 : 0;

    const sp = isPano ? getPanoramicPill(c, isSelected, dpr) : getBannerSprite(c, tierMode, isSelected, dpr);
    const yOff = isPano ? Math.max(9, rPx * 1.45) : Math.max(12, Math.min(34, rPx * 0.56));
    const centerY = sy + yOff;
    const drawTopY = centerY - sp.anchorY;
    if (centerY < 72 || centerY > cam.h - 52) continue;

    if (!isSelected && c.adcode !== "110000" && (hitsHud(sx, drawTopY, sp.w, sp.h) || overlaps(sx, centerY, sp.w, sp.h, isPano ? 6 : 8, isPano ? 4 : 6))) continue;
    placed.push({ x: sx, y: centerY, w: sp.w, h: sp.h });

    ctx.drawImage(sp.canvas, sx - sp.w / 2, drawTopY, sp.w, sp.h);
  }

  // 2. Micro County Tags at near/close zoom (昆山、义乌、江阴 etc.)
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
}
