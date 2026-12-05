// Photo-matched reference camera. The plate (wide.jpg / wide-bg.jpg, 1792x1008)
// was shot from ~1.2 m eye height with the horizon at y=447px and a ~40deg
// vertical FOV. With those three numbers the bench feet (y=787px) land at
// ~4.85 m, seat height ~0.49 m and width ~1.9 m: a real park bench, so the
// whole scene is reconstructed in metres.
import * as THREE from "three";

export const IMG_W = 1792;
export const IMG_H = 1008;
export const FOV_V = 40;
export const CAM_H = 1.2;
export const HORIZON_PX = 447;
export const F_PX = IMG_H / 2 / Math.tan(THREE.MathUtils.degToRad(FOV_V / 2));
export const PITCH = -Math.atan((IMG_H / 2 - HORIZON_PX) / F_PX);
export const PHOTO_HFOV = 2 * Math.atan(IMG_W / 2 / F_PX); // radians
export const PHOTO_VFOV = THREE.MathUtils.degToRad(FOV_V);

export const refCam = new THREE.PerspectiveCamera(FOV_V, IMG_W / IMG_H, 0.05, 600);
refCam.position.set(0, CAM_H, 0);
refCam.rotation.set(PITCH, 0, 0);
refCam.updateProjectionMatrix();
refCam.updateMatrixWorld(true);
export const refVP = new THREE.Matrix4().multiplyMatrices(
  refCam.projectionMatrix,
  refCam.matrixWorldInverse,
);

const _v = new THREE.Vector3();
export function rayDir(px: number, py: number) {
  _v.set((px / IMG_W) * 2 - 1, -((py / IMG_H) * 2 - 1), 0.5).unproject(refCam);
  return _v.clone().sub(refCam.position).normalize();
}
/** Point on the plane z = const seen at image pixel (px,py). */
export function atZ(px: number, py: number, z: number) {
  const d = rayDir(px, py);
  const t = (z - refCam.position.z) / d.z;
  return refCam.position.clone().addScaledVector(d, t);
}
/** Ground (y=0) point under image pixel, or null above the horizon. */
export function onGround(px: number, py: number) {
  const d = rayDir(px, py);
  if (d.y > -1e-4) return null;
  return refCam.position.clone().addScaledVector(d, -CAM_H / d.y);
}

// ---- Bench layout, measured from the photo (full-res pixels) ----
const feet = onGround(917, 787)!;
export const Z_FEET = feet.z; // ~ -4.89
export const Z_SEAT_FRONT = Z_FEET + 0.03;
export const SEAT_DEPTH = 0.42;
export const SEAT_T = 0.045;
export const SEAT_TOP = atZ(917, 666, Z_SEAT_FRONT).y + 0.06; // front-bottom edge + thickness
export const BACK_TILT = 0.2; // rad, top leans away from camera
export const Z_BACK0 = Z_SEAT_FRONT - SEAT_DEPTH - 0.03;

// Street & 3D environment layout (metres) matched to wide.jpg perspective.
export const ROAD_HALF_W = 8.0;
export const LANE_INNER_X = 1.9;
export const LANE_DASH_X = 4.2;
export const CURB_W = 0.3;
export const CURB_H = 0.16;

export type LampSpec = {
  base: THREE.Vector3;
  head: THREE.Vector3;
  side: -1 | 1;
  primary: boolean;
};

// Receding rows of gooseneck streetlamps along both curbs.
const LAMP_Z_LEFT = [-21.5, -47.5, -73.5, -99.5, -125.5, -151.5, -177.5];
const LAMP_Z_RIGHT = [-40.0, -66.0, -92.0, -118.0, -144.0, -170.0];
export const LAMPS: LampSpec[] = [
  ...LAMP_Z_LEFT.map((z, i) => ({
    base: new THREE.Vector3(-ROAD_HALF_W - 0.12, 0, z),
    head: new THREE.Vector3(-ROAD_HALF_W + 1.38, 6.75, z),
    side: -1 as const,
    primary: i < 2,
  })),
  ...LAMP_Z_RIGHT.map((z, i) => ({
    base: new THREE.Vector3(ROAD_HALF_W + 0.12, 0, z),
    head: new THREE.Vector3(ROAD_HALF_W - 1.32, 6.55, z),
    side: 1 as const,
    primary: i === 0,
  })),
];

export const LAMP1 = LAMPS[0].head.clone();
export const LAMP2 = LAMPS[LAMP_Z_LEFT.length].head.clone();
export const BENCH_CENTER = new THREE.Vector3(atZ(917, 700, Z_FEET).x, 0.5, Z_FEET - 0.2);
// The point the ref camera's optical axis crosses at bench depth
export const LOOK_TARGET = new THREE.Vector3(0, CAM_H + Math.tan(PITCH) * -Z_FEET, Z_FEET);

/** Sprite rect of chair.png inside the full image (top-left px). */
export const CHAIR_RECT = [620, 465, 584, 335];

// Viewport framing bounds in reference-photo NDC units:
// Tightened bottom bound (LIM_V1 = 0.96) crops out the lower reflection area
// beneath the bench/street when pitching the camera all the way down.
export const PLATE_FAR = 48;
export const LIM_M = 0.65;
export const LIM_V0 = -0.85;
export const LIM_V1 = 2.05;
