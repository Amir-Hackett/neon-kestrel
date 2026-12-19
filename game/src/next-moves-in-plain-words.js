// The two or three things the pilot could do next and what each would lead to, worked out from the
// state of the sortie: a break is flown ahead in the mind, wall by wall, before it is promised.
import { along, distance, dot, normalize, sub } from './vector-math.js';
import { firstBlock, solidAt } from './city-of-port-vesper.js';
import { stepFlight } from './throttle-and-turn-discipline.js';
import { landingChoice, previewDecision } from './fuel-and-damage-decisions.js';
import { howSheFlies } from './damage-by-part-and-how-it-flies.js';
import { LOCK, flyMissile, incoming, previewShot, velocityOf } from './weapons-cannon-darts-net-flares.js';
import { towersHide } from './skies-that-change-the-fight.js';
import { imagine } from './pirates-and-their-minds.js';
import { approachAdvice, onFinal } from './landings-and-crashes-that-read.js';
import { wantsToLand } from './one-sortie-from-launch-to-verdict.js';

const LOOK_AHEAD = 2.6;
const GUN_REACH = 560;

const STEP = 1 / 30;
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
const HANDS_OFF = { pitch: 0, bank: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false };
/** The turn a pilot really flies when told to break: stick over, and a good pull. */
export const breakControls = (side) => ({ ...HANDS_OFF, bank: side, pitch: 0.75 });

/** The jet a moment from now, through the same flight model, with its hull's handling. */
function* flyOn(world, controls, seconds) {
  const { jet } = world;
  const ghost = { ...jet, pos: [...jet.pos], fwd: [...jet.fwd], up: [...jet.up] };
  const tune = howSheFlies(world);
  for (let t = STEP; t < seconds; t += STEP) {
    stepFlight(ghost, controls, STEP, tune);
    ghost.pos = along(ghost.pos, world.sky.gust, STEP);
    yield [t, ghost];
  }
}

/** Try a break before promising it: how soon a building stands between jet and hunter, or null. */
export function tryBreak(world, hunter, side) {
  const chaser = { ...hunter, pos: [...hunter.pos], fwd: [...hunter.fwd] };
  const drift = velocityOf(hunter) ?? [0, 0, 0];
  const missile = hunter.homing !== undefined;
  // A glider is flown ahead with its own mind; any other gunner may stay or hold its course.
  const flown = missile ? null : imagine(hunter, world);
  const guesses = [[0, 0, 0], drift];
  let hidden = 0;
  for (const [t, ghost] of flyOn(world, breakControls(side), LOOK_AHEAD)) {
    if (missile) flyMissile(chaser, ghost, STEP);
    const seat = flown?.(ghost, STEP);
    if (solidAt(ghost.pos, 13) || ghost.pos[1] < 16) return null;
    if (missile && distance(chaser.pos, ghost.pos) < 12) return null;
    // A corner that only just hides the jet is no promise: it has to stay hidden for a few steps.
    // Cover has to be deep: from a little to every side of where the gunner should be, it still hides the jet.
    const eyes = missile ? [chaser.pos] : seat ? [seat, ...AROUND.map((d) => along(seat, d, 18))] : guesses.map((v) => along(hunter.pos, v, t));
    const covered = eyes.every((eye) => firstBlock(eye, ghost.pos)?.box);
    hidden = covered ? hidden + 1 : 0;
    if (hidden >= (missile ? 4 : 8)) return t;
  }
  return null;
}

/** Hands off the stick: does this missile hit, meet a tower, or go wide, and when? */
function foreseeMissile(world, missile) {
  const m = { ...missile, pos: [...missile.pos], fwd: [...missile.fwd] };
  let blind = m.target !== world.jet;
  for (const [t, ghost] of flyOn(world, HANDS_OFF, Math.min(5, missile.life))) {
    const from = m.pos;
    flyMissile(m, blind ? null : ghost, STEP);
    if (distance(m.pos, ghost.pos) < 9) return { end: 'hit', t };
    if (firstBlock(from, m.pos)?.box) return { end: 'tower', t };
    if (!blind && towersHide(world) && firstBlock(m.pos, ghost.pos)?.box) blind = true;
    if (solidAt(ghost.pos, 4)) return { end: 'wall', t };
  }
  return { end: 'wide', t: 0 };
}
const HOLD = { hit: (t) => [`HOLD COURSE: HIT IN ${t.toFixed(1)} S`, 'bad'], tower: () => ['HOLD COURSE: A TOWER STOPS IT', 'good'], wide: () => ['HOLD COURSE: IT GOES WIDE', 'good'], wall: () => ['HOLD COURSE: YOU HIT THE WALL', 'bad'] };
const holdRow = (world, missile) => {
  const { end, t } = foreseeMissile(world, missile);
  // Further off than this, too much can change to promise a hit.
  if (end === 'hit' && t > 3) return [`MISSILE ON YOU: ${Math.floor(t)} S TO ACT`, 'bad'];
  return HOLD[end](t);
};

function bestBreak(world, hunter) {
  const [left, right] = [-1, 1].map((side) => tryBreak(world, hunter, side) ?? 99);
  if (left === 99 && right === 99) return null;
  return left <= right ? 'LEFT' : 'RIGHT';
}

/** In a street, a hard turn may simply meet a wall: true when both sides do, within a second and a half. */
function walledIn(world) {
  return [-1, 1].every((side) => {
    for (const [, ghost] of flyOn(world, breakControls(side), 1.5)) if (solidAt(ghost.pos, 2)) return true;
    return false;
  });
}

/** Hands off the stick: does the jet pass inside the next ring? */
function threadsTheRing(world) {
  const ring = world.rings.find((r) => !r.passed);
  if (!ring || distance(ring.pos, world.jet.pos) > 420) return false;
  for (const [, ghost] of flyOn(world, HANDS_OFF, 3.5)) {
    const to = sub(ghost.pos, ring.pos);
    if (Math.abs(dot(to, ring.normal)) < 5) return distance(ghost.pos, ring.pos) < ring.radius - 5;
    if (solidAt(ghost.pos, 4)) return false;
  }
  return false;
}

/** Whoever could hit the jet if it just flew on: a missile first, then the nearest gun with a clear line. */
export function hunterOf(world) {
  const missile = incoming(world)[0];
  if (missile) return { missile, from: missile };
  const { jet } = world;
  const gunner = world.enemies
    .filter((e) => e.lockable && !e.tagOnly && e.type !== 'dish' && e.type !== 'drone' && e.type !== 'tug' && e.part !== 'engine' && e.part !== 'vault' && distance(e.pos, jet.pos) < GUN_REACH)
    .filter((e) => e.type !== 'shrike' || e.slide !== null || dot(e.fwd, normalize(sub(jet.pos, e.pos))) > 0.9)
    .sort((a, b) => distance(a.pos, jet.pos) - distance(b.pos, jet.pos))[0];
  return gunner && firstBlock(gunner.pos, jet.pos) === null ? { from: gunner } : null;
}

function hunted(world) {
  const { jet } = world;
  const rocket = world.missiles.find((m) => m.rocket && dot(sub(jet.pos, m.pos), m.fwd) > 0);
  const hunter = hunterOf(world);
  const rows = rocket ? [holdRow(world, rocket)] : [];
  if (!hunter) return rows;
  const { missile, from } = hunter;
  const who = from.name === 'SHRIKE' && !missile ? 'HER' : 'IT';
  // Lit up by a searchlight, a tower shakes off no missile: do not promise that one will.
  const side = !missile || towersHide(world) ? bestBreak(world, from) : null;
  if (side) rows.push([`BREAK ${side}: TOWER BLOCKS ${who}`, 'good']);
  else if (!missile && walledIn(world)) rows.push(['BREAK NOW: YOU HIT A TOWER', 'bad']);
  if (!missile) return rows;
  const far = distance(missile.pos, jet.pos);
  if (!side && world.loadout.flare > 0 && missile.homing < LOCK.beatsFlares) rows.push([far < 420 ? 'FLARES, F: IT IS FOOLED' : 'FLARES, F: TOO EARLY YET', far < 420 ? 'good' : 'wait']);
  return [...rows, holdRow(world, missile)];
}

/** At most three rows of [words, tone], the most pressing first. */
export function nextMoves(world) {
  if (world.phase !== 'flying') return [];
  const shot = previewShot(world).map((text, i) => [text, /^(FIRE NOW: HIT$|NET NOW)/.test(text) ? 'fire' : /FOOL|MISS|TOWER|LOSE/.test(text) ? 'bad' : i ? 'good' : 'wait']);
  const ready = shot[0]?.[1] === 'fire';
  const landing = wantsToLand(world);
  const advice = landing ? approachAdvice(world.jet) : '';
  const decision = previewDecision(world.condition, world.jet, world.missionWon || (world.mustLand && !world.rival));
  const rows = [];
  // On the way in, the landing comes first; only a shot that is ready now may speak over it.
  if (ready) rows.push(shot[0]);
  rows.push(...hunted(world));
  if (!landing && !rows.some(([text]) => text.startsWith('HOLD COURSE')) && threadsTheRing(world)) rows.push(['HOLD COURSE: THROUGH THE RING', 'good']);
  // On final the glass itself says how the approach goes; here is what to do with it.
  if (onFinal(world.jet) && !world.condition.fuelOut) rows.push(...landingChoice(world.condition));
  else {
    if (advice) rows.push([advice, 'good']);
    if (decision) rows.push([decision, 'wait']);
  }
  if (world.missionWon) rows.push(['ENTER: END HERE, NO LANDING BONUS', 'wait']);
  if (!ready && !landing) rows.push(...shot);
  return rows.slice(0, 3);
}
