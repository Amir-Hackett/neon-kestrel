// The game's name, the one idea it is built on, and its totals. Every total is counted from the table
// that defines it, so what the title claims cannot drift from what the game holds.
import { MEDAL_COUNT, SORTIES } from './missions-with-different-goals.js';
import { ENEMY_TYPES } from './pirates-and-their-minds.js';
import { WEAPONS } from './weapons-cannon-darts-net-flares.js';
import { UPGRADES } from './upgrades-that-trade-one-figure-for-another.js';

export const NAME = 'NEON KESTREL';
export const HOOK = 'THE CITY IS THE BATTLEFIELD: EVERY TOWER IS COVER, ONE ROOFTOP IS HOME';

export const TOTALS = [
  [SORTIES.length, 'SORTIES, EVERY ONE FLOWN TO A WIN'], [Object.keys(ENEMY_TYPES).length, 'ENEMY TYPES'],
  [Object.keys(WEAPONS).length, 'WEAPONS'], [MEDAL_COUNT, 'MEDALS'], [UPGRADES.length, 'UPGRADES'],
];
