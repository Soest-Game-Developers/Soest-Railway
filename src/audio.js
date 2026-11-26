// Every sound in the game, synthesised with the Web Audio API.
//
// There is nothing to load: an oscillator, a filtered noise buffer and a few
// gain envelopes give the AWS alarm, the horn, the door chime and the rumble of
// the wheels well enough that a file per sound would be a waste.
//
// Browsers refuse to start audio until the player has touched something, so
// unlockAudio() is called from the first pointer or key the game sees.

let ctx = null;
let master = null;
let railNoise = null;
let hornNodes = null;
let muted = false;

// The songs the service is run to, played one after the other and round
// again for as long as the game is up. Drop the two downloads from Suno into
// assets/ under exactly these names and they play; until then the game simply
// runs quietly.
const SONGS = [
  'assets/soest-railway-song.mp3',
  'assets/soest-grote-spooravontuur.mp3'
];

let musicGain = null;
let musicSource = null;
let musicBuffers = [];
let musicIndex = 0;
let musicStarted = false;

let tuneGain = null;
let tuneStarted = false;

/// Creates or resumes the audio context. Safe to call on every input event.
export function unlockAudio() {
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  startRailNoise();
  startMusic();
}

/// Fetches the two songs and plays them in turn. A browser that cannot
/// decode one of them still runs the game: it is simply quiet.
export async function startMusic() {
  if (!ctx || !master || musicStarted) return;
  musicStarted = true;

  musicGain = ctx.createGain();
  musicGain.gain.value = 0.45;
  musicGain.connect(master);

  for (const path of SONGS) {
    try {
      const response = await fetch(path);
      const data = await response.arrayBuffer();
      musicBuffers.push(await ctx.decodeAudioData(data));
    } catch (error) {
      // The song file is not there yet, or this browser cannot decode it.
      console.info(`Song not loaded: ${path}`);
      musicBuffers.push(null);
    }
  }

  if (musicBuffers.some((buffer) => buffer)) {
    playSong();
  } else {
    startTune();
  }
}

function playSong() {
  const buffer = musicBuffers[musicIndex];
  if (!buffer) {
    musicIndex = (musicIndex + 1) % SONGS.length;
    if (musicBuffers.some((entry) => entry)) playSong();
    return;
  }

  musicSource = ctx.createBufferSource();
  musicSource.buffer = buffer;
  musicSource.connect(musicGain);
  musicSource.onended = () => {
    musicIndex = (musicIndex + 1) % SONGS.length;
    playSong();
  };
  musicSource.start();
}

// ---------------------------------------------------------------------------
// the tune: the music the service is worked to when no song file is there
// ---------------------------------------------------------------------------

// A cheerful little four-bar turnaround, C, G, Am, F, played as a bass note
// under an arpeggio through each chord.
const CHORDS = [
  [261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63]
];

const BEAT = 60 / 100;
const BAR = BEAT * 4;

/// One note of the tune, on its own gain, so it sits under the engine.
function tuneNote(frequency, at, duration, gain, type) {
  if (!ctx || !tuneGain) return null;

  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;

  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  osc.connect(amp);
  amp.connect(tuneGain);
  osc.start(at);
  osc.stop(at + duration + 0.05);
  return osc;
}

/// Schedules one pass of the tune. The next pass is armed by the last note of
/// this one, so the loop needs no timer of its own.
function scheduleTune(startAt) {
  let last = null;

  for (let index = 0; index < CHORDS.length; index++) {
    const chord = CHORDS[index];
    const barAt = startAt + index * BAR;

    last = tuneNote(chord[0] / 2, barAt, BAR * 0.95, 0.09, 'sine');

    for (let step = 0; step < 8; step++) {
      const note = chord[step % 3] * (step > 3 ? 2 : 1);
      last = tuneNote(note, barAt + (step * BEAT) / 2, BEAT * 0.55, 0.03, 'triangle');
    }
  }

  if (last) last.onended = () => scheduleTune(startAt + CHORDS.length * BAR);
}

/// Starts the tune, which loops for as long as the game is up.
export function startTune() {
  if (!ctx || !master || tuneStarted) return;
  tuneStarted = true;

  tuneGain = ctx.createGain();
  tuneGain.gain.value = 0.55;
  tuneGain.connect(master);
  scheduleTune(ctx.currentTime + 0.2);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

function blip(freq, duration, { type = 'sine', gain = 0.2, sweep = 0 } = {}) {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (sweep !== 0) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, freq + sweep),
      now + duration
    );
  }
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp);
  amp.connect(master);
  osc.start(now);
  osc.stop(now + duration + 0.06);
}

/// Brown-ish noise reads as rolling stock far better than white noise does.
function rumbleBuffer() {
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.4;
  }
  return buffer;
}

function startRailNoise() {
  if (!ctx || railNoise) return;
  const source = ctx.createBufferSource();
  source.buffer = rumbleBuffer();
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
  railNoise = { source, filter, gain, last: -1 };
}

/// How loud and how bright the wheels are, from 0 to about 0.3.
export function setRailNoise(level) {
  if (!railNoise) return;
  const clamped = Math.max(0, Math.min(0.28, level));
  if (Math.abs(clamped - railNoise.last) < 0.004) return;
  railNoise.last = clamped;
  railNoise.gain.gain.value = clamped;
  railNoise.filter.frequency.value = 240 + clamped * 2800;
}

export function click() {
  blip(1500, 0.05, { type: 'square', gain: 0.1, sweep: -700 });
}

export function awsAlert() {
  if (!ctx) return;
  blip(880, 0.14, { type: 'sine', gain: 0.2 });
  window.setTimeout(() => blip(660, 0.14, { type: 'sine', gain: 0.2 }), 165);
  window.setTimeout(() => blip(880, 0.14, { type: 'sine', gain: 0.2 }), 330);
}

export function chime() {
  if (!ctx) return;
  blip(1046, 0.3, { type: 'sine', gain: 0.16 });
  window.setTimeout(() => blip(784, 0.42, { type: 'sine', gain: 0.16 }), 240);
}

/// The signaller's radio: the squelch of the set opening, then a call tone.
export function radioCall() {
  if (!ctx) return;
  blip(1400, 0.05, { type: 'square', gain: 0.09, sweep: -900 });
  window.setTimeout(() => blip(1180, 0.09, { type: 'sine', gain: 0.17 }), 90);
  window.setTimeout(() => blip(880, 0.12, { type: 'sine', gain: 0.17 }), 220);
}

/// The guard's whistle: two short, bright notes that carry down a platform.
export function guardWhistle() {
  if (!ctx) return;
  blip(1760, 0.16, { type: 'square', gain: 0.17 });
  window.setTimeout(() => blip(1760, 0.24, { type: 'square', gain: 0.17 }), 230);
}

export function successTone() {
  if (!ctx) return;
  [523, 659, 784, 1046].forEach((f, i) => {
    window.setTimeout(() => blip(f, 0.26, { type: 'triangle', gain: 0.16 }), i * 105);
  });
}

export function failTone() {
  if (!ctx) return;
  blip(320, 0.5, { type: 'sawtooth', gain: 0.14, sweep: -180 });
  window.setTimeout(() => blip(200, 0.6, { type: 'sawtooth', gain: 0.14, sweep: -120 }), 180);
}

export function hornStart() {
  if (!ctx || hornNodes) return;
  const now = ctx.currentTime;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(0.24, now + 0.06);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1700;

  const oscs = [311, 370, 466].map((frequency) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = frequency;
    osc.connect(filter);
    osc.start(now);
    return osc;
  });

  filter.connect(amp);
  amp.connect(master);
  hornNodes = { amp, oscs };
}

export function hornStop() {  if (!ctx || !hornNodes) return;
  const now = ctx.currentTime;
  const stopping = hornNodes;
  hornNodes = null;
  stopping.amp.gain.cancelScheduledValues(now);
  stopping.amp.gain.setValueAtTime(0.24, now);
  stopping.amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  for (const osc of stopping.oscs) {
    try {
      osc.stop(now + 0.22);
    } catch {
      // Already stopped; nothing to do.
    }
  }
}


// ---------------------------------------------------------------------------
// the goods workings
// ---------------------------------------------------------------------------

let freightNoise = null;

/// The rumble of a goods train: a low, heavy beat under the line, set by how
/// close the workings are.
export function setFreightNoise(level) {
  if (!ctx || !master) return;
  if (!freightNoise) {
    const source = ctx.createBufferSource();
    source.buffer = rumbleBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    freightNoise = { gain, filter, last: -1 };
  }
  const clamped = Math.max(0, Math.min(0.22, level));
  if (Math.abs(clamped - freightNoise.last) < 0.004) return;
  freightNoise.last = clamped;
  freightNoise.gain.gain.value = clamped;
  freightNoise.filter.frequency.value = 120 + clamped * 500;
}

/// The goods horn: a deeper two-tone than the passenger units'.
export function freightHorn() {
  if (!ctx) return;
  blip(196, 0.7, { type: 'sawtooth', gain: 0.17 });
  window.setTimeout(() => blip(247, 0.8, { type: 'sawtooth', gain: 0.15 }), 520);
}


/// The crackle of the pantograph at the wire: a short, sharp spit.
export function sparkCrackle() {
  if (!ctx) return;
  blip(2400, 0.06, { type: 'square', gain: 0.05, sweep: -1600 });
  window.setTimeout(() => blip(1800, 0.05, { type: 'square', gain: 0.04, sweep: -1100 }), 55);
}


/// The bell at the level crossing: a bright, quick double ding.
export function crossingDing() {
  if (!ctx) return;
  blip(1320, 0.16, { type: 'triangle', gain: 0.11 });
  window.setTimeout(() => blip(990, 0.2, { type: 'triangle', gain: 0.09 }), 150);
}
