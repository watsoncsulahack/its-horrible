// Procedural PBR texture maps generated once at boot (cached, mipmapped, anisotropic).
// Follows PBR rules: albedo maps use SRGBColorSpace; normal, roughness, AO, and alpha maps use NoColorSpace.
import * as THREE from "three";

export type PBRMaps = {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
};

function h2(x: number, y: number, seed: number) {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, period: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const m = (a: number) => ((a % period) + period) % period;
  const a = h2(m(xi), m(yi), seed);
  const b = h2(m(xi + 1), m(yi), seed);
  const c = h2(m(xi), m(yi + 1), seed);
  const d = h2(m(xi + 1), m(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(u: number, v: number, baseX: number, baseY: number, octaves: number, seed: number) {
  let amp = 0.5, sum = 0, norm = 0, fx = baseX, fy = baseY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(u * fx, v * fy, Math.max(fx, fy), seed + o * 47);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function heightToNormal(height: Float32Array, size: number, strength: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx, ny = -dy, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      data[i + 0] = Math.max(0, Math.min(255, (nx * inv * 0.5 + 0.5) * 255));
      data[i + 1] = Math.max(0, Math.min(255, (ny * inv * 0.5 + 0.5) * 255));
      data[i + 2] = Math.max(0, Math.min(255, (nz * inv * 0.5 + 0.5) * 255));
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTex(
  size: number,
  colorSpace: THREE.ColorSpace,
  fill: (x: number, y: number, u: number, v: number) => [number, number, number, number],
  repeat = 1,
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const [r, g, b, a] = fill(x, y, u, v);
      const i = (y * size + x) * 4;
      d[i + 0] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = Math.max(0, Math.min(255, a));
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}

/** Weathered dark park-bench timber PBR set (wood grain, knots, subtle lichen, damp pores). */
export function makeWoodPBR(size = 256): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const map = makeTex(size, THREE.SRGBColorSpace, (x, y, u, v) => {
    const warp = fbm(u, v, 4, 4, 4, 17) * 0.14;
    const rings = Math.sin((v * 22 + warp * 14) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = fbm(u, v, 4, 32, 3, 53);
    const rot = fbm(u, v, 6, 6, 4, 101);
    const knot = Math.max(0, 1 - Math.hypot((u - 0.35) * 3.2, (v - 0.6) * 7.0));
    const grain = rings * 0.45 + fibers * 0.4 + (1 - knot) * 0.15;
    const crack = Math.max(0, 1 - Math.abs(fibers - 0.5) * 28) * (rot > 0.52 ? 1 : 0);
    const lichen = Math.max(0, rot - 0.62) * 2.4;

    const idx = y * size + x;
    h[idx] = grain * 0.65 - crack * 0.75 + lichen * 0.15;
    rough[idx] = 0.58 + (1 - grain) * 0.25 + crack * 0.2;
    ao[idx] = 0.75 + grain * 0.25 - crack * 0.48;

    // Calibrated weathered timber albedo (avoid crushed pure black)
    let r = 68 + grain * 44 - crack * 35;
    let g = 55 + grain * 35 - crack * 29;
    let b = 44 + grain * 26 - crack * 22;
    // Subtle pale weathered flecks & moss tint
    r = r * (1 - lichen * 0.45) + 110 * lichen * 0.45;
    g = g * (1 - lichen * 0.45) + 114 * lichen * 0.45;
    b = b * (1 - lichen * 0.45) + 96 * lichen * 0.45;
    return [r, g, b, 255];
  });

  const normalMap = heightToNormal(h, size, 3.4);
  const roughnessMap = makeTex(size, THREE.NoColorSpace, (x, y) => {
    const v = rough[y * size + x] * 255;
    return [v, v, v, 255];
  });
  const aoMap = makeTex(size, THREE.NoColorSpace, (x, y) => {
    const v = Math.max(0.25, ao[y * size + x]) * 255;
    return [v, v, v, 255];
  });
  return { map, normalMap, roughnessMap, aoMap };
}

/** Cast-iron / weathered painted metal PBR set (bench frame, armrests, streetlamp poles). */
export function makeIronPBR(size = 256): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const map = makeTex(size, THREE.SRGBColorSpace, (x, y, u, v) => {
    const pit = fbm(u, v, 12, 12, 4, 211);
    const fine = fbm(u, v, 32, 32, 2, 307);
    const wear = Math.max(0, pit - 0.58) * 2.2;
    const idx = y * size + x;
    h[idx] = pit * 0.65 + fine * 0.35;
    rough[idx] = 0.42 + (1 - pit) * 0.25 - wear * 0.14;

    const base = 38 + pit * 22 + wear * 26;
    return [base, base + 2, base + 5, 255];
  });

  const normalMap = heightToNormal(h, size, 2.2);
  const roughnessMap = makeTex(size, THREE.NoColorSpace, (x, y) => {
    const v = rough[y * size + x] * 255;
    return [v, v, v, 255];
  });
  return { map, normalMap, roughnessMap };
}

/** Deep-fissured winter tree bark PBR set. */
export function makeBarkPBR(size = 256): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const map = makeTex(size, THREE.SRGBColorSpace, (x, y, u, v) => {
    const warp = fbm(u, v, 4, 4, 3, 401) * 0.08;
    const ridges = fbm((u + warp) % 1, v, 18, 4, 4, 433);
    const detail = fbm(u, v, 24, 16, 3, 479);
    const moss = Math.max(0, fbm(u, v, 6, 6, 3, 509) - 0.58) * 2.1;
    const groove = Math.pow(ridges, 1.35);
    const idx = y * size + x;
    h[idx] = groove * 0.78 + detail * 0.22;
    rough[idx] = 0.72 + (1 - groove) * 0.22;

    let r = 46 + groove * 48 + detail * 14;
    let g = 42 + groove * 43 + detail * 12;
    let b = 38 + groove * 36 + detail * 10;
    r = r * (1 - moss * 0.4) + 64 * moss * 0.4;
    g = g * (1 - moss * 0.4) + 74 * moss * 0.4;
    b = b * (1 - moss * 0.4) + 52 * moss * 0.4;
    return [r, g, b, 255];
  });

  const normalMap = heightToNormal(h, size, 4.5);
  const roughnessMap = makeTex(size, THREE.NoColorSpace, (x, y) => {
    const v = rough[y * size + x] * 255;
    return [v, v, v, 255];
  });
  return { map, normalMap, roughnessMap };
}

/** Crisp leaf-cluster texture for seasonal 3D tree foliage (alpha-tested, tile-GPU friendly!). */
export function makeFoliageTex(size = 256): { map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture } {
  const alpha = new Float32Array(size * size);
  const shade = new Float32Array(size * size);

  // Draw crisp overlapping botanical leaves onto offscreen canvas for smooth natural silhouettes
  const ac = document.createElement("canvas");
  ac.width = ac.height = size;
  const actx = ac.getContext("2d")!;
  actx.fillStyle = "#000000";
  actx.fillRect(0, 0, size, size);

  const cc = document.createElement("canvas");
  cc.width = cc.height = size;
  const cctx = cc.getContext("2d")!;
  cctx.fillStyle = "#5c6654";
  cctx.fillRect(0, 0, size, size);

  let s = 9187;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < 48; i++) {
    const cx = size * (0.18 + rand() * 0.64);
    const cy = size * (0.18 + rand() * 0.64);
    const dist = Math.hypot(cx - size / 2, cy - size / 2) / (size * 0.5);
    if (dist > 0.88) continue;
    const rx = size * (0.065 + rand() * 0.055);
    const ry = rx * (0.46 + rand() * 0.24);
    const ang = rand() * Math.PI * 2;
    const tone = Math.floor(155 + rand() * 90);

    for (const [ctx, col] of [
      [actx, "#ffffff"],
      [cctx, `rgb(${tone},${Math.min(255, tone + 12)},${Math.max(0, tone - 24)})`],
    ] as const) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.quadraticCurveTo(0, -ry, rx, 0);
      ctx.quadraticCurveTo(0, ry, -rx, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  void alpha;
  void shade;

  const alphaMap = new THREE.CanvasTexture(ac);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.minFilter = THREE.LinearMipmapLinearFilter;
  alphaMap.generateMipmaps = true;

  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  return { map, alphaMap };
}

/** Asphalt aggregate micro-normal map so street speculars have fine physical grain. */
export function makeAsphaltNormal(size = 256): THREE.DataTexture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      h[y * size + x] = fbm(u, v, 24, 24, 3, 701) * 0.6 + h2(x, y, 709) * 0.4;
    }
  }
  return heightToNormal(h, size, 2.8);
}
