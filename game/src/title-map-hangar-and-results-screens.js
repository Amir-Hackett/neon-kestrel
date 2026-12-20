// The screens around the flying: the title over the live city, the hangar, pause, and the results sheet
// that says what decided the sortie. The mission board has a file of its own.
import { add, clamp } from './vector-math.js';
import { DISTRICTS, LANDMARKS, STRIP, districtById } from './city-of-port-vesper.js';
import { MISSIONS, medalsEarned } from './missions-with-different-goals.js';
import { SKIES, medalsUnder } from './skies-that-change-the-fight.js';
import { fuelShare } from './fuel-and-damage-decisions.js';
import { FLIGHT, tightestTurn, toKmh, turnDiscipline } from './throttle-and-turn-discipline.js';
import { LANDING } from './landings-and-crashes-that-read.js';
import { KEY_CARD } from './controls-that-answer-at-every-speed.js';
import { MOST_LEVELS, SHELVES, canBuy, costOf, isOpen } from './hangar-upgrades-between-missions.js';
import { GROUPS, UPGRADES, inWords } from './upgrades-that-trade-one-figure-for-another.js';
import { drawFitting } from './mission-board-with-map-skies-and-hangar.js';
import { HOOK, NAME, TOTALS } from './name-hook-and-counted-totals.js';
import { button, drawMedal } from './buttons-and-medals.js';
import { FITTINGS, GOALS, drawPictogram } from './pictograms-for-goals-skies-and-upgrades.js';
import { INK, LIT, TYPE, inkText } from './instruments-that-look-flown.js';
import { drawTotals, panel, project, wrapText } from './lock-brackets-and-rival-panel.js';
import { drawNewspaper } from './newspaper-headlines-after-each-mission.js';

/** Where each mission is pinned to the live city. */
export const PIN_SPOTS = {
  firstlight: [1500, 130, -1700], docks: [-520, 60, 1300], blimp: [1355, 60, -350], tram: [-95, 215, 655], mercy: [430, 180, -120],
  deadair: LANDMARKS.mast.map((v, i) => (i === 1 ? 190 : v)), alive: [-320, 320, -620], duel: [-640, 120, -160], hotroof: [STRIP.x - 60, STRIP.y, STRIP.z], tollkeeper: [-1750, 200, 340],
};

/** District names and mission pins, kept inside `room` so nothing on the glass covers them. */
function drawPins(g, w, viewProj, book, selected, ui, room) {
  const fits = (p) => p && p.x > 30 && p.y > room.top && p.y < room.bottom && p.x < room.right && !room.hides?.(p);
  for (const d of DISTRICTS) {
    const p = project(viewProj, [d.x, 30, d.z], w);
    if (!fits(p)) continue;
    const size = room.words ?? 20;
    g.font = `${size}px ${TYPE.head}`;
    const half = g.measureText(d.name).width / 2 + 10;
    inkText(g, d.name, Math.min(room.right - half, Math.max(half, p.x)), p.y + 34, size, d.colour, 'center');
  }
  MISSIONS.forEach((m, i) => {
    const p = project(viewProj, PIN_SPOTS[m.id], w);
    if (!fits(p)) return;
    const open = selected < 0 || isOpen(book, i);
    const on = i === selected;
    const r = on ? 27 : 20;
    const y = p.y - 30;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x - r * 0.6, y + r * 0.6);
    g.lineTo(p.x + r * 0.6, y + r * 0.6);
    g.closePath();
    g.arc(p.x, y, r, 0, Math.PI * 2);
    g.fillStyle = !open ? '#4a4860' : on ? '#ff8a2b' : districtById(m.district).colour;
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.stroke();
    g.fill();
    drawPictogram(g, GOALS, m.id, p.x, y, r * 0.8, INK);
    ui.buttons.add(p.x - 28, y - 28, 56, 70, `pick:${i}`);
  });
}

export function drawTitle(g, w, viewProj, book, ui, time) {
  // The jet fills the left of the title, so only the pins clear of it are shown.
  drawPins(g, w, viewProj, book, -1, ui, { top: 300, bottom: 604, words: 40, right: w - 10, hides: (p) => p.x < w * 0.62 });
  const shade = g.createLinearGradient(0, 0, 0, 330);
  shade.addColorStop(0, 'rgba(13,10,22,0.92)');
  shade.addColorStop(1, 'rgba(13,10,22,0)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, 330);
  inkText(g, NAME, w / 2, 168, 178, '#ff8a2b', 'center', TYPE.head, 30);
  g.save();
  g.beginPath();
  g.rect(0, 92, w, 34);
  g.clip();
  g.font = `178px ${TYPE.head}`;
  g.fillStyle = '#fff1cf';
  g.fillText(NAME, w / 2, 168);
  g.restore();
  g.font = `40px ${TYPE.head}`;
  const size = Math.min(40, (40 * (w - 60)) / g.measureText(HOOK).width);
  inkText(g, HOOK, w / 2, 226, size, '#ffffff', 'center');
  g.fillStyle = 'rgba(13,10,22,0.88)';
  g.fillRect(0, 646, w, 154);
  g.fillStyle = LIT.orange;
  g.fillRect(0, 646, w, 5);
  drawTotals(g, w / 2, 698, 40, TOTALS);
  button(g, ui, w / 2 - 390, 722, 300, 56, 'ENTER: CITY MAP', 'map', { hot: Math.sin(time * 4) > -0.6, size: 28 });
  button(g, ui, w / 2 - 74, 722, 290, 56, 'V: WATCH A SORTIE', 'demo', { size: 26 });
  button(g, ui, w / 2 + 232, 722, 160, 56, 'H: HANGAR', 'hangar', { size: 26 });
}

export function drawHangar(g, w, book, ui, selected) {
  inkText(g, 'THE ROOFTOP HANGAR', 28, 60, 50, LIT.orange);
  inkText(g, `CREDITS ${book.credits}`, 30, 100, 32, LIT.amber);
  const x = w - 640;
  SHELVES.forEach(([group, places], row) => {
    const y = 18 + row * 110;
    inkText(g, GROUPS[group].name, x, y + 22, 24, GROUPS[group].colour);
    places.forEach((i, k) => drawFitting(g, ui, i, book, x + k * 104, y + 30, 96, 70, i === selected));
  });
  // The one that is chosen: what it gives, what it costs to carry, what it costs to buy.
  const u = UPGRADES[selected];
  const level = book.upgrades[u.id];
  const y = 574;
  panel(g, x, y, 616, 206, GROUPS[u.group].colour);
  drawPictogram(g, FITTINGS, u.id, x + 58, y + 62, 38, GROUPS[u.group].colour);
  inkText(g, u.name, x + 116, y + 50, 40, '#ffffff');
  inkText(g, `LEVEL ${level} OF ${MOST_LEVELS}`, x + 116, y + 82, 24, LIT.cream);
  const says = [...inWords(u.gives).map((t) => [t, LIT.green]), ...inWords(u.costs).map((t) => [t, LIT.amber])];
  if (says.length === 1) says.push(['COSTS NOTHING TO CARRY', '#b9bfd0']);
  says.forEach(([t, colour], i) => inkText(g, t, x + 20, y + 132 + i * 36, 29, colour));
  inkText(g, 'EACH LEVEL', x + 598, y + 82, 20, '#b9bfd0', 'right');
  button(g, ui, x + 396, y + 124, 200, 60, level >= MOST_LEVELS ? 'FITTED' : `BUY ${costOf(book, u)}`, `buy:${selected}`, { off: !canBuy(book, u), hot: true, size: 30 });
  button(g, ui, 28, 726, 230, 50, 'ESC: CITY MAP', 'map');
  inkText(g, 'ARROWS, THEN ENTER TO BUY', 280, 760, 22, LIT.cream);
}

export function drawPause(g, w, ui, world) {
  g.fillStyle = 'rgba(13,10,22,0.72)';
  g.fillRect(0, 0, w, 800);
  const x = w / 2 - 330;
  panel(g, x, 90, 660, 600, LIT.teal);
  inkText(g, 'HOLDING PATTERN', w / 2, 150, 52, LIT.cream, 'center');
  inkText(g, world.mission.goal, w / 2, 186, 19, LIT.amber, 'center', TYPE.body, 3);
  KEY_CARD.forEach(([key, does], i) => {
    const y = 232 + i * 30;
    inkText(g, key, x + 300, y, 22, LIT.orange, 'right');
    inkText(g, does, x + 320, y, 20, LIT.cream, 'left', TYPE.body, 3);
  });
  button(g, ui, w / 2 - 310, 616, 300, 56, 'P: BACK TO IT', 'resume', { hot: true });
  button(g, ui, w / 2 + 10, 616, 300, 56, 'ESC: CITY MAP', 'map');
}

/** A big number under its label, each on its own line and each shrunk to fit if it must. */
function tile(g, x, y, w, h, label, value, colour) {
  panel(g, x, y, w, h, colour);
  const fit = (text, most) => {
    g.font = `${most}px ${TYPE.head}`;
    return Math.min(most, (most * (w - 28)) / g.measureText(text).width);
  };
  inkText(g, label, x + w / 2, y + 34, fit(label, 27), LIT.cream, 'center');
  inkText(g, value, x + w / 2, y + h - 16, fit(value, h - 58), colour, 'center');
}

/** Green when it is going well, amber when it is not, red when it is what lost the sortie. */
const healthOf = (percent) => (percent >= 60 ? LIT.green : percent >= 30 ? LIT.amber : LIT.red);

/** What the numbers of a lost sortie add up to, worst habit first. */
function whyItWentWrong(world) {
  const { condition, tally, jet } = world;
  const facts = [];
  const burning = Math.round(condition.burnerSeconds);
  if (burning > 8) facts.push(`BURNER HELD ${burning}s: IT DRINKS FIVE TIMES CRUISE`);
  if (condition.hitsTaken > tally.scrapes) facts.push(`${condition.hitsTaken - tally.scrapes} HITS TAKEN, LAST FROM ${condition.lastHitBy}`);
  if (tally.scrapes) facts.push(`${tally.scrapes} WALLS SCRAPED`);
  // Some sorties begin low on fuel, so this only counts once there has been time to land.
  if (tally.refuels === 0 && fuelShare(condition) < 0.3 && world.time > 60) facts.push('NEVER STOPPED AT THE ROOFTOP TO REFUEL');
  if (turnDiscipline(jet) < 0.5) facts.push(`ONLY ${Math.round(turnDiscipline(jet) * 100)}% OF TURNS AT CORNER SPEED`);
  return facts.slice(0, 3);
}

/** What to do differently, for the thing that really cost this sortie; else the mission's own advice. */
function nextTime(world) {
  const { mission, crash } = world;
  if (!crash) return mission.coach.toUpperCase();
  const kmh = Math.round(toKmh(crash.speed));
  if (crash.cause === 'fuel') return 'EASE OFF THE BURNER, AND LAND TO REFUEL AT 25%.';
  if (crash.cause === 'shot') return 'PUT A TOWER BETWEEN YOU AND THE GUNS, AND LAND FOR REPAIRS AT 40% HULL.';
  if (crash.cause === 'roof') return `COME IN UNDER ${Math.round(toKmh(LANDING.fastest))} KM/H, GEAR DOWN, SINKING LESS THAN ${LANDING.softSink} M/S.`;
  if (crash.cause === 'pirate') return `BREAK AWAY SOONER: AT ${kmh} KM/H YOUR TIGHTEST TURN IS ${Math.round(tightestTurn(crash.speed) / 10) * 10} M.`;
  if (crash.cause === 'tower') {
    const corner = FLIGHT.cornerHigh;
    const [now, best] = [crash.speed, corner].map((v) => Math.round(tightestTurn(v) / 10) * 10);
    return crash.speed > corner + 8 ? `SLOW DOWN TO TURN: AT ${kmh} KM/H YOU NEEDED ${now} M, AT ${Math.round(toKmh(corner))} ONLY ${best} M.` : `TURN OR CLIMB SOONER: AT ${kmh} KM/H YOUR TIGHTEST TURN IS ${now} M.`;
  }
  if (crash.stalled) return `THROTTLE UP: UNDER ${Math.round(toKmh(FLIGHT.stall))} KM/H THE WINGS STOP FLYING AND THE NOSE DROPS.`;
  const need = Math.max(10, Math.ceil(crash.neededToLevel / 10) * 10);
  return `PULL UP SOONER: AT ${kmh} KM/H YOU NEEDED ${need} M TO LEVEL OUT.`;
}

/** Pinned to the line of the last flight: the moment that would still have saved the jet. */
function markTheEscape(g, w, escape, viewProj) {
  const p = escape && project(viewProj, escape.pos, w);
  if (!p || p.x < 480 || p.x > w - 20 || p.y < 184 || p.y > 600) return;
  const left = p.x > w - 330;
  const [x, y] = [p.x + (left ? -44 : 44), clamp(p.y - 22, 222, 520)];
  g.strokeStyle = INK;
  for (const [wide, colour] of [[12, INK], [6, LIT.green]]) {
    g.lineWidth = wide;
    g.strokeStyle = colour;
    g.beginPath();
    g.arc(p.x, p.y, 19, 0, Math.PI * 2);
    g.moveTo(p.x + (left ? -19 : 19), p.y);
    g.lineTo(x, y + 4);
    g.stroke();
  }
  const side = left ? 'right' : 'left';
  inkText(g, escape.words, x + (left ? -6 : 6), y, 42, LIT.green, side);
  inkText(g, `${escape.seconds.toFixed(1)} S EARLIER`, x + (left ? -6 : 6), y + 36, 32, '#ffffff', side);
}

function tiles(world, pay) {
  const { outcome, tally, condition } = world;
  const downed = Object.values(tally.kills).reduce((s, n) => s + n, 0);
  const fuel = Math.round(fuelShare(condition) * 100);
  const hull = Math.round(condition.hull);
  return {
    big: [['SCORE', outcome.score.toLocaleString('en-US'), LIT.amber], ['LANDING BONUS', `+${outcome.bonus}`, LIT.green], ['FUEL SAVED', `${fuel}%`, healthOf(fuel)], ['HULL LEFT', `${hull}%`, healthOf(hull)]],
    small: [`WON IN ${Math.round(world.wonAt)}s`, `${downed} DOWN`, `${tally.captures} NETTED`, `${Math.round(turnDiscipline(world.jet) * 100)}% TURN DISCIPLINE`, `+${pay} CREDITS`],
  };
}

/** The sheet after a sortie. A win leads with the paper; a loss leads with what cost it, and Retry. */
export function drawResults(g, w, world, ui, pay, viewProj) {
  const { outcome, mission } = world;
  const won = outcome.won;
  // The scene behind is part of the story, so it is only shaded where words sit on it.
  const shade = g.createLinearGradient(0, 560, 0, 800);
  shade.addColorStop(0, 'rgba(13,10,22,0)');
  shade.addColorStop(0.5, 'rgba(13,10,22,0.72)');
  g.fillStyle = shade;
  g.fillRect(0, 560, w, 240);
  g.fillStyle = won ? '#1f8a5a' : '#b3182f';
  g.fillRect(0, 22, w, 132);
  g.fillStyle = INK;
  g.fillRect(0, 154, w, 6);
  g.fillRect(0, 16, w, 6);
  const title = won ? 'SORTIE WON' : outcome.crash ? 'KESTREL LOST' : 'SORTIE FAILED';
  inkText(g, title, 30, 92, 74, '#ffffff');
  inkText(g, mission.title, w - 30, 84, 44, LIT.cream, 'right');
  if (world.sky.id !== 'clear') inkText(g, SKIES[world.sky.id].name, w - 30, won ? 124 : 46, won ? 32 : 24, SKIES[world.sky.id].colour, 'right');
  // A lost sortie has three figures worth keeping, and no tiles: the picture behind has more to say.
  const left = won ? '' : `${Math.round(outcome.seconds)}s ALOFT, ${Math.round(fuelShare(world.condition) * 100)}% FUEL LEFT`;
  if (left) inkText(g, left, w - 30, 138, 28, LIT.amber, 'right');
  const room = w - (left ? 400 : 60);
  g.font = `38px ${TYPE.head}`;
  inkText(g, outcome.line, 30, 140, Math.min(38, (38 * room) / g.measureText(outcome.line).width), won ? '#fff1a8' : '#ffd9d9');
  const paper = won ? { x: 34, y: 186, w: 500, h: 520 } : { x: 34, y: 196, w: 430, h: 500 };
  drawNewspaper(g, paper.x, paper.y, paper.w, paper.h, world, -0.02);
  const x0 = paper.x + paper.w + 34;
  const wide = w - x0 - 30;
  if (won) {
    const { big, small } = tiles(world, pay);
    const tw = (wide - 14) / 2;
    const th = 118;
    big.forEach(([label, value, colour], i) => tile(g, x0 + (i % 2) * (tw + 14), 180 + Math.floor(i / 2) * (th + 12), tw, th, label, value, colour));
    panel(g, x0, 596, wide, 120, LIT.amber);
    const medals = medalsUnder(mission, world.sky.id);
    medalsEarned(world).forEach((got, i, all) => {
      const x = x0 + (i + 0.5) * (wide / all.length);
      drawMedal(g, x, 626, 24, got, i);
      inkText(g, medals[i].name, x, 675, Math.min(21, 300 / medals[i].name.length + 5), got ? LIT.cream : '#a5a6ba', 'center');
    });
    const line = small.join('   ');
    g.font = `22px ${TYPE.head}`;
    inkText(g, line, x0 + wide / 2, 705, Math.min(22, (22 * (wide - 30)) / g.measureText(line).width), LIT.amber, 'center');
    button(g, ui, w / 2 - 250, 730, 240, 54, 'ENTER: CITY MAP', 'map', { hot: true });
    button(g, ui, w / 2 + 10, 730, 240, 54, 'R: FLY IT AGAIN', 'retry');
  } else {
    markTheEscape(g, w, outcome.crash?.escape, viewProj);
    const facts = whyItWentWrong(world).slice(0, 1);
    const tip = wrapText(g, `NEXT TIME: ${nextTime(world)}`, wide - 30, 25, TYPE.head);
    const high = facts.length * 36 + tip.length * 30 + 22;
    const y0 = 664 - high;
    panel(g, x0, y0, wide, high, LIT.red);
    facts.forEach((t, i) => inkText(g, t, x0 + 16, y0 + 36 + i * 36, 29, '#ffd9d9'));
    tip.forEach((t, i) => inkText(g, t, x0 + 16, y0 + 34 + facts.length * 36 + i * 30, 25, LIT.amber));
    button(g, ui, x0, 676, wide * 0.64, 84, 'R: RETRY', 'retry', { hot: true, size: 54 });
    button(g, ui, x0 + wide * 0.64 + 14, 676, wide * 0.36 - 14, 84, 'ENTER: MAP', 'map', { size: 30 });
  }
}

export const pinAbove = (id) => add(PIN_SPOTS[id], [0, 40, 0]);
