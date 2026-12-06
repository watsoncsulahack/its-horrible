// Dynamic time-of-day lighting cycle:
// dusk -> night -> predawn -> dawn -> overcast day -> golden evening -> dusk.
// Calibrated for linear PBR lighting + ACESFilmicToneMapping.
import * as THREE from "three";

export const CYCLE_SECONDS = 90;
export const START_PHASE = 0.04;

export const DAY_STOPS: { name: string; phase: number }[] = [
  { name: "dusk", phase: 0.02 },
  { name: "night", phase: 0.24 },
  { name: "dawn", phase: 0.54 },
  { name: "day", phase: 0.72 },
  { name: "evening", phase: 0.88 },
];

export function phaseLabel(p: number): string {
  p = ((p % 1) + 1) % 1;
  if (p < 0.14 || p >= 0.94) return "dusk";
  if (p < 0.45) return "night";
  if (p < 0.63) return "dawn";
  if (p < 0.82) return "day";
  return "evening";
}

export type DayState = {
  exp: number;
  tint: THREE.Vector3;
  sat: number;
  skyTop: THREE.Vector3;
  skyHor: THREE.Vector3;
  cloudCol: THREE.Vector3;
  haze: number;
  hemiInt: number;
  hemiCol: THREE.Color;
  hemiGround: THREE.Color;
  sunDir: THREE.Vector3;
  sunCol: THREE.Color;
  sunInt: number;
  fogCol: THREE.Vector3;
  fogK: number;
  rainVis: number;
  rainCol: THREE.Vector3;
  refl: number;
  shadow: number;
  vig: number;
  lamp: number;
  dayness: number;
};

type K = {
  exp: number;
  tint: number[];
  sat: number;
  skyTop: number[];
  skyHor: number[];
  cloudCol: number[];
  haze: number;
  hemiInt: number;
  hemiCol: number[];
  hemiGround: number[];
  sunAz: number;
  sunEl: number;
  sunCol: number[];
  sunInt: number;
  fogCol: number[];
  fogK: number;
  rainVis: number;
  rainCol: number[];
  refl: number;
  shadow: number;
  vig: number;
  day: number;
};

const KEYS: [number, K][] = [
  // 0.00: moody blue-violet dusk with warm amber horizon
  [0.0, {
    exp: 1.05, tint: [0.92, 0.95, 1.12], sat: 1.0,
    skyTop: [0.05, 0.08, 0.19], skyHor: [0.36, 0.22, 0.25], cloudCol: [0.2, 0.18, 0.28], haze: 0.48,
    hemiInt: 0.78, hemiCol: [0.48, 0.58, 0.82], hemiGround: [0.11, 0.1, 0.12],
    sunAz: -0.72, sunEl: 0.16, sunCol: [0.98, 0.58, 0.36], sunInt: 0.95,
    fogCol: [0.18, 0.17, 0.25], fogK: 0.92, rainVis: 0.95, rainCol: [0.64, 0.7, 0.86],
    refl: 1.0, shadow: 0.28, vig: 0.54, day: 0.25,
  }],
  // 0.24: deep nocturnal street (sodium lamps + moonlight rim)
  [0.24, {
    exp: 0.92, tint: [0.96, 0.98, 1.04], sat: 0.98,
    skyTop: [0.018, 0.028, 0.06], skyHor: [0.08, 0.1, 0.16], cloudCol: [0.06, 0.07, 0.12], haze: 0.26,
    hemiInt: 0.45, hemiCol: [0.4, 0.5, 0.68], hemiGround: [0.05, 0.055, 0.07],
    sunAz: 0.42, sunEl: 0.46, sunCol: [0.48, 0.62, 0.94], sunInt: 0.55,
    fogCol: [0.07, 0.09, 0.14], fogK: 1.0, rainVis: 1.0, rainCol: [0.6, 0.68, 0.84],
    refl: 1.1, shadow: 0.36, vig: 0.6, day: 0.0,
  }],
  // 0.44: indigo predawn
  [0.44, {
    exp: 0.98, tint: [0.88, 0.95, 1.12], sat: 0.94,
    skyTop: [0.025, 0.045, 0.11], skyHor: [0.15, 0.2, 0.32], cloudCol: [0.11, 0.14, 0.22], haze: 0.36,
    hemiInt: 0.62, hemiCol: [0.5, 0.62, 0.86], hemiGround: [0.08, 0.09, 0.12],
    sunAz: 0.78, sunEl: 0.25, sunCol: [0.62, 0.74, 1.0], sunInt: 0.72,
    fogCol: [0.12, 0.16, 0.24], fogK: 0.95, rainVis: 1.0, rainCol: [0.66, 0.75, 0.92],
    refl: 1.0, shadow: 0.3, vig: 0.54, day: 0.14,
  }],
  // 0.54: cool rose-slate dawn break
  [0.54, {
    exp: 1.14, tint: [0.98, 0.99, 1.06], sat: 0.92,
    skyTop: [0.14, 0.2, 0.34], skyHor: [0.52, 0.42, 0.48], cloudCol: [0.32, 0.3, 0.36], haze: 0.55,
    hemiInt: 0.98, hemiCol: [0.68, 0.76, 0.9], hemiGround: [0.16, 0.16, 0.18],
    sunAz: 0.92, sunEl: 0.22, sunCol: [1.0, 0.78, 0.64], sunInt: 1.35,
    fogCol: [0.3, 0.28, 0.35], fogK: 0.82, rainVis: 1.05, rainCol: [0.76, 0.8, 0.9],
    refl: 0.88, shadow: 0.24, vig: 0.42, day: 0.52,
  }],
  // 0.72: overcast rainy daylight (high clarity PBR surface detail)
  [0.72, {
    exp: 1.24, tint: [0.98, 1.01, 1.04], sat: 0.8,
    skyTop: [0.28, 0.33, 0.4], skyHor: [0.52, 0.56, 0.61], cloudCol: [0.42, 0.46, 0.52], haze: 0.58,
    hemiInt: 1.35, hemiCol: [0.86, 0.9, 0.95], hemiGround: [0.22, 0.23, 0.25],
    sunAz: -0.28, sunEl: 0.72, sunCol: [0.94, 0.97, 1.0], sunInt: 1.65,
    fogCol: [0.44, 0.48, 0.53], fogK: 0.68, rainVis: 1.1, rainCol: [0.84, 0.88, 0.94],
    refl: 0.68, shadow: 0.18, vig: 0.26, day: 1.0,
  }],
  // 0.88: warm amber evening sunset
  [0.88, {
    exp: 1.12, tint: [1.04, 0.97, 0.95], sat: 0.92,
    skyTop: [0.13, 0.16, 0.26], skyHor: [0.56, 0.34, 0.24], cloudCol: [0.32, 0.23, 0.22], haze: 0.52,
    hemiInt: 1.0, hemiCol: [0.74, 0.68, 0.78], hemiGround: [0.18, 0.15, 0.14],
    sunAz: -0.98, sunEl: 0.2, sunCol: [1.0, 0.62, 0.36], sunInt: 1.45,
    fogCol: [0.32, 0.24, 0.25], fogK: 0.82, rainVis: 1.0, rainCol: [0.8, 0.74, 0.78],
    refl: 0.9, shadow: 0.24, vig: 0.4, day: 0.55,
  }],
  [1.0, {
    exp: 1.05, tint: [0.92, 0.95, 1.12], sat: 1.0,
    skyTop: [0.05, 0.08, 0.19], skyHor: [0.36, 0.22, 0.25], cloudCol: [0.2, 0.18, 0.28], haze: 0.48,
    hemiInt: 0.78, hemiCol: [0.48, 0.58, 0.82], hemiGround: [0.11, 0.1, 0.12],
    sunAz: -0.72, sunEl: 0.16, sunCol: [0.98, 0.58, 0.36], sunInt: 0.95,
    fogCol: [0.18, 0.17, 0.25], fogK: 0.92, rainVis: 0.95, rainCol: [0.64, 0.7, 0.86],
    refl: 1.0, shadow: 0.28, vig: 0.54, day: 0.25,
  }],
];

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixA = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t));

export function makeDayState(): DayState {
  return {
    exp: 1, tint: new THREE.Vector3(1, 1, 1), sat: 1,
    skyTop: new THREE.Vector3(), skyHor: new THREE.Vector3(), cloudCol: new THREE.Vector3(), haze: 0.35,
    hemiInt: 0.65, hemiCol: new THREE.Color(), hemiGround: new THREE.Color(0x18181c),
    sunDir: new THREE.Vector3(0.2, 0.5, -0.8).normalize(),
    sunCol: new THREE.Color(0x9ab0d8), sunInt: 0.8,
    fogCol: new THREE.Vector3(0.15, 0.17, 0.22), fogK: 1,
    rainVis: 1, rainCol: new THREE.Vector3(0.62, 0.68, 0.78),
    refl: 1, shadow: 0.3, vig: 0.54,
    lamp: 1, dayness: 0,
  };
}

function lampLevel(p: number, t: number) {
  const on = ease(Math.min(1, Math.max(0, (p - 0.01) / 0.05))) *
    (1 - ease(Math.min(1, Math.max(0, (p - 0.60) / 0.09)))) +
    ease(Math.min(1, Math.max(0, (p - 0.85) / 0.08)));
  const clampOn = Math.min(1, Math.max(0.08, on));
  const warm = p < 0.08 ? 1 - ease(Math.min(1, Math.max(0, (p - 0.01) / 0.07))) : 0;
  const n = Math.sin(t * 41.0) * Math.sin(t * 17.3 + 1.3) * Math.sin(t * 7.9);
  const stutter = n > 0.35 ? 0.38 : 1;
  return clampOn * (1 - warm * (1 - stutter));
}

export function evalDay(p: number, t: number, out: DayState): DayState {
  p = ((p % 1) + 1) % 1;
  let i = 0;
  while (i < KEYS.length - 2 && p >= KEYS[i + 1][0]) i++;
  const [p0, a] = KEYS[i];
  const [p1, b] = KEYS[i + 1];
  const u = ease(Math.min(1, Math.max(0, (p - p0) / (p1 - p0))));

  out.exp = mix(a.exp, b.exp, u);
  out.sat = mix(a.sat, b.sat, u);
  out.haze = mix(a.haze, b.haze, u);
  out.hemiInt = mix(a.hemiInt, b.hemiInt, u);
  out.fogK = mix(a.fogK, b.fogK, u);
  out.rainVis = mix(a.rainVis, b.rainVis, u);
  out.refl = mix(a.refl, b.refl, u);
  out.shadow = mix(a.shadow, b.shadow, u);
  out.vig = mix(a.vig, b.vig, u);
  out.dayness = mix(a.day, b.day, u);

  out.tint.fromArray(mixA(a.tint, b.tint, u));
  out.skyTop.fromArray(mixA(a.skyTop, b.skyTop, u));
  out.skyHor.fromArray(mixA(a.skyHor, b.skyHor, u));
  out.cloudCol.fromArray(mixA(a.cloudCol, b.cloudCol, u));
  out.fogCol.fromArray(mixA(a.fogCol, b.fogCol, u));
  out.rainCol.fromArray(mixA(a.rainCol, b.rainCol, u));

  const hc = mixA(a.hemiCol, b.hemiCol, u);
  out.hemiCol.setRGB(hc[0], hc[1], hc[2], THREE.SRGBColorSpace);
  const hg = mixA(a.hemiGround, b.hemiGround, u);
  out.hemiGround.setRGB(hg[0], hg[1], hg[2], THREE.SRGBColorSpace);

  const az = mix(a.sunAz, b.sunAz, u);
  const el = mix(a.sunEl, b.sunEl, u);
  const ce = Math.cos(el);
  out.sunDir.set(Math.sin(az) * ce, Math.sin(el), -Math.cos(az) * ce).normalize();
  const sc = mixA(a.sunCol, b.sunCol, u);
  out.sunCol.setRGB(sc[0], sc[1], sc[2], THREE.SRGBColorSpace);
  out.sunInt = mix(a.sunInt, b.sunInt, u);

  out.lamp = lampLevel(p, t);
  return out;
}
