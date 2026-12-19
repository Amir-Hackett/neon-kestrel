// Every sound is made here with Web Audio: engines that follow the throttle, guns, darts, blasts, the
// lock tone that quickens as the ring closes. Nothing plays until the first key or click.
import { clamp } from './vector-math.js';

export function createSounds() {
  let audio = null;
  let out = null;
  let hiss = null;
  let engine = null;
  let nextTone = 0;
  let nextCannon = 0;

  function wake() {
    if (audio) {
      if (audio.state === 'suspended') audio.resume();
      return audio;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return null;
    audio = new Context();
    out = audio.createGain();
    out.gain.value = 0.42;
    const squeeze = audio.createDynamicsCompressor();
    out.connect(squeeze).connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    engine = startEngine();
    return audio;
  }

  /** Two detuned turbines under a band of rushing air. */
  function startEngine() {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const air = audio.createBufferSource();
    air.buffer = hiss;
    air.loop = true;
    const band = audio.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.6;
    air.connect(band).connect(gain);
    const whine = [0, 1].map((i) => {
      const o = audio.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = i * 14;
      const soft = audio.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 420;
      const level = audio.createGain();
      level.gain.value = 0.16;
      o.connect(soft).connect(level).connect(gain);
      o.start();
      return o;
    });
    air.start();
    gain.connect(out);
    return { gain, band, whine };
  }

  function burst(length, from, to, level, type = 'lowpass', late = 0) {
    const t = audio.currentTime + late;
    const s = audio.createBufferSource();
    s.buffer = hiss;
    const f = audio.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + length);
    const g = audio.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.4, length);
  }

  function tone(from, to, length, level, type = 'square', late = 0) {
    const t = audio.currentTime + late;
    const o = audio.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = audio.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + length);
  }

  const EFFECTS = {
    cannon() {
      if (audio.currentTime < nextCannon) return;
      nextCannon = audio.currentTime + 0.05;
      burst(0.09, 2600, 300, 0.4);
    },
    enemyShot: () => burst(0.07, 1300, 260, 0.12),
    dart: () => burst(0.9, 900, 4200, 0.42, 'bandpass'),
    net: () => tone(240, 900, 0.22, 0.2, 'triangle'),
    flare: () => burst(0.5, 5200, 900, 0.22, 'highpass'),
    blast: () => burst(0.8, 900, 50, 0.6),
    kill() {
      burst(1.2, 1100, 40, 0.85);
      tone(110, 34, 0.7, 0.4, 'triangle');
    },
    bossDown: () => [0, 0.25, 0.55, 0.9].forEach((d) => burst(1.6, 800, 36, 0.8, 'lowpass', d)),
    breakUp(e) {
      burst(2.6, 1000, 30, 1);
      tone(90, 24, 1.8, 0.55, 'triangle');
      burst(1.2, 500, 60, 0.5, 'lowpass', 0.5);
      if (e.where === 'tower') for (const d of [0.05, 0.2, 0.42, 0.7]) burst(0.5, 7000, 3200, 0.3, 'highpass', d);
      if (e.where === 'street' || e.where === 'roof') burst(1.9, 2600, 500, 0.5, 'bandpass', 0.3);
      if (e.where === 'water') burst(2.4, 1800, 240, 0.8, 'bandpass', 0.1);
    },
    eject: () => burst(0.6, 600, 3800, 0.4, 'bandpass'),
    enemyRocket: () => burst(0.5, 1400, 300, 0.4, 'bandpass'),
    lightning() {
      burst(0.25, 6000, 900, 0.5, 'highpass', 0.15);
      burst(3.2, 420, 30, 0.8, 'lowpass', 0.3);
    },
    gust: () => burst(2.6, 300, 1300, 0.4, 'bandpass', 0.7),
    lit: () => tone(880, 620, 0.35, 0.16, 'square'),
    nearMiss: () => burst(0.45, 4200, 260, 0.6, 'bandpass'),
    splash: () => burst(1.1, 1500, 260, 0.3, 'bandpass'),
    pieceHit() {
      if (audio.currentTime < nextCannon) return;
      nextCannon = audio.currentTime + 0.12;
      burst(0.16, 3400, 500, 0.16, 'bandpass');
    },
    fuelOut: () => tone(260, 40, 2.2, 0.3, 'sawtooth'),
    jetHit() {
      burst(0.18, 2000, 200, 0.45);
      tone(320, 90, 0.16, 0.22);
    },
    scrape: () => burst(0.5, 3200, 800, 0.5, 'bandpass'),
    ring: () => [660, 880, 1320].forEach((f, i) => tone(f, f, 0.22, 0.16, 'triangle', i * 0.07)),
    netted: () => [520, 780].forEach((f, i) => tone(f, f, 0.2, 0.18, 'triangle', i * 0.09)),
    caught: () => [440, 660, 880].forEach((f, i) => tone(f, f, 0.3, 0.2, 'triangle', i * 0.1)),
    tagged: () => [700, 700].forEach((f, i) => tone(f, f, 0.09, 0.18, 'square', i * 0.14)),
    cable: () => tone(1400, 160, 0.3, 0.3, 'sawtooth'),
    landed: () => burst(0.5, 3600, 1400, 0.4, 'bandpass'),
    launch: () => burst(1.1, 300, 2600, 0.5, 'bandpass'),
    gear: () => tone(130, 90, 0.35, 0.16, 'sawtooth'),
    empty: () => tone(180, 150, 0.1, 0.16),
    say: () => burst(0.05, 3000, 2000, 0.12, 'bandpass'),
    bingo: () => [880, 660, 880, 660].forEach((f, i) => tone(f, f, 0.12, 0.16, 'square', i * 0.15)),
  };

  function react(events) {
    if (audio) for (const e of events) EFFECTS[e.type]?.(e);
  }

  /** Follow the jet: engine note, lock tone, missile warble. Pass null when nobody is flying. */
  function follow(world) {
    if (!audio) return;
    const t = audio.currentTime;
    const flying = world && (world.phase === 'flying' || world.phase === 'deck');
    const jet = world?.jet;
    const power = flying ? (world.condition.fuelOut ? 0 :0.25 + jet.throttle * 0.5 + (jet.burner ? 0.5 : 0)) : 0;
    // Dry tanks leave only a breath of wind: the glide is the quietest thing in the game.
    const dry = flying && world.condition.fuelOut;
    engine.gain.gain.setTargetAtTime(dry ? 0.03 : flying ? 0.10 + power * 0.22 : 0, t, dry ? 0.7 : 0.12);
    if (!flying) return;
    engine.band.frequency.setTargetAtTime(220 + jet.speed * 4 + (jet.burner ? 700 : 0), t, 0.15);
    for (const o of engine.whine) o.frequency.setTargetAtTime(52 + power * 92, t, 0.2);
    if (t < nextTone || world.phase !== 'flying') return;
    const hunted = world.missiles.some((m) => !m.friendly && m.target === jet);
    const { target, share } = world.lock;
    if (world.dive.pullUp) {
      // The ground comes first: two rising whoops a second, over everything else.
      tone(430, 1150, 0.3, 0.3, 'sawtooth');
      nextTone = t + 0.42;
    } else if (hunted) {
      tone(1250, 820, 0.11, 0.16);
      nextTone = t + 0.17;
    } else if (target && !target.tagOnly && share > 0.15) {
      const ready = share >= 0.85;
      tone(ready ? 1180 : 760, ready ? 1180 : 760, 0.05, 0.06);
      nextTone = t + clamp(0.5 - share * 0.42, 0.08, 0.5);
    }
  }

  return { wake, react, follow, context: () => audio, output: () => out };
}
