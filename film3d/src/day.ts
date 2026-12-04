// Time-of-day cycle: dusk -> night -> pre-dawn -> overcast rainy day -> dusk.
// Pure function of a phase p in [0,1); every field is smoothly interpolated.
import * as THREE from "three";

export const CYCLE_SECONDS = 150; // full cycle: 2.5 minutes
export const START_PHASE = 0.1; // begin in late dusk, heading into night

export type DayState = {
  exp: number; tint: THREE.Vector3; sat: number; hi: number; hiThr: number; deWarm: number;
  skyK: number; skyTop: THREE.Vector3; skyHor: THREE.Vector3; haze: number;
  hemiInt: number; hemiCol: THREE.Color; fogCol: THREE.Vector3; fogK: number;
  rainVis: number; rainCol: THREE.Vector3; refl: number; shadow: number; vig: number;
  lamp: number; benchGain: THREE.Vector3; dayness: number;
};

type K = Omit<DayState, "lamp" | "benchGain" | "dayness" | "tint" | "skyTop" | "skyHor" | "hemiCol" | "fogCol" | "rainCol"> & {
  tint: number[]; skyTop: number[]; skyHor: number[]; hemiCol: number[]; fogCol: number[]; rainCol: number[]; day: number;
};

const KEYS: [number, K][] = [
  [0.0, { exp: 2.1, tint: [0.78, 0.88, 1.35], sat: 1.0, hi: 0.5, hiThr: 0.5, deWarm: 0.3, skyK: 0.75, skyTop: [0.04, 0.07, 0.17], skyHor: [0.42, 0.22, 0.2], haze: 0.3,
    hemiInt: 0.75, hemiCol: [0.54, 0.63, 0.82], fogCol: [0.3, 0.33, 0.45], fogK: 0.9, rainVis: 0.9, rainCol: [0.6, 0.65, 0.8], refl: 1, shadow: 0.2, vig: 0.58, day: 0.25 }],
  [0.2, { exp: 1.0, tint: [1, 1, 1], sat: 1.0, hi: 0, hiThr: 0.6, deWarm: 0, skyK: 0, skyTop: [0.1, 0.1, 0.12], skyHor: [0.2, 0.2, 0.22], haze: 0,
    hemiInt: 0.55, hemiCol: [0.72, 0.77, 0.84], fogCol: [0.47, 0.5, 0.55], fogK: 1, rainVis: 1, rainCol: [0.62, 0.68, 0.78], refl: 1, shadow: 0.32, vig: 0.62, day: 0 }],
  [0.38, { exp: 1.0, tint: [1, 1, 1], sat: 1.0, hi: 0, hiThr: 0.6, deWarm: 0, skyK: 0, skyTop: [0.1, 0.1, 0.12], skyHor: [0.2, 0.2, 0.22], haze: 0,
    hemiInt: 0.55, hemiCol: [0.72, 0.77, 0.84], fogCol: [0.47, 0.5, 0.55], fogK: 1, rainVis: 1, rainCol: [0.62, 0.68, 0.78], refl: 1, shadow: 0.32, vig: 0.62, day: 0 }],
  [0.52, { exp: 1.9, tint: [0.85, 0.98, 1.3], sat: 0.85, hi: 0.6, hiThr: 0.5, deWarm: 0.4, skyK: 0.7, skyTop: [0.05, 0.09, 0.2], skyHor: [0.5, 0.42, 0.52], haze: 0.35,
    hemiInt: 0.8, hemiCol: [0.62, 0.71, 0.87], fogCol: [0.4, 0.45, 0.58], fogK: 0.85, rainVis: 0.95, rainCol: [0.65, 0.7, 0.82], refl: 0.9, shadow: 0.2, vig: 0.5, day: 0.35 }],
  [0.68, { exp: 3.0, tint: [1.0, 1.04, 1.1], sat: 0.55, hi: 1.6, hiThr: 0.45, deWarm: 0.9, skyK: 1, skyTop: [0.34, 0.38, 0.44], skyHor: [0.56, 0.6, 0.64], haze: 0.5,
    hemiInt: 1.25, hemiCol: [0.87, 0.9, 0.94], fogCol: [0.62, 0.65, 0.69], fogK: 0.6, rainVis: 1.15, rainCol: [0.85, 0.89, 0.94], refl: 0.55, shadow: 0.08, vig: 0.25, day: 1 }],
  [0.85, { exp: 3.0, tint: [1.0, 1.04, 1.1], sat: 0.55, hi: 1.6, hiThr: 0.45, deWarm: 0.9, skyK: 1, skyTop: [0.34, 0.38, 0.44], skyHor: [0.56, 0.6, 0.64], haze: 0.5,
    hemiInt: 1.25, hemiCol: [0.87, 0.9, 0.94], fogCol: [0.62, 0.65, 0.69], fogK: 0.6, rainVis: 1.15, rainCol: [0.85, 0.89, 0.94], refl: 0.55, shadow: 0.08, vig: 0.25, day: 1 }],
  [1.0, { exp: 2.1, tint: [0.78, 0.88, 1.35], sat: 1.0, hi: 0.5, hiThr: 0.5, deWarm: 0.3, skyK: 0.75, skyTop: [0.04, 0.07, 0.17], skyHor: [0.42, 0.22, 0.2], haze: 0.3,
    hemiInt: 0.75, hemiCol: [0.54, 0.63, 0.82], fogCol: [0.3, 0.33, 0.45], fogK: 0.9, rainVis: 0.9, rainCol: [0.6, 0.65, 0.8], refl: 1, shadow: 0.2, vig: 0.58, day: 0.25 }],
];

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixA = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t));

export function makeDayState(): DayState {
  return {
    exp: 1, tint: new THREE.Vector3(1, 1, 1), sat: 1, hi: 0, hiThr: 0.6, deWarm: 0, skyK: 0,
    skyTop: new THREE.Vector3(), skyHor: new THREE.Vector3(), haze: 0, hemiInt: 0.55, hemiCol: new THREE.Color(),
    fogCol: new THREE.Vector3(0.47, 0.5, 0.55), fogK: 1, rainVis: 1, rainCol: new THREE.Vector3(0.62, 0.68, 0.78), refl: 1, shadow: 0.32, vig: 0.62,
    lamp: 1, benchGain: new THREE.Vector3(1, 1, 1), dayness: 0,
  };
}

/** Lamps: off by day, strike on at dusk with a little flicker, fade out as the day comes up. */
function lampLevel(p: number, t: number) {
  const on = ease(Math.min(1, Math.max(0, (p - 0.015) / 0.06))) * (1 - ease(Math.min(1, Math.max(0, (p - 0.57) / 0.09))));
  // flicker while they are still warming up (and a faint mains buzz after)
  const warm = p < 0.1 ? 1 - ease(Math.min(1, Math.max(0, (p - 0.015) / 0.085))) : 0;
  const n = Math.sin(t * 41.0) * Math.sin(t * 17.3 + 1.3) * Math.sin(t * 7.9);
  const stutter = n > 0.35 ? 0.35 : 1;
  return on * (1 - warm * (1 - stutter));
}

export function evalDay(p: number, t: number, out: DayState): DayState {
  p = ((p % 1) + 1) % 1;
  let i = 0;
  while (i < KEYS.length - 2 && p >= KEYS[i + 1][0]) i++;
  const [p0, a] = KEYS[i], [p1, b] = KEYS[i + 1];
  const u = ease(Math.min(1, Math.max(0, (p - p0) / (p1 - p0))));
  out.exp = mix(a.exp, b.exp, u); out.sat = mix(a.sat, b.sat, u); out.hi = mix(a.hi, b.hi, u); out.hiThr = mix(a.hiThr, b.hiThr, u);
  out.deWarm = mix(a.deWarm, b.deWarm, u); out.skyK = mix(a.skyK, b.skyK, u); out.haze = mix(a.haze, b.haze, u);
  out.hemiInt = mix(a.hemiInt, b.hemiInt, u); out.fogK = mix(a.fogK, b.fogK, u); out.rainVis = mix(a.rainVis, b.rainVis, u);
  out.refl = mix(a.refl, b.refl, u); out.shadow = mix(a.shadow, b.shadow, u); out.vig = mix(a.vig, b.vig, u);
  out.tint.fromArray(mixA(a.tint, b.tint, u)); out.skyTop.fromArray(mixA(a.skyTop, b.skyTop, u)); out.skyHor.fromArray(mixA(a.skyHor, b.skyHor, u));
  out.fogCol.fromArray(mixA(a.fogCol, b.fogCol, u)); out.rainCol.fromArray(mixA(a.rainCol, b.rainCol, u));
  const hc = mixA(a.hemiCol, b.hemiCol, u); out.hemiCol.setRGB(hc[0], hc[1], hc[2], THREE.SRGBColorSpace);
  out.dayness = mix(a.day, b.day, u);
  out.lamp = lampLevel(p, t);
  // the baked-in bench photo gets the same exposure + tint as the plate (slightly gentler)
  const g = 1 + (out.exp - 1) * 0.85;
  out.benchGain.set(g * out.tint.x, g * out.tint.y, g * out.tint.z);
  return out;
}
