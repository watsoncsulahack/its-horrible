// True PBR 3D Park Bench:
// Separate weathered timber slats (wood PBR map + normalMap + roughnessMap + aoMap)
// and cast-iron frame with curved armrests & bolts (metallic PBR), reacting physically
// to time-of-day lights, wet rain sheen, and seasonal frost/ice crystals.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  atZ, Z_FEET, Z_SEAT_FRONT, SEAT_DEPTH, SEAT_T, SEAT_TOP, BACK_TILT, Z_BACK0,
} from "./geo";
import type { makeIronPBR, makeWoodPBR } from "./pbr";

function plankBox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, uvScale = 0.85) {
  const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
  const g = new THREE.BoxGeometry(w, h, d);
  // Scale UVs in world metres so wood grain runs lengthwise along the plank without stretching
  const uv = g.attributes.uv;
  const norm = g.attributes.normal;
  const pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i)), ny = Math.abs(norm.getY(i));
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (ny > 0.5) uv.setXY(i, (px + w * 0.5) * uvScale, (pz + d * 0.5) * uvScale * 2.2);
    else if (nx > 0.5) uv.setXY(i, (pz + d * 0.5) * uvScale, (py + h * 0.5) * uvScale);
    else uv.setXY(i, (px + w * 0.5) * uvScale, (py + h * 0.5) * uvScale * 2.5);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  g.setAttribute("uv1", g.attributes.uv.clone());
  return g;
}

export function buildBenchParts(): { woodGeo: THREE.BufferGeometry; ironGeo: THREE.BufferGeometry } {
  const woodParts: THREE.BufferGeometry[] = [];
  const ironParts: THREE.BufferGeometry[] = [];

  const zf = Z_SEAT_FRONT;
  const seatXL = atZ(640, 640, zf).x;
  const seatXR = atZ(1186, 640, zf).x;
  const seatW = seatXR - seatXL;

  // 3 seat slats (front to back)
  const slats: [number, number][] = [[0, 0.125], [0.148, 0.273], [0.296, SEAT_DEPTH]];
  for (const [a, b] of slats) {
    woodParts.push(plankBox(seatXL, seatXR, SEAT_TOP - SEAT_T, SEAT_TOP, zf - b, zf - a));
  }

  // Cast-iron leg frames + stretchers + curved armrests
  const legX = [[700, 745], [1090, 1135]].map(([a, b]) => [
    atZ(a, 760, Z_FEET).x,
    atZ(b, 760, Z_FEET).x,
  ]);
  const zRear = zf - SEAT_DEPTH + 0.05;

  for (const [x0, x1] of legX) {
    const cx = (x0 + x1) * 0.5;
    // Front & rear legs with small foot pads
    ironParts.push(plankBox(x0, x1, 0.015, SEAT_TOP - SEAT_T, Z_FEET - 0.032, Z_FEET + 0.032, 1.5));
    ironParts.push(plankBox(x0 - 0.015, x1 + 0.015, 0, 0.025, Z_FEET - 0.045, Z_FEET + 0.045, 1.5));
    ironParts.push(plankBox(x0, x1, 0.015, SEAT_TOP - SEAT_T, zRear - 0.032, zRear + 0.032, 1.5));
    ironParts.push(plankBox(x0 - 0.015, x1 + 0.015, 0, 0.025, zRear - 0.045, zRear + 0.045, 1.5));
    // Under-seat rail & lower stretcher
    ironParts.push(plankBox(x0, x1, SEAT_TOP - SEAT_T - 0.065, SEAT_TOP - SEAT_T, zf - SEAT_DEPTH, zf, 1.5));
    ironParts.push(plankBox(x0 + 0.01, x1 - 0.01, 0.12, 0.165, zRear, Z_FEET, 1.5));

    // Curved cast-iron armrest at outer edge of leg frame
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, SEAT_TOP - 0.02, zf - 0.03),
      new THREE.Vector3(cx, SEAT_TOP + 0.21, zf - 0.05),
      new THREE.Vector3(cx, SEAT_TOP + 0.23, zf - SEAT_DEPTH * 0.55),
      new THREE.Vector3(cx, SEAT_TOP + 0.20, Z_BACK0 - 0.03),
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 14, 0.022, 8, false);
    armGeo.setAttribute("uv1", armGeo.attributes.uv.clone());
    ironParts.push(armGeo);

    // Carriage bolts on seat slats
    for (const [a, b] of slats) {
      const bz = zf - (a + b) * 0.5;
      const bolt = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8);
      bolt.translate(cx, SEAT_TOP + 0.003, bz);
      bolt.setAttribute("uv1", bolt.attributes.uv.clone());
      ironParts.push(bolt);
    }
  }

  // Central cross-brace under seat
  ironParts.push(plankBox(seatXL + seatW * 0.16, seatXR - seatW * 0.16, SEAT_TOP - SEAT_T - 0.045, SEAT_TOP - SEAT_T - 0.015, zf - SEAT_DEPTH * 0.52, zf - SEAT_DEPTH * 0.44, 1.4));

  // Backrest: 3 reclined wooden slats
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
    const xl = bx(677, z), xr = bx(1150, z);
    const g = plankBox(xl, xr, yb, yt, z - 0.018, z + 0.018);
    const c = new THREE.Vector3((xl + xr) / 2, (yt + yb) / 2, z);
    g.translate(-c.x, -c.y, -c.z).rotateX(-BACK_TILT).translate(c.x, c.y, c.z);
    woodParts.push(g);
    if (yt > topY) { topY = yt; topZ = z; }

    // Bolts on backrest slats
    for (const [pa, pb2] of [[717, 739], [1090, 1112]]) {
      const bxPos = bx((pa + pb2) * 0.5, z);
      const bolt = new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8);
      bolt.rotateX(Math.PI / 2 - BACK_TILT);
      bolt.translate(bxPos, (yt + yb) * 0.5, z + 0.018);
      bolt.setAttribute("uv1", bolt.attributes.uv.clone());
      ironParts.push(bolt);
    }
  }

  // Reclined iron back posts
  for (const [pa, pb] of [[717, 739], [1090, 1112]]) {
    const zt = topZ - 0.038;
    const zb = Z_BACK0 - 0.038;
    const x0 = bx(pa, zt), x1 = bx(pb, zt);
    const len = Math.hypot(topY + 0.02 - (SEAT_TOP - 0.12), zt - zb);
    const g = new THREE.BoxGeometry(x1 - x0, len, 0.045);
    g.rotateX(-BACK_TILT);
    g.translate((x0 + x1) / 2, (topY + 0.02 + SEAT_TOP - 0.12) / 2, (zt + zb) / 2);
    g.setAttribute("uv1", g.attributes.uv.clone());
    ironParts.push(g);
  }

  const woodGeo = mergeGeometries(woodParts.map((p) => p.toNonIndexed()))!;
  woodGeo.computeBoundingBox();
  const ironGeo = mergeGeometries(ironParts.map((p) => p.toNonIndexed()))!;
  ironGeo.computeBoundingBox();
  return { woodGeo, ironGeo };
}

export type BenchUniforms = {
  uFrost: { value: number };
  uWet: { value: number };
  uMirror: { value: number };
  uTime: { value: number };
  uNoise: { value: THREE.Texture | null };
};

export function createBenchMaterial(
  maps: ReturnType<typeof makeWoodPBR> | ReturnType<typeof makeIronPBR>,
  opts: { isMetal: boolean; mirror?: boolean; noise: THREE.Texture },
) {
  const mirror = Boolean(opts.mirror);
  const u: BenchUniforms = {
    uFrost: { value: 0 },
    uWet: { value: 1 },
    uMirror: { value: mirror ? 1 : 0 },
    uTime: { value: 0 },
    uNoise: { value: opts.noise },
  };

  const m = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(opts.isMetal ? 0.45 : 1.05, opts.isMetal ? 0.45 : 1.05),
    roughnessMap: maps.roughnessMap,
    aoMap: "aoMap" in maps ? maps.aoMap : null,
    aoMapIntensity: 0.85,
    roughness: 1.0, // modulated by roughnessMap + wetness/frost in shader
    metalness: opts.isMetal ? 0.82 : 0.0,
    envMapIntensity: opts.isMetal ? 1.15 : 0.95,
    transparent: mirror,
    depthWrite: !mirror,
    side: mirror ? THREE.DoubleSide : THREE.FrontSide,
  });

  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
        vWPos = wp4.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);`,
      );

    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uFrost, uWet, uMirror, uTime;
        uniform sampler2D uNoise;
        varying vec3 vWPos; varying vec3 vWNorm;
        float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // Damp surfaces darken physically in PBR (water fills air gaps, lowering diffuse scatter)
        float dampDark = mix(1.0, ${opts.isMetal ? "0.9" : "0.68"}, clamp(uWet, 0.0, 1.0));
        diffuseColor.rgb *= dampDark;
        float fm = 0.0;
        float glint = 0.0;
        if (uFrost > 0.004) {
          vec2 fp = abs(vWNorm.y) > 0.55 ? vWPos.xz : (abs(vWNorm.z) > 0.55 ? vWPos.xy : vWPos.zy);
          float seed = texture2D(uNoise, fp * 3.2 + vec2(0.3, 0.9)).r * 0.65 + texture2D(uNoise, fp * 10.5).r * 0.35;
          float upBias = smoothstep(-0.2, 0.85, vWNorm.y) * 0.25;
          float T = 0.94 - 0.62 * uFrost - upBias * uFrost;
          float grow = smoothstep(T - 0.08, T + 0.08, seed);
          vec4 c1 = texture2D(uNoise, fp * 9.0);
          vec4 c2 = texture2D(uNoise, fp * 24.0 + 0.4);
          float spike = (1.0 - smoothstep(0.0, 0.22, c1.b)) * 0.6 + (1.0 - smoothstep(0.0, 0.28, c2.b)) * 0.4;
          fm = clamp(grow * (0.6 + 0.55 * spike), 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.78, 0.9), fm * 0.78);
          float gh = hh(floor(fp * 380.0));
          float tw = pow(max(0.0, sin(gh * 90.0 + dot(normalize(vWPos - cameraPosition), vec3(41.0,29.0,33.0)) + uTime * 1.7)), 22.0) * step(0.45, gh);
          glint = tw * fm * 1.6 + spike * fm * 0.08;
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        // Wet rain lowers microsurface roughness (GGX tightens specular highlights)
        roughnessFactor = mix(roughnessFactor, ${opts.isMetal ? "0.14" : "0.18"}, clamp(uWet, 0.0, 1.0) * 0.82);
        roughnessFactor = mix(roughnessFactor, 0.38, fm);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.7, 0.85, 1.0) * glint;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        if (uMirror > 0.5) {
          if (vWPos.y < -0.22) discard;
          float below = max(0.0, -vWPos.y);
          vec3 vd = normalize(vWPos - cameraPosition);
          float steepFade = smoothstep(-0.3, -0.1, vd.y);
          float rip = nn(vec2(vWPos.x * 9.0 + uTime * 0.4, vWPos.y * 40.0 - uTime * 2.0));
          float a = exp(-below * 9.0) * 0.14 * uWet * steepFade * (0.45 + 0.55 * rip);
          gl_FragColor = vec4(gl_FragColor.rgb * 0.55, a);
        }`,
      );
  };

  m.customProgramCacheKey = () => `${opts.isMetal ? "iron" : "wood"}-${mirror ? "m" : "s"}`;
  return { material: m, uniforms: u };
}
