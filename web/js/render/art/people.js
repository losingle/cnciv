// Classical ink figurines & river sails for City View panorama and extreme zoom LOD 3.

export function drawRiverJunk(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#5c3d28";
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(10, 0);
  ctx.lineTo(6, 4);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f2e6c9";
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(0, -14);
  ctx.lineTo(5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawFigureInk(ctx, x, y, color = "#459b99", scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(-3.5, 0);
  ctx.lineTo(3.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f3dfb8";
  ctx.beginPath();
  ctx.arc(0, -10.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
