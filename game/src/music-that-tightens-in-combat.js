// The score, written as numbers and played by oscillators: a driving theme in D minor that gains drums
// and a faster bass when the shooting starts, a sting when the jet is hit, a slow cue on the ground.
// It shares the sound module's audio, so it too waits for the first key or click. M turns it off.

const BEAT = 60 / 136;
const STEP_SECONDS = BEAT / 4;
const AHEAD = 0.18;

/** Four bars, four chords: D minor, B flat, F, C. Notes are semitones above low D. */
const CHORDS = [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]];
/** The theme, one note per eighth, two passes long: a leap up, then a climb home. Null is a breath. */
const THEME = [
  24, null, null, 19, 24, null, 26, 27, 27, null, 26, 24, 20, null, null, null,
  22, null, null, 19, 22, null, 24, 27, 26, null, 24, 22, 19, null, 22, null,
  24, null, null, 19, 24, null, 26, 27, 32, null, 31, 27, 24, null, null, null,
  31, null, 29, 27, 31, null, 34, null, 29, null, 26, null, 22, null, 26, null,
];
const DRIVE = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1];
const pitch = (semitone) => 73.42 * 2 ** (semitone / 12);

export function createMusic(sounds) {
  let bus = null;
  let nextAt = 0;
  let step = 0;
  let on = true;
  let mood = 'off';

  function ready() {
    const audio = sounds.context();
    if (!audio) return null;
    if (!bus) {
      bus = audio.createGain();
      bus.gain.value = 0;
      bus.connect(sounds.output());
    }
    return audio;
  }

  function note(at, semitone, length, level, shape, bright) {
    const audio = sounds.context();
    const o = audio.createOscillator();
    o.type = shape;
    o.frequency.value = pitch(semitone);
    const soft = audio.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.setValueAtTime(bright, at);
    soft.frequency.exponentialRampToValueAtTime(Math.max(120, bright * 0.35), at + length);
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(soft).connect(g).connect(bus);
    o.start(at);
    o.stop(at + length + 0.02);
  }

  function drum(at, from, to, length, level) {
    const audio = sounds.context();
    const o = audio.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + length);
    const g = audio.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + length);
  }

  function playStep(at) {
    const chord = CHORDS[Math.floor(step / 16) % 4];
    const in16 = step % 16;
    if (mood === 'calm') {
      // On the ground: the same chords, rolled slowly, with a low note under each.
      if (in16 % 4 === 0) note(at, chord[in16 / 4] + 12, 1.5, 0.16, 'triangle', 1200);
      if (in16 === 0) note(at, chord[0], 2.2, 0.2, 'sine', 600);
      return;
    }
    const combat = mood === 'combat';
    if (combat ? DRIVE[in16] : in16 % 2 === 0) note(at, chord[0] + (in16 % 8 === 6 ? 12 : 0), STEP_SECONDS * 1.5, 0.26, 'sawtooth', combat ? 900 : 520);
    if (in16 === 0) for (const n of chord.slice(1)) note(at, n + 12, STEP_SECONDS * 15, 0.06, 'sawtooth', 900);
    const lead = step % 2 === 0 ? THEME[(step / 2) % THEME.length] : null;
    if (lead !== null) {
      note(at, lead, BEAT * 0.9, 0.13, 'square', combat ? 2600 : 1700);
      if (combat) note(at, lead + 12, BEAT * 0.6, 0.05, 'sawtooth', 2600);
    }
    if (in16 % 8 === 0) drum(at, 130, 42, 0.16, 0.5);
    if (combat && in16 % 8 === 4) drum(at, 320, 120, 0.1, 0.3);
    if (combat && in16 % 2 === 1) drum(at, 5200, 3800, 0.025, 0.05);
  }

  /** Which music this moment wants. */
  function moodOf(screen, world) {
    if (screen !== 'flight') return 'calm';
    const jet = world.jet;
    const hunted = world.missiles.some((m) => !m.friendly);
    const near = world.enemies.some((e) => e.hp > 0 && e.lockable && Math.hypot(e.pos[0] - jet.pos[0], e.pos[2] - jet.pos[2]) < 700);
    return hunted || (near && !world.missionWon) ? 'combat' : 'cruise';
  }

  return {
    /** Every frame: keep a fifth of a second of notes written ahead of the clock. */
    follow(screen, world) {
      const audio = ready();
      if (!audio || audio.state !== 'running') return;
      const now = audio.currentTime;
      mood = moodOf(screen, world);
      bus.gain.setTargetAtTime(on ? (screen === 'flight' ? 0.34 : 0.28) : 0, now, 0.25);
      if (nextAt < now) nextAt = now + 0.05;
      while (nextAt < now + AHEAD) {
        if (on) playStep(nextAt);
        step += 1;
        nextAt += mood === 'calm' ? STEP_SECONDS * 1.6 : STEP_SECONDS;
      }
    },
    /** A short brass stab when the jet is hit, and a rising one for a win. */
    react(events) {
      if (!on || !bus) return;
      const at = sounds.context().currentTime;
      for (const e of events) {
        if (e.type === 'jetHit') for (const n of [12, 18, 24]) note(at, n, 0.28, 0.14, 'sawtooth', 2400);
        else if (e.type === 'won') [12, 19, 24, 31].forEach((n, i) => note(at + i * 0.09, n, 0.6, 0.16, 'square', 2600));
      }
    },
    toggle() {
      on = !on;
      return on;
    },
    state: () => (bus ? (on ? mood : 'muted') : 'off'),
  };
}
