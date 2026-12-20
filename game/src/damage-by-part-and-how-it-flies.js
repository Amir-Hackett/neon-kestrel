// Damage by part. A hit lands somewhere: a wing, an engine, the tank, the instruments, the gear. Each one
// hurts the jet in its own way, that the pilot can feel through the stick and answer with it.
import { createRandom, cross, dot, sub } from './vector-math.js';
import { FUEL, HULL, handlingLeft } from './fuel-and-damage-decisions.js';

/** Where each part sits on the jet [right, up, back] in metres, and how much damage it takes before it fails. */
export const PARTS = {
  wingL: { name: 'LEFT WING', at: [-6, 0, 2], holds: 12, side: -1 },
  wingR: { name: 'RIGHT WING', at: [6, 0, 2], holds: 12, side: 1 },
  engineL: { name: 'LEFT ENGINE', at: [-1.5, 0, 8], holds: 13, side: -1 },
  engineR: { name: 'RIGHT ENGINE', at: [1.5, 0, 8], holds: 13, side: 1 },
  tank: { name: 'FUEL TANK', at: [0, 0.6, 1], holds: 11 },
  panel: { name: 'INSTRUMENTS', at: [0, 1, -7], holds: 9 },
  gear: { name: 'LANDING GEAR', at: [0, -1.6, -1], holds: 10 },
};
export const DIALS = ['SPEED', 'ALTITUDE', 'FUEL'];

/** What a failed part does. `answered` is what it does once the pilot has paid to contain it. */
export const FAILS = {
  wing: { roll: 0.17, trimmedHandling: 0.88 },
  engine: { yaw: 0.22, thrust: 0.8, shutThrust: 0.62, fireSeconds: 13, fireHull: 1.1, fireStopsAt: 8 },
  tank: { cut: 10 },
  panel: { fusedLock: 0.75 },
  gear: { sink: 7 },
};

export function createParts(seed) {
  const parts = {};
  for (const id of Object.keys(PARTS)) parts[id] = { wear: 0, hurt: false, answer: 0, fire: 0 };
  // Its own dice, so where a hit lands never changes what the pirates do next.
  return { parts, partDice: createRandom(seed * 97 + 13), liar: DIALS[seed % DIALS.length], leak: 0, fused: false, gearStuck: false, mending: 0 };
}

/** Break a part now; the mission 'hotroof' starts with one like this. */
export function failPart(world, id) {
  const part = world.condition.parts[id];
  if (part.hurt) return;
  part.hurt = true;
  part.answer = 0;
  if (id === 'tank') world.condition.leak = FUEL.leakBurn;
  if (PARTS[id].at[2] === 8) part.fire = FAILS.engine.fireSeconds;
  world.emit('partHurt', { part: id, pos: world.jet.pos });
}

/** Which part a hit finds: most likely the nearest to where it struck. Returns the part if that broke it. */
export function hitPart(world, amount, pos) {
  const { jet, condition } = world;
  const off = sub(pos ?? jet.pos, jet.pos);
  const local = [dot(off, cross(jet.fwd, jet.up)), dot(off, jet.up), -dot(off, jet.fwd)];
  const odds = Object.entries(PARTS).map(([id, p]) => [id, 1 / (3 + Math.hypot(...sub(local, p.at))) ** 2]);
  let pick = condition.partDice.next() * odds.reduce((sum, [, n]) => sum + n, 0);
  const [id] = odds.find(([, n]) => (pick -= n) <= 0) ?? odds[0];
  const part = condition.parts[id];
  part.wear += amount * condition.armour;
  if (part.hurt || part.wear < PARTS[id].holds * condition.holds) return null;
  failPart(world, id);
  return id;
}

/**
 * How the jet flies in the state it is in: the tune its flight model is stepped with. A holed wing rolls
 * toward its own side, a sick engine drags the nose to its side and costs thrust.
 */
export function howSheFlies(world) {
  const { condition, figures } = world;
  const tune = { handling: handlingLeft(condition) * figures.turning, powered: !condition.fuelOut, thrust: figures.thrust, burner: figures.burner, roll: figures.roll, brake: figures.brake, bankPull: 0, yawPull: 0 };
  for (const [id, { side }] of Object.entries(PARTS)) {
    const part = condition.parts[id];
    if (!part.hurt || !side) continue;
    if (id.startsWith('wing')) {
      if (part.answer === 1) tune.handling *= FAILS.wing.trimmedHandling;
      else tune.bankPull += side * FAILS.wing.roll;
    } else {
      tune.thrust *= part.answer === 1 ? FAILS.engine.shutThrust : FAILS.engine.thrust;
      tune.yawPull += side * FAILS.engine.yaw;
    }
  }
  return tune;
}

/** Fires burn down the hull until they are shut off or burn out; they never finish a jet by themselves. */
export function stepParts(world, dt) {
  const { condition } = world;
  for (const part of Object.values(condition.parts)) {
    if (part.fire <= 0) continue;
    part.fire = part.answer === 1 ? 0 : Math.max(0, part.fire - dt);
    if (condition.hull > FAILS.engine.fireStopsAt) condition.hull -= FAILS.engine.fireHull * dt;
  }
}

/** The crew on the roof mends one part every so often, the pilot's own trim and fuses undone with it. */
export function mendParts(condition, dt) {
  condition.mending += dt * condition.crew;
  const next = Object.entries(condition.parts).find(([, p]) => p.hurt);
  if (!next) {
    if (condition.hull >= HULL.full) for (const p of Object.values(condition.parts)) p.wear = 0;
    return;
  }
  if (condition.mending < 0.6) return;
  condition.mending = 0;
  const [id, part] = next;
  Object.assign(part, { wear: 0, hurt: false, answer: 0, fire: 0 });
  if (id === 'tank') condition.leak = 0;
  if (id === 'panel') condition.fused = false;
  if (id === 'gear') condition.gearStuck = false;
}
export const allMended = (condition) => Object.values(condition.parts).every((p) => !p.hurt);

/** The dial that lies, or '' when every one can be believed. */
export const lyingDial = (condition) => (condition.parts.panel.hurt && !condition.fused ? condition.liar : '');
/** How fast the lock still builds once the sparking panel's fuse is out. */
export const lockAfterFuse = (condition) => (condition.fused ? FAILS.panel.fusedLock : 1);
/** The hardest sink the gear will stand. */
export const gearStands = (condition, sound) => condition.sink + (condition.parts.gear.hurt ? FAILS.gear.sink : sound);
