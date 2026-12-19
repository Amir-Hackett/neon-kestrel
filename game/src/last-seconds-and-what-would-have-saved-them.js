// The jet's last six seconds, kept as it flies. After a crash they are flown again from every moment,
// through the real flight model, to find the latest one where pulling up or turning still saved it.
import { along } from './vector-math.js';
import { solidAt, surfaceAt } from './city-of-port-vesper.js';
import { stepFlight } from './throttle-and-turn-discipline.js';
import { skinDistance } from './weapons-cannon-darts-net-flares.js';

const EVERY = 6;
const KEEP = 60;
const STEP = 1 / 30;
/** An escape has to stay clear of everything for this long to count as one. */
const CLEAR_FOR = 3.2;

/** Ten times a second, remember how the jet was flying and what state it was in. */
export function recordFlight(world, tune) {
  if (world.tick % EVERY) return;
  const { jet } = world;
  world.lastSeconds ??= [];
  world.lastSeconds.push({ time: world.time, tune: { ...tune }, gust: [...world.sky.gust], jet: { ...jet, pos: [...jet.pos], fwd: [...jet.fwd], up: [...jet.up], velocity: [...jet.velocity] } });
  if (world.lastSeconds.length > KEEP) world.lastSeconds.shift();
}

/** What the pilot could have done: wings level and a full pull until the nose is well up, or a hard break. */
const ESCAPES = [
  { words: 'PULL UP HERE', hands: (jet) => ({ bank: 0, pitch: jet.fwd[1] < 0.45 ? 1 : 0 }) },
  { words: 'BREAK LEFT HERE', hands: () => ({ bank: -1, pitch: 0.9 }) },
  { words: 'BREAK RIGHT HERE', hands: () => ({ bank: 1, pitch: 0.9 }) },
];
const STILL = { pitch: 0, bank: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false };

function escapes(moment, way, pirate, crashTime) {
  const ghost = { ...moment.jet, pos: [...moment.jet.pos], fwd: [...moment.jet.fwd], up: [...moment.jet.up] };
  for (let t = STEP; t < CLEAR_FOR; t += STEP) {
    stepFlight(ghost, { ...STILL, ...way.hands(ghost) }, STEP, moment.tune);
    ghost.pos = along(ghost.pos, moment.gust, STEP);
    if (solidAt(ghost.pos, 5) || ghost.pos[1] < surfaceAt(ghost.pos[0], ghost.pos[2]) + 4) return false;
    if (pirate) {
      const away = moment.time + t - crashTime;
      if (skinDistance({ ...pirate, pos: along(pirate.pos, pirate.velocity ?? [0, 0, 0], away) }, ghost.pos) < 6) return false;
    }
  }
  return true;
}

/**
 * Fly the recording backwards from the crash: the latest moment an escape still worked, as
 * {words, seconds, pos}, or null when nothing in the last seconds would have helped.
 */
export function latestEscape(world, pirate = null) {
  const moments = world.lastSeconds ?? [];
  for (let i = moments.length - 1; i >= 0; i -= 1) {
    const way = ESCAPES.find((w) => escapes(moments[i], w, pirate, world.time));
    if (way) return { words: way.words, seconds: Math.max(0.1, world.time - moments[i].time), pos: [...moments[i].jet.pos], moment: i };
  }
  return null;
}

/** The line the results sheet draws through the air: every recorded place, oldest first, ending at the crash. */
export const pathToTheWreck = (world) => [...(world.lastSeconds ?? []).map((m) => m.jet.pos), [...world.jet.pos]];
