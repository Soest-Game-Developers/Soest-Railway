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

// The sounds are kept in five groups, each of which the player can turn off and
// on from the desk: the score, the wheels, the horns, the warnings and the
// voice of the stations and the conductor.
const channels = {
  music: true,
  engine: true,
  horn: true,
  effects: true,
  voice: true
};

/// Whether a group of sounds is turned on.
export function isChannelOn(name) {
  return channels[name] !== false;
}

/// Turns a group of sounds on or off, and answers with the whole of the set.
export function setChannel(name, on) {
  if (!(name in channels)) return { ...channels };
  channels[name] = Boolean(on);
  if (name === 'engine') {
    if (!channels.engine) {
      if (railNoise) railNoise.gain.gain.value = 0;
      if (freightNoise && freightNoise.gain) freightNoise.gain.value = 0;
    }
  }
  if (name === 'music') applyMusicLevel();
  return { ...channels };
}

/// The five groups of sounds, as they stand.
export function channelState() {
  return { ...channels };
}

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

/// Starts the music the game is worked to. The score is the one the game
/// ships with: it is made of oscillators, so there is nothing to fetch and
/// nothing to fail to load.
export function startMusic() {
  if (!ctx || !master) return;
  startTune();
}

// ---------------------------------------------------------------------------
// the music: the score the service is worked to
// ---------------------------------------------------------------------------
//
// There is no song file in the game, so the music is made of oscillators: a
// sixteen-bar score in A minor, played two bars at a time so a change of mood
// is heard within a few seconds. A pad holds the chord, a walking bass tells
// the bar, a plucked arpeggio runs through it and a tune sits over the top,
// with a soft pulse under it. A made reverb gives it a room to stand in and a
// low-pass keeps it under the engine rather than on top of it.

/// A note of the score by its MIDI number, as a frequency in hertz.
function hertz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// The chords the score is built on: three notes over a root an octave below.
const CHORDS = {
  Am: { notes: [57, 60, 64] },
  F: { notes: [53, 57, 60] },
  C: { notes: [48, 52, 55] },
  G: { notes: [55, 59, 62] },
  Dm: { notes: [50, 53, 57] },
  Em: { notes: [52, 55, 59] }
};

// Two pieces, both in A minor so one leads into the other: the day's, which is
// the tune of the road, and the evening's, which is the same line worked more
// slowly. They are played one after the other, sixteen bars each.
const PIECES = [
  {
    chords: [
      'Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'C',
      'Dm', 'Am', 'Em', 'G', 'F', 'C', 'G', 'Am'
    ],
    melody: [
      [0, 0, 69, 1.5], [0, 1.5, 72, 0.5], [0, 2, 76, 1.5],
      [1, 0, 72, 1], [1, 1, 69, 1], [1, 2, 65, 2],
      [2, 0, 67, 1.5], [2, 1.5, 64, 0.5], [2, 2, 67, 2],
      [3, 0, 74, 2], [3, 2, 71, 1], [3, 3, 67, 1],
      [4, 0, 69, 1.5], [4, 1.5, 72, 0.5], [4, 2, 76, 1.5],
      [5, 0, 77, 1.5], [5, 1.5, 76, 0.5], [5, 2, 72, 2],
      [6, 0, 74, 1], [6, 1, 71, 1], [6, 2, 67, 2],
      [7, 0, 76, 1], [7, 1, 72, 1], [7, 2, 67, 2],
      [8, 0, 65, 1.5], [8, 1.5, 69, 0.5], [8, 2, 74, 2],
      [9, 0, 72, 1.5], [9, 1.5, 71, 0.5], [9, 2, 69, 2],
      [10, 0, 71, 1.5], [10, 1.5, 67, 0.5], [10, 2, 64, 2],
      [11, 0, 74, 1], [11, 1, 71, 1], [11, 2, 67, 1], [11, 3, 71, 1],
      [12, 0, 69, 1.5], [12, 1.5, 72, 0.5], [12, 2, 77, 2],
      [13, 0, 76, 1.5], [13, 1.5, 74, 0.5], [13, 2, 72, 2],
      [14, 0, 71, 1], [14, 1, 74, 1], [14, 2, 79, 1.5],
      [15, 0, 72, 1], [15, 1, 71, 1], [15, 2, 69, 2]
    ]
  },
  {
    chords: [
      'Am', 'Em', 'F', 'C', 'Dm', 'Am', 'Em', 'Am',
      'F', 'C', 'G', 'Em', 'Am', 'F', 'Em', 'Am'
    ],
    melody: [
      [0, 0, 64, 2], [0, 2, 72, 2],
      [1, 0, 71, 1.5], [1, 1.5, 67, 0.5], [1, 2, 64, 2],
      [2, 0, 65, 2], [2, 2, 69, 1], [2, 3, 72, 1],
      [3, 0, 76, 1.5], [3, 1.5, 72, 0.5], [3, 2, 67, 2],
      [4, 0, 74, 1.5], [4, 1.5, 72, 0.5], [4, 2, 69, 2],
      [5, 0, 72, 2], [5, 2, 76, 1.5],
      [6, 0, 71, 2], [6, 2, 64, 1], [6, 3, 67, 1],
      [7, 0, 69, 4],
      [8, 0, 77, 1.5], [8, 1.5, 76, 0.5], [8, 2, 74, 2],
      [9, 0, 72, 1.5], [9, 1.5, 74, 0.5], [9, 2, 76, 2],
      [10, 0, 74, 2], [10, 2, 71, 1], [10, 3, 67, 1],
      [11, 0, 76, 2], [11, 2, 71, 1.5],
      [12, 0, 69, 1.5], [12, 1.5, 72, 0.5], [12, 2, 76, 2],
      [13, 0, 77, 1.5], [13, 1.5, 76, 0.5], [13, 2, 72, 2],
      [14, 0, 71, 2], [14, 2, 67, 1.5],
      [15, 0, 69, 4]
    ]
  }
];

let musicScore = 0;

// The tune over it, bar by bar: the beat it starts on, its note and how long
// it is held, in beats of four to the bar.
const MELODY = [
  [0, 0, 69, 1.5], [0, 1.5, 72, 0.5], [0, 2, 76, 1.5],
  [1, 0, 72, 1], [1, 1, 69, 1], [1, 2, 65, 2],
  [2, 0, 67, 1.5], [2, 1.5, 64, 0.5], [2, 2, 67, 2],
  [3, 0, 74, 2], [3, 2, 71, 1], [3, 3, 67, 1],
  [4, 0, 69, 1.5], [4, 1.5, 72, 0.5], [4, 2, 76, 1.5],
  [5, 0, 77, 1.5], [5, 1.5, 76, 0.5], [5, 2, 72, 2],
  [6, 0, 74, 1], [6, 1, 71, 1], [6, 2, 67, 2],
  [7, 0, 76, 1], [7, 1, 72, 1], [7, 2, 67, 2],
  [8, 0, 65, 1.5], [8, 1.5, 69, 0.5], [8, 2, 74, 2],
  [9, 0, 72, 1.5], [9, 1.5, 71, 0.5], [9, 2, 69, 2],
  [10, 0, 71, 1.5], [10, 1.5, 67, 0.5], [10, 2, 64, 2],
  [11, 0, 74, 1], [11, 1, 71, 1], [11, 2, 67, 1], [11, 3, 71, 1],
  [12, 0, 69, 1.5], [12, 1.5, 72, 0.5], [12, 2, 77, 2],
  [13, 0, 76, 1.5], [13, 1.5, 74, 0.5], [13, 2, 72, 2],
  [14, 0, 71, 1], [14, 1, 74, 1], [14, 2, 79, 1.5],
  [15, 0, 72, 1], [15, 1, 71, 1], [15, 2, 69, 2]
];

// What the music is doing: the start screen and the cards are worked to the
// full score, the cab to a quieter one under the engine, and the night to the
// sparsest of the three.
const MOODS = {
  menu: {
    level: 0.5,
    cut: 2600,
    layers: { pad: 1, bass: 1, pluck: 1, lead: 1, pulse: 1 }
  },
  drive: {
    level: 0.3,
    cut: 1900,
    layers: { pad: 0.9, bass: 1, pluck: 0.55, lead: 0.5, pulse: 0.35 }
  },
  night: {
    level: 0.32,
    cut: 1200,
    layers: { pad: 1, bass: 0.9, pluck: 0, lead: 0.85, pulse: 0 }
  }
};

const MUSIC_BEAT = 60 / 96;
const MUSIC_BAR = MUSIC_BEAT * 4;
// Bars scheduled in one pass, which is how quickly a change of mood is heard.
const MUSIC_BARS = 2;

let musicMix = null;
let musicTone = null;
let musicMood = 'menu';
let musicBar = 0;
let shakerBuffer = null;
let engineDuck = 0;

/// A hall for the score to stand in, made from noise falling away.
function reverbImpulse(seconds = 1.7) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
    }
  }
  return buffer;
}

/// A note held through the bar: two sawtooths a few cents apart through their
/// own filter, so the pad breathes rather than standing still.
function padVoice(notes, at, duration, gain) {
  if (!ctx || !musicMix) return null;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1500;
  filter.Q.value = 0.6;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.45);
  amp.gain.setValueAtTime(Math.max(0.0002, gain), at + Math.max(0.5, duration - 0.35));
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  filter.connect(amp);
  amp.connect(musicMix);

  let last = null;
  for (const note of notes) {
    for (const detune of [-6, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hertz(note);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + duration + 0.05);
      last = osc;
    }
  }
  return last;
}

/// The bass under the bar: a sine with a little triangle over it, soft enough
/// to sit under the engine.
function bassVoice(freq, at, duration, gain) {
  if (!ctx || !musicMix) return null;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  filter.connect(amp);
  amp.connect(musicMix);

  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.value = freq;
  body.connect(filter);
  body.start(at);
  body.stop(at + duration + 0.05);

  const edge = ctx.createOscillator();
  edge.type = 'triangle';
  edge.frequency.value = freq * 2;
  const edgeGain = ctx.createGain();
  edgeGain.gain.value = 0.18;
  edge.connect(edgeGain);
  edgeGain.connect(filter);
  edge.start(at);
  edge.stop(at + duration + 0.05);

  return edge;
}

/// A plucked note of the arpeggio, panned a little to its side of the line.
function pluckVoice(freq, at, duration, gain, pan = 0) {
  if (!ctx || !musicMix) return null;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  const place = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (place) {
    place.pan.value = Math.max(-1, Math.min(1, pan));
    amp.connect(place);
    place.connect(musicMix);
  } else {
    amp.connect(musicMix);
  }

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  osc.connect(amp);
  osc.start(at);
  osc.stop(at + duration + 0.05);

  const shine = ctx.createOscillator();
  shine.type = 'sine';
  shine.frequency.value = freq * 2;
  const shineGain = ctx.createGain();
  shineGain.gain.value = 0.22;
  shine.connect(shineGain);
  shineGain.connect(amp);
  shine.start(at);
  shine.stop(at + duration + 0.05);

  return osc;
}

/// The tune: a triangle with a little vibrato on it, sitting over the pad.
function leadVoice(freq, at, duration, gain) {
  if (!ctx || !musicMix) return null;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 3000;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.06);
  amp.gain.setValueAtTime(Math.max(0.0002, gain), at + Math.max(0.08, duration - 0.18));
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  filter.connect(amp);
  amp.connect(musicMix);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  osc.connect(filter);
  osc.start(at);
  osc.stop(at + duration + 0.05);

  // The vibrato is in cents, a hand's width of it, and it comes in after the
  // note has spoken rather than with it.
  const vibrato = ctx.createOscillator();
  vibrato.type = 'sine';
  vibrato.frequency.value = 5.1;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(7, at + 0.22);
  vibrato.connect(depth);
  depth.connect(osc.detune);
  vibrato.start(at);
  vibrato.stop(at + duration + 0.05);

  return osc;
}

/// The pulse of the bar: a soft kick on the one and the three, a brushed
/// shaker on the two and the four.
function pulseVoice(kind, at, gain) {
  if (!ctx || !musicMix) return;

  if (kind === 'kick') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.13);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.5), at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(amp);
    amp.connect(musicMix);
    osc.start(at);
    osc.stop(at + 0.2);
    return;
  }

  if (!shakerBuffer) {
    const length = Math.floor(ctx.sampleRate * 0.12);
    shakerBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = shakerBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = shakerBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 4200;
  const amp = ctx.createGain();
  amp.gain.value = Math.max(0.0002, gain * 0.16);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(musicMix);
  source.start(at);
}

/// One bar of the score, in the mood in force: every voice it asks for,
/// scheduled together so the bar is played as one thing.
function scheduleBar(index, at) {
  const piece = PIECES[musicScore % PIECES.length];
  const bars = piece.chords.length;
  const chord = CHORDS[piece.chords[index % bars]];
  const mood = MOODS[musicMood] || MOODS.menu;
  const layers = mood.layers;
  let tail = null;

  if (layers.pad) {
    tail = padVoice(chord.notes, at, MUSIC_BAR * 0.98, 0.032 * layers.pad) || tail;
  }

  if (layers.bass) {
    const root = chord.notes[0] - 12;
    bassVoice(hertz(root), at, MUSIC_BAR * 0.44, 0.13 * layers.bass);
    bassVoice(hertz(root + 7), at + MUSIC_BAR * 0.5, MUSIC_BAR * 0.4, 0.1 * layers.bass);
  }

  if (layers.pluck) {
    const pattern = [0, 1, 2, 1, 2, 1, 2, 1];
    for (let step = 0; step < 8; step++) {
      const note = chord.notes[pattern[step]] + (step > 3 ? 12 : 0);
      pluckVoice(
        hertz(note),
        at + (step * MUSIC_BEAT) / 2,
        MUSIC_BEAT * 0.55,
        0.03 * layers.pluck,
        step % 2 ? 0.4 : -0.4
      );
    }
  }

  if (layers.lead) {
    for (const [bar, beat, midi, beats] of piece.melody) {
      if (bar !== index % bars) continue;
      leadVoice(
        hertz(midi),
        at + beat * MUSIC_BEAT,
        Math.max(0.12, beats * MUSIC_BEAT * 0.94),
        0.05 * layers.lead
      );
    }
  }

  if (layers.pulse) {
    pulseVoice('kick', at, layers.pulse);
    pulseVoice('kick', at + 2 * MUSIC_BEAT, layers.pulse * 0.8);
    pulseVoice('shaker', at + MUSIC_BEAT, layers.pulse);
    pulseVoice('shaker', at + 3 * MUSIC_BEAT, layers.pulse);
  }

  return tail;
}

/// Plays the score on from where it was left: the last note of a pass arms the
/// next one, so the music needs no timer of its own.
function schedulePass(at) {
  if (!ctx || !musicMix) return;

  let tail = null;
  for (let i = 0; i < MUSIC_BARS; i++) {
    tail = scheduleBar(musicBar + i, at + i * MUSIC_BAR) || tail;
  }
  musicBar = (musicBar + MUSIC_BARS) % PIECES[musicScore % PIECES.length].chords.length;
  // One piece leads into the other, sixteen bars at a time.
  if (musicBar === 0) musicScore = (musicScore + 1) % PIECES.length;

  const next = at + MUSIC_BARS * MUSIC_BAR;
  if (tail) {
    tail.onended = () => {
      if (ctx) schedulePass(Math.max(next, ctx.currentTime + 0.05));
    };
  }
}

/// How loud the music sits, and how much of it is let through: the mood in
/// force, ducked further while the wheels are loud.
function applyMusicLevel() {
  if (!ctx || !tuneGain) return;

  const mood = MOODS[musicMood] || MOODS.menu;
  const duck = 1 - Math.min(0.5, engineDuck * 0.5);
  const now = ctx.currentTime;

  tuneGain.gain.setTargetAtTime(
    (channels.music ? mood.level : 0) * duck,
    now,
    0.35
  );
  if (musicTone) musicTone.frequency.setTargetAtTime(mood.cut, now, 0.6);
}

/// Picks the music in force: the start screen and the cards are worked to the
/// whole score, the cab to a quieter one, the night to the sparsest.
export function setMusicMood(mood = 'menu') {
  const next = MOODS[mood] ? mood : 'menu';
  if (next === musicMood) return;
  musicMood = next;
  applyMusicLevel();
}

/// Starts the score, which plays for as long as the game is up.
export function startTune() {
  if (!ctx || !master || tuneStarted) return;
  tuneStarted = true;

  musicMix = ctx.createGain();
  musicMix.gain.value = 1;

  musicTone = ctx.createBiquadFilter();
  musicTone.type = 'lowpass';
  musicTone.frequency.value = MOODS[musicMood].cut;
  musicTone.Q.value = 0.4;

  tuneGain = ctx.createGain();
  tuneGain.gain.value = 0;

  musicMix.connect(musicTone);
  musicTone.connect(tuneGain);
  tuneGain.connect(master);

  // The hall: a little of the score sent through a made reverb and mixed back
  // under the dry signal.
  const hall = ctx.createConvolver();
  hall.buffer = reverbImpulse();
  const send = ctx.createGain();
  send.gain.value = 0.3;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  musicTone.connect(send);
  send.connect(hall);
  hall.connect(wet);
  wet.connect(master);

  applyMusicLevel();
  schedulePass(ctx.currentTime + 0.3);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

function blip(freq, duration, { type = 'sine', gain = 0.2, sweep = 0 } = {}) {
  if (!ctx || !master || !channels.effects) return;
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
  const clamped = channels.engine ? Math.max(0, Math.min(0.28, level)) : 0;
  if (Math.abs(clamped - railNoise.last) < 0.004) return;
  railNoise.last = clamped;
  railNoise.gain.gain.value = clamped;
  railNoise.filter.frequency.value = 240 + clamped * 2800;

  // The wheels are loud when the train is at speed: the score gives way to
  // them rather than fighting them.
  engineDuck = clamped / 0.28;
  applyMusicLevel();
}

/// The pointwork under the wheels: the two clacks of a bogie running across
/// the frog, with the low knock of the blades under them.
export function switchClunk() {
  if (!ctx || !master) return;
  const now = ctx.currentTime;

  // A clack is a short burst of noise with the ring taken out of it, which is
  // what a wheel on a rail joint sounds like from inside the cab.
  for (const [delay, level] of [[0, 0.2], [0.13, 0.15], [0.26, 0.12]]) {
    const length = Math.floor(ctx.sampleRate * 0.09);
    const noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const fall = Math.pow(1 - i / length, 2.4);
      data[i] = (Math.random() * 2 - 1) * fall;
    }
    const source = ctx.createBufferSource();
    source.buffer = noise;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1500;
    band.Q.value = 1.1;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(level, now + delay);

    source.connect(band);
    band.connect(amp);
    amp.connect(master);
    source.start(now + delay);
  }

  // The blades take the weight of the bogie: a low knock under the clacks.
  const knock = ctx.createOscillator();
  knock.type = 'sine';
  knock.frequency.setValueAtTime(96, now);
  knock.frequency.exponentialRampToValueAtTime(48, now + 0.22);
  const knockAmp = ctx.createGain();
  knockAmp.gain.setValueAtTime(0.0001, now);
  knockAmp.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
  knockAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  knock.connect(knockAmp);
  knockAmp.connect(master);
  knock.start(now);
  knock.stop(now + 0.34);
}

export function click() {
  // Quiet: the game is played to the music and the warnings alone.
}

export function awsAlert() {
  if (!ctx) return;
  // The AWS horn: loud and plain, a high tone over a low one, three of them,
  // so it is not mistaken for anything else on the desk.
  const horn = (at, low) => {
    window.setTimeout(() => {
      blip(low ? 392 : 1174, low ? 0.2 : 0.17, {
        type: low ? 'triangle' : 'square',
        gain: low ? 0.3 : 0.26
      });
    }, at);
  };
  for (const at of [0, 260, 520]) {
    horn(at, false);
    horn(at, true);
  }
}

export function chime() {
  // Quiet: the door chime is not sounded.
}

/// The signaller's radio: the squelch of the set opening, then a call tone.
export function radioCall() {
  // Quiet: the signaller's call is read on the screen, not heard.
}

export function guardWhistle() {
  // Quiet: the guard's whistle is seen on the desk, not heard.
}

export function successTone() {
  // Quiet: the score is read on the screen, not heard.
}

export function failTone() {
  // Quiet: the score is read on the screen, not heard.
}

/// The saloon bell: a passenger has rung for the next stop, so it is struck
/// twice in the cab as the lamp comes on over the driver.
export function requestBell() {
  if (!ctx) return;
  blip(1180, 0.22, { type: 'sine', gain: 0.15 });
  window.setTimeout(() => blip(880, 0.3, { type: 'sine', gain: 0.15 }), 250);
}

/// The two horns of a British Railways Stadler unit — the Class 755, 745 and
/// 756 — as they are on the desk: a high horn and a low horn, each its own
/// pair of tones, the high one pitched a musical fourth over the low.
///
/// The high horn is the one on the horn button and the space bar; the low
/// horn is the second tone, sounded on its own key for the long blast at a
/// crossing or when something is on the line.
const HORNS = {
  high: {
    level: 0.22,
    cut: 3400,
    tones: [440, 554.4, 659.3, 880]
  },
  low: {
    level: 0.26,
    cut: 2200,
    tones: [311.1, 392, 466.2, 622.3]
  },
  // The steam whistle: airy, three tones sounding together, with the deeper
  // one on the key beside it.
  steam: {
    level: 0.2,
    cut: 4200,
    tones: [523.3, 659.3, 784]
  },
  steamLow: {
    level: 0.24,
    cut: 3000,
    tones: [392, 466.2, 587.3]
  }
};

let hornVoices = { high: null, low: null, steam: null, steamLow: null };

/// One beat of a steam engine's exhaust: a short breath of noise with the
/// weight of the beat under it, let go as often as the engine is chuffing.
export function chuff(level = 0.12) {
  if (!ctx || !master || !channels.engine) return;
  const now = ctx.currentTime;

  const length = Math.floor(ctx.sampleRate * 0.16);
  const noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 1.8);
  }
  const source = ctx.createBufferSource();
  source.buffer = noise;

  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 620 + Math.random() * 300;
  band.Q.value = 0.8;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(level, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

  source.connect(band);
  band.connect(amp);
  amp.connect(master);
  source.start(now);

  // The beat itself, low under the breath.
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(84, now);
  body.frequency.exponentialRampToValueAtTime(54, now + 0.12);
  const bodyAmp = ctx.createGain();
  bodyAmp.gain.setValueAtTime(level * 0.8, now);
  bodyAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  body.connect(bodyAmp);
  bodyAmp.connect(master);
  body.start(now);
  body.stop(now + 0.2);
}

/// Sounds one of the two horns, held until it is stopped. Sounding the same
/// horn twice does nothing, so a key held down does not stack them.
export function hornStart(which = 'high') {
  const horn = HORNS[which] || HORNS.high;
  if (!ctx || hornVoices[which] || !channels.horn) return;
  const now = ctx.currentTime;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(horn.level, now + 0.055);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = horn.cut;

  // A little chiff of air over the tone, which is what makes it read as a
  // horn rather than an organ.
  const air = ctx.createBufferSource();
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  air.buffer = noise;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.05;
  air.connect(airGain);
  airGain.connect(filter);
  air.start(now);

  const oscs = horn.tones.map((frequency) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = frequency;
    osc.connect(filter);
    osc.start(now);
    return osc;
  });

  filter.connect(amp);
  amp.connect(master);
  hornVoices[which] = { amp, oscs, level: horn.level };
}

/// Stops one horn, with the short tail it has in the air.
export function hornStop(which = 'high') {
  if (!ctx) return;
  const stopping = hornVoices[which];
  if (!stopping) return;
  hornVoices[which] = null;

  const now = ctx.currentTime;
  stopping.amp.gain.cancelScheduledValues(now);
  stopping.amp.gain.setValueAtTime(stopping.level, now);
  stopping.amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  for (const osc of stopping.oscs) {
    try {
      osc.stop(now + 0.24);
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
  const wanted = channels.engine ? level : 0;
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
  const clamped = Math.max(0, Math.min(0.22, wanted));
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
  // Quiet: the spark at the pantograph is seen, not heard.
}


/// A collision: the crumple of the impact, the metal ringing under it and the
/// long groan of the frames coming to rest. Its weight follows the speed the
/// train was carrying, so a shunt at walking pace is not the same event as a
/// run-in at line speed.
export function crash(level = 0.6) {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  const weight = Math.max(0.2, Math.min(1, level));

  // The crumple: a burst of noise with the sharp edge taken off it.
  const length = Math.floor(ctx.sampleRate * 0.9);
  const noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const fall = Math.pow(1 - i / length, 1.6);
    data[i] = (Math.random() * 2 - 1) * fall;
  }
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'lowpass';
  band.frequency.setValueAtTime(2400, now);
  band.frequency.exponentialRampToValueAtTime(280, now + 0.7);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.5 * weight, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
  source.connect(band);
  band.connect(amp);
  amp.connect(master);
  source.start(now);

  // The thud of the weight going into it.
  const thud = ctx.createOscillator();
  thud.type = 'sine';
  thud.frequency.setValueAtTime(94, now);
  thud.frequency.exponentialRampToValueAtTime(32, now + 0.5);
  const thudAmp = ctx.createGain();
  thudAmp.gain.setValueAtTime(0.0001, now);
  thudAmp.gain.exponentialRampToValueAtTime(0.42 * weight, now + 0.015);
  thudAmp.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
  thud.connect(thudAmp);
  thudAmp.connect(master);
  thud.start(now);
  thud.stop(now + 0.8);

  // The frames ringing as the two bodies grind together.
  for (const [delay, hertz, level] of [[0.05, 320, 0.12], [0.16, 214, 0.1], [0.34, 148, 0.08]]) {
    const ring = ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(hertz, now + delay);
    ring.frequency.exponentialRampToValueAtTime(hertz * 0.7, now + delay + 1.1);
    const ringAmp = ctx.createGain();
    ringAmp.gain.setValueAtTime(0.0001, now + delay);
    ringAmp.gain.exponentialRampToValueAtTime(level * weight, now + delay + 0.04);
    ringAmp.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.2);
    ring.connect(ringAmp);
    ringAmp.connect(master);
    ring.start(now + delay);
    ring.stop(now + delay + 1.3);
  }
}

/// The bell at the level crossing: a bright, quick double ding.
export function crossingDing() {
  // Quiet: the crossing warns with its lamps alone.
}


/// The one warning the cab sounds: a clear beep when the train is running
/// more than five kilometres an hour over the limit in force.
export function speedWarning() {
  if (!ctx) return;
  blip(880, 0.12, { type: 'square', gain: 0.13 });
  window.setTimeout(() => blip(880, 0.16, { type: 'square', gain: 0.13 }), 180);
}
