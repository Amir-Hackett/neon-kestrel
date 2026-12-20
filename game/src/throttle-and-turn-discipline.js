// The Kestrel's flight model. One idea drives it: the jet turns hardest inside a corner-speed band.
// Too fast and the turn goes wide, too slow and the wings mush, and every hard turn spends speed
// that only throttle (and so fuel) buys back.
import { add, clamp, cross, dot, ease, mix, normalize, rotateAbout, scale, smooth } from './vector-math.js';

/** Speeds in metres a second. The HUD shows km/h. */
export const FLIGHT = {
  stall: 46,
  approach: 68,
  cornerLow: 92,
  cornerHigh: 136,
  topSpeed: 178,
  burnerTopSpeed: 236,
  fastest: 310,
  thrust: 27,
  burnerThrust: 21,
  pitchRate: 1.2,
  bankTurnRate: 0.66,
  rollRate: 3.6,
  turnCost: 7.5,
  gearDrag: 3.5,
  airBrake: 20,
  ceiling: 1500,
};
const DRAG = FLIGHT.thrust / (FLIGHT.topSpeed * FLIGHT.topSpeed);
export const MAX_BANK = 1.28;

export const toKmh = (speed) => speed * 3.6;

/** How much of the full turn rate this speed allows: 1 inside the corner band, never below 0.45. */
export function turnAuthority(speed) {
  if (speed < FLIGHT.cornerLow) return mix(0.5, 1, smooth(FLIGHT.stall, FLIGHT.cornerLow, speed));
  if (speed > FLIGHT.cornerHigh) return Math.max(0.45, Math.pow(FLIGHT.cornerHigh / speed, 1.5));
  return 1;
}

/** What the pilot should do with the throttle to turn better right now. */
export function cornerAdvice(speed) {
  if (speed < FLIGHT.stall + 8) return 'STALL: THROTTLE UP';
  if (speed < FLIGHT.cornerLow) return 'SLOW: ADD THROTTLE';
  if (speed > FLIGHT.cornerHigh) return 'FAST: EASE OFF TO TURN';
  return 'CORNER SPEED';
}

export function createFlightState(pos, heading, speed) {
  return {
    pos: [...pos],
    fwd: [...heading],
    up: [0, 1, 0],
    velocity: scale(heading, speed),
    speed,
    throttle: 0.6,
    burner: false,
    brake: false,
    gear: 0,
    gearDown: false,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    turnRate: 0,
    stalled: false,
    hardTurnTime: 0,
    cornerTurnTime: 0,
  };
}

export const rightOf = (body) => cross(body.fwd, body.up);

/** Bank in radians, positive with the right wing low. */
export function bankOf(body) {
  const r = rightOf(body);
  return Math.atan2(-r[1], body.up[1]);
}

/** Metres of height it takes to roll upright and level out of this dive, at this speed, in this state. */
export function heightToLevelOut(body, handling = 1) {
  const dive = Math.asin(clamp(-body.fwd[1], 0, 1));
  const radius = body.speed / (FLIGHT.pitchRate * turnAuthority(body.speed) * handling);
  const rollFirst = 0.35 + Math.abs(bankOf(body)) / (FLIGHT.rollRate * 0.7);
  return radius * (1 - Math.cos(dive)) + body.speed * Math.sin(dive) * rollFirst;
}

/** The tightest level turn at a speed, as a radius in metres: what a gap between towers must allow. */
export const tightestTurn = (speed, handling = 1) => speed / ((FLIGHT.bankTurnRate + FLIGHT.pitchRate) * 0.95 * turnAuthority(speed) * handling);

/** Share of hard turning done inside the corner band: the "turn discipline" on the results sheet. */
export const turnDiscipline = (body) => (body.hardTurnTime < 1 ? 1 : body.cornerTurnTime / body.hardTurnTime);

function commandRates(body, controls, authority, { handling, roll: quick }, dt) {
  const bank = bankOf(body);
  const steep = Math.abs(body.fwd[1]) > 0.86;
  // A steering hand asks for a bank angle and the jet holds it; a raw roll key spins freely.
  let roll = controls.roll;
  if (roll === 0 && !steep && (body.up[1] > 0 || controls.pitch === 0)) {
    roll = clamp((controls.bank * MAX_BANK - bank) * 2.4, -1, 1);
  }
  const answer = ease(9, dt);
  body.pitchRate = mix(body.pitchRate, controls.pitch * FLIGHT.pitchRate * authority * handling, answer);
  body.rollRate = mix(body.rollRate, roll * FLIGHT.rollRate * quick * (0.6 + 0.4 * authority) * handling, answer);
  body.yawRate = mix(body.yawRate, controls.yaw * 0.34 * handling, answer);
  return Math.sin(bank) * FLIGHT.bankTurnRate * authority * handling * (steep ? 0.3 : 1);
}

function turnBody(body, bankTurn, dt) {
  let right = rightOf(body);
  body.fwd = rotateAbout(body.fwd, right, body.pitchRate * dt);
  body.up = rotateAbout(body.up, right, body.pitchRate * dt);
  body.up = rotateAbout(body.up, body.fwd, body.rollRate * dt);
  const worldYaw = -(bankTurn + body.yawRate) * dt;
  body.fwd = rotateAbout(body.fwd, [0, 1, 0], worldYaw);
  body.up = rotateAbout(body.up, [0, 1, 0], worldYaw);
  body.fwd = normalize(body.fwd);
  right = normalize(cross(body.fwd, body.up));
  body.up = cross(right, body.fwd);
}

/**
 * Fly one fixed step. `tune` carries what the rest of the sortie decides: handling (hull damage),
 * powered (fuel left), thrust, burner, roll and brake (shares of a standard jet's, changed by upgrades and
 * sick engines), and the pulls of a holed wing or a dead engine, which lean on the stick until the pilot leans back.
 */
export function stepFlight(body, controls, dt, tune) {
  body.throttle = clamp(body.throttle + controls.throttle * 0.75 * dt, 0, 1);
  body.burner = tune.powered && controls.burner;
  body.brake = controls.brake;
  if (body.burner) body.throttle = Math.max(body.throttle, 0.85);
  body.gear = clamp(body.gear + (body.gearDown ? dt : -dt) * 1.4, 0, 1);

  const authority = turnAuthority(body.speed);
  const hands = tune.bankPull || tune.yawPull ? { ...controls, bank: clamp(controls.bank + tune.bankPull, -1, 1), yaw: controls.yaw + tune.yawPull } : controls;
  const bankTurn = commandRates(body, hands, authority, tune, dt);
  turnBody(body, bankTurn, dt);

  body.turnRate = Math.hypot(body.pitchRate, bankTurn);
  if (body.turnRate > 0.6) {
    body.hardTurnTime += dt;
    if (body.speed >= FLIGHT.cornerLow && body.speed <= FLIGHT.cornerHigh) body.cornerTurnTime += dt;
  }

  let push = 0;
  if (tune.powered) push = body.throttle * FLIGHT.thrust * tune.thrust + (body.burner ? FLIGHT.burnerThrust * tune.burner : 0);
  const drag = DRAG * body.speed * body.speed + (body.brake ? FLIGHT.airBrake * tune.brake : 0) + body.gear * FLIGHT.gearDrag;
  const turnDrag = FLIGHT.turnCost * body.turnRate * body.turnRate;
  body.speed = clamp(body.speed + (push - drag - turnDrag - body.fwd[1] * 14) * dt, 18, FLIGHT.fastest);

  body.stalled = body.speed < FLIGHT.stall;
  if (body.stalled) {
    // The nose falls through toward the ground until speed comes back.
    const right = rightOf(body);
    const drop = -0.7 * dt * clamp((FLIGHT.stall - body.speed) / 14, 0.2, 1) * Math.sign(body.up[1] || 1);
    body.fwd = normalize(rotateAbout(body.fwd, right, drop));
    body.up = cross(normalize(cross(body.fwd, body.up)), body.fwd);
  }
  const sink = 16 * clamp(1 - Math.pow(body.speed / 60, 2), 0, 1);
  body.velocity = add(scale(body.fwd, body.speed), [0, -sink, 0]);
  if (body.pos[1] > FLIGHT.ceiling) body.velocity[1] = Math.min(body.velocity[1], (FLIGHT.ceiling + 60 - body.pos[1]) * 0.4);
  body.pos = add(body.pos, scale(body.velocity, dt));
}

/** Slide the nose along a wall after a glancing hit, so a scrape reads as a scrape. */
export function deflectAlong(body, normal) {
  const into = dot(body.fwd, normal);
  if (into < 0) body.fwd = normalize(add(body.fwd, scale(normal, -into * 1.35)));
  const right = normalize(cross(body.fwd, body.up));
  body.up = cross(right, body.fwd);
  body.speed *= 0.82;
}
