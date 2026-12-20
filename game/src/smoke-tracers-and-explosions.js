// Everything brief: cannon tracers, dart smoke, wingtip contrails, damage smoke, flares, cartoon
// explosions, searchlights. Particles live here; the sortie only says what happened and where.
import { add, along, cross, distance, dot, normalize, scale, smooth, sub } from './vector-math.js';
import { rightOf } from './throttle-and-turn-discipline.js';
import { fromLocal } from './vector-math.js';
import { PARTS } from './damage-by-part-and-how-it-flies.js';

const KIND = { glow: 0, puff: 1, streak: 2, net: 3, burst: 4, ribbon: 5, beam: 6, flame: 7, shard: 8, hole: 9 };
const MOST = 900;
/** No puff, flame or flash ever covers more than this share of the distance to it: the screen stays a picture. */
const WIDEST = 0.2;
const BEAM = 380;
const DROPS = 230;
/** The streak each flying pirate drags behind it, in its own colour. */
const ENGINE_TRAILS = {
  drone: { back: 5, width: 0.8, life: 1.3, colour: [0.82, 1, 0.3, 0.75] },
  glider: { back: 15, width: 0.9, life: 1.5, colour: [1, 0.5, 0.2, 0.75] },
  shrike: { back: 17, width: 1.1, life: 1.9, colour: [1, 0.25, 0.5, 0.85] },
};
/** Running lights: [right, up, back] in model metres, colour, size, and whether it blinks. */
const RUNNING_LIGHTS = {
  drone: [[[0, 0, -2.2], [0.8, 1, 0.3], 3.4], [[0, 0, 2.4], [1, 0.45, 0.15], 3.2]],
  glider: [[[7.2, 0.8, 0.6], [1, 0.3, 0.2], 2.4], [[-7.2, 0.8, 0.6], [1, 0.3, 0.2], 2.4], [[0, 0.6, 8.6], [1, 0.6, 0.25], 3.6], [[0, 4.4, 0], [1, 0.95, 0.85], 3, true]],
  tug: [[[0, -1.8, 6.4], [1, 0.45, 0.15], 4], [[0, 3.8, 0], [1, 0.9, 0.7], 3, true]],
  shrike: [[[8.2, 0.2, -3.6], [1, 0.25, 0.55], 2], [[-8.2, 0.2, -3.6], [1, 0.25, 0.55], 2], [[0, 0, 9.6], [1, 0.4, 0.65], 3.6]],
  flak: [[[0, 3.6, -9], [1, 0.4, 0.2], 4, true]],
  dish: [[[0, 0, -5], [1, 0.3, 0.6], 6, true]],
  blimp: [[[0, -17, -13], [1, 0.85, 0.5], 6], [[0, 17, 38], [0.3, 1, 0.9], 5, true]],
  airship: [[[0, 4, -118], [0.8, 1, 0.3], 12], [[0, 52, 118], [1, 0.25, 0.25], 14, true], [[46, 0, 118], [1, 0.25, 0.25], 10, true], [[-46, 0, 118], [1, 0.25, 0.25], 10, true]],
  engine: [[[0, 0, 10], [1, 0.45, 0.12], 9]],
  gun: [[[0, 1, -6], [1, 0.3, 0.2], 5, true]],
  vault: [],
};

export function createEffects() {
  let bits = [];
  const trails = new Map();
  let shake = 0;
  let hurt = 0;

  function puff(pos, velocity, size, grow, life, colour, kind = KIND.puff, alpha = 1) {
    if (bits.length > MOST) bits.shift();
    const own = kind === KIND.puff ? [colour[0] + Math.random() * 0.012, colour[1], colour[2]] : colour;
    bits.push({ pos: [...pos], velocity, size, grow, life, full: life, colour: own, kind, alpha });
  }
  const spread = (s) => [(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s];

  /** One billow of inked fire: it boils outward, climbs, and turns to smoke as it ages. */
  function flame(pos, velocity, size, life, rise = 4) {
    puff(pos, velocity, size, size * 0.55, life, [Math.random(), 0, 0], KIND.flame);
    bits[bits.length - 1].rise = rise;
  }
  /** Smoke that goes on climbing and widening long after the fire. */
  function smoke(pos, size, life, rise, colour = [0.15, 0.11, 0.18]) {
    puff(pos, spread(3), size, size * 0.5, life, colour, KIND.puff, 0.94);
    bits[bits.length - 1].rise = rise;
  }
  /** Things that fly out and fall: sparks drawn as short streaks, glass as glints. */
  function fling(pos, velocity, size, life, colour, kind = KIND.streak) {
    puff(pos, velocity, size, 0, life, colour, kind);
    bits[bits.length - 1].drop = 30;
  }
  const sparks = (pos, n, fast, along1 = [0, 0, 0]) => {
    for (let i = 0; i < n; i += 1) fling(pos, add(along1, add(spread(fast), [0, fast * 0.35, 0])), 0.22, 0.4 + Math.random() * 0.7, [1, 0.72 + Math.random() * 0.2, 0.3]);
  };

  function explode(pos, size) {
    puff(pos, [0, 0, 0], size * 0.8, size * 2, 0.1, [1, 0.8, 0.4], KIND.burst);
    puff(pos, [0, 0, 0], size * 1.7, size, 0.4, [1, 0.42, 0.12], KIND.glow, 0.6);
    const n = Math.min(13, 5 + size * 0.28);
    for (let i = 0; i < n; i += 1) {
      const v = spread(size * 2.6);
      flame(add(pos, scale(v, 0.12)), v, size * (0.26 + Math.random() * 0.3), 0.6 + Math.random() * 0.6);
    }
    sparks(pos, 10, size * 4);
  }

  /** The end of the Kestrel: a boiling fireball, a ring of dust along the ground, and what it hit coming apart. */
  function breakUp(e) {
    const { pos, where, wall, floor, fwd } = e;
    shake = 2.8;
    const out = wall ?? [0, 0, 0];
    if (where === 'water') {
      // The harbour stands up: a tall column, then a crown of foam that spreads.
      for (let i = 0; i < 90; i += 1) {
        const up = 10 + Math.random() * 46;
        const wide = 20 - up * 0.28;
        fling(add([pos[0], 1, pos[2]], spread(5)), [(Math.random() - 0.5) * wide, up, (Math.random() - 0.5) * wide], 0.6 + Math.random() * 1.7, 0.9 + up * 0.05, i % 3 ? [0.52, 0.78, 0.9] : [0.94, 0.98, 1], KIND.puff);
      }
      for (let i = 0; i < 44; i += 1) {
        const a = (i / 44) * Math.PI * 2;
        const fast = 36 + Math.random() * 18;
        puff([pos[0] + Math.cos(a) * 5, 1.2, pos[2] + Math.sin(a) * 5], [Math.cos(a) * fast, 2, Math.sin(a) * fast], 0.9, 1.2, 1.6, [0.86, 0.94, 0.98], KIND.puff, 0.9);
      }
      for (let i = 0; i < 5; i += 1) flame(add(pos, [0, 5, 0]), add(spread(22), [0, 14, 0]), 4, 0.9);
      return;
    }
    puff(pos, [0, 0, 0], 11, 60, 0.12, [1, 0.78, 0.4], KIND.burst);
    puff(pos, [0, 6, 0], 34, 8, 0.8, [1, 0.34, 0.06], KIND.glow, 0.32);
    for (let i = 0; i < 22; i += 1) {
      const v = add(spread(54), add(scale(out, 16), [0, 12, 0]));
      flame(add(pos, scale(v, 0.1)), v, 3.4 + Math.random() * 4.4, 1 + Math.random() * 1.3, 7);
    }
    for (let i = 0; i < 9; i += 1) smoke(add(pos, add(spread(9), add(scale(out, 5), [0, 7, 0]))), 3.4 + Math.random() * 2, 3 + Math.random() * 1.6, 13 + Math.random() * 7);
    sparks(add(pos, scale(out, 2)), 60, 62, scale(out, 22));
    if (wall) {
      const side = cross([0, 1, 0], wall);
      for (let i = 0; i < 110; i += 1) {
        const at = add(pos, add(scale(side, (Math.random() - 0.5) * 20), [0, (Math.random() - 0.5) * 20, 0]));
        fling(at, add(scale(wall, 8 + Math.random() * 34), add(spread(16), [0, 8, 0])), 0.35 + Math.random() * 0.75, 1.6 + Math.random() * 1.8, i % 4 ? [0.62, 0.93, 1] : [1, 0.84, 0.52], KIND.shard);
      }
      return;
    }
    if (where === 'air' || where === 'pirate') return;
    for (let i = 0; i < 64; i += 1) {
      const a = (i / 64) * Math.PI * 2;
      const fast = 38 + Math.random() * 26;
      puff([pos[0] + Math.cos(a) * 6, floor + 1.6, pos[2] + Math.sin(a) * 6], [Math.cos(a) * fast, 2, Math.sin(a) * fast], 0.8 + Math.random() * 0.9, 1.8, 1.5 + Math.random() * 0.6, [0.62, 0.50, 0.52], KIND.puff, 0.85);
    }
    sparks([pos[0], floor + 1, pos[2]], 40, 34, scale(fwd, 46));
  }

  /** Ribbon points behind wingtips, missiles and darts, faded by age. */
  function layTrail(key, pos, width, colour, life, additive) {
    let t = trails.get(key);
    if (!t) trails.set(key, (t = { points: [], width, colour, life, additive, live: true }));
    t.live = true;
    t.colour = colour;
    const last = t.points[t.points.length - 1];
    if (!last || distance(last.pos, pos) > 5) t.points.push({ pos: [...pos], age: 0 });
  }

  /** A hit on Shrike flashes off her wing, never over her: she is the one thing the player must not lose. */
  function clearOfTheRival(pos, world) {
    const her = world.enemies.find((e) => e.type === 'shrike' && e.hp > 0 && distance(e.pos, pos) < 26);
    return her ? fromLocal(her.pos, her.fwd, her.up, [her.id % 2 ? 13 : -13, 2, 17]) : pos;
  }

  /** Answer the sortie's events with something to see. */
  function react(events, world) {
    for (const e of events) {
      if (e.type === 'cannon') puff(e.pos, scale(world.jet.velocity, 1), 2.2, 0, 0.05, [1, 0.85, 0.4], KIND.burst);
      else if (e.type === 'enemyShot') puff(e.pos, [0, 0, 0], 2, 0, 0.08, [1, 0.35, 0.3], KIND.burst);
      else if (e.type === 'enemyHit') {
        const big = e.weapon === 'dart';
        puff(big ? clearOfTheRival(e.pos, world) : e.pos, [0, 0, 0], big ? 6 : 1.8, big ? 8 : 3, 0.1, [1, 0.8, 0.3], KIND.burst);
        sparks(e.pos, big ? 16 : 5, 52);
      } else if (e.type === 'ricochet' || e.type === 'coverHit') for (let i = 0; i < 3; i += 1) puff(e.pos, spread(46), 0.7, 0, 0.3, [1, 0.8, 0.5], KIND.glow);
      else if (e.type === 'blast') explode(clearOfTheRival(e.pos, world), e.size);
      else if (e.type === 'kill') explode(e.pos, e.enemy.part || e.enemy.type === 'blimp' ? 34 : 22);
      else if (e.type === 'bossDown') for (let i = 0; i < 9; i += 1) explode(add(e.pos, [(i - 4) * 24, (i % 3) * 14 - 14, (i % 2) * 20 - 10]), 46);
      else if (e.type === 'wardLost') explode(e.pos, 40);
      else if (e.type === 'crash') {
        shake = 1.6;
        if (e.cause === 'shot') explode(e.pos, 12);
      } else if (e.type === 'breakUp') breakUp(e);
      else if (e.type === 'bodyDown') {
        explode(e.pos, 20);
        shake = Math.max(shake, 1.6);
      } else if (e.type === 'pieceHit') {
        if (Math.random() < Math.min(0.7, e.speed * 0.025)) sparks(e.pos, 2, 16);
      } else if (e.type === 'splash') {
        for (let i = 0; i < 4 + e.size * 12; i += 1) fling(add(e.pos, spread(2)), add(spread(12), [0, 9 + Math.random() * 20 * e.size, 0]), 0.8 + e.size * 1.5, 1.1, [0.8, 0.93, 0.98], KIND.puff);
      } else if (e.type === 'eject') for (let i = 0; i < 6; i += 1) puff(add(e.pos, spread(3)), [0, 30, 0], 1.4, 3, 0.8, [0.93, 0.92, 0.96]);
      else if (e.type === 'fuelOut') for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) puff(fromLocal(world.jet.pos, world.jet.fwd, world.jet.up, [s * 1.4, 0, 11 + i]), scale(world.jet.velocity, 0.7), 1.2, 4, 1.1, [0.6, 0.56, 0.64]);
      else if (e.type === 'jetHit') {
        shake = Math.max(shake, Math.min(1.4, e.amount * 0.07));
        hurt = Math.min(1, hurt + e.amount * 0.05);
        puff(e.pos, scale(world.jet.velocity, 0.9), 4, 6, 0.15, [1, 0.5, 0.3], KIND.burst);
      } else if (e.type === 'scrape') for (let i = 0; i < 18; i += 1) puff(e.pos, add(scale(world.jet.velocity, 0.5), spread(50)), 1, 0, 0.6, [1, 0.75, 0.3], KIND.glow);
      else if (e.type === 'landed') for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) puff(fromLocal(world.jet.pos, world.jet.fwd, world.jet.up, [s * 2.2, -2, 3]), spread(10), 1.4, 3, 0.8, [0.8, 0.76, 0.84]);
      else if (e.type === 'netted' || e.type === 'caught' || e.type === 'tagged') puff(e.pos, [0, 0, 0], 16, 10, 0.5, [0.4, 1, 0.9], KIND.net);
      else if (e.type === 'ring') puff(e.pos, [0, 0, 0], 34, 60, 0.4, [0.3, 1, 0.9], KIND.glow, 0.7);
      else if (e.type === 'cable') explode(e.pos, 7);
    }
  }

  /** Fire along the broken jet, a trail behind every burning piece, and one thick column of dark smoke. */
  function burn(world, dt) {
    const { wreck } = world;
    if (!wreck) return;
    const often = (perSecond) => Math.random() < perSecond * dt;
    if (wreck.whole) {
      // Going down: one engine alight, and a rope of black smoke drawing the spiral.
      const back = fromLocal(wreck.whole.pos, wreck.whole.fwd, wreck.whole.up, [1.6, 0, 8]);
      if (often(44)) smoke(back, 2.1, 2.6, 2);
      if (often(34)) flame(back, scale(wreck.whole.fwd, 24), 1.8, 0.45, 1);
      return;
    }
    for (const p of wreck.pieces) {
      if (!p.burns || p.pos[1] < 0.6) continue;
      if (!p.still) {
        if (often(22)) smoke(p.pos, 1.3, 1.7, 5);
        if (often(26)) flame(p.pos, scale(p.velocity, 0.4), 1.3, 0.5, 4);
      } else if (p.model !== 'partBody' && often(5)) flame(add(p.pos, [0, 1, 0]), [0, 0, 0], 1.2, 0.8, 5);
    }
    const body = wreck.pieces[0];
    if (!body) return;
    if (body.pos[1] < 0.6) {
      if (often(9)) puff([body.pos[0] + spread(8)[0], 0.8, body.pos[2] + spread(8)[0]], [0, 1, 0], 0.7, 1.6, 1.1, [0.86, 0.95, 0.98]);
      return;
    }
    // Fire along the spine, low enough that the broken hull is still seen over it.
    const spot = fromLocal(body.pos, body.fwd, body.up, [spread(3)[0], 0.6, -1 + Math.random() * 9]);
    if (often(13)) flame(spot, [1, 2, 0.5], 1.3 + Math.random() * 1.2, 0.9 + Math.random() * 0.4, 7);
    if (often(7)) smoke(add(fromLocal(body.pos, body.fwd, body.up, [0, 1, 6]), [0, 4, 0]), 2.3 + Math.random(), 4.6, 11 + Math.random() * 3);
  }

  function trailJet(world) {
    const jet = world.jet;
    const hull = world.condition.hull;
    if (world.phase === 'crashing' || world.phase === 'over') return;
    if (jet.turnRate > 0.5 || jet.burner) {
      for (const s of [-1, 1]) layTrail(`tip${s}`, fromLocal(jet.pos, jet.fwd, jet.up, [s * 9, 0.1, 5]), 0.34, [1, 0.95, 0.96, 0.5], 1.5, false);
    }
    if (hull < 65 && Math.random() < (70 - hull) / 70) {
      const dark = hull < 35 ? [0.16, 0.13, 0.2] : [0.5, 0.46, 0.56];
      puff(fromLocal(jet.pos, jet.fwd, jet.up, [-2.5, 0.3, 8]), add(scale(jet.velocity, 0.25), spread(6)), 1.3, 4.2, 0.9, dark, KIND.puff, 0.85);
    }
    for (const [id, part] of Object.entries(world.condition.parts)) if (part.hurt) showHurtPart(world, id, part);
  }

  /** Each broken part gives itself away: fire and black smoke from an engine, mist from the tank, sparks from the rest. */
  function showHurtPart({ jet, condition }, id, part) {
    const [right, high, back] = PARTS[id].at;
    const at = fromLocal(jet.pos, jet.fwd, jet.up, [right, high + 0.5, back + 2]);
    if (part.fire > 0) {
      if (Math.random() < 0.75) flame(at, add(scale(jet.velocity, 0.72), spread(3)), 1, 0.34, 1);
      if (Math.random() < 0.6) puff(at, add(scale(jet.velocity, 0.45), spread(4)), 0.9, 3.6, 1.1, [0.13, 0.1, 0.16], KIND.puff, 0.9);
    } else if (id === 'tank') {
      if (condition.leak > 0 && Math.random() < 0.7) puff(at, add(scale(jet.velocity, 0.5), spread(3)), 0.5, 2.4, 0.8, [0.78, 0.92, 0.95], KIND.puff, 0.55);
    } else if (id.startsWith('wing')) {
      // It keeps most of the jet's own speed, so the trail hangs behind the wing where the pilot sees it.
      if (Math.random() < 0.7) puff(at, add(scale(jet.velocity, 0.82), spread(2)), 0.6, 2.5, 0.75, [0.2, 0.17, 0.25], KIND.puff, 0.85);
      if (Math.random() < 0.4) fling(at, add(scale(jet.velocity, 0.88), spread(14)), 0.24, 0.45, [1, 0.72, 0.25]);
    } else if (Math.random() < 0.08) fling(at, add(scale(jet.velocity, 0.9), spread(14)), 0.18, 0.35, [1, 0.85, 0.45]);
  }

  function step(world, dt) {
    shake = Math.max(0, shake - dt * 2.2);
    hurt = Math.max(0, hurt - dt * 1.6);
    for (const b of bits) {
      b.life -= dt;
      b.pos = along(b.pos, b.velocity, dt);
      if (b.drop) b.velocity = [b.velocity[0], b.velocity[1] - b.drop * dt, b.velocity[2]];
      else b.velocity = scale(b.velocity, 1 - Math.min(1, dt * 2.4));
      if (b.rise) b.pos[1] += b.rise * dt;
      b.size += b.grow * dt;
    }
    burn(world, dt);
    bits = bits.filter((b) => b.life > 0);
    for (const t of trails.values()) t.live = false;
    trailJet(world);
    for (const m of world.missiles) {
      m.trail ??= `m${Math.random()}`;
      layTrail(m.trail, along(m.pos, m.fwd, -2), m.friendly ? 1.0 : 1.2, m.friendly ? [1, 0.93, 0.85, 0.85] : [1, 0.45, 0.5, 0.85], 2.2, false);
    }
    for (const e of world.enemies) {
      const trail = ENGINE_TRAILS[e.type];
      if (trail && e.hp > 0 && !e.mount) layTrail(`s${e.id}`, along(e.pos, (e.pose ?? e).fwd, -trail.back), trail.width, trail.colour, trail.life, false);
      // Shrike's smoke streams up and thin, so it marks her without hiding her.
      if (e.hp < e.maxHp * 0.45 && e.hp > 0 && Math.random() < 0.3) {
        if (e.type === 'shrike') puff(along(e.pos, e.fwd, -8), [spread(4)[0], 16, 0], 0.9, 2.2, 0.7, [0.4, 0.34, 0.44], KIND.puff, 0.7);
        else puff(e.pos, spread(6), 2, 5, 1, [0.2, 0.16, 0.24], KIND.puff, 0.85);
      }
      if (e.draining && e.prey && Math.random() < 0.5) puff(e.prey.pos, scale(sub(e.pos, e.prey.pos), 1.6), 1.4, 0, 0.6, [0.8, 1, 0.3], KIND.glow);
    }
    for (const f of world.flares) if (Math.random() < 0.8) puff(f.pos, spread(4), 1.1, 2.4, 0.7, [0.86, 0.8, 0.84], KIND.puff, 0.8);
    for (const w of world.wards) if (w.kind === 'depot' && w.hp <= 0 && Math.random() < 0.5) puff(add(w.pos, spread(26)), [3, 22, 0], 5, 7, 1.8, Math.random() < 0.4 ? [1, 0.5, 0.15] : [0.2, 0.15, 0.22]);
    for (const [key, t] of trails) {
      for (const p of t.points) p.age += dt;
      t.points = t.points.filter((p) => p.age < t.life);
      if (t.points.length === 0 && !t.live) trails.delete(key);
    }
  }

  // ---- turning it all into triangles ----

  function corner(out, p, u, v, c, a, kind) {
    out.push(p[0], p[1], p[2], u, v, c[0], c[1], c[2], a, kind);
  }
  function card(out, a, b, c, d, colour, alpha, kind) {
    const at = [[a, -1, -1], [b, 1, -1], [c, 1, 1], [a, -1, -1], [c, 1, 1], [d, -1, 1]];
    for (const [p, u, v] of at) corner(out, p, u, v, colour, alpha, kind);
  }
  function billboard(out, view, pos, size, colour, alpha, kind) {
    const r = scale(view.right, size);
    const u = scale(view.top, size);
    card(out, sub(sub(pos, r), u), sub(add(pos, r), u), add(add(pos, r), u), add(sub(pos, r), u), colour, alpha, kind);
  }
  /** A flat streak from a to b that always shows its width to the camera. */
  function streak(out, view, a, b, wide0, wide1, colour, alpha, kind) {
    const side = normalize(cross(sub(b, a), sub(a, view.pos)));
    card(out, along(a, side, -wide0), along(b, side, -wide1), along(b, side, wide1), along(a, side, wide0), colour, alpha, kind);
  }

  /** Rain in a box ahead of the lens. Each drop keeps its place by its number, so nothing has to be stored. */
  function rain(out, view, wind, time) {
    const fall = normalize(sub([6, -80, 4], scale(wind, 0.55)));
    for (let i = 0; i < DROPS; i += 1) {
      const [a, b, c] = [(i * 0.618) % 1, (i * 0.7549 + 0.3) % 1, (i * 0.5698) % 1];
      const deep = 14 + c * 70;
      const x = (a - 0.5) * deep * 1.9;
      const y = (0.5 - ((b + time * (1.5 + c * 0.7)) % 1)) * deep * 1.3;
      const p = add(along(along(view.pos, view.fwd, deep), view.right, x), scale(view.top, y));
      // One drop in five is a heavy one, long enough to be seen in a small picture.
      const heavy = i % 5 === 0 ? 2.1 : 1;
      streak(out, view, p, along(p, fall, (2.4 + deep * 0.06) * heavy), 0.03, (0.05 + deep * 0.0016) * heavy, [0.66, 0.82, 1], 0.6, KIND.streak);
    }
  }

  /** The lightning itself: a white core in a violet glow, gone before the light it cast has faded. */
  function drawBolt(out, view, { bolt, flash }) {
    const bright = smooth(0.12, 0.4, flash);
    if (!bolt || bright <= 0) return;
    bolt.forEach((strand, fork) => {
      for (let i = 0; i + 1 < strand.length; i += 1) {
        const thin = fork ? 0.55 : 1;
        streak(out, view, strand[i], strand[i + 1], 13 * thin, 13 * thin, [0.16, 0.36, 1], 0.3 * bright, KIND.beam);
        streak(out, view, strand[i], strand[i + 1], 2.5 * thin, 2.3 * thin, [0.86, 0.94, 1], bright, KIND.ribbon);
      }
      // The cloud it falls from is lit from inside.
      if (!fork) for (const [k, size] of [[4, 190], [15, 50]]) billboard(out, view, strand[k], size, [0.12, 0.26, 0.7], 0.26 * bright, KIND.glow);
    });
  }

  /** How much of a searchlight to show: none near the lens, across the jet, or behind the instruments. */
  function beamShare(view, lamp, d, jetPos) {
    let share = 1;
    const toJet = normalize(sub(jetPos, view.pos));
    for (let k = 0; k <= 8; k += 1) {
      const to = sub(along(lamp, d, (BEAM * k) / 8), view.pos);
      const far = Math.hypot(...to);
      share = Math.min(share, smooth(420, 800, far));
      const ahead = dot(to, view.fwd);
      if (ahead < 0) continue;
      share = Math.min(share, smooth(0.24, 0.36, Math.acos(Math.min(1, dot(to, toJet) / far))));
      const x = Math.abs(dot(to, view.right) / ahead);
      const y = dot(to, view.top) / ahead;
      const behindPanel = y < -0.3 || (y > 0.26 && x > 0.3);
      if (behindPanel && x < 1.1 && y < 0.7) share = 0;
    }
    return share;
  }

  /** Lights on every pirate, held to a least size on the glass so a far one is still a lit machine. */
  function lightPirates(glow, world, view, time) {
    for (const e of world.enemies) {
      if (e.hp <= 0) continue;
      const hold = Math.max(1, distance(e.pos, view.pos) / 420);
      for (const [at, colour, size, blinks] of RUNNING_LIGHTS[e.part ?? e.type] ?? []) {
        if (blinks && (time * 1.6 + e.id * 0.31) % 1 > 0.45) continue;
        const { fwd, up } = e.pose ?? e;
        billboard(glow, view, fromLocal(e.pos, fwd, up, scale(at, e.size)), size * hold, colour, 0.8, KIND.glow);
      }
      if (e.type !== 'airship' || e.part) continue;
      // The Tollkeeper rakes the streets below with three lamps.
      for (const k of [-1, 0, 1]) {
        const lamp = fromLocal(e.pos, e.fwd, e.up, [0, -60, k * 70]);
        streak(glow, view, lamp, along(lamp, normalize([Math.sin(time * 0.5 + k * 2) * 0.5, -1, Math.cos(time * 0.4 + k) * 0.5]), 210), 3, 34, [1, 0.8, 0.5], 0.34, KIND.beam);
      }
    }
  }

  /**
   * The jet's last seconds as a line through the air, over the finished crash: pale while it could still
   * have been saved, red once it could not. It keeps its width on the glass however far off it is.
   */
  function drawLastFlight(out, view, crash) {
    const { path, escape } = crash;
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [a, b] = [path[i], path[i + 1]];
      const far = distance(a, view.pos);
      if (far < 12) continue;
      const wide = far * 0.0052;
      const late = !escape || i >= escape.moment;
      streak(out, view, a, b, wide, distance(b, view.pos) * 0.0052, late ? [1, 0.16, 0.2] : [0.5, 1, 0.95], Math.min(1, (i + 1) / 12), KIND.ribbon);
    }
  }

  /** What a crash leaves on the city: the hole in a tower, or the black furrow down a street. */
  function drawScars(out, wreck) {
    if (wreck.hole) {
      const { pos, side, left, right, low, high, reach } = wreck.hole;
      const at = (u, v) => add(along(pos, side, u), [0, v, 0]);
      const c = [0, 0, 0];
      for (const [u, v] of [[left, low], [right, low], [right, high], [left, low], [right, high], [left, high]]) corner(out, at(u, v), u / reach, v / reach, c, 1, KIND.hole);
    }
    const marks = wreck.skid ?? [];
    for (let i = 0; i + 1 < marks.length; i += 1) {
      const [a, b] = [marks[i], marks[i + 1]];
      const aside = normalize(cross(sub(b, a), [0, 1, 0]));
      card(out, along(a, aside, -2.4), along(b, aside, -2.4), along(b, aside, 2.4), along(a, aside, 2.4), [0.03, 0.02, 0.05], 0.8, KIND.ribbon);
    }
  }

  /** Where fire must thin out softly: the floor under a wreck, and the wall it struck. */
  function softEdges(wreck) {
    const body = wreck?.pieces[0];
    if (!body) return null;
    const { wall, hole } = wreck;
    return { floor: [body.pos[0], wreck.wall ? -50 : wreck.floor, body.pos[2], 170], wall: wall ? [...wall, hole ? dot(wall, hole.pos) : -1e5] : null };
  }

  function collect(world, view, time, night) {
    const smoke = [];
    const glow = [];
    view.right = normalize(cross(view.fwd, view.up));
    view.top = cross(view.right, view.fwd);
    for (const t of trails.values()) {
      for (let i = 0; i + 1 < t.points.length; i += 1) {
        const [a, b] = [t.points[i], t.points[i + 1]];
        // A ribbon the camera is about to fly through would white out the jet: let it thin first.
        const fade = (1 - b.age / t.life) * smooth(26, 70, Math.min(distance(a.pos, view.pos), distance(b.pos, view.pos)));
        if (fade <= 0) continue;
        streak(smoke, view, a.pos, b.pos, t.width * (1 + a.age * 1.6), t.width * (1 + b.age * 1.6), t.colour, t.colour[3] * fade, KIND.ribbon);
      }
    }
    const far = (b) => -((b.pos[0] - view.pos[0]) ** 2 + (b.pos[1] - view.pos[1]) ** 2 + (b.pos[2] - view.pos[2]) ** 2);
    // Nothing between the lens and the broken jet: smoke on the near side of it thins away.
    const wreckAway = world.wreck ? distance(world.crash.pos, view.pos) : 0;
    for (const b of [...bits].sort((p, q) => far(p) - far(q))) {
      if (far(b) > -900 && b.size > 3 && !wreckAway) continue;
      const near = wreckAway ? (b.drop ? 1 : smooth(0.5, 0.78, Math.sqrt(-far(b)) / wreckAway)) : smooth(16, 60, Math.sqrt(-far(b)));
      if (near <= 0.01) continue;
      if (b.kind === KIND.streak) {
        streak(glow, view, along(b.pos, b.velocity, -0.045), b.pos, b.size * 0.5, b.size, b.colour, Math.min(1, (b.life / b.full) * 2), KIND.streak);
        continue;
      }
      const bright = b.kind === KIND.glow || b.kind === KIND.burst || b.kind === KIND.net;
      const size = Math.min(b.size, Math.sqrt(-far(b)) * (b.kind === KIND.glow ? WIDEST * 1.8 : WIDEST));
      const colour = b.kind === KIND.flame ? [b.colour[0], 1 - b.life / b.full, 0] : b.colour;
      billboard(bright ? glow : smoke, view, b.pos, size, colour, near * b.alpha * Math.min(1, (b.life / b.full) * (b.kind === KIND.flame ? 5 : 2.2)), b.kind);
    }
    if (world.wreck) drawScars(smoke, world.wreck);
    if (world.phase === 'over' && world.crash) drawLastFlight(smoke, view, world.crash);
    lightPirates(glow, world, view, time);
    for (const s of world.shots) {
      const tail = along(s.pos, normalize(s.velocity), s.friendly ? -17 : -13);
      streak(glow, view, tail, s.pos, 0.5, 0.5, s.friendly ? [1, 0.82, 0.35] : [1, 0.28, 0.34], 1, KIND.streak);
    }
    for (const n of world.nets) billboard(glow, view, n.pos, 3 + Math.min(1, n.age * 2) * 11, [0.4, 1, 0.9], 0.95, KIND.net);
    for (const f of world.flares) billboard(glow, view, f.pos, 6, [1, 0.85, 0.6], 1, KIND.glow);
    for (const m of world.missiles) billboard(glow, view, along(m.pos, m.fwd, -2.4), 3.2, m.friendly ? [1, 0.7, 0.3] : [1, 0.3, 0.4], 1, KIND.glow);
    for (const c of world.cables) if (!c.snapped) streak(smoke, view, c.tug.pos, add(world.tram.pos, [0, 4, 0]), 0.45, 0.45, [0.06, 0.04, 0.1], 1, KIND.ribbon);
    const jet = world.jet;
    const hunting = world.sky.id === 'night';
    world.sky.lamps.forEach((lamp, i) => {
      const swing = time * 0.22 + i * 1.9;
      const d = hunting ? lamp.dir : normalize([Math.cos(swing) * 0.4, 1, Math.sin(swing * 0.8) * 0.4]);
      // A lamp that has found the jet is shown whatever is in front of it: that is the warning.
      const seen = lamp.on ? 1 : beamShare(view, lamp.pos, d, jet.pos);
      const long = lamp.on ? distance(lamp.pos, jet.pos) * 1.25 : hunting ? BEAM * 1.4 : BEAM;
      if (seen > 0.01) streak(glow, view, lamp.pos, along(lamp.pos, d, long), 2, long * 0.075, [0.62, 0.72, 1], (0.10 + night * 0.16 + (hunting ? 0.16 : 0)) * seen, KIND.beam);
    });
    if (world.sky.id === 'storm') {
      rain(glow, view, jet.velocity, time);
      drawBolt(glow, view, world.sky);
    }
    if (world.phase !== 'crashing' && world.phase !== 'over') {
      const power = world.condition.fuelOut ? 0 : 0.35 + jet.throttle * 0.4 + (jet.burner ? 0.5 : 0);
      const r = rightOf(jet);
      for (const s of [-1, 1]) billboard(glow, view, add(along(jet.pos, r, s * 1.36), scale(jet.fwd, -10.4)), 1.6 + power * 2.2, [0.1, 0.8, 0.72], power * 0.28, KIND.glow);
      billboard(glow, view, along(jet.pos, r, -9).map((v, i) => v - jet.fwd[i] * 3.7), 1.5, [1, 0.15, 0.15], 0.85, KIND.glow);
      billboard(glow, view, along(jet.pos, r, 9).map((v, i) => v - jet.fwd[i] * 3.7), 1.5, [0.15, 1, 0.4], 0.85, KIND.glow);
    }
    return { smoke, glow, crash: softEdges(world.wreck) };
  }

  function clear() {
    bits = [];
    trails.clear();
    shake = 0;
    hurt = 0;
  }

  return { react, step, collect, clear, shake: () => shake, hurt: () => hurt };
}
