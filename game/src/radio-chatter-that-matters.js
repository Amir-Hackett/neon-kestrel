// The radio: short lines from the two in the Kestrel, Harbour Control and the pirates, each said when
// the thing it is about happens. An urgent line cuts in; a chatty one waits or is dropped.
const LINES = {
  launch: [['wren', 'Catapult clear. Kestrel is flying.'], ['tally', 'Strapped in, snacks secured. Go, go!']],
  relaunch: [['tally', 'Full tanks, fresh darts. Where were we?']],
  kill: [['tally', 'Splash one! Mind the pieces.'], ['wren', 'That one is done.'], ['tally', 'Scratch another paint job!']],
  netted: [['tally', 'Got one gift-wrapped!'], ['wren', 'Net away, and a pilot who can talk.']],
  tagged: [['tally', 'Tracker is on her. Now be a shadow.']],
  cable: [['tally', 'Cable gone! Keep cutting!'], ['wren', 'Snapped it. Next.']],
  falling: [['tally', 'TRAM 9 IS FALLING! Net, Wren, NET!']],
  caught: [['wren', 'Net is holding. Tram 9, sit tight.']],
  wardHalf: [['dove', 'Kestrel, they cannot take much more!']],
  wardLost: [['dove', 'We lost one. Do not lose the rest.']],
  enemyMissile: [['tally', 'Missile! Flares, or put a tower between us!'], ['tally', 'Smoke in the air! F for flares!']],
  coverSaved: [['wren', 'The tower took that one for us.']],
  lockBroken: [['tally', 'Lock broken! I love that building.'], ['wren', 'It lost us behind the tower.']],
  bingo: [['tally', 'Bingo fuel, Wren. The rooftop is the only pump in town.']],
  fuelOut: [['wren', 'Both engines out. We are a glider now.']],
  hurt: [['wren', 'She is answering late. We are hurt.'], ['tally', 'Half my panel just went dark!']],
  scrape: [['tally', 'That was a BUILDING, Wren!']],
  landed: [['dove', 'Kestrel on the wire. Crew is running.']],
  won: [['dove', 'That did it, Kestrel. Bring her home.']],
  nearMiss: [['tally', 'That one parted my hair!'], ['wren', 'Missed. Her turn to worry.']],
  lit: [['tally', 'Searchlight on us! Turn hard, lose it!'], ['wren', 'They see us. No tower will help until we are dark.']],
  glowing: [['tally', 'Burner off! They can see us from the moon!']],
  lightning: [['tally', 'There they are! Lock, lock, lock!'], ['wren', 'I see them. Two seconds.']],
  gust: [['tally', 'Wind! Hold her off the walls!']],
  rivalSlide: [['tally', 'She is sideways! Shoot her!'], ['shrike', 'Catch this one!'], ['shrike', 'Boo.']],
  crashTower: [['tally', 'Eject! That tower did not move one inch!']],
  crashStreet: [['tally', 'Out, out! We just parked on the tram stop!']],
  crashWater: [['wren', 'Ejecting! Can you swim, Tally?']],
  crashFuel: [['wren', 'No fuel, no noise. Canopy off, Tally. Now.']],
  crashShot: [['tally', 'She is spinning! Pull the handle, Wren, PULL IT!']],
  crashRoof: [['dove', 'Crash crew to the roof! I see two chutes.']],
  crashPirate: [['tally', 'We hit it! We actually hit it! Eject!']],
  bossDown: [['brack', 'My ship! My beautiful tolls!']],
  stall: [['wren', 'Too slow. Throttle, throttle!']],
};
const TAUNTS = {
  lead: ['Keep up, little falcon. Mind the walls.', 'Round again. Closer to the glass this time.'],
  thread: ['Too much sky out here. Back to the streets!', 'You fly well in the open. Now try it my way.'],
  stalk: ['Do not look behind you, little falcon.', 'I like your paint. From here.'],
  climb: ['Watch the sun, Kestrel.', 'Up where the pretty birds go.'],
  dive: ['Coming down!', 'Mine now!'],
  missile: ['Catch.', 'This one has your name on it.'],
  break: ['Not today!', 'Too slow on the trigger.'],
  limp: ['You scratched her. You will pay.', 'Lucky shot!'],
};
const URGENT = new Set(['falling', 'enemyMissile', 'rivalSlide', 'fuelOut', 'won', 'bossDown', 'say']);

export function createRadio() {
  let now = null;
  let queue = [];
  let quiet = 0;
  const used = {};
  const pick = (key, list) => {
    used[key] = (used[key] ?? -1) + 1;
    return list[used[key] % list.length];
  };

  function speak(who, text, urgent) {
    const line = { who, text, left: 1.6 + text.length * 0.052, age: 0 };
    if (urgent && (!now || now.age > 0.7)) now = line;
    else if (queue.length < 2) queue.push(line);
  }

  function hear(events, world) {
    for (const e of events) {
      if (e.type === 'say') speak(e.who, e.text, true);
      else if (e.type === 'crash') {
        // One line, the one that fits; nothing else is worth saying after it.
        queue = [];
        const key = `crash${e.cause[0].toUpperCase()}${e.cause.slice(1)}`;
        now = null;
        speak(...LINES[key][0], true);
      }
      else if (e.type === 'rivalMove') {
        if (quiet <= 0) speak('shrike', pick(e.rival.move, TAUNTS[e.rival.move]), false);
      } else if (e.type === 'launch') speak(...pick(e.again ? 'relaunch' : 'launch', LINES[e.again ? 'relaunch' : 'launch']), true);
      else if (e.type === 'jetHit') {
        if (world.condition.hull < 55 && !world.saidHurt) {
          world.saidHurt = true;
          speak(...pick('hurt', LINES.hurt), false);
        }
      } else if (e.type === 'lit') {
        const key = e.by === 'burner' ? 'glowing' : 'lit';
        if (quiet <= 0) speak(...pick(key, LINES[key]), false);
      } else if (e.type === 'lightning' || e.type === 'gust') {
        // The sky speaks often; the crew only remarks on it the first few times.
        if ((used[e.type] ?? 0) < 2) speak(...pick(e.type, LINES[e.type]), false);
      } else if (LINES[e.type]) speak(...pick(e.type, LINES[e.type]), URGENT.has(e.type));
    }
    if (world.jet.stalled && !world.saidStall) {
      world.saidStall = true;
      speak(...LINES.stall[0], true);
    }
  }

  function step(dt) {
    quiet -= dt;
    if (now) {
      now.age += dt;
      now.left -= dt;
      if (now.left <= 0) {
        now = null;
        quiet = 1.2;
      }
    } else if (queue.length) now = queue.shift();
  }

  return {
    hear, step, speak,
    line: () => now,
    clear() {
      now = null;
      queue = [];
    },
  };
}
