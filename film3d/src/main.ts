import * as THREE from "three";
import { SHOTS, DURATION, shotAt, energyAt, smooth } from "../../src/film/cut";
import { refCam, LOOK_TARGET, PHOTO_HFOV, PHOTO_VFOV, FOV_V, CAM_H } from "./geo";
import { Stage } from "./scene";
import { viewIsClean, viewWhy } from "./view";
import { makeNoiseTexture } from "./noise";
import { CYCLE_SECONDS, START_PHASE, evalDay, makeDayState } from "./day";
import { createTrailer } from "./trailer";

declare const __BUILD__: string;
const V = `?v=${__BUILD__}`;
const qs = new URLSearchParams(location.search);
const MANUAL = qs.has("manual");
const FIXED_DPR = qs.has("fixed");
const IS_TRAILER = qs.has("trailer");
const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const MAX_DPR = 2.25;

// ---------------- renderer ----------------
const canvas = document.getElementById("gl") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance",
  alpha: false,
  stencil: false,
  preserveDrawingBuffer: IS_TRAILER,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// lamps and bench never move: render the shadow map once, not every frame
renderer.shadowMap.autoUpdate = false;
renderer.autoClear = false;
let dpr = Math.min(window.devicePixelRatio || 1, FIXED_DPR ? MAX_DPR : MAX_DPR);
renderer.setPixelRatio(dpr);

const camera = new THREE.PerspectiveCamera(FOV_V, 1, 0.05, 200);

// ---------------- state ----------------
const S = {
  t: 0, // SONG position (s): only advances while the audio plays (or when scrubbed)
  fx: 0, // AMBIENT clock (s): camera idle drift, weather, time of day; independent of the song
  playing: false,
  // director (auto camera), smoothed track
  cx: 0, cy: 0, cs: 1,
  // user orbit, applied 1:1 while dragging
  yaw: 0, pitch: 0, zoom: 1,
  vYaw: 0, vPitch: 0,
  hoverX: 0, hoverY: 0, hx: 0, hy: 0,
  lastInput: -1e9,
  touched: false, // user has interacted: with the song off the camera is theirs until play
  driftT: 0,
  manualFrostAt: -1e9,
  mix: 0, // how much the song (shots, energy, frost) drives the look: 0 = ambient only, 1 = song playing
  dayShift: 0, // seconds the user has scrubbed the time of day
  phase: START_PHASE,
  lim: { yawLo: 0.5, yawHi: 0.5, pitchLo: 0.22, pitchHi: 0.22, zmin: 1 },
  limAt: -1e9,
  limSig: "",
  shown: { yaw: 0, pitch: 0, zoom: 1 },
  dragging: false,
  lat: [] as number[],
  pendingInput: 0,
  frames: 0,
  frost: 0,
  fpsEMA: 60,
  frameMs: 16,
};
(window as any).__S = S;

// ---------------- audio (optional) ----------------
const audio = document.getElementById("song") as HTMLAudioElement;
audio.src = `/media/its-horrible.mp3${V}`;
audio.preload = "auto";
// The dev server has no HTTP Range support, which makes <audio> unseekable (pause/resume snaps back to 0:00, and iOS
// is picky). Load the track into memory once and play it from a blob: URL, which is always seekable.
fetch(`/media/its-horrible.mp3${V}`)
  .then((r) => r.blob())
  .then((b) => {
    if (S.playing || audio.currentTime > 0.1) return;
    audio.src = URL.createObjectURL(b);
    audio.load();
  })
  .catch(() => {});

// ---------------- load + build ----------------
const loader = new THREE.TextureLoader();
const load = (u: string) =>
  new Promise<THREE.Texture>((res, rej) => loader.load(u + V, res, undefined, rej));
let stage: Stage;

async function boot() {
  const [bg, chair] = await Promise.all([load("/scenes/wide-bg.jpg"), load("/scenes/chair.png")]);
  bg.colorSpace = chair.colorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  bg.anisotropy = maxAniso;
  chair.anisotropy = maxAniso;
  chair.generateMipmaps = true;
  // environment for wet speculars: the plate itself wrapped as a reflection probe
  const pm = new THREE.PMREMGenerator(renderer);
  const envSrc = bg.clone();
  envSrc.mapping = THREE.EquirectangularReflectionMapping;
  envSrc.needsUpdate = true;
  const env = pm.fromEquirectangular(envSrc).texture;
  pm.dispose();
  const noise = makeNoiseTexture();
  stage = new Stage({ bg, chair, env, noise }, { mobile: isTouch || Boolean(trailer?.isCapturing()) });
  stage.scene.environment = env;
  stage.scene.background = new THREE.Color(0x0b0d10);
  resize();
  stage.prewarm(renderer, camera);
  renderer.shadowMap.needsUpdate = true;
  document.body.classList.add("ready");
  showUI(3500);
  if (!MANUAL && !trailer?.isCapturing()) requestAnimationFrame(loop);
}

// ---------------- sizing + adaptive DPR ----------------
let W = 1, H = 1;
let exportSize: { w: number; h: number } | null = null;
function resize() {
  W = exportSize ? exportSize.w : window.innerWidth;
  H = exportSize ? exportSize.h : window.innerHeight;
  renderer.setPixelRatio(exportSize ? 1 : dpr);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
let slowFor = 0, fastFor = 0, frostLow = false, frostWas = false;
function adapt(dt: number) {
  if (FIXED_DPR || MANUAL || exportSize) return;
  S.frameMs += (dt * 1000 - S.frameMs) * 0.08;
  if (S.frameMs > 34) { slowFor += dt; fastFor = 0; } else if (S.frameMs < 18) { fastFor += dt; slowFor = 0; } else { slowFor = 0; fastFor = 0; }
  if (S.frost > 0.14) frostLow = true; else if (S.frost < 0.03) frostLow = false;
  const full = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const floorDpr = Math.min(full, 1.25);
  const cap = frostLow ? Math.max(floorDpr, full * 0.85) : full;
  if (dpr > cap + 0.01) { dpr = cap; resize(); }
  else if (frostWas && !frostLow && dpr < full) { dpr = full; resize(); }
  frostWas = frostLow;
  if (slowFor > 1.2 && dpr > floorDpr) { dpr = Math.max(floorDpr, dpr - 0.15); slowFor = 0; resize(); }
  else if (fastFor > 3 && dpr < cap) { dpr = Math.min(cap, dpr + 0.15); fastFor = 0; resize(); }
}

// ---------------- camera pose (pure) + viewport clamp ----------------
// The auto camera, drift, user orbit and zoom all go through computePose(); the clamp
// below tests the *actual frustum* against the plate's extent for the current aspect
// ratio, so zoom-out / orbit / auto moves can never reveal the void.
type Pose = { cx: number; cy: number; cs: number; drift: number; yaw: number; pitch: number; zoom: number; hx: number; hy: number; shake: number };
const scratch = new THREE.PerspectiveCamera(FOV_V, 1, 0.05, 200);
const tgtV = new THREE.Vector3(), posV = new THREE.Vector3(), offV = new THREE.Vector3(), rightV = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function computePose(cam: THREE.PerspectiveCamera, P: Pose) {
  const port = THREE.MathUtils.clamp((1 - camera.aspect) / 0.55, 0, 1);
  tgtV.copy(LOOK_TARGET);
  tgtV.x += -P.cx * 0.05 * (1 - 0.35 * port);
  tgtV.y += P.cy * 0.022 - 0.28 * port;
  const c = P.drift;
  posV.set(
    P.cx * 0.09 + Math.sin(c * 0.29) * 0.22 + Math.sin(c * 0.71) * 0.04,
    CAM_H + 0.08 * port - P.cy * 0.02 + Math.sin(c * 0.23) * 0.06,
    -(P.cs - 1) * 0.9 + Math.sin(c * 0.17) * 0.18 + 0.85 * port,
  );
  posV.x += Math.sin(c * 23.1) * 0.004 * P.shake;
  posV.y += Math.sin(c * 19.7) * 0.004 * P.shake;
  offV.copy(posV).sub(tgtV);
  offV.applyAxisAngle(UP, P.yaw + P.hx * 0.06);
  rightV.set(offV.z, 0, -offV.x).normalize();
  offV.applyAxisAngle(rightV, -(P.pitch + P.hy * 0.03));
  cam.position.copy(tgtV).add(offV);
  if (cam.position.y < 0.25) cam.position.y = 0.25;
  cam.lookAt(tgtV);
  const push = 1 + (P.cs - 1) * (1 - 0.65 * port);
  let vf = (FOV_V * (1 + 0.40 * port)) / (push * P.zoom);
  const hfMax = PHOTO_HFOV * 1.05;
  vf = Math.min(vf, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfMax / 2) / camera.aspect)));
  cam.fov = vf;
  cam.aspect = camera.aspect;
  cam.updateProjectionMatrix();
}
const okPose = (P: Pose) => { computePose(scratch, P); return viewIsClean(scratch); };
const YCAP = 0.55, PCAP = 0.24;
/** Largest x in [0,cap] for which f holds (f(0) is assumed true). */
function reach(f: (x: number) => boolean, cap: number) {
  if (f(cap)) return cap;
  let lo = 0, hi = cap;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; }
  return lo;
}
function solveLimits(base: Pose) {
  const L = S.lim;
  const neutral = { ...base, yaw: 0, pitch: 0, hx: 0, hy: 0, shake: 0 };
  // smallest zoom (widest view) that still sits inside the content
  let zmin = 0.35;
  if (!okPose({ ...neutral, zoom: zmin })) {
    let lo = zmin, hi = 4;
    for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (okPose({ ...neutral, zoom: m })) hi = m; else lo = m; }
    zmin = hi;
  }
  L.zmin = zmin;
  const z = Math.max(base.zoom, zmin);
  const at = { ...neutral, zoom: z };
  L.yawHi = reach((y) => okPose({ ...at, yaw: y }), YCAP);
  L.yawLo = reach((y) => okPose({ ...at, yaw: -y }), YCAP);
  L.pitchHi = reach((y) => okPose({ ...at, pitch: y }), PCAP);
  L.pitchLo = reach((y) => okPose({ ...at, pitch: -y }), PCAP);
}
/** Linear up to 80% of the limit, then eases into it: a soft wall that never exceeds the limit. */
function soft(v: number, L: number) {
  if (L <= 1e-4) return 0;
  const a = Math.abs(v), k = 0.8 * L;
  if (a <= k) return v;
  return Math.sign(v) * (k + (L - k) * Math.tanh((a - k) / (L - k)));
}
const clampSigned = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(-lo, v));
const smax0 = (x: number) => (x + Math.sqrt(x * x + 0.0016)) / 2;

// ---------------- the director ----------------
// Shot-driven moves come from the SONG (cut.ts) and apply only while it plays; otherwise the
// camera just idles. With the song off, once the user has touched, the camera is theirs.
let limTimer = 0;
function direct(dt: number) {
  const t = S.t;
  const sh = shotAt(t);
  const held = !S.playing && S.touched;
  const u = smooth((t - sh.t0) / Math.max(0.001, sh.t1 - sh.t0));
  const tx = S.playing ? sh.x0 + (sh.x1 - sh.x0) * u : 0;
  const ty = S.playing ? sh.y0 + (sh.y1 - sh.y0) * u : 0;
  const ts = S.playing ? sh.s0 + (sh.s1 - sh.s0) * u : 1;
  const kp = 1 - Math.exp(-dt / 0.55), kz = 1 - Math.exp(-dt / 0.7);
  if (!held) {
    S.cx += (tx - S.cx) * kp;
    S.cy += (ty - S.cy) * kp;
    S.cs += (ts - S.cs) * kz;
    S.driftT += dt * (S.playing ? 1 : 0.5);
  }
  const shot = held ? 0 : energyAt(t) * S.mix;
  const hk = 1 - Math.exp(-dt / 0.08);
  if (!held) {
    S.hx += (S.hoverX - S.hx) * hk;
    S.hy += (S.hoverY - S.hy) * hk;
  }
  const base: Pose = { cx: S.cx, cy: S.cy, cs: S.cs, drift: S.driftT, yaw: 0, pitch: 0, zoom: S.zoom, hx: S.hx, hy: S.hy, shake: shot };
  // limits are re-solved ~8x/second (they change slowly); the final check below runs every frame
  limTimer -= dt;
  const sig = `${W}x${H}`;
  if (limTimer <= 0 || sig !== S.limSig) { solveLimits(base); limTimer = 0.12; S.limSig = sig; }
  const L = S.lim;
  const zE = L.zmin * (1 + smax0(Math.max(S.zoom, 0.01) / L.zmin - 1));
  let yawD = soft(clampSigned(S.yaw, L.yawLo * 1.5, L.yawHi * 1.5), S.yaw >= 0 ? L.yawHi : L.yawLo);
  let pitchD = soft(clampSigned(S.pitch, L.pitchLo * 1.5, L.pitchHi * 1.5), S.pitch >= 0 ? L.pitchHi : L.pitchLo);
  const P: Pose = { ...base, yaw: yawD, pitch: pitchD, zoom: Math.max(zE, Math.min(S.zoom, zE)) };
  P.zoom = Math.max(zE, L.zmin);
  // joint safety (corners of the orbit box, hover, shake, a stale limit): shrink toward neutral
  if (!okPose(P)) {
    const k = reach((x) => okPose({ ...P, yaw: yawD * x, pitch: pitchD * x }), 1);
    P.yaw = yawD * k; P.pitch = pitchD * k;
    let g = 0;
    while (!okPose(P) && g++ < 24) { P.hx *= 0.5; P.hy *= 0.5; P.shake = 0; P.zoom *= 1.05; }
  }
  computePose(camera, P);
  S.shown = { yaw: P.yaw, pitch: P.pitch, zoom: P.zoom };
  return shot;
}

function rubber(v: number, max: number) {
  const a = Math.abs(v);
  if (a <= max) return v;
  return Math.sign(v) * (max + (a - max) * 0.25);
}

// ---------------- frost envelopes ----------------
function frostAuto(t: number) {
  const f = SHOTS.find((x) => x.frost);
  if (!f) return 0;
  // starts 1 s before the shot, peaks mid-shot, thaws out ~1.5 s after it
  const grow = smooth((t - (f.t0 - 1.0)) / 2.8);
  const thaw = 1 - smooth((t - (f.t1 - 0.8)) / 2.4);
  return grow * thaw;
}
function frostManual(age: number) {
  if (age < 0) return 0;
  return smooth(age / 3.0) * (1 - smooth((age - 5.5) / 3.5));
}
function triggerFreeze() {
  S.manualFrostAt = S.fx;
  if ("vibrate" in navigator) navigator.vibrate?.(12);
}
let manualBassAt = -100;

// ---------------- beat-drop pulse (exact <110Hz heavy bass slam timestamps from its-horrible.mp3) ----------------
const BEAT_DROPS: [number, number][] = [
  [28.34, 0.90],
  [31.82, 0.92],
  [34.04, 0.95],
  [35.36, 1.00],
  [37.57, 1.00],
];
function beatDropAt(t: number): { pulse: number; sub: number; beatAge: number; beatAmp: number } {
  if (t < 28.25 || t > 39.2) return { pulse: 0, sub: 0, beatAge: 9, beatAmp: 0 };
  let peak = 0;
  let sub = 0;
  let minAge = 9;
  let minAmp = 0;
  for (const [bt, amp] of BEAT_DROPS) {
    const age = t - bt;
    if (age >= -0.008 && age < 1.15) {
      const a = Math.max(0, age + 0.008);
      if (a < minAge) {
        minAge = a;
        minAmp = amp;
      }
      const env = smooth(a / 0.012) * Math.exp(-a * 5.2) * amp;
      if (env > peak) peak = env;
      sub += env * Math.sin(a * 115.0 + 0.4);
    }
  }
  return {
    pulse: Math.min(1, peak),
    sub: Math.max(-1, Math.min(1, sub)),
    beatAge: minAge,
    beatAmp: minAmp,
  };
}

// ---------------- frame ----------------
const dayState = makeDayState();
let last = performance.now();
function frame(dt: number) {
  dt = Math.min(dt, 0.1);
  trailer?.beforeFrame(dt);
  S.fx += dt;
  // Tight 60fps PLL song clock locked cleanly to audio.currentTime (or fixed-dt step during headless capture)
  if (S.playing) {
    if (trailer?.isCapturing()) {
      S.t += dt;
    } else if (!audio.paused) {
      const ct = audio.currentTime;
      const err = ct - S.t;
      if (Math.abs(err) > 0.05) S.t = ct;
      else S.t += dt + err * Math.min(1, dt * 15);
    }
  }
  S.mix += ((S.playing ? 1 : 0) - S.mix) * (1 - Math.exp(-dt / (S.playing ? 0.25 : 0.9)));
  // inertia only after release; idle -> drift back to the director's framing (only while playing)
  const L = S.lim;
  if (!S.dragging) {
    const k = Math.exp(-dt / 0.35);
    S.yaw += S.vYaw * dt;
    S.pitch += S.vPitch * dt;
    S.vYaw *= k;
    S.vPitch *= k;
    const sk = 1 - Math.exp(-dt / 0.18);
    if (S.yaw > L.yawHi) { S.yaw += (L.yawHi - S.yaw) * sk; S.vYaw *= 0.5; }
    if (S.yaw < -L.yawLo) { S.yaw += (-L.yawLo - S.yaw) * sk; S.vYaw *= 0.5; }
    if (S.pitch > L.pitchHi) { S.pitch += (L.pitchHi - S.pitch) * sk; S.vPitch *= 0.5; }
    if (S.pitch < -L.pitchLo) { S.pitch += (-L.pitchLo - S.pitch) * sk; S.vPitch *= 0.5; }
    if (pointers.size < 2 && S.zoom < L.zmin) S.zoom += (L.zmin - S.zoom) * sk;
    const idle = (performance.now() - S.lastInput) / 1000;
    if (idle > 2.5 && S.playing) { // ease back to the cinematic framing only while the song plays
      const r = 1 - Math.exp(-dt / 1.6);
      S.yaw -= S.yaw * r;
      S.pitch -= S.pitch * r;
      if (idle > 6) S.zoom += (1 - S.zoom) * r;
    }
  }
  const shot = direct(dt);
  const sh = shotAt(S.t);
  // ---- time of day on the ambient clock ----
  S.phase = ((START_PHASE + (S.fx + S.dayShift) / CYCLE_SECONDS) % 1 + 1) % 1;
  evalDay(S.phase, S.fx, dayState);
  // ---- weather: ambient wander, blended toward the song's shots while it plays ----
  const ambRain = 0.46 + 0.1 * Math.sin(S.fx * 0.11) + 0.05 * Math.sin(S.fx * 0.37);
  const songRain = Math.min(1, sh.rain * 1.15 + energyAt(S.t) * 0.25);
  const rain0 = ambRain + (songRain - ambRain) * S.mix;
  const energy = 0.12 + (energyAt(S.t) - 0.12) * S.mix;
  // frost: song's freeze shot (only while it plays) + long-press freeze any time
  const frost = Math.max(frostAuto(S.t) * S.mix, frostManual(S.fx - S.manualFrostAt), (window as any).__frostForce ?? 0);
  S.frost = frost;
  const rain = Math.max(rain0, 0.3 * frost);
  const beat = beatDropAt(S.t);
  const tapAge = S.fx - manualBassAt;
  const tapActive = tapAge >= 0 && tapAge < 0.75;
  const tapPulse = tapActive ? smooth(tapAge / 0.012) * Math.exp(-tapAge * 6.0) : 0;
  const tapSub = tapActive ? tapPulse * Math.sin(tapAge * 115.0 + 0.4) : 0;
  const useTap = tapActive && (!S.playing || tapAge < beat.beatAge);
  const pulse = Math.max(beat.pulse * S.mix, tapPulse);
  const sub = Math.abs(tapSub) > Math.abs(beat.sub * S.mix) ? tapSub : beat.sub * S.mix;
  const beatAge = useTap ? tapAge : (S.mix > 0.1 ? beat.beatAge : 9);
  stage.update({ t: S.fx, rain, frost, energy, pulse, sub, beatAge, dt }, dayState, camera.aspect);
  void shot;
  renderer.clear();
  renderer.render(stage.scene, camera);
  renderer.render(stage.overlay, stage.overlayCam);
  trailer?.afterRender();
  if (S.pendingInput) {
    S.lat.push(performance.now() - S.pendingInput);
    if (S.lat.length > 200) S.lat.shift();
    S.pendingInput = 0;
  }
  S.frames++;
  S.fpsEMA += (1 / Math.max(dt, 1e-3) - S.fpsEMA) * 0.05;
  updateUI();
}
function loop(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  adapt(dt);
  frame(dt);
  requestAnimationFrame(loop);
}

// ---------------- input: pointer events, respond on pointerdown ----------------
const ndc = new THREE.Vector2();
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function burstAt(x: number, y: number) {
  ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(stage.bench, false)[0];
  let p: THREE.Vector3 | null = hit ? new THREE.Vector3(hit.point.x, 0, hit.point.z) : null;
  if (hit) manualBassAt = S.fx;
  if (!p) {
    p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(ground, p) || p.distanceTo(camera.position) > 14) {
      p = ray.ray.at(6, new THREE.Vector3());
    }
  }
  stage.burst(p, S.fx);
}

const pointers = new Map<number, { x: number; y: number }>();
let lpTimer = 0;
let lpStart: { x: number; y: number } | null = null;
let drag = { x: 0, y: 0, yaw: 0, pitch: 0, hist: [] as { t: number; x: number; y: number }[] };
let pinch = { d: 0, zoom: 1, mx0: 0, mxPrev: 0, mode: 0 as 0 | 1 | 2 }; // mode: 0 undecided, 1 pinch-zoom, 2 two-finger swipe = scrub time of day
const stageEl = document.getElementById("stage")!;

function radPerPx() {
  // 1:1 feel: a full-width swipe turns the view by ~1.4x its horizontal FOV
  const vf = THREE.MathUtils.degToRad(camera.fov);
  const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  return (hf * 1.4) / W;
}

stageEl.addEventListener(
  "pointerdown",
  (e) => {
    e.preventDefault();
    stageEl.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    S.lastInput = performance.now();
    S.touched = true; // from now on, with the song off, the camera stays where the user leaves it
    S.pendingInput = e.timeStamp || performance.now();
    showUI();
    if (pointers.size === 1) {
      // long-press (hold still ~0.5 s) = freeze the street
      clearTimeout(lpTimer);
      lpStart = { x: e.clientX, y: e.clientY };
      lpTimer = window.setTimeout(() => { if (pointers.size === 1 && lpStart) triggerFreeze(); }, 520);
      S.dragging = true;
      S.vYaw = S.vPitch = 0; // finger down stops inertia immediately
      drag = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, hist: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] };
      burstAt(e.clientX, e.clientY); // instant tap feedback, same frame
      if (MANUAL) frame(0);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const mx = (a.x + b.x) / 2;
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: S.zoom, mx0: mx, mxPrev: mx, mode: 0 };
      clearTimeout(lpTimer); lpStart = null;
    }
  },
  { passive: false },
);
stageEl.addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse" && !pointers.has(e.pointerId)) {
      S.hoverX = (e.clientX / W) * 2 - 1;
      S.hoverY = (e.clientY / H) * 2 - 1;
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    e.preventDefault();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    S.lastInput = performance.now();
    if (lpStart && Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 9) { clearTimeout(lpTimer); lpStart = null; }
    if (!S.pendingInput) S.pendingInput = e.timeStamp || performance.now();
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const ratio = pinch.d > 0 ? d / pinch.d : 1;
      if (pinch.mode === 0) {
        // decide once: fingers moving together sideways (distance steady) = time-of-day scrub; otherwise pinch-zoom
        if (Math.abs(Math.log(ratio)) > 0.1) pinch.mode = 1;
        else if (Math.abs(mx - pinch.mx0) > 14) { pinch.mode = 2; pinch.mxPrev = mx; }
      }
      if (pinch.mode === 1) S.zoom = Math.min(2.4, Math.max(0.35, pinch.zoom * ratio));
      else if (pinch.mode === 2) { S.dayShift += ((mx - pinch.mxPrev) / W) * CYCLE_SECONDS * 0.5; pinch.mxPrev = mx; }
      return;
    }
    // direct manipulation: no smoothing while the finger is down
    const k = radPerPx();
    const L = S.lim;
    const ry = drag.yaw - (e.clientX - drag.x) * k, rp = drag.pitch + (e.clientY - drag.y) * k * 0.6;
    S.yaw = ry >= 0 ? rubber(ry, L.yawHi) : -rubber(-ry, L.yawLo);
    S.pitch = rp >= 0 ? rubber(rp, L.pitchHi) : -rubber(-rp, L.pitchLo);
    drag.hist.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (drag.hist.length > 8) drag.hist.shift();
  },
  { passive: false },
);
function endPointer(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  clearTimeout(lpTimer); lpStart = null;
  S.lastInput = performance.now();
  if (pointers.size === 0) {
    S.dragging = false;
    // release velocity from the last ~80 ms of motion -> inertia
    const recent = drag.hist.filter((p) => e.timeStamp - p.t < 70);
    const h = recent.length >= 2 ? recent : drag.hist.slice(-2);
    if (h.length >= 2) {
      const a = h[0], b = h[h.length - 1];
      const dts = Math.max(0.008, (b.t - a.t) / 1000);
      const k = radPerPx();
      S.vYaw = Math.max(-2.5, Math.min(2.5, (-(b.x - a.x) * k) / dts));
      S.vPitch = Math.max(-1.2, Math.min(1.2, ((b.y - a.y) * k * 0.6) / dts));
    }
  } else if (pointers.size === 1) {
    const [p] = [...pointers.values()];
    drag = { x: p.x, y: p.y, yaw: S.yaw, pitch: S.pitch, hist: [] };
  }
}
stageEl.addEventListener("pointerup", endPointer);
stageEl.addEventListener("pointercancel", endPointer);
stageEl.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { S.hoverX = S.hoverY = 0; } });
stageEl.addEventListener("wheel", (e) => {
  e.preventDefault();
  S.zoom = Math.min(2.4, Math.max(0.35, S.zoom * Math.exp(-e.deltaY * 0.0015)));
  S.lastInput = performance.now();
  S.touched = true;
}, { passive: false });
// iOS: block page gestures (double-tap zoom / rubber-banding)
document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturestart", (e) => e.preventDefault());

// ---------------- UI: subtle play control, scrub line, lyric ----------------
const ui = document.getElementById("ui")!;
const btn = document.getElementById("play")!;
const bar = document.getElementById("bar")!;
const fill = document.getElementById("fill")!;
const lyricEl = document.getElementById("lyric")!;
let uiTimer = 0;
function showUI(ms = 2500) {
  ui.classList.add("show");
  clearTimeout(uiTimer);
  uiTimer = window.setTimeout(() => ui.classList.remove("show"), ms);
}
function setPlayingUI(p: boolean) {
  btn.classList.toggle("on", p);
  btn.setAttribute("aria-label", p ? "Pause" : "Play");
  document.body.classList.toggle("playing", p);
}
async function startAudio() {
  if (S.playing) return;
  try {
    if (S.t > DURATION - 0.5) S.t = 0; // finished -> start over
    audio.currentTime = S.t;
    S.playing = true; // optimistic, reverted on failure
    setPlayingUI(true);
    await audio.play();
  } catch {
    S.playing = false;
    setPlayingUI(false);
  }
}
function stopAudio() {
  S.touched = true; // pausing leaves the camera exactly where it is
  S.playing = false;
  audio.pause();
  setPlayingUI(false);
}
let btnDown = false;
btn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  showUI();
  btnDown = true;
  // Mouse: act now. Touch: browsers only grant audio on pointerup/touchend, so
  // flip the icon immediately and start playback on release.
  if (S.playing) { stopAudio(); btnDown = false; return; }
  setPlayingUI(true);
  if (e.pointerType === "mouse") { btnDown = false; startAudio(); }
}, { passive: false });
btn.addEventListener("pointerup", (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (btnDown) { btnDown = false; startAudio(); }
});
btn.addEventListener("pointercancel", () => { if (btnDown) { btnDown = false; setPlayingUI(S.playing); } });
btn.addEventListener("click", (e) => {
  e.preventDefault();
  if (e.detail === 0) {
    showUI();
    if (S.playing) stopAudio();
    else startAudio();
  }
});
audio.addEventListener("ended", () => { stopAudio(); S.t = 0; });
audio.addEventListener("pause", () => { if (S.playing && !audio.ended) { S.touched = true; S.playing = false; setPlayingUI(false); } });

function seekRatio(u: number) {
  const clamped = Math.min(1, Math.max(0, u));
  S.t = clamped * DURATION;
  if (S.playing) audio.currentTime = S.t;
  if (!(!S.playing && S.touched)) S.cx = S.cy = 0; // director re-settles (not while the user holds the camera)
  showUI();
}
function scrubTo(x: number) {
  const r = bar.getBoundingClientRect();
  seekRatio((x - r.left) / r.width);
}
let scrubbing = false;
bar.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); scrubbing = true; bar.setPointerCapture(e.pointerId); scrubTo(e.clientX); }, { passive: false });
bar.addEventListener("pointermove", (e) => { if (scrubbing) scrubTo(e.clientX); });
bar.addEventListener("pointerup", () => { scrubbing = false; });
bar.addEventListener("pointercancel", () => { scrubbing = false; });
bar.addEventListener("keydown", (e) => {
  let nextT: number | null = null;
  if (e.key === "ArrowLeft" || e.key === "ArrowDown") nextT = S.t - 2;
  else if (e.key === "ArrowRight" || e.key === "ArrowUp") nextT = S.t + 2;
  else if (e.key === "PageDown") nextT = S.t - 5;
  else if (e.key === "PageUp") nextT = S.t + 5;
  else if (e.key === "Home") nextT = 0;
  else if (e.key === "End") nextT = DURATION;
  if (nextT === null) return;
  e.preventDefault();
  seekRatio(nextT / DURATION);
});
ui.addEventListener("focusin", () => showUI(4000));

function formatTime(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
const totalText = formatTime(DURATION);
let lastPct = -1;
let lastSec = -1;
let lastLyric = "";
function updateUI() {
  const ratio = S.t / DURATION;
  fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  const pct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  if (pct !== lastPct) {
    lastPct = pct;
    bar.setAttribute("aria-valuenow", String(pct));
  }
  const sec = Math.round(S.t);
  if (sec !== lastSec) {
    lastSec = sec;
    bar.setAttribute("aria-valuetext", `${formatTime(S.t)} / ${totalText}`);
  }
  const ly = shotAt(S.t).lyric || "";
  if (ly !== lastLyric) {
    lastLyric = ly;
    lyricEl.classList.remove("in");
    lyricEl.textContent = ly;
    void lyricEl.offsetWidth;
    if (ly) lyricEl.classList.add("in");
  }
}

const trailer = IS_TRAILER
  ? createTrailer({
      getW: () => W,
      getH: () => H,
      getAudio: () => audio,
      glCanvas: canvas,
      getLyric: () => (S.playing ? shotAt(S.t).lyric || "" : ""),
      getPlaying: () => S.playing,
      setState: (p) => {
        if (p.t !== undefined) S.t = p.t;
        if (p.playing !== undefined) { S.playing = p.playing; setPlayingUI(p.playing); }
        if (p.touched !== undefined) S.touched = p.touched;
        if (p.yaw !== undefined) S.yaw = p.yaw;
        if (p.pitch !== undefined) S.pitch = p.pitch;
        if (p.zoom !== undefined) S.zoom = p.zoom;
        if (p.vYaw !== undefined) S.vYaw = p.vYaw;
        if (p.vPitch !== undefined) S.vPitch = p.vPitch;
        if (p.dayShift !== undefined) S.dayShift = p.dayShift;
        if (p.dragging !== undefined) S.dragging = p.dragging;
        if (p.manualFrostAt !== undefined) S.manualFrostAt = p.manualFrostAt;
      },
      setExportSize: (w, h) => {
        exportSize = w && h ? { w, h } : null;
        resize();
      },
      renderFrame: (dt) => frame(dt),
      tapAt: (nx, ny) => burstAt(nx * W, ny * H),
      triggerFreeze: () => triggerFreeze(),
      hideUI: () => { ui.classList.remove("show"); clearTimeout(uiTimer); },
    })
  : null;

// ---------------- test hooks ----------------
(window as any).__three = {
  state: () => ({ t: S.t, fx: S.fx, playing: S.playing, yaw: S.yaw, pitch: S.pitch, zoom: S.zoom, dpr, fps: S.fpsEMA, frameMs: S.frameMs, lat: S.lat.slice(-20), frames: S.frames, shot: shotAt(S.t).id, w: W, h: H, limits: { ...S.lim }, shown: S.shown, phase: S.phase, mix: S.mix, viewOK: viewIsClean(camera), burstT: stage?.common.uBurst.value.w, audioT: audio.currentTime, audioPaused: audio.paused, ui: ui.classList.contains('show'), dragging: S.dragging, touched: S.touched, frost: S.frost, cam: [camera.position.x, camera.position.y, camera.position.z, camera.fov], lyricOpacity: +getComputedStyle(lyricEl).opacity, lyricText: lyricEl.textContent }),
  seek: (t: number) => { S.t = t; const sh = shotAt(t); const u = smooth((t - sh.t0) / (sh.t1 - sh.t0)); S.cx = sh.x0 + (sh.x1 - sh.x0) * u; S.cy = sh.y0 + (sh.y1 - sh.y0) * u; S.cs = sh.s0 + (sh.s1 - sh.s0) * u; },
  setPhase: (p: number) => { S.dayShift = (p - START_PHASE) * CYCLE_SECONDS - S.fx; },
  play: () => startAudio(),
  pause: () => stopAudio(),
  zoom: (z: number) => { S.zoom = z; S.lastInput = performance.now(); },
  viewOK: () => viewIsClean(camera),
  why: (y: number, p: number, z: number) => { const P: Pose = { cx: 0, cy: 0, cs: 1, drift: 0, yaw: y, pitch: p, zoom: z, hx: 0, hy: 0, shake: 0 }; computePose(scratch, P); scratch.updateMatrixWorld(true); return viewWhy(scratch); },
  /** true if every frame of the whole song's auto-camera, at zoom/orbit extremes, stays on the content */
  sweep: () => { const bad: string[] = []; const was = { ...S, lim: { ...S.lim } };
    for (const sh of SHOTS) for (const u of [0, 0.5, 1]) { const t = sh.t0 + (sh.t1 - sh.t0) * u;
      const uu = u; const P: Pose = { cx: sh.x0 + (sh.x1 - sh.x0) * uu, cy: sh.y0 + (sh.y1 - sh.y0) * uu, cs: sh.s0 + (sh.s1 - sh.s0) * uu, drift: t, yaw: 0, pitch: 0, zoom: 1, hx: 0, hy: 0, shake: 0 };
      solveLimits(P); const L = S.lim; const z = Math.max(1, L.zmin);
      for (const [y, p] of [[L.yawHi, 0], [-L.yawLo, 0], [0, L.pitchHi], [0, -L.pitchLo], [0, 0]]) {
        if (!okPose({ ...P, yaw: y, pitch: p, zoom: z })) bad.push(`${sh.id}@${u} y${y.toFixed(2)} p${p.toFixed(2)}`); }
      if (!okPose({ ...P, zoom: L.zmin })) bad.push(`${sh.id}@${u} zmin`); }
    Object.assign(S.lim, was.lim); S.limSig = ""; return bad; },
  freeze: (v: number | null) => { (window as any).__frostForce = v ?? 0; },
  longFreeze: () => triggerFreeze(),
  touch: () => { S.touched = true; },
  orbit: (y: number, p: number) => { S.yaw = y; S.pitch = p; S.vYaw = S.vPitch = 0; S.lastInput = performance.now(); },
  step: (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) frame(dt); },
  profile: (n = 10) => {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const time = () => { const t0 = performance.now(); for (let i = 0; i < n; i++) { frame(1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / n; };
    const out: Record<string, number> = { all: time() };
    for (const o of [...stage.scene.children]) {
      if (!(o as any).isMesh) continue;
      o.visible = false;
      out[`-${(o as any).material.type}:${o.renderOrder}`] = time();
      o.visible = true;
    }
    stage.overlay.visible = false; out["-overlay"] = time(); stage.overlay.visible = true;
    return out;
  },
  shots: SHOTS.map((s) => ({ id: s.id, t0: s.t0, t1: s.t1 })),
};

boot().catch((err) => {
  console.error(err);
  document.body.classList.add("failed");
});
