// Level-of-detail thresholds, quarter-octave quantization & deterministic PRNG.

export const SPRITE_RADII = [14, 24, 42, 74];

export function lodTier(rPx) {
  if (rPx < 10) return 0;
  if (rPx < 24) return 1;
  if (rPx < 58) return 2;
  return 3;
}

export function lodName(rPx) {
  if (rPx < 10) return "far";
  if (rPx < 26) return "mid";
  if (rPx < 65) return "near";
  return "close";
}

export function spriteBucket(rPx) {
  const t = lodTier(rPx);
  return { tier: t, r: SPRITE_RADII[t] };
}

export function fade(x, a, b) {
  if (x <= a) return 0;
  if (x >= b) return 1;
  const t = (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

// Quarter-octave pixel bucket (factor 2^(1/4) ≈ 1.189x per step) for crisp sprites at any zoom
export function bucketPx(upx) {
  const q = Math.round(Math.log2(Math.max(4, upx)) * 4);
  return Math.max(4, Math.min(256, Math.round(Math.pow(2, q / 4))));
}

// Fast deterministic Mulberry32 PRNG
export function rng(seed) {
  let a = (seed | 0) ^ 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k - 30) * Math.PI) / 180;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
