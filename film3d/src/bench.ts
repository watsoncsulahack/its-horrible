// The bench as a real 3D object: a low-poly model (slats, legs, rails, posts)
// built to the exact silhouette measured off the photo, textured by
// projecting the photo cutout from the reference camera. From the original
// viewpoint it is pixel-identical to the photograph; once the camera moves it
// has real thickness, occlusion, self-shadow, wet speculars and rim light
// from the lamp behind it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  atZ, Z_FEET, Z_SEAT_FRONT, SEAT_DEPTH, SEAT_T, SEAT_TOP, BACK_TILT, Z_BACK0,
  refVP, IMG_W, IMG_H, CHAIR_RECT,
} from "./geo";

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

export function buildBenchGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const zf = Z_SEAT_FRONT;
  const seatXL = atZ(640, 640, zf).x;
  const seatXR = atZ(1186, 640, zf).x;
  // three seat slats, front to back
  const slats: [number, number][] = [[0, 0.125], [0.148, 0.273], [0.296, SEAT_DEPTH]];
  for (const [a, b] of slats) parts.push(box(seatXL, seatXR, SEAT_TOP - SEAT_T, SEAT_TOP, zf - b, zf - a));

  const legX = [[700, 745], [1090, 1135]].map(([a, b]) => [atZ(a, 760, Z_FEET).x, atZ(b, 760, Z_FEET).x]);
  const zRear = zf - SEAT_DEPTH + 0.05;
  for (const [x0, x1] of legX) {
    parts.push(box(x0, x1, 0, SEAT_TOP - SEAT_T, Z_FEET - 0.035, Z_FEET + 0.035)); // front leg
    parts.push(box(x0, x1, 0, SEAT_TOP - SEAT_T, zRear - 0.035, zRear + 0.035)); // rear leg
    parts.push(box(x0, x1, SEAT_TOP - SEAT_T - 0.07, SEAT_TOP - SEAT_T, zf - SEAT_DEPTH, zf)); // seat rail
    parts.push(box(x0 + 0.01, x1 - 0.01, 0.12, 0.17, zRear, Z_FEET)); // low stretcher
  }

  // backrest: three slats on a reclined plane behind the seat
  const tilt = Math.tan(BACK_TILT);
  const backSlats: [number, number][] = [[482, 525], [532, 568], [576, 608]];
  let topY = SEAT_TOP;
  let topZ = Z_BACK0;
  const bx = (px: number, z: number) => atZ(px, 560, z).x;
  for (const [pt, pb] of backSlats) {
    let z = Z_BACK0;
    for (let i = 0; i < 3; i++) {
      const yc = atZ(917, (pt + pb) / 2, z).y;
      z = Z_BACK0 - (yc - SEAT_TOP) * tilt;
    }
    const yt = atZ(917, pt, z).y;
    const yb = atZ(917, pb, z).y;
    const g = box(bx(677, z), bx(1150, z), yb, yt, z - 0.018, z + 0.018);
    // lean the slat with the back
    const c = new THREE.Vector3((bx(677, z) + bx(1150, z)) / 2, (yt + yb) / 2, z);
    g.translate(-c.x, -c.y, -c.z).rotateX(-BACK_TILT).translate(c.x, c.y, c.z);
    parts.push(g);
    if (yt > topY) { topY = yt; topZ = z; }
  }
  // two reclined back posts, from under the seat to the top slat, behind the slats
  for (const [pa, pb] of [[717, 739], [1090, 1112]]) {
    const zt = topZ - 0.04;
    const zb = Z_BACK0 - 0.04;
    const x0 = bx(pa, zt), x1 = bx(pb, zt);
    const len = Math.hypot(topY + 0.02 - (SEAT_TOP - 0.12), zt - zb);
    const g = new THREE.BoxGeometry(x1 - x0, len, 0.05);
    g.rotateX(-BACK_TILT);
    g.translate((x0 + x1) / 2, (topY + 0.02 + SEAT_TOP - 0.12) / 2, (zt + zb) / 2);
    parts.push(g);
  }
  const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  geo.computeBoundingBox();
  return geo;
}

export type SlatSurface = {
  x0: number; x1: number;
  y: number; z0: number; z1: number;
  normalY: number; normalZ: number;
  weight: number;
};

/** Exact top surfaces of the 3 seat slats & 3 backrest slats for cymatic droplet & mist emission. */
export function getBenchSurfaces(): SlatSurface[] {
  const out: SlatSurface[] = [];
  const zf = Z_SEAT_FRONT;
  const seatXL = atZ(640, 640, zf).x;
  const seatXR = atZ(1186, 640, zf).x;
  const slats: [number, number][] = [[0, 0.125], [0.148, 0.273], [0.296, SEAT_DEPTH]];
  for (const [a, b] of slats) {
    out.push({ x0: seatXL + 0.03, x1: seatXR - 0.03, y: SEAT_TOP + 0.004, z0: zf - b, z1: zf - a, normalY: 1, normalZ: 0.08, weight: 1.1 });
  }
  const tilt = Math.tan(BACK_TILT);
  const backSlats: [number, number][] = [[482, 525], [532, 568], [576, 608]];
  const bx = (px: number, z: number) => atZ(px, 560, z).x;
  for (const [pt, pb] of backSlats) {
    let z = Z_BACK0;
    for (let i = 0; i < 3; i++) {
      const yc = atZ(917, (pt + pb) / 2, z).y;
      z = Z_BACK0 - (yc - SEAT_TOP) * tilt;
    }
    const yt = atZ(917, pt, z).y;
    const xl = bx(677, z) + 0.03;
    const xr = bx(1150, z) - 0.03;
    // Top edge of each backrest slat + front upper face
    out.push({ x0: xl, x1: xr, y: yt + 0.004, z0: z - 0.018, z1: z + 0.02, normalY: 0.96, normalZ: 0.28, weight: 0.85 });
  }
  return out;
}

export type BenchUniforms = {
  uRefVP: { value: THREE.Matrix4 };
  uRect: { value: THREE.Vector4 };
  uBake: { value: number };
  uFrost: { value: number };
  uWet: { value: number };
  uMirror: { value: number };
  uTime: { value: number };
  uSub: { value: number };
};

/** MeshStandardMaterial with the photo projected on it from the reference camera. */
export function benchMaterial(tex: THREE.Texture, mirror = false, noise: THREE.Texture | null = null) {
  const [rx, ry, rw, rh] = CHAIR_RECT;
  const u: BenchUniforms = {
    uRefVP: { value: refVP },
    // rect in bottom-left uv space of the full image
    uRect: { value: new THREE.Vector4(rx / IMG_W, 1 - (ry + rh) / IMG_H, rw / IMG_W, rh / IMG_H) },
    uBake: { value: 0.78 },
    uFrost: { value: 0 },
    uWet: { value: 1 },
    uMirror: { value: mirror ? 1 : 0 },
    uTime: { value: 0 },
    uSub: { value: 0 },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uNoise: { value: noise },
  } as any;
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.34,
    metalness: 0.0,
    envMapIntensity: 0.16,
    transparent: mirror,
    depthWrite: !mirror,
    side: mirror ? THREE.DoubleSide : THREE.FrontSide,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uRefVP; uniform float uMirror; uniform float uSub;\nvarying vec4 vRefClip; varying vec3 vWPos;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Keep texture projection locked to rest pose; displace mesh vertices like a subwoofer cone
        vec4 restW = modelMatrix * vec4(position, 1.0);
        if (uMirror > 0.5) restW.y = -restW.y;
        vRefClip = uRefVP * restW;
        if (abs(uSub) > 0.0005) {
          float flex = smoothstep(0.05, 0.72, position.y);
          transformed.z += uSub * 0.016 * flex;
        }`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
        vWPos = wp4.xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec4 uRect; uniform float uBake; uniform float uFrost; uniform float uWet; uniform float uMirror; uniform float uTime; uniform vec3 uGain; uniform sampler2D uNoise;
        varying vec4 vRefClip; varying vec3 vWPos;
        vec3 photoCol;
        float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 ruv = vRefClip.xy / vRefClip.w * 0.5 + 0.5;
        vec2 suv = clamp((ruv - uRect.xy) / uRect.zw, vec2(0.002), vec2(0.998));
        vec4 texelColor = texture2D(map, suv);
        photoCol = texelColor.rgb;
        // physical frost: crystals grow over the wood from noise seeds (world space)
        float fm = 0.0; float glint = 0.0; vec3 tint = texelColor.rgb;
        if (uFrost > 0.001) {
        vec3 fN = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        vec2 fp = abs(fN.y) > 0.6 ? vWPos.xz : (abs(fN.z) > 0.6 ? vWPos.xy : vWPos.zy);
        float gr = uFrost;
        float seed = texture2D(uNoise, fp*3.5 + vec2(0.3, 0.9)).r*0.7 + texture2D(uNoise, fp*11.25).r*0.3;
        float up = clamp(0.35 + vWPos.y*0.9, 0.0, 1.0);                       // creeps up from the ground
        float T = 0.97 - 0.58*gr - (1.0 - up)*0.1;
        float grow = smoothstep(T - 0.07, T + 0.07, seed);
        vec4 c1 = texture2D(uNoise, fp*9.5), c2 = texture2D(uNoise, fp*26.0 + 0.4);
        float spike = (1.0 - smoothstep(0.0, 0.22, c1.b))*0.6 + (1.0 - smoothstep(0.0, 0.28, c2.b))*0.4;
        fm = clamp(grow*(0.6 + 0.55*spike), 0.0, 1.0) * step(0.001, gr);
        photoCol = mix(photoCol, vec3(0.5, 0.62, 0.76), fm*0.55);
        tint = mix(texelColor.rgb, vec3(0.55,0.62,0.72), fm*0.6);
        // sparkle: per-crystal glints that twinkle as the view changes, kicked by the lamps
        float gh = hh(floor(fp*420.0));
        float tw = pow(max(0.0, sin(gh*90.0 + dot(normalize(vWPos - cameraPosition), vec3(41.0,29.0,33.0)) + uTime*1.7)), 22.0) * step(0.4, gh);
        glint = tw * fm * 2.4 + spike*fm*0.1;
        }
        diffuseColor.rgb *= tint;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.88, 0.58, uWet);
        roughnessFactor = mix(roughnessFactor, 0.65, fm);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance = photoCol * uBake * uGain + vec3(0.7,0.85,1.0)*glint;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        if (uMirror > 0.5) {
          // wet-asphalt reflection: dim, fades with distance below the surface, rippled
          float below = max(0.0, -vWPos.y);
          float rip = nn(vec2(vWPos.x*9.0 + uTime*0.4, vWPos.y*40.0 - uTime*2.0));
          float streak = nn(vec2(vWPos.x*55.0, vWPos.y*3.0));
          float a = exp(-below*4.0) * 0.26 * uWet * (0.45 + 0.55*rip) * (0.6 + 0.4*streak);
          gl_FragColor = vec4(gl_FragColor.rgb*0.7, a);
        }`,
      );
  };
  m.customProgramCacheKey = () => (mirror ? "bench-m" : "bench");
  return { material: m, uniforms: u };
}
