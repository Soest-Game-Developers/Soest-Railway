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
let musicElement = null;
let musicBuffers = [];
let musicIndex = 0;
let musicStarted = false;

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

  if (musicBuffers.some((buffer) => buffer)) playSong();
  else playSongElement();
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

/// The fallback: the browser plays the file itself when the game cannot
/// decode it, so the songs still come out of the speakers.
function playSongElement() {
  try {
    musicElement = new Audio(SONGS[musicIndex]);
    musicElement.volume = 0.35;
    musicElement.muted = muted;
    musicElement.addEventListener('ended', () => {
      musicIndex = (musicIndex + 1) % SONGS.length;
      playSongElement();
    });
    const started = musicElement.play();
    if (started && started.catch) started.catch(() => {});
  } catch {
    // No music at all: the game still runs.
  }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  if (musicElement) musicElement.muted = muted;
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

export function hornStop() {
  if (!ctx || !hornNodes) return;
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
