// Port Vesper as solid things: districts, towers, canals, docks, rail yards, the Long Span bridge and
// the rooftop strip. Everything here can be hit, hidden behind or landed on; the meshes are built from
// the same lists, so what blocks a shot on screen blocks it in the rules.
import { clamp, createRandom, distance } from './vector-math.js';

export const GROUND = 4;

/** The Kestrel's hidden rooftop strip, flown east to west into the sunset. */
export const STRIP = { x: 1180, z: -1330, y: 112, halfLength: 185, halfWidth: 27, heading: 270 };

export const DISTRICTS = [
  { id: 'heights', name: 'HANGAR HEIGHTS', x: 1250, z: -1400, colour: '#ffb347' },
  { id: 'glass', name: 'THE GLASS MILE', x: -150, z: -450, colour: '#4df3e0' },
  { id: 'canals', name: 'LANTERN CANALS', x: 1330, z: -340, colour: '#ff5fa2' },
  { id: 'yards', name: 'SWITCHBACK YARDS', x: -1520, z: -740, colour: '#c9f04d' },
  { id: 'span', name: 'THE LONG SPAN', x: -95, z: 655, colour: '#ff7a3c' },
  { id: 'docks', name: 'CUTTER DOCKS', x: -450, z: 1380, colour: '#6fa8ff' },
  { id: 'mouth', name: 'HARBOUR MOUTH', x: -1900, z: 700, colour: '#b58cff' },
];
export const districtById = (id) => DISTRICTS.find((d) => d.id === id);
export const districtAt = (p) =>
  DISTRICTS.reduce((best, d) => (Math.hypot(p[0] - d.x, p[2] - d.z) < Math.hypot(p[0] - best.x, p[2] - best.z) ? d : best));

/** Landmarks the missions are written around. */
export const LANDMARKS = {
  mast: [-1560, 0, -760],
  depots: [[-960, GROUND, 1235], [-520, GROUND, 1235], [-80, GROUND, 1235]],
  hospital: [515, 0, -50],
  tramPylon: [-95, 58, 655],
  lighthouse: [-1980, GROUND, 900],
  cityHall: [-255, 0, -435],
};

/** Dry land, as flat slabs; everything else is harbour or canal. */
export const LAND = [];
/** Streets that carry moving headlights: x0, z0, x1, z1, width. */
export const ROADS = [];
/** Every solid block. Boxes keep a kind so the mesh builder can dress them. */
export const BOXES = [];
/** Round things drawn as drums: depots, chimneys, the lighthouse. Their collision is a box above. */
export const DRUMS = [];
/** Neon signs: position, facing (+-1 along x or z), size and the word they carry. */
export const SIGNS = [];
/** Small lights: lanterns, mast lamps, pier lamps. */
export const LAMPS = [];
/** Traffic lights at the quiet crossings, trees in the parks and rails in the yards: seen, never struck. */
export const SIGNALS = [];
export const TREES = [];
export const RAILS = [];

const SIGN_WORDS = 16;
const dice = createRandom(20261219);

function land(x0, z0, x1, z1) {
  LAND.push({ x0, z0, x1, z1 });
}

function box(x, z, hx, hz, y0, y1, kind, name = '', tint = 0) {
  const b = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1, kind, name, tint };
  BOXES.push(b);
  return b;
}

function sign(x, y, z, axis, side, w, h) {
  // Dealt like cards, not diced, so one street never shows the same word three times running.
  const word = (SIGNS.length * 3 + Math.floor(dice.next() * 2)) % SIGN_WORDS;
  SIGNS.push({ x, y, z, axis, side, w, h, word });
}

const TOWER_NAMES = ['THE MERIDIAN', 'HALCYON TOWER', 'THE LOOKING GLASS', 'CORVANE HOUSE', 'THE ASTERIA', 'PIKE & LOOM', 'VESPER TRUST', 'THE TALL SISTER', 'ORRERY PLACE', 'THE CANDLEWICK'];

/**
 * One glass tower: a wide foot, one or two steps back, a mast with a red lamp. `towards` is -1 or 1
 * when an avenue runs past that side; its neon then hangs out over the street.
 */
function raiseTower(x, z, tall, hx, hz, towards = 0) {
  const tint = Math.floor(dice.next() * 5);
  const name = dice.pick(TOWER_NAMES);
  const top = GROUND + tall;
  const steps = tall > 200 ? [0.5, 0.8, 1] : tall > 120 ? [0.68, 1] : [1];
  let foot = GROUND;
  steps.forEach((share, i) => {
    const roof = GROUND + tall * share;
    const slim = 1 - i * 0.2;
    box(x, z, hx * slim, hz * slim, foot, roof, 'tower', name, tint);
    foot = roof;
  });
  if (tall > 150) {
    const mast = dice.range(26, 54);
    box(x, z, 2, 2, top, top + mast, 'spire', name);
    LAMPS.push({ x, y: top + mast + 2, z, colour: 'red' });
  }
  const signHigh = Math.min(tall * 0.36, dice.range(48, 84));
  const y = GROUND + tall * steps[0] - signHigh * 0.5 - 8;
  if (towards) sign(x + towards * (hx + 10), y, z + dice.range(-18, 18), 'blade', towards, 16, signHigh);
  else if (dice.next() < 0.5) sign(x, y, z + hz + 1.5, 'z', 1, 15, signHigh);
}

/** Downtown is tallest round City Hall, and nowhere along its avenues lower than a jet wants to fly. */
function buildTower(x, z, towards) {
  const core = Math.hypot(x + 150, z + 450);
  const tall = 96 + 190 * Math.exp(-(core * core) / (480 * 480)) * dice.range(0.75, 1.2) + dice.range(0, 70);
  raiseTower(x, z, tall, dice.range(33, 43), dice.range(33, 43), towards);
}

/** Downtown: towers in threes, with avenues between them wide enough to fly. */
function buildGlassMile() {
  const columns = [-900, -770, -640, -450, -330, -208, 18, 140, 260, 450, 580];
  const rows = [-1080, -950, -820, -630, -500, -370, -180, -50, 80];
  for (const x of columns) {
    for (const z of rows) {
      if (x === 450 && z === -50) continue;
      buildTower(x, z, [-640, -208, 260].includes(x) ? 1 : [-450, 18, 450].includes(x) ? -1 : 0);
    }
  }
  box(515, -50, 52, 40, GROUND, 66, 'tower', 'ST BRANNOCK HOSPITAL', 4);
  for (const x of [-985, -545, -95, 355, 665]) ROADS.push({ x0: x, z0: -1150, x1: x, z1: 170, width: 46 });
  for (const z of [-1150, -725, -275, 160]) ROADS.push({ x0: -985, z0: z, x1: 665, z1: z, width: 46 });
  for (const x of [-835, -705, -390, -269, 79, 200, 515]) ROADS.push({ x0: x, z0: -1150, x1: x, z1: 160, width: 18 });
  for (const z of [-1015, -885, -565, -435, -115, 15]) ROADS.push({ x0: -985, z0: z, x1: 665, z1: z, width: 18 });
}

/** Low houses on islands, with canals you can fly down between them. */
function buildLanternCanals() {
  for (let x = 770; x < 2000; x += 205) {
    for (let z = -880; z < 100; z += 200) {
      land(x, z, x + 145, z + 145);
      for (const [dx, dz] of [[38, 38], [107, 38], [38, 107], [107, 107]]) {
        const tall = dice.range(16, 52);
        box(x + dx, z + dz, dice.range(22, 29), dice.range(22, 29), GROUND, GROUND + tall, 'house', 'A CANAL HOUSE', Math.floor(dice.next() * 5));
        if (dice.next() < 0.3) sign(x + dx, GROUND + tall * 0.6, z + dz + 30.5, 'z', 1, 22, 11);
      }
      for (let k = 12; k < 145; k += 24) {
        LAMPS.push({ x: x + k, y: 9, z: z + 2, colour: 'lantern' }, { x: x + k, y: 9, z: z + 143, colour: 'lantern' });
      }
      box(x + 175, z + 72, 32, 4, 13, 16, 'footbridge', 'A CANAL BRIDGE');
    }
  }
}

function buildSwitchbackYards() {
  for (let row = 0; row < 11; row += 1) {
    const z = -1300 + row * 104;
    if (Math.abs(z + 760) < 70) continue;
    for (let x = -1990; x < -1080; x += 46) {
      if (dice.next() < 0.5) box(x, z, 20, 4.5, GROUND, GROUND + 9, 'railcar', 'A RAIL CAR', Math.floor(dice.next() * 4));
    }
    if (row % 3 === 1) box(dice.range(-1900, -1250), z + 52, 80, 24, GROUND, GROUND + 24, 'shed', 'AN ENGINE SHED', 2);
  }
  for (const [x, z] of [[-1180, -260], [-1235, -230], [-1990, -1210]]) {
    DRUMS.push({ x, z, y0: GROUND, y1: 108, r: 11, r1: 8, kind: 'chimney' });
    box(x, z, 8, 8, GROUND, 108, 'hidden', 'A CHIMNEY');
  }
  const [mx, , mz] = LANDMARKS.mast;
  box(mx, mz, 26, 26, GROUND, 30, 'shed', 'THE MAST HOUSE', 1);
  box(mx, mz, 6, 6, 30, 196, 'mast', 'THE PIRATE MAST');
  LAMPS.push({ x: mx, y: 199, z: mz, colour: 'red' });
}

function buildCutterDocks() {
  for (let x = -1260; x < 860; x += 220) {
    land(x, 960, x + 64, 1130);
    LAMPS.push({ x: x + 6, y: 11, z: 964, colour: 'white' }, { x: x + 58, y: 11, z: 964, colour: 'white' });
    if (dice.next() < 0.75) {
      box(x + 32, 1010, 5, 5, GROUND, 74, 'crane', 'A DOCK CRANE');
      box(x + 32, 990, 4, 62, 74, 81, 'craneArm', 'A CRANE ARM');
      LAMPS.push({ x: x + 32, y: 84, z: 930, colour: 'red' });
    }
  }
  for (let x = -1330; x < 830; x += 96) {
    for (let z = 1330; z < 2050; z += 120) {
      if (dice.next() < 0.42) {
        const high = 1 + Math.floor(dice.next() * 4);
        box(x, z, 26, 13, GROUND, GROUND + high * 9, 'containers', 'A CONTAINER STACK', Math.floor(dice.next() * 5));
      } else if (dice.next() < 0.5) box(x, z, 38, 30, GROUND, GROUND + dice.range(14, 30), 'shed', 'A WAREHOUSE', 3);
    }
  }
  for (const [x, , z] of LANDMARKS.depots) {
    DRUMS.push({ x, z, y0: GROUND, y1: 34, r: 30, r1: 30, kind: 'depot' });
    box(x, z, 24, 24, GROUND, 34, 'hidden', 'A FUEL DEPOT');
  }
  for (const [x, z, long] of [[-780, 800, 74], [430, 560, 88], [-1500, 480, 80], [760, 830, 60]]) {
    box(x, z, long, 13, 0, 15, 'ship', 'A FREIGHTER', 1);
    box(x + long * 0.6, z, 14, 10, 15, 38, 'shed', 'A FREIGHTER', 0);
  }
  ROADS.push({ x0: -1380, z0: 1185, x1: 880, z1: 1185, width: 30 }, { x0: -95, z0: 1130, x1: -95, z1: 2080, width: 30 });
}

function buildLongSpan() {
  const x = -95;
  for (let z = 190; z < 1120; z += 62) box(x, z + 31, 15, 31, 54, 59, 'deck', 'THE LONG SPAN');
  for (const z of [395, 915]) {
    box(x - 18, z, 5, 7, 0, 214, 'pylon', 'A BRIDGE TOWER');
    box(x + 18, z, 5, 7, 0, 214, 'pylon', 'A BRIDGE TOWER');
    for (const y of [104, 156, 206]) box(x, z, 18, 5, y, y + 9, 'pylon', 'A BRIDGE TOWER');
    LAMPS.push({ x: x - 18, y: 218, z, colour: 'red' }, { x: x + 18, y: 218, z, colour: 'red' });
  }
}

function buildHangarHeights() {
  for (let x = 720; x < 2000; x += 128) {
    for (let z = -2180; z < -960; z += 128) {
      const nearStrip = Math.abs(z - STRIP.z) < 120;
      if (nearStrip && Math.abs(x - STRIP.x) < STRIP.halfLength + 60) continue;
      if (nearStrip) {
        box(x, z, dice.range(32, 44), dice.range(32, 44), GROUND, GROUND + dice.range(30, 44), 'block', 'A HEIGHTS TENEMENT', Math.floor(dice.next() * 5));
        continue;
      }
      // The two rows that face the strip make a canyon of the approach; behind them the roofs fall away.
      const row = Math.abs(z - STRIP.z);
      const tall = row < 300 ? dice.range(150, 262) : row < 440 ? dice.range(90, 190) : dice.range(50, 130);
      raiseTower(x, z, tall, dice.range(32, 42), dice.range(32, 42));
    }
  }
  box(STRIP.x, STRIP.z, STRIP.halfLength, STRIP.halfWidth + 5, GROUND, STRIP.y, 'hangar', 'THE ROOFTOP STRIP', 2);
  box(STRIP.x - 30, STRIP.z - 62, 70, 29, GROUND, STRIP.y + 24, 'hangarDoor', 'THE HANGAR ROOF', 2);
  for (const x of [655, 2060]) ROADS.push({ x0: x, z0: -2240, x1: x, z1: -940, width: 30 });
  for (const z of [-2240, -940]) ROADS.push({ x0: 655, z0: z, x1: 2060, z1: z, width: 30 });
  for (let x = 784; x < 2000; x += 128) ROADS.push({ x0: x, z0: -2240, x1: x, z1: -940, width: 20 });
  for (let z = -2116; z < -1000; z += 128) if (Math.abs(z - STRIP.z) > 90) ROADS.push({ x0: 655, z0: z, x1: 2060, z1: z, width: 20 });
}

function buildHarbourMouth() {
  const [x, , z] = LANDMARKS.lighthouse;
  land(x - 46, z - 40, x + 46, z + 40);
  DRUMS.push({ x, z, y0: GROUND, y1: 82, r: 12, r1: 7, kind: 'lighthouse' });
  box(x, z, 8, 8, GROUND, 88, 'hidden', 'THE LIGHTHOUSE');
  LAMPS.push({ x, y: 90, z, colour: 'lantern' });
}

/** One suburb block: six low houses, a park, or a warehouse and its yard. */
function fillBlock(x, z, hx, hz, warehouses) {
  const roll = dice.next();
  if (roll < 0.16) {
    for (let i = 0; i < 13; i += 1) TREES.push({ x: x + dice.range(-hx, hx), z: z + dice.range(-hz, hz), high: dice.range(9, 17) });
    LAMPS.push({ x, y: 9, z, colour: 'white' });
  } else if (roll < 0.16 + warehouses) {
    box(x, z - hz * 0.25, hx * 0.82, hz * 0.5, GROUND, GROUND + dice.range(12, 20), 'shed', 'A WAREHOUSE', Math.floor(dice.next() * 4));
    LAMPS.push({ x: x - hx * 0.7, y: 13, z: z + hz * 0.7, colour: 'white' }, { x: x + hx * 0.7, y: 13, z: z + hz * 0.7, colour: 'white' });
  } else {
    for (const dx of [-0.66, 0, 0.66]) {
      for (const dz of [-0.5, 0.5]) box(x + dx * hx, z + dz * hz, hx * 0.23, hz * 0.28, GROUND, GROUND + dice.range(8, 19), 'house', 'A QUIET HOUSE', Math.floor(dice.next() * 5));
    }
    if (dice.next() < 0.5) TREES.push({ x: x + hx * 0.33, z, high: dice.range(8, 13) }, { x: x - hx * 0.33, z, high: dice.range(8, 13) });
  }
}

/** Streets, crossings with traffic lights, and something on every block between them. */
function layBlocks(xs, zs, warehouses) {
  const [x0, x1, z0, z1] = [xs[0], xs[xs.length - 1], zs[0], zs[zs.length - 1]];
  for (const x of xs) ROADS.push({ x0: x, z0, x1: x, z1, width: 16 });
  for (const z of zs) ROADS.push({ x0, z0: z, x1, z1: z, width: 16 });
  xs.forEach((x, i) => zs.forEach((z, k) => {
    if ((i + k) % 2 === 0) SIGNALS.push({ x: x + 10, z: z + 10, green: (i * 3 + k) % 3 !== 0 });
    if (i + 1 < xs.length && k + 1 < zs.length) fillBlock((x + xs[i + 1]) / 2, (z + zs[k + 1]) / 2, (xs[i + 1] - x) / 2 - 16, (zs[k + 1] - z) / 2 - 16, warehouses);
  }));
}

/** The low city round the tall one: suburbs to the north, sheds by the yards, and lit roads out to the hills. */
function buildLowCity() {
  const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
  layBlocks(range(-1000, 640, 164), range(-2290, -1200, 155), 0.1);
  layBlocks(range(-2090, -1060, 170), range(-2290, -1360, 155), 0.4);
  layBlocks(range(-2090, -1060, 170), range(-195, 175, 122), 0.5);
  for (const x of [-1830, -1000, -508, 148, 655, 1300, 2060]) {
    ROADS.push({ x0: x, z0: -3960, x1: x, z1: -2290, width: 18 });
    for (let z = -3900; z < -2330; z += 130) {
      LAMPS.push({ x: x + 13, y: 12, z, colour: 'white' });
      if (dice.next() < 0.55) box(x + (dice.next() < 0.5 ? -44 : 44), z + 40, 15, 11, GROUND, GROUND + dice.range(8, 13), 'house', 'A HILL FARM', Math.floor(dice.next() * 5));
      else for (let i = 0; i < 5; i += 1) TREES.push({ x: x + dice.range(30, 150) * (i % 2 ? 1 : -1), z: z + dice.range(-50, 50), high: dice.range(9, 18) });
    }
  }
  ROADS.push({ x0: -2300, z0: -3080, x1: 2500, z1: -3080, width: 18 });
  for (let row = 0; row < 11; row += 1) {
    const z = -1300 + row * 104;
    RAILS.push({ x0: -2060, x1: -1070, z }, { x0: -2060, x1: -1070, z: z + 34 });
    for (let x = -1960; x < -1080; x += 220) LAMPS.push({ x, y: 17, z: z + 17, colour: 'white' });
  }
}

land(-2120, -2320, 745, 190);
land(745, -2320, 2320, -925);
land(-1400, 1125, 900, 2120);
land(-2400, -4040, 2600, -2320);
buildGlassMile();
buildLanternCanals();
buildSwitchbackYards();
buildCutterDocks();
buildLongSpan();
buildHangarHeights();
buildHarbourMouth();
/** Where the low city begins in each list: it stands too far from the water to need mirroring. */
export const LOW_CITY = { boxes: BOXES.length, roads: ROADS.length, lamps: LAMPS.length };
buildLowCity();

// ---- what the rules ask of the city ----

const CELL = 100;
const cells = new Map();
const cellKey = (cx, cz) => cx * 4096 + cz;
for (const b of BOXES) {
  for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx += 1) {
    for (let cz = Math.floor(b.z0 / CELL); cz <= Math.floor(b.z1 / CELL); cz += 1) {
      const key = cellKey(cx, cz);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(b);
    }
  }
}
const NOTHING = [];
const TALLEST = BOXES.reduce((top, b) => Math.max(top, b.y1), 0);
const boxesAt = (x, z) => cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NOTHING;

export const isLand = (x, z) => LAND.some((l) => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1);
export const surfaceAt = (x, z) => (isLand(x, z) ? GROUND : 0);

/** The solid block a point (with some width) is inside, or null. */
export function solidAt(p, reach = 0) {
  for (const b of boxesAt(p[0], p[2])) {
    if (p[0] > b.x0 - reach && p[0] < b.x1 + reach && p[2] > b.z0 - reach && p[2] < b.z1 + reach && p[1] > b.y0 - reach && p[1] < b.y1 + reach) return b;
  }
  return null;
}

/** What something falling from a point would land on: the roof below it, else the street or the water. */
export function restUnder(p) {
  let top = surfaceAt(p[0], p[2]);
  for (const b of boxesAt(p[0], p[2])) {
    if (p[0] > b.x0 && p[0] < b.x1 && p[2] > b.z0 && p[2] < b.z1 && b.y1 <= p[1] + 3) top = Math.max(top, b.y1);
  }
  return top;
}

/** The outward normal of the block's face nearest to a point, and how deep the point is. */
export function nearestFace(b, p) {
  const faces = [
    [p[0] - b.x0, [-1, 0, 0]], [b.x1 - p[0], [1, 0, 0]],
    [p[2] - b.z0, [0, 0, -1]], [b.z1 - p[2], [0, 0, 1]],
    [b.y1 - p[1], [0, 1, 0]],
  ];
  faces.sort((a, c) => a[0] - c[0]);
  return { depth: faces[0][0], normal: faces[0][1] };
}

/** The first solid thing between two points: towers really are cover. */
export function firstBlock(a, b) {
  const far = distance(a, b);
  const steps = Math.max(1, Math.ceil(far / 14));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    if (p[1] < 0) return { point: p, box: null };
    const hit = p[1] < TALLEST ? solidAt(p) : null;
    if (hit) return { point: p, box: hit };
  }
  return null;
}
export const hasCover = (a, b) => firstBlock(a, b) !== null;

/** The highest roof on a straight path ahead, for pilots who would rather go over than through. */
export function highestRoof(p, dir, reach, width = 18) {
  let top = surfaceAt(p[0], p[2]);
  for (let d = 0; d <= reach; d += 24) {
    const x = p[0] + dir[0] * d;
    const z = p[2] + dir[2] * d;
    for (const b of boxesAt(x, z)) {
      if (x > b.x0 - width && x < b.x1 + width && z > b.z0 - width && z < b.z1 + width) top = Math.max(top, b.y1);
    }
  }
  return top;
}

/** City blocks between a place and the rooftop, the way the radio counts them. */
export const blocksFromRooftop = (p) => Math.max(1, Math.round(Math.hypot(p[0] - clamp(p[0], STRIP.x - STRIP.halfLength, STRIP.x + STRIP.halfLength), p[2] - STRIP.z) / 130));
export const distanceHome = (p) => distance(p, [STRIP.x, STRIP.y, STRIP.z]);
