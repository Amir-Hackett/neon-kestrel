// The screens around the flying: the title over the live city map, mission cards pinned to their
// districts, the hangar, pause, and the results sheet that says what decided the sortie.
import { add } from './vector-math.js';
import { DISTRICTS, LANDMARKS, STRIP, districtById } from './city-of-port-vesper.js';
import { MEDAL_COUNT, MISSIONS, medalsEarned } from './missions-with-different-goals.js';
import { ENEMY_TYPES } from './pirates-and-their-minds.js';
import { WEAPONS } from './weapons-cannon-darts-net-flares.js';
import { fuelShare } from './fuel-and-damage-decisions.js';
import { turnDiscipline } from './throttle-and-turn-discipline.js';
import { KEY_CARD } from './controls-that-answer-at-every-speed.js';
import { UPGRADES, MOST_LEVELS, canBuy, costOf, isOpen, medalsHeld } from './hangar-upgrades-between-missions.js';
import { INK, LIT, TYPE, inkText } from './instruments-that-look-flown.js';
import { drawTotals, panel, project, wrapText } from './lock-brackets-and-rival-panel.js';
import { drawNewspaper } from './newspaper-headlines-after-each-mission.js';

export const NAME = 'NEON KESTREL';
export const HOOK = 'THE CITY IS THE BATTLEFIELD: EVERY TOWER IS COVER, ONE ROOFTOP IS HOME';

/** Counted from the tables that define them, so the strip cannot drift from the game. */
export const TOTALS = [
  [MISSIONS.length, 'MISSIONS'], [DISTRICTS.length, 'DISTRICTS'], [Object.keys(ENEMY_TYPES).length, 'ENEMY TYPES'],
  [Object.keys(WEAPONS).length, 'WEAPONS'], [MEDAL_COUNT, 'MEDALS'], [UPGRADES.length, 'UPGRADES'],
];

const PIN_SPOTS = {
  firstlight: [1500, 130, -1700], docks: [-520, 60, 1300], blimp: [1355, 60, -350], tram: [-95, 215, 655], mercy: [430, 180, -120],
  deadair: LANDMARKS.mast.map((v, i) => (i === 1 ? 190 : v)), alive: [-320, 320, -620], duel: [-1980, 100, 900], hotroof: [STRIP.x - 60, STRIP.y, STRIP.z], tollkeeper: [-1750, 200, 340],
};

/** Buttons drawn this frame, so a click can find the one under it. */
export function createButtons() {
  let list = [];
  return {
    clear() {
      list = [];
    },
    add(x, y, w, h, action) {
      list.push({ x, y, w, h, action });
    },
    at: (x, y) => [...list].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.action ?? null,
  };
}

function button(g, ui, x, y, w, h, text, action, { hot = false, off = false, size = 26 } = {}) {
  const over = ui.pointer[0] >= x && ui.pointer[0] <= x + w && ui.pointer[1] >= y && ui.pointer[1] <= y + h;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w - 12, y);
  g.lineTo(x + w, y + 12);
  g.lineTo(x + w, y + h);
  g.lineTo(x + 12, y + h);
  g.lineTo(x, y + h - 12);
  g.closePath();
  g.fillStyle = off ? '#2b2a38' : hot ? (over ? '#ffa24d' : '#e8701e') : over ? '#3a5570' : '#26384c';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = off ? '#55566a' : LIT.cream;
  g.lineWidth = 2;
  g.stroke();
  inkText(g, text, x + w / 2, y + h / 2 + size * 0.37, size, off ? '#8a8ba0' : '#ffffff', 'center');
  if (!off) ui.buttons.add(x, y, w, h, action);
}

function drawMedal(g, x, y, r, earned, index) {
  const gold = ['#ffc93d', '#dfe6f2', '#e08a4a'][index];
  g.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const d = k % 2 ? r * 0.52 : r;
    g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = earned ? gold : '#2d2b3a';
  g.fill();
  g.strokeStyle = earned ? INK : '#6a687c';
  g.lineWidth = Math.max(2, r * 0.14);
  g.stroke();
}

function drawPins(g, w, viewProj, book, selected, ui) {
  for (const d of DISTRICTS) {
    const p = project(viewProj, [d.x, 30, d.z], w);
    if (p) inkText(g, d.name, p.x, p.y + 34, 18, d.colour, 'center');
  }
  MISSIONS.forEach((m, i) => {
    const p = project(viewProj, PIN_SPOTS[m.id], w);
    if (!p) return;
    const open = isOpen(book, i);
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
    inkText(g, String(i + 1), p.x, y + r * 0.38, r * 1.1, '#ffffff', 'center', TYPE.head, 5);
    ui.buttons.add(p.x - 28, y - 28, 56, 70, `pick:${i}`);
  });
}

export function drawTitle(g, w, viewProj, book, ui, time) {
  drawPins(g, w, viewProj, book, -1, ui);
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

const CARD = { w: 430, y: 92, h: 606 };

/** The mission card: goal, district, threats, the medals, the crew's advice. */
export function drawMap(g, w, viewProj, book, ui, selected) {
  drawPins(g, w, viewProj, book, selected, ui);
  inkText(g, 'PORT VESPER: CHOOSE A SORTIE', 28, 56, 44, LIT.cream);
  inkText(g, `CREDITS ${book.credits}    MEDALS ${medalsHeld(book)} OF ${MEDAL_COUNT}`, 30, 88, 24, LIT.amber);
  const m = MISSIONS[selected];
  const d = districtById(m.district);
  const open = isOpen(book, selected);
  const x = w - CARD.w - 22;
  panel(g, x, CARD.y, CARD.w, CARD.h, d.colour);
  let y = CARD.y + 46;
  inkText(g, `${selected + 1}. ${m.title}`, x + 20, y, Math.min(38, 700 / m.title.length + 8), '#ffffff');
  y += 32;
  inkText(g, `DISTRICT: ${d.name}`, x + 20, y, 22, d.colour);
  inkText(g, '★'.repeat(m.stars), x + CARD.w - 20, y, 22, LIT.amber, 'right');
  const section = (label, text, colour) => {
    y += 40;
    inkText(g, label, x + 20, y, 20, colour);
    for (const t of wrapText(g, text, CARD.w - 44, 20)) {
      y += 25;
      inkText(g, t, x + 20, y, 20, LIT.cream, 'left', TYPE.body, 3);
    }
  };
  section('GOAL', m.goal, LIT.green);
  section('THREATS', m.threats, LIT.red);
  section('TALLY SAYS', m.coach, LIT.amber);
  y += 14;
  m.medals.forEach((medal, i) => {
    y += 32;
    drawMedal(g, x + 34, y - 8, 14, book.medals[m.id]?.[i], i);
    inkText(g, medal.name, x + 58, y, 20, LIT.cream);
  });
  if (book.best[m.id]) inkText(g, `BEST ${book.best[m.id]}`, x + CARD.w - 20, y, 22, LIT.teal, 'right');
  button(g, ui, x + 20, CARD.y + CARD.h - 76, CARD.w - 40, 58, open ? 'ENTER: LAUNCH' : 'WIN ANOTHER SORTIE TO OPEN', 'launch', { hot: true, off: !open, size: 28 });
  button(g, ui, 28, 726, 170, 50, 'H: HANGAR', 'hangar');
  button(g, ui, 214, 726, 170, 50, 'ESC: TITLE', 'title');
  inkText(g, 'ARROWS OR CLICK A PIN', 404, 760, 22, LIT.cream);
}

export function drawHangar(g, w, book, ui, selected) {
  inkText(g, 'THE ROOFTOP HANGAR', 28, 60, 50, LIT.orange);
  inkText(g, `CREDITS ${book.credits}`, 30, 100, 32, LIT.amber);
  const x = w - 560;
  UPGRADES.forEach((u, i) => {
    const y = 60 + i * 86;
    const level = book.upgrades[u.id];
    const full = level >= MOST_LEVELS;
    panel(g, x, y, 536, 76, i === selected ? LIT.orange : '#4b5b74');
    inkText(g, u.name, x + 18, y + 33, 27, '#ffffff');
    inkText(g, u.does, x + 18, y + 60, 18, LIT.cream, 'left', TYPE.body, 3);
    for (let k = 0; k < MOST_LEVELS; k += 1) {
      g.fillStyle = k < level ? LIT.teal : '#2d2b3a';
      g.fillRect(x + 262 + k * 34, y + 16, 28, 18);
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.strokeRect(x + 262 + k * 34, y + 16, 28, 18);
    }
    button(g, ui, x + 350, y + 13, 170, 50, full ? 'FITTED' : `BUY ${costOf(book, u)}`, `buy:${i}`, { off: !canBuy(book, u), hot: true, size: 24 });
  });
  button(g, ui, 28, 726, 230, 50, 'ESC: CITY MAP', 'map');
  inkText(g, 'UP / DOWN AND ENTER TO BUY', 280, 760, 22, LIT.cream);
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

function tile(g, x, y, w, h, label, value, colour) {
  panel(g, x, y, w, h, colour);
  g.font = `64px ${TYPE.head}`;
  const size = Math.min(64, (64 * (w - 26)) / g.measureText(value).width);
  inkText(g, value, x + w / 2, y + h - 22, size, colour, 'center');
  inkText(g, label, x + w / 2, y + 30, 23, LIT.cream, 'center');
}

function tiles(world, pay) {
  const { outcome, tally, condition } = world;
  const downed = Object.values(tally.kills).reduce((s, n) => s + n, 0);
  if (!outcome.won) return [['TIME ALOFT', `${Math.round(outcome.seconds)}s`, LIT.cream], ['FUEL LEFT', `${Math.round(fuelShare(condition) * 100)}%`, LIT.orange], ['HULL LEFT', `${Math.round(condition.hull)}%`, LIT.red]];
  return [
    ['SCORE', outcome.score.toLocaleString('en-US'), LIT.amber], ['TIME TO WIN', `${Math.round(world.wonAt)}s`, LIT.cream], ['DOWN / NETTED', `${downed} / ${tally.captures}`, LIT.red],
    ['FUEL SAVED', `${Math.round(fuelShare(condition) * 100)}%`, LIT.orange], ['HULL LEFT', `${Math.round(condition.hull)}%`, LIT.teal], ['TURN DISCIPLINE', `${Math.round(turnDiscipline(world.jet) * 100)}%`, LIT.green],
    ['LANDING BONUS', `+${outcome.bonus}`, LIT.green], ['CREDITS', `+${pay}`, LIT.amber],
  ];
}

/** The sheet after a sortie. A win leads with the paper; a loss leads with what cost it, and Retry. */
export function drawResults(g, w, world, ui, pay) {
  const { outcome, mission } = world;
  const won = outcome.won;
  g.fillStyle = won ? 'rgba(16,14,34,0.62)' : 'rgba(34,6,14,0.50)';
  g.fillRect(0, 0, w, 800);
  g.fillStyle = won ? '#1f8a5a' : '#b3182f';
  g.fillRect(0, 22, w, 132);
  g.fillStyle = INK;
  g.fillRect(0, 154, w, 6);
  g.fillRect(0, 16, w, 6);
  const title = won ? 'SORTIE WON' : outcome.crash ? 'KESTREL LOST' : 'SORTIE FAILED';
  inkText(g, title, 30, 92, 74, '#ffffff');
  inkText(g, mission.title, w - 30, 84, 44, LIT.cream, 'right');
  g.font = `38px ${TYPE.head}`;
  inkText(g, outcome.line, 30, 140, Math.min(38, (38 * (w - 60)) / g.measureText(outcome.line).width), won ? '#fff1a8' : '#ffd9d9');
  const paper = won ? { x: 34, y: 186, w: 500, h: 520 } : { x: 34, y: 196, w: 430, h: 500 };
  drawNewspaper(g, paper.x, paper.y, paper.w, paper.h, world, -0.02);
  const x0 = paper.x + paper.w + 34;
  const wide = w - x0 - 30;
  const list = tiles(world, pay);
  const across = won ? 2 : 3;
  const tw = (wide - (across - 1) * 14) / across;
  const th = won ? 92 : 118;
  list.forEach(([label, value, colour], i) => tile(g, x0 + (i % across) * (tw + 14), 190 + Math.floor(i / across) * (th + 12), tw, th, label, value, colour));
  const after = 190 + Math.ceil(list.length / across) * (th + 12);
  if (won) {
    medalsEarned(world).forEach((got, i) => {
      const x = x0 + (i + 0.5) * (wide / 3);
      drawMedal(g, x, after + 44, 32, got, i);
      inkText(g, mission.medals[i].name, x, after + 104, Math.min(20, 300 / mission.medals[i].name.length + 4), got ? LIT.cream : '#8a8ba0', 'center');
    });
    button(g, ui, w / 2 - 250, 730, 240, 54, 'ENTER: CITY MAP', 'map', { hot: true });
    button(g, ui, w / 2 + 10, 730, 240, 54, 'R: FLY IT AGAIN', 'retry');
  } else {
    inkText(g, 'NEXT TIME', x0, after + 44, 26, LIT.amber);
    wrapText(g, mission.coach, wide, 25).forEach((t, i) => inkText(g, t, x0, after + 78 + i * 31, 25, LIT.cream, 'left', TYPE.body, 4));
    button(g, ui, x0, 560, wide, 92, 'R: RETRY', 'retry', { hot: true, size: 56 });
    button(g, ui, x0, 668, wide, 46, 'ENTER: CITY MAP', 'map');
  }
}

export const pinAbove = (id) => add(PIN_SPOTS[id], [0, 40, 0]);
