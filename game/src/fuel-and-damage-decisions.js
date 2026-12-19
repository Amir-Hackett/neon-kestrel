// Fuel and hull: the two needles that turn a sortie into decisions. The burner drinks, a holed tank
// leaks, a torn wing answers slowly, and only the rooftop strip puts any of it back.
import { clamp } from './vector-math.js';
import { blocksFromRooftop, distanceHome } from './city-of-port-vesper.js';

export const FUEL = { full: 100, idleBurn: 0.1, throttleBurn: 0.36, burnerBurn: 1.7, leakBurn: 0.22, bingoMargin: 9 };
export const HULL = { full: 100, smokes: 65, leaks: 40, instrumentsFail: 30 };

export function createCondition(upgrades) {
  return {
    fuel: FUEL.full,
    fuelMax: FUEL.full + 25 * upgrades.tanks,
    hull: HULL.full,
    armour: 1 - 0.16 * upgrades.armour,
    lastHitBy: '',
    sinceHit: 99,
    hitsTaken: 0,
    burnerSeconds: 0,
    fuelOut: false,
  };
}

export const fuelShare = (c) => c.fuel / c.fuelMax;

/** Percent of a tank each second at these settings. */
export function burnRate(throttle, burner, hull) {
  return FUEL.idleBurn + throttle * FUEL.throttleBurn + (burner ? FUEL.burnerBurn : 0) + (hull < HULL.leaks ? FUEL.leakBurn : 0);
}

export function burnFuel(condition, body, dt) {
  condition.sinceHit += dt;
  if (body.burner) condition.burnerSeconds += dt;
  condition.fuel = Math.max(0, condition.fuel - burnRate(body.throttle, body.burner, condition.hull) * dt);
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
export function fuelToGetHome(body, hull) {
  const cruise = 120;
  return (distanceHome(body.pos) * 1.25 / cruise) * burnRate(0.5, false, hull) + FUEL.bingoMargin;
}
export const isBingo = (condition, body) => condition.fuel < fuelToGetHome(body, condition.hull);

export function refuelAndRepair(condition, dt) {
  condition.fuel = Math.min(condition.fuelMax, condition.fuel + 42 * dt);
  condition.hull = Math.min(HULL.full, condition.hull + 24 * dt);
  condition.fuelOut = false;
}
export const isServiced = (c) => c.fuel >= c.fuelMax && c.hull >= HULL.full;

/** Points a clean landing is worth right now: fuel and hull brought home are paid for. */
export const landingWorth = (condition) => 200 + Math.round(fuelShare(condition) * 100) + Math.round(condition.hull);

/** The choice in front of the pilot, in one line, before it is made. */
export function previewDecision(condition, body, missionWon) {
  const worth = landingWorth(condition);
  const seconds = Math.round(condition.fuel / burnRate(body.throttle, body.burner, condition.hull));
  if (condition.fuelOut) return `TANKS DRY: GLIDE ${blocksFromRooftop(body.pos)} BLOCKS TO THE ROOFTOP`;
  if (missionWon) return `LAND NOW: +${worth}, FUEL SAVED`;
  if (isBingo(condition, body)) return `BINGO FUEL: LAND NOW OR GLIDE IN ${seconds}s`;
  if (body.burner) return `BURNER: TANKS DRY IN ${seconds}s`;
  if (condition.hull < HULL.leaks) return 'TANK LEAKING: THE ROOFTOP CAN PATCH IT';
  return '';
}
