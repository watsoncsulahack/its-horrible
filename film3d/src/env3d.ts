// Full 3D street environment:
// - 3D sky dome with animated clouds, stars, time-of-day gradient, and lightning flashes
// - 3D wet cracked asphalt road, lane lines, curbs, verges, puddle reflections, and ground freeze
// - 3D gooseneck streetlamp rows with per-lamp interactive surge/flicker & hitboxes
// - 3D multi-branch bare winter trees (instanced) with wind sway, tap shudder, and rime frost
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CURB_H, CURB_W, LAMPS, LANE_DASH_X, LANE_INNER_X, ROAD_HALF_W } from "./geo";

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
  update: (t: number, wind: number, gust: number, lightning: number, lightningDir: THREE.Vector3, lampOn: number) => void;
};

function makeLampGeometry(side: -1 | 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const h = side === -1 ? 6.5 : 6.3;

  // Base pedestal
  const base = new THREE.CylinderGeometry(0.14, 0.2, 0.55, 10);
  base.translate(0, 0.275, 0);
  parts.push(base);

  // Tapered main pole
  const pole = new THREE.CylinderGeometry(0.055, 0.105, h - 0.55, 10);
  pole.translate(0, 0.55 + (h - 0.55) / 2, 0);
  parts.push(pole);

  // Gooseneck curved arm reaching inward toward the street (-side * x)
  const reach = 1.44;
  const dir = -side;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, h - 0.2, 0),
    new THREE.Vector3(dir * 0.28, h + 0.34, 0),
    new THREE.Vector3(dir * 0.88, h + 0.42, 0),
    new THREE.Vector3(dir * reach, h + 0.18, 0),
  ]);
  const arm = new THREE.TubeGeometry(curve, 12, 0.036, 7, false);
  parts.push(arm);

  // Luminaire hood
  const hood = new THREE.CylinderGeometry(0.11, 0.18, 0.11, 10);
  hood.translate(dir * reach, h + 0.15, 0);
  parts.push(hood);

  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

/** Build a procedural bare winter tree geometry with sway & frost attributes. */
function makeTreePrototype(seed: number, branches: number): { geo: THREE.BufferGeometry; height: number } {
  let s = seed * 997 + 13;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const parts: THREE.BufferGeometry[] = [];
  let maxH = 0;

  const addSeg = (p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number, segs: number) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    if (len < 0.05) return;
    const g = new THREE.CylinderGeometry(r1, r0, len, segs, 1);
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(mat);
    const ni = g.toNonIndexed();
    const pos = ni.getAttribute("position");
    const attr = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      maxH = Math.max(maxH, y);
      // [swayFactor, heightNormApprox, seed, unused]
      attr[i * 4 + 0] = Math.max(0, y - 0.6) * 0.14;
      attr[i * 4 + 1] = y;
      attr[i * 4 + 2] = seed * 0.37;
      attr[i * 4 + 3] = 1;
    }
    ni.setAttribute("aTree", new THREE.BufferAttribute(attr, 4));
    parts.push(ni);
  };

  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const end = p.clone().addScaledVector(dir, len);
    addSeg(p, end, r, r * 0.62, depth === 0 ? 7 : depth === 1 ? 5 : 4);
    if (depth >= 2) return;
    const count = depth === 0 ? branches : 2 + (rand() > 0.45 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.9;
      const spread = depth === 0 ? 0.48 + rand() * 0.25 : 0.42 + rand() * 0.35;
      const nx = dir.x + Math.cos(az) * spread;
      const nz = dir.z + Math.sin(az) * spread;
      const ny = Math.max(0.28, dir.y * (0.78 + rand() * 0.25));
      const nd = new THREE.Vector3(nx, ny, nz).normalize();
      const start = p.clone().lerp(end, depth === 0 ? 0.52 + 0.46 * (i / Math.max(1, count - 1)) : 0.72 + rand() * 0.28);
      grow(start, nd, len * (0.62 + rand() * 0.14), r * 0.56, depth + 1);
    }
  };

  const trunkH = 3.2 + rand() * 1.1;
  const lean = new THREE.Vector3((rand() - 0.5) * 0.08, 1, (rand() - 0.5) * 0.08).normalize();
  grow(new THREE.Vector3(0, 0, 0), lean, trunkH, 0.22 + rand() * 0.06, 0);

  const merged = mergeGeometries(parts)!;
  merged.computeVertexNormals();
  return { geo: merged, height: maxH };
}

export function buildEnv3D(common: Record<string, { value: any }>): Env3DHandle {
  const group = new THREE.Group();

  const uWind = { value: -0.35 };
  const uGust = { value: 0.2 };
  const uCloudCover = { value: 0.72 };
  const uLightning = { value: 0 };
  const uLightDir = { value: new THREE.Vector3(-0.3, 0.4, -0.85).normalize() };
  const uSunDir = { value: new THREE.Vector3(0.2, 0.5, -0.8).normalize() };
  const uSunCol = { value: new THREE.Vector3(0.7, 0.78, 0.95) };
  const uSunInt = { value: 0.6 };
  const uTreeBurst = { value: new THREE.Vector4(0, 0, -50, -100) };

  // Keep up to 10 nearest lamp reflections in vec4(x, y, z, boost)
  const lampReflArr = LAMPS.slice(0, 10).map((l) => new THREE.Vector4(l.head.x, l.head.y, l.head.z, 1));
  const uLampRefls = { value: lampReflArr };

  // Expose extra uniforms on common so scene.ts can drive them
  Object.assign(common, {
    uWind,
    uGust,
    uCloudCover,
    uLightning,
    uLightDir,
    uSunDir,
    uSunCol,
    uSunInt,
    uTreeBurst,
    uLampRefls,
  });

  // =========================================================================
  // 1. 3D SKY DOME (clouds, stars, dynamic day/night + lightning flashes)
  // =========================================================================
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...common },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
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
        // Base atmospheric gradient
        vec3 sky = mix(uSkyHor, uSkyTop, pow(elev, 0.58));

        // Subtle stars when cloud cover thins at night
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

        // Volumetric animated cloud plane projected onto upper hemisphere
        float proj = 1.0 / (max(elev, 0.045) + 0.14);
        vec2 cuv = d.xz * proj * 0.14 + vec2(uTime * (0.012 + abs(uWind) * 0.018) * sign(uWind + 0.01), uTime * 0.008);
        float n1 = texture2D(uNoise, cuv * 0.55).r;
        float n2 = texture2D(uNoise, cuv * 1.45 + vec2(0.31, -uTime * 0.006)).g;
        float n3 = texture2D(uNoise, cuv * 3.1 - vec2(uTime * 0.01, 0.17)).r;
        float dens = clamp((n1 * 0.58 + n2 * 0.3 + n3 * 0.12 - (1.0 - uCloudCover) * 0.52) * 1.9, 0.0, 1.0);
        dens *= smoothstep(0.0, 0.16, elev + 0.02);

        // Cloud shading: dark stormy bellies, rim glow near horizon & city bounce
        vec3 cloudBase = mix(uCloudCol * 0.72, uCloudCol * 1.38, n2);
        // Warm street-glow bounce on lower clouds at night
        float cityBounce = exp(-elev * 7.0) * uLampOn * (1.0 - uFrost * 0.7);
        cloudBase += vec3(0.24, 0.14, 0.07) * cityBounce * 0.65;

        // Lightning flash illuminating clouds internally from uLightDir
        float lDot = max(0.0, dot(d, normalize(uLightDir)));
        float lGlow = (pow(lDot, 4.0) * 1.35 + pow(lDot, 16.0) * 1.8 + 0.25) * uLightning;
        cloudBase += vec3(0.72, 0.84, 1.0) * lGlow * (0.65 + (1.0 - n2) * 0.9);
        sky += vec3(0.45, 0.6, 0.95) * lGlow * 0.45 * (1.0 - dens * 0.6);

        vec3 col = mix(sky, cloudBase, dens * 0.86);

        // Freeze shifts clouds toward crisp icy slate
        vec3 icySky = mix(vec3(0.18, 0.24, 0.34), vec3(0.07, 0.12, 0.22), pow(elev, 0.65));
        col = mix(col, mix(icySky, col * vec3(0.76, 0.88, 1.12), 0.6), uFrost * 0.75);

        // Horizon fog blend
        float hor = exp(-abs(d.y) * 13.0);
        col = mix(col, mix(uFogCol, uSkyHor, 0.55) + vec3(0.4, 0.55, 0.85) * uLightning * 0.35, hor * 0.82);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(340, 48, 28), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  group.add(sky);

  // =========================================================================
  // 2. 3D WET ASPHALT ROAD, LANE LINES, CURBS, PUDDLE REFLECTIONS & ICE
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
      uniform float uTime, uRain, uFrost, uWind, uLampOn, uLightning, uRefl, uExp, uDayness, uEnergy;
      uniform vec3 uSkyTop, uSkyHor, uFogCol, uTint, uLightDir;
      uniform vec4 uBurst;
      uniform vec4 uLampRefls[10];
      uniform sampler2D uNoise;
      ${GLSL_NOISE}

      void main() {
        vec2 p = vW.xz;
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float onRoad = 1.0 - smoothstep(${ROAD_HALF_W.toFixed(1)} - 0.12, ${ROAD_HALF_W.toFixed(1)} + 0.05, abs(p.x));
        float onWalk = smoothstep(${ROAD_HALF_W.toFixed(1)}, ${ROAD_HALF_W.toFixed(1)} + 0.25, abs(p.x)) *
                       (1.0 - smoothstep(${(ROAD_HALF_W + 2.6).toFixed(1)}, ${(ROAD_HALF_W + 3.0).toFixed(1)}, abs(p.x)));
        float onVerge = smoothstep(${(ROAD_HALF_W + 2.5).toFixed(1)}, ${(ROAD_HALF_W + 3.3).toFixed(1)}, abs(p.x));

        // Multi-scale noise & cracks
        vec4 nA = texture2D(uNoise, p * 0.085 + 0.31);
        vec4 nB = texture2D(uNoise, p * 0.36 + 0.72);
        vec4 nC = texture2D(uNoise, p * 1.45 + 0.14);
        float crack = (1.0 - smoothstep(0.0, 0.095, nB.b)) * 0.72 + (1.0 - smoothstep(0.0, 0.13, nC.b)) * 0.35;
        float grain = nC.r * 0.55 + nB.g * 0.45;

        // Base asphalt / sidewalk / winter verge albedo
        vec3 asphalt = vec3(0.045, 0.05, 0.058) * (0.75 + 0.55 * grain);
        asphalt *= 1.0 - crack * 0.65;

        // White lane lines (x = +-1.9 solid, x = +4.2 dashed)
        float lineL = 1.0 - smoothstep(0.045, 0.085, abs(p.x + ${LANE_INNER_X.toFixed(2)}));
        float lineR = 1.0 - smoothstep(0.045, 0.085, abs(p.x - ${LANE_INNER_X.toFixed(2)}));
        float dashMask = step(0.42, fract(p.y * 0.16));
        float lineD = (1.0 - smoothstep(0.04, 0.08, abs(p.x - ${LANE_DASH_X.toFixed(2)}))) * dashMask;
        float paintWear = smoothstep(0.22, 0.62, nB.r) * (1.0 - crack * 0.85);
        float lanePaint = clamp(lineL + lineR + lineD, 0.0, 1.0) * paintWear * onRoad;
        asphalt = mix(asphalt, vec3(0.46, 0.48, 0.52), lanePaint * 0.82);

        vec3 sidewalk = vec3(0.085, 0.09, 0.098) * (0.8 + 0.4 * nB.r) * (1.0 - crack * 0.45);
        vec3 verge = mix(vec3(0.042, 0.04, 0.032), vec3(0.075, 0.068, 0.048), nA.g);
        vec3 baseCol = asphalt * onRoad + sidewalk * onWalk + verge * onVerge;

        // Wetness & puddle mask
        float puddleRaw = nA.r * 0.65 + nB.g * 0.35;
        float puddleThresh = mix(0.64, 0.36, clamp(uRain, 0.0, 1.0));
        float puddle = smoothstep(puddleThresh - 0.06, puddleThresh + 0.09, puddleRaw) * onRoad;
        float wetFilm = clamp(0.28 + uRain * 0.72, 0.0, 1.0);

        // Raindrop concentric ripples + tap burst ripples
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

        // Surface normal (perturbed by grain, cracks, ripples)
        vec3 N = normalize(vec3(
          (nC.r - 0.5) * 0.14 * (1.0 - puddle * 0.92) + (dropRip * 0.08 + burstRip * 0.18) * normalize(p - uBurst.xz + 1e-4).x,
          1.0,
          (nC.g - 0.5) * 0.14 * (1.0 - puddle * 0.92) + (dropRip * 0.08 + burstRip * 0.18) * normalize(p - uBurst.xz + 1e-4).y
        ));

        // Ambient & sky illumination
        float dayBoost = 0.35 + 1.15 * uDayness;
        vec3 col = baseCol * (0.65 + 0.55 * dayBoost) * uExp * uTint;

        // Grazing Fresnel sky reflection across wet road & puddles
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.0);
        float specMask = mix(0.22 * wetFilm, 0.95, puddle) * uRefl * (1.0 - uFrost * 0.45);
        vec3 reflSky = mix(uSkyHor, uSkyTop, 0.22) * (0.55 + 0.45 * uDayness) + vec3(0.55, 0.72, 1.0) * uLightning * 0.9;
        col += reflSky * fresnel * specMask * 0.85;

        // Wet streetlamp reflection columns on the asphalt
        vec3 lampStreaks = vec3(0.0);
        float roadRipple = (nB.r - 0.5) * 0.28 + dropRip * 0.45 + burstRip * 0.85;
        for (int i = 0; i < 10; i++) {
          vec4 lp = uLampRefls[i];
          vec2 toL = lp.xz - p;
          float dz = abs(p.y - lp.z);
          // Perspective alignment with camera parallax
          float xAlign = cameraPosition.x + (lp.x - cameraPosition.x) * (cameraPosition.z - p.y) / max(0.5, cameraPosition.z - lp.z);
          float dx = abs(p.x - xAlign + roadRipple * 0.35);
          float width = 0.22 + 0.015 * dz + (1.0 - puddle) * 0.28;
          float colMask = exp(-dx * dx / (width * width));
          float zFade = exp(-max(0.0, p.y - lp.z) * 0.05) * smoothstep(lp.z - 6.0, lp.z + 2.5, p.y);
          float pool = exp(-length(toL) * 0.085) * 0.45;
          float lInt = (colMask * zFade * (0.45 + 0.95 * puddle) + pool) * lp.w * uLampOn * onRoad;
          vec3 lCol = mix(vec3(1.0, 0.74, 0.42), vec3(0.65, 0.84, 1.0), uFrost * 0.75);
          lampStreaks += lCol * lInt * (0.28 + 0.35 * wetFilm + 0.2 * uEnergy);
        }
        col += lampStreaks * (0.85 + 0.35 * uRefl);

        // Lightning illumination across wet asphalt & puddles
        if (uLightning > 0.005) {
          float lFlash = uLightning * (0.22 + 0.55 * puddle + 0.35 * fresnel);
          col += vec3(0.58, 0.74, 1.0) * lFlash * (0.5 + 0.5 * onRoad);
        }

        // Dramatic Ground Freeze: cracked mirror ice in puddles, frost rime in cracks & verges
        if (uFrost > 0.005) {
          float g = uFrost;
          float edgeIce = smoothstep(puddleThresh - 0.1, puddleThresh + 0.2, puddleRaw);
          float iceMask = clamp(edgeIce * g * 1.4 + g * 0.35 * (1.0 - onRoad) + crack * g * 0.85, 0.0, 1.0);
          float iceVor = 1.0 - smoothstep(0.0, 0.16, texture2D(uNoise, p * 0.85 + 0.19).b);
          float iceFine = 1.0 - smoothstep(0.0, 0.22, texture2D(uNoise, p * 2.4 + 0.61).b);
          // Interactive ice fracture web from tap
          float tapIce = 0.0;
          if (burstAge >= 0.0 && burstAge < 4.5 && bDist < 4.2) {
            float ang = atan(p.y - uBurst.z, p.x - uBurst.x);
            float rays = pow(abs(sin(ang * 7.0 + bDist * 2.2)), 14.0);
            float ringI = 1.0 - smoothstep(0.0, 0.18, abs(bDist - min(3.4, burstAge * 4.5)));
            tapIce = (rays * (1.0 - smoothstep(0.1, 3.4, bDist)) + ringI * 0.8) * exp(-burstAge * 0.35);
          }
          vec3 iceCol = mix(vec3(0.32, 0.44, 0.58), vec3(0.72, 0.84, 0.96), clamp(iceVor * 0.65 + iceFine * 0.35 + tapIce, 0.0, 1.0));
          // Snow/rime crust on verges and road edges
          float snow = clamp((onVerge * 0.9 + onWalk * 0.7 + (1.0 - onRoad) * 0.3 + crack * 0.6) * g * (0.55 + 0.6 * nA.g), 0.0, 1.0);
          col = mix(col, iceCol * (0.45 + 0.55 * dayBoost), iceMask * 0.72);
          col = mix(col, vec3(0.68, 0.77, 0.88) * (0.4 + 0.6 * dayBoost), snow * 0.62);
          col += vec3(0.55, 0.76, 1.0) * (iceVor * 0.22 * puddle + tapIce * 0.42) * g;
          // Sparkling ice glints
          vec2 cc = p * 38.0;
          vec2 cell = floor(cc);
          float gh = hh(cell);
          float tw = pow(max(0.0, sin(gh * 70.0 + dot(V, vec3(29.0, 19.0, 23.0)) + uTime * 1.5)), 28.0) * step(0.62, gh);
          col += vec3(0.7, 0.86, 1.0) * tw * iceMask * 1.4;
        }

        // Distance fog into horizon
        float fogAmt = 1.0 - exp(-max(0.0, dist - 6.0) * 0.0115 * (0.65 + 0.5 * uRain));
        vec3 fogCol = mix(uFogCol, uSkyHor, 0.45) + vec3(0.4, 0.55, 0.85) * uLightning * 0.3;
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

  // Raised 3D Curbs flanking both sides of the road
  const curbParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const cg = new THREE.BoxGeometry(CURB_W, CURB_H, 270);
    cg.translate(s * (ROAD_HALF_W + CURB_W / 2), CURB_H / 2, -125);
    curbParts.push(cg);
  }
  const curbGeo = mergeGeometries(curbParts)!;
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x353940, roughness: 0.85, metalness: 0.05 });
  curbMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFrost: common.uFrost, uFogCol: common.uFogCol });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCW; varying vec3 vCN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvCW = (modelMatrix * vec4(transformed, 1.0)).xyz; vCN = normalize(mat3(modelMatrix) * normal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFrost; uniform vec3 uFogCol; varying vec3 vCW; varying vec3 vCN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float topIce = smoothstep(0.3, 0.9, vCN.y) * uFrost;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.84, 0.95), topIce * 0.72);`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
        float cd = length(cameraPosition - vCW);
        float cf = clamp(1.0 - exp(-max(0.0, cd - 8.0) * 0.0115), 0.0, 0.96);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol, cf);`);
  };
  const curbs = new THREE.Mesh(curbGeo, curbMat);
  curbs.receiveShadow = true;
  group.add(curbs);

  // =========================================================================
  // 3. 3D GOOSENECK STREETLAMPS (with interactive hitboxes + surge state)
  // =========================================================================
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x22262d,
    roughness: 0.42,
    metalness: 0.65,
  });
  poleMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFrost: common.uFrost });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvPN = normalize(mat3(modelMatrix) * normal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFrost; varying vec3 vPN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.8, 0.95), uFrost * (0.35 + 0.4 * max(0.0, vPN.y)));`);
  };

  const poleGeoL = makeLampGeometry(-1);
  const poleGeoR = makeLampGeometry(1);
  const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const hitGeo = new THREE.CylinderGeometry(0.85, 0.85, 7.6, 8);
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
  // 4. 3D BARE WINTER TREES + SHRUBS + HORIZON TREELINE (InstancedMesh)
  // =========================================================================
  const prototypes = [
    makeTreePrototype(1, 4),
    makeTreePrototype(2, 5),
    makeTreePrototype(3, 4),
  ];

  const treeMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.9,
    metalness: 0.02,
  });
  treeMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: common.uTime,
      uWind: uWind,
      uGust: uGust,
      uFrost: common.uFrost,
      uLightning: uLightning,
      uLightDir: uLightDir,
      uFogCol: common.uFogCol,
      uLamp1: common.uLamp1,
      uLamp2: common.uLamp2,
      uLampOn: common.uLampOn,
      uTreeBurst: uTreeBurst,
      uNoise: common.uNoise,
    });
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aTree;
        uniform float uTime, uWind, uGust;
        uniform vec4 uTreeBurst;
        varying vec3 vTW; varying vec3 vTN; varying float vTH;`,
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
        float bend = (uWind * 0.18 + (sin(ph) * 0.09 + sin(ph * 2.3) * 0.04) * (0.4 + uGust * 1.1)) * sway;
        // Interactive tap shudder on tapped tree
        float tAge = uTime - uTreeBurst.w;
        float tDist = length(instBase.xz - uTreeBurst.xz);
        if (tAge >= 0.0 && tAge < 2.0 && tDist < 4.5) {
          float shAmp = exp(-tAge * 2.6) * (1.0 - smoothstep(0.5, 4.5, tDist)) * sin(tAge * 26.0) * 0.24 * sway;
          bend += shAmp;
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
        vTN = normalize(mat3(modelMatrix) * tn);
        vTH = aTree.y;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime, uFrost, uLightning, uLampOn;
        uniform vec3 uLightDir, uFogCol, uLamp1, uLamp2;
        uniform sampler2D uNoise;
        varying vec3 vTW; varying vec3 vTN; varying float vTH;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // Subtle bark variation
        float bark = texture2D(uNoise, vTW.xy * 0.6 + vTW.zy * 0.4).r;
        diffuseColor.rgb *= 0.68 + 0.64 * bark;
        // Rime frost & snow encrusting upper & windward branch surfaces
        if (uFrost > 0.005) {
          float up = smoothstep(-0.15, 0.72, vTN.y);
          float rime = clamp((up * 0.75 + 0.32) * (0.4 + 0.8 * bark) * uFrost * 1.25, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.85, 0.96), rime * 0.85);
        }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        // Streetlamp rim glow & lightning flash backlighting tree silhouettes
        float dL1 = length(vTW - uLamp1);
        float dL2 = length(vTW - uLamp2);
        vec3 rim = vec3(1.0, 0.72, 0.4) * (exp(-dL1 * 0.11) * 0.42 + exp(-dL2 * 0.09) * 0.28) * uLampOn;
        float skyRim = max(0.0, dot(vTN, normalize(uLightDir))) * 0.5 + 0.25;
        rim += vec3(0.65, 0.8, 1.0) * uLightning * skyRim * 0.75;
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

  // Place 48 trees along both flanks + deeper forest silhouettes
  type Placement = { pos: THREE.Vector3; rotY: number; scale: number; proto: number };
  const placements: Placement[] = [];
  let pSeed = 42;
  const pr = () => {
    pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
    return pSeed / 4294967296;
  };

  for (let i = 0; i < 24; i++) {
    const z = -12 - i * 7.6 + (pr() - 0.5) * 3.2;
    for (const s of [-1, 1]) {
      const row = i % 2 === 0 ? 10.8 + pr() * 5.2 : 16.5 + pr() * 14.0;
      placements.push({
        pos: new THREE.Vector3(s * row, 0, z),
        rotY: pr() * Math.PI * 2,
        scale: 0.85 + pr() * 0.72,
        proto: Math.floor(pr() * prototypes.length),
      });
    }
  }

  const treeMeshes: THREE.InstancedMesh[] = [];
  const treeInfos = new Map<THREE.InstancedMesh, TreeInstanceInfo[]>();
  const dummy = new THREE.Object3D();

  prototypes.forEach((proto, pIdx) => {
    const list = placements.filter((pl) => pl.proto === pIdx);
    const im = new THREE.InstancedMesh(proto.geo, treeMat, list.length);
    const infos: TreeInstanceInfo[] = [];
    list.forEach((pl, idx) => {
      dummy.position.copy(pl.pos);
      dummy.rotation.set(0, pl.rotY, 0);
      dummy.scale.setScalar(pl.scale);
      dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
      infos.push({
        position: pl.pos.clone(),
        height: proto.height * pl.scale,
        meshIndex: pIdx,
        instanceId: idx,
      });
    });
    im.instanceMatrix.needsUpdate = true;
    im.userData = { kind: "tree" };
    group.add(im);
    treeMeshes.push(im);
    treeInfos.set(im, infos);
  });

  // Distant dark treeline silhouette arc near the horizon (-225m) so the horizon looks wooded
  const bandGeo = new THREE.CylinderGeometry(235, 235, 16, 48, 1, true, Math.PI * 0.65, Math.PI * 0.7);
  const bandMat = new THREE.ShaderMaterial({
    uniforms: { uFogCol: common.uFogCol, uFrost: common.uFrost, uLightning: uLightning, uNoise: common.uNoise },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uFogCol; uniform float uFrost, uLightning; uniform sampler2D uNoise;
      void main() {
        float h = texture2D(uNoise, vec2(vUv.x * 11.0, 0.35)).r * 0.55 + texture2D(uNoise, vec2(vUv.x * 29.0, 0.75)).g * 0.35;
        float gap = smoothstep(0.03, 0.08, abs(vUv.x - 0.5)); // road opening at the vanishing point!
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
    update(t, wind, gust, lightning, lightningDir, lampOn) {
      uWind.value = wind;
      uGust.value = gust;
      uLightning.value = lightning;
      uLightDir.value.copy(lightningDir);

      // Update per-lamp interactive surge & bulb color
      const frost = common.uFrost.value as number;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const age = t - l.boostAt;
        if (age >= 0 && age < 2.6) {
          // Electrical flare + rapid stutter decay
          const flicker = 0.7 + 0.3 * Math.sin(age * 48.0) * Math.sin(age * 19.0);
          l.boost = 1.0 + 2.6 * Math.exp(-age * 1.45) * flicker;
        } else {
          l.boost = 1.0;
        }
        if (i < lampReflArr.length) {
          lampReflArr[i].w = l.boost;
        }
        const br = Math.min(2.2, (0.3 + 0.85 * lampOn) * (0.85 + 0.45 * (l.boost - 1)));
        l.bulbMat.color.copy(dimCol).lerp(warmCol, lampOn).lerp(coldCol, frost * 0.72).multiplyScalar(br);
      }
    },
  };
}
