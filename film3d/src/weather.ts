// Dynamic weather & storm engine:
// Evolves smoothly across drizzle -> downpour -> electrical storm -> freezing squall -> misty clearing,
// or locks to a chosen preset mode. Drives rain intensity, wind slant, gusts, fog density, frost, and lightning.
import * as THREE from "three";

export type WeatherMode = "auto" | "drizzle" | "storm" | "freeze" | "clear";

export type WeatherState = {
  rain: number;        // 0..1 precipitation rate
  wind: number;        // -1.6..1.6 horizontal wind velocity
  gust: number;        // 0..1 turbulent gust strength
  fog: number;         // 0.3..1.45 mist multiplier
  frost: number;       // 0..1 weather-driven freeze level
  cloudCover: number;  // 0.2..1.0 cloud thickness
  lightning: number;   // 0..1 instantaneous lightning flash brightness
  lightningDir: THREE.Vector3; // direction in sky where flash originates
  label: string;
};

const WEATHER_CYCLE = 76; // seconds for full auto weather cycle

type Key = {
  rain: number; wind: number; gust: number; fog: number; frost: number; cloudCover: number; label: string;
};

const AUTO_KEYS: [number, Key][] = [
  [0.00, { rain: 0.45, wind: -0.35, gust: 0.20, fog: 0.85, frost: 0.00, cloudCover: 0.72, label: "rain" }],
  [0.18, { rain: 0.88, wind: -0.95, gust: 0.72, fog: 1.05, frost: 0.00, cloudCover: 0.92, label: "downpour" }],
  [0.34, { rain: 1.00, wind: -1.35, gust: 0.95, fog: 1.15, frost: 0.00, cloudCover: 0.98, label: "storm" }],
  [0.52, { rain: 0.36, wind: 0.35,  gust: 0.35, fog: 1.25, frost: 0.92, cloudCover: 0.86, label: "freeze" }],
  [0.72, { rain: 0.14, wind: 0.20,  gust: 0.12, fog: 0.60, frost: 0.08, cloudCover: 0.42, label: "clearing" }],
  [0.88, { rain: 0.28, wind: -0.20, gust: 0.15, fog: 0.92, frost: 0.00, cloudCover: 0.62, label: "drizzle" }],
  [1.00, { rain: 0.45, wind: -0.35, gust: 0.20, fog: 0.85, frost: 0.00, cloudCover: 0.72, label: "rain" }],
];

const PRESETS: Record<Exclude<WeatherMode, "auto">, Key> = {
  drizzle: { rain: 0.32, wind: -0.25, gust: 0.15, fog: 0.92, frost: 0.0, cloudCover: 0.68, label: "drizzle" },
  storm:   { rain: 1.00, wind: -1.35, gust: 0.95, fog: 1.15, frost: 0.0, cloudCover: 0.98, label: "storm" },
  freeze:  { rain: 0.42, wind: 0.32,  gust: 0.32, fog: 1.22, frost: 1.0, cloudCover: 0.86, label: "freeze" },
  clear:   { rain: 0.08, wind: 0.15,  gust: 0.08, fog: 0.46, frost: 0.0, cloudCover: 0.32, label: "clear" },
};

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class WeatherSystem {
  mode: WeatherMode = "auto";
  state: WeatherState = {
    rain: 0.45,
    wind: -0.35,
    gust: 0.2,
    fog: 0.85,
    frost: 0,
    cloudCover: 0.72,
    lightning: 0,
    lightningDir: new THREE.Vector3(-0.35, 0.38, -0.85).normalize(),
    label: "rain",
  };

  private lastLightningAt = -100;
  private nextStormStrike = 4.5;
  private flashSeed = 1.0;

  setMode(m: WeatherMode) {
    this.mode = m;
    if (m === "storm") this.triggerLightning();
  }

  triggerLightning(dir?: THREE.Vector3, now = this.currentTime) {
    this.lastLightningAt = now;
    this.flashSeed = 0.75 + Math.random() * 0.45;
    if (dir) {
      this.state.lightningDir.copy(dir).normalize();
      if (this.state.lightningDir.y < 0.16) {
        this.state.lightningDir.y = 0.25;
        this.state.lightningDir.normalize();
      }
    } else {
      const az = (Math.random() - 0.5) * 1.1;
      const el = 0.22 + Math.random() * 0.34;
      this.state.lightningDir.set(Math.sin(az), Math.sin(el), -Math.cos(az)).normalize();
    }
  }

  private currentTime = 0;

  update(t: number, dt: number): WeatherState {
    this.currentTime = t;
    let target: Key;
    if (this.mode === "auto") {
      const p = ((t / WEATHER_CYCLE) % 1 + 1) % 1;
      let i = 0;
      while (i < AUTO_KEYS.length - 2 && p >= AUTO_KEYS[i + 1][0]) i++;
      const [p0, a] = AUTO_KEYS[i];
      const [p1, b] = AUTO_KEYS[i + 1];
      const u = ease(Math.min(1, Math.max(0, (p - p0) / (p1 - p0))));
      target = {
        rain: mix(a.rain, b.rain, u),
        wind: mix(a.wind, b.wind, u),
        gust: mix(a.gust, b.gust, u),
        fog: mix(a.fog, b.fog, u),
        frost: mix(a.frost, b.frost, u),
        cloudCover: mix(a.cloudCover, b.cloudCover, u),
        label: u < 0.5 ? a.label : b.label,
      };
    } else {
      target = PRESETS[this.mode];
    }

    // Smooth transition toward target state + live micro-turbulence
    const k = 1 - Math.exp(-dt * 1.4);
    const wave = Math.sin(t * 0.55) * 0.5 + Math.sin(t * 1.37 + 1.2) * 0.35 + Math.sin(t * 3.1) * 0.15;
    const s = this.state;
    s.rain = mix(s.rain, target.rain, k);
    s.wind = mix(s.wind, target.wind + wave * 0.38 * target.gust, k);
    s.gust = mix(s.gust, target.gust * (0.65 + 0.35 * Math.max(0, wave)), k);
    s.fog = mix(s.fog, target.fog, k);
    s.frost = mix(s.frost, target.frost, k * 0.75);
    s.cloudCover = mix(s.cloudCover, target.cloudCover, k);
    s.label = target.label;

    // Automatic lightning during heavy rain / storm
    const storminess = Math.max(0, (s.rain - 0.68) / 0.32) * (1 - s.frost);
    if (storminess > 0.15 && t >= this.nextStormStrike) {
      this.triggerLightning(undefined, t);
      this.nextStormStrike = t + mix(7.5, 2.8, storminess) * (0.65 + Math.random() * 0.8);
    } else if (storminess <= 0.15 && t >= this.nextStormStrike) {
      this.nextStormStrike = t + 2.5;
    }

    // Double-pulse atmospheric lightning envelope
    const age = t - this.lastLightningAt;
    if (age >= 0 && age < 0.85) {
      const p1 = Math.exp(-age * 16.0);
      const p2 = age > 0.11 ? 0.72 * Math.exp(-(age - 0.11) * 11.0) : 0;
      s.lightning = Math.min(1.2, (p1 + p2) * this.flashSeed);
    } else {
      s.lightning = 0;
    }

    return s;
  }
}
