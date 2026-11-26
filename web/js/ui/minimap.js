// Interactive bottom-left China minimap with coastal silhouette & luminous viewport reticle.

export function initMinimap(canvas, cam, grid, world, app) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const sx = W / world.width;
  const sy = H / world.height;

  // Pre-render crisp Qinglv static silhouette once
  const bg = document.createElement("canvas");
  bg.width = W;
  bg.height = H;
  const bctx = bg.getContext("2d");
  const gbg = bctx.createLinearGradient(0, 0, 0, H);
  gbg.addColorStop(0, "#091821");
  gbg.addColorStop(1, "#0d232d");
  bctx.fillStyle = gbg;
  bctx.fillRect(0, 0, W, H);

  const owner = world.owner;
  const water = world.water;
  for (let i = 0; i < grid.size; i++) {
    const px = grid.cx(i) * sx;
    const py = grid.cy(i) * sy;
    if (owner[i] >= 0) {
      bctx.fillStyle = world.relief[i] >= 3 ? "#5a8e87" : world.relief[i] >= 2 ? "#3d7a6c" : "#61996e";
      bctx.fillRect(px, py, 2.0, 2.0);
    } else if (owner[i] === -2) {
      bctx.fillStyle = "rgba(38, 66, 68, 0.35)";
      bctx.fillRect(px, py, 1.8, 1.8);
    } else if (water[i] === 2) {
      bctx.fillStyle = "rgba(32, 92, 108, 0.48)";
      bctx.fillRect(px, py, 2.0, 2.0);
    }
  }

  function panToEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);
    cam.x = mx / sx;
    cam.y = my / sy;
    cam.clampCenter();
    app.renderer.requestDraw();
  }

  canvas.addEventListener("mousedown", (e) => {
    panToEvent(e);
    const onMove = (ev) => panToEvent(ev);
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  return {
    draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bg, 0, 0);
      const v = cam.view();
      const vx = Math.max(1, v.x0 * sx);
      const vy = Math.max(1, v.y0 * sy);
      const vw = Math.max(6, Math.min(W - vx - 1, (v.x1 - Math.max(0, v.x0)) * sx));
      const vh = Math.max(6, Math.min(H - vy - 1, (v.y1 - Math.max(0, v.y0)) * sy));
      ctx.fillStyle = "rgba(245, 219, 148, 0.08)";
      ctx.fillRect(vx, vy, vw, vh);
      ctx.strokeStyle = "rgba(10, 20, 24, 0.8)";
      ctx.lineWidth = 2.4;
      ctx.strokeRect(vx, vy, vw, vh);
      ctx.strokeStyle = "#f5db94";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(vx, vy, vw, vh);
    },
  };
}
