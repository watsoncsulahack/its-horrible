// Photo-matched reference camera. The plate (wide.jpg / wide-bg.jpg, 1792x1008)
// was shot from ~1.2 m eye height with the horizon at y=447px and a ~40deg
// vertical FOV. With those three numbers the bench feet (y=787px) land at
// ~4.85 m, seat height ~0.49 m and width ~1.9 m: a real park bench, so the
// whole scene is reconstructed in metres.
import * as THREE from "three";

export const IMG_W = 1792;
export const IMG_H = 1008;
export const PLATE_EXT_V = 2.0; // wide-bg.jpg is 1792x2016 (2x tall foreground road extension)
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
export const Z_FEET = feet.z; // ~ -4.85
export const Z_SEAT_FRONT = Z_FEET + 0.03;
export const SEAT_DEPTH = 0.42;
export const SEAT_T = 0.045;
export const SEAT_TOP = atZ(917, 666, Z_SEAT_FRONT).y + 0.06; // front-bottom edge + thickness
export const BACK_TILT = 0.2; // rad, top leans away from camera
export const Z_BACK0 = Z_SEAT_FRONT - SEAT_DEPTH - 0.03;

// Everything above the ground is mapped onto a backdrop this far away; the
// lamps sit on it so their light cones stay locked to the photo's lamp heads.
export const PLATE_FAR = 26;
// (pulled 4 m in front of the backdrop so their glow/cones are not clipped by it)
export const LAMP1 = refCam.position.clone().addScaledVector(rayDir(470, 84), PLATE_FAR - 4);
export const LAMP2 = refCam.position.clone().addScaledVector(rayDir(1129, 317), PLATE_FAR - 4);
export const BENCH_CENTER = new THREE.Vector3(atZ(917, 700, Z_FEET).x, 0.5, Z_FEET - 0.2);
// The point the ref camera's optical axis crosses at bench depth
export const LOOK_TARGET = new THREE.Vector3(0, CAM_H + Math.tan(PITCH) * -Z_FEET, Z_FEET);

/** Sprite rect of chair.png inside the full image (top-left px). */
export const CHAIR_RECT = [620, 465, 584, 335];

// Extent of the reconstructed plate (ground + backdrop), in units of the photo:
// u across (0..1 = photo), v down. Beyond the photo the image is mirrored.
export const PLATE_M = 0.95; // extra width each side
export const PLATE_V0 = -2.0; // above the photo (sky, mirrored)
export const PLATE_V1 = 6.5; // below the photo (ground right in front of the camera, mirrored)

// What the viewport is allowed to see (NDC-of-the-photo units beyond the photo edge). The mesh above is larger so there is
// always real geometry behind these bounds; staying inside them keeps the view to the photo plus a modest mirrored apron.
export const LIM_M = 0.3;
export const LIM_V0 = -0.9;
export const LIM_V1 = 1.98;
