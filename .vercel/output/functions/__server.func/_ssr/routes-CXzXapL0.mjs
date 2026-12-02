import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { i as Pause, n as RotateCcw, r as Play } from "../_libs/lucide-react.mjs";
import { _ as Texture, a as InstancedBufferAttribute, c as LineSegments, d as PerspectiveCamera, f as SRGBColorSpace, g as SpriteMaterial, h as Sprite, i as CanvasTexture, l as MathUtils, m as ShaderMaterial, n as BufferAttribute, o as InstancedBufferGeometry, p as Scene, r as BufferGeometry, s as LineBasicMaterial, t as WebGLRenderer, u as Mesh, v as Vector2, y as Vector3 } from "../_libs/three.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-CXzXapL0.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var DURATION = 40.92;
var SHOTS = [
	{
		id: "open",
		plate: "wide",
		t0: 0,
		t1: 1.15,
		s0: 1,
		s1: 1.08,
		x0: 0,
		y0: 0,
		x1: 0,
		y1: -.6,
		rain: .34
	},
	{
		id: "so",
		plate: "wide",
		t0: 1.15,
		t1: 4.25,
		s0: 1.08,
		s1: 1.2,
		x0: 0,
		y0: -.6,
		x1: -1.4,
		y1: 1.4,
		rain: .48,
		lyric: "so horrible, so horrible"
	},
	{
		id: "done",
		plate: "wide",
		t0: 4.25,
		t1: 7.75,
		s0: 1.2,
		s1: 1.48,
		x0: -1.4,
		y0: 1.4,
		x1: .4,
		y1: 4.4,
		rain: .4,
		lyric: "i'm done with this life, it's horrible"
	},
	{
		id: "sad",
		plate: "wide",
		t0: 7.75,
		t1: 11.15,
		s0: 1.48,
		s1: 1.26,
		x0: .4,
		y0: 4.4,
		x1: 5.2,
		y1: -1.4,
		rain: .36,
		lyric: "i'm not even sad, it's horrible"
	},
	{
		id: "mad",
		plate: "wide",
		t0: 11.15,
		t1: 14.55,
		s0: 1.26,
		s1: 1.4,
		x0: 5.2,
		y0: -1.4,
		x1: -5.6,
		y1: .2,
		rain: .82,
		lyric: "i'm angry and mad, it's horrible"
	},
	{
		id: "rain",
		plate: "wide",
		t0: 14.55,
		t1: 18.05,
		s0: 1.4,
		s1: 1.58,
		x0: -5.6,
		y0: .2,
		x1: -.6,
		y1: -6.8,
		rain: 1,
		lyric: "and we still have much raining, it's horrible"
	},
	{
		id: "freeze",
		plate: "wide",
		t0: 18.05,
		t1: 21.55,
		s0: 1.58,
		s1: 1.22,
		x0: -.6,
		y0: -6.8,
		x1: .4,
		y1: 1.2,
		rain: .16,
		frost: true,
		lyric: "freeze up and complaining, it's horrible"
	},
	{
		id: "tear",
		plate: "wide",
		t0: 21.55,
		t1: 25.05,
		s0: 1.22,
		s1: 1.44,
		x0: .4,
		y0: 1.2,
		x1: .2,
		y1: 4.6,
		rain: .12,
		lyric: "no tear in my eyes, it's horrible"
	},
	{
		id: "hang",
		plate: "wide",
		t0: 25.05,
		t1: 28.45,
		s0: 1.44,
		s1: 1.18,
		x0: .2,
		y0: 4.6,
		x1: 6.2,
		y1: -1.8,
		rain: .2,
		lyric: "just dry and left hanging, it's horrible"
	},
	{
		id: "time",
		plate: "wide",
		t0: 28.45,
		t1: 31.7,
		s0: 1.18,
		s1: 1.06,
		x0: 6.2,
		y0: -1.8,
		x1: 0,
		y1: -.4,
		rain: .42,
		clock: true,
		lyric: "whose time is it anyway?"
	},
	{
		id: "h1",
		plate: "wide",
		t0: 31.7,
		t1: 33.95,
		s0: 1.16,
		s1: 1.34,
		x0: -2.2,
		y0: 1.2,
		x1: -3.4,
		y1: 2.4,
		rain: .9,
		lyric: "horrible"
	},
	{
		id: "h2",
		plate: "wide",
		t0: 33.95,
		t1: 35.25,
		s0: 1.2,
		s1: 1.36,
		x0: 3.2,
		y0: .2,
		x1: 4.4,
		y1: 1.6,
		rain: .72,
		lyric: "horrible"
	},
	{
		id: "h3",
		plate: "wide",
		t0: 35.25,
		t1: 37.45,
		s0: 1.14,
		s1: 1.42,
		x0: 0,
		y0: 2.4,
		x1: .2,
		y1: 5,
		rain: .86,
		lyric: "horrible"
	},
	{
		id: "out",
		plate: "wide",
		t0: 37.45,
		t1: 40.95,
		s0: 1.42,
		s1: 1.02,
		x0: .2,
		y0: 5,
		x1: 0,
		y1: 0,
		rain: .32,
		lyric: "it's horrible"
	}
];
/** Half-second RMS of the track, normalized. */
var ENERGY = [
	0,
	.227,
	.164,
	.325,
	.225,
	.164,
	.362,
	.17,
	.216,
	.157,
	.223,
	.25,
	.254,
	.37,
	.332,
	.192,
	.174,
	.201,
	.236,
	.272,
	.349,
	.3,
	.144,
	.178,
	.169,
	.225,
	.219,
	.352,
	.418,
	.377,
	.366,
	.295,
	.291,
	.222,
	.387,
	.328,
	.29,
	.362,
	.215,
	.266,
	.259,
	.446,
	.397,
	.34,
	.386,
	.278,
	.372,
	.198,
	.384,
	.361,
	.227,
	.364,
	.24,
	.238,
	.232,
	.359,
	.707,
	.421,
	.321,
	.342,
	.254,
	.233,
	.203,
	.712,
	.617,
	.606,
	.514,
	.413,
	.923,
	.349,
	.831,
	.681,
	.6,
	.57,
	.529,
	1,
	.367,
	.308,
	.09,
	.038,
	.021,
	0
];
function shotAt(t) {
	for (let i = SHOTS.length - 1; i >= 0; i--) if (t >= SHOTS[i].t0) return SHOTS[i];
	return SHOTS[0];
}
function energyAt(t) {
	const i = t / .5;
	const a = Math.max(0, Math.min(ENERGY.length - 1, Math.floor(i)));
	const b = Math.min(ENERGY.length - 1, a + 1);
	const u = Math.min(1, Math.max(0, i - Math.floor(i)));
	return ENERGY[a] * (1 - u) + ENERGY[b] * u;
}
function smooth(u) {
	const x = Math.min(1, Math.max(0, u));
	return x * x * (3 - 2 * x);
}
var STREAKS = 2800;
var SPLASHES = 72;
var WINDOW = 8;
var streakVert = `
attribute vec3 aOrigin;
attribute float aSpeed;
attribute float aSeed;
attribute float aKind;
uniform float uTime;
uniform float uRain;
uniform float uFrost;
uniform vec2 uWind;
uniform vec3 uBurst;
varying float vAcross;
varying float vAlong;
varying float vClose;
varying float vShow;
varying float vWarm;
varying float vKind;
varying float vFrost;

void main() {
  float frost = step(0.5, uFrost);
  float spd = aSpeed * mix(1.0, 0.36, frost);
  float span = 14.0;
  float y = mod(aOrigin.y - uTime * spd + aSeed * 3.0, span) - span * 0.48;
  vec3 p = vec3(aOrigin.x, y, aOrigin.z);

  float gust = sin(uTime * 0.65 + aSeed * 14.0) * mix(0.08, 0.0, frost);
  p.x += gust;

  vec2 away = p.xy - uBurst.xy;
  float reach = length(away);
  float kick = uBurst.z * (1.0 - smoothstep(0.15, 3.4, reach));
  p.xy += away / max(reach, 0.001) * kick;

  float close = clamp((p.z + 7.55) / 5.7, 0.0, 1.0);
  float fine = step(0.5, aKind) * (1.0 - step(1.5, aKind));
  float bokeh = step(1.5, aKind);

  vec2 dir = normalize(uWind + vec2(sin(uTime * 1.1 + aSeed * 9.0) * 0.045, 0.0));
  vec2 side = vec2(-dir.y, dir.x);

  float len = mix(0.22, 0.62, close) * mix(0.82, 1.18, clamp(aSpeed / 7.2, 0.0, 1.0));
  len *= mix(1.0, 0.5, fine);
  len *= mix(1.0, 0.3, frost);
  float wid = mix(0.018, 0.07, close);
  wid *= mix(1.0, 0.45, fine);
  len = mix(len, mix(0.08, 0.28, close), bokeh);
  wid = mix(wid, len * mix(0.85, 1.15, aSeed), bokeh);

  vec3 world = p + vec3(side, 0.0) * position.x * wid + vec3(dir, 0.0) * position.y * len;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);

  vec4 center = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec2 ndc = center.xy / max(center.w, 0.0001);
  vec2 dL = (ndc - vec2(-0.46, 0.26)) * vec2(1.15, 1.55);
  vec2 dR = (ndc - vec2(0.64, 0.2)) * vec2(1.1, 1.5);
  vec2 dC = (ndc - vec2(0.04, 0.06)) * vec2(1.35, 1.9);
  float heat = exp(-dot(dL, dL) * 4.2) + exp(-dot(dR, dR) * 3.6) + exp(-dot(dC, dC) * 6.5);

  vAcross = position.x * 2.0;
  vAlong = position.y * 2.0;
  vClose = close;
  vShow = 1.0 - smoothstep(uRain - 0.03, uRain + 0.04, aSeed);
  vWarm = clamp(heat, 0.0, 1.0) * (1.0 - frost);
  vKind = aKind;
  vFrost = frost;
}
`;
var streakFrag = `
varying float vAcross;
varying float vAlong;
varying float vClose;
varying float vShow;
varying float vWarm;
varying float vKind;
varying float vFrost;

void main() {
  if (vShow < 0.02) discard;
  float bokeh = step(1.5, vKind);
  float fine = step(0.5, vKind) * (1.0 - bokeh);
  float across = abs(vAcross);
  float softness = mix(2.6, 0.95, vClose);
  softness = mix(softness, 0.72, bokeh);
  float body = exp(-across * across * softness);
  float halo = exp(-across * across * 0.55) * 0.45;
  float head = smoothstep(-0.95, 0.25, vAlong);
  float tip = 1.0 - smoothstep(0.42, 1.0, vAlong);
  float tail = smoothstep(-1.0, -0.2, vAlong);
  float knot = exp(-(vAlong - 0.38) * (vAlong - 0.38) * 9.0) * exp(-across * across * (softness + 6.0));
  float spec = exp(-(vAcross - 0.22) * (vAcross - 0.22) * 28.0) * head * tip;
  float streakA = (body + halo) * head * tip * tail + knot * 0.85;
  float r = length(vec2(vAcross * mix(1.0, 0.82, vClose), vAlong));
  float disk = exp(-r * r * 1.45) * (1.0 - smoothstep(0.62, 1.2, r));
  float alpha = mix(streakA, disk, bokeh);
  alpha *= mix(1.0, 0.62, fine);

  vec3 cool = mix(vec3(0.7, 0.76, 0.82), vec3(0.9, 0.93, 0.96), vClose);
  vec3 sodium = vec3(1.0, 0.84, 0.46);
  vec3 col = mix(cool, vec3(0.9, 0.93, 0.96), vFrost);
  col = mix(col, sodium, vWarm * 0.82 * (1.0 - vFrost));
  col += vec3(1.0) * spec * (1.0 - bokeh) * mix(0.25, 0.7, vWarm);
  col = mix(col, mix(vec3(0.86, 0.9, 0.93), sodium, vWarm * 0.55), bokeh);

  float depthA = mix(0.28, 0.62, vClose);
  depthA = mix(depthA, mix(0.16, 0.32, vClose), bokeh);
  depthA = mix(depthA, depthA * 0.75, fine);
  float a = alpha * depthA * vShow * mix(1.0, 1.35, vWarm * (1.0 - bokeh));
  if (a < 0.012) discard;
  gl_FragColor = vec4(col, a);
}
`;
var splashVert = `
attribute vec3 aPos;
attribute float aBirth;
attribute float aLife;
attribute float aMax;
attribute float aSquash;
uniform float uTime;
varying float vRad;
varying float vFade;
varying float vWarm;

void main() {
  float age = uTime - aBirth;
  float u = clamp(age / max(aLife, 0.001), 0.0, 1.0);
  float rad = mix(0.015, aMax, 1.0 - pow(1.0 - u, 1.7));
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  mv.xy += position.xy * vec2(rad, rad * clamp(aSquash, 0.12, 1.0));
  gl_Position = projectionMatrix * mv;
  if (age < 0.0 || age > aLife) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vRad = length(position.xy * 2.0);
  vFade = pow(1.0 - u, 0.72);
  vec2 ndc = gl_Position.xy / max(gl_Position.w, 0.0001);
  vec2 dL = (ndc - vec2(-0.46, -0.15)) * vec2(1.0, 1.3);
  vec2 dR = (ndc - vec2(0.55, -0.2)) * vec2(1.0, 1.3);
  vWarm = clamp(exp(-dot(dL, dL) * 2.4) + exp(-dot(dR, dR) * 2.0), 0.0, 1.0);
}
`;
var splashFrag = `
varying float vRad;
varying float vFade;
varying float vWarm;

void main() {
  float ring = exp(-(vRad - 0.74) * (vRad - 0.74) * 64.0);
  float lip = exp(-vRad * vRad * 3.24) * 0.22;
  float alpha = (ring * 0.9 + lip) * vFade * 0.85;
  if (alpha < 0.02) discard;
  vec3 col = mix(vec3(0.8, 0.84, 0.88), vec3(1.0, 0.86, 0.52), vWarm * 0.7);
  gl_FragColor = vec4(col, alpha);
}
`;
var World = class {
	renderer;
	scene = new Scene();
	camera = new PerspectiveCamera(46, 1, .08, 30);
	streakMat;
	splashMat;
	streaks;
	splashMesh;
	splashCursor = 0;
	line;
	linePos = /* @__PURE__ */ new Float32Array(1440);
	lineCol = /* @__PURE__ */ new Float32Array(1440);
	cracks = [];
	open = null;
	glyphs = [];
	glyphTex = /* @__PURE__ */ new Map();
	wantX = 0;
	wantY = 0;
	eyeX = 0;
	eyeY = 0;
	push = new Vector3(0, -10, 0);
	wind = new Vector2(.14, -.99);
	ndc = new Vector3();
	ray = new Vector3();
	w = 1;
	h = 1;
	t = 0;
	constructor(canvas) {
		this.renderer = new WebGLRenderer({
			canvas,
			alpha: true,
			antialias: true,
			premultipliedAlpha: false,
			powerPreference: "high-performance"
		});
		this.renderer.setClearColor(0, 0);
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.camera.position.set(0, 0, 0);
		const rainBlend = {
			transparent: true,
			depthWrite: false,
			depthTest: false,
			blending: 1
		};
		this.streakMat = new ShaderMaterial({
			vertexShader: streakVert,
			fragmentShader: streakFrag,
			...rainBlend,
			uniforms: {
				uTime: { value: 0 },
				uRain: { value: .5 },
				uFrost: { value: 0 },
				uWind: { value: this.wind },
				uBurst: { value: this.push }
			}
		});
		this.streakMat.toneMapped = false;
		const origins = new Float32Array(STREAKS * 3);
		const speeds = new Float32Array(STREAKS);
		const seeds = new Float32Array(STREAKS);
		const kinds = new Float32Array(STREAKS);
		for (let i = 0; i < STREAKS; i++) {
			const roll = Math.random();
			let kind = 0;
			let z = -4;
			if (roll > .92) {
				kind = 2;
				z = -1.95 - Math.random() * .55;
				speeds[i] = 4.2 + Math.random() * 2.4;
			} else if (roll > .64) {
				kind = 1;
				z = -5.8 - Math.random() * 1.7;
				speeds[i] = 2.2 + Math.random() * 2.2;
			} else {
				z = -2.35 - Math.pow(Math.random(), .7) * 4.6;
				speeds[i] = 3.3 + Math.random() * 3.8;
			}
			const half = 6.2 * (-z / WINDOW) * 1.2;
			origins[i * 3] = (Math.random() * 2 - 1) * half;
			origins[i * 3 + 1] = (Math.random() * 2 - 1) * 7;
			origins[i * 3 + 2] = z;
			seeds[i] = Math.random();
			kinds[i] = kind;
		}
		const quad = new Float32Array([
			-.5,
			-.5,
			0,
			.5,
			-.5,
			0,
			.5,
			.5,
			0,
			-.5,
			-.5,
			0,
			.5,
			.5,
			0,
			-.5,
			.5,
			0
		]);
		const streakGeo = new InstancedBufferGeometry();
		streakGeo.setAttribute("position", new BufferAttribute(quad, 3));
		streakGeo.setAttribute("aOrigin", new InstancedBufferAttribute(origins, 3));
		streakGeo.setAttribute("aSpeed", new InstancedBufferAttribute(speeds, 1));
		streakGeo.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
		streakGeo.setAttribute("aKind", new InstancedBufferAttribute(kinds, 1));
		streakGeo.instanceCount = STREAKS;
		this.streaks = new Mesh(streakGeo, this.streakMat);
		this.streaks.frustumCulled = false;
		this.scene.add(this.streaks);
		this.splashMat = new ShaderMaterial({
			vertexShader: splashVert,
			fragmentShader: splashFrag,
			...rainBlend,
			uniforms: { uTime: { value: 0 } }
		});
		this.splashMat.toneMapped = false;
		const splashPos = /* @__PURE__ */ new Float32Array(216);
		const splashBirth = new Float32Array(SPLASHES);
		const splashLife = new Float32Array(SPLASHES);
		const splashMax = new Float32Array(SPLASHES);
		const splashSquash = new Float32Array(SPLASHES);
		for (let i = 0; i < SPLASHES; i++) {
			splashBirth[i] = -10;
			splashLife[i] = .9;
			splashMax[i] = .2;
			splashSquash[i] = .34;
			splashPos[i * 3 + 1] = -2;
			splashPos[i * 3 + 2] = -7.2;
		}
		const splashGeo = new InstancedBufferGeometry();
		splashGeo.setAttribute("position", new BufferAttribute(quad, 3));
		splashGeo.setAttribute("aPos", new InstancedBufferAttribute(splashPos, 3));
		splashGeo.setAttribute("aBirth", new InstancedBufferAttribute(splashBirth, 1));
		splashGeo.setAttribute("aLife", new InstancedBufferAttribute(splashLife, 1));
		splashGeo.setAttribute("aMax", new InstancedBufferAttribute(splashMax, 1));
		splashGeo.setAttribute("aSquash", new InstancedBufferAttribute(splashSquash, 1));
		splashGeo.instanceCount = SPLASHES;
		this.splashMesh = new Mesh(splashGeo, this.splashMat);
		this.splashMesh.frustumCulled = false;
		this.scene.add(this.splashMesh);
		const lineGeo = new BufferGeometry();
		lineGeo.setAttribute("position", new BufferAttribute(this.linePos, 3));
		lineGeo.setAttribute("color", new BufferAttribute(this.lineCol, 3));
		lineGeo.setDrawRange(0, 0);
		this.line = new LineSegments(lineGeo, new LineBasicMaterial({
			vertexColors: true,
			transparent: true,
			depthTest: false,
			blending: 1
		}));
		this.line.frustumCulled = false;
		this.scene.add(this.line);
	}
	resize(w, h) {
		this.w = Math.max(1, w);
		this.h = Math.max(1, h);
		const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
		this.renderer.setPixelRatio(dpr);
		this.renderer.setSize(this.w, this.h, false);
		this.camera.aspect = this.w / this.h;
		this.project();
	}
	look(nx, ny) {
		this.wantX = nx;
		this.wantY = ny;
	}
	project() {
		const dist = WINDOW;
		const halfH = Math.tan(MathUtils.degToRad(46) / 2) * dist;
		const halfW = halfH * (this.w / this.h);
		const near = .08;
		const s = near / dist;
		this.camera.position.set(this.eyeX, this.eyeY, 0);
		this.camera.up.set(0, 1, 0);
		this.camera.lookAt(this.eyeX, this.eyeY, -1);
		this.camera.updateMatrixWorld();
		this.camera.projectionMatrix.makePerspective((-halfW - this.eyeX) * s, (halfW - this.eyeX) * s, (halfH - this.eyeY) * s, (-halfH - this.eyeY) * s, near, 30);
		this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
	}
	screenAt(x, y, zPlane) {
		this.ndc.set(x / this.w * 2 - 1, -(y / this.h) * 2 + 1, .5);
		this.ray.copy(this.ndc).unproject(this.camera);
		this.ray.sub(this.camera.position);
		const len = this.ray.length() || 1;
		this.ray.multiplyScalar(1 / len);
		const travel = (zPlane - this.camera.position.z) / (this.ray.z || -1);
		return this.camera.position.clone().addScaledVector(this.ray, travel);
	}
	burst(x, y) {
		const p = this.screenAt(x, y, -2.2);
		this.push.set(p.x, p.y, 1.15);
		this.ripple(x, y);
		this.ripple(x + 16, y + 12);
		this.ripple(x - 18, y + 8);
	}
	part(x, y, power) {
		const p = this.screenAt(x, y, -2.35);
		this.push.set(p.x, p.y, power);
		if (power > .7 && Math.random() < .45) this.ripple(x, y);
	}
	ripple(x, y) {
		const ny = y / this.h;
		const z = ny > .52 ? -7.3 : -3.1;
		const p = this.screenAt(x, y, z);
		const squash = ny > .52 ? .16 + (ny - .52) * .85 : .9;
		const radius = ny > .52 ? .1 + (ny - .52) * .55 : .14 + Math.random() * .08;
		this.placeSplash(p.x, p.y, p.z, radius, squash, .7 + Math.random() * .35);
	}
	crackTo(x, y, fresh) {
		const p = this.screenAt(x, y, -6.9);
		if (fresh || !this.open) {
			const crack = {
				pts: [p],
				born: performance.now()
			};
			this.cracks.push(crack);
			this.open = crack;
			if (this.cracks.length > 6) this.cracks.shift();
			return;
		}
		const last = this.open.pts[this.open.pts.length - 1];
		if (!last || last.distanceTo(p) > .08) this.open.pts.push(p);
	}
	endStroke() {
		this.open = null;
	}
	shatter(word, x, y) {
		const chars = [...word];
		const origin = this.screenAt(x, y, -2.1);
		const mid = (chars.length - 1) / 2;
		chars.forEach((ch, i) => {
			const sprite = new Sprite(new SpriteMaterial({
				map: this.letter(ch),
				transparent: true,
				depthWrite: false,
				depthTest: false,
				color: 14856540
			}));
			sprite.position.copy(origin);
			sprite.position.x += (i - mid) * .28;
			sprite.scale.set(.2, .2, 1);
			sprite.material.rotation = (i - mid) * .18;
			this.scene.add(sprite);
			this.glyphs.push({
				sprite,
				vx: (i - mid) * .42,
				vy: .85 + Math.random() * .35,
				age: 0,
				life: 1.7
			});
		});
	}
	letter(ch) {
		const cached = this.glyphTex.get(ch);
		if (cached) return cached;
		const canvas = document.createElement("canvas");
		canvas.width = 128;
		canvas.height = 128;
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			const blank = new Texture();
			this.glyphTex.set(ch, blank);
			return blank;
		}
		ctx.clearRect(0, 0, 128, 128);
		ctx.fillStyle = "#e8c27a";
		ctx.font = "italic 96px Fraunces, Georgia, serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(ch, 64, 72);
		const tex = new CanvasTexture(canvas);
		tex.colorSpace = SRGBColorSpace;
		this.glyphTex.set(ch, tex);
		return tex;
	}
	placeSplash(x, y, z, radius, squash, lifeSpan) {
		const i = this.splashCursor;
		this.splashCursor = (this.splashCursor + 1) % SPLASHES;
		const geo = this.splashMesh.geometry;
		const pos = geo.getAttribute("aPos");
		const birth = geo.getAttribute("aBirth");
		const life = geo.getAttribute("aLife");
		const max = geo.getAttribute("aMax");
		const squashAttr = geo.getAttribute("aSquash");
		pos.setXYZ(i, x, y, z);
		birth.setX(i, this.t);
		life.setX(i, lifeSpan);
		max.setX(i, radius);
		squashAttr.setX(i, squash);
		pos.needsUpdate = true;
		birth.needsUpdate = true;
		life.needsUpdate = true;
		max.needsUpdate = true;
		squashAttr.needsUpdate = true;
	}
	spawnSplash() {
		const x = Math.random() * this.w;
		const y = this.h * (.58 + Math.random() * .36);
		const ny = y / this.h;
		const p = this.screenAt(x, y, -7.25);
		const squash = .15 + (ny - .55) * .9;
		const radius = .1 + (ny - .55) * .62;
		this.placeSplash(p.x, p.y, p.z, radius, squash, .65 + Math.random() * .4);
	}
	drawCracks() {
		const now = performance.now();
		this.cracks = this.cracks.filter((crack) => now - crack.born < 2800 && crack.pts.length > 1);
		let n = 0;
		for (const crack of this.cracks) {
			const fade = 1 - (now - crack.born) / 2800;
			for (let i = 1; i < crack.pts.length && n < 160; i++) {
				const a = crack.pts[i - 1];
				const b = crack.pts[i];
				const o = n * 6;
				this.linePos[o] = a.x;
				this.linePos[o + 1] = a.y;
				this.linePos[o + 2] = a.z;
				this.linePos[o + 3] = b.x;
				this.linePos[o + 4] = b.y;
				this.linePos[o + 5] = b.z;
				const r = .89 * fade;
				const g = .69 * fade;
				const bl = .36 * fade;
				this.lineCol[o] = r;
				this.lineCol[o + 1] = g;
				this.lineCol[o + 2] = bl;
				this.lineCol[o + 3] = r;
				this.lineCol[o + 4] = g;
				this.lineCol[o + 5] = bl;
				n++;
			}
		}
		const geo = this.line.geometry;
		geo.getAttribute("position").needsUpdate = true;
		geo.getAttribute("color").needsUpdate = true;
		geo.setDrawRange(0, n * 2);
	}
	frame(dt, env) {
		this.t += dt;
		const ease = env.reduce ? 1 : .08;
		this.eyeX += (this.wantX * .55 - this.eyeX) * ease;
		this.eyeY += (-this.wantY * .32 - this.eyeY) * ease;
		this.push.z = Math.max(0, this.push.z - dt * 1.6);
		this.project();
		const ang = env.frost > .5 ? .015 : .22 + Math.sin(this.t * .21) * .05;
		this.wind.set(Math.sin(ang), -Math.cos(ang));
		const rain = env.reduce ? Math.min(env.rain, .28) : env.rain;
		this.streakMat.uniforms.uTime.value = this.t;
		this.streakMat.uniforms.uRain.value = Math.max(0, Math.min(1, rain));
		this.streakMat.uniforms.uFrost.value = env.frost;
		this.splashMat.uniforms.uTime.value = this.t;
		if (!env.reduce && rain > .08 && env.frost < .5) {
			let pending = rain * 16 * dt;
			while (pending > 0) {
				if (Math.random() < pending) this.spawnSplash();
				pending -= 1;
			}
		}
		for (const glyph of this.glyphs) {
			glyph.age += dt;
			glyph.vy -= 2.4 * dt;
			glyph.sprite.position.x += glyph.vx * dt;
			glyph.sprite.position.y += glyph.vy * dt;
			const alpha = Math.max(0, 1 - glyph.age / glyph.life);
			glyph.sprite.material.opacity = alpha;
		}
		this.glyphs = this.glyphs.filter((glyph) => {
			if (glyph.age < glyph.life) return true;
			this.scene.remove(glyph.sprite);
			glyph.sprite.material.dispose();
			return false;
		});
		this.drawCracks();
		this.renderer.render(this.scene, this.camera);
	}
	dispose() {
		this.renderer.dispose();
		this.streaks.geometry.dispose();
		this.streakMat.dispose();
		this.splashMesh.geometry.dispose();
		this.splashMat.dispose();
		this.line.geometry.dispose();
		this.line.material.dispose();
		for (const tex of this.glyphTex.values()) tex.dispose();
		for (const glyph of this.glyphs) {
			this.scene.remove(glyph.sprite);
			glyph.sprite.material.dispose();
		}
	}
};
var INITIAL = {
	cut: false,
	playing: false,
	ended: false,
	lyric: "",
	lyricKey: "",
	hint: true,
	needsGesture: false
};
function cover(w, h) {
	const iw = 1792;
	const ih = 1008;
	const scale = Math.max(w / iw, h / ih);
	const width = iw * scale;
	const height = ih * scale;
	return {
		x: (w - width) / 2,
		y: (h - height) / 2,
		w: width,
		h: height
	};
}
function spotAt(nx, ny) {
	if (nx > .34 && nx < .7 && ny > .4 && ny < .8) return {
		id: "bench",
		fx: "shake"
	};
	if (nx > .1 && nx < .34 && ny > .1 && ny < .58 || nx > .68 && nx < .94 && ny > .12 && ny < .56) return {
		id: "lamp",
		fx: "lamp"
	};
	if (ny < .22) return {
		id: "sky",
		fx: "frost"
	};
	if (ny > .58) return { id: "road" };
	return { id: "street" };
}
function lyricNodes(line) {
	return line.split(/(horrible)/i).map((part, i) => part.toLowerCase() === "horrible" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: part }, i) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: part }, i));
}
function Film() {
	const [ui, setUi] = (0, import_react.useState)(INITIAL);
	const filmRef = (0, import_react.useRef)(null);
	const stageRef = (0, import_react.useRef)(null);
	const canvasRef = (0, import_react.useRef)(null);
	const audioRef = (0, import_react.useRef)(null);
	const clockRef = (0, import_react.useRef)(null);
	const hourRef = (0, import_react.useRef)(null);
	const minRef = (0, import_react.useRef)(null);
	const progressRef = (0, import_react.useRef)(null);
	const trackRef = (0, import_react.useRef)(null);
	const plateRef = (0, import_react.useRef)(null);
	const api = (0, import_react.useRef)({
		down: (_e) => {},
		move: (_e) => {},
		up: (_e) => {},
		leave: () => {},
		toggle: () => {},
		seek: (_ratio) => {}
	});
	(0, import_react.useEffect)(() => {
		const film = filmRef.current;
		const stage = stageRef.current;
		const canvas = canvasRef.current;
		const audio = audioRef.current;
		const clock = clockRef.current;
		const progress = progressRef.current;
		const track = trackRef.current;
		const plate = plateRef.current;
		if (!film || !stage || !canvas || !audio || !clock || !progress || !track || !plate) return;
		const world = new World(canvas);
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		let dead = false;
		let directed = false;
		let playing = false;
		let ended = false;
		let useAudio = false;
		let needs = false;
		let touched = false;
		let holdZero = false;
		let visualBase = 0;
		let visualOrigin = performance.now();
		let frozen = 0;
		let armUntil = 0;
		let primed = false;
		let token = 0;
		let lookX = 0;
		let lookY = 0;
		let goalX = 0;
		let goalY = 0;
		let camS = 1.04;
		let camX = 0;
		let camY = 0;
		let clockUntil = 0;
		let frostUntil = 0;
		let lampTimer = 0;
		let last = performance.now();
		let snap = "";
		let raf = 0;
		let shakeTimer = 0;
		let drag = null;
		const resize = () => {
			const rect = stage.getBoundingClientRect();
			world.resize(rect.width, rect.height);
		};
		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(stage);
		const span = () => {
			const d = audio.duration;
			return Number.isFinite(d) && d > 1 ? d : DURATION;
		};
		const songTime = () => {
			if (!playing) return frozen;
			if (useAudio && !audio.paused && !audio.ended) return audio.currentTime;
			return Math.min(span(), Math.max(0, visualBase + (performance.now() - visualOrigin) / 1e3));
		};
		const publish = (next) => {
			if (dead) return;
			const key = [
				next.cut ? "1" : "0",
				next.playing ? "1" : "0",
				next.ended ? "1" : "0",
				next.lyricKey,
				next.lyric,
				next.hint ? "1" : "0",
				next.needsGesture ? "1" : "0"
			].join("|");
			if (key === snap) return;
			snap = key;
			setUi(next);
		};
		const go = (my, at) => {
			if (dead || my !== token) return;
			holdZero = false;
			armUntil = performance.now() + 900;
			primed = at > .2;
			visualBase = at;
			visualOrigin = performance.now();
			frozen = at;
			playing = true;
			ended = false;
			try {
				if (Math.abs((audio.currentTime || 0) - at) > .35) audio.currentTime = at;
			} catch {}
			audio.play()?.then(() => {
				if (dead || my !== token) return;
				useAudio = true;
				needs = false;
			}).catch(() => {
				if (dead || my !== token) return;
				useAudio = false;
				needs = true;
			});
		};
		const startSong = (asCut) => {
			const my = ++token;
			const length = span();
			const heard = Math.max(songTime(), audio.currentTime || 0);
			const fromStart = audio.ended || heard < .08 || heard >= length - .12;
			ended = false;
			playing = true;
			directed = asCut;
			useAudio = false;
			holdZero = fromStart;
			if (!fromStart) {
				go(my, heard);
				return;
			}
			visualBase = 0;
			visualOrigin = performance.now();
			frozen = 0;
			let started = false;
			const start = () => {
				if (started || dead || my !== token) return;
				if (audio.seeking) return;
				if (audio.currentTime > .25) return;
				started = true;
				audio.removeEventListener("seeked", start);
				go(my, 0);
			};
			audio.addEventListener("seeked", start);
			try {
				audio.currentTime = 0;
			} catch {}
			start();
			window.setTimeout(() => {
				if (started || dead || my !== token) return;
				started = true;
				audio.removeEventListener("seeked", start);
				try {
					if (audio.currentTime > .25) audio.currentTime = 0;
				} catch {}
				go(my, 0);
			}, 420);
		};
		const pauseSong = () => {
			frozen = songTime();
			token += 1;
			playing = false;
			holdZero = false;
			useAudio = false;
			audio.pause();
		};
		const finish = () => {
			if (!playing) return;
			frozen = span();
			playing = false;
			ended = true;
			directed = false;
			holdZero = false;
			useAudio = false;
			audio.pause();
		};
		const onEnded = () => {
			if (dead) return;
			finish();
		};
		audio.addEventListener("ended", onEnded);
		const idle = window.setTimeout(() => {
			if (dead || touched || playing) return;
			startSong(true);
		}, 2200);
		const local = (e) => {
			const rect = stage.getBoundingClientRect();
			return {
				x: e.clientX - rect.left,
				y: e.clientY - rect.top
			};
		};
		const norm = (x, y) => {
			const box = cover(stage.clientWidth, stage.clientHeight);
			return {
				nx: (x - box.x) / box.w,
				ny: (y - box.y) / box.h
			};
		};
		const applySpot = (spot, x, y, dragged) => {
			if (spot.fx === "shake") {
				if (!reduce) {
					film.dataset.shake = "1";
					window.clearTimeout(shakeTimer);
					shakeTimer = window.setTimeout(() => {
						film.dataset.shake = "0";
					}, 420);
				}
				world.shatter("horrible", x, y);
				world.burst(x, y);
			} else if (spot.fx === "lamp") {
				film.dataset.lamp = "1";
				window.clearTimeout(lampTimer);
				lampTimer = window.setTimeout(() => {
					film.dataset.lamp = "0";
				}, 2200);
				world.burst(x, y);
			} else if (spot.fx === "frost") {
				frostUntil = performance.now() + 3200;
				world.burst(x, y);
			} else if (spot.fx === "clock") {
				clockUntil = performance.now() + 4600;
				world.shatter("time", x, y);
				world.ripple(x, y);
			}
			if (dragged && spot.id === "road") clockUntil = performance.now() + 4200;
		};
		const placeMarks = (t, showClock) => {
			const box = cover(stage.clientWidth, stage.clientHeight);
			clock.style.left = `${box.x + box.w * .5}px`;
			clock.style.top = `${box.y + box.h * .62}px`;
			clock.classList.toggle("on", showClock);
			if (minRef.current) minRef.current.style.transform = `rotate(${t * 48}deg)`;
			if (hourRef.current) hourRef.current.style.transform = `rotate(${-t * 12}deg)`;
		};
		const frame = (now) => {
			const dt = Math.min(.05, (now - last) / 1e3);
			last = now;
			const length = span();
			const t = songTime();
			if (playing && t < 1) primed = true;
			if (playing && primed && !holdZero && now > armUntil && (audio.ended || t >= length - .05)) finish();
			const shot = shotAt(Math.min(Math.max(0, t), DURATION - .01));
			const level = playing || directed ? energyAt(Math.min(t, DURATION)) : 0;
			const frost = directed ? Boolean(shot.frost) : now < frostUntil;
			const baseRain = directed ? shot.rain : frost ? .14 : .5;
			const rain = playing || directed ? baseRain * (.82 + level * .28) : baseRain;
			if (directed && !reduce) {
				const spanShot = Math.max(.001, shot.t1 - shot.t0);
				const u = smooth((t - shot.t0) / spanShot);
				camS = shot.s0 + (shot.s1 - shot.s0) * u;
				camX = shot.x0 + (shot.x1 - shot.x0) * u;
				camY = shot.y0 + (shot.y1 - shot.y0) * u;
			} else {
				const a = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
				const restS = 1.045;
				const restX = reduce ? 0 : lookX * -2.4;
				const restY = reduce ? 0 : lookY * -1.3;
				camS += (restS - camS) * a;
				camX += (restX - camX) * a;
				camY += (restY - camY) * a;
			}
			plate.style.transform = `translate3d(${camX}%, ${camY}%, 0) scale(${camS})`;
			if (!directed) {
				lookX += (goalX - lookX) * (reduce ? 1 : .08);
				lookY += (goalY - lookY) * (reduce ? 1 : .08);
				world.look(lookX, lookY);
			} else {
				const driftX = reduce ? 0 : Math.sin(now / 7e3) * .12;
				const driftY = reduce ? 0 : Math.cos(now / 9e3) * .06;
				world.look(driftX, driftY);
			}
			world.frame(dt, {
				rain,
				frost: frost ? 1 : 0,
				reduce
			});
			const showClock = now < clockUntil || directed && Boolean(shot.clock);
			placeMarks(t, showClock);
			let ratio = 0;
			if (holdZero) ratio = 0;
			else if (playing || directed || ended) ratio = Math.min(1, Math.max(0, t / length));
			else if (audio.currentTime > 0) ratio = Math.min(1, audio.currentTime / length);
			progress.style.transform = `scaleX(${ratio})`;
			track.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
			film.dataset.cut = directed ? "1" : "0";
			film.dataset.frost = frost ? "1" : "0";
			film.dataset.playing = playing ? "1" : "0";
			const lyric = playing ? shot.lyric ?? "" : "";
			publish({
				cut: directed,
				playing,
				ended,
				lyric,
				lyricKey: playing ? shot.id : "",
				hint: !touched && !playing,
				needsGesture: needs && playing
			});
			raf = requestAnimationFrame(frame);
		};
		api.current.down = (e) => {
			if (e.button !== 0 && e.pointerType === "mouse") return;
			touched = true;
			const point = local(e);
			if (directed) {
				directed = false;
				if (!playing) startSong(false);
				return;
			}
			if (!playing) startSong(false);
			const { nx, ny } = norm(point.x, point.y);
			const spot = spotAt(nx, ny);
			drag = {
				x: point.x,
				y: point.y,
				ox: point.x,
				oy: point.y,
				moved: false,
				spot
			};
			world.part(point.x, point.y, 1.05);
			if (spot.id === "road") {
				try {
					stage.setPointerCapture(e.pointerId);
				} catch {}
				world.crackTo(point.x, point.y, true);
			}
		};
		api.current.move = (e) => {
			const point = local(e);
			const halfW = stage.clientWidth / 2 || 1;
			const halfH = stage.clientHeight / 2 || 1;
			goalX = (point.x - halfW) / halfW;
			goalY = (point.y - halfH) / halfH;
			if (directed) return;
			world.part(point.x, point.y, drag ? .95 : .42);
			if (!drag) return;
			if (Math.hypot(point.x - drag.ox, point.y - drag.oy) > 10) drag.moved = true;
			if (drag.spot.id === "road" && drag.moved) world.crackTo(point.x, point.y, false);
			drag.x = point.x;
			drag.y = point.y;
		};
		api.current.up = (e) => {
			const point = local(e);
			world.endStroke();
			if (directed || !drag) {
				drag = null;
				return;
			}
			applySpot(drag.spot, point.x, point.y, drag.moved);
			drag = null;
		};
		api.current.leave = () => {
			if (drag) return;
			goalX = 0;
			goalY = 0;
		};
		api.current.toggle = () => {
			touched = true;
			const audible = useAudio && !audio.paused;
			if (playing && directed && audible) pauseSong();
			else if (playing && audible) directed = true;
			else startSong(true);
		};
		api.current.seek = (ratio) => {
			touched = true;
			const length = span();
			const next = Math.min(Math.max(0, ratio), 1) * length;
			holdZero = false;
			try {
				audio.currentTime = next;
			} catch {}
			visualBase = Number.isFinite(audio.currentTime) ? audio.currentTime : next;
			visualOrigin = performance.now();
			frozen = visualBase;
			if (visualBase >= length - .08 && playing) finish();
			else ended = false;
		};
		raf = requestAnimationFrame(frame);
		return () => {
			dead = true;
			cancelAnimationFrame(raf);
			window.clearTimeout(idle);
			window.clearTimeout(shakeTimer);
			window.clearTimeout(lampTimer);
			observer.disconnect();
			audio.removeEventListener("ended", onEnded);
			audio.pause();
			world.dispose();
		};
	}, []);
	const icon = ui.cut && ui.playing ? "pause" : ui.ended ? "replay" : "play";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		ref: filmRef,
		className: "film",
		"data-playing": ui.playing ? "1" : "0",
		"data-cut": ui.cut ? "1" : "0",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "wash",
				style: { backgroundImage: "url(/scenes/wide.jpg)" }
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				ref: stageRef,
				className: "stage",
				onPointerDown: (e) => api.current.down(e),
				onPointerMove: (e) => api.current.move(e),
				onPointerUp: (e) => api.current.up(e),
				onPointerCancel: (e) => api.current.up(e),
				onPointerLeave: () => api.current.leave(),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						ref: plateRef,
						src: "/scenes/wide.jpg",
						alt: "",
						draggable: false,
						className: "plate on"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
						ref: canvasRef,
						className: "weather"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "lamps" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "frostveil" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "vignette" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						ref: clockRef,
						className: "clock",
						viewBox: "0 0 100 100",
						"aria-hidden": "true",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: "50",
								cy: "50",
								r: "46",
								strokeWidth: "1.1"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
								ref: hourRef,
								x1: "50",
								y1: "50",
								x2: "50",
								y2: "30",
								strokeWidth: "2"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
								ref: minRef,
								x1: "50",
								y1: "52",
								x2: "50",
								y2: "16",
								strokeWidth: "1.1"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "brand",
				children: "It's horrible"
			}),
			ui.lyric ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: ui.lyric === "horrible" ? "lyric hook" : "lyric",
				"aria-live": "polite",
				children: lyricNodes(ui.lyric)
			}, ui.lyricKey) : null,
			ui.hint ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "hint",
				children: "Touch the street."
			}) : null,
			ui.needsGesture ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "hear",
				children: "Tap play to hear it"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: trackRef,
				className: "progress-track",
				role: "slider",
				"aria-label": "Song position",
				"aria-valuemin": 0,
				"aria-valuemax": 100,
				"aria-valuenow": 0,
				onPointerDown: (e) => {
					e.stopPropagation();
					e.currentTarget.setPointerCapture(e.pointerId);
					const rect = e.currentTarget.getBoundingClientRect();
					api.current.seek((e.clientX - rect.left) / rect.width);
				},
				onPointerMove: (e) => {
					if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
					const rect = e.currentTarget.getBoundingClientRect();
					api.current.seek((e.clientX - rect.left) / rect.width);
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					ref: progressRef,
					className: "progress"
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "play",
				"data-on": ui.cut && ui.playing ? "true" : "false",
				"data-icon": icon,
				"aria-label": ui.cut && ui.playing ? "Pause the video" : ui.ended ? "Replay the video" : "Play the video",
				"aria-pressed": ui.cut && ui.playing,
				onPointerDown: (e) => e.stopPropagation(),
				onClick: () => api.current.toggle(),
				children: icon === "pause" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, {
					strokeWidth: 1.75,
					fill: "currentColor"
				}) : icon === "replay" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { strokeWidth: 1.75 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, {
					strokeWidth: 1.75,
					fill: "currentColor"
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
				ref: audioRef,
				className: "audio",
				src: "/media/its-horrible.mp3",
				preload: "auto"
			})
		]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, {});
}
//#endregion
export { Home as component };
