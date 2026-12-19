// Turn discipline that pays. Holding corner speed through a hard turn, or skimming a wall, fills a meter;
// turning too fast, too slow or on full throttle empties it. Everything shot down, netted or threaded is
// paid at the multiplier the meter stands at.
import { FLIGHT } from './throttle-and-turn-discipline.js';
import { solidAt } from './city-of-port-vesper.js';

export const DISCIPLINE = { most: 3, hardTurn: 0.6, inTurn: 0.24, skim: 0.3, skimWithin: 16, sloppy: -0.4, fullThrottle: -0.5, idle: -0.012, scrape: -0.35, fullAt: 0.93 };

export const createDiscipline = () => ({ meter: 0, why: '', best: 1, extra: 0 });
/** 1.0 to 3.0, in tenths, as it is shown and as it is paid. */
export const multiplier = (world) => Math.round((1 + (DISCIPLINE.most - 1) * world.discipline.meter) * 10) / 10;

/** What this moment of flying is worth to the meter each second, and the words for it. */
export function judgeTurn(jet) {
  const skims = !jet.gearDown && jet.speed >= FLIGHT.cornerLow && solidAt(jet.pos, DISCIPLINE.skimWithin);
  const skim = skims && skims.kind !== 'hangar' ? DISCIPLINE.skim : 0;
  if (jet.turnRate > DISCIPLINE.hardTurn) {
    if (jet.burner || jet.throttle > DISCIPLINE.fullAt) return [DISCIPLINE.fullThrottle, 'FULL THROTTLE IN A TURN'];
    if (jet.speed > FLIGHT.cornerHigh) return [DISCIPLINE.sloppy, 'TOO FAST TO TURN'];
    if (jet.speed < FLIGHT.cornerLow) return [DISCIPLINE.sloppy, 'TOO SLOW TO TURN'];
    return [DISCIPLINE.inTurn + skim, skim ? 'SKIMMING THE TURN' : 'CLEAN TURN'];
  }
  return skim ? [skim, 'SKIMMING'] : [DISCIPLINE.idle, ''];
}

export function stepDiscipline(world, dt) {
  const d = world.discipline;
  const [rate, why] = judgeTurn(world.jet);
  d.meter = Math.min(1, Math.max(0, d.meter + rate * dt));
  d.why = why;
  d.rising = rate > 0;
  d.best = Math.max(d.best, multiplier(world));
}

export function dropDiscipline(world) {
  world.discipline.meter = Math.max(0, world.discipline.meter + DISCIPLINE.scrape);
}

/** Pay for something done well, at the multiplier of the moment. */
export function award(world, points) {
  const paid = Math.round(points * multiplier(world));
  world.discipline.extra += paid - points;
  world.tally.points += paid;
  return paid;
}
