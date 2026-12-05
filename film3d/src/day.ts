// Dynamic time-of-day lighting cycle:
// dusk -> deep night -> electric indigo pre-dawn -> overcast stormy day -> amber twilight -> dusk.
// Pure function of phase p in [0,1) and ambient time t.
import * as THREE from "three";

export const CYCLE_SECONDS = 84; // brisk enough to witness live lighting shifts
export const START_PHASE = 0.08; // start in moody late dusk transitioning into night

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
  benchGain: THREE.Vector3;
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
  // 0.00: moody blue-violet dusk with amber horizon glow
  [0.0, {
    exp: 1.18, tint: [0.88, 0.93, 1.18], sat: 1.02,
    skyTop: [0.04, 0.07, 0.16], skyHor: [0.32, 0.21, 0.24], cloudCol: [0.18, 0.16, 0.26], haze: 0.45,
    hemiInt: 0.72, hemiCol: [0.46, 0.56, 0.78], hemiGround: [0.1, 0.09, 0.11],
    sunAz: -0.65, sunEl: 0.18, sunCol: [0.95, 0.56, 0.36], sunInt: 0.65,
    fogCol: [0.17, 0.16, 0.24], fogK: 0.92, rainVis: 0.95, rainCol: [0.62, 0.68, 0.84],
    refl: 1.0, shadow: 0.26, vig: 0.56, day: 0.25,
  }],
  // 0.20: deep nocturnal street (sodium lamps dominate)
  [0.2, {
    exp: 0.96, tint: [0.96, 0.98, 1.05], sat: 0.98,
    skyTop: [0.02, 0.03, 0.06], skyHor: [0.09, 0.11, 0.16], cloudCol: [0.07, 0.08, 0.12], haze: 0.25,
    hemiInt: 0.48, hemiCol: [0.42, 0.5, 0.66], hemiGround: [0.06, 0.06, 0.08],
    sunAz: 0.35, sunEl: 0.42, sunCol: [0.45, 0.58, 0.85], sunInt: 0.38,
    fogCol: [0.09, 0.11, 0.15], fogK: 1.0, rainVis: 1.0, rainCol: [0.58, 0.66, 0.8],
    refl: 1.05, shadow: 0.34, vig: 0.62, day: 0.0,
  }],
  // 0.42: cold indigo midnight-to-predawn
  [0.42, {
    exp: 1.02, tint: [0.84, 0.94, 1.15], sat: 0.95,
    skyTop: [0.02, 0.04, 0.09], skyHor: [0.13, 0.18, 0.28], cloudCol: [0.09, 0.12, 0.2], haze: 0.35,
    hemiInt: 0.58, hemiCol: [0.48, 0.59, 0.82], hemiGround: [0.07, 0.08, 0.11],
    sunAz: 0.72, sunEl: 0.28, sunCol: [0.52, 0.68, 0.98], sunInt: 0.55,
    fogCol: [0.12, 0.16, 0.24], fogK: 0.95, rainVis: 1.0, rainCol: [0.62, 0.72, 0.9],
    refl: 1.0, shadow: 0.3, vig: 0.58, day: 0.1,
  }],
  // 0.56: dawn break — cool slate sky, rose-gold horizon
  [0.56, {
    exp: 1.24, tint: [0.95, 0.99, 1.1], sat: 0.9,
    skyTop: [0.11, 0.16, 0.28], skyHor: [0.46, 0.39, 0.48], cloudCol: [0.28, 0.27, 0.34], haze: 0.55,
    hemiInt: 0.88, hemiCol: [0.64, 0.72, 0.88], hemiGround: [0.14, 0.14, 0.17],
    sunAz: 0.95, sunEl: 0.22, sunCol: [0.98, 0.76, 0.66], sunInt: 0.85,
    fogCol: [0.28, 0.28, 0.36], fogK: 0.82, rainVis: 1.05, rainCol: [0.74, 0.78, 0.88],
    refl: 0.85, shadow: 0.22, vig: 0.44, day: 0.45,
  }],
  // 0.74: silver overcast rainy day
  [0.74, {
    exp: 1.45, tint: [0.98, 1.01, 1.05], sat: 0.72,
    skyTop: [0.26, 0.31, 0.37], skyHor: [0.48, 0.52, 0.57], cloudCol: [0.38, 0.42, 0.47], haze: 0.6,
    hemiInt: 1.22, hemiCol: [0.84, 0.88, 0.93], hemiGround: [0.2, 0.21, 0.23],
    sunAz: -0.2, sunEl: 0.68, sunCol: [0.92, 0.95, 1.0], sunInt: 1.05,
    fogCol: [0.42, 0.45, 0.5], fogK: 0.68, rainVis: 1.12, rainCol: [0.84, 0.88, 0.94],
    refl: 0.62, shadow: 0.14, vig: 0.3, day: 1.0,
  }],
  // 0.88: late afternoon storm clouds -> sunset
  [0.88, {
    exp: 1.32, tint: [1.03, 0.96, 0.98], sat: 0.88,
    skyTop: [0.14, 0.17, 0.24], skyHor: [0.48, 0.32, 0.26], cloudCol: [0.28, 0.23, 0.24], haze: 0.5,
    hemiInt: 0.96, hemiCol: [0.72, 0.7, 0.78], hemiGround: [0.16, 0.14, 0.15],
    sunAz: -0.95, sunEl: 0.24, sunCol: [1.0, 0.66, 0.42], sunInt: 0.95,
    fogCol: [0.3, 0.25, 0.28], fogK: 0.82, rainVis: 1.0, rainCol: [0.76, 0.74, 0.8],
    refl: 0.82, shadow: 0.2, vig: 0.42, day: 0.55,
  }],
  [1.0, {
    exp: 1.18, tint: [0.88, 0.93, 1.18], sat: 1.02,
    skyTop: [0.04, 0.07, 0.16], skyHor: [0.32, 0.21, 0.24], cloudCol: [0.18, 0.16, 0.26], haze: 0.45,
    hemiInt: 0.72, hemiCol: [0.46, 0.56, 0.78], hemiGround: [0.1, 0.09, 0.11],
    sunAz: -0.65, sunEl: 0.18, sunCol: [0.95, 0.56, 0.36], sunInt: 0.65,
    fogCol: [0.17, 0.16, 0.24], fogK: 0.92, rainVis: 0.95, rainCol: [0.62, 0.68, 0.84],
    refl: 1.0, shadow: 0.26, vig: 0.56, day: 0.25,
  }],
];

const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixA = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t));

export function makeDayState(): DayState {
  return {
    exp: 1, tint: new THREE.Vector3(1, 1, 1), sat: 1,
    skyTop: new THREE.Vector3(), skyHor: new THREE.Vector3(), cloudCol: new THREE.Vector3(), haze: 0.35,
    hemiInt: 0.55, hemiCol: new THREE.Color(), hemiGround: new THREE.Color(0x16161a),
    sunDir: new THREE.Vector3(0.2, 0.5, -0.8).normalize(),
    sunCol: new THREE.Color(0x9ab0d8), sunInt: 0.6,
    fogCol: new THREE.Vector3(0.15, 0.17, 0.22), fogK: 1,
    rainVis: 1, rainCol: new THREE.Vector3(0.62, 0.68, 0.78),
    refl: 1, shadow: 0.32, vig: 0.6,
    lamp: 1, benchGain: new THREE.Vector3(1, 1, 1), dayness: 0,
  };
}

/** Lamps: off during bright overcast day, strike on with subtle warm-up flicker at dusk. */
function lampLevel(p: number, t: number) {
  const on = ease(Math.min(1, Math.max(0, (p - 0.01) / 0.05))) *
    (1 - ease(Math.min(1, Math.max(0, (p - 0.61) / 0.09)))) +
    ease(Math.min(1, Math.max(0, (p - 0.87) / 0.08)));
  const clampOn = Math.min(1, Math.max(0.12, on)); // keep dim ambient streetlamp glow even at overcast twilight
  const warm = p < 0.09 ? 1 - ease(Math.min(1, Math.max(0, (p - 0.01) / 0.08))) : 0;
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
  const g = 0.88 + (out.exp - 1) * 0.72;
  out.benchGain.set(g * out.tint.x, g * out.tint.y, g * out.tint.z);
  return out;
}
