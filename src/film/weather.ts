type Drop = {
  x: number;
  y: number;
  len: number;
  spd: number;
  w: number;
  phase: number;
};

type Ripple = { x: number; y: number; age: number };
type Crack = { pts: { x: number; y: number }[]; born: number };
type Glyph = {
  ch: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

export type WeatherEnv = {
  rain: number;
  frost: number;
  lamp: boolean;
  reduce: boolean;
};

export class Weather {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private drops: Drop[] = [];
  private ripples: Ripple[] = [];
  private cracks: Crack[] = [];
  private glyphs: Glyph[] = [];
  private px = -9999;
  private py = -9999;
  private hot = false;
  private open: Crack | null = null;
  private repel = 0;
  private rx = 0;
  private ry = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    this.ctx = ctx;
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    const n = Math.round(Math.min(160, Math.max(60, (this.w * this.h) / 13000)));
    this.drops = Array.from({ length: n }, () => this.spawn(true));
  }

  private spawn(anywhere: boolean): Drop {
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -24,
      len: 14 + Math.random() * 20,
      spd: 460 + Math.random() * 560,
      w: Math.random() < 0.18 ? 1.5 : 1,
      phase: Math.random() * 10,
    };
  }

  pointer(x: number, y: number, hot: boolean) {
    this.px = x;
    this.py = y;
    this.hot = hot;
  }

  ripple(x: number, y: number) {
    this.ripples.push({ x, y, age: 0 });
    if (this.ripples.length > 22) this.ripples.shift();
  }

  burst(x: number, y: number) {
    this.rx = x;
    this.ry = y;
    this.repel = 1;
    this.ripples.push({ x, y, age: 0 }, { x, y, age: -0.12 }, { x, y, age: -0.24 });
    if (this.ripples.length > 22) this.ripples.splice(0, this.ripples.length - 22);
  }

  crackTo(x: number, y: number, fresh: boolean) {
    if (fresh || !this.open) {
      const crack = { pts: [{ x, y }], born: performance.now() };
      this.cracks.push(crack);
      this.open = crack;
      if (this.cracks.length > 7) this.cracks.shift();
      return;
    }
    const pts = this.open.pts;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 6) pts.push({ x, y });
  }

  endStroke() {
    this.open = null;
  }

  shatter(word: string, x: number, y: number) {
    const chars = [...word];
    const mid = (chars.length - 1) / 2;
    chars.forEach((ch, i) => {
      this.glyphs.push({
        ch,
        x: x + (i - mid) * 18,
        y,
        vx: (i - mid) * 38 + (Math.random() - 0.5) * 30,
        vy: -150 - Math.random() * 110,
        age: 0,
        life: 2.5,
      });
    });
  }

  frame(dt: number, env: WeatherEnv) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const rain = env.reduce ? Math.min(env.rain, 0.3) : env.rain;
    const show = Math.max(0, Math.min(1.15, rain));
    const wind = env.frost > 0.5 ? 0.2 : 1.5;
    const count =
      show < 0.07 ? 0 : Math.max(8, Math.floor(this.drops.length * (0.2 + Math.min(1, show) * 0.8)));
    if (this.repel > 0) this.repel = Math.max(0, this.repel - dt * 1.05);

    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const drop = this.drops[i];
      let x = drop.x;
      let y = drop.y;
      if (this.hot) {
        const dx = x - this.px;
        const dy = y - this.py;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = 128;
        if (dist < reach) {
          const push = ((reach - dist) / reach) ** 1.35;
          x += (dx / dist) * push * 42;
          y += push * 8;
        }
      }
      if (this.repel > 0) {
        const dx = x - this.rx;
        const dy = y - this.ry;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = 70 + this.repel * 300;
        if (dist < reach) {
          const push = ((reach - dist) / reach) ** 1.1 * this.repel;
          x += (dx / dist) * push * 110;
          y += (dy / dist) * push * 48;
        }
      }
      const len = drop.len * (env.frost > 0.5 ? 0.4 : 1) * (0.6 + show * 0.7);
      const nearLamp = env.lamp && x < w * 0.46 && y < h * 0.66;
      ctx.strokeStyle = nearLamp ? "rgba(226,177,92,0.62)" : "rgba(236,234,228,0.45)";
      ctx.lineWidth = drop.w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - wind * 3, y + len);
      ctx.stroke();

      if (!env.reduce) {
        drop.y += drop.spd * dt * (0.45 + show);
        drop.x += Math.sin(drop.phase + drop.y * 0.012) * 10 * dt - wind * 16 * dt;
        drop.phase += dt;
        if (drop.y > h + 40) {
          drop.y = -30;
          drop.x = Math.random() * w;
        }
        if (drop.x < -50) drop.x = w + 10;
        if (drop.x > w + 50) drop.x = -10;
      }
    }

    for (const ripple of this.ripples) ripple.age += dt;
    this.ripples = this.ripples.filter((ripple) => ripple.age < 1.15);
    for (const ripple of this.ripples) {
      if (ripple.age < 0) continue;
      const u = ripple.age / 1.15;
      const rx = 8 + u * 78;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(236,234,228,${(1 - u) * 0.5})`;
      ctx.lineWidth = 1.2;
      ctx.ellipse(ripple.x, ripple.y, rx, rx * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.repel > 0) {
      const u = 1 - this.repel;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(226,177,92,${this.repel * 0.85})`;
      ctx.lineWidth = 1.6;
      ctx.arc(this.rx, this.ry, 16 + u * 250, 0, Math.PI * 2);
      ctx.stroke();
    }

    const now = performance.now();
    this.cracks = this.cracks.filter((crack) => now - crack.born < 3000);
    for (const crack of this.cracks) {
      if (crack.pts.length < 1) continue;
      const alpha = 1 - (now - crack.born) / 3000;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(226,177,92,${0.12 + alpha * 0.8})`;
      ctx.lineWidth = 1.7;
      ctx.shadowColor = "rgba(226,177,92,0.9)";
      ctx.shadowBlur = 16;
      ctx.moveTo(crack.pts[0].x, crack.pts[0].y);
      for (let i = 1; i < crack.pts.length; i++) ctx.lineTo(crack.pts[i].x, crack.pts[i].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.font = 'italic 560 30px Fraunces, Georgia, serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const glyph of this.glyphs) {
      glyph.age += dt;
      glyph.vy += 760 * dt;
      glyph.x += glyph.vx * dt;
      glyph.y += glyph.vy * dt;
      const alpha = Math.max(0, 1 - glyph.age / glyph.life);
      ctx.fillStyle = `rgba(226,177,92,${alpha})`;
      ctx.fillText(glyph.ch, glyph.x, glyph.y);
    }
    this.glyphs = this.glyphs.filter((glyph) => glyph.age < glyph.life);
  }
}
