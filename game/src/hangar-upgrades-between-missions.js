// The hangar: credits earned in the air buy seven upgrades, two levels each. Progress, medals and best
// scores are kept in this browser; with storage off the game plays the same and forgets.
import { MISSIONS, SORTIES, sortieKey } from './missions-with-different-goals.js';
import { medalsUnder } from './skies-that-change-the-fight.js';
import { NO_UPGRADES } from './one-sortie-from-launch-to-verdict.js';

export const UPGRADES = [
  { id: 'tanks', name: 'LONG TANKS', does: '+25% fuel a level', cost: 160 },
  { id: 'armour', name: 'HARBOUR PLATE', does: '-16% damage a level', cost: 180 },
  { id: 'turbines', name: 'HOT TURBINES', does: '+8% thrust a level', cost: 200 },
  { id: 'darts', name: 'WIDER RAILS', does: '+2 darts a level', cost: 220 },
  { id: 'nets', name: 'BIG NET', does: '+35% net reach a level', cost: 140 },
  { id: 'flares', name: 'FLARE BOX', does: '+3 flares a level', cost: 120 },
  { id: 'computer', name: 'LOCK COMPUTER', does: '+30% lock speed a level', cost: 240 },
];
export const MOST_LEVELS = 2;
const KEY = 'neon-kestrel.logbook';
const FREE_AT_FIRST = 4;

export function openLogbook() {
  const book = { credits: 0, upgrades: { ...NO_UPGRADES }, best: {}, medals: {}, wins: [] };
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    if (kept && typeof kept === 'object') {
      book.credits = Number(kept.credits) || 0;
      for (const u of UPGRADES) book.upgrades[u.id] = Math.min(MOST_LEVELS, Math.max(0, Math.floor(Number(kept.upgrades?.[u.id]) || 0)));
      for (const { key, mission, sky } of SORTIES) {
        book.best[key] = Number(kept.best?.[key]) || 0;
        book.medals[key] = medalsUnder(mission, sky).map((_, i) => kept.medals?.[key]?.[i] === true);
      }
      book.wins = MISSIONS.map((m) => m.id).filter((id) => kept.wins?.includes?.(id));
    }
  } catch {
    // No storage, or a torn page: start a fresh logbook.
  }
  return book;
}

export function saveLogbook(book) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    // Storage is off: this visit's progress lasts this visit.
  }
}

export const costOf = (book, u) => u.cost * (book.upgrades[u.id] + 1);
export const canBuy = (book, u) => book.upgrades[u.id] < MOST_LEVELS && book.credits >= costOf(book, u);

export function buyUpgrade(book, u) {
  if (!canBuy(book, u)) return false;
  book.credits -= costOf(book, u);
  book.upgrades[u.id] += 1;
  saveLogbook(book);
  return true;
}

/** Four sorties are open from the start; every win opens the next. */
export const isOpen = (book, index) => index < FREE_AT_FIRST + book.wins.length || book.wins.includes(MISSIONS[index].id);

/** Write a finished sortie into the book; returns the credits it paid. */
export function logSortie(book, world, medals) {
  const { outcome, mission } = world;
  const pay = outcome.won ? Math.round(outcome.score / 10) : Math.round(outcome.score / 30);
  const key = sortieKey(mission.id, world.sky.id);
  book.credits += pay;
  if (outcome.won) {
    if (!book.wins.includes(mission.id)) book.wins.push(mission.id);
    book.best[key] = Math.max(book.best[key] ?? 0, outcome.score);
    book.medals[key] = medals.map((m, i) => m || book.medals[key]?.[i] === true);
  }
  saveLogbook(book);
  return pay;
}
export const medalsHeld = (book) => Object.values(book.medals).flat().filter(Boolean).length;
