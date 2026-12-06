// Full 3D PBR street environment:
// - 3D Sky Dome with volumetric clouds, stars, time-of-day gradients & lightning
// - 3D Wet PBR Asphalt Road, lane lines, curbs, roadside bollards, puddle reflections & seasonal snow/leaves
// - 3D Cast-Iron Gooseneck Streetlamps with PBR poles, bulbs, hitboxes & surge state
// - 3D Organic Multi-Branch Trees (Bark PBR + normalMap + roughnessMap) + Seasonal Alpha-Tested Canopy Foliage
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CURB_H, CURB_W, LAMPS, LANE_DASH_X, LANE_INNER_X, ROAD_HALF_W } from "./geo";
import type { makeBarkPBR, makeFoliageTex, makeIronPBR } from "./pbr";
import type { SeasonState } from "./seasons";

const GLSL_NOISE = /* glsl */ `
float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*nn(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }
`;

export type LampObject = {
  index: number;
  base: THREE.Vector3;
  head: THREE.Vector3;
  bulbMat: THREE.MeshBasicMaterial;
  hitbox: THREE.Mesh;
  boost: number;
  boostAt: number;
};

export type TreeInstanceInfo = {
  position: THREE.Vector3;
  height: number;
  meshIndex: number;
  instanceId: number;
};

export type Env3DHandle = {
  group: THREE.Group;
  sky: THREE.Mesh;
  road: THREE.Mesh;
  curbs: THREE.Mesh;
  lamps: LampObject[];
  lampHitboxes: THREE.Mesh[];
  treeMeshes: THREE.InstancedMesh[];
  treeInfos: Map<THREE.InstancedMesh, TreeInstanceInfo[]>;
  update: (
    t: number,
    wind: number,
    gust: number,
    lightning: number,
    lightningDir: THREE.Vector3,
    lampOn: number,
    season: SeasonState,
    wetness: number,
  ) => void;
};

function makeLampGeometry(side: -1 | 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const h = side === -1 ? 6.5 : 6.3;

  const base = new THREE.CylinderGeometry(0.15, 0.22, 0.58, 12);
  base.translate(0, 0.29, 0);
  parts.push(base);

  const collar = new THREE.CylinderGeometry(0.11, 0.16, 0.16, 12);
  collar.translate(0, 0.64, 0);
  parts.push(collar);

  const pole = new THREE.CylinderGeometry(0.052, 0.105, h - 0.64, 12);
  pole.translate(0, 0.64 + (h - 0.64) / 2, 0);
  parts.push(pole);

  const reach = 1.44;
  const dir = -side;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, h - 0.2, 0),
    new THREE.Vector3(dir * 0.28, h + 0.34, 0),
    new THREE.Vector3(dir * 0.88, h + 0.42, 0),
    new THREE.Vector3(dir * reach, h + 0.18, 0),
  ]);
  const arm = new THREE.TubeGeometry(curve, 14, 0.036, 8, false);
  parts.push(arm);

  const hood = new THREE.CylinderGeometry(0.11, 0.2, 0.12, 12);
  hood.translate(dir * reach, h + 0.15, 0);
  parts.push(hood);

  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

/** Organic multi-branch tree geometry + crown leaf anchor cluster geometry. */
function makeTreePrototype(seed: number, boughs: number): {
  barkGeo: THREE.BufferGeometry;
  leafGeo: THREE.BufferGeometry;
  height: number;
} {
  let s = seed * 997 + 19;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const barkParts: THREE.BufferGeometry[] = [];
  const leafCenters: { pos: THREE.Vector3; size: number; rot: THREE.Euler }[] = [];
  let maxH = 0;

  const addSeg = (p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number, segs: number, uvTiles: number) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    if (len < 0.04) return;
    const g = new THREE.CylinderGeometry(r1, r0, len, segs, 1);
    // Tile bark UV cleanly along circumference & length
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 10)), uv.getY(i) * Math.max(0.6, len * uvTiles));
    }
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
    const ni = g.toNonIndexed();
    const pos = ni.getAttribute("position");
    const attr = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      maxH = Math.max(maxH, y);
      attr[i * 4 + 0] = Math.max(0, y - 0.5) * 0.12;
      attr[i * 4 + 1] = y;
      attr[i * 4 + 2] = seed * 0.41;
      attr[i * 4 + 3] = 1;
    }
    ni.setAttribute("aTree", new THREE.BufferAttribute(attr, 4));
    barkParts.push(ni);
  };

  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    // Curve each major branch slightly in 2 sub-segments for natural gnarl
    const steps = depth <= 1 ? 2 : 1;
    let cur = p.clone();
    let curDir = dir.clone();
    let curR = r;
    const stepLen = len / steps;
    for (let st = 0; st < steps; st++) {
      const nextDir = curDir.clone().add(new THREE.Vector3((rand() - 0.5) * 0.16, rand() * 0.08, (rand() - 0.5) * 0.16)).normalize();
      const next = cur.clone().addScaledVector(nextDir, stepLen);
      const nextR = curR * (depth === 0 && st === 0 ? 0.68 : 0.72);
      addSeg(cur, next, curR, nextR, depth === 0 ? 8 : depth === 1 ? 6 : 4, depth === 0 ? 1.1 : 1.6);

      if (depth >= 2 || (depth === 1 && st === 1)) {
        leafCenters.push({
          pos: next.clone(),
          size: depth === 1 ? 1.45 + rand() * 0.65 : 1.05 + rand() * 0.55,
          rot: new THREE.Euler(rand() * 0.8 - 0.4, rand() * Math.PI * 2, rand() * 0.8 - 0.4),
        });
      }

      if (depth < 3 && (st === steps - 1 || (depth === 0 && st === 0))) {
        const count = depth === 0 ? (st === 0 ? 2 : boughs) : 2 + (rand() > 0.45 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const az = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.95 + depth * 0.7;
          const spread = depth === 0 ? 0.5 + rand() * 0.25 : 0.46 + rand() * 0.35;
          const nd = new THREE.Vector3(
            nextDir.x + Math.cos(az) * spread,
            Math.max(0.24, nextDir.y * (0.76 + rand() * 0.25)),
            nextDir.z + Math.sin(az) * spread,
          ).normalize();
          grow(next, nd, len * (0.56 + rand() * 0.14), nextR * 0.72, depth + 1);
        }
      }
      cur = next;
      curDir = nextDir;
      curR = nextR;
    }
  };

  // Flared root buttress + organic trunk
  const trunkH = 3.1 + rand() * 1.1;
  const lean = new THREE.Vector3((rand() - 0.5) * 0.08, 1, (rand() - 0.5) * 0.08).normalize();
  addSeg(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.55, 0), 0.36, 0.24, 8, 1.0);
  grow(new THREE.Vector3(0, 0.5, 0), lean, trunkH, 0.24, 0);

  // Build crossed-quad foliage cards anchored around each outer twig center
  const leafParts: THREE.BufferGeometry[] = [];
  for (const lc of leafCenters) {
    for (let card = 0; card < 2; card++) {
      const q = new THREE.PlaneGeometry(lc.size, lc.size);
      q.rotateY(lc.rot.y + card * (Math.PI * 0.5));
      q.rotateX(lc.rot.x);
      q.translate(lc.pos.x, lc.pos.y, lc.pos.z);
      const ni = q.toNonIndexed();
      const pos = ni.getAttribute("position");
      const attr = new Float32Array(pos.count * 4);
      const ctr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        attr[i * 4 + 0] = Math.max(0, pos.getY(i) - 0.5) * 0.14;
        attr[i * 4 + 1] = pos.getY(i);
        attr[i * 4 + 2] = seed * 0.41;
        attr[i * 4 + 3] = 1;
        ctr[i * 3 + 0] = lc.pos.x;
        ctr[i * 3 + 1] = lc.pos.y;
        ctr[i * 3 + 2] = lc.pos.z;
      }
      ni.setAttribute("aTree", new THREE.BufferAttribute(attr, 4));
      ni.setAttribute("aLeafCenter", new THREE.BufferAttribute(ctr, 3));
      leafParts.push(ni);
    }
  }

  const barkGeo = mergeGeometries(barkParts)!;
  barkGeo.computeVertexNormals();
  const leafGeo = mergeGeometries(leafParts)!;
  leafGeo.computeVertexNormals();
  return { barkGeo, leafGeo, height: maxH };
}

export function buildEnv3D(
  common: Record<string, { value: any }>,
  pbr: {
    iron: ReturnType<typeof makeIronPBR>;
    bark: ReturnType<typeof makeBarkPBR>;
    foliage: ReturnType<typeof makeFoliageTex>;
    asphaltNormal: THREE.DataTexture;
  },
): Env3DHandle {
  const group = new THREE.Group();

  const uWind = { value: -0.35 };
  const uGust = { value: 0.2 };
  const uCloudCover = { value: 0.72 };
  const uLightning = { value: 0 };
  const uLightDir = { value: new THREE.Vector3(-0.3, 0.4, -0.85).normalize() };
  const uTreeBurst = { value: new THREE.Vector4(0, 0, -50, -100) };
  const uWet = { value: 0.9 };
  const uLeafFall = { value: 0.0 };
  const uFoliageScale = { value: 0.85 };
  const uFoliageCol = { value: new THREE.Color(0xa85624) };

  const lampReflArr = LAMPS.slice(0, 10).map((l) => new THREE.Vector4(l.head.x, l.head.y, l.head.z, 1));
  const uLampRefls = { value: lampReflArr };

  Object.assign(common, {
    uWind,
    uGust,
    uCloudCover,
    uLightning,
    uLightDir,
    uTreeBurst,
    uLampRefls,
    uWet,
    uLeafFall,
    uFoliageScale,
    uFoliageCol,
    uAsphaltNormal: { value: pbr.asphaltNormal },
  });

  // =========================================================================
  // 1. 3D SKY DOME
  // =========================================================================
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...common },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime, uFrost, uWind, uCloudCover, uLightning, uLampOn, uDayness;
      uniform vec3 uSkyTop, uSkyHor, uCloudCol, uLightDir, uFogCol;
      uniform sampler2D uNoise;
      ${GLSL_NOISE}

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(uSkyHor, uSkyTop, pow(elev, 0.58));

        // Stars when clouds break at night
        float starVis = (1.0 - smoothstep(0.25, 0.62, uCloudCover)) * (1.0 - uDayness) * smoothstep(0.06, 0.35, elev);
        if (starVis > 0.01) {
          vec2 suv = d.xz / (d.y + 0.35) * 32.0;
          vec2 sc = floor(suv);
          float sh = hh(sc);
          vec2 sp = fract(suv) - vec2(hh(sc + 3.1), hh(sc + 7.9)) * 0.6 - 0.2;
          float sdot = (1.0 - smoothstep(0.03, 0.12, length(sp))) * step(0.955, sh);
          float tw = 0.65 + 0.35 * sin(uTime * 2.4 + sh * 50.0);
          sky += vec3(0.75, 0.85, 1.0) * sdot * tw * starVis * 0.9;
        }

        // Animated volumetric clouds
        float proj = 1.0 / (max(elev, 0.045) + 0.14);
        vec2 cuv = d.xz * proj * 0.14 + vec2(uTime * (0.012 + abs(uWind) * 0.018) * sign(uWind + 0.01), uTime * 0.008);
        float n1 = texture2D(uNoise, cuv * 0.55).r;
        float n2 = texture2D(uNoise, cuv * 1.45 + vec2(0.31, -uTime * 0.006)).g;
        float n3 = texture2D(uNoise, cuv * 3.1 - vec2(uTime * 0.01, 0.17)).r;
        float dens = clamp((n1 * 0.58 + n2 * 0.3 + n3 * 0.12 - (1.0 - uCloudCover) * 0.52) * 1.9, 0.0, 1.0);
        dens *= smoothstep(0.0, 0.16, elev + 0.02);

        vec3 cloudBase = mix(uCloudCol * 0.72, uCloudCol * 1.38, n2);
        float cityBounce = exp(-elev * 7.0) * uLampOn * (1.0 - uFrost * 0.7);
        cloudBase += vec3(0.24, 0.14, 0.07) * cityBounce * 0.6;

        float lDot = max(0.0, dot(d, normalize(uLightDir)));
        float lGlow = (pow(lDot, 4.0) * 1.35 + pow(lDot, 16.0) * 1.8 + 0.25) * uLightning;
        cloudBase += vec3(0.72, 0.84, 1.0) * lGlow * (0.65 + (1.0 - n2) * 0.9);
        sky += vec3(0.45, 0.6, 0.95) * lGlow * 0.42 * (1.0 - dens * 0.6);

        vec3 col = mix(sky, cloudBase, dens * 0.86);
        vec3 icySky = mix(vec3(0.18, 0.24, 0.34), vec3(0.07, 0.12, 0.22), pow(elev, 0.65));
        col = mix(col, mix(icySky, col * vec3(0.76, 0.88, 1.12), 0.6), uFrost * 0.72);

        float hor = exp(-abs(d.y) * 12.0);
        col = mix(col, mix(uFogCol, uSkyHor, 0.55) + vec3(0.4, 0.55, 0.85) * uLightning * 0.32, hor * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(340, 48, 28), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  group.add(sky);

  // =========================================================================
  // 2. 3D PBR WET ASPHALT ROAD, CURBS, FALLEN LEAVES, PUDDLES & ICE
  // =========================================================================
  const roadMat = new THREE.ShaderMaterial({
    uniforms: { ...common },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vW;
      uniform float uTime, uRain, uFrost, uWind, uLampOn, uLightning, uRefl, uExp, uDayness, uEnergy, uWet, uLeafFall;
      uniform vec3 uSkyTop, uSkyHor, uFogCol, uTint, uLightDir;
      uniform vec4 uBurst;
      uniform vec4 uLampRefls[10];
      uniform sampler2D uNoise, uAsphaltNormal;
      ${GLSL_NOISE}

      void main() {
        vec2 p = vW.xz;
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float onRoad = 1.0 - smoothstep(${ROAD_HALF_W.toFixed(1)} - 0.12, ${ROAD_HALF_W.toFixed(1)} + 0.05, abs(p.x));
        float onWalk = smoothstep(${ROAD_HALF_W.toFixed(1)}, ${ROAD_HALF_W.toFixed(1)} + 0.25, abs(p.x)) *
                       (1.0 - smoothstep(${(ROAD_HALF_W + 2.6).toFixed(1)}, ${(ROAD_HALF_W + 3.0).toFixed(1)}, abs(p.x)));
        float onVerge = smoothstep(${(ROAD_HALF_W + 2.5).toFixed(1)}, ${(ROAD_HALF_W + 3.3).toFixed(1)}, abs(p.x));

        vec4 nA = texture2D(uNoise, p * 0.085 + 0.31);
        vec4 nB = texture2D(uNoise, p * 0.36 + 0.72);
        vec4 nC = texture2D(uNoise, p * 1.45 + 0.14);
        vec3 microN = texture2D(uAsphaltNormal, p * 0.55).xyz * 2.0 - 1.0;

        float crack = (1.0 - smoothstep(0.0, 0.09, nB.b)) * 0.72 + (1.0 - smoothstep(0.0, 0.125, nC.b)) * 0.35;
        float grain = nC.r * 0.55 + nB.g * 0.45;

        vec3 asphalt = vec3(0.055, 0.06, 0.068) * (0.76 + 0.52 * grain) * (1.0 - crack * 0.65);

        float lineL = 1.0 - smoothstep(0.045, 0.085, abs(p.x + ${LANE_INNER_X.toFixed(2)}));
        float lineR = 1.0 - smoothstep(0.045, 0.085, abs(p.x - ${LANE_INNER_X.toFixed(2)}));
        float dashMask = step(0.42, fract(p.y * 0.16));
        float lineD = (1.0 - smoothstep(0.04, 0.08, abs(p.x - ${LANE_DASH_X.toFixed(2)}))) * dashMask;
        float paintWear = smoothstep(0.22, 0.62, nB.r) * (1.0 - crack * 0.85);
        float lanePaint = clamp(lineL + lineR + lineD, 0.0, 1.0) * paintWear * onRoad;
        asphalt = mix(asphalt, vec3(0.46, 0.48, 0.52), lanePaint * 0.82);

        vec3 sidewalk = vec3(0.095, 0.1, 0.108) * (0.8 + 0.4 * nB.r) * (1.0 - crack * 0.45);
        vec3 verge = mix(vec3(0.045, 0.045, 0.036), vec3(0.075, 0.075, 0.048), nA.g);
        vec3 baseCol = asphalt * onRoad + sidewalk * onWalk + verge * onVerge;

        // Wetness & puddles
        float puddleRaw = nA.r * 0.65 + nB.g * 0.35;
        float puddleThresh = mix(0.66, 0.36, clamp(uRain * 0.85 + uWet * 0.15, 0.0, 1.0));
        float puddle = smoothstep(puddleThresh - 0.06, puddleThresh + 0.09, puddleRaw) * onRoad;
        float wetFilm = clamp(0.2 + uRain * 0.55 + uWet * 0.25, 0.0, 1.0);

        // Seasonal fallen autumn leaves on shoulders & puddles
        if (uLeafFall > 0.05) {
          vec2 lc = floor(p * 3.8);
          float lh = hh(lc);
          vec2 lp = fract(p * 3.8) - vec2(hh(lc + 1.3), hh(lc + 4.9)) * 0.6 - 0.2;
          float ldot = (1.0 - smoothstep(0.08, 0.22, length(lp))) * step(0.84 - onWalk * 0.18 - onVerge * 0.22, lh);
          vec3 leafCol = mix(vec3(0.32, 0.12, 0.04), vec3(0.48, 0.24, 0.06), hh(lc + 9.1));
          baseCol = mix(baseCol, leafCol, ldot * uLeafFall * 0.78);
        }

        // Raindrop concentric ripples + tap ripples
        vec2 rCell = floor(p * 1.9);
        vec2 rFrac = fract(p * 1.9) - 0.5;
        float rHash = hh(rCell);
        float rPhase = fract(uTime * (1.2 + rHash * 0.9) + rHash * 13.7);
        float rDist = length(rFrac - vec2(hh(rCell + 2.1) - 0.5, hh(rCell + 5.7) - 0.5) * 0.45);
        float dropRip = sin((rDist - rPhase * 0.45) * 44.0) * exp(-abs(rDist - rPhase * 0.45) * 14.0) * (1.0 - rPhase) * uRain * puddle;

        float burstAge = uTime - uBurst.w;
        float bDist = length(p - uBurst.xz);
        float burstRip = 0.0;
        if (burstAge >= 0.0 && burstAge < 1.8) {
          float bRad = burstAge * 2.8;
          burstRip = sin((bDist - bRad) * 18.0) * exp(-abs(bDist - bRad) * 2.6) * exp(-burstAge * 1.4) * (1.0 - smoothstep(0.2, 4.5, bDist));
        }

        // PBR micro-normal blended with smooth puddle water normal
        vec3 dryN = normalize(vec3(microN.x * 0.45, 1.0, microN.y * 0.45));
        vec3 wetN = normalize(vec3(
          (dropRip * 0.08 + burstRip * 0.18) * normalize(p - uBurst.xz + 1e-4).x,
          1.0,
          (dropRip * 0.08 + burstRip * 0.18) * normalize(p - uBurst.xz + 1e-4).y
        ));
        vec3 N = normalize(mix(dryN, wetN, clamp(puddle + wetFilm * 0.35, 0.0, 1.0)));

        float dayBoost = 0.36 + 1.15 * uDayness;
        // Energy-conserving PBR damp darkening on rough asphalt
        vec3 albedo = baseCol * mix(1.0, 0.72, wetFilm * (1.0 - puddle * 0.3));
        vec3 col = albedo * (0.65 + 0.55 * dayBoost) * uExp * uTint;

        float fresnel = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(N, V)), 4.5);
        float specMask = mix(0.24 * wetFilm, 0.96, puddle) * uRefl * (1.0 - uFrost * 0.45);
        vec3 reflSky = mix(uSkyHor, uSkyTop, 0.22) * (0.55 + 0.45 * uDayness) + vec3(0.55, 0.72, 1.0) * uLightning * 0.9;
        col += reflSky * fresnel * specMask * 0.85;

        // Perspective-aligned wet streetlamp reflections
        vec3 lampStreaks = vec3(0.0);
        float roadRipple = microN.x * 0.18 * (1.0 - puddle * 0.85) + (nB.r - 0.5) * 0.22 + dropRip * 0.45 + burstRip * 0.85;
        for (int i = 0; i < 10; i++) {
          vec4 lp = uLampRefls[i];
          vec2 toL = lp.xz - p;
          float dz = abs(p.y - lp.z);
          float xAlign = cameraPosition.x + (lp.x - cameraPosition.x) * (cameraPosition.z - p.y) / max(0.5, cameraPosition.z - lp.z);
          float dx = abs(p.x - xAlign + roadRipple * 0.35);
          float width = 0.2 + 0.015 * dz + (1.0 - puddle) * 0.28;
          float colMask = exp(-dx * dx / (width * width));
          float zFade = exp(-max(0.0, p.y - lp.z) * 0.05) * smoothstep(lp.z - 6.0, lp.z + 2.5, p.y);
          float pool = exp(-length(toL) * 0.085) * 0.45;
          float lInt = (colMask * zFade * (0.45 + 0.95 * puddle) + pool) * lp.w * uLampOn * onRoad;
          vec3 lCol = mix(vec3(1.0, 0.74, 0.42), vec3(0.65, 0.84, 1.0), uFrost * 0.75);
          lampStreaks += lCol * lInt * (0.28 + 0.35 * wetFilm + 0.2 * uEnergy);
        }
        col += lampStreaks * (0.85 + 0.35 * uRefl);

        if (uLightning > 0.005) {
          float lFlash = uLightning * (0.2 + 0.55 * puddle + 0.35 * fresnel);
          col += vec3(0.58, 0.74, 1.0) * lFlash * (0.5 + 0.5 * onRoad);
        }

        // Dramatic Winter Freeze: crystalline ice sheets + snow rime
        if (uFrost > 0.005) {
          float g = uFrost;
          float edgeIce = smoothstep(puddleThresh - 0.1, puddleThresh + 0.2, puddleRaw);
          float iceMask = clamp(edgeIce * g * 1.4 + g * 0.35 * (1.0 - onRoad) + crack * g * 0.85, 0.0, 1.0);
          float iceVor = 1.0 - smoothstep(0.0, 0.16, texture2D(uNoise, p * 0.85 + 0.19).b);
          float iceFine = 1.0 - smoothstep(0.0, 0.22, texture2D(uNoise, p * 2.4 + 0.61).b);
          float tapIce = 0.0;
          if (burstAge >= 0.0 && burstAge < 4.5 && bDist < 4.2) {
            float ang = atan(p.y - uBurst.z, p.x - uBurst.x);
            float rays = pow(abs(sin(ang * 7.0 + bDist * 2.2)), 14.0);
            float ringI = 1.0 - smoothstep(0.0, 0.18, abs(bDist - min(3.4, burstAge * 4.5)));
            tapIce = (rays * (1.0 - smoothstep(0.1, 3.4, bDist)) + ringI * 0.8) * exp(-burstAge * 0.35);
          }
          vec3 iceCol = mix(vec3(0.32, 0.44, 0.58), vec3(0.72, 0.84, 0.96), clamp(iceVor * 0.65 + iceFine * 0.35 + tapIce, 0.0, 1.0));
          float snow = clamp((onVerge * 0.9 + onWalk * 0.7 + (1.0 - onRoad) * 0.3 + crack * 0.6) * g * (0.55 + 0.6 * nA.g), 0.0, 1.0);
          col = mix(col, iceCol * (0.45 + 0.55 * dayBoost), iceMask * 0.72);
          col = mix(col, vec3(0.68, 0.77, 0.88) * (0.4 + 0.6 * dayBoost), snow * 0.64);
          col += vec3(0.55, 0.76, 1.0) * (iceVor * 0.22 * puddle + tapIce * 0.42) * g;
          vec2 cc = p * 38.0;
          vec2 cell = floor(cc);
          float gh = hh(cell);
          float tw = pow(max(0.0, sin(gh * 70.0 + dot(V, vec3(29.0, 19.0, 23.0)) + uTime * 1.5)), 28.0) * step(0.62, gh);
          col += vec3(0.7, 0.86, 1.0) * tw * iceMask * 1.3;
        }

        // Analytical distance + height fog (zero extra alpha overdraw passes for mobile TBDR!)
        float fogAmt = 1.0 - exp(-max(0.0, dist - 6.0) * 0.011 * (0.62 + 0.5 * uRain));
        vec3 fogCol = mix(uFogCol, uSkyHor, 0.45) + vec3(0.4, 0.55, 0.85) * uLightning * 0.28;
        col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.98));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const roadGeo = new THREE.PlaneGeometry(240, 290, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.position.set(0, 0, -130);
  road.receiveShadow = true;
  road.renderOrder = 0;
  road.userData = { kind: "road" };
  group.add(road);

  // Raised 3D Curbs + Roadside Iron Bollards for strong depth parallax
  const curbParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const cg = new THREE.BoxGeometry(CURB_W, CURB_H, 270);
    cg.translate(s * (ROAD_HALF_W + CURB_W / 2), CURB_H / 2, -125);
    curbParts.push(cg);
  }
  const curbGeo = mergeGeometries(curbParts)!;
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    normalMap: pbr.asphaltNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.04,
  });
  curbMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFrost: common.uFrost, uFogCol: common.uFogCol, uWet: uWet });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCW; varying vec3 vCN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvCW = (modelMatrix * vec4(transformed, 1.0)).xyz; vCN = normalize(mat3(modelMatrix) * normal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFrost, uWet; uniform vec3 uFogCol; varying vec3 vCW; varying vec3 vCN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb *= mix(1.0, 0.75, uWet);
        float topIce = smoothstep(0.3, 0.9, vCN.y) * uFrost;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.84, 0.95), topIce * 0.72);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, uWet * 0.65);`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
        float cd = length(cameraPosition - vCW);
        float cf = clamp(1.0 - exp(-max(0.0, cd - 8.0) * 0.011), 0.0, 0.96);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol, cf);`);
  };
  const curbs = new THREE.Mesh(curbGeo, curbMat);
  curbs.receiveShadow = true;
  group.add(curbs);

  // =========================================================================
  // 3. 3D CAST-IRON PBR STREETLAMPS + ROADSIDE BOLLARDS
  // =========================================================================
  const poleMat = new THREE.MeshStandardMaterial({
    map: pbr.iron.map,
    normalMap: pbr.iron.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: pbr.iron.roughnessMap,
    roughness: 1.0,
    metalness: 0.82,
    envMapIntensity: 1.1,
  });
  poleMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFrost: common.uFrost, uWet: uWet, uFogCol: common.uFogCol });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPN; varying vec3 vPW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz; vPN = normalize(mat3(modelMatrix) * normal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFrost, uWet; uniform vec3 uFogCol; varying vec3 vPN; varying vec3 vPW;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.8, 0.95), uFrost * (0.32 + 0.4 * max(0.0, vPN.y)));`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, uWet * 0.7);`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
        float pd = length(cameraPosition - vPW);
        float pf = clamp(1.0 - exp(-max(0.0, pd - 12.0) * 0.011), 0.0, 0.95);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol, pf);`);
  };

  // Roadside cast-iron bollards along the sidewalks (adds clear foreground/midground parallax)
  const bollardGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.82, 10);
  bollardGeo.translate(0, 0.41, 0);
  const bollardZ = [-9.5, -18.5, -31, -44, -58, -74, -92];
  const bollards = new THREE.InstancedMesh(bollardGeo, poleMat, bollardZ.length * 2);
  const bDummy = new THREE.Object3D();
  let bi = 0;
  for (const bz of bollardZ) {
    for (const s of [-1, 1]) {
      bDummy.position.set(s * (ROAD_HALF_W + 0.65), 0, bz);
      bDummy.updateMatrix();
      bollards.setMatrixAt(bi++, bDummy.matrix);
    }
  }
  bollards.instanceMatrix.needsUpdate = true;
  group.add(bollards);

  const poleGeoL = makeLampGeometry(-1);
  const poleGeoR = makeLampGeometry(1);
  const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const hitGeo = new THREE.CylinderGeometry(0.9, 0.9, 7.6, 8);
  hitGeo.translate(0, 3.8, 0);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  const lamps: LampObject[] = [];
  const lampHitboxes: THREE.Mesh[] = [];

  LAMPS.forEach((spec, idx) => {
    const poleMesh = new THREE.Mesh(spec.side === -1 ? poleGeoL : poleGeoR, poleMat);
    poleMesh.position.copy(spec.base);
    group.add(poleMesh);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd59e });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.copy(spec.head);
    group.add(bulb);

    const hitbox = new THREE.Mesh(hitGeo, hitMat);
    hitbox.position.set((spec.base.x + spec.head.x) * 0.5, 0, spec.base.z);
    hitbox.userData = { kind: "lamp", lampIdx: idx };
    group.add(hitbox);

    lamps.push({
      index: idx,
      base: spec.base.clone(),
      head: spec.head.clone(),
      bulbMat,
      hitbox,
      boost: 0,
      boostAt: -100,
    });
    lampHitboxes.push(hitbox);
  });

  // =========================================================================
  // 4. 3D ORGANIC TREES (PBR Bark + Seasonal Foliage Canopies)
  // =========================================================================
  const prototypes = [
    makeTreePrototype(1, 4),
    makeTreePrototype(2, 5),
    makeTreePrototype(3, 4),
  ];

  const barkMat = new THREE.MeshStandardMaterial({
    map: pbr.bark.map,
    normalMap: pbr.bark.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: pbr.bark.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  barkMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: common.uTime, uWind, uGust, uFrost: common.uFrost, uWet,
      uLightning, uLightDir, uFogCol: common.uFogCol,
      uLamp1: common.uLamp1, uLamp2: common.uLamp2, uLampOn: common.uLampOn,
      uTreeBurst,
    });
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aTree;
        uniform float uTime, uWind, uGust;
        uniform vec4 uTreeBurst;
        varying vec3 vTW; varying vec3 vTN;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 instBase = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          instBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float sway = aTree.x;
        float ph = uTime * (1.4 + uGust * 1.6) + instBase.x * 0.4 + instBase.z * 0.27 + aTree.z;
        float bend = (uWind * 0.16 + (sin(ph) * 0.08 + sin(ph * 2.3) * 0.04) * (0.4 + uGust * 1.1)) * sway;
        float tAge = uTime - uTreeBurst.w;
        float tDist = length(instBase.xz - uTreeBurst.xz);
        if (tAge >= 0.0 && tAge < 2.0 && tDist < 4.5) {
          bend += exp(-tAge * 2.6) * (1.0 - smoothstep(0.5, 4.5, tDist)) * sin(tAge * 26.0) * 0.22 * sway;
        }
        transformed.x += bend;
        transformed.z += bend * 0.35;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 twp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          twp = instanceMatrix * twp;
        #endif
        twp = modelMatrix * twp;
        vTW = twp.xyz;
        vec3 tn = normal;
        #ifdef USE_INSTANCING
          tn = mat3(instanceMatrix) * tn;
        #endif
        vTN = normalize(mat3(modelMatrix) * tn);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uFrost, uWet, uLightning, uLampOn;
        uniform vec3 uLightDir, uFogCol, uLamp1, uLamp2;
        varying vec3 vTW; varying vec3 vTN;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor.rgb *= mix(1.0, 0.72, uWet);
        if (uFrost > 0.005) {
          float up = smoothstep(-0.15, 0.72, vTN.y);
          float rime = clamp((up * 0.78 + 0.28) * uFrost * 1.15, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.85, 0.96), rime * 0.82);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, uWet * 0.65);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float dL1 = length(vTW - uLamp1);
        float dL2 = length(vTW - uLamp2);
        vec3 rim = vec3(1.0, 0.72, 0.4) * (exp(-dL1 * 0.11) * 0.38 + exp(-dL2 * 0.09) * 0.24) * uLampOn;
        float skyRim = max(0.0, dot(vTN, normalize(uLightDir))) * 0.5 + 0.25;
        rim += vec3(0.65, 0.8, 1.0) * uLightning * skyRim * 0.7;
        totalEmissiveRadiance += rim * (0.65 + uFrost * 0.7);`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float td = length(cameraPosition - vTW);
        float tf = clamp(1.0 - exp(-max(0.0, td - 10.0) * 0.011), 0.0, 0.96);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol + vec3(0.35, 0.5, 0.8) * uLightning * 0.25, tf);`,
      );
  };

  // Seasonal alpha-tested foliage material (zero alpha-blending overdraw on mobile TBDR!)
  const foliageMat = new THREE.MeshStandardMaterial({
    map: pbr.foliage.map,
    alphaMap: pbr.foliage.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.0,
    envMapIntensity: 0.75,
  });
  foliageMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: common.uTime, uWind, uGust, uFrost: common.uFrost, uWet,
      uLightning, uFogCol: common.uFogCol, uLamp1: common.uLamp1, uLampOn: common.uLampOn,
      uTreeBurst, uFoliageScale, uFoliageCol,
    });
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aTree;
        attribute vec3 aLeafCenter;
        uniform float uTime, uWind, uGust, uFoliageScale;
        uniform vec4 uTreeBurst;
        varying vec3 vFW; varying float vFSeed;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 instBase = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          instBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float fScale = clamp(uFoliageScale, 0.0, 1.25);
        if (fScale < 0.02) {
          transformed = aLeafCenter;
        } else {
          transformed = mix(aLeafCenter, transformed, fScale);
          float sway = aTree.x;
          float ph = uTime * (1.7 + uGust * 2.0) + instBase.x * 0.4 + instBase.z * 0.27 + aTree.z;
          float bend = (uWind * 0.17 + (sin(ph) * 0.1 + sin(ph * 2.7) * 0.05) * (0.45 + uGust * 1.15)) * sway;
          float tAge = uTime - uTreeBurst.w;
          float tDist = length(instBase.xz - uTreeBurst.xz);
          if (tAge >= 0.0 && tAge < 2.0 && tDist < 4.5) {
            bend += exp(-tAge * 2.6) * (1.0 - smoothstep(0.5, 4.5, tDist)) * sin(tAge * 26.0) * 0.28 * sway;
          }
          transformed.x += bend;
          transformed.z += bend * 0.35;
        }
        vFSeed = fract(instBase.x * 0.13 + instBase.z * 0.29 + aTree.z);`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 fwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fwp = instanceMatrix * fwp;
        #endif
        vFW = (modelMatrix * fwp).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uFrost, uWet, uLightning, uLampOn;
        uniform vec3 uFogCol, uLamp1, uFoliageCol;
        varying vec3 vFW; varying float vFSeed;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 leafHue = uFoliageCol * (0.78 + 0.45 * vFSeed);
        diffuseColor.rgb *= leafHue * mix(1.0, 0.78, uWet);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>\nroughnessFactor = mix(0.68, 0.22, uWet * 0.75);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float dl = length(vFW - uLamp1);
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * exp(-dl * 0.12) * 0.32 * uLampOn + vec3(0.6, 0.78, 1.0) * uLightning * 0.35;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float fd = length(cameraPosition - vFW);
        float ff = clamp(1.0 - exp(-max(0.0, fd - 10.0) * 0.011), 0.0, 0.96);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol + vec3(0.35, 0.5, 0.8) * uLightning * 0.25, ff);`,
      );
  };

  type Placement = { pos: THREE.Vector3; rotY: number; scale: number; proto: number };
  const placements: Placement[] = [];
  let pSeed = 42;
  const pr = () => {
    pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
    return pSeed / 4294967296;
  };

  for (let i = 0; i < 24; i++) {
    const z = -11 - i * 7.6 + (pr() - 0.5) * 3.0;
    for (const s of [-1, 1]) {
      const row = i % 2 === 0 ? 10.2 + pr() * 4.5 : 16.0 + pr() * 13.0;
      placements.push({
        pos: new THREE.Vector3(s * row, 0, z),
        rotY: pr() * Math.PI * 2,
        scale: 0.88 + pr() * 0.68,
        proto: Math.floor(pr() * prototypes.length),
      });
    }
  }

  const treeMeshes: THREE.InstancedMesh[] = [];
  const foliageMeshes: THREE.InstancedMesh[] = [];
  const treeInfos = new Map<THREE.InstancedMesh, TreeInstanceInfo[]>();
  const dummy = new THREE.Object3D();

  prototypes.forEach((proto, pIdx) => {
    const list = placements.filter((pl) => pl.proto === pIdx);
    const im = new THREE.InstancedMesh(proto.barkGeo, barkMat, list.length);
    const fm = new THREE.InstancedMesh(proto.leafGeo, foliageMat, list.length);
    const infos: TreeInstanceInfo[] = [];
    list.forEach((pl, idx) => {
      dummy.position.copy(pl.pos);
      dummy.rotation.set(0, pl.rotY, 0);
      dummy.scale.setScalar(pl.scale);
      dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
      fm.setMatrixAt(idx, dummy.matrix);
      infos.push({
        position: pl.pos.clone(),
        height: proto.height * pl.scale,
        meshIndex: pIdx,
        instanceId: idx,
      });
    });
    im.instanceMatrix.needsUpdate = true;
    fm.instanceMatrix.needsUpdate = true;
    im.userData = { kind: "tree" };
    fm.userData = { kind: "tree" };
    group.add(im, fm);
    treeMeshes.push(im, fm);
    foliageMeshes.push(fm);
    treeInfos.set(im, infos);
    treeInfos.set(fm, infos);
  });

  // Horizon wooded silhouette arc
  const bandGeo = new THREE.CylinderGeometry(235, 235, 16, 48, 1, true, Math.PI * 0.65, Math.PI * 0.7);
  const bandMat = new THREE.ShaderMaterial({
    uniforms: { uFogCol: common.uFogCol, uFrost: common.uFrost, uLightning, uNoise: common.uNoise },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uFogCol; uniform float uFrost, uLightning; uniform sampler2D uNoise;
      void main() {
        float h = texture2D(uNoise, vec2(vUv.x * 11.0, 0.35)).r * 0.55 + texture2D(uNoise, vec2(vUv.x * 29.0, 0.75)).g * 0.35;
        float gap = smoothstep(0.03, 0.08, abs(vUv.x - 0.5));
        float mask = (1.0 - smoothstep(h * 0.65, h * 0.65 + 0.08, vUv.y)) * gap;
        vec3 c = mix(uFogCol * 0.45, vec3(0.55, 0.65, 0.78), uFrost * 0.35) + vec3(0.3, 0.45, 0.7) * uLightning * 0.25;
        gl_FragColor = vec4(c, mask * 0.75);
      }`,
  });
  const horizonBand = new THREE.Mesh(bandGeo, bandMat);
  horizonBand.position.set(0, 7.2, 0);
  horizonBand.renderOrder = -2;
  group.add(horizonBand);

  const warmCol = new THREE.Color(0xffd296);
  const coldCol = new THREE.Color(0x9bd0ff);
  const dimCol = new THREE.Color(0x3a3f4a);

  return {
    group,
    sky,
    road,
    curbs,
    lamps,
    lampHitboxes,
    treeMeshes,
    treeInfos,
    update(t, wind, gust, lightning, lightningDir, lampOn, season, wetness) {
      uWind.value = wind;
      uGust.value = gust;
      uLightning.value = lightning;
      uLightDir.value.copy(lightningDir);
      uWet.value = wetness;
      uLeafFall.value = season.leafFall;
      uFoliageScale.value = season.foliageScale;
      uFoliageCol.value.copy(season.foliageCol);
      for (const fm of foliageMeshes) fm.visible = season.foliageScale > 0.02;

      const frost = common.uFrost.value as number;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const age = t - l.boostAt;
        if (age >= 0 && age < 2.6) {
          const flicker = 0.7 + 0.3 * Math.sin(age * 48.0) * Math.sin(age * 19.0);
          l.boost = 1.0 + 2.6 * Math.exp(-age * 1.45) * flicker;
        } else {
          l.boost = 1.0;
        }
        if (i < lampReflArr.length) lampReflArr[i].w = l.boost;
        const br = Math.min(2.2, (0.3 + 0.85 * lampOn) * (0.85 + 0.45 * (l.boost - 1)));
        l.bulbMat.color.copy(dimCol).lerp(warmCol, lampOn).lerp(coldCol, frost * 0.72).multiplyScalar(br);
      }
    },
  };
}
