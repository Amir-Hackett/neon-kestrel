// The mission board: one screen with the whole game on it. Ten missions stand on the live city map, each
// marked by what it asks for; the card beside it offers the skies to fly it under and the medals to earn;
// the hangar's shelf runs along the bottom with what has been bought alight.
import { districtById } from './city-of-port-vesper.js';
import { MEDAL_COUNT, MISSIONS, skiesOver, sortieKey } from './missions-with-different-goals.js';
import { SKIES, medalsUnder, skyCard } from './skies-that-change-the-fight.js';
import { MOST_LEVELS, SHELVES, isOpen, medalsHeld } from './hangar-upgrades-between-missions.js';
import { GROUPS, UPGRADES } from './upgrades-that-trade-one-figure-for-another.js';
import { FITTINGS, GOALS, drawPictogram, drawSkyWindow } from './pictograms-for-goals-skies-and-upgrades.js';
import { INK, LIT, TYPE, inkText } from './instruments-that-look-flown.js';
import { drawTotals, panel, project, wrapText } from './lock-brackets-and-rival-panel.js';
import { button, drawMedal } from './buttons-and-medals.js';
import { HOOK, NAME, TOTALS } from './name-hook-and-counted-totals.js';

const BAND = 104;
const SHELF = { y: 652, h: 148 };
const CARD = { w: 412, y: 114, h: 528 };
const PIN = { r: 35, apartX: 104, apartY: 112 };

/** The game's name, its one idea and its real totals, across the top. */
function drawBand(g, w) {
  g.fillStyle = 'rgba(13,10,22,0.94)';
  g.fillRect(0, 0, w, BAND);
  g.fillStyle = LIT.orange;
  g.fillRect(0, BAND - 4, w, 4);
  inkText(g, NAME, 20, 78, 78, LIT.orange, 'left', TYPE.head, 14);
  g.font = `78px ${TYPE.head}`;
  const left = 20 + g.measureText(NAME).width + 26;
  const room = w - left - 18;
  g.font = `40px ${TYPE.head}`;
  inkText(g, HOOK, left + room / 2, 44, Math.min(40, (40 * room) / g.measureText(HOOK).width), '#ffffff', 'center');
  g.save();
  g.translate(left - 22, 0);
  drawTotals(g, room / 2 + 22, 84, 27, TOTALS);
  g.restore();
}

/** Where each pin goes on the glass: over its own district, then nudged until none covers another. */
function settlePins(viewProj, spots, w, room) {
  const pins = MISSIONS.map((m) => {
    const p = project(viewProj, spots[m.id], w);
    return p ? { x: p.x, y: p.y - 46, from: p } : null;
  });
  for (let turn = 0; turn < 60; turn += 1) {
    for (const a of pins) for (const b of pins) {
      if (!a || !b || a === b) continue;
      const dx = a.x - b.x || 0.1;
      const dy = a.y - b.y || 0.1;
      const ox = PIN.apartX - Math.abs(dx);
      const oy = PIN.apartY - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) a.x += (Math.sign(dx) * ox) / 4;
      else a.y += (Math.sign(dy) * oy) / 4;
    }
    for (const p of pins) if (p) {
      p.x = Math.min(room.right, Math.max(room.left, p.x));
      p.y = Math.min(room.bottom, Math.max(room.top, p.y));
    }
  }
  return pins;
}

function drawPin(g, ui, pin, m, index, book, selected) {
  const open = isOpen(book, index);
  const on = index === selected;
  const colour = open ? districtById(m.district).colour : '#55536a';
  const { x, y, from } = pin;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(from.x, from.y);
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.stroke();
  g.strokeStyle = colour;
  g.lineWidth = 4;
  g.stroke();
  const r = on ? PIN.r + 6 : PIN.r;
  g.beginPath();
  g.arc(x, y, r + 4, 0, Math.PI * 2);
  g.fillStyle = on ? '#ffffff' : INK;
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = colour;
  g.fill();
  drawPictogram(g, GOALS, m.id, x, y, r * 0.8, open ? INK : '#24222f');
  // Under it, the skies it can be flown in: alight once won.
  const skies = skiesOver(m);
  skies.forEach((id, i) => {
    const sx = x + (i - (skies.length - 1) / 2) * 19;
    g.beginPath();
    g.arc(sx, y + r + 12, 8, 0, Math.PI * 2);
    g.fillStyle = book.medals[sortieKey(m.id, id)]?.[0] ? SKIES[id].colour : '#2a2738';
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.stroke();
    g.fill();
  });
  ui.buttons.add(x - r, y - r, r * 2, r * 2 + 20, `pick:${index}`);
}

/** The four skies as four windows; one that this mission cannot be flown under stays shut. */
function drawSkyRow(g, ui, x, y, wide, m, sky, book) {
  const all = Object.keys(SKIES);
  const each = (wide - 24) / 4;
  all.forEach((id, i) => {
    const left = x + i * (each + 8);
    const flown = skiesOver(m).includes(id);
    g.globalAlpha = flown ? 1 : 0.22;
    drawSkyWindow(g, id, left, y, each, 66);
    g.strokeStyle = id === sky ? '#ffffff' : flown ? SKIES[id].colour : '#55536a';
    g.lineWidth = id === sky ? 5 : 2;
    g.strokeRect(left, y, each, 66);
    inkText(g, SKIES[id].short, left + each / 2, y + 88, 21, id === sky ? '#ffffff' : SKIES[id].colour, 'center');
    g.globalAlpha = 1;
    if (book.medals[sortieKey(m.id, id)]?.[0]) drawMedal(g, left + each - 13, y + 14, 12, true, 0);
    if (flown) ui.buttons.add(left, y, each, 92, `sky:${id}`);
  });
}

function drawCard(g, w, ui, book, selected, sky) {
  const m = MISSIONS[selected];
  const d = districtById(m.district);
  const x = w - CARD.w - 12;
  const inner = CARD.w - 36;
  panel(g, x, CARD.y, CARD.w, CARD.h, d.colour);
  g.beginPath();
  g.arc(x + 54, CARD.y + 52, 36, 0, Math.PI * 2);
  g.fillStyle = d.colour;
  g.fill();
  drawPictogram(g, GOALS, m.id, x + 54, CARD.y + 52, 29, INK);
  g.font = `40px ${TYPE.head}`;
  inkText(g, m.title, x + 104, CARD.y + 52, Math.min(40, (40 * (inner - 92)) / g.measureText(m.title).width), '#ffffff');
  inkText(g, `${'★'.repeat(m.stars)}  ${d.name}`, x + 104, CARD.y + 82, 22, d.colour);
  let y = CARD.y + 104;
  const say = (text, colour) => {
    for (const t of wrapText(g, text, inner, 20)) {
      y += 25;
      inkText(g, t, x + 18, y, 20, colour, 'left', TYPE.body, 3);
    }
  };
  say(m.goal, LIT.cream);
  drawSkyRow(g, ui, x + 18, CARD.y + 196, inner, m, sky, book);
  y = CARD.y + 288;
  say(sky === 'clear' ? m.coach : skyCard(m, sky), sky === 'clear' ? LIT.amber : SKIES[sky].colour);
  const key = sortieKey(m.id, sky);
  medalsUnder(m, sky).forEach((medal, i) => {
    const row = CARD.y + 394 + i * 26;
    drawMedal(g, x + 32, row - 7, 13, book.medals[key]?.[i], i);
    inkText(g, medal.name, x + 54, row, 21, book.medals[key]?.[i] ? '#ffffff' : '#a5a6ba');
  });
  if (book.best[key]) inkText(g, `BEST ${book.best[key].toLocaleString('en-US')}`, x + CARD.w - 18, CARD.y + 394, 24, LIT.teal, 'right');
  const open = isOpen(book, selected);
  button(g, ui, x + 18, CARD.y + CARD.h - 66, inner, 54, open ? 'ENTER: LAUNCH' : 'WIN ANOTHER SORTIE TO OPEN', 'launch', { hot: true, off: !open, size: open ? 32 : 24 });
}

/** The hangar along the bottom: every upgrade on its shelf, group by group. */
function drawShelf(g, w, ui, book) {
  g.fillStyle = 'rgba(13,10,22,0.94)';
  g.fillRect(0, SHELF.y, w, SHELF.h);
  g.fillStyle = LIT.orange;
  g.fillRect(0, SHELF.y, w, 4);
  inkText(g, 'MEDALS', 20, SHELF.y + 38, 24, LIT.cream);
  inkText(g, `${medalsHeld(book)} OF ${MEDAL_COUNT}`, 108, SHELF.y + 40, 34, LIT.amber);
  inkText(g, 'CREDITS', 20, SHELF.y + 76, 24, LIT.cream);
  inkText(g, String(book.credits), 108, SHELF.y + 78, 34, LIT.amber);
  button(g, ui, 18, SHELF.y + 92, 122, 44, 'H: HANGAR', 'hangar', { size: 21 });
  button(g, ui, 148, SHELF.y + 92, 112, 44, 'ESC: TITLE', 'title', { size: 21 });
  // Two rows of pictures, group beside group.
  const across = SHELVES.map(([, places]) => Math.ceil(places.length / 2));
  const gap = 14;
  const each = (w - 280 - 12 - gap * (SHELVES.length - 1)) / across.reduce((a, b) => a + b, 0);
  let x = 280;
  SHELVES.forEach(([group, places], s) => {
    inkText(g, GROUPS[group].name, x + (across[s] * each) / 2, SHELF.y + 25, 20, GROUPS[group].colour, 'center');
    places.forEach((i, k) => drawFitting(g, ui, i, book, x + (k % across[s]) * each + 3, SHELF.y + 33 + Math.floor(k / across[s]) * 55, each - 6, 51));
    x += across[s] * each + gap;
  });
}

/** One upgrade as a picture on a tile: in its group's full colour once fitted, with a pip for each level. */
export function drawFitting(g, ui, index, book, x, y, wide, high, chosen = false) {
  const u = UPGRADES[index];
  const { colour } = GROUPS[u.group];
  const level = book.upgrades[u.id] ?? 0;
  g.fillStyle = level ? colour : '#1c1929';
  g.fillRect(x, y, wide, high);
  g.strokeStyle = chosen ? '#ffffff' : level ? INK : '#4a4860';
  g.lineWidth = chosen ? 5 : 2;
  g.strokeRect(x, y, wide, high);
  const r = Math.min(high * 0.42, wide * 0.36);
  drawPictogram(g, FITTINGS, u.id, x + wide / 2 - 8, y + high / 2, r, level ? INK : colour);
  for (let k = 0; k < MOST_LEVELS; k += 1) {
    g.beginPath();
    g.arc(x + wide - 11, y + high / 2 + (0.5 - k) * 20, 6, 0, Math.PI * 2);
    g.fillStyle = k < level ? '#ffffff' : level ? 'rgba(13,10,22,0.45)' : '#3a3752';
    g.fill();
  }
  ui.buttons.add(x, y, wide, high, `shelf:${index}`);
}

export function drawMissionBoard(g, w, viewProj, spots, book, ui, selected, sky) {
  const room = { left: 52, right: w - CARD.w - 64, top: BAND + 50, bottom: SHELF.y - 66 };
  const pins = settlePins(viewProj, spots, w, room);
  // The chosen pin is drawn last, so it lies on top.
  const order = MISSIONS.map((_, i) => i).filter((i) => pins[i]).sort((a, b) => (a === selected) - (b === selected));
  for (const i of order) drawPin(g, ui, pins[i], MISSIONS[i], i, book, selected);
  inkText(g, 'ARROWS: SORTIE AND SKY', 16, SHELF.y - 14, 20, LIT.cream);
  drawBand(g, w);
  drawCard(g, w, ui, book, selected, sky);
  drawShelf(g, w, ui, book);
}
