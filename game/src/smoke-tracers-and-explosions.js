// Everything brief: cannon tracers, dart smoke, wingtip contrails, damage smoke, flares, cartoon
// explosions, searchlights. Particles live here; the sortie only says what happened and where.
import { add, along, cross, distance, dot, normalize, scale, smooth, sub } from './vector-math.js';
import { rightOf } from './throttle-and-turn-discipline.js';
import { fromLocal } from './vector-math.js';

const KIND = { glow: 0, puff: 1, streak: 2, net: 3, burst: 4, ribbon: 5, beam: 6 };
const MOST = 900;
const BEAM = 380;
const SEARCHLIGHTS = [[-640, 150, -1020], [260, 120, -180], [-900, 90, 60], [880, 60, -1840], [-400, 40, 1500], [600, 40, 1400]];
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
    bits.push({ pos: [...pos], velocity, size, grow, life, full: life, colour, kind, alpha });
  }
  const spread = (s) => [(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s];

  function explode(pos, size) {
    puff(pos, [0, 0, 0], size * 1.5, size * 2, 0.16, [1, 0.95, 0.7], KIND.burst);
    puff(pos, [0, 0, 0], size * 2.6, size * 2, 0.35, [1, 0.5, 0.15], KIND.glow, 0.9);
    const n = Math.min(16, 5 + size * 0.4);
    for (let i = 0; i < n; i += 1) {
      const v = spread(size * 2.6);
      const hot = [[1, 0.82, 0.3], [1, 0.5, 0.14], [0.92, 0.25, 0.16]][i % 3];
      puff(add(pos, scale(v, 0.12)), v, size * (0.3 + Math.random() * 0.4), size * 0.5, 0.35 + Math.random() * 0.4, hot);
      if (i % 2 === 0) puff(add(pos, scale(v, 0.1)), add(scale(v, 0.6), [0, size * 0.5, 0]), size * 0.24, size * 0.26, 0.5 + Math.random() * 0.6, [0.36, 0.26, 0.38], KIND.puff, 0.8);
    }
    for (let i = 0; i < 8; i += 1) puff(pos, spread(size * 9), 0.9, 0, 0.5, [1, 0.8, 0.4], KIND.glow);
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

  /** Answer the sortie's events with something to see. */
  function react(events, world) {
    for (const e of events) {
      if (e.type === 'cannon') puff(e.pos, scale(world.jet.velocity, 1), 2.2, 0, 0.05, [1, 0.85, 0.4], KIND.burst);
      else if (e.type === 'enemyShot') puff(e.pos, [0, 0, 0], 2, 0, 0.08, [1, 0.35, 0.3], KIND.burst);
      else if (e.type === 'enemyHit') {
        puff(e.pos, [0, 0, 0], e.weapon === 'dart' ? 9 : 2.2, e.weapon === 'dart' ? 8 : 4, 0.12, [1, 0.8, 0.3], KIND.burst);
        for (let i = 0; i < 4; i += 1) puff(e.pos, spread(60), 0.8, 0, 0.35, [1, 0.75, 0.3], KIND.glow);
      } else if (e.type === 'ricochet' || e.type === 'coverHit') for (let i = 0; i < 3; i += 1) puff(e.pos, spread(46), 0.7, 0, 0.3, [1, 0.8, 0.5], KIND.glow);
      else if (e.type === 'blast') explode(e.pos, e.size);
      else if (e.type === 'kill') explode(e.pos, e.enemy.part || e.enemy.type === 'blimp' ? 34 : 22);
      else if (e.type === 'bossDown') for (let i = 0; i < 9; i += 1) explode(add(e.pos, [(i - 4) * 24, (i % 3) * 14 - 14, (i % 2) * 20 - 10]), 46);
      else if (e.type === 'wardLost') explode(e.pos, 40);
      else if (e.type === 'crash') {
        explode(e.pos, 34);
        shake = 2.2;
      } else if (e.type === 'jetHit') {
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

  /** Fire and smoke standing over a wreck. */
  function smoulder(world) {
    if (!world.crash) return;
    const spot = add(world.crash.pos, [0, 1, 0]);
    if (Math.random() < 0.5) puff(add(spot, spread(7)), [2, 9 + Math.random() * 5, 1], 1.6, 1.4, 0.7, [[1, 0.82, 0.3], [1, 0.5, 0.14]][Math.random() < 0.5 ? 0 : 1]);
    if (Math.random() < 0.3) puff(add(spot, [0, 5, 0]), [4, 12, 2], 2.2, 3.2, 2.2, [0.28, 0.22, 0.34]);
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
  }

  function step(world, dt) {
    shake = Math.max(0, shake - dt * 2.2);
    hurt = Math.max(0, hurt - dt * 1.6);
    for (const b of bits) {
      b.life -= dt;
      b.pos = along(b.pos, b.velocity, dt);
      b.velocity = scale(b.velocity, 1 - Math.min(1, dt * 2.4));
      b.size += b.grow * dt;
    }
    bits = bits.filter((b) => b.life > 0);
    for (const t of trails.values()) t.live = false;
    trailJet(world);
    for (const m of world.missiles) {
      m.trail ??= `m${Math.random()}`;
      layTrail(m.trail, along(m.pos, m.fwd, -2), m.friendly ? 1.0 : 1.2, m.friendly ? [1, 0.93, 0.85, 0.85] : [1, 0.45, 0.5, 0.85], 2.2, false);
    }
    for (const e of world.enemies) {
      const trail = ENGINE_TRAILS[e.type];
      if (trail && e.hp > 0 && !e.mount) layTrail(`s${e.id}`, along(e.pos, e.fwd, -trail.back), trail.width, trail.colour, trail.life, false);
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
        billboard(glow, view, fromLocal(e.pos, e.fwd, e.up, scale(at, e.size)), size * hold, colour, 0.8, KIND.glow);
      }
      if (e.type !== 'airship' || e.part) continue;
      // The Tollkeeper rakes the streets below with three lamps.
      for (const k of [-1, 0, 1]) {
        const lamp = fromLocal(e.pos, e.fwd, e.up, [0, -60, k * 70]);
        streak(glow, view, lamp, along(lamp, normalize([Math.sin(time * 0.5 + k * 2) * 0.5, -1, Math.cos(time * 0.4 + k) * 0.5]), 210), 3, 34, [1, 0.8, 0.5], 0.34, KIND.beam);
      }
    }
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
    for (const b of [...bits].sort((p, q) => far(p) - far(q))) {
      if (far(b) > -900 && b.size > 3) continue;
      const bright = b.kind === KIND.glow || b.kind === KIND.burst || b.kind === KIND.net;
      billboard(bright ? glow : smoke, view, b.pos, b.size, b.colour, b.alpha * Math.min(1, (b.life / b.full) * 2.2), b.kind);
    }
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
    SEARCHLIGHTS.forEach(([x, y, z], i) => {
      const swing = time * 0.22 + i * 1.9;
      const d = normalize([Math.cos(swing) * 0.4, 1, Math.sin(swing * 0.8) * 0.4]);
      const seen = beamShare(view, [x, y, z], d, jet.pos);
      if (seen > 0.01) streak(glow, view, [x, y, z], along([x, y, z], d, BEAM), 2, 26, [0.62, 0.72, 1], (0.10 + night * 0.16) * seen, KIND.beam);
    });
    if (world.phase !== 'crashing' && world.phase !== 'over') {
      const power = world.condition.fuelOut ? 0 : 0.35 + jet.throttle * 0.4 + (jet.burner ? 0.5 : 0);
      const r = rightOf(jet);
      for (const s of [-1, 1]) billboard(glow, view, add(along(jet.pos, r, s * 1.36), scale(jet.fwd, -10.4)), 1.6 + power * 2.2, [0.1, 0.8, 0.72], power * 0.28, KIND.glow);
      billboard(glow, view, along(jet.pos, r, -9).map((v, i) => v - jet.fwd[i] * 3.7), 1.5, [1, 0.15, 0.15], 0.85, KIND.glow);
      billboard(glow, view, along(jet.pos, r, 9).map((v, i) => v - jet.fwd[i] * 3.7), 1.5, [0.15, 1, 0.4], 0.85, KIND.glow);
    }
    return { smoke, glow };
  }

  function clear() {
    bits = [];
    trails.clear();
    shake = 0;
    hurt = 0;
  }

  return { react, step, smoulder, collect, clear, explode, shake: () => shake, hurt: () => hurt };
}
