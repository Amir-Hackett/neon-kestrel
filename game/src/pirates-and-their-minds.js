// The Gutterwind Gang: every pirate machine, how it flies and what it wants. Each small mind picks a
// prey (a depot, a tram, the Kestrel) and says nothing; the rival ace's own file does the talking.
import { add, along, clamp, cross, distance, dot, ease, flatDistance, normalize, rotateAbout, scale, sub } from './vector-math.js';
import { firstBlock, highestRoof, surfaceAt } from './city-of-port-vesper.js';
import { launchMissile, leadPoint } from './weapons-cannon-darts-net-flares.js';
import { pirateSight } from './skies-that-change-the-fight.js';

/** One row for each enemy type; `size` scales its model. The title screen's count is read from this table. */
export const ENEMY_TYPES = {
  drone: { name: 'TICK DRONE', threat: 'drains depots', hp: 21, radius: 9, size: 2.5, speed: 58, turn: 1.1, points: 100, netable: true },
  glider: { name: 'ROTOR-GLIDER', threat: 'door gunner', hp: 48, radius: 11, size: 2, speed: 56, turn: 0.8, points: 150, netable: true },
  tug: { name: 'WINCH TUG', threat: 'steals trams', hp: 42, radius: 10, size: 1.8, speed: 20, turn: 0.5, points: 150, netable: false },
  blimp: { name: 'SMUGGLER BLIMP', threat: 'must not be shot', hp: 120, radius: 15, halfLength: 32, size: 1.25, speed: 24, turn: 0.2, points: 0, netable: false },
  flak: { name: 'FLAK CAR', threat: 'bursts over roofs', hp: 63, radius: 11, size: 1.7, speed: 0, turn: 0, points: 200, netable: false },
  shrike: { name: 'SHRIKE', threat: 'rival ace', hp: 250, radius: 12, size: 1.9, speed: 118, turn: 0.8, points: 900, netable: false, dartShare: 0.55 },
  airship: { name: 'THE TOLLKEEPER', threat: 'boss airship', hp: 900, radius: 47, halfLength: 146, size: 1.4, speed: 13, turn: 0.1, points: 2500, netable: false },
};

let nextId = 1;
/** Every sortie numbers its pirates from one, so the same seed always flies the same. */
export function startCountingPirates() {
  nextId = 1;
}
export function createPirate(type, pos, heading = [0, 0, 1], more = {}) {
  const t = ENEMY_TYPES[type];
  return {
    id: nextId++, type, name: t.name, pos: [...pos], fwd: normalize(heading), up: [0, 1, 0], speed: t.speed,
    hp: t.hp, maxHp: t.hp, radius: t.radius, size: t.size, halfLength: t.halfLength ?? 0, netable: t.netable, lockable: true,
    flares: 0, age: 0, wait: 1, burst: 0, floor: 60, hitFlash: 0, post: [...pos], ...more,
  };
}

/** Turn toward a goal at this machine's own rate, leaning into it, and move. */
export function steer(e, goal, dt, speed, turn) {
  const want = normalize(sub(goal, e.pos));
  const flat = normalize([e.fwd[0], 0, e.fwd[2]]);
  const side = flat[0] * want[2] - flat[2] * want[0];
  const ahead = flat[0] * want[0] + flat[2] * want[2];
  const yaw = clamp(Math.atan2(side, ahead), -turn * dt, turn * dt);
  let f = rotateAbout(flat, [0, 1, 0], -yaw);
  const climb = clamp(want[1], -0.75, 0.75);
  e.climb = (e.climb ?? 0) + (climb - (e.climb ?? 0)) * ease(1.8, dt);
  f = normalize([f[0], e.climb, f[2]]);
  e.lean = (e.lean ?? 0) + ((yaw / dt / turn) * 0.95 - (e.lean ?? 0)) * ease(3, dt);
  const right = normalize(cross(f, [0, 1, 0]));
  e.fwd = f;
  e.up = rotateAbout(cross(right, f), f, e.lean);
  e.speed += (speed - e.speed) * ease(1.2, dt);
  e.velocity = scale(f, e.speed);
  e.pos = along(e.pos, e.velocity, dt);
}

/** Keep above the roofs ahead; checked a few times a second. */
export function stayClear(e, world, spare) {
  if ((world.tick + e.id * 7) % 12 === 0) e.floor = highestRoof(e.pos, e.fwd, 170) + spare;
  if (e.pos[1] < e.floor) {
    e.pos[1] += Math.min(0.9, (e.floor - e.pos[1]) * 0.06);
  }
}

const canSee = (from, to) => firstBlock(from, to)?.box == null;

/**
 * Close work: a place just ahead of the Kestrel that swaps sides every few seconds, so whoever flies
 * at it keeps crossing the windscreen, near enough to be known by shape. Too near, it climbs away.
 */
function acrossTheNose(e, jet) {
  if (distance(e.pos, jet.pos) < 75) return add(along(e.pos, e.fwd, 120), [0, 140, 0]);
  const flat = normalize([jet.fwd[0], 0, jet.fwd[2]]);
  const side = Math.sin(e.age * 0.6 + e.id * 1.9) > 0 ? 130 : -130;
  return add(along(jet.pos, flat, 200 + (e.id % 3) * 50), [-flat[2] * side, 10 + (e.id % 2) * 16, flat[0] * side]);
}

/** Short aimed bursts with honest spread: cover, speed and turning all spoil them. */
function shootBursts(e, world, dt, { range, pause, rounds, damage, spread, speed = 330 }) {
  e.wait -= dt;
  const prey = e.prey?.hp > 0 && distance(e.prey.pos, e.pos) < range ? e.prey : world.jet;
  // Dark and fog hide the jet; what they came to wreck stands where it always stood.
  const sees = prey === world.jet ? range * pirateSight(world) : range;
  if (e.wait > 0 || distance(prey.pos, e.pos) > sees || world.phase !== 'flying') return;
  if (e.burst === 0 && !canSee(e.pos, prey.pos)) {
    e.wait = 0.5;
    return;
  }
  e.burst = e.burst === 0 ? rounds : e.burst - 1;
  e.wait = e.burst === 1 ? pause * world.random.range(0.8, 1.3) : 0.1;
  if (e.burst === 1) e.burst = 0;
  const from = add(e.pos, [0, -2, 0]);
  const aim = normalize(sub(leadPoint(from, prey, speed), from));
  const r = () => world.random.range(-spread, spread);
  const d = normalize(add(aim, [r(), r(), r()]));
  world.shots.push({ pos: along(from, d, e.radius + 2), velocity: scale(d, speed), life: 2.6, damage, friendly: false, by: e.name });
  world.emit('enemyShot', { pos: from });
}

const minds = {
  drone(e, world, dt) {
    const prey = e.prey?.hp > 0 ? e.prey : world.wards.find((w) => w.hp > 0);
    if (!prey) return steer(e, [0, 300, 4000], dt, e.speed, 1);
    e.prey = prey;
    // Every so often one lets go of its depot and buzzes the Kestrel.
    if (distance(e.pos, world.jet.pos) < 620 && Math.floor(e.age / 6 + e.id * 0.7) % 3 === 0) {
      e.draining = false;
      steer(e, acrossTheNose(e, world.jet), dt, 84, 1.5);
      return stayClear(e, world, 14);
    }
    const orbit = e.age * 0.7 + e.id * 1.7;
    const near = flatDistance(e.pos, prey.pos) < 130;
    const goal = [prey.pos[0] + Math.cos(orbit) * 80, prey.pos[1] + 62 + Math.sin(orbit * 1.7) * 12, prey.pos[2] + Math.sin(orbit) * 80];
    steer(e, goal, dt, near ? 30 : ENEMY_TYPES.drone.speed, 1.5);
    stayClear(e, world, 12);
    e.draining = near;
    if (near) world.hurtWard(prey, 0.65 * dt, null);
    return undefined;
  },

  glider(e, world, dt) {
    const jet = world.jet;
    // They come to the fight, but not across the whole city, and not once the job is lost.
    const hunting = distance(jet.pos, e.pos) < 1000 && flatDistance(jet.pos, e.post) < 1700 && !e.shy && !(e.prey?.hp > 0) && !world.missionWon;
    const around = e.age * 0.28 + e.id * 2.1;
    let goal = [e.post[0] + Math.cos(around) * 170, e.post[1] + Math.sin(around * 1.3) * 22, e.post[2] + Math.sin(around) * 170];
    if (e.prey?.hp > 0) goal = along(add(e.prey.pos, [Math.cos(around) * 70, 34, Math.sin(around) * 70]), e.prey.fwd ?? [0, 0, 0], 60);
    else if (hunting) goal = acrossTheNose(e, jet);
    steer(e, goal, dt, e.prey ? 74 : hunting ? 96 : ENEMY_TYPES.glider.speed, e.shy || hunting ? 1 : 0.8);
    stayClear(e, world, 16);
    shootBursts(e, world, dt, { range: 560, pause: e.prey ? 3.2 : 2.3, rounds: 5, damage: e.prey ? 1.1 : 1.7, spread: 0.05 });
  },

  tug(e, world, dt) {
    e.pos = add(e.pos, [0, Math.sin(e.age * 2 + e.id) * 2.2 * dt, 0]);
    e.velocity = [0, 0, 0];
    e.speed = 0;
  },

  blimp(e, world, dt) {
    const route = e.route;
    if (route.length && flatDistance(e.pos, route[0]) < 60) route.shift();
    if (route.length) steer(e, route[0], dt, e.speedWanted ?? ENEMY_TYPES.blimp.speed, 0.24);
    e.lean = 0;
  },

  flak(e, world, dt) {
    const far = distance(world.jet.pos, e.pos);
    const to = sub(world.jet.pos, e.pos);
    if (far < 900) e.fwd = normalize([to[0], 0, to[2]]);
    e.velocity = [0, 0, 0];
    shootBursts(e, world, dt, { range: 820, pause: 2.6, rounds: 6, damage: 4.2, spread: 0.028, speed: 380 });
  },

  airship(e, world, dt) {
    const drives = world.enemies.filter((p) => p.mount === e && p.part === 'engine' && p.hp > 0).length;
    if (e.route.length > 1 && flatDistance(e.pos, e.route[0]) < 60) e.route.shift();
    if (e.route.length) steer(e, e.route[0], dt, 3 + drives * 2.4, 0.06);
    e.lean = 0;
    e.drives = drives;
  },
};

/** Parts bolted to the boss: engines to cut, guns to silence, a vault that only opens last. */
function stepMounted(e, world, dt) {
  const ship = e.mount;
  const right = cross(ship.fwd, ship.up);
  const [x, y, z] = e.offset;
  e.pos = add(ship.pos, add(scale(right, x), add(scale(ship.up, y), scale(ship.fwd, -z))));
  e.fwd = ship.fwd;
  e.up = ship.up;
  e.velocity = ship.velocity;
  if (e.part === 'gun') {
    shootBursts(e, world, dt, { range: 700, pause: 2.8, rounds: 4, damage: 1.8, spread: 0.04, speed: 360 });
    e.missileWait = (e.missileWait ?? 9 + (e.id % 3) * 6) - dt;
    // One of her missiles in the air at a time: each is a fair question, three at once is not. Close
    // in along her flank she dare not fire one at all: that lane is the way to her engines.
    const inTheAir = world.missiles.some((m) => !m.friendly && m.name === ship.name);
    const far = distance(world.jet.pos, e.pos);
    if (e.missileWait < 0 && !inTheAir && far > 340 && far < 1100 * pirateSight(world) && canSee(e.pos, world.jet.pos)) {
      e.missileWait = 27;
      launchMissile(world, e, 'THE TOLLKEEPER', 15);
    }
  }
}

export function stepPirates(world, dt) {
  for (const e of world.enemies) {
    e.age += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    if (e.hp <= 0) continue;
    if (e.mount) stepMounted(e, world, dt);
    else if (e.mind) e.mind(e, world, dt);
    else minds[e.type](e, world, dt);
    if (!e.mount && e.pos[1] < surfaceAt(e.pos[0], e.pos[2]) + 8 && e.type !== 'flak') e.pos[1] = surfaceAt(e.pos[0], e.pos[2]) + 8;
  }
  world.enemies = world.enemies.filter((e) => e.hp > 0);
}

/**
 * A copy of a pirate that can be flown ahead against a jet that is only imagined: the same mind, but
 * its guns stay cold and nothing in the real sortie is touched. Null for one whose mind has dice in it.
 */
export function imagine(e, world) {
  if (e.type !== 'glider') return null;
  const ghost = { ...e, pos: [...e.pos], fwd: [...e.fwd], up: [...e.up] };
  const dream = { ...world, phase: 'imagined' };
  if (e.prey) ghost.prey = { ...e.prey, pos: [...e.prey.pos] };
  return (jet, dt) => {
    dream.jet = jet;
    // Minds think sixty times a second, however long a step is imagined.
    for (let left = Math.round(dt * 60); left > 0; left -= 1) {
      dream.tick += 1;
      ghost.age += 1 / 60;
      // What it hunts flies on too.
      if (ghost.prey) ghost.prey.pos = along(ghost.prey.pos, ghost.prey.velocity, 1 / 60);
      minds.glider(ghost, dream, 1 / 60);
    }
    return ghost.pos;
  };
}

/** Is this pirate pointing at the jet with nothing in between? */
export const hasShotAt = (e, target, cone) => dot(e.fwd, normalize(sub(target.pos, e.pos))) > cone && canSee(e.pos, target.pos);
