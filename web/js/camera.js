// Smooth 2D camera: damped cursor-anchored zoom, van Wijk & Nuij zoom-out-pan-zoom-in flight, and WASD pan.

export class Camera {
  constructor(worldW, worldH) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.x = worldW / 2;
    this.y = worldH / 2;
    this.scale = 0.25;
    this.w = 1280;
    this.h = 720;
    this.minScale = 0.08;
    this.maxScale = 8.0;
    this.flight = null;
    this._zoom = null;
    this._panKeys = { x: 0, y: 0 };
  }

  resize(w, h) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.minScale = Math.min(w / (this.worldW * 1.12), h / (this.worldH * 1.12));
    this.scale = this.clampScale(this.scale);
  }

  clampScale(s) {
    return Math.max(this.minScale, Math.min(this.maxScale, s));
  }

  clampCenter() {
    const mx = this.worldW * 0.14;
    const my = this.worldH * 0.14;
    this.x = Math.max(-mx, Math.min(this.worldW + mx, this.x));
    this.y = Math.max(-my, Math.min(this.worldH + my, this.y));
  }

  get moving() {
    return !!(this.flight || this._zoom || this._panKeys.x || this._panKeys.y);
  }

  view() {
    const hw = this.w / (2 * this.scale);
    const hh = this.h / (2 * this.scale);
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }

  toScreen(wx, wy) {
    return [(wx - this.x) * this.scale + this.w / 2, (wy - this.y) * this.scale + this.h / 2];
  }

  toWorld(sx, sy) {
    return [(sx - this.w / 2) / this.scale + this.x, (sy - this.h / 2) / this.scale + this.y];
  }

  panBy(dxScreen, dyScreen) {
    this.flight = null;
    this._zoom = null;
    this.x -= dxScreen / this.scale;
    this.y -= dyScreen / this.scale;
    this.clampCenter();
  }

  setKeyPan(kx, ky) {
    this._panKeys.x = kx;
    this._panKeys.y = ky;
    if (kx || ky) this.flight = null;
  }

  zoomAt(factor, sx, sy) {
    this.flight = null;
    this._zoom = null;
    const [wx, wy] = this.toWorld(sx, sy);
    this.scale = this.clampScale(this.scale * factor);
    this.x = wx - (sx - this.w / 2) / this.scale;
    this.y = wy - (sy - this.h / 2) / this.scale;
    this.clampCenter();
  }

  // Smooth exponentially damped zoom anchored on screen point (sx, sy)
  zoomBy(factor, sx, sy) {
    this.flight = null;
    const curTarget = this._zoom ? this._zoom.target : this.scale;
    this._zoom = {
      target: this.clampScale(curTarget * factor),
      sx,
      sy,
    };
  }

  // van Wijk & Nuij smooth flight (zoom-out arc for long pans, log-cubic for local zoom)
  flyTo(x1, y1, s1, ms = 720) {
    this._zoom = null;
    const targetScale = this.clampScale(s1);
    const tx = Math.max(-this.worldW * 0.12, Math.min(this.worldW * 1.12, x1));
    const ty = Math.max(-this.worldH * 0.12, Math.min(this.worldH * 1.12, y1));
    if (ms <= 0) {
      this.x = tx;
      this.y = ty;
      this.scale = targetScale;
      this.flight = null;
      this.clampCenter();
      return;
    }

    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    const V = Math.hypot(this.w, this.h) || 1400;
    const w0 = V / this.scale;
    const w1 = V / targetScale;

    let arc = null;
    if (dist * Math.min(this.scale, targetScale) > Math.min(this.w, this.h) * 0.48 && dist > 1) {
      const rho = 1.42;
      const rho2 = rho * rho;
      const rho4 = rho2 * rho2;
      const b0 = (w1 * w1 - w0 * w0 + rho4 * dist * dist) / (2 * w0 * rho2 * dist);
      const b1 = (w1 * w1 - w0 * w0 - rho4 * dist * dist) / (2 * w1 * rho2 * dist);
      const r0 = Math.log(-b0 + Math.sqrt(b0 * b0 + 1));
      const r1 = Math.log(-b1 + Math.sqrt(b1 * b1 + 1));
      const S = (r1 - r0) / rho;
      if (Number.isFinite(S) && Math.abs(S) > 1e-4) {
        arc = { dx, dy, dist, V, w0, rho, rho2, r0, S };
      }
    }

    this.flight = {
      x0: this.x, y0: this.y, s0: this.scale,
      x1: tx, y1: ty, s1: targetScale,
      arc,
      t: 0,
      dur: Math.max(0.18, ms / 1000),
    };
  }

  step(dt) {
    const stepDt = Math.min(0.05, Math.max(0.001, dt));
    let changed = false;

    if (this._panKeys.x || this._panKeys.y) {
      const speed = 720 * stepDt;
      this.x += (this._panKeys.x * speed) / this.scale;
      this.y += (this._panKeys.y * speed) / this.scale;
      this.clampCenter();
      changed = true;
    }

    if (this._zoom) {
      const z = this._zoom;
      const [wx, wy] = this.toWorld(z.sx, z.sy);
      const a = 1 - Math.exp(-16 * stepDt);
      const nextLog = Math.log(this.scale) + (Math.log(z.target) - Math.log(this.scale)) * a;
      const next = this.clampScale(Math.exp(nextLog));
      this.scale = next;
      this.x = wx - (z.sx - this.w / 2) / this.scale;
      this.y = wy - (z.sy - this.h / 2) / this.scale;
      this.clampCenter();
      if (Math.abs(Math.log(z.target / this.scale)) < 0.0015) {
        this.scale = z.target;
        this.x = wx - (z.sx - this.w / 2) / this.scale;
        this.y = wy - (z.sy - this.h / 2) / this.scale;
        this.clampCenter();
        this._zoom = null;
      }
      changed = true;
    }

    const f = this.flight;
    if (f) {
      f.t = Math.min(f.dur, f.t + stepDt);
      const u = f.t / f.dur;
      const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      if (f.arc) {
        const a = f.arc;
        const sParam = k * a.S;
        const th = Math.tanh(a.rho * sParam + a.r0);
        const pos = (a.w0 / (a.rho2 * a.dist)) * (Math.cosh(a.r0) * th - Math.sinh(a.r0));
        const wCur = (a.w0 * Math.cosh(a.r0)) / Math.cosh(a.rho * sParam + a.r0);
        this.scale = this.clampScale(a.V / Math.max(1e-3, wCur));
        this.x = f.x0 + a.dx * pos;
        this.y = f.y0 + a.dy * pos;
      } else {
        this.scale = this.clampScale(Math.exp(Math.log(f.s0) + (Math.log(f.s1) - Math.log(f.s0)) * k));
        const lin = Math.abs(1 / f.s1 - 1 / f.s0) < 1e-8
          ? k
          : (1 / this.scale - 1 / f.s0) / (1 / f.s1 - 1 / f.s0);
        this.x = f.x0 + (f.x1 - f.x0) * lin;
        this.y = f.y0 + (f.y1 - f.y0) * lin;
      }
      this.clampCenter();
      if (u >= 1) this.flight = null;
      changed = true;
    }

    return changed;
  }
}
