// The chase camera. It trails the jet's path, not its wingtips: it leans only part of the way into a
// bank, looks into the turn, backs off with speed, slides forward off walls, and never spins in a roll.
import { add, along, blend, clamp, cross, dot, ease, mix, normalize, scale, sub } from './vector-math.js';
import { solidAt, STRIP } from './city-of-port-vesper.js';
import { FLIGHT, rightOf } from './throttle-and-turn-discipline.js';

export const CAMERA = { back: 25, high: 6.6, lookAhead: 60, lean: 0.34, fov: 1.04, fastFov: 1.24 };

export function createChaseCamera() {
  let pos = null;
  let fwd = [0, 0, -1];
  let up = [0, 1, 0];
  let fov = CAMERA.fov;
  let orbit = 0;

  /** Out of the walls: step toward the jet until the lens is clear. */
  function clearOfWalls(from, toward) {
    let p = from;
    for (let i = 0; i < 8 && (solidAt(p, 2.5) || p[1] < 3); i += 1) p = blend(p, toward, 0.22);
    return p;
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
    const wantPos = add(along(jet.pos, jet.fwd, -back), scale(wantUp, CAMERA.high));
    // Looking a little under the nose lifts the jet clear of the instrument panel.
    const wantAt = add(add(along(jet.pos, jet.fwd, CAMERA.lookAhead), scale(right, turn * 8)), scale(wantUp, -5));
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

  /** After a crash: hang back, circle the wreck slowly and let it be read. */
  function watchWreck(spot, dt, shake) {
    orbit += dt * 0.28;
    const want = add(spot, [Math.cos(orbit) * 62, 34, Math.sin(orbit) * 62]);
    pos = pos ? blend(pos, clearOfWalls(want, add(spot, [0, 60, 0])), ease(1.4, dt)) : want;
    fwd = normalize(blend(fwd, normalize(sub(spot, pos)), ease(3, dt)));
    up = normalize(blend(up, [0, 1, 0], ease(3, dt)));
    return { pos: add(pos, [Math.random() * shake, Math.random() * shake, 0]), fwd, up, fov: CAMERA.fov };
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
    if (world.crash) return watchWreck(world.crash.pos, dt, shake);
    if (world.phase === 'deck' || (world.phase === 'over' && world.landing)) return watchDeck(world.jet, dt);
    return chase(world.jet, dt, shake);
  }

  function reset() {
    pos = null;
    fov = CAMERA.fov;
    orbit = 0.6;
  }
  return { follow, reset };
}

/** The map view: the real city seen from high over the harbour, drifting slowly. */
export function mapCamera(time, focus = null) {
  const sway = Math.sin(time * 0.06) * 0.1;
  const centre = focus ? [focus[0] * 0.35 - 100, 0, focus[2] * 0.35] : [-100, 0, -120];
  const pos = add(centre, [Math.sin(sway) * 2700, 2050, Math.cos(sway) * 2700]);
  const fwd = normalize(sub(centre, pos));
  const right = normalize(cross(fwd, [0, 1, 0]));
  return { pos, fwd, up: cross(right, fwd), fov: 0.86 };
}
export const hangarSpot = [STRIP.x, STRIP.y, STRIP.z];
