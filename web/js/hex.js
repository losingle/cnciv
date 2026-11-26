// Pointy-top odd-r hex grid in map km (mirrors pipeline/core/hexgrid.py).

export const SQRT3 = Math.sqrt(3);

// E, SE, SW, W, NW, NE (y down)
const NEIGHBOURS = [
  [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]],
  [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]],
];

const CORNERS_UNIT = [0, 1, 2, 3, 4, 5].map((k) => {
  const a = ((60 * k - 30) * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
});

export function makeGrid({ radius, cols, rows }) {
  const R = radius;
  const W = SQRT3 * R;
  const H = 1.5 * R;
  const size = cols * rows;
  const corners = CORNERS_UNIT.map(([ux, uy]) => [ux * R, uy * R]);

  const cx = (i) => {
    const row = (i / cols) | 0;
    const col = i - row * cols;
    return W * (col + 0.5 * (row & 1));
  };
  const cy = (i) => H * ((i / cols) | 0);

  const cellAt = (x, y) => {
    const q = ((SQRT3 / 3) * x - y / 3) / R;
    const r = ((2 / 3) * y) / R;
    const cx0 = q;
    const cz0 = r;
    const cy0 = -cx0 - cz0;
    let rx = Math.round(cx0);
    let ry = Math.round(cy0);
    let rz = Math.round(cz0);
    const dx = Math.abs(rx - cx0);
    const dy = Math.abs(ry - cy0);
    const dz = Math.abs(rz - cz0);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy <= dz) rz = -rx - ry;
    const row = rz;
    const col = rx + ((row - (row & 1)) >> 1);
    if (col >= 0 && col < cols && row >= 0 && row < rows) return row * cols + col;
    return -1;
  };

  const neighbour = (i, d) => {
    const row = (i / cols) | 0;
    const col = i - row * cols;
    const [dc, dr] = NEIGHBOURS[row & 1][d];
    const c = col + dc;
    const r = row + dr;
    return c >= 0 && c < cols && r >= 0 && r < rows ? r * cols + c : -1;
  };

  const range = (x0, y0, x1, y1) => {
    const r0 = Math.max(0, Math.floor(y0 / H) - 1);
    const r1 = Math.min(rows - 1, Math.ceil(y1 / H) + 1);
    const c0 = Math.max(0, Math.floor(x0 / W) - 1);
    const c1 = Math.min(cols - 1, Math.ceil(x1 / W) + 1);
    return { r0, r1, c0, c1 };
  };

  return { R, W, H, cols, rows, size, corners, cx, cy, cellAt, neighbour, range };
}

export function hash01(i, salt = 0) {
  let h = (i * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}
