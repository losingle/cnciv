// Procedural Qinglv Shanshui City Panorama renderer for 城邑志 (City View).
import { drawBeijingPalace, drawCitySprite } from "../../render/art/city.js";
import { drawRiverJunk, drawFigureInk } from "../../render/art/people.js";
import { hash01 } from "../../hex.js";

export function drawCityPanorama(canvas, city, prov, data) {
  if (!canvas || !city) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 1. Aged Xuan Paper Sky wash with warm amber horizon
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, "#19353f");
  sky.addColorStop(0.55, "#2b5b63");
  sky.addColorStop(1, "#7c8d6d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant mineral mountains (远山青黛)
  const seed = Math.abs(parseInt(city.adcode, 10) || 110000);
  const layers = [
    { baseH: 0.44, amp: Math.min(72, 24 + (city.elev_m || 50) / 35), col: "rgba(38, 88, 86, 0.72)", ridge: "#56a095" },
    { baseH: 0.56, amp: Math.min(54, 18 + (city.elev_m || 50) / 50), col: "rgba(28, 66, 62, 0.88)", ridge: "#3e8373" },
  ];
  for (let l = 0; l < layers.length; l++) {
    const lay = layers[l];
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const n = Math.sin(x * 0.011 + l * 2.1 + seed * 0.01) * 0.5 +
        Math.cos(x * 0.023 - seed * 0.02) * 0.35 + 0.5;
      const y = h * lay.baseH - lay.amp * n;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = lay.col;
    ctx.fill();
    ctx.strokeStyle = lay.ridge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 2. River / harbor foreground sheen
  const waterTop = h * 0.68;
  const wg = ctx.createLinearGradient(0, waterTop, 0, h);
  wg.addColorStop(0, "#245c6c");
  wg.addColorStop(1, "#102833");
  ctx.fillStyle = wg;
  ctx.fillRect(0, waterTop, w, h - waterTop);

  // Reflections & classical wave strokes
  ctx.strokeStyle = "rgba(218, 224, 198, 0.25)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const wy = waterTop + 10 + i * 9;
    const wx = ((seed * (i + 7)) % (w - 80)) + 20;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 24, wy - 3, wx + 52, wy);
    ctx.stroke();
  }

  // Harbor or river junks if port / coastal / Yangtze city
  if (city.ports_mt > 0 || (city.p3_100m > 1000 && hash01(seed, 5) > 0.35)) {
    drawRiverJunk(ctx, w * 0.16, waterTop + 26, 1.1);
    drawRiverJunk(ctx, w * 0.82, waterTop + 38, 0.9);
  }

  // 3. Classical Pavilion & Modern Skyline Embankment
  const embY = waterTop + 2;
  ctx.fillStyle = "#263638";
  ctx.fillRect(0, embY - 8, w, 12);
  ctx.strokeStyle = "#d6b162";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, embY - 8);
  ctx.lineTo(w, embY - 8);
  ctx.stroke();

  if (city.adcode === "110000") {
    drawBeijingPalace(ctx, w * 0.5, embY - 12, 46, 3);
  } else {
    drawCitySprite(ctx, w * 0.5, embY - 10, 42, city.tier, 3);
  }

  // Flanking skyline / university pagodas scaled by Tier & Universities
  const towerN = city.tier === 1 ? 7 : city.tier === 2 ? 4 : 2;
  for (let i = 0; i < towerN; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 62 + Math.floor(i / 2) * 34;
    const tx = w * 0.5 + side * dist;
    const th = 18 + hash01(seed + i * 17, 2) * (city.tier === 1 ? 46 : 26);
    const tw = 14 + (i % 3) * 4;
    ctx.fillStyle = i % 3 === 0 ? "rgba(62, 134, 132, 0.78)" : "rgba(38, 56, 62, 0.88)";
    ctx.fillRect(tx - tw / 2, embY - 8 - th, tw, th);
    ctx.strokeStyle = "rgba(214, 177, 98, 0.42)";
    ctx.strokeRect(tx - tw / 2, embY - 8 - th, tw, th);
  }

  // 4. Tiny citizens & scholars strolling along riverbank
  const rolesColors = ["#73aa5a", "#d68b40", "#dfc053", "#4ba09c", "#a874ba"];
  for (let i = 0; i < 6; i++) {
    const fx = w * 0.28 + i * 38 + (hash01(seed + i, 9) - 0.5) * 14;
    drawFigureInk(ctx, fx, embY + 1, rolesColors[i % rolesColors.length], 0.95);
  }
}
