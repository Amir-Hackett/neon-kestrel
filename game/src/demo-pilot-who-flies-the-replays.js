// The demo pilot. It sees the same world the player does and answers with the same controls object, so
// the title's demo sorties, the replays and the play-tests all run through the real game loop.
import { add, along, clamp, distance, dot, normalize, sub, wrapAngle } from './vector-math.js';
import { STRIP, highestRoof } from './city-of-port-vesper.js';
import { FLIGHT, bankOf, rightOf } from './throttle-and-turn-discipline.js';
import { approachNumbers, LANDING } from './landings-and-crashes-that-read.js';
import { incoming, leadPoint, LOCK, WEAPONS } from './weapons-cannon-darts-net-flares.js';
import { IDLE_CONTROLS } from './one-sortie-from-launch-to-verdict.js';

const pitchOf = (jet) => Math.asin(clamp(jet.fwd[1], -1, 1));
const yawOf = (d) => Math.atan2(d[0], -d[2]);

/** Point the jet at a place: bank for the heading, pull for the rest. */
function flyAt(world, c, goal, { low = false, speed = 128 } = {}) {
  const jet = world.jet;
  const to = sub(goal, jet.pos);
  const flat = Math.hypot(to[0], to[2]);
  const off = wrapAngle(yawOf(to) - yawOf(jet.fwd));
  let wantPitch = Math.atan2(to[1], Math.max(flat, 40));
  if (Math.abs(off) > 0.9) wantPitch = clamp(wantPitch, -0.12, 0.25);
  if (!low) {
    const reach = clamp(jet.speed * 3.2, 200, 520);
    const roof = Math.max(highestRoof(jet.pos, normalize([jet.fwd[0], 0, jet.fwd[2]]), reach, 34), highestRoof(jet.pos, normalize([to[0], 0, to[2]]), Math.min(reach, flat), 34));
    const short = roof + 34 - jet.pos[1];
    if (short > -jet.speed * 0.5) wantPitch = Math.max(wantPitch, clamp(short / 130 + 0.12, 0, 0.8));
  }
  const floor = 30 - jet.pos[1];
  if (floor > -jet.speed * 0.6) wantPitch = Math.max(wantPitch, clamp(floor / 60 + 0.1, -0.05, 0.6));
  const bank = bankOf(jet);
  c.bank = clamp(off * 2.1, -1, 1);
  const climb = clamp((wantPitch - pitchOf(jet)) * 3.2, -1, 1);
  c.pitch = clamp(climb * Math.max(0.25, Math.cos(bank)) + Math.abs(Math.sin(bank)) * clamp(Math.abs(off) * 1.1, 0, 0.9), -1, 1);
  holdSpeed(jet, c, speed);
  return Math.abs(off);
}

function holdSpeed(jet, c, speed) {
  const gap = speed - jet.speed;
  c.throttle = clamp(gap * 0.14 + (0.16 + (speed / FLIGHT.topSpeed) ** 2 * 0.9 - jet.throttle) * 3, -1, 1);
  c.brake = gap < -22;
}

/** A whole approach: line up far out, gear, hold the slope, ease into the wire. */
function flyApproach(world, c, hard = false) {
  const jet = world.jet;
  const side = world.approachSide ?? (jet.pos[0] >= STRIP.x ? 1 : -1);
  world.approachSide = side;
  const end = STRIP.x + side * STRIP.halfLength;
  const out = (jet.pos[0] - end) * side;
  const lined = Math.abs(jet.pos[2] - STRIP.z) < 70 + out * 0.12 && jet.fwd[0] * side < -0.5;
  if (out < 260 && out > -2 * STRIP.halfLength && !lined) world.goAround = true;
  if (out < -STRIP.halfLength * 2.2) world.goAround = true;
  if (world.goAround) {
    const turnIn = [end + side * 1500, STRIP.y + 190, STRIP.z + (jet.pos[2] > STRIP.z ? 260 : -260)];
    if (distance(jet.pos, turnIn) < 330) world.goAround = false;
    return flyAt(world, c, turnIn, { speed: 125 });
  }
  const aimX = out > 900 ? end + side * (out - 420) : end + side * Math.max(out - 230, -120);
  const d = (aimX - end) * side;
  const goal = [aimX, STRIP.y + LANDING.wheelHeight + Math.max(0, d + 60) * 0.075, STRIP.z];
  if (hard && out < 260) goal[1] = STRIP.y - 60;
  const near = out < 900;
  if (near && lined && !jet.gearDown) c.gear = true;
  flyAt(world, c, goal, { low: lined, speed: near ? (hard ? 82 : 71) : 118 });
  if (out < 130 && !hard) {
    // Flare: trade the last of the sink for a soft touch.
    const n = approachNumbers(jet);
    const wantSink = clamp((jet.pos[1] - STRIP.y - LANDING.wheelHeight) * 0.35, 1.6, 5.5);
    c.pitch = clamp((n.sink - wantSink) * 0.22, -0.4, 0.7);
    c.bank = clamp(-jet.fwd[2] * side * -1.5, -0.2, 0.2) * 0;
    holdSpeed(jet, c, 66);
  }
  return undefined;
}

function shootAt(world, c, target) {
  const { jet, lock, loadout } = world;
  const far = distance(target.pos, jet.pos);
  const aim = normalize(sub(leadPoint(jet.pos, target, WEAPONS.cannon.speed), jet.pos));
  const on = dot(aim, jet.fwd);
  if (lock.target === target && lock.share > 0.93 && loadout.dart > 0 && world.time - (world.lastDart ?? -9) > 2.2 && far > 120 && target.type !== 'drone') {
    if (lock.share >= LOCK.beatsFlares) c.dart = true;
    if (c.dart) world.lastDart = world.time;
  }
  c.fire = on > 0.993 && far < 640;
}

/** Chase a target, extending away when it is too close to turn onto. */
function hunt(world, c, target, { shoot = true } = {}) {
  const jet = world.jet;
  const far = distance(target.pos, jet.pos);
  const behind = dot(normalize(sub(target.pos, jet.pos)), jet.fwd) < 0.2;
  if ((far < 190 && behind) || far < 70) world.extend = world.time + 2.4;
  if (world.time < (world.extend ?? 0)) return flyAt(world, c, along(add(jet.pos, [0, 40, 0]), jet.fwd, 400), { speed: 150 });
  const slow = target.halfLength || (target.speed ?? 0) < 40;
  flyAt(world, c, leadPoint(jet.pos, target, WEAPONS.cannon.speed), { low: far < 420 && target.pos[1] > 60 && jet.pos[1] > target.pos[1] - 10, speed: far > 700 ? 172 : slow ? 100 : 122 });
  if (shoot) shootAt(world, c, target);
  return undefined;
}

function netIt(world, c, target, reach = 380) {
  hunt(world, c, target, { shoot: false });
  const want = normalize(sub(target.pos, world.jet.pos));
  if (world.loadout.net > 0 && dot(want, world.jet.fwd) > 0.965 && distance(target.pos, world.jet.pos) < reach && world.time - (world.lastNet ?? -9) > 1.8) {
    world.lastNet = world.time;
    c.net = true;
  }
}

const nearest = (world, test) => world.enemies.filter((e) => e.hp > 0 && test(e)).sort((a, b) => distance(a.pos, world.jet.pos) - distance(b.pos, world.jet.pos))[0];
const holdTarget = (world, c, target) => {
  if (world.lock.target !== target && world.tick % 10 === 0) c.cycle = true;
};

const plans = {
  firstlight(world, c) {
    const ring = world.rings.find((r) => !r.passed);
    const far = distance(ring.pos, world.jet.pos);
    const wide = along(ring.pos, ring.normal, -clamp(far * 0.45, 0, 190));
    flyAt(world, c, far < 170 ? along(ring.pos, ring.normal, 30) : wide, { low: far < 260, speed: 98 });
  },
  blimp(world, c) {
    const guard = nearest(world, (e) => e.type === 'glider' && distance(e.pos, world.jet.pos) < 420);
    if (!world.blimp.tagged) return netIt(world, c, world.blimp);
    if (guard && distance(world.blimp.pos, world.jet.pos) < 300) return hunt(world, c, guard);
    const around = world.time * 0.35;
    return flyAt(world, c, add(world.blimp.pos, [Math.cos(around) * 260, 70, Math.sin(around) * 260]), { speed: 96 });
  },
  tram(world, c) {
    if (world.tram.falling) return netIt(world, c, world.tram, 520);
    const tug = nearest(world, (e) => e.type === 'tug' && world.cables.some((k) => k.tug === e && !k.snapped));
    if (!tug) return undefined;
    holdTarget(world, c, tug);
    return hunt(world, c, tug);
  },
  alive(world, c) {
    const prey = nearest(world, (e) => e.type === 'glider');
    if (world.loadout.net === 0) return flyApproach(world, c);
    holdTarget(world, c, prey);
    return netIt(world, c, prey, 260);
  },
  tollkeeper(world, c) {
    const part = nearest(world, (e) => e.part === 'engine') ?? (world.vault.hp > 0 ? world.vault : null);
    if (!part) return undefined;
    holdTarget(world, c, part);
    return hunt(world, c, part);
  },
  mercy(world, c) {
    const raider = world.enemies.filter((e) => e.hp > 0).sort((a, b) => distance(a.pos, world.medic.pos) - distance(b.pos, world.medic.pos))[0];
    if (raider) {
      holdTarget(world, c, raider);
      return hunt(world, c, raider);
    }
    const around = world.time * 0.4;
    return flyAt(world, c, add(world.medic.pos, [Math.cos(around) * 240, 150, Math.sin(around) * 240]), { speed: 105 });
  },
  deadair(world, c) {
    const dish = nearest(world, (e) => e.type === 'dish');
    if (!dish) return undefined;
    holdTarget(world, c, dish);
    return hunt(world, c, dish);
  },
  hunter(world, c) {
    const prey = nearest(world, (e) => e.lockable);
    if (prey) {
      holdTarget(world, c, prey);
      return hunt(world, c, prey);
    }
    return flyAt(world, c, [0, 300, 600], { speed: 125 });
  },
};

/**
 * One step of flying. `mood` is 'win' (fly the mission, then land), or a way to lose that a player
 * could also choose: 'burner' holds the afterburner until the tanks are dry, 'hard' slams the landing,
 * 'reckless' never looks at the roofs.
 */
export function demoPilot(world, mood = 'win') {
  const c = { ...IDLE_CONTROLS };
  const jet = world.jet;
  if (world.phase !== 'flying') return c;
  if (mood === 'burner') return flyDry(world, c);
  if (mood === 'reckless') return flyReckless(world, c);
  if (world.mustLand || world.missionWon || mood === 'hard') flyApproach(world, c, mood === 'hard');
  else (plans[world.mission.id] ?? plans.hunter)(world, c);
  const chased = incoming(world)[0];
  if (chased && distance(chased.pos, jet.pos) < 230 && world.time - (world.lastFlare ?? -9) > 1.5) {
    c.flare = true;
    world.lastFlare = world.time;
  }
  if (world.mustLand && world.mission.id === 'hotroof') fightOnTheWayIn(world, c);
  return c;
}

/** On a hot approach, spend a dart on whoever is already in front. */
function fightOnTheWayIn(world, c) {
  const { lock, loadout } = world;
  if (lock.target && lock.share >= 0.9 && loadout.dart > 0 && world.time - (world.lastDart ?? -9) > 2.5) {
    c.dart = true;
    world.lastDart = world.time;
  }
}

function flyDry(world, c) {
  if (world.condition.fuelOut) {
    flyAt(world, c, [STRIP.x + STRIP.halfLength, STRIP.y, STRIP.z], { low: true, speed: 90 });
    c.pitch = clamp(c.pitch, -0.5, 0.25);
    return c;
  }
  const around = world.time * 0.22;
  const burning = world.condition.fuel > 1.5;
  const goal = burning ? [1300 + Math.cos(around) * 1400, 330, -500 + Math.sin(around) * 1100] : [STRIP.x, 260, STRIP.z];
  flyAt(world, c, goal, { speed: 200 });
  c.burner = true;
  return c;
}

function flyReckless(world, c) {
  flyAt(world, c, [-150, 120, -450], { low: true, speed: 190 });
  c.burner = world.time > 1;
  return c;
}

export const demoLooksAt = (world) => rightOf(world.jet);
