// Five faces drawn in code with the same flat colour and heavy ink as the aircraft. Each talks by
// opening its mouth; each has one thing you would know them by across a room.
export const CAST = {
  wren: { name: 'WREN ADAIR', role: 'PILOT', colour: '#ff8a2b', back: '#24506a' },
  tally: { name: 'TALLY BRISCOE', role: 'WEAPONS', colour: '#f4b81e', back: '#4a3564' },
  dove: { name: 'HARBOUR CONTROL', role: 'DOVE', colour: '#4df3e0', back: '#1f4a52' },
  shrike: { name: 'SHRIKE', role: 'RIVAL ACE', colour: '#ff3d6e', back: '#4a0f26' },
  brack: { name: 'CAPTAIN BRACK', role: 'GUTTERWIND GANG', colour: '#c8ff3d', back: '#3b3a18' },
};
const INK = '#0d0a16';

function shape(g, points, fill, line = 3) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.stroke();
  }
}
function oval(g, x, y, rx, ry, fill, line = 3) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.stroke();
  }
}
const face = (g, skin, shade) => {
  shape(g, [[38, 78], [62, 78], [66, 100], [34, 100]], shade);
  shape(g, [[27, 34], [73, 34], [72, 64], [60, 80], [50, 84], [40, 80], [28, 64]], skin);
  shape(g, [[58, 36], [72, 36], [71, 64], [60, 79], [52, 83], [60, 62]], shade, 0);
};
function eyes(g, y, mood = 0) {
  for (const s of [-1, 1]) {
    shape(g, [[50 + s * 5, y - 1 + mood], [50 + s * 18, y - 3 - mood], [50 + s * 17, y + 5], [50 + s * 6, y + 5]], '#fff', 2);
    oval(g, 50 + s * 11, y + 1.5, 2.8, 3.4, INK, 0);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(50 + s * 4, y - 6 + mood * 2);
    g.lineTo(50 + s * 20, y - 9 - mood);
    g.stroke();
  }
}
function mouth(g, y, open, wide = 9) {
  if (open) shape(g, [[50 - wide, y - 2], [50 + wide, y - 3], [50 + wide * 0.6, y + 6], [50 - wide * 0.6, y + 6]], '#5a1220', 2.5);
  else {
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(50 - wide, y);
    g.lineTo(50 + wide, y - 2);
    g.stroke();
  }
}

const faces = {
  wren(g, open) {
    face(g, '#b8734a', '#8c4f36');
    shape(g, [[22, 92], [78, 92], [84, 102], [16, 102]], '#33475f');
    eyes(g, 48, 1);
    mouth(g, 70, open);
    // Helmet with an orange stripe and the falcon's yellow ring, visor pushed up.
    shape(g, [[20, 56], [18, 26], [32, 8], [68, 8], [82, 26], [80, 56], [72, 56], [71, 36], [29, 36], [28, 56]], '#45607d');
    shape(g, [[44, 8], [56, 8], [58, 32], [42, 32]], '#d9641e', 2);
    shape(g, [[26, 24], [74, 24], [76, 37], [24, 37]], '#f2a71c');
    shape(g, [[30, 27], [50, 27], [46, 33], [29, 33]], '#ffe7a0', 0);
  },
  tally(g, open) {
    face(g, '#e0a880', '#b97c58');
    shape(g, [[14, 88], [86, 88], [92, 102], [8, 102]], '#d9a51e');
    shape(g, [[22, 46], [18, 22], [34, 8], [66, 8], [82, 22], [78, 46], [70, 34], [30, 34]], '#5b3620');
    for (const s of [-1, 1]) {
      oval(g, 50 + s * 12, 47, 11, 11, '#8a5a2a');
      oval(g, 50 + s * 12, 47, 7.5, 7.5, '#ffe25b', 2);
      shape(g, [[50 + s * 12 - 5, 43], [50 + s * 12 + 1, 42], [50 + s * 12 - 3, 49]], '#fff', 0);
    }
    if (open) mouth(g, 74, true, 8);
    shape(g, [[26, 70], [40, 61], [50, 65], [60, 61], [74, 70], [62, 73], [50, 70], [38, 73]], '#6b4226');
  },
  dove(g, open) {
    face(g, '#8a5a44', '#68402f');
    shape(g, [[18, 90], [82, 90], [88, 102], [12, 102]], '#1f7a80');
    eyes(g, 49, -1);
    mouth(g, 71, open, 7);
    shape(g, [[24, 36], [20, 70], [28, 60], [30, 38]], '#d8d4e2');
    shape(g, [[76, 36], [80, 70], [72, 60], [70, 38]], '#d8d4e2');
    shape(g, [[18, 32], [30, 10], [70, 10], [82, 32], [86, 38], [14, 38]], '#e9f1f1');
    shape(g, [[20, 30], [80, 30], [84, 38], [16, 38]], '#1b2b3a');
    oval(g, 50, 21, 6, 6, '#4df3e0');
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(22, 56);
    g.lineTo(24, 74);
    g.lineTo(38, 78);
    g.stroke();
  },
  shrike(g, open) {
    face(g, '#e9c6b6', '#c08f8a');
    shape(g, [[10, 102], [24, 78], [40, 92], [50, 100], [60, 92], [76, 78], [90, 102]], '#1d1a26');
    shape(g, [[24, 52], [22, 18], [44, 4], [78, 12], [74, 40], [58, 24], [36, 30], [30, 46]], '#f2f0fa');
    shape(g, [[24, 40], [76, 40], [78, 55], [58, 58], [50, 52], [42, 58], [22, 55]], '#b3182f');
    for (const s of [-1, 1]) shape(g, [[50 + s * 6, 50], [50 + s * 20, 44], [50 + s * 18, 52]], '#fff6d8', 2);
    mouth(g, 71, open, 8);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(60, 70);
    g.lineTo(65, 65);
    g.stroke();
  },
  brack(g, open) {
    face(g, '#c98a5e', '#9a6040');
    shape(g, [[8, 102], [20, 84], [80, 84], [92, 102]], '#5a2a55');
    shape(g, [[26, 60], [38, 66], [50, 64], [62, 66], [74, 60], [72, 84], [50, 98], [28, 84]], '#c9922e');
    for (let k = 0; k < 4; k += 1) oval(g, 34 + k * 10.5, 78, 2.2, 2.2, '#6b4a14', 2);
    eyes(g, 49, 2);
    mouth(g, 71, open, 10);
    shape(g, [[8, 34], [28, 22], [50, 4], [72, 22], [92, 34], [70, 40], [30, 40]], '#2a2233');
    shape(g, [[28, 33], [72, 33], [70, 40], [30, 40]], '#c8ff3d', 2);
  },
};

/** Draw a face in a square frame. `talking` flaps the mouth. */
export function drawPortrait(g, who, x, y, size, time, talking) {
  const cast = CAST[who];
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.beginPath();
  g.rect(0, 0, 100, 100);
  g.fillStyle = cast.back;
  g.fill();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let k = -2; k < 8; k += 2) {
    g.beginPath();
    g.moveTo(k * 20, 100);
    g.lineTo(k * 20 + 40, 0);
    g.lineTo(k * 20 + 56, 0);
    g.lineTo(k * 20 + 16, 100);
    g.fill();
  }
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  faces[who](g, talking && Math.sin(time * 19) > -0.1);
  g.restore();
  g.strokeStyle = cast.colour;
  g.lineWidth = Math.max(2.5, size * 0.04);
  g.strokeRect(x, y, size, size);
}
