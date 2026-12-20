// Turns a sortie into things to draw: which models, where, spinning how fast, inked how heavily, and
// what the sky is doing. The rules never look in here.
import { add, along, cross, mix, normalize, rotateAbout, scale } from './vector-math.js';
import { fromLocal } from './vector-math.js';
import { STRIP } from './city-of-port-vesper.js';
import { approachRings, wantsToLand } from './one-sortie-from-launch-to-verdict.js';
import { buildDart, buildEmbers, buildFlames, buildKestrel, buildKestrelParts, buildLandingGear, DART_RAILS } from './kestrel-built-from-panels.js';
import { PIECES } from './crashes-that-break-the-jet-apart.js';
import { MODEL_MAKERS } from './pirate-machines-built-from-scrap.js';
import { buildCityMesh, buildLowCityMesh, buildStreetFurniture } from './city-mesh-with-lit-windows.js';
import { place } from './webgl-cel-renderer.js';

/** How far each sortie's evening has gone: 0 is low sun, 1 is full night. */
const HOUR = { firstlight: 0, docks: 0.3, blimp: 0.85, tram: 0.1, mercy: 0.6, deadair: 0.4, alive: 1, duel: 0, hotroof: 0.06, tollkeeper: 0.35 };
export const hourOf = (missionId) => HOUR[missionId] ?? 0.2;
/**
 * The air of a sortie: how dark, how thick, what veil hangs over it, and how far it hides the pirates.
 * The rules of each sky live in its own file; this only makes them visible.
 */
export function airOf(world) {
  const { id, flash } = world.sky;
  const hour = hourOf(world.mission.id);
  if (id === 'night') return { night: 1, haze: 1.1, veil: [0.03, 0.035, 0.11, 0.6], flash: 0, hide: 0.3 };
  if (id === 'fog') return { night: hour * 0.5, haze: 6.6, veil: [0.52, 0.45, 0.58, 0.92], flash: 0, hide: 0.9 };
  if (id === 'storm') {
    // A bolt flickers twice, then dies away.
    const bolt = flash > 0 ? flash * (0.65 + 0.35 * Math.cos(flash * 26)) : 0;
    return { night: 0.85, haze: 1.9, veil: [0.075, 0.115, 0.2, 0.94], flash: bolt, hide: 0.75 * (1 - Math.min(1, flash * 3)) };
  }
  return { night: hour, haze: 1, veil: [0, 0, 0, 0], flash: 0, hide: 0 };
}

/** South-west, over the harbour mouth: ahead of the avenue and off the shoulder of the approach. */
export const sunAt = (night) => normalize([-0.62, mix(0.135, 0.03, night), 0.78]);

const INK_NEAR = 2.6;
const INK_FAR = 1.8;
const TEAL = [0.3, 1, 0.9, 1];
const AMBER = [1, 0.62, 0.2, 1];
const GREEN = [0.4, 1, 0.55, 1];

export function buildAllModels() {
  const models = { city: buildCityMesh(), lowCity: buildLowCityMesh(), kestrel: buildKestrel(), dart: buildDart(), gear: buildLandingGear(), flames: buildFlames(), embers: buildEmbers(), ...buildKestrelParts(), ...buildStreetFurniture() };
  for (const [name, make] of Object.entries(MODEL_MAKERS)) models[name] = make();
  return models;
}

/** The Kestrel and all that hangs on it. */
export function placeKestrel(items, jet, { darts = 4, burning = true, time = 0, tint = null, ink = INK_NEAR } = {}) {
  items.push(place('kestrel', jet.pos, jet.fwd, jet.up, 1, ink, tint));
  DART_RAILS.slice(0, Math.min(4, darts)).forEach((rail) => items.push(place('dart', fromLocal(jet.pos, jet.fwd, jet.up, rail), jet.fwd, jet.up, 1, 1.6)));
  if (jet.gear > 0.02) items.push(place('gear', add(jet.pos, scale(jet.up, (1 - jet.gear) * 1.4)), jet.fwd, jet.up, 1, 1.4));
  if (burning) {
    items.push(place('embers', jet.pos, jet.fwd, jet.up));
    const long = (0.6 + jet.throttle * 2.6 + (jet.burner ? 6.5 : 0)) * (0.92 + Math.sin(time * 61) * 0.08);
    const flame = place('flames', along(jet.pos, jet.fwd, -9.75), jet.fwd, jet.up);
    for (const k of [8, 9, 10]) flame.matrix[k] *= long;
    items.push(flame);
  }
}

/** Each gang machine wears its own colour outside the black ink, so it is known at any range. */
const RIMS = { drone: [0.85, 1, 0.25, 1], glider: [1, 0.42, 0.16, 1], tug: [1, 0.72, 0.2, 1], flak: [1, 0.36, 0.2, 1], dish: [1, 0.3, 0.6, 1], shrike: [1, 0.22, 0.48, 1], blimp: [0.3, 1, 0.9, 1], engine: [1, 0.5, 0.15, 1], gun: [1, 0.3, 0.25, 1], vault: [0.8, 1, 0.25, 1] };
const PIRATE_LIFT = 0.28;
const FLOODLIT = [0.85, 0.92, 1, 0.3];
const SCORCHED =[0.05, 0.03, 0.06, 0.3];

function placePirate(items, e, time) {
  const tint = e.hitFlash > 0 ? [1, 0.95, 0.7, e.hitFlash * (e.type === 'shrike' ? 0.16 : 0.4)] : null;
  const model = e.mount ? { engine: 'engine', gun: 'gun', vault: 'vault' }[e.part] : e.type;
  const lit = { lift: PIRATE_LIFT, rim: RIMS[model] };
  const { fwd, up } = e.pose ?? e;
  items.push({ ...place(model, e.pos, fwd, up, e.size, INK_NEAR, tint), ...lit });
  if (e.type === 'glider' || e.type === 'tug') {
    const spun = rotateAbout(normalize(cross(e.up, cross(e.fwd, e.up))), e.up, time * 23 + e.id);
    items.push({ ...place('rotor', along(e.pos, e.up, 3.6 * e.size), spun, e.up, e.size, 1.4), lift: PIRATE_LIFT });
  }
}

/** The jet going down whole, then its nine scorched pieces, whatever it took with it, and the crew. */
function placeWreck(items, wreck, time) {
  if (wreck.whole) items.push(place('kestrel', wreck.whole.pos, wreck.whole.fwd, wreck.whole.up, 1, INK_NEAR, SCORCHED));
  for (const p of wreck.pieces) items.push({ ...place(p.model, p.pos, p.fwd, p.up, 1, INK_NEAR, PIECES[p.model] ? SCORCHED : null), lift: 0.12 });
  // Two parachutes: in this city the crew always walks away.
  wreck.crew.forEach((c, i) => items.push({ ...place('chute', c.pos, normalize([Math.sin(time * 0.4 + i), 0, -1]), normalize([Math.sin(time * 1.3 + i * 2) * 0.14, 1, 0]), Math.max(0.25, c.open) * 1.15, INK_NEAR), lift: 0.2 }));
}

const WARD_MODELS = { tram: 'tram', medic: 'medic' };

/** Every model in this frame of a sortie. */
export function sceneItems(world, time) {
  const items = [];
  const jet = world.jet;
  if (world.phase !== 'crashing' && !(world.phase === 'over' && world.crash)) {
    placeKestrel(items, jet, { darts: world.loadout.dart, burning: !world.condition.fuelOut, time, tint: world.sky.lit ? FLOODLIT : null });
  } else {
    placeWreck(items, world.wreck, time);
  }
  for (const e of world.enemies) if (e.hp > 0) placePirate(items, e, time);
  for (const w of world.wards) {
    if (w.hp <= 0 || !WARD_MODELS[w.kind]) continue;
    const sway = w.falling ? Math.sin(time * 3) * 0.3 : Math.sin(time * 1.1) * 0.06;
    items.push(place(WARD_MODELS[w.kind], w.pos, w.fwd, w.kind === 'tram' ? normalize([sway, 1, 0]) : w.up, 1, INK_FAR));
  }
  for (const m of world.missiles) items.push(place('dart', m.pos, m.fwd, Math.abs(m.fwd[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], m.friendly ? 1.3 : m.rocket ? 2.6 : 2, 2, m.friendly ? null : [1, 0.2, 0.3, 0.45]));
  const next = world.rings.find((r) => !r.passed);
  for (const r of world.rings) if (!r.passed) placeRing(items, r, r === next ? TEAL : [0.35, 0.3, 0.6, 1], time, r === next);
  if (wantsToLand(world) && world.phase === 'flying') {
    // A ring about to slide past the lens would only be a glare, so it bows out first.
    for (const r of approachRings(jet)) if (Math.abs(r.pos[0] - jet.pos[0]) > 45) placeRing(items, r, GREEN, time, false);
  }
  if (world.falling) placeRing(items, { pos: world.tram.pos, normal: [0, 0, 1], radius: 16 }, AMBER, time, true);
  return items;
}

function placeRing(items, ring, tint, time, live) {
  const size = ring.radius * (live ? 1 + Math.sin(time * 5) * 0.03 : 1);
  const up = rotateAbout([0, 1, 0], ring.normal, time * (live ? 0.6 : 0.15));
  items.push(place('ring', ring.pos, ring.normal, up, size, 0, tint));
}

/** The Kestrel on the title and in the hangar, posed as a thing to look at. */
export function showpiece(view, time) {
  const right = normalize(cross(view.fwd, view.up));
  const top = cross(right, view.fwd);
  const pos = add(add(along(view.pos, view.fwd, 34), scale(right, -6 + Math.sin(time * 0.5) * 0.7)), scale(top, -0.9 + Math.sin(time * 0.8) * 0.4));
  const nose = normalize(add(add(scale(view.fwd, 0.42), scale(right, 0.86)), scale(top, 0.16)));
  const side = normalize(cross(nose, add(top, add(scale(right, 0.18), scale(view.fwd, -0.62)))));
  return { pos, fwd: nose, up: cross(side, nose), throttle: 0.9, burner: false, gear: 0 };
}

export function hangarView(time) {
  const spot = [STRIP.x + 60, STRIP.y + 2.4, STRIP.z];
  const a = time * 0.16 + 0.7;
  const pos = add(spot, [Math.cos(a) * 27, 8.5, Math.sin(a) * 22]);
  const fwd = normalize(add(scale(pos, -1), add(spot, [0, 0, 0])));
  const right = normalize(cross(fwd, [0, 1, 0]));
  const look = normalize(add(fwd, scale(right, 0.28)));
  const r2 = normalize(cross(look, [0, 1, 0]));
  return { view: { pos, fwd: look, up: cross(r2, look), fov: 0.95 }, jet: { pos: spot, fwd: [-1, 0, 0], up: [0, 1, 0], throttle: 0, burner: false, gear: 1 } };
}
