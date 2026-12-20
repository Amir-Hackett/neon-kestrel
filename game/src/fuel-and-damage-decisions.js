// Fuel and hull: the two needles that turn a sortie into decisions. The burner drinks, a holed tank
// leaks, a torn wing answers slowly, and only the rooftop strip puts any of it back.
import { clamp } from './vector-math.js';
import { blocksFromRooftop, distanceHome } from './city-of-port-vesper.js';

export const FUEL = { full: 100, idleBurn: 0.1, throttleBurn: 0.36, burnerBurn: 1.7, leakBurn: 0.22, approach: 4, bingoMargin: 13 };
export const HULL = { full: 100, smokes: 65, grave: 40, instrumentsFail: 30 };

/** The jet as it leaves the hangar; `figures` are what its upgrades have made of it. */
export function createCondition(figures) {
  const { tank, thirst, burnerThirst, damage, holds, sink, hook, crew } = figures;
  return {
    fuel: FUEL.full * tank,
    fuelMax: FUEL.full * tank,
    thirst, burnerThirst, holds, sink, hook, crew,
    hull: HULL.full,
    armour: damage,
    lastHitBy: '',
    sinceHit: 99,
    hitsTaken: 0,
    burnerSeconds: 0,
    fuelOut: false,
  };
}

export const fuelShare = (c) => c.fuel / c.fuelMax;

/** Percent of a standard tank each second at these settings, with what a holed tank is leaking on top. */
export function burnRate(throttle, burner, { thirst, burnerThirst, leak }) {
  return (FUEL.idleBurn + throttle * FUEL.throttleBurn) * thirst + (burner ? FUEL.burnerBurn * burnerThirst : 0) + leak;
}

export function burnFuel(condition, body, dt) {
  condition.sinceHit += dt;
  if (body.burner) condition.burnerSeconds += dt;
  condition.fuel = Math.max(0, condition.fuel - burnRate(body.throttle, body.burner, condition) * dt);
  condition.fuelOut = condition.fuel <= 0;
}

/** A hurt jet answers late: handling falls from 1 to 0.62 as the hull goes. */
export const handlingLeft = (condition) => 0.62 + 0.38 * clamp(condition.hull / 70, 0, 1);

export function takeDamage(condition, amount, source) {
  condition.hull = Math.max(0, condition.hull - amount * condition.armour);
  condition.lastHitBy = source;
  condition.sinceHit = 0;
  condition.hitsTaken += 1;
  return condition.hull <= 0;
}

/** Fuel needed to cruise home from here, plus a margin: below this the radio calls bingo. */
export function fuelToGetHome(body, condition) {
  const cruise = 120;
  return (distanceHome(body.pos) * 1.25 / cruise) * burnRate(0.5, false, condition) + FUEL.bingoMargin;
}
export const isBingo = (condition, body) => condition.fuel < fuelToGetHome(body, condition);

export function refuelAndRepair(condition, dt) {
  condition.fuel = Math.min(condition.fuelMax, condition.fuel + 42 * condition.crew * dt);
  condition.hull = Math.min(HULL.full, condition.hull + 24 * condition.crew * dt);
  condition.fuelOut = false;
}
export const isServiced = (c) => c.fuel >= c.fuelMax && c.hull >= HULL.full;

/** Points a clean landing is worth right now: fuel and hull brought home are paid for. */
export const landingWorth = (condition) => 200 + Math.round(fuelShare(condition) * 100) + Math.round(condition.hull);

/** Once round the circuit and back onto the approach, as flown: so many metres, at this pace and throttle. */
const CIRCUIT = { metres: 5200, speed: 118, throttle: 0.55 };
export const goAroundCost = (condition) => (CIRCUIT.metres / CIRCUIT.speed) * burnRate(CIRCUIT.throttle, false, condition);
/** How many more tries at the strip the tanks hold after this one. */
export const passesLeft = (condition) => Math.floor(condition.fuel / goAroundCost(condition));

/** On final: what landing pays now, and whether the tanks allow another try. Rows of [words, tone]. */
export function landingChoice(condition) {
  const passes = passesLeft(condition);
  const more = passes === 0 ? ['GO AROUND: THE TANKS RUN DRY', 'bad'] : [`GO AROUND: FUEL FOR ${passes === 1 ? 'ONE' : passes} MORE`, 'wait'];
  return [[`LAND NOW: +${landingWorth(condition)}`, 'good'], more];
}

/** The choice in front of the pilot, in one line, before it is made. */
export function previewDecision(condition, body, missionWon) {
  const worth = landingWorth(condition);
  const seconds = Math.round(condition.fuel / burnRate(body.throttle, body.burner, condition));
  if (condition.fuelOut) return `GLIDE ${blocksFromRooftop(body.pos)} BLOCKS TO THE ROOF`;
  if (missionWon) return `LAND NOW: +${worth}, FUEL SAVED`;
  if (isBingo(condition, body)) return `LOW FUEL: LAND, OR GLIDE IN ${seconds}s`;
  if (body.burner) return `BURNER: TANKS DRY IN ${seconds}s`;
  if (condition.leak > 0) return 'TANK LEAKING: LAND TO PATCH IT';
  return '';
}
