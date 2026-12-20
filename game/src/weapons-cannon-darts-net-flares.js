// The Kestrel's four weapons and everything in flight. Darts are few and only as good as the lock
// behind them, the cannon wants a steady nose, the net takes a pirate alive, flares buy one escape.
import { add, along, blend, clamp, distance, distanceToSegment, dot, ease, length, normalize, scale, sub } from './vector-math.js';
import { firstBlock } from './city-of-port-vesper.js';
import { rightOf } from './throttle-and-turn-discipline.js';
import { DISCIPLINE, creditNerve } from './turn-discipline-that-pays.js';
import { lockPace, lockReach, towersHide } from './skies-that-change-the-fight.js';

export const WEAPONS = {
  cannon: { name: 'NOSE CANNON', rounds: 480, perSecond: 15, speed: 640, damage: 7, life: 1.15 },
  dart: { name: 'HOMING DARTS', rounds: 4, speed: 340, damage: 80, life: 6, turn: 2.9 },
  net: { name: 'NET LAUNCHER', rounds: 4, speed: 250, life: 1.9, reach: 12 },
  flare: { name: 'FLARES', rounds: 6, life: 2.6 },
};
export const LOCK = { seen: 2250, cone: 0.36, seconds: 1.25, fireFrom: 0.4, beatsFlares: 0.85 };

/** What hangs under the wings; `figures` are what the hangar's upgrades have made of it. */
export function createLoadout(figures) {
  return {
    cannon: WEAPONS.cannon.rounds + figures.rounds,
    cannonPause: 1 / (WEAPONS.cannon.perSecond * figures.rate),
    punch: WEAPONS.cannon.damage * figures.punch,
    dart: WEAPONS.dart.rounds + figures.darts,
    dartTurn: WEAPONS.dart.turn * figures.fins,
    net: WEAPONS.net.rounds,
    flare: WEAPONS.flare.rounds + figures.flares,
    netReach: WEAPONS.net.reach * figures.netReach,
    lockRate: figures.lockSpeed,
    cannonWait: 0,
  };
}

export const velocityOf = (thing) => thing.velocity ?? scale(thing.fwd, thing.speed);

/** Distance from a point to a target's skin; long hulls are capsules along their nose. */
export function skinDistance(target, p) {
  if (!target.halfLength) return distance(p, target.pos) - target.radius;
  const a = along(target.pos, target.fwd, target.halfLength);
  const b = along(target.pos, target.fwd, -target.halfLength);
  return distanceToSegment(p, a, b) - target.radius;
}

/** Where to aim so a round and a moving target arrive together. */
export function leadPoint(from, target, speed) {
  const t = distance(from, target.pos) / speed;
  return add(target.pos, scale(velocityOf(target), t));
}

// ---- lock-on ----

const offNose = (jet, target) => Math.acos(clamp(dot(jet.fwd, normalize(sub(target.pos, jet.pos))), -1, 1));

function bestTarget(world) {
  let best = null;
  let bestCost = Infinity;
  for (const e of world.enemies) {
    if (!e.lockable || e.hp <= 0) continue;
    const far = distance(e.pos, world.jet.pos);
    const cost = offNose(world.jet, e) * 900 + far * 0.5 - (e === world.lock.target ? 160 : 0);
    if (far < LOCK.seen && cost < bestCost) {
      best = e;
      bestCost = cost;
    }
  }
  return best;
}

export function cycleTarget(world) {
  const list = world.enemies.filter((e) => e.lockable && e.hp > 0 && distance(e.pos, world.jet.pos) < 2400);
  if (list.length === 0) return;
  const at = list.indexOf(world.lock.target);
  world.lock = { target: list[(at + 1) % list.length], share: 0, held: true, hidden: false };
}

/** The lock ring closes while the target stays ahead, in range and out of cover. */
function stepLock(world, dt) {
  const lock = world.lock;
  if (lock.target && (lock.target.hp <= 0 || !world.enemies.includes(lock.target))) {
    lock.target = null;
    lock.held = false;
    lock.share = 0;
  }
  if (!lock.held || !lock.target) {
    const next = bestTarget(world);
    if (next !== lock.target) {
      lock.target = next;
      lock.share = 0;
    }
  }
  if (!lock.target) return;
  const far = distance(lock.target.pos, world.jet.pos);
  const off = offNose(world.jet, lock.target);
  lock.hidden = world.tick % 6 === 0 ? firstBlock(world.jet.pos, lock.target.pos)?.box != null : lock.hidden;
  if (off < LOCK.cone && far < lockReach(world) && !lock.hidden) {
    const quality = 1.15 - (off / LOCK.cone) * 0.6;
    lock.share = Math.min(1, lock.share + (dt / LOCK.seconds) * quality * world.loadout.lockRate * lockPace(world));
  } else lock.share = Math.max(0, lock.share - dt * 0.9);
}

/** Which way to a target that is off the glass, or too far to lock: '' when the nose is near enough. */
export function wayToTarget(jet, target, reach) {
  const to = normalize(sub(target.pos, jet.pos));
  const ahead = dot(to, jet.fwd);
  const aside = dot(to, rightOf(jet));
  const turn = aside < 0 ? 'LEFT' : 'RIGHT';
  if (ahead < -0.25) return `TARGET BEHIND YOU: TURN ${turn}`;
  if (Math.acos(clamp(ahead, -1, 1)) >= LOCK.cone) {
    const above = to[1] - jet.fwd[1];
    if (Math.abs(above) > Math.abs(aside) * 1.3) return above > 0 ? 'TARGET ABOVE YOU: PULL UP TO IT' : 'TARGET BELOW YOU: NOSE DOWN';
    return `TARGET ON YOUR ${turn}: TURN ${turn}`;
  }
  const far = distance(target.pos, jet.pos);
  return far >= reach ? `TARGET ${(far / 1000).toFixed(1)} KM OFF: CLOSE TO ${(reach / 1000).toFixed(1)}` : '';
}

/**
 * What pressing the trigger would do right now, said before it is pressed, as "DO THIS: AND THIS HAPPENS".
 * A second line, when there is one, is the other choice.
 */
export function previewShot(world) {
  const { lock, loadout, jet } = world;
  if (!lock.target) return [];
  const far = distance(lock.target.pos, jet.pos);
  const way = wayToTarget(jet, lock.target, lockReach(world));
  if (way && lock.share < LOCK.fireFrom) return [way];
  if (lock.target.tagOnly) {
    if (loadout.net <= 0) return ['NO NETS: LAND TO RELOAD'];
    return far < 420 ? ['NET NOW: TAGS HER', 'GUNS: YOU LOSE THE CARGO'] : ['CLOSE TO 400 M: THEN NET HER', 'GUNS: YOU LOSE THE CARGO'];
  }
  if (lock.hidden) return ['FIRE NOW: HITS THE TOWER', 'CLIMB: CLEAR SHOT'];
  if (loadout.dart === 0) {
    if (loadout.cannon === 0) return ['ALL GUNS DRY: LAND TO REARM'];
    return far < WEAPONS.cannon.speed * WEAPONS.cannon.life ? ['DARTS GONE: CANNON REACHES'] : [`CANNON: CLOSE ${Math.round((far - WEAPONS.cannon.speed * WEAPONS.cannon.life) / 10) * 10} M MORE`];
  }
  if (lock.share >= LOCK.beatsFlares) {
    // Rounds already on their way may finish the job before a dart could arrive.
    const inTheAir = world.shots.filter((s) => s.friendly && dot(normalize(sub(lock.target.pos, s.pos)), normalize(s.velocity)) > 0.99).length;
    if (inTheAir && lock.target.hp <= (inTheAir + 3) * loadout.punch) return ['GUNS HAVE IT: SAVE THE DART'];
    const end = foreseeDart(world);
    if (end === 'HIT') return ['FIRE NOW: HIT'];
    if (end === 'TOWER') return ['FIRE NOW: HITS THE TOWER'];
    return [end === 'MISS' ? 'FIRE NOW: IT MAY MISS' : `FIRE NOW: HITS ${end}`];
  }
  const wait = (((LOCK.beatsFlares - lock.share) * LOCK.seconds) / loadout.lockRate / lockPace(world)).toFixed(1);
  if (lock.share >= LOCK.fireFrom) return [lock.target.flares > 0 ? 'FIRE NOW: FLARES FOOL IT' : 'FIRE NOW: IT MAY MISS', `HOLD ${wait} S: SURE HIT`];
  return [`HOLD NOSE ON: LOCK IN ${wait} S`];
}

// ---- the triggers ----

function fireCannon(world, dt) {
  const { jet, loadout, lock } = world;
  loadout.cannonWait -= dt;
  if (!world.controls.fire || loadout.cannon <= 0) return;
  while (loadout.cannonWait <= 0 && loadout.cannon > 0) {
    loadout.cannonWait += loadout.cannonPause;
    loadout.cannon -= 1;
    world.tally.shotsFired += 1;
    let aim = jet.fwd;
    const muzzle = along(jet.pos, jet.fwd, 11);
    if (lock.target) {
      const want = normalize(sub(leadPoint(muzzle, lock.target, WEAPONS.cannon.speed), muzzle));
      if (dot(want, jet.fwd) > 0.994) aim = want;
    }
    const wobble = [world.random.range(-1, 1), world.random.range(-1, 1), world.random.range(-1, 1)];
    aim = normalize(along(aim, wobble, 0.004));
    world.shots.push({ pos: muzzle, velocity: scale(aim, WEAPONS.cannon.speed), life: WEAPONS.cannon.life, damage: loadout.punch, friendly: true });
    world.emit('cannon', { pos: muzzle });
  }
}

function fireDart(world) {
  const { jet, loadout, lock } = world;
  if (loadout.dart <= 0) return world.emit('empty', { what: 'DARTS' });
  if (!lock.target || lock.share < LOCK.fireFrom) return world.emit('empty', { what: 'LOCK' });
  world.missiles.push(newDart(world));
  loadout.dart -= 1;
  world.tally.dartsFired += 1;
  world.emit('dart', { pos: jet.pos, target: lock.target });
}

function fireNet(world) {
  const { jet, loadout, lock } = world;
  if (loadout.net <= 0) return world.emit('empty', { what: 'NETS' });
  loadout.net -= 1;
  world.tally.netsFired += 1;
  const from = along(jet.pos, jet.fwd, 8);
  const speed = WEAPONS.net.speed + jet.speed * 0.5;
  const falling = world.wards.find((w) => w.falling);
  const prey = falling ?? lock.target;
  let aim = jet.fwd;
  if (prey) {
    const want = normalize(sub(leadPoint(from, prey, speed), from));
    if (dot(want, jet.fwd) > 0.9) aim = want;
  }
  world.nets.push({ pos: from, velocity: scale(aim, speed), life: WEAPONS.net.life, age: 0, prey });
  world.emit('net', { pos: from });
}

function dropFlares(world) {
  if (world.loadout.flare <= 0) return world.emit('empty', { what: 'FLARES' });
  world.loadout.flare -= 1;
  releaseFlares(world, world.jet, true);
}

export function releaseFlares(world, from, friendly) {
  const right = rightOf(from);
  for (const side of [-1, 1]) {
    const v = add(scale(velocityOf(from), 0.45), add(scale(right, side * 26), [0, -8, 0]));
    world.flares.push({ pos: [...from.pos], velocity: v, life: WEAPONS.flare.life, friendly });
  }
  world.emit('flare', { pos: from.pos });
  for (const m of world.missiles) {
    if (m.friendly === friendly || distance(m.pos, from.pos) > 420) continue;
    if (m.homing < LOCK.beatsFlares) m.target = world.flares[world.flares.length - 1];
  }
}

// ---- things in flight ----

export function launchMissile(world, from, name, damage = 26) {
  world.missiles.push({
    pos: along(from.pos, from.fwd, from.radius + 4), fwd: normalize(sub(world.jet.pos, from.pos)), up: [0, 1, 0],
    speed: 90, top: 245, target: world.jet, homing: 0.55, life: 7.5, damage, friendly: false, name,
  });
  world.emit('enemyMissile', { pos: from.pos, name });
}

/** An unguided rocket thrown back at a pursuer: it passes `wide` metres off, unless you steer into it. */
export function fireRocket(world, from, wide) {
  const { jet } = world;
  const muzzle = from.pos;
  // The two close on each other, so they meet long before the rocket has flown the whole gap.
  const meet = along(jet.pos, jet.velocity, distance(muzzle, jet.pos) / (jet.speed + 100));
  const aim = normalize(sub(along(meet, rightOf(jet), wide), muzzle));
  world.missiles.push({ pos: along(muzzle, aim, 8), fwd: aim, up: [0, 1, 0], speed: 60, top: 130, target: null, homing: 0, life: 4, damage: 14, friendly: false, name: from.name, rocket: true });
  world.emit('enemyRocket', { pos: muzzle, name: from.name });
}

/** A missile that goes by close without hitting is worth telling: how near it came to the wing, in metres. */
function noticeNearMiss(world, m) {
  const { jet } = world;
  const right = rightOf(jet);
  const gap = distanceToSegment(m.pos, along(jet.pos, right, -9), along(jet.pos, right, 9));
  if (gap >= (m.nearest ?? 60) && m.nearest < 22 && !m.told) {
    m.told = true;
    world.notice = { text: `MISSED BY ${Math.max(1, Math.round(m.nearest))} M`, at: world.time, strong: true };
    creditNerve(world, DISCIPLINE.nearMiss, 'NEAR MISS');
    world.emit('nearMiss', { pos: m.pos, metres: m.nearest });
  }
  m.nearest = Math.min(m.nearest ?? 60, gap);
}

function stepShots(world, dt) {
  for (const s of world.shots) {
    const from = s.pos;
    s.pos = along(s.pos, s.velocity, dt);
    s.life -= dt;
    const wall = firstBlock(from, s.pos);
    if (wall) {
      s.life = 0;
      const saved = !s.friendly && wall.box && distance(wall.point, world.jet.pos) < 260;
      if (saved) world.tally.shotsStopped += 1;
      world.emit(s.friendly ? 'ricochet' : 'coverHit', { pos: wall.point, saved });
      continue;
    }
    if (s.friendly) {
      const struck = world.enemies.find((e) => e.hp > 0 && skinDistance(e, s.pos) < 3.5 + length(s.velocity) * dt * 0.5);
      if (struck) {
        s.life = 0;
        world.tally.shotsHit += 1;
        world.hurtEnemy(struck, s.damage, 'cannon', s.pos);
      }
    } else if (distanceToSegment(world.jet.pos, from, s.pos) < 5.5) {
      s.life = 0;
      world.hurtJet(s.damage, s.by, s.pos);
    } else {
      const ward = world.wards.find((w) => w.hp > 0 && distanceToSegment(w.pos, from, s.pos) < w.radius);
      if (ward) {
        s.life = 0;
        world.hurtWard(ward, s.damage, s.pos);
      }
    }
  }
  world.shots = world.shots.filter((s) => s.life > 0);
}

/** One step of a missile's flight toward a target, or straight on without one. */
export function flyMissile(m, target, dt) {
  m.life -= dt;
  m.speed = Math.min(m.top, m.speed + 190 * dt);
  if (target) {
    const want = normalize(sub(leadPoint(m.pos, target, m.speed), m.pos));
    m.fwd = normalize(blend(m.fwd, want, ease((m.turn ?? WEAPONS.dart.turn) * (0.45 + m.homing), dt)));
  }
  m.pos = along(m.pos, m.fwd, m.speed * dt);
}

/** The dart as it would leave the rail this moment. */
function newDart(world) {
  const { jet, loadout, lock } = world;
  return {
    pos: add(along(jet.pos, rightOf(jet), (loadout.dart % 2 ? 1 : -1) * 4), scale(jet.up, -1)),
    fwd: [...jet.fwd], up: [...jet.up], speed: jet.speed + 40, top: WEAPONS.dart.speed,
    target: lock.target, homing: lock.share, life: WEAPONS.dart.life, damage: WEAPONS.dart.damage, turn: loadout.dartTurn, friendly: true, name: 'DART',
  };
}

/** Fly a dart in the mind at the target's present course: 'HIT', 'TOWER', 'MISS', or the name of who is in the way. */
export function foreseeDart(world) {
  const dart = newDart(world);
  const t = world.lock.target;
  const mark = { pos: [...t.pos], velocity: velocityOf(t) ?? [0, 0, 0], fwd: t.fwd, radius: t.radius, halfLength: t.halfLength };
  while (dart.life > 1.5) {
    const from = dart.pos;
    flyMissile(dart, mark, 1 / 30);
    mark.pos = along(mark.pos, mark.velocity, 1 / 30);
    // The first hull met takes the dart, in the same order as the real flight.
    const struck = world.enemies.find((e) => e.hp > 0 && skinDistance(e === t ? mark : e, dart.pos) < 9);
    if (firstBlock(from, dart.pos)) return 'TOWER';
    if (struck) return struck === t ? 'HIT' : struck.name;
  }
  return 'MISS';
}

function stepMissiles(world, dt) {
  for (const m of world.missiles) {
    // A tower between a pirate missile and the jet breaks its lock for good: it flies on, blind.
    if (m.target === world.jet && m.life < 6.9 && world.tick % 4 === 0 && towersHide(world)) {
      const tower = firstBlock(m.pos, world.jet.pos)?.box;
      if (tower) {
        m.target = null;
        world.tally.locksBroken += 1;
        world.emit('lockBroken', { name: tower.name });
      }
    }
    const alive = m.target && (m.target === world.jet || m.target.hp > 0 || m.target.life > 0);
    const from = m.pos;
    flyMissile(m, alive ? m.target : null, dt);
    const wall = firstBlock(from, m.pos);
    if (wall || m.life <= 0) {
      m.life = 0;
      world.emit('blast', { pos: wall ? wall.point : m.pos, size: 10 });
      if (!m.friendly && wall?.box) world.emit('coverSaved', { name: wall.box.name });
      continue;
    }
    if (m.friendly) {
      const struck = world.enemies.find((e) => e.hp > 0 && skinDistance(e, m.pos) < 9);
      if (struck) {
        m.life = 0;
        world.tally.dartsHit += 1;
        world.hurtEnemy(struck, m.damage, 'dart', m.pos);
        world.emit('blast', { pos: m.pos, size: 12 });
      }
    } else if (distance(m.pos, world.jet.pos) < 9) {
      m.life = 0;
      world.hurtJet(m.damage, m.name, m.pos);
      world.emit('blast', { pos: m.pos, size: 14 });
    } else noticeNearMiss(world, m);
  }
  world.missiles = world.missiles.filter((m) => m.life > 0);
}

function stepNets(world, dt) {
  for (const n of world.nets) {
    n.age += dt;
    n.life -= dt;
    if (n.prey && (n.prey.hp > 0 || n.prey.falling)) {
      const speed = length(n.velocity);
      const want = normalize(sub(leadPoint(n.pos, n.prey, speed), n.pos));
      n.velocity = scale(normalize(blend(normalize(n.velocity), want, ease(2.2, dt))), speed);
    }
    n.pos = along(n.pos, n.velocity, dt);
    if (firstBlock(n.pos, along(n.pos, n.velocity, dt))) n.life = 0;
    const ward = world.wards.find((w) => w.falling && distance(w.pos, n.pos) < w.radius + world.loadout.netReach);
    if (ward) {
      n.life = 0;
      world.emit('caught', { pos: ward.pos, ward });
      continue;
    }
    const prey = world.enemies.find((e) => e.hp > 0 && (e.netable || e.tagOnly) && skinDistance(e, n.pos) < world.loadout.netReach);
    if (prey) {
      n.life = 0;
      world.netEnemy(prey, n.pos);
    }
  }
  world.nets = world.nets.filter((n) => n.life > 0);
}

function stepFlareDrift(world, dt) {
  for (const f of world.flares) {
    f.life -= dt;
    f.velocity = [f.velocity[0] * (1 - dt), f.velocity[1] - 12 * dt, f.velocity[2] * (1 - dt)];
    f.pos = along(f.pos, f.velocity, dt);
  }
  world.flares = world.flares.filter((f) => f.life > 0);
}

/** Missiles chasing the jet, nearest first: the warning light and the flare decision. */
export const incoming = (world) => world.missiles.filter((m) => !m.friendly && m.target === world.jet).sort((a, b) => distance(a.pos, world.jet.pos) - distance(b.pos, world.jet.pos));

export function stepWeapons(world, dt) {
  stepLock(world, dt);
  if (world.phase === 'flying') {
    const c = world.controls;
    fireCannon(world, dt);
    if (c.dart) fireDart(world);
    if (c.net) fireNet(world);
    if (c.flare) dropFlares(world);
    if (c.cycle) cycleTarget(world);
  }
  stepShots(world, dt);
  stepMissiles(world, dt);
  stepNets(world, dt);
  stepFlareDrift(world, dt);
}
