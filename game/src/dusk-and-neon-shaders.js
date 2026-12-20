// The look of Port Vesper in shader code: three flat bands of light, lit windows, streaked cloud over a
// low sun, neon that blooms and water that mirrors it. The frame's alpha channel carries the glow.

import { DISTRICTS } from './city-of-port-vesper.js';

const HEAD = `#version 300 es
precision highp float;
`;

const glslColour = (hex) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(',')})`;
/** On the mission board every district glows in its own colour, the one its pins wear. */
const CHART = `
uniform float uChart;
const vec2 PLACES[${DISTRICTS.length}] = vec2[](${DISTRICTS.map((d) => `vec2(${d.x}.0,${d.z}.0)`).join(',')});
const vec3 HUES[${DISTRICTS.length}] = vec3[](${DISTRICTS.map((d) => glslColour(d.colour)).join(',')});
vec3 charted(vec3 c, vec2 p) {
  vec3 hue = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < ${DISTRICTS.length}; i++) {
    float w = exp(-dot(p - PLACES[i], p - PLACES[i]) / 260000.0) + 1e-6;
    hue += HUES[i] * w;
    sum += w;
  }
  hue /= sum;
  float light = dot(c, vec3(0.35, 0.45, 0.2));
  return mix(c * 1.35, hue * (light * 1.75 + 0.07), 0.55);
}`;

/** Shared by everything: one sky and one fog, so near and far always agree. */
const AIR = `
uniform vec3 uEye;
uniform vec3 uSun;
uniform float uNight;
uniform float uTime;
uniform float uHaze;
uniform vec4 uVeil;
uniform float uFlash;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 horizonColour(vec3 d) {
  float toSun = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.0);
  vec3 away = mix(vec3(0.36, 0.20, 0.44), vec3(0.11, 0.09, 0.25), uNight);
  vec3 near = mix(vec3(1.0, 0.50, 0.24), vec3(0.52, 0.18, 0.40), uNight);
  // Fog and storm draw one veil over the whole horizon; lightning lights it from inside.
  return mix(mix(away, near, pow(toSun, 2.2)), uVeil.rgb, uVeil.a) + uFlash * vec3(0.10, 0.15, 0.26);
}
vec3 addFog(vec3 c, vec3 p, float most) {
  vec3 d = p - uEye;
  float far = length(d);
  float f = 1.0 - exp(-pow(far * uHaze / 3600.0, 1.35));
  f *= mix(1.0, 0.55, smoothstep(0.0, 400.0, p.y));
  return mix(c, horizonColour(d), min(f, most));
}`;

export const SOLID_VERTEX = `${HEAD}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColour;
layout(location=3) in vec4 aExtra;
layout(location=4) in float aMaterial;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uInk;
uniform vec4 uRim;
uniform vec2 uPixel;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColour;
out vec4 vExtra;
flat out int vMaterial;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vColour = aColour;
  vExtra = aExtra;
  vMaterial = int(aMaterial + 0.5);
  gl_Position = uViewProj * world;
  if (uInk > 0.0) {
    vec4 out4 = uViewProj * vec4(mat3(uModel) * aExtra.xyz, 0.0);
    vec2 push = out4.xy / max(length(out4.xy / uPixel), 1e-6);
    gl_Position.xy += push * uInk * gl_Position.w;
    // The coloured rim sits just behind the black line, so it only ever shows outside it.
    gl_Position.z += uRim.a * 0.0003 * gl_Position.w;
  }
}`;

export const SOLID_FRAGMENT = `${HEAD}
${AIR}
${CHART}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColour;
in vec4 vExtra;
flat in int vMaterial;
uniform float uInk;
uniform vec4 uRim;
uniform float uLift;
uniform float uHide;
uniform vec4 uTint;
uniform vec3 uKey;
uniform sampler2D uSigns;
out vec4 frag;

vec3 bands(vec3 c, vec3 n) {
  float l = dot(n, uKey);
  vec3 lit = mix(vec3(1.22, 1.10, 1.0), vec3(0.92, 0.94, 1.18), uNight);
  vec3 mid = mix(vec3(0.80, 0.72, 0.86), vec3(0.56, 0.58, 0.86), uNight);
  vec3 low = mix(vec3(0.47, 0.40, 0.62), vec3(0.32, 0.32, 0.58), uNight);
  vec3 shade = l > 0.62 ? lit : l > 0.10 ? mid : low;
  vec3 view = normalize(uEye - vWorld);
  float rim = step(0.80, 1.0 - max(dot(n, view), 0.0)) * step(0.30, dot(n, uSun));
  shade += uFlash * vec3(0.34, 0.5, 0.66) * step(0.0, n.y + 0.3);
  return c * shade + rim * (1.0 - uVeil.a) * mix(vec3(0.42, 0.20, 0.08), vec3(0.18, 0.08, 0.24), uNight);
}

vec4 windowWall(vec3 n) {
  float wide = vExtra.z, high = floor(vExtra.w), seed = fract(vExtra.w);
  vec2 cell = seed < 0.28 ? vec2(9.5, 5.5) : seed < 0.6 ? vec2(5.0, 5.8) : vec2(3.9, 7.4);
  vec2 at = vExtra.xy / cell;
  vec2 id = floor(at), f = fract(at);
  vec2 fuzz = fwidth(at);
  float blur = clamp(max(fuzz.x, fuzz.y) * 1.5 - 0.35, 0.0, 1.0);
  float pane = step(0.16, f.x) * step(f.x, 0.84) * step(0.24, f.y) * step(f.y, 0.80);
  float dice = hash(id + floor(seed * 911.0));
  float floorDice = hash(vec2(id.y, floor(seed * 517.0)));
  float on = step(mix(0.62, 0.50, uNight), dice * 0.75 + floorDice * 0.25);
  float hue = hash(id * 1.7 + 3.0);
  vec3 warm = hue < 0.62 ? vec3(1.0, 0.74, 0.36) : hue < 0.84 ? vec3(0.52, 0.94, 0.92) : vec3(1.0, 0.46, 0.66);
  vec3 wall = bands(vColour, n);
  float street = exp(-max(vWorld.y - 4.0, 0.0) / 26.0);
  wall += vec3(0.34, 0.13, 0.20) * street;
  float edge = min(min(vExtra.x, wide - vExtra.x) - 0.7, high - vExtra.y - 0.9);
  wall *= edge < 0.0 && fuzz.x < 0.4 ? 0.45 : 1.0;
  // Unlit panes are glass: up high they hold a piece of the sky.
  vec3 sky = horizonColour(reflect(normalize(vWorld - uEye), n));
  vec3 dark = mix(wall * 0.58, sky, 0.34 * smoothstep(50.0, 190.0, vWorld.y));
  vec3 sharp = mix(wall, mix(dark, warm * 1.05, on), pane);
  // On the map (thin haze) the far windows are kept lit, so the whole city reads as a city.
  float far = 1.0 - smoothstep(0.2, 0.9, uHaze);
  // Once a window is smaller than a pixel it stops being a dot and joins one even glow.
  float dots = 1.0 - smoothstep(0.75, 1.5, max(fuzz.x, fuzz.y));
  float share = mix(0.42, on, dots);
  vec3 soft = mix(wall, mix(dark, mix(vec3(0.95, 0.68, 0.45), warm * 1.1, far * dots), 0.40 + 0.35 * far * share), 0.40 + 0.35 * far * dots);
  soft *= 1.0 + 0.35 * far;
  float glow = mix(on * pane * 0.42, 0.10 + 0.22 * far * share, blur);
  return vec4(mix(sharp, soft, blur), glow);
}

vec4 roadway() {
  float u = vExtra.x, v = vExtra.y, h = vExtra.z;
  vec3 c = vec3(0.10, 0.09, 0.16);
  float glow = 0.0;
  float kerb = smoothstep(h - 2.6, h - 1.6, abs(v));
  c = mix(c, vec3(0.95, 0.52, 0.24) * 0.62, kerb);
  glow += kerb * 0.20;
  float lanes = h > 12.0 ? 2.0 : 1.0;
  float lane = floor(abs(v) / h * lanes);
  float side = sign(v);
  float slot = u * side / 26.0 + uTime * (0.55 + lane * 0.3) * 1.0 + lane * 0.37;
  float car = step(0.45, hash(vec2(floor(slot), lane * side + 7.0)));
  float shape = smoothstep(0.0, 0.1, fract(slot)) * smoothstep(0.34, 0.18, fract(slot));
  float mid = (lane + 0.5) / lanes * h;
  float across = smoothstep(2.2, 0.8, abs(abs(v) - mid * 0.82));
  vec3 lamp = side > 0.0 ? vec3(1.0, 0.92, 0.68) : vec3(1.0, 0.20, 0.16);
  c = mix(c, lamp, car * shape * across);
  glow += car * shape * across * 0.7;
  return vec4(c, glow);
}

void main() {
  if (uInk > 0.0 && uRim.a > 0.0) { frag = vec4(addFog(uRim.rgb, vWorld, max(0.15, uHide)), 0.35 * (1.0 - uHide)); return; }
  if (uInk > 0.0) { frag = vec4(addFog(vec3(0.035, 0.025, 0.07), vWorld, uLift > 0.0 ? max(0.1, uHide) : max(0.5, uHide)), 0.0); return; }
  vec3 n = normalize(vNormal);
  vec4 c = vec4(vColour, 0.0);
  if (vMaterial == 0) c.rgb = bands(vColour, n);
  else if (vMaterial == 1) c = windowWall(n);
  else if (vMaterial == 2) c = vec4(vColour * 1.12, 0.85);
  else if (vMaterial == 3) { vec3 t = texture(uSigns, vExtra.xy).rgb; c = vec4(t * 1.25, max(t.r, max(t.g, t.b)) * 0.85); }
  else if (vMaterial == 4) {
    vec3 r = reflect(normalize(vWorld - uEye), n);
    float sheen = r.y > 0.55 ? 1.0 : r.y > 0.05 ? 0.55 : 0.0;
    c = vec4(mix(vColour * vec3(0.52, 0.36, 0.30), vColour * 1.18 + vec3(0.10, 0.12, 0.10), sheen), sheen * 0.22);
  }
  else if (vMaterial == 5) c = roadway();
  else if (vMaterial == 6) {
    vec2 g = fract(vWorld.xz / 32.0);
    // The paving lines fade out with distance, so far ground is ground and not a tiled floor.
    float seam = step(0.96, max(g.x, g.y)) * (1.0 - smoothstep(0.01, 0.05, max(fwidth(vWorld.x), fwidth(vWorld.z)) / 32.0));
    c.rgb = bands(vColour, n) * (0.82 + 0.25 * hash(floor(vWorld.xz / 32.0))) + vec3(0.10, 0.05, 0.10) + seam * 0.05;
  }
  else { c.rgb = bands(vColour, n) + step(0.9, dot(reflect(-uKey, n), normalize(uEye - vWorld))) * 0.5; }
  c.rgb = mix(c.rgb, uTint.rgb, uTint.a);
  c.a = max(c.a, uTint.a * 0.4);
  // Pirates are lit a little from within and sink into the air only as far as this sky hides them.
  // A storm takes the warmth out of the streets; its one thick, blue veil is how it is told from fog and night.
  if (vMaterial == 1 || vMaterial == 5 || vMaterial == 6) {
    float cold = smoothstep(0.7, 0.9, uVeil.a) * smoothstep(1.5, 2.2, uVeil.b / max(uVeil.r, 0.01));
    c.rgb *= mix(vec3(1.0), vec3(0.50, 0.74, 0.92), cold);
  }
  if (uChart > 0.0) c.rgb = charted(c.rgb, vWorld.xz);
  c.rgb *= 1.0 + uLift;
  c.rgb = addFog(c.rgb, vWorld, uLift > 0.0 ? max(0.22, uHide) : 0.94);
  c.a *= exp(-length(vWorld - uEye) * max(uHaze, 1.0) / 5200.0);
  frag = c;
}`;

export const SKY_VERTEX = `${HEAD}
out vec2 vAt;
void main() {
  vAt = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  gl_Position = vec4(vAt, 0.0, 1.0);
}`;

export const SKY_FRAGMENT = `${HEAD}
${AIR}
in vec2 vAt;
uniform vec3 uRight, uUp, uForward;
uniform vec2 uLens;
out vec4 frag;
void main() {
  vec3 d = normalize(uForward + uRight * vAt.x * uLens.x + uUp * vAt.y * uLens.y);
  float h = max(d.y, 0.0);
  vec3 low = horizonColour(d);
  vec3 mid = mix(vec3(0.47, 0.20, 0.47), vec3(0.13, 0.08, 0.30), uNight);
  vec3 high = mix(vec3(0.10, 0.09, 0.29), vec3(0.025, 0.025, 0.10), uNight);
  mid = mix(mid, uVeil.rgb * 0.8, uVeil.a) + uFlash * vec3(0.05, 0.08, 0.14);
  high = mix(high, uVeil.rgb * 0.45, uVeil.a * 0.9) + uFlash * vec3(0.03, 0.05, 0.10);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.26, h));
  c = mix(c, high, smoothstep(0.16, 0.72, h));
  float glow = 0.0;
  // The sun: a flat disc with slats of cloud across its foot.
  float a = acos(clamp(dot(d, uSun), -1.0, 1.0));
  float clear = 1.0 - smoothstep(0.1, 0.7, uVeil.a);
  float halo = exp(-a * 5.0) * (1.0 - uNight * 0.7) * clear;
  c += vec3(0.80, 0.34, 0.10) * halo * 0.7;
  float slat = step(0.34, fract((d.y - uSun.y) * 62.0 + 0.2)) + step(0.012, d.y - uSun.y);
  float disc = smoothstep(0.088, 0.084, a) * min(slat, 1.0) * clear;
  c = mix(c, mix(vec3(1.0, 0.86, 0.52), vec3(1.0, 0.50, 0.50), uNight), disc);
  glow += disc * 0.55;
  // Long streaked cloud, cut into flat steps, lit from below on the sun's side.
  if (d.y > 0.015) {
    vec2 q = d.xz / (d.y + 0.10);
    vec2 s = vec2(dot(q, normalize(vec2(0.45, 0.9))) * 1.1, dot(q, normalize(vec2(-0.9, 0.45))) * 0.30) + vec2(uTime * 0.004, 0.0);
    float n = noise(s * 1.6) * 0.55 + noise(s * 3.7 + 9.0) * 0.30 + noise(s * 8.5 + 3.0) * 0.15;
    float band = floor(smoothstep(0.50, 0.78, n) * 4.0) / 4.0;
    float toSun = max(dot(d, uSun), 0.0);
    vec3 cloud = mix(mix(vec3(0.45, 0.22, 0.46), vec3(0.16, 0.11, 0.30), uNight), mix(vec3(1.0, 0.58, 0.36), vec3(0.62, 0.25, 0.46), uNight), pow(toSun, 3.0) * 0.9 + 0.08);
    cloud = mix(cloud, uVeil.rgb * 1.5 + uFlash * 0.5, uVeil.a);
    c = mix(c, cloud, band * 0.72 * smoothstep(0.015, 0.12, d.y) * (1.0 - disc * 0.6));
  }
  vec2 cell = floor(vec2(atan(d.z, d.x) * 130.0, d.y * 150.0));
  vec2 in2 = fract(vec2(atan(d.z, d.x) * 130.0, d.y * 150.0)) - 0.5;
  float star = step(0.986, hash(cell)) * smoothstep(0.22, 0.05, length(in2)) * smoothstep(0.22, 0.6, h) * mix(0.5, 1.0, uNight) * clear;
  c += star * vec3(0.9, 0.92, 1.0);
  glow += star * 0.4;
  frag = vec4(c, glow);
}`;

export const WATER_VERTEX = `${HEAD}
uniform mat4 uViewProj;
uniform vec3 uEyeV;
out vec3 vWorld;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vWorld = vec3(p.x * 14000.0 + uEyeV.x, 0.0, p.y * 14000.0 + uEyeV.z);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

export const WATER_FRAGMENT = `${HEAD}
${AIR}
uniform float uChart;
in vec3 vWorld;
out vec4 frag;
void main() {
  vec3 d = normalize(vWorld - uEye);
  float far = length(vWorld - uEye);
  vec2 p = vWorld.xz;
  float chop = noise(vec2(p.x * 0.018 + uTime * 0.25, p.y * 0.10)) * 0.6 + noise(p * 0.06 - uTime * 0.35) * 0.4;
  vec3 deep = mix(vec3(0.10, 0.09, 0.24), vec3(0.03, 0.04, 0.13), uNight);
  // The board's chart has a bluer, brighter harbour, with its chop drawn in flat strokes.
  deep = mix(deep, vec3(0.10, 0.22, 0.46) + step(0.62, chop) * vec3(0.05, 0.10, 0.14), uChart);
  float graze = pow(1.0 - max(-d.y, 0.0), 4.0);
  vec3 c = mix(deep, horizonColour(d) * 0.92, graze);
  float lane = pow(max(dot(normalize(d.xz), normalize(uSun.xz)), 0.0), 60.0);
  float spark = step(0.60, chop) * lane * (1.0 - uNight * 0.6) * (1.0 - uVeil.a);
  c += vec3(1.0, 0.62, 0.30) * spark * 0.75;
  c += step(0.72, chop) * 0.045;
  float cover = mix(0.46, 0.95, smoothstep(900.0, 4200.0, far));
  cover = mix(cover, 0.82, step(0.70, chop) * 0.6);
  frag = vec4(addFog(c, vWorld, 0.96), cover);
}`;

export const SPRITE_VERTEX = `${HEAD}
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aAt;
layout(location=2) in vec4 aColour;
layout(location=3) in float aKind;
uniform mat4 uViewProj;
out vec2 vAt;
out vec4 vColour;
out vec3 vWorld;
flat out int vKind;
void main() {
  vAt = aAt;
  vWorld = aPos;
  vColour = aColour;
  vKind = int(aKind + 0.5);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

/**
 * Sprites: 0 soft glow, 1 inked cartoon puff, 2 streak, 3 net, 4 burst star, 5 plain ribbon, 6 light beam,
 * 7 inked flame (its colour carries a seed and its age), 8 glass shard, 9 the hole a jet leaves in a tower.
 */
export const SPRITE_FRAGMENT = `${HEAD}
in vec2 vAt;
in vec4 vColour;
in vec3 vWorld;
flat in int vKind;
uniform vec4 uFloor;
uniform vec4 uWall;
out vec4 frag;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Near a crash, fire and smoke thin out where they meet the ground and the wall: never a straight cut. */
float soften() {
  if (uFloor.w <= 0.0 || vKind == 9 || vKind == 5) return 1.0;
  if (distance(vWorld.xz, uFloor.xz) > uFloor.w) return 1.0;
  float a = smoothstep(uFloor.y - 0.2, uFloor.y + 2.6, vWorld.y);
  if (dot(uWall.xyz, uWall.xyz) > 0.5) a *= smoothstep(-0.2, 2.6, dot(uWall.xyz, vWorld) - uWall.w);
  return a;
}
void main() {
  float r = length(vAt);
  float a = 0.0;
  vec3 c = vColour.rgb;
  if (vKind == 0) a = pow(max(1.0 - r, 0.0), 2.0);
  else if (vKind == 1) {
    float t = atan(vAt.y, vAt.x);
    // Each puff is dealt its own colour by a hair, and that hair turns and lumps its outline.
    float seed = fract(vColour.r * 97.0) * 6.283;
    float edge = 0.84 + 0.045 * sin(t * 4.0 + seed) + 0.045 * sin(t * 7.0 - seed * 2.0) + 0.03 * sin(t * 11.0 + seed * 3.0);
    a = step(r, edge);
    float lit = step(0.18, dot(normalize(vec2(-0.4, 0.9)), vAt) + 0.30);
    c *= mix(0.62, 1.0, lit);
    c = mix(c, vec3(0.05, 0.03, 0.09), step(edge - 0.11, r));
  }
  else if (vKind == 2) a = (1.0 - abs(vAt.y)) * smoothstep(-1.0, 0.6, vAt.x);
  else if (vKind == 3) {
    vec2 g = abs(fract(vAt * 4.0) - 0.5);
    a = step(r, 1.0) * max(step(0.40, max(g.x, g.y)), step(0.90, r));
  }
  else if (vKind == 4) {
    float t = atan(vAt.y, vAt.x);
    float spike = 0.45 + 0.5 * pow(abs(cos(t * 4.0)), 6.0);
    a = step(r, spike);
    c = mix(vec3(1.0), c, smoothstep(0.1, 0.5, r));
  }
  else if (vKind == 5) a = 1.0;
  else if (vKind == 7) {
    // Four flat layers inside one ragged ink line; as it ages the hot ones shrink and the rest goes to smoke.
    float seed = vColour.r * 40.0, age = vColour.g;
    vec2 q = vec2(vAt.x * (1.0 + 0.45 * max(vAt.y, 0.0)), vAt.y * 0.94 + 0.04);
    float t = atan(q.y, q.x), d = length(q);
    float ragged = 0.74 + 0.09 * sin(t * 3.0 + seed) + 0.08 * sin(t * 7.0 - seed * 1.7) + 0.05 * sin(t * 13.0 + seed * 2.3);
    a = step(d, ragged);
    float low = length(q + vec2(0.06, 0.16)) / ragged;
    vec3 smoke = mix(vec3(0.20, 0.14, 0.22), vec3(0.30, 0.23, 0.33), step(0.1, q.y + q.x * -0.4));
    c = mix(vec3(0.80, 0.17, 0.10), smoke, smoothstep(0.42, 0.62, age));
    float hot = 1.0 - age * 1.35;
    c = mix(c, vec3(1.0, 0.43, 0.10), step(low, 0.80 * hot));
    c = mix(c, vec3(1.0, 0.76, 0.22), step(low, 0.55 * hot));
    c = mix(c, vec3(1.0, 0.95, 0.70), step(low, 0.28 * hot));
    c = mix(c, vec3(0.05, 0.03, 0.08), step(ragged - 0.085, d));
  }
  else if (vKind == 8) {
    a = step(abs(vAt.x + vAt.y * 0.4) * 1.7 + abs(vAt.y), 0.9);
    c = mix(c * 0.55, c, step(0.0, vAt.x + vAt.y));
  }
  else if (vKind == 9) {
    float t = atan(vAt.y, vAt.x);
    float edge = 0.40 + 0.07 * sin(t * 5.0 + 1.0) + 0.06 * sin(t * 11.0) + 0.03 * sin(t * 23.0);
    // Round the hole the lights are out, pane by pane, with a few still flickering at the rim of it.
    vec2 pane = floor(vAt * 7.0);
    float out9 = step(length((pane + 0.5) / 7.0), 0.74 + 0.26 * hash(pane));
    a = max(step(r, edge), out9 * 0.80);
    c = r < edge - 0.07 ? vec3(0.03, 0.015, 0.04) : r < edge ? vec3(1.0, 0.42, 0.10) : vec3(0.05, 0.04, 0.09);
  }
  else {
    // A searchlight: brightest at the lamp, gone before its far end, with no hard edge anywhere.
    float out1 = vAt.x * 0.5 + 0.5;
    float across = 1.0 - abs(vAt.y);
    a = pow(1.0 - out1, 1.6) * across * across * (3.0 - 2.0 * across) * smoothstep(0.0, 0.04, out1);
  }
  a *= soften();
  if (a <= 0.002) discard;
  a *= vColour.a;
  frag = vec4(c * a, a);
}`;

export const BLUR_FRAGMENT = `${HEAD}
in vec2 vAt;
uniform sampler2D uImage;
uniform vec2 uStep;
uniform float uFirst;
out vec4 frag;
vec3 take(vec2 p) { vec4 t = texture(uImage, p); return uFirst > 0.5 ? t.rgb * t.a : t.rgb; }
void main() {
  vec2 p = vAt * 0.5 + 0.5;
  vec3 c = take(p) * 0.227;
  c += (take(p + uStep * 1.385) + take(p - uStep * 1.385)) * 0.316;
  c += (take(p + uStep * 3.231) + take(p - uStep * 3.231)) * 0.070;
  frag = vec4(c, 1.0);
}`;

export const FINISH_FRAGMENT = `${HEAD}
in vec2 vAt;
uniform sampler2D uImage;
uniform sampler2D uGlowNear;
uniform sampler2D uGlowFar;
uniform float uHurt;
out vec4 frag;
void main() {
  vec2 p = vAt * 0.5 + 0.5;
  vec3 c = texture(uImage, p).rgb;
  c += texture(uGlowNear, p).rgb * 0.75 + texture(uGlowFar, p).rgb * 0.95;
  // Over-bright light rolls off toward white before the contrast curve, which only holds from 0 to 1.
  float peak = max(c.r, max(c.g, c.b));
  c = clamp(mix(c, vec3(peak), smoothstep(1.0, 2.2, peak) * 0.6), 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
  float v = dot(vAt, vAt);
  c *= 1.0 - 0.17 * v;
  c = mix(c, vec3(0.9, 0.08, 0.10), uHurt * smoothstep(0.5, 1.8, v) * 0.8);
  frag = vec4(c, 1.0);
}`;
