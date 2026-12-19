// Builds flat-shaded low-poly meshes from plates, boxes, lofts and drums. Every face carries its own
// normal (for the flat bands of light) and a shared corner direction (for the ink outline's hull).
import { add, cross, dot, mix, normalize, scale, sub } from './vector-math.js';

/** What a face is made of; the cel shader switches on these. */
export const MATERIAL = { paint: 0, windows: 1, glow: 2, sign: 3, glass: 4, road: 5, ground: 6, metal: 7 };
export const FLOATS = 14;

export const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

export function createMeshBuilder() {
  const data = [];
  const NO_EXTRA = [0, 0, 0, 0];

  function vertex(p, n, c, e, m) {
    data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e[0], e[1], e[2], e[3], m);
  }

  function triangle(a, b, c, colour, material = 0, extras = null) {
    const n = normalize(cross(sub(b, a), sub(c, a)));
    vertex(a, n, colour, extras?.[0] ?? NO_EXTRA, material);
    vertex(b, n, colour, extras?.[1] ?? NO_EXTRA, material);
    vertex(c, n, colour, extras?.[2] ?? NO_EXTRA, material);
  }

  function quad(a, b, c, d, colour, material = 0, extras = null) {
    triangle(a, b, c, colour, material, extras && [extras[0], extras[1], extras[2]]);
    triangle(a, c, d, colour, material, extras && [extras[0], extras[2], extras[3]]);
  }

  /** A quad turned so that it faces away from an inside point. */
  function facing(a, b, c, d, inside, colour, material = 0) {
    const n = cross(sub(b, a), sub(c, a));
    const alt = cross(sub(c, a), sub(d, a));
    const normal = dot(n, n) > dot(alt, alt) ? n : alt;
    const middle = scale(add(add(a, b), add(c, d)), 0.25);
    if (dot(normal, sub(middle, inside)) < 0) quad(a, d, c, b, colour, material);
    else quad(a, b, c, d, colour, material);
  }

  /** Eight corners: 0-3 one end in order, 4-7 the other end in the same order. */
  function block(p, colour, material = 0) {
    const inside = scale(p.reduce((s, q) => add(s, q), [0, 0, 0]), 1 / 8);
    facing(p[0], p[1], p[2], p[3], inside, colour, material);
    facing(p[4], p[5], p[6], p[7], inside, colour, material);
    for (let i = 0; i < 4; i += 1) facing(p[i], p[(i + 1) % 4], p[4 + ((i + 1) % 4)], p[4 + i], inside, colour, material);
  }

  function box(x0, y0, z0, x1, y1, z1, colour, material = 0) {
    block([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], colour, material);
  }

  /** A straight beam between two points, square in section. */
  function beam(a, b, half, colour, material = 0) {
    const d = normalize(sub(b, a));
    const side = normalize(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const top = cross(side, d);
    const ring = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => add(p, add(scale(side, s * half), scale(top, t * half))));
    block([...ring(a), ...ring(b)], colour, material);
  }

  /** Skin a body over cross-sections: each is a z and a ring of [x, y] points in the same order. */
  function loft(sections, colour, material = 0, { capStart = true, capEnd = true } = {}) {
    const centre = (s) => [s.ring.reduce((t, p) => t + p[0], 0) / s.ring.length, s.ring.reduce((t, p) => t + p[1], 0) / s.ring.length, s.z];
    const at = (s, i) => [s.ring[i % s.ring.length][0], s.ring[i % s.ring.length][1], s.z + (s.ring[i % s.ring.length][2] ?? 0)];
    for (let k = 0; k + 1 < sections.length; k += 1) {
      const a = sections[k];
      const b = sections[k + 1];
      const inside = scale(add(centre(a), centre(b)), 0.5);
      for (let i = 0; i < a.ring.length; i += 1) {
        const paint = typeof colour === 'function' ? colour(k, i) : colour;
        if (paint) facing(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), inside, paint, material);
      }
    }
    const cap = (s, other) => {
      const c = centre(s);
      const paint = typeof colour === 'function' ? colour(0, 0) : colour;
      for (let i = 0; i < s.ring.length; i += 1) facing(c, at(s, i), at(s, i + 1), c, centre(other), paint, material);
    };
    if (capStart) cap(sections[0], sections[1]);
    if (capEnd) cap(sections[sections.length - 1], sections[sections.length - 2]);
  }

  /** A round section for lofts. */
  const circle = (r, sides, y = 0, x = 0, squash = 1) =>
    Array.from({ length: sides }, (_, i) => {
      const t = ((i + 0.5) / sides) * Math.PI * 2;
      return [x + Math.cos(t) * r, y + Math.sin(t) * r * squash];
    });

  /**
   * A wing, fin or tailplane: a straight-edged blade from root to tip, painted in bands along the span.
   * Leading and trailing edges are thin, the spar line is thick, so its two facets catch the light.
   */
  function blade(rootLead, rootTrail, tipLead, tipTrail, thickRoot, thickTip, bands) {
    const normal = normalize(cross(sub(rootTrail, rootLead), sub(tipLead, rootLead)));
    const station = (t) => {
      const lead = add(scale(rootLead, 1 - t), scale(tipLead, t));
      const trail = add(scale(rootTrail, 1 - t), scale(tipTrail, t));
      const spar = add(scale(lead, 0.62), scale(trail, 0.38));
      const h = mix(thickRoot, thickTip, t) / 2;
      return { lead, trail, top: add(spar, scale(normal, h)), under: add(spar, scale(normal, -h)) };
    };
    let from = 0;
    for (const band of bands) {
      const a = station(from);
      const b = station(band.to);
      const inside = scale(add(add(a.top, a.under), add(b.top, b.under)), 0.25);
      facing(a.lead, a.top, b.top, b.lead, inside, band.colour);
      facing(a.top, a.trail, b.trail, b.top, inside, band.colour);
      facing(a.lead, a.under, b.under, b.lead, inside, band.colour);
      facing(a.under, a.trail, b.trail, b.under, inside, band.colour);
      if (band.to === 1) facing(b.lead, b.top, b.trail, b.under, inside, band.colour);
      if (from === 0) facing(a.lead, a.top, a.trail, a.under, add(inside, sub(b.top, a.top)), band.colour);
      from = band.to;
    }
  }

  /** Upright round things: depots, chimneys, columns. */
  function drum(x, z, y0, y1, r0, r1, sides, colour, material = 0, roof = colour) {
    const p = (i, r, y) => [x + Math.cos((i / sides) * Math.PI * 2) * r, y, z + Math.sin((i / sides) * Math.PI * 2) * r];
    const inside = [x, (y0 + y1) / 2, z];
    for (let i = 0; i < sides; i += 1) {
      facing(p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r1, y1), p(i, r1, y1), inside, colour, material);
      facing([x, y1, z], p(i, r1, y1), p(i + 1, r1, y1), [x, y1, z], inside, roof, material);
    }
  }

  /** Run a part once as built and once mirrored across the centreline. */
  function bothSides(part) {
    for (const side of [1, -1]) part(side);
  }

  /** Corner directions for the ink hull: faces meeting at a corner push it the same way. */
  function withOutlineDirections() {
    const corners = new Map();
    const key = (i) => `${Math.round(data[i] * 50)},${Math.round(data[i + 1] * 50)},${Math.round(data[i + 2] * 50)}`;
    for (let i = 0; i < data.length; i += FLOATS) {
      const k = key(i);
      if (!corners.has(k)) corners.set(k, new Map());
      const n = [data[i + 3], data[i + 4], data[i + 5]];
      corners.get(k).set(n.map((v) => v.toFixed(1)).join(), n);
    }
    for (let i = 0; i < data.length; i += FLOATS) {
      let sum = [0, 0, 0];
      for (const n of corners.get(key(i)).values()) sum = add(sum, n);
      const out = normalize(sum);
      data[i + 9] = out[0];
      data[i + 10] = out[1];
      data[i + 11] = out[2];
    }
    return new Float32Array(data);
  }

  return { triangle, quad, facing, block, box, beam, loft, circle, blade, drum, bothSides, vertexCount: () => data.length / FLOATS, finish: () => new Float32Array(data), withOutlineDirections };
}
