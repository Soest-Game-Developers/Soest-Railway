// The railway: sky, ground, permanent way, catenary, lineside scenery,
// stations and signals.
//
// All of it is geometry built once when the scene starts. The train travels
// from z = 0 towards -z, so a feature at route metre D sits at z = -D.

import * as THREE from 'three';
import { ROUTE_LENGTH, routeAt, routePoint, lineId, setLine as setRouteLine } from './route.js';
import { UNITS } from './units.js';
import { buildPerson } from './person.js';
import { disposeSceneGraph } from './scene.js';
import { districtState, STAGES, PLOTS } from './district.js';
import { buildCar, buildLorry } from './car.js';
import { buildCircuit } from './circuit.js';
import { buildAircraft } from './aircraft.js';

/// The service runs the Utrecht – Baarn line by way of Den Dolder, which is
/// where Soest and its neighbours sit. Each station carries its own accent
/// colour so the platforms do not all read as the same place.
///
/// `due` is the working timetable: seconds after the service leaves, which is
/// when the train is expected to come to a stand. `waiting` is the crowd on
/// the platform, which is why the busy stops take longer to work.
///
/// Each stop is its own place: `style` picks its building, canopy and
/// furniture, `palette` its colours, and `length` how long its platform is.
export let STATIONS = [
  {
    name: 'Bilthoven',
    platform: 1,
    at: 520,
    due: 62,
    waiting: 6,
    colour: '#0f4c5c',
    style: 'halt',
    length: 120,
    palette: { paving: 0xa8a59d, stripe: 0xf2f4f5, structure: 0x8f979c, roof: 0x5b646b, trim: 0x1f3f7a }
  },
  {
    name: 'Den Dolder',
    platform: 2,
    at: 1080,
    due: 122,
    waiting: 12,
    colour: '#2b3a67',
    style: 'island',
    length: 170,
    // The platform is laid in red clinkers, as Den Dolder's really is.
    palette: { paving: 0x8e4a3a, stripe: 0xf2f4f5, structure: 0x8b5a44, roof: 0x3f3a36, trim: 0x1f3f7a }
  },
  {
    name: 'Soest Zuid',
    platform: 1,
    at: 1640,
    due: 182,
    waiting: 8,
    colour: '#452a54',
    style: 'brickhalt',
    length: 115,
    palette: { paving: 0x9d9b94, stripe: 0xf2f4f5, structure: 0xb9b4a8, roof: 0x6d7175, trim: 0x1f3f7a }
  },
  {
    name: 'Soest',
    platform: 2,
    at: 2180,
    due: 242,
    waiting: 14,
    colour: '#1f4535',
    style: 'grand',
    length: 185,
    palette: { paving: 0xa39b8c, stripe: 0xf2f4f5, structure: 0x7b4638, roof: 0x3b4046, trim: 0xd8c9a8 }
  },
  {
    name: 'Baarn',
    platform: 1,
    at: 2720,
    due: 302,
    waiting: 10,
    colour: '#2a3444',
    style: 'cafe',
    length: 150,
    palette: { paving: 0xa9a59c, stripe: 0xf2f4f5, structure: 0xd3cab8, roof: 0x2f3a49, trim: 0x1f3f7a }
  }
];

/// Nine o'clock in the morning: every due time on the card is measured from
/// here, so the cab clock reads like a real one.
export const SERVICE_START = 9 * 3600;

/// The day's working: the departures the driver can take charge of. Each one
/// has its own hour on the clock, its own time of day and its own unit. The
/// weather is not booked with the departure: every run draws its own.
export let DEPARTURES = [
  { start: 9 * 3600, time: 'morning', unit: 'sprinter' },
  { start: 17 * 3600 + 40 * 60, time: 'dusk', unit: 'virm', weekend: true, event: 'summer' },
  { start: 21 * 3600 + 5 * 60, time: 'night', unit: 'flirt', weekend: true },
  // The goods working: its own running time and the cargo it carries, named
  // on the picker beside the passenger services.
  { start: 6 * 3600 + 40 * 60, time: 'morning', unit: 'freight', cargo: 'Containers for Baarn yard' },
  // The festival workings: the old stock on workings of its own, each with its
  // own train number, its own hour and its own stopping pattern, booked
  // beside the normal service and calling where its pattern says.
  {
    start: 10 * 3600 + 15 * 60,
    time: 'morning',
    unit: 'hondekop',
    festival: true,
    event: 'festival',
    number: '8042',
    destination: 'Baarn',
    calls: [0, 2, 4]
  },
  {
    start: 15 * 3600,
    time: 'dusk',
    unit: 'mat64v',
    festival: true,
    event: 'festival',
    number: '8210',
    destination: 'Baarn',
    calls: [1, 3, 4]
  },
  // The other days of the working: each an event of its own, with the
  // working it puts on the line — a trainspotting day, a museum train day
  // and the national railway event.
  {
    start: 11 * 3600 + 20 * 60,
    time: 'morning',
    unit: 'sprinter',
    event: 'spotting',
    number: '4052',
    destination: 'Baarn',
    calls: [0, 1, 3, 4]
  },
  {
    start: 13 * 3600 + 10 * 60,
    time: 'dusk',
    unit: 'locomotive',
    event: 'museum',
    number: '6010',
    destination: 'Baarn',
    calls: [0, 2, 4]
  },
  {
    start: 14 * 3600 + 30 * 60,
    time: 'dusk',
    unit: 'mat64t',
    event: 'national',
    number: '9120',
    destination: 'Baarn',
    calls: [0, 1, 2, 3, 4]
  }
];

/// The days the line runs to: an event is a day of its own, with its own
/// crowd, its own extra workings, its own words at the stations and its own
/// dress about them. A working that books no event is an ordinary day.
export const EVENTS = [
  {
    id: 'festival',
    name: 'Historical festival',
    short: 'Festival',
    crowd: 1.5,
    banner: 'SPOORWEGFESTIVAL',
    board: 'Historische dienstregeling',
    cloth: '#7a2028',
    trim: '#c9a24a',
    ink: '#f6e7c6'
  },
  {
    id: 'spotting',
    name: 'Trainspotting day',
    short: 'Spotting',
    crowd: 1.25,
    banner: 'SPOTTERSDAG',
    board: 'Spoordersdag · dienstregeling',
    cloth: '#123a5c',
    trim: '#e8dfc8',
    ink: '#eef4fa'
  },
  {
    id: 'museum',
    name: 'Museum train day',
    short: 'Museum',
    crowd: 1.3,
    banner: 'MUSEUMTREINDAG',
    board: 'Museumtreinen vandaag',
    cloth: '#1f4535',
    trim: '#c9a24a',
    ink: '#f4efdc'
  },
  {
    id: 'summer',
    name: 'Busy summer weekend',
    short: 'Summer',
    crowd: 1.4,
    banner: 'ZOMERWEEKEND',
    board: 'Extra diensten',
    cloth: '#b45a1c',
    trim: '#f6e7c6',
    ink: '#fff6e2'
  },
  {
    id: 'national',
    name: 'National railway event',
    short: 'National',
    crowd: 1.6,
    banner: 'NATIONALE SPOORDAG',
    board: 'Nationale dienstregeling',
    cloth: '#20356b',
    trim: '#ffc917',
    ink: '#f4f7fb'
  }
];

/// The day's event by its id, or nothing on an ordinary day.
export function eventById(id) {
  return EVENTS.find((entry) => entry.id === id) || null;
}

/// What the station says on an event day, in Dutch and in English. It is the
/// event that is named, and the station it is being held at.
export function eventWords(event, station) {
  if (!event) return null;
  switch (event.id) {
    case 'festival':
      return {
        nl: `Dames en heren, het historische spoorwegfestival is nu aan de gang te ${station}.`,
        en: `The historical railway festival is now taking place at ${station}.`
      };
    case 'spotting':
      return {
        nl: `Dames en heren, vandaag is het spoordersdag te ${station}; de oude treinen rijden weer.`,
        en: `Today is trainspotting day at ${station}; the heritage workings are running again.`
      };
    case 'museum':
      return {
        nl: `Dames en heren, de museumtreinen rijden vandaag van en naar ${station}.`,
        en: `The museum trains are running to and from ${station} today.`
      };
    case 'summer':
      return {
        nl: `Dames en heren, het is druk dit zomerweekend te ${station}; er rijden extra treinen.`,
        en: `It is a busy summer weekend at ${station}; extra services are running.`
      };
    case 'national':
      return {
        nl: `Dames en heren, vandaag is het de nationale spoordag; extra treinen stoppen te ${station}.`,
        en: `Today is the national railway event; extra services are calling at ${station}.`
      };
    default:
      return null;
  }
}

/// Where the colour-light signals stand, in route metres. Each one sits out
/// between two platforms, so there is room to get moving before it appears.
export let SIGNAL_AT = [900, 1460, 2020, 2480];

/// How far before its signal a distant board stands, in route metres. It is
/// what repeats the aspect of the signal ahead, so the driver reads the board
/// rather than the signal itself.
const DISTANT_OFFSET = 350;

/// Lineside speed restrictions: a short section of line worked at a lower
/// limit, marked by a yellow board and a painted edge along the ballast.
/// `from` and `to` are route metres, `limit` is miles per hour.
export let SPEED_RESTRICTIONS = [
  { from: 620, to: 750, limit: 40 },
  { from: 1180, to: 1310, limit: 20 },
  { from: 1740, to: 1870, limit: 40 },
  { from: 2540, to: 2660, limit: 20 }
];

/// The time of day a run is given. It sets the sky, the colour and strength
/// of the light, where the sun stands, whether the sun throws shadows and how
/// hard the headlights have to work: `beam` is the light the front throws
/// down the line, `lampGlow` lights the platforms from the station lamps.
export const TIMES = [
  {
    id: 'morning',
    name: 'Morning',
    skyTint: 0xffffff,
    background: 0x9ecfef,
    ambientColour: 0xbcd2ea,
    ambientIntensity: 1.35,
    sunColour: 0xfff3da,
    sunIntensity: 2.3,
    sunOffset: [-70, 130, 60],
    shadows: false,
    headlightGlow: 1.8,
    beam: 0,
    lampGlow: false
  },
  {
    id: 'dusk',
    name: 'Dusk',
    skyTint: 0xffb37a,
    background: 0xdd9a63,
    ambientColour: 0xffb173,
    ambientIntensity: 1.0,
    sunColour: 0xff8a3d,
    sunIntensity: 2.8,
    // A sun a long way off and barely above the horizon: that low angle is
    // what throws the long shadows across the platforms.
    sunOffset: [210, 34, 115],
    shadows: true,
    headlightGlow: 1.7,
    beam: 24,
    lampGlow: false
  },
  {
    id: 'night',
    name: 'Night',
    skyTint: 0x2b3d5e,
    background: 0x091120,
    ambientColour: 0x2f4a76,
    ambientIntensity: 0.62,
    sunColour: 0x9fbbec,
    sunIntensity: 0.5,
    sunOffset: [-120, 120, -80],
    shadows: false,
    headlightGlow: 2.4,
    beam: 170,
    lampGlow: true
  }
];

export const RAIL_TOP = 0.31;

/// The weather a run is given. `fogNear` and `fogFar` close the view in,
/// `brake` scales how hard the train pulls up on the rails, `signalRange` is
/// how far ahead a signal is called in the cab, and `rain` wets the glass.
export const WEATHERS = [
  {
    id: 'clear',
    name: 'Clear',
    fogNear: 240,
    fogFar: 900,
    brake: 1,
    signalRange: 700,
    rain: 0,
    slip: 0
  },
  {
    id: 'rain',
    name: 'Rain',
    fogNear: 130,
    fogFar: 620,
    brake: 0.58,
    signalRange: 520,
    rain: 1,
    slip: 1
  },
  {
    id: 'fog',
    name: 'Fog',
    fogNear: 16,
    fogFar: 215,
    brake: 0.78,
    signalRange: 250,
    rain: 0,
    slip: 0
  },
  {
    id: 'snow',
    name: 'Snow',
    fogNear: 80,
    fogFar: 430,
    brake: 0.34,
    signalRange: 460,
    rain: 0,
    slip: 2.4
  },
  {
    id: 'leaf',
    name: 'Leaf fall',
    fogNear: 150,
    fogFar: 700,
    brake: 0.5,
    signalRange: 600,
    rain: 0,
    slip: 1.3
  }
];
export const ROUTE_END = 2900;
export const BUFFER_STOP_AT = ROUTE_END + 45;

const TRACK_NEAR = 240;
const TRACK_FAR = ROUTE_END + 460;
const TRACK_X = [0, 4.2, 8.4];
const GAUGE_HALF = 0.7175;

const PLATFORM_TOP = 1.0;
export { PLATFORM_TOP };
const PLATFORM_INNER = -1.9;
const PLATFORM_OUTER = -5.0;

// ---------------------------------------------------------------------------
// textures
// ---------------------------------------------------------------------------

function speckle({ base, spots, density, repeatX, repeatY, size = 256 }) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < density; i++) {
    ctx.fillStyle = spots[i % spots.length];
    ctx.beginPath();
    ctx.arc(
      Math.random() * size,
      Math.random() * size,
      1 + Math.random() * size * 0.022,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function signTexture(lines, { background = '#0d2a63', foreground = '#ffffff' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = foreground;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 976, 464);
  ctx.fillStyle = foreground;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, index) => {
    ctx.font = `bold ${index === 0 ? 132 : 84}px -apple-system, system-ui, sans-serif`;
    ctx.fillText(line, 512, 256 + (index - (lines.length - 1) / 2) * 150);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/// The colour a palette entry is painted in, as a canvas string.
function hexOf(value) {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/// Platform paving: slabs with joints between them, and the wear of a
/// platform that has been walked on for a century.
function pavingTexture(base) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hexOf(base);
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 0);
    ctx.lineTo(i * 64, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 64);
    ctx.lineTo(512, i * 64);
    ctx.stroke();
  }

  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = Math.random() < 0.5
      ? 'rgba(0, 0, 0, 0.07)'
      : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 26);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/// Brickwork: courses of brick with mortar between them, in the station's
/// own colour.
function brickTexture(base) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hexOf(base);
  ctx.fillRect(0, 0, 512, 512);

  const course = 32;
  const brick = 128;
  for (let row = 0; row < 512 / course; row++) {
    const offset = row % 2 === 0 ? 0 : brick / 2;
    for (let column = -1; column < 512 / brick + 1; column++) {
      const x = column * brick + offset;
      const shade = 0.82 + Math.random() * 0.3;
      const colour = new THREE.Color(base).multiplyScalar(shade);
      ctx.fillStyle = `#${colour.getHexString()}`;
      ctx.fillRect(x + 3, row * course + 3, brick - 6, course - 6);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/// Glass: a pane that throws a soft sheen, so a window is not a flat dark
/// rectangle when the chase camera comes close to it.
function glassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#121c26';
  ctx.fillRect(0, 0, 256, 256);

  const sheen = ctx.createLinearGradient(0, 256, 256, 0);
  sheen.addColorStop(0, 'rgba(190, 220, 245, 0)');
  sheen.addColorStop(0.45, 'rgba(190, 220, 245, 0.22)');
  sheen.addColorStop(0.52, 'rgba(220, 240, 255, 0.34)');
  sheen.addColorStop(0.6, 'rgba(190, 220, 245, 0.1)');
  sheen.addColorStop(1, 'rgba(190, 220, 245, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// Weathered ballast: grey stone with rust and oil where the rail head runs.
function ballastTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#7d766a';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const shade = 88 + Math.random() * 74;
    ctx.fillStyle = `rgb(${Math.round(shade)}, ${Math.round(shade - 7)}, ${Math.round(shade - 18)})`;
    const size = 2 + Math.random() * 6;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * 512,
      Math.random() * 512,
      size,
      size * 0.7,
      Math.random() * 3,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // The oil and the rust that soak the four-foot of a worked line.
  ctx.fillStyle = 'rgba(38, 32, 26, 0.24)';
  ctx.fillRect(0, 200, 512, 112);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/// A yellow speed board: the limit in black figures with its unit under it,
/// which is how a restriction is put up lineside. An emergency one is the
/// same board painted orange.
function speedBoardTexture(limit, background = '#f5c518') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 12;
  ctx.strokeRect(11, 11, 234, 234);
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 118px -apple-system, system-ui, sans-serif';
  ctx.fillText(String(limit), 128, 108);
  ctx.font = 'bold 54px -apple-system, system-ui, sans-serif';
  ctx.fillText('mph', 128, 196);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// One cloud, its puffs shaded by how near the sun they stand: the side
/// towards the sun is nearly white and the far side is grey.
function drawCloud(ctx, cx, cy, radius, sunX, sunY) {
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const px = cx + Math.cos(angle) * radius * 0.7;
    const py = cy + Math.sin(angle) * radius * 0.3;
    const r = radius * (0.42 + Math.random() * 0.36);

    const distance = Math.hypot(px - sunX, py - sunY);
    const lit = Math.max(0, 1 - distance / 900);
    const grey = Math.round(232 - (1 - lit) * 62);

    ctx.fillStyle = `rgb(${grey + 16}, ${grey + 12}, ${grey + 8})`;
    ctx.globalAlpha = 0.5 + lit * 0.44;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/// The sky: a wide gradient, three layers of cloud lit from where the sun
/// stands at this time of day, and a haze along the horizon in the colour
/// the time of day gives it.
function buildSky(time) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  const sun = time && time.sunOffset ? time.sunOffset : [-70, 130, 60];
  const haze = new THREE.Color(time && time.background ? time.background : 0xd8e9f5);

  const gradient = ctx.createLinearGradient(0, 0, 0, 1024);
  gradient.addColorStop(0, '#0e3a7d');
  gradient.addColorStop(0.28, '#2c6fb2');
  gradient.addColorStop(0.44, '#79b7e0');
  gradient.addColorStop(0.5, `#${haze.getHexString()}`);
  gradient.addColorStop(0.78, `#${haze.getHexString()}`);
  gradient.addColorStop(1, `#${haze.clone().multiplyScalar(0.82).getHexString()}`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2048, 1024);

  // The sun or the moon, and the light it throws over the cloud.
  const azimuth = Math.atan2(sun[0], Math.max(0.001, -sun[2]));
  const height = Math.atan2(sun[1], Math.hypot(sun[0], sun[2]));
  const sunX = (0.5 + azimuth / (Math.PI * 2)) * 2048;
  const sunY = 512 - height * 300;

  const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 420);
  halo.addColorStop(0, 'rgba(255, 250, 225, 0.95)');
  halo.addColorStop(0.18, 'rgba(255, 240, 195, 0.45)');
  halo.addColorStop(1, 'rgba(255, 236, 190, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 2048, 1024);

  for (let layer = 0; layer < 3; layer++) {
    const count = 14 + layer * 8;
    const band = 120 + layer * 110;
    const scale = 82 - layer * 20;
    for (let i = 0; i < count; i++) {
      drawCloud(
        ctx,
        Math.random() * 2048,
        band + Math.random() * 130,
        scale * (0.6 + Math.random() * 0.9),
        sunX,
        sunY
      );
    }
  }

  // The haze along the horizon.
  const horizon = ctx.createLinearGradient(0, 430, 0, 600);
  horizon.addColorStop(0, 'rgba(255, 255, 255, 0)');
  horizon.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
  horizon.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 430, 2048, 170);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 40, 24),
    new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false
    })
  );
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

// ---------------------------------------------------------------------------
// stations
// ---------------------------------------------------------------------------

/// Each station is its own place. The platform and the stop mark are the same
/// everywhere, because that is what the train stops at, but everything on top
/// of it — the building, the canopy, the furniture and the colours — is the
/// station's own.
function buildStation(parent, station, shared) {
  const group = new THREE.Group();
  // Every station stands at its own route metre, turned to the line it
  // serves, so the platform follows the curve it is laid on.
  const point = routePoint(station.at);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const materials = stationMaterials(station.palette);
  const width = PLATFORM_OUTER - PLATFORM_INNER; // negative
  const platformX = (PLATFORM_OUTER + PLATFORM_INNER) / 2;
  const length = station.length || 160;

  // The platform, its white edge stripe and the coping along the back.
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(Math.abs(width), PLATFORM_TOP, length),
    materials.paving
  );
  slab.position.set(platformX, PLATFORM_TOP / 2, 0);
  group.add(slab);
  slab.receiveShadow = true;

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.04, length - 1),
    materials.stripe
  );
  stripe.position.set(PLATFORM_INNER - 0.2, PLATFORM_TOP + 0.01, 0);
  group.add(stripe);

  const coping = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.07, length),
    materials.pale
  );
  coping.position.set(PLATFORM_OUTER + 0.15, PLATFORM_TOP + 0.02, 0);
  group.add(coping);

  switch (station.style) {
    case 'halt': buildHalt(group, materials, platformX, station); break;
    case 'island': buildIsland(group, materials, platformX, station); break;
    case 'brickhalt': buildBrickHalt(group, materials, platformX, station); break;
    case 'grand': buildGrand(group, materials, platformX, station); break;
    case 'cafe': buildCafe(group, materials, platformX, station); break;
    case 'terminal': buildTerminalStation(group, materials, platformX, station); break;
    default: break;
  }

  // A station under the terminal has no forecourt of its own: everything about
  // it is inside the box the airport stands over.
  if (station.style !== 'terminal') buildStationForecourt(group, station, materials);

  buildFurniture(group, station, materials);
  buildStationBoards(group, station, materials);
  buildPoster(group, station, materials);
  // On an event day the platform is hung with the day itself: the vintage
  // posters, the banners over it and the day's workings at the entrance. The
  // group is kept whether or not a day is running, so the day can be changed
  // with the line in front of the driver.
  const dressing = new THREE.Group();
  group.add(dressing);
  dressings.push({ stationGroup: group, station, materials, group: dressing });
  if (eventDay) buildFestivalDressing(dressing, station, materials, eventDay);

  // The stop mark the driver has to put the cab beside.
  // The platform is carried on the formation it stands on: a retaining wall
  // from the ground up to the platform, so a station on a climb is carried on
  // its embankment rather than left standing in the air over the ground.
  if (point.y > 0.25) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(width) + 0.6, point.y + 0.6, length + 1),
      materials.structure
    );
    wall.position.set(platformX, -(point.y + 0.6) / 2 + 0.05, 0);
    group.add(wall);
    wall.receiveShadow = true;
    wall.castShadow = true;
  }

  const stopMark = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 2.4),
    new THREE.MeshBasicMaterial({
      map: signTexture(['STOP', 'CAB'], { background: '#b3261e' }),
      side: THREE.DoubleSide
    })
  );
  stopMark.position.set(PLATFORM_INNER - 0.9, 0.62, -1.0);
  stopMark.rotation.x = -Math.PI / 2;
  stopMark.rotation.z = Math.PI / 2;
  group.add(stopMark);

  const stopBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.0),
    new THREE.MeshBasicMaterial({
      map: signTexture(['STOP'], { background: '#b3261e' }),
      side: THREE.DoubleSide
    })
  );
  stopBoard.position.set(PLATFORM_OUTER + 0.9, 2.4, -2.4);
  stopBoard.rotation.y = Math.PI / 2;
  group.add(stopBoard);

  // Lamps along the platform: tall concrete columns on the island, iron
  // posts at Soest, timber ones at the halts.
  const lampHeight =
    station.style === 'island' ? 3.1 : station.style === 'grand' ? 2.9 : 3.6;
  const lampGeo = new THREE.CylinderGeometry(0.05, 0.08, lampHeight, 6);
  const headY = PLATFORM_TOP + lampHeight + 0.04;
  for (let i = -2; i <= 2; i++) {
    const lamp = new THREE.Mesh(lampGeo, materials.trim);
    lamp.position.set(PLATFORM_OUTER + 1.2, PLATFORM_TOP + lampHeight / 2, i * 26);
    group.add(lamp);
    const head = buildLampHead(station.style, shared);
    head.position.set(PLATFORM_OUTER + 1.2, headY, i * 26);
    group.add(head);
  }

  // Pools of warm light on the platform under each lamp, which is all that
  // lights it once the sun has gone.
  const poolGeo = new THREE.CircleGeometry(2.4, 18);
  for (let i = -2; i <= 2; i++) {
    const pool = new THREE.Mesh(poolGeo, shared.lampGlowMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(PLATFORM_OUTER + 1.2, PLATFORM_TOP + 0.015, i * 26);
    shared.lampGlow.add(pool);
  }

  return group;
}

// ---------------------------------------------------------------------------
// the ground around the stations: forecourts, car parks and cycle racks
// ---------------------------------------------------------------------------

/// What stands around each platform, as it is really laid out: at Bilthoven
/// the big car park beyond the line with its rows of bays, the footpath across
/// to the lifts and the works buildings on the far side of the road; at the
/// others their own square, set-down, cycle racks and trees. It is what makes
/// the station read from the ground it stands in.
function buildStationForecourt(group, station, m) {
  const tarmac = new THREE.MeshStandardMaterial({ color: 0x4b4f52, roughness: 0.95 });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: 0.9 });
  const line = new THREE.MeshBasicMaterial({ color: 0xe8e8e4 });
  const trunk = new THREE.MeshStandardMaterial({ color: 0x5e4a34, roughness: 1 });
  const crown = new THREE.MeshStandardMaterial({
    color: 0x4f7136,
    roughness: 1,
    flatShading: true
  });
  const works = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.9 });

  const tree = (x, z, size = 1) => {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * size, 0.24 * size, 4 * size, 6),
      trunk
    );
    stem.position.set(x, 2 * size, z);
    group.add(stem);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 * size, 1), crown);
    head.position.set(x, 4.6 * size, z);
    group.add(head);
  };

  // The cars in the bays, each one a car rather than a slab: a body, glass,
  // wheels and its own paint.
  const cars = (count, bays) => {
    const paint = [0xb3402f, 0x2f5f8a, 0xdfe3e6, 0x3b3f44, 0x8a8f95, 0x6a7f4a];
    for (let i = 0; i < count; i++) {
      const [x, z] = bays[i % bays.length];
      const model = buildCar({ colour: paint[i % paint.length] });
      model.group.position.set(x + (Math.random() - 0.5) * 0.3, 0, z);
      model.group.rotation.y = Math.random() < 0.5 ? 0 : Math.PI;
      group.add(model.group);
    }
  };

  const cycleRack = (x, z, count = 6) => {
    const hoop = new THREE.TorusGeometry(0.3, 0.035, 6, 12);
    for (let i = 0; i < count; i++) {
      const ring = new THREE.Mesh(hoop, m.trim);
      ring.position.set(x, 0.34, z + i * 0.9);
      ring.rotation.y = Math.PI / 2;
      group.add(ring);
    }
    place(group, 0.7, 0.05, count * 0.9 + 0.4, x, 0.04, z + (count * 0.9) / 2, kerb);
  };

  if (station.style === 'halt') {
    // The car park beyond the line, its rows of bays, and the cars in them.
    place(group, 24, 0.04, 56, -30, 0.03, 20, tarmac);
    for (let row = 0; row < 4; row++) {
      for (let bay = 0; bay < 8; bay++) {
        place(group, 2.3, 0.05, 0.1, -21 - row * 5.2, 0.06, -4 + bay * 6.2, line);
      }
    }
    const bays = [];
    for (let row = 0; row < 4; row++) {
      for (let bay = 0; bay < 8; bay += 2) {
        bays.push([-21 - row * 5.2, 0.6 + bay * 6.2]);
      }
    }
    cars(10, bays);

    // The footpath across from the car park to the lifts.
    place(group, 3.2, 0.05, 22, -17, 0.05, 18, kerb);
    // Trees round the car park.
    for (const [x, z] of [[-40, -6], [-40, 46], [-19, 48], [-19, -8]]) {
      tree(x, z, 1.1);
    }

    // The works across the road from the station.
    place(group, 22, 6.2, 14, -48, 3.1, 12, works).castShadow = true;
    place(group, 22.6, 0.3, 14.6, -48, 6.3, 12, m.roof);
    place(group, 16, 5.2, 12, -46, 2.6, 34, works).castShadow = true;
    place(group, 16.6, 0.3, 12.6, -46, 5.3, 34, m.roof);
    place(group, 1.2, 8.0, 1.2, -40, 4.0, 36, m.trim);
    return;
  }

  // The other stations: their own square in front of the building, with
  // set-down, cycle racks and a few trees.
  if (station.style === 'island') {
    place(group, 16, 0.04, 22, -21, 0.03, 30, tarmac);
    place(group, 0.9, 0.15, 22, -13.5, 0.1, 30, kerb);
    cars(2, [[-20, 22], [-20, 38]]);
    cycleRack(-16, 8, 7);
    tree(-30, 20, 1.1);
    tree(-30, 44, 1.0);
    return;
  }

  if (station.style === 'brickhalt') {
    place(group, 10, 0.04, 20, -14, 0.03, 0, tarmac);
    place(group, 0.8, 0.15, 20, -9.5, 0.1, 0, kerb);
    cars(2, [[-13, -4], [-13, 4]]);
    cycleRack(-11, 10, 5);
    tree(-18, -8, 0.9);
    return;
  }

  if (station.style === 'grand') {
    place(group, 20, 0.04, 20, -23, 0.03, 32, tarmac);
    place(group, 0.9, 0.15, 20, -13.5, 0.1, 32, kerb);
    cars(3, [[-19, 24], [-19, 32], [-19, 40]]);
    cycleRack(-15, 44, 6);
    tree(-34, 22, 1.2);
    tree(-34, 42, 1.0);
    tree(-25, 46, 0.9);
    return;
  }

  if (station.style === 'cafe') {
    place(group, 22, 0.04, 22, -25, 0.03, 24, tarmac);
    place(group, 0.9, 0.15, 22, -14.5, 0.1, 24, kerb);
    cars(3, [[-21, 12], [-21, 20], [-21, 28]]);
    cycleRack(-17, 38, 8);
    tree(-38, 10, 1.1);
    tree(-38, 40, 1.0);
  }
}

// ---------------------------------------------------------------------------
// station styles: five different places, not one design repeated
// ---------------------------------------------------------------------------

function stationMaterials(palette) {
  const colour = (value, roughness = 0.85, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color: value, roughness, metalness });

  return {
    paving: new THREE.MeshStandardMaterial({
      map: pavingTexture(palette.paving),
      roughness: 0.96
    }),
    stripe: colour(palette.stripe, 0.8),
    structure: new THREE.MeshStandardMaterial({
      map: brickTexture(palette.structure),
      roughness: 0.9
    }),
    roof: colour(palette.roof, 0.9),
    trim: colour(palette.trim, 0.55, 0.3),
    pale: colour(0xdfe3e0, 0.85),
    glass: new THREE.MeshStandardMaterial({
      map: glassTexture(),
      roughness: 0.18,
      metalness: 0.45
    }),
    foliage: colour(0x3f6b39, 1)
  };
}

function place(parent, width, height, depth, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function bench(group, m, x, z) {
  place(group, 0.5, 0.09, 1.9, x, PLATFORM_TOP + 0.45, z, m.trim);
  place(group, 0.1, 0.55, 1.9, x - 0.25, PLATFORM_TOP + 0.72, z, m.trim);
}

function buildBin(group, m, x, z) {
  place(group, 0.36, 0.8, 0.36, x, PLATFORM_TOP + 0.4, z, m.trim).castShadow = true;
  place(group, 0.44, 0.07, 0.44, x, PLATFORM_TOP + 0.83, z, m.structure);
}

/// Seats and bins: every station has somewhere to wait and somewhere to put
/// what you came with, in that station's own materials.
function buildFurniture(group, station, m) {
  switch (station.style) {
    case 'halt':
      for (const z of [-38, 2]) bench(group, m, -4.4, z);
      break;
    case 'island':
      // Perch seats: a narrow slab on a single leg, all along the platform.
      for (const z of [-42, -18, 6, 30]) {
        place(group, 0.45, 0.09, 1.7, -3.1, PLATFORM_TOP + 0.52, z, m.trim);
        place(group, 0.09, 0.52, 0.12, -3.1, PLATFORM_TOP + 0.26, z, m.trim);
      }
      break;
    case 'brickhalt':
      for (const z of [-4, 26]) bench(group, m, -4.4, z);
      break;
    case 'grand':
      for (const z of [-24, -4, 16, 36]) bench(group, m, -4.4, z);
      break;
    case 'cafe':
      for (const z of [-42, 8]) bench(group, m, -4.4, z);
      break;
    default:
      break;
  }

  buildBin(group, m, -4.7, -22);
  buildBin(group, m, -4.7, 32);
}

/// Every station lights itself differently: a lantern at the halts, a flat
/// panel on the concrete island, a globe on the brick halt, an iron lantern
/// at Soest and a pendant under the canopy at Baarn.
function buildLampHead(style, shared) {
  switch (style) {
    case 'island':
      return new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), shared.lampMat);
    case 'brickhalt':
      return new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), shared.lampMat);
    case 'grand':
      return new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.52, 6), shared.lampMat);
    case 'cafe':
      return new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.42, 10), shared.lampMat);
    default:
      return new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.44, 0.3), shared.lampMat);
  }
}

/// The day's departures on a framed poster, on the wall at the back of the
/// platform: the three working times, the unit for each and the line it runs,
/// painted in the operator's colours and named for the station it stands in.
function buildPoster(group, station, m) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#003082';
  ctx.fillRect(0, 0, 512, 760);

  // The yellow band across the head, and the station it belongs to.
  ctx.fillStyle = '#ffc917';
  ctx.fillRect(0, 0, 512, 152);
  ctx.fillStyle = '#003082';
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px -apple-system, system-ui, sans-serif';
  ctx.fillText('DEPARTURES', 256, 58);
  ctx.font = 'bold 54px -apple-system, system-ui, sans-serif';
  ctx.fillText(station.name, 256, 120);

  // The day's workings, each with its hour and where it runs: a historical
  // working is listed by its train number, beside the normal service.
  const rows = DEPARTURES;
  const rowHeight = Math.min(162, (760 - 200) / Math.max(1, rows.length));
  const big = Math.round(rowHeight * 0.4);

  rows.forEach((departure, index) => {
    const top = 186 + index * rowHeight;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, top + rowHeight - 14);
    ctx.lineTo(484, top + rowHeight - 14);
    ctx.stroke();

    const hours = Math.floor(departure.start / 3600);
    const minutes = Math.floor((departure.start % 3600) / 60);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffc917';
    ctx.font = `bold ${big}px -apple-system, system-ui, sans-serif`;
    ctx.fillText(
      `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
      30,
      top + big
    );

    // A historical working is named by its number; the rest of the day by the
    // unit it is worked with.
    const unit = UNITS.find((entry) => entry.id === departure.unit);
    const small = Math.round(big * 0.6);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${small}px -apple-system, system-ui, sans-serif`;
    ctx.fillText(
      departure.number ? `Trein ${departure.number}` : unit ? unit.name : 'Sprinter',
      484,
      top + small
    );
    ctx.font = `500 ${Math.round(big * 0.48)}px -apple-system, system-ui, sans-serif`;
    ctx.fillStyle = '#cfe0f5';
    ctx.fillText(departure.destination || 'Utrecht – Baarn', 484, top + big * 1.15);
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffc917';
  ctx.font = 'bold 30px -apple-system, system-ui, sans-serif';
  ctx.fillText('NS', 30, 738);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  // The frame on the back wall of the platform, and the poster in it, read
  // from the platform and from the cab as the train draws in.
  place(group, 0.09, 2.5, 1.7, -4.9, 2.35, 2, m.trim).castShadow = true;
  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.3),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 })
  );
  poster.position.set(-4.84, 2.35, 2);
  poster.rotation.y = Math.PI / 2;
  group.add(poster);
}

// ---------------------------------------------------------------------------
// the festival: how the stations are dressed for an event day
// ---------------------------------------------------------------------------

let eventDay = null;

/// Which of the day's workings are worked, by their train numbers. Nothing
/// chosen means every working the day books is out on the line.
let chosenWorkings = null;

/// The groups the days are hung in, one for each platform, so the dressing
/// can be taken down and hung again with the line running.
const dressings = [];

// The year the line is being worked in: what the season paints the country
// with and what it leaves lying along the verges. A season is only the look of
// the year, so the railway keeps working as it does in any other.
let seasonNow = null;

/// The colours of a summer's day, which is what the line looks like when no
/// season has been turned over it.
const SUMMER_LOOK = {
  ground: 0xffffff,
  crown: { hue: 0.27, spread: 0.05, sat: 0.42, light: 0.26, scale: 1 },
  dressing: 'none'
};

/// Picks the year the line is worked in: its light, its colours and what it
/// leaves along the verges are the ones the world is built with.
export function setSeason(season) {
  seasonNow = season || null;
}

function seasonLook() {
  return seasonNow || SUMMER_LOOK;
}

/// The colour a tree is crowned in this year, and how full the crown is.
function seasonCrown(colour) {
  const crown = seasonLook().crown;
  return colour.setHSL(
    crown.hue + Math.random() * crown.spread,
    crown.sat,
    crown.light + Math.random() * 0.12
  );
}

/// Picks the day's event, which is how the stations are dressed and what the
/// stations are saying. The dressing is built with the world, so it comes and
/// goes with the working being driven: on an event day the platforms are hung
/// with the day, and on an ordinary one they are as they always are.
export function setEventDay(id) {
  eventDay = eventById(id);
  chosenWorkings = null;
}

/// Picks which of the day's workings run, by their train numbers: the ones
/// left out are cancelled for the day. Nothing chosen means all of them run.
export function setEventWorkings(numbers) {
  // Nothing at all means every working runs; an empty list means the day is
  // worked with none of them, which is a day with its extra trains taken off.
  chosenWorkings = Array.isArray(numbers) ? numbers.filter(Boolean) : null;
}

/// Hangs the day's dressing on the platforms again, or takes it down: every
/// station is dressed for the day now in force, so a day started on the panel
/// is seen on the line at once.
export function redressStations() {
  for (const entry of dressings) {
    const before = entry.group;
    if (before) {
      before.removeFromParent();
      disposeSceneGraph(before);
    }
    const group = new THREE.Group();
    group.name = 'event-dressing';
    entry.stationGroup.add(group);
    entry.group = group;
    if (eventDay) buildFestivalDressing(group, entry.station, entry.materials, eventDay);
  }
}

/// The event the line is running to, or nothing on an ordinary day.
export function eventIsOn() {
  return eventDay;
}

/// The workings the day's event puts on the line: its own extras beside the
/// ordinary service.
function eventWorkings(event) {
  if (!event) return [];
  const mine = DEPARTURES.filter((departure) => departure.event === event.id);
  return mine.length ? mine : DEPARTURES.filter((departure) => departure.festival);
}

/// The day's event workings, as the driver's card in the cab lists them: the
/// number the working carries, the way it runs and the hour it is booked.
/// Nothing is listed on an ordinary day, which keeps no card.
function dayWorkingList() {
  if (!eventDay) return [];
  const stations = lineStations();

  return eventWorkings(eventDay).map((departure) => {
    const calls = (departure.calls || []).filter((index) => stations[index]);
    const first = calls.length ? stations[calls[0]] : stations[0];
    const last = calls.length
      ? stations[calls[calls.length - 1]]
      : stations[stations.length - 1];
    const unit = UNITS.find((entry) => entry.id === departure.unit) || null;

    return {
      number: departure.number || '',
      from: first ? first.name : '',
      to: departure.destination || (last ? last.name : ''),
      start: departure.start,
      unit: unit ? unit.name : '',
      vintage: Boolean(unit && unit.historical)
    };
  });
}

/// The workings the day puts on the line, as the driver's card lists them.
export function dayWorkings() {
  const list = dayWorkingList();
  if (!chosenWorkings) return list;
  return list.filter((working) => chosenWorkings.includes(working.number));
}

/// Every working the day books, whether or not the panel has left it running:
/// what the panel itself lists.
export function bookedWorkings() {
  return dayWorkingList();
}

/// The stations of the line as laid, which is what a working's calls are
/// numbered against, and what every station means to a badge.
/// The world of the line being worked: its stations, its working, its signals,
/// its boards and its landmarks.
function lineWorld() {
  return LINES[lineId()] || SOEST_LINE;
}

/// The goods yards of the line being worked, which a freight calls at.
function lineCargo() {
  return CARGO[lineId()] || CARGO.soest;
}

export function lineStations() {
  return lineWorld().stations;
}

/// A vintage railway poster, painted the way the old companies painted them:
/// flat shapes, a bold destination and the railway's own name along the foot.
/// Each is painted with the run, like every other board on the station, so it
/// is released with the world it hangs in.
function vintagePosterTexture(index) {
  const slot = index % 3;

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  const sans = '-apple-system, system-ui, sans-serif';

  if (slot === 0) {
    // The sun over the line out of Utrecht.
    ctx.fillStyle = '#12345e';
    ctx.fillRect(0, 0, 384, 560);
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(240, 196, 92, 0.2)' : 'rgba(240, 196, 92, 0.09)';
      ctx.beginPath();
      ctx.moveTo(192, 250);
      ctx.lineTo(192 + Math.cos(angle) * 340, 250 + Math.sin(angle) * 340);
      ctx.lineTo(192 + Math.cos(angle + 0.14) * 340, 250 + Math.sin(angle + 0.14) * 340);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f0c45c';
    ctx.beginPath();
    ctx.arc(192, 250, 86, 0, Math.PI * 2);
    ctx.fill();

    // The train going away down the line, small against it.
    ctx.fillStyle = '#0a1e38';
    ctx.fillRect(74, 398, 236, 44);
    ctx.fillRect(112, 362, 160, 38);
    ctx.fillStyle = '#f0c45c';
    for (let i = 0; i < 5; i++) ctx.fillRect(126 + i * 30, 372, 18, 18);

    ctx.fillStyle = '#f0c45c';
    ctx.font = `bold 22px ${sans}`;
    ctx.textAlign = 'center';
    ctx.fillText('NEDERLANDSCHE SPOORWEGEN', 192, 46);
    ctx.fillStyle = '#f6e7c6';
    ctx.font = `bold 66px ${sans}`;
    ctx.fillText('SOEST', 192, 496);
    ctx.fillStyle = '#f0c45c';
    ctx.font = `bold 24px ${sans}`;
    ctx.fillText('PER SPOOR NAAR HET GOOI', 192, 534);
  } else if (slot === 1) {
    // The polder, and the mill you see from the line.
    ctx.fillStyle = '#f2e8cf';
    ctx.fillRect(0, 0, 384, 560);
    ctx.fillStyle = '#3f6b3a';
    ctx.fillRect(0, 372, 384, 188);
    ctx.fillStyle = '#4f7f45';
    ctx.fillRect(0, 372, 384, 26);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(18, 52, 94, 0.35)';
      ctx.fillRect(28, 396 + i * 34, 328, 5);
    }

    // The mill: its body and its four sails.
    ctx.fillStyle = '#8a5a3a';
    ctx.beginPath();
    ctx.moveTo(168, 372);
    ctx.lineTo(216, 372);
    ctx.lineTo(206, 268);
    ctx.lineTo(178, 268);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b452c';
    ctx.beginPath();
    ctx.moveTo(172, 268);
    ctx.lineTo(212, 268);
    ctx.lineTo(192, 236);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a3524';
    ctx.lineWidth = 9;
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + 0.5;
      ctx.beginPath();
      ctx.moveTo(192, 268);
      ctx.lineTo(192 + Math.cos(angle) * 104, 268 + Math.sin(angle) * 104);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#2f4a2c';
    ctx.font = `bold 46px ${sans}`;
    ctx.fillText('NAAR SOEST', 192, 76);
    ctx.fillStyle = '#8a5a3a';
    ctx.font = `bold 22px ${sans}`;
    ctx.fillText('DE POLDER IN, LANGS DE MOLEN', 192, 112);
    ctx.fillStyle = '#f2e8cf';
    ctx.font = `bold 26px ${sans}`;
    ctx.fillText('NS · 1938', 192, 528);
  } else {
    // The streamlined express, all speed and shine.
    ctx.fillStyle = '#6b1f2a';
    ctx.fillRect(0, 0, 384, 560);
    ctx.fillStyle = '#c9a24a';
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.lineTo(384, 250);
    ctx.lineTo(384, 330);
    ctx.lineTo(0, 560);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d8cfae';
    ctx.beginPath();
    ctx.moveTo(64, 470);
    ctx.lineTo(300, 470);
    ctx.lineTo(340, 392);
    ctx.lineTo(300, 348);
    ctx.lineTo(96, 348);
    ctx.lineTo(64, 392);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#22303c';
    ctx.beginPath();
    ctx.moveTo(112, 372);
    ctx.lineTo(300, 372);
    ctx.lineTo(316, 342);
    ctx.lineTo(112, 342);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b1f2a';
    ctx.fillRect(64, 430, 236, 12);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6e7c6';
    ctx.font = `bold 44px ${sans}`;
    ctx.fillText('SNELTREIN', 192, 96);
    ctx.fillStyle = '#e8c878';
    ctx.font = `bold 24px ${sans}`;
    ctx.fillText('UTRECHT · AMERSFOORT · BAARN', 192, 134);
    ctx.fillStyle = '#f6e7c6';
    ctx.font = `bold 22px ${sans}`;
    ctx.fillText('ELECTRISCH · 1500 VOLT', 192, 250);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// The cloth hung over the platform: the festival by name, and the station it
/// is being held at.
function festivalBannerTexture(station, event) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const sans = '-apple-system, system-ui, sans-serif';

  ctx.fillStyle = event.cloth;
  ctx.fillRect(0, 0, 1024, 320);
  ctx.fillStyle = event.trim;
  ctx.fillRect(0, 0, 1024, 16);
  ctx.fillRect(0, 304, 1024, 16);

  ctx.textAlign = 'center';
  ctx.fillStyle = event.ink;
  ctx.font = `bold 84px ${sans}`;
  ctx.fillText(event.banner, 512, 148);
  ctx.fillStyle = event.trim;
  ctx.font = `bold 62px ${sans}`;
  ctx.fillText(station.name.toUpperCase(), 512, 246);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// The board at the entrance: the day's historical workings, with their train
/// numbers, their hours and where each of them calls.
function festivalBoardTexture(station, event) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');
  const sans = '-apple-system, system-ui, sans-serif';

  ctx.fillStyle = event.cloth;
  ctx.fillRect(0, 0, 640, 460);
  ctx.strokeStyle = event.trim;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 612, 432);

  ctx.textAlign = 'center';
  ctx.fillStyle = event.ink;
  ctx.font = `bold 34px ${sans}`;
  ctx.fillText(event.banner, 320, 68);
  ctx.fillStyle = event.trim;
  ctx.font = `bold 22px ${sans}`;
  ctx.fillText(`${event.board} · ${station.name}`, 320, 104);

  const workings = eventWorkings(event);
  const full = lineStations();

  // The board fits whatever the day puts on the line: the rows close up
  // rather than running off the bottom of it.
  const rowHeight = Math.min(118, (386 - 158) / Math.max(1, workings.length));
  const big = Math.round(Math.min(38, rowHeight * 0.34));
  const small = Math.round(Math.min(26, rowHeight * 0.24));

  workings.forEach((departure, index) => {
    const top = 158 + index * rowHeight;
    const hours = Math.floor(departure.start / 3600);
    const minutes = Math.floor((departure.start % 3600) / 60);

    ctx.textAlign = 'left';
    ctx.fillStyle = event.ink;
    ctx.font = `bold ${big}px ${sans}`;
    ctx.fillText(
      `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
      36,
      top + big
    );

    ctx.fillStyle = event.trim;
    ctx.font = `bold ${small}px ${sans}`;
    ctx.fillText(`Trein ${departure.number || '—'}`, 176, top + small);

    ctx.textAlign = 'right';
    ctx.fillStyle = event.ink;
    ctx.font = `bold ${small}px ${sans}`;
    ctx.fillText(departure.destination || 'Baarn', 604, top + small);

    // Where it calls, in the order the line runs.
    const calls = (departure.calls || [])
      .map((call) => (full[call] || {}).name)
      .filter(Boolean);
    if (calls.length) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(246, 231, 198, 0.72)';
      ctx.font = `500 ${Math.round(Math.min(21, rowHeight * 0.2))}px ${sans}`;
      ctx.fillText(calls.join(' · '), 36, top + rowHeight * 0.56);
    }

    ctx.strokeStyle = event.trim;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, top + rowHeight * 0.8);
    ctx.lineTo(604, top + rowHeight * 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = event.trim;
  ctx.font = `bold 21px ${sans}`;
  ctx.fillText(event.name, 36, 430);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// How a platform is dressed for a festival: vintage posters on boards down
/// the platform, banners over it, and the day's historical workings on a board
/// at the entrance. All of it stands in the station's own frame, so each
/// platform is dressed where it is, and comes off again with the event.
function buildFestivalDressing(group, station, m, event) {
  const length = station.length || 160;
  const frame = new THREE.MeshStandardMaterial({
    color: new THREE.Color(event.cloth),
    roughness: 0.75
  });
  const gold = new THREE.MeshStandardMaterial({
    color: new THREE.Color(event.trim),
    roughness: 0.42,
    metalness: 0.45
  });

  // --- the vintage posters, on boards down the back of the platform --------
  const posterZ = [-length * 0.3, -length * 0.05, length * 0.25];
  posterZ.forEach((z, index) => {
    place(group, 0.12, 1.5, 1.12, -4.42, PLATFORM_TOP + 1.28, z, frame);
    place(group, 0.16, 0.09, 1.2, -4.42, PLATFORM_TOP + 2.06, z, gold);
    for (const side of [-1, 1]) {
      place(group, 0.09, 0.56, 0.09, -4.42, PLATFORM_TOP + 0.28, z + side * 0.44, m.trim);
    }

    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1.36),
      new THREE.MeshStandardMaterial({ map: vintagePosterTexture(index), roughness: 0.9 })
    );
    poster.position.set(-4.35, PLATFORM_TOP + 1.28, z);
    poster.rotation.y = Math.PI / 2;
    group.add(poster);
  });

  // --- the banners over the platform --------------------------------------
  // One hung across the platform a little short of the stop mark, so it is
  // read from the cab as the train draws in, and one the length of the
  // platform away.
  const bannerZ = [-length * 0.16, length * 0.2];
  bannerZ.forEach((z) => {
    for (const x of [-2.15, -4.75]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8), m.trim);
      pole.position.set(x, PLATFORM_TOP + 2.3, z);
      group.add(pole);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), gold);
      finial.position.set(x, PLATFORM_TOP + 4.62, z);
      group.add(finial);
    }

    // The rope between the poles, and the cloth hung under it.
    place(group, 2.75, 0.05, 0.05, -3.45, PLATFORM_TOP + 4.4, z, gold);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.9),
      new THREE.MeshStandardMaterial({
        map: festivalBannerTexture(station, event),
        roughness: 0.95,
        side: THREE.DoubleSide
      })
    );
    banner.position.set(-3.45, PLATFORM_TOP + 3.88, z);
    group.add(banner);
  });

  // --- the day's workings, on a board by the entrance ---------------------
  const entranceZ = length * 0.22;
  place(group, 0.12, 1.52, 2.08, -4.46, PLATFORM_TOP + 1.5, entranceZ, frame);
  place(group, 0.16, 0.1, 2.16, -4.46, PLATFORM_TOP + 2.3, entranceZ, gold);
  for (const side of [-1, 1]) {
    place(group, 0.1, 1.06, 0.1, -4.46, PLATFORM_TOP + 0.53, entranceZ + side * 0.86, m.trim);
    place(group, 0.36, 0.08, 0.36, -4.46, PLATFORM_TOP + 0.04, entranceZ + side * 0.86, m.trim);
  }

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.36),
    new THREE.MeshStandardMaterial({
      map: festivalBoardTexture(station, event),
      roughness: 0.9
    })
  );
  board.position.set(-4.38, PLATFORM_TOP + 1.5, entranceZ);
  board.rotation.y = Math.PI / 2;
  group.add(board);
}

/// The station names itself as the operator does: a blue board with the name
/// in white and the yellow line of the house style along its foot, on posts
/// along the platform, read from the train as it draws in.
function buildStationBoards(group, station, m) {
  const texture = signTexture([station.name], { background: '#003082' });
  const painted = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide
  });
  const yellow = new THREE.MeshBasicMaterial({
    color: 0xffc917,
    side: THREE.DoubleSide
  });

  const board = (z, width) => {
    for (const side of [-1, 1]) {
      place(
        group,
        0.09,
        2.4,
        0.09,
        -4.05,
        PLATFORM_TOP + 1.2,
        z + side * width * 0.38,
        m.trim
      );
    }
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.05), painted);
    face.position.set(-4.05, PLATFORM_TOP + 2.1, z);
    face.rotation.y = Math.PI / 2;
    group.add(face);
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.1),
      yellow
    );
    stripe.position.set(-4.05, PLATFORM_TOP + 1.53, z);
    stripe.rotation.y = Math.PI / 2;
    group.add(stripe);
  };

  // One either side of the stop mark, so the platform is named from both
  // ends of the train.
  board(-40, 2.8);
  board(6, 2.8);
}

/// Bilthoven: the 1907 island platform, reached from the Soestdijkseweg by a
/// foot tunnel and lifts, with a footbridge from the car park. A glazed
/// canopy on slim steel columns runs along the platform, and a line of ticket
/// gates stands at its end.
function buildHalt(group, m) {
  const from = -36;
  const to = 36;
  const mid = (from + to) / 2;
  const span = to - from;

  // The canopy: steel columns and a glazed roof, open at the sides.
  const glass = place(group, 2.6, 0.1, span, -3.5, 3.36, mid, m.glass);
  glass.castShadow = true;
  place(group, 2.9, 0.16, span, -3.5, 3.48, mid, m.roof);
  for (const x of [-2.25, -4.75]) {
    place(group, 0.16, 0.24, span, x, 3.24, mid, m.structure);
    for (const z of [from + 2, mid, to - 2]) {
      place(group, 0.13, 2.3, 0.13, x, PLATFORM_TOP + 1.15, z, m.structure);
    }
  }

  // The lift and stair head down to the Soestdijkseweg: a glazed shaft in a
  // steel frame, with the stair down beside it.
  place(group, 3.0, 3.4, 3.0, -7.2, 2.7, 18, m.glass).castShadow = true;
  for (const [x, z] of [[-8.7, 16.5], [-5.7, 16.5], [-8.7, 19.5], [-5.7, 19.5]]) {
    place(group, 0.14, 4.4, 0.14, x, 2.2, z, m.structure);
  }
  place(group, 3.2, 0.22, 3.2, -7.2, 4.5, 18, m.roof).castShadow = true;
  const stair = place(group, 1.6, 0.18, 4.0, -7.2, 0.5, 23.2, m.pale);
  stair.rotation.x = 0.36;
  for (const side of [-1, 1]) {
    place(group, 0.08, 1.0, 4.2, -7.2 + side * 0.85, 0.95, 23.2, m.trim);
  }

  // The ticket gates where the platform is reached from the path.
  for (let i = 0; i < 3; i++) {
    place(group, 0.3, 1.15, 0.72, -3.3 + i * 0.95, PLATFORM_TOP + 0.58, 44, m.structure);
  }

  // A low wall down the back of the platform.
  place(group, 0.2, 0.9, 120, -5.12, PLATFORM_TOP + 0.45, 0, m.structure);
}

/// Den Dolder: the 1914 island station, its platform laid in red clinkers,
/// with the brick station building beside the line, a canopy on steel
/// columns and the station master's house across the yard.
function buildIsland(group, m) {
  // The station building: brick, a storey and a half, under a hipped roof
  // with a chimney and its doors on the platform side.
  place(group, 8.5, 4.2, 11.0, -9.4, 3.1, 26, m.structure).castShadow = true;
  place(group, 9.4, 1.5, 12.2, -9.4, 5.9, 26, m.roof).castShadow = true;
  place(group, 0.9, 1.6, 0.9, -9.4, 7.4, 26, m.structure).castShadow = true;
  for (const z of [22, 30]) {
    place(group, 0.12, 2.1, 1.4, -5.1, 3.0, z, m.glass);
  }
  place(group, 1.3, 2.4, 1.3, -5.15, 2.2, 26, m.structure);

  // The canopy on steel columns along the platform.
  const canopy = place(group, 3.6, 0.16, 74, -3.8, 4.0, 4, m.roof);
  canopy.castShadow = true;
  place(group, 3.8, 0.32, 74, -3.8, 3.8, 4, m.structure);
  for (let i = -3; i <= 3; i++) {
    for (const x of [-2.2, -5.0]) {
      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.14, 3.0, 8),
        m.structure
      );
      column.position.set(x, PLATFORM_TOP + 1.5, 4 + i * 10);
      group.add(column);
    }
  }

  // The former station master's house across the yard.
  place(group, 6.2, 4.6, 7.4, -16.5, 3.3, 14, m.structure).castShadow = true;
  place(group, 7.0, 1.4, 8.2, -16.5, 6.3, 14, m.roof).castShadow = true;
}

/// Soest Zuid: the 1963 building by Willem Kloos, flat-roofed and glazed,
/// standing on the top of the embankment above the bus station, with a small
/// canopy along the single platform.
function buildBrickHalt(group, m) {
  // The 1963 building: brick piers, a wide glazed front and a flat roof.
  place(group, 5.6, 3.6, 9.0, -7.9, 2.8, 8, m.structure).castShadow = true;
  place(group, 5.9, 0.26, 9.3, -7.9, 4.7, 8, m.roof).castShadow = true;
  place(group, 0.14, 2.6, 7.4, -5.06, 2.3, 8, m.glass);

  // The canopy: a flat slab on steel posts along the platform.
  const canopy = place(group, 2.6, 0.14, 44, -3.4, 3.1, 4, m.roof);
  canopy.castShadow = true;
  for (let i = -2; i <= 2; i++) {
    place(group, 0.11, 2.1, 0.11, -2.2, PLATFORM_TOP + 1.05, 4 + i * 8, m.structure);
  }
  place(group, 0.16, 0.2, 44, -2.2, 3.05, 4, m.structure);

  // The embankment: the retaining wall along the back of the platform, the
  // stair down to the bus station and the shelter at the foot of it.
  place(group, 0.5, 2.2, 120, -5.3, -0.12, 0, m.structure);
  const stair = place(group, 1.9, 0.18, 5.0, -6.7, 0.42, 26, m.pale);
  stair.rotation.x = 0.36;
  for (const side of [-1, 1]) {
    place(group, 0.08, 1.0, 5.2, -6.7 + side * 1.0, 0.85, 26, m.trim);
  }
  place(group, 4.2, 0.16, 3.0, -10.5, 2.0, 26, m.roof);
  place(group, 3.8, 0.08, 2.6, -10.5, 1.92, 26, m.glass);
  for (const side of [-1, 1]) {
    place(group, 0.12, 1.9, 0.12, -10.5 + side * 1.8, 1.0, 26, m.trim);
  }
}

/// Soest: the 1898 NCS station — a tall gabled brick building with a clock,
/// a canopy on iron columns along the platform, and the old platform face
/// beside the building, out of use and railed off.
// ---------------------------------------------------------------------------
// the fields: the tractors working them
// ---------------------------------------------------------------------------

/// A tractor working up and down its field: the body, the cab over the back
/// axle, the two big wheels behind and the small ones in front, with a plough
/// carried behind it and the furrow it leaves in the soil. It is a small thing
/// seen from the line rather than a machine the driver works.
function buildTractor(colour) {
  const group = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8f979e, roughness: 0.5, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8c0d0, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.4 });

  const box = (width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The bonnet, the cab and the roll bar over it.
  box(1.2, 0.7, 2.2, 0, 0.95, -0.4, paint);
  box(1.3, 0.16, 2.0, 0, 1.36, -0.5, dark);
  box(1.1, 0.9, 0.9, 0, 1.85, 0.9, paint);
  box(1.0, 0.6, 0.06, 0, 1.9, 0.46, glass);
  for (const side of [-1, 1]) {
    box(0.08, 0.9, 0.08, side * 0.55, 1.85, 1.3, dark);
  }
  box(1.28, 0.1, 0.1, 0, 2.3, 1.3, paint);
  box(0.12, 0.5, 0.12, 0.42, 1.6, -1.2, steel);

  // The wheels: two big ones behind and two small ones in front.
  for (const side of [-1, 1]) {
    const big = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 12), dark);
    big.rotation.z = Math.PI / 2;
    big.position.set(side * 0.75, 0.62, 0.8);
    group.add(big);
    const small = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10), dark);
    small.rotation.z = Math.PI / 2;
    small.position.set(side * 0.68, 0.38, -1.1);
    group.add(small);
  }

  // The plough behind it, and the furrow it is turning over.
  const plough = new THREE.Group();
  plough.position.set(0, 0, 1.7);
  group.add(plough);
  for (const side of [-1, 0, 1]) {
    const share = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.7), steel);
    share.position.set(side * 0.55, 0.35, 0);
    share.rotation.x = -0.4;
    plough.add(share);
  }
  const furrow = new THREE.Group();
  furrow.position.set(0, 0.06, 2.5);
  group.add(furrow);
  for (const side of [-1, 1]) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 1.4), dark);
    ridge.position.set(side * 0.6, 0, 0);
    furrow.add(ridge);
  }

  return { group, furrow };
}

/// The tractors out on the fields, working up and down them all day: each keeps
/// to its own strip, turns at the end of it and comes back the other way. They
/// are only a detail about the country seen from the line.
function buildTractors(parent) {
  const group = new THREE.Group();
  parent.add(group);

  const strips = [
    { at: 760, lateral: 46, half: 26, colour: 0x2f6a8a },
    { at: 1520, lateral: 62, half: 22, colour: 0x8a4a2a },
    { at: 2380, lateral: 40, half: 24, colour: 0x4a6a3a },
    { at: 1180, lateral: -48, half: 20, colour: 0x6a6a2a }
  ];

  const tractors = strips.map((strip) => {
    const { group: model, furrow } = buildTractor(strip.colour);
    group.add(model);
    return {
      ...strip,
      model,
      furrow,
      along: (Math.random() * 2 - 1) * strip.half,
      direction: Math.random() < 0.5 ? 1 : -1,
      speed: 1.1 + Math.random() * 0.5
    };
  });

  const place = (tractor) => {
    const distance = tractor.at + tractor.along;
    const point = routePoint(distance, tractor.lateral);
    tractor.model.position.set(point.x, point.y + 0.06, point.z);
    tractor.model.rotation.y =
      -point.theta + (tractor.direction < 0 ? Math.PI : 0);
    // The furrow lies under the shares, so it goes with the tractor.
    tractor.furrow.visible = true;
  };

  tractors.forEach(place);

  return {
    tractors,
    /// The day's work in the fields: each tractor takes another pace along its
    /// strip, and turns and comes back when it reaches the end of it.
    update(dt) {
      for (const tractor of tractors) {
        tractor.along += tractor.direction * tractor.speed * dt;
        if (tractor.along > tractor.half) {
          tractor.along = tractor.half;
          tractor.direction = -1;
        } else if (tractor.along < -tractor.half) {
          tractor.along = -tractor.half;
          tractor.direction = 1;
        }
        place(tractor);
      }
    }
  };
}

// ---------------------------------------------------------------------------
// the winter: the drifts the plough takes out of the four-foot
// ---------------------------------------------------------------------------

/// On a day the line is under snow the drifts lie across the four-foot, and the
/// plough on the front of the unit takes them out: a drift the train has gone
/// through is thrown aside, so the line is cleared behind it.
function buildDrifts(parent) {
  const group = new THREE.Group();
  parent.add(group);

  const snow = new THREE.MeshStandardMaterial({
    color: 0xeef4f8,
    roughness: 0.95,
    flatShading: true
  });
  const drifts = [];

  for (let i = 0; i < 11; i++) {
    const at = 190 + i * 250;
    const point = routePoint(at, 1.8);
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), snow);
    mesh.position.set(point.x, point.y + 0.25, point.z);
    mesh.scale.set(5.0, 0.8 + (i % 3) * 0.2, 2.4 + (i % 2) * 0.7);
    mesh.rotation.y = -point.theta;
    group.add(mesh);
    drifts.push({ at, mesh, cleared: false, hit: false });
  }

  return {
    drifts,
    /// The plough has gone through: the drift behind the train is thrown
    /// aside and the four-foot behind it is clear.
    update(distance) {
      for (const drift of drifts) {
        if (drift.cleared || distance <= drift.at + 2) continue;
        drift.cleared = true;
        drift.mesh.visible = false;
      }
    },
    /// The nearest drift still lying ahead, which is what the card names.
    ahead(distance) {
      let best = null;
      for (const drift of drifts) {
        if (drift.cleared || drift.at < distance) continue;
        if (!best || drift.at < best.at) best = drift;
      }
      return best;
    }
  };
}

// ---------------------------------------------------------------------------
// the throat at Utrecht: the pointwork where the two roads part
// ---------------------------------------------------------------------------

/// Both lines leave Utrecht over the same throat, and the way out of the station
/// is laid as a railway lays its pointwork: the turnout off the running line
/// with its blades, its frog and the check rails beside it, the machine that
/// works the blades with its rod, the painted indicator that shows which road is
/// set, a signal over each of the two roads, and the boards naming where they
/// go. The road the run is not on leaves the station here and goes its own way
/// — up over the town on a viaduct of its own — so the two lines part for good
/// rather than running on as two parallel lines for ever.
function buildUtrechtJunction(parent, at, shared, options = {}) {
  const ownName = options.own || 'BAARN';
  // The road on the viaduct is the coast line: it leaves Utrecht here for the
  // dunes and Zandvoort, whichever of the two roads the run itself takes.
  const branchName = options.branch || 'ZANDVOORT';

  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.35,
    metalness: 0.8
  });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8d8b84, roughness: 0.95 });
  const materials = {
    rail: steel,
    ballast: new THREE.MeshStandardMaterial({ color: 0x6d6a62, roughness: 1 }),
    sleeper: new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 })
  };
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x7f8892,
    roughness: 0.3,
    metalness: 0.85
  });
  const machineMat = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8 });

  // The turnout itself: the road off the running line and over to the far road.
  layYardRoad(parent, { from: at, to: at + 62, fromLateral: 0, toLateral: 8.4 }, materials);

  // The frog: the crossing where the diverging rail meets the one of the
  // running line, with its nose and the check rails either side of it.
  const frog = routePoint(at + 15, 2.1);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 2.6), steel);
  nose.position.set(frog.x, frog.y + 0.16, frog.z);
  nose.rotation.y = -frog.theta;
  parent.add(nose);
  for (const side of [-1, 1]) {
    for (const along of [at + 11, at + 19]) {
      const check = routePoint(along, 1.1 + side * 0.9);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.15, 4.2), steel);
      bar.position.set(check.x, check.y + 0.18, check.z);
      bar.rotation.y = -check.theta;
      parent.add(bar);
    }
  }

  // The blades at the toe of the switch, their machine, its rod, the painted
  // indicator beside it and the troughing the cables are worked in.
  const toe = routePoint(at, 0);
  const group = new THREE.Group();
  group.position.set(toe.x, toe.y, toe.z);
  group.rotation.y = -toe.theta;
  parent.add(group);

  const blades = [];
  for (const side of [-1, 1]) {
    const blade = place(group, 0.07, 0.15, 5.6, side * GAUGE_HALF, 0.27, 2.4, bladeMat);
    blades.push({ blade, side });
  }
  place(group, 1.0, 0.42, 1.5, -2.6, 0.3, -0.4, machineMat);
  place(group, 0.9, 0.1, 0.12, -2.1, 0.26, 0.6, steel);
  // The indicator: a white face on the road the points are set for.
  place(group, 0.09, 1.0, 0.09, -2.6, 0.5, 1.4, shared.postMat);
  const indicators = [
    place(group, 0.34, 0.34, 0.05, -2.6, 1.05, 1.4, whiteMat),
    place(group, 0.34, 0.34, 0.05, -2.6, 1.05, 1.37, darkMat)
  ];
  // The cables, running back along the cess in their troughing.
  place(group, 0.44, 0.26, 26, -2.9, 0.2, -14, concrete);

  // The signals over the two roads: the one the run is set for is off, and the
  // other stands at danger until the road is set that way.
  const lamps = [];
  const signal = (distance, lateral, road) => {
    const spot = routePoint(distance, lateral);
    const box = new THREE.Group();
    box.position.set(spot.x, spot.y, spot.z);
    box.rotation.y = -spot.theta + Math.PI / 2;
    parent.add(box);
    place(box, 0.12, 1.7, 0.12, 0, 0.85, 0, shared.postMat);
    place(box, 0.5, 0.5, 0.06, 0, 1.75, 0, darkMat);
    const material = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      emissive: 0xff2a1a,
      emissiveIntensity: 1.1,
      roughness: 0.6
    });
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), material);
    lamp.position.set(0, 1.75, 0.04);
    box.add(lamp);
    lamps.push({ road, material });
  };
  signal(at + 26, 0, 0);
  signal(at + 26, 8.4, 1);

  // The boards over the throat, with the road the run is on lit in the blue.
  const board = (distance, lateral, text, chosen) => {
    const spot = routePoint(distance, lateral);
    const box = new THREE.Group();
    box.position.set(spot.x, spot.y, spot.z);
    box.rotation.y = -spot.theta + Math.PI / 2;
    parent.add(box);
    place(box, 0.1, 2.4, 0.1, 0, 1.2, 0, shared.postMat);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.0),
      new THREE.MeshBasicMaterial({
        map: signTexture([text], { background: chosen ? '#1d3f8c' : '#2a3038' }),
        side: THREE.DoubleSide
      })
    );
    face.position.set(0, 2.2, 0.03);
    box.add(face);
  };
  board(at - 30, 10.5, ownName, true);
  board(at - 30, 13.6, branchName, false);
  // And the road itself, named over the viaduct as it leaves.
  board(at + 74, 22.5, branchName, false);

  // The other road: it leaves the station here and climbs away over the town
  // on a viaduct of its own, so the two lines are seen going their own ways.
  layBranch(parent, {
    from: at + 62,
    length: 900,
    start: 8.4,
    sweep: 70,
    rise: 26,
    rail: steel,
    deck: concrete
  });

  // The indicator swaps its face with the road that is set, and the signals
  // show it: the points are set for the run before the train is taken.
  let setting = 0;
  // On a day the line is under snow the pointwork freezes: the blades do not
  // answer until the ice is worked off them.
  let frozen = false;
  const apply = () => {
    for (const entry of blades) {
      entry.blade.rotation.y = (setting - 0.5) * 0.1 * entry.side;
    }
    for (const lamp of lamps) {
      const clear = !frozen && lamp.road === setting;
      lamp.material.emissive.setHex(
        frozen ? 0x7fd8ff : clear ? 0x4fffa0 : 0xff2a1a
      );
      lamp.material.emissiveIntensity = frozen ? 1.2 : clear ? 1.3 : 0.85;
    }
    const white = setting === 1 ? indicators[1] : indicators[0];
    const black = setting === 1 ? indicators[0] : indicators[1];
    white.material.color.setHex(0xe8e8e2);
    black.material.color.setHex(0x1b2029);
  };
  apply();

  return {
    from: at,
    to: at + 62,
    road: setting,
    /// The signaller's lever: the road the points are set for, which is the
    /// road the run is booked on. They cannot be thrown while they are frozen.
    setRoad(road) {
      if (frozen) return;
      setting = road === 1 ? 1 : 0;
      apply();
    },
    /// Whether the pointwork is frozen, and the ice worked off it.
    setFrozen(value) {
      frozen = Boolean(value);
      apply();
    },
    workFree() {
      frozen = false;
      apply();
    },
    isFrozen() {
      return frozen;
    },
    update() {}
  };
}

/// A road that leaves the line and goes its own way: it climbs onto a viaduct
/// of its own, curving away over the town and out across the country, with its
/// piers standing in the fields below and its parapets either side of the deck.
function layBranch(parent, branch) {
  const step = 6;
  const spans = Math.max(2, Math.round(branch.length / step));
  const dummy = new THREE.Object3D();

  const deck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(7.0, 0.9, step + 0.4),
    branch.deck,
    spans
  );
  const parapet = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.3, 0.85, step + 0.4),
    branch.deck,
    spans * 2
  );
  const rails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.075, 0.16, step + 0.3),
    branch.rail,
    spans * 2
  );
  const piers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 1, 1.5),
    branch.deck,
    Math.max(1, Math.ceil(spans / 7)) * 2
  );

  let parapetIndex = 0;
  let railIndex = 0;
  let pierIndex = 0;

  for (let i = 0; i < spans; i++) {
    const t = (i + 0.5) / spans;
    const distance = branch.from + branch.length * t;
    const lateral = branch.start + branch.sweep * t * t;
    // It climbs away from the station and then runs level on its piers, so the
    // road is carried across the country rather than climbing for ever.
    const climb = Math.min(1, t / 0.62);
    const height = branch.rise * Math.pow(climb, 1.35);
    const point = routePoint(distance, lateral);

    // The deck turns with the curve it is laid on, so the viaduct bends away.
    const slope = (2 * branch.sweep * t) / branch.length;
    const yaw = -point.theta + Math.atan(slope);
    const cos = Math.cos(point.theta);
    const sin = Math.sin(point.theta);

    dummy.position.set(point.x, point.y + height + 0.45, point.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    deck.setMatrixAt(i, dummy.matrix);

    for (const side of [-1, 1]) {
      dummy.position.set(
        point.x + cos * side * 3.3,
        point.y + height + 1.35,
        point.z + sin * side * 3.3
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      parapet.setMatrixAt(parapetIndex++, dummy.matrix);

      const rail = routePoint(distance, lateral + side * GAUGE_HALF);
      dummy.position.set(rail.x, rail.y + height + 1.02, rail.z);
      dummy.updateMatrix();
      rails.setMatrixAt(railIndex++, dummy.matrix);
    }

    // The piers, every seventh length, carrying the deck to the ground.
    if (i % 7 === 0 && height > 1.4) {
      for (const side of [-1, 1]) {
        dummy.position.set(
          point.x + cos * side * 2.6,
          point.y + height / 2,
          point.z + sin * side * 2.6
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, Math.max(0.4, height), 1);
        dummy.updateMatrix();
        piers.setMatrixAt(pierIndex++, dummy.matrix);
      }
    }
  }

  for (const mesh of [deck, parapet, rails, piers]) {
    mesh.instanceMatrix.needsUpdate = true;
    parent.add(mesh);
  }

  // The far end of the road: it runs into the dunes under a portal, so the
  // coast line is seen going on into the country rather than stopping in the
  // air at the end of its viaduct.
  const endPoint = routePoint(
    branch.from + branch.length,
    branch.start + branch.sweep
  );
  const endYaw =
    -endPoint.theta + Math.atan((2 * branch.sweep) / branch.length);
  const portal = new THREE.Group();
  portal.position.set(
    endPoint.x,
    endPoint.y + branch.rise,
    endPoint.z
  );
  portal.rotation.y = endYaw;
  parent.add(portal);
  place(portal, 10.4, 6.6, 1.8, 0, 3.1, 0, branch.deck);
  place(portal, 7.4, 4.8, 0.5, 0, 2.4, -1.1, branch.rail);

  // The dunes the line runs into, rising over the portal and away.
  const dune = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({
      color: 0x6f7f52,
      roughness: 1,
      flatShading: true
    })
  );
  dune.position.set(endPoint.x, endPoint.y + 6, endPoint.z);
  dune.scale.set(58, 30, 46);
  dune.rotation.y = endYaw;
  parent.add(dune);
}

// ---------------------------------------------------------------------------
// Schiphol Airport: the station under the terminal
// ---------------------------------------------------------------------------

/// Schiphol Airport is not a platform in the open: it is under the terminal,
/// and the trains run in beneath the airport to reach it. So the platforms are
/// built in a box — a wall either side of the three roads and a ceiling over
/// them — with the terminal itself standing on top of the box, the escalators
/// and the lifts climbing from the platform into it, and the platform read by
/// its own run of lights, because the sun never comes down here.
function buildTerminalStation(group, m, platformX, station) {
  const length = station.length || 180;
  const half = length / 2 + 14;

  const concrete = new THREE.MeshStandardMaterial({ color: 0xd6d4cd, roughness: 0.92 });
  const soffit = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x6e7780,
    roughness: 0.5,
    metalness: 0.5
  });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xfff6df,
    emissive: 0xfff2cf,
    emissiveIntensity: 1.15,
    roughness: 0.4
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 1 });

  // The box: a wall either side and the ceiling the airport stands on. They are
  // carried down below the rail datum, so the box stands on the ground it was
  // cut into rather than floating over it.
  for (const x of [-10.6, 10.6]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 11, half * 2), concrete);
    wall.position.set(x, 2.0, 0);
    group.add(wall);
    wall.receiveShadow = true;
  }
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(21.9, 0.5, half * 2), soffit);
  ceiling.position.set(0, 7.65, 0);
  group.add(ceiling);

  // The station's own light, one run of strips over the platform and over each
  // of the three roads.
  for (const x of [-3.4, 0, 4.2, 8.4]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, half * 2 - 6), glow);
    strip.position.set(x, 7.34, 0);
    group.add(strip);
  }

  // The terminal itself: the hall over the box, its glazed band and its roof.
  const hall = new THREE.Mesh(new THREE.BoxGeometry(34, 6.2, half * 2 + 16), concrete);
  hall.position.set(0, 10.95, 0);
  group.add(hall);
  const band = new THREE.Mesh(new THREE.BoxGeometry(34.4, 2.1, half * 2 + 16.4), m.glass);
  band.position.set(0, 9.7, 0);
  group.add(band);
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(35, 0.6, half * 2 + 17), steel);
  roofSlab.position.set(0, 14.3, 0);
  group.add(roofSlab);

  // The airport's name over the platform, hung under the ceiling where the
  // driver reads it as the train comes in.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 1.9),
    new THREE.MeshBasicMaterial({
      map: signTexture(['SCHIPHOL', 'AIRPORT'], { background: '#0b2f6b' }),
      side: THREE.DoubleSide
    })
  );
  board.position.set(-8.6, 5.7, 0);
  board.rotation.y = Math.PI / 2;
  group.add(board);

  // The escalators and the lifts from the platform up into the terminal.
  for (const z of [-30, 30]) {
    const run = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 17), steel);
    run.position.set(-7.6, PLATFORM_TOP + 3.5, z);
    run.rotation.x = -0.42;
    group.add(run);
    // The steps of it, so it reads as an escalator rather than a ramp.
    for (let i = 0; i < 9; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 0.5), soffit);
      step.position.set(-7.6, PLATFORM_TOP + 0.6 + i * 0.72, z - 7.4 + i * 1.75);
      group.add(step);
    }
  }
  for (const z of [-52, 52]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.2, 3.2), m.glass);
    shaft.position.set(-8.3, PLATFORM_TOP + 3.6, z);
    group.add(shaft);
  }

  // The portals at either end: the wall each end of the box, with the bore the
  // line comes in through under it, so the station is entered underground.
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 11, 0.6), concrete);
    wall.position.set(-5.6, 2.0, side * half);
    group.add(wall);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.4, 2.5, 0.6), concrete);
    lintel.position.set(4.6, 6.4, side * half);
    group.add(lintel);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(12.4, 5.1, 0.2), dark);
    mouth.position.set(4.6, 2.55, side * (half + 0.4));
    group.add(mouth);
  }

  // A departure board on the platform wall, and the way up beside it.
  const boardOnWall = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.6),
    new THREE.MeshBasicMaterial({
      map: signTexture(['VLUCHTEN', 'FLIGHTS'], { background: '#0b2f6b' }),
      side: THREE.DoubleSide
    })
  );
  boardOnWall.position.set(-10.2, 3.4, -12);
  boardOnWall.rotation.y = Math.PI / 2;
  group.add(boardOnWall);
  const arrow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.0),
    new THREE.MeshBasicMaterial({
      map: signTexture(['UITGANG \u2191', 'EXIT'], { background: '#b3261e' }),
      side: THREE.DoubleSide
    })
  );
  arrow.position.set(-10.2, 2.2, 26);
  arrow.rotation.y = Math.PI / 2;
  group.add(arrow);

  // The platform is inside the box, so its edge is marked by the light strips
  // and nothing else: a pale line along the coping keeps it read.
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.03, length - 4),
    glow
  );
  edge.position.set(platformX + 2.4, PLATFORM_TOP + 0.02, 0);
  group.add(edge);

  // --- the airport over the station ---------------------------------------
  // The station is under the terminal, so the airport stands over the box: the
  // hall, its glazed front and its name, the roof over it, the apron on the
  // platform side with the stands painted on it, and the control tower.
  const ground = -routeAt(station.at).y;
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8ea,
    roughness: 0.7,
    metalness: 0.2
  });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x8f9295, roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.9 });

  // The hall's glazed front along the length of the station, and the name on it
  // where it is read from the line.
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, half * 2 + 14), m.glass);
  front.position.set(-17.4, 10.6, 0);
  group.add(front);

  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 3.2),
    new THREE.MeshBasicMaterial({
      map: signTexture(['SCHIPHOL'], { background: '#0b2f6b' }),
      side: THREE.DoubleSide
    })
  );
  name.position.set(-17.75, 12.5, 0);
  name.rotation.y = Math.PI / 2;
  group.add(name);

  // The roof over the hall, folded once along its length, its eaves standing
  // out over the platforms.
  for (const [x, tilt] of [[-9, -0.05], [8, 0.05]]) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(19, 0.6, half * 2 + 22),
      roofMat
    );
    panel.position.set(x, 14.9, 0);
    panel.rotation.z = tilt;
    group.add(panel);
  }

  // The apron on the platform side, with the aircraft stands painted on it.
  const apron = new THREE.Mesh(new THREE.BoxGeometry(54, 0.12, half * 2 + 20), apronMat);
  apron.position.set(-44, ground + 0.06, 0);
  group.add(apron);
  for (let i = -2; i <= 2; i++) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(28, 0.04, 0.5), paint);
    stand.position.set(-37, ground + 0.14, i * 30);
    group.add(stand);
  }

  // The control tower, standing off the corner of the apron.
  const tower = new THREE.Group();
  tower.position.set(-64, ground, half - 26);
  group.add(tower);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 34, 4.6), concrete);
  shaft.position.y = 17;
  tower.add(shaft);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.2, 9.2), m.glass);
  cab.position.y = 36.6;
  tower.add(cab);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.8, 10.4), roofMat);
  cap.position.y = 39.6;
  tower.add(cap);
}

function buildGrand(group, m) {
  place(group, 10.5, 6.4, 15.5, -11.7, 4.2, 30, m.structure).castShadow = true;
  for (const side of [-1, 1]) {
    const slope = place(group, 6.8, 0.42, 16.6, -11.7 + side * 2.9, 8.15, 30, m.roof);
    slope.rotation.z = -side * 0.36;
    slope.castShadow = true;
  }
  place(group, 1.1, 1.1, 1.1, -11.7, 9.35, 30, m.trim).castShadow = true;

  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 24),
    new THREE.MeshBasicMaterial({ color: 0xf2ecdc })
  );
  face.position.set(-6.4, 6.3, 30);
  face.rotation.y = Math.PI / 2;
  group.add(face);

  for (const z of [24.5, 30, 35.5]) {
    place(group, 0.12, 2.0, 1.7, -6.4, 4.3, z, m.glass);
  }

  // The canopy on iron columns, with its valance along the edge.
  const canopy = place(group, 4.4, 0.2, 96, -3.55, 4.85, 0, m.roof);
  canopy.castShadow = true;
  place(group, 4.5, 0.42, 96, -3.55, 4.5, 0, m.trim);
  const columnGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.3, 10);
  for (let i = -4; i <= 4; i++) {
    const column = new THREE.Mesh(columnGeo, m.trim);
    column.position.set(PLATFORM_OUTER + 0.6, PLATFORM_TOP + 1.65, i * 12);
    group.add(column);
  }

  // The old platform face beside the building: out of use, its edge railed
  // off along the wall.
  place(group, 2.2, 0.6, 70, -6.9, 0.3, 10, m.pale);
  for (const side of [-1, 1]) {
    place(group, 0.08, 1.0, 70, -6.9 + side * 1.1, 1.0, 10, m.trim);
  }
}

/// Baarn: the 1874 HIJSM building, a rijksmonument of plastered walls and a
/// high slate roof, with the royal waiting room at one end, a long canopy on
/// cast-iron columns, and the stair and lifts down to the foot tunnel under
/// the tracks.
function buildCafe(group, m) {
  // The station building: two storeys, plastered, under a high roof with
  // its chimneys along the ridge.
  place(group, 12.0, 7.2, 20.0, -12.6, 4.6, 26, m.structure).castShadow = true;
  for (const side of [-1, 1]) {
    const slope = place(group, 7.6, 0.5, 21.2, -12.6 + side * 3.1, 9.2, 26, m.roof);
    slope.rotation.z = -side * 0.5;
    slope.castShadow = true;
  }
  for (const z of [20, 32]) {
    place(group, 1.1, 1.6, 1.1, -12.6, 10.4, z, m.structure);
  }

  // The royal waiting room at the south end: a lower wing of its own, with
  // windows along it and a small canopy over its door.
  place(group, 9.0, 4.4, 8.0, -13.4, 3.3, 40, m.structure).castShadow = true;
  place(group, 9.8, 0.4, 9.0, -13.4, 5.6, 40, m.roof).castShadow = true;
  place(group, 0.12, 1.8, 3.0, -8.84, 3.0, 40, m.glass);
  place(group, 2.2, 0.14, 3.4, -7.7, 4.6, 40, m.roof);

  // The canopy along the platform on cast-iron columns.
  const canopy = place(group, 4.6, 0.18, 108, -3.5, 4.9, 0, m.roof);
  canopy.castShadow = true;
  place(group, 4.7, 0.4, 108, -3.5, 4.55, 0, m.trim);
  for (let i = -4; i <= 4; i++) {
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.14, 3.5, 12),
      m.trim
    );
    column.position.set(PLATFORM_OUTER + 0.6, PLATFORM_TOP + 1.75, i * 13);
    group.add(column);
  }

  // The way under the line: a glazed lift shaft and the stair down to the
  // foot tunnel beneath the tracks.
  place(group, 2.6, 3.2, 2.6, -7.6, 2.9, -24, m.glass).castShadow = true;
  place(group, 2.9, 0.22, 2.9, -7.6, 4.6, -24, m.roof).castShadow = true;
  const stair = place(group, 1.8, 0.18, 4.0, -6.4, 0.5, -30, m.pale);
  stair.rotation.x = 0.36;
  for (const side of [-1, 1]) {
    place(group, 0.08, 1.0, 4.2, -6.4 + side * 0.95, 0.95, -30, m.trim);
  }
}

// ---------------------------------------------------------------------------
// Utrecht Centraal: the terminus the service is taken over from
// ---------------------------------------------------------------------------

function buildUtrecht(parent, shared) {
  const group = new THREE.Group();
  // The trainshed stands over the head of the line, where the service is
  // taken over, and runs back along it behind the driver.
  const point = routePoint(0);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const steel = new THREE.MeshStandardMaterial({
    color: 0x5c6874,
    roughness: 0.6,
    metalness: 0.45
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa8c0d0,
    roughness: 0.3,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0xa9a294, roughness: 0.96 });

  const frontZ = -70;
  const backZ = 210;
  const depth = backZ - frontZ;
  const midZ = (frontZ + backZ) / 2;

  // The trainshed: the roof over the whole station, laid in short panels
  // arched over the platforms. Every panel is a solid piece, so the roof reads
  // as a roof from the platform underneath it as well as from above.
  const ROOF_SPAN = 27;
  const ROOF_RISE = 4.4;
  const ROOF_EAVE = 8.2;
  const PANELS = 13;
  for (let i = 0; i < PANELS; i++) {
    const t0 = i / PANELS;
    const t1 = (i + 1) / PANELS;
    const x0 = (t0 - 0.5) * ROOF_SPAN;
    const x1 = (t1 - 0.5) * ROOF_SPAN;
    const y0 = ROOF_EAVE + Math.sin(t0 * Math.PI) * ROOF_RISE;
    const y1 = ROOF_EAVE + Math.sin(t1 * Math.PI) * ROOF_RISE;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 0.12, 0.26, depth),
      steel
    );
    panel.position.set((x0 + x1) / 2 + 2.0, (y0 + y1) / 2, midZ);
    panel.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    panel.castShadow = true;
    group.add(panel);
  }

  // The ribs under the roof, one every few metres, so the shed is seen to be
  // carried over the platforms rather than floating above them.
  for (let z = frontZ + 18; z < backZ; z += 24) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(ROOF_SPAN / 2, 0.16, 6, 18, Math.PI),
      steel
    );
    arch.position.set(2.0, ROOF_EAVE, z);
    arch.scale.set(1, ROOF_RISE / (ROOF_SPAN / 2), 1);
    group.add(arch);
  }

  // Glazed sides.
  for (const x of [-9.4, 13.4]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 8.2, depth), glass);
    wall.position.set(x, 4.1, midZ);
    group.add(wall);
  }

  // The platform the train stands at, and the one across the tracks.
  const length = depth - 30;
  // The island platform serves the third road from its far side, so its edge
  // stands clear of the rails rather than across them.
  for (const x of [-3.45, 11.7]) {
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, PLATFORM_TOP, length),
      stone
    );
    platform.position.set(x, PLATFORM_TOP / 2, midZ);
    group.add(platform);
    platform.receiveShadow = true;

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.04, length - 1),
      shared.stripeMat
    );
    stripe.position.set(x + (x < 0 ? 1.5 : -1.5), PLATFORM_TOP + 0.01, midZ);
    group.add(stripe);
  }

  // Buffer stops at the far end.
  for (const x of TRACK_X) {
    const stop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1.2), steel);
    stop.position.set(x, 0.85, backZ - 5);
    group.add(stop);
  }

  // The name, hung across the tracks where the driver reads it on departure.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 2.6),
    new THREE.MeshBasicMaterial({
      map: signTexture(['UTRECHT', 'CENTRAAL'], { background: '#1f3f7a' }),
      side: THREE.DoubleSide
    })
  );
  board.position.set(2.0, 5.4, -40);
  group.add(board);

  return group;
}

// ---------------------------------------------------------------------------
// lineside dressing: the country the line runs through
// ---------------------------------------------------------------------------

function buildLineside(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  // Hedgerows either side of the formation, in broken runs of their own.
  const hedgeCount = 130;
  const hedges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.7, 2.1, 11),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    hedgeCount
  );
  const hedgeColour = new THREE.Color();
  for (let i = 0; i < hedgeCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    // The hedgerows stand clear of the bus road, which runs twenty metres
    // out on the station side: a hedge in the carriageway is a hedge the bus
    // cannot get past.
    const lateral = side < 0
      ? -(24 + Math.random() * 3)
      : 21 + Math.random() * 3;
    const point = routePoint(Math.random() * ROUTE_LENGTH, lateral);
    dummy.position.set(point.x, 1.0, point.z);
    dummy.rotation.set(0, -point.theta + (Math.random() - 0.5) * 0.5, 0);
    dummy.scale.set(1, 0.8 + Math.random() * 0.5, 1 + Math.random() * 1.8);
    dummy.updateMatrix();
    hedges.setMatrixAt(i, dummy.matrix);
    hedgeColour.setHSL(0.28, 0.4, 0.17 + Math.random() * 0.1);
    hedges.setColorAt(i, hedgeColour);
  }
  hedges.instanceMatrix.needsUpdate = true;
  if (hedges.instanceColor) hedges.instanceColor.needsUpdate = true;
  group.add(hedges);

  // Post-and-wire fencing down both edges of the formation.
  const fenceStep = 7;
  const perSide = Math.floor(ROUTE_LENGTH / fenceStep);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 1.1, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 1 }),
    perSide * 2
  );
  const wires = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.03, 0.03, fenceStep + 0.2),
    new THREE.MeshStandardMaterial({ color: 0x3f3a34, roughness: 0.9 }),
    perSide * 4
  );

  let postIndex = 0;
  let wireIndex = 0;
  for (const lateral of [-11.5, 14.5]) {
    for (let i = 0; i < perSide; i++) {
      const point = routePoint(i * fenceStep, lateral);

      dummy.rotation.set(0, -point.theta, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(point.x, point.y + 0.55, point.z);
      dummy.updateMatrix();
      posts.setMatrixAt(postIndex++, dummy.matrix);

      for (const height of [0.55, 0.95]) {
        const span = routePoint(i * fenceStep + fenceStep / 2, lateral);
        dummy.position.set(span.x, span.y + height, span.z);
        dummy.rotation.set(0, -span.theta, 0);
        dummy.updateMatrix();
        wires.setMatrixAt(wireIndex++, dummy.matrix);
      }
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  wires.instanceMatrix.needsUpdate = true;
  group.add(posts, wires);

  // Telegraph poles on the far side of the line.
  const poleStep = 45;
  const poleCount = Math.floor(ROUTE_LENGTH / poleStep);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x56483a, roughness: 1 });
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.16, 6.4, 6),
    poleMat,
    poleCount
  );
  const arms = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.09, 0.09),
    poleMat,
    poleCount
  );
  for (let i = 0; i < poleCount; i++) {
    const point = routePoint(i * poleStep, 17.5);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.position.set(point.x, point.y + 3.2, point.z);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(point.x, point.y + 5.9, point.z);
    dummy.updateMatrix();
    arms.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  group.add(poles, arms);

  // A treeline far out across the fields, which is what closes the country
  // off at the horizon instead of leaving it empty.
  const lineCount = 240;
  const distant = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x2c4a33, roughness: 1, flatShading: true }),
    lineCount
  );
  for (let i = 0; i < lineCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const lateral = side * (120 + Math.random() * 170);
    const point = routePoint(Math.random() * ROUTE_LENGTH, lateral);
    const size = 9 + Math.random() * 9;
    dummy.position.set(point.x, size * 0.5, point.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(size, size * (0.9 + Math.random() * 0.6), size);
    dummy.updateMatrix();
    distant.setMatrixAt(i, dummy.matrix);
  }
  distant.instanceMatrix.needsUpdate = true;
  group.add(distant);

  // A few farms and sheds out in the fields, so the country is not empty.
  const farmMat = new THREE.MeshStandardMaterial({ color: 0x8f7b63, roughness: 0.95 });
  const farmRoofMat = new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.9 });
  for (let i = 0; i < 9; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const lateral = side < 0
      ? -(40 + Math.random() * 70)
      : 44 + Math.random() * 70;
    const point = routePoint(
      (i / 9) * ROUTE_LENGTH + Math.random() * 120,
      lateral
    );
    const width = 6 + Math.random() * 6;
    const depth = 8 + Math.random() * 8;
    const height = 3 + Math.random() * 2.5;
    place(group, width, height, depth, point.x, height / 2, point.z, farmMat)
      .castShadow = true;
    place(
      group,
      width + 0.8,
      0.42,
      depth + 0.8,
      point.x,
      height + 0.21,
      point.z,
      farmRoofMat
    ).castShadow = true;
  }

  return group;
}

function buildFootbridge(parent, atZ, enclosed = false) {
  const group = new THREE.Group();
  const point = routePoint(atZ, 3.0);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const steel = new THREE.MeshStandardMaterial({
    color: enclosed ? 0x8b929a : 0x2f4a3a,
    roughness: 0.7,
    metalness: 0.3
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 2.6), steel);
  deck.position.set(0, 6.9, 0);
  group.add(deck);
  deck.castShadow = true;

  for (const side of [-1, 1]) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(20, 1.15, 0.16), steel);
    truss.position.set(0, 7.6, side * 1.28);
    group.add(truss);
  }

  // Den Dolder's bridge is enclosed: glazed down both sides under the roof.
  if (enclosed) {
    const glazing = new THREE.MeshStandardMaterial({
      color: 0x9fb6c4,
      roughness: 0.3,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42
    });
    for (const side of [-1, 1]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 0.05), glazing);
      glass.position.set(0, 7.6, side * 1.24);
      group.add(glass);
    }
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(20.6, 0.22, 3.2),
    new THREE.MeshStandardMaterial({ color: enclosed ? 0x5a6672 : 0x6b7280, roughness: 0.8 })
  );
  roof.position.set(0, 8.5, 0);
  group.add(roof);
  roof.castShadow = true;

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.9, 2.4), steel);
    leg.position.set(side * 9.2, 3.45, 0);
    group.add(leg);
  }

  return group;
}

// ---------------------------------------------------------------------------
// signals
// ---------------------------------------------------------------------------

function buildSignal(parent, at, shared) {
  const group = new THREE.Group();
  const point = routePoint(at, -2.9);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 4.2, 8),
    shared.postMat
  );
  post.position.y = 2.1;
  group.add(post);
  post.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.5, 0.42), shared.signalBody);
  head.position.set(0, 4.6, 0);
  group.add(head);
  head.castShadow = true;

  const redMat = new THREE.MeshStandardMaterial({
    color: 0x3a0a0a,
    emissive: 0xff2d1a,
    emissiveIntensity: 0,
    roughness: 0.4
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x07300f,
    emissive: 0x35ff6a,
    emissiveIntensity: 0,
    roughness: 0.4
  });

  const lampGeo = new THREE.SphereGeometry(0.17, 14, 10);
  const red = new THREE.Mesh(lampGeo, redMat);
  red.position.set(0, 4.98, 0.22);
  group.add(red);

  const green = new THREE.Mesh(lampGeo, greenMat);
  green.position.set(0, 4.28, 0.22);
  group.add(green);

  // Hoods over the lamps, which is what makes a signal read as British.
  const hoodGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 10, 1, true);
  for (const y of [4.98, 4.28]) {
    const hood = new THREE.Mesh(hoodGeo, shared.signalBody);
    hood.rotation.x = Math.PI / 2;
    hood.position.set(0, y, 0.3);
    group.add(hood);
  }

  return { at, redMat, greenMat, red: true };
}

/// A distant board: the same post and hoods as a signal, but with an amber
/// caution lamp over a green clear one, set back along the line from the
/// signal it repeats.
function buildDistant(parent, signalAt, shared) {
  const at = signalAt - DISTANT_OFFSET;
  const group = new THREE.Group();
  const point = routePoint(at, -3.15);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 3.9, 8),
    shared.postMat
  );
  post.position.y = 1.95;
  group.add(post);
  post.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.42, 0.4), shared.signalBody);
  head.position.set(0, 4.3, 0);
  group.add(head);
  head.castShadow = true;

  const cautionMat = new THREE.MeshStandardMaterial({
    color: 0x2e2306,
    emissive: 0xffb020,
    emissiveIntensity: 0,
    roughness: 0.4
  });
  const clearMat = new THREE.MeshStandardMaterial({
    color: 0x07300f,
    emissive: 0x35ff6a,
    emissiveIntensity: 0,
    roughness: 0.4
  });

  const lampGeo = new THREE.SphereGeometry(0.15, 14, 10);
  const caution = new THREE.Mesh(lampGeo, cautionMat);
  caution.position.set(0, 4.63, 0.21);
  group.add(caution);

  const clear = new THREE.Mesh(lampGeo, clearMat);
  clear.position.set(0, 3.97, 0.21);
  group.add(clear);

  const hoodGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.19, 10, 1, true);
  for (const y of [4.63, 3.97]) {
    const hood = new THREE.Mesh(hoodGeo, shared.signalBody);
    hood.rotation.x = Math.PI / 2;
    hood.position.set(0, y, 0.28);
    group.add(hood);
  }

  return { at, signalAt, cautionMat, clearMat, caution: true };
}

// ---------------------------------------------------------------------------
// speed restrictions
// ---------------------------------------------------------------------------

function buildSpeedRestriction(parent, restriction, shared) {
  const boardX = -3.55;
  const boardGeo = new THREE.PlaneGeometry(1.32, 1.32);
  const boardMat = new THREE.MeshBasicMaterial({
    map: speedBoardTexture(restriction.limit),
    side: THREE.DoubleSide
  });
  const postGeo = new THREE.CylinderGeometry(0.095, 0.115, 2.3, 8);

  // The board where the restriction begins, then a repeater a little way into
  // the section, so the limit is still legible once the first is behind you.
  for (const [at, scale] of [[restriction.from - 12, 1], [restriction.from + 55, 0.72]]) {
    const group = new THREE.Group();
    const point = routePoint(at, boardX);
    group.position.set(point.x, point.y, point.z);
    group.rotation.y = -point.theta;
    parent.add(group);

    const post = new THREE.Mesh(postGeo, shared.postMat);
    post.position.y = 1.15;
    group.add(post);
    post.castShadow = true;

    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = 2.5;
    board.scale.setScalar(scale);
    group.add(board);
  }

  // The section itself, marked by a yellow edge along the cess in short
  // lengths, so it follows the curve the section is on.
  const section = restriction.to - restriction.from;
  const stripStep = 6;
  const stripCount = Math.max(1, Math.ceil(section / stripStep));
  const strip = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 0.04, stripStep + 0.3),
    new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.7 }),
    stripCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stripCount; i++) {
    const point = routePoint(
      restriction.from + i * stripStep + stripStep / 2,
      -2.1
    );
    dummy.position.set(point.x, point.y + 0.02, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    strip.setMatrixAt(i, dummy.matrix);
  }
  strip.instanceMatrix.needsUpdate = true;
  parent.add(strip);

  return {
    from: restriction.from,
    to: restriction.to,
    limit: restriction.limit
  };
}

// ---------------------------------------------------------------------------
// permanent way: the earthwork, ballast, sleepers and rails
// ---------------------------------------------------------------------------

function buildPermanentWay(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const ballastMaterial = new THREE.MeshStandardMaterial({
    map: ballastTexture(),
    roughness: 1
  });

  // The earthwork the line is carried on, which is what makes the climb read
  // as an embankment rather than a track floating in the air.
  const step = 6;
  const count = Math.ceil((ROUTE_LENGTH + 60) / step);
  const earth = new THREE.InstancedMesh(
    new THREE.BoxGeometry(26, 1, step + 0.6),
    new THREE.MeshStandardMaterial({ color: 0x5f7f42, roughness: 1 }),
    count
  );
  // The bed is centred on the three roads together, not on the first of
  // them, so every road stands on ballast rather than out on the verge.
  const ROADS_MIDDLE = (TRACK_X[0] + TRACK_X[TRACK_X.length - 1]) / 2;
  const ballastTop = new THREE.InstancedMesh(
    new THREE.BoxGeometry(13.4, 0.5, step + 0.5),
    ballastMaterial,
    count
  );
  const ballastShoulder = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.6, 0.5, step + 0.5),
    ballastMaterial,
    count * 2
  );
  const rails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.075, 0.17, step + 0.3),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.32, metalness: 0.8 }),
    count * TRACK_X.length * 2
  );

  let railIndex = 0;
  let shoulderIndex = 0;
  for (let i = 0; i < count; i++) {
    const distance = i * step + step / 2;
    const point = routePoint(distance);
    const yaw = -point.theta;

    // Over its river the line is carried on the girder bridge, so the
    // embankment is broken there and the water runs under it.
    const overWater =
      LANDMARKS.bridge &&
      distance > LANDMARKS.bridge.from - 4 &&
      distance < LANDMARKS.bridge.to + 4;

    // The embankment fills from the ground up to just under the ballast.
    const top = point.y - 0.5;
    const bottom = -0.06;
    const height = Math.max(0.12, top - bottom);
    const bed = routePoint(distance, ROADS_MIDDLE);
    dummy.position.set(bed.x, overWater ? -60 : bottom + height / 2, bed.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, height, 1);
    dummy.updateMatrix();
    earth.setMatrixAt(i, dummy.matrix);

    // The ballast: a level bed under the three roads, and a shoulder falling
    // away on either side of it.
    dummy.position.set(bed.x, point.y - 0.28, bed.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ballastTop.setMatrixAt(i, dummy.matrix);

    for (const side of [-1, 1]) {
      const edge = routePoint(distance, ROADS_MIDDLE + side * 9.0);
      dummy.position.set(edge.x, overWater ? -60 : point.y - 0.42, edge.z);
      dummy.rotation.set(0, yaw, -side * 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballastShoulder.setMatrixAt(shoulderIndex++, dummy.matrix);
    }

    for (const trackX of TRACK_X) {
      for (const side of [-1, 1]) {
        const spot = routePoint(distance, trackX + side * GAUGE_HALF);
        dummy.position.set(spot.x, spot.y + 0.225, spot.z);
        dummy.rotation.set(0, -spot.theta, 0);
        dummy.updateMatrix();
        rails.setMatrixAt(railIndex++, dummy.matrix);
      }
    }
  }

  // Sleepers, laid every eight-tenths of a metre under the three roads.
  const sleeperStep = 0.8;
  const sleeperCount = Math.floor(ROUTE_LENGTH / sleeperStep);
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.55, 0.15, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x594c40, roughness: 1 }),
    sleeperCount * TRACK_X.length
  );

  let sleeperIndex = 0;
  for (let i = 0; i < sleeperCount; i++) {
    const point = routeAt(i * sleeperStep);
    const cos = Math.cos(point.theta);
    const sin = Math.sin(point.theta);

    for (const trackX of TRACK_X) {
      dummy.position.set(
        point.x + cos * trackX,
        point.y + 0.075,
        point.z + sin * trackX
      );
      dummy.rotation.set(0, -point.theta, 0);
      dummy.updateMatrix();
      sleepers.setMatrixAt(sleeperIndex++, dummy.matrix);
    }
  }

  earth.instanceMatrix.needsUpdate = true;
  ballastTop.instanceMatrix.needsUpdate = true;
  ballastShoulder.instanceMatrix.needsUpdate = true;
  rails.instanceMatrix.needsUpdate = true;
  sleepers.instanceMatrix.needsUpdate = true;
  group.add(earth, ballastTop, ballastShoulder, rails, sleepers);

  buildPointwork(group);
}

// ---------------------------------------------------------------------------
// check rails and pointwork
// ---------------------------------------------------------------------------

/// Where the line has check rails in the four-foot, and where a road trails
/// in from the middle of the formation.
const CHECK_RAILS = [[700, 780], [1500, 1580], [2300, 2380]];
const POINTWORK = { from: 980, to: 1040, lateral: 4.2 };

function buildPointwork(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.32,
    metalness: 0.8
  });

  // Check rails: a pair laid inside the running rails, which is what stops a
  // derailed wheel from making for the wrong road.
  const checkCount = CHECK_RAILS.reduce(
    (total, [from, to]) => total + Math.ceil((to - from) / 2.2) * 2,
    0
  );
  const checks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.12, 2.2),
    railMaterial,
    checkCount
  );

  let checkIndex = 0;
  for (const [from, to] of CHECK_RAILS) {
    for (let at = from; at < to; at += 2.2) {
      for (const side of [-1, 1]) {
        const spot = routePoint(at, side * 0.34);
        dummy.position.set(spot.x, spot.y + 0.2, spot.z);
        dummy.rotation.set(0, -spot.theta, 0);
        dummy.updateMatrix();
        checks.setMatrixAt(checkIndex++, dummy.matrix);
      }
    }
  }
  checks.instanceMatrix.needsUpdate = true;
  group.add(checks);

  // The pointwork: a road swinging across from the middle of the formation
  // onto the running line, laid in short lengths so it follows the curve it
  // swings through.
  const steps = 22;
  const points = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.075, 0.17, 3.2),
    railMaterial,
    steps * 2
  );

  let pointIndex = 0;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const ease = t * t * (3 - 2 * t);
    const distance = POINTWORK.from + (POINTWORK.to - POINTWORK.from) * t;
    const lateral = POINTWORK.lateral * (1 - ease);
    const slope =
      (-POINTWORK.lateral * 6 * t * (1 - t)) / (POINTWORK.to - POINTWORK.from);

    for (const side of [-1, 1]) {
      const spot = routePoint(distance, lateral + side * GAUGE_HALF);
      dummy.position.set(spot.x, spot.y + 0.225, spot.z);
      dummy.rotation.set(0, -spot.theta + Math.atan(slope), 0);
      dummy.updateMatrix();
      points.setMatrixAt(pointIndex++, dummy.matrix);
    }
  }
  points.instanceMatrix.needsUpdate = true;
  group.add(points);
}

// ---------------------------------------------------------------------------
// overhead line equipment: masts, beams and the wires
// ---------------------------------------------------------------------------

function buildCatenary(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa6b4,
    roughness: 0.55,
    metalness: 0.5
  });
  const wireMaterial = new THREE.MeshStandardMaterial({
    color: 0x4a525c,
    roughness: 0.5,
    metalness: 0.6
  });

  const spanStep = 48;
  const spanCount = Math.floor(ROUTE_LENGTH / spanStep) + 1;
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 6.6, 0.34),
    steel,
    spanCount * 2
  );
  const beams = new THREE.InstancedMesh(
    new THREE.BoxGeometry(17.8, 0.3, 0.3),
    steel,
    spanCount
  );
  const drops = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.05, 1.3, 0.05),
    steel,
    spanCount * TRACK_X.length
  );

  let postIndex = 0;
  let dropIndex = 0;
  for (let i = 0; i < spanCount; i++) {
    const distance = i * spanStep;
    const point = routeAt(distance);
    const yaw = -point.theta;
    const cos = Math.cos(point.theta);
    const sin = Math.sin(point.theta);

    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);

    for (const lateral of [-5.6, 12.2]) {
      dummy.position.set(
        point.x + cos * lateral,
        point.y + 3.3,
        point.z + sin * lateral
      );
      dummy.updateMatrix();
      posts.setMatrixAt(postIndex++, dummy.matrix);
    }

    const middle = routePoint(distance, 3.3);
    dummy.position.set(middle.x, point.y + 6.45, middle.z);
    dummy.updateMatrix();
    beams.setMatrixAt(i, dummy.matrix);

    for (const trackX of TRACK_X) {
      const spot = routePoint(distance, trackX);
      dummy.position.set(spot.x, point.y + 5.75, spot.z);
      dummy.updateMatrix();
      drops.setMatrixAt(dropIndex++, dummy.matrix);
    }
  }

  // The wires, run in twelve-metre lengths so they follow the curve and the
  // climb instead of rising off the rails.
  const wireStep = 12;
  const wireCount = Math.ceil(ROUTE_LENGTH / wireStep);
  const wires = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.035, 0.035, wireStep + 0.2),
    wireMaterial,
    wireCount * TRACK_X.length * 2
  );

  let wireIndex = 0;
  for (let i = 0; i < wireCount; i++) {
    const distance = i * wireStep + wireStep / 2;
    for (const trackX of TRACK_X) {
      for (const height of [5.05, 6.05]) {
        const spot = routePoint(distance, trackX);
        dummy.position.set(spot.x, spot.y + height, spot.z);
        dummy.rotation.set(0, -spot.theta, 0);
        dummy.updateMatrix();
        wires.setMatrixAt(wireIndex++, dummy.matrix);
      }
    }
  }

  posts.instanceMatrix.needsUpdate = true;
  beams.instanceMatrix.needsUpdate = true;
  drops.instanceMatrix.needsUpdate = true;
  wires.instanceMatrix.needsUpdate = true;
  group.add(posts, beams, drops, wires);
}

// ---------------------------------------------------------------------------
// landmarks: the tunnel, the viaduct and the level crossing
// ---------------------------------------------------------------------------

/// Where each landmark stands, in route metres.
export let LANDMARKS = {
  tunnel: { from: 1860, to: 2010 },
  viaduct: { from: 2290, to: 2410 },
  crossing: { at: 250 }
};

// ---------------------------------------------------------------------------
// the second line: Utrecht – Schiphol
// ---------------------------------------------------------------------------

// The Soest line as it stands: its own stations, its own working and its own
// landmarks, kept so the railway can go back to it.
const SOEST_LINE = {
  stations: STATIONS,
  departures: DEPARTURES,
  signals: SIGNAL_AT,
  restrictions: SPEED_RESTRICTIONS,
  landmarks: LANDMARKS
};

/// The coast line out of Utrecht: four platforms of its own on its own
/// alignment, its own booked times, its own units and its own landmarks, laid
/// out through the polder and up onto the dunes to the sea.
const ZANDVOORT_LINE = {
  stations: [
    {
      name: 'Utrecht Centraal',
      platform: 2,
      at: 520,
      due: 60,
      waiting: 18,
      colour: '#2a3444',
      style: 'grand',
      length: 165,
      palette: { paving: 0xa9a59c, stripe: 0xf2f4f5, structure: 0xd3cab8, roof: 0x2f3a49, trim: 0x1f3f7a }
    },
    {
      name: 'Amsterdam Centraal',
      platform: 4,
      at: 1200,
      due: 168,
      waiting: 20,
      colour: '#3a2f2a',
      style: 'cafe',
      length: 190,
      palette: { paving: 0xa8a49c, stripe: 0xf2f4f5, structure: 0x8a5a46, roof: 0x394048, trim: 0xd9c9a3 }
    },
    {
      name: 'Haarlem',
      platform: 3,
      at: 1900,
      due: 250,
      waiting: 11,
      colour: '#2b3a4a',
      style: 'island',
      length: 170,
      palette: { paving: 0x8e4a3a, stripe: 0xf2f4f5, structure: 0x8b5a44, roof: 0x3f3a36, trim: 0x1f3f7a }
    },
    {
      name: 'Zandvoort aan Zee',
      platform: 1,
      at: 2620,
      due: 320,
      waiting: 9,
      colour: '#1f4535',
      style: 'halt',
      length: 120,
      palette: { paving: 0xa8a59d, stripe: 0xf2f4f5, structure: 0x9aa39c, roof: 0x5b646b, trim: 0x1f3f7a }
    }
  ],
  departures: [
    { start: 9 * 3600, time: 'morning', unit: 'flirt' },
    { start: 17 * 3600 + 20 * 60, time: 'dusk', unit: 'protos', weekend: true },
    { start: 21 * 3600 + 10 * 60, time: 'night', unit: 'sprinter', weekend: true },
    // The goods working to the coast, its own cargo and its own running time.
    {
      start: 6 * 3600 + 55 * 60,
      time: 'morning',
      unit: 'freight',
      cargo: 'Containers for the coast'
    },
    // And the museum day's working over the dunes, beside the normal service.
    {
      start: 12 * 3600 + 45 * 60,
      time: 'morning',
      unit: 'mat64v',
      festival: true,
      event: 'museum',
      number: '7350',
      destination: 'Zandvoort',
      calls: [0, 2, 3]
    }
  ],
  signals: [860, 1620, 2100, 2400, 2760],
  restrictions: [
    { from: 700, to: 840, limit: 40 },
    { from: 1400, to: 1520, limit: 20 },
    { from: 2100, to: 2200, limit: 40 }
  ],
  landmarks: {
    // The bore through the dunes, the viaduct over the polder road, and the
    // crossing out of Utrecht.
    tunnel: { from: 2300, to: 2420 },
    viaduct: { from: 1490, to: 1610 },
    crossing: { at: 300 }
  }
};

/// The Utrecht – Schiphol line, laid on its own alignment: six stations of its
/// own, worked from Utrecht like the Soest line, with its own working times and
/// its own signals, boards and landmarks.
const VELUWE_LINE = {
  stations: [
    {
      name: 'Utrecht Centraal',
      platform: 2,
      at: 280,
      due: 60,
      waiting: 12,
      colour: '#2a3444',
      style: 'cafe',
      length: 165,
      palette: { paving: 0xa9a59c, stripe: 0xf2f4f5, structure: 0xd3cab8, roof: 0x2f3a49, trim: 0x1f3f7a }
    },
    {
      name: 'Maarssen',
      platform: 1,
      at: 740,
      due: 112,
      waiting: 7,
      colour: '#3a2f2a',
      style: 'brickhalt',
      length: 112,
      palette: { paving: 0xa39b8c, stripe: 0xf2f4f5, structure: 0x7b4638, roof: 0x3b4046, trim: 0xd8c9a8 }
    },
    {
      name: 'Breukelen',
      platform: 2,
      at: 1240,
      due: 158,
      waiting: 12,
      colour: '#2b3a4a',
      style: 'island',
      length: 168,
      palette: { paving: 0x8e4a3a, stripe: 0xf2f4f5, structure: 0x8b5a44, roof: 0x3f3a36, trim: 0x1f3f7a }
    },
    {
      name: 'Amsterdam Bijlmer ArenA',
      platform: 1,
      at: 1580,
      due: 196,
      waiting: 8,
      colour: '#4a3a2a',
      style: 'brickhalt',
      length: 118,
      palette: { paving: 0x9d9b94, stripe: 0xf2f4f5, structure: 0xb9b4a8, roof: 0x6d7175, trim: 0x1f3f7a }
    },
    {
      name: 'Amsterdam Zuid',
      platform: 1,
      at: 2020,
      due: 250,
      waiting: 6,
      colour: '#2f4a3a',
      style: 'halt',
      length: 125,
      palette: { paving: 0xa8a59d, stripe: 0xf2f4f5, structure: 0x8f979c, roof: 0x5b646b, trim: 0x1f3f7a }
    },
    {
      name: 'Schiphol Airport',
      platform: 4,
      at: 2480,
      due: 300,
      waiting: 16,
      colour: '#3a2f4a',
      // It is the station under the terminal, not a platform in the open.
      style: 'terminal',
      length: 195,
      palette: { paving: 0xa8a49c, stripe: 0xf2f4f5, structure: 0x8a5a46, roof: 0x394048, trim: 0xd9c9a3 }
    }
  ],
  departures: [
    { start: 9 * 3600, time: 'morning', unit: 'protos' },
    { start: 17 * 3600 + 30 * 60, time: 'dusk', unit: 'protos' },
    { start: 21 * 3600 + 20 * 60, time: 'night', unit: 'protos' },
    { start: 7 * 3600 + 10 * 60, time: 'morning', unit: 'freight', cargo: 'Coal for Utrecht yard' },
    // The festival working: the old diesel on a pattern of its own, booked
    // beside the normal service.
    {
      start: 12 * 3600 + 30 * 60,
      time: 'morning',
      unit: 'planu',
      festival: true,
      event: 'festival',
      number: '7225',
      destination: 'Schiphol',
      calls: [0, 2, 5]
    }
  ],
  signals: [430, 900, 1400, 1750, 2250],
  restrictions: [
    { from: 380, to: 500, limit: 20 },
    { from: 980, to: 1100, limit: 40 },
    { from: 1680, to: 1820, limit: 20 },
    { from: 2240, to: 2380, limit: 40 }
  ],
  landmarks: {
    tunnel: { from: 970, to: 1120 },
    viaduct: { from: 560, to: 680 },
    // The river the new line crosses on its girder bridge, on the level.
    bridge: { from: 420, to: 530 },
    crossing: { at: 2740 }
  }
};

const LINES = {
  soest: SOEST_LINE,
  veluwe: VELUWE_LINE,
  zandvoort: ZANDVOORT_LINE
};

// ---------------------------------------------------------------------------
// the goods yards: the cargo stations a freight working calls at
// ---------------------------------------------------------------------------

/// The yards each line has to work at, laid as stops of their own: a dock to
/// pull alongside, a crane over the wagon and a stack of containers.
export const CARGO = {
  soest: [
    {
      name: 'Soest yard',
      platform: 1,
      at: 1460,
      due: 200,
      waiting: 0,
      colour: '#1f4535',
      style: 'brickhalt',
      length: 120,
      cargo: 'containers',
      palette: { paving: 0x8a8578, stripe: 0xf2f4f5, structure: 0x8c4a38, roof: 0x3f454e, trim: 0x2f5d4a }
    },
    {
      name: 'Baarn yard',
      platform: 1,
      at: 2780,
      due: 300,
      waiting: 0,
      colour: '#2a3444',
      style: 'halt',
      length: 120,
      cargo: 'containers',
      palette: { paving: 0x9a958a, stripe: 0xf2f4f5, structure: 0x7d5a42, roof: 0x4a525c, trim: 0x1f3f7a }
    }
  ],
  zandvoort: [
    {
      name: 'Haarlem yard',
      platform: 1,
      at: 1500,
      due: 190,
      waiting: 0,
      colour: '#1f4535',
      style: 'brickhalt',
      length: 120,
      cargo: 'containers',
      palette: { paving: 0x8a8578, stripe: 0xf2f4f5, structure: 0x8c4a38, roof: 0x3f454e, trim: 0x2f5d4a }
    },
    {
      name: 'Zandvoort yard',
      platform: 1,
      at: 2760,
      due: 320,
      waiting: 0,
      colour: '#2a3444',
      style: 'halt',
      length: 120,
      cargo: 'containers',
      palette: { paving: 0x9a958a, stripe: 0xf2f4f5, structure: 0x7d5a42, roof: 0x4a525c, trim: 0x1f3f7a }
    }
  ],
  veluwe: [
    {
      name: 'Utrecht yard',
      platform: 1,
      at: 400,
      due: 80,
      waiting: 0,
      colour: '#2a3444',
      style: 'halt',
      length: 120,
      cargo: 'coal',
      palette: { paving: 0x9a958a, stripe: 0xf2f4f5, structure: 0x7d5a42, roof: 0x4a525c, trim: 0x1f3f7a }
    },
    {
      name: 'Breukelen yard',
      platform: 1,
      at: 1300,
      due: 220,
      waiting: 0,
      colour: '#3a2f2a',
      style: 'brickhalt',
      length: 120,
      cargo: 'coal',
      palette: { paving: 0x8a8578, stripe: 0xf2f4f5, structure: 0x6a4a34, roof: 0x3b4046, trim: 0x1f3f7a }
    }
  ]
};

let working = 'passengers';

/// Which working the railway is being driven as: a service calling at the
/// platforms, or a freight calling at the goods yards.
export function workingKind() {
  return working;
}

/// Picks the working: a freight calls at the yards instead of the platforms.
export function setWorking(kind) {
  const freight = kind === 'freight';
  working = freight ? 'freight' : 'passengers';
  STATIONS = freight ? lineCargo() : lineWorld().stations;
}


/// Picks the stations a working calls at. A historical working books its own
/// stopping pattern, so the run is worked at those platforms alone, while the
/// world itself is laid out along the whole line.
export function setCalls(indexes) {
  const full = working === 'freight' ? lineCargo() : lineWorld().stations;

  if (!indexes || !indexes.length) {
    STATIONS = full;
    return;
  }

  // Only the calls the pattern books, in the order the line runs.
  STATIONS = indexes
    .map((index) => full[index])
    .filter(Boolean)
    .sort((a, b) => a.at - b.at);
}


/// Scales the crowd waiting on the line. The hour, the weekend and the day's
/// festival each turn out more people or fewer, and the figures on the next
/// stop card are the ones on the platform, so both say the same number.
export function setCrowdScale(scale) {
  const factor = Math.max(0, scale);
  // The line keeps its own waiting figures, so the crowd is always scaled
  // from those: a density turned up and down again does not compound.
  const base = lineStations();
  STATIONS = STATIONS.map((station) => {
    const own = base.find((entry) => entry.at === station.at) || station;
    return {
      ...station,
      waiting: Math.max(0, Math.round((own.waiting || 0) * factor))
    };
  });
}


/// Picks the line the railway is laid along: its alignment, its stations,
/// its working and its landmarks all become the ones the world is built to.
export function setWorldLine(id) {
  const line = LINES[id] || SOEST_LINE;
  STATIONS = line.stations;
  DEPARTURES = line.departures;
  SIGNAL_AT = line.signals;
  SPEED_RESTRICTIONS = line.restrictions;
  LANDMARKS = line.landmarks;
  setRouteLine(LINES[id] ? id : 'soest');
}


function buildTunnel(parent, from, to) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const lining = new THREE.MeshStandardMaterial({
    color: 0x17181a,
    roughness: 1,
    side: THREE.DoubleSide
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0x5a554c, roughness: 0.95 });

  // The bore: a wall either side and a roof over them, in short lengths so
  // it follows the curve and the climb of the line.
  const step = 6;
  const count = Math.ceil((to - from) / step);
  const walls = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 6.2, step + 0.5),
    lining,
    count * 2
  );
  const roof = new THREE.InstancedMesh(
    new THREE.BoxGeometry(13.6, 0.7, step + 0.5),
    lining,
    count
  );

  let wallIndex = 0;
  for (let i = 0; i < count; i++) {
    const distance = from + i * step + step / 2;
    const point = routeAt(distance);
    const yaw = -point.theta;

    for (const side of [-1, 1]) {
      const spot = routePoint(distance, side * 6.7);
      dummy.position.set(spot.x, point.y + 2.9, spot.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      walls.setMatrixAt(wallIndex++, dummy.matrix);
    }

    dummy.position.set(point.x, point.y + 6.0, point.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    roof.setMatrixAt(i, dummy.matrix);
  }

  walls.instanceMatrix.needsUpdate = true;
  roof.instanceMatrix.needsUpdate = true;
  group.add(walls, roof);

  // The cable troughing down the cess inside the bore.
  const trough = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.5, 0.5, step + 0.6),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 1 }),
    count
  );
  for (let i = 0; i < count; i++) {
    const distance = from + i * step + step / 2;
    const spot = routePoint(distance, -5.4);
    dummy.position.set(spot.x, spot.y + 0.45, spot.z);
    dummy.rotation.set(0, -spot.theta, 0);
    dummy.updateMatrix();
    trough.setMatrixAt(i, dummy.matrix);
  }
  trough.instanceMatrix.needsUpdate = true;
  group.add(trough);

  // The portals, each with a lit lamp over the opening.
  const lampMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff0c0,
    emissive: 0xffe9a8,
    emissiveIntensity: 1.6,
    roughness: 0.4
  });

  for (const [at, facing] of [[from, 1], [to, -1]]) {
    const portal = new THREE.Group();
    const point = routePoint(at);
    portal.position.set(point.x, point.y, point.z);
    portal.rotation.y = -point.theta + (facing > 0 ? 0 : Math.PI);
    group.add(portal);

    for (const side of [-1, 1]) {
      place(portal, 3.4, 8.4, 2.2, side * 8.2, 4.2, 0, stone).castShadow = true;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), lampMaterial);
      lamp.position.set(side * 3.0, 5.6, 1.2);
      portal.add(lamp);
    }
    place(portal, 13.6, 2.4, 2.2, 0, 7.6, 0, stone).castShadow = true;
    place(portal, 22, 1.0, 3.0, 0, 8.9, 0.4, stone);
  }
}

function buildViaduct(parent, from, to) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const stone = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 });
  const coping = new THREE.MeshStandardMaterial({ color: 0xb3ac9c, roughness: 0.9 });

  const step = 6;
  const count = Math.ceil((to - from) / step);
  const deck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(20, 0.8, step + 0.4),
    stone,
    count
  );
  const parapet = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 1.4, step + 0.4),
    coping,
    count * 2
  );

  let parapetIndex = 0;
  for (let i = 0; i < count; i++) {
    const distance = from + i * step + step / 2;
    const point = routeAt(distance);
    const yaw = -point.theta;

    // The deck carries the ballast, so it sits under it rather than round it.
    dummy.position.set(point.x, point.y - 0.95, point.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    deck.setMatrixAt(i, dummy.matrix);

    for (const side of [-1, 1]) {
      const spot = routePoint(distance, side * 10.0);
      dummy.position.set(spot.x, point.y + 0.1, spot.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      parapet.setMatrixAt(parapetIndex++, dummy.matrix);
    }
  }
  deck.instanceMatrix.needsUpdate = true;
  parapet.instanceMatrix.needsUpdate = true;
  group.add(deck, parapet);

  // The piers, from the meadow up to the deck, with a band of stone over
  // each opening.
  const pierCount = 6;
  for (let i = 0; i <= pierCount; i++) {
    const distance = from + ((to - from) * i) / pierCount;
    const point = routePoint(distance);
    const height = Math.max(1.5, point.y - 1.35);

    const pier = place(group, 3.6, height, 2.6, point.x, height / 2, point.z, stone);
    pier.rotation.y = -point.theta;
    pier.castShadow = true;

    const band = place(group, 20.4, 0.7, 2.8, point.x, point.y - 1.05, point.z, coping);
    band.rotation.y = -point.theta;
  }
}

/// The girder bridge the new line crosses its river on: a steel deck on plate
/// girders with a parapet either side, held on piers over the water. The river
/// runs wide across the polder under it, with the boats and the reeds on it and
/// the cars working the far bank road with their headlights on.
function buildGirderBridge(parent, from, to) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  const steel = new THREE.MeshStandardMaterial({
    color: 0x5b6470,
    roughness: 0.55,
    metalness: 0.6
  });
  const ironwork = new THREE.MeshStandardMaterial({
    color: 0x39424c,
    roughness: 0.7,
    metalness: 0.45
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 });
  const railing = new THREE.MeshStandardMaterial({
    color: 0x2f4a3a,
    roughness: 0.6,
    metalness: 0.3
  });

  const step = 4;
  const count = Math.ceil((to - from) / step);

  // The deck under the ballast, and the girders with their parapets either
  // side of the formation.
  const deck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(9.8, 0.5, step + 0.3),
    ironwork,
    count
  );
  const girders = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.5, 1.8, step + 0.3),
    steel,
    count * 2
  );
  const parapets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.9, step + 0.3),
    railing,
    count * 2
  );

  let girderIndex = 0;
  let parapetIndex = 0;
  for (let i = 0; i < count; i++) {
    const distance = from + i * step + step / 2;
    const point = routeAt(distance);

    dummy.position.set(point.x, point.y - 0.62, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    deck.setMatrixAt(i, dummy.matrix);

    for (const side of [-1, 1]) {
      const flange = routePoint(distance, side * 4.9);
      dummy.position.set(flange.x, point.y - 0.1, flange.z);
      dummy.rotation.set(0, -point.theta, 0);
      dummy.updateMatrix();
      girders.setMatrixAt(girderIndex++, dummy.matrix);

      dummy.position.set(flange.x, point.y + 1.25, flange.z);
      dummy.updateMatrix();
      parapets.setMatrixAt(parapetIndex++, dummy.matrix);
    }
  }
  for (const mesh of [deck, girders, parapets]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // The abutments at each end, and the two piers standing in the water.
  for (const distance of [from - 1.8, to + 1.8]) {
    const point = routeAt(distance);
    const height = Math.max(1.2, point.y + 0.4);
    const block = place(group, 11.2, height, 3.6, point.x, height / 2 - 0.4, point.z, stone);
    block.rotation.y = -point.theta;
    block.castShadow = true;
  }
  for (const fraction of [1 / 3, 2 / 3]) {
    const point = routeAt(from + (to - from) * fraction);
    const height = Math.max(1.2, point.y + 0.4);
    const pier = place(group, 1.6, height, 4.6, point.x, height / 2 - 0.4, point.z, stone);
    pier.rotation.y = -point.theta;
    pier.castShadow = true;
  }

  // The river running wide across the polder under the bridge.
  const middle = (from + to) / 2;
  const mid = routeAt(middle);
  const river = new THREE.Group();
  river.position.set(mid.x, 0, mid.z);
  river.rotation.y = -mid.theta;
  group.add(river);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 52),
    new THREE.MeshStandardMaterial({
      color: 0x4b7e93,
      roughness: 0.28,
      metalness: 0.35
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.03;
  river.add(water);

  // The boats lying on the water either side of the bridge.
  const hull = new THREE.MeshStandardMaterial({ color: 0xdfe4e8, roughness: 0.6 });
  const topside = new THREE.MeshStandardMaterial({
    color: 0x27384a,
    roughness: 0.5,
    metalness: 0.2
  });
  for (const [across, along, yaw] of [
    [-64, 9, 0.2],
    [-28, -11, -0.15],
    [74, 6, 0.1]
  ]) {
    const boat = new THREE.Group();
    boat.position.set(across, 0, along);
    boat.rotation.y = yaw;
    river.add(boat);
    place(boat, 4.2, 1.1, 10, 0, 0.55, 0, hull).castShadow = true;
    place(boat, 3.2, 1.5, 4.2, 0, 1.85, -1.2, topside).castShadow = true;
  }

  // The reeds along both banks, in the shallows.
  const reeds = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 1.6, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x6d7a3f, roughness: 1 }),
    240
  );
  let reedIndex = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 120; i++) {
      dummy.position.set(
        (Math.random() - 0.5) * 340,
        0.7,
        side * (26.6 + Math.random() * 4)
      );
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.2,
        Math.random() * Math.PI,
        (Math.random() - 0.5) * 0.2
      );
      dummy.scale.set(1, 0.8 + Math.random() * 0.7, 1);
      dummy.updateMatrix();
      reeds.setMatrixAt(reedIndex++, dummy.matrix);
    }
  }
  reeds.instanceMatrix.needsUpdate = true;
  river.add(reeds);

  // The road along the far bank, passing under the deck, and the cars
  // working along it into the bridge with their headlights on.
  const road = new THREE.Group();
  road.position.set(mid.x, 0, mid.z);
  road.rotation.y = -mid.theta;
  group.add(road);

  const tarmac = new THREE.MeshStandardMaterial({ color: 0x3b3b3d, roughness: 0.95 });
  const marking = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8 });
  place(road, 340, 0.1, 7.4, 0, 0.02, 34, tarmac);
  place(road, 340, 0.08, 0.3, 0, 0.06, 30.4, marking);
  place(road, 340, 0.08, 0.3, 0, 0.06, 37.6, marking);

  const paint = [0xb3402f, 0x2f5f8a, 0xdfe3e6];
  // The cars working the far bank road, their headlamps lit against the dark.
  const cars = [];
  for (let i = 0; i < 3; i++) {
    const model = buildCar({ colour: paint[i], headlamps: true });
    model.group.rotation.y = Math.PI / 2;
    model.group.position.set(-120 + i * 90, 0, 34);
    road.add(model.group);
    cars.push({ model: model.group, across: -120 + i * 90, speed: 7 + i * 1.8 });
  }

  return {
    from,
    to,
    at: middle,
    /// The cars on the far bank road, working along under the bridge.
    update(dt) {
      for (const car of cars) {
        car.across += car.speed * dt;
        if (car.across > 150) car.across = -150;
        car.model.position.set(car.across, 0, 34);
      }
    }
  };
}

function buildCrossing(parent, at) {
  const group = new THREE.Group();
  const point = routePoint(at);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  // The road across the line, and the lane of cars waiting at the barriers.
  const road = place(group, 66, 0.06, 9.4, 0, 0.02, 0, new THREE.MeshStandardMaterial({
    color: 0x3b3b3d,
    roughness: 0.95
  }));
  road.receiveShadow = true;

  place(group, 66, 0.07, 0.3, 0, 0.04, 4.9, new THREE.MeshStandardMaterial({
    color: 0xe8e8e2,
    roughness: 0.8
  }));
  place(group, 66, 0.07, 0.3, 0, 0.04, -4.9, new THREE.MeshStandardMaterial({
    color: 0xe8e8e2,
    roughness: 0.8
  }));

  const post = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.8 });
  const arm = new THREE.MeshStandardMaterial({ color: 0xd23b2a, roughness: 0.7 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0x2a0b0b,
    emissive: 0xff3b2a,
    emissiveIntensity: 1.4,
    roughness: 0.4
  });

  // The barriers, on their pivots, so they can lift once the train is past and
  // drop again for the next one: one on each side of the road at either
  // approach, its arm lying across the lane the traffic waits in, with the red
  // lamps that flash on the posts while the crossing is closed.
  const barriers = [];
  const beacons = [];
  for (const side of [-1, 1]) {
    for (const lane of [-1, 1]) {
      const x = side * 9.8;
      const z = lane * 5.2;
      place(group, 0.28, 3.4, 0.28, x, 1.7, z, post).castShadow = true;

      const pivot = new THREE.Group();
      // The arm is held at the height of a car's bonnet when it is down, so
      // it stops the traffic, and stands up along the post when it lifts.
      pivot.position.set(x, 1.15, z);
      group.add(pivot);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 4.5), arm);
      // The arm reaches out over its own lane, from the post to the edge of
      // the four-foot, and lifts by turning about the pivot.
      bar.position.set(0, 0, -lane * 2.3);
      pivot.add(bar);
      barriers.push({ pivot, lift: lane * 1.45 });

      for (const offset of [-0.3, 0.3]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lamp);
        beacon.position.set(x + offset, 3.5, z);
        group.add(beacon);
        beacons.push(beacon);
      }
    }
  }
  group.userData.barriers = barriers;
  group.userData.lamps = { material: lamp, beacons };
  lamp.emissiveIntensity = 0.15;

  // The cars held at the barriers, drawn up in the lanes of the road across
  // the line: each stands along the road, its length across the rails rather
  // than on them, waiting behind its own barrier with its brake lights on.
  const carColours = [0x8a2c2c, 0x2f4a6b, 0x6b6b6b, 0x2f5d3f];

  // One car, standing along the road at `x` and `z`, the way it faces, held
  // there with its brake lights on.
  const car = (x, z, facing, colour) => {
    const model = buildCar({ colour });
    model.group.position.set(x, 0, z);
    model.group.rotation.y = facing;
    group.add(model.group);
    model.brake.emissiveIntensity = 1.1;
  };

  // The lane away from the platform carries the traffic coming from the right,
  // the one toward it the traffic coming from the left, so a queue of cars
  // waits beside the rails rather than standing on them. The other way of the
  // road is left to the queue the scene itself works and draws away.
  for (let i = 0; i < 4; i++) {
    car(-13 - i * 6, 2.7, -Math.PI / 2, carColours[i % carColours.length]);
  }

  return group;
}

// ---------------------------------------------------------------------------
// snow: what settles when the weather turns
// ---------------------------------------------------------------------------

/// Snow settles over the line: the ballast goes white and the platform beds
/// are left under a layer of it.
function buildSnowCover(parent) {
  const white = new THREE.MeshStandardMaterial({ color: 0xe9eff5, roughness: 0.95 });
  const dummy = new THREE.Object3D();

  const step = 6;
  const count = Math.ceil((ROUTE_LENGTH + 60) / step);
  const top = new THREE.InstancedMesh(
    new THREE.BoxGeometry(11.2, 0.07, step + 0.5),
    white,
    count
  );
  const shoulder = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.6, 0.07, step + 0.5),
    white,
    count * 2
  );

  let shoulderIndex = 0;
  for (let i = 0; i < count; i++) {
    const distance = i * step + step / 2;
    const point = routeAt(distance);

    dummy.position.set(point.x, point.y + 0.03, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    top.setMatrixAt(i, dummy.matrix);

    for (const side of [-1, 1]) {
      const edge = routePoint(distance, side * 7.0);
      dummy.position.set(edge.x, point.y - 0.36, edge.z);
      dummy.rotation.set(0, -point.theta, -side * 0.5);
      dummy.updateMatrix();
      shoulder.setMatrixAt(shoulderIndex++, dummy.matrix);
    }
  }
  top.instanceMatrix.needsUpdate = true;
  shoulder.instanceMatrix.needsUpdate = true;
  parent.add(top, shoulder);

  const width = Math.abs(PLATFORM_OUTER - PLATFORM_INNER);
  // The layer over each platform is kept on its own, so a crew shovelling the
  // snow off a platform can take it away from the platform alone.
  const platforms = [];
  for (const station of STATIONS) {
    const point = routePoint(station.at);
    const group = new THREE.Group();
    group.position.set(point.x, point.y, point.z);
    group.rotation.y = -point.theta;
    parent.add(group);
    platforms.push(group);

    place(
      group,
      width - 0.3,
      0.05,
      (station.length || 160) - 2,
      (PLATFORM_INNER + PLATFORM_OUTER) / 2,
      PLATFORM_TOP + 0.06,
      0,
      white
    );
  }

  return {
    platforms,
    /// The snow has been swept off a platform, which is left clear behind the
    /// train: the paving of the platform shows again.
    clear(index) {
      const group = platforms[index];
      if (group) group.visible = false;
    }
  };
}

// ---------------------------------------------------------------------------
// lineside furniture: cabinets, troughing, mileposts and the signal box
// ---------------------------------------------------------------------------

/// A small white plate with a number on it, in the line's own paint.
function plateTexture(text) {
  return signTexture([text], { background: '#f2f4f5', foreground: '#1b2029' });
}

function buildSignalBox(parent, at) {
  const group = new THREE.Group();
  const point = routePoint(at, -13.5);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const brick = new THREE.MeshStandardMaterial({ color: 0x8c4a38, roughness: 0.95 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.9 });
  const pane = new THREE.MeshStandardMaterial({
    map: glassTexture(),
    transparent: true,
    opacity: 0.4,
    roughness: 0.2,
    metalness: 0.4,
    depthWrite: false
  });

  // The locking room below and the operating floor above it, which is glazed
  // so the lever frame inside can be seen from the line.
  place(group, 7, 3.2, 6, 0, 1.6, 0, brick).castShadow = true;
  place(group, 7.4, 2.8, 6.4, 0, 4.6, 0, brick).castShadow = true;

  for (const side of [-1, 1]) {
    place(group, 0.06, 2.0, 5.6, side * 3.72, 4.8, 0, pane);
    place(group, 6.4, 2.0, 0.06, 0, 4.8, side * 3.22, pane);
  }

  place(group, 8.4, 0.5, 7.4, 0, 6.25, 0, slate).castShadow = true;
  place(group, 0.9, 1.7, 0.9, 2.6, 7.0, 1.6, brick).castShadow = true;

  // The lever frame, which is what the operating floor is for: a row of
  // levers with their own colours, in front of the long windows.
  const leverColours = [0xd23b2a, 0xd9c25a, 0x2f5d9a, 0x2f5d9a, 0x4ade80];
  place(group, 6.2, 0.16, 0.3, 0, 3.5, -1.5, slate);

  for (let i = 0; i < 11; i++) {
    const colour = leverColours[i % leverColours.length];
    const lever = place(
      group,
      0.14,
      0.95,
      0.14,
      -3.0 + i * 0.6,
      4.0,
      -1.5,
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 })
    );
    lever.castShadow = true;
  }
}

function buildLinesideFurniture(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();

  // Cable troughing, in short concrete lengths down the cess.
  const troughStep = 3.2;
  const troughCount = Math.floor(ROUTE_LENGTH / troughStep);
  const troughs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.46, 0.3, troughStep + 0.06),
    new THREE.MeshStandardMaterial({ color: 0x8a8880, roughness: 1 }),
    troughCount
  );

  for (let i = 0; i < troughCount; i++) {
    const distance = i * troughStep;
    const spot = routePoint(distance, -5.4);
    dummy.position.set(spot.x, spot.y + 0.16, spot.z);
    dummy.rotation.set(0, -spot.theta, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    troughs.setMatrixAt(i, dummy.matrix);
  }
  troughs.instanceMatrix.needsUpdate = true;
  group.add(troughs);

  // Grey relay cabinets every couple of hundred metres, with their doors to
  // the line and a concrete plinth under them.
  const cabinetStep = 205;
  const cabinetCount = Math.floor(ROUTE_LENGTH / cabinetStep);
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x9b9e99, roughness: 0.85 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6f6f6a, roughness: 1 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x868983, roughness: 0.8 });

  for (let i = 0; i < cabinetCount; i++) {
    const distance = 150 + i * cabinetStep;
    const spot = routePoint(distance, -6.5);

    const plinth = place(group, 1.8, 0.26, 1.2, spot.x, spot.y + 0.13, spot.z, plinthMat);
    plinth.rotation.y = -spot.theta;

    const cabinet = place(group, 1.5, 1.7, 0.9, spot.x, spot.y + 1.0, spot.z, cabinetMat);
    cabinet.rotation.y = -spot.theta;
    cabinet.castShadow = true;

    const door = place(group, 0.06, 1.4, 0.7, spot.x, spot.y + 1.0, spot.z, doorMat);
    door.rotation.y = -spot.theta;
    // The door is on the face that looks at the line.
    door.position.x += Math.cos(spot.theta) * 0.77;
    door.position.z += Math.sin(spot.theta) * 0.77;
  }

  // White mileposts every half kilometre, with the number on them.
  const mileStep = 500;
  const mileCount = Math.floor(ROUTE_LENGTH / mileStep);
  const white = new THREE.MeshStandardMaterial({ color: 0xeff1f2, roughness: 0.8 });

  for (let i = 1; i <= mileCount; i++) {
    const distance = i * mileStep;
    const spot = routePoint(distance, -4.4);
    const post = new THREE.Group();
    post.position.set(spot.x, spot.y, spot.z);
    post.rotation.y = -spot.theta;
    group.add(post);

    place(post, 0.16, 1.5, 0.16, 0, 0.75, 0, white).castShadow = true;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({
        map: plateTexture(String(i)),
        side: THREE.DoubleSide
      })
    );
    face.position.set(0, 1.75, 0);
    post.add(face);
  }

  // A white speed repeater before each restriction, with the limit on it.
  for (const restriction of SPEED_RESTRICTIONS) {
    const spot = routePoint(restriction.from - 70, -3.9);
    const repeater = new THREE.Group();
    repeater.position.set(spot.x, spot.y, spot.z);
    repeater.rotation.y = -spot.theta;
    group.add(repeater);

    place(repeater, 0.12, 1.7, 0.12, 0, 0.85, 0, white).castShadow = true;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.0),
      new THREE.MeshBasicMaterial({
        map: plateTexture(String(restriction.limit)),
        side: THREE.DoubleSide
      })
    );
    plate.position.set(0, 1.9, 0);
    repeater.add(plate);
  }

  // The signal box at the junction, beside the pointwork.
  buildSignalBox(group, POINTWORK.from);
}

// ---------------------------------------------------------------------------
// disruptions: a restriction thrown up in the middle of a run
// ---------------------------------------------------------------------------

/// An emergency speed restriction, put up in the middle of a section: the
/// same boards as a booked one, painted orange, over a short marked length.
export function buildEmergencyRestriction(parent, from, to, limit) {
  const boardX = -3.55;
  const boardGeo = new THREE.PlaneGeometry(1.32, 1.32);
  const boardMat = new THREE.MeshBasicMaterial({
    map: speedBoardTexture(limit, '#f28c1e'),
    side: THREE.DoubleSide
  });
  const postGeo = new THREE.CylinderGeometry(0.095, 0.115, 2.3, 8);
  const shared = {
    post: new THREE.MeshStandardMaterial({ color: 0x556471, roughness: 0.6, metalness: 0.4 })
  };

  for (const [at, scale] of [[from - 12, 1], [from + 40, 0.72]]) {
    const group = new THREE.Group();
    const point = routePoint(at, boardX);
    group.position.set(point.x, point.y, point.z);
    group.rotation.y = -point.theta;
    parent.add(group);

    const post = new THREE.Mesh(postGeo, shared.post);
    post.position.y = 1.15;
    group.add(post);
    post.castShadow = true;

    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = 2.5;
    board.scale.setScalar(scale);
    group.add(board);
  }

  const section = to - from;
  const stripStep = 6;
  const stripCount = Math.max(1, Math.ceil(section / stripStep));
  const strip = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.22, 0.04, stripStep + 0.3),
    new THREE.MeshStandardMaterial({ color: 0xf28c1e, roughness: 0.7 }),
    stripCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stripCount; i++) {
    const point = routePoint(from + i * stripStep + stripStep / 2, -2.1);
    dummy.position.set(point.x, point.y + 0.02, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    strip.setMatrixAt(i, dummy.matrix);
  }
  strip.instanceMatrix.needsUpdate = true;
  parent.add(strip);
}

// ---------------------------------------------------------------------------
// the depot past Baarn
// ---------------------------------------------------------------------------

/// Where the depot stands, in route metres, and the marks the shunt is made
/// against.
export const DEPOT = {
  bufferAt: 2794,
  markAt: 2815,
  shedFrom: 2800,
  shedTo: 2848,
  boardAt: 2860,
  turnAt: 2888
};

function buildDepot(parent) {
  const group = new THREE.Group();
  parent.add(group);

  const brick = new THREE.MeshStandardMaterial({ color: 0x7d4a3a, roughness: 0.95 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x39424c, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6e7780, roughness: 0.6, metalness: 0.4 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8f918c, roughness: 1 });
  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.32,
    metalness: 0.8
  });
  const dummy = new THREE.Object3D();

  // The shed: brick walls down both sides of the shed road, open at each end,
  // with a slate roof over it.
  const shedLength = DEPOT.shedTo - DEPOT.shedFrom;
  const shedMid = (DEPOT.shedFrom + DEPOT.shedTo) / 2;
  const shed = new THREE.Group();
  const shedPoint = routeAt(shedMid);
  shed.position.set(shedPoint.x, shedPoint.y, shedPoint.z);
  shed.rotation.y = -shedPoint.theta;
  group.add(shed);

  for (const side of [-1, 1]) {
    place(shed, 0.8, 6.2, shedLength, side * 6.4, 3.1, 0, brick).castShadow = true;
    place(shed, 6.4, 0.7, shedLength, side * 3.6, 6.55, 0, slate).castShadow = true;
  }
  place(shed, 1.6, 6.2, 0.8, 0, 3.1, shedLength / 2, brick);

  // The two roads beside the shed road, in their own rails.
  const siding = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.075, 0.17, 2.2),
    railMaterial,
    4 * 22
  );
  let sidingIndex = 0;
  for (const lateral of [-4.2, 4.2]) {
    for (let i = 0; i < 22; i++) {
      const distance = DEPOT.shedFrom + i * 2.2 + 1;
      for (const side of [-1, 1]) {
        const spot = routePoint(distance, lateral + side * GAUGE_HALF);
        dummy.position.set(spot.x, spot.y + 0.225, spot.z);
        dummy.rotation.set(0, -spot.theta, 0);
        dummy.updateMatrix();
        siding.setMatrixAt(sidingIndex++, dummy.matrix);
      }
    }
  }
  siding.instanceMatrix.needsUpdate = true;
  group.add(siding);

  // The fuelling point, under a small canopy of its own beside the shed road.
  const fuelPoint = routePoint(2832, -3.6);
  const fuel = new THREE.Group();
  fuel.position.set(fuelPoint.x, fuelPoint.y, fuelPoint.z);
  fuel.rotation.y = -fuelPoint.theta;
  group.add(fuel);
  place(fuel, 0.9, 0.35, 0.9, 0, 0.17, 0, concrete);
  place(fuel, 0.55, 1.9, 0.55, 0, 1.1, 0, steel).castShadow = true;
  place(fuel, 2.6, 0.2, 2.6, 0, 3.1, 0, slate).castShadow = true;
  place(fuel, 0.22, 1.6, 0.22, 0, 1.6, -1.1, steel);
  place(fuel, 0.22, 1.6, 0.22, 0, 1.6, 1.1, steel);

  // The turntable at the end of the road, in its pit.
  const turnPoint = routeAt(DEPOT.turnAt);
  const pit = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 0.5, 28),
    new THREE.MeshStandardMaterial({ color: 0x2f3438, roughness: 1 })
  );
  pit.position.set(turnPoint.x, turnPoint.y - 0.15, turnPoint.z);
  group.add(pit);

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(8.4, 8.4, 0.2, 28),
    concrete
  );
  deck.position.set(turnPoint.x, turnPoint.y + 0.02, turnPoint.z);
  group.add(deck);

  const deckRails = new THREE.Mesh(
    new THREE.BoxGeometry(2 * GAUGE_HALF, 0.17, 16),
    railMaterial
  );
  deckRails.position.set(turnPoint.x, turnPoint.y + 0.2, turnPoint.z);
  deckRails.rotation.y = -turnPoint.theta;
  group.add(deckRails);

  // The buffer stop at the back of the shed road, and the stop mark the unit
  // is put away against.
  const bufferPoint = routePoint(DEPOT.bufferAt);
  const buffer = new THREE.Group();
  buffer.position.set(bufferPoint.x, bufferPoint.y, bufferPoint.z);
  buffer.rotation.y = -bufferPoint.theta;
  group.add(buffer);
  place(buffer, 2.6, 1.2, 1.4, 0, 0.9, 0, steel).castShadow = true;
  place(buffer, 2.8, 0.34, 0.2, 0, 1.55, -0.65, new THREE.MeshStandardMaterial({
    color: 0xcc2b1f,
    roughness: 0.7
  }));

  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: signTexture(['STOP'], { background: '#b3261e' }),
      side: THREE.DoubleSide
    })
  );
  const markPoint = routePoint(DEPOT.markAt, -0.9);
  mark.position.set(markPoint.x, markPoint.y + 0.02, markPoint.z);
  mark.rotation.x = -Math.PI / 2;
  mark.rotation.z = -markPoint.theta + Math.PI / 2;
  group.add(mark);

  // The shunt board where the driver has to draw forward and stop.
  const boardPoint = routePoint(DEPOT.boardAt, -3.6);
  const board = new THREE.Group();
  board.position.set(boardPoint.x, boardPoint.y, boardPoint.z);
  board.rotation.y = -boardPoint.theta;
  group.add(board);
  place(board, 0.14, 1.8, 0.14, 0, 0.9, 0, steel).castShadow = true;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.0),
    new THREE.MeshBasicMaterial({
      map: signTexture(['SHUNT'], { background: '#f2f4f5', foreground: '#1b2029' }),
      side: THREE.DoubleSide
    })
  );
  face.position.set(0, 2.1, 0);
  board.add(face);

  // The shunter, in a high-vis vest, standing by the shed road at the stop
  // mark and waving the unit back with a raised hand: the driver watches
  // for the signal as the unit is put away.
  const shunter = buildPerson({
    coat: 0x2f3a4a,
    trousers: 0x232b36,
    skin: 0xe8c3a0,
    hair: 0x2a1d16
  });
  const shunterPoint = routePoint(DEPOT.markAt, -3.4);
  shunter.position.set(shunterPoint.x, shunterPoint.y, shunterPoint.z);
  shunter.rotation.y = -shunterPoint.theta + Math.PI / 2;
  group.add(shunter);

  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.5, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xc8e02a, roughness: 0.8 })
  );
  vest.position.set(0, 1.1, 0);
  shunter.add(vest);

  const waving = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.62, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xc8e02a, roughness: 0.8 })
  );
  waving.position.set(0.36, 1.5, 0);
  waving.rotation.z = -1.1;
  shunter.add(waving);

  DEPOT.shunter = { group: shunter, arm: waving };
}

/// The junction on the Schiphol line at Breukelen: a single lead diverging off
/// the running line, its own points and check rails, and its own ground signal
/// and speed board — the working the second line has to itself.
function buildJunction(parent, at, shared) {
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.35,
    metalness: 0.8
  });
  const sleeper = new THREE.MeshStandardMaterial({ color: 0x4a4034, roughness: 1 });

  // The branch: it leaves the running line and curves away beside it.
  for (let i = 0; i < 18; i++) {
    const along = at + i * 3;
    const lateral = -1.4 - i * 1.05;
    const spot = routePoint(along, lateral);
    const heading = -spot.theta + 0.24;

    for (const side of [-0.72, 0.72]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 3.2), steel);
      rail.position.set(
        spot.x + Math.cos(spot.theta) * side,
        spot.y + 0.15,
        spot.z + Math.sin(spot.theta) * side
      );
      rail.rotation.y = heading;
      parent.add(rail);
    }

    const timbers = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.26), sleeper);
    timbers.position.set(spot.x, spot.y + 0.06, spot.z);
    timbers.rotation.y = heading;
    parent.add(timbers);
  }

  // The points, drawn across the running line at the tips of the branch.
  const tipPoint = routePoint(at, -1.2);
  const pointBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.16), steel);
  pointBar.position.set(tipPoint.x, tipPoint.y + 0.18, tipPoint.z);
  pointBar.rotation.y = -tipPoint.theta + 0.12;
  parent.add(pointBar);

  // The junction's own ground signal, and its speed board over the branch.
  const signalGroup = new THREE.Group();
  const signalPoint = routePoint(at + 6, -3.2);
  signalGroup.position.set(signalPoint.x, signalPoint.y, signalPoint.z);
  signalGroup.rotation.y = -signalPoint.theta + Math.PI / 2;
  parent.add(signalGroup);
  place(signalGroup, 0.12, 1.6, 0.12, 0, 0.8, 0, shared.postMat);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 16),
    new THREE.MeshBasicMaterial({ color: 0xf2f4f5, side: THREE.DoubleSide })
  );
  disc.position.set(0, 1.7, 0);
  signalGroup.add(disc);

  const boardGroup = new THREE.Group();
  const boardPoint = routePoint(at + 40, -3.4);
  boardGroup.position.set(boardPoint.x, boardPoint.y, boardPoint.z);
  boardGroup.rotation.y = -boardPoint.theta + Math.PI / 2;
  parent.add(boardGroup);
  place(boardGroup, 0.12, 2.2, 0.12, 0, 1.1, 0, shared.postMat);
  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: speedBoardTexture(40),
      side: THREE.DoubleSide
    })
  );
  boardFace.position.set(0, 2.2, 0);
  boardGroup.add(boardFace);
}

// ---------------------------------------------------------------------------
// the town: the streets and the houses beside each station
// ---------------------------------------------------------------------------

/// The town the railway runs through. Every platform has its own neighbourhood
/// on the ground beside it, away from the platform side: a street along the
/// line with verges and pavements, two rows of terraced houses with their own
/// bricks, roofs, windows and front gardens, a pair of low apartment blocks,
/// a corner shop and a park with its paths and trees.
///
/// It is all drawn through instanced meshes, one per part, so six
/// neighbourhoods of a hundred houses still cost a handful of draw calls.
function buildTown(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();

  // The layout, in metres across the line from its centre: the street, its
  // verges and pavements, the two rows of houses and the park beyond them.
  const STREET = 26;
  const VERGE = 2.6;
  const PAVEMENT = 1.8;
  const NEAR_HOUSES = 17.5;
  const FAR_HOUSES = 34.5;
  const BLOCK_AT = 48;
  const PARK_AT = 58;

  const BRICKS = [0x8a4a36, 0x9a5a42, 0x7a4030, 0xb0755a, 0x6a4a3c, 0xa8604a];
  const ROOFS = [0x3f3a36, 0x4a4038, 0x5a3a30, 0x363f45];
  const DOORS = [0x2f4a6a, 0x6a2a22, 0x2f5a3a, 0x4a3a5a, 0x1f2430];

  // Where every house in the town stands, gathered first so the parts can be
  // drawn as one instanced mesh each.
  const houses = [];
  const blocks = [];
  const shops = [];
  const streets = [];
  const crossStreets = [];
  const parks = [];
  const trees = [];

  STATIONS.forEach((station, stationIndex) => {
    const length = station.length || 160;
    const from = station.at - Math.max(110, length * 0.9);
    const to = station.at + Math.max(110, length * 0.9);

    // --- the street along the line -------------------------------------
    for (let at = from; at <= to; at += 6) {
      streets.push({ at, lateral: STREET });
    }

    // --- the cross streets off it --------------------------------------
    for (const offset of [-0.55, 0.5]) {
      crossStreets.push({
        at: station.at + offset * Math.max(110, length * 0.9),
        lateral: (STREET + PARK_AT) / 2,
        span: PARK_AT - STREET + 10
      });
    }

    // --- the terraces, both sides of the street ------------------------
    for (const [lateral, count] of [
      [NEAR_HOUSES, 7],
      [FAR_HOUSES, 8]
    ]) {
      for (let i = 0; i < count; i++) {
        const at = from + 12 + i * (Math.max(200, (to - from) * 0.85) / count);
        houses.push({
          at,
          lateral,
          // The near row faces the railway with its back to it, the far row
          // looks across the street.
          turn: lateral < STREET ? -1 : 1,
          side: stationIndex
        });
      }
    }

    // --- the apartment blocks, beyond the far row ----------------------
    for (const offset of [-0.42, 0.46]) {
      blocks.push({ at: station.at + offset * length, lateral: BLOCK_AT });
    }

    // --- the corner shop at the cross street --------------------------
    shops.push({ at: station.at - 0.55 * Math.max(110, length * 0.9), lateral: STREET + 7 });

    // --- the park, out at the back of the town ------------------------
    const parkAt = station.at + Math.max(110, length * 0.9) - 40;
    parks.push({ at: parkAt, lateral: PARK_AT });
    for (let i = 0; i < 14; i++) {
      trees.push({
        at: parkAt + (Math.random() - 0.5) * 46,
        lateral: PARK_AT + (Math.random() - 0.5) * 26
      });
    }
  });

  // --- the street, its verges and its pavements ------------------------
  const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.95 });
  const vergeMaterial = new THREE.MeshStandardMaterial({ color: 0x6d9c4a, roughness: 1 });
  const pavementMaterial = new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 0.95 });

  const road = new THREE.InstancedMesh(
    new THREE.BoxGeometry(7, 0.1, 6.2),
    roadMaterial,
    Math.max(1, streets.length)
  );
  const verges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(VERGE, 0.08, 6.2),
    vergeMaterial,
    Math.max(1, streets.length * 2)
  );
  const pavements = new THREE.InstancedMesh(
    new THREE.BoxGeometry(PAVEMENT, 0.1, 6.2),
    pavementMaterial,
    Math.max(1, streets.length * 2)
  );

  let roadIndex = 0;
  let vergeIndex = 0;
  let pavementIndex = 0;
  for (const street of streets) {
    const point = routePoint(street.at, street.lateral);
    dummy.position.set(point.x, 0.05, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    road.setMatrixAt(roadIndex++, dummy.matrix);

    for (const side of [-1, 1]) {
      const edge = routePoint(street.at, street.lateral + side * (7 / 2 + VERGE / 2));
      dummy.position.set(edge.x, 0.05, edge.z);
      dummy.rotation.set(0, -edge.theta, 0);
      dummy.updateMatrix();
      verges.setMatrixAt(vergeIndex++, dummy.matrix);

      const walk = routePoint(
        street.at,
        street.lateral + side * (7 / 2 + VERGE + PAVEMENT / 2)
      );
      dummy.position.set(walk.x, 0.06, walk.z);
      dummy.rotation.set(0, -walk.theta, 0);
      dummy.updateMatrix();
      pavements.setMatrixAt(pavementIndex++, dummy.matrix);
    }
  }
  for (const mesh of [road, verges, pavements]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // --- the cross streets ---------------------------------------------
  for (const cross of crossStreets) {
    const point = routePoint(cross.at, cross.lateral);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(cross.span, 0.1, 6),
      roadMaterial
    );
    mesh.position.set(point.x, 0.05, point.z);
    mesh.rotation.y = -point.theta;
    group.add(mesh);
  }

  // --- the terraces ---------------------------------------------------
  // Each house is its own bricks: the bodies are one instanced mesh with a
  // colour for every one of them, and the roofs, windows, doors, gardens and
  // hedges are one instanced mesh each.
  const count = Math.max(1, houses.length);
  const bodies = new THREE.InstancedMesh(
    new THREE.BoxGeometry(6, 5.4, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
    count
  );
  const roofLeft = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, 0.28, 7.4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    count
  );
  const roofRight = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, 0.28, 7.4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    count
  );
  const windows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 1.3, 0.1),
    new THREE.MeshStandardMaterial({
      color: 0x1b2530,
      roughness: 0.25,
      metalness: 0.3
    }),
    count * 2
  );
  const doors = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.1, 2.2, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    count
  );
  const gardens = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.6, 0.12, 4),
    new THREE.MeshStandardMaterial({ color: 0x5d8a41, roughness: 1 }),
    count
  );
  const hedges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(5.6, 0.9, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x365a30, roughness: 1 }),
    count
  );

  houses.forEach((house, index) => {
    const point = routePoint(house.at, house.lateral);
    const yaw = -point.theta;
    const front = house.turn < 0 ? 1 : -1; // which way the front door faces
    const put = (mesh, x, y, z, at) => {
      const spot = routePoint(at, x);
      dummy.position.set(spot.x, y, spot.z);
      dummy.rotation.set(0, at === undefined ? yaw : -spot.theta, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    };

    // The body, on its own bricks.
    const body = routePoint(house.at, house.lateral);
    dummy.position.set(body.x, 2.72, body.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bodies.setMatrixAt(index, dummy.matrix);
    colour.setHex(BRICKS[index % BRICKS.length]);
    bodies.setColorAt(index, colour);

    // The gable roof, two slopes meeting over the middle of the house.
    for (const [mesh, side] of [
      [roofLeft, -1],
      [roofRight, 1]
    ]) {
      const slope = routePoint(house.at, house.lateral + side * 1.7);
      dummy.position.set(slope.x, 5.75, slope.z);
      // Each slope rises toward the ridge over the middle of the house, so
      // the two of them meet at a peak rather than in a valley.
      dummy.rotation.set(0, yaw, -side * 0.62);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      colour.setHex(ROOFS[index % ROOFS.length]);
      mesh.setColorAt(index, colour);
    }

    // The front: two windows over the door, and the garden and the hedge
    // between the house and the pavement.
    for (const [slot, height] of [
      [0, 3.6],
      [1, 1.7]
    ]) {
      const pane = routePoint(
        house.at + (slot === 0 ? -1.4 : 1.4),
        house.lateral + front * 3.55
      );
      dummy.position.set(pane.x, height, pane.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      windows.setMatrixAt(index * 2 + slot, dummy.matrix);
    }

    const door = routePoint(house.at, house.lateral + front * 3.55);
    dummy.position.set(door.x, 1.1, door.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    doors.setMatrixAt(index, dummy.matrix);
    colour.setHex(DOORS[index % DOORS.length]);
    doors.setColorAt(index, colour);

    const garden = routePoint(house.at, house.lateral + front * 5.6);
    dummy.position.set(garden.x, 0.06, garden.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    gardens.setMatrixAt(index, dummy.matrix);

    const hedge = routePoint(house.at, house.lateral + front * 7.4);
    dummy.position.set(hedge.x, 0.45, hedge.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    hedges.setMatrixAt(index, dummy.matrix);
  });

  for (const mesh of [bodies, roofLeft, roofRight, doors]) {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  for (const mesh of [bodies, roofLeft, roofRight, windows, doors, gardens, hedges]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // --- the apartment blocks -------------------------------------------
  const blockMaterial = new THREE.MeshStandardMaterial({ color: 0xb0a89a, roughness: 0.9 });
  const balconyMaterial = new THREE.MeshStandardMaterial({ color: 0x8f9298, roughness: 0.85 });
  const blockBodies = new THREE.InstancedMesh(
    new THREE.BoxGeometry(16, 9, 11),
    blockMaterial,
    Math.max(1, blocks.length)
  );
  const blockRoofs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(16.4, 0.3, 11.4),
    new THREE.MeshStandardMaterial({ color: 0x3f444a, roughness: 0.9 }),
    Math.max(1, blocks.length)
  );
  const balconies = new THREE.InstancedMesh(
    new THREE.BoxGeometry(15, 0.24, 1.2),
    balconyMaterial,
    Math.max(1, blocks.length * 3)
  );

  let balconyIndex = 0;
  blocks.forEach((block, index) => {
    const point = routePoint(block.at, block.lateral);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(point.x, 4.5, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    blockBodies.setMatrixAt(index, dummy.matrix);

    dummy.position.set(point.x, 9.15, point.z);
    dummy.updateMatrix();
    blockRoofs.setMatrixAt(index, dummy.matrix);

    for (const floor of [2.6, 5.2, 7.8]) {
      const slab = routePoint(block.at, block.lateral - 5.6);
      dummy.position.set(slab.x, floor, slab.z);
      dummy.rotation.set(0, -point.theta, 0);
      dummy.updateMatrix();
      balconies.setMatrixAt(balconyIndex++, dummy.matrix);
    }
  });
  for (const mesh of [blockBodies, blockRoofs, balconies]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // --- the corner shops -----------------------------------------------
  const shopMaterial = new THREE.MeshStandardMaterial({ color: 0xd3cab8, roughness: 0.9 });
  const shopGlass = new THREE.MeshStandardMaterial({
    color: 0x1b2530,
    roughness: 0.2,
    metalness: 0.3
  });
  const awningMaterial = new THREE.MeshStandardMaterial({ color: 0xb3402f, roughness: 0.85 });

  shops.forEach((shop) => {
    const point = routePoint(shop.at, shop.lateral);
    const node = new THREE.Group();
    node.position.set(point.x, 0, point.z);
    node.rotation.y = -point.theta;
    group.add(node);

    place(node, 8, 4.2, 7, 0, 2.1, 0, shopMaterial).castShadow = true;
    place(node, 8.4, 0.34, 7.4, 0, 4.35, 0, blockRoofs.material);
    // The shop front across the street side, and its awning over it.
    place(node, 6.6, 2.4, 0.12, 0, 1.5, -3.55, shopGlass);
    const awning = place(node, 7, 0.14, 1.8, 0, 3.0, -4.2, awningMaterial);
    awning.rotation.x = -0.22;
    // A small sign over the window, in the shop's own colour.
    place(node, 2.4, 0.5, 0.1, 0, 3.5, -3.6, awningMaterial);
  });

  // --- the park: its grass, its paths and its trees ---------------------
  const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x6b9a48, roughness: 1 });
  const pathMaterial = new THREE.MeshStandardMaterial({ color: 0xb9b3a4, roughness: 0.95 });
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5e4a34, roughness: 1 });
  // The park is crowned in the year's own colour: a lighter green in the
  // spring, a deep one in the summer, copper in the autumn and bare sticks in
  // the winter.
  const parkCrown = seasonLook().crown;
  const crownMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(
      parkCrown.hue + 0.01,
      parkCrown.sat,
      parkCrown.light + 0.08
    ),
    roughness: 1,
    flatShading: true
  });

  const lawns = new THREE.InstancedMesh(
    new THREE.BoxGeometry(30, 0.1, 44),
    grassMaterial,
    Math.max(1, parks.length)
  );
  const paths = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.4, 0.12, 44),
    pathMaterial,
    Math.max(1, parks.length * 2)
  );
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.26, 3.6, 6),
    trunkMaterial,
    Math.max(1, trees.length)
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.7, 1),
    crownMaterial,
    Math.max(1, trees.length)
  );

  let pathIndex = 0;
  parks.forEach((park, index) => {
    const point = routePoint(park.at, park.lateral);
    dummy.position.set(point.x, 0.04, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lawns.setMatrixAt(index, dummy.matrix);

    for (const across of [-9, 9]) {
      const walk = routePoint(park.at, park.lateral + across);
      dummy.position.set(walk.x, 0.1, walk.z);
      dummy.rotation.set(0, -point.theta, 0);
      dummy.updateMatrix();
      paths.setMatrixAt(pathIndex++, dummy.matrix);
    }
  });

  trees.forEach((tree, index) => {
    const point = routePoint(tree.at, tree.lateral);
    dummy.position.set(point.x, 1.8, point.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(1, 0.9 + Math.random() * 0.5, 1);
    dummy.updateMatrix();
    trunks.setMatrixAt(index, dummy.matrix);

    dummy.position.set(point.x, 4.4, point.z);
    dummy.scale.setScalar(0.85 + Math.random() * 0.5);
    dummy.updateMatrix();
    crowns.setMatrixAt(index, dummy.matrix);
  });

  for (const mesh of [lawns, paths, trunks, crowns]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
}


/// The goods yard at a cargo station: its own roads trailing off the running
/// line, a raised dock the train is drawn alongside, a crane over the wagon
/// and the cargo stacked beside it — what a freight calls for.
function buildYard(parent, yard, shared) {
  const group = new THREE.Group();
  const point = routePoint(yard.at);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const dock = new THREE.MeshStandardMaterial({ color: 0x8f918c, roughness: 0.95 });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x6e7780,
    roughness: 0.5,
    metalness: 0.5
  });
  const crate = new THREE.MeshStandardMaterial({ color: 0x9a6a2c, roughness: 0.9 });
  const rail = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.32,
    metalness: 0.8
  });
  const ballast = new THREE.MeshStandardMaterial({ color: 0x6d6a62, roughness: 1 });
  const sleeper = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 });
  const stopLamp = new THREE.MeshStandardMaterial({ color: 0xcc2b1f, roughness: 0.7 });

  // The dock, just off the running line at wagon floor height, so a freight
  // drawn alongside it stands at the dock, and its coping.
  place(group, 3.2, 1.1, 34, -3.9, 0.55, 0, dock).castShadow = true;
  place(group, 0.24, 0.1, 34, -2.35, 1.12, 0, shared.postMat);
  for (let i = -3; i <= 3; i++) {
    place(group, 0.14, 1.1, 0.14, -2.3, 0.55, i * 5, shared.postMat);
  }

  // --- the yard's own roads off the running line ------------------------
  // One road swings across off the running line ahead of the dock, and a
  // second trails off the first, so the wagons are worked clear of the
  // running line under the crane.
  const roads = new THREE.Group();
  parent.add(roads);

  const roadA = {
    from: yard.at - 46,
    to: yard.at + 46,
    fromLateral: -7.4,
    toLateral: -7.4
  };
  const roadB = {
    from: yard.at - 24,
    to: yard.at + 52,
    fromLateral: -12.6,
    toLateral: -12.6
  };
  const turnoutA = {
    from: yard.at - 70,
    to: yard.at - 46,
    fromLateral: 0,
    toLateral: -7.4
  };
  const turnoutB = {
    from: yard.at - 44,
    to: yard.at - 24,
    fromLateral: -7.4,
    toLateral: -12.6
  };

  const materials = { rail, ballast, sleeper };
  for (const road of [turnoutA, roadA, turnoutB, roadB]) {
    layYardRoad(roads, road, materials);
  }

  // A buffer stop at the end of each road, with its red beam facing the
  // wagons, so the yard is worked within itself.
  for (const [distance, lateral] of [
    [roadA.to, roadA.toLateral],
    [roadB.to, roadB.toLateral]
  ]) {
    const spot = routePoint(distance, lateral);
    const buffer = new THREE.Group();
    buffer.position.set(spot.x, spot.y, spot.z);
    buffer.rotation.y = -spot.theta;
    roads.add(buffer);
    place(buffer, 2.6, 1.2, 1.4, 0, 0.9, 0, steel).castShadow = true;
    place(buffer, 2.8, 0.34, 0.2, 0, 1.55, -0.65, stopLamp);
  }

  // The crane: a mast standing between the two roads, and a jib on its top
  // that swings out over the wagon on the dock road, with the hoist and its
  // spreader hanging under it and a container on the spreader.
  const crane = new THREE.Group();
  crane.position.set(-10, 0, 10);
  group.add(crane);
  place(crane, 0.34, 5.6, 0.34, 0, 2.85, 0, steel).castShadow = true;
  place(crane, 1.0, 1.4, 1.0, 0, 0.85, 0, steel);

  const arm = new THREE.Group();
  arm.position.set(0, 5.2, 0);
  crane.add(arm);
  place(arm, 3.0, 0.28, 0.28, 1.5, 0.3, 0, steel).castShadow = true;
  place(arm, 1.2, 0.5, 0.5, -0.9, 0.15, 0, steel);
  place(arm, 0.06, 2.5, 0.06, 2.6, -1.0, 0, steel);
  place(arm, 1.1, 0.16, 0.6, 2.6, -2.3, 0, steel);

  // The container on the spreader, which only shows while the load is being
  // handed over — it is the one the crane swings across.
  const load = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 5.6), crate);
  load.position.set(2.6, -3.7, 0);
  load.visible = false;
  arm.add(load);

  // The cargo waiting to be moved: containers stacked on the dock, which the
  // work empties one at a time, and a stack between the two roads.
  const stack = [];
  for (let i = 0; i < 6; i++) {
    const container = place(group, 2.4, 2.4, 6.0, -4.0, 2.3, -12 + i * 6.6, crate);
    container.castShadow = true;
    stack.push(container);
  }
  for (let i = 0; i < 4; i++) {
    place(group, 2.0, 2.4, 6.0, -10.0, 1.0 + (i % 2) * 2.4, -8 + (i >> 1) * 7, crate).castShadow = true;
  }

  // The ground frame, beside the points that give the yard its road: a grey
  // cabinet with its lid back and two levers on it, one for each road, which
  // the driver works by hand before the train is drawn in.
  const frame = new THREE.Group();
  const framePoint = routePoint(yard.at - 76, -5.9);
  frame.position.set(framePoint.x, framePoint.y, framePoint.z);
  frame.rotation.y = -framePoint.theta;
  // The frame stands out beside the throat of the yard, so it is hung on the
  // world rather than on the dock group, which is already at the yard's own
  // metre and heading.
  parent.add(frame);
  place(frame, 0.7, 0.9, 0.5, 0, 0.45, 0, steel).castShadow = true;
  place(frame, 0.86, 0.1, 0.62, 0, 0.95, 0, steel);
  // The levers, which stand either way as the points are worked.
  const levers = [];
  for (const side of [-1, 1]) {
    const lever = new THREE.Group();
    lever.position.set(side * 0.22, 0.98, 0);
    frame.add(lever);
    place(lever, 0.07, 0.62, 0.07, 0, 0.31, 0, steel).castShadow = true;
    place(lever, 0.16, 0.16, 0.16, 0, 0.66, 0, stopLamp);
    levers.push(lever);
  }
  // The plate that names it, and the white board behind it.
  place(frame, 0.9, 0.34, 0.06, 0, 1.32, -0.2, shared.postMat);
  place(
    frame,
    0.42,
    0.5,
    0.04,
    -0.62,
    1.1,
    0.1,
    new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.9 })
  );

  return {
    at: yard.at,
    name: yard.name,
    cargo: yard.cargo,
    arm,
    load,
    stack,
    /// Where the ground frame stands, in route metres, which is where the
    /// train has to come to a stand to work the points.
    pointsAt: yard.at - 76,
    frame,
    levers
  };
}

/// Lays one of the yard's roads along the line: the ballast apron it stands
/// on, its sleepers and its rails in short lengths, so the road follows the
/// curve and swings between the laterals it trails across.
function layYardRoad(parent, road, materials) {
  const step = 2.2;
  const spans = Math.max(1, Math.ceil((road.to - road.from) / step));
  const dummy = new THREE.Object3D();

  const apron = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, 0.26, step + 0.2),
    materials.ballast,
    spans
  );
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2 * GAUGE_HALF + 0.6, 0.16, 0.26),
    materials.sleeper,
    spans * 3
  );
  const rails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.075, 0.17, step + 0.1),
    materials.rail,
    spans * 2
  );

  const slope = (road.toLateral - road.fromLateral) / (road.to - road.from);
  let apronIndex = 0;
  let sleeperIndex = 0;
  let railIndex = 0;

  for (let i = 0; i < spans; i++) {
    const t = (i + 0.5) / spans;
    const distance = road.from + (road.to - road.from) * t;
    const lateral = road.fromLateral + (road.to - road.fromLateral) * t;
    const point = routePoint(distance, lateral);

    dummy.position.set(point.x, point.y - 0.2, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    apron.setMatrixAt(apronIndex++, dummy.matrix);

    // Sleepers in the four-foot, three to each length of the road.
    for (let j = 0; j < 3; j++) {
      const along = distance + (j - 1) * (step / 3);
      const sleeperLateral =
        road.fromLateral +
        (road.toLateral - road.fromLateral) *
          ((along - road.from) / (road.to - road.from));
      const bed = routePoint(along, sleeperLateral);
      dummy.position.set(bed.x, bed.y + 0.09, bed.z);
      dummy.rotation.set(0, -bed.theta, 0);
      dummy.updateMatrix();
      sleepers.setMatrixAt(sleeperIndex++, dummy.matrix);
    }

    for (const side of [-1, 1]) {
      const spot = routePoint(distance, lateral + side * GAUGE_HALF);
      dummy.position.set(spot.x, spot.y + 0.225, spot.z);
      dummy.rotation.set(0, -spot.theta + Math.atan(slope), 0);
      dummy.updateMatrix();
      rails.setMatrixAt(railIndex++, dummy.matrix);
    }
  }

  for (const mesh of [apron, sleepers, rails]) {
    mesh.instanceMatrix.needsUpdate = true;
    parent.add(mesh);
  }
}

// ---------------------------------------------------------------------------
// the wissels: the pointwork that ties the roads of the line together
// ---------------------------------------------------------------------------

/// The station throat, where the line is connected up: crossovers between the
/// three roads, each with its blades against the stock rail, its machine beside
/// the toe and its own indicator, so the unit can be worked from one road to
/// another and the other line's traffic comes in over the same points.
///
/// It stands in the open before the first platform, where every run passes it.
function buildWissels(parent, at, shared) {
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.35,
    metalness: 0.8
  });
  const materials = {
    rail: steel,
    ballast: new THREE.MeshStandardMaterial({ color: 0x6d6a62, roughness: 1 }),
    sleeper: new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 })
  };
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xa8b2bb,
    roughness: 0.3,
    metalness: 0.85
  });
  const machineMat = new THREE.MeshStandardMaterial({
    color: 0x2f3a44,
    roughness: 0.7,
    metalness: 0.35
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.8 });

  // Two crossovers each way, so all three roads are tied together rather than
  // lying side by side as three lines that never meet.
  const roads = [
    { from: at, to: at + 58, fromLateral: 0, toLateral: 4.2 },
    { from: at + 74, to: at + 132, fromLateral: 4.2, toLateral: 8.4 },
    { from: at + 156, to: at + 214, fromLateral: 8.4, toLateral: 4.2 },
    { from: at + 232, to: at + 290, fromLateral: 4.2, toLateral: 0 }
  ];
  for (const road of roads) layYardRoad(parent, road, materials);

  // The toe of every crossover: the blades, the machine that works them with
  // its rod, and the indicator that shows how the points lie.
  for (const road of roads) {
    const toe = routePoint(road.from, road.fromLateral);
    const group = new THREE.Group();
    group.position.set(toe.x, toe.y, toe.z);
    group.rotation.y = -toe.theta;
    parent.add(group);

    const swing = Math.sign(road.toLateral - road.fromLateral);
    for (const side of [-1, 1]) {
      const blade = place(
        group, 0.07, 0.16, 3.4, side * GAUGE_HALF, 0.28, 1.5, bladeMat
      );
      blade.rotation.y = 0.03 * swing * side;
    }
    place(group, 1.5, 0.07, 0.1, 0, 0.30, 1.5, steel);
    place(group, 0.9, 0.6, 0.7, -2.0, 0.30, 1.2, machineMat).castShadow = true;
    place(group, 0.07, 0.07, 1.6, -1.1, 0.34, 1.4, steel);

    place(group, 0.09, 1.1, 0.09, -2.3, 0.55, 2.6, shared.postMat);
    place(group, 0.34, 0.34, 0.05, -2.3, 1.15, 2.6, whiteMat);
    place(group, 0.36, 0.09, 0.07, -2.3, 1.18, 2.62, darkMat);
  }

  // The number board of the points, on a post at the throat, so the driver and
  // the signaller name them alike.
  const boardPoint = routePoint(at - 14, -3.0);
  const boardGroup = new THREE.Group();
  boardGroup.position.set(boardPoint.x, boardPoint.y, boardPoint.z);
  boardGroup.rotation.y = -boardPoint.theta + Math.PI / 2;
  parent.add(boardGroup);
  place(boardGroup, 0.1, 1.6, 0.1, 0, 0.8, 0, shared.postMat);
  place(boardGroup, 0.9, 0.6, 0.06, 0, 1.5, 0, whiteMat);
  place(boardGroup, 0.6, 0.3, 0.08, 0, 1.5, 0.02, darkMat);
}

// ---------------------------------------------------------------------------
// leaf fall: the autumn rail
// ---------------------------------------------------------------------------

/// Leaves lie in the four-foot and gather in drifts along the cess, which is
/// what makes the rail greasy under the wheels.
function buildLeafCover(parent) {
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x9a6a2c, roughness: 1 });
  const rustMaterial = new THREE.MeshStandardMaterial({ color: 0xb07a34, roughness: 1 });
  const dummy = new THREE.Object3D();

  // The four-foot, under a patchy cover rather than a carpet.
  const patchCount = 900;
  const patches = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.02, 1.1),
    leafMaterial,
    patchCount
  );
  for (let i = 0; i < patchCount; i++) {
    const spot = routePoint(
      Math.random() * ROUTE_LENGTH,
      (Math.random() - 0.5) * 2.4
    );
    dummy.position.set(spot.x, spot.y + 0.045, spot.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(0.5 + Math.random(), 1, 0.5 + Math.random());
    dummy.updateMatrix();
    patches.setMatrixAt(i, dummy.matrix);
  }
  patches.instanceMatrix.needsUpdate = true;
  parent.add(patches);

  // Drifts of them along both edges of the formation, where the wind leaves
  // them.
  const driftCount = 420;
  const drifts = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    rustMaterial,
    driftCount
  );
  for (let i = 0; i < driftCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const spot = routePoint(
      Math.random() * ROUTE_LENGTH,
      side * (4.6 + Math.random() * 3.2)
    );
    dummy.position.set(spot.x, spot.y + 0.08, spot.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(
      0.9 + Math.random() * 1.6,
      0.3 + Math.random() * 0.3,
      0.9 + Math.random() * 1.6
    );
    dummy.updateMatrix();
    drifts.setMatrixAt(i, dummy.matrix);
  }
  drifts.instanceMatrix.needsUpdate = true;
  parent.add(drifts);
}

// ---------------------------------------------------------------------------
// the polder: the country the line is cut through
// ---------------------------------------------------------------------------

/// The land either side of the line: strips of pasture and maize between the
/// ditches, farmhouses with their roofs, windmills on the skyline, poplars and
/// willows along the paths, and the verges green to the ballast shoulder in
/// every season. It is what the line runs through, not a plain green field.
function buildPolder(parent) {
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const steps = 26;
  const step = ROUTE_LENGTH / steps;

  // --- the verges, green to the ballast shoulder --------------------------
  const vergeCount = 2 * 40;
  const verges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.02, 1),
    new THREE.MeshStandardMaterial({ color: 0x6d9c4a, roughness: 1 }),
    vergeCount
  );
  let verge = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 40; i++) {
      const along = (i + 0.5) * (ROUTE_LENGTH / 40);
      const point = routePoint(along, side * 7.0);
      dummy.position.set(point.x, 0.015, point.z);
      dummy.rotation.set(0, -point.theta, 0);
      dummy.scale.set(3.2, 1, ROUTE_LENGTH / 40 + 2);
      dummy.updateMatrix();
      verges.setMatrixAt(verge++, dummy.matrix);
    }
  }
  verges.instanceMatrix.needsUpdate = true;
  parent.add(verges);

  // --- the cycle tracks along the line ------------------------------------
  const trackCount = 2 * 40;
  const tracks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.02, 1),
    new THREE.MeshStandardMaterial({ color: 0x7d7a70, roughness: 1 }),
    trackCount
  );
  let track = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 40; i++) {
      const along = (i + 0.5) * (ROUTE_LENGTH / 40);
      const point = routePoint(along, side * 10.4);
      dummy.position.set(point.x, -0.02, point.z);
      dummy.rotation.set(0, -point.theta, 0);
      dummy.scale.set(1.6, 1, ROUTE_LENGTH / 40 + 2);
      dummy.updateMatrix();
      tracks.setMatrixAt(track++, dummy.matrix);
    }
  }
  tracks.instanceMatrix.needsUpdate = true;
  parent.add(tracks);

  // --- the fields: strips of pasture and maize between the ditches ---------
  const rows = [
    { lateral: 40, width: 34, depth: step - 20 },
    { lateral: 100, width: 56, depth: step - 14 },
    { lateral: 176, width: 78, depth: step - 14 }
  ];
  const fieldCount = rows.length * 2 * steps;
  const fields = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.04, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    fieldCount
  );
  fields.receiveShadow = true;
  const FIELDS = [
    0x7fa353,
    0x6f9346,
    0x88ad5e,
    0xb59a4d,
    0xc2a75a,
    0x7a5c3f,
    0x93a95a,
    0x9caf62
  ];
  let field = 0;
  for (const side of [-1, 1]) {
    for (const row of rows) {
      for (let i = 0; i < steps; i++) {
        const along = (i + 0.5) * step + (Math.random() - 0.5) * 8;
        const lateral = side * (row.lateral + (Math.random() - 0.5) * 10);
        const point = routePoint(along, lateral);
        dummy.position.set(point.x, 0.01, point.z);
        dummy.rotation.set(0, -point.theta + (Math.random() - 0.5) * 0.05, 0);
        dummy.scale.set(row.width, 1, row.depth);
        dummy.updateMatrix();
        fields.setMatrixAt(field, dummy.matrix);
        tint.setHex(FIELDS[Math.floor(Math.random() * FIELDS.length)]);
        fields.setColorAt(field, tint);
        field += 1;
      }
    }
  }
  fields.instanceMatrix.needsUpdate = true;
  if (fields.instanceColor) fields.instanceColor.needsUpdate = true;
  parent.add(fields);

  // --- the ditches between them, which drain the polder --------------------
  const ditchRows = [20, 62, 132];
  const ditchCount = ditchRows.length * 2 * steps;
  const ditches = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.02, 1),
    new THREE.MeshStandardMaterial({
      color: 0x3f625c,
      roughness: 0.3,
      metalness: 0.25
    }),
    ditchCount
  );
  let ditch = 0;
  for (const side of [-1, 1]) {
    for (const lateral of ditchRows) {
      for (let i = 0; i < steps; i++) {
        const along = (i + 0.5) * step;
        const point = routePoint(along, side * lateral);
        dummy.position.set(point.x, -0.035, point.z);
        dummy.rotation.set(0, -point.theta, 0);
        dummy.scale.set(1.4, 1, step - 2);
        dummy.updateMatrix();
        ditches.setMatrixAt(ditch++, dummy.matrix);
      }
    }
  }
  ditches.instanceMatrix.needsUpdate = true;
  parent.add(ditches);

  // --- farmhouses with their roofs, set back from the line -----------------
  const farmWall = new THREE.MeshStandardMaterial({ color: 0xd6cbb4, roughness: 0.95 });
  const barnWall = new THREE.MeshStandardMaterial({ color: 0x7d5a42, roughness: 1 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3330, roughness: 0.9 });
  for (const fraction of [0.12, 0.31, 0.53, 0.72, 0.89]) {
    const side = fraction < 0.5 ? -1 : 1;
    const lateral = side * (54 + Math.random() * 36);
    const point = routePoint(fraction * ROUTE_LENGTH, lateral);
    const farm = new THREE.Group();
    farm.position.set(point.x, 0, point.z);
    farm.rotation.y = -point.theta + (Math.random() - 0.5) * 0.3;

    const body = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.4, 6.4), farmWall);
    body.position.y = 1.7;
    body.castShadow = true;
    farm.add(body);
    for (const slope of [-1, 1]) {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(5.4, 0.22, 6.8),
        roofMaterial
      );
      roof.position.set(slope * 2.2, 4.3, 0);
      roof.rotation.z = slope * 0.62;
      roof.castShadow = true;
      farm.add(roof);
    }

    const barn = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.8, 10), barnWall);
    barn.position.set(10, 1.4, 2);
    barn.castShadow = true;
    farm.add(barn);
    const barnRoof = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.24, 10.8),
      roofMaterial
    );
    barnRoof.position.set(10, 3.1, 2);
    barnRoof.rotation.z = 0.18;
    barnRoof.castShadow = true;
    farm.add(barnRoof);
    parent.add(farm);
  }

  // --- windmills on the skyline -------------------------------------------
  const towerMaterial = new THREE.MeshStandardMaterial({ color: 0xa89c86, roughness: 0.95 });
  const sailMaterial = new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0x3f4a52, roughness: 0.8 });
  for (const fraction of [0.17, 0.46, 0.78]) {
    const side = fraction < 0.5 ? -1 : 1;
    const point = routePoint(fraction * ROUTE_LENGTH, side * (300 + Math.random() * 80));
    const mill = new THREE.Group();
    mill.position.set(point.x, 0, point.z);
    mill.rotation.y = Math.random() * Math.PI;

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 4.0, 14, 10),
      towerMaterial
    );
    tower.position.y = 7;
    tower.castShadow = true;
    mill.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.0, 10), capMaterial);
    cap.position.y = 15.5;
    mill.add(cap);

    const sails = new THREE.Group();
    sails.position.set(0, 12.4, 4.3);
    for (let i = 0; i < 4; i++) {
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 9, 0.14), sailMaterial);
      sail.position.set(Math.cos((i * Math.PI) / 2) * 4.4, Math.sin((i * Math.PI) / 2) * 4.4, 0);
      sail.rotation.z = (i * Math.PI) / 2;
      sails.add(sail);
    }
    mill.add(sails);
    parent.add(mill);
  }

  // --- poplars along the paths, willows by the water ---------------------
  const poplarCount = 80;
  const poplarTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.2, 0.3, 9, 5),
    new THREE.MeshStandardMaterial({ color: 0x5e5244, roughness: 1 }),
    poplarCount
  );
  const poplarCrowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.5, 9.5, 7),
    new THREE.MeshStandardMaterial({ color: 0x4f7136, roughness: 1, flatShading: true }),
    poplarCount
  );
  for (let i = 0; i < poplarCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const along = (Math.floor(i / 2) + 0.5) * (ROUTE_LENGTH / (poplarCount / 2));
    const point = routePoint(along, side * (13 + Math.random() * 1.6));
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(point.x, 4.5, point.z);
    dummy.updateMatrix();
    poplarTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(point.x, 13.2, point.z);
    dummy.updateMatrix();
    poplarCrowns.setMatrixAt(i, dummy.matrix);
  }
  poplarTrunks.instanceMatrix.needsUpdate = true;
  poplarCrowns.instanceMatrix.needsUpdate = true;
  parent.add(poplarTrunks, poplarCrowns);

  const willowCount = 36;
  const willowTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.42, 5, 5),
    new THREE.MeshStandardMaterial({ color: 0x584c3c, roughness: 1 }),
    willowCount
  );
  const willowCrowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7d9550, roughness: 1, flatShading: true }),
    willowCount
  );
  for (let i = 0; i < willowCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const along = (Math.floor(i / 2) + 0.5) * (ROUTE_LENGTH / (willowCount / 2));
    const point = routePoint(along, side * (20 + Math.random() * 4));
    const radius = 3.2 + Math.random() * 1.6;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(point.x, 2.5, point.z);
    dummy.updateMatrix();
    willowTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(point.x, 5.4, point.z);
    dummy.scale.set(radius, radius * 0.8, radius);
    dummy.updateMatrix();
    willowCrowns.setMatrixAt(i, dummy.matrix);
  }
  willowTrunks.instanceMatrix.needsUpdate = true;
  willowCrowns.instanceMatrix.needsUpdate = true;
  parent.add(willowTrunks, willowCrowns);
}

// ---------------------------------------------------------------------------
// the year: what it leaves lying along the line
// ---------------------------------------------------------------------------

/// What the season leaves along the verges: the blossom of a spring day on the
/// grass, the drifts an autumn leaves in the cess, and the snow of winter
/// lying over the whole railway.
function buildSeasonDressing(parent, snowCovers = []) {
  const dressing = seasonLook().dressing;

  if (dressing === 'snow') {
    snowCovers.push(buildSnowCover(parent));
    return;
  }
  if (dressing === 'none') return;

  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const blossom = dressing === 'blossom';
  const count = 260;
  const petals = blossom
    ? [0xf3d6e4, 0xfbf3f6, 0xfff0b8, 0xe7f0d0]
    : [0xa8672c, 0xc28a3a, 0x8a5a24, 0xd8a94c];

  const clumps = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    count
  );

  for (let i = 0; i < count; i++) {
    // The blossom lies out on the verges, the leaves nearer the cess, each in
    // drifts rather than spread evenly down the line.
    const side = Math.random() < 0.5 ? -1 : 1;
    const lateral = side * (blossom ? 9 + Math.random() * 9 : 7.4 + Math.random() * 6);
    const point = routePoint(Math.random() * ROUTE_LENGTH, lateral);
    dummy.position.set(point.x, 0.14, point.z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(1, blossom ? 0.6 : 0.3, 1 + Math.random() * 0.7);
    dummy.updateMatrix();
    clumps.setMatrixAt(i, dummy.matrix);
    colour.setHex(petals[i % petals.length]);
    clumps.setColorAt(i, colour);
  }

  clumps.instanceMatrix.needsUpdate = true;
  if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;
  parent.add(clumps);
}

// ---------------------------------------------------------------------------
// the district going up
// ---------------------------------------------------------------------------

/// The new district at the edge of town, on the side away from the platforms:
/// a road along it, plots of terraced houses, and one plot under the works —
/// hoardings, a tower crane, a site hut and the earthworks — with the site's
/// lorries working up and down the road and the roadworks holding the traffic.
///
/// `state` is how far the works have got: the plot being built on, and the
/// stage within that plot. A plot finished on an earlier visit stands
/// finished, the one under the works is as far as the stage has got, and the
/// rest are still fields waiting for the works.
function buildDistrict(parent, state) {
  const group = new THREE.Group();
  // It is raised in the open country between the tunnel and the viaduct, out
  // on the side away from the platforms, where there is room for a district
  // and it is seen from the cab as the train comes over the ridge.
  const at = (LANDMARKS.tunnel.to + LANDMARKS.viaduct.from) / 2;
  const origin = routePoint(at, 96);
  group.position.set(origin.x, 0.02, origin.z);
  group.rotation.y = -origin.theta;
  parent.add(group);

  // The houses stand beyond the footway, faced in brick with a gable roof.
  const HOUSE_X = 10.9;
  const SPAN = 260;
  const PLOT_SPAN = 84;

  const tarmac = new THREE.MeshStandardMaterial({ color: 0x45484c, roughness: 0.95 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xb6b3aa, roughness: 0.9 });
  const footway = new THREE.MeshStandardMaterial({ color: 0xa9a49a, roughness: 0.95 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xdfdacb, roughness: 0.9 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x2f5f8a, roughness: 0.85 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0xc9a878, roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb0aca4, roughness: 0.95 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9a5a44, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a443e, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1b2530,
    roughness: 0.25,
    metalness: 0.3
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2f4a6a, roughness: 0.8 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x6b5641, roughness: 1 });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xdfb21f,
    roughness: 0.6,
    metalness: 0.2
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x6e7780,
    roughness: 0.5,
    metalness: 0.5
  });
  const hutMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.85 });
  const storeMat = new THREE.MeshStandardMaterial({ color: 0x2f5a8a, roughness: 0.85 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xd2401f, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x365a30, roughness: 1 });
  const scaffoldMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    roughness: 0.5,
    metalness: 0.4
  });
  const paint = [0x2f4a6b, 0x8a2c2c, 0xb0b4b8, 0x2f5d3f];

  // A car standing on the road, its length along the line and its nose at -z.
  const standingCar = (z, colour) => {
    const model = buildCar({ colour });
    model.group.position.set(-4.9, 0, z);
    group.add(model.group);
  };

  // --- the gable roof, two slopes meeting over the middle of the house -----
  const raiseRoof = (node, z) => {
    for (const side of [-1, 1]) {
      const slope = place(
        node, 5.6, 0.3, 12.6, HOUSE_X + side * 2.2, 6.8, z, roofMat
      );
      slope.rotation.z = -side * 0.58;
    }
  };

  // --- one house of the terrace, as far as the works have got on it ---------
  const raiseHouse = (node, z, stage) => {
    place(node, 10.4, 0.16, 13.2, HOUSE_X, 0.1, z, concreteMat);

    if (stage === 1) {
      // The frame: the posts of the two long walls and the beams over them.
      for (const across of [-4.4, 4.4]) {
        for (const along of [-5.2, 0, 5.2]) {
          place(node, 0.26, 3.6, 0.26, HOUSE_X + across, 1.9, z + along, timberMat);
        }
      }
      for (const across of [-4.4, 0, 4.4]) {
        place(node, 0.18, 0.18, 11.4, HOUSE_X + across, 3.75, z, timberMat);
      }
      return;
    }

    // The brickwork goes up, and the scaffold stands against the front.
    if (stage >= 2) {
      place(node, 9, 5.4, 12, HOUSE_X, 2.8, z, brickMat);
    }

    if (stage === 2) {
      for (const along of [-4.6, 0, 4.6]) {
        place(node, 0.14, 6, 0.14, HOUSE_X - 5.2, 3.1, z + along, scaffoldMat);
      }
      place(node, 0.14, 0.14, 10.4, HOUSE_X - 5.2, 5.6, z, scaffoldMat);
      // The roof has gone on the first house of the terrace.
      if (z === -28) raiseRoof(node, z);
      return;
    }

    // Finished: the roof, the door and the windows over it.
    raiseRoof(node, z);
    for (const along of [-2.4, 2.4]) {
      place(node, 0.12, 1.4, 3, HOUSE_X - 4.55, 3.9, z + along, glassMat);
    }
    place(node, 0.16, 2.2, 1.3, HOUSE_X - 4.55, 1.1, z, doorMat);
  };

  // --- the earthworks: the topsoil stripped, the footings pegged out --------
  const raiseEarthworks = (node) => {
    place(node, 9.4, 0.14, 76, HOUSE_X, 0.08, 0, soilMat);

    const heap = new THREE.IcosahedronGeometry(1, 0);
    for (const [x, z, sx, sy, sz] of [
      [7.4, -19, 3.4, 1.5, 4.2],
      [13.8, 6, 4, 1.8, 3.6],
      [8.2, 25, 2.8, 1.2, 3.2],
      [14.2, -32, 3.2, 1.4, 3]
    ]) {
      const mound = new THREE.Mesh(heap, soilMat);
      mound.position.set(x, 0.5, z);
      mound.scale.set(sx, sy, sz);
      node.add(mound);
    }

    for (const offset of [-28, 0, 28]) {
      for (const across of [-4.6, 4.6]) {
        place(node, 0.12, 0.7, 0.12, HOUSE_X + across, 0.4, offset, whiteMat);
      }
    }

    // The digger cutting the footings, and its arm reaching down to the spoil.
    const machine = new THREE.Group();
    machine.position.set(7.6, 0, -8);
    machine.rotation.y = 0.7;
    node.add(machine);
    for (const across of [-0.8, 0.8]) {
      place(machine, 0.7, 0.8, 3.4, across, 0.4, 0, steelMat);
    }
    place(machine, 2.2, 1.1, 2.4, 0, 1.3, -0.2, yellowMat);
    place(machine, 1.1, 1.3, 1.1, -0.5, 2.3, -0.4, yellowMat);
    const arm = place(machine, 0.45, 0.45, 3.6, 0.7, 2, 2, yellowMat);
    arm.rotation.x = 0.55;
    place(machine, 1, 0.8, 0.9, 1.3, 1.1, 3.4, steelMat);
  };

  // --- the works themselves: hoardings, crane, hut and materials ------------
  const raiseWorks = (node) => {
    // The hoardings round the site, with the gate the lorries come in by.
    place(node, 0.14, 2.2, 58, 2.1, 1.1, -9, boardMat);
    place(node, 0.2, 0.5, 58, 2.1, 2.35, -9, bandMat);
    place(node, 0.14, 2.2, 10, 2.1, 1.1, 33, boardMat);
    place(node, 0.2, 0.5, 10, 2.1, 2.35, 33, bandMat);
    for (const z of [20, 28]) {
      place(node, 0.22, 2.6, 0.22, 2.1, 1.3, z, whiteMat);
    }
    place(node, 0.16, 0.16, 7.4, 2.1, 1.05, 24, coneMat);

    // The site hut, the store beside it and the materials waiting to go in.
    place(node, 6.2, 2.6, 2.8, 5.8, 1.35, 40, hutMat);
    place(node, 6.4, 0.24, 3, 5.8, 2.75, 40, roofMat);
    place(node, 0.9, 1.9, 0.12, 5, 1, 41.45, doorMat);
    place(node, 1.6, 0.8, 0.1, 7.6, 1.7, 41.45, glassMat);
    place(node, 4.4, 2.4, 2.4, 9.6, 1.2, 42, storeMat);

    for (const z of [-24, -21.4]) {
      place(node, 1.4, 1.1, 1.4, 4, 0.7, z, brickMat);
    }
    place(node, 2.2, 0.9, 2.2, 4.2, 1.8, -22.7, boardMat);

    // The tower crane, its jib slewing over the houses it is raising.
    place(node, 3.4, 0.6, 3.4, 17.8, 0.3, -26, concreteMat);
    place(node, 1.3, 25, 1.3, 17.8, 12.8, -26, yellowMat);

    const craneJib = new THREE.Group();
    craneJib.position.set(17.8, 25.4, -26);
    // It starts swung round over the houses, and slews from there.
    craneJib.rotation.y = 2.6;
    node.add(craneJib);
    place(craneJib, 1, 0.9, 21, 0, 0, -9.5, yellowMat);
    place(craneJib, 1, 0.9, 7, 0, 0, 3.5, yellowMat);
    place(craneJib, 2, 1.4, 2.4, 0, -0.7, 6.6, concreteMat);
    place(craneJib, 1.3, 1.2, 1.6, 0, 1.1, 0.6, steelMat);
    // The hoist rope and the hook, hanging over the houses.
    place(craneJib, 0.07, 13, 0.07, 0, -6.5, -14, steelMat);
    place(craneJib, 0.9, 0.8, 0.9, 0, -13.3, -14, steelMat);
    return craneJib;
  };

  // --- the road along the district, its kerbs and its footway --------------
  place(group, 6.4, 0.1, SPAN, -3.4, 0.05, 0, tarmac);
  place(group, 0.34, 0.12, SPAN, -6.75, 0.06, 0, kerbMat);
  place(group, 0.34, 0.12, SPAN, -0.05, 0.06, 0, kerbMat);
  place(group, 1.9, 0.1, SPAN, 0.9, 0.05, 0, footway);

  // --- the plots, one after another along the road -------------------------
  let jib = null;
  for (let index = 0; index < PLOTS; index++) {
    const node = new THREE.Group();
    node.position.set(0, 0, (index - 1) * PLOT_SPAN);
    group.add(node);

    const live = index === state.plot;
    // A plot finished on an earlier visit stands finished; the one under the
    // works is as far as the stage has got; the rest are still fields.
    const stage = index < state.plot ? STAGES - 1 : live ? state.stage : -1;

    if (stage < 0) {
      // A field waiting for the works: a hedge along the road, and a board
      // standing where the houses will come.
      place(node, 0.6, 1, 78, 1.9, 0.5, 0, hedgeMat);
      for (const z of [-2.2, 2.2]) {
        place(node, 0.1, 1.4, 0.1, 3.2, 0.7, z, timberMat);
      }
      place(node, 0.1, 1.4, 5, 3.2, 1.7, 0, boardMat);
      continue;
    }

    if (stage === 0) raiseEarthworks(node);
    for (const offset of [-28, 0, 28]) raiseHouse(node, offset, stage);
    if (live) jib = raiseWorks(node);
  }

  // --- the roadworks, holding the traffic ---------------------------------
  // The far lane is opened up and coned off, and the traffic is held at the
  // board while the works are on.
  const worksZ = 64;
  place(group, 1.7, 0.14, 26, -4.9, 0.09, worksZ, soilMat);

  const markerGeo = new THREE.ConeGeometry(0.3, 0.8, 8);
  for (let i = 0; i < 6; i++) {
    const marker = new THREE.Mesh(markerGeo, coneMat);
    marker.position.set(-4.9, 0.45, worksZ + 14 - i * 4.4);
    group.add(marker);
  }
  place(group, 2.8, 0.5, 0.18, -4.9, 1.15, worksZ + 16.4, whiteMat);
  for (const across of [-1, 1]) {
    place(group, 0.2, 0.9, 0.2, -4.9 + across, 0.6, worksZ + 16.4, coneMat);
  }

  // The cars held at the cones, waiting for the lane to be back.
  standingCar(worksZ + 21, paint[0]);
  standingCar(worksZ + 27, paint[1]);

  // --- the site's lorries, coming and going along the road -----------------
  const lorries = [];
  const lorry = (z, colour) => {
    const model = buildLorry({ colour });
    model.group.position.set(-1.9, 0, z);
    // The near lane runs one way, so every lorry faces up the road.
    model.group.rotation.y = Math.PI;
    group.add(model.group);
    lorries.push({ node: model.group, z, speed: 7 });
  };
  lorry(-60, paint[2]);
  lorry(90, paint[3]);

  return {
    /// The site works on with the line: the lorries run up the road past the
    /// works, and the crane slews slowly over the houses it is raising.
    update(dt) {
      for (const entry of lorries) {
        entry.z += entry.speed * dt;
        if (entry.z > SPAN / 2) entry.z = -SPAN / 2;
        entry.node.position.z = entry.z;
      }
      if (jib) jib.rotation.y += dt * 0.06;
    }
  };
}

// ---------------------------------------------------------------------------
// the world
// ---------------------------------------------------------------------------

export function buildWorld(root, time, weather) {
  // Every line keeps its own dressing, hung on the platforms as it is built.
  dressings.length = 0;
  const world = new THREE.Group();
  root.add(world);
  // The goods yards, each with the crane that works the load over the wagon.
  const yards = [];

  const sky = buildSky(time);
  root.add(sky);

  const middle = routeAt(ROUTE_LENGTH / 2);

  // --- ground -------------------------------------------------------------
  const grassTexture = speckle({
    base: '#5d8a41',
    spots: ['#6c9c4b', '#4d7834', '#7cab5c', '#456b2f'],
    density: 2400,
    repeatX: 150,
    repeatY: 150
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(5200, 5200),
    new THREE.MeshStandardMaterial({
      map: grassTexture,
      roughness: 1,
      color: seasonLook().ground
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(middle.x, -0.06, middle.z);
  world.add(ground);
  ground.receiveShadow = true;

  // --- the polder: fields, ditches, farms, mills and the paths -----------
  buildPolder(world);

  // --- permanent way and overhead line, laid along the curve --------------
  buildPermanentWay(world);
  buildCatenary(world);

  // --- trees --------------------------------------------------------------
  const dummy = new THREE.Object3D();
  const treeCount = 300;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.17, 0.26, 3, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b4f36, roughness: 1 }),
    treeCount
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    treeCount
  );
  const crownColour = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const leftSide = Math.random() < 0.5;
    const lateral = leftSide
      ? -(60 + Math.random() * 110)
      : 62 + Math.random() * 110;
    const point = routePoint(Math.random() * ROUTE_LENGTH, lateral);
    const radius = 1.7 + Math.random() * 1.5;

    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(point.x, 1.5, point.z);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const full = seasonLook().crown.scale;
    dummy.position.set(point.x, 3 + radius * 0.6 * full, point.z);
    dummy.scale.set(radius, radius * 0.92 * full, radius);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    crowns.setColorAt(i, seasonCrown(crownColour));
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  world.add(trunks, crowns);

  // --- distant hills ------------------------------------------------------
  const hillCount = 26;
  const hills = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 6),
    new THREE.MeshStandardMaterial({ color: 0x4a6b45, roughness: 1, flatShading: true }),
    hillCount
  );
  for (let i = 0; i < hillCount; i++) {
    const leftSide = i % 2 === 0;
    const lateral = leftSide
      ? -(170 + Math.random() * 220)
      : 200 + Math.random() * 220;
    const point = routePoint((i / hillCount) * ROUTE_LENGTH + Math.random() * 90, lateral);
    const radius = 120 + Math.random() * 90;
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(point.x, -34, point.z);
    dummy.scale.set(radius, 42 + Math.random() * 34, radius);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
  }
  hills.instanceMatrix.needsUpdate = true;
  world.add(hills);

  // --- shared station materials ------------------------------------------
  const shared = {
    platformMat: new THREE.MeshStandardMaterial({ color: 0xa8a49b, roughness: 0.95 }),
    stripeMat: new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.8 }),
    canopyMat: new THREE.MeshStandardMaterial({ color: 0x2f3a49, roughness: 0.8 }),
    postMat: new THREE.MeshStandardMaterial({ color: 0x556471, roughness: 0.6, metalness: 0.4 }),
    brickMat: new THREE.MeshStandardMaterial({ color: 0x8c4a38, roughness: 0.95 }),
    slateMat: new THREE.MeshStandardMaterial({ color: 0x3c4550, roughness: 0.9 }),
    lampGeo: new THREE.SphereGeometry(0.16, 10, 8),
    lampMat: new THREE.MeshStandardMaterial({
      color: 0xfff2c4,
      emissive: 0xffe9a8,
      emissiveIntensity: 1.4,
      roughness: 0.4
    }),
    signalBody: new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.7 }),
    lampGlowMat: new THREE.MeshBasicMaterial({
      color: 0xffdf9a,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  };

  // The pools of lamplight, which are only shown after dark.
  const lampGlow = new THREE.Group();
  lampGlow.visible = false;
  world.add(lampGlow);
  shared.lampGlow = lampGlow;

  for (const station of STATIONS) {
    buildStation(world, station, shared);
  }

  // The throat where the roads of the line are joined by their points, so the
  // line is one connected railway rather than three roads running side by side.
  buildWissels(world, 96, shared);

  // The Schiphol line has its own junction north of Breukelen, where a single
  // lead diverges off the running line.
  if (lineId() === 'veluwe') buildJunction(world, 1060, shared);

  // A freight working calls at the goods yards: a dock to pull alongside,
  // a crane over the wagon and a stack of the cargo waiting beside it.
  if (working === 'freight') {
    for (const yard of STATIONS) yards.push(buildYard(world, yard, shared));
  }

  // The town the line runs through: streets, terraces, blocks, shops and a
  // park, laid beside every station on the side away from the platforms.
  buildTown(world);

  // The new district going up beyond the town, a stage further on with every
  // visit, with the works and the site's own lorries about it.
  const district = buildDistrict(world, districtState());

  // The country the line runs through, and the terminus it starts from: the
  // Utrecht trainshed stands over the head of every line, because every service
  // is taken over at Utrecht.
  buildLineside(world);
  buildUtrecht(world, shared);
  // The throat out of Utrecht: the pointwork where the two roads part. It is
  // set for the road the run is booked on — the one picked on the opening
  // card — and the other road leaves the station here on its own viaduct.
  // The throat is set for the road the run is booked on, and the road the run
  // is not on leaves on the viaduct, named for the line it runs to.
  const road = lineId();
  const junctions = [
    buildUtrechtJunction(world, 400, shared, {
      own: road === 'veluwe' ? 'SCHIPHOL' : road === 'zandvoort' ? 'ZANDVOORT' : 'BAARN',
      branch:
        road === 'veluwe' ? 'ZANDVOORT' : road === 'zandvoort' ? 'BAARN' : 'ZANDVOORT'
    })
  ];
  for (const junction of junctions) junction.setRoad(0);

  // The small things that make a line read as a railway.
  buildLinesideFurniture(world);

  // --- landmarks: the tunnel, the viaduct and the level crossing ---------
  buildTunnel(world, LANDMARKS.tunnel.from, LANDMARKS.tunnel.to);
  buildViaduct(world, LANDMARKS.viaduct.from, LANDMARKS.viaduct.to);
  // The new line's own river, which it crosses on its girder bridge.
  const bridge = LANDMARKS.bridge
    ? buildGirderBridge(world, LANDMARKS.bridge.from, LANDMARKS.bridge.to)
    : null;
  const crossing = buildCrossing(world, LANDMARKS.crossing.at);

  // Snow settles over the whole line when the day turns to it, and the leaves
  // of an autumn day blow across it.
  // The winter: the snow lies over the line, the drifts lie across the
  // four-foot, and the plough on the unit takes them out. Every layer of snow
  // is kept, so the crew can clear a platform the train has left behind it.
  const snowCovers = [];
  if (weather && weather.id === 'snow') snowCovers.push(buildSnowCover(world));
  const plough = weather && weather.id === 'snow' ? buildDrifts(world) : null;
  // And the tractors working the fields beside the line.
  const tractors = buildTractors(world);
  if (weather && weather.id === 'leaf') buildLeafCover(world);

  // And what the year itself leaves lying along it: blossom, drifts or snow.
  buildSeasonDressing(world, snowCovers);

  // Past the terminus the line trails into the depot.
  buildDepot(world);

  // The river the viaduct crosses, running across the line under it, with
  // the meadows either side of the water.
  const riverPoint = routeAt((LANDMARKS.viaduct.from + LANDMARKS.viaduct.to) / 2);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(620, 48),
    new THREE.MeshStandardMaterial({
      color: 0x4b7e93,
      roughness: 0.3,
      metalness: 0.35
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(riverPoint.x, -0.02, riverPoint.z);
  world.add(water);

  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const bank = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ color: 0x54703f, roughness: 1, flatShading: true })
      );
      bank.position.set(
        riverPoint.x + (Math.random() - 0.5) * 480,
        0.3,
        riverPoint.z + side * (26 + Math.random() * 8)
      );
      bank.scale.set(6 + Math.random() * 8, 1.6 + Math.random() * 1.6, 4 + Math.random() * 4);
      world.add(bank);
    }
  }

  // Amsterdam Zuid is reached from the forecourt by a glazed footbridge over
  // the line; Bilthoven by its own timber one.
  if (lineId() === 'veluwe') buildFootbridge(world, 2020, true);
  else buildFootbridge(world, 520);

  // The racing circuit in the dunes beside Zandvoort aan Zee, with its cars
  // going round it, and the aircraft working the airport beside Schiphol.
  const circuit = lineId() === 'zandvoort' ? buildCircuit(2560) : null;
  if (circuit) world.add(circuit.group);
  const aircraft = lineId() === 'veluwe' ? buildAircraft(2460) : null;
  if (aircraft) world.add(aircraft.group);

  // --- signals ------------------------------------------------------------
  const signals = SIGNAL_AT.map((at) => buildSignal(world, at, shared));

  // --- distant boards, set back from each signal --------------------------
  const distants = SIGNAL_AT.map((at) => buildDistant(world, at, shared));

  // --- speed restrictions -------------------------------------------------
  const restrictions = SPEED_RESTRICTIONS.map((entry) =>
    buildSpeedRestriction(world, entry, shared)
  );

  // --- buffer stop at the end of the line ---------------------------------
  const bufferGroup = new THREE.Group();
  const bufferPoint = routePoint(BUFFER_STOP_AT);
  bufferGroup.position.set(bufferPoint.x, bufferPoint.y, bufferPoint.z);
  bufferGroup.rotation.y = -bufferPoint.theta;
  world.add(bufferGroup);
  const bufferBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.2, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.8 })
  );
  bufferBody.position.y = 0.9;
  bufferGroup.add(bufferBody);
  const bufferBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.34, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xcc2b1f, roughness: 0.7 })
  );
  bufferBar.position.set(0, 1.55, 0.65);
  bufferGroup.add(bufferBar);

  return {
    sky,
    signals,
    distants,
    restrictions,
    lampGlow,
    landmarks: LANDMARKS,
    depot: DEPOT,
    crossing,
    bridge,
    district,
    junctions,
    plough,
    snow: snowCovers,
    tractors,
    circuit,
    aircraft,
    yards
  };
}
