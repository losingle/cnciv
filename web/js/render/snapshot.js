// Map snapshot helper adding a Song cartographic seal watermark.

export function exportMapWithCartouche(mapCanvas, lensName = "青绿山河全境") {
  const out = document.createElement("canvas");
  out.width = mapCanvas.width;
  out.height = mapCanvas.height;
  const ctx = out.getContext("2d");
  ctx.drawImage(mapCanvas, 0, 0);

  const w = out.width;
  const scale = Math.max(1, w / 1280);
  const bx = 24 * scale;
  const by = 24 * scale;
  ctx.save();
  ctx.fillStyle = "rgba(13, 25, 30, 0.88)";
  ctx.strokeStyle = "#d6b162";
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.roundRect(bx, by, 260 * scale, 58 * scale, 6 * scale);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#c63d2d";
  ctx.fillRect(bx + 12 * scale, by + 12 * scale, 34 * scale, 34 * scale);
  ctx.fillStyle = "#f8ebd0";
  ctx.font = `700 ${11 * scale}px "Songti SC",serif`;
  ctx.fillText("青绿", bx + 17 * scale, by + 27 * scale);
  ctx.fillText("九州", bx + 17 * scale, by + 40 * scale);

  ctx.fillStyle = "#f5db94";
  ctx.font = `700 ${16 * scale}px "Songti SC",serif`;
  ctx.fillText("青绿九州 · 中国文明舆图", bx + 56 * scale, by + 27 * scale);
  ctx.fillStyle = "#c3b79c";
  ctx.font = `500 ${11 * scale}px sans-serif`;
  ctx.fillText(`当前视角：${lensName}`, bx + 56 * scale, by + 45 * scale);
  ctx.restore();
  return out.toDataURL("image/png");
}
