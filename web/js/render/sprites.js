// Composable R-unit sprite & seamless pattern LRU cache + legacy SpriteCache adapter.
import { bucketPx, lodTier, SPRITE_RADII, hexPath } from "./art/lod.js";
import { drawWaterTile } from "./art/water.js";
import { drawLandTile } from "./art/terrain.js";

const PIXEL_BUDGET = 48_000_000;
const spriteMap = new Map();
let totalPixels = 0;

function evictIfNeeded() {
  while (totalPixels > PIXEL_BUDGET && spriteMap.size > 0) {
    const oldestKey = spriteMap.keys().next().value;
    const oldest = spriteMap.get(oldestKey);
    spriteMap.delete(oldestKey);
    totalPixels -= oldest.w * oldest.h;
  }
}

/**
 * Fetch or paint an offscreen sprite authored in R=1 world units inside `box = [x0, y0, x1, y1]`.
 * Rasterized at quarter-octave pixel size `bpx = bucketPx(upx)` so artwork scales cleanly across zooms.
 */
export function getSprite(key, upx, box, paint) {
  const bpx = bucketPx(upx);
  const fullKey = `${key}@${bpx}`;
  const hit = spriteMap.get(fullKey);
  if (hit) {
    spriteMap.delete(fullKey);
    spriteMap.set(fullKey, hit);
    return hit;
  }

  const [x0, y0, x1, y1] = box;
  const w = Math.max(2, Math.ceil((x1 - x0) * bpx) + 2);
  const h = Math.max(2, Math.ceil((y1 - y0) * bpx) + 2);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(bpx, bpx);
  ctx.translate(-x0, -y0);
  paint(ctx, bpx);
  ctx.restore();

  const entry = {
    canvas,
    bpx,
    w,
    h,
    x0,
    y0,
    uw: w / bpx,
    uh: h / bpx,
  };
  spriteMap.set(fullKey, entry);
  totalPixels += w * h;
  evictIfNeeded();
  return entry;
}

export function stampSprite(ctx, sp, wx, wy, scaleR) {
  ctx.drawImage(
    sp.canvas,
    wx + sp.x0 * scaleR,
    wy + sp.y0 * scaleR,
    sp.uw * scaleR,
    sp.uh * scaleR
  );
}

const patternCache = new Map();

/**
 * Create a seamless repeating tile canvas cached by key + pixel size.
 */
export function makePattern(key, size, paint) {
  const fullKey = `${key}@${size}`;
  if (patternCache.has(fullKey)) return patternCache.get(fullKey);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  paint(ctx, size);
  patternCache.set(fullKey, canvas);
  return canvas;
}

/**
 * Draw seamlessly across tile edges by stamping a 3x3 toroidal wrap.
 */
export function wrapDraw(ctx, size, fn) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      ctx.save();
      ctx.translate(ox * size, oy * size);
      fn(ctx);
      ctx.restore();
    }
  }
}

export function clearSpriteCache() {
  spriteMap.clear();
  patternCache.clear();
  totalPixels = 0;
}

// Legacy adapter kept for /dev/art.html or external callers
export class SpriteCache {
  constructor(maxEntries = 680) {
    this.maxEntries = maxEntries;
    this.cache = new Map();
  }

  getLandSprite(relief, cover, elev, variant, rPx, dpr = 1) {
    const tier = lodTier(rPx);
    const r = SPRITE_RADII[tier];
    const elevBucket = Math.max(0, Math.min(8, Math.round(elev / 650)));
    const v8 = variant & 7;
    const key = `L:${tier}:${relief}:${cover}:${elevBucket}:${v8}`;
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const pad = 4;
    const dim = Math.ceil((r + pad) * 2);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(dim * dpr);
    canvas.height = Math.ceil(dim * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const cx = dim / 2;
    const cy = dim / 2;
    ctx.save();
    hexPath(ctx, cx, cy, r + 0.9);
    ctx.clip();
    drawLandTile(ctx, cx, cy, r + 0.4, { relief, cover, elev, variant }, tier);
    ctx.restore();
    const item = { canvas, dim, r };
    this._put(key, item);
    return item;
  }

  getWaterSprite(waterKind, variant, rPx, dpr = 1) {
    const tier = lodTier(rPx);
    const r = SPRITE_RADII[tier];
    const key = `W:${tier}:${waterKind}:${variant & 3}`;
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const pad = 4;
    const dim = Math.ceil((r + pad) * 2);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(dim * dpr);
    canvas.height = Math.ceil(dim * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const cx = dim / 2;
    const cy = dim / 2;
    ctx.save();
    hexPath(ctx, cx, cy, r + 0.9);
    ctx.clip();
    drawWaterTile(ctx, cx, cy, r + 0.4, waterKind, variant, tier);
    ctx.restore();
    const item = { canvas, dim, r };
    this._put(key, item);
    return item;
  }

  _put(key, val) {
    this.cache.set(key, val);
    if (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      this.cache.delete(oldest);
    }
  }
}
