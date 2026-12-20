// Choices under pressure. When something breaks, or the fuel is down to the way home, Tally calls it and
// offers two answers, on keys 1 and 2, each with its price worked out from the jet as it is. Saying nothing
// is an answer too: it always means the second one.
import { FLIGHT, MAX_BANK, toKmh } from './throttle-and-turn-discipline.js';
import { FUEL, burnRate, fuelToGetHome } from './fuel-and-damage-decisions.js';
import { FAILS, PARTS, gearStands, howSheFlies } from './damage-by-part-and-how-it-flies.js';

const SECONDS_TO_ANSWER = 9;

/** Level top speed in km/h at a share of the thrust, with the gear's drag if it is out. */
export const topSpeedAt = (thrust, gear = 0) => toKmh(FLIGHT.topSpeed * Math.sqrt(Math.max(0, thrust * FLIGHT.thrust - gear * FLIGHT.gearDrag) / FLIGHT.thrust));
const sideOf = (id) => (PARTS[id].side < 0 ? 'LEFT' : 'RIGHT');
const percentOfTank = (world, units) => Math.round((units / world.condition.fuelMax) * 100);

function engineFire(world, id) {
  const { thrust } = howSheFlies(world);
  const slower = topSpeedAt(thrust) - topSpeedAt((thrust / FAILS.engine.thrust) * FAILS.engine.shutThrust);
  const burns = Math.min(world.condition.hull - FAILS.engine.fireStopsAt, FAILS.engine.fireSeconds * FAILS.engine.fireHull);
  return {
    ask: `${sideOf(id)} ENGINE ON FIRE`, call: `${sideOf(id) === 'LEFT' ? 'Left' : 'Right'} engine is burning! Shut it or ride it?`,
    rows: [`SHUT IT DOWN: ${Math.round(slower)} KM/H SLOWER`, `LET IT BURN: -${Math.max(0, Math.round(burns))}% HULL`],
  };
}

function holedWing(world, id) {
  return {
    ask: `${sideOf(id)} WING HOLED`, call: `Hole in the ${sideOf(id).toLowerCase()} wing. I can trim it, but she will turn wide.`,
    rows: [`TRIM IT: TURNS ${Math.round((1 / FAILS.wing.trimmedHandling - 1) * 100)}% WIDER`, `HOLD IT: ROLLS ${Math.round((FAILS.wing.roll * MAX_BANK * 180) / Math.PI)}° ${sideOf(id)}`],
  };
}

const cutCost = (condition) => Math.min(FAILS.tank.cut, condition.fuel * 0.4);

const ASKS = {
  wingL: holedWing, wingR: holedWing, engineL: engineFire, engineR: engineFire,
  tank: (world) => ({
    ask: 'FUEL TANK HOLED', call: 'We are raining fuel! Cut that tank loose?',
    rows: [`CUT THE TANK: -${percentOfTank(world, cutCost(world.condition))}% FUEL NOW`, `FLY ON: -${percentOfTank(world, FUEL.leakBurn * 60)}% FUEL A MINUTE`],
  }),
  panel: (world) => ({
    ask: 'INSTRUMENTS SPARKING', call: 'My panel is sparking! Pull the fuse?',
    rows: [`PULL THE FUSE: LOCKS ${Math.round((1 - FAILS.panel.fusedLock) * 100)}% SLOWER`, `LEAVE IT: ${world.condition.liar} DIAL LIES`],
  }),
  gear: (world) => {
    const { thrust } = howSheFlies(world);
    return {
      ask: 'LANDING GEAR HIT', call: 'Gear is hit. Blow it down now, or land like a feather.',
      rows: [`BLOW IT DOWN: ${Math.round(topSpeedAt(thrust) - topSpeedAt(thrust, 1))} KM/H SLOWER`, `LEAVE IT: TOUCH DOWN UNDER ${gearStands(world.condition)} M/S`],
    };
  },
  fuel: (world) => {
    const { spare, homeWith } = fuelInHand(world);
    return {
      ask: 'FUEL FOR THE WAY HOME', call: 'That is bingo, Wren. Home, or one more pass?',
      rows: [`${world.rival?.hp > 0 ? 'CHASE HER' : 'FIGHT ON'}: ${Math.floor(spare)} S OF FUEL`, `BREAK OFF: HOME WITH ${homeWith}%`],
    };
  },
};

/** Seconds of fighting the tanks allow before the way home is gone, and what is left if the jet turns back now. */
export function fuelInHand(world) {
  const { condition, jet } = world;
  // The straight way back, and the approach at the end of it.
  const wayHome = fuelToGetHome(jet, condition) - FUEL.bingoMargin + FUEL.approach;
  const left = Math.max(0, condition.fuel - wayHome);
  return { spare: left / burnRate(Math.max(0.7, jet.throttle), false, condition), homeWith: percentOfTank(world, left) };
}

/** Ask now, or after the question already on the glass. */
export function offerChoice(world, kind) {
  if (world.choice) {
    if (world.choice.kind !== kind && !world.choicesWaiting.includes(kind)) world.choicesWaiting.push(kind);
    return;
  }
  const { ask, call, rows } = ASKS[kind](world, kind);
  world.choice = { kind, ask, rows, at: world.time, until: world.time + SECONDS_TO_ANSWER };
  world.say('tally', call);
}

/** What the first answer does. The second changes nothing, which is why silence can stand for it. */
const PAY = {
  engineL: (c) => (c.parts.engineL.answer = 1), engineR: (c) => (c.parts.engineR.answer = 1),
  wingL: (c) => (c.parts.wingL.answer = 1), wingR: (c) => (c.parts.wingR.answer = 1),
  tank(c) {
    c.fuel -= cutCost(c);
    c.leak = 0;
    c.parts.tank.answer = 1;
  },
  panel(c) {
    c.fused = true;
    c.parts.panel.answer = 1;
  },
  gear(c, world) {
    c.gearStuck = true;
    c.parts.gear.answer = 1;
    world.jet.gearDown = true;
    world.emit('gear', { down: true });
  },
  fuel(c, world) {
    world.chaseUntil = world.time + fuelInHand(world).spare;
  },
};

export function stepChoices(world) {
  const { choice, controls } = world;
  if (world.chaseUntil && world.time > world.chaseUntil) {
    world.chaseUntil = 0;
    if (!world.missionWon) world.say('tally', 'That was the last of it, Wren. Home. Now.');
  }
  if (!choice) return;
  const gone = PARTS[choice.kind] && !world.condition.parts[choice.kind].hurt;
  const pick = controls.pick || (world.time > choice.until ? 2 : 0);
  if (!pick && !gone) return;
  if (pick === 1 && !gone) PAY[choice.kind](world.condition, world);
  else if (PARTS[choice.kind] && !gone) world.condition.parts[choice.kind].answer = 2;
  world.emit('answered', { kind: choice.kind, pick, spoken: Boolean(controls.pick) });
  world.choice = null;
  const next = world.choicesWaiting.shift();
  if (next && (!PARTS[next] || world.condition.parts[next].hurt)) offerChoice(world, next);
}

/** The pilot has chosen to stay and fight past the fuel call. */
export const isChasing = (world) => world.time < (world.chaseUntil ?? 0);
