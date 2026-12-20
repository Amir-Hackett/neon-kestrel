// Everything on the glass that is pinned to the world or to a decision: pitch ladder, lock ring and
// brackets, the runway and ring markers, what the next trigger pull would do, the radio, the rival.
import { add, along, clamp, cross, distance, dot, normalize, sub } from './vector-math.js';
import { STRIP } from './city-of-port-vesper.js';
import { nextMoves } from './next-moves-in-plain-words.js';
import { WEAPONS, incoming, leadPoint } from './weapons-cannon-darts-net-flares.js';
import { shrikeIntent } from './shrike-the-rival-ace.js';
import { onFinal, pathLamps } from './landings-and-crashes-that-read.js';
import { landingChoice } from './fuel-and-damage-decisions.js';
import { fogHides, skyNews } from './skies-that-change-the-fight.js';
import { approachRings, coverNow, timeLeft, wantsToLand } from './one-sortie-from-launch-to-verdict.js';
import { CAST, drawPortrait } from './crew-portraits-in-ink.js';
import { INK, LIT, TYPE, inkText } from './instruments-that-look-flown.js';
import { createLabelDesk } from './labels-that-keep-clear.js';
import { CHOICE_HIGH, drawChoice, drawHurtJet, drawMultiplier } from './hurt-jet-drawing-choice-and-multiplier.js';

/** World point to glass: null when it is behind the lens. */
export function project(viewProj, p, w) {
  const m = viewProj;
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
  const d = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  if (d < 1) return null;
  return { x: (x / d * 0.5 + 0.5) * w, y: (0.5 - y / d * 0.5) * 800, far: d };
}

export function panel(g, x, y, w, h, edge) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w - 16, y);
  g.lineTo(x + w, y + 16);
  g.lineTo(x + w, y + h);
  g.lineTo(x + 16, y + h);
  g.lineTo(x, y + h - 16);
  g.closePath();
  g.fillStyle = 'rgba(13,10,22,0.80)';
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 3;
  g.stroke();
}

/** Break a line of text to fit a width. */
export function wrapText(g, text, width, size, font = TYPE.body) {
  g.font = `${font === TYPE.body ? '800 ' : ''}${size}px ${font}`;
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (g.measureText(next).width > width && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

function drawLadder(g, viewProj, w, jet, noseOnly) {
  const flat = normalize([jet.fwd[0], 0, jet.fwd[2]]);
  const nose = project(viewProj, along(jet.pos, jet.fwd, 900), w);
  g.strokeStyle = 'rgba(77,243,224,0.85)';
  g.lineWidth = 2.5;
  if (nose) {
    g.beginPath();
    g.arc(nose.x, nose.y, 9, 0, Math.PI * 2);
    g.moveTo(nose.x - 30, nose.y);
    g.lineTo(nose.x - 9, nose.y);
    g.moveTo(nose.x + 9, nose.y);
    g.lineTo(nose.x + 30, nose.y);
    g.moveTo(nose.x, nose.y - 9);
    g.lineTo(nose.x, nose.y - 20);
    g.stroke();
  }
  const side = [-flat[2], 0, flat[0]];
  const numbers = [];
  if (noseOnly) return numbers;
  for (const deg of [-20, -10, 0, 10, 20]) {
    const a = (deg * Math.PI) / 180;
    const middle = add(jet.pos, [flat[0] * Math.cos(a) * 900, Math.sin(a) * 900, flat[2] * Math.cos(a) * 900]);
    const wide = deg === 0 ? 215 : 120;
    for (const s of [-1, 1]) {
      const p = project(viewProj, along(middle, side, s * wide), w);
      const q = project(viewProj, along(middle, side, s * (wide + (deg === 0 ? 130 : 60))), w);
      if (!p || !q || p.y < 190 || p.y > 420) continue;
      g.globalAlpha = 0.55;
      g.strokeStyle = LIT.teal;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(q.x, q.y);
      g.stroke();
      if (deg !== 0 && s > 0) numbers.push([String(deg), q]);
      g.globalAlpha = 1;
    }
  }
  return numbers;
}

/** The ladder's numbers matter least of all the words on the glass, so they go last. */
function numberLadder(g, desk, numbers) {
  for (const [text, at] of numbers) {
    const line = [[text, 18, LIT.teal]];
    const spot = desk.place(g, line, [{ x: at.x + 6, y: at.y, align: 'left' }]);
    if (spot) desk.write(g, line, spot);
  }
}

function bracket(g, x, y, r, colour, wide = 3) {
  g.strokeStyle = INK;
  for (const [line, ink] of [[wide + 4, INK], [wide, colour]]) {
    g.lineWidth = line;
    g.strokeStyle = ink;
    g.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.moveTo(x + sx * r, y + sy * r * 0.45);
      g.lineTo(x + sx * r, y + sy * r);
      g.lineTo(x + sx * r * 0.45, y + sy * r);
    }
    g.stroke();
  }
}

const distanceText = (metres) => (metres >= 1000 ? `${(metres / 1000).toFixed(1)} KM` : `${Math.round(metres / 10) * 10} M`);

/** Draw something only where it does not pass behind the heading's tape and number. */
function clearOfTheHeading(g, w, top, draw) {
  g.save();
  g.beginPath();
  g.rect(0, 0, w, 800);
  g.rect(w / 2 - 176, top - 6, 352, 42);
  g.rect(w / 2 - 114, top + 36, 228, 46);
  g.clip('evenodd');
  draw();
  g.restore();
}

/** The lock ring: an open circle that closes round the target as the lock builds. */
function drawTargets(g, viewProj, w, world, desk, top) {
  const { jet, lock } = world;
  for (const e of world.enemies) {
    if (!e.lockable || e === lock.target || fogHides(world, e.pos)) continue;
    const p = project(viewProj, e.pos, w);
    if (!p || p.far > 2200 || p.x < 0 || p.x > w || p.y < 60 || p.y > 620) continue;
    const small = clamp(5200 / p.far, 9, 30);
    bracket(g, p.x, p.y, small, e.tagOnly ? LIT.teal : LIT.orange, 2);
    desk.blockRound(p.x, p.y, small + 4);
  }
  const t = lock.target;
  if (!t || fogHides(world, t.pos)) return;
  const p = project(viewProj, t.pos, w);
  const inView = p && p.x > 30 && p.x < w - 30 && p.y > 70 && p.y < 640;
  if (!inView) return drawEdgeArrow(g, w, jet, t.pos, LIT.red);
  // A target near enough to be known by its shape gets only a thin ring round all of it, nothing across it.
  const r = clamp((t.radius * 1100) / p.far, 26, t.mount ? 78 : 128);
  const close = r > 60 && !t.mount;
  const ready = lock.share >= 0.85;
  const colour = t.tagOnly ? LIT.teal : ready ? LIT.red : LIT.amber;
  if (!close) bracket(g, p.x, p.y, r, colour, 4);
  if (!t.tagOnly) {
    const ring = r * (1.9 - lock.share * 0.55) * (close ? 0.92 : 1);
    g.lineCap = 'butt';
    clearOfTheHeading(g, w, top, () => {
      for (const [line, ink] of close ? [[8, INK], [4, colour]] : [[10, INK], [6, colour]]) {
        g.beginPath();
        g.arc(p.x, p.y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, lock.share));
        g.lineWidth = line;
        g.strokeStyle = ink;
        g.stroke();
      }
    });
    const lead = project(viewProj, leadPoint(jet.pos, t, WEAPONS.cannon.speed), w);
    if (lead && distance(t.pos, jet.pos) < 750) {
      g.beginPath();
      g.arc(lead.x, lead.y, 7, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.strokeStyle = LIT.green;
      g.stroke();
    }
  }
  // The target's name matters most, so it asks first: beside its ring, else above or below.
  const out = r * (close ? 1.25 : 1.9) + 14;
  desk.blockRound(p.x, p.y, out - 8);
  const lines = [[t.name, 28, colour], [distanceText(distance(t.pos, jet.pos)), 25, LIT.cream]];
  const spot = desk.place(g, lines, [
    { x: p.x + out, y: p.y, align: 'left' }, { x: p.x - out, y: p.y, align: 'right' }, { x: p.x + out, y: p.y + 50, align: 'left' }, { x: p.x - out, y: p.y + 50, align: 'right' },
    { x: p.x, y: p.y + out + 30, align: 'center' }, { x: p.x, y: p.y - out - 30, align: 'center' },
  ]);
  if (spot) desk.write(g, lines, spot);
  return undefined;
}

/** A chevron on the rim of the glass toward something out of view. */
function drawEdgeArrow(g, w, jet, pos, colour) {
  const to = normalize(sub(pos, jet.pos));
  const right = normalize([-jet.fwd[2], 0, jet.fwd[0]]);
  const x = dot(to, right);
  const y = -dot(to, jet.up) * 0.8;
  const a = Math.atan2(y, x || 0.001);
  g.save();
  g.translate(w / 2 + Math.cos(a) * 300, 360 + Math.sin(a) * 190);
  g.rotate(a);
  g.beginPath();
  g.moveTo(26, 0);
  g.lineTo(-10, -18);
  g.lineTo(0, 0);
  g.lineTo(-10, 18);
  g.closePath();
  g.fillStyle = colour;
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.fill();
  g.restore();
}

/** A label on a leader from the rim of what it names; it gives way to the target's own name. */
function pin(g, desk, p, text, colour, rim = 10) {
  const lines = [[text, 28, colour]];
  const spots = [];
  for (const out of [34, 90, 160]) for (const [sx, sy] of [[-1, -0.7], [1, -0.7], [-1, 0.5], [1, 0.5]]) spots.push({ x: p.x + sx * (rim + out), y: p.y + sy * (rim * 0.7 + out * 0.7), align: sx < 0 ? 'right' : 'left', sx, sy, to: p });
  const spot = desk.place(g, lines, spots);
  if (!spot) return;
  desk.write(g, lines, spot);
  const long = Math.hypot(spot.sx, spot.sy);
  g.beginPath();
  g.moveTo(spot.x + (spot.sx < 0 ? 4 : -4), spot.y);
  g.lineTo(p.x + (spot.sx / long) * rim, p.y + (spot.sy / long) * rim);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.stroke();
  g.strokeStyle = colour;
  g.lineWidth = 3;
  g.stroke();
}

/** Where the mission wants you next: a ring, a ward, the strip. */
function drawMarkers(g, viewProj, w, world, desk) {
  const jet = world.jet;
  if (wantsToLand(world)) {
    // Close in, the strip needs no label: it fills the glass.
    if (onFinal(jet) && distance([STRIP.x, STRIP.y, STRIP.z], jet.pos) < 560) return;
    const strip = [STRIP.x, STRIP.y + 4, STRIP.z];
    const p = project(viewProj, strip, w);
    if (p && p.x > 60 && p.x < w - 60 && p.y > 60 && p.y < 640) pin(g, desk, p, `A RUNWAY AHEAD  ${distanceText(distance(strip, jet.pos))}`, LIT.green, clamp(26000 / p.far, 14, 80));
    else if (world.phase === 'flying' && !world.choice) drawEdgeArrow(g, w, jet, strip, LIT.green);
    return;
  }
  const goal = world.mission.marker?.(world);
  if (!goal || fogHides(world, goal) || (world.lock.target && world.lock.target.pos === goal)) return;
  const p = project(viewProj, goal, w);
  if (!p || p.x < 40 || p.x > w - 40 || p.y < 60 || p.y > 640) return void drawEdgeArrow(g, w, jet, goal, LIT.teal);
  const ring = world.rings.some((r) => r.pos === goal);
  const ward = world.wards.find((x) => x.pos === goal);
  // A ring that already fills the view needs no name.
  if (ring && distance(goal, jet.pos) < 110) return;
  if (ring || ward) pin(g, desk, p, `${ring ? 'TARGET RING' : ward.name}  ${distanceText(distance(goal, jet.pos))}`, LIT.teal, clamp(((ring ? 35 : 14) * 700) / p.far, 12, 190));
}

/** Everything on the glass that labels must stay off: panels, the jet itself, the hub of the next ring. */
function reserveTheGlass(desk, viewProj, w, world, top, radioLine) {
  desk.block(0, 0, w, top - 8);
  desk.block(w / 2 - 178, top - 4, 356, 82);
  if (radioLine) desk.block(10, top - 4, 388, 124);
  if (world.rival?.hp > 0) desk.block(w - 396, top - 4, 396, 146);
  desk.block(0, top + 124, world.choice ? 426 : 336, world.choice ? 330 : 270);
  desk.block(w - 210, 476, 210, 130);
  desk.block(0, 624, w, 176);
  const { jet } = world;
  const right = normalize(cross(jet.fwd, jet.up));
  const seen = [[9, 0, -5], [-9, 0, -5], [3.4, 5, -9], [-3.4, 5, -9], [0, 1, 11], [5.7, 0, -10], [-5.7, 0, -10]]
    .map(([r, u, f]) => project(viewProj, along(along(along(jet.pos, right, r), jet.up, u), jet.fwd, f), w)).filter(Boolean);
  if (!seen.length) return;
  const [x0, x1] = [Math.min(...seen.map((p) => p.x)), Math.max(...seen.map((p) => p.x))];
  const [y0, y1] = [Math.min(...seen.map((p) => p.y)), Math.max(...seen.map((p) => p.y))];
  desk.block(x0 - 12, y0 - 10, x1 - x0 + 24, y1 - y0 + 24);
}

function drawWardBars(g, viewProj, w, world) {
  for (const d of world.wards) {
    if (d.hp <= 0 || d.hp >= d.maxHp) continue;
    const p = project(viewProj, add(d.pos, [0, d.radius + 6, 0]), w);
    if (!p || p.far > 2600) continue;
    g.fillStyle = INK;
    g.fillRect(p.x - 38, p.y - 5, 76, 12);
    g.fillStyle = d.hp < d.maxHp * 0.5 ? LIT.red : LIT.green;
    g.fillRect(p.x - 35, p.y - 2, 70 * (d.hp / d.maxHp), 6);
  }
}

const TONES = { fire: LIT.red, good: LIT.green, bad: '#ff9a8a', wait: LIT.amber };
const MOVES_PANEL = { x: 14, down: 272, w: 318, row: 33 };

/** What the next action leads to, before it is taken: one small panel at the left, clear of the jet. */
function drawNextMoves(g, world, y) {
  if (world.tick - (world.hintsAt ?? -99) >= 8 || world.tick < (world.hintsAt ?? 0)) {
    world.hints = nextMoves(world);
    world.hintsAt = world.tick;
  }
  const rows = world.hints;
  if (!rows.length) return;
  const { x, w, row } = MOVES_PANEL;
  panel(g, x, y, w, rows.length * row + 14, TONES[rows[0][1]]);
  rows.forEach(([text, tone], i) => {
    g.font = `25px ${TYPE.head}`;
    const size = Math.min(25, (25 * (w - 34)) / g.measureText(text).width);
    g.fillStyle = TONES[tone];
    g.fillRect(x + 1, y + 10 + i * row, 6, row - 7);
    inkText(g, text, x + 17, y + 32 + i * row, size, TONES[tone]);
  });
}

/** Rounds left, with the key that spends them; a demo flies itself, so it shows no keys. */
function drawAmmo(g, w, world, keys) {
  const edge = keys ? w - 122 : w - 72;
  const l = world.loadout;
  const rows = [['DARTS', l.dart, LIT.orange, 'SPACE'], ['CANNON', l.cannon, LIT.amber, 'CLICK'], ['NETS', l.net, LIT.teal, 'E'], ['FLARES', l.flare, LIT.cream, 'F']];
  rows.forEach(([name, n, colour, key], i) => {
    const y = 506 + i * 30;
    inkText(g, name, edge, y, 22, n ? LIT.cream : '#8a8fa0', 'right');
    inkText(g, String(n), edge + 10, y, 28, n ? colour : LIT.red);
    if (keys) inkText(g, key, w - 12, y, 18, LIT.cream, 'right');
  });
}

function drawRadio(g, line, time, y) {
  if (!line) return;
  const cast = CAST[line.who];
  const text = line.text.slice(0, Math.ceil(line.age * 52));
  const lines = wrapText(g, line.text, 250, 19);
  const shown = wrapText(g, text, 250, 19);
  const h = Math.max(96, 46 + lines.length * 23);
  panel(g, 14, y, 378, h, cast.colour);
  drawPortrait(g, line.who, 20, y + 6, 84, time, text.length < line.text.length);
  inkText(g, cast.name, 116, y + 27, 21, cast.colour);
  shown.forEach((t, i) => inkText(g, t, 116, y + 51 + i * 23, 19, LIT.cream, 'left', TYPE.body, 3));
}

const FINAL = { x: 14, w: 350 };

/**
 * On final the left of the glass holds only the approach: how the path looks, in one big word under the
 * strip's four lamps, then land or go round with the price of each. The middle belongs to the strip.
 */
function drawFinal(g, world, y) {
  const { x, w } = FINAL;
  const { whites, words, good } = pathLamps(world.jet);
  const colour = good ? LIT.green : LIT.amber;
  panel(g, x, y, w, 108, colour);
  for (let k = 0; k < 4; k += 1) {
    g.beginPath();
    g.arc(x + 32 + k * 34, y + 28, 12, 0, Math.PI * 2);
    g.fillStyle = k < whites ? '#ffffff' : LIT.red;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.stroke();
  }
  inkText(g, `${Math.ceil(timeLeft(world))}s`, x + w - 18, y + 38, 28, LIT.amber, 'right');
  g.font = `52px ${TYPE.head}`;
  inkText(g, words, x + 16, y + 94, Math.min(52, (52 * (w - 34)) / g.measureText(words).width), colour);
  const rows = landingChoice(world.condition);
  panel(g, x, y + 120, w, 92, LIT.green);
  rows.forEach(([text, tone], i) => {
    g.font = `34px ${TYPE.head}`;
    inkText(g, text, x + 18, y + 158 + i * 40, Math.min(i ? 30 : 38, (34 * (w - 36)) / g.measureText(text).width), TONES[tone]);
  });
  // Of the sky's news only a gust matters here: it goes beside the lamps, where the pilot is looking.
  const news = skyNews(world);
  if (news?.[1] !== 'bad') return;
  g.font = `24px ${TYPE.head}`;
  inkText(g, news[0], x + 160, y + 37, Math.min(24, (24 * (w - 230)) / g.measureText(news[0]).width), TONES.bad);
}

/** On final the rival shrinks to her name and hull: the strip needs that corner of the glass. */
function drawRivalSmall(g, w, rival, y) {
  if (!rival || rival.hp <= 0) return;
  const x = w - 222;
  panel(g, x, y, 208, 46, CAST.shrike.colour);
  inkText(g, 'SHRIKE', x + 14, y + 32, 24, CAST.shrike.colour);
  g.fillStyle = INK;
  g.fillRect(x + 92, y + 15, 102, 15);
  g.fillStyle = CAST.shrike.colour;
  g.fillRect(x + 95, y + 18, 96 * clamp(rival.hp / rival.maxHp, 0, 1), 9);
}

/** The rival: face, hull, what she is about to do, and the last things she did. */
function drawRival(g, w, rival, time, y) {
  if (!rival || rival.hp <= 0) return;
  const x = w - 392;
  panel(g, x, y, 378, 136, CAST.shrike.colour);
  drawPortrait(g, 'shrike', x + 288, y + 6, 84, time, rival.moveLeft > 1.5 && rival.moveLeft % 2 > 1);
  inkText(g, 'SHRIKE', x + 14, y + 30, 27, CAST.shrike.colour);
  g.fillStyle = INK;
  g.fillRect(x + 100, y + 14, 176, 15);
  g.fillStyle = CAST.shrike.colour;
  g.fillRect(x + 103, y + 17, 170 * clamp(rival.hp / rival.maxHp, 0, 1), 9);
  wrapText(g, shrikeIntent(rival), 268, 22, TYPE.head).slice(0, 2).forEach((t, i) => inkText(g, t, x + 14, y + 57 + i * 24, 22, '#ffd9e0'));
  rival.moves.slice(0, 2).forEach((m, i) => inkText(g, `${Math.floor(m.at)}s  ${m.text}`, x + 14, y + 106 + i * 21, 18, '#e0aebb', 'left', TYPE.head, 3));
}

function drawWarnings(g, w, world, time, desk, top) {
  const threat = incoming(world)[0];
  const flash = Math.floor(time * 7) % 2 === 0;
  if (world.dive.pullUp) {
    // Nothing on the glass matters more: the biggest words it has, between two red bars.
    const y = top + 176;
    g.fillStyle = 'rgba(80,0,14,0.72)';
    g.fillRect(w / 2 - 250, y - 88, 500, 112);
    g.fillStyle = flash ? LIT.red : '#ffffff';
    g.fillRect(w / 2 - 250, y - 88, 500, 8);
    g.fillRect(w / 2 - 250, y + 16, 500, 8);
    desk.block(w / 2 - 250, y - 88, 500, 112);
    inkText(g, 'PULL UP', w / 2, y, 96, flash ? '#ffffff' : LIT.red, 'center');
    return;
  }
  const notice = world.notice && world.time - world.notice.at < 2.2 ? world.notice : null;
  let line = null;
  if (threat) {
    line = [`MISSILE ${distanceText(distance(threat.pos, world.jet.pos))}: FLARES F, OR A TOWER`, 34, flash ? LIT.red : LIT.cream];
    drawEdgeArrow(g, w, world.jet, threat.pos, flash ? LIT.red : LIT.cream);
  } else if (notice) line = [notice.text, notice.strong ? 42 : 32, LIT.teal];
  else if (world.jet.stalled && flash) line = ['STALL: THROTTLE UP', 36, LIT.red];
  else if (coverNow(world)) inkText(g, 'IN COVER', 22, 580, 22, LIT.teal);
  if (!line) return;
  // In the middle if there is room; in a close fight, beside the enemy.
  const middle = [104, 140, 176, 212, 248, 284].map((y) => ({ x: w / 2, y: top + y, align: 'center' }));
  const spot = desk.place(g, [line], [...middle, { x: w - 24, y: top + 300, align: 'right' }, { x: w - 24, y: top + 260, align: 'right' }, { x: 24, y: top + 420, align: 'left' }]);
  if (spot) desk.write(g, [line], spot);
}

/** The goal and its clock, down the left under the radio. */
function drawObjective(g, world, y) {
  const won = world.missionWon && !world.outcome;
  const text = won ? 'OBJECTIVE DONE: LAND FOR THE BONUS' : world.mission.objective(world);
  const left = Math.ceil(timeLeft(world));
  inkText(g, won ? 'GOAL MET' : `GOAL  ${left}s`, 18, y, 24, won ? LIT.green : left < 30 ? LIT.red : LIT.amber);
  // The goal on one line, how it stands on the next.
  const [goal, ...state] = text.split(', ');
  const lines = [...wrapText(g, goal, 310, 27, TYPE.head).map((t) => [t, 27, won ? LIT.green : '#ffffff']), ...state.map((t) => [t, 23, LIT.cream])];
  const news = world.phase === 'flying' && skyNews(world);
  if (news) {
    g.font = `23px ${TYPE.head}`;
    lines.push([news[0], Math.min(23, (23 * 318) / g.measureText(news[0]).width), TONES[news[1]]]);
  }
  lines.forEach(([t, size, colour], i) => inkText(g, t, 18, y + 30 + i * 29, size, colour));
  return y + 30 + lines.length * 29;
}

/** The demo sortie's banner: the game's twist and its totals, over the live replay. */
function drawDemoBanner(g, w, hook, totals) {
  g.fillStyle = 'rgba(13,10,22,0.86)';
  g.fillRect(0, 0, w, 96);
  g.fillStyle = LIT.orange;
  g.fillRect(0, 93, w, 4);
  g.font = `44px ${TYPE.head}`;
  const size = Math.min(44, (44 * (w - 40)) / g.measureText(hook).width);
  inkText(g, hook, w / 2, 46, size, '#ffffff', 'center');
  drawTotals(g, w / 2, 84, 25, totals);
}

/** Real totals, each counted from the table that defines it. */
export function drawTotals(g, mid, y, wanted, totals) {
  const parts = totals.map(([n, word]) => [String(n), ` ${word}`]);
  const widthAt = (s) => {
    g.font = `${s}px ${TYPE.head}`;
    return parts.reduce((sum, [n, t]) => sum + g.measureText(n + t).width, 0) + s * 0.9 * (parts.length - 1);
  };
  const size = Math.min(wanted, (wanted * (mid * 2 - 44)) / widthAt(wanted));
  const gap = size * 0.9;
  let x = mid - widthAt(size) / 2;
  for (const [n, t] of parts) {
    inkText(g, n, x, y, size, LIT.amber);
    g.font = `${size}px ${TYPE.head}`;
    x += g.measureText(n).width;
    inkText(g, t, x, y, size, LIT.cream);
    g.font = `${size}px ${TYPE.head}`;
    x += g.measureText(t).width + gap;
  }
}

/** Draw the whole glass over a frame that was just rendered. */
export function drawHud(g, w, world, viewProj, { instruments, radioLine, time, demo }) {
  const top = demo ? 104 : 10;
  const final = world.phase === 'flying' && wantsToLand(world) && onFinal(world.jet);
  if (world.phase === 'flying') {
    const desk = createLabelDesk(w);
    reserveTheGlass(desk, viewProj, w, world, top, radioLine);
    // In a close fight the ladder's bars are only clutter across the enemy: the nose mark stays.
    const foe = world.lock.target;
    const numbers = drawLadder(g, viewProj, w, world.jet, final || (foe && distance(foe.pos, world.jet.pos) < 260));
    drawWardBars(g, viewProj, w, world);
    // In order of what matters: what is about to kill you, the target, then where to go.
    if (world.dive.pullUp) drawWarnings(g, w, world, time, desk, top);
    drawTargets(g, viewProj, w, world, desk, top);
    if (!world.dive.pullUp) drawWarnings(g, w, world, time, desk, top);
    drawMarkers(g, viewProj, w, world, desk);
    numberLadder(g, desk, numbers);
  }
  if (world.phase !== 'crashing' && world.phase !== 'over') {
    const word = instruments.draw(g, w, world);
    instruments.drawHeading(g, w / 2, top, world.jet);
    if (w > 1180) drawHurtJet(g, w / 2 + 274, 753, 40, world.condition, time);
    const asked = world.phase === 'flying' && world.choice;
    if (final) {
      drawFinal(g, world, top + 114);
      if (asked) drawChoice(g, asked, world.time, top + 340);
    } else {
      // Against Shrike her own panel carries the goal, so a question can take the whole left side.
      const alone = asked && world.rival?.hp > 0 && world.mission.id === 'duel';
      const below = alone ? top + 160 : Math.max(top + MOVES_PANEL.down, drawObjective(g, world, top + 152));
      // A question outranks advice: while one is open it has the panel to itself.
      if (asked) drawChoice(g, asked, world.time, Math.min(below, 554 - CHOICE_HIGH));
      else drawNextMoves(g, world, below);
      drawMultiplier(g, world, word, 560);
    }
    drawAmmo(g, w, world, !demo);
  }
  if (world.phase === 'deck') {
    inkText(g, world.landing?.grade ?? '', w / 2, 300, 64, LIT.green, 'center');
    inkText(g, world.missionWon ? world.landing.reason : 'REFUELLING: ENTER TO LAUNCH EARLY', w / 2, 344, 28, LIT.cream, 'center');
  }
  if (world.phase === 'crashing') {
    inkText(g, 'KESTREL DOWN', w / 2, 190, 76, LIT.red, 'center');
    inkText(g, world.crash.reason, w / 2, 240, 32, LIT.cream, 'center');
  }
  drawRadio(g, radioLine, time, top);
  if (world.phase === 'flying') {
    if (final) drawRivalSmall(g, w, world.rival, top);
    else drawRival(g, w, world.rival, time, top);
  }
  if (demo) drawDemoBanner(g, w, demo.hook, demo.totals);
}

export { approachRings };
