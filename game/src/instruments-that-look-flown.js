// The instrument panel: round gauges in worn bezels under a coaming, needles with weight that lag and
// tremble, glass that cracks as the hull goes. Drawn in an 800-unit-high space, any width.
import { clamp, headingOf, wrapAngle } from './vector-math.js';
import { FLIGHT, bankOf, cornerAdvice, toKmh } from './throttle-and-turn-discipline.js';
import { HULL, fuelShare, fuelToGetHome } from './fuel-and-damage-decisions.js';
import { lyingDial } from './damage-by-part-and-how-it-flies.js';
import { surfaceAt } from './city-of-port-vesper.js';

export const TYPE = { head: 'Impact, "Haettenschweiler", "Arial Narrow Bold", sans-serif', body: '"Helvetica Neue", Arial, sans-serif' };
export const INK = '#0d0a16';
export const LIT = { amber: '#ffc04d', teal: '#4df3e0', cream: '#fff1cf', red: '#ff4a4a', green: '#6bff8c', orange: '#ff8a2b' };

/** Text with a dark outline, so it reads over sky and city alike. */
export function inkText(g, text, x, y, size, colour, align = 'left', font = TYPE.head, line = size * 0.2) {
  g.font = `${font === TYPE.head ? '' : '800 '}${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.strokeText(text, x, y);
  g.fillStyle = colour;
  g.fillText(text, x, y);
}

const TURN = Math.PI * 2;
const FROM = Math.PI * 0.75;
const SWEEP = Math.PI * 1.5;
const dial = (share) => FROM + SWEEP * clamp(share, -0.02, 1.02);

export function createInstruments() {
  const needles = { speed: 0, altitude: 0, fuel: 1, hull: 1, bank: 0, pitch: 0 };
  const speedOf = {};

  /** A needle with a little mass: it overshoots, settles, and shakes with the airframe. */
  function swing(name, want, dt, stiff = 60) {
    speedOf[name] = (speedOf[name] ?? 0) + ((want - needles[name]) * stiff - (speedOf[name] ?? 0) * 11) * dt;
    needles[name] += speedOf[name] * dt;
    return needles[name];
  }

  function settle(world, dt) {
    const step = Math.min(dt, 1 / 30);
    const jet = world.jet;
    const broken = world.condition.hull < HULL.instrumentsFail;
    const tremble = (broken ? 0.05 : 0.004) * (jet.burner ? 2 : 1);
    const shake = () => (Math.random() - 0.5) * tremble;
    swing('speed', toKmh(jet.speed) / 900 + shake(), step);
    swing('altitude', jet.pos[1] / 1000 + shake(), step);
    swing('fuel', fuelShare(world.condition) + shake(), step);
    swing('hull', world.condition.hull / 100 + shake(), step);
    swing('bank', needles.bank + wrapAngle(bankOf(jet) - needles.bank), step, 130);
    swing('pitch', Math.asin(clamp(jet.fwd[1], -1, 1)), step, 130);
  }

  function bezel(g, x, y, r) {
    g.beginPath();
    g.arc(x, y, r + 9, 0, TURN);
    g.fillStyle = INK;
    g.fill();
    const rim = g.createLinearGradient(x - r, y - r, x + r, y + r);
    rim.addColorStop(0, '#8b93a6');
    rim.addColorStop(0.5, '#3b4254');
    rim.addColorStop(1, '#20242f');
    g.beginPath();
    g.arc(x, y, r + 6, 0, TURN);
    g.fillStyle = rim;
    g.fill();
    const face = g.createRadialGradient(x, y + r * 0.3, r * 0.1, x, y, r);
    face.addColorStop(0, '#33273a');
    face.addColorStop(1, '#100d19');
    g.beginPath();
    g.arc(x, y, r, 0, TURN);
    g.fillStyle = face;
    g.fill();
    for (let k = 0; k < 4; k += 1) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      g.beginPath();
      g.arc(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10), 3, 0, TURN);
      g.fillStyle = '#5c6478';
      g.fill();
    }
  }

  function arc(g, x, y, r, a, b, colour, wide) {
    g.beginPath();
    g.arc(x, y, r, dial(a), dial(b));
    g.strokeStyle = colour;
    g.lineWidth = wide;
    g.stroke();
  }

  function ticks(g, x, y, r, count, labels) {
    for (let k = 0; k <= count; k += 1) {
      const a = dial(k / count);
      const long = k % 2 === 0;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r * (long ? 0.78 : 0.86), y + Math.sin(a) * r * (long ? 0.78 : 0.86));
      g.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      g.strokeStyle = LIT.cream;
      g.lineWidth = long ? 3 : 1.6;
      g.stroke();
      if (long && labels) {
        g.font = `${Math.round(r * 0.24)}px ${TYPE.head}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = LIT.cream;
        g.fillText(labels[k / 2], x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58);
      }
    }
  }

  function needle(g, x, y, r, share, colour) {
    const a = dial(share);
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.shadowColor = colour;
    g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(-r * 0.2, -r * 0.06);
    g.lineTo(r * 0.86, 0);
    g.lineTo(-r * 0.2, r * 0.06);
    g.closePath();
    g.fillStyle = colour;
    g.fill();
    g.restore();
    g.beginPath();
    g.arc(x, y, r * 0.12, 0, TURN);
    g.fillStyle = '#6a7287';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke();
  }

  function glass(g, x, y, r, hull, salt) {
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.5, r * 0.55, r * 0.22, -0.5, 0, TURN);
    g.fillStyle = 'rgba(255,255,255,0.09)';
    g.fill();
    if (hull > HULL.grave + salt * 9) return;
    g.strokeStyle = 'rgba(235,240,255,0.75)';
    g.lineWidth = 1.5;
    const cx = x + Math.cos(salt * 2.3) * r * 0.4;
    const cy = y + Math.sin(salt * 2.3) * r * 0.4;
    for (let k = 0; k < 7; k += 1) {
      const a = k * 0.9 + salt;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * r * 0.28, cy + Math.sin(a) * r * 0.28);
      const ex = cx + Math.cos(a + 0.2) * r * 0.75;
      const ey = cy + Math.sin(a + 0.2) * r * 0.75;
      if (Math.hypot(ex - x, ey - y) < r) g.lineTo(ex, ey);
      g.stroke();
    }
  }

  function speedGauge(g, x, y, r, world) {
    bezel(g, x, y, r);
    arc(g, x, y, r * 0.9, toKmh(FLIGHT.cornerLow) / 900, toKmh(FLIGHT.cornerHigh) / 900, LIT.green, r * 0.13);
    arc(g, x, y, r * 0.9, 0, toKmh(FLIGHT.stall) / 900, LIT.red, r * 0.13);
    ticks(g, x, y, r, 18, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    needle(g, x, y, r, needles.speed, LIT.amber);
    glass(g, x, y, r, world.condition.hull, 1);
  }
  function altitudeGauge(g, x, y, r, world) {
    bezel(g, x, y, r);
    ticks(g, x, y, r, 20, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
    needle(g, x, y, r, (needles.altitude * 10) % 1, '#8fa0b8');
    needle(g, x, y, r * 0.8, needles.altitude, LIT.teal);
    glass(g, x, y, r, world.condition.hull, 2);
  }
  function fuelGauge(g, x, y, r, world) {
    const home = fuelToGetHome(world.jet, world.condition.leak) / world.condition.fuelMax;
    bezel(g, x, y, r);
    arc(g, x, y, r * 0.88, 0, clamp(home, 0.02, 1), LIT.red, r * 0.16);
    ticks(g, x, y, r, 8, ['E', '', '½', '', 'F']);
    needle(g, x, y, r, needles.fuel, LIT.orange);
    glass(g, x, y, r, world.condition.hull, 3);
  }
  function hullGauge(g, x, y, r, world) {
    bezel(g, x, y, r);
    arc(g, x, y, r * 0.88, 0, HULL.grave / 100, LIT.red, r * 0.16);
    arc(g, x, y, r * 0.88, HULL.grave / 100, HULL.smokes / 100, LIT.amber, r * 0.16);
    ticks(g, x, y, r, 8, ['0', '', '½', '', '1']);
    needle(g, x, y, r, needles.hull, LIT.cream);
    glass(g, x, y, r, world.condition.hull, 0.4);
  }
  /** The ball: sky over city, rolling under a fixed pair of wings. */
  function attitudeBall(g, x, y, r, world) {
    bezel(g, x, y, r);
    g.save();
    g.beginPath();
    g.arc(x, y, r * 0.95, 0, TURN);
    g.clip();
    g.translate(x, y);
    g.rotate(-needles.bank);
    const drop = needles.pitch * r * 1.5;
    g.fillStyle = '#2d7f96';
    g.fillRect(-r * 2, -r * 3, r * 4, r * 3 + drop);
    g.fillStyle = '#a8502a';
    g.fillRect(-r * 2, drop, r * 4, r * 4);
    g.strokeStyle = LIT.cream;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-r, drop);
    g.lineTo(r, drop);
    g.stroke();
    g.lineWidth = 1.6;
    for (const k of [-2, -1, 1, 2]) {
      g.beginPath();
      g.moveTo(-r * 0.25, drop + k * r * 0.27);
      g.lineTo(r * 0.25, drop + k * r * 0.27);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = LIT.amber;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - r * 0.65, y);
    g.lineTo(x - r * 0.22, y);
    g.lineTo(x, y + r * 0.18);
    g.lineTo(x + r * 0.22, y);
    g.lineTo(x + r * 0.65, y);
    g.stroke();
    glass(g, x, y, r, world.condition.hull, 2.6);
  }

  function coaming(g, w) {
    g.beginPath();
    g.moveTo(0, 800);
    g.lineTo(0, 622);
    g.lineTo(214, 622);
    g.lineTo(300, 706);
    g.lineTo(w - 300, 706);
    g.lineTo(w - 214, 622);
    g.lineTo(w, 622);
    g.lineTo(w, 800);
    g.closePath();
    const skin = g.createLinearGradient(0, 620, 0, 800);
    skin.addColorStop(0, '#2b3347');
    skin.addColorStop(0.5, '#1a1f2d');
    skin.addColorStop(1, '#10121c');
    g.fillStyle = skin;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.stroke();
    g.beginPath();
    g.moveTo(0, 628);
    g.lineTo(211, 628);
    g.lineTo(297, 712);
    g.lineTo(w - 297, 712);
    g.lineTo(w - 211, 628);
    g.lineTo(w, 628);
    g.strokeStyle = LIT.orange;
    g.lineWidth = 3;
    g.stroke();
  }

  const readout = (g, label, value, unit, x, y, align, colour) => {
    inkText(g, label, x, y - 46, 22, LIT.cream, align);
    inkText(g, value, x, y, 50, colour, align);
    if (unit) inkText(g, unit, x, y + 22, 18, '#b9bfd0', align);
  };

  /** The whole panel, with the three numbers a pilot reads first in the biggest type. Returns the word on the speed. */
  function draw(g, w, world) {
    const jet = world.jet;
    const onApproach = jet.gearDown && jet.speed > FLIGHT.stall + 8;
    const advice = onApproach ? 'GEAR DOWN' : world.condition.fuelOut ? (jet.speed < FLIGHT.stall + 8 ? 'STALL: NOSE DOWN' : 'GLIDING') : cornerAdvice(jet.speed);
    const mid = w / 2;
    const liar = lyingDial(world.condition);
    // A sparking panel: the figure jumps about the truth, and now and then goes dark.
    const told = (dialName, value) => (liar !== dialName ? String(value) : Math.sin(world.time * 9) > 0.5 ? '---' : String(Math.round(value * (1 + 0.4 * Math.sin(world.time * 5.3)))));
    coaming(g, w);
    speedGauge(g, 96, 716, 70, world);
    altitudeGauge(g, w - 96, 716, 70, world);
    const kmh = Math.round(toKmh(jet.speed));
    const metres = Math.max(0, Math.round(jet.pos[1] - surfaceAt(jet.pos[0], jet.pos[2])));
    readout(g, 'SPEED', told('SPEED', kmh), '', 190, 776, 'left', advice === 'CORNER SPEED' ? LIT.green : advice.startsWith('STALL') ? LIT.red : LIT.amber);
    // The units sit right after the last digit, however many there are.
    const widthOf = (n) => {
      g.font = `50px ${TYPE.head}`;
      return g.measureText(String(n)).width + 8;
    };
    inkText(g, 'KM/H', 190 + widthOf(told('SPEED', kmh)), 776, 18, '#b9bfd0');
    readout(g, 'ALTITUDE', told('ALTITUDE', metres), '', w - 190, 776, 'right', LIT.teal);
    inkText(g, 'M', w - 182, 776, 18, '#b9bfd0');
    fuelGauge(g, mid - 186, 752, 38, world);
    attitudeBall(g, mid, 752, 38, world);
    hullGauge(g, mid + 186, 752, 38, world);
    const fuel = Math.round(fuelShare(world.condition) * 100);
    inkText(g, 'FUEL', mid - 134, 744, 18, LIT.cream);
    inkText(g, `${told('FUEL', fuel)}%`, mid - 134, 774, 30, fuel < 25 ? LIT.red : LIT.orange);
    inkText(g, 'HULL', mid + 134, 744, 18, LIT.cream, 'right');
    const hull = Math.round(world.condition.hull);
    inkText(g, `${hull}%`, mid + 134, 774, 30, hull < 40 ? LIT.red : LIT.cream, 'right');
    throttleLever(g, 350, jet);
    return advice;
  }

  function throttleLever(g, x, jet) {
    g.fillStyle = INK;
    g.fillRect(x - 9, 716, 18, 76);
    g.fillStyle = jet.burner ? LIT.teal : LIT.orange;
    const high = 70 * jet.throttle;
    g.fillRect(x - 6, 789 - high, 12, high);
    g.fillStyle = LIT.cream;
    g.fillRect(x - 13, 785 - high, 26, 7);
  }

  /** The heading tape, across the top of the glass. */
  function drawHeading(g, mid, y, jet) {
    const heading = headingOf(jet.fwd);
    g.save();
    g.beginPath();
    g.rect(mid - 170, y, 340, 34);
    g.fillStyle = 'rgba(13,10,22,0.72)';
    g.fill();
    g.clip();
    for (let k = -50; k <= 50; k += 5) {
      const mark = (Math.round(heading / 5) * 5 + k + 720) % 360;
      const x = mid + (Math.round(heading / 5) * 5 + k - heading) * 3.6;
      if (Math.abs(x - mid) > 166) continue;
      g.fillStyle = LIT.cream;
      g.fillRect(x - 1, y, 2, mark % 30 === 0 ? 10 : 6);
      // A number is drawn only where all of it fits on the tape.
      if (mark % 30 === 0 && Math.abs(x - mid) < 150) inkText(g, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[mark] ?? String(mark).padStart(3, '0'), x, y + 30, 18, LIT.cream, 'center', TYPE.head, 3);
    }
    g.restore();
    g.strokeStyle = LIT.teal;
    g.lineWidth = 2;
    g.strokeRect(mid - 170, y, 340, 34);
    // The number has a plate of its own, so nothing in the sky is ever read through it.
    g.fillStyle = 'rgba(13,10,22,0.82)';
    g.fillRect(mid - 108, y + 35, 216, 41);
    const shown = String(Math.round(heading) % 360).padStart(3, '0');
    inkText(g, 'HEADING', mid - 8, y + 68, 22, LIT.cream, 'right');
    inkText(g, `${shown}°`, mid + 4, y + 70, 38, LIT.teal);
  }

  return { settle, draw, drawHeading };
}
