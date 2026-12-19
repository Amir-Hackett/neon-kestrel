// The two things every screen shares: a button that knows when the pointer is over it, and a medal.
import { INK, LIT, inkText } from './instruments-that-look-flown.js';

/** Buttons drawn this frame, so a click can find the one under it. */
export function createButtons() {
  let list = [];
  return {
    clear() {
      list = [];
    },
    add(x, y, w, h, action) {
      list.push({ x, y, w, h, action });
    },
    at: (x, y) => [...list].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.action ?? null,
  };
}

export function button(g, ui, x, y, w, h, text, action, { hot = false, off = false, size = 26 } = {}) {
  const over = ui.pointer[0] >= x && ui.pointer[0] <= x + w && ui.pointer[1] >= y && ui.pointer[1] <= y + h;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w - 12, y);
  g.lineTo(x + w, y + 12);
  g.lineTo(x + w, y + h);
  g.lineTo(x + 12, y + h);
  g.lineTo(x, y + h - 12);
  g.closePath();
  g.fillStyle = off ? '#2b2a38' : hot ? (over ? '#ffa24d' : '#e8701e') : over ? '#3a5570' : '#26384c';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = off ? '#55566a' : LIT.cream;
  g.lineWidth = 2;
  g.stroke();
  inkText(g, text, x + w / 2, y + h / 2 + size * 0.37, size, off ? '#8a8ba0' : '#ffffff', 'center');
  if (!off) ui.buttons.add(x, y, w, h, action);
}

/** A star: gold for the objective, silver and bronze for how it was flown, dark until earned. */
export function drawMedal(g, x, y, r, earned, index) {
  const metal = ['#ffc93d', '#dfe6f2', '#e08a4a'][index];
  g.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const d = k % 2 ? r * 0.52 : r;
    g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = earned ? metal : '#2d2b3a';
  g.fill();
  g.strokeStyle = earned ? INK : '#6a687c';
  g.lineWidth = Math.max(2, r * 0.14);
  g.stroke();
}
