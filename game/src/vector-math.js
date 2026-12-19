// Small vector, matrix and random helpers. World axes: +x east, +y up, -z north.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent easing factor: how far to move toward a goal in dt at this rate. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const along = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flatDistance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const normalize = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Turn v around a unit axis by an angle (right-handed). */
export function rotateAbout(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = dot(axis, v) * (1 - c);
  const x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
}

export const headingVector = (degrees) => {
  const r = (degrees * Math.PI) / 180;
  return [Math.sin(r), 0, -Math.cos(r)];
};
export const headingOf = (f) => ((Math.atan2(f[0], -f[2]) * 180) / Math.PI + 360) % 360;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- 4x4 matrices, column-major as WebGL reads them ----

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const n = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * n, -1, 0, 0, 2 * far * near * n, 0];
}

/** A view matrix from a camera's position, forward and up. */
export function viewMatrix(pos, fwd, up) {
  const r = normalize(cross(fwd, up));
  const u = cross(r, fwd);
  return [r[0], u[0], -fwd[0], 0, r[1], u[1], -fwd[1], 0, r[2], u[2], -fwd[2], 0, -dot(r, pos), -dot(u, pos), dot(fwd, pos), 1];
}

/** A model matrix for a thing whose nose is -z, right wing +x and roof +y. */
export function modelMatrix(pos, fwd, up, size = 1) {
  const r = normalize(cross(fwd, up));
  const u = cross(r, fwd);
  const s = size;
  return [r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -fwd[0] * s, -fwd[1] * s, -fwd[2] * s, 0, pos[0], pos[1], pos[2], 1];
}

export function multiply(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Place a point in a model's own axes (right, up, back) into the world. */
export function fromLocal(pos, fwd, up, p) {
  const r = normalize(cross(fwd, up));
  return [
    pos[0] + r[0] * p[0] + up[0] * p[1] - fwd[0] * p[2],
    pos[1] + r[1] * p[0] + up[1] * p[1] - fwd[1] * p[2],
    pos[2] + r[2] * p[0] + up[2] * p[1] - fwd[2] * p[2],
  ];
}

/** Distance from a point to the segment a-b: what a bullet or a wingtip sweeps in one step. */
export function distanceToSegment(p, a, b) {
  const d = sub(b, a);
  const t = clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1);
  return distance(p, along(a, d, t));
}

/** A seeded random source: the same seed always deals the same sortie. */
export function createRandom(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a, b) => a + next() * (b - a), pick: (list) => list[Math.floor(next() * list.length)] };
}
