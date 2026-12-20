// Touching things: the rooftop strip, towers, water. Every contact ends in a verdict in plain words
// (a three-wire landing, a scraped wall, a crash) with the numbers that decided it.
import { clamp, dot, length, sub } from './vector-math.js';
import { STRIP, GROUND, blocksFromRooftop, districtAt, nearestFace, solidAt, surfaceAt } from './city-of-port-vesper.js';
import { bankOf, deflectAlong, toKmh } from './throttle-and-turn-discipline.js';

/** A good landing is slow, level and soft. Speeds in m/s. */
export const LANDING = { fastest: 84, slowest: 44, softSink: 5, hardSink: 10.5, bank: 0.35, wheelHeight: 2.4 };

const overStrip = (p, spare = 0) => Math.abs(p[0] - STRIP.x) < STRIP.halfLength + spare && Math.abs(p[2] - STRIP.z) < STRIP.halfWidth + spare;

/** Numbers the approach display and the landing verdict share. */
export function approachNumbers(body) {
  const west = body.fwd[0] < 0;
  const threshold = STRIP.x + (west ? 1 : -1) * STRIP.halfLength;
  const ahead = west ? body.pos[0] - threshold : threshold - body.pos[0];
  const slope = STRIP.y + LANDING.wheelHeight + Math.max(0, ahead + 60) * 0.075;
  return {
    ahead,
    aside: body.pos[2] - STRIP.z,
    aboveSlope: body.pos[1] - slope,
    sink: Math.max(0, -body.velocity[1]),
    linedUp: Math.abs(body.fwd[0]) > 0.94,
    near: ahead > -STRIP.halfLength * 2 && ahead < 2600 && Math.abs(body.pos[2] - STRIP.z) < 420,
  };
}

export function approachAdvice(body) {
  const n = approachNumbers(body);
  if (!n.near || n.ahead < 0) return '';
  if (!n.linedUp) return 'TURN TO THE STRIP: HEADING 270 OR 090';
  if (Math.abs(n.aside) > 24) return (n.aside > 0) === body.fwd[0] < 0 ? 'COME RIGHT' : 'COME LEFT';
  if (!body.gearDown) return 'GEAR DOWN: G';
  if (body.speed > LANDING.fastest) return `TOO FAST: ${Math.round(toKmh(body.speed - LANDING.fastest))} KM/H OVER`;
  if (n.aboveSlope > 30) return 'HIGH: EASE DOWN';
  if (n.aboveSlope < -12) return 'LOW: ADD THROTTLE';
  return 'ON THE GLIDE: HOLD IT';
}

/** Lined up, wheels down and close in: the last stretch, where it is land or go round. */
export function onFinal(body) {
  const n = approachNumbers(body);
  return n.near && n.linedUp && body.gearDown && n.ahead > 0 && n.ahead < 1300 && Math.abs(n.aside) < 90;
}

/**
 * The four lamps beside a strip, as the pilot sees them: two white and two red is on the path, more
 * white is high, more red is low. Returns the lamps, the words for them, and whether to hold it there.
 */
export function pathLamps(body) {
  const n = approachNumbers(body);
  const steps = clamp(Math.round(n.aboveSlope / 11), -2, 2);
  const off = Math.abs(n.aside) > 16;
  const words = off ? ((n.aside > 0) === body.fwd[0] < 0 ? 'COME RIGHT' : 'COME LEFT') : steps === 0 ? (body.speed > LANDING.fastest ? 'ON THE PATH, TOO FAST' : 'ON THE PATH') : steps > 0 ? 'HIGH: EASE DOWN' : 'LOW: THROTTLE UP';
  return { whites: 2 + steps, words, good: words === 'ON THE PATH' };
}

/** Wheels meet the roof: is it a landing, and how good? Gear that has been hit stands a softer landing only. */
export function judgeTouchdown(body, hardSink = LANDING.hardSink, longHook = 0) {
  const sink = Math.max(0, -body.velocity[1]);
  const bank = Math.abs(bankOf(body));
  const kmh = Math.round(toKmh(body.speed));
  const facts = { sink, kmh, aside: Math.abs(body.pos[2] - STRIP.z) };
  if (!body.gearDown || body.gear < 0.8) return { ...facts, ok: false, reason: `BELLY LANDING: GEAR WAS STILL UP AT ${kmh} KM/H` };
  if (sink > hardSink) return { ...facts, ok: false, reason: `HIT THE ROOF AT ${sink.toFixed(1)} M/S SINK: ${hardSink} IS THE LIMIT` };
  if (body.speed > LANDING.fastest + 14 + longHook) return { ...facts, ok: false, reason: `TOO FAST FOR THE WIRE: ${kmh} KM/H` };
  if (bank > LANDING.bank) return { ...facts, ok: false, reason: `WINGTIP FIRST: ${Math.round((bank * 180) / Math.PI)} DEGREES OF BANK` };
  const score = clamp(1 - (sink / LANDING.hardSink) * 0.45 - (facts.aside / STRIP.halfWidth) * 0.3 - clamp((body.speed - 70) / 28, 0, 1) * 0.25, 0.1, 1);
  const grade = score > 0.75 ? 'PERFECT WIRE' : score > 0.5 ? 'GOOD LANDING' : 'ROUGH LANDING';
  return { ...facts, ok: true, score, grade, reason: `${grade}: ${sink.toFixed(1)} M/S SINK AT ${kmh} KM/H` };
}

/** Roll out on the deck with the wire dragging the jet to a stop. */
export function rollOut(body, dt) {
  body.speed = Math.max(0, body.speed - (body.brake ? 24 : 18) * dt);
  const dir = body.fwd[0] < 0 ? -1 : 1;
  body.fwd = [dir, 0, 0];
  body.up = [0, 1, 0];
  body.velocity = [dir * body.speed, 0, 0];
  body.pos[0] = clamp(body.pos[0] + body.velocity[0] * dt, STRIP.x - STRIP.halfLength + 12, STRIP.x + STRIP.halfLength - 12);
  body.pos[1] = STRIP.y + LANDING.wheelHeight;
  body.pos[2] -= clamp(body.pos[2] - STRIP.z, -5, 5) * dt;
}

/** The catapult: throws the jet off the west end, climbing, at a speed that flies. */
export function catapult(body) {
  body.pos = [STRIP.x - STRIP.halfLength + 20, STRIP.y + 6, STRIP.z];
  body.fwd = [-0.985, 0.174, 0];
  body.up = [0.174, 0.985, 0];
  body.speed = 108;
  body.throttle = 0.7;
  body.gearDown = false;
}

/**
 * What the jet ran into this step: null, or a contact of kind 'touchdown', 'scrape' or 'crash'.
 * A shallow brush along a wall scrapes; anything squarer is the end of the sortie.
 */
export function findContact(body) {
  const p = body.pos;
  if (overStrip(p) && p[1] < STRIP.y + LANDING.wheelHeight && p[1] > STRIP.y - 9) return { kind: 'touchdown' };
  const hit = solidAt(p, 4.5);
  const skimmingStrip = hit?.kind === 'hangar' && overStrip(p, 14) && p[1] > STRIP.y;
  if (hit && !skimmingStrip) {
    const { normal, depth } = nearestFace(hit, p);
    const square = -dot(body.velocity, normal) / (length(body.velocity) || 1);
    if (square < 0.42) return { kind: 'scrape', box: hit, normal, depth, square };
    return { kind: 'crash', box: hit, reason: describeCrash(body, hit) };
  }
  const floor = surfaceAt(p[0], p[2]);
  if (p[1] < floor + 2) return { kind: 'crash', box: null, reason: describeCrash(body, null, floor === GROUND ? 'street' : 'harbour') };
  return null;
}

export function scrapeAlong(body, contact) {
  deflectAlong(body, contact.normal);
  const push = 5 + Math.max(0, contact.depth);
  for (let i = 0; i < 3; i += 1) body.pos[i] += contact.normal[i] * push;
  return 10 + 40 * contact.square;
}

export function describeCrash(body, box, surface = '') {
  const kmh = Math.round(toKmh(body.speed));
  if (box) return `FLEW INTO ${box.name} AT ${kmh} KM/H`;
  if (surface === 'harbour') return `HIT THE HARBOUR AT ${kmh} KM/H`;
  return `HIT THE STREET IN ${districtAt(body.pos).name} AT ${kmh} KM/H`;
}

/** The one line that says what cost the sortie. */
export function whatCostIt(body, condition, contactReason) {
  if (condition.fuelOut) {
    const offEnd = Math.abs(body.pos[0] - STRIP.x) - STRIP.halfLength;
    if (offEnd < 30 && Math.abs(body.pos[2] - STRIP.z) < 45) return "OUT OF FUEL: FELL ON THE ROOFTOP'S VERY EDGE";
    const n = blocksFromRooftop(body.pos);
    return `OUT OF FUEL ${n} ${n === 1 ? 'BLOCK' : 'BLOCKS'} FROM THE ROOFTOP`;
  }
  if (condition.hull <= 0) return `SHOT DOWN BY ${condition.lastHitBy}`;
  return contactReason;
}

export const distanceToCentreline = (body) => length(sub(body.pos, [body.pos[0], body.pos[1], STRIP.z]));
