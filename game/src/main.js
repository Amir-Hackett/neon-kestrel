// Neon Kestrel: boot and the one loop. Input is read every frame, the sortie advances in fixed 1/60 s
// steps, and the frame is drawn from whatever is there.
//
// ?replay=<mission id> lets the demo pilot fly a sortie through this same loop. With it, &seed=N picks
// the sortie, &sky=clear|night|storm|fog its sky, &mood=win|burner|ditch|hard|reckless|street|water|idle|wait how it is flown, &until=S holds the replay S seconds in (P goes
// on), &after=S holds it S seconds into a crash, and &fast=1 runs it to its results sheet at once. ?screen=map|hangar opens that screen,
// the map with &mission=<id> and &sky= already chosen.
import { createFlightState } from './throttle-and-turn-discipline.js';
import { MISSIONS, medalsEarned, skiesOver } from './missions-with-different-goals.js';
import { STEP, createSortie, mayLeaveTheWreck, stepSortie } from './one-sortie-from-launch-to-verdict.js';
import { createInstruments } from './instruments-that-look-flown.js';
import { drawHud } from './lock-brackets-and-rival-panel.js';
import { slowMotion, stepWreck } from './crashes-that-break-the-jet-apart.js';
import { createControls } from './controls-that-answer-at-every-speed.js';
import { createChaseCamera, mapCamera } from './camera-that-never-fights-the-pilot.js';
import { createRadio } from './radio-chatter-that-matters.js';
import { UPGRADES } from './upgrades-that-trade-one-figure-for-another.js';
import { buyUpgrade, isOpen, logSortie, openLogbook, walkShelves } from './hangar-upgrades-between-missions.js';
import { HOOK, TOTALS } from './name-hook-and-counted-totals.js';
import { createButtons } from './buttons-and-medals.js';
import { drawMissionBoard } from './mission-board-with-map-skies-and-hangar.js';
import { PIN_SPOTS, drawHangar, drawPause, drawResults, drawTitle } from './title-map-hangar-and-results-screens.js';
import { airOf, buildAllModels, hangarView, placeKestrel, sceneItems, showpiece, sunAt } from './scene-from-the-sortie.js';
import { createRenderer } from './webgl-cel-renderer.js';
import { createEffects } from './smoke-tracers-and-explosions.js';
import { paintSignTexture } from './city-mesh-with-lit-windows.js';
import { createSounds } from './engine-and-weapon-sounds.js';
import { createMusic } from './music-that-tightens-in-combat.js';
// Last on purpose: the game is everything above; this only flies the demos, replays and play-tests.
import { demoPilot } from './demo-pilot-who-flies-the-replays.js';

const LONGEST_FRAME = 0.1;
const DEMOS = [['duel', 'clear'], ['tram', 'storm'], ['hotroof', 'clear'], ['duel', 'night'], ['firstlight', 'fog']];

const params = new URLSearchParams(window.location.search);
const glass = document.getElementById('hud');
const status = document.getElementById('status');
const g = glass.getContext('2d');
const renderer = createRenderer(document.getElementById('world'), buildAllModels(), paintSignTexture());
const controls = createControls(glass);
const instruments = createInstruments();
const effects = createEffects();
const camera = createChaseCamera();
const radio = createRadio();
const sounds = createSounds();
const music = createMusic(sounds);
const book = openLogbook();
const ui = { buttons: createButtons(), pointer: [0, 0] };

const game = { screen: 'title', selected: 0, sky: 'clear', upgrade: 0, world: null, replay: null, pay: 0, time: 0, behind: 0, demos: 0, view: null };

function announce(text) {
  status.textContent = text;
}

function show(screen) {
  game.screen = screen;
  controls.letGo();
  if (screen === 'title') announce('Neon Kestrel. Press Enter for the city map.');
  else announce(`${screen} screen.`);
}

function launch(missionId, sky, replay = null) {
  game.world = createSortie({ missionId, sky, seed: replay?.seed ?? Math.floor(Math.random() * 1e6), upgrades: replay ? undefined : book.upgrades });
  game.replay = replay;
  game.behind = 0;
  effects.clear();
  camera.reset();
  radio.clear();
  game.view = camera.follow(game.world, STEP, 0);
  show('flight');
  announce(`${game.world.mission.title}. ${game.world.mission.goal}`);
}

function watchDemo() {
  game.demos += 1;
  launch(...DEMOS[(game.demos - 1) % DEMOS.length], { seed: 1, mood: 'win', demo: true });
}

function finishSortie() {
  const world = game.world;
  game.pay = game.replay ? Math.round(world.outcome.score / (world.outcome.won ? 10 : 30)) : logSortie(book, world, medalsEarned(world));
  show('results');
  announce(`${world.outcome.won ? 'Won' : 'Lost'}: ${world.outcome.line}`);
}

/** One fixed step of flying: the same path for a player's hands and the demo pilot's. */
function stepFlightScreen() {
  const world = game.world;
  const hands = game.replay ? demoPilot(world, game.replay.mood) : controls.read(STEP);
  if (game.skip) hands.skip = true;
  game.skip = false;
  stepSortie(world, hands, STEP);
  effects.react(world.events, world);
  radio.hear(world.events, world);
  sounds.react(world.events);
  music.react(world.events);
  world.events.length = 0;
  effects.step(world, STEP);
  radio.step(STEP);
  instruments.settle(world, STEP);
  game.view = camera.follow(world, STEP, effects.shake());
  if (world.outcome) finishSortie();
  else if ((game.replay?.until && world.time >= game.replay.until) || (game.replay?.after && world.phase === 'crashing' && world.phaseTime >= game.replay.after)) {
    game.replay.until = 0;
    game.replay.after = 0;
    game.replay.held = true;
  }
}

const choose = (by) => {
  pickMission((game.selected + by + MISSIONS.length) % MISSIONS.length);
};
/** A new mission keeps the sky that was chosen, if it can be flown under it. */
function pickMission(index) {
  game.selected = index;
  if (!skiesOver(MISSIONS[index]).includes(game.sky)) game.sky = 'clear';
}
const chooseSky = (by) => {
  const list = skiesOver(MISSIONS[game.selected]);
  game.sky = list[(list.indexOf(game.sky) + by + list.length) % list.length];
};

const ACTIONS = {
  title: () => show('title'),
  map: () => show('map'),
  hangar: () => show('hangar'),
  demo: watchDemo,
  resume: () => show('flight'),
  launch: () => isOpen(book, game.selected) && launch(MISSIONS[game.selected].id, game.sky),
  retry: () => launch(game.world.mission.id, game.world.sky.id, game.replay && { ...game.replay, held: false }),
};
function act(action) {
  if (!action) return;
  const [name, index] = action.split(':');
  if (name === 'pick') {
    const again = game.screen === 'map' && game.selected === Number(index);
    pickMission(Number(index));
    if (again) ACTIONS.launch();
    else show('map');
  } else if (name === 'shelf') {
    game.upgrade = Number(index);
    show('hangar');
  } else if (name === 'sky') game.sky = index;
  else if (name === 'buy') buyUpgrade(book, UPGRADES[Number(index)]);
  else ACTIONS[name]?.();
}

const KEYS = {
  title: { Enter: 'map', Space: 'map', KeyV: 'demo', KeyH: 'hangar' },
  map: { Enter: 'launch', Space: 'launch', KeyH: 'hangar', Escape: 'title' },
  hangar: { Escape: 'map', KeyH: 'map' },
  paused: { KeyP: 'resume', Enter: 'resume', Escape: 'map' },
  results: { Enter: 'map', KeyR: 'retry', Escape: 'map' },
};

function answerKeys() {
  for (const code of controls.takePresses()) {
    if (code === 'KeyM') {
      announce(music.toggle() ? 'Music on.' : 'Music off.');
      continue;
    }
    if (game.screen === 'flight') {
      if (game.replay?.demo && code !== 'KeyP') {
        show('title');
        return;
      }
      if (mayLeaveTheWreck(game.world)) {
        game.skip = true;
        continue;
      }
      if (code === 'KeyP' && game.replay?.held) game.replay.held = false;
      else if (code === 'KeyP' || code === 'Escape') show('paused');
      continue;
    }
    if (game.screen === 'map' && code === 'ArrowRight') choose(1);
    else if (game.screen === 'map' && code === 'ArrowLeft') choose(-1);
    else if (game.screen === 'map' && code === 'ArrowDown') chooseSky(1);
    else if (game.screen === 'map' && code === 'ArrowUp') chooseSky(-1);
    else if (game.screen === 'hangar' && code === 'ArrowRight') game.upgrade = walkShelves(game.upgrade, 1, 0);
    else if (game.screen === 'hangar' && code === 'ArrowLeft') game.upgrade = walkShelves(game.upgrade, -1, 0);
    else if (game.screen === 'hangar' && code === 'ArrowDown') game.upgrade = walkShelves(game.upgrade, 0, 1);
    else if (game.screen === 'hangar' && code === 'ArrowUp') game.upgrade = walkShelves(game.upgrade, 0, -1);
    else if (game.screen === 'hangar' && code === 'Enter') buyUpgrade(book, UPGRADES[game.upgrade]);
    else act(KEYS[game.screen]?.[code]);
  }
  for (const [x, y] of controls.takeClicks()) {
    if (game.screen === 'flight') {
      if (game.replay?.demo) show('title');
      else if (mayLeaveTheWreck(game.world)) game.skip = true;
      continue;
    }
    act(ui.buttons.at(...toGlass(x, y)));
  }
}

const toGlass = (x, y) => [(x * 800) / window.innerHeight, (y * 800) / window.innerHeight];

/** The 3D behind this screen: the sortie, the map, or the jet on its roof. */
function composeScene() {
  const t = game.time;
  if (game.screen === 'flight' || game.screen === 'paused' || game.screen === 'results') {
    const air = airOf(game.world);
    const bits = effects.collect(game.world, game.view, t, air.night);
    return { view: game.view, time: t, ...air, sun: sunAt(air.night), items: sceneItems(game.world, t), hurt: effects.hurt(), ...bits };
  }
  if (game.screen === 'hangar') {
    const { view, jet } = hangarView(t);
    const items = [];
    placeKestrel(items, jet, { burning: false, time: t });
    return { view, time: t, night: 0.35, sun: sunAt(0.35), items, smoke: [], glow: [], hurt: 0 };
  }
  const title = game.screen === 'title';
  // The map slides left of the mission card; the title sits the whole city under the name.
  const view = title ? mapCamera(t, [-690, 0, -500], 0.58, 1450) : mapCamera(t, [760, 0, -60], 1.34);
  const items = [];
  if (title) placeKestrel(items, showpiece(view, t), { time: t, ink: 3.4 });
  return { view, time: t, night: 0, sun: sunAt(0), haze: 0.2, chart: title ? 0 : 1, items, smoke: [], glow: [], hurt: 0 };
}

function fitWindow() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * ratio);
  const h = Math.round(window.innerHeight * ratio);
  renderer.resize(w, h);
  if (glass.width !== w || glass.height !== h) {
    glass.width = w;
    glass.height = h;
  }
}

function paint() {
  fitWindow();
  const scene = composeScene();
  const viewProj = renderer.draw(scene.view, scene);
  const k = glass.height / 800;
  const w = glass.width / k;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, 800);
  ui.buttons.clear();
  ui.pointer = toGlass(...controls.pointer());
  if (game.screen === 'title') drawTitle(g, w, viewProj, book, ui, game.time);
  else if (game.screen === 'map') drawMissionBoard(g, w, viewProj, PIN_SPOTS, book, ui, game.selected, game.sky);
  else if (game.screen === 'hangar') drawHangar(g, w, book, ui, game.upgrade);
  else if (game.screen === 'results') drawResults(g, w, game.world, ui, game.pay, viewProj);
  else {
    const demo = game.replay?.demo ? { hook: HOOK, totals: TOTALS } : null;
    drawHud(g, w, game.world, viewProj, { instruments, radioLine: radio.line(), time: game.time, demo });
    if (game.screen === 'paused') drawPause(g, w, ui, game.world);
  }
  glass.style.cursor = game.screen === 'flight' ? 'none' : 'default';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, LONGEST_FRAME);
  last = now;
  answerKeys();
  const still = game.screen === 'paused' || game.replay?.held;
  if (!still) game.time += dt;
  if (game.screen === 'flight' && !still) {
    game.behind += dt * slowMotion(game.world);
    while (game.behind >= STEP && game.screen === 'flight' && !game.replay?.held) {
      stepFlightScreen();
      game.behind -= STEP;
    }
  }
  if (game.screen === 'results') {
    // The sortie is over but its smoke is not: the wreck settles and burns on behind the sheet.
    stepWreck(game.world, dt);
    effects.react(game.world.events, game.world);
    game.world.events.length = 0;
    effects.step(game.world, dt);
    game.view = camera.results(game.world, game.time);
  }
  sounds.follow(game.screen === 'flight' && !still ? game.world : null);
  music.follow(game.screen, game.world);
  paint();
  requestAnimationFrame(frame);
}

/** Open what the address bar asks for. */
function openFromAddress() {
  const replay = params.get('replay');
  const screen = params.get('screen');
  if (screen === 'map' || screen === 'hangar') show(screen);
  if (screen === 'map' && params.get('sky')) game.sky = params.get('sky');
  if (screen === 'map' && params.get('mission')) pickMission(Math.max(0, MISSIONS.findIndex((m) => m.id === params.get('mission'))));
  if (!replay) return;
  const until = Number(params.get('until')) || 0;
  const after = Number(params.get('after')) || 0;
  launch(replay, params.get('sky') ?? 'clear', { seed: Number(params.get('seed')) || 1, mood: params.get('mood') ?? 'win', demo: params.get('banner') !== '0', until, after });
  // A held or fast replay runs the same steps back to back instead of waiting for the clock.
  if (until || after || params.get('fast')) {
    while (game.screen === 'flight' && !game.replay.held) {
      stepFlightScreen();
      game.time += STEP;
    }
  }
}

for (const first of ['keydown', 'mousedown']) window.addEventListener(first, () => sounds.wake());

window.addEventListener('blur', () => {
  if (game.screen === 'flight' && !game.replay) show('paused');
});

if (renderer) {
  show('title');
  openFromAddress();
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
} else {
  announce('Neon Kestrel needs WebGL 2.');
  document.getElementById('sorry').hidden = false;
}

/** For play-tests: read the state, never write it. */
window.neonKestrel = { state: () => ({ screen: game.screen, sky: game.screen === 'map' ? game.sky : game.world?.sky.id, held: game.replay?.held === true, time: game.world?.time ?? 0, phase: game.world?.phase, outcome: game.world?.outcome ?? null, speed: game.world?.jet.speed, music: music.state() }), parked: () => createFlightState([0, 0, 0], [0, 0, -1], 0) };
