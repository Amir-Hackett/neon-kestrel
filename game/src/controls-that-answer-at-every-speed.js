// Keyboard and mouse into one controls object. The mouse is a stick: push it and the jet leans that way
// and holds the lean; let go and it levels. Keys ease in fast and out faster, so a tap is a nudge.
import { clamp, ease, mix } from './vector-math.js';
import { IDLE_CONTROLS } from './one-sortie-from-launch-to-verdict.js';

/** The card on the pause and briefing screens is drawn from this table. */
export const KEY_CARD = [
  ['MOUSE or ARROWS', 'steer: bank and pitch'], ['W / S', 'throttle up / down'], ['SHIFT', 'afterburner (drinks fuel)'], ['C', 'airbrake'],
  ['LEFT CLICK or X', 'nose cannon'], ['SPACE or RIGHT CLICK', 'homing dart'], ['E', 'net launcher'], ['F', 'flares'],
  ['1 / 2', 'answer Tally when something breaks'], ['TAB', 'next target'], ['G', 'landing gear'], ['Q / R', 'barrel roll'], ['P  M  I', 'pause, music, invert pitch'],
];
const HELD = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp'], down: ['ArrowDown'], faster: ['KeyW'], slower: ['KeyS'],
  burner: ['ShiftLeft', 'ShiftRight'], brake: ['KeyC'], fire: ['KeyX'], rollLeft: ['KeyQ'], rollRight: ['KeyR'],
};
const TAPPED = { Space: 'dart', KeyE: 'net', KeyF: 'flare', KeyG: 'gear', Tab: 'cycle', Enter: 'confirm', Digit1: 'first', Digit2: 'second' };
const DEAD_ZONE = 0.06;

export function createControls(target) {
  const keys = new Set();
  let taps = {};
  let presses = [];
  let clicks = [];
  const mouse = { x: 0, y: 0, steering: false, fire: false, px: 0, py: 0 };
  let invert = false;
  const stick = { bank: 0, pitch: 0 };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    if (!e.repeat) {
      presses.push(e.code);
      if (TAPPED[e.code]) taps[TAPPED[e.code]] = true;
      if (e.code === 'KeyI') invert = !invert;
    }
    keys.add(e.code);
    if (e.code.startsWith('Arrow')) mouse.steering = false;
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.fire = false;
  });
  window.addEventListener('mousemove', (e) => {
    const half = Math.min(window.innerWidth, window.innerHeight) * 0.42;
    mouse.x = clamp((e.clientX - window.innerWidth / 2) / half, -1, 1);
    mouse.y = clamp((window.innerHeight / 2 - e.clientY) / half, -1, 1);
    mouse.px = e.clientX;
    mouse.py = e.clientY;
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) mouse.steering = true;
  });
  target.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouse.fire = true;
      clicks.push([e.clientX, e.clientY]);
    } else if (e.button === 2) taps.dart = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.fire = false;
  });
  target.addEventListener('contextmenu', (e) => e.preventDefault());

  const held = (name) => HELD[name].some((code) => keys.has(code));
  const soften = (v) => (Math.abs(v) < DEAD_ZONE ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - DEAD_ZONE) / (1 - DEAD_ZONE), 1.35));

  /** Read the stick for this step; taps are handed over once. */
  function read(dt) {
    const keyBank = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    const keyPitch = (held('up') ? 1 : 0) - (held('down') ? 1 : 0);
    const wantBank = keyBank || (mouse.steering ? soften(mouse.x) : 0);
    const wantPitch = (keyPitch || (mouse.steering ? soften(mouse.y) : 0)) * (invert ? -1 : 1);
    stick.bank = mix(stick.bank, wantBank, ease(wantBank === 0 ? 14 : 9, dt));
    stick.pitch = mix(stick.pitch, wantPitch, ease(wantPitch === 0 ? 16 : 10, dt));
    const c = {
      ...IDLE_CONTROLS, bank: stick.bank, pitch: stick.pitch,
      roll: (held('rollRight') ? 1 : 0) - (held('rollLeft') ? 1 : 0),
      throttle: (held('faster') ? 1 : 0) - (held('slower') ? 1 : 0),
      burner: held('burner'), brake: held('brake'), fire: mouse.fire || held('fire'), ...taps,
      pick: taps.first ? 1 : taps.second ? 2 : 0,
    };
    taps = {};
    return c;
  }

  return {
    read,
    takePresses() {
      const p = presses;
      presses = [];
      return p;
    },
    takeClicks() {
      const c = clicks;
      clicks = [];
      return c;
    },
    pointer: () => [mouse.px, mouse.py],
    letGo() {
      taps = {};
      mouse.fire = false;
    },
  };
}
