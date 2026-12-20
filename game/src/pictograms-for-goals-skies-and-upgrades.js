// Small pictures that say at a glance what words would take a line to: what each mission asks for, what
// each sky is like, what each upgrade touches. Drawn in code round (0, 0), one unit to the edge.
const TURN = Math.PI * 2;
const INK = '#0d0a16';

function path(g, points, close = true) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}
const shape = (g, points) => {
  path(g, points);
  g.fill();
};
const disc = (g, x, y, r) => {
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.fill();
};
const hoop = (g, x, y, r, from = 0, to = TURN) => {
  g.beginPath();
  g.arc(x, y, r, from, to);
  g.stroke();
};
const line = (g, ...points) => {
  path(g, points, false);
  g.stroke();
};
const oval = (g, x, y, rx, ry) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TURN);
  g.fill();
};

/** The Kestrel or any other jet, nose up, seen from above. */
function jet(g, x, y, size, turn) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(size, size);
  shape(g, [[0, -1], [0.16, -0.3], [0.9, 0.25], [0.9, 0.5], [0.18, 0.42], [0.42, 0.85], [-0.42, 0.85], [-0.18, 0.42], [-0.9, 0.5], [-0.9, 0.25], [-0.16, -0.3]]);
  g.restore();
}

/** One for each mission, by what it asks of the pilot. */
export const GOALS = {
  firstlight(g) {
    g.lineWidth = 0.2;
    hoop(g, 0, 0, 0.68);
    jet(g, 0, 0.04, 0.42, 0.5);
  },
  docks(g) {
    line(g, [-0.5, -0.5], [0.5, 0.5]);
    line(g, [0.5, -0.5], [-0.5, 0.5]);
    for (const [x, y] of [[-0.55, -0.5], [0.55, -0.5], [-0.55, 0.5], [0.55, 0.5]]) oval(g, x, y, 0.34, 0.13);
    disc(g, 0, 0, 0.27);
  },
  blimp(g) {
    oval(g, -0.04, -0.14, 0.76, 0.38);
    shape(g, [[0.5, -0.14], [0.88, -0.52], [0.88, 0.24]]);
    g.fillRect(-0.28, 0.32, 0.5, 0.2);
  },
  tram(g) {
    line(g, [-0.85, -0.74], [0.85, -0.5]);
    line(g, [0, -0.6], [0, -0.28]);
    g.fillRect(-0.6, -0.28, 1.2, 0.86);
    g.fillStyle = INK;
    for (const x of [-0.46, -0.12, 0.22]) g.fillRect(x, -0.12, 0.24, 0.3);
  },
  mercy(g) {
    g.fillRect(-0.22, -0.7, 0.44, 1.4);
    g.fillRect(-0.7, -0.22, 1.4, 0.44);
  },
  deadair(g) {
    line(g, [-0.4, 0.75], [0, -0.3], [0.4, 0.75]);
    line(g, [-0.22, 0.3], [0.22, 0.3]);
    disc(g, 0, -0.34, 0.15);
    for (const r of [0.38, 0.64]) {
      hoop(g, 0, -0.34, r, -0.65, 0.65);
      hoop(g, 0, -0.34, r, Math.PI - 0.65, Math.PI + 0.65);
    }
  },
  alive(g) {
    g.lineWidth = 0.1;
    hoop(g, 0, 0, 0.74);
    for (const k of [-0.38, 0, 0.38]) {
      line(g, [k, -0.66], [k, 0.66]);
      line(g, [-0.66, k], [0.66, k]);
    }
  },
  duel(g) {
    jet(g, -0.3, 0.16, 0.6, 0.6);
    g.fillStyle = '#ff5f86';
    jet(g, 0.38, -0.16, 0.6, -2.5);
  },
  hotroof(g) {
    shape(g, [[-0.22, -0.3], [0.22, -0.3], [0.72, 0.74], [-0.72, 0.74]]);
    g.strokeStyle = INK;
    line(g, [0, -0.16], [0, 0.08]);
    line(g, [0, 0.26], [0, 0.6]);
    jet(g, 0, -0.56, 0.36, Math.PI);
  },
  tollkeeper(g) {
    oval(g, 0, -0.1, 0.9, 0.34);
    g.fillRect(-0.42, 0.16, 0.84, 0.24);
    for (const x of [-0.55, 0.55]) disc(g, x, 0.36, 0.16);
    shape(g, [[-0.12, -0.36], [0.12, -0.36], [0.2, -0.74], [-0.2, -0.74]]);
  },
};

/** A dart, nose toward `turn`. */
function dart(g, x, y, size, turn) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(size, size);
  shape(g, [[0, -1], [0.2, -0.6], [0.2, 0.4], [0.55, 0.9], [-0.55, 0.9], [-0.2, 0.4], [-0.2, -0.6]]);
  g.restore();
}
const bullet = (g, x, size) => shape(g, [[0, -0.9], [0.5, -0.3], [0.5, 0.9], [-0.5, 0.9], [-0.5, -0.3]].map(([px, py]) => [x + px * size, py * size]));
const arrow = (g, x, y, size, turn) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  shape(g, [[0, -size], [size, size * 0.7], [-size, size * 0.7]]);
  g.restore();
};

/** One for each hangar upgrade, by the thing that is bolted on. */
export const FITTINGS = {
  tanks(g) {
    g.fillRect(-0.55, -0.5, 1.1, 1.3);
    g.fillRect(-0.4, -0.85, 0.36, 0.3);
    g.strokeStyle = INK;
    line(g, [-0.3, -0.25], [0.3, 0.55]);
    line(g, [0.3, -0.25], [-0.3, 0.55]);
  },
  turbines(g) {
    hoop(g, 0, 0, 0.8);
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * TURN;
      shape(g, [[0, 0], [Math.cos(a) * 0.66, Math.sin(a) * 0.66], [Math.cos(a + 0.62) * 0.66, Math.sin(a + 0.62) * 0.66]]);
    }
  },
  lean(g) {
    shape(g, [[0, -0.95], [0.56, 0.1], [0.5, 0.56], [0.2, 0.84], [-0.2, 0.84], [-0.5, 0.56], [-0.56, 0.1]]);
    g.strokeStyle = INK;
    line(g, [-0.24, 0.3], [0.24, 0.3]);
  },
  burner(g) {
    shape(g, [[0.1, -1], [0.62, 0.1], [0.5, 0.65], [0, 0.95], [-0.5, 0.65], [-0.62, 0], [-0.3, -0.3], [-0.14, 0]]);
    g.fillStyle = INK;
    shape(g, [[0, 0.15], [0.24, 0.55], [0, 0.82], [-0.24, 0.55]]);
  },
  armour(g) {
    shape(g, [[0, -0.9], [0.76, -0.58], [0.66, 0.3], [0, 0.95], [-0.66, 0.3], [-0.76, -0.58]]);
  },
  flaps(g) {
    g.lineWidth = 0.26;
    hoop(g, 0.5, 0.7, 1.0, Math.PI, Math.PI * 1.5);
    arrow(g, 0.6, -0.3, 0.38, Math.PI / 2);
  },
  ailerons(g) {
    g.fillRect(-0.9, -0.09, 1.8, 0.18);
    disc(g, 0, 0, 0.24);
    arrow(g, -0.7, -0.5, 0.32, 0);
    arrow(g, 0.7, 0.5, 0.32, Math.PI);
  },
  spars(g) {
    line(g, [-0.85, -0.45], [0.85, -0.45]);
    line(g, [-0.85, 0.45], [0.85, 0.45]);
    line(g, [-0.85, 0.45], [-0.42, -0.45], [0, 0.45], [0.42, -0.45], [0.85, 0.45]);
  },
  darts(g) {
    for (const x of [-0.6, 0, 0.6]) dart(g, x, x ? 0.16 : -0.06, 0.8, 0);
  },
  fins(g) {
    hoop(g, -0.7, -0.5, 1.15, 0.5, 1.6);
    dart(g, 0.42, -0.28, 0.66, -0.3);
  },
  drums(g) {
    for (const x of [-0.62, 0, 0.62]) bullet(g, x, 0.5);
    g.fillRect(-0.9, 0.58, 1.8, 0.2);
  },
  heavy(g) {
    bullet(g, 0, 0.98);
    g.strokeStyle = INK;
    line(g, [-0.36, 0.45], [0.36, 0.45]);
  },
  nets: GOALS.alive,
  flares(g) {
    disc(g, 0, 0, 0.3);
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * TURN;
      line(g, [Math.cos(a) * 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 0.86, Math.sin(a) * 0.86]);
    }
  },
  computer(g) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line(g, [x * 0.75, y * 0.3], [x * 0.75, y * 0.75], [x * 0.3, y * 0.75]);
    disc(g, 0, 0, 0.26);
  },
  scope(g) {
    hoop(g, 0, 0, 0.6);
    for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) line(g, [x * 0.35, y * 0.35], [x * 0.92, y * 0.92]);
  },
  paint(g) {
    path(g, [[-0.95, 0], [-0.4, -0.48], [0.4, -0.48], [0.95, 0], [0.4, 0.48], [-0.4, 0.48]]);
    g.stroke();
    disc(g, 0, 0, 0.24);
    line(g, [-0.75, 0.8], [0.75, -0.8]);
  },
  gyro(g) {
    hoop(g, 0, 0, 0.82);
    g.beginPath();
    g.ellipse(0, 0, 0.82, 0.28, -0.5, 0, TURN);
    g.stroke();
    disc(g, 0, 0, 0.2);
  },
  legs(g) {
    line(g, [0, -0.9], [0, 0.2]);
    line(g, [-0.5, -0.8], [0, -0.1]);
    disc(g, 0, 0.5, 0.44);
    g.fillStyle = INK;
    disc(g, 0, 0.5, 0.15);
  },
  hook(g) {
    g.lineWidth = 0.22;
    line(g, [0.3, -0.9], [0.3, 0.35]);
    hoop(g, -0.12, 0.35, 0.42, 0, Math.PI * 0.95);
    arrow(g, -0.54, 0.2, 0.24, 0);
  },
  crew(g) {
    g.lineWidth = 0.3;
    line(g, [-0.6, 0.65], [0.28, -0.24]);
    hoop(g, 0.46, -0.44, 0.34, -0.2, Math.PI * 1.42);
  },
  brakes(g) {
    g.fillRect(-0.85, 0.62, 1.7, 0.24);
    for (const y of [-0.55, 0.12]) arrow(g, 0, y, 0.42, Math.PI);
  },
};

/** Draw a pictogram in one colour, `r` units from its middle to its edge. */
export function drawPictogram(g, table, id, x, y, r, colour) {
  const draw = table[id];
  if (!draw) return;
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.fillStyle = colour;
  g.strokeStyle = colour;
  g.lineWidth = 0.15;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw(g);
  g.restore();
}

// ---- the four skies, as four windows onto the same roofs ----

const SKY_TOP = { clear: ['#5a2a6e', '#ff8a3d'], night: ['#04061a', '#1b2a5c'], storm: ['#1c2036', '#4a4a78'], fog: ['#8f8aa0', '#c9b9bd'] };
const ROOFS = [[0, 0.42], [0.12, 0.6], [0.26, 0.36], [0.4, 0.7], [0.54, 0.46], [0.68, 0.62], [0.84, 0.4]];

export function drawSkyWindow(g, id, x, y, w, h) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const air = g.createLinearGradient(0, y, 0, y + h);
  SKY_TOP[id].forEach((c, i) => air.addColorStop(i, c));
  g.fillStyle = air;
  g.fillRect(x, y, w, h);
  if (id === 'clear') {
    g.fillStyle = '#ffe28a';
    disc(g, x + w * 0.34, y + h * 0.52, h * 0.24);
  } else if (id === 'night') {
    g.fillStyle = '#eef3ff';
    disc(g, x + w * 0.26, y + h * 0.28, h * 0.16);
    g.fillStyle = 'rgba(150,185,255,0.6)';
    shape(g, [[x + w * 0.5, y + h], [x + w * 0.7, y], [x + w * 0.98, y]]);
  }
  g.fillStyle = id === 'fog' ? '#6d6880' : '#100c1d';
  for (const [left, high] of ROOFS) g.fillRect(x + w * left, y + h * (1 - high * 0.72), w * 0.12, h);
  g.fillStyle = id === 'fog' ? '#f6dcae' : '#ffd35a';
  ROOFS.forEach(([left, high], i) => {
    for (let k = 0; k < 2; k += 1) g.fillRect(x + w * (left + 0.025 + (i + k) % 2 * 0.045), y + h * (1 - high * 0.72 + 0.1 + k * 0.14), w * 0.03, h * 0.06);
  });
  if (id === 'storm') {
    g.strokeStyle = 'rgba(190,205,255,0.75)';
    g.lineWidth = 2;
    for (let k = 0; k < 11; k += 1) line(g, [x + w * (k / 10), y + h * ((k * 0.37) % 0.8)], [x + w * (k / 10) - 5, y + h * ((k * 0.37) % 0.8) + 16]);
    g.fillStyle = '#ffffff';
    shape(g, [[0.6, 0], [0.42, 0.42], [0.53, 0.42], [0.4, 0.86], [0.72, 0.32], [0.59, 0.32], [0.74, 0]].map(([px, py]) => [x + w * px, y + h * py]));
  } else if (id === 'fog') {
    g.fillStyle = 'rgba(232,224,226,0.72)';
    for (const [py, high] of [[0.34, 0.12], [0.56, 0.16], [0.82, 0.2]]) g.fillRect(x, y + h * py, w, h * high);
  }
  g.restore();
}
