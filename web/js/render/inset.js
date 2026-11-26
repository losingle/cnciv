// South China Sea Ten-Dash-Line framed inset renderer (南海诸岛附图).

export function drawSouthChinaSeaInset(canvas, inset) {
  if (!canvas || !inset) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Classical Azurite sea wash
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, "#1d4f60");
  sea.addColorStop(0.55, "#143b49");
  sea.addColorStop(1, "#0d2834");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);

  // Graticule grid
  ctx.strokeStyle = "rgba(214, 177, 98, 0.14)";
  ctx.lineWidth = 0.7;
  for (let gx = 1; gx <= 3; gx++) {
    ctx.beginPath();
    ctx.moveTo((w * gx) / 4, 0);
    ctx.lineTo((w * gx) / 4, h);
    ctx.stroke();
  }
  for (let gy = 1; gy <= 4; gy++) {
    ctx.beginPath();
    ctx.moveTo(0, (h * gy) / 5);
    ctx.lineTo(w, (h * gy) / 5);
    ctx.stroke();
  }

  const lonMin = inset.lon_min;
  const lonMax = inset.lon_max;
  const latMin = inset.lat_min;
  const latMax = inset.lat_max;
  const px = (lon) => ((lon - lonMin) / (lonMax - lonMin)) * w;
  const py = (lat) => (1 - (lat - latMin) / (latMax - latMin)) * h;

  // Coastal landmass polygons (Hainan / Guangdong / Taiwan edge)
  ctx.fillStyle = "#5c8c72";
  ctx.strokeStyle = "#d6b162";
  ctx.lineWidth = 0.9;
  for (const poly of inset.land_polys || []) {
    if (poly.length < 3) continue;
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const [lon, lat] = poly[i];
      if (i === 0) ctx.moveTo(px(lon), py(lat));
      else ctx.lineTo(px(lon), py(lat));
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Authentic vermilion Ten-Dash Boundary segments (十段线)
  ctx.save();
  ctx.strokeStyle = "#d9503f";
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  ctx.setLineDash([7, 4]);
  for (const seg of inset.ten_dash || []) {
    if (seg.length < 2) continue;
    ctx.beginPath();
    for (let i = 0; i < seg.length; i++) {
      const [lon, lat] = seg[i];
      if (i === 0) ctx.moveTo(px(lon), py(lat));
      else ctx.lineTo(px(lon), py(lat));
    }
    ctx.stroke();
  }
  ctx.restore();

  // Island archipelagos & shoal markers
  ctx.font = `500 9.5px "PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.textBaseline = "middle";
  for (const isl of inset.islands || []) {
    const ix = px(isl.lon);
    const iy = py(isl.lat);
    ctx.fillStyle = "#f5d784";
    ctx.beginPath();
    ctx.arc(ix, iy, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(247, 236, 210, 0.92)";
    ctx.fillText(isl.name.replace("（黄岩岛）", ""), Math.min(w - 52, Math.max(4, ix + 4)), iy);
  }
}
