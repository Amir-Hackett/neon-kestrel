// Every hangar upgrade, as the figures it changes: what it gives first, then what it costs to carry. The
// sortie flies on these figures and the hangar's cards are written from them, so a card cannot lie.

/** Each figure: the words for it, and whether it is counted ('n') or a share of the standard jet ('%'). */
const FIGURES = {
  tank: ['FUEL', '%'], thrust: ['THRUST', '%'], burner: ['BURNER PUSH', '%'], thirst: ['FUEL BURN', '%'], burnerThirst: ['BURNER FUEL', '%'],
  damage: ['DAMAGE TAKEN', '%'], turning: ['TURNING', '%'], roll: ['ROLL RATE', '%'], holds: ['PART STRENGTH', '%'], brake: ['AIR BRAKE', '%'],
  rounds: ['ROUNDS', 'n'], rate: ['FIRE RATE', '%'], punch: ['ROUND DAMAGE', '%'], darts: ['DARTS', 'n'], fins: ['DART TURNING', '%'], netReach: ['NET REACH', '%'], flares: ['FLARES', 'n'],
  lockSpeed: ['LOCK SPEED', '%'], lockReach: ['LOCK REACH', '%'], seen: ['ENEMY SIGHT', '%'], gusts: ['GUST SHOVE', '%'],
  sink: ['M/S SINK ALLOWED', 'n'], hook: ['KM/H AT THE WIRE', 'n'], crew: ['DECK CREW SPEED', '%'],
};

/** The five shelves of the hangar, in the order they stand, each with the colour its pictures are lit in. */
export const GROUPS = {
  engine: { name: 'ENGINE', colour: '#ff9a3d' },
  airframe: { name: 'AIRFRAME', colour: '#45e0d8' },
  weapons: { name: 'WEAPONS', colour: '#ff6f91' },
  electronics: { name: 'ELECTRONICS', colour: '#a9a4ff' },
  landing: { name: 'LANDING', colour: '#7df07a' },
};

/** `gives` and `costs` are for each level fitted. */
export const UPGRADES = [
  { id: 'tanks', group: 'engine', name: 'LONG TANKS', cost: 160, gives: { tank: 0.25 }, costs: { roll: -0.06 } },
  { id: 'turbines', group: 'engine', name: 'HOT TURBINES', cost: 200, gives: { thrust: 0.08 }, costs: { thirst: 0.06 } },
  { id: 'lean', group: 'engine', name: 'LEAN BURN', cost: 130, gives: { thirst: -0.14 }, costs: { thrust: -0.04 } },
  { id: 'burner', group: 'engine', name: 'BIG BURNER', cost: 150, gives: { burner: 0.3 }, costs: { burnerThirst: 0.15 } },
  { id: 'armour', group: 'airframe', name: 'HARBOUR PLATE', cost: 180, gives: { damage: -0.16 }, costs: { turning: -0.04 } },
  { id: 'flaps', group: 'airframe', name: 'COMBAT FLAPS', cost: 210, gives: { turning: 0.08 }, costs: { thrust: -0.04 } },
  { id: 'ailerons', group: 'airframe', name: 'QUICK AILERONS', cost: 90, gives: { roll: 0.2 }, costs: {} },
  { id: 'spars', group: 'airframe', name: 'DOUBLE SPARS', cost: 140, gives: { holds: 0.5 }, costs: { roll: -0.08 } },
  { id: 'darts', group: 'weapons', name: 'WIDER RAILS', cost: 220, gives: { darts: 2 }, costs: { thrust: -0.03 } },
  { id: 'fins', group: 'weapons', name: 'SHARP FINS', cost: 190, gives: { fins: 0.35 }, costs: { darts: -1 } },
  { id: 'drums', group: 'weapons', name: 'DEEP DRUMS', cost: 110, gives: { rounds: 160 }, costs: { turning: -0.02 } },
  { id: 'heavy', group: 'weapons', name: 'HEAVY ROUNDS', cost: 200, gives: { punch: 0.4 }, costs: { rate: -0.15 } },
  { id: 'nets', group: 'weapons', name: 'BIG NET', cost: 100, gives: { netReach: 0.35 }, costs: {} },
  { id: 'flares', group: 'weapons', name: 'FLARE BOX', cost: 120, gives: { flares: 3 }, costs: {} },
  { id: 'computer', group: 'electronics', name: 'LOCK COMPUTER', cost: 240, gives: { lockSpeed: 0.3 }, costs: {} },
  { id: 'scope', group: 'electronics', name: 'LONG EYE', cost: 170, gives: { lockReach: 0.2 }, costs: { lockSpeed: -0.1 } },
  { id: 'paint', group: 'electronics', name: 'DARK PAINT', cost: 180, gives: { seen: -0.14 }, costs: { lockReach: -0.06 } },
  { id: 'gyro', group: 'electronics', name: 'STORM GYRO', cost: 110, gives: { gusts: -0.3 }, costs: {} },
  { id: 'legs', group: 'landing', name: 'STRONG LEGS', cost: 90, gives: { sink: 2 }, costs: { thrust: -0.02 } },
  { id: 'hook', group: 'landing', name: 'LONG HOOK', cost: 80, gives: { hook: 25 }, costs: {} },
  { id: 'crew', group: 'landing', name: 'SECOND CREW', cost: 100, gives: { crew: 0.5 }, costs: {} },
  { id: 'brakes', group: 'landing', name: 'WIDE AIR BRAKE', cost: 80, gives: { brake: 0.5 }, costs: {} },
];
export const NO_UPGRADES = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));

/** The jet's figures with these upgrades fitted: shares start at 1, counts at 0. */
export function figuresWith(fitted) {
  const figures = Object.fromEntries(Object.entries(FIGURES).map(([id, [, kind]]) => [id, kind === '%' ? 1 : 0]));
  for (const u of UPGRADES) {
    const level = fitted[u.id] ?? 0;
    for (const changes of [u.gives, u.costs]) for (const [id, step] of Object.entries(changes)) figures[id] += step * level;
  }
  return figures;
}

/** A set of changes in words, such as '+25% FUEL'. */
export const inWords = (changes) => Object.entries(changes).map(([id, step]) => {
  const [words, kind] = FIGURES[id];
  return `${step > 0 ? '+' : ''}${kind === '%' ? `${Math.round(step * 100)}%` : step} ${words}`;
});
