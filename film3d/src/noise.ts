// Tileable noise baked once at boot (CPU, ~40 ms): replaces per-pixel procedural
// fbm/voronoi in the frost and fog shaders with a couple of texture taps.
//  R: fbm (base 4 cells/tile)   G: fbm (different seed, base 6)
//  B: voronoi crack  = (F2-F1)*2  (10 cells/tile)   A: voronoi cell id
import * as THREE from "three";

function h2(x: number, y: number, s: number) {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, period: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const m = (a: number) => ((a % period) + period) % period;
  const a = h2(m(xi), m(yi), seed), b = h2(m(xi + 1), m(yi), seed);
  const c = h2(m(xi), m(yi + 1), seed), d = h2(m(xi + 1), m(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function fbm(u: number, v: number, base: number, seed: number) {
  let a = 0.5, s = 0, f = base, norm = 0;
  for (let o = 0; o < 5; o++) { s += a * vnoise(u * f, v * f, f, seed + o * 31); norm += a; a *= 0.5; f *= 2; }
  return s / norm;
}

export function makeNoiseTexture(): THREE.DataTexture {
  const N = 256, C = 10;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const i = (y * N + x) * 4;
      const r = fbm(u, v, 4, 11), g = fbm(u, v, 6, 97);
      // voronoi (wrapped)
      const px = u * C, py = v * C, nx = Math.floor(px), ny = Math.floor(py);
      let d1 = 9, d2 = 9, id = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const cx = nx + k, cy = ny + j;
        const wx = ((cx % C) + C) % C, wy = ((cy % C) + C) % C;
        const fx = cx + h2(wx, wy, 5), fy = cy + h2(wx, wy, 6);
        const d = Math.hypot(fx - px, fy - py);
        if (d < d1) { d2 = d1; d1 = d; id = h2(wx, wy, 7); } else if (d < d2) d2 = d;
      }
      // spread fbm contrast like the old shader (values hug 0.5)
      data[i] = Math.max(0, Math.min(255, (r - 0.5) * 1.5 * 255 + 128));
      data[i + 1] = Math.max(0, Math.min(255, (g - 0.5) * 1.5 * 255 + 128));
      data[i + 2] = Math.max(0, Math.min(255, (d2 - d1) * 2 * 255));
      data[i + 3] = id * 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
