import { hexPath, SPRITE_RADII } from "../js/render/art/lod.js";
import { drawWaterTile } from "../js/render/art/water.js";
import { drawLandTile } from "../js/render/art/terrain.js";
import { drawBeijingPalace, drawCitySprite } from "../js/render/art/city.js";
import { drawResourceGlyph, drawPortIcon } from "../js/render/art/improvements.js";
import { drawWonderSite, drawMegaProjectSite } from "../js/render/art/sites.js";
import { drawFigureInk, drawRiverJunk } from "../js/render/art/people.js";

const SHOWCASE = [
  { title: "平原沃野 · 阡陌田畴 (LOD 0–3)", draw: (ctx, r, t) => drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 7, elev: 80, variant: 1 }, t) },
  { title: "丘陵梯田 · 青绿设色", draw: (ctx, r, t) => drawLandTile(ctx, r, r, r * 0.85, { relief: 1, cover: 7, elev: 450, variant: 2 }, t) },
  { title: "江南常绿林山 · 披麻皴", draw: (ctx, r, t) => drawLandTile(ctx, r, r, r * 0.85, { relief: 2, cover: 2, elev: 1200, variant: 3 }, t) },
  { title: "青藏雪峰 · 冰川积雪", draw: (ctx, r, t) => drawLandTile(ctx, r, r, r * 0.85, { relief: 3, cover: 11, elev: 4900, variant: 0 }, t) },
  { title: "大漠戈壁 · 沙丘风纹", draw: (ctx, r, t) => drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 10, elev: 1100, variant: 1 }, t) },
  { title: "近岸浪花与大湖水纹", draw: (ctx, r, t) => drawWaterTile(ctx, r, r, r * 0.85, 2, 3, t) },
  { title: "首都北京 · 紫禁城天坛国贸", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 9, elev: 60, variant: 0 }, t); drawBeijingPalace(ctx, r, r * 1.06, r * 0.86, t); } },
  { title: "一线都会 · 伪等距天际线", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 9, elev: 20, variant: 1 }, t); drawCitySprite(ctx, r, r * 1.08, r * 0.86, 1, t); } },
  { title: "万里长城 · 烽火雄关", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 2, cover: 3, elev: 1100, variant: 2 }, t); drawWonderSite(ctx, r, r * 1.12, r * 0.65, "landmark", "lm-greatwall"); } },
  { title: "布达拉宫 · 雪域红白金顶", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 2, cover: 5, elev: 3650, variant: 1 }, t); drawWonderSite(ctx, r, r * 1.16, r * 0.65, "landmark", "lm-potala"); } },
  { title: "上海陆家嘴 · 东方明珠", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 9, elev: 10, variant: 0 }, t); drawWonderSite(ctx, r, r * 1.18, r * 0.65, "modern", "lm-lujiazui"); } },
  { title: "敦煌莫高窟 · 九层楼", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 1, cover: 10, elev: 1150, variant: 2 }, t); drawWonderSite(ctx, r, r * 1.15, r * 0.65, "landmark", "lm-mogao"); } },
  { title: "航天发射中心 · 塔架火箭", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 0, cover: 4, elev: 1000, variant: 3 }, t); drawMegaProjectSite(ctx, r, r * 1.15, r * 0.65, "space", "mp-jiuquan"); } },
  { title: "三峡与白鹤滩 · 弧形水坝", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 2, cover: 2, elev: 600, variant: 0 }, t); drawMegaProjectSite(ctx, r, r * 1.14, r * 0.65, "hydro", "mp-threegorges"); } },
  { title: "贵州天眼 FAST · 银盘望远镜", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 2, cover: 2, elev: 1100, variant: 1 }, t); drawMegaProjectSite(ctx, r, r * 1.14, r * 0.65, "science", "mp-fast"); } },
  { title: "东方枢纽港口 · 龙门吊货轮", draw: (ctx, r, t) => { drawWaterTile(ctx, r, r, r * 0.85, 2, 1, t); drawPortIcon(ctx, r, r * 1.05, r * 0.72, false); } },
  { title: "稀土与油气 · 星点资源章", draw: (ctx, r, t) => { drawLandTile(ctx, r, r, r * 0.85, { relief: 1, cover: 5, elev: 1200, variant: 2 }, t); drawResourceGlyph(ctx, r * 0.68, r, r * 0.24, "oil"); drawResourceGlyph(ctx, r * 1.32, r, r * 0.24, "rare_earths"); } },
  { title: "江帆行旅 · 城邑点景", draw: (ctx, r, t) => { drawWaterTile(ctx, r, r, r * 0.85, 3, 2, t); drawRiverJunk(ctx, r * 0.82, r, 1.4); drawFigureInk(ctx, r * 1.36, r * 1.2, "#459b99", 1.5); } },
];

const grid = document.getElementById("galleryGrid");
for (const item of SHOWCASE) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `<h3>${item.title}</h3>`;
  const c = document.createElement("canvas");
  c.width = 260;
  c.height = 110;
  const ctx = c.getContext("2d");
  const xs = [32, 82, 146, 220];
  SPRITE_RADII.forEach((rad, t) => {
    const drawR = Math.min(36, rad * 0.65);
    const cx = xs[t];
    const cy = 54;
    ctx.save();
    hexPath(ctx, cx, cy, drawR);
    ctx.clip();
    ctx.save();
    ctx.translate(cx - drawR, cy - drawR);
    item.draw(ctx, drawR, t);
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = "rgba(214,177,98,0.45)";
    ctx.lineWidth = 1;
    hexPath(ctx, cx, cy, drawR);
    ctx.stroke();
    ctx.fillStyle = "#b4aa92";
    ctx.font = "10px monospace";
    ctx.fillText(`LOD${t}`, cx - 12, 102);
  });
  card.appendChild(c);
  grid.appendChild(card);
}
