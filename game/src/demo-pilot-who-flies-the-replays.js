// The demo pilot. It sees the same world the player does and answers with the same controls object, so
// the title's demo sorties, the replays and the play-tests all run through the real game loop.
import { add, along, clamp, distance, dot, normalize, sub, wrapAngle } from './vector-math.js';
import { STRIP, firstBlock, highestRoof } from './city-of-port-vesper.js';
import { FLIGHT, bankOf, rightOf } from './throttle-and-turn-discipline.js';
import { isBingo } from './fuel-and-damage-decisions.js';
import { howSheFlies } from './damage-by-part-and-how-it-flies.js';
import { AVENUE } from './shrike-the-rival-ace.js';
import { approachNumbers, LANDING, onFinal } from './landings-and-crashes-that-read.js';
import { foreseeDart, incoming, leadPoint, LOCK, WEAPONS, skinDistance, velocityOf } from './weapons-cannon-darts-net-flares.js';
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
  // Pull through the turn, but not while the nose is already above where it should be.
  const pull = clamp(Math.abs(off) * 1.1, 0, 0.9) * clamp(1 + climb * 2.2, 0, 1);
  c.pitch = clamp(climb * Math.max(0.25, Math.cos(bank)) + Math.abs(Math.sin(bank)) * pull, -1, 1);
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
  const wide = Math.abs(jet.pos[2] - STRIP.z);
  world.thirsty = world.thirsty || isBingo(world.condition, jet);
  if (world.thirsty && !world.goAround && !lined && wide > 320) {
    // Thin tanks allow no second try: cut across to a gate far out on the centreline, at cruising speed.
    // Once chosen it holds to the wire, for the tanks look fuller the nearer home is.
    const gate = end + side * clamp(out - wide * 0.3, 900, 1800);
    return flyAt(world, c, [gate, STRIP.y + 150, STRIP.z + Math.sign(jet.pos[2] - STRIP.z) * 200], { speed: 118 });
  }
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
  // Lean into the wind before it has moved the jet, and level the wings again over the threshold.
  if ((world.mustLand || world.missionWon) && out > 90 && onFinal(jet) && Math.abs(jet.pos[2] - STRIP.z) < 12) c.bank = clamp(c.bank - dot(world.sky.gust, rightOf(jet)) * 0.04, -0.25, 0.25);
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
  if (lock.target === target && lock.share > 0.93 && loadout.dart > 0 && world.time - (world.lastDart ?? -9) > 2.2 && far > 120 && (target.type !== 'drone' || far > 350)) {
    // Believe the glass: past the airship's own hull a dart never reaches her guns.
    if (lock.share >= LOCK.beatsFlares && (!target.mount || foreseeDart(world) === 'HIT')) c.dart = true;
    if (c.dart) world.lastDart = world.time;
  }
  // Small things are only worth rounds from close in.
  c.fire = target.type === 'drone' ? on > 0.997 && far < 330 : on > 0.993 && far < 640;
}

/** Chase a target, extending away when it is too close to turn onto. */
function hunt(world, c, target, { shoot = true, overRoofs = false } = {}) {
  const jet = world.jet;
  const far = distance(target.pos, jet.pos);
  const behind = dot(normalize(sub(target.pos, jet.pos)), jet.fwd) < 0.2;
  const slow = target.halfLength || (target.speed ?? 0) < 40;
  const still = target.type === 'dish' || target.type === 'flak' || target.type === 'tug' || target.mount;
  if ((far < 260 && behind) || far < (target.mount ? 300 : still ? 190 : 80)) {
    world.extend = world.time + (still ? 3.4 : 2.4);
    world.breakTo = add(along(jet.pos, rightOf(jet), still ? 420 : 0), [jet.fwd[0] * 300, target.mount ? 150 : 60, jet.fwd[2] * 300]);
    if (target.mount) {
      // Break outward from the airship's flank, never across it.
      const out = normalize(sub(jet.pos, target.mount.pos));
      world.breakTo = add(jet.pos, [out[0] * 600, 120, out[2] * 600]);
    }
  }
  if (world.time < (world.extend ?? 0)) return flyAt(world, c, still ? world.breakTo : [jet.pos[0] + jet.fwd[0] * 400, clamp(jet.pos[1] + 30, 60, 420), jet.pos[2] + jet.fwd[2] * 400], { speed: 150 });
  // Only fly below the roofline when nothing solid stands on the line to the target.
  const clear = target.type === 'drone' ? firstBlock(jet.pos, target.pos) === null && target.pos[1] > 60 : firstBlock(jet.pos, along(target.pos, jet.fwd, 60)) === null && firstBlock(jet.pos, along(jet.pos, jet.fwd, jet.speed * (target.type === 'drone' ? 0.9 : 2.4))) === null;
  flyAt(world, c, leadPoint(jet.pos, target, WEAPONS.cannon.speed), { low: !overRoofs && far < 520 && clear && jet.pos[1] > 45, speed: far > 700 ? 172 : slow ? 100 : 122 });
  if (shoot) shootAt(world, c, target);
  return undefined;
}

function netIt(world, c, target, reach = 380, overRoofs = false) {
  hunt(world, c, target, { shoot: false, overRoofs });
  const want = normalize(sub(target.pos, world.jet.pos));
  if (world.loadout.net > 0 && dot(want, world.jet.fwd) > 0.965 && distance(target.pos, world.jet.pos) < reach && world.time - (world.lastNet ?? -9) > 1.8) {
    world.lastNet = world.time;
    c.net = true;
  }
}

const nearest = (world, test) => world.enemies.filter((e) => e.hp > 0 && test(e)).sort((a, b) => distance(a.pos, world.jet.pos) - distance(b.pos, world.jet.pos))[0];
const holdTarget = (world, c, target) => {
  if (world.lock.target !== target && world.tick % 3 === 0) c.cycle = true;
};

/** Between the walls of the street Shrike is running, or lined up on its mouth, and going her way. */
const inTheStreet = (jet, run) => jet.pos[2] > AVENUE.from - 240 && jet.pos[2] < AVENUE.to + 240 && (farEnd(run) - jet.pos[2]) * run.dir > -40 && Math.abs(jet.pos[0] - run.x) < 40 && jet.pos[1] < 260 && jet.fwd[2] * run.dir > 0.8;
const farEnd = (run) => (run.dir > 0 ? AVENUE.to : AVENUE.from);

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
    return netIt(world, c, prey, 300, true);
  },
  tollkeeper(world, c) {
    // Her escorts first, whenever one is near: nobody lines up an engine with a gunner across the nose.
    const escort = nearest(world, (e) => e.type === 'glider' && distance(e.pos, world.jet.pos) < 620);
    if (escort && distance(world.jet.pos, world.ship.pos) > 330) {
      holdTarget(world, c, escort);
      return hunt(world, c, escort, { overRoofs: true });
    }
    // Engines, then the aft gun deck (it shields the vault from astern), then the vault. In a storm a lock
    // reaches too short a way for both on one run, so there it goes straight at the vault.
    const shield = (e) => e.part === 'gun' && e.offset[2] > 0 && world.sky.id !== 'storm';
    if (!(world.quarry?.hp > 0)) world.quarry = nearest(world, (e) => e.part === 'engine') ?? nearest(world, shield) ?? (world.vault.hp > 0 ? world.vault : null);
    const part = world.quarry;
    if (!part) return undefined;
    const belly = part.part !== 'engine';
    holdTarget(world, c, part);
    // Line up astern, fly the lane along her flank, shoot on the way in, pass alongside, go round again.
    const { jet, ship } = world;
    const beam = rightOf(ship);
    const side = belly ?-Math.sign(beam[0] || 1) : Math.sign(part.offset[0]);
    const rel = sub(jet.pos, ship.pos);
    const aft = -dot(rel, ship.fwd);
    const abeam = dot(rel, beam) * side;
    const lane = (back, out, lift) => add(along(along(part.pos, ship.fwd, -back), beam, side * out), [0, lift, 0]);
    const partAft = -dot(sub(part.pos, ship.pos), ship.fwd);
    const inLane = abeam > 70 && abeam < 420 && aft > partAft - 40 && dot(jet.fwd, ship.fwd) > 0.75;
    if (inLane) {
      // Already close to her side, the run has to end sooner or it ends in her.
      if (distance(jet.pos, part.pos) > (belly || abeam < 150 ? 320 : 250)) {
        flyAt(world, c, leadPoint(jet.pos, part, WEAPONS.cannon.speed), { low: true, speed: 104 });
        return shootAt(world, c, part);
      }
      return flyAt(world, c, lane(-260, belly ? 420 : 90, 10), { low: true, speed: 130 });
    }
    // Alongside with nothing left to shoot on this flank: out and up on this side before crossing over.
    const mine = dot(rel, beam);
    if (Math.abs(mine) < 260 && Math.abs(aft) < 420 && rel[1] < 190) return flyAt(world, c, add(along(along(jet.pos, beam, (mine < 0 ? -1 : 1) * 420), ship.fwd, 260), [0, 190, 0]), { speed: 140 });
    // Past her: carry on clear of her bow, then swing wide and come back with a long run-in astern.
    if (aft > 880) world.runIn = true;
    if (aft < 200) world.runIn = false;
    if (world.runIn && aft > 480) return flyAt(world, c, lane(480, belly ? 290 : 130, belly ? -10 : 30), { speed: 150 });
    const wide = abeam > 330 || jet.pos[1] > ship.pos[1] + 190;
    return flyAt(world, c, wide ? lane(1150, 480, 90) : lane(-700, 620, 130), { speed: 165 });
  },
  mercy(world, c) {
    const raider = world.enemies.filter((e) => e.hp > 0).sort((a, b) => distance(a.pos, world.medic.pos) - distance(b.pos, world.medic.pos))[0];
    if (raider) {
      holdTarget(world, c, raider);
      // The raiders circle down among the towers: shoot from above the roofs, never follow them in.
      return hunt(world, c, raider, { overRoofs: true });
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
  duel(world, c) {
    const { jet, rival } = world;
    if (inTheStreet(jet, world.street ?? rival.run)) {
      // Down the street behind her: hold the middle, drift toward her line, shoot when it is there.
      const run = (world.street ??= { ...rival.run });
      const far = distance(rival.pos, jet.pos);
      const x = run.x + clamp(rival.pos[0] - run.x, -16, 16);
      holdTarget(world, c, rival);
      // A bridge tower stands at the far end: stay over it, and only then drop between the walls.
      const open = firstBlock(jet.pos, along(jet.pos, jet.fwd, jet.speed * 1.8)) === null;
      flyAt(world, c, [x, AVENUE.y + 4, jet.pos[2] + run.dir * 60], { low: open, speed: far > 190 ? 150 : 116 });
      shootAt(world, c, rival);
      c.fire = c.fire && (world.time + 1.5) % 2.4 < 0.45;
      return undefined;
    }
    world.street = null;
    holdTarget(world, c, rival);
    if (rival.move === 'thread' || rival.move === 'lead') {
      // She is going back in: line up on the mouth of her street while it is still ahead, else chase over the roofs.
      const { x, dir } = rival.run;
      const mouth = dir > 0 ? AVENUE.from : AVENUE.to;
      const short = (mouth - jet.pos[2]) * dir;
      if (short > 120) return flyAt(world, c, [x, AVENUE.y + 30, short > 420 ? mouth - dir * 330 : mouth], { low: short < 420 && Math.abs(jet.pos[0] - x) < 60 && firstBlock(jet.pos, along(jet.pos, jet.fwd, jet.speed * 2.4)) === null, speed: 140 });
      return hunt(world, c, rival, { overRoofs: true });
    }
    return hunt(world, c, rival);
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

/** Break off for the rooftop when hurt, nearly dry, or out of darts against something darts are for. */
function needsTheRooftop(world) {
  const { condition, loadout, mission } = world;
  if (world.missionWon || world.mustLand) return false;
  const unarmed = loadout.dart === 0 && loadout.cannon < 15 && !world.missiles.some((m) => m.friendly);
  return condition.hull < (mission.id === 'tollkeeper' ? 62 : 42) || isBingo(condition, world.jet) || unarmed || (mission.id === 'tollkeeper' && loadout.dart === 0 && world.missiles.every((m) => !m.friendly));
}

/**
 * One step of flying. `mood` is 'win' (fly the mission, then land), or a way to lose that a player
 * could also choose: 'burner' holds the afterburner until the tanks are dry, 'hard' slams the landing,
 * 'reckless' never looks at the roofs, 'street' and 'water' pull up too late, 'idle' sits under the guns
 * and 'wait' lets the clock run out.
 */
export function demoPilot(world, mood = 'win') {
  const c = { ...IDLE_CONTROLS };
  const jet = world.jet;
  if (world.phase !== 'flying') {
    Object.assign(world, { goingHome: false, goAround: false, approachSide: null, thirsty: false });
    return c;
  }
  // Until Tally's fuel question is answered the fight goes on.
  world.goingHome = world.goingHome || (world.choice?.kind !== 'fuel' && needsTheRooftop(world));
  if (mood === 'burner' || mood === 'ditch') return flyDry(world, c, mood === 'ditch');
  if (mood === 'reckless') return flyReckless(world, c);
  if (mood === 'street') return flyTooLow(world, c, [-180, 0, -1152]);
  if (mood === 'water') return flyTooLow(world, c, [260, 0, 440]);
  if (mood === 'idle' || mood === 'wait') return flyIdle(world, c, mood === 'wait');
  const homeward = world.mustLand || world.missionWon || world.goingHome || mood === 'hard';
  // Never turn for home between two walls: run the street out first.
  const street = world.mission.id === 'duel' && (world.street ?? world.rival.run);
  if (homeward && street && inTheStreet(jet, street)) flyAt(world, c, [street.x, 190, jet.pos[2] + street.dir * 220], { low: true, speed: 130 });
  else if (homeward && !leaveHerSide(world, c)) flyApproach(world, c, mood === 'hard');
  else if (homeward) c.fire = false;
  else (plans[world.mission.id] ?? plans.hunter)(world, c);
  const chased = incoming(world)[0];
  if (chased && distance(chased.pos, jet.pos) < 230 && world.time - (world.lastFlare ?? -9) > 1.5) {
    c.flare = true;
    world.lastFlare = world.time;
  }
  if (world.mustLand && world.mission.id === 'hotroof') fightOnTheWayIn(world, c);
  // Home or one more pass takes longer to settle than a fire does.
  if (world.choice && world.time - world.choice.at > (world.choice.kind === 'fuel' ? 2.6 : 1.6)) c.pick = answerTally(world);
  keepOffTheirPaint(world, c);
  leanBack(world, c);
  return c;
}

/** Alongside the airship the way home may lie straight through her: go out and up on this side first. */
function leaveHerSide(world, c) {
  const { jet, ship } = world;
  if (!ship || ship.hp <= 0) return false;
  const beam = rightOf(ship);
  const rel = sub(jet.pos, ship.pos);
  const mine = dot(rel, beam);
  if (Math.abs(mine) > 260 || Math.abs(dot(rel, ship.fwd)) > 480 || rel[1] > 170) return false;
  flyAt(world, c, add(along(along(jet.pos, beam, (mine < 0 ? -1 : 1) * 420), ship.fwd, 200), [0, 190, 0]), { speed: 130 });
  return true;
}

/** Look a moment ahead along both paths: if they meet, pull up and lean away before they do. */
function keepOffTheirPaint(world, c) {
  const { jet } = world;
  for (const e of world.enemies) {
    const ship = Boolean(e.halfLength);
    if (e.hp <= 0 || (e.type !== 'shrike' && !ship)) continue;
    const going = add(jet.velocity, world.sky.gust);
    const closing = sub(going, velocityOf(e) ?? [0, 0, 0]);
    const apart = sub(e.pos, jet.pos);
    // The airship's flanks are flown along on purpose, so only a hull dead ahead counts.
    // In the duel she only hangs there, so there she is simply something to stay well over.
    const parked = ship && world.mission.id === 'duel';
    const moments = parked ? [0.4, 0.8, 1.2, 1.6, 2, 2.5] : [ship ? 0.9 : clamp(dot(apart, closing) / (dot(closing, closing) || 1), 0, 1.7)];
    const then = Math.min(...moments.map((t) => skinDistance({ ...e, pos: along(e.pos, velocityOf(e) ?? [0, 0, 0], t) }, along(jet.pos, going, t))));
    if (then > (parked ? 40 : ship ? 8 : 12)) continue;
    c.pitch = Math.max(c.pitch, 0.9);
    c.bank = clamp(dot(apart, rightOf(jet)) > 0 ? -0.35 : 0.35, -1, 1);
    c.fire = false;
    return;
  }
}

/** A hurt jet pulls to one side: hold just enough stick and rudder against it to fly straight. */
function leanBack(world, c) {
  const { bankPull, yawPull } = howSheFlies(world);
  c.bank = clamp(c.bank - bankPull, -1, 1);
  c.yaw = clamp(c.yaw - yawPull, -1, 1);
}

/** Contain what would bleed the jet dry, trim a wing, ride out a fire only on a sound hull, go home on time. */
function answerTally({ choice, condition }) {
  if (choice.kind.startsWith('engine')) return condition.hull < 50 ? 1 : 2;
  return choice.kind === 'tank' || choice.kind.startsWith('wing') ? 1 : 2;
}

/** On a hot approach, spend a dart on whoever is already in front, but keep the last one for Shrike. */
function fightOnTheWayIn(world, c) {
  const { lock, loadout, rival } = world;
  if (rival?.hp > 0) holdTarget(world, c, rival);
  if (lock.target !== rival && loadout.dart <= 2) return;
  if (lock.target && lock.share >= 0.9 && loadout.dart > 0 && world.time - (world.lastDart ?? -9) > 2.5) {
    c.dart = true;
    world.lastDart = world.time;
  }
}

function flyDry(world, c, atSea) {
  if (world.condition.fuelOut && atSea) {
    // Too far out to reach the roof: wings level, nose just under the horizon, down to the harbour.
    flyAt(world, c, along(world.jet.pos, [0, -0.12, 1], 600), { low: true, speed: 90 });
    return c;
  }
  if (world.condition.fuelOut) {
    flyAt(world, c, [STRIP.x + STRIP.halfLength, STRIP.y, STRIP.z], { low: true, speed: 90 });
    c.pitch = clamp(c.pitch, -0.5, 0.25);
    return c;
  }
  const around = world.time * 0.22;
  const burning = world.condition.fuel > 1.5;
  const goal = atSea ? [500 + Math.cos(around) * 500, 240, 1500 + Math.sin(around) * 500] : burning ? [1300 + Math.cos(around) * 1400, 330, -500 + Math.sin(around) * 1100] : [STRIP.x, 260, STRIP.z];
  flyAt(world, c, goal, { speed: 200 });
  c.burner = true;
  return c;
}

function flyReckless(world, c) {
  flyAt(world, c, [-150, 120, -450], { low: true, speed: 190 });
  c.burner = world.time > 1;
  return c;
}

/** Dive on a place and pull up too late: the avenue for 'street', the harbour for 'water'. */
function flyTooLow(world, c, place) {
  const jet = world.jet;
  const over = Math.hypot(place[0] - jet.pos[0], place[2] - jet.pos[2]);
  if (over > 420 && !world.diving) flyAt(world, c, [place[0], 330, place[2]], { speed: 150 });
  else {
    world.diving = true;
    const off = wrapAngle(yawOf(sub(place, jet.pos)) - yawOf(jet.fwd));
    c.bank = clamp(over > 60 ? off * 2 : 0, -1, 1);
    c.pitch = clamp((-0.6 - pitchOf(jet)) * 3, -1, 1);
    holdSpeed(jet, c, 165);
  }
  return c;
}

/** Fly level circles and fight back with nothing: over the pirates to be shot down, or far out to run the clock down. */
function flyIdle(world, c, far) {
  const foe = world.enemies.find((e) => e.hp > 0 && e.type === 'shrike') ?? world.enemies.find((e) => e.hp > 0 && e.part !== 'vault');
  const middle = far || !foe ? [-900, 420, 2900] : add(foe.pos, [0, 60, 0]);
  if (far && (isBingo(world.condition, world.jet) || world.goingHome)) {
    world.goingHome = true;
    flyApproach(world, c);
    return c;
  }
  const around = world.time * 0.2;
  flyAt(world, c, add(middle, far ? [Math.cos(around) * 420, 0, Math.sin(around) * 420] : [0, 0, 0]), { speed: far ? 105 : 85 });
  return c;
}

export const demoLooksAt = (world) => rightOf(world.jet);
