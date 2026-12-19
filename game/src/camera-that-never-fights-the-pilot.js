// The chase camera. It trails the jet's path, not its wingtips: it leans only part of the way into a
// bank, looks into the turn, backs off with speed, slides forward off walls, and never spins in a roll.
import { add, along, blend, clamp, cross, distance, dot, ease, mix, normalize, scale, smooth, sub } from './vector-math.js';
import { firstBlock, solidAt, STRIP } from './city-of-port-vesper.js';
import { sinceImpact } from './crashes-that-break-the-jet-apart.js';
import { FLIGHT, rightOf } from './throttle-and-turn-discipline.js';
import { onFinal } from './landings-and-crashes-that-read.js';

export const CAMERA = { back: 25, high: 9.4, lookAhead: 60, lean: 0.34, fov: 1.04, fastFov: 1.24 };

export function createChaseCamera() {
  let pos = null;
  let fwd = [0, 0, -1];
  let up = [0, 1, 0];
  let fov = CAMERA.fov;
  let orbit = null;
  let swing = 1;
  let ending = null;
  let settled = 0;

  /** Out of the walls: step toward the jet until the lens is clear. */
  function clearOfWalls(from, toward) {
    let p = from;
    for (let i = 0; i < 8 && (solidAt(p, 2.5) || p[1] < 3); i += 1) p = blend(p, toward, 0.22);
    return p;
  }

  /** Up out of any building, stacked steps included, to just over its roof. */
  function overRoofs(p) {
    let q = p;
    for (let i = 0; i < 6; i += 1) {
      const block = solidAt(q, 3);
      if (!block) return q;
      q = [q[0], block.y1 + 3.5, q[2]];
    }
    return q;
  }

  function chase(jet, dt, shake) {
    const right = rightOf(jet);
    // Over the top of a loop the world's up would flip the view; the jet's own up takes over there.
    const steep = clamp((Math.abs(jet.fwd[1]) - 0.75) * 5, 0, 1);
    const inverted = jet.up[1] < 0 ? 1 : 0;
    const level = blend([0, 1, 0], jet.up, Math.max(CAMERA.lean, steep, inverted * 0.8));
    const wantUp = normalize(level);
    const fast = clamp((jet.speed - FLIGHT.cornerHigh) / 100, 0, 1);
    const back = CAMERA.back + fast * 5;
    const turn = clamp(dot(jet.velocity, right) / 60, -1, 1);
    // On final it sits back and up, so the strip and the sky over it open out ahead of the jet.
    settled = mix(settled, onFinal(jet) ? 1 : 0, ease(1.4, dt));
    const wantPos = add(along(jet.pos, jet.fwd, -back - settled * 6), scale(wantUp, CAMERA.high + settled * 1.2));
    // Looking a little under the nose lifts the jet clear of the instrument panel.
    const wantAt = add(add(along(jet.pos, jet.fwd, CAMERA.lookAhead), scale(right, turn * 8)), scale(wantUp, -11 + settled * 4.5));
    if (!pos) {
      pos = wantPos;
      up = wantUp;
    }
    // Move with the jet first, then ease the offset: no lag at speed, no snap in a turn.
    pos = add(pos, scale(jet.velocity, dt));
    pos = blend(pos, wantPos, ease(5.2, dt));
    up = normalize(blend(up, wantUp, ease(4.2, dt)));
    const lens = clearOfWalls(pos, jet.pos);
    fwd = normalize(sub(wantAt, lens));
    fov = mix(fov, mix(CAMERA.fov, CAMERA.fastFov, jet.burner ? 1 : fast * 0.6), ease(2.5, dt));
    const jolt = [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake];
    return { pos: add(lens, jolt), fwd, up, fov };
  }

  /** A seat looking at a wreck from an angle, and whether anything stands in between. */
  function seatAt(spot, angle, reach, high) {
    const seat = overRoofs(add(spot, [Math.cos(angle) * reach, high, Math.sin(angle) * reach]));
    return { seat, clear: firstBlock(seat, add(spot, [0, 6, 0])) === null };
  }

  /** After a crash: start close, pull back and up, and circle so that every side of it is seen. */
  function watchWreck(world, dt, shake) {
    const spot = world.crash.pos;
    const t = sinceImpact(world);
    const wall = world.wreck?.wall;
    // Begin on the side of the open air: off the wall it hit, or the way the jet came in.
    orbit ??= wall ? Math.atan2(wall[2], wall[0]) + 0.35 : pos ? Math.atan2(pos[2] - spot[2], pos[0] - spot[0]) : 0.6;
    const out = smooth(0.2, 3.4, t);
    const reach = t < 0 ? 48 : mix(36, 58, out);
    const high = t < 0 ? 16 : mix(11, 21, out);
    const open = (angle) => {
      const s = seatAt(spot, angle, reach, high);
      return s.clear && s.seat[1] < spot[1] + high + 14;
    };
    const next = orbit + swing * dt * (t < 0 ? 0.1 : 0.34);
    // It swings on round while the view stays open, and turns back where a building would hide the wreck;
    // if the wreck has slid somewhere it cannot be seen from here, it goes to the nearest side that can.
    if (open(next)) orbit = next;
    else if (open(orbit)) swing = -swing;
    else orbit = [0.2, 0.45, 0.8, 1.2, 1.7, 2.3, 3].flatMap((d) => [orbit + d, orbit - d]).find(open) ?? orbit;
    const best = seatAt(spot, orbit, reach, high);
    pos = overRoofs(pos ? blend(pos, best.seat, ease(t < 0 ? 2.2 : 1.9, dt)) : best.seat);
    fwd = normalize(blend(fwd, normalize(sub(add(spot, [0, 5, 0]), pos)), ease(5, dt)));
    up = normalize(blend(up, [0, 1, 0], ease(3, dt)));
    const jolt = [0, 0, 0].map(() => (Math.random() - 0.5) * shake * 1.6);
    return { pos: overRoofs(add(pos, jolt)), fwd, up, fov: CAMERA.fov };
  }

  /** On deck the camera stands off the strip's shoulder while the crew work. */
  function watchDeck(jet, dt) {
    const want = add(jet.pos, [jet.fwd[0] * -22, 8, 17]);
    pos = blend(pos ?? want, want, ease(1.6, dt));
    fwd = normalize(blend(fwd, normalize(sub(add(jet.pos, [jet.fwd[0] * 6, 0, 0]), pos)), ease(3, dt)));
    up = normalize(blend(up, [0, 1, 0], ease(3, dt)));
    fov = mix(fov, CAMERA.fov, ease(2, dt));
    return { pos, fwd, up, fov };
  }

  function follow(world, dt, shake) {
    if (world.crash) return watchWreck(world, dt, shake);
    if (world.phase === 'deck' || (world.phase === 'over' && world.landing)) return watchDeck(world.jet, dt);
    return chase(world.jet, dt, shake);
  }

  /** Behind the results sheet: the wreck and the line that led to it, or the jet parked on the lit strip. */
  function results(world, time) {
    if (world.crash) {
      const body = add(world.crash.pos, [0, 2.5, 0]);
      // Chosen once, by what it can see; chosen again only if the wreck slides out of sight.
      if (!ending || !inSight(ending.lens(0), body) || distance(ending.body, body) > 5) ending = bestSeatFor(body, world.crash);
      return viewFrom(ending.lens(Math.sin(time * 0.16) * SWAY), body, ending.at);
    }
    const spot = world.jet.pos;
    const a = 2.5 + Math.sin(time * 0.16) * 0.14;
    const lens = overRoofs(add(spot, [Math.cos(a) * 35, 11, Math.sin(a) * 35]));
    const to = normalize(sub(spot, lens));
    const side = normalize(cross(to, [0, 1, 0]));
    const look = normalize(add(add(to, scale(side, -0.34)), [0, 0.13, 0]));
    return { pos: lens, fwd: look, up: cross(normalize(cross(look, [0, 1, 0])), look), fov: 0.92 };
  }

  function reset() {
    pos = null;
    fov = CAMERA.fov;
    orbit = null;
    ending = null;
    settled = 0;
    swing = 1;
  }
  return { follow, results, reset };
}

// ---- finding the wreck ----

const SWAY = 0.05;
const ENDING_FOV = 1.12;
/** The part of a 1280 x 800 glass that the sheet of a lost sortie leaves open. */
const OPEN_GLASS = { x0: 510, x1: 1230, y0: 215, y1: 580 };

/** An unbroken line between two places, checked every two metres: no corner of a building slips through. */
function inSight(a, b) {
  const steps = Math.ceil(distance(a, b) / 2);
  for (let i = 0; i < steps; i += 1) {
    const p = blend(a, b, i / steps);
    if (p[1] < 0.5 || solidAt(p, 0.4)) return false;
  }
  return true;
}

/** A level view from a lens that puts a place at a given spot of the glass. */
function viewFrom(lens, place, [x, y]) {
  const to = normalize(sub(place, lens));
  const open = Math.tan(ENDING_FOV / 2);
  const yaw = Math.atan2(to[0], -to[2]) - Math.atan(((x - 640) / 400) * open);
  const pitch = Math.asin(clamp(to[1], -1, 1)) - Math.atan(((400 - y) / 400) * open);
  const look = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  return { pos: lens, fwd: look, up: cross(normalize(cross(look, [0, 1, 0])), look), fov: ENDING_FOV };
}

function onOpenGlass(view, p) {
  const to = sub(p, view.pos);
  const deep = dot(to, view.fwd);
  if (deep < 4) return false;
  const k = 400 / Math.tan(view.fov / 2) / deep;
  const x = 640 + dot(to, normalize(cross(view.fwd, view.up))) * k;
  const y = 400 - dot(to, view.up) * k;
  return x > OPEN_GLASS.x0 && x < OPEN_GLASS.x1 && y > OPEN_GLASS.y0 && y < OPEN_GLASS.y1;
}

/**
 * Try seats all round a wreck and keep the best: it must see the body, then it should see the mark where
 * the jet could still have been saved, then as much of the last flight as it can, from low and near.
 */
function bestSeatFor(body, crash) {
  const line = (crash.path ?? []).slice(-34).filter((_, i) => i % 3 === 0);
  const mark = crash.escape?.pos;
  let best = null;
  for (const high of [8, 14, 24, 40, 64, 100]) {
    for (const reach of [34, 28, 46, 60, 18, 12]) {
      for (let k = 0; k < 28; k += 1) {
        const lens = (sway) => add(body, [Math.cos(k * 0.2244 + sway) * reach, high, Math.sin(k * 0.2244 + sway) * reach]);
        if (solidAt(lens(0), 4) || !inSight(lens(0), body)) continue;
        if (![-SWAY, SWAY].every((s) => !solidAt(lens(s), 2.5) && inSight(lens(s), body))) continue;
        for (const at of [[860, 470], [980, 470], [700, 470], [860, 420]]) {
          const view = viewFrom(lens(0), body, at);
          const shows = (p) => onOpenGlass(view, p) && inSight(view.pos, p);
          const marked = mark && shows(mark);
          // Seen from the side, the line says more than seen end on.
          const aslant = marked ? Math.min(0.5, Math.abs(dot(normalize(sub(mark, view.pos)), cross(view.fwd, view.up)) - dot(normalize(sub(body, view.pos)), cross(view.fwd, view.up)))) * 8 : 0;
          const score = (marked ? 12 : 0) + aslant + line.filter(shows).length * 0.5 - high * 0.05 - Math.abs(reach - 34) * 0.08;
          if (!best || score > best.score) best = { score, lens, at, body, marked };
        }
      }
    }
    if (best && (best.marked || (!mark && best.score > 1.5))) break;
  }
  // Wedged where nothing sees it: straight down from over the roofs.
  return best ?? { lens: () => add(body, [6, 140, 6]), at: [860, 400], body };
}

/** The map view: the real city seen from high over the harbour, drifting slowly. */
export function mapCamera(time, centre = [-100, 0, -120], far = 1, high = 2050) {
  const sway = Math.sin(time * 0.06) * 0.1;
  const pos = add(centre, [Math.sin(sway) * 2700 * far, high * far, Math.cos(sway) * 2700 * far]);
  const fwd = normalize(sub(centre, pos));
  const right = normalize(cross(fwd, [0, 1, 0]));
  return { pos, fwd, up: cross(right, fwd), fov: 0.86 };
}
export const hangarSpot = [STRIP.x, STRIP.y, STRIP.z];
