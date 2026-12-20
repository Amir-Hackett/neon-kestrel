// Ten sorties, ten different goals: thread rings, guard depots, tag without killing, catch a falling
// tram, escort, demolish, capture alive, duel, land under fire, bring down the boss. Each row owns its
// card, its setup, its win and loss rules, its three medals and the line that says what decided it.
import { add, distance, distanceToSegment, flatDistance, headingVector, scale, sub, normalize } from './vector-math.js';
import { LANDMARKS, STRIP, surfaceAt } from './city-of-port-vesper.js';
import { createPirate, steer } from './pirates-and-their-minds.js';
import { AVENUE, createShrike } from './shrike-the-rival-ace.js';
import { turnDiscipline } from './throttle-and-turn-discipline.js';
import { fuelShare } from './fuel-and-damage-decisions.js';
import { failPart } from './damage-by-part-and-how-it-flies.js';
import { DISCIPLINE, creditNerve } from './turn-discipline-that-pays.js';
import { SKIES, medalsUnder } from './skies-that-change-the-fight.js';

const living = (world, type) => world.enemies.filter((e) => e.type === type && e.hp > 0);

/** Something to protect: it has a name, a hull and can be lost. */
function ward(name, pos, hp, radius, kind, more = {}) {
  return { name, pos: [...pos], hp, maxHp: hp, radius, kind, fwd: [0, 0, -1], up: [0, 1, 0], velocity: [0, 0, 0], speed: 0, falling: false, ...more };
}

function glider(world, pos, more = {}) {
  world.enemies.push(createPirate('glider', pos, [0, 0, 1], more));
}

/** The next ring of a course; flying through it lights the one after. */
function stepRings(world) {
  const ring = world.rings.find((r) => !r.passed);
  if (!ring) return;
  const to = sub(world.jet.pos, ring.pos);
  const through = Math.abs(to[0] * ring.normal[0] + to[1] * ring.normal[1] + to[2] * ring.normal[2]);
  if (Math.hypot(...to) < ring.radius && through < 12) {
    ring.passed = true;
    world.award(50);
    creditNerve(world, DISCIPLINE.ring, 'RING THREADED');
    world.emit('ring', { pos: ring.pos, left: world.rings.filter((r) => !r.passed).length });
  }
}

const won = { name: 'OBJECTIVE', test: () => true };
const homeMedal = { name: 'HOME ON THE WIRE', test: (w) => w.landing !== null };
const unhurt = { name: 'HARDLY A SCRATCH', test: (w) => w.condition.hull >= 85 };
const thrifty = { name: 'FUEL TO SPARE', test: (w) => fuelShare(w.condition) >= 0.5 };
const disciplined = { name: 'CORNER MASTER', test: (w) => turnDiscipline(w.jet) >= 0.6 && w.jet.hardTurnTime > 4 };
const within = (seconds) => ({ name: `UNDER ${seconds} SECONDS`, test: (w) => w.wonAt <= seconds });

export const MISSIONS = [
  {
    id: 'firstlight', title: 'FIRST LIGHT', district: 'heights', clock: 210, stars: 1,
    goal: 'Thread 8 neon rings, then land on the rooftop.', threats: 'Towers, the clock',
    coach: 'Wide avenue, tight clock. Ease off before each turn.',
    medals: [won, within(120), disciplined],
    // Nobody shoots here, so the dark would change nothing.
    unarmed: true, notUnder: ['night'],
    setup(world) {
      const course = [[560, 150, -1330, 270], [355, 120, -940, 180], [355, 92, -480, 180], [355, 84, 20, 180], [560, 70, 470, 90], [1130, 66, 480, 60], [1355, 52, 40, 0], [1355, 74, -560, 0]];
      world.rings = course.map(([x, y, z, h]) => ({ pos: [x, y, z], normal: headingVector(h), radius: 32, passed: false }));
    },
    step(world) {
      stepRings(world);
      if (world.rings.every((r) => r.passed) && !world.mustLand) {
        world.mustLand = true;
        world.say('wren', 'That was the last ring. Gear down, rooftop ahead.');
      }
    },
    objective: (w) => (w.mustLand ? 'LAND ON THE ROOFTOP STRIP' : `RINGS ${w.rings.filter((r) => r.passed).length} OF ${w.rings.length}`),
    landed: (world) => world.mustLand && world.win('EIGHT RINGS AND A WIRE: THE KESTREL IS FIT TO FLY'),
    marker: (w) => w.rings.find((r) => !r.passed)?.pos,
    late: 'THE SUN SET BEFORE THE LAST RING',
  },
  {
    id: 'docks', title: 'DRONES OVER THE DOCKS', district: 'docks', clock: 240, stars: 1,
    goal: 'Down 8 tick drones before they drain two fuel depots.', threats: 'Tick drones in two waves',
    coach: 'They latch on and drink. Cannon first, save darts for the second wave.',
    medals: [won, { name: 'NOT A DROP SPILT', test: (w) => w.wards.every((d) => d.hp > 0) }, thrifty],
    // Tick drones carry no guns: there is nobody to hide from in the dark.
    notUnder: ['night'],
    setup(world) {
      world.wards = LANDMARKS.depots.map((p, i) => ward(`DEPOT ${i + 1}`, add(p, [0, 34, 0]), 100, 30, 'depot'));
      world.wave = 1;
      for (let i = 0; i < 4; i += 1) world.enemies.push(createPirate('drone', [-1900 - i * 60, 130 + i * 12, 1000 + i * 50], [1, 0, 0], { prey: world.wards[i % 2] }));
    },
    step(world) {
      if (world.wave === 1 && (living(world, 'drone').length <= 1 || world.time > 55)) {
        world.wave = 2;
        for (let i = 0; i < 4; i += 1) world.enemies.push(createPirate('drone', [900 + i * 70, 140, 1900 - i * 60], [-1, 0, 0], { prey: world.wards[2 - (i % 2)] }));
        world.say('tally', 'Second wave, four more from the south-east!');
      }
      const burnt = world.wards.filter((d) => d.hp <= 0).length;
      if (burnt >= 2) world.lose('TWO DEPOTS DRAINED: THE DOCKS WENT DARK');
      else if (world.wave === 2 && living(world, 'drone').length === 0) world.win(`EIGHT DRONES DOWN, ${3 - burnt} DEPOTS STILL STANDING`);
    },
    objective: (w) => `DRONES LEFT ${living(w, 'drone').length + (w.wave === 1 ? 4 : 0)}`,
  },
  {
    id: 'blimp', title: 'THE QUIET BLIMP', district: 'canals', clock: 230, stars: 2,
    goal: 'Net a tracker onto the smuggler blimp, then shadow it 12 seconds.', threats: '2 rotor-gliders. Never shoot the blimp',
    coach: 'Nets, not bullets. Throttle right back or you will overshoot her.',
    medals: [won, unhurt, homeMedal],
    setup(world) {
      const blimp = createPirate('blimp', [1990, 96, -860], [-1, 0, 0], { tagOnly: true });
      blimp.route = [[1355, 92, -700], [1355, 88, 40], [900, 92, 420], [-600, 110, 660], [-2700, 130, 720]];
      world.blimp = blimp;
      world.enemies.push(blimp);
      for (const s of [-1, 1]) glider(world, [1700 + s * 160, 130, -560], { prey: null, post: [1400, 130, -300 + s * 200] });
      world.shadow = 0;
    },
    step(world, dt) {
      const b = world.blimp;
      if (b.hp <= 0) return world.lose('THE BLIMP WENT DOWN, AND THE TRAIL WITH IT');
      if (b.pos[0] < -2300) return world.lose('THE BLIMP SLIPPED OUT TO SEA UNTAGGED');
      if (b.tagged && distance(b.pos, world.jet.pos) < 520) world.shadow += dt;
      if (world.shadow >= 12) world.win('ONE QUIET NET: THE BLIMP LED US STRAIGHT TO THE GANG');
      return undefined;
    },
    objective: (w) => (w.blimp.tagged ? `SHADOW HER: ${Math.max(0, 12 - w.shadow).toFixed(0)} SECONDS, INSIDE 500 M` : 'NET A TRACKER ONTO THE BLIMP'),
    marker: (w) => w.blimp.pos,
  },
  {
    id: 'tram', title: 'SAVE TRAM 9', district: 'span', clock: 200, stars: 2,
    goal: 'Snap 3 cables pulling Tram 9 off the bridge, then net it as it falls.', threats: '3 winch tugs, 2 gliders',
    coach: 'Shoot the tugs or the cables, never the tram. Keep one net.',
    medals: [won, { name: 'NOT A WINDOW BROKEN', test: (w) => w.tram.hp >= 90 }, within(90)],
    setup(world) {
      world.tram = ward('TRAM 9', [-60, 150, 655], 100, 9, 'tram', { home: [-60, 150, 655] });
      world.wards = [world.tram];
      world.slide = 0;
      world.cables = [[95, 48, -62], [120, 40, 0], [95, 48, 62]].map((off) => {
        const tug = createPirate('tug', add(world.tram.pos, off), [1, 0, 0], { off });
        world.enemies.push(tug);
        return { tug, snapped: false };
      });
      glider(world, [420, 190, 520], { post: [260, 190, 560] });
      glider(world, [420, 190, 820], { post: [260, 190, 780] });
    },
    step(world, dt) {
      const tram = world.tram;
      for (const c of world.cables) {
        if (c.snapped) continue;
        const cut = world.shots.some((s) => s.friendly && distanceToSegment(s.pos, c.tug.pos, tram.pos) < 5 && distance(s.pos, tram.pos) > 12);
        if (cut || c.tug.hp <= 0) {
          c.snapped = true;
          if (c.tug.hp > 0) c.tug.mind = (e, w, t) => steer(e, [3000, 400, e.pos[2]], t, 70, 0.8);
          world.emit('cable', { pos: c.tug.pos, left: world.cables.filter((k) => !k.snapped).length });
        }
      }
      const holding = world.cables.filter((c) => !c.snapped);
      if (tram.hp <= 0) return world.lose('TRAM 9 WAS SHOT OUT OF THE AIR');
      if (holding.length > 0) {
        world.slide += (dt * holding.length) / 300;
        tram.pos = add(tram.home, [world.slide * 150, -world.slide * 26 + Math.sin(world.time * 1.4) * 1.2, 0]);
        for (const c of holding) if (c.tug.hp > 0) c.tug.pos = add(tram.pos, c.tug.off);
        if (world.slide >= 1) world.lose('THREE CABLES HELD: TRAM 9 WAS CARRIED OFF');
      } else if (!tram.falling && !world.missionWon) {
        tram.falling = true;
        world.emit('falling', { ward: tram });
      } else if (tram.falling) {
        tram.velocity = [0, -7.5, 0];
        tram.pos = add(tram.pos, scale(tram.velocity, dt));
        if (tram.pos[1] < 5) world.lose('TRAM 9 HIT THE HARBOUR ONE NET TOO LATE');
      }
      return undefined;
    },
    caught(world) {
      world.tram.falling = false;
      world.tram.netted = true;
      world.win(`THE NET SHOT THAT SAVED TRAM 9, ${Math.round(world.tram.pos[1])} METRES UP`);
    },
    objective: (w) => (w.tram.falling ? 'TRAM 9 IS FALLING: NET IT (E)' : `CABLES LEFT ${w.cables.filter((c) => !c.snapped).length}, TRAM ${Math.round(w.slide * 100)}% GONE`),
    marker: (w) => w.tram.pos,
  },
  {
    id: 'mercy', title: 'MERCY FLIGHT', district: 'glass', clock: 260, stars: 2,
    goal: 'Escort the medical flight through the tower canyons to St Brannock.', threats: '3 waves of rotor-gliders',
    coach: 'Stay close and slow. They want the medic, not us.',
    medals: [won, { name: 'SMOOTH RIDE', test: (w) => w.medic.hp >= w.medic.maxHp * 0.6 }, disciplined],
    setup(world) {
      world.medic = ward('MERCY TWO', [-1300, 130, 430], 240, 9, 'medic', { speed: 38 });
      world.wards = [world.medic];
      world.route = [[-985, 118, 170], [-545, 112, 90], [-545, 108, -725], [-95, 108, -725], [-95, 108, -275], [355, 104, -275], [355, 100, -50], [515, 90, -50]];
      world.legs = world.route.length;
      world.wavesSent = 0;
    },
    step(world, dt) {
      const m = world.medic;
      if (m.hp <= 0) return world.lose('MERCY TWO WENT DOWN SHORT OF THE HOSPITAL');
      if (flatDistance(m.pos, world.route[0]) < 26) world.route.shift();
      if (world.route.length === 0) return world.win(`MERCY TWO LANDED WITH ${Math.round((m.hp / m.maxHp) * 100)}% HULL AND A HEARTBEAT ABOARD`);
      steer(m, world.route[0], dt, 38, 0.9);
      const done = world.legs - world.route.length;
      if (done >= [1, 3, 5][world.wavesSent]) {
        world.wavesSent += 1;
        for (const s of [-1, 0, 1].slice(0, world.wavesSent === 1 ? 2 : 3)) glider(world, add(world.route[Math.min(1, world.route.length - 1)], [s * 60, 130, 120]), { prey: m });
        world.say('tally', `Wave ${world.wavesSent} of 3, going for the medic!`);
      }
      return undefined;
    },
    objective: (w) => `MERCY TWO ${Math.round((w.medic.hp / w.medic.maxHp) * 100)}% HULL, ${w.route.length} TURNS TO GO`,
    marker: (w) => w.medic.pos,
  },
  {
    id: 'deadair', title: 'DEAD AIR', district: 'yards', clock: 240, stars: 2,
    goal: "Knock the 3 relay dishes off the pirates' radio mast.", threats: '4 flak cars, 2 rotor-gliders',
    coach: 'Come in low behind the sheds. Flak cannot shoot through a roof.',
    medals: [won, unhurt, { name: 'SILENCED THE GUNS', test: (w) => (w.tally.kills.flak ?? 0) >= 2 }],
    setup(world) {
      const [x, , z] = LANDMARKS.mast;
      for (const [dx, y, dz] of [[22, 100, 0], [-22, 136, 6], [6, 172, 22]]) {
        world.enemies.push({ ...createPirate('flak', [x + dx, y, z + dz], normalize([dx, 0, dz])), type: 'dish', name: 'RELAY DISH', hp: 70, maxHp: 70, radius: 11, size: 2.2, mind() {} });
      }
      for (const [dx, dz] of [[230, 130], [-250, 90], [190, -220], [-180, -240]]) {
        world.enemies.push(createPirate('flak', [x + dx, surfaceAt(x + dx, z + dz) + 8.6, z + dz], [1, 0, 0]));
      }
      for (const s of [-1, 1]) glider(world, [x + s * 260, 180, z - 300], { post: [x + s * 200, 190, z] });
    },
    step(world) {
      const left = living(world, 'dish').length;
      if (left === 0) world.win('THREE DISHES IN THE GRAVEL: THE PIRATES ARE OFF THE AIR');
    },
    objective: (w) => `RELAY DISHES LEFT ${living(w, 'dish').length}`,
    marker: (w) => living(w, 'dish')[0]?.pos,
    late: 'THE PIRATES FINISHED THEIR BROADCAST',
  },
  {
    id: 'alive', title: 'TAKE THEM ALIVE', district: 'glass', clock: 260, stars: 2,
    goal: 'Net 3 of 5 rotor-glider pilots. Dead pirates tell no tales.', threats: '5 rotor-gliders among the towers',
    coach: 'Four nets for three pilots. The rooftop has more if you miss.',
    medals: [won, { name: 'CLEAN HANDS', test: (w) => (w.tally.kills.glider ?? 0) === 0 }, homeMedal],
    setup(world) {
      for (const [x, z] of [[-545, -725], [-95, -275], [355, -725], [-95, -1140], [355, 60]]) glider(world, [x, 210, z], { post: [x, 215, z], shy: true });
    },
    step(world) {
      const caught = world.tally.captures;
      if (caught >= 3) world.win(`THREE PILOTS IN NETS, ${world.tally.kills.glider ?? 0} LOST`);
      else if (living(world, 'glider').length + caught < 3) world.lose('TOO MANY SHOT DOWN: NOBODY LEFT TO QUESTION');
    },
    objective: (w) => `PILOTS NETTED ${w.tally.captures} OF 3`,
  },
  {
    id: 'duel', title: "SHRIKE'S CHALLENGE", district: 'glass', clock: 300, stars: 3,
    goal: 'She jumps you on the way home, holed and nearly dry. Chase her or refuel first, then beat her.', threats: 'Shrike: guns, missiles, flares',
    coach: 'Read her panel. She says what she is about to do. Towers break her missiles.',
    medals: [won, unhurt, disciplined],
    setup(world) {
      world.rival = createShrike([AVENUE.x, AVENUE.y + 4, -1010], [0, 0, 1], { hp: 2300, maxHp: 2300, flares: 6, move: 'lead', moveLeft: 14 });
      world.enemies.push(world.rival);
      Object.assign(world.jet, { pos: [AVENUE.x, AVENUE.y + 12, -1270], fwd: [0, 0, 1], up: [0, 1, 0], speed: 124 });
      // The last fight left its marks: the right wing is holed, and already trimmed so she flies straight.
      failPart(world, 'wingR');
      world.condition.parts.wingR.answer = 1;
      world.condition.hull = 62;
      world.condition.fuel = world.condition.fuelMax * 0.18;
      world.rings = [-620, -60, 560].map((z, i) => ({ pos: [AVENUE.x, AVENUE.y - i * 2, z], normal: headingVector(180), radius: 34, passed: false }));
      // Captain Brack has come to watch. The Tollkeeper hangs back out of the fight, over the bridge.
      world.enemies.push(createPirate('airship', [-350, 268, 1100], [-1, 0, 0.12], { lockable: false, armoured: true, route: [] }));
    },
    step(world) {
      stepRings(world);
      if (world.rival.hp <= 0) world.win(`SHRIKE BEATEN WITH ${world.tally.dartsHit} DARTS AND ${world.tally.shotsHit} ROUNDS HOME`);
    },
    objective: (w) => `BEAT SHRIKE, HER HULL ${Math.max(0, Math.round((w.rival.hp / w.rival.maxHp) * 100))}%`,
    marker: (w) => (w.rival.move === 'lead' ? w.rings.find((r) => !r.passed && r.pos[2] > w.jet.pos[2])?.pos : null) ?? w.rival.pos,
    late: 'SHRIKE GOT BORED AND FLEW HOME UNBEATEN',
  },
  {
    id: 'hotroof', title: 'HOT ROOFTOP', district: 'heights', clock: 170, stars: 3,
    goal: 'Holed and low on fuel, land on the rooftop strip under fire.', threats: 'Shrike, 3 rotor-gliders, dry tanks',
    coach: 'One pass, maybe two. Fight or land, you cannot afford both.',
    medals: [won, { name: 'THREAD THE NEEDLE', test: (w) => (w.landing?.score ?? 0) > 0.75 }, { name: 'SWEPT THE ROOF', test: (w) => w.tally.points >= 450 }],
    setup(world) {
      Object.assign(world.jet, { pos: [3250, 330, -1290], fwd: [-1, 0, 0], speed: 124 });
      world.condition.fuel = world.condition.fuelMax * 0.27;
      world.condition.hull = 62;
      world.mustLand = true;
      const roof = ward('THE ROOFTOP', [STRIP.x, STRIP.y + 8, STRIP.z], 260, 24, 'roof');
      world.wards = [roof];
      world.rival = createShrike([2350, 300, -1150], [1, 0, 0], { prize: roof, prizeName: 'THE ROOFTOP' });
      world.rival.move = 'climb';
      world.enemies.push(world.rival);
      for (const [x, z] of [[1700, -1180], [1500, -1500], [820, -1240]]) glider(world, [x, 205, z], { post: [x, 205, z] });
    },
    step(world) {
      if (world.wards[0].hp <= 0) world.lose('THE ROOFTOP BURNED: NOWHERE LEFT TO LAND');
    },
    objective: (w) => `LAND ON THE ROOFTOP, STRIP ${Math.round((w.wards[0].hp / w.wards[0].maxHp) * 100)}% INTACT`,
    landed: (world) => world.win(`DOWN UNDER FIRE WITH ${Math.round(fuelShare(world.condition) * 100)}% FUEL LEFT`),
    late: 'THE GANG HELD THE ROOFTOP',
  },
  {
    id: 'tollkeeper', title: 'THE TOLLKEEPER', district: 'mouth', clock: 460, stars: 3,
    goal: 'Stop the boss airship before it reaches City Hall.', threats: '4 engines, 3 gun decks, missiles, 2 gliders',
    coach: 'Hug her flank: too close for her missiles. Engines first, then the vault opens.',
    medals: [won, { name: 'ENGINE SURGEON', test: (w) => w.wonAt <= 200 }, homeMedal],
    setup(world) {
      // She noses up the west face of the Glass Mile, close enough to light its windows, with a lane
      // left open on either flank for a jet; then she climbs over the roofs to City Hall.
      const ship = createPirate('airship', [-1120, 222, 560], [0, 0, -1], { lockable: false, armoured: true });
      ship.route = [[-1120, 222, -420],[-1010, 330, -860], [LANDMARKS.cityHall[0], 470, LANDMARKS.cityHall[2]]];
      world.ship = ship;
      world.enemies.push(ship);
      Object.assign(world.jet, { pos: [-1240, 250, 1330], fwd: [0, 0, -1], up: [0, 1, 0], speed: 120 });
      const part = (kind, name, offset, hp, radius, more = {}) => world.enemies.push({ ...createPirate('airship', ship.pos), part: kind, name, offset: scale(offset, ship.size), hp, maxHp: hp, radius, halfLength: 0, mount: ship, ...more });
      for (const [x, z] of [[-46, -48], [46, -48], [-46, 44], [46, 44]]) part('engine', 'TOLL ENGINE', [x, -10, z], 110, 14);
      for (const [y, z] of [[-44, -56], [-44, 34], [38, -10]]) part('gun', 'GUN DECK', [0, y, z], 70, 13);
      part('vault', 'THE TOLL VAULT', [0, -50, -10], 130, 17, { lockable: false, armoured: true });
      world.vault = world.enemies[world.enemies.length - 1];
      for (const s of [-1, 1]) glider(world, [-1200 + s * 150, 270, 760], { prey: null });
    },
    step(world) {
      const engines = world.enemies.filter((e) => e.part === 'engine').length;
      if (engines === 0 && world.vault.armoured) {
        Object.assign(world.vault, { armoured: false, lockable: true });
        world.say('tally', 'All four engines dead. The vault doors are open!');
      }
      world.enginesLeft = engines;
      if (world.vault.hp <= 0) {
        world.ship.hp = 0;
        world.enemies = world.enemies.filter((e) => e !== world.ship && e.mount !== world.ship);
        world.emit('bossDown', { pos: world.ship.pos });
        world.win('FOUR ENGINES, ONE VAULT: THE TOLLKEEPER PAID UP');
      } else if (world.ship.route.length === 1 && flatDistance(world.ship.pos, world.ship.route[0]) < 170) world.lose('THE TOLLKEEPER REACHED CITY HALL');
    },
    objective: (w) => (w.vault.armoured ? `TOLL ENGINES LEFT ${w.enginesLeft ?? 4}` : `OPEN VAULT ${Math.max(0, Math.round((w.vault.hp / w.vault.maxHp) * 100))}%`),
    marker: (w) => w.ship.pos,
    late: 'THE CITY PAID THE TOLL',
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];

/** The skies a mission can be flown under; a mission leaves out one that would change nothing in it. */
export const skiesOver = (mission) => Object.keys(SKIES).filter((id) => !mission.notUnder?.includes(id));
/** Every sortie there is: a mission under a sky. Each is flown to a win by the play-tests. */
export const SORTIES = MISSIONS.flatMap((mission) => skiesOver(mission).map((sky) => ({ key: sortieKey(mission.id, sky), mission, sky })));
/** Where a sortie's medals and best score are kept; at dusk that is simply the mission's id. */
export function sortieKey(missionId, sky) {
  return sky === 'clear' ? missionId : `${missionId}.${sky}`;
}
export const MEDAL_COUNT = SORTIES.reduce((n, s) => n + medalsUnder(s.mission, s.sky).length, 0);

/** Which of this sortie's medals were earned. */
export const medalsEarned = (world) => medalsUnder(world.mission, world.sky.id).map((m) => world.outcome?.won === true && m.test(world));
