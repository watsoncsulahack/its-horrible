// Camera frustum bounds check against the 3D scene framing.
// Keeps the camera cleanly above the ground, facing into the street corridor,
// and cropped above the bottom reflection area (LIM_V1).
import * as THREE from "three";
import { refCam, refVP, PLATE_FAR, LIM_M, LIM_V0, LIM_V1 } from "./geo";

const NDC_X = 1 + 2 * LIM_M;
const NDC_Y_TOP = 1 - 2 * LIM_V0;
const NDC_Y_BOT = 1 - 2 * LIM_V1;
const MARGIN = 0.03;

const O = new THREE.Vector3();
const D = new THREE.Vector3();
const P = new THREE.Vector3();
const Q = new THREE.Vector4();
const ocv = new THREE.Vector3();
const PTS: [number, number][] = [
  [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1],
];

function contentPoint(o: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3): boolean {
  if (d.y < -1e-5) {
    const t = -o.y / d.y;
    out.copy(o).addScaledVector(d, t);
    if (out.distanceTo(refCam.position) <= PLATE_FAR) return true;
  }
  ocv.copy(o).sub(refCam.position);
  const b = ocv.dot(d);
  const c = ocv.lengthSq() - PLATE_FAR * PLATE_FAR;
  const disc = b * b - c;
  if (disc < 0) return false;
  const t = -b + Math.sqrt(disc);
  if (t <= 0) return false;
  out.copy(o).addScaledVector(d, t);
  return true;
}

function inFraming(p: THREE.Vector3): boolean {
  Q.set(p.x, p.y, p.z, 1).applyMatrix4(refVP);
  if (Q.w <= 1e-4) return false;
  const x = Q.x / Q.w;
  const y = Q.y / Q.w;
  // Crop out the bottom ground area below the street reflection cutoff (y < NDC_Y_BOT)
  return Math.abs(x) <= NDC_X - MARGIN && y <= NDC_Y_TOP - MARGIN && y >= NDC_Y_BOT + MARGIN;
}

/** True when every corner/edge ray of this camera stays inside clean 3D street framing. */
export function viewIsClean(cam: THREE.PerspectiveCamera): boolean {
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  O.setFromMatrixPosition(cam.matrixWorld);
  if (O.y < 0.35 || O.z > 2.8) return false;
  for (const [x, y] of PTS) {
    D.set(x, y, 0.5).unproject(cam).sub(O).normalize();
    if (!contentPoint(O, D, P) || !inFraming(P)) return false;
  }
  return true;
}

/** Debug: which boundary ray leaves the framing, and why. */
export function viewWhy(cam: THREE.PerspectiveCamera): string[] {
  cam.updateMatrixWorld(true);
  O.setFromMatrixPosition(cam.matrixWorld);
  const out: string[] = [];
  for (const [x, y] of PTS) {
    D.set(x, y, 0.5).unproject(cam).sub(O).normalize();
    if (!contentPoint(O, D, P)) { out.push(`${x},${y}: no hit`); continue; }
    Q.set(P.x, P.y, P.z, 1).applyMatrix4(refVP);
    const nx = Q.x / Q.w;
    const ny = Q.y / Q.w;
    if (!inFraming(P)) {
      out.push(`${x},${y}: ndc ${nx.toFixed(2)},${ny.toFixed(2)} w${Q.w.toFixed(2)} p ${P.x.toFixed(1)},${P.y.toFixed(1)},${P.z.toFixed(1)}`);
    }
  }
  return out;
}
