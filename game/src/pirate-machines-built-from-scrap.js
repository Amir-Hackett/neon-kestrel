// Models for the Gutterwind Gang's scrap-built machines, Shrike's forward-swept jet, the Tollkeeper
// airship and the people who need protecting. Same plates, bands and ink as the Kestrel.
import { createMeshBuilder, MATERIAL, rgb } from './low-poly-mesh-builder.js';

const SCRAP = {
  rust: rgb('#d2572f'), plum: rgb('#8b3d93'), mustard: rgb('#f2b431'), bone: rgb('#f6ead0'), iron: rgb('#62627c'), dark: rgb('#2a2538'),
  crimson: rgb('#e3243f'), black: rgb('#4b1c3a'), acid: rgb('#c8ff3d'), hot: rgb('#ff5b2e'), pink: rgb('#ff3d81'),
  white: rgb('#eef2f2'), mint: rgb('#34d1a6'), tram: rgb('#e8b02b'), tramRed: rgb('#a8322a'), glass: rgb('#ffd78a'), canvas: rgb('#a8603f'), canvasLight: rgb('#cf8250'),
  brass: rgb('#eeb040'), bag: rgb('#6d2a68'), smoke: rgb('#4a4454'),
};
const paint = (build) => {
  const m = createMeshBuilder();
  build(m);
  return m.withOutlineDirections();
};
const hull = (m, half, high, y) => [[half * 0.6, y + high], [half, y + high * 0.2], [half * 0.7, y - high], [-half * 0.7, y - high], [-half, y + high * 0.2], [-half * 0.6, y + high]];

const drone = () => paint((m) => {
  m.loft([{ z: -1.6, ring: m.circle(0.9, 8) }, { z: 0, ring: m.circle(2.2, 8) }, { z: 1.8, ring: m.circle(1.2, 8) }], (k, i) => (i % 2 ? SCRAP.plum : SCRAP.rust));
  m.loft([{ z: -2.0, ring: m.circle(0.7, 8) }, { z: -1.5, ring: m.circle(0.95, 8) }], SCRAP.acid, MATERIAL.glow);
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    m.beam([x * 1.2, y * 1.0, 0], [x * 3.6, y * 2.6, 0.6], 0.24, SCRAP.iron);
    m.loft([{ z: -0.6, ring: m.circle(1.1, 8, y * 2.6, x * 3.6) }, { z: 1.4, ring: m.circle(0.9, 8, y * 2.6, x * 3.6) }], SCRAP.mustard);
  }
  m.loft([{ z: -2.2, ring: m.circle(0.2, 5, -2.4) }, { z: 0.5, ring: m.circle(0.5, 5, -2.0) }], SCRAP.hot, MATERIAL.glow);
});

const glider = () => paint((m) => {
  m.loft([{ z: -5.4, ring: hull(m, 0.7, 0.6, -0.4) }, { z: -2.5, ring: hull(m, 1.8, 1.7, 0) }, { z: 1.8, ring: hull(m, 1.7, 1.6, 0) }, { z: 8, ring: hull(m, 0.35, 0.4, 0.8) }], (k, i) => (k === 1 && i % 3 === 0 ? SCRAP.mustard : k === 2 ? SCRAP.plum : SCRAP.crimson));
  m.loft([{ z: -4.6, ring: hull(m, 0.8, 0.5, 0.7) }, { z: -1.6, ring: hull(m, 1.3, 0.8, 1.3) }], SCRAP.glass, MATERIAL.glass);
  m.blade([0, 0.8, 6.2], [0, 0.8, 8.4], [0, 4.2, 7.8], [0, 4.2, 9], 0.3, 0.12, [{ to: 0.6, colour: SCRAP.crimson }, { to: 1, colour: SCRAP.bone }]);
  m.bothSides((s) => {
    m.blade([s * 1.4, 0.2, -1.4], [s * 1.4, 0.2, 1.4], [s * 7.2, 0.8, -0.2], [s * 7.2, 0.8, 1.4], 0.34, 0.14, [{ to: 0.55, colour: SCRAP.plum }, { to: 0.8, colour: SCRAP.mustard }, { to: 1, colour: SCRAP.dark }]);
    m.box(s * 1.5, -1.3, -3.4, s * 2.0, -0.8, -0.8, SCRAP.iron);
    m.box(s * 1.55, -1.25, -3.6, s * 1.95, -0.85, -3.4, SCRAP.hot, MATERIAL.glow);
  });
  m.beam([0, 1.5, 0], [0, 3.6, 0], 0.22, SCRAP.iron);
});

const rotor = () => paint((m) => {
  for (const a of [0, Math.PI / 2]) {
    const d = [Math.cos(a), Math.sin(a)];
    m.block([[d[0] * 8 - d[1] * 0.4, 0, d[1] * 8 + d[0] * 0.4], [d[0] * 8 + d[1] * 0.4, 0, d[1] * 8 - d[0] * 0.4], [d[0] * 8 + d[1] * 0.4, 0.12, d[1] * 8 - d[0] * 0.4], [d[0] * 8 - d[1] * 0.4, 0.12, d[1] * 8 + d[0] * 0.4],
      [-d[0] * 8 - d[1] * 0.4, 0, -d[1] * 8 + d[0] * 0.4], [-d[0] * 8 + d[1] * 0.4, 0, -d[1] * 8 - d[0] * 0.4], [-d[0] * 8 + d[1] * 0.4, 0.12, -d[1] * 8 - d[0] * 0.4], [-d[0] * 8 - d[1] * 0.4, 0.12, -d[1] * 8 + d[0] * 0.4]], SCRAP.bone);
  }
});

const tug = () => paint((m) => {
  m.loft([{ z: -4.5, ring: hull(m, 1.6, 1.4, 0) }, { z: 3.5, ring: hull(m, 2.2, 2.0, 0) }, { z: 6, ring: hull(m, 1.0, 1.0, 0.2) }], (k, i) => (i % 2 ? SCRAP.mustard : SCRAP.dark));
  m.loft([{ z: -4.4, ring: hull(m, 1.1, 0.7, 1.3) }, { z: -1.8, ring: hull(m, 1.5, 0.9, 1.8) }], SCRAP.glass, MATERIAL.glass);
  m.drum(0, 0.5, -4.2, -1.6, 1.5, 1.5, 10, SCRAP.iron);
  m.beam([0, 1.8, 0], [0, 3.6, 0], 0.3, SCRAP.iron);
  m.box(-0.6, -2.2, 5.6, 0.6, -1.4, 6.4, SCRAP.hot, MATERIAL.glow);
});

const blimp = () => paint((m) => {
  const bag = [[-36, 1], [-31, 6.5], [-20, 11.4], [0, 13], [18, 11.6], [32, 6.4], [38, 1.5]].map(([z, r]) => ({ z, ring: m.circle(r, 12) }));
  m.loft(bag, (k, i) => ((i + k) % 4 === 0 ? SCRAP.mustard : i % 2 ? SCRAP.canvas : SCRAP.canvasLight));
  m.box(-3.4, -18.5, -13, 3.4, -13.2, 10, SCRAP.iron);
  m.box(-3.6, -16.8, -12, 3.6, -15.2, 8, SCRAP.glass, MATERIAL.glow);
  m.bothSides((s) => {
    m.blade([s * 5, 0, 24], [s * 3, 0, 37], [s * 17, 0, 34], [s * 17, 0, 40], 0.8, 0.4, [{ to: 0.7, colour: SCRAP.plum }, { to: 1, colour: SCRAP.bone }]);
    m.loft([{ z: -4, ring: m.circle(2, 8, -14, s * 7) }, { z: 2, ring: m.circle(1.4, 8, -14, s * 7) }], SCRAP.rust);
  });
  for (const y of [1, -1]) m.blade([0, y * 5, 24], [0, y * 3, 37], [0, y * 17, 34], [0, y * 17, 40], 0.8, 0.4, [{ to: 0.7, colour: SCRAP.plum }, { to: 1, colour: SCRAP.bone }]);
});

const flak = () => paint((m) => {
  m.box(-4, -5, -7, 4, -2.2, 7, SCRAP.rust);
  m.loft([{ z: -3, ring: hull(m, 2.6, 1.6, -0.6) }, { z: 3.4, ring: hull(m, 3.2, 2.0, -0.4) }], (k, i) => (i % 2 ? SCRAP.mustard : SCRAP.dark));
  m.bothSides((s) => {
    m.beam([s * 1.1, 0.3, -2], [s * 1.1, 3.6, -9], 0.32, SCRAP.iron);
    m.box(s * 1.1 - 0.5, 3.3, -9.6, s * 1.1 + 0.5, 4.1, -8.8, SCRAP.hot, MATERIAL.glow);
  });
});

const dish = () => paint((m) => {
  m.loft([{ z: -2.4, ring: m.circle(5.4, 10) }, { z: 0.2, ring: m.circle(3.2, 10) }, { z: 1.4, ring: m.circle(1.2, 10) }], (k, i) => (i % 2 ? SCRAP.bone : SCRAP.crimson));
  m.beam([0, 0, 1], [0, 0, 10], 0.5, SCRAP.iron);
  m.beam([0, 0, 0], [0, 0, -4.4], 0.3, SCRAP.iron);
  m.box(-0.8, -0.8, -5.4, 0.8, 0.8, -4, SCRAP.pink, MATERIAL.glow);
});

/** Shrike's jet: thin, black and crimson, wings swept forward like a drawn knife. */
const shrike = () => paint((m) => {
  const body = (h, t, b) => [[h * 0.4, t], [h, 0], [h * 0.4, b], [-h * 0.4, b], [-h, 0], [-h * 0.4, t]];
  m.loft([{ z: -12.5, ring: body(0.06, 0.06, -0.06) }, { z: -6, ring: body(1.0, 0.7, -0.6) }, { z: 3, ring: body(1.8, 1.0, -0.9) }, { z: 8, ring: body(1.3, 0.8, -0.8) }], (k, i) => (k === 0 ? SCRAP.crimson : i === 5 ? SCRAP.crimson : SCRAP.black));
  m.loft([{ z: -6.8, ring: body(0.4, 0.75, 0.5) }, { z: -4.4, ring: body(0.75, 1.5, 0.6) }, { z: -1.4, ring: body(0.5, 1.2, 0.7) }], SCRAP.pink, MATERIAL.glass);
  m.bothSides((s) => {
    m.blade([s * 1.5, 0, 2.2], [s * 1.5, 0, 6.8], [s * 8.2, 0.2, -3.6], [s * 8.2, 0.2, -1.6], 0.4, 0.14, [{ to: 0.22, colour: SCRAP.black }, { to: 0.6, colour: SCRAP.crimson }, { to: 0.8, colour: SCRAP.bone }, { to: 1, colour: SCRAP.crimson }]);
    m.blade([s * 1.0, 0.5, 4.6], [s * 1.0, 0.5, 8], [s * 3.4, 3.6, 7.4], [s * 3.4, 3.6, 9], 0.3, 0.12, [{ to: 0.45, colour: SCRAP.crimson }, { to: 0.75, colour: SCRAP.bone }, { to: 1, colour: SCRAP.crimson }]);
    m.box(s * 7.9, 0.0, -4.2, s * 8.4, 0.4, -3.2, SCRAP.pink, MATERIAL.glow);
  });
  m.loft([{ z: 8, ring: m.circle(0.95, 10) }, { z: 9.4, ring: m.circle(0.75, 10) }], SCRAP.smoke, MATERIAL.metal);
  m.loft([{ z: 9.42, ring: m.circle(0.66, 10) }, { z: 9.5, ring: m.circle(0.6, 10) }], SCRAP.pink, MATERIAL.glow);
});

/** The Tollkeeper: 220 metres of riveted canvas with a brass jaw and a row of lit toll booths. */
const airship = () => paint((m) => {
  const bag = [[-116, 3], [-108, 14], [-88, 26], [-52, 33], [0, 35], [52, 32], [90, 21], [112, 8], [118, 3]].map(([z, r]) => ({ z, ring: m.circle(r, 14, 0, 0, 0.94) }));
  m.loft(bag, (k, i) => (k === 0 ? SCRAP.brass : k % 2 === 1 && i % 7 === 0 ? SCRAP.crimson : (i + k) % 2 ? SCRAP.plum : SCRAP.bag));
  // Lit hoops and two rows of portholes: from alongside she reads as a street with engines.
  for (const [z, r] of [[-88, 26.6], [-52, 33.6], [0, 35.6], [52, 32.6], [90, 21.6]]) m.loft([{ z: z - 0.7, ring: m.circle(r, 14, 0, 0, 0.94) }, { z: z + 0.7, ring: m.circle(r, 14, 0, 0, 0.94) }], SCRAP.hot, MATERIAL.glow);
  m.loft([{ z: -70, ring: hull(m, 7, 5, -37) }, { z: -30, ring: hull(m, 11, 7, -38) }, { z: 36, ring: hull(m, 11, 7, -38) }, { z: 64, ring: hull(m, 5, 4, -36) }], (k, i) => (i % 2 ? SCRAP.iron : SCRAP.rust));
  m.bothSides((s) => {
    for (let z = -50; z < 44; z += 9) m.box(s * 9.6, -38, z, s * 11.4, -34, z + 5, SCRAP.glass, MATERIAL.glow);
    for (const z of [-48, 44]) m.beam([s * 26, -14, z], [s * 46, -10, z], 1.4, SCRAP.iron);
    m.blade([s * 14, 0, 76], [s * 9, 0, 112], [s * 46, 0, 104], [s * 46, 0, 124], 2.4, 1, [{ to: 0.7, colour: SCRAP.crimson }, { to: 0.85, colour: SCRAP.bone }, { to: 1, colour: SCRAP.dark }]);
    for (let z = -80; z < 80; z += 16) m.box(s * 33, 8, z, s * 35.5, 10, z + 8, SCRAP.pink, MATERIAL.glow);
    for (let z = -64; z < 64; z += 7) m.box(s * 31, -9, z, s * 34.6, -5.6, z + 4, SCRAP.glass, MATERIAL.glow);
  });
  m.blade([0, 14, 70], [0, 9, 112], [0, 52, 104], [0, 52, 124], 2.4, 1, [{ to: 0.7, colour: SCRAP.crimson }, { to: 0.85, colour: SCRAP.bone }, { to: 1, colour: SCRAP.dark }]);
  // The jaw: brass teeth under the nose.
  for (let k = -3; k <= 3; k += 1) m.block([[k * 4 - 1.6, -10, -107 + Math.abs(k) * 2], [k * 4 + 1.6, -10, -107 + Math.abs(k) * 2], [k * 4 + 1.6, -10, -101], [k * 4 - 1.6, -10, -101], [k * 4, -20, -105], [k * 4 + 0.2, -20, -105], [k * 4 + 0.2, -20, -103], [k * 4, -20, -103]], SCRAP.bone);
  m.bothSides((s) => m.box(s * 8, 3, -109, s * 15, 9, -100, SCRAP.acid, MATERIAL.glow));
});

const engine = () => paint((m) => {
  m.loft([{ z: -9, ring: m.circle(4, 10) }, { z: -4, ring: m.circle(6.4, 10) }, { z: 8, ring: m.circle(5, 10) }], (k, i) => (i % 2 ? SCRAP.brass : SCRAP.rust));
  m.loft([{ z: 8, ring: m.circle(4, 10) }, { z: 9, ring: m.circle(3.6, 10) }], SCRAP.hot, MATERIAL.glow);
  for (let k = 0; k < 4; k += 1) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    m.beam([0, 0, 10], [Math.cos(a) * 12, Math.sin(a) * 12, 10], 0.7, SCRAP.bone);
  }
});
const gunDeck = () => paint((m) => {
  m.box(-6, -4, -7, 6, 3, 7, SCRAP.iron);
  m.box(-6.3, 0, -6, 6.3, 1.6, 6, SCRAP.hot, MATERIAL.glow);
  for (const x of [-3, 0, 3]) m.beam([x, -2, -6], [x, -3, -15], 0.7, SCRAP.dark);
});
const vault = () => paint((m) => {
  m.loft([{ z: -11, ring: m.circle(8, 10) }, { z: 11, ring: m.circle(8, 10) }], (k, i) => (i % 2 ? SCRAP.brass : SCRAP.mustard));
  m.box(-8.4, -2, -8, 8.4, 2, 8, SCRAP.acid, MATERIAL.glow);
  m.beam([0, 6, 0], [0, 16, 0], 3, SCRAP.iron);
});

const tram = () => paint((m) => {
  m.box(-4, -3.4, -8, 4, 3.2, 8, SCRAP.tram);
  m.box(-4.2, -3.6, -8.2, 4.2, -1.6, 8.2, SCRAP.tramRed);
  m.box(-4.15, -0.6, -7.2, 4.15, 1.8, 7.2, SCRAP.glass, MATERIAL.glow);
  for (const z of [-7.4, -3.6, 0, 3.6, 7.4]) m.box(-4.3, -0.8, z - 0.25, 4.3, 2, z + 0.25, SCRAP.tramRed);
  m.box(-3, 3.2, -6, 3, 4.2, 6, SCRAP.tramRed);
  m.beam([0, 4, 0], [0, 9, 0], 0.4, SCRAP.iron);
});
const medic = () => paint((m) => {
  m.loft([{ z: -7, ring: hull(m, 0.8, 0.7, -0.2) }, { z: -4, ring: hull(m, 1.9, 1.8, 0) }, { z: 4, ring: hull(m, 1.9, 1.8, 0) }, { z: 9, ring: hull(m, 0.5, 0.6, 1) }], (k, i) => (k === 1 && i % 3 === 1 ? SCRAP.mint : SCRAP.white));
  m.loft([{ z: -6.2, ring: hull(m, 0.9, 0.5, 0.8) }, { z: -3.4, ring: hull(m, 1.4, 0.8, 1.5) }], SCRAP.glass, MATERIAL.glass);
  m.bothSides((s) => {
    m.blade([s * 1.6, 1.6, -1.4], [s * 1.6, 1.6, 1.4], [s * 8, 1.6, -1], [s * 8, 1.6, 1.2], 0.4, 0.3, [{ to: 0.7, colour: SCRAP.white }, { to: 1, colour: SCRAP.mint }]);
    m.loft([{ z: -2.4, ring: m.circle(1.1, 8, 1.6, s * 8) }, { z: 2, ring: m.circle(0.8, 8, 1.6, s * 8) }], SCRAP.mint);
    m.box(s * 1.85, -0.5, -0.8, s * 2.1, 0.7, 2, SCRAP.mint, MATERIAL.glow);
  });
  m.blade([0, 1, 6.5], [0, 1, 9], [0, 4.4, 8.4], [0, 4.4, 9.6], 0.3, 0.14, [{ to: 1, colour: SCRAP.mint }]);
});

/** A neon target ring, one metre in radius, facing along z. */
const ring = () => {
  const m = createMeshBuilder();
  const sides = 24;
  const p = (i, r, z) => [Math.cos((i / sides) * Math.PI * 2) * r, Math.sin((i / sides) * Math.PI * 2) * r, z];
  for (let i = 0; i < sides; i += 1) {
    const wide = i % 6 === 0 ? 0.12 : 0.05;
    m.block([p(i, 1, -0.04), p(i, 1 + wide, -0.04), p(i + 1, 1 + wide, -0.04), p(i + 1, 1, -0.04), p(i, 1, 0.04), p(i, 1 + wide, 0.04), p(i + 1, 1 + wide, 0.04), p(i + 1, 1, 0.04)], [1, 1, 1], MATERIAL.glow);
  }
  return m.finish();
};

const chute = () => paint((m) => {
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const b = ((i + 1) / 8) * Math.PI * 2;
    const c = i % 2 ? SCRAP.hot : SCRAP.bone;
    m.facing([0, 4, 0], [Math.cos(a) * 3, 3, Math.sin(a) * 3], [Math.cos(b) * 3, 3, Math.sin(b) * 3], [0, 4, 0], [0, 0, 0], c);
    m.facing([Math.cos(a) * 3, 3, Math.sin(a) * 3], [Math.cos(a) * 4.4, 1, Math.sin(a) * 4.4], [Math.cos(b) * 4.4, 1, Math.sin(b) * 4.4], [Math.cos(b) * 3, 3, Math.sin(b) * 3], [0, 0, 0], c);
    if (i % 2) m.beam([Math.cos(a) * 4.4, 1, Math.sin(a) * 4.4], [0, -5, 0], 0.05, SCRAP.bone);
  }
  m.box(-0.5, -7, -0.4, 0.5, -5, 0.4, SCRAP.dark);
});

export const MODEL_MAKERS = { drone, glider, rotor, tug, blimp, flak, dish, shrike, airship, engine, gun: gunDeck, vault, tram, medic, ring, chute };
