import * as THREE from "three";

export type WorldEnv = {
  rain: number;
  frost: number;
  reduce: boolean;
};

type Crack = { pts: THREE.Vector3[]; born: number };
type Glyph = {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

const STREAKS = 2800;
const SPLASHES = 72;
const WINDOW = 8;

const streakVert = /* glsl */ `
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

const streakFrag = /* glsl */ `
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

const splashVert = /* glsl */ `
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

const splashFrag = /* glsl */ `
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

export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 0.08, 30);
  private streakMat: THREE.ShaderMaterial;
  private splashMat: THREE.ShaderMaterial;
  private streaks: THREE.Mesh;
  private splashMesh: THREE.Mesh;
  private splashCursor = 0;
  private line: THREE.LineSegments;
  private linePos = new Float32Array(480 * 3);
  private lineCol = new Float32Array(480 * 3);
  private cracks: Crack[] = [];
  private open: Crack | null = null;
  private glyphs: Glyph[] = [];
  private glyphTex = new Map<string, THREE.Texture>();
  private wantX = 0;
  private wantY = 0;
  private eyeX = 0;
  private eyeY = 0;
  private push = new THREE.Vector3(0, -10, 0);
  private wind = new THREE.Vector2(0.14, -0.99);
  private ndc = new THREE.Vector3();
  private ray = new THREE.Vector3();
  private w = 1;
  private h = 1;
  private t = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 0, 0);

    const rainBlend = {
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    } as const;

    this.streakMat = new THREE.ShaderMaterial({
      vertexShader: streakVert,
      fragmentShader: streakFrag,
      ...rainBlend,
      uniforms: {
        uTime: { value: 0 },
        uRain: { value: 0.5 },
        uFrost: { value: 0 },
        uWind: { value: this.wind },
        uBurst: { value: this.push },
      },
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
      if (roll > 0.92) {
        kind = 2;
        z = -1.95 - Math.random() * 0.55;
        speeds[i] = 4.2 + Math.random() * 2.4;
      } else if (roll > 0.64) {
        kind = 1;
        z = -5.8 - Math.random() * 1.7;
        speeds[i] = 2.2 + Math.random() * 2.2;
      } else {
        const u = Math.pow(Math.random(), 0.7);
        z = -2.35 - u * 4.6;
        speeds[i] = 3.3 + Math.random() * 3.8;
      }
      const dist = -z;
      const half = 6.2 * (dist / WINDOW) * 1.2;
      origins[i * 3] = (Math.random() * 2 - 1) * half;
      origins[i * 3 + 1] = (Math.random() * 2 - 1) * 7;
      origins[i * 3 + 2] = z;
      seeds[i] = Math.random();
      kinds[i] = kind;
    }
    const quad = new Float32Array([
      -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
    ]);
    const streakGeo = new THREE.InstancedBufferGeometry();
    streakGeo.setAttribute("position", new THREE.BufferAttribute(quad, 3));
    streakGeo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origins, 3));
    streakGeo.setAttribute("aSpeed", new THREE.InstancedBufferAttribute(speeds, 1));
    streakGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    streakGeo.setAttribute("aKind", new THREE.InstancedBufferAttribute(kinds, 1));
    streakGeo.instanceCount = STREAKS;
    this.streaks = new THREE.Mesh(streakGeo, this.streakMat);
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);

    this.splashMat = new THREE.ShaderMaterial({
      vertexShader: splashVert,
      fragmentShader: splashFrag,
      ...rainBlend,
      uniforms: { uTime: { value: 0 } },
    });
    this.splashMat.toneMapped = false;
    const splashPos = new Float32Array(SPLASHES * 3);
    const splashBirth = new Float32Array(SPLASHES);
    const splashLife = new Float32Array(SPLASHES);
    const splashMax = new Float32Array(SPLASHES);
    const splashSquash = new Float32Array(SPLASHES);
    for (let i = 0; i < SPLASHES; i++) {
      splashBirth[i] = -10;
      splashLife[i] = 0.9;
      splashMax[i] = 0.2;
      splashSquash[i] = 0.34;
      splashPos[i * 3 + 1] = -2;
      splashPos[i * 3 + 2] = -WINDOW + 0.8;
    }
    const splashGeo = new THREE.InstancedBufferGeometry();
    splashGeo.setAttribute("position", new THREE.BufferAttribute(quad, 3));
    splashGeo.setAttribute("aPos", new THREE.InstancedBufferAttribute(splashPos, 3));
    splashGeo.setAttribute("aBirth", new THREE.InstancedBufferAttribute(splashBirth, 1));
    splashGeo.setAttribute("aLife", new THREE.InstancedBufferAttribute(splashLife, 1));
    splashGeo.setAttribute("aMax", new THREE.InstancedBufferAttribute(splashMax, 1));
    splashGeo.setAttribute("aSquash", new THREE.InstancedBufferAttribute(splashSquash, 1));
    splashGeo.instanceCount = SPLASHES;
    this.splashMesh = new THREE.Mesh(splashGeo, this.splashMat);
    this.splashMesh.frustumCulled = false;
    this.scene.add(this.splashMesh);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(this.linePos, 3));
    lineGeo.setAttribute("color", new THREE.BufferAttribute(this.lineCol, 3));
    lineGeo.setDrawRange(0, 0);
    this.line = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthTest: false,
        blending: THREE.NormalBlending,
      }),
    );
    this.line.frustumCulled = false;
    this.scene.add(this.line);
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.project();
  }

  look(nx: number, ny: number) {
    this.wantX = nx;
    this.wantY = ny;
  }

  private project() {
    const dist = WINDOW;
    const halfH = Math.tan(THREE.MathUtils.degToRad(46) / 2) * dist;
    const halfW = halfH * (this.w / this.h);
    const near = 0.08;
    const s = near / dist;
    this.camera.position.set(this.eyeX, this.eyeY, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.eyeX, this.eyeY, -1);
    this.camera.updateMatrixWorld();
    this.camera.projectionMatrix.makePerspective(
      (-halfW - this.eyeX) * s,
      (halfW - this.eyeX) * s,
      (halfH - this.eyeY) * s,
      (-halfH - this.eyeY) * s,
      near,
      30,
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
  }

  private screenAt(x: number, y: number, zPlane: number) {
    this.ndc.set((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1, 0.5);
    this.ray.copy(this.ndc).unproject(this.camera);
    this.ray.sub(this.camera.position);
    const len = this.ray.length() || 1;
    this.ray.multiplyScalar(1 / len);
    const travel = (zPlane - this.camera.position.z) / (this.ray.z || -1);
    return this.camera.position.clone().addScaledVector(this.ray, travel);
  }

  burst(x: number, y: number) {
    const p = this.screenAt(x, y, -2.2);
    this.push.set(p.x, p.y, 1.15);
    this.ripple(x, y);
    this.ripple(x + 16, y + 12);
    this.ripple(x - 18, y + 8);
  }

  part(x: number, y: number, power: number) {
    const p = this.screenAt(x, y, -2.35);
    this.push.set(p.x, p.y, power);
    if (power > 0.7 && Math.random() < 0.45) this.ripple(x, y);
  }

  ripple(x: number, y: number) {
    const ny = y / this.h;
    const z = ny > 0.52 ? -WINDOW + 0.7 : -3.1;
    const p = this.screenAt(x, y, z);
    const squash = ny > 0.52 ? 0.16 + (ny - 0.52) * 0.85 : 0.9;
    const radius = ny > 0.52 ? 0.1 + (ny - 0.52) * 0.55 : 0.14 + Math.random() * 0.08;
    this.placeSplash(p.x, p.y, p.z, radius, squash, 0.7 + Math.random() * 0.35);
  }

  crackTo(x: number, y: number, fresh: boolean) {
    const p = this.screenAt(x, y, -WINDOW + 1.1);
    if (fresh || !this.open) {
      const crack = { pts: [p], born: performance.now() };
      this.cracks.push(crack);
      this.open = crack;
      if (this.cracks.length > 6) this.cracks.shift();
      return;
    }
    const last = this.open.pts[this.open.pts.length - 1];
    if (!last || last.distanceTo(p) > 0.08) this.open.pts.push(p);
  }

  endStroke() {
    this.open = null;
  }

  shatter(word: string, x: number, y: number) {
    const chars = [...word];
    const origin = this.screenAt(x, y, -2.1);
    const mid = (chars.length - 1) / 2;
    chars.forEach((ch, i) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.letter(ch),
          transparent: true,
          depthWrite: false,
          depthTest: false,
          color: 0xe2b15c,
        }),
      );
      sprite.position.copy(origin);
      sprite.position.x += (i - mid) * 0.28;
      sprite.scale.set(0.2, 0.2, 1);
      sprite.material.rotation = (i - mid) * 0.18;
      this.scene.add(sprite);
      this.glyphs.push({
        sprite,
        vx: (i - mid) * 0.42,
        vy: 0.85 + Math.random() * 0.35,
        age: 0,
        life: 1.7,
      });
    });
  }

  private letter(ch: string) {
    const cached = this.glyphTex.get(ch);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      const blank = new THREE.Texture();
      this.glyphTex.set(ch, blank);
      return blank;
    }
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = "#e8c27a";
    ctx.font = "italic 96px Fraunces, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, 64, 72);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.glyphTex.set(ch, tex);
    return tex;
  }

  private placeSplash(x: number, y: number, z: number, radius: number, squash: number, lifeSpan: number) {
    const i = this.splashCursor;
    this.splashCursor = (this.splashCursor + 1) % SPLASHES;
    const geo = this.splashMesh.geometry;
    const pos = geo.getAttribute("aPos") as THREE.InstancedBufferAttribute;
    const birth = geo.getAttribute("aBirth") as THREE.InstancedBufferAttribute;
    const life = geo.getAttribute("aLife") as THREE.InstancedBufferAttribute;
    const max = geo.getAttribute("aMax") as THREE.InstancedBufferAttribute;
    const squashAttr = geo.getAttribute("aSquash") as THREE.InstancedBufferAttribute;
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

  private spawnSplash() {
    const x = Math.random() * this.w;
    const y = this.h * (0.58 + Math.random() * 0.36);
    const ny = y / this.h;
    const p = this.screenAt(x, y, -WINDOW + 0.75);
    const squash = 0.15 + (ny - 0.55) * 0.9;
    const radius = 0.1 + (ny - 0.55) * 0.62;
    this.placeSplash(p.x, p.y, p.z, radius, squash, 0.65 + Math.random() * 0.4);
  }

  private drawCracks() {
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
        const r = 0.89 * fade;
        const g = 0.69 * fade;
        const bl = 0.36 * fade;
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
    (geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, n * 2);
  }

  frame(dt: number, env: WorldEnv) {
    this.t += dt;
    const ease = env.reduce ? 1 : 0.08;
    this.eyeX += (this.wantX * 0.55 - this.eyeX) * ease;
    this.eyeY += (-this.wantY * 0.32 - this.eyeY) * ease;
    this.push.z = Math.max(0, this.push.z - dt * 1.6);
    this.project();

    const ang = env.frost > 0.5 ? 0.015 : 0.22 + Math.sin(this.t * 0.21) * 0.05;
    this.wind.set(Math.sin(ang), -Math.cos(ang));

    const rain = env.reduce ? Math.min(env.rain, 0.28) : env.rain;
    this.streakMat.uniforms.uTime.value = this.t;
    this.streakMat.uniforms.uRain.value = Math.max(0, Math.min(1, rain));
    this.streakMat.uniforms.uFrost.value = env.frost;
    this.splashMat.uniforms.uTime.value = this.t;

    if (!env.reduce && rain > 0.08 && env.frost < 0.5) {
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
      (glyph.sprite.material as THREE.SpriteMaterial).opacity = alpha;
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
    (this.line.material as THREE.Material).dispose();
    for (const tex of this.glyphTex.values()) tex.dispose();
    for (const glyph of this.glyphs) {
      this.scene.remove(glyph.sprite);
      glyph.sprite.material.dispose();
    }
  }
}
