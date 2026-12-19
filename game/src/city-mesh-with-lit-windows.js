// Dresses the city's solid blocks: window walls, neon trims and signs, canal roofs, cranes, the Long
// Span's cables, the rooftop runway's lights, and the ridge behind it all. One mesh, drawn in one call.
import { createRandom, mix } from './vector-math.js';
import { createMeshBuilder, MATERIAL, rgb } from './low-poly-mesh-builder.js';
import { BOXES, DRUMS, GROUND, LAMPS, LAND, LOW_CITY, RAILS, ROADS, SIGNALS, SIGNS, STRIP, TREES, DISTRICTS } from './city-of-port-vesper.js';

const TOWER_TINTS = ['#2b4b7c', '#4a3a7d', '#1f6272', '#5a3a6c', '#2a4468'].map(rgb);
const HOUSE_TINTS = ['#6b3f4d', '#4a4468', '#7a5344', '#3f5566', '#6a4a62'].map(rgb);
const ROOF_TINTS = ['#a8452f', '#8c3a44', '#b5602f', '#6b3550', '#94502f'].map(rgb);
const CONTAINER_TINTS = ['#c9502e', '#2f7f8c', '#d8a02e', '#7c4a9a', '#3f6fb0'].map(rgb);
const NEON = ['#ff3d9a', '#31f2e2', '#ffb02e', '#9a5bff', '#59ff7a'].map(rgb);
const C = {
  roof: rgb('#1e2238'), dark: rgb('#141728'), quay: rgb('#4a4358'), land: rgb('#23243a'), steel: rgb('#8a4a3c'), steelLight: rgb('#b8603f'), concrete: rgb('#5d5a72'),
  deck: rgb('#2b2f3d'), white: rgb('#f4f0e2'), orange: rgb('#ff8a2b'), lamp: rgb('#ffd58a'), red: rgb('#ff3030'), teal: rgb('#39f3df'), lantern: rgb('#ff9a3c'), hull: rgb('#7a2f38'), ridge: rgb('#3b2c55'), ridgeFar: rgb('#5b3d66'), metal: rgb('#39405a'),
  leaf: rgb('#2f6b54'), leafDark: rgb('#3d5a6b'), green: rgb('#59ff7a'), ballast: rgb('#3a3040'), rail: rgb('#b79a9a'),
};
const LAMP_COLOURS = { red: C.red, lantern: C.lantern, white: C.lamp };

/** Four walls whose uv runs in metres, so every building's windows are the same size. */
function windowWalls(m, b, colour, seed) {
  const high = b.y1 - b.y0;
  const wall = (p0, p1, wide) => {
    const w = Math.floor(high) + seed * 0.98;
    m.quad([p0[0], b.y0, p0[1]], [p1[0], b.y0, p1[1]], [p1[0], b.y1, p1[1]], [p0[0], b.y1, p0[1]], colour, MATERIAL.windows, [[0, 0, wide, w], [wide, 0, wide, w], [wide, high, wide, w], [0, high, wide, w]]);
  };
  const wx = b.x1 - b.x0;
  const wz = b.z1 - b.z0;
  wall([b.x0, b.z1], [b.x1, b.z1], wx);
  wall([b.x1, b.z0], [b.x0, b.z0], wx);
  wall([b.x1, b.z1], [b.x1, b.z0], wz);
  wall([b.x0, b.z0], [b.x0, b.z1], wz);
}
const lid = (m, b, colour, material = 0, y = b.y1) => m.quad([b.x0, y, b.z1], [b.x1, y, b.z1], [b.x1, y, b.z0], [b.x0, y, b.z0], colour, material);
const solid = (m, b, colour, material = 0) => m.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, colour, material);

/** A neon tube run around a roof line. */
function neonTrim(m, b, colour, y = b.y1) {
  const t = 1.1;
  m.box(b.x0 - t, y - 1, b.z0 - t, b.x1 + t, y + 0.6, b.z0, colour, MATERIAL.glow);
  m.box(b.x0 - t, y - 1, b.z1, b.x1 + t, y + 0.6, b.z1 + t, colour, MATERIAL.glow);
  m.box(b.x0 - t, y - 1, b.z0, b.x0, y + 0.6, b.z1, colour, MATERIAL.glow);
  m.box(b.x1, y - 1, b.z0, b.x1 + t, y + 0.6, b.z1, colour, MATERIAL.glow);
}

function ridgeRoof(m, b, colour, rise) {
  const mid = (b.z0 + b.z1) / 2;
  const o = 2;
  const inside = [(b.x0 + b.x1) / 2, b.y1, mid];
  m.facing([b.x0 - o, b.y1 - 1, b.z0 - o], [b.x1 + o, b.y1 - 1, b.z0 - o], [b.x1 + o, b.y1 + rise, mid], [b.x0 - o, b.y1 + rise, mid], inside, colour);
  m.facing([b.x0 - o, b.y1 - 1, b.z1 + o], [b.x1 + o, b.y1 - 1, b.z1 + o], [b.x1 + o, b.y1 + rise, mid], [b.x0 - o, b.y1 + rise, mid], inside, colour);
  for (const x of [b.x0, b.x1]) m.facing([x, b.y1 - 1, b.z0], [x, b.y1 - 1, b.z1], [x, b.y1 + rise, mid], [x, b.y1 - 1, b.z0], inside, colour);
}

const DRESS = {
  tower(m, b, r) {
    windowWalls(m, b, TOWER_TINTS[b.tint], r.next());
    lid(m, b, C.roof);
    if (r.next() < 0.8) neonTrim(m, b, NEON[b.tint]);
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    for (let k = 0; k < 3; k += 1) {
      const x = cx + r.range(-20, 20);
      const z = cz + r.range(-20, 20);
      m.box(x - 4, b.y1, z - 3, x + 4, b.y1 + r.range(3, 7), z + 3, C.metal);
    }
  },
  house(m, b, r) {
    windowWalls(m, b, HOUSE_TINTS[b.tint], r.next());
    if (b.y1 < 62) ridgeRoof(m, b, ROOF_TINTS[b.tint], 9);
    else {
      lid(m, b, C.roof);
      if (r.next() < 0.4) neonTrim(m, b, r.pick(NEON));
      m.drum((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y1, b.y1 + 9, 5, 5, 8, C.steel, 0, C.dark);
    }
  },
  /** The flat-roofed blocks under the approach: a lip, a water tank, no pitch. */
  block(m, b) {
    windowWalls(m, b, HOUSE_TINTS[b.tint], 0.7);
    lid(m, b, C.roof);
    m.drum((b.x0 + b.x1) / 2 + 12, (b.z0 + b.z1) / 2, b.y1, b.y1 + 8, 5, 5, 8, C.steel, 0, C.dark);
  },
  shed(m, b) {
    windowWalls(m, b, [C.concrete, C.steel, HOUSE_TINTS[3], CONTAINER_TINTS[1]][b.tint] ?? C.concrete, 0.93);
    ridgeRoof(m, b, C.metal, 6);
  },
  containers(m, b, r) {
    for (let y = b.y0; y < b.y1 - 1; y += 9) m.box(b.x0, y, b.z0, b.x1, y + 8.5, b.z1, r.pick(CONTAINER_TINTS));
  },
  railcar: (m, b) => solid(m, b, CONTAINER_TINTS[b.tint]),
  spire: (m, b) => solid(m, b, C.metal),
  footbridge: (m, b) => solid(m, b, C.steelLight),
  crane(m, b) {
    m.bothSides((s) => {
      const x = (b.x0 + b.x1) / 2 + s * 7;
      for (const z of [b.z0 - 8, b.z1 + 8]) m.beam([x, b.y0, z], [x - s * 3, b.y1, (b.z0 + b.z1) / 2], 1, C.steelLight);
    });
    m.box(b.x0 - 3, b.y1 - 12, b.z0, b.x1 + 3, b.y1 - 4, b.z1, C.white);
  },
  craneArm(m, b) {
    solid(m, b, C.steelLight);
    m.box(b.x0 - 0.5, b.y0 - 0.6, b.z0, b.x1 + 0.5, b.y0, b.z1, C.lamp, MATERIAL.glow);
  },
  ship(m, b) {
    const mid = (b.z0 + b.z1) / 2;
    m.block([[b.x0 - 16, b.y1, mid - 1], [b.x0 - 16, b.y1, mid + 1], [b.x0, b.y0, b.z1 - 4], [b.x0, b.y0, b.z0 + 4], [b.x1, b.y1, b.z0], [b.x1, b.y1, b.z1], [b.x1, b.y0, b.z1 - 3], [b.x1, b.y0, b.z0 + 3]], C.hull);
    for (let x = b.x0 + 8; x < b.x1 - 40; x += 22) m.box(x, b.y1, b.z0 + 3, x + 18, b.y1 + 8, b.z1 - 3, CONTAINER_TINTS[Math.abs(Math.round(x)) % 5]);
  },
  deck(m, b) {
    solid(m, b, C.steel);
    m.box(b.x0 + 1, b.y1, b.z0, b.x1 - 1, b.y1 + 0.4, b.z1, C.deck);
    for (const x of [b.x0, b.x1 - 1.2]) {
      m.box(x, b.y1, b.z0, x + 1.2, b.y1 + 1.6, b.z1, C.steelLight);
      m.box(x, b.y1 + 5, b.z0 + 8, x + 1.4, b.y1 + 7, b.z0 + 10, C.lamp, MATERIAL.glow);
      m.box(x, b.y1 + 5, b.z0 + 38, x + 1.4, b.y1 + 7, b.z0 + 40, C.lamp, MATERIAL.glow);
    }
  },
  pylon: (m, b) => solid(m, b, C.steelLight),
  mast(m, b) {
    const x = (b.x0 + b.x1) / 2;
    const z = (b.z0 + b.z1) / 2;
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let y = b.y0; y < b.y1 - 4; y += 18) {
      const r0 = mix(11, 3, (y - b.y0) / (b.y1 - b.y0));
      const r1 = mix(11, 3, (y + 18 - b.y0) / (b.y1 - b.y0));
      const paint = Math.round((y - b.y0) / 18) % 2 ? C.white : C.red;
      legs.forEach(([sx, sz], i) => {
        const [tx, tz] = legs[(i + 1) % 4];
        m.beam([x + sx * r0, y, z + sz * r0], [x + sx * r1, y + 18, z + sz * r1], 0.8, paint);
        m.beam([x + sx * r0, y, z + sz * r0], [x + tx * r1, y + 18, z + tz * r1], 0.45, paint);
      });
    }
  },
  hangar: dressRunway,
  hangarDoor(m, b) {
    windowWalls(m, b, C.metal, 0.2);
    ridgeRoof(m, { ...b }, C.steel, 10);
    neonTrim(m, b, C.orange);
    m.box(b.x0 + 14, STRIP.y, b.z1, b.x1 - 14, b.y1 - 4, b.z1 + 0.8, C.lamp, MATERIAL.glow);
    m.box(b.x0 + 24, STRIP.y, b.z1 + 0.6, b.x1 - 24, b.y1 - 9, b.z1 + 1.2, C.dark);
  },
  hidden() {},
};

/** The rooftop strip: painted deck, threshold bars, centreline, edge lights and a glowing lip. */
function dressRunway(m, b) {
  windowWalls(m, b, HOUSE_TINTS[1], 0.37);
  const y = b.y1;
  lid(m, b, C.deck);
  const { x, z, halfLength: L, halfWidth: W } = STRIP;
  const stripe = (x0, z0, x1, z1, colour, material = 0, lift = 0.25) => m.box(x0, y - 0.2, z0, x1, y + lift, z1, colour, material);
  for (let k = -L + 46; k < L - 46; k += 26) stripe(x + k, z - 0.9, x + k + 14, z + 0.9, C.white);
  m.bothSides((s) => {
    for (let k = -4; k <= 4; k += 1) if (k !== 0) stripe(x + s * (L - 34), z + k * 5 - 1.5, x + s * (L - 12), z + k * 5 + 1.5, C.white);
    stripe(x - L, z + s * (W - 1), x + L, z + s * (W - 0.2), C.orange, MATERIAL.glow);
    for (let k = -L + 6; k < L; k += 20) m.box(x + k - 1.1, y, z + s * (W + 2) - 1.1, x + k + 1.1, y + 2.6, z + s * (W + 2) + 1.1, C.teal, MATERIAL.glow);
    stripe(x + s * (L - 4), z - W, x + s * (L - 1), z + W, rgb('#59ff7a'), MATERIAL.glow, 0.6);
    m.box(x + s * L, y - 5, z - W - 5, x + s * (L + 1.2), y - 2, z + W + 5, C.orange, MATERIAL.glow);
  });
  // The wire, a third of the way in from each end.
  m.bothSides((s) => stripe(x + s * (L - 110) - 0.4, z - W + 2, x + s * (L - 110) + 0.4, z + W - 2, C.lamp, MATERIAL.glow, 0.5));
}

function buildLand(m) {
  for (const l of LAND) {
    const at = (x, z) => [x, z, 0, 0];
    m.quad([l.x0, GROUND, l.z1], [l.x1, GROUND, l.z1], [l.x1, GROUND, l.z0], [l.x0, GROUND, l.z0], C.land, MATERIAL.ground, [at(l.x0, l.z1), at(l.x1, l.z1), at(l.x1, l.z0), at(l.x0, l.z0)]);
    const inside = [(l.x0 + l.x1) / 2, 0, (l.z0 + l.z1) / 2];
    const p = [[l.x0, l.z0], [l.x1, l.z0], [l.x1, l.z1], [l.x0, l.z1]];
    for (let i = 0; i < 4; i += 1) {
      const [a, b] = [p[i], p[(i + 1) % 4]];
      m.facing([a[0], -6, a[1]], [b[0], -6, b[1]], [b[0], GROUND, b[1]], [a[0], GROUND, a[1]], inside, C.quay);
    }
  }
  buildRoads(m, ROADS.slice(0, LOW_CITY.roads));
}

function buildRoads(m, roads) {
  for (const r of roads) {
    const alongZ = r.x0 === r.x1;
    const long = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
    const h = r.width / 2;
    const y = GROUND + (alongZ ? 0.5 : 0.35);
    const uv = [[0, -h, h, long], [long, -h, h, long], [long, h, h, long], [0, h, h, long]];
    if (alongZ) m.quad([r.x0 - h, y, r.z0], [r.x0 - h, y, r.z1], [r.x0 + h, y, r.z1], [r.x0 + h, y, r.z0], C.deck, MATERIAL.road, uv);
    else m.quad([r.x0, y, r.z0 + h], [r.x1, y, r.z0 + h], [r.x1, y, r.z0 - h], [r.x0, y, r.z0 - h], C.deck, MATERIAL.road, [[0, h, h, long], [long, h, h, long], [long, -h, h, long], [0, -h, h, long]]);
  }
}

/** Main cables in straight low-poly sags, hangers, and the lamps strung along them. */
function buildBridgeCables(m) {
  const towers = [395, 915];
  const top = 212;
  const spans = [[190, 60, towers[0], top, 0], [towers[0], top, towers[1], top, 138], [towers[1], top, 1120, 60, 0]];
  m.bothSides((s) => {
    const x = -95 + s * 15;
    for (const [z0, y0, z1, y1, sag] of spans) {
      const n = 14;
      const at = (i) => {
        const t = i / n;
        return [x, mix(y0, y1, t) - sag * 4 * t * (1 - t) - (sag === 0 ? 26 * 4 * t * (1 - t) : 0), mix(z0, z1, t)];
      };
      for (let i = 0; i < n; i += 1) {
        const a = at(i);
        m.beam(a, at(i + 1), 1.1, C.steelLight);
        if (a[1] > 64) m.beam([x, 60, a[2]], a, 0.35, C.steelLight);
        m.box(a[0] - 1.2, a[1] + 0.8, a[2] - 1.2, a[0] + 1.2, a[1] + 3.2, a[2] + 1.2, C.lamp, MATERIAL.glow);
      }
    }
  });
}

/** Signs read off a texture of neon words; a dark board sits behind each. */
function buildSigns(m) {
  for (const g of SIGNS) {
    const tall = g.h > g.w;
    const k = g.word % 8;
    const [u0, v0, u1, v1] = tall ? [k / 8, 0, (k + 1) / 8, 0.5] : [(k % 4) / 4, 0.5 + Math.floor(k / 4) * 0.25, ((k % 4) + 1) / 4, 0.75 + Math.floor(k / 4) * 0.25];
    const hw = g.w / 2;
    const hh = g.h / 2;
    const uv = [[u0, v1, 0, 0], [u1, v1, 0, 0], [u1, v0, 0, 0], [u0, v0, 0, 0]];
    if (g.axis === 'blade') {
      // Hung out over the avenue on two arms, and lit on both faces for pilots coming either way.
      m.box(g.x - hw - 1, g.y - hh - 1, g.z - 0.8, g.x + hw + 1, g.y + hh + 1, g.z + 0.8, C.dark);
      for (const y of [g.y - hh * 0.7, g.y + hh * 0.7]) m.box(g.x - g.side * (hw + 4), y - 0.6, g.z - 0.6, g.x, y + 0.6, g.z + 0.6, C.metal);
      for (const s of [-1, 1]) {
        const z = g.z + s * 1.1;
        m.quad([g.x - s * hw, g.y - hh, z], [g.x + s * hw, g.y - hh, z], [g.x + s * hw, g.y + hh, z], [g.x - s * hw, g.y + hh, z], C.white, MATERIAL.sign, uv);
      }
    } else if (g.axis === 'z') {
      m.box(g.x - hw - 1, g.y - hh - 1, g.z - 0.6, g.x + hw + 1, g.y + hh + 1, g.z + 0.5, C.dark);
      m.quad([g.x - hw, g.y - hh, g.z + 0.9], [g.x + hw, g.y - hh, g.z + 0.9], [g.x + hw, g.y + hh, g.z + 0.9], [g.x - hw, g.y + hh, g.z + 0.9], C.white, MATERIAL.sign, uv);
    } else {
      const x = g.x + g.side * 0.9;
      m.box(g.x - 0.6, g.y - hh - 1, g.z - hw - 1, g.x + 0.6, g.y + hh + 1, g.z + hw + 1, C.dark);
      const d = g.side * hw;
      m.quad([x, g.y - hh, g.z + d], [x, g.y - hh, g.z - d], [x, g.y + hh, g.z - d], [x, g.y + hh, g.z + d], C.white, MATERIAL.sign, uv);
    }
  }
}

/** Two rings of faceted hills, broken to the south-west where the harbour meets the sea and the sun. */
function buildRidges(m, r) {
  for (const [radius, high, colour] of [[4700, 330, C.ridge], [5900, 620, C.ridgeFar]]) {
    const n = 90;
    let last = null;
    for (let i = 0; i <= n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const toSea = Math.max(0, -Math.cos(a + 0.75));
      const y = high * (0.35 + r.next() * 0.75) * Math.max(0.04, 1 - Math.pow(toSea, 3) * 1.25);
      const p = [Math.cos(a) * radius, y, Math.sin(a) * radius];
      if (last) {
        const foot = (q) => [q[0] * 0.86, -4, q[2] * 0.86];
        m.facing(foot(last), foot(p), p, last, [p[0] * 2, -900, p[2] * 2], colour);
      }
      last = p;
    }
  }
}

/** Few faces each, because there are hundreds: five-sided trees, two-box traffic lights, flat shining rails. */
export function buildLowCityMesh() {
  const m = createMeshBuilder();
  const r = createRandom(78);
  buildRoads(m, ROADS.slice(LOW_CITY.roads));
  for (const b of BOXES.slice(LOW_CITY.boxes)) DRESS[b.kind](m, b, r);
  lightLamps(m, LAMPS.slice(LOW_CITY.lamps));
  TREES.forEach((t, i) => m.drum(t.x, t.z, GROUND, GROUND + t.high, t.high * 0.36, 0.3, 5, i % 3 ? C.leaf : C.leafDark));
  for (const s of SIGNALS) {
    m.box(s.x - 0.5, GROUND, s.z - 0.5, s.x + 0.5, 14, s.z + 0.5, C.metal);
    m.box(s.x - 1.5, 12, s.z - 1.5, s.x + 1.5, 16, s.z + 1.5, s.green ? C.green : C.red, MATERIAL.glow);
  }
  for (const r of RAILS) {
    const y = GROUND + 0.3;
    m.quad([r.x0, y, r.z + 4.5], [r.x1, y, r.z + 4.5], [r.x1, y, r.z - 4.5], [r.x0, y, r.z - 4.5], C.ballast);
    for (const d of [-2.4, 2.4]) m.quad([r.x0, y + 0.3, r.z + d + 0.5], [r.x1, y + 0.3, r.z + d + 0.5], [r.x1, y + 0.3, r.z + d - 0.5], [r.x0, y + 0.3, r.z + d - 0.5], C.rail);
  }
  return m.finish();
}

const lightLamps = (m, lamps) => {
  for (const l of lamps) m.box(l.x - 1.6, l.y - 1.8, l.z - 1.6, l.x + 1.6, l.y + 1.8, l.z + 1.6, LAMP_COLOURS[l.colour], MATERIAL.glow);
};

/** The loose things on a kerb that a sliding jet takes with it; each turns about its own middle. */
export function buildStreetFurniture() {
  const light = createMeshBuilder();
  light.box(-0.3, -4, -0.3, 0.3, 2, 0.3, C.metal);
  light.box(-0.9, 1.4, -0.7, 0.9, 5.4, 0.7, C.dark);
  [[4.6, C.red], [3.4, C.lamp], [2.2, rgb('#59ff7a')]].forEach(([y, colour]) => light.box(-0.5, y - 0.45, -0.95, 0.5, y + 0.45, 0.95, colour, MATERIAL.glow));
  const post = createMeshBuilder();
  post.box(-0.25, -4, -0.25, 0.25, 2, 0.25, C.white);
  post.box(-2.4, 1.6, -0.3, 2.4, 4.2, 0.3, C.orange);
  post.box(-1.9, 2.5, -0.5, 1.9, 3.3, 0.5, C.white);
  return { trafficLight: light.withOutlineDirections(), roadSign: post.withOutlineDirections() };
}

export function buildCityMesh() {
  const m = createMeshBuilder();
  const r = createRandom(77);
  buildLand(m);
  for (const b of BOXES.slice(0, LOW_CITY.boxes)) (DRESS[b.kind] ?? DRESS.shed)(m, b, r);
  for (const d of DRUMS) {
    const colour = d.kind === 'depot' ? C.white : d.kind === 'lighthouse' ? C.white : C.steel;
    m.drum(d.x, d.z, d.y0, d.y1, d.r, d.r1, 14, colour, 0, d.kind === 'depot' ? C.orange : C.dark);
    if (d.kind === 'depot') m.drum(d.x, d.z, 16, 20, d.r + 0.8, d.r + 0.8, 14, C.orange, MATERIAL.glow);
    else m.drum(d.x, d.z, d.y1 - 16, d.y1 - 8, d.r1 + 1.6, d.r1 + 1, 14, C.red);
  }
  buildBridgeCables(m);
  buildSigns(m);
  lightLamps(m, LAMPS.slice(0, LOW_CITY.lamps));
  buildRidges(m, r);
  return m.finish();
}

/** Neon words for the signs: shops and houses of Port Vesper, drawn once to a canvas. */
export function paintSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = '#080a14';
  g.fillRect(0, 0, 1024, 1024);
  const inks = ['#ff4fa8', '#3ef5e4', '#ffb83d', '#a873ff', '#6bff8c', '#ff6a3d', '#5bb6ff', '#ffe25b'];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const glowText = (text, x, y, size, ink) => {
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    g.shadowColor = ink;
    g.shadowBlur = 16;
    g.fillStyle = ink;
    g.fillText(text, x, y);
    g.shadowBlur = 0;
    g.lineWidth = 2;
    g.strokeStyle = '#ffffff';
    g.globalAlpha = 0.55;
    g.strokeText(text, x, y);
    g.globalAlpha = 1;
  };
  ['NOODLE', 'VESPER', 'EELS!', 'HOTEL', 'RADIO', 'TEA 24', 'LUCKY', 'TRAMS'].forEach((word, k) => {
    const ink = inks[k];
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.strokeRect(k * 128 + 10, 10, 108, 492);
    [...word].forEach((ch, i) => glowText(ch, k * 128 + 64, 256 + (i - (word.length - 1) / 2) * 78, 72, ink));
  });
  ['LANTERN', 'KINGFISH', 'DYNAMO', 'OYSTERS', 'PAWN', 'THE GULL', 'BATHS', 'MOTORS'].forEach((word, k) => {
    const x = (k % 4) * 256;
    const y = 512 + Math.floor(k / 4) * 256;
    g.strokeStyle = inks[(k + 3) % 8];
    g.lineWidth = 8;
    g.strokeRect(x + 12, y + 12, 232, 232);
    g.save();
    g.translate(x + 128, y + 128);
    g.scale(1, 2.2);
    glowText(word, 0, 0, Math.min(62, 300 / word.length), inks[(k + 3) % 8]);
    g.restore();
  });
  return canvas;
}

export const districtPins = () => DISTRICTS.map((d) => ({ ...d, pos: [d.x, 120, d.z] }));
