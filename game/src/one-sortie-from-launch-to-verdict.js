// One sortie: the single world object every rule reads and writes, stepped 60 times a second from the
// catapult to a verdict. It knows nothing of screens or sound; it leaves events for them to collect.
import { add, along, clamp, createRandom, distance, scale } from './vector-math.js';
import { GROUND, STRIP, hasCover, surfaceAt } from './city-of-port-vesper.js';
import { createFlightState, heightToLevelOut, stepFlight, turnDiscipline } from './throttle-and-turn-discipline.js';
import { burnFuel, createCondition, isBingo, isServiced, landingWorth, refuelAndRepair, takeDamage } from './fuel-and-damage-decisions.js';
import { allMended, createParts, gearStands, hitPart, howSheFlies, mendParts, stepParts } from './damage-by-part-and-how-it-flies.js';
import { isChasing, offerChoice, stepChoices } from './choices-that-cost-fuel-or-hull.js';
import { NO_UPGRADES, figuresWith } from './upgrades-that-trade-one-figure-for-another.js';
import { award, createDiscipline, dropDiscipline, stepDiscipline } from './turn-discipline-that-pays.js';
import { LANDING, catapult, findContact, judgeTouchdown, rollOut, scrapeAlong, whatCostIt } from './landings-and-crashes-that-read.js';
import { createLoadout, skinDistance, stepWeapons } from './weapons-cannon-darts-net-flares.js';
import { ENEMY_TYPES, startCountingPirates, stepPirates } from './pirates-and-their-minds.js';
import { missionById, skiesOver } from './missions-with-different-goals.js';
import { createSky, stepSky } from './skies-that-change-the-fight.js';
import { beginWreck, sinceImpact, stepWreck, wreckIsOver } from './crashes-that-break-the-jet-apart.js';
import { latestEscape, pathToTheWreck, recordFlight } from './last-seconds-and-what-would-have-saved-them.js';

export const STEP = 1 / 60;
export const IDLE_CONTROLS = { pitch: 0, bank: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, fire: false, dart: false, net: false, flare: false, gear: false, cycle: false, confirm: false, skip: false, pick: 0 };

const EDGE = 4300;

export function createSortie({ missionId, seed = 1, upgrades = NO_UPGRADES, sky = 'clear' }) {
  const mission = missionById(missionId);
  const figures = figuresWith(upgrades);
  const world = {
    mission, sky: createSky(skiesOver(mission).includes(sky) ? sky : 'clear', seed), seed, upgrades, random: createRandom(seed), tick: 0, time: 0, phase: 'flying',
    controls: { ...IDLE_CONTROLS },
    jet: createFlightState([STRIP.x - STRIP.halfLength, STRIP.y + 8, STRIP.z], [-1, 0, 0], 110),
    figures, condition: { ...createCondition(figures), ...createParts(seed) }, loadout: createLoadout(figures),
    discipline: createDiscipline(), choice: null, choicesWaiting: [], chaseUntil: 0,
    enemies: [], shots: [], missiles: [], nets: [], flares: [], wards: [], rings: [], cables: [],
    lock: { target: null, share: 0, held: false, hidden: false },
    tally: { points: 0, kills: {}, captures: 0, shotsFired: 0, shotsHit: 0, dartsFired: 0, dartsHit: 0, netsFired: 0, scrapes: 0, refuels: 0, locksBroken: 0, shotsStopped: 0 },
    events: [], rival: null, mustLand: false, missionWon: false, wonAt: 0, decided: '', landing: null, crash: null, outcome: null,
    phaseTime: 0, bingoCalled: false, dive: { need: 0, pullUp: false },
  };
  Object.assign(world, worldVerbs(world));
  catapult(world.jet);
  startCountingPirates();
  mission.setup(world);
  world.emit('launch', {});
  return world;
}

/** What the rest of the rules may do to a sortie. */
function worldVerbs(world) {
  return {
    emit(type, data) {
      world.events.push({ type, time: world.time, ...data });
    },
    say(who, text) {
      world.emit('say', { who, text });
    },
    win(line) {
      if (world.missionWon || world.phase === 'crashing' || world.outcome) return;
      world.missionWon = true;
      world.wonAt = world.time;
      world.decided = line;
      world.tally.points += 1000;
      world.emit('won', { line });
    },
    lose(line) {
      if (world.missionWon || world.outcome) return;
      world.decided = line;
      finish(world, false);
    },
    hurtJet(amount, source, pos) {
      if (world.phase !== 'flying') return;
      const dead = takeDamage(world.condition, amount, source);
      world.emit('jetHit', { pos: pos ?? world.jet.pos, amount, source });
      if (dead) return crashJet(world, `SHOT DOWN BY ${source}`, 'air');
      const broken = hitPart(world, amount, pos);
      if (broken) offerChoice(world, broken);
      return undefined;
    },
    award: (points) => award(world, points),
    hurtWard(ward, amount, pos) {
      const before = ward.hp;
      ward.hp = Math.max(0, ward.hp - amount);
      if (pos) world.emit('wardHit', { pos, ward });
      if (before > ward.maxHp * 0.5 && ward.hp <= ward.maxHp * 0.5) world.emit('wardHalf', { ward });
      if (before > 0 && ward.hp <= 0) world.emit('wardLost', { pos: ward.pos, ward });
    },
    hurtEnemy(e, amount, weapon, pos) {
      if (e.armoured) return world.emit('ricochet', { pos });
      // Shrike's plating shrugs off part of a dart, so beating her takes guns as well.
      e.hp -= amount * (weapon === 'dart' ? ENEMY_TYPES[e.type]?.dartShare ?? 1 : 1);
      e.hitFlash = 1;
      if (world.sky.flash > 0) world.sky.flashHits += 1;
      world.emit('enemyHit', { pos, enemy: e, weapon });
      if (e.hp <= 0) {
        world.tally.kills[e.type] = (world.tally.kills[e.type] ?? 0) + 1;
        const paid = world.award(e.part || e.type === 'dish' ? 200 : ENEMY_TYPES[e.type].points);
        world.emit('kill', { pos: e.pos, enemy: e, weapon, paid });
      }
      return undefined;
    },
    netEnemy(e, pos) {
      if (e.tagOnly) {
        if (!e.tagged) world.emit('tagged', { pos, enemy: e });
        e.tagged = true;
        return;
      }
      e.hp = 0;
      world.tally.captures += 1;
      world.award(ENEMY_TYPES[e.type].points * 2);
      world.emit('netted', { pos: e.pos, enemy: e });
    },
  };
}

function finish(world, won) {
  if (world.outcome) return;
  const bonus = world.landing && won ? landingWorth(world.condition) : 0;
  const discipline = won ? Math.round(turnDiscipline(world.jet) * 200) : 0;
  world.outcome = {
    won, line: world.decided, bonus, discipline, landed: world.landing !== null, crash: world.crash,
    score: world.tally.points + bonus + discipline, seconds: world.time,
  };
  world.phase = 'over';
  world.emit('over', { won });
}

/** The end of the jet. `where` is what it met: tower, street, water, roof, pirate, or air when shot down. */
function crashJet(world, contactReason, where, box = null, pirate = null) {
  if (world.phase === 'crashing') return;
  const { jet, condition } = world;
  world.phase = 'crashing';
  world.choice = null;
  world.phaseTime = 0;
  world.decided = whatCostIt(jet, condition, contactReason);
  world.crash = {
    reason: world.decided, where, cause: condition.fuelOut ? 'fuel' : condition.hull <= 0 ? 'shot' : where,
    pos: [...jet.pos], fwd: [...jet.fwd], speed: jet.speed, stalled: jet.stalled, neededToLevel: world.dive.need,
    path: pathToTheWreck(world),
  };
  // Shot down or out of fuel, no turn would have saved it; everything else has a last moment that would.
  world.crash.escape = ['fuel', 'shot'].includes(world.crash.cause) ? null : latestEscape(world, pirate);
  // Whatever the hull was a moment ago, it is scrap now.
  condition.hull = 0;
  world.emit('crash', { pos: jet.pos, reason: world.decided, cause: world.crash.cause });
  beginWreck(world, where, box);
}

/** Watch the ground in a dive: how much height levelling out would take, and whether to shout yet. */
function watchTheGround(world, handling) {
  const { jet, dive } = world;
  const falling = -jet.velocity[1];
  if (falling < 6) {
    dive.need = 0;
    dive.pullUp = false;
    return;
  }
  const height = jet.pos[1] - surfaceAt(jet.pos[0] + jet.velocity[0], jet.pos[2] + jet.velocity[2]);
  const need = heightToLevelOut(jet, handling);
  dive.need = Math.max(dive.need, need);
  // Early enough to hear it, understand it and still make it: the need, a third again, and 1.7 s of fall.
  dive.pullUp = falling > 14 && (!jet.gearDown || world.condition.gearStuck) && height < need * 1.35 + falling * 1.7;
}

function touchDown(world) {
  const verdict = judgeTouchdown(world.jet, gearStands(world.condition, LANDING.hardSink), world.condition.hook / 3.6);
  if (!verdict.ok) return crashJet(world, verdict.reason, 'roof');
  world.landing = verdict;
  world.phase = 'deck';
  world.phaseTime = 0;
  Object.assign(world, { choice: null, choicesWaiting: [], chaseUntil: 0 });
  world.emit('landed', { pos: world.jet.pos, verdict });
  world.mission.landed?.(world);
  return undefined;
}

function flyJet(world, dt) {
  const { jet, condition, controls } = world;
  if (controls.gear && !condition.gearStuck) {
    jet.gearDown = !jet.gearDown;
    world.emit('gear', { down: jet.gearDown });
  }
  const tune = howSheFlies(world);
  recordFlight(world, tune);
  stepFlight(jet, controls, dt, tune);
  stepParts(world, dt);
  stepChoices(world);
  stepDiscipline(world, dt);
  const before = condition.fuelOut;
  burnFuel(condition, jet, dt);
  if (condition.fuelOut && !before) world.emit('fuelOut', {});
  if (!world.bingoCalled && isBingo(condition, jet) && !world.mustLand) {
    world.bingoCalled = true;
    world.emit('bingo', {});
    if (!world.missionWon) offerChoice(world, 'fuel');
  }
  // The harbour chart ends here: the wind turns a wanderer home.
  const out = Math.hypot(jet.pos[0], jet.pos[2]);
  if (out > EDGE) jet.pos = [jet.pos[0] * (EDGE / out), jet.pos[1], jet.pos[2] * (EDGE / out)];

  watchTheGround(world, tune.handling);
  const contact = findContact(jet);
  if (!contact) return;
  if (contact.kind === 'touchdown') touchDown(world);
  else if (contact.kind === 'crash') crashJet(world, contact.reason, contact.box ? 'tower' : surfaceAt(jet.pos[0], jet.pos[2]) === GROUND ? 'street' : 'water', contact.box);
  else {
    world.tally.scrapes += 1;
    dropDiscipline(world);
    // It is the side against the wall that pays.
    const side = along(jet.pos, contact.normal, -8);
    world.hurtJet(scrapeAlong(jet, contact), `A SCRAPE ALONG ${contact.box.name}`, side);
    world.emit('scrape', { pos: jet.pos, name: contact.box.name });
  }
}

function checkRamming(world) {
  for (const e of world.enemies) {
    if (e.hp <= 0 || e.type === 'dish' || skinDistance(e, world.jet.pos) > 4) continue;
    if (e.armoured || e.halfLength) return crashJet(world, `FLEW INTO ${e.name}`, 'pirate', null, e);
    world.hurtJet(38, `RAMMING ${e.name}`, e.pos);
    world.hurtEnemy(e, 200, 'ram', e.pos);
  }
  return undefined;
}

function stepDeck(world, dt) {
  const { jet, condition, controls } = world;
  rollOut(jet, dt);
  if (jet.speed > 0) {
    world.phaseTime = 0;
    return;
  }
  if (world.missionWon) {
    if (world.phaseTime > 1.6) finish(world, true);
    return;
  }
  refuelAndRepair(condition, dt);
  mendParts(condition, dt);
  if (world.phaseTime > 1 && ((isServiced(condition) && allMended(condition)) || controls.confirm || controls.burner)) {
    world.loadout = createLoadout(world.figures);
    world.tally.refuels += 1;
    world.landing = null;
    world.bingoCalled = false;
    catapult(jet);
    world.phase = 'flying';
    world.emit('launch', { again: true });
  }
}

/** Any key may leave a crash for the results, once the moment itself has been seen. */
export const mayLeaveTheWreck = (world) => world.phase === 'crashing' && (sinceImpact(world) > 0.3 || world.phaseTime > 1);

function stepCrash(world, dt) {
  world.jet.speed *= 1 - 1.5 * dt;
  stepWreck(world, dt);
  // A jet shot down draws its spiral, and then its fall, onto the end of its path.
  const { whole, where, pieces } = world.wreck;
  const falling = whole ?? (where === 'air' && pieces[0].pos[1] > 2 ? pieces[0] : null);
  if (falling && world.tick % 6 === 0) world.crash.path.push([...falling.pos]);
  if (wreckIsOver(world) || (world.controls.skip && mayLeaveTheWreck(world))) finish(world, false);
}

/** Advance the sortie one fixed step with the given controls. */
export function stepSortie(world, controls, dt = STEP) {
  if (world.outcome) return;
  world.controls = controls;
  world.tick += 1;
  world.time += dt;
  world.phaseTime += dt;
  stepSky(world, dt);
  if (world.phase === 'flying') flyJet(world, dt);
  else if (world.phase === 'deck') stepDeck(world, dt);
  else if (world.phase === 'crashing') stepCrash(world, dt);
  if (world.outcome) return;
  stepPirates(world, dt);
  stepWeapons(world, dt);
  noticeCover(world);
  for (const e of world.events) if (e.type === 'caught' && !e.seen) {
    e.seen = true;
    world.mission.caught?.(world);
  }
  if (world.phase === 'flying') checkRamming(world);
  if (world.phase === 'crashing') return;
  if (!world.missionWon) {
    world.mission.step(world, dt);
    if (world.time > world.mission.clock) world.lose(world.mission.late ?? 'OUT OF TIME: THE PIRATES GOT AWAY');
  } else if (controls.confirm && world.phase === 'flying' && world.time - world.wonAt > 1) finish(world, true);
}

/** The rings that mark the glide path, from whichever end of the strip the jet is nearer. */
export function approachRings(jet) {
  const side = jet.pos[0] >= STRIP.x ? 1 : -1;
  return [300, 700, 1150].map((d) => ({ pos: [STRIP.x + side * (STRIP.halfLength + d), STRIP.y + 6 + (d + 60) * 0.075, STRIP.z], normal: [-side, 0, 0], radius: 30, approach: true }));
}
export const wantsToLand = (world) => world.mustLand || world.missionWon || (world.bingoCalled && !isChasing(world)) || (world.jet.gearDown && !world.condition.gearStuck);

/** Say so when a tower has just saved the jet; a broken lock outranks a stopped round. */
function noticeCover(world) {
  for (const e of world.events) {
    if (e.type === 'lockBroken') world.notice = { text: 'LOCK BROKEN: TOWER', at: world.time, strong: true };
    else if (e.saved && !(world.notice && world.time - world.notice.at < 2.5)) world.notice = { text: 'SHOTS STOPPED: TOWER', at: world.time, strong: false };
  }
}

/** Is the jet using the city as cover from its nearest shooter right now? */
export function coverNow(world) {
  const threat = world.enemies.find((e) => e.hp > 0 && e.lockable && distance(e.pos, world.jet.pos) < 900);
  return threat ? hasCover(threat.pos, world.jet.pos) : false;
}

export const timeLeft = (world) => clamp(world.mission.clock - world.time, 0, 999);
export const aheadOfJet = (world, d) => add(world.jet.pos, scale(world.jet.fwd, d));
