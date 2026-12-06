import * as THREE from "three";
import {
  IMG_W, IMG_H, rayDir, refCam, PLATE_FAR, LAMP1, LAMP2, BENCH_CENTER, PLATE_M, PLATE_V0, PLATE_V1,
  Z_SEAT_FRONT, SEAT_DEPTH, SEAT_TOP,
} from "./geo";
import { buildBenchGeometry, benchMaterial, getBenchSurfaces } from "./bench";
import type { DayState } from "./day";

const NOISE = /* glsl */ `
float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*nn(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }
`;

export type Env = { t: number; rain: number; frost: number; energy: number; pulse: number; sub: number; beatAge: number; beatAmp: number; dt: number };

export class Stage {
  scene = new THREE.Scene();
  overlay = new THREE.Scene();
  overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  bench!: THREE.Mesh;
  benchMirror!: THREE.Mesh;
  pickables: THREE.Object3D[] = [];
  ground: THREE.Mesh;
  spot1: THREE.SpotLight;
  spot2: THREE.SpotLight;
  flash: THREE.PointLight;
  hemi: THREE.HemisphereLight;
  common = {
    uTime: { value: 0 },
    uRain: { value: 0.4 },
    uFrost: { value: 0 },
    uEnergy: { value: 0 },
    uBurst: { value: new THREE.Vector4(0, 0, -5, -100) },
    uLamp1: { value: LAMP1.clone() },
    uLamp2: { value: LAMP2.clone() },
    uFall: { value: 0 },
    uBench: { value: new THREE.Vector2(BENCH_CENTER.x, BENCH_CENTER.z) },
    // time of day
    uExp: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uHi: { value: 0 }, uHiThr: { value: 0.6 },
    uDeWarm: { value: 0 }, uSkyK: { value: 0 }, uSkyTop: { value: new THREE.Vector3() }, uSkyHor: { value: new THREE.Vector3() }, uHaze: { value: 0 },
    uLampOn: { value: 1 }, uFogCol: { value: new THREE.Vector3(0.47, 0.5, 0.55) }, uFogK: { value: 1 },
    uRainVis: { value: 1 }, uRainCol: { value: new THREE.Vector3(0.62, 0.68, 0.78) }, uVig: { value: 0.62 },
    uNoise: { value: null as THREE.Texture | null },
  };
  private coldCard!: THREE.Mesh;
  private beatHalo!: THREE.Mesh;
  private bassDroplets!: THREE.Mesh;
  private bassMist!: THREE.Mesh;
  private warm = new THREE.Color(0xffc98a);
  private cold = new THREE.Color(0x9cc4ff);
  private hemiFrost = new THREE.Color(0x9ab8e8);
  private fall = 0;
  plate!: THREE.Mesh;
  plateMats!: { plain: THREE.MeshBasicMaterial; frost: THREE.MeshBasicMaterial };
  private flashScale = 9;
  private benchU: any[] = [];
  private overlayMat!: THREE.ShaderMaterial;
  private coneMats: THREE.ShaderMaterial[] = [];
  private rain!: THREE.Mesh;
  private splashes!: THREE.Mesh;
  private rainCount: number;

  constructor(tex: { bg: THREE.Texture; chair: THREE.Texture; env: THREE.Texture | null; noise: THREE.Texture }, opts: { mobile: boolean }) {
    const { scene } = this;
    this.common.uNoise.value = tex.noise;
    this.rainCount = opts.mobile ? 2600 : 6000;

    // ---------- background plate: exact ground plane + 26 m backdrop ----------
    scene.add(this.buildPlate(tex.bg));

    // ---------- lights ----------
    this.hemi = new THREE.HemisphereLight(0xb8c4d6, 0x2a2824, 0.55);
    scene.add(this.hemi);
    const warm = 0xffc98a;
    this.spot1 = new THREE.SpotLight(warm, 9, 60, 0.42, 0.75, 0);
    this.spot1.position.copy(LAMP1);
    this.spot1.target.position.copy(BENCH_CENTER);
    this.spot1.castShadow = true;
    this.spot1.shadow.mapSize.set(opts.mobile ? 1024 : 2048, opts.mobile ? 1024 : 2048);
    this.spot1.shadow.camera.near = 10;
    this.spot1.shadow.camera.far = 45;
    this.spot1.shadow.bias = -0.0004;
    this.spot1.shadow.radius = 3;
    this.spot1.angle = Math.atan(2.6 / LAMP1.distanceTo(BENCH_CENTER));
    scene.add(this.spot1, this.spot1.target);
    this.spot2 = new THREE.SpotLight(0xffd7a8, 3.5, 70, 0.3, 0.9, 0);
    this.spot2.position.copy(LAMP2);
    this.spot2.target.position.copy(BENCH_CENTER).add(new THREE.Vector3(0, 0, 0.4));
    this.spot2.angle = Math.atan(3.0 / LAMP2.distanceTo(BENCH_CENTER));
    scene.add(this.spot2, this.spot2.target);
    this.flash = new THREE.PointLight(0xdfe9ff, 0, 4.5, 1.6);
    scene.add(this.flash);

    // ---------- bench ----------
    const geo = buildBenchGeometry();
    const bm = benchMaterial(tex.chair, false, tex.noise);
    this.bench = new THREE.Mesh(geo, bm.material);
    this.bench.castShadow = true;
    this.bench.receiveShadow = true;
    scene.add(this.bench);
    const mm = benchMaterial(tex.chair, true, tex.noise);
    this.benchMirror = new THREE.Mesh(geo, mm.material);
    this.benchMirror.scale.y = -1;
    this.benchMirror.renderOrder = 2;
    (mm.material as THREE.Material).depthTest = false;
    scene.add(this.benchMirror);
    this.benchU = [bm.uniforms, mm.uniforms];

    // ground: shadow catcher + contact occlusion (drawn over the plate)
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.32, color: 0x05070a, depthWrite: false }),
    );
    this.ground.position.set(BENCH_CENTER.x, 0.002, BENCH_CENTER.z + 2);
    this.ground.receiveShadow = true;
    this.ground.renderOrder = 1;
    scene.add(this.ground);
    scene.add(this.buildContactShadow());
    this.beatHalo = this.buildBeatHalo();
    scene.add(this.beatHalo);
    this.bassDroplets = this.buildBassDroplets(opts.mobile ? 1200 : 1800);
    scene.add(this.bassDroplets);
    this.bassMist = this.buildBassMist(opts.mobile ? 400 : 560);
    scene.add(this.bassMist);
    this.pickables = [this.bench, this.ground];

    // ---------- atmosphere ----------
    for (const [lamp, k] of [[LAMP1, 0.9], [LAMP2, 0.3]] as const) scene.add(this.buildCone(lamp, k));
    for (const [lamp, k] of [[LAMP1, 1], [LAMP2, 0.7]] as const) scene.add(this.buildGlow(lamp, k));
    for (const [z, d] of [[-2.6, 0.24], [-6.2, 0.6], [-13, 0.85]] as const) scene.add(this.buildFogCard(z, d));
    this.coldCard = this.buildFogCard(-3.5, 0.0, 1);
    this.coldCard.visible = false; // only drawn while it's freezing (saves a full-screen pass)
    scene.add(this.coldCard);

    // ---------- rain ----------
    this.rain = this.buildRain(this.rainCount);
    scene.add(this.rain);
    this.splashes = this.buildSplashes(opts.mobile ? 160 : 260);
    scene.add(this.splashes);

    // ---------- screen overlay: frost, vignette, grain ----------
    this.overlayMat = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uAspect: { value: 1 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime, uFrost, uAspect, uEnergy, uVig;
        ${NOISE}
        void main(){
          float r = length(vUv*2.0-1.0);
          float vig = smoothstep(0.55, 1.45, r);
          float grain = (hh(gl_FragCoord.xy + fract(uTime*7.3)*91.0) - 0.5) * 0.035;
          float a = clamp(vig*uVig + abs(grain), 0.0, 0.9);
          vec3 c = vec3(max(grain, 0.0)*6.0);
          gl_FragColor = vec4(c, a);
        }`,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overlayMat);
    q.frustumCulled = false;
    this.overlay.add(q);

  }

  private buildPlate(bg: THREE.Texture) {
    // The plate mesh extends well beyond the photo (mirrored) so the camera has room to
    // orbit / zoom out / sit behind the reference viewpoint without ever seeing the void.
    const GX = 100, GY = 300, M = PLATE_M, V0 = PLATE_V0, V1 = PLATE_V1;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const mir = (a: number) => Math.abs((((a + 1) % 2) + 2) % 2 - 1); // triangle wave: mirrored repeat
    for (let j = 0; j <= GY; j++) {
      for (let i = 0; i <= GX; i++) {
        const u = -M + (1 + 2 * M) * (i / GX);
        const v = V0 + (V1 - V0) * (j / GY); // v from top
        const d = rayDir(u * IMG_W, v * IMG_H);
        let dist = PLATE_FAR;
        if (d.y < -1e-4) dist = Math.min(PLATE_FAR, -refCam.position.y / d.y);
        const p = refCam.position.clone().addScaledVector(d, dist);
        pos.push(p.x, p.y, p.z);
        uv.push(mir(u), 1 - (v < 0 ? 0 : Math.min(0.996, v))); // never mirror upside-down trees/sky below v=1
      }
    }
    for (let j = 0; j < GY; j++)
      for (let i = 0; i < GX; i++) {
        const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, e = c + 1;
        idx.push(a, c, b, b, c, e);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);

    const common = this.common;
    const GRADE = /* glsl */ `
      uniform float uExp, uSat, uHi, uHiThr, uDeWarm, uSkyK, uHaze;
      uniform vec3 uTint, uSkyTop, uSkyHor;
      varying vec3 vWP;
      vec3 gradePlate(vec3 c) {
        float elev = clamp((vWP.y - ${refCam.position.y.toFixed(3)}) / ${PLATE_FAR.toFixed(1)}, -1.0, 1.0);
        float l0 = dot(c, vec3(0.299, 0.587, 0.114));
        vec3 g = c * uExp * uTint;
        float gl = dot(g, vec3(0.299, 0.587, 0.114));
        g = mix(vec3(gl), g, uSat);
        float warm = clamp((c.r - c.b) * 4.0, 0.0, 1.0);          // lamp glows and their streaks on the wet road
        g = mix(g, vec3(gl), uDeWarm * warm);
        g *= 1.0 / (1.0 + uHi * max(gl - uHiThr, 0.0));
        // sky: dusk / dawn / overcast gradient modulated by the photo's own clouds; trees stay silhouettes
        float skyM = smoothstep(-0.012, 0.03, elev) * smoothstep(0.075, 0.2, l0);
        vec3 sky = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.5, elev)) * (0.78 + 0.9 * l0);
        g = mix(g, sky, skyM * uSkyK);
        float haze = exp(-abs(elev) * 38.0) * uHaze;               // distance haze at the horizon
        g = mix(g, uSkyHor, haze * 0.45);
        return g;
      }`;
    const patch = (frost: boolean) => (sh: any) => {
      Object.assign(sh.uniforms, common);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix*vec4(transformed,1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          ${GRADE}
          uniform float uTime, uFrost; uniform vec2 uBench; uniform vec3 uLamp1, uLamp2; uniform sampler2D uNoise;
          float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          diffuseColor.rgb = gradePlate(diffuseColor.rgb);
          ${frost ? FROST_PLATE : ""}`);
    };
    const FROST_PLATE = /* glsl */ `
          {
            float g = uFrost;
            vec3 vd = normalize(vWP - cameraPosition);
            float lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
            float wGround = 1.0 - smoothstep(0.0, 0.25, vWP.y);
            vec2 gp = vWP.xz;
            // Ground and backdrop are separate pixels (they only blend in a thin band at the horizon), so each pixel pays for
            // only one of the two mask evaluations (dynamic branch) instead of both.
            float m = 0.0, cr = 0.0, facet = 0.0;
            if (wGround > 0.001) {
              // ---- road: puddles ice over from their rims; a frost halo spreads out from the bench
              float pf = texture2D(uNoise, gp * 0.0825 + 0.7).r;
              float pud = smoothstep(0.47, 0.55, pf);
              float depthIn = smoothstep(0.47, 0.78, pf);
              float puddleIce = pud * clamp((g * 1.35 - depthIn) * 5.0, 0.0, 1.0);
              float r = length(gp - uBench);
              float wob = (texture2D(uNoise, gp * 0.325 + 0.3).g - 0.5) * 5.0;
              float halo = 1.0 - smoothstep(g * 9.0 * 0.55, g * 9.0, r + wob);
              float roadFrost = clamp(max(halo * 0.9, puddleIce) + g * g * 0.18 * texture2D(uNoise, gp * 0.225).r, 0.0, 1.0);
              vec4 t1 = texture2D(uNoise, gp * 0.65);
              vec4 t2 = texture2D(uNoise, gp * 1.9 + 0.5);
              float crack = 1.0 - smoothstep(0.0, 0.18, t1.b);
              float fine = 1.0 - smoothstep(0.0, 0.24, t2.b);
              facet = t1.a * 0.6 + t2.a * 0.4;
              m += wGround * roadFrost;
              cr += wGround * (crack * 0.7 + fine * 0.35);
            }
            if (wGround < 0.999) {
              // ---- backdrop: frost climbs from the horizon and in from the sides
              float wb = texture2D(uNoise, vWP.xy * 0.125 + 0.2).r - 0.5;
              float bFrost = (1.0 - smoothstep(g * 5.0 * 0.55, g * 5.0, vWP.y + wb * 4.0));
              bFrost = max(bFrost, smoothstep(0.55, 1.0, abs(vWP.x) / 16.0 + wb * 0.5 + g * 0.35) * g);
              float bCrack = 1.0 - smoothstep(0.0, 0.2, texture2D(uNoise, vWP.xy * 0.32 + 0.5).b);
              m += (1.0 - wGround) * bFrost * (1.0 - wGround);
              cr += (1.0 - wGround) * bCrack * 0.7;
            }
            vec3 frosted = vec3(lum * 0.62) + vec3(0.035, 0.055, 0.085);
            diffuseColor.rgb = mix(diffuseColor.rgb, frosted, m * mix(0.5, 0.62, wGround));
            diffuseColor.rgb += vec3(0.085, 0.12, 0.17) * (cr * m + facet * m * 0.12 * wGround);
            // a few glints per crystal that twinkle as the view changes (lamps boost them)
            vec2 cc = (wGround > 0.5 ? gp * 48.0 : vWP.xy * 34.0);
            vec2 cell = floor(cc);
            float gh = hh(cell);
            vec2 po = vec2(hh(cell + 1.7), hh(cell + 8.3)) * 0.5 + 0.25;
            float dot0 = 1.0 - smoothstep(0.04, 0.2, length(fract(cc) - po));
            float tw = dot0 * pow(max(0.0, sin(gh * 80.0 + dot(vd, vec3(31.0, 17.0, 23.0)) + uTime * 1.4)), 30.0) * step(0.6, gh);
            float near = exp(-length(vWP.xz - uLamp1.xz) * 0.045) + exp(-length(vWP.xz - uLamp2.xz) * 0.03) * 0.5 + exp(-length(gp - uBench) * 0.2) * 0.6;
            diffuseColor.rgb += vec3(0.5, 0.65, 0.9) * tw * m * (0.9 + near * 1.8);
          }`;
    const plain = new THREE.MeshBasicMaterial({ map: bg, toneMapped: false, fog: false });
    plain.onBeforeCompile = patch(false);
    plain.customProgramCacheKey = () => "plate-plain";
    const frostM = new THREE.MeshBasicMaterial({ map: bg, toneMapped: false, fog: false });
    frostM.onBeforeCompile = patch(true);
    frostM.customProgramCacheKey = () => "plate-frost2";
    this.plateMats = { plain, frost: frostM };
    const mesh = new THREE.Mesh(g, plain);
    this.plate = mesh;
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildContactShadow() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,0.75)");
    gr.addColorStop(0.55, "rgba(0,0,0,0.3)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, SEAT_DEPTH + 0.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.position.set(BENCH_CENTER.x, 0.003, Z_SEAT_FRONT - SEAT_DEPTH / 2);
    m.renderOrder = 1;
    return m;
  }

  /** Ground-plane halo glow pulsing around the base of the bench on beat drops. */
  private buildBeatHalo() {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uPulse: { value: 0 },
        uBeatAge: { value: 9 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vW;
        uniform float uPulse, uBeatAge, uFrost, uLampOn;
        uniform sampler2D uNoise;
        void main(){
          if (uPulse < 0.004 && uBeatAge > 0.75) discard;
          // Strictly keep the halo on the foreground ground around the bench feet (never behind the backrest)
          float frontMask = smoothstep(${(Z_SEAT_FRONT - SEAT_DEPTH - 0.15).toFixed(2)}, ${(Z_SEAT_FRONT + 0.15).toFixed(2)}, vW.z);
          if (frontMask < 0.01) discard;
          // Elliptical distance around the bench footprint
          vec2 d = (vUv * 2.0 - 1.0) * vec2(1.0, 1.28);
          float r = length(d);
          // Modulate gently by wet asphalt noise so the halo hugs cracks & puddles
          float n = texture2D(uNoise, vW.xz * 0.45 + 0.2).r;
          float puddleBoost = 0.75 + 0.55 * n;
          // Soft pool right under/around the bench feet + crisp expanding shockwave ring
          float core = exp(-r * r * 5.2) * uPulse * 0.72;
          float ringR = 0.22 + min(0.88, uBeatAge * 1.45);
          float ringFade = exp(-uBeatAge * 3.8) * step(0.0, uBeatAge) * (1.0 - smoothstep(0.25, 0.95, r));
          float ring = exp(-pow((r - ringR) * 10.5, 2.0)) * ringFade * 0.65;
          float a = (core + ring) * puddleBoost * frontMask * (0.55 + 0.45 * uLampOn);
          vec3 warmCol = vec3(1.0, 0.76, 0.46);
          vec3 coldCol = vec3(0.58, 0.80, 1.0);
          vec3 col = mix(warmCol, coldCol, uFrost);
          gl_FragColor = vec4(col * a, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 3.8).rotateX(-Math.PI / 2),
      m,
    );
    mesh.position.set(BENCH_CENTER.x, 0.005, Z_SEAT_FRONT - SEAT_DEPTH / 2);
    mesh.renderOrder = 2;
    return mesh;
  }

  private sampleBenchPoints(n: number) {
    const surfaces = getBenchSurfaces();
    const totalW = surfaces.reduce((s, f) => s + f.weight, 0);
    const origin = new Float32Array(n * 3);
    const norm = new Float32Array(n * 3);
    const rand = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      let pick = Math.random() * totalW;
      let surf = surfaces[0];
      for (const s of surfaces) {
        pick -= s.weight;
        if (pick <= 0) { surf = s; break; }
      }
      const u = Math.random();
      const v = Math.random();
      origin[i * 3 + 0] = surf.x0 + (surf.x1 - surf.x0) * u;
      origin[i * 3 + 1] = surf.y;
      origin[i * 3 + 2] = surf.z0 + (surf.z1 - surf.z0) * v;
      norm[i * 3 + 0] = (Math.random() - 0.5) * 0.22;
      norm[i * 3 + 1] = surf.normalY;
      norm[i * 3 + 2] = surf.normalZ + (Math.random() - 0.5) * 0.18;
      rand[i * 4 + 0] = Math.random();
      rand[i * 4 + 1] = Math.random();
      rand[i * 4 + 2] = Math.random();
      rand[i * 4 + 3] = Math.random();
    }
    return { origin, norm, rand };
  }

  /** Cymatic water droplets bouncing off the bench slats in standing-wave clusters on deep bass. */
  private buildBassDroplets(n: number) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const { origin, norm, rand } = this.sampleBenchPoints(n);
    g.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origin, 3));
    g.setAttribute("aNorm", new THREE.InstancedBufferAttribute(norm, 3));
    g.setAttribute("aRand", new THREE.InstancedBufferAttribute(rand, 4));
    g.instanceCount = n;

    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uPulse: { value: 0 },
        uBeatAge: { value: 9 },
        uBeatAmp: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: `
        attribute vec3 aOrigin, aNorm;
        attribute vec4 aRand;
        uniform float uTime, uPulse, uBeatAge, uBeatAmp, uFrost, uLampOn;
        uniform vec3 uLamp1, uLamp2;
        varying vec2 vUv; varying float vA; varying vec3 vCol; varying vec3 vRim;
        void main() {
          vUv = uv;
          float active = step(uBeatAge, 1.15) * (1.0 - uFrost * 0.65);
          // Cymatic standing-wave nodes across the length of each slat
          float wave = 0.45 + 0.65 * abs(sin(aOrigin.x * 6.8 + aRand.z * 1.4) * cos(aOrigin.x * 2.7));
          // Parabolic ballistic bounce off the vibrating slat + secondary rebound
          float tLocal = max(0.0, uBeatAge - aRand.x * 0.035);
          float v0 = mix(1.55, 3.05, aRand.y) * wave * (0.65 + 0.55 * uBeatAmp);
          float grav = 4.5;
          float h1 = max(0.0, v0 * tLocal - 0.5 * grav * tLocal * tLocal);
          float t2 = max(0.0, tLocal - (2.0 * v0 / grav));
          float h2 = max(0.0, v0 * 0.5 * t2 - 0.5 * grav * t2 * t2);
          float h = h1 + h2;
          vec3 p = aOrigin + normalize(aNorm) * h;
          p.x += sin(uTime * 16.0 + aRand.w * 30.0) * 0.014 * uBeatAmp;

          float size = mix(0.028, 0.056, aRand.w) * (0.9 + 0.35 * uBeatAmp);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = p + right * position.x * size + up * position.y * size;

          float lifeFade = exp(-uBeatAge * 1.4);
          float dL1 = exp(-length(p - uLamp1) * 0.055);
          float dL2 = exp(-length(p - uLamp2) * 0.055);
          // High-contrast water beads: dark refractive outline + bright specular highlight so they read against BOTH bright sky & dark wood
          vRim = vec3(0.14, 0.19, 0.27);
          vCol = mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.88, 0.64), (dL1 * 0.75 + dL2 * 0.45) * uLampOn);
          vA = active * lifeFade * smoothstep(0.002, 0.02, h + 0.016) * mix(0.65, 0.98, aRand.y) * max(0.45, uBeatAmp);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv; varying float vA; varying vec3 vCol; varying vec3 vRim;
        void main() {
          float r = length(vUv * 2.0 - 1.0);
          float body = 1.0 - smoothstep(0.55, 0.98, r);
          float spec = 1.0 - smoothstep(0.0, 0.52, length(vUv - vec2(0.4, 0.62)));
          vec3 col = mix(vRim, vCol, 0.38 + 0.62 * spec);
          float a = body * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
        }
      `,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }

  /** Fine atomized mist cloud rising in the exact shape of the bench slats on deep bass. */
  private buildBassMist(n: number) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const { origin, norm, rand } = this.sampleBenchPoints(n);
    g.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origin, 3));
    g.setAttribute("aNorm", new THREE.InstancedBufferAttribute(norm, 3));
    g.setAttribute("aRand", new THREE.InstancedBufferAttribute(rand, 4));
    g.instanceCount = n;

    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uPulse: { value: 0 },
        uBeatAge: { value: 9 },
        uBeatAmp: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: `
        attribute vec3 aOrigin, aNorm;
        attribute vec4 aRand;
        uniform float uTime, uPulse, uBeatAge, uBeatAmp, uFrost, uLampOn, uDayness;
        varying vec2 vUv; varying float vA; varying vec3 vCol;
        void main() {
          vUv = uv;
          float active = step(uBeatAge, 1.25) * (1.0 - uFrost * 0.45);
          float rise = (0.04 + uBeatAge * mix(0.24, 0.54, aRand.y)) * (0.7 + 0.5 * uBeatAmp);
          vec3 p = aOrigin + normalize(aNorm) * rise;
          p.x += sin(uTime * 3.8 + aRand.z * 20.0) * 0.04 * uBeatAge;
          float size = mix(0.14, 0.28, aRand.w) * (0.85 + uBeatAge * 1.15);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = p + right * position.x * size + up * position.y * size;

          float env = smoothstep(0.0, 0.03, uBeatAge) * exp(-uBeatAge * 1.45);
          vCol = mix(vec3(0.84, 0.90, 0.98), vec3(1.0, 0.88, 0.72), 0.38 * uLampOn);
          vA = active * env * mix(0.20, 0.38, aRand.x) * max(0.45, uBeatAmp);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          if (vA < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv; varying float vA; varying vec3 vCol;
        void main() {
          float r = length(vUv * 2.0 - 1.0);
          float soft = exp(-r * r * 2.4) * (1.0 - smoothstep(0.45, 1.0, r));
          float a = soft * vA;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vCol, clamp(a, 0.0, 0.65));
        }
      `,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  private buildCone(lamp: THREE.Vector3, k: number) {
    const H = lamp.y;
    const R = H * 0.42;
    const g = new THREE.CylinderGeometry(0.06, R, H, 40, 8, true);
    g.translate(0, -H / 2, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uK: { value: k }, uH: { value: H } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vW;
        void main(){
          vL = position;
          vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz;
          vN = normalize(mat3(modelMatrix)*normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vW;
        uniform float uTime, uRain, uEnergy, uK, uH, uFrost, uLampOn;
        ${NOISE}
        void main(){
          float h = clamp(-vL.y/uH, 0.0, 1.0);          // 0 at lamp, 1 at ground
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float thick = pow(facing, 2.2);                 // path length through the cone
          float ang = atan(vL.z, vL.x);
          float shafts = 0.5 + 0.3*nn(vec2(ang*5.0, h*2.0 - uTime*0.35)) + 0.2*nn(vec2(ang*13.0, h*5.0 - uTime*0.6));
          float rainy = 0.6 + 0.6*uRain;
          float a = thick * shafts * pow(1.0-h, 1.3) * (0.10 + 0.05*uEnergy) * uK * rainy * (1.0 - 0.5*uFrost) * uLampOn;
          a += smoothstep(0.92, 1.0, h) * 0.02 * uK;      // pool where it meets the wet ground
          gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.5), vec3(0.6, 0.78, 1.0), uFrost)*a, 1.0);
        }`,
    });
    this.coneMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(lamp);
    mesh.renderOrder = 5;
    return mesh;
  }

  private buildGlow(lamp: THREE.Vector3, k: number) {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uK: { value: k } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv;
        vec4 mv = modelViewMatrix*vec4(0,0,0,1); mv.xy += position.xy;
        gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; uniform float uK, uEnergy, uTime, uFrost, uLampOn;
        void main(){ float r = length(vUv*2.0-1.0);
          float g = (exp(-r*r*14.0)*0.8 + exp(-r*4.0)*0.18) * smoothstep(1.0, 0.7, r);
          float flick = 0.92 + 0.08*sin(uTime*37.0)*sin(uTime*11.0);
          gl_FragColor = vec4(mix(vec3(1.0,0.8,0.55), vec3(0.65,0.8,1.0), uFrost)*g*uK*(0.65+0.5*uEnergy)*flick*uLampOn, 1.0); }`,
    });
    m.depthTest = false;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), m);
    s.position.copy(lamp);
    s.renderOrder = 6;
    return s;
  }

  private buildFogCard(z: number, dens: number, cold = 0) {
    const dist = -z + 1.2;
    const h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(38));
    const w = h * 2.6;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uDens: { value: dens }, uCold: { value: cold } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        varying vec3 vW; uniform float uTime, uDens, uRain, uFrost, uEnergy, uCold, uLampOn, uFogK; uniform vec3 uLamp1, uLamp2, uFogCol; uniform sampler2D uNoise;
        ${NOISE}
        void main(){
          vec2 p = vW.xy*vec2(0.22,0.5) + vec2(uTime*0.05 + vW.z*0.37, -uTime*0.012 - uCold*uTime*0.06);
          float f = texture2D(uNoise, p*0.25).r*0.6 + texture2D(uNoise, p*0.41 + vec2(0.37, 0.11 + uTime*0.003)).g*0.4;
          float low = smoothstep(3.2, 0.0, vW.y);     // fog hugs the ground
          float breath = 0.5 + 0.5*sin(uTime*0.8 + vW.x*0.6 + f*4.0);
          float d = f*f*uDens*uFogK*(0.35+0.65*low)*(0.55+0.6*uRain+0.35*uFrost);
          // freeze: slow exhaled billows of cold mist hugging the ground
          d *= 1.0 + uFrost*(0.15 + 0.9*breath*smoothstep(2.6, 0.1, vW.y));
          d += uCold*uFrost*pow(f, 1.4)*smoothstep(1.5, 0.0, vW.y)*(0.9 + 0.6*breath);
          // light scattered from the lamps inside the fog
          float l1 = exp(-length(vW - uLamp1)*0.22) ; float l2 = exp(-length(vW - uLamp2)*0.25);
          vec3 lit = uFogCol + vec3(1.0,0.75,0.45)*(l1*1.6 + l2*0.9)*(0.8+0.4*uEnergy)*uLampOn;
          lit = mix(lit, vec3(0.62,0.74,0.92), uFrost*0.6);
          gl_FragColor = vec4(lit, clamp(d*0.5, 0.0, 0.42));
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(0, h * 0.25, z);
    mesh.renderOrder = 4;
    return mesh;
  }

  private buildRain(n: number) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const r = new Float32Array(n * 4);
    const gate = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      r[i * 4 + 0] = Math.random();
      r[i * 4 + 1] = Math.random();
      r[i * 4 + 2] = Math.random();
      r[i * 4 + 3] = Math.random();
      gate[i] = Math.random();
    }
    g.setAttribute("aRand", new THREE.InstancedBufferAttribute(r, 4));
    g.setAttribute("aGate", new THREE.InstancedBufferAttribute(gate, 1));
    g.instanceCount = n;
    const bb = new THREE.Box3().setFromObject(this.bench);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uBenchMin: { value: bb.min.clone() },
        uBenchMax: { value: new THREE.Vector3(bb.max.x, SEAT_TOP, bb.max.z) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aRand;
        attribute float aGate;
        uniform float uTime, uRain, uFrost, uFall, uLampOn, uRainVis; uniform vec4 uBurst; uniform vec3 uLamp1, uLamp2, uRainCol;
        uniform vec3 uBenchMin, uBenchMax;
        varying vec2 vUv; varying float vA; varying vec3 vCol;
        void main(){
          vUv = uv;
          // volume: in front of and behind the bench, denser near the camera, centered around camera X
          float zz = mix(-1.6, -17.0, pow(aRand.z, 1.2));
          float span = 2.6 + (-zz)*0.68;
          vec3 o = vec3(cameraPosition.x * 0.7 + (aRand.x-0.5)*span*2.0, 0.0, zz);
          float H = 7.5;
          float sp0 = mix(7.0, 9.5, aRand.w);
          float speed = sp0;
          float y = mod(aRand.y*H - uFall*sp0, H);
          vec3 p = o + vec3(0.0, y, 0.0);
          vec3 vel = vec3(-0.9 - 0.4*uRain, -speed, 0.25);
          p.x += (y - H*0.5) * vel.x/sp0 * (1.0 - uFrost);
          // snow/ice flakes tumble and drift instead of streaking
          p.x += sin(uTime*1.1 + aGate*40.0 + y*0.8)*0.28*uFrost;
          p.z += cos(uTime*0.9 + aRand.w*30.0 + y*0.6)*0.18*uFrost;
          // burst: push drops away from the tap point
          float age = uTime - uBurst.w;
          vec3 bd = p - uBurst.xyz; float bl = length(bd.xz);
          float imp = exp(-age*3.5) * step(0.0, age) * (1.0 - smoothstep(0.0, 3.0, bl));
          p.xz += normalize(bd.xz + 1e-4) * imp * 1.1;
          vec3 dir = normalize(vel);
          float len = mix(mix(0.18, 0.42, aRand.w), 0.012 + 0.012*aRand.w, uFrost);
          vec3 vv = normalize(cameraPosition - p);
          vec3 side = normalize(cross(dir, vv));
          float wdt = mix(mix(0.004, 0.008, aGate), 0.011 + 0.014*aGate, uFrost) * (1.0 + (-zz)*mix(0.06, 0.035, uFrost));
          vec3 wp = p + dir*position.y*len + side*position.x*wdt*2.0;
          // independent gate -> evenly applied across the entire screen width at any rain intensity!
          float on = step(aGate, uRain*1.05 + 0.04);
          bool inBench = all(greaterThan(p, uBenchMin - vec3(0.0,1.0,0.0))) && all(lessThan(p, uBenchMax));
          on *= inBench ? 0.0 : 1.0;
          // lit by the lamp cones
          vec3 lv = p - uLamp1; float along = -lv.y; float rad = length(lv.xz);
          float cone1 = step(0.0, along) * (1.0 - smoothstep(along*0.25, along*0.6, rad));
          vec3 lv2 = p - uLamp2; float cone2 = step(0.0, -lv2.y) * (1.0 - smoothstep(-lv2.y*0.25, -lv2.y*0.6, length(lv2.xz)));
          vCol = uRainCol + vec3(1.0,0.72,0.42)*(cone1*1.4 + cone2*0.8)*uLampOn;
          vCol = mix(vCol, vec3(0.85,0.92,1.0), uFrost*0.7);
          vA = on * uRainVis * mix(mix(0.08, 0.2, aRand.y), 0.5, uFrost) * smoothstep(1.4, 3.5, -zz + 0.6) * (1.0 + imp*1.5) * smoothstep(0.0, 0.25, y);
          gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
          if (vA < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // culled: no raster cost
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vA; varying vec3 vCol; uniform float uFrost;
        void main(){
          float x = abs(vUv.x*2.0-1.0);
          float rr = length(vUv*2.0-1.0);
          float streak = (1.0 - x*x) * smoothstep(0.0, 0.35, vUv.y);
          float flake = 1.0 - smoothstep(0.15, 1.0, rr);
          float a = mix(streak, flake, uFrost) * vA;
          gl_FragColor = vec4(vCol*a, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    return mesh;
  }

  private buildSplashes(n: number) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const r = new Float32Array(n * 4);
    const gate = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      r[i * 4 + 0] = Math.random();
      r[i * 4 + 1] = Math.random();
      r[i * 4 + 2] = Math.random();
      r[i * 4 + 3] = Math.random();
      gate[i] = Math.random();
    }
    g.setAttribute("aRand", new THREE.InstancedBufferAttribute(r, 4));
    g.setAttribute("aGate", new THREE.InstancedBufferAttribute(gate, 1));
    g.instanceCount = n;
    const bb = new THREE.Box3().setFromObject(this.bench);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uSeat: { value: new THREE.Vector4(bb.min.x + 0.05, bb.max.x - 0.05, Z_SEAT_FRONT - SEAT_DEPTH, Z_SEAT_FRONT) },
        uSeatY: { value: SEAT_TOP + 0.003 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aRand;
        attribute float aGate;
        uniform float uTime, uRain, uFrost, uSeatY, uRainVis, uLampOn; uniform vec4 uSeat; uniform vec4 uBurst; uniform vec3 uLamp1;
        varying vec2 vUv; varying float vPh; varying float vA; varying vec3 vCol;
        void main(){
          vUv = uv;
          float rate = mix(1.1, 2.3, aRand.w);
          float cyc = uTime*rate + aRand.z*13.0;
          float k = floor(cyc); float ph = fract(cyc);
          // new random position each cycle
          vec2 j = fract(vec2(sin(k*12.9898 + aRand.x*78.2)*43758.5, sin(k*39.346 + aRand.y*11.1)*24634.6));
          vec3 c;
          float onSeat = step(aRand.w, 0.22);
          if (onSeat > 0.5) c = vec3(mix(uSeat.x, uSeat.y, j.x), uSeatY, mix(uSeat.z, uSeat.w, j.y));
          else c = vec3((j.x-0.5)*9.0, 0.004, mix(-1.6, -12.0, j.y));
          float size = mix(0.05, 0.14, aRand.y) * (0.4 + ph);
          // the burst instance: first 6 instances ring out from the tap point
          float age = uTime - uBurst.w;
          if (gl_InstanceID < 6 && age >= 0.0 && age < 0.9) {
            c = uBurst.xyz + vec3(0.0, 0.01, 0.0); ph = age/0.9; size = 0.25 + float(gl_InstanceID)*0.22*ph + ph*0.9;
          }
          vPh = ph;
          float on = step(aGate, uRain*1.1) * (1.0 - uFrost*0.8) * uRainVis;
          if (gl_InstanceID < 6 && age >= 0.0 && age < 0.9) on = 1.0;
          vA = on;
          float l = exp(-length(c - vec3(uLamp1.x, 0.0, uLamp1.z))*0.12);
          vCol = vec3(0.7,0.76,0.85) + vec3(1.0,0.75,0.45)*l*1.2;
          vec3 wp = c + vec3(position.x, 0.0, -position.y) * size;
          gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.0);
          if (vA < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vPh; varying float vA; varying vec3 vCol;
        void main(){
          float r = length(vUv*2.0-1.0);
          float ring = (1.0 - smoothstep(0.0, 0.16, abs(r - 0.82))) * (1.0 - vPh);
          float core = (1.0 - smoothstep(0.0, 0.35, r)) * (1.0 - smoothstep(0.0, 0.25, vPh)) * 0.8;
          float a = (ring*0.5 + core) * vA;
          gl_FragColor = vec4(vCol*a, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  update(env: Env, day: DayState, aspect: number) {
    const c = this.common;
    c.uTime.value = env.t;
    c.uRain.value = env.rain;
    c.uFrost.value = env.frost;
    c.uEnergy.value = env.energy;
    // ---- time of day (uniform writes only; no shader work) ----
    c.uExp.value = day.exp; c.uTint.value.copy(day.tint); c.uSat.value = day.sat; c.uHi.value = day.hi; c.uHiThr.value = day.hiThr;
    c.uDeWarm.value = day.deWarm; c.uSkyK.value = day.skyK; c.uSkyTop.value.copy(day.skyTop); c.uSkyHor.value.copy(day.skyHor); c.uHaze.value = day.haze;
    c.uLampOn.value = day.lamp; c.uFogCol.value.copy(day.fogCol); c.uFogK.value = day.fogK;
    c.uRainVis.value = day.rainVis; c.uRainCol.value.copy(day.rainCol); c.uVig.value = day.vig;
    // Grounded subwoofer micro-tremor on the bench while atomized droplets & mist bounce off its shape
    this.bench.scale.set(1, 1, 1);
    this.bench.position.set(0, 0, env.sub * 0.012);
    this.benchMirror.scale.set(1, -1, 1);
    this.benchMirror.position.set(0, 0, env.sub * 0.012);

    const haloU = (this.beatHalo.material as THREE.ShaderMaterial).uniforms;
    haloU.uPulse.value = env.pulse;
    haloU.uBeatAge.value = env.beatAge;
    this.beatHalo.visible = env.pulse > 0.004 || env.beatAge < 0.75;

    const dropU = (this.bassDroplets.material as THREE.ShaderMaterial).uniforms;
    dropU.uPulse.value = env.pulse;
    dropU.uBeatAge.value = env.beatAge;
    dropU.uBeatAmp.value = env.beatAmp;
    this.bassDroplets.visible = env.beatAge < 1.15;

    const mistU = (this.bassMist.material as THREE.ShaderMaterial).uniforms;
    mistU.uPulse.value = env.pulse;
    mistU.uBeatAge.value = env.beatAge;
    mistU.uBeatAmp.value = env.beatAmp;
    this.bassMist.visible = env.beatAge < 1.25;

    for (const u of this.benchU) {
      u.uFrost.value = env.frost;
      u.uTime.value = env.t;
      u.uWet.value = (1 - env.frost * 0.7) * day.refl;
      u.uSub.value = env.sub;
      u.uGain.value.copy(day.benchGain);
    }
    // the frost plate shader / cold mist card only exist while there is frost
    const fr = env.frost > 0.005;
    this.plate.material = fr ? this.plateMats.frost : this.plateMats.plain;
    this.coldCard.visible = env.frost > 0.03;
    this.fall += env.dt * (1 - 0.9 * env.frost);
    c.uFall.value = this.fall;
    this.overlayMat.uniforms.uAspect.value = aspect;
    const flick = 0.95 + 0.05 * Math.sin(env.t * 37) * Math.sin(env.t * 11);
    // Keep spot intensities steady so the seat top never flashes a white specular pulse on beats
    this.spot1.intensity = 3.2 * flick * day.lamp;
    this.spot2.intensity = 1.4 * day.lamp;
    this.hemi.intensity = day.hemiInt + env.frost * 0.25;
    this.spot1.color.lerpColors(this.warm, this.cold, env.frost);
    this.spot2.color.lerpColors(this.warm, this.cold, env.frost);
    this.hemi.color.copy(day.hemiCol).lerp(this.hemiFrost, env.frost);
    (this.ground.material as THREE.ShadowMaterial).opacity = day.shadow * (0.3 + 0.7 * day.lamp);
    const age = env.t - c.uBurst.value.w;
    this.flash.intensity = age >= 0 && age < 1 ? this.flashScale * Math.exp(-age * 7) : 0;
  }

  /** Compile every program up front so the first freeze doesn't hitch. */
  prewarm(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    const keep = this.plate.material;
    this.plate.material = this.plateMats.frost;
    this.coldCard.visible = true;
    this.beatHalo.visible = true;
    this.bassDroplets.visible = true;
    this.bassMist.visible = true;
    renderer.compile(this.scene, camera);
    this.plate.material = keep;
    this.coldCard.visible = false;
    this.beatHalo.visible = false;
    this.bassDroplets.visible = false;
    this.bassMist.visible = false;
  }

  burst(p: THREE.Vector3, t: number, flashScale = 9) {
    this.flashScale = flashScale;
    this.common.uBurst.value.set(p.x, p.y, p.z, t);
    this.flash.position.copy(p).add(new THREE.Vector3(0, 0.45, 0.25));
  }
}
