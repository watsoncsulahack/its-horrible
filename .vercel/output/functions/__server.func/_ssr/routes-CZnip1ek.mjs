import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { i as Pause, n as RotateCcw, r as Play } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-CZnip1ek.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var DURATION = 40.92;
var PLATES = [
	{
		id: "wide",
		src: "/scenes/wide.jpg"
	},
	{
		id: "close",
		src: "/scenes/close.jpg"
	},
	{
		id: "angry",
		src: "/scenes/angry.jpg"
	},
	{
		id: "frost",
		src: "/scenes/frost.jpg"
	},
	{
		id: "rain",
		src: "/scenes/rain.jpg"
	},
	{
		id: "wood",
		src: "/scenes/wood.jpg"
	},
	{
		id: "coat",
		src: "/scenes/coat.jpg"
	}
];
var SHOTS = [
	{
		id: "open",
		plate: "wide",
		t0: 0,
		t1: 1.2,
		s0: 1.05,
		s1: 1.1,
		x0: 0,
		y0: 1,
		x1: 0,
		y1: 0,
		rain: .4
	},
	{
		id: "so",
		plate: "wide",
		t0: 1.2,
		t1: 4.25,
		s0: 1.1,
		s1: 1.18,
		x0: 0,
		y0: 0,
		x1: -1.5,
		y1: .6,
		rain: .55,
		lyric: "so horrible, so horrible"
	},
	{
		id: "done",
		plate: "close",
		t0: 4.25,
		t1: 7.75,
		s0: 1.04,
		s1: 1.14,
		x0: 0,
		y0: 2,
		x1: 0,
		y1: -1,
		rain: .42,
		lyric: "i'm done with this life, it's horrible"
	},
	{
		id: "sad",
		plate: "wide",
		t0: 7.75,
		t1: 11.15,
		s0: 1.16,
		s1: 1.06,
		x0: 2,
		y0: 0,
		x1: -2,
		y1: 1,
		rain: .36,
		lyric: "i'm not even sad, it's horrible"
	},
	{
		id: "mad",
		plate: "angry",
		t0: 11.15,
		t1: 14.55,
		s0: 1.05,
		s1: 1.16,
		x0: -1,
		y0: 0,
		x1: 1.5,
		y1: -.4,
		rain: .88,
		lyric: "i'm angry and mad, it's horrible"
	},
	{
		id: "rain",
		plate: "rain",
		t0: 14.55,
		t1: 18.05,
		s0: 1.08,
		s1: 1.22,
		x0: 0,
		y0: 1,
		x1: .4,
		y1: -2,
		rain: 1,
		lyric: "and we still have much raining, it's horrible"
	},
	{
		id: "freeze",
		plate: "frost",
		t0: 18.05,
		t1: 21.55,
		s0: 1.06,
		s1: 1.12,
		x0: 0,
		y0: 0,
		x1: 0,
		y1: 1.2,
		rain: .14,
		frost: true,
		lyric: "freeze up and complaining, it's horrible"
	},
	{
		id: "tear",
		plate: "wood",
		t0: 21.55,
		t1: 25.05,
		s0: 1.06,
		s1: 1.16,
		x0: -.4,
		y0: 0,
		x1: 1,
		y1: -.6,
		rain: .1,
		lyric: "no tear in my eyes, it's horrible"
	},
	{
		id: "hang",
		plate: "coat",
		t0: 25.05,
		t1: 28.45,
		s0: 1.05,
		s1: 1.12,
		x0: 0,
		y0: .4,
		x1: -.8,
		y1: -.3,
		rain: .06,
		lyric: "just dry and left hanging, it's horrible"
	},
	{
		id: "time",
		plate: "wide",
		t0: 28.45,
		t1: 31.7,
		s0: 1.14,
		s1: 1.05,
		x0: 0,
		y0: -1,
		x1: 0,
		y1: 2.2,
		rain: .5,
		clock: true,
		lyric: "whose time is it anyway?"
	},
	{
		id: "h1",
		plate: "angry",
		t0: 31.7,
		t1: 33.95,
		s0: 1.08,
		s1: 1.18,
		x0: 1,
		y0: 0,
		x1: -1,
		y1: 0,
		rain: .92,
		hit: true
	},
	{
		id: "h2",
		plate: "close",
		t0: 33.95,
		t1: 35.25,
		s0: 1.06,
		s1: 1.18,
		x0: 0,
		y0: 1,
		x1: 0,
		y1: -1,
		rain: .7,
		hit: true
	},
	{
		id: "h3",
		plate: "wide",
		t0: 35.25,
		t1: 37.45,
		s0: 1.1,
		s1: 1.2,
		x0: -1.4,
		y0: 0,
		x1: 1.4,
		y1: 0,
		rain: .86,
		hit: true
	},
	{
		id: "out",
		plate: "wide",
		t0: 37.45,
		t1: 40.95,
		s0: 1.16,
		s1: 1.02,
		x0: 0,
		y0: 0,
		x1: 0,
		y1: .8,
		rain: .36,
		hit: true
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
function moodFor(plate) {
	if (plate === "angry") return "angry";
	if (plate === "frost") return "frost";
	if (plate === "rain") return "rain";
	if (plate === "wood" || plate === "coat") return "dry";
	if (plate === "close") return "close";
	return "street";
}
function moodAt(shot) {
	return moodFor(shot.plate);
}
function rainFor(plate) {
	if (plate === "angry") return .92;
	if (plate === "rain") return 1;
	if (plate === "frost") return .12;
	if (plate === "wood" || plate === "coat") return .03;
	if (plate === "close") return .3;
	return .46;
}
var Weather = class {
	canvas;
	ctx;
	dpr = 1;
	w = 0;
	h = 0;
	drops = [];
	ripples = [];
	cracks = [];
	glyphs = [];
	px = -9999;
	py = -9999;
	hot = false;
	open = null;
	repel = 0;
	rx = 0;
	ry = 0;
	constructor(canvas) {
		this.canvas = canvas;
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("canvas");
		this.ctx = ctx;
	}
	resize(w, h) {
		this.w = Math.max(1, w);
		this.h = Math.max(1, h);
		this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
		this.canvas.width = Math.floor(this.w * this.dpr);
		this.canvas.height = Math.floor(this.h * this.dpr);
		const n = Math.round(Math.min(160, Math.max(60, this.w * this.h / 13e3)));
		this.drops = Array.from({ length: n }, () => this.spawn(true));
	}
	spawn(anywhere) {
		return {
			x: Math.random() * this.w,
			y: anywhere ? Math.random() * this.h : -24,
			len: 14 + Math.random() * 20,
			spd: 460 + Math.random() * 560,
			w: Math.random() < .18 ? 1.5 : 1,
			phase: Math.random() * 10
		};
	}
	pointer(x, y, hot) {
		this.px = x;
		this.py = y;
		this.hot = hot;
	}
	ripple(x, y) {
		this.ripples.push({
			x,
			y,
			age: 0
		});
		if (this.ripples.length > 22) this.ripples.shift();
	}
	burst(x, y) {
		this.rx = x;
		this.ry = y;
		this.repel = 1;
		this.ripples.push({
			x,
			y,
			age: 0
		}, {
			x,
			y,
			age: -.12
		}, {
			x,
			y,
			age: -.24
		});
		if (this.ripples.length > 22) this.ripples.splice(0, this.ripples.length - 22);
	}
	crackTo(x, y, fresh) {
		if (fresh || !this.open) {
			const crack = {
				pts: [{
					x,
					y
				}],
				born: performance.now()
			};
			this.cracks.push(crack);
			this.open = crack;
			if (this.cracks.length > 7) this.cracks.shift();
			return;
		}
		const pts = this.open.pts;
		const last = pts[pts.length - 1];
		if (!last || Math.hypot(x - last.x, y - last.y) > 6) pts.push({
			x,
			y
		});
	}
	endStroke() {
		this.open = null;
	}
	shatter(word, x, y) {
		const chars = [...word];
		const mid = (chars.length - 1) / 2;
		chars.forEach((ch, i) => {
			this.glyphs.push({
				ch,
				x: x + (i - mid) * 18,
				y,
				vx: (i - mid) * 38 + (Math.random() - .5) * 30,
				vy: -150 - Math.random() * 110,
				age: 0,
				life: 2.5
			});
		});
	}
	frame(dt, env) {
		const ctx = this.ctx;
		const w = this.w;
		const h = this.h;
		ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);
		const rain = env.reduce ? Math.min(env.rain, .3) : env.rain;
		const show = Math.max(0, Math.min(1.15, rain));
		const wind = env.frost > .5 ? .2 : 1.5;
		const count = show < .07 ? 0 : Math.max(8, Math.floor(this.drops.length * (.2 + Math.min(1, show) * .8)));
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
					x += dx / dist * push * 42;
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
					x += dx / dist * push * 110;
					y += dy / dist * push * 48;
				}
			}
			const len = drop.len * (env.frost > .5 ? .4 : 1) * (.6 + show * .7);
			ctx.strokeStyle = env.lamp && x < w * .46 && y < h * .66 ? "rgba(226,177,92,0.62)" : "rgba(236,234,228,0.45)";
			ctx.lineWidth = drop.w;
			ctx.beginPath();
			ctx.moveTo(x, y);
			ctx.lineTo(x - wind * 3, y + len);
			ctx.stroke();
			if (!env.reduce) {
				drop.y += drop.spd * dt * (.45 + show);
				drop.x += Math.sin(drop.phase + drop.y * .012) * 10 * dt - wind * 16 * dt;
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
			ctx.strokeStyle = `rgba(236,234,228,${(1 - u) * .5})`;
			ctx.lineWidth = 1.2;
			ctx.ellipse(ripple.x, ripple.y, rx, rx * .32, 0, 0, Math.PI * 2);
			ctx.stroke();
		}
		if (this.repel > 0) {
			const u = 1 - this.repel;
			ctx.beginPath();
			ctx.strokeStyle = `rgba(226,177,92,${this.repel * .85})`;
			ctx.lineWidth = 1.6;
			ctx.arc(this.rx, this.ry, 16 + u * 250, 0, Math.PI * 2);
			ctx.stroke();
		}
		const now = performance.now();
		this.cracks = this.cracks.filter((crack) => now - crack.born < 3e3);
		for (const crack of this.cracks) {
			if (crack.pts.length < 1) continue;
			const alpha = 1 - (now - crack.born) / 3e3;
			ctx.beginPath();
			ctx.strokeStyle = `rgba(226,177,92,${.12 + alpha * .8})`;
			ctx.lineWidth = 1.7;
			ctx.shadowColor = "rgba(226,177,92,0.9)";
			ctx.shadowBlur = 16;
			ctx.moveTo(crack.pts[0].x, crack.pts[0].y);
			for (let i = 1; i < crack.pts.length; i++) ctx.lineTo(crack.pts[i].x, crack.pts[i].y);
			ctx.stroke();
			ctx.shadowBlur = 0;
		}
		ctx.font = "italic 560 30px Fraunces, Georgia, serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		for (const glyph of this.glyphs) {
			glyph.age += dt;
			glyph.vy += 760 * dt;
			glyph.x += glyph.vx * dt;
			glyph.y += glyph.vy * dt;
			ctx.fillStyle = `rgba(226,177,92,${Math.max(0, 1 - glyph.age / glyph.life)})`;
			ctx.fillText(glyph.ch, glyph.x, glyph.y);
		}
		this.glyphs = this.glyphs.filter((glyph) => glyph.age < glyph.life);
	}
};
var INITIAL = {
	scene: "wide",
	playing: false,
	ended: false,
	lyric: "",
	mood: "street",
	frost: false,
	showTitle: true,
	punchKey: "",
	hint: true,
	needsGesture: false
};
function contain(w, h) {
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
function spotAt(scene, nx, ny) {
	if (scene === "wide") {
		if (nx > .36 && nx < .68 && ny > .46 && ny < .82) return {
			id: "bench",
			label: "bench",
			go: "close",
			fx: "shake"
		};
		if (nx > .15 && nx < .32 && ny > .14 && ny < .62 || nx > .74 && nx < .94 && ny > .18 && ny < .52 || nx > .46 && nx < .64 && ny > .33 && ny < .47) return {
			id: "lamp",
			label: "lamp",
			go: "angry",
			fx: "flare"
		};
		if ((nx < .14 || nx > .86) && ny > .08 && ny < .58) return {
			id: "trees",
			label: "trees",
			go: "coat"
		};
		if (ny > .56) return {
			id: "road",
			label: "road",
			go: "rain"
		};
		return {
			id: "sky",
			label: "sky",
			go: "frost"
		};
	}
	if (scene === "close") {
		if (ny < .26) return {
			id: "back",
			label: "street",
			go: "wide"
		};
		return {
			id: "wood",
			label: "wood",
			go: "wood",
			fx: "dry"
		};
	}
	if (scene === "wood") return {
		id: "hang",
		label: "hanging",
		go: "coat"
	};
	if (scene === "coat" || scene === "frost") return {
		id: "back",
		label: "street",
		go: "wide"
	};
	if (scene === "angry") {
		if (ny > .7) return {
			id: "back",
			label: "street",
			go: "wide"
		};
		return {
			id: "flare",
			label: "flare",
			fx: "flare"
		};
	}
	if (scene === "rain") {
		if (ny < .4) return {
			id: "back",
			label: "street",
			go: "wide"
		};
		return {
			id: "asphalt",
			label: "asphalt",
			fx: "clock"
		};
	}
	return {
		id: "back",
		label: "street",
		go: "wide"
	};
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
	const bloomRef = (0, import_react.useRef)(null);
	const clockRef = (0, import_react.useRef)(null);
	const hourRef = (0, import_react.useRef)(null);
	const minRef = (0, import_react.useRef)(null);
	const progressRef = (0, import_react.useRef)(null);
	const tagRef = (0, import_react.useRef)(null);
	const shockRef = (0, import_react.useRef)(null);
	const flashRef = (0, import_react.useRef)(null);
	const plateRefs = (0, import_react.useRef)({});
	const api = (0, import_react.useRef)({
		down: (_e) => {},
		move: (_e) => {},
		up: (_e) => {},
		leave: () => {},
		toggle: () => {}
	});
	(0, import_react.useEffect)(() => {
		const film = filmRef.current;
		const stage = stageRef.current;
		const canvas = canvasRef.current;
		const audio = audioRef.current;
		const bloom = bloomRef.current;
		const clock = clockRef.current;
		const progress = progressRef.current;
		const tag = tagRef.current;
		const shock = shockRef.current;
		const flash = flashRef.current;
		if (!film || !stage || !canvas || !audio || !bloom || !clock || !progress || !tag || !shock || !flash) return;
		const weather = new Weather(canvas);
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		let dead = false;
		let explore = "wide";
		let playing = false;
		let ended = false;
		let useAudio = false;
		let needs = false;
		let discovered = false;
		let holdZero = false;
		let visualBase = 0;
		let visualOrigin = performance.now();
		let armUntil = 0;
		let primed = false;
		let token = 0;
		let lookX = 0;
		let lookY = 0;
		let goalX = 0;
		let goalY = 0;
		let clockUntil = 0;
		let flareUntil = 0;
		let titleUntil = performance.now() + 2800;
		let last = performance.now();
		let snap = "";
		let raf = 0;
		let shakeTimer = 0;
		let flashTimer = 0;
		let drag = null;
		const resize = () => {
			const rect = stage.getBoundingClientRect();
			weather.resize(rect.width, rect.height);
		};
		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(stage);
		const span = () => {
			const d = audio.duration;
			return Number.isFinite(d) && d > 1 ? d : DURATION;
		};
		const songTime = () => {
			if (useAudio && !audio.paused && !audio.ended) return audio.currentTime;
			return Math.min(span(), Math.max(0, visualBase + (performance.now() - visualOrigin) / 1e3));
		};
		const publish = (next) => {
			if (dead) return;
			const key = [
				next.scene,
				next.playing ? "1" : "0",
				next.ended ? "1" : "0",
				next.lyric,
				next.mood,
				next.frost ? "1" : "0",
				next.showTitle ? "1" : "0",
				next.punchKey,
				next.hint ? "1" : "0",
				next.needsGesture ? "1" : "0"
			].join("|");
			if (key === snap) return;
			snap = key;
			setUi(next);
		};
		const setTag = (text, x, y, on) => {
			tag.textContent = text;
			tag.style.left = `${x}px`;
			tag.style.top = `${y}px`;
			tag.style.opacity = on && text.length > 0 ? "1" : "0";
			tag.style.transform = x > stage.clientWidth * .62 ? "translate(calc(-100% - 14px), 18px)" : "translate(14px, 18px)";
		};
		const go = (my, fromStart) => {
			if (dead || my !== token) return;
			holdZero = false;
			armUntil = performance.now() + 900;
			primed = !fromStart;
			visualBase = fromStart ? 0 : audio.currentTime || 0;
			visualOrigin = performance.now();
			playing = true;
			ended = false;
			titleUntil = 0;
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
		const startSong = () => {
			const my = ++token;
			const length = span();
			const fromStart = audio.ended || audio.currentTime < .08 || audio.currentTime >= length - .12;
			ended = false;
			playing = true;
			useAudio = false;
			titleUntil = 0;
			holdZero = fromStart;
			if (!fromStart) {
				go(my, false);
				return;
			}
			let started = false;
			const start = () => {
				if (started || dead || my !== token) return;
				if (audio.seeking) return;
				if (audio.currentTime > .25) return;
				started = true;
				audio.removeEventListener("seeked", start);
				go(my, true);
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
				go(my, true);
			}, 420);
		};
		const pauseSong = () => {
			token += 1;
			playing = false;
			holdZero = false;
			useAudio = false;
			audio.pause();
		};
		const finish = () => {
			if (!playing) return;
			playing = false;
			ended = true;
			holdZero = false;
			useAudio = false;
			audio.pause();
			if (explore === "wide") titleUntil = performance.now() + 3200;
		};
		const onEnded = () => {
			if (dead) return;
			finish();
		};
		audio.addEventListener("ended", onEnded);
		const local = (e) => {
			const rect = stage.getBoundingClientRect();
			return {
				x: e.clientX - rect.left,
				y: e.clientY - rect.top
			};
		};
		const norm = (x, y) => {
			const box = contain(stage.clientWidth, stage.clientHeight);
			return {
				nx: (x - box.x) / box.w,
				ny: (y - box.y) / box.h
			};
		};
		const strike = (x, y) => {
			weather.burst(x, y);
			const word = (shotAt(songTime()).lyric ?? "horrible").split(/[^a-z]+/i).filter(Boolean).pop() || "horrible";
			weather.shatter(word.toLowerCase(), x, y);
			flareUntil = performance.now() + 760;
			shock.style.left = `${x}px`;
			shock.style.top = `${y}px`;
			shock.style.animation = "none";
			shock.offsetWidth;
			shock.style.animation = "shock 720ms ease-out";
			flash.style.transition = "none";
			flash.style.opacity = "0.5";
			window.clearTimeout(flashTimer);
			flashTimer = window.setTimeout(() => {
				flash.style.transition = "opacity 480ms ease";
				flash.style.opacity = "0";
			}, 90);
		};
		const applySpot = (spot, x, y, dragged) => {
			titleUntil = 0;
			if (spot.go && spot.go !== explore) {
				explore = spot.go;
				discovered = true;
			}
			if (spot.fx === "shake") {
				if (!reduce) {
					film.dataset.shake = "1";
					window.clearTimeout(shakeTimer);
					shakeTimer = window.setTimeout(() => {
						film.dataset.shake = "0";
					}, 460);
				}
				weather.shatter("horrible", x, y);
			} else if (spot.fx === "flare") flareUntil = performance.now() + 1500;
			else if (spot.fx === "clock") {
				clockUntil = performance.now() + 4600;
				weather.shatter("time", x, y);
				weather.ripple(x, y);
			} else if (spot.fx === "dry") weather.shatter("dry", x, y);
			if (dragged && (spot.id === "road" || spot.id === "asphalt")) {
				clockUntil = performance.now() + 4600;
				discovered = true;
			}
		};
		const placeMarks = (t, showClock, hot) => {
			const box = contain(stage.clientWidth, stage.clientHeight);
			bloom.style.left = `${box.x + box.w * .22}px`;
			bloom.style.top = `${box.y + box.h * .38}px`;
			clock.style.left = `${box.x + box.w * .5}px`;
			clock.style.top = `${box.y + box.h * .78}px`;
			clock.style.opacity = showClock ? "0.82" : "0";
			if (minRef.current) minRef.current.style.transform = `rotate(${t * 52}deg)`;
			if (hourRef.current) hourRef.current.style.transform = `rotate(${-t * 14}deg)`;
			bloom.style.opacity = String(Math.min(1, hot));
		};
		const frame = (now) => {
			const dt = Math.min(.05, (now - last) / 1e3);
			last = now;
			const length = span();
			const t = playing ? songTime() : 0;
			if (playing && t < 1) primed = true;
			if (playing && primed && !holdZero && now > armUntil && (audio.ended || t >= length - .05)) finish();
			const shot = shotAt(Math.min(t, Math.max(0, DURATION - .01)));
			const level = playing ? energyAt(Math.min(t, DURATION)) : 0;
			const shown = playing ? "wide" : explore;
			const mood = playing ? moodAt(shot) : moodFor(explore);
			const frost = playing ? Boolean(shot.frost) : explore === "frost";
			const baseRain = playing ? shot.rain : rainFor(explore);
			const rain = playing ? baseRain * (.78 + level * .4) : baseRain;
			let lyric = "";
			let punchKey = "";
			const showClock = now < clockUntil || playing && Boolean(shot.clock);
			const showTitle = !playing && shown === "wide" && now < titleUntil;
			if (playing) {
				lyric = shot.lyric ?? "";
				if (shot.hit && t - shot.t0 < .7) punchKey = shot.id;
				if (showTitle) lyric = "";
			}
			lookX += (goalX - lookX) * (reduce ? 1 : .06);
			lookY += (goalY - lookY) * (reduce ? 1 : .06);
			const drift = playing && !reduce ? Math.sin(now / 5200) * .28 : 0;
			const xform = reduce ? "scale(1.04)" : `translate3d(${lookX * 1.15 + drift}%, ${lookY * .75}%, 0) scale(1.055)`;
			for (const plate of PLATES) {
				const node = plateRefs.current[plate.id];
				if (!node) continue;
				node.style.transform = plate.id === shown ? xform : "scale(1.04)";
			}
			const flare = now < flareUntil ? .55 : 0;
			const angry = mood === "angry" ? .28 : 0;
			const dry = mood === "dry" ? -.12 : 0;
			const bloomLevel = .2 + (playing ? level * .72 : .12) + flare + angry + dry;
			weather.frame(dt, {
				rain,
				frost: frost ? 1 : 0,
				lamp: mood !== "dry",
				reduce
			});
			placeMarks(playing ? t : audio.currentTime || 0, showClock && !showTitle, Math.max(0, bloomLevel));
			let ratio = 0;
			if (holdZero) ratio = 0;
			else if (playing) ratio = Math.min(1, Math.max(0, t / length));
			else if (ended) ratio = 1;
			else if (audio.currentTime > 0) ratio = Math.min(1, audio.currentTime / length);
			progress.style.transform = `scaleX(${ratio})`;
			publish({
				scene: shown,
				playing,
				ended,
				lyric,
				mood,
				frost,
				showTitle,
				punchKey,
				hint: !playing && !discovered && !showTitle,
				needsGesture: needs && playing
			});
			raf = requestAnimationFrame(frame);
		};
		api.current.down = (e) => {
			if (e.button !== 0 && e.pointerType === "mouse") return;
			const point = local(e);
			if (playing) {
				strike(point.x, point.y);
				return;
			}
			const { nx, ny } = norm(point.x, point.y);
			const spot = spotAt(explore, nx, ny);
			drag = {
				x: point.x,
				y: point.y,
				ox: point.x,
				oy: point.y,
				moved: false,
				spot
			};
			if (spot.id === "road" || spot.id === "asphalt") {
				try {
					stage.setPointerCapture(e.pointerId);
				} catch {}
				weather.crackTo(point.x, point.y, true);
			}
		};
		api.current.move = (e) => {
			const point = local(e);
			const halfW = stage.clientWidth / 2 || 1;
			const halfH = stage.clientHeight / 2 || 1;
			goalX = (point.x - halfW) / halfW;
			goalY = (point.y - halfH) / halfH;
			if (playing) {
				setTag("", 0, 0, false);
				return;
			}
			const { nx, ny } = norm(point.x, point.y);
			const spot = spotAt(explore, nx, ny);
			setTag(spot.label, point.x, point.y, e.pointerType === "mouse");
			if (!drag) return;
			if (Math.hypot(point.x - drag.ox, point.y - drag.oy) > 12) drag.moved = true;
			if ((drag.spot.id === "road" || drag.spot.id === "asphalt") && drag.moved) weather.crackTo(point.x, point.y, false);
			drag.x = point.x;
			drag.y = point.y;
		};
		api.current.up = (e) => {
			const point = local(e);
			weather.endStroke();
			if (playing || !drag) {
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
			setTag("", 0, 0, false);
		};
		api.current.toggle = () => {
			if (playing) pauseSong();
			else startSong();
		};
		raf = requestAnimationFrame(frame);
		return () => {
			dead = true;
			cancelAnimationFrame(raf);
			window.clearTimeout(shakeTimer);
			window.clearTimeout(flashTimer);
			observer.disconnect();
			audio.removeEventListener("ended", onEnded);
			audio.pause();
		};
	}, []);
	const icon = ui.playing ? "pause" : ui.ended ? "replay" : "play";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		ref: filmRef,
		className: "film",
		"data-title": ui.showTitle ? "1" : "0",
		"data-frost": ui.frost ? "1" : "0",
		"data-mood": ui.mood,
		"data-playing": ui.playing ? "1" : "0",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "wash",
				style: { backgroundImage: `url(${PLATES.find((plate) => plate.id === ui.scene)?.src ?? PLATES[0].src})` }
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
					PLATES.map((plate) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						ref: (node) => {
							plateRefs.current[plate.id] = node;
						},
						src: plate.src,
						alt: "",
						draggable: false,
						className: ui.scene === plate.id ? "plate on" : "plate"
					}, plate.id)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
						ref: canvasRef,
						className: "weather"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: bloomRef,
						className: "bloom"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "frostveil" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "vignette" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: shockRef,
						className: "shock"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: flashRef,
						className: "flash"
					}),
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
								strokeWidth: "1.4"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
								ref: hourRef,
								x1: "50",
								y1: "50",
								x2: "50",
								y2: "30",
								strokeWidth: "2.2"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
								ref: minRef,
								x1: "50",
								y1: "52",
								x2: "50",
								y2: "16",
								strokeWidth: "1.3"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: tagRef,
						className: "tag"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grain",
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "brand",
				children: ["It's Horrible", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Anti-folk" })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "titlebox",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h1", {
					className: "title",
					children: [
						"It's",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: "horrible" })
					]
				})
			}),
			ui.lyric ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "lyric",
				"aria-live": "polite",
				children: lyricNodes(ui.lyric)
			}, ui.lyric) : null,
			ui.punchKey ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "punch",
				"aria-hidden": "true",
				children: "horrible"
			}, ui.punchKey) : null,
			ui.hint ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "hint",
				children: "The bench. The lamps. The road."
			}) : null,
			ui.needsGesture ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "hear",
				children: "Tap play to hear it"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "progress-track",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					ref: progressRef,
					className: "progress"
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "play",
				"data-on": ui.playing ? "true" : "false",
				"data-icon": icon,
				"aria-label": ui.playing ? "Pause the song" : ui.ended ? "Replay the song" : "Play the song",
				"aria-pressed": ui.playing,
				onPointerDown: (e) => e.stopPropagation(),
				onClick: () => api.current.toggle(),
				children: ui.playing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, {
					strokeWidth: 1.75,
					fill: "currentColor"
				}) : ui.ended ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { strokeWidth: 1.75 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, {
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
