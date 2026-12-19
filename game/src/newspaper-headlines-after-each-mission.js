// The Vesper Lantern, out an hour after every sortie. The headline knows the mission; the story under
// it quotes the line that decided the flight; the picture is drawn in ink dots.
import { INK, TYPE } from './instruments-that-look-flown.js';
import { wrapText } from './lock-brackets-and-rival-panel.js';

/** Headline when won, headline when lost, for each mission. */
export const HEADLINES = {
  firstlight: ['ROOFTOP GHOST FLIES AT DUSK', 'MYSTERY JET WAKES THE CITY, THEN BREAKS'],
  docks: ['DOCKS STAY LIT!', 'DOCKS GO DARK'],
  blimp: ['QUIET BLIMP, LOUD SECRET', 'SMUGGLERS SLIP THE NET'],
  tram: ['TRAM 9 CAUGHT IN MID-AIR!', 'TRAM 9 LOST TO THE HARBOUR'],
  mercy: ['MERCY TWO GETS THROUGH', 'HOSPITAL WAITS IN VAIN'],
  deadair: ['PIRATE RADIO GOES SILENT', 'PIRATES SING ALL NIGHT'],
  alive: ['THREE PIRATES, NICELY WRAPPED', 'NO PRISONERS, NO ANSWERS'],
  duel: ['SHRIKE FALLS FROM HER SUN', 'SHRIKE STILL QUEEN OF THE AIR'],
  hotroof: ['ROOFTOP HOLDS UNDER FIRE', 'ROOFTOP BURNS'],
  tollkeeper: ['NO MORE TOLLS!', 'CITY PAYS THE TOLL'],
};
/** Two sentences about this very sortie, every number read from how it was flown. */
function storyOf(world) {
  const { tally, condition, outcome, landing, mission } = world;
  const hull = Math.round(condition.hull);
  const fuel = Math.round((condition.fuel / condition.fuelMax) * 100);
  const downed = Object.values(tally.kills).reduce((s, n) => s + n, 0);
  const saved = tally.locksBroken + tally.shotsStopped;
  const pirates = downed ? `${downed} pirate machine${downed === 1 ? '' : 's'} came down` : 'Not one shot was needed';
  if (outcome.won) {
    const home = landing ? `The dark jet was back on its roof with ${hull}% of its hull and ${fuel}% fuel.` : 'The dark jet left over the harbour without landing.';
    return `${home} ${saved ? `${pirates}, and the towers stopped ${saved} shot${saved === 1 ? '' : 's'} meant for it.` : `${pirates} in ${Math.round(world.wonAt)} seconds.`}`;
  }
  const crew = world.crash ? 'Its crew of two came down by parachute, cross but whole.' : 'The jet got home. The job did not.';
  const why = condition.fuel <= 0 ? `Witnesses say the afterburner lit the sky for ${Math.round(condition.burnerSeconds)} seconds, then went out.` : `The sortie over ${mission.title === 'FIRST LIGHT' ? 'the Heights' : 'the city'} lasted ${Math.round(outcome.seconds)} seconds.`;
  return `${why} ${crew}`;
}

const BYLINES = ['BY PIP OLANDER, OUR WOMAN ON THE ROOF', 'BY GUS FENN, HARBOUR DESK', 'BY PIP OLANDER, FROM A TRAM WINDOW'];

function inkPicture(g, x, y, w, h, won) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = '#cbbf9f';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#8f846d';
  for (let i = 0; i < 11; i += 1) {
    const high = h * (0.25 + ((i * 37) % 50) / 100);
    g.fillRect(x + (i * w) / 11, y + h - high, w / 11 - 5, high);
  }
  g.fillStyle = '#6a604e';
  for (let px = 0; px < w; px += 7) for (let py = 0; py < h; py += 7) {
    g.beginPath();
    g.arc(x + px + ((py / 7) % 2) * 3.5, y + py, 0.6 + (py / h) * 2, 0, 7);
    g.fill();
  }
  g.translate(x + w * 0.5, y + h * 0.46);
  g.rotate(won ? -0.28 : 0.6);
  g.scale(h / 120, h / 120);
  g.fillStyle = INK;
  // The Kestrel in plan: straight wings, square tips, twin engines.
  g.beginPath();
  for (const [i, [px, py]] of [[0, -58], [5, -40], [8, -18], [13, -10], [13, 2], [48, 22], [48, 33], [14, 30], [13, 38], [26, 46], [26, 52], [9, 50], [8, 58], [1, 54]].entries()) i ? g.lineTo(px, py) : g.moveTo(px, py);
  for (const [px, py] of [[-1, 54], [-8, 58], [-9, 50], [-26, 52], [-26, 46], [-13, 38], [-14, 30], [-48, 33], [-48, 22], [-13, 2], [-13, -10], [-8, -18], [-5, -40]]) g.lineTo(px, py);
  g.closePath();
  g.fill();
  if (!won) {
    g.fillStyle = '#4a4236';
    for (let k = 0; k < 8; k += 1) {
      g.beginPath();
      g.arc(Math.sin(k * 2) * 6, 60 + k * 11, 8 + k * 2.4, 0, 7);
      g.fill();
    }
  }
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.strokeRect(x, y, w, h);
}

export function drawNewspaper(g, x, y, w, h, world, tilt) {
  const won = world.outcome.won;
  const headline = HEADLINES[world.mission.id][won ? 0 : 1];
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(tilt);
  g.translate(-w / 2, -h / 2);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(12, 14, w, h);
  g.fillStyle = '#efe4c6';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(0, 0, w, h);
  g.fillStyle = INK;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'center';
  g.font = `900 ${Math.min(46, w * 0.086)}px Georgia, "Times New Roman", serif`;
  g.fillText('The Vesper Lantern', w / 2, 50);
  g.fillRect(16, 62, w - 32, 3);
  g.font = `700 15px Georgia, serif`;
  g.textAlign = 'left';
  g.fillText('LATE CITY EDITION', 18, 82);
  g.textAlign = 'right';
  g.fillText('PRICE: ONE TRAM TOKEN', w - 18, 82);
  g.fillRect(16, 90, w - 32, 2);
  g.textAlign = 'center';
  let size = 66;
  let lines = wrapText(g, headline, w - 40, size, TYPE.head);
  while (lines.length > 2 || lines.some((t) => g.measureText(t).width > w - 36)) {
    size -= 2;
    lines = wrapText(g, headline, w - 40, size, TYPE.head);
  }
  lines.forEach((t, i) => g.fillText(t, w / 2, 98 + (i + 1) * size * 1.02));
  const top = 116 + lines.length * size * 1.02;
  const story = wrapText(g, storyOf(world), w - 48, 19);
  const picture = Math.max(70, h - top - 48 - story.length * 24);
  inkPicture(g, 20, top, w - 40, picture, won);
  g.textAlign = 'left';
  g.font = `700 14px Georgia, serif`;
  g.fillText(BYLINES[world.mission.stars - 1], 20, top + picture + 22);
  g.font = `800 19px ${TYPE.body}`;
  story.forEach((t, i) => g.fillText(t, 20, top + picture + 47 + i * 24));
  g.restore();
}
