// One rule for every label pinned to the world: whoever asks first matters most and gets its place; the
// rest try the other sides of what they name, then hide. Nothing is printed over the jet, a target, the
// panels or another label.
import { TYPE, inkText } from './instruments-that-look-flown.js';

export function createLabelDesk(width, height = 800) {
  const taken = [];
  const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const written = [];
  /** Would a leader line from a to b be drawn through someone else's words? */
  const crosses = (a, b, r) => {
    for (let t = 0; t <= 1; t += 0.05) if (hits({ x: a.x + (b.x - a.x) * t - 3, y: a.y + (b.y - a.y) * t - 3, w: 6, h: 6 }, r)) return true;
    return false;
  };
  const inside = (r) => r.x > 8 && r.x + r.w < width - 8 && r.y > 8 && r.y + r.h < height - 8;

  return {
    /** Keep a rectangle free of labels. */
    block(x, y, w, h) {
      taken.push({ x, y, w, h });
    },
    /** Keep a circle's box free: a target, a ring's hub, the jet. */
    blockRound(x, y, r) {
      taken.push({ x: x - r, y: y - r, w: r * 2, h: r * 2 });
    },
    /**
     * Find room for lines of text at one of several anchors, best first. Each anchor is
     * {x, y, align}, plus `to` when a leader line will run from it; the first that clears everything taken is claimed and returned, or null.
     */
    place(g, lines, anchors) {
      const wide = Math.max(...lines.map(([text, size]) => {
        g.font = `${size}px ${TYPE.head}`;
        return g.measureText(text).width;
      })) + 8;
      const high = lines.reduce((sum, [, size]) => sum + size * 1.06, 0) + 6;
      for (const spot of anchors) {
        const x = spot.align === 'right' ? spot.x - wide : spot.align === 'center' ? spot.x - wide / 2 : spot.x;
        const r = { x, y: spot.y - high / 2, w: wide, h: high };
        if (!inside(r) || taken.some((t) => hits(r, t))) continue;
        if (spot.to && written.some((t) => crosses(spot, spot.to, t))) continue;
        taken.push(r);
        written.push(r);
        return { ...spot, top: r.y, box: r };
      }
      return null;
    },
    /** Draw lines of [text, size, colour] at a place this desk gave out. */
    write(g, lines, place) {
      let y = place.top;
      for (const [text, size, colour] of lines) {
        y += size * 1.02;
        inkText(g, text, place.x, y, size, colour, place.align);
      }
    },
  };
}
