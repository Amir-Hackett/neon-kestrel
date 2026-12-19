// The Kestrel, modelled panel by panel: a wide wedge body, raked box intakes, two round engines low at
// the back, straight swept wings with square tips, leaning twin fins, a long gold two-seat canopy and a
// falcon's face. Nose is -z, right wing +x. One unit is a metre.
import { createMeshBuilder, FLOATS, MATERIAL, rgb } from './low-poly-mesh-builder.js';
import { PIECES } from './crashes-that-break-the-jet-apart.js';

const PAINT = {
  slate: rgb('#33475f'), slateLight: rgb('#45607d'), slateDark: rgb('#22303f'), belly: rgb('#2a394b'),
  orange: rgb('#d9641e'), cream: rgb('#f0dfb8'), dark: rgb('#151b26'), yellow: rgb('#f4b81e'),
  gold: rgb('#f2a71c'), metal: rgb('#4a535f'), metalDark: rgb('#2a2f38'), teal: rgb('#17b9a6'),
  red: rgb('#ff2b2b'), green: rgb('#2bff6a'), white: rgb('#a6f7ea'),
};

/** An eight-cornered body section: flat top, hard chines at the widest point, flat belly. */
const wedge = (half, top, chine, bottom, deck = 0.55) => [
  [half * deck, top], [half, chine], [half * 0.92, chine - 0.25], [half * 0.6, bottom],
  [-half * 0.6, bottom], [-half * 0.92, chine - 0.25], [-half, chine], [-half * deck, top],
];

function buildNose(m) {
  m.loft([
    { z: -11.4, ring: wedge(0.07, -0.12, -0.16, -0.22) },
    { z: -8.9, ring: wedge(0.66, 0.32, -0.05, -0.55) },
  ], PAINT.dark);
  m.loft([{ z: -8.9, ring: wedge(0.69, 0.35, -0.05, -0.58) }, { z: -8.35, ring: wedge(0.82, 0.47, -0.02, -0.66) }], PAINT.yellow);
  // Cream cheeks under the cockpit, slate above them.
  m.loft([
    { z: -8.35, ring: wedge(0.8, 0.46, -0.02, -0.65) },
    { z: -5.6, ring: wedge(1.24, 0.74, 0.02, -0.9) },
  ], (k, i) => ([1, 2, 5, 4].includes(i) ? PAINT.cream : i === 3 ? PAINT.belly : PAINT.slate));
  m.loft([
    { z: -5.6, ring: wedge(1.24, 0.74, 0.02, -0.9) },
    { z: -2.4, ring: wedge(1.62, 0.95, 0.08, -1.02) },
  ], (k, i) => ([3].includes(i) ? PAINT.belly : i === 7 ? PAINT.slateLight : PAINT.slate));
  // One dark slash down each cheek, behind the eye.
  m.bothSides((s) => {
    m.block([
      [s * 0.98, 0.3, -7.3], [s * 1.04, 0.3, -6.8], [s * 1.16, -0.1, -6.35], [s * 1.1, -0.1, -6.95],
      [s * 0.84, 0.3, -7.3], [s * 0.9, 0.3, -6.8], [s * 0.96, -0.5, -5.95], [s * 0.9, -0.5, -6.6],
    ], PAINT.dark);
  });
}

function buildBody(m) {
  m.loft([
    { z: -2.4, ring: wedge(1.62, 0.95, 0.08, -1.02) },
    { z: 0.4, ring: wedge(2.5, 1.0, 0.1, -1.0, 0.6) },
    { z: 5.2, ring: wedge(2.85, 0.92, 0.1, -0.9, 0.66) },
    { z: 7.9, ring: wedge(2.3, 0.62, 0.05, -0.62, 0.7) },
  ], (k, i) => (i === 3 ? PAINT.belly : i === 7 ? PAINT.slateLight : i === 0 || i === 6 ? PAINT.slate : PAINT.slateDark));
  // The burnt-orange spine, from the canopy to the tail.
  m.loft([
    { z: -1.5, ring: [[0.5, 0.95], [0.34, 1.62], [-0.34, 1.62], [-0.5, 0.95]] },
    { z: 2.6, ring: [[0.52, 0.95], [0.3, 1.42], [-0.3, 1.42], [-0.52, 0.95]] },
    { z: 8.7, ring: [[0.34, 0.5], [0.14, 0.86], [-0.14, 0.86], [-0.34, 0.5]] },
  ], PAINT.orange);
  // Panel lines and grilles: thin dark strips a hand above the skin.
  m.bothSides((s) => {
    for (const z of [0.9, 3.2, 5.6]) m.box(s * 0.62, 0.97, z, s * 1.6, 1.015, z + 0.09, PAINT.dark);
    for (let k = 0; k < 4; k += 1) m.box(s * 0.75, 0.96, 4.0 + k * 0.28, s * 1.35, 1.02, 4.12 + k * 0.28, PAINT.dark);
    m.box(s * 1.62, 0.9, 0.6, s * 1.7, 0.99, 5.2, PAINT.dark);
  });
}

/** Big raked box intakes: the top lip leads, the mouth is black inside. */
function buildIntakes(m) {
  m.bothSides((s) => {
    const inner = s * 1.42;
    const outer = s * 2.62;
    m.block([
      [inner, 0.74, -4.5], [outer, 0.62, -4.2], [outer, -1.02, -2.9], [inner, -1.14, -3.1],
      [inner, 0.98, 1.2], [outer, 0.78, 1.2], [outer, -1.0, 1.2], [inner, -1.05, 1.2],
    ], PAINT.slate);
    m.block([
      [inner + s * 0.12, 0.6, -4.55], [outer - s * 0.12, 0.5, -4.28], [outer - s * 0.12, -0.9, -3.04], [inner + s * 0.12, -1.0, -3.2],
      [inner + s * 0.12, 0.5, -4.1], [outer - s * 0.12, 0.4, -3.9], [outer - s * 0.12, -0.8, -2.7], [inner + s * 0.12, -0.9, -2.8],
    ], PAINT.dark);
    m.block([
      [inner, 0.78, -4.75], [outer, 0.66, -4.45], [outer, 0.58, -4.45], [inner, 0.66, -4.75],
      [inner, 0.84, -3.9], [outer, 0.72, -3.7], [outer, 0.6, -3.7], [inner, 0.7, -3.9],
    ], PAINT.orange);
  });
}

/** A long two-seat canopy in gold glass, with dark frames. */
function buildCanopy(m) {
  const hoop = (z, half, base, top) => ({ z, ring: [[half, base], [half * 0.94, (base + top) / 2 + 0.06], [half * 0.5, top], [-half * 0.5, top], [-half * 0.94, (base + top) / 2 + 0.06], [-half, base]] });
  const bows = [hoop(-7.3, 0.3, 0.56, 0.62), hoop(-6.2, 0.66, 0.64, 1.32), hoop(-4.4, 0.78, 0.78, 1.86), hoop(-2.9, 0.74, 0.86, 1.88), hoop(-1.3, 0.48, 0.94, 1.6)];
  m.loft(bows, PAINT.gold, MATERIAL.glass);
  const frame = (z, half, base, top) => {
    const a = hoop(z - 0.07, half * 1.04, base, top + 0.04);
    const b = hoop(z + 0.07, half * 1.04, base, top + 0.04);
    m.loft([a, b], PAINT.dark);
  };
  frame(-6.15, 0.67, 0.64, 1.34);
  frame(-4.35, 0.78, 0.78, 1.87);
  frame(-2.85, 0.74, 0.86, 1.89);
}

const wingBands = [
  { to: 0.16, colour: PAINT.slateLight }, { to: 0.66, colour: PAINT.slate }, { to: 0.78, colour: PAINT.orange },
  { to: 0.88, colour: PAINT.cream }, { to: 1, colour: PAINT.dark },
];

/** Straight, flat, swept wings with square-cut tips; every edge is one line from root to tip. */
function buildWings(m) {
  m.bothSides((s) => {
    m.blade([s * 2.4, 0.12, -1.9], [s * 2.4, 0.12, 4.9], [s * 9.0, 0.12, 3.5], [s * 9.0, 0.12, 5.5], 0.42, 0.16, wingBands);
    m.box(s * 3.2, 0.2, 4.2, s * 6.4, 0.3, 4.3, PAINT.dark);
    m.box(s * 4.6, 0.22, 1.3, s * 4.7, 0.32, 4.4, PAINT.dark);
    m.box(s * 8.82, 0.02, 3.35, s * 9.14, 0.3, 4.15, s < 0 ? PAINT.red : PAINT.green, MATERIAL.glow);
    // Dart rails.
    for (const x of [4.1, 6.0]) m.box(s * (x - 0.1), -0.28, 1.0, s * (x + 0.1), 0.06, 3.4, PAINT.slateDark);
  });
}

function buildTail(m) {
  m.bothSides((s) => {
    const fin = [
      { to: 0.56, colour: PAINT.slate }, { to: 0.7, colour: PAINT.orange }, { to: 0.83, colour: PAINT.cream }, { to: 1, colour: PAINT.dark },
    ];
    m.blade([s * 2.0, 0.6, 3.5], [s * 2.0, 0.6, 8.1], [s * 3.45, 5.0, 7.2], [s * 3.45, 5.0, 9.0], 0.36, 0.14, fin);
    // Flat straight-edged tailplanes.
    m.blade([s * 2.2, -0.02, 6.2], [s * 2.2, -0.02, 9.1], [s * 5.7, -0.02, 8.6], [s * 5.7, -0.02, 9.9], 0.24, 0.1, [{ to: 0.74, colour: PAINT.slate }, { to: 1, colour: PAINT.orange }]);
  });
}

function buildCanards(m) {
  m.bothSides((s) => m.blade([s * 1.2, 0.36, -5.7], [s * 1.2, 0.36, -4.1], [s * 3.3, 0.36, -4.0], [s * 3.3, 0.36, -3.2], 0.16, 0.08, [{ to: 0.7, colour: PAINT.slateLight }, { to: 1, colour: PAINT.cream }]));
}

/** Two large round engines, low at the back, inside dark petals. */
function buildEngines(m) {
  m.bothSides((s) => {
    const x = s * 1.36;
    const ring = (z, r) => ({ z, ring: m.circle(r, 14, -0.28, x) });
    m.loft([ring(3.4, 1.12), ring(7.6, 1.24)], PAINT.slateDark, MATERIAL.paint, { capEnd: false });
    m.loft([ring(7.6, 1.3), ring(8.1, 1.3)], PAINT.orange, MATERIAL.paint, { capEnd: false });
    m.loft([ring(8.1, 1.24), ring(9.9, 0.98)], (k, i) => (i % 2 ? PAINT.metal : PAINT.metalDark), MATERIAL.metal, { capStart: false, capEnd: false });
    m.loft([ring(9.5, 0.96), ring(9.52, 0.92)], PAINT.dark, MATERIAL.metal);
  });
}

/** The heat inside the nozzles: there only while the engines burn, gone the moment the tanks run dry. */
export function buildEmbers() {
  const m = createMeshBuilder();
  m.bothSides((s) => {
    const ring = (z, r) => ({ z, ring: m.circle(r, 14, -0.28, s * 1.36) });
    m.loft([ring(9.6, 0.94), ring(9.62, 0.9)], rgb('#0a5f5a'), MATERIAL.glow);
    m.loft([ring(9.66, 0.62), ring(9.7, 0.58)], PAINT.teal, MATERIAL.glow);
    m.loft([ring(9.73, 0.3), ring(9.78, 0.26)], PAINT.white, MATERIAL.glow);
  });
  return m.finish();
}

export function buildKestrel() {
  const m = createMeshBuilder();
  buildNose(m);
  buildIntakes(m);
  buildBody(m);
  buildCanopy(m);
  buildWings(m);
  buildTail(m);
  buildCanards(m);
  buildEngines(m);
  return m.withOutlineDirections();
}

/** The same panels as the whole jet, in the nine pieces a crash leaves. */
export function buildKestrelParts() {
  const piece = (name, side, ...builders) => {
    const m = createMeshBuilder();
    const half = side ? { ...m, bothSides: (part) => part(side) } : m;
    for (const build of builders) build(half);
    const data = m.withOutlineDirections();
    const middle = PIECES[name];
    for (let i = 0; i < data.length; i += FLOATS) for (let k = 0; k < 3; k += 1) data[i + k] -= middle[k];
    return data;
  };
  return {
    partBody: piece('partBody', 0, buildBody, buildIntakes), partNose: piece('partNose', 0, buildNose, buildCanards), partCanopy: piece('partCanopy', 0, buildCanopy),
    partWingL: piece('partWingL', -1, buildWings), partWingR: piece('partWingR', 1, buildWings),
    partFinL: piece('partFinL', -1, buildTail), partFinR: piece('partFinR', 1, buildTail),
    partEngineL: piece('partEngineL', -1, buildEngines), partEngineR: piece('partEngineR', 1, buildEngines),
  };
}

/** One homing dart with its orange tip; hung under the wing while any are left, then flown. */
export function buildDart() {
  const m = createMeshBuilder();
  m.loft([{ z: -1.9, ring: m.circle(0.02, 6) }, { z: -1.2, ring: m.circle(0.19, 6) }], PAINT.orange);
  m.loft([{ z: -1.2, ring: m.circle(0.19, 6) }, { z: 1.5, ring: m.circle(0.19, 6) }], PAINT.cream);
  for (const [x, y] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) m.blade([0, 0, 0.7], [0, 0, 1.5], [x, y, 1.2], [x, y, 1.6], 0.08, 0.05, [{ to: 1, colour: PAINT.orange }]);
  return m.withOutlineDirections();
}
/** Where the darts hang, in the order they are fired from last to first. */
export const DART_RAILS = [[-4.1, -0.5, 2.1], [4.1, -0.5, 2.1], [-6.0, -0.5, 2.4], [6.0, -0.5, 2.4]];

export function buildLandingGear() {
  const m = createMeshBuilder();
  for (const [x, z] of [[0, -5.2], [-2.1, 2.6], [2.1, 2.6]]) {
    m.beam([x, -0.7, z], [x, -1.9, z + 0.3], 0.1, PAINT.metal);
    m.box(x - 0.2, -2.4, z - 0.15, x + 0.2, -1.6, z + 0.75, PAINT.dark);
  }
  return m.withOutlineDirections();
}

/** Burner flame: two straight-edged teal cones, stretched by the throttle. */
export function buildFlames() {
  const m = createMeshBuilder();
  m.bothSides((s) => {
    const ring = (z, r) => ({ z, ring: m.circle(r, 10, -0.28, s * 1.36) });
    m.loft([ring(0, 0.86), ring(0.28, 0.7), ring(1, 0.03)], PAINT.teal, MATERIAL.glow);
    m.loft([ring(0.02, 0.42), ring(0.62, 0.03)], rgb('#b8fff2'), MATERIAL.glow);
  });
  return m.finish();
}
