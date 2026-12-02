const STREAKS = 2800;
const SPLASHES = 72;
const WINDOW = 8;

const streakVert = /* glsl */ `
attribute vec3 aOrigin;
attribute float aSpeed;
attribute float aSeed;
attribute float aKind;
uniform float uTime;
uniform float uRain;
uniform float uFrost;
uniform vec2 uWind;
uniform vec3 uBurst;
varying float vAcross;
varying float vAlong;
varying float vClose;
varying float vShow;
varying float vWarm;
varying float vKind;
varying float vFrost;

void main() {
  float frost = step(0.5, uFrost);
  float spd = aSpeed * mix(1.0, 0.36, frost);
  float span = 14.0;
  float y = mod(aOrigin.y - uTime * spd + aSeed * 3.0, span) - span * 0.48;
  vec3 p = vec3(aOrigin.x, y, aOrigin.z);

  float gust = sin(uTime * 0.65 + aSeed * 14.0) * mix(0.08, 0.0, frost);
  p.x += gust;

  vec2 away = p.xy - uBurst.xy;
  float reach = length(away);
  float kick = uBurst.z * (1.0 - smoothstep(0.15, 3.4, reach));
  p.xy += away / max(reach, 0.001) * kick;

  float close = clamp((p.z + 7.55) / 5.7, 0.0, 1.0);
  float fine = step(0.5, aKind) * (1.0 - step(1.5, aKind));
  float bokeh = step(1.5, aKind);

  vec2 dir = normalize(uWind + vec2(sin(uTime * 1.1 + aSeed * 9.0) * 0.045, 0.0));
  vec2 side = vec2(-dir.y, dir.x);

  float len = mix(0.15, 0.46, close) * mix(0.82, 1.18, clamp(aSpeed / 7.2, 0.0, 1.0));
  len *= mix(1.0, 0.48, fine);
  len *= mix(1.0, 0.28, frost);
  float wid = mix(0.0038, 0.016, close);
  wid *= mix(1.0, 0.42, fine);
  len = mix(len, mix(0.045, 0.2, close), bokeh);
  wid = mix(wid, len * mix(0.72, 1.05, aSeed), bokeh);

  vec3 world = p + vec3(side, 0.0) * position.x * wid + vec3(dir, 0.0) * position.y * len;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);

  vec4 center = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec2 ndc = center.xy / max(center.w, 0.0001);
  vec2 dL = (ndc - vec2(-0.46, 0.26)) * vec2(1.15, 1.55);
  vec2 dR = (ndc - vec2(0.64, 0.2)) * vec2(1.1, 1.5);
  vec2 dC = (ndc - vec2(0.04, 0.06)) * vec2(1.35, 1.9);
  float heat = exp(-dot(dL, dL) * 4.2) + exp(-dot(dR, dR) * 3.6) + exp(-dot(dC, dC) * 6.5);

  vAcross = position.x * 2.0;
  vAlong = position.y * 2.0;
  vClose = close;
  vShow = 1.0 - smoothstep(uRain - 0.03, uRain + 0.04, aSeed);
  vWarm = clamp(heat, 0.0, 1.0) * (1.0 - frost);
  vKind = aKind;
  vFrost = frost;
}
`;

const streakFrag = /* glsl */ `
varying float vAcross;
varying float vAlong;
varying float vClose;
varying float vShow;
varying float vWarm;
varying float vKind;
varying float vFrost;

void main() {
  if (vShow < 0.02) discard;
  float bokeh = step(1.5, vKind);
  float fine = step(0.5, vKind) * (1.0 - bokeh);
  float across = abs(vAcross);
  float softness = mix(7.2, 1.85, vClose);
  softness = mix(softness, 1.15, bokeh);
  float body = exp(-across * across * softness);
  float head = smoothstep(-0.95, 0.25, vAlong);
  float tip = 1.0 - smoothstep(0.42, 1.0, vAlong);
  float tail = smoothstep(-1.0, -0.2, vAlong);
  float knot = exp(-pow(vAlong - 0.38, 2.0) * 9.0) * exp(-across * across * (softness + 6.0));
  float spec = exp(-pow(vAcross - 0.22, 2.0) * 28.0) * head * tip;
  float streakA = body * head * tip * tail + knot * 0.9;
  float r = length(vec2(vAcross * mix(1.0, 0.82, vClose), vAlong));
  float disk = exp(-r * r * 1.45) * (1.0 - smoothstep(0.62, 1.2, r));
  float alpha = mix(streakA, disk, bokeh);
  alpha *= mix(1.0, 0.62, fine);

  vec3 cool = mix(vec3(0.7, 0.76, 0.82), vec3(0.9, 0.93, 0.96), vClose);
  vec3 sodium = vec3(1.0, 0.84, 0.46);
  vec3 col = mix(cool, vec3(0.9, 0.93, 0.96), vFrost);
  col = mix(col, sodium, vWarm * 0.82 * (1.0 - vFrost));
  col += vec3(1.0) * spec * (1.0 - bokeh) * mix(0.25, 0.7, vWarm);
  col = mix(col, mix(vec3(0.86, 0.9, 0.93), sodium, vWarm * 0.55), bokeh);

  float depthA = mix(0.2, 0.5, vClose);
  depthA = mix(depthA, mix(0.16, 0.32, vClose), bokeh);
  depthA = mix(depthA, depthA * 0.75, fine);
  float a = alpha * depthA * vShow * mix(1.0, 1.35, vWarm * (1.0 - bokeh));
  if (a < 0.012) discard;
  gl_FragColor = vec4(col, a);
}
`;

const splashVert = /* glsl */ `
attribute vec3 aPos;
attribute float aBirth;
attribute float aLife;
attribute float aMax;
attribute float aSquash;
uniform float uTime;
varying float vRad;
varying float vFade;
varying float vWarm;

void main() {
  float age = uTime - aBirth;
  float u = clamp(age / max(aLife, 0.001), 0.0, 1.0);
  float rad = mix(0.015, aMax, 1.0 - pow(1.0 - u, 1.7));
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  mv.xy += position.xy * vec2(rad, rad * clamp(aSquash, 0.12, 1.0));
  gl_Position = projectionMatrix * mv;
  if (age < 0.0 || age > aLife) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vRad = length(position.xy * 2.0);
  vFade = pow(1.0 - u, 0.72);
  vec2 ndc = gl_Position.xy / max(gl_Position.w, 0.0001);
  vec2 dL = (ndc - vec2(-0.46, -0.15)) * vec2(1.0, 1.3);
  vec2 dR = (ndc - vec2(0.55, -0.2)) * vec2(1.0, 1.3);
  vWarm = clamp(exp(-dot(dL, dL) * 2.4) + exp(-dot(dR, dR) * 2.0), 0.0, 1.0);
}
`;

const splashFrag = /* glsl */ `
varying float vRad;
varying float vFade;
varying float vWarm;

void main() {
  float ring = exp(-pow((vRad - 0.74) * 8.0, 2.0));
  float lip = exp(-pow(vRad * 1.8, 2.0)) * 0.22;
  float alpha = (ring + lip) * vFade * 0.5;
  if (alpha < 0.02) discard;
  vec3 col = mix(vec3(0.8, 0.84, 0.88), vec3(1.0, 0.86, 0.52), vWarm * 0.7);
  gl_FragColor = vec4(col, alpha);
}
`;
