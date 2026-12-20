// Four skies to fly each mission under. A sky is a set of rules, not a coat of paint: it decides how far
// a lock reaches, how far the pirates see, whether a tower still hides you and where the wind throws you.
import { add, along, clamp, createRandom, cross, distance, dot, ease, headingOf, normalize, scale, sub } from './vector-math.js';
import { lockAfterFuse } from './damage-by-part-and-how-it-flies.js';
import { STRIP, firstBlock, highestRoof, surfaceAt } from './city-of-port-vesper.js';

const FULL_LOCK = 1500;
export const SKIES = {
  clear: { name: 'CLEAR DUSK', short: 'DUSK', colour: '#ffb43d', card: 'Everyone sees far. Towers hide you.' },
  night: { name: 'NIGHT', short: 'NIGHT', colour: '#8fb4ff', card: 'Dark, they see half as far. A searchlight or your own burner lights you up, and then no tower hides you.' },
  storm: { name: 'STORM', short: 'STORM', colour: '#c9a6ff', card: 'Gusts shove you at the walls. Locks are short until lightning shows the enemy: be ready when it does.' },
  fog: { name: 'HARBOUR FOG', short: 'FOG', colour: '#b9d6d2', card: 'Locks reach 620 m and they see half as far. Creep in close, shoot first.' },
};

/** What the mission card says of a sky; where nobody shoots, it speaks of the flying alone. */
const UNARMED_CARDS = { storm: 'Gusts shove you off the line and at the walls. Aim upwind of each ring.', fog: 'A ring shows only inside 700 m. Until then, fly the heading you are given.' };
export const skyCard = (mission, id) => (mission.unarmed && UNARMED_CARDS[id]) || SKIES[id].card;

/** The gang's searchlights, on roofs, quays and barges all over town. By night they hunt for the jet. */
const LAMP_SPOTS = [[-640, -1020], [260, -180], [-900, 60], [880, -1840], [-400, 1500], [600, 1400], [1480, -420], [1700, -900], [1180, 420], [2350, -1290], [-1380, 560], [-1500, -300], [120, 760]];
export const LAMPS = LAMP_SPOTS.map(([x, z]) => [x, Math.max(surfaceAt(x, z), highestRoof([x, 0, z], [0, 0, -1], 1, 12)) + 8, z]);
const LAMP = { reach: 560, cone: 0.08, turn: 0.3 };
const FLASH = { seconds: 1.8, gap: [4.5, 8] };
const GUST = { seconds: 2.4, warning: 0.9, push: 19, gap: [3, 6] };
const LEE = 0.25;
/** In fog the next ring or ward is found by the compass until it is this near. */
const FOG_SIGHT = 700;

export function createSky(id, seed) {
  return {
    id, random: createRandom(seed + 7717), flash: 0, untilFlash: 3.5, gust: [0, 0, 0], blow: null, untilGust: 6,
    lit: false, litBy: '', litFor: 0, litSeconds: 0, flashHits: 0,
    lamps: LAMPS.map((pos, i) => ({ pos, dir: normalize([Math.cos(i * 1.9) * 0.4, 1, Math.sin(i * 1.9) * 0.4]), on: false })),
  };
}

/** Each lamp swings after the jet at its own slow pace; a tower in the way, or a quick turn, loses it. */
function swingLamps(world, dt) {
  const { sky, jet } = world;
  sky.lamps.forEach((lamp, i) => {
    const to = sub(jet.pos, lamp.pos);
    const near = distance(jet.pos, lamp.pos) < LAMP.reach && to[1] > 10;
    const idle = world.time * 0.22 + i * 1.9;
    const want = near ? normalize(to) : normalize([Math.cos(idle) * 0.4, 1, Math.sin(idle * 0.8) * 0.4]);
    const off = Math.acos(clamp(dot(lamp.dir, want), -1, 1));
    if (off > 0.001) lamp.dir = normalize(add(lamp.dir, scale(sub(want, lamp.dir), Math.min(1, (LAMP.turn * dt) / off))));
    if ((world.tick + i) % 6 === 0) lamp.on = near && off < LAMP.cone && firstBlock(lamp.pos, jet.pos) === null;
  });
}

function stepNight(world, dt) {
  const { sky, jet } = world;
  swingLamps(world, dt);
  const beam = sky.lamps.some((l) => l.on);
  if (beam || jet.burner) {
    if (sky.litFor <= 0) world.emit('lit', { by: beam ? 'light' : 'burner' });
    sky.litFor = 1.2;
    sky.litBy = beam ? 'light' : 'burner';
  }
  sky.litFor -= dt;
  sky.lit = sky.litFor > 0;
  if (sky.lit) sky.litSeconds += dt;
}

/** Where the bolt itself comes down: on a roof close ahead, to the right, where no panel covers it. Two forks. */
function forkedBolt(sky, jet) {
  const dice = createRandom(Math.round(sky.untilFlash * 1e4));
  const a = Math.atan2(jet.fwd[0], -jet.fwd[2]) + dice.range(0.27, 0.35);
  const far = dice.range(480, 640);
  const foot = [jet.pos[0] + Math.sin(a) * far, 0, jet.pos[2] - Math.cos(a) * far];
  foot[1] = surfaceAt(foot[0], foot[2]);
  const aside = [Math.cos(a), 0, Math.sin(a)];
  const strand = (from, top, steps, wild) => {
    let off = from;
    return Array.from({ length: steps + 1 }, (_, i) => {
      if (i) off += dice.range(-wild, wild);
      return [foot[0] + aside[0] * off, foot[1] + (top - foot[1]) * (1 - i / steps), foot[2] + aside[2] * off];
    });
  };
  const trunk = strand(0, foot[1] + 420, 15, 24);
  const forkAt = (place, steps) => strand(dot(sub(trunk[place], foot), aside), trunk[place][1], steps, 36).slice(0, steps - 1);
  return [trunk, forkAt(7, 7), forkAt(10, 5)];
}

function stepStorm(world, dt) {
  const { sky, jet } = world;
  const { random } = sky;
  sky.flash = Math.max(0, sky.flash - dt / FLASH.seconds);
  sky.untilFlash -= dt;
  if (sky.untilFlash <= 0) {
    sky.flash = 1;
    sky.untilFlash = FLASH.seconds + random.range(...FLASH.gap);
    sky.bolt = forkedBolt(sky, jet);
    world.emit('lightning', { pos: jet.pos });
  }
  sky.untilGust -= dt;
  if (sky.untilGust <= 0) {
    const a = random.range(0, Math.PI * 2);
    sky.blow = { dir: [Math.cos(a), 0, Math.sin(a)], age: -GUST.warning };
    sky.untilGust = GUST.seconds + GUST.warning + random.range(...GUST.gap);
    world.emit('gust', {});
  }
  let push = 0;
  if (sky.blow) {
    sky.blow.age += dt;
    if (sky.blow.age > GUST.seconds) sky.blow = null;
    else if (sky.blow.age > 0) push = GUST.push * world.figures.gusts * Math.sin((Math.PI * sky.blow.age) / GUST.seconds);
  }
  // On final, the hangars break the wind.
  if (jet.gearDown && distance(jet.pos, [STRIP.x, STRIP.y, STRIP.z]) < STRIP.halfLength + 900) push *= LEE;
  const want = sky.blow ? scale(sky.blow.dir, push) : [0, 0, 0];
  sky.gust = add(sky.gust, scale(sub(want, sky.gust), ease(8, dt)));
  // The wind only has the jet while it flies.
  if (world.phase === 'flying') jet.pos = along(jet.pos, sky.gust, dt);
}

export function stepSky(world, dt) {
  if (world.sky.id === 'night') stepNight(world, dt);
  else if (world.sky.id === 'storm') stepStorm(world, dt);
}

const lightningNow = (sky) => sky.flash > 0.05;

/** How far a dart's eye can hold a target under this sky, in metres. The airship is so hot it shows further. */
export function lockReach(world, target = world.lock.target) {
  const { id } = world.sky;
  const eye = world.figures.lockReach;
  const heat = target?.mount ? 1.6 : 1;
  if (id === 'fog') return 620 * heat * eye;
  if (id === 'storm') return (lightningNow(world.sky) ? 2400 : 800 * heat) * eye;
  return FULL_LOCK * eye;
}
/** Lightning shows the enemy so plainly that the lock closes at twice the pace. */
export const lockPace = (world) => (lightningNow(world.sky) ? 2 : 1) * lockAfterFuse(world.condition);

/** Share of their usual range at which the pirates can shoot at the jet. */
export function pirateSight(world) {
  const { id, lit } = world.sky;
  const shows = world.figures.seen;
  if (id === 'night') return (lit ? 1.1 : 0.5) * shows;
  if (id === 'fog') return 0.5 * shows;
  if (id === 'storm') return (lightningNow(world.sky) ? 1.1 : 0.7) * shows;
  return shows;
}

/** Lit up at night, the jet cannot shake a missile by putting a tower in between. */
export const towersHide = (world) => !world.sky.lit;

/** Is this place too deep in the fog to be pointed at on the glass? */
export const fogHides = (world, place) => world.sky.id === 'fog' && distance(place, world.jet.pos) > FOG_SIGHT;

/** What the sky is doing to the pilot this moment: [words, how bad], or null under a clear one. */
export function skyNews(world) {
  const { sky, jet } = world;
  if (sky.id === 'night') return sky.lit ? [sky.litBy === 'burner' ? 'BURNER LIGHTS YOU UP' : 'SEARCHLIGHT ON YOU', 'bad'] : ['DARK: THEY SEE HALF AS FAR', 'good'];
  if (sky.id === 'fog') {
    const goal = world.mission.marker?.(world);
    if (goal && fogHides(world, goal)) return [`GOAL IN THE FOG: HEADING ${String(Math.round(headingOf(sub(goal, jet.pos))) % 360).padStart(3, '0')}°`, 'wait'];
    return [world.mission.unarmed ? 'FOG: FLY THE COMPASS' : `FOG: LOCKS REACH ${Math.round(lockReach(world, null))} M`, 'wait'];
  }
  if (sky.id !== 'storm') return null;
  if (sky.blow) {
    const right = cross(jet.fwd, [0, 1, 0]);
    const aside = dot(sky.blow.dir, right);
    return [Math.abs(aside) < 0.4 ? 'GUST ALONG YOUR PATH' : `GUST FROM THE ${aside > 0 ? 'LEFT' : 'RIGHT'}`, 'bad'];
  }
  if (world.mission.unarmed) return ['STORM: WATCH FOR GUSTS', 'wait'];
  return lightningNow(sky) ? ['LIGHTNING: LOCK THEM NOW', 'good'] : [`DARK STORM: LOCKS REACH ${Math.round(lockReach(world, null))} M`, 'wait'];
}

// ---- medals of their own ----

const FEATS = {
  night: { name: 'KEPT TO THE DARK', test: (w) => w.sky.litSeconds < 8 },
  storm: { name: 'STRUCK WITH THE LIGHTNING', test: (w) => w.sky.flashHits > 0 },
  fog: { name: 'BLIND LANDING', test: (w) => w.landing !== null },
};
const CALM_STORM = { name: 'STEADY IN THE GUSTS', test: (w) => w.tally.scrapes === 0 && w.condition.hull >= 95 };

/** The medals of one mission under one sky: its own three at dusk, two new ones under each other sky. */
export function medalsUnder(mission, skyId) {
  if (skyId === 'clear') return mission.medals;
  const feat = skyId === 'storm' && mission.unarmed ? CALM_STORM : FEATS[skyId];
  return [{ name: `${SKIES[skyId].short} WIN`, test: () => true }, feat];
}
