import * as THREE from "three";
import {
  BENCH_CENTER, LAMPS, SEAT_DEPTH, SEAT_TOP, Z_SEAT_FRONT,
} from "./geo";
import { buildBenchParts, createBenchMaterial } from "./bench";
import { buildEnv3D, type Env3DHandle } from "./env3d";
import { makeAsphaltNormal, makeBarkPBR, makeFoliageTex, makeIronPBR, makeWoodPBR } from "./pbr";
import type { DayState } from "./day";
import type { WeatherState } from "./weather";
import type { SeasonState } from "./seasons";

const NOISE = /* glsl */ `
float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
`;

export type Env = { t: number; rain: number; frost: number; energy: number; dt: number };

type ConeEntry = { mat: THREE.ShaderMaterial; lampIdx: number; baseK: number };

const PARTICLE_POOL = 140;

export class Stage {
  scene = new THREE.Scene();
  overlay = new THREE.Scene();
  overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  env3d!: Env3DHandle;
  benchGroup = new THREE.Group();
  benchWood!: THREE.Mesh;
  benchIron!: THREE.Mesh;
  benchMirrorGroup = new THREE.Group();
  pickables: THREE.Object3D[] = [];
  ground: THREE.Mesh;
  spot1: THREE.SpotLight;
  spot2: THREE.SpotLight;
  dirLight: THREE.DirectionalLight;
  flash: THREE.PointLight;
  hemi: THREE.HemisphereLight;
  common: Record<string, { value: any }> = {
    uTime: { value: 0 },
    uRain: { value: 0.4 },
    uFrost: { value: 0 },
    uEnergy: { value: 0 },
    uBurst: { value: new THREE.Vector4(0, 0, -5, -100) },
    uLamp1: { value: LAMPS[0].head.clone() },
    uLamp2: { value: LAMPS.find((l) => l.side === 1)!.head.clone() },
    uFall: { value: 0 },
    uBench: { value: new THREE.Vector2(BENCH_CENTER.x, BENCH_CENTER.z) },
    uCamFocus: { value: new THREE.Vector3(0, 1.2, -6) },
    uExp: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 },
    uSkyTop: { value: new THREE.Vector3(0.05, 0.08, 0.19) },
    uSkyHor: { value: new THREE.Vector3(0.36, 0.22, 0.25) },
    uCloudCol: { value: new THREE.Vector3(0.2, 0.18, 0.28) },
    uHaze: { value: 0.45 },
    uLampOn: { value: 1 },
    uFogCol: { value: new THREE.Vector3(0.18, 0.17, 0.25) },
    uFogK: { value: 1 },
    uRainVis: { value: 1 },
    uRainCol: { value: new THREE.Vector3(0.64, 0.7, 0.86) },
    uRefl: { value: 1 },
    uVig: { value: 0.54 },
    uDayness: { value: 0 },
    uNoise: { value: null as THREE.Texture | null },
  };
  private coldCard!: THREE.Mesh;
  private warm = new THREE.Color(0xffc98a);
  private cold = new THREE.Color(0x9cc4ff);
  private hemiFrost = new THREE.Color(0x9ab8e8);
  private fall = 0;
  private benchU: any[] = [];
  private benchShakeAt = -100;
  private overlayMat!: THREE.ShaderMaterial;
  private cones: ConeEntry[] = [];
  private glows: ConeEntry[] = [];
  private rain!: THREE.Mesh;
  private splashes!: THREE.Mesh;
  private rainCount: number;

  // Interactive burst particle pool
  private pMesh!: THREE.InstancedMesh;
  private pPos = new Float32Array(PARTICLE_POOL * 3);
  private pVel = new Float32Array(PARTICLE_POOL * 3);
  private pAge = new Float32Array(PARTICLE_POOL);
  private pLife = new Float32Array(PARTICLE_POOL);
  private pSize = new Float32Array(PARTICLE_POOL);
  private pCol = new Float32Array(PARTICLE_POOL * 3);
  private pCursor = 0;
  private pDummy = new THREE.Object3D();
  private pTmpCol = new THREE.Color();

  constructor(
    tex: { env: THREE.Texture | null; noise: THREE.Texture },
    opts: { mobile: boolean },
  ) {
    const { scene } = this;
    this.common.uNoise.value = tex.noise;
    this.rainCount = opts.mobile ? 2800 : 5600;

    // Generate procedural PBR texture suite once at boot
    const woodPBR = makeWoodPBR(256);
    const ironPBR = makeIronPBR(256);
    const barkPBR = makeBarkPBR(256);
    const foliageTex = makeFoliageTex(256);
    const asphaltNormal = makeAsphaltNormal(256);

    // ---------- 3D PBR environment ----------
    this.env3d = buildEnv3D(this.common, {
      iron: ironPBR,
      bark: barkPBR,
      foliage: foliageTex,
      asphaltNormal,
    });
    scene.add(this.env3d.group);

    // ---------- lights ----------
    this.hemi = new THREE.HemisphereLight(0x88a0c4, 0x18181d, 0.72);
    scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight(0xaec4e8, 0.85);
    this.dirLight.position.set(12, 18, -10);
    scene.add(this.dirLight);

    const lamp1Head = LAMPS[0].head;
    const lamp2Head = LAMPS.find((l) => l.side === 1)!.head;

    this.spot1 = new THREE.SpotLight(0xffc98a, 10, 65, 0.45, 0.78, 0);
    this.spot1.position.copy(lamp1Head);
    this.spot1.target.position.copy(BENCH_CENTER);
    this.spot1.castShadow = true;
    this.spot1.shadow.mapSize.set(opts.mobile ? 1024 : 2048, opts.mobile ? 1024 : 2048);
    this.spot1.shadow.camera.near = 8;
    this.spot1.shadow.camera.far = 48;
    this.spot1.shadow.bias = -0.0004;
    this.spot1.shadow.radius = 3;
    this.spot1.angle = Math.atan(3.2 / lamp1Head.distanceTo(BENCH_CENTER));
    scene.add(this.spot1, this.spot1.target);

    this.spot2 = new THREE.SpotLight(0xffd7a8, 4.2, 75, 0.34, 0.9, 0);
    this.spot2.position.copy(lamp2Head);
    this.spot2.target.position.copy(BENCH_CENTER).add(new THREE.Vector3(0, 0, 0.4));
    this.spot2.angle = Math.atan(3.4 / lamp2Head.distanceTo(BENCH_CENTER));
    scene.add(this.spot2, this.spot2.target);

    this.flash = new THREE.PointLight(0xdfe9ff, 0, 8, 1.4);
    scene.add(this.flash);

    // ---------- true PBR 3D bench (wood slats + cast-iron frame) ----------
    const { woodGeo, ironGeo } = buildBenchParts();
    const wMat = createBenchMaterial(woodPBR, { isMetal: false, noise: tex.noise });
    const iMat = createBenchMaterial(ironPBR, { isMetal: true, noise: tex.noise });

    this.benchWood = new THREE.Mesh(woodGeo, wMat.material);
    this.benchWood.castShadow = true;
    this.benchWood.receiveShadow = true;
    this.benchWood.userData = { kind: "bench" };

    this.benchIron = new THREE.Mesh(ironGeo, iMat.material);
    this.benchIron.castShadow = true;
    this.benchIron.receiveShadow = true;
    this.benchIron.userData = { kind: "bench" };

    this.benchGroup.add(this.benchWood, this.benchIron);
    scene.add(this.benchGroup);

    // Cropped subtle wet-puddle reflection directly under the bench legs
    const wmMat = createBenchMaterial(woodPBR, { isMetal: false, mirror: true, noise: tex.noise });
    const imMat = createBenchMaterial(ironPBR, { isMetal: true, mirror: true, noise: tex.noise });
    (wmMat.material as THREE.Material).depthTest = false;
    (imMat.material as THREE.Material).depthTest = false;
    const mirrorW = new THREE.Mesh(woodGeo, wmMat.material);
    const mirrorI = new THREE.Mesh(ironGeo, imMat.material);
    mirrorW.renderOrder = 2;
    mirrorI.renderOrder = 2;
    this.benchMirrorGroup.add(mirrorW, mirrorI);
    this.benchMirrorGroup.scale.y = -1;
    scene.add(this.benchMirrorGroup);

    this.benchU = [wMat.uniforms, iMat.uniforms, wmMat.uniforms, imMat.uniforms];

    // Ground shadow catcher
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.38, color: 0x05070a, depthWrite: false }),
    );
    this.ground.position.set(BENCH_CENTER.x, 0.003, BENCH_CENTER.z + 2);
    this.ground.receiveShadow = true;
    this.ground.renderOrder = 1;
    scene.add(this.ground);
    scene.add(this.buildContactShadow());

    this.pickables = [
      this.benchWood,
      this.benchIron,
      ...this.env3d.lampHitboxes,
      ...this.env3d.treeMeshes,
      this.env3d.road,
    ];

    // ---------- lamp cones & glows ----------
    LAMPS.forEach((lamp, idx) => {
      if (idx < 3 || (lamp.side === 1 && idx < 9)) {
        const k = lamp.primary ? (idx === 0 ? 0.9 : 0.42) : 0.22;
        const { mesh, mat } = this.buildCone(lamp.head, k);
        scene.add(mesh);
        this.cones.push({ mat, lampIdx: idx, baseK: k });
      }
      if (idx < 4 || (lamp.side === 1 && idx < 10)) {
        const k = lamp.primary ? (idx === 0 ? 0.95 : 0.68) : 0.42;
        const { mesh, mat } = this.buildGlow(lamp.head, k);
        scene.add(mesh);
        this.glows.push({ mat, lampIdx: idx, baseK: k });
      }
    });

    // Only a single cold mist card during deep freeze (zero full-screen overdraw otherwise -> TBDR friendly!)
    this.coldCard = this.buildColdCard();
    this.coldCard.visible = false;
    scene.add(this.coldCard);

    // ---------- physically integrated 3D precipitation + splashes + bursts ----------
    this.rain = this.buildRain(this.rainCount);
    scene.add(this.rain);
    this.splashes = this.buildSplashes(opts.mobile ? 220 : 340);
    scene.add(this.splashes);
    this.pMesh = this.buildParticlePool();
    scene.add(this.pMesh);

    // ---------- lightweight screen overlay: edge frost + vignette + grain ----------
    this.overlayMat = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uAspect: { value: 1 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime, uFrost, uAspect, uVig, uLightning;
        uniform sampler2D uNoise;
        ${NOISE}
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float vig = smoothstep(0.58, 1.45, r);

          vec3 frostCol = vec3(0.0);
          float frostA = 0.0;
          if (uFrost > 0.005) {
            vec2 fp = vec2(p.x * uAspect, p.y);
            float edge = max(abs(p.x) * 0.92, abs(p.y)) * 0.72 + r * 0.36;
            vec4 n1 = texture2D(uNoise, fp * 1.15 + vec2(0.13, 0.27));
            vec4 n2 = texture2D(uNoise, fp * 3.4 + vec2(0.61, 0.19));
            float crystal = (1.0 - smoothstep(0.0, 0.22, n1.b)) * 0.58 + (1.0 - smoothstep(0.0, 0.26, n2.b)) * 0.42;
            float reach = 1.15 - uFrost * 0.62;
            float mask = smoothstep(reach - 0.18, reach + 0.28, edge + (n1.r - 0.5) * 0.32);
            float fe = mask * (0.45 + 0.65 * crystal) * uFrost;
            float glint = pow(max(0.0, sin(n2.a * 40.0 + uTime * 1.5)), 16.0) * crystal * fe;
            frostCol = vec3(0.68, 0.82, 0.96) * (0.65 + 0.35 * crystal) + vec3(0.35, 0.5, 0.7) * glint;
            frostA = clamp(fe * 0.64, 0.0, 0.76);
          }

          float grain = (hh(gl_FragCoord.xy + fract(uTime*7.3)*91.0) - 0.5) * 0.028;
          float vigA = clamp(vig * uVig + abs(grain), 0.0, 0.82) * (1.0 - min(0.55, uLightning * 0.4));
          vec3 vigCol = vec3(max(grain, 0.0) * 5.0);

          vec3 outCol = mix(vigCol, frostCol, frostA / max(0.001, vigA + frostA));
          float outA = clamp(vigA + frostA * (1.0 - vigA * 0.35), 0.0, 0.9);
          gl_FragColor = vec4(outCol, outA);
        }`,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overlayMat);
    q.frustumCulled = false;
    this.overlay.add(q);
  }

  private buildContactShadow() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,0.8)");
    gr.addColorStop(0.55, "rgba(0,0,0,0.34)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, SEAT_DEPTH + 0.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.position.set(BENCH_CENTER.x, 0.004, Z_SEAT_FRONT - SEAT_DEPTH / 2);
    m.renderOrder = 1;
    return m;
  }

  private buildCone(lamp: THREE.Vector3, k: number) {
    const H = lamp.y;
    const R = H * 0.42;
    const g = new THREE.CylinderGeometry(0.06, R, H, 32, 4, true);
    g.translate(0, -H / 2, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uK: { value: k }, uH: { value: H }, uBoost: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vL;
        void main(){
          vL = position;
          vec4 w = modelMatrix*vec4(position,1.0);
          vN = normalize(mat3(modelMatrix)*normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vL;
        uniform float uTime, uRain, uEnergy, uK, uH, uFrost, uLampOn, uBoost;
        ${NOISE}
        void main(){
          float h = clamp(-vL.y/uH, 0.0, 1.0);
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float thick = pow(facing, 2.2);
          float ang = atan(vL.z, vL.x);
          float shafts = 0.5 + 0.3*nn(vec2(ang*5.0, h*2.0 - uTime*0.35)) + 0.2*nn(vec2(ang*13.0, h*5.0 - uTime*0.6));
          float rainy = 0.55 + 0.7*uRain;
          float a = thick * shafts * pow(1.0-h, 1.35) * (0.09 + 0.045*uEnergy) * uK * rainy * (1.0 - 0.3*uFrost) * uLampOn * uBoost;
          a += smoothstep(0.92, 1.0, h) * 0.018 * uK * uBoost;
          vec3 col = mix(vec3(1.0, 0.78, 0.5), vec3(0.62, 0.82, 1.0), max(uFrost, (uBoost - 1.0) * 0.25));
          gl_FragColor = vec4(col * a, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.copy(lamp);
    mesh.renderOrder = 5;
    return { mesh, mat };
  }

  private buildGlow(lamp: THREE.Vector3, k: number) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.common, uK: { value: k }, uBoost: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv;
        vec4 mv = modelViewMatrix*vec4(0,0,0,1); mv.xy += position.xy;
        gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; uniform float uK, uEnergy, uTime, uFrost, uLampOn, uBoost;
        void main(){ float r = length(vUv*2.0-1.0);
          float g = (exp(-r*r*14.0)*0.8 + exp(-r*4.0)*0.18) * (1.0 - smoothstep(0.7, 1.0, r));
          float flick = 0.92 + 0.08*sin(uTime*37.0)*sin(uTime*11.0);
          vec3 col = mix(vec3(1.0,0.8,0.55), vec3(0.65,0.85,1.0), max(uFrost, (uBoost - 1.0) * 0.3));
          gl_FragColor = vec4(col*g*uK*(0.6+0.45*uEnergy)*flick*uLampOn*uBoost, 1.0); }`,
    });
    mat.depthTest = false;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), mat);
    mesh.position.copy(lamp);
    mesh.renderOrder = 6;
    return { mesh, mat };
  }

  private buildColdCard() {
    const dist = 4.7;
    const h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(38));
    const w = h * 2.8;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.common },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        varying vec3 vW; uniform float uTime, uFrost, uLampOn, uWind;
        uniform vec3 uLamp1, uLamp2; uniform sampler2D uNoise;
        void main(){
          vec2 p = vW.xy*vec2(0.22,0.5) + vec2(uTime*(0.04 + abs(uWind)*0.03)*sign(uWind+0.01) + vW.z*0.37, -uTime*0.07);
          float f = texture2D(uNoise, p*0.25).r*0.6 + texture2D(uNoise, p*0.41 + vec2(0.37, 0.11)).g*0.4;
          float low = 1.0 - smoothstep(0.0, 2.2, vW.y);
          float breath = 0.5 + 0.5*sin(uTime*0.8 + vW.x*0.6 + f*4.0);
          float d = uFrost * pow(f, 1.35) * low * (0.65 + 0.45*breath);
          float l1 = exp(-length(vW - uLamp1)*0.22); float l2 = exp(-length(vW - uLamp2)*0.25);
          vec3 lit = vec3(0.62,0.76,0.95) + vec3(0.8,0.85,1.0)*(l1 + l2*0.6)*uLampOn*0.4;
          gl_FragColor = vec4(lit, clamp(d*0.38, 0.0, 0.34));
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(0, h * 0.25, -3.5);
    mesh.renderOrder = 4;
    return mesh;
  }

  /**
   * Physically integrated 3D precipitation (NormalBlending!):
   * - Translucent rain streaks tinted by ambient sky + refracted warm lamp light only inside light cones
   * - Morphs into soft drifting snow crystals in Winter
   * - Includes tumbling seasonal autumn leaves when uLeafFall > 0
   */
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

    const bb = new THREE.Box3().setFromObject(this.benchGroup);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uBenchMin: { value: bb.min.clone() },
        uBenchMax: { value: new THREE.Vector3(bb.max.x, SEAT_TOP, bb.max.z) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aRand;
        attribute float aGate;
        uniform float uTime, uRain, uFrost, uFall, uLampOn, uRainVis, uWind, uGust, uLightning, uLeafFall, uDayness;
        uniform vec4 uBurst;
        uniform vec3 uLamp1, uLamp2, uRainCol, uCamFocus, uBenchMin, uBenchMax;
        varying vec2 vUv; varying float vA; varying vec3 vCol; varying float vKind;
        void main(){
          vUv = uv;
          // ~10% of drops morph into tumbling autumn leaves when uLeafFall > 0.1
          float isLeaf = step(0.90, aGate) * step(0.12, uLeafFall) * (1.0 - uFrost);
          vKind = isLeaf > 0.5 ? 2.0 : uFrost;

          float boxW = 24.0;
          float boxD = 22.0;
          float H = 8.2;
          float sp0 = isLeaf > 0.5 ? mix(1.4, 2.3, aRand.w) : mix(8.2, 11.4, aRand.w);
          float wx = mod(aRand.x * boxW + uTime * uWind * (isLeaf > 0.5 ? 2.1 : 1.5) - uCamFocus.x + boxW * 0.5, boxW) - boxW * 0.5 + uCamFocus.x;
          float wz = mod(aRand.z * boxD - uCamFocus.z + boxD * 0.5, boxD) - boxD * 0.5 + uCamFocus.z;
          float y = mod(aRand.y * H - (isLeaf > 0.5 ? uTime * sp0 : uFall * sp0), H);
          vec3 p = vec3(wx, y, wz);

          vec3 vel = vec3(uWind * 1.75 - 0.3, -sp0, 0.22);
          float driftAmp = isLeaf > 0.5 ? 0.55 : 0.34 * uFrost;
          p.x += sin(uTime * 1.2 + aGate * 42.0 + y * 0.9) * driftAmp;
          p.z += cos(uTime * 0.95 + aRand.w * 31.0 + y * 0.7) * driftAmp * 0.65;

          float age = uTime - uBurst.w;
          vec3 bd = p - uBurst.xyz;
          float bl = length(bd.xz);
          float imp = exp(-age * 3.5) * step(0.0, age) * (1.0 - smoothstep(0.0, 3.2, bl));
          p.xz += normalize(bd.xz + 1e-4) * imp * 1.2;

          vec3 dir = normalize(vel);
          float camDist = length(cameraPosition - p);
          // Physically scaled rain streaks (thinner near eye, longer when fast) vs snowflakes vs leaves
          float len = isLeaf > 0.5 ? (0.075 + 0.045 * aRand.w) : mix(mix(0.24, 0.52, aRand.w), 0.02 + 0.018 * aRand.w, uFrost);
          float wdt = isLeaf > 0.5 ? (0.048 + 0.03 * aRand.x) : mix(mix(0.0055, 0.0095, aGate), 0.016 + 0.018 * aGate, uFrost) * (1.0 + camDist * 0.045);

          vec3 vv = normalize(cameraPosition - p);
          vec3 side = normalize(cross(dir, vv));
          if (isLeaf > 0.5) {
            float spin = uTime * (2.5 + aRand.w * 2.5) + aGate * 12.0;
            vec3 upL = dir * cos(spin) + vv * sin(spin) * 0.6;
            dir = normalize(upL);
          }
          vec3 wp = p + dir * position.y * len + side * position.x * wdt * 2.0;

          float rainOn = step(aGate, clamp(uRain * 1.02 + 0.03, 0.0, 1.0));
          float leafOn = isLeaf * step(0.05, uLeafFall);
          float on = max(rainOn, leafOn);
          bool inBench = all(greaterThan(p, uBenchMin - vec3(0.0, 1.0, 0.0))) && all(lessThan(p, uBenchMax));
          on *= inBench ? 0.0 : 1.0;

          // Physical lighting on raindrops: subtle ambient outside light cones, warm specular refraction inside cones!
          vec3 lv = p - uLamp1; float along = -lv.y; float rad = length(lv.xz);
          float cone1 = step(0.0, along) * (1.0 - smoothstep(along * 0.22, along * 0.58, rad));
          vec3 lv2 = p - uLamp2; float cone2 = step(0.0, -lv2.y) * (1.0 - smoothstep(-lv2.y * 0.22, -lv2.y * 0.58, length(lv2.xz)));
          float lightBoost = (cone1 * 1.6 + cone2 * 0.95) * uLampOn + uLightning * 1.2;

          if (isLeaf > 0.5) {
            vCol = mix(vec3(0.55, 0.2, 0.06), vec3(0.76, 0.36, 0.1), aRand.w) * (0.45 + 0.65 * uDayness + lightBoost * 0.55);
          } else {
            vec3 baseRain = mix(uRainCol * (0.42 + 0.45 * uDayness), vec3(0.84, 0.9, 0.98), uFrost * 0.8);
            vCol = baseRain + vec3(1.0, 0.78, 0.5) * lightBoost * (1.0 - uFrost * 0.6);
          }

          float nearFade = smoothstep(1.0, 2.5, camDist);
          float farFade = 1.0 - smoothstep(11.0, 22.0, camDist);
          float baseAlpha = isLeaf > 0.5 ? (0.85 * uLeafFall) : mix(mix(0.22, 0.42, aRand.w) * (0.65 + 0.55 * lightBoost), 0.72, uFrost);
          vA = on * uRainVis * baseAlpha * nearFade * farFade * (1.0 + imp * 0.8) * smoothstep(0.0, 0.22, y);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          if (vA < 0.005) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vA; varying vec3 vCol; varying float vKind;
        void main(){
          vec2 c = vUv * 2.0 - 1.0;
          float rr = length(c);
          float a = 0.0;
          if (vKind > 1.5) {
            // Leaf silhouette
            float lx = abs(c.x * 1.35);
            float ly = c.y;
            float shape = 1.0 - smoothstep(0.45, 0.85, lx * lx + ly * ly * 0.7);
            a = shape * vA;
          } else {
            // Smooth raindrop streak vs soft snow crystal
            float streak = exp(-c.x * c.x * 3.2) * smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
            float flake = 1.0 - smoothstep(0.12, 0.95, rr);
            a = mix(streak, flake, clamp(vKind, 0.0, 1.0)) * vA;
          }
          if (a < 0.005) discard;
          gl_FragColor = vec4(vCol, clamp(a, 0.0, 0.92));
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

    const bb = new THREE.Box3().setFromObject(this.benchGroup);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.common,
        uSeat: { value: new THREE.Vector4(bb.min.x + 0.06, bb.max.x - 0.06, Z_SEAT_FRONT - SEAT_DEPTH, Z_SEAT_FRONT) },
        uSeatY: { value: SEAT_TOP + 0.004 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aRand;
        attribute float aGate;
        uniform float uTime, uRain, uFrost, uSeatY, uRainVis, uLampOn, uDayness;
        uniform vec4 uSeat, uBurst;
        uniform vec3 uLamp1;
        varying vec2 vUv; varying float vPh; varying float vA; varying vec3 vCol;
        void main(){
          vUv = uv;
          float rate = mix(1.2, 2.5, aRand.w);
          float cyc = uTime * rate + aRand.z * 13.0;
          float k = floor(cyc); float ph = fract(cyc);
          vec2 j = fract(vec2(sin(k * 12.9898 + aRand.x * 78.2) * 43758.5, sin(k * 39.346 + aRand.y * 11.1) * 24634.6));
          vec3 c;
          float onSeat = step(aRand.w, 0.18);
          if (onSeat > 0.5) c = vec3(mix(uSeat.x, uSeat.y, j.x), uSeatY, mix(uSeat.z, uSeat.w, j.y));
          else c = vec3((j.x - 0.5) * 15.2, 0.009, mix(-1.2, -24.0, j.y));
          float size = mix(0.06, 0.16, aRand.y) * (0.4 + ph);
          float age = uTime - uBurst.w;
          if (gl_InstanceID < 6 && age >= 0.0 && age < 1.0) {
            c = uBurst.xyz + vec3(0.0, 0.015, 0.0);
            ph = age / 1.0;
            size = 0.25 + float(gl_InstanceID) * 0.26 * ph + ph * 1.1;
          }
          vPh = ph;
          float on = step(aGate, uRain * 1.05) * (1.0 - uFrost * 0.85) * uRainVis;
          if (gl_InstanceID < 6 && age >= 0.0 && age < 1.0) on = 1.0;
          vA = on;
          float l = exp(-length(c - vec3(uLamp1.x, 0.0, uLamp1.z)) * 0.12);
          vCol = vec3(0.62, 0.7, 0.82) * (0.55 + 0.45 * uDayness) + vec3(1.0, 0.75, 0.45) * l * 0.9 * uLampOn;
          vec3 wp = c + vec3(position.x, 0.0, -position.y) * size;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          if (vA < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vPh; varying float vA; varying vec3 vCol;
        void main(){
          float r = length(vUv * 2.0 - 1.0);
          float ring = (1.0 - smoothstep(0.0, 0.16, abs(r - 0.82))) * (1.0 - vPh);
          float core = (1.0 - smoothstep(0.0, 0.35, r)) * (1.0 - smoothstep(0.0, 0.25, vPh)) * 0.75;
          float a = (ring * 0.42 + core * 0.55) * vA;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vCol, clamp(a, 0.0, 0.75));
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  private buildParticlePool(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const im = new THREE.InstancedMesh(geo, mat, PARTICLE_POOL);
    im.frustumCulled = false;
    im.renderOrder = 8;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      this.pAge[i] = 99;
      this.pLife[i] = 1;
      this.pDummy.position.set(0, -100, 0);
      this.pDummy.scale.setScalar(0.0001);
      this.pDummy.updateMatrix();
      im.setMatrixAt(i, this.pDummy.matrix);
      im.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return im;
  }

  spawnParticles(
    origin: THREE.Vector3,
    count: number,
    opts: { speed: number; up: number; spread: number; life: number; size: number; color: number; color2?: number },
  ) {
    const c1 = new THREE.Color(opts.color);
    const c2 = opts.color2 !== undefined ? new THREE.Color(opts.color2) : c1;
    for (let k = 0; k < count; k++) {
      const i = this.pCursor;
      this.pCursor = (this.pCursor + 1) % PARTICLE_POOL;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * opts.speed;
      this.pPos[i * 3 + 0] = origin.x + (Math.random() - 0.5) * opts.spread;
      this.pPos[i * 3 + 1] = origin.y + Math.random() * opts.spread * 0.35;
      this.pPos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * opts.spread;
      this.pVel[i * 3 + 0] = Math.cos(a) * sp;
      this.pVel[i * 3 + 1] = opts.up * (0.6 + Math.random() * 0.8);
      this.pVel[i * 3 + 2] = Math.sin(a) * sp;
      this.pAge[i] = 0;
      this.pLife[i] = opts.life * (0.7 + Math.random() * 0.5);
      this.pSize[i] = opts.size * (0.7 + Math.random() * 0.7);
      this.pTmpCol.copy(c1).lerp(c2, Math.random());
      this.pCol[i * 3 + 0] = this.pTmpCol.r;
      this.pCol[i * 3 + 1] = this.pTmpCol.g;
      this.pCol[i * 3 + 2] = this.pTmpCol.b;
    }
  }

  private updateParticles(dt: number, cam: THREE.Camera) {
    let anyActive = false;
    const grav = 6.2;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      const life = this.pLife[i];
      if (this.pAge[i] >= life) {
        this.pDummy.position.set(0, -100, 0);
        this.pDummy.scale.setScalar(0.0001);
        this.pDummy.updateMatrix();
        this.pMesh.setMatrixAt(i, this.pDummy.matrix);
        continue;
      }
      anyActive = true;
      this.pAge[i] += dt;
      const u = Math.min(1, this.pAge[i] / life);
      this.pVel[i * 3 + 1] -= grav * dt;
      this.pPos[i * 3 + 0] += this.pVel[i * 3 + 0] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      if (this.pPos[i * 3 + 1] < 0.01) {
        this.pPos[i * 3 + 1] = 0.01;
        this.pVel[i * 3 + 1] *= -0.25;
        this.pVel[i * 3 + 0] *= 0.6;
        this.pVel[i * 3 + 2] *= 0.6;
      }
      this.pDummy.position.set(this.pPos[i * 3], this.pPos[i * 3 + 1], this.pPos[i * 3 + 2]);
      this.pDummy.quaternion.copy(cam.quaternion);
      this.pDummy.scale.setScalar(this.pSize[i] * (1 - u * 0.7));
      this.pDummy.updateMatrix();
      this.pMesh.setMatrixAt(i, this.pDummy.matrix);
      const fade = 1 - u * u;
      this.pTmpCol.setRGB(this.pCol[i * 3] * fade, this.pCol[i * 3 + 1] * fade, this.pCol[i * 3 + 2] * fade);
      this.pMesh.setColorAt(i, this.pTmpCol);
    }
    this.pMesh.visible = anyActive;
    if (anyActive) {
      this.pMesh.instanceMatrix.needsUpdate = true;
      if (this.pMesh.instanceColor) this.pMesh.instanceColor.needsUpdate = true;
    }
  }

  update(env: Env, day: DayState, weather: WeatherState, season: SeasonState, camera: THREE.Camera, aspect: number) {
    const c = this.common;
    c.uTime.value = env.t;
    c.uRain.value = env.rain;
    c.uFrost.value = env.frost;
    c.uEnergy.value = env.energy;
    c.uCloudCover.value = weather.cloudCover;

    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    (c.uCamFocus.value as THREE.Vector3).copy(camera.position).addScaledVector(fwd, 9.5);

    c.uExp.value = day.exp;
    c.uTint.value.copy(day.tint);
    c.uSat.value = day.sat;
    c.uSkyTop.value.copy(day.skyTop);
    c.uSkyHor.value.copy(day.skyHor);
    c.uCloudCol.value.copy(day.cloudCol);
    c.uHaze.value = day.haze;
    c.uLampOn.value = day.lamp;
    c.uFogCol.value.copy(day.fogCol);
    c.uFogK.value = day.fogK * weather.fog;
    c.uRainVis.value = day.rainVis;
    c.uRainCol.value.copy(day.rainCol);
    c.uRefl.value = day.refl;
    c.uVig.value = day.vig;
    c.uDayness.value = day.dayness;

    // Bench shudder animation
    const bAge = env.t - this.benchShakeAt;
    if (bAge >= 0 && bAge < 0.7) {
      const amp = Math.exp(-bAge * 6.5) * Math.sin(bAge * 54);
      this.benchGroup.position.set(amp * 0.018, Math.abs(amp) * 0.008, amp * 0.012);
      this.benchGroup.rotation.set(amp * 0.012, 0, amp * 0.015);
    } else {
      this.benchGroup.position.set(0, 0, 0);
      this.benchGroup.rotation.set(0, 0, 0);
    }

    const wet = Math.min(1, (0.35 + env.rain * 0.65) * season.wetness * (1 - env.frost * 0.65));
    for (const u of this.benchU) {
      u.uFrost.value = env.frost;
      u.uTime.value = env.t;
      u.uWet.value = wet;
    }

    this.coldCard.visible = env.frost > 0.04;
    this.fall += env.dt * (1 - 0.88 * env.frost);
    c.uFall.value = this.fall;
    this.overlayMat.uniforms.uAspect.value = aspect;

    this.env3d.update(
      env.t,
      weather.wind + season.windBias * 0.35,
      weather.gust,
      weather.lightning,
      weather.lightningDir,
      day.lamp,
      season,
      wet,
    );

    for (const co of this.cones) co.mat.uniforms.uBoost.value = this.env3d.lamps[co.lampIdx]?.boost ?? 1;
    for (const gl of this.glows) gl.mat.uniforms.uBoost.value = this.env3d.lamps[gl.lampIdx]?.boost ?? 1;

    const flick = 0.93 + 0.07 * Math.sin(env.t * 37) * Math.sin(env.t * 11);
    const boost1 = this.env3d.lamps[0]?.boost ?? 1;
    const boost2 = this.env3d.lamps.find((l) => l.index === 7)?.boost ?? 1;
    this.spot1.intensity = (3.8 + 2.5 * env.energy) * flick * day.lamp * boost1;
    this.spot2.intensity = (1.6 + 1.2 * env.energy) * day.lamp * boost2;
    this.spot1.color.lerpColors(this.warm, this.cold, env.frost);
    this.spot2.color.lerpColors(this.warm, this.cold, env.frost);

    this.hemi.intensity = day.hemiInt + env.frost * 0.28 + weather.lightning * 1.1;
    this.hemi.color.copy(day.hemiCol).lerp(this.hemiFrost, env.frost);
    this.hemi.groundColor.copy(day.hemiGround);

    this.dirLight.position.copy(day.sunDir).multiplyScalar(40);
    if (weather.lightning > 0.05) {
      this.dirLight.position.copy(weather.lightningDir).multiplyScalar(50);
      this.dirLight.color.setRGB(0.75, 0.88, 1.0);
      this.dirLight.intensity = day.sunInt + weather.lightning * 2.4;
    } else {
      this.dirLight.color.copy(day.sunCol);
      this.dirLight.intensity = day.sunInt * (1 - env.frost * 0.15);
    }

    (this.ground.material as THREE.ShadowMaterial).opacity = day.shadow * (0.3 + 0.7 * day.lamp);

    const age = env.t - c.uBurst.value.w;
    this.flash.intensity = age >= 0 && age < 1 ? 10 * Math.exp(-age * 6.5) : 0;

    this.updateParticles(env.dt, camera);
  }

  prewarm(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    this.coldCard.visible = true;
    renderer.compile(this.scene, camera);
    this.coldCard.visible = false;
  }

  interact(
    kind: "bench" | "lamp" | "tree" | "road" | "sky",
    point: THREE.Vector3,
    t: number,
    frost: number,
    extra?: { lampIdx?: number; season?: SeasonState["season"] },
  ) {
    this.common.uBurst.value.set(point.x, point.y, point.z, t);
    this.flash.position.copy(point).add(new THREE.Vector3(0, 0.5, 0.25));

    if (kind === "bench") {
      this.benchShakeAt = t;
      const s = extra?.season;
      const c1 = s === "autumn" ? 0xd96e2b : s === "winter" ? 0xc4e8ff : s === "spring" ? 0x9ed8b4 : 0xaad4f5;
      const c2 = s === "autumn" ? 0xf2a83b : s === "winter" ? 0xffffff : s === "spring" ? 0xf2c6d4 : 0xffe4b8;
      this.flash.color.setHex(c1);
      this.spawnParticles(point.clone().add(new THREE.Vector3(0, 0.12, 0)), 28, {
        speed: 1.9,
        up: 2.4,
        spread: 0.95,
        life: 0.9,
        size: s === "autumn" ? 0.07 : 0.048,
        color: c1,
        color2: c2,
      });
    } else if (kind === "lamp") {
      const lamp = extra?.lampIdx !== undefined ? this.env3d.lamps[extra.lampIdx] : this.env3d.lamps[0];
      if (lamp) {
        lamp.boostAt = t;
        this.flash.position.copy(lamp.head);
        this.flash.color.setHex(0xffe0a8);
        this.spawnParticles(lamp.head, 28, {
          speed: 2.4,
          up: 1.1,
          spread: 0.3,
          life: 0.85,
          size: 0.06,
          color: 0xffd98a,
          color2: 0x99dcff,
        });
      }
    } else if (kind === "tree") {
      this.common.uTreeBurst.value.set(point.x, point.y, point.z, t);
      const s = extra?.season;
      const c1 = s === "autumn" ? 0xd46224 : frost > 0.35 ? 0xd0ecff : 0x8db8e2;
      const c2 = s === "autumn" ? 0xf0aa3e : 0xffffff;
      this.flash.color.setHex(c1);
      const canopyOrigin = point.clone().setY(Math.max(2.3, point.y + 0.8));
      this.spawnParticles(canopyOrigin, 34, {
        speed: 1.5,
        up: 0.35,
        spread: 1.85,
        life: 1.15,
        size: s === "autumn" ? 0.075 : frost > 0.35 ? 0.065 : 0.045,
        color: c1,
        color2: c2,
      });
    } else if (kind === "road") {
      this.flash.color.setHex(frost > 0.35 ? 0x9fd8ff : 0xb8d4f4);
      this.spawnParticles(point.clone().setY(0.06), 22, {
        speed: 1.6,
        up: 2.4,
        spread: 0.25,
        life: 0.65,
        size: frost > 0.35 ? 0.055 : 0.04,
        color: frost > 0.35 ? 0xd2ecff : 0xaad0f5,
        color2: 0xffffff,
      });
    } else if (kind === "sky") {
      this.flash.color.setHex(0xc8deff);
    }
  }

  burst(p: THREE.Vector3, t: number) {
    this.interact("road", p, t, this.common.uFrost.value);
  }
}
