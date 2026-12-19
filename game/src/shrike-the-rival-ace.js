// Shrike, the Gutterwind Gang's ace. She always says what she is about to do a beat before she does
// it: her intent line and her last moves are on the pilot's screen, so beating her is reading her.
import { add, along, clamp, cross, distance, dot, flatDistance, normalize, rotateAbout, scale, smooth, sub } from './vector-math.js';
import { createPirate, hasShotAt, stayClear, steer, ENEMY_TYPES } from './pirates-and-their-minds.js';
import { pirateSight } from './skies-that-change-the-fight.js';
import { fireRocket, launchMissile, leadPoint, releaseFlares } from './weapons-cannon-darts-net-flares.js';

/** Each move: how long it lasts, how fast it flies and the words on the rival panel. */
export const SHRIKE_MOVES = {
  lead: { seconds: 14, speed: 112, says: () => 'LEADING YOU DOWN THE AVENUE' },
  thread: { seconds: 20, speed: 138, says: () => 'DIVING BACK BETWEEN THE TOWERS' },
  stalk: { seconds: 6.5, speed: 128, says: () => 'SLIDING ONTO YOUR TAIL' },
  climb: { seconds: 3.2, speed: 112, says: () => 'CLIMBING INTO THE SUN' },
  dive: { seconds: 5, speed: 158, says: (prize) => `DIVING ON ${prize}` },
  missile: { seconds: 2.6, speed: 110, says: () => 'ARMING A MISSILE: TAKE COVER' },
  break: { seconds: 2.4, speed: 140, says: () => 'BREAKING HARD, FLARES OUT' },
  limp: { seconds: 5, speed: 92, says: () => 'TRAILING SMOKE, RUNNING LOW' },
};

/** The straight street through the Glass Mile that runs out onto the Long Span. */
export const AVENUE = { x: -95, y: 138, from: -1150, to: 190 };
/** The streets wide enough to fight in. She runs one end to end, loops over the roofs, and takes the next. */
const STREETS = [-95, 355, -545];
/** A run: which street, and which way (1 is south, toward the bridge). */
const FIRST_RUN = { x: AVENUE.x, dir: 1 };
const mouthOf = (run) => (run.dir > 0 ? AVENUE.from : AVENUE.to);
const farEndOf = (run) => (run.dir > 0 ? AVENUE.to : AVENUE.from);
const DOWNTOWN = [-150, 0, -450];
/** How far outside a street's mouth she lines up. */
const GATE = 190;

export function createShrike(pos, heading, more = {}) {
  const e = createPirate('shrike', pos, heading, { flares: 3, mind: flyShrike, moves: [], ...more });
  e.run = { ...FIRST_RUN };
  e.openMoves = 0;
  e.slide = null;
  e.pose = null;
  e.move = more.move ?? 'stalk';
  e.moveLeft = more.moveLeft ?? 2.5;
  return e;
}

/** Her current line for the rival panel. */
export const shrikeIntent = (e) => `${e.name} IS ${e.slide !== null ? SLIDE.says : SHRIKE_MOVES[e.move].says(e.prizeName ?? 'YOU')}`;

/** Her canyon trick: still running down the street, she swings side-on and looses a rocket back past you. */
const SLIDE = { seconds: 2.1, every: 5.2, first: 3.4, gap: 54, fires: 0.75, says: 'SLIDING ROUND TO SHOOT BACK' };

function stepSlide(e, world, dt) {
  const ahead = (e.pos[2] - world.jet.pos[2]) * e.run.dir;
  const streetLeft = (farEndOf(e.run) - e.pos[2]) * e.run.dir;
  if (e.slide === null) {
    e.untilSlide = (e.untilSlide ?? SLIDE.first) - dt;
    if (e.move !== 'lead' || e.untilSlide > 0 || ahead < 40 || ahead > 190 || streetLeft < 260 || world.phase !== 'flying') return;
    e.slide = 0;
    e.slideSide = world.random.next() < 0.5 ? -1 : 1;
    e.rocketGone = false;
    world.emit('rivalSlide', { rival: e, text: shrikeIntent(e) });
    return;
  }
  e.slide += dt;
  // The body swings; the flight path does not. Her back is turned to you, so all of her is seen.
  const swung = smooth(0, 0.45, e.slide) * (1 - smooth(SLIDE.seconds - 0.5, SLIDE.seconds, e.slide));
  const nose = normalize(rotateAbout(e.fwd, [0, 1, 0], e.slideSide * swung * 1.8));
  const toJet = normalize(sub(world.jet.pos, e.pos));
  const tilt = add([0, 1, 0], scale(toJet, swung * 0.95));
  const right = normalize(cross(nose, tilt));
  e.pose = { fwd: nose, up: cross(right, nose) };
  if (!e.rocketGone && e.slide > SLIDE.fires && ahead > 30) {
    e.rocketGone = true;
    fireRocket(world, e, world.random.range(11, 17) * -e.slideSide);
  }
  if (e.slide > SLIDE.seconds) {
    e.slide = null;
    e.pose = null;
    e.untilSlide = SLIDE.every;
    e.moves.unshift({ at: world.time, text: 'SLID ROUND AND FIRED' });
    e.moves.length = Math.min(e.moves.length, 3);
  }
}

function begin(e, world, move) {
  if (e.move !== move) {
    e.moves.unshift({ at: world.time, text: SHRIKE_MOVES[e.move].says(e.prizeName ?? 'YOU') });
    e.moves.length = Math.min(e.moves.length, 3);
  }
  e.move = move;
  e.moveLeft = SHRIKE_MOVES[move].seconds;
  e.fired = false;
  e.breakSide = world.random.next() < 0.5 ? -1 : 1;
  world.emit('rivalMove', { rival: e, text: shrikeIntent(e) });
}

/** The nearest way back in: the street and the end that cost her the least flying, never the one she just left. */
function nextRun(e) {
  let best = null;
  for (const x of STREETS) for (const dir of [1, -1]) {
    const run = { x, dir };
    const far = flatDistance(e.pos, [x, 0, mouthOf(run) - dir * GATE]) + (x === e.run.x ? 260 : 0);
    if (!best || far < best.far) best = { ...run, far };
  }
  return { x: best.x, dir: best.dir };
}

function chooseMove(e, world) {
  const far = distance(e.pos, world.jet.pos);
  e.openMoves += 1;
  // Every tower is cover, and she knows it: two moves in the open at most, then back between the walls.
  if (!e.prize && (e.openMoves > 2 || flatDistance(e.pos, DOWNTOWN) > 1250)) {
    e.openMoves = 0;
    e.run = nextRun(e);
    return 'thread';
  }
  if (e.hp < e.maxHp * 0.28 && world.random.next() < 0.55) return 'limp';
  if (e.move === 'climb') return 'dive';
  if (far > 450 && world.random.next() < 0.4) return 'missile';
  return world.random.next() < 0.5 ? 'climb' : 'stalk';
}

/** She breaks when the player's lock is nearly closed, or a dart is on its way. */
function feelsHunted(e, world) {
  const dart = world.missiles.some((m) => m.friendly && m.target === e && distance(m.pos, e.pos) < 380);
  return dart || (world.lock.target === e && world.lock.share > 0.97 && distance(e.pos, world.jet.pos) < 600);
}

function goalFor(e, world) {
  const jet = world.jet;
  const prize = e.prize ?? jet;
  // Between the towers she weaves down the middle of the street, and only there.
  // Sliding, she sinks to the Kestrel's own height to look the pilot in the eye.
  const high = e.slide === null ? 9 + Math.sin(world.time * 0.7) * 7 : -16;
  if (e.move === 'lead') return [e.run.x + Math.sin(world.time * 1.15 - 3.3) * 18, AVENUE.y + high, e.pos[2] + e.run.dir * 170];
  if (e.move === 'thread') return [e.run.x, AVENUE.y + 30, mouthOf(e.run) - e.run.dir * GATE];
  // She is reckless, not suicidal: closing head-on she pulls up and over the canopy.
  const apart = sub(jet.pos, e.pos);
  const closing = dot(sub(scale(e.fwd, e.speed ?? 120), jet.velocity), normalize(apart));
  if (distance(e.pos, jet.pos) < Math.max(70, closing * 1.5) && closing > 60) return along(add(e.pos, [0, 170, 0]), e.fwd, 130);
  if (e.move === 'stalk') return along(add(jet.pos, scale(jet.up, 10)), jet.fwd, -95);
  if (e.move === 'climb') return along(add(e.pos, [0, 130, 0]), e.fwd, 260);
  if (e.move === 'dive') return leadPoint(e.pos, prize, 300);
  if (e.move === 'missile') return jet.pos;
  if (e.move === 'limp') return along(add(e.pos, [e.breakSide * 60, -30, 0]), e.fwd, 260);
  const across = normalize([e.fwd[2] * e.breakSide, 0.25, -e.fwd[0] * e.breakSide]);
  return along(along(e.pos, across, 200), e.fwd, 60);
}

function shrikeGuns(e, world, dt) {
  e.wait -= dt;
  const prey = e.move === 'dive' && e.prize ? e.prize : world.jet;
  const far = distance(prey.pos, e.pos);
  if (e.wait > 0 || far > 620 * (prey === world.jet ? pirateSight(world) : 1) || world.phase !== 'flying') return;
  const aim = normalize(sub(leadPoint(e.pos, prey, 420), e.pos));
  if (dot(aim, e.fwd) < 0.972 || !hasShotAt(e, prey, 0.9)) return;
  e.burst += 1;
  e.wait = e.burst % 5 === 0 ? 2.4 : 0.1;
  const r = () => world.random.range(-0.02, 0.02);
  const d = normalize(add(aim, [r(), r(), r()]));
  world.shots.push({ pos: along(e.pos, d, 11), velocity: scale(d, 420), life: 1.8, damage: 3, friendly: false, by: 'SHRIKE' });
  world.emit('enemyShot', { pos: e.pos });
}

function flyShrike(e, world, dt) {
  e.moveLeft -= dt;
  if (e.move === 'lead') {
    // In the canyon there is nowhere to break to: she only has flares, and the far end.
    if (e.flares > 0 && feelsHunted(e, world) && world.time - (e.lastBreak ?? -9) > 4) {
      e.lastBreak = world.time;
      e.flares -= 1;
      releaseFlares(world, e, false);
      e.moves.unshift({ at: world.time, text: 'DROPPED FLARES' });
      e.moves.length = Math.min(e.moves.length, 3);
    }
    if ((e.pos[2] - farEndOf(e.run)) * e.run.dir > 60) begin(e, world, 'climb');
  } else if (e.move === 'thread') {
    // Through the gate and lined up, she drops into the street.
    if (flatDistance(e.pos, [e.run.x, 0, mouthOf(e.run) - e.run.dir * GATE]) < 85) begin(e, world, 'lead');
    else if (e.moveLeft <= 0) begin(e, world, 'climb');
  } else if (e.move !== 'break' && e.move !== 'limp' && feelsHunted(e, world) && world.time - (e.lastBreak ?? -9) > 5) {
    e.lastBreak = world.time;
    begin(e, world, 'break');
    if (e.flares > 0) {
      e.flares -= 1;
      releaseFlares(world, e, false);
    }
  } else if (e.moveLeft <= 0) begin(e, world, chooseMove(e, world));
  if (e.move === 'missile' && !e.fired && e.moveLeft < 1.1 && hasShotAt(e, world.jet, 0.75)) {
    e.fired = true;
    launchMissile(world, e, 'SHRIKE');
  }
  stepSlide(e, world, dt);
  const move = SHRIKE_MOVES[e.move];
  // Down the avenue she taunts: never far enough ahead to lose you, never close enough to ram.
  const ahead = (e.pos[2] - world.jet.pos[2]) * e.run.dir;
  const speed = e.move === 'lead' ? clamp(world.jet.speed + ((e.slide === null ? 78 : SLIDE.gap) - ahead) * 0.9, 84, 165) : move.speed;
  steer(e, goalFor(e, world), dt, speed, e.move === 'break' ? 1.7 : e.move === 'thread' ? 1.25 : ENEMY_TYPES.shrike.turn);
  if (e.move !== 'lead') stayClear(e, world, 22);
  // She flies over the harbour and the city, never far out of it.
  if (Math.hypot(e.pos[0], e.pos[2]) > 3300) steer(e, [0, 260, 0], dt, move.speed, 1.6);
  shrikeGuns(e, world, dt);
}
