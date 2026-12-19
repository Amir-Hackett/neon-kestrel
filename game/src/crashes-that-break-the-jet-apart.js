// What happens to the Kestrel after the worst has happened. The jet comes apart into its own nine
// pieces, and each kind of end plays out its own way: a tower takes the hit and rains glass, a street
// is skidded along, the harbour swallows the tail, and a jet shot down spirals first. The crew always
// gets out. Pure motion: the effects, the camera and the scene all read it.
import { add, along, cross, dot, ease, length, normalize, rotateAbout, scale } from './vector-math.js';
import { GROUND, nearestFace, restUnder, solidAt, surfaceAt } from './city-of-port-vesper.js';

const FALL = 24;
const SPIRAL_SECONDS = 4.6;
/** How long the wreck is watched after it breaks up. */
const WATCHED = 4.8;
/** The jet's nine pieces, each with its own middle (right, up, back from the jet's) to tumble about. */
export const PIECES = {
  partBody: [0, 0, 1.6], partNose: [0, 0, -7], partCanopy: [0, 1.3, -4.2], partWingL: [-5.7, 0.12, 3], partWingR: [5.7, 0.12, 3],
  partFinL: [-3.2, 1.8, 7.6], partFinR: [3.2, 1.8, 7.6], partEngineL: [-1.36, -0.28, 7], partEngineR: [1.36, -0.28, 7],
};
/** How high each piece's middle lies above the ground once it has stopped. */
const RESTS = { partBody: 1.1, partNose: 0.8, partCanopy: 0.4, partWingL: 0.5, partWingR: 0.5, partFinL: 1.2, partFinR: 1.2, partEngineL: 1.1, partEngineR: 1.1, trafficLight: 0.6, roadSign: 0.6 };

const spread = (world, s) => [world.random.range(-s, s), world.random.range(-s, s), world.random.range(-s, s)];

/** Start the end: shot down means a spiral first, anything else breaks up where it struck. */
export function beginWreck(world, where, box) {
  const { jet } = world;
  world.wreck = { where, pieces: [], crew: [], impactAt: null, whole: null, hole: null, sinking: false };
  if (where === 'air') {
    world.wreck.whole = { pos: [...jet.pos], fwd: [...jet.fwd], up: [...jet.up], speed: Math.max(60, jet.speed * 0.8), turn: world.random.next() < 0.5 ? -1 : 1 };
    return;
  }
  breakUp(world, where, jet.pos, jet.fwd, jet.up, jet.speed, box);
}

/** The hole in a tower's face, cut to the edges of that face so it never hangs in the air. */
function tearHole(box, pos, wall) {
  const side = cross([0, 1, 0], wall);
  const reach = 17;
  const ends = [box.x0, box.x1].flatMap((x) => [box.z0, box.z1].map((z) => dot(side, [x - pos[0], 0, z - pos[2]])));
  return { pos, side, reach, left: Math.max(-reach, Math.min(...ends)), right: Math.min(reach, Math.max(...ends)), low: Math.max(-reach, box.y0 - pos[1]), high: Math.min(reach, box.y1 - pos[1]) };
}

function breakUp(world, where, pos, fwd, up, speed, box = null) {
  const wreck = world.wreck;
  const right = normalize(cross(fwd, up));
  const flat = normalize([fwd[0], 0, fwd[2]]);
  const floor = restUnder(pos);
  const face = box ? nearestFace(box, pos).normal : null;
  // A hit on a roof's edge counts as the wall below it.
  const wall = where === 'tower' && face ? (face[1] > 0 ? scale(flat, -1) : face) : null;
  Object.assign(wreck, { where, impactAt: world.phaseTime, whole: null, floor, wall });
  let heart = pos;
  if (wall) {
    const { depth } = nearestFace(box, pos);
    heart = face[1] > 0 ? [...pos] : along(pos, wall, Math.max(0, depth) + 2.2);
    if (face[1] <= 0) wreck.hole = tearHole(box, along(heart, wall, -1.9), wall);
  } else if (where === 'street' || where === 'roof') heart = [pos[0], floor + 1.4, pos[2]];
  for (const [model, [x, y, z]] of Object.entries(PIECES)) {
    const at = add(heart, add(scale(right, x), add(scale(up, y), scale(fwd, -z))));
    const heavy = model === 'partBody' ? 0.6 : 1;
    let v;
    if (wall) v = add(scale(wall, world.random.range(9, 26)), add(spread(world, 11), [0, world.random.range(2, 16), 0]));
    else if (where === 'water') v = add(scale(flat, speed * world.random.range(0.06, 0.2) * heavy), add(spread(world, 12), [0, world.random.range(8, 26) * heavy, 0]));
    else if (where === 'pirate' || where === 'air') v = add(scale(fwd, speed * 0.35), add(spread(world, 20), [0, 10, 0]));
    else if (model === 'partBody') v = add(scale(flat, Math.max(30, speed * 0.5)), [0, 3, 0]);
    else v = add(scale(flat, speed * world.random.range(0.22, 0.46)), add(spread(world, 13), [0, world.random.range(6, 17), 0]));
    const held = wall && model === 'partBody';
    wreck.pieces.push({ model, pos: wall ? along(at, wall, Math.max(0, 2 - dot(add(at, scale(heart, -1)), wall))) : at, velocity: held ? [0, 0, 0] : v, fwd: [...fwd], up: [...up], axis: normalize(spread(world, 1)), spin: held ? 0 : world.random.range(2.5, 8) * heavy, held, still: held, burns: ['partBody', 'partEngineL', 'partWingR', 'partNose'].includes(model), hits: 0 });
  }
  if (where === 'street') {
    // Whatever stood along the kerb goes with it.
    for (let i = 0; i < 6; i += 1) {
      const at = add(along(heart, flat, 8 + i * 7), scale(right, i % 2 ? 6 : -6));
      wreck.pieces.push({ model: i % 3 === 0 ? 'roadSign' : 'trafficLight', pos: [at[0], floor + 4, at[2]], velocity: add(scale(flat, speed * world.random.range(0.15, 0.4)), [world.random.range(-16, 16), world.random.range(12, 26), world.random.range(-16, 16)]), fwd: [0, 0, -1], up: [0, 1, 0], axis: normalize(spread(world, 1)), spin: world.random.range(3, 8), hits: 0, waitsFor: 0.06 * i });
    }
  }
  if (wreck.crew.length === 0) ejectCrew(world, heart, wall);
  world.crash.pos = [...heart];
  world.emit('breakUp', { pos: heart, where, wall, floor, fwd: flat });
}

function ejectCrew(world, from, wall) {
  for (const s of [-1, 1]) {
    const clear = wall ? add(scale(wall, 17), scale(cross(wall, [0, 1, 0]), s * 9)) : [s * 11, 0, s * 6];
    world.wreck.crew.push({ pos: add(from, scale(clear, 0.2)), velocity: add(scale(clear, 1.1), [0, 34 + s * 3, 0]), open: 0 });
  }
  world.emit('eject', { pos: from });
}

/** Down like a falling leaf with one engine alight, until something stops it. */
function spiral(world, dt) {
  const w = world.wreck.whole;
  const t = world.phaseTime;
  w.fwd = normalize(rotateAbout([w.fwd[0], Math.max(-0.82, w.fwd[1] - dt * 0.42), w.fwd[2]], [0, 1, 0], w.turn * 1.9 * dt));
  w.up = normalize(rotateAbout(w.up, w.fwd, w.turn * 3.1 * dt));
  const right = normalize(cross(w.fwd, w.up));
  w.up = cross(right, w.fwd);
  w.speed += (88 - w.speed) * ease(0.8, dt);
  const before = w.pos;
  w.pos = along(w.pos, w.fwd, w.speed * dt);
  world.crash.pos = [...w.pos];
  if (t > 1.1 && world.wreck.crew.length === 0) ejectCrew(world, w.pos, null);
  const box = solidAt(w.pos, 3);
  if (box) return breakUp(world, 'tower', before, w.fwd, w.up, w.speed, box);
  const floor = surfaceAt(w.pos[0], w.pos[2]);
  if (w.pos[1] < floor + 2) return breakUp(world, floor === GROUND ? 'street' : 'water', w.pos, w.fwd, w.up, w.speed);
  if (t > SPIRAL_SECONDS) return breakUp(world, 'air', w.pos, w.fwd, w.up, w.speed);
  return undefined;
}

function tumble(world, p, dt) {
  if (p.still || (p.waitsFor ?? 0) > world.phaseTime - world.wreck.impactAt) return;
  p.velocity = [p.velocity[0], p.velocity[1] - FALL * dt, p.velocity[2]];
  const next = along(p.pos, p.velocity, dt);
  const wall = solidAt([next[0], next[1] + 1, next[2]]);
  if (wall && next[1] < wall.y1 - 1) {
    // Off a wall it drops; pieces never end up inside a building.
    const { normal } = nearestFace(wall, next);
    const into = dot(p.velocity, normal);
    if (into < 0) p.velocity = along(p.velocity, normal, -into * 1.3);
    world.emit('pieceHit', { pos: p.pos, speed: 10 });
  } else p.pos = next;
  p.fwd = normalize(rotateAbout(p.fwd, p.axis, p.spin * dt));
  p.up = normalize(rotateAbout(p.up, p.axis, p.spin * dt));
  const floor = restUnder(p.pos);
  const rest = floor + (RESTS[p.model] ?? 1);
  if (p.pos[1] > rest) return;
  if (floor <= 0) {
    // The harbour: a splash, then it goes under. The body stands on its nose and sinks tail last.
    if (p.hits === 0) world.emit('splash', { pos: [p.pos[0], 0, p.pos[2]], size: p.model === 'partBody' ? 1 : 0.35 });
    p.hits += 1;
    const body = p.model === 'partBody';
    p.velocity = [p.velocity[0] * (1 - 3 * dt), body ? -2.1 : -5, p.velocity[2] * (1 - 3 * dt)];
    p.spin = 0;
    if (body) {
      p.fwd = normalize(add(p.fwd, [0, -2.4 * dt, 0]));
      p.up = cross(normalize(cross(p.fwd, p.up)), p.fwd);
    }
    p.still = p.pos[1] < -14;
    return;
  }
  p.pos[1] = rest;
  if (p.model === 'partBody') {
    if (p.hits === 0 && world.wreck.where !== 'street' && world.wreck.where !== 'roof') world.emit('bodyDown', { pos: p.pos });
    // The furrow it ploughs, a mark every couple of metres.
    const marks = (world.wreck.skid ??= []);
    const last = marks[marks.length - 1];
    if (!last || Math.hypot(last[0] - p.pos[0], last[2] - p.pos[2]) > 2) marks.push([p.pos[0], floor + 0.7, p.pos[2]]);
  }
  const fast = Math.hypot(p.velocity[0], p.velocity[2]);
  if (p.velocity[1] < -5 || fast > 9) world.emit('pieceHit', { pos: p.pos, speed: fast });
  const keep = Math.max(0, 1 - 1.15 * dt - (14 * dt) / Math.max(fast, 1));
  p.velocity = [p.velocity[0] * keep, p.velocity[1] < -6 ? -p.velocity[1] * 0.3 : 0, p.velocity[2] * keep];
  // Lying down: flat on its belly, whatever way it faces.
  p.hits += 1;
  p.spin *= 0.9;
  const lean = p.model === 'partBody' ? 0.16 : 0.3;
  const level = ease(p.velocity[1] > 0 ? 1 : 7, dt);
  p.fwd = normalize([p.fwd[0], p.fwd[1] * (1 - level), p.fwd[2]]);
  if (length([p.fwd[0], 0, p.fwd[2]]) < 0.05) p.fwd = [0, 0, -1];
  p.up = normalize(add(scale(p.up, 1 - level), scale([p.axis[0] * lean, 1, p.axis[2] * lean], level)));
  p.still = fast < 1.2 && p.velocity[1] <= 0 && p.hits > 30;
}

export function stepWreck(world, dt) {
  const { wreck } = world;
  if (!wreck) return;
  if (wreck.whole) spiral(world, dt);
  for (const p of wreck.pieces) tumble(world, p, dt);
  for (const c of wreck.crew) {
    c.open = Math.min(1, c.open + dt * 1.1);
    // Up on the seat, then the canopy fills and the drop slows to a drift.
    const drift = [2.2, -5, 1.4];
    c.velocity = c.velocity.map((v, i) => v + (drift[i] - v) * ease(c.open > 0.8 ? 2.4 : 1.3, dt));
    const next = along(c.pos, c.velocity, dt);
    if (!solidAt(next, 4)) c.pos = next;
    c.pos[1] = Math.max(c.pos[1], restUnder(c.pos) + 7);
  }
  // The camera keeps its eye on the body of the jet.
  if (wreck.impactAt !== null) {
    const body = wreck.pieces[0];
    world.crash.pos = [body.pos[0], Math.max(body.pos[1], surfaceAt(body.pos[0], body.pos[2]) + 1), body.pos[2]];
  }
}

export const sinceImpact = (world) => (world.wreck?.impactAt == null ? -1 : world.phaseTime - world.wreck.impactAt);
export const wreckIsOver = (world) => sinceImpact(world) > WATCHED;

/** The beat of slow motion: how much of real time passes just after the jet breaks up. */
export function slowMotion(world) {
  const t = sinceImpact(world);
  if (t < 0 || world.phase !== 'crashing') return 1;
  return t < 0.32 ? 0.24 : Math.min(1, 0.24 + (t - 0.32) * 1.5);
}
