// Three small things on the glass: the jet drawn from above with its hurt parts lit, the question Tally is
// asking with the price of each answer, and the multiplier that good turning has earned.
import { clamp } from './vector-math.js';
import { INK, LIT, TYPE, inkText } from './instruments-that-look-flown.js';
import { PARTS } from './damage-by-part-and-how-it-flies.js';
import { multiplier } from './turn-discipline-that-pays.js';

/** The Kestrel from above, nose up, part by part, in a box 2 by 2 round the middle. */
const OUTLINE = {
  wingL: [[-0.16, -0.12], [-0.98, 0.3], [-0.98, 0.5], [-0.16, 0.42]],
  wingR: [[0.16, -0.12], [0.98, 0.3], [0.98, 0.5], [0.16, 0.42]],
  engineL: [[-0.2, 0.44], [-0.02, 0.44], [-0.02, 0.96], [-0.2, 0.96]],
  engineR: [[0.02, 0.44], [0.2, 0.44], [0.2, 0.96], [0.02, 0.96]],
  tank: [[-0.14, -0.16], [0.14, -0.16], [0.14, 0.42], [-0.14, 0.42]],
  panel: [[0, -1], [0.14, -0.52], [0.14, -0.18], [-0.14, -0.18], [-0.14, -0.52]],
};

export function drawHurtJet(g, x, y, r, condition, time) {
  const blink = Math.floor(time * 5) % 2 === 0;
  for (const [id, points] of Object.entries(OUTLINE)) {
    const part = condition.parts[id];
    g.beginPath();
    points.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](x + px * r, y + py * r));
    g.closePath();
    g.fillStyle = part.hurt ? (part.answer || blink ? LIT.red : LIT.amber) : part.wear > PARTS[id].holds * 0.5 ? LIT.amber : '#5d7a92';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.stroke();
  }
  // Three wheels under it stand for the gear.
  const { gear } = condition.parts;
  g.fillStyle = gear.hurt ? LIT.red : '#c9d3e2';
  for (const [px, py] of [[0, -0.36], [-0.34, 0.24], [0.34, 0.24]]) {
    g.beginPath();
    g.arc(x + px * r, y + py * r, r * 0.08, 0, Math.PI * 2);
    g.fill();
  }
}

const CHOICE = { x: 14, w: 352 };
export const CHOICE_HIGH = 142;

/** The question, its two answers on their keys, and the time left to give one. */
export function drawChoice(g, choice, time, y) {
  const { x, w } = CHOICE;
  g.fillStyle = 'rgba(13,10,22,0.9)';
  g.fillRect(x, y, w, CHOICE_HIGH);
  g.strokeStyle = LIT.amber;
  g.lineWidth = 3;
  g.strokeRect(x, y, w, CHOICE_HIGH);
  g.fillStyle = LIT.amber;
  g.fillRect(x, y, w * clamp((choice.until - time) / (choice.until - choice.at), 0, 1), 6);
  const fit = (text, most, room) => {
    g.font = `${most}px ${TYPE.head}`;
    return Math.min(most, (most * room) / g.measureText(text).width);
  };
  inkText(g, choice.ask, x + 14, y + 38, fit(choice.ask, 28, w - 28), LIT.amber);
  choice.rows.forEach((text, i) => {
    const top = y + 50 + i * 44;
    const colour = i ? LIT.teal : LIT.orange;
    g.fillStyle = colour;
    g.fillRect(x + 12, top, 34, 36);
    inkText(g, String(i + 1), x + 29, top + 29, 28, '#ffffff', 'center');
    inkText(g, text, x + 56, top + 28, fit(text, 27, w - 68), colour);
  });
}

/** The multiplier the score is being paid at, and whether this turn is filling or emptying it. */
export function drawMultiplier(g, world, word, y) {
  const d = world.discipline;
  const colour = d.why && !d.rising ? LIT.red : d.meter > 0.02 ? LIT.green : LIT.cream;
  inkText(g, `x${multiplier(world).toFixed(1)}`, 14, y + 42, 46, colour);
  for (let k = 0; k < 10; k += 1) {
    const lit = d.meter * 10 > k + 0.02;
    g.fillStyle = INK;
    g.fillRect(96 + k * 12, y + 8, 11, 24);
    g.fillStyle = lit ? colour : '#3a3850';
    g.fillRect(98 + k * 12, y + 10, 7, 20);
  }
  inkText(g, d.why || word, 96, y + 54, 19, d.why ? colour : LIT.amber);
}
