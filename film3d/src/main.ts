import * as THREE from "three";
import { SHOTS, DURATION, shotAt, energyAt, smooth } from "../../src/film/cut";
import { refCam, LOOK_TARGET, PHOTO_HFOV, FOV_V, CAM_H } from "./geo";
import { Stage } from "./scene";
import { viewIsClean, viewWhy } from "./view";
import { makeNoiseTexture } from "./noise";
import { CYCLE_SECONDS, DAY_STOPS, START_PHASE, evalDay, makeDayState, phaseLabel } from "./day";
import { WeatherSystem, type WeatherMode } from "./weather";
import { SeasonSystem, type Season } from "./seasons";

declare const __BUILD__: string;
const V = `?v=${__BUILD__}`;
const qs = new URLSearchParams(location.search);
const MANUAL = qs.has("manual");
const FIXED_DPR = qs.has("fixed");
const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const MAX_DPR = 1.5;

// ---------------- renderer (linear PBR + ACES Filmic tone mapping) ----------------
const canvas = document.getElementById("gl") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance",
  alpha: false,
  stencil: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.autoClear = false;
let dpr = Math.min(window.devicePixelRatio || 1, FIXED_DPR ? MAX_DPR : MAX_DPR);
renderer.setPixelRatio(dpr);

const camera = new THREE.PerspectiveCamera(FOV_V, 1, 0.05, 420);

// ---------------- state ----------------
const S = {
  t: 0,
  fx: 0,
  playing: false,
  cx: 0, cy: 0, cs: 1,
  yaw: 0, pitch: 0, zoom: 1,
  vYaw: 0, vPitch: 0,
  hoverX: 0, hoverY: 0, hx: 0, hy: 0,
  lastInput: -1e9,
  touched: false,
  driftT: 0,
  manualFrostAt: -1e9,
  mix: 0,
  dayShift: 0,
  dayShiftTarget: 0,
  phase: START_PHASE,
  lim: { yawLo: 0.5, yawHi: 0.5, pitchLo: 0.11, pitchHi: 0.22, zmin: 1 },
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
const weather = new WeatherSystem();
const seasons = new SeasonSystem();

async function boot() {
  const bg = await load("/scenes/wide.jpg");
  bg.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const envSrc = bg.clone();
  envSrc.mapping = THREE.EquirectangularReflectionMapping;
  envSrc.needsUpdate = true;
  const env = pm.fromEquirectangular(envSrc).texture;
  pm.dispose();
  bg.dispose();

  const noise = makeNoiseTexture();
  stage = new Stage({ env, noise }, { mobile: isTouch });
  stage.scene.environment = env;
  stage.scene.background = new THREE.Color(0x0b0d10);
  resize();
  stage.prewarm(renderer, camera);
  renderer.shadowMap.needsUpdate = true;
  document.body.classList.add("ready");
  showUI(4000);
  if (!MANUAL) requestAnimationFrame(loop);
}

// ---------------- sizing + adaptive DPR ----------------
let W = 1, H = 1;
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
let slowFor = 0, fastFor = 0, frostLow = false, frostWas = false;
function adapt(dt: number) {
  if (FIXED_DPR || MANUAL) return;
  S.frameMs += (dt * 1000 - S.frameMs) * 0.08;
  if (S.frameMs > 24) { slowFor += dt; fastFor = 0; }
  else if (S.frameMs < 15) { fastFor += dt; slowFor = 0; }
  else { slowFor = 0; fastFor = 0; }
  if (S.frost > 0.16) frostLow = true;
  else if (S.frost < 0.04) frostLow = false;
  const full = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const cap = frostLow ? Math.max(0.75, full * 0.82) : full;
  if (dpr > cap + 0.01) { dpr = cap; resize(); }
  else if (frostWas && !frostLow && dpr < full) { dpr = full; resize(); }
  frostWas = frostLow;
  if (slowFor > 0.8 && dpr > 0.7) { dpr = Math.max(0.7, dpr - 0.15); slowFor = 0; resize(); }
  else if (fastFor > 3 && dpr < cap) { dpr = Math.min(cap, dpr + 0.1); fastFor = 0; resize(); }
}

// ---------------- camera pose + viewport clamp ----------------
type Pose = { cx: number; cy: number; cs: number; drift: number; yaw: number; pitch: number; zoom: number; hx: number; hy: number; shake: number };
const scratch = new THREE.PerspectiveCamera(FOV_V, 1, 0.05, 420);
const tgtV = new THREE.Vector3(), posV = new THREE.Vector3(), offV = new THREE.Vector3(), rightV = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function computePose(cam: THREE.PerspectiveCamera, P: Pose) {
  const portrait = H > W;
  tgtV.copy(LOOK_TARGET);
  tgtV.x += -P.cx * 0.05 * (portrait ? 0.7 : 1);
  tgtV.y += P.cy * 0.022;
  const c = P.drift;
  posV.set(
    P.cx * 0.09 + Math.sin(c * 0.29) * 0.22 + Math.sin(c * 0.71) * 0.04,
    CAM_H - P.cy * 0.02 + Math.sin(c * 0.23) * 0.06,
    -(P.cs - 1) * 0.9 + Math.sin(c * 0.17) * 0.18 + (portrait ? 0.9 : 0),
  );
  posV.x += Math.sin(c * 23.1) * 0.004 * P.shake;
  posV.y += Math.sin(c * 19.7) * 0.004 * P.shake;
  offV.copy(posV).sub(tgtV);
  offV.applyAxisAngle(UP, P.yaw + P.hx * 0.06);
  rightV.set(offV.z, 0, -offV.x).normalize();
  offV.applyAxisAngle(rightV, -(P.pitch + P.hy * 0.03));
  cam.position.copy(tgtV).add(offV);
  if (cam.position.y < 0.4) cam.position.y = 0.4;
  cam.lookAt(tgtV);
  const push = 1 + (P.cs - 1) * (portrait ? 0.3 : 0.85);
  let vf = (FOV_V * (portrait ? 1.45 : 1)) / (push * P.zoom);
  const hfMax = PHOTO_HFOV * 1.05;
  vf = Math.min(vf, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfMax / 2) / camera.aspect)));
  cam.fov = vf;
  cam.aspect = camera.aspect;
  cam.updateProjectionMatrix();
}
const okPose = (P: Pose) => { computePose(scratch, P); return viewIsClean(scratch); };
const YCAP = 0.55, PCAP_UP = 0.22, PCAP_DOWN = 0.11;
function reach(f: (x: number) => boolean, cap: number) {
  if (f(cap)) return cap;
  let lo = 0, hi = cap;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; }
  return lo;
}
function solveLimits(base: Pose) {
  const L = S.lim;
  const neutral = { ...base, yaw: 0, pitch: 0, hx: 0, hy: 0, shake: 0 };
  let zmin = 0.55;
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
  L.pitchHi = reach((p) => okPose({ ...at, pitch: p }), PCAP_UP);
  L.pitchLo = reach((p) => okPose({ ...at, pitch: -p }), PCAP_DOWN);
}
function soft(v: number, L: number) {
  if (L <= 1e-4) return 0;
  const a = Math.abs(v), k = 0.8 * L;
  if (a <= k) return v;
  return Math.sign(v) * (k + (L - k) * Math.tanh((a - k) / (L - k)));
}
const clampSigned = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(-lo, v));
const smax0 = (x: number) => (x + Math.sqrt(x * x + 0.0016)) / 2;

// ---------------- the director ----------------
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
  limTimer -= dt;
  const sig = `${W}x${H}`;
  if (limTimer <= 0 || sig !== S.limSig) { solveLimits(base); limTimer = 0.12; S.limSig = sig; }
  const L = S.lim;
  const zE = L.zmin * (1 + smax0(Math.max(S.zoom, 0.01) / L.zmin - 1));
  const yawD = soft(clampSigned(S.yaw, L.yawLo * 1.5, L.yawHi * 1.5), S.yaw >= 0 ? L.yawHi : L.yawLo);
  const pitchD = soft(clampSigned(S.pitch, L.pitchLo * 1.35, L.pitchHi * 1.5), S.pitch >= 0 ? L.pitchHi : L.pitchLo);
  const P: Pose = { ...base, yaw: yawD, pitch: pitchD, zoom: Math.max(zE, Math.min(S.zoom, zE)) };
  P.zoom = Math.max(zE, L.zmin);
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

// ---------------- time-of-day cycling (triggered by tapping sky/background) ----------------
let stopIdx = 0;
function advanceTimeOfDay() {
  const curName = phaseLabel(S.phase);
  const idx = DAY_STOPS.findIndex((s) => s.name === curName);
  stopIdx = (idx >= 0 ? idx + 1 : stopIdx + 1) % DAY_STOPS.length;
  const targetPhase = DAY_STOPS[stopIdx].phase;
  // Shortest forward wrap delta in phase [0, 1)
  let delta = targetPhase - S.phase;
  if (delta <= 0.02) delta += 1;
  S.dayShiftTarget += delta * CYCLE_SECONDS;
}

// ---------------- frost envelopes ----------------
function frostAuto(t: number) {
  const f = SHOTS.find((x) => x.frost);
  if (!f) return 0;
  const grow = smooth((t - (f.t0 - 1.0)) / 2.8);
  const thaw = 1 - smooth((t - (f.t1 - 0.8)) / 2.4);
  return grow * thaw;
}
function frostManual(age: number) {
  if (age < 0) return 0;
  return smooth(age / 2.6) * (1 - smooth((age - 6.0) / 3.5));
}
function triggerFreeze() {
  S.manualFrostAt = S.fx;
  if ("vibrate" in navigator) navigator.vibrate?.(12);
}

// ---------------- frame ----------------
const dayState = makeDayState();
let last = performance.now();
function frame(dt: number) {
  dt = Math.min(dt, 0.1);
  S.fx += dt;
  if (S.playing && !audio.paused) S.t = audio.currentTime;
  S.mix += ((S.playing ? 1 : 0) - S.mix) * (1 - Math.exp(-dt / 0.9));

  // Smooth glide toward target Time-of-Day when tapped
  S.dayShift += (S.dayShiftTarget - S.dayShift) * (1 - Math.exp(-dt * 2.8));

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
    if (idle > 2.5 && S.playing) {
      const r = 1 - Math.exp(-dt / 1.6);
      S.yaw -= S.yaw * r;
      S.pitch -= S.pitch * r;
      if (idle > 6) S.zoom += (1 - S.zoom) * r;
    }
  }
  const shot = direct(dt);
  const sh = shotAt(S.t);

  // ---- time of day & seasons & weather ----
  S.phase = ((START_PHASE + (S.fx + S.dayShift) / CYCLE_SECONDS) % 1 + 1) % 1;
  evalDay(S.phase, S.fx, dayState);
  const seasonState = seasons.update(dt);
  const wState = weather.update(S.fx, dt);

  const songRain = Math.min(1, sh.rain * 1.15 + energyAt(S.t) * 0.25);
  const baseRain = weather.mode === "auto"
    ? (wState.rain * 0.72 + seasonState.rainBias * 0.28) + (songRain - wState.rain) * S.mix
    : wState.rain;
  const energy = 0.12 + (energyAt(S.t) - 0.12) * S.mix;
  const frost = Math.max(
    seasonState.frost,
    wState.frost,
    frostAuto(S.t) * S.mix,
    frostManual(S.fx - S.manualFrostAt),
    (window as any).__frostForce ?? 0,
  );
  S.frost = frost;
  const rain = Math.max(baseRain, 0.34 * frost);

  stage.update({ t: S.fx, rain, frost, energy, dt }, dayState, wState, seasonState, camera, camera.aspect);
  void shot;
  renderer.clear();
  renderer.render(stage.scene, camera);
  renderer.render(stage.overlay, stage.overlayCam);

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

// ---------------- interactive raycast on tap ----------------
const ndc = new THREE.Vector2();
const ray = new THREE.Raycaster();
function handleTapAt(x: number, y: number) {
  ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(stage.pickables, false);
  if (hits.length > 0) {
    const hit = hits[0];
    const kind = hit.object.userData?.kind as "bench" | "lamp" | "tree" | "road" | undefined;
    if (kind === "bench") {
      // Tapping the chair cycles the Season!
      const nextSeason = seasons.cycle();
      stage.interact("bench", hit.point, S.fx, S.frost, { season: nextSeason });
      showUI(3500);
      return;
    }
    if (kind === "lamp") {
      stage.interact("lamp", hit.point, S.fx, S.frost, { lampIdx: hit.object.userData.lampIdx });
      return;
    }
    if (kind === "tree") {
      const infos = stage.env3d.treeInfos.get(hit.object as THREE.InstancedMesh);
      const info = hit.instanceId !== undefined && infos ? infos[hit.instanceId] : undefined;
      const p = info ? info.position.clone().setY(info.height * 0.55) : hit.point;
      stage.interact("tree", p, S.fx, S.frost, { season: seasons.target });
      return;
    }
    if (kind === "road") {
      stage.interact("road", hit.point, S.fx, S.frost);
      return;
    }
  }
  // Tapping the sky / background cycles Time of Day (dusk -> night -> dawn -> day -> evening)!
  advanceTimeOfDay();
  stage.interact("sky", ray.ray.at(28, new THREE.Vector3()), S.fx, S.frost);
  showUI(3500);
}

const pointers = new Map<number, { x: number; y: number }>();
let lpTimer = 0;
let lpStart: { x: number; y: number; t: number } | null = null;
let drag = { x: 0, y: 0, yaw: 0, pitch: 0, hist: [] as { t: number; x: number; y: number }[] };
let pinch = { d: 0, zoom: 1, mx0: 0, mxPrev: 0, mode: 0 as 0 | 1 | 2 };
const stageEl = document.getElementById("stage")!;

function radPerPx() {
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
    S.touched = true;
    S.pendingInput = e.timeStamp || performance.now();
    showUI();
    if (pointers.size === 1) {
      clearTimeout(lpTimer);
      lpStart = { x: e.clientX, y: e.clientY, t: performance.now() };
      lpTimer = window.setTimeout(() => { if (pointers.size === 1 && lpStart) triggerFreeze(); }, 520);
      S.dragging = true;
      S.vYaw = S.vPitch = 0;
      drag = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, hist: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] };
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
        if (Math.abs(Math.log(ratio)) > 0.1) pinch.mode = 1;
        else if (Math.abs(mx - pinch.mx0) > 14) { pinch.mode = 2; pinch.mxPrev = mx; }
      }
      if (pinch.mode === 1) S.zoom = Math.min(2.4, Math.max(0.55, pinch.zoom * ratio));
      else if (pinch.mode === 2) { S.dayShiftTarget += ((mx - pinch.mxPrev) / W) * CYCLE_SECONDS * 0.5; pinch.mxPrev = mx; }
      return;
    }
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
  clearTimeout(lpTimer);
  const tapCandidate = lpStart;
  lpStart = null;
  S.lastInput = performance.now();

  if (pointers.size === 0) {
    S.dragging = false;
    if (
      tapCandidate &&
      Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) < 10 &&
      performance.now() - tapCandidate.t < 480
    ) {
      handleTapAt(e.clientX, e.clientY);
      return;
    }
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
  S.zoom = Math.min(2.4, Math.max(0.55, S.zoom * Math.exp(-e.deltaY * 0.0015)));
  S.lastInput = performance.now();
  S.touched = true;
}, { passive: false });
document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturestart", (e) => e.preventDefault());

// ---------------- UI: play, scrub, season/weather/time pills ----------------
const ui = document.getElementById("ui")!;
const btn = document.getElementById("play")!;
const bar = document.getElementById("bar")!;
const fill = document.getElementById("fill")!;
const lyricEl = document.getElementById("lyric")!;
const seasonBtn = document.getElementById("season")!;
const wxBtn = document.getElementById("wx")!;
const todBtn = document.getElementById("tod")!;

const WEATHER_ORDER: WeatherMode[] = ["auto", "drizzle", "storm", "freeze", "clear"];
seasonBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  const next = seasons.cycle();
  stage.interact("bench", new THREE.Vector3(0, 0.5, -4.85), S.fx, S.frost, { season: next });
  showUI(4000);
});
wxBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(weather.mode) + 1) % WEATHER_ORDER.length];
  weather.setMode(next);
  showUI(4000);
});
todBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  advanceTimeOfDay();
  showUI(4000);
});

let uiTimer = 0;
function showUI(ms = 3000) {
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
    if (S.t > DURATION - 0.5) S.t = 0;
    audio.currentTime = S.t;
    S.playing = true;
    setPlayingUI(true);
    await audio.play();
  } catch {
    S.playing = false;
    setPlayingUI(false);
  }
}
function stopAudio() {
  S.touched = true;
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
btn.addEventListener("click", (e) => e.preventDefault());
audio.addEventListener("ended", () => { stopAudio(); S.t = 0; });
audio.addEventListener("pause", () => { if (S.playing && !audio.ended) { S.touched = true; S.playing = false; setPlayingUI(false); } });

function scrubTo(x: number) {
  const r = bar.getBoundingClientRect();
  const u = Math.min(1, Math.max(0, (x - r.left) / r.width));
  S.t = u * DURATION;
  if (S.playing) audio.currentTime = S.t;
  if (!(!S.playing && S.touched)) S.cx = S.cy = 0;
  showUI();
}
let scrubbing = false;
bar.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); scrubbing = true; bar.setPointerCapture(e.pointerId); scrubTo(e.clientX); }, { passive: false });
bar.addEventListener("pointermove", (e) => { if (scrubbing) scrubTo(e.clientX); });
bar.addEventListener("pointerup", () => { scrubbing = false; });
bar.addEventListener("pointercancel", () => { scrubbing = false; });

let lastLyric = "";
let lastSeason = "";
let lastWx = "";
let lastTod = "";
function updateUI() {
  fill.style.transform = `scaleX(${(S.t / DURATION).toFixed(4)})`;
  if (seasons.target !== lastSeason) {
    lastSeason = seasons.target;
    seasonBtn.textContent = seasons.target;
  }
  const wxText = weather.mode === "auto" ? `auto: ${weather.state.label}` : weather.mode;
  if (wxText !== lastWx) {
    lastWx = wxText;
    wxBtn.textContent = wxText;
  }
  const todText = phaseLabel(S.phase);
  if (todText !== lastTod) {
    lastTod = todText;
    todBtn.textContent = todText;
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

// ---------------- test hooks ----------------
(window as any).__three = {
  state: () => ({
    t: S.t, fx: S.fx, playing: S.playing, yaw: S.yaw, pitch: S.pitch, zoom: S.zoom,
    dpr, fps: S.fpsEMA, frameMs: S.frameMs, lat: S.lat.slice(-20), frames: S.frames,
    shot: shotAt(S.t).id, w: W, h: H, limits: { ...S.lim }, shown: S.shown, phase: S.phase,
    mix: S.mix, viewOK: viewIsClean(camera), burstT: stage?.common.uBurst.value.w,
    audioT: audio.currentTime, audioPaused: audio.paused, ui: ui.classList.contains("show"),
    dragging: S.dragging, touched: S.touched, frost: S.frost,
    season: seasons.target,
    weather: { mode: weather.mode, ...weather.state },
    cam: [camera.position.x, camera.position.y, camera.position.z, camera.fov],
    lyricOpacity: +getComputedStyle(lyricEl).opacity, lyricText: lyricEl.textContent,
  }),
  seek: (t: number) => {
    S.t = t;
    const sh = shotAt(t);
    const u = smooth((t - sh.t0) / (sh.t1 - sh.t0));
    S.cx = sh.x0 + (sh.x1 - sh.x0) * u;
    S.cy = sh.y0 + (sh.y1 - sh.y0) * u;
    S.cs = sh.s0 + (sh.s1 - sh.s0) * u;
  },
  setPhase: (p: number) => { S.dayShiftTarget = S.dayShift = (p - START_PHASE) * CYCLE_SECONDS - S.fx; },
  setSeason: (s: Season) => { seasons.setSeason(s); },
  setWeather: (m: WeatherMode) => { weather.setMode(m); },
  play: () => startAudio(),
  pause: () => stopAudio(),
  zoom: (z: number) => { S.zoom = z; S.lastInput = performance.now(); },
  viewOK: () => viewIsClean(camera),
  why: (y: number, p: number, z: number) => {
    const P: Pose = { cx: 0, cy: 0, cs: 1, drift: 0, yaw: y, pitch: p, zoom: z, hx: 0, hy: 0, shake: 0 };
    computePose(scratch, P);
    scratch.updateMatrixWorld(true);
    return viewWhy(scratch);
  },
  sweep: () => {
    const bad: string[] = [];
    const was = { ...S, lim: { ...S.lim } };
    for (const sh of SHOTS) for (const u of [0, 0.5, 1]) {
      const t = sh.t0 + (sh.t1 - sh.t0) * u;
      const P: Pose = {
        cx: sh.x0 + (sh.x1 - sh.x0) * u, cy: sh.y0 + (sh.y1 - sh.y0) * u,
        cs: sh.s0 + (sh.s1 - sh.s0) * u, drift: t, yaw: 0, pitch: 0, zoom: 1, hx: 0, hy: 0, shake: 0,
      };
      solveLimits(P);
      const L = S.lim;
      const z = Math.max(1, L.zmin);
      for (const [y, p] of [[L.yawHi, 0], [-L.yawLo, 0], [0, L.pitchHi], [0, -L.pitchLo], [0, 0]]) {
        if (!okPose({ ...P, yaw: y, pitch: p, zoom: z })) bad.push(`${sh.id}@${u} y${y.toFixed(2)} p${p.toFixed(2)}`);
      }
      if (!okPose({ ...P, zoom: L.zmin })) bad.push(`${sh.id}@${u} zmin`);
    }
    Object.assign(S.lim, was.lim);
    S.limSig = "";
    return bad;
  },
  freeze: (v: number | null) => { (window as any).__frostForce = v ?? 0; },
  longFreeze: () => triggerFreeze(),
  touch: () => { S.touched = true; },
  orbit: (y: number, p: number) => { S.yaw = y; S.pitch = p; S.vYaw = S.vPitch = 0; S.lastInput = performance.now(); },
  step: (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) frame(dt); },
  shots: SHOTS.map((s) => ({ id: s.id, t0: s.t0, t1: s.t1 })),
};

boot().catch((err) => {
  console.error(err);
  document.body.classList.add("failed");
});
