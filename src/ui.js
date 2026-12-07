// The interface layer: the readouts in the corners and the full-screen cards.
//
// Everything here is DOM. The cab's own buttons live in the 3D scene, so this
// layer is deliberately transparent to touch apart from the cards, which is
// what lets a tap fall through to the canvas and reach a control in the cab.

import { registerIcons } from './icons.js';
import { TIMES, EVENTS } from './world.js';
import { UNITS, unitById } from './units.js';
import { lineName } from './route.js';
import { buildLineMap } from './map.js';

/// A time on the clock, from seconds after midnight: 09:00.
function clockFace(seconds) {
  const total = ((Math.round(seconds) % 86400) + 86400) % 86400;
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}`;
}

/// The far end of the line being worked, which is where its services go.
function lineEnd() {
  const parts = lineName().split('–');
  return (parts[parts.length - 1] || 'Baarn').trim();
}

const timeName = (id) =>
  (TIMES.find((entry) => entry.id === id) || TIMES[0]).name;

/// The day's event a working books, which is chosen with the service.
const eventOf = (id) => EVENTS.find((entry) => entry.id === id) || null;

/// Builds the overlay and hands back the elements the game updates.
///
/// `stations` is the route in order, which becomes the little line diagram
/// along the top: the bay it is run out of, the stops, and the train's place
/// among them. `lines` is the day's working, which the opening screen lists
/// as the departures to take charge of.
export function buildHUD(stations, lines) {
  const host = document.getElementById('hud');

  const root = document.createElement('div');
  root.className = 'sr-hud';
  host.appendChild(root);

  const make = (tag, className, parent, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    (parent || root).appendChild(element);
    return element;
  };

  // --- top left: who we are -----------------------------------------------
  // The button that puts the desk away and leaves the line on its own: a
  // second press brings the readouts and the buttons back.
  const cleanButton = make('button', 'sr-clean-button');
  cleanButton.type = 'button';
  cleanButton.setAttribute('aria-label', 'Hide the buttons');
  cleanButton.title = 'Hide the buttons';

  const brand = make('div', 'sr-brand');
  make('div', 'sr-brand-title', brand, 'SOEST RAILWAY');
  const brandSub = make(
    'div',
    'sr-brand-sub',
    brand,
    'Sprinter · Utrecht – Baarn'
  );
  const clock = make('div', 'sr-brand-clock', brand, '09:00:00');

  const lamps = make('div', 'sr-lamps');
  const lamp = (label) => {
    const chip = make('div', 'sr-chip', lamps);
    const dot = make('span', 'sr-chip-dot', chip);
    const text = make('span', 'sr-chip-text', chip, label);
    return { chip, dot, text };
  };
  const lampDoors = lamp('DOORS');
  const lampAws = lamp('AWS');
  const lampLights = lamp('LIGHTS');
  const lampWipers = lamp('WIPERS');
  const lampEmergency = lamp('EMERGENCY');
  // The aspect of the distant board in view, named while it is there.
  const lampDistant = lamp('DISTANT');
  // The guard's whistle, which is only a whistle once it has been given.
  const lampGuard = lamp('GUARD');

  // --- top centre: the line diagram ---------------------------------------
  const route = make('div', 'sr-route');
  make('div', 'sr-route-line', route);

  const routeStops = [];
  const lastAt = stations[stations.length - 1].at;
  stations.forEach((station, index) => {
    const stop = make('div', 'sr-route-stop', route);
    stop.style.left = `${8 + (station.at / lastAt) * 84}%`;
    // Every other name sits a little lower, so two long names side by side do
    // not run into one another along the diagram.
    if (index % 2 === 1) stop.classList.add('sr-route-stop-low');
    const dot = make('span', 'sr-route-dot', stop);
    make('span', 'sr-route-name', stop, station.name);
    routeStops.push(dot);
  });
  const routeMarker = make('div', 'sr-route-marker', route);

  // --- top right: score ---------------------------------------------------
  const score = make('div', 'sr-score');
  const scoreValue = make('div', 'sr-score-value', score, '0');
  make('div', 'sr-score-label', score, 'SCORE');

  // --- top: the next signal, read off the desk ---------------------------
  // The colour-light the train is coming up to: its aspect as a lamp, the
  // board's number and the distance counting down to it.
  const signal = make('div', 'sr-signal');
  const signalLamp = make('span', 'sr-signal-lamp', signal);
  const signalRead = make('div', 'sr-signal-read', signal);
  const signalNumber = make('div', 'sr-signal-number', signalRead, 'SIGNAL —');
  const signalDistance = make('div', 'sr-signal-distance', signalRead, '');

  // --- bottom left: speed and the brake / power bars ----------------------
  const speedo = make('div', 'sr-speedo');
  const speedRow = make('div', 'sr-speed-row', speedo);
  const speedValue = make('div', 'sr-speed-value', speedRow, '0');
  make('div', 'sr-speed-unit', speedRow, 'mph');

  const bars = make('div', 'sr-bars', speedo);
  const powerBar = make('div', 'sr-bar', bars);
  powerBar.appendChild(make('div', 'sr-bar-fill sr-bar-power'));
  const powerLabel = make('div', 'sr-bar-label', powerBar, 'POWER');
  const brakeBar = make('div', 'sr-bar', bars);
  brakeBar.appendChild(make('div', 'sr-bar-fill sr-bar-brake'));
  const brakeLabel = make('div', 'sr-bar-label', brakeBar, 'BRAKE');

  // The speed restriction in force, so the driver can see what applies.
  const limit = make('div', 'sr-limit', speedo);
  make('span', 'sr-limit-kicker', limit, 'LIMIT');
  const limitValue = make('span', 'sr-limit-value', limit, '—');

  // The gradient under the wheels, which is what the controller has to work
  // against.
  const gradient = make('div', 'sr-limit', speedo);
  make('span', 'sr-limit-kicker', gradient, 'GRADIENT');
  const gradientValue = make('span', 'sr-gradient-value', gradient, 'level');

  // The most the curve the unit is in will take, which is what it has to be
  // brought down to before the wheels are lifted off the rails.
  const curve = make('div', 'sr-limit', speedo);
  make('span', 'sr-limit-kicker', curve, 'CURVE');
  const curveValue = make('span', 'sr-limit-value', curve, 'straight');

  // The traction current the unit is drawing from the line.
  // The right-away, beside the speedometer: green once the platform is worked
  // and the guard has given it, amber while he is out walking the train, and out
  // at the terminus.
  const rightAway = make('div', 'sr-right-away', speedo);
  const rightAwayLamp = make('span', 'sr-right-away-lamp', rightAway);
  const rightAwayWords = make('span', 'sr-right-away-words', rightAway, 'Not ready');

  const current = make('div', 'sr-limit', speedo);
  make('span', 'sr-limit-kicker', current, 'CURRENT');
  const currentValue = make('span', 'sr-current-value', current, '0 A');

  // --- bottom right: the next stop ---------------------------------------
  const next = make('div', 'sr-next');
  make('div', 'sr-next-kicker', next, 'Next stop');
  const nextName = make('div', 'sr-next-name', next, '—');
  const nextPlatform = make('div', 'sr-next-platform', next, '');
  const nextDistance = make('div', 'sr-next-distance', next, '');
  // What the day has thrown in, named while it still matters.
  const nextDisruption = make('div', 'sr-next-disruption', next, '');
  const nextDue = make('div', 'sr-next-due', next, '');
  // The day's event, named on the card beside the stop it is being held at.
  const nextEvent = make('div', 'sr-next-event', next, '');
  // The weather the run is given, so the driver knows what is coming.
  const nextWeather = make('div', 'sr-next-weather', next, '');
  // The goods workings, and where each of them is.
  const nextFreight = make('div', 'sr-next-freight', next, '');
  // The road the box has given the goods working.
  const nextGoodsRoad = make('div', 'sr-next-goods', next, '');
  // The ground frame at the yard ahead, and which road its points lie for.
  const nextFrameRoad = make('div', 'sr-next-goods sr-next-frame', next, '');
  // The banker, named while it is waiting at the bank or on the back of the
  // train pushing.
  const nextBanker = make('div', 'sr-next-freight sr-next-banker', next, '');
  // The river the line crosses on its girder bridge, named as it comes up.
  const nextBridge = make('div', 'sr-next-disruption', next, '');

  // The station's voice: the Dutch line over the English one, read under the
  // next stop while it is being said.
  const announce = make('div', 'sr-announce', root, '');
  announce.style.display = 'none';
  const announceNl = make('div', 'sr-announce-nl', announce, '');
  const announceEn = make('div', 'sr-announce-en', announce, '');

  // Swapping the camera: from outside the cab its desk is out of reach, so the
  // way back has to be a control on screen.
  registerIcons([
    'video',
    'arrow-left',
    'house',
    'gauge',
    'map',
    'camera',
    'sliders',
    'eye',
    'maximize',
    'lock',
    'speaker',
    'chevron-left',
    'chevron-right',
    'chevron-up',
    'chevron-down',
    'aperture',
    'zoom-in',
    'zoom-out',
    'arrow-up',
    'arrow-down',
    'pause',
    'eye-off',
    'eye',
    'phone',
    'notebook-pen'
  ]);
  // The way out of the run on a screen with no keyboard: the pause card is
  // one press away from the desk.
  const pauseButton = make('button', 'sr-view-button sr-pause-button', next, '');
  pauseButton.type = 'button';
  pauseButton.setAttribute('aria-label', 'Pause');
  pauseButton.title = 'Pause';
  make('span', 'sr-view-label', pauseButton, 'Pause');

  const viewButton = make('button', 'sr-view-button', next, '');
  viewButton.type = 'button';
  viewButton.setAttribute('aria-label', 'Outside view');
  viewButton.title = 'Outside view';
  // The button says what it does, not only the picture on it.
  const viewLabel = make('span', 'sr-view-label', viewButton, 'Outside view');

  // The way the train is being worked: standard, speed, climbing or eco.
  const modeButton = make('button', 'sr-view-button sr-mode-button', next, '');
  modeButton.type = 'button';
  modeButton.setAttribute('aria-label', 'Driving mode');
  modeButton.title = 'Driving mode';
  const modeLabel = make('span', 'sr-view-label', modeButton, 'Mode · Standard');

  // Back to the home screen, from wherever the run has got to.
  const homeButton = make('button', 'sr-view-button sr-home-button', next, '');
  homeButton.type = 'button';
  homeButton.setAttribute('aria-label', 'Back to the home screen');
  homeButton.title = 'Home';
  make('span', 'sr-view-label', homeButton, 'Home');

  // The camera, within reach of the driver rather than only from the pause
  // card: the picture is composed straight from the cab.
  const cameraButton = make('button', 'sr-view-button sr-camera-button', next, '');
  cameraButton.type = 'button';
  cameraButton.setAttribute('aria-label', 'Frame a picture');
  cameraButton.title = 'Camera';
  make('span', 'sr-view-label', cameraButton, 'Camera');

  // The map of the line, unfolded over the picture: the line, every stop on
  // it, the train being driven and every other unit working it. It sits under
  // the speed readouts, where it stays on screen in every kind of run.
  // The day's departures, opened from a card of its own beside the map.
  const departuresButton = make(
    'button',
    'sr-view-button sr-departures-button',
    speedo,
    ''
  );
  departuresButton.type = 'button';
  departuresButton.setAttribute('aria-label', 'Cab departures');
  departuresButton.title = 'Cab departures';
  make('span', 'sr-view-label', departuresButton, 'Departures');

  const mapButton = make('button', 'sr-view-button sr-map-button', speedo, '');
  mapButton.type = 'button';
  mapButton.setAttribute('aria-label', 'Map of the line');
  mapButton.title = 'Map of the line';
  make('span', 'sr-view-label', mapButton, 'Map');

  const map = buildLineMap(stations, lineName());
  root.appendChild(map.element);

  // The day's card, which the event days keep: the historical workings of
  // the day, a photograph of one of them at the platform, and the saloon of
  // the old stock walked through. It is only on screen on an event day.
  const driverButton = make('button', 'sr-view-button sr-driver-button', next, '');
  driverButton.type = 'button';
  driverButton.setAttribute('aria-label', "The day's card");
  driverButton.title = "The day's card";
  make('span', 'sr-view-label', driverButton, "Day's card");
  driverButton.style.display = 'none';

  // The guard's panel, which is the conductor's own desk in the saloon.
  const guardButton = make('button', 'sr-view-button sr-guard-button', next, '');
  guardButton.type = 'button';
  guardButton.setAttribute('aria-label', "The guard's panel");
  guardButton.title = "The guard's panel";
  make('span', 'sr-view-label', guardButton, 'Guard');

  // The lineside ground frame at the goods yard: the driver works the points
  // there by hand before drawing in. It belongs to a freight working alone.
  const groundFrameButton = make('button', 'sr-view-button sr-frame-button', next, '');
  groundFrameButton.type = 'button';
  groundFrameButton.setAttribute('aria-label', 'Work the yard points');
  groundFrameButton.title = 'Work the yard points';
  make('span', 'sr-view-label', groundFrameButton, 'Yard points');
  groundFrameButton.style.display = 'none';

  // The connection the guard is holding for, with its countdown.
  const nextConnection = make('div', 'sr-next-connection', next, '');

  // The guard, and where he is on the platform while he walks the train.
  const nextGuard = make('div', 'sr-next-guard', next, '');

  // The waiting crowd, and how many of them are aboard.
  const nextPassengers = make('div', 'sr-next-passengers', next, '');

  // --- the signaller's radio: a call from the box, answered on the radio ---
  const radio = make('div', 'sr-radio', root);
  make('div', 'sr-radio-kicker', radio, 'Signaller · radio');
  const radioCall = make('div', 'sr-radio-call', radio, '');
  const radioButton = make('button', 'sr-radio-button', radio, '');
  radioButton.type = 'button';
  radioButton.setAttribute('aria-label', 'Answer the signaller on the radio');
  make('span', 'sr-radio-answer', radioButton, 'Answer');
  make('span', 'sr-radio-key', radioButton, 'R');

  // --- centre: transient messages and the persistent warning -------------
  const message = make('div', 'sr-message', root, '');
  const warning = make('div', 'sr-warning', root, '');
  // The red warning a speed restriction raises once the train is over it.
  const overspeed = make('div', 'sr-overspeed', root, '');
  // Hovering a control in the cab: what it does, beside the pointer.
  const tooltip = make('div', 'sr-tooltip', root, '');

  // In the outside view the desk is out of reach, so its controls move onto
  // the screen: every button on it, and the power and the brake, which are
  // held rather than tapped.
  const drive = make('div', 'sr-drive', root);
  const driveButton = (label, className) => {
    const button = make('button', `sr-drive-button ${className}`, drive);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    make('span', 'sr-drive-label', button, label);
    return button;
  };

  const powerButton = driveButton('POWER', 'sr-drive-power');
  const driveButtons = {};
  for (const spec of [
    { id: 'headlights', label: 'HEAD' },
    { id: 'wipers', label: 'WIPER' },
    { id: 'cablight', label: 'CAB' },
    { id: 'doors', label: 'DOORS' },
    { id: 'aws', label: 'AWS' },
    { id: 'horn', label: 'HORN' },
    { id: 'guard', label: 'GUARD' },
    { id: 'emergency', label: 'EMERG' },
    { id: 'reverser', label: 'REVERSER' }
  ]) {
    driveButtons[spec.id] = driveButton(spec.label, `sr-drive-${spec.id}`);
  }
  const brakeButton = driveButton('BRAKE', 'sr-drive-brake');

  // --- the free drive: a corner panel with the run, the speed and the place
  const free = make('div', 'sr-free', root);
  make('div', 'sr-free-kicker', free, 'Free drive');
  const freeDistance = make('div', 'sr-free-value', free, '0 m');
  const freeSpeed = make('div', 'sr-free-speed', free, '0 mph');
  const freeWhere = make('div', 'sr-free-where', free, '');

  // --- the yard crane, worked by hand from a panel at the dock -----------
  // A panel across the lower third of the picture: the crane drawn side-on
  // with a container hanging from its spreader, the swing lever on the left
  // and the hoist lever on the right, the containers landed counted above
  // them and one button to let the crane go again.
  const crane = make('div', 'sr-crane', root);
  const craneHead = make('div', 'sr-crane-head', crane);
  const craneKicker = make('span', 'sr-crane-kicker', craneHead, 'The yard crane');
  const craneCount = make('span', 'sr-crane-count', craneHead, '0 of 0 landed');
  const craneBody = make('div', 'sr-crane-body', crane);

  // A lever: its name over a rail with the knob on it, and the two buttons
  // that nudge it one way and the other, or run it on while they are held.
  const craneLever = (side) => {
    const lever = make('div', 'sr-crane-lever', craneBody);
    make('span', 'sr-crane-name', lever, side === 'swing' ? 'Swing' : 'Hoist');
    const rail = make('span', 'sr-crane-rail', lever);
    const knob = make('span', 'sr-crane-knob', rail);
    const steps = make('div', 'sr-crane-steps', lever);
    return { lever, knob, steps };
  };
  const craneStep = (steps, icon, label) => {
    const button = make('button', 'sr-crane-step', steps);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.style.backgroundImage = `var(--icon-${icon})`;
    return button;
  };

  const swing = craneLever('swing');
  const craneSwingOut = craneStep(
    swing.steps,
    'chevron-left',
    'Swing the jib out over the wagon'
  );
  const craneSwingIn = craneStep(
    swing.steps,
    'chevron-right',
    'Swing the jib back to the stack'
  );
  const craneSwingKnob = swing.knob;

  const craneStage = make('div', 'sr-crane-stage', craneBody);
  const craneSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  craneSvg.setAttribute('class', 'sr-crane-svg');
  craneSvg.setAttribute('viewBox', '0 0 320 130');
  craneSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  craneStage.appendChild(craneSvg);
  const part = (tag, attrs, parent = craneSvg) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) {
      node.setAttribute(key, String(value));
    }
    parent.appendChild(node);
    return node;
  };

  // The ground, the flat wagon at the dock and the load on it: the wagons
  // empty as the containers are lifted off them.
  part('line', { x1: 14, y1: 114, x2: 306, y2: 114, stroke: '#2b3b4e', 'stroke-width': 1.6 });
  part('rect', { x: 26, y: 96, width: 96, height: 7, rx: 2, fill: '#3a4a5e' });
  part('circle', { cx: 48, cy: 106, r: 7, fill: '#2b3a4c' });
  part('circle', { cx: 100, cy: 106, r: 7, fill: '#2b3a4c' });
  const craneWagon = [];
  for (let i = 0; i < 5; i++) {
    craneWagon.push(
      part('rect', { x: 32 + i * 16, y: 76, width: 15, height: 20, rx: 1, fill: '#9a6a2c' })
    );
  }

  // The crane: the mast standing beside the yard, the jib laid across it and
  // the trolley running out along the jib over the wagon and back to the
  // stack, with the spreader hanging under the trolley.
  part('rect', { x: 150, y: 34, width: 14, height: 80, rx: 3, fill: '#3f4550' });
  part('rect', { x: 36, y: 27, width: 252, height: 7, rx: 3, fill: '#8b949e' });
  const craneTrolley = part('rect', { x: 213, y: 25, width: 18, height: 10, rx: 2, fill: '#5b636c' });
  const craneRope = part('line', {
    x1: 222,
    y1: 35,
    x2: 222,
    y2: 70,
    stroke: '#b9c2cc',
    'stroke-width': 1.4
  });
  const craneSpreader = part('rect', { x: 205, y: 70, width: 34, height: 4, rx: 1, fill: '#8b949e' });
  const craneLoad = part('rect', { x: 208, y: 74, width: 28, height: 20, rx: 2, fill: '#b07d36' });

  // The containers landed, standing on the dock: the stack fills as each one
  // is set down on it.
  const craneStack = [];
  for (let i = 0; i < 5; i++) {
    craneStack.push(
      part('rect', { x: 214 + i * 17, y: 94, width: 15, height: 20, rx: 1, fill: '#2f3e51' })
    );
  }

  const hoist = craneLever('hoist');
  const craneHoistUp = craneStep(hoist.steps, 'chevron-up', 'Raise the spreader');
  const craneHoistDown = craneStep(
    hoist.steps,
    'chevron-down',
    'Lower the spreader'
  );
  const craneHoistKnob = hoist.knob;

  // What is to be done next, step by step, and the one way out of the panel.
  const craneNote = make('p', 'sr-crane-note', crane, '');
  const craneDone = make(
    'button',
    'sr-button sr-button-quiet sr-crane-done',
    crane,
    'Let the crane go'
  );
  craneDone.type = 'button';
  make(
    'p',
    'sr-card-hint',
    crane,
    'A and D swing · W and S hoist · Escape lets it go'
  );

  // --- the tutorial: one line at a time across the lower third -----------
  const tutorial = make('div', 'sr-tutorial', root);
  make('div', 'sr-tutorial-kicker', tutorial, 'Learning the desk');
  const tutorialRow = make('div', 'sr-tutorial-row', tutorial);
  const tutorialLine = make('div', 'sr-tutorial-line', tutorialRow, '');
  const tutorialKey = make('span', 'sr-tutorial-key', tutorialRow, '');
  const tutorialDots = make('div', 'sr-tutorial-dots', tutorial);

  // --- full screen cards --------------------------------------------------
  const card = (className) => {
    const element = make('div', `sr-card ${className}`);
    element.style.display = 'none';
    return element;
  };

  // The opening screen: the day's working, and the departure to take charge
  // of. One of the departures is chosen and one button takes the train.
  // The line to work, a card of its own before the departures are picked.
  const lineCard = card('sr-card-line');
  make('div', 'sr-picker-kicker', lineCard, 'Utrecht Centraal · the roads out');
  make('h1', 'sr-card-heading', lineCard, 'The line');
  const lineList = make('div', 'sr-lines', lineCard);
  const lineRows = [
    {
      id: 'soest',
      ends: 'Utrecht Centraal – Baarn',
      country: 'The road to Baarn, by way of Soest',
      open: true
    },
    {
      id: 'veluwe',
      ends: 'Utrecht – Schiphol',
      country: 'The road to Schiphol, by way of Breukelen',
      open: true
    },
    {
      id: 'zandvoort',
      ends: 'Utrecht – Zandvoort',
      country: 'The coast line over the dunes, by way of Haarlem',
      open: true
    },
  ].map((line, index) => {
    const row = make('button', 'sr-line', lineList);
    row.type = 'button';
    row.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
    make('span', 'sr-line-ends', row, line.ends);
    make('span', 'sr-line-country', row, line.country);
    if (!line.open) {
      make('span', 'sr-line-note', row, 'No service yet');
      row.disabled = true;
    }
    return { ...line, row };
  });
  if (lineRows[0]) lineRows[0].row.classList.add('sr-line-chosen');
  const lineButton = make(
    'button',
    'sr-button',
    lineCard,
    'Take the service on this line'
  );
  lineButton.type = 'button';
  // The road beside the same line is worked by the town bus, so the driver can
  // take that out instead of a train.
  const lineBusButton = make(
    'button',
    'sr-button sr-button-quiet',
    lineCard,
    'Take the bus on this line'
  );
  lineBusButton.type = 'button';
  // The challenge of the line: from one end to the other as a passenger, on
  // whatever service comes in.
  const lineExploreButton = make(
    'button',
    'sr-button sr-button-quiet',
    lineCard,
    'Explore the line as a passenger'
  );
  lineExploreButton.type = 'button';
  make(
    'p',
    'sr-card-hint',
    lineCard,
    'Every road leaves Utrecht over the same throat · pick one, then Enter takes the service on it'
  );
  lineCard.style.display = 'none';

  const titleCard = card('sr-card-title');
  make('div', 'sr-picker-kicker', titleCard, 'Utrecht Centraal · departures');
  make('h1', 'sr-card-heading', titleCard, 'Soest Openbaar Vervoer');

  // The work to take on: a passenger service, a goods working, or the town
  // bus out on the road beside the line.
  make('div', 'sr-picker-kicker', titleCard, 'The working');
  const jobs = make('div', 'sr-jobs', titleCard);
  const jobButton = (label) => {
    const button = make('button', 'sr-job', jobs, label);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    return button;
  };
  const jobPassenger = jobButton('Passenger service');
  const jobCargo = jobButton('Cargo working');
  const jobBus = jobButton('Town bus');

  const departureList = make('div', 'sr-departures', titleCard);
  // A departure is the hour and the time of day. The weather is not listed:
  // every run draws its own, so there is nothing to promise on the card.
  const departureRows = lines.map((entry) => {
    const row = make('button', 'sr-departure', departureList);
    row.type = 'button';
    row.setAttribute('aria-pressed', 'false');
    const time = make('span', 'sr-departure-time', row, clockFace(entry.start));
    make(
      'span',
      'sr-departure-weather',
      row,
      entry.number
        ? `Trein ${entry.number}`
        : entry.cargo || `to ${lineEnd()}`
    );
    // An event working is named by its day, which is what the driver is
    // choosing with the service; an ordinary one by its time of day.
    const event = eventOf(entry.event);
    make(
      'span',
      'sr-departure-day',
      row,
      event ? event.short : timeName(entry.time)
    );
    return { row, time };
  });

  // The units to take charge of, and what each can do: how fast it goes and
  // how many it carries.
  make('div', 'sr-picker-kicker', titleCard, 'The train');
  const trains = make('div', 'sr-trains', titleCard);
  const unitRows = UNITS.map((unit) => {
    const row = make('button', 'sr-train', trains);
    row.type = 'button';
    row.setAttribute('aria-pressed', 'false');
    make('span', 'sr-train-name', row, unit.name);
    make('span', 'sr-train-stat', row, `${unit.topSpeed} mph`);
    make('span', 'sr-train-stat', row, `${unit.seats} passengers`);
    return { row };
  });

  // Working in multiple: a second unit of the same class coupled behind the
  // one picked, which makes the formation twice as long and twice as heavy.
  const multipleButton = make(
    'button',
    'sr-train-multiple',
    titleCard,
    'Couple a second unit'
  );
  multipleButton.type = 'button';
  multipleButton.setAttribute('aria-pressed', 'false');
  const multipleNote = make('p', 'sr-train-multiple-note', titleCard, '');

  // The way out of the picker, kept at the foot of the card while its lists
  // are looked through, so taking the train is always one tap away.
  const startFooter = make('div', 'sr-card-start', titleCard);
  const startButton = make(
    'button',
    'sr-button',
    startFooter,
    'Take charge of the train'
  );
  startButton.type = 'button';
  // The line can be changed from the departures as well as picked first.
  const lineBackButton = make(
    'button',
    'sr-button sr-button-quiet',
    titleCard,
    'Change the line'
  );
  lineBackButton.type = 'button';
  const tutorialButton = make(
    'button',
    'sr-button sr-button-quiet',
    titleCard,
    'Learn the desk'
  );
  tutorialButton.type = 'button';
  const freeButton = make('button', 'sr-button sr-button-quiet', titleCard, 'Free drive');
  freeButton.type = 'button';
  // The unit is checked over from the outside before the service is taken.
  const walkRoundButton = make(
    'button',
    'sr-button sr-button-quiet',
    titleCard,
    'Walk round of the unit'
  );
  walkRoundButton.type = 'button';
  make(
    'p',
    'sr-card-hint',
    titleCard,
    'Arrow keys choose the departure · left and right choose the train · M couples a second unit · Enter takes charge'
  );
  make(
    'p',
    'sr-card-hint',
    titleCard,
    'W / S power and brake · A / D look · E emergency brake · F doors · L headlamps · H high horn · B low horn · Q answer the AWS · G guard’s whistle · R radio · T view · U home · M map · Z sound'
  );
  // The opening screen is the one card that is up before anything happens.
  titleCard.style.display = 'flex';

  // The cab departures: the next few workings of the day, read beside the
  // map rather than out of the window.
  const departuresCard = card('sr-card-departures');
  make('div', 'sr-picker-kicker', departuresCard, 'The day\'s working');
  make('h2', 'sr-card-heading', departuresCard, 'Cab departures');
  const departuresList = make('div', 'sr-cab-departures', departuresCard);
  const departuresRows = [];
  for (let i = 0; i < 4; i++) {
    const row = make('div', 'sr-cab-departure', departuresList);
    const hour = make('span', 'sr-cab-hour', row, '');
    const workings = make('span', 'sr-cab-workings', row, '');
    const platform = make('span', 'sr-cab-platform', row, '');
    departuresRows.push({ row, hour, workings, platform });
  }
  make(
    'p',
    'sr-card-hint',
    departuresCard,
    'The workings still to go · the platform the signaller has changed is shown in amber'
  );
  const departuresBack = make(
    'button',
    'sr-button',
    departuresCard,
    'Back to the desk'
  );
  departuresBack.type = 'button';

  const pauseCard = card('sr-card-pause');
  make('h2', 'sr-card-heading', pauseCard, 'Paused');
  const resumeButton = make('button', 'sr-button', pauseCard, 'Resume');
  // What every new piece of the desk is for, in plain language, so the driver
  // reads the help rather than the code.
  const helpButton = make(
    'button',
    'sr-button sr-button-quiet sr-help-button',
    pauseCard,
    'Help · the desk'
  );
  helpButton.type = 'button';

  const helpCard = card('sr-card-help');
  make('div', 'sr-picker-kicker', helpCard, 'The desk, piece by piece');
  make('h2', 'sr-card-heading', helpCard, 'Help');
  const helpList = make('div', 'sr-help-list', helpCard);
  const helpFooter = make('p', 'sr-card-hint', helpCard, '');
  const helpBack = make('button', 'sr-button', helpCard, 'Back to the desk');
  helpBack.type = 'button';
  // The box at the junction is reached from the desk, the driver leaving the
  // cab to set the line by hand.
  const boxButton = make(
    'button',
    'sr-button sr-button-quiet sr-box-button',
    pauseCard,
    'Signal box'
  );
  boxButton.type = 'button';
  // And the box at the terminus, which is reached from the desk once the last
  // platform has been worked and the unit is being put away.
  const depotBoxButton = make(
    'button',
    'sr-button sr-button-quiet sr-box-button',
    pauseCard,
    'Depot box'
  );
  depotBoxButton.type = 'button';

  // The sounds the player can turn off and on: the score, the wheels, the
  // horns, the warnings and the voice of the stations.
  const soundPanel = make('div', 'sr-sound', pauseCard);
  const soundButtons = [
    { id: 'music', label: 'Music' },
    { id: 'engine', label: 'Wheels' },
    { id: 'horn', label: 'Horns' },
    { id: 'effects', label: 'Warnings' },
    { id: 'voice', label: 'Voice' }
  ].map((sound) => {
    const button = make('button', 'sr-sound-button', soundPanel, sound.label);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'true');
    return { ...sound, button };
  });
  resumeButton.type = 'button';
  // The day itself is set up from here: the event, its workings, the crowd
  // it turns out and how long it lasts.
  const panelButton = make(
    'button',
    'sr-button sr-button-quiet sr-panel-button',
    pauseCard,
    'Set the day up'
  );
  panelButton.type = 'button';
  // And the picture is framed from here: a camera flown free round the line.
  const photoButton = make(
    'button',
    'sr-button sr-button-quiet sr-photo-button',
    pauseCard,
    'Frame the picture'
  );
  photoButton.type = 'button';
  // The free camera over the whole line is the admin's, and it asks for its
  // code the first time it is wanted.
  const adminButton = make(
    'button',
    'sr-button sr-button-quiet sr-admin-button',
    pauseCard,
    'Free camera'
  );
  adminButton.type = 'button';
  make('p', 'sr-card-hint', pauseCard, 'Press ESC to carry on.');

  const resultCard = card('sr-card-result');
  make('h2', 'sr-card-heading', resultCard, 'Service complete');
  const resultSummary = make('p', 'sr-card-lead', resultCard, '');
  const resultPunctuality = make('p', 'sr-result-punctuality', resultCard, '');
  // The badges the run has earned, named on the result as it is worked out.
  const resultBadges = make('p', 'sr-result-badges', resultCard, '');
  const resultRows = make('div', 'sr-results', resultCard);
  const restartButton = make('button', 'sr-button', resultCard, 'Drive again');
  restartButton.type = 'button';
  const resultBoardButton = make(
    'button',
    'sr-button sr-button-quiet',
    resultCard,
    'Best runs'
  );
  resultBoardButton.type = 'button';
  const resultLogButton = make(
    'button',
    'sr-button sr-button-quiet',
    resultCard,
    'Run log'
  );
  resultLogButton.type = 'button';
  const resultRecordButton = make(
    'button',
    'sr-button sr-button-quiet',
    resultCard,
    'My record'
  );
  resultRecordButton.type = 'button';
  // The train came in dirty: the unit is washed down before it is put away,
  // from a picture of its side that the pointer scrubs clean.
  const resultCleanButton = make(
    'button',
    'sr-button',
    resultCard,
    'Clean the train'
  );
  resultCleanButton.type = 'button';
  make('p', 'sr-card-hint', resultCard, 'Enter drives again · B best runs · O log · J your record');

  // The washing itself: the side of the unit, a readout of how much of it is
  // clean, and one button to leave the wash.
  const washPanel = make('div', 'sr-wash');
  make('span', 'sr-wash-kicker', washPanel, 'Washing the unit');
  const washNote = make('span', 'sr-wash-note', washPanel, '0% clean — drag over the side of the train');
  const washDone = make('button', 'sr-button', washPanel, 'Done');
  washDone.type = 'button';

  // The handover at the terminus: the relief driver comes up to the cab, the
  // run is briefed on in three lines, and the desk is handed over.
  const handoverCard = card('sr-card-handover');
  make('div', 'sr-picker-kicker', handoverCard, 'Relief driver');
  make('h2', 'sr-card-heading', handoverCard, 'Handing over the desk');
  const handoverRows = make('div', 'sr-handover-rows', handoverCard);
  const handoverBrief = ['minutes', 'stops', 'unit'].map((id) => ({
    id,
    row: make('p', 'sr-handover-row', handoverRows, '')
  }));
  const handoverButton = make(
    'button',
    'sr-button',
    handoverCard,
    'Hand over the desk'
  );
  handoverButton.type = 'button';
  make(
    'p',
    'sr-card-hint',
    handoverCard,
    'The relief driver takes the same unit on'
  );

  // The ground frame beside the yard points: a small drawing of the running
  // line with the yard road trailing off it, a lever for each road, and the
  // way back to the cab.
  const groundFrameCard = card('sr-card-box sr-card-ground');
  make('div', 'sr-picker-kicker', groundFrameCard, 'Lineside ground frame');
  make('h2', 'sr-card-heading', groundFrameCard, 'The yard points');
  const groundFrameFrame = make('div', 'sr-box-frame', groundFrameCard);
  const groundFrameSvg = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg'
  );
  groundFrameSvg.setAttribute('class', 'sr-box-svg');
  groundFrameSvg.setAttribute('viewBox', '0 0 100 34');
  groundFrameSvg.setAttribute('preserveAspectRatio', 'none');
  groundFrameFrame.appendChild(groundFrameSvg);
  const groundFrameLevers = make('div', 'sr-box-levers', groundFrameCard);
  const groundFrameNote = make('p', 'sr-card-hint', groundFrameCard, '');
  const groundFrameBackButton = make(
    'button',
    'sr-button',
    groundFrameCard,
    'Back to the cab'
  );
  groundFrameBackButton.type = 'button';
  make('p', 'sr-card-hint', groundFrameCard, 'Escape or J closes the frame');

  // The signal box at the junction: the whole line drawn across the frame, a
  // lever for the points and one for every signal, and the way back to the
  // desk under them.
  const boxCard = card('sr-card-box');
  make('div', 'sr-picker-kicker', boxCard, 'Signal box · Utrecht');
  make('h2', 'sr-card-heading', boxCard, 'The frame');
  const boxFrame = make('div', 'sr-box-frame', boxCard);
  const boxSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  boxSvg.setAttribute('class', 'sr-box-svg');
  boxSvg.setAttribute('viewBox', '0 0 100 34');
  boxSvg.setAttribute('preserveAspectRatio', 'none');
  boxFrame.appendChild(boxSvg);
  const boxLevers = make('div', 'sr-box-levers', boxCard);
  // The register: a page under the frame, ruled off, where the working of the
  // day is written as it goes past the box.
  const registerButton = make('button', 'sr-view-button sr-register-button', boxCard, '');
  registerButton.type = 'button';
  registerButton.setAttribute('aria-label', 'Open the train register');
  registerButton.title = 'Train register';
  make('span', 'sr-view-label', registerButton, 'Train register');
  const boxNote = make('p', 'sr-card-hint', boxCard, '');
  const boxBackButton = make('button', 'sr-button', boxCard, 'Back to the desk');
  boxBackButton.type = 'button';

  const registerCard = card('sr-card-box sr-card-register');
  make('div', 'sr-picker-kicker', registerCard, 'Signal box · Utrecht');
  make('h2', 'sr-card-heading', registerCard, 'Train register');
  make(
    'p',
    'sr-card-hint',
    registerCard,
    'Every working past the box, written as it goes by'
  );
  const registerPage = make('div', 'sr-register-page', registerCard);
  const registerRows = make('div', 'sr-register-rows', registerPage);
  const registerNote = make('p', 'sr-card-hint', registerCard, '');
  const registerBackButton = make('button', 'sr-button', registerCard, 'Back to the frame');
  registerBackButton.type = 'button';

  // The box at the terminus: the yard on its own frame, with its own levers
  // for the depot roads and the signals over them.
  const depotBoxCard = card('sr-card-box');
  make('div', 'sr-picker-kicker', depotBoxCard, 'Signal box · Baarn');
  make('h2', 'sr-card-heading', depotBoxCard, 'The yard');
  const depotBoxFrame = make('div', 'sr-box-frame', depotBoxCard);
  const depotBoxSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  depotBoxSvg.setAttribute('class', 'sr-box-svg');
  depotBoxSvg.setAttribute('viewBox', '0 0 100 34');
  depotBoxSvg.setAttribute('preserveAspectRatio', 'none');
  depotBoxFrame.appendChild(depotBoxSvg);
  const depotBoxLevers = make('div', 'sr-box-levers', depotBoxCard);
  const depotBoxNote = make('p', 'sr-card-hint', depotBoxCard, '');
  const depotBoxBackButton = make('button', 'sr-button', depotBoxCard, 'Back to the desk');
  depotBoxBackButton.type = 'button';

  // The best runs kept on the device, a card of its own from the result.
  const boardCard = card('sr-card-board');
  make('h2', 'sr-card-heading', boardCard, 'Best runs');
  make('p', 'sr-card-hint', boardCard, 'The five best runs on this device.');
  const boardRows = make('div', 'sr-board', boardCard);
  const boardNote = make('p', 'sr-card-hint', boardCard, '');
  const boardBackButton = make('button', 'sr-button', boardCard, 'Back to the result');
  boardBackButton.type = 'button';

  // The log of the last ten runs, a card of its own beside the best runs.
  const logCard = card('sr-card-log');
  make('h2', 'sr-card-heading', logCard, 'Run log');
  make('p', 'sr-card-hint', logCard, 'The last ten runs on this device, newest first.');
  const logRows = make('div', 'sr-log', logCard);
  const logBackButton = make('button', 'sr-button', logCard, 'Back to the result');
  logBackButton.type = 'button';

  // The driver's record, a card of its own beside the log: the name at the
  // top, the line on the front, and the three figures under it.
  const recordCard = card('sr-card-record');
  make('div', 'sr-picker-kicker', recordCard, 'Soest Openbaar Vervoer · Utrecht – Baarn');
  make('h2', 'sr-card-heading', recordCard, 'Driver');
  const record = make('div', 'sr-record', recordCard);
  const recordRuns = make('div', 'sr-record-line', record, '');
  const recordOnTime = make('div', 'sr-record-line', record, '');
  const recordBest = make('div', 'sr-record-line', record, '');
  // The festival badges, kept on the device beside the record.
  const recordBadges = make('div', 'sr-badges', recordCard);
  const recordBackButton = make('button', 'sr-button', recordCard, 'Back to the result');
  recordBackButton.type = 'button';

  // The telephone: the signaller's call, named over the line with the button
  // that answers it.
  const telephone = make('div', 'sr-telephone', root, '');
  telephone.style.display = 'none';
  const answerButton = make('button', 'sr-answer-button', root, '');
  answerButton.type = 'button';
  answerButton.setAttribute('aria-label', 'Answer the signaller');
  answerButton.title = 'Answer the signaller';
  answerButton.style.display = 'none';

  // The guard's compartment: a panel small enough to leave the line in sight,
  // floating over the cab while the train is still being worked from the desk.
  const guardCard = make('div', 'sr-guard-pop');
  const guardHead = make('div', 'sr-guard-head', guardCard);
  make('span', 'sr-panel-kicker', guardHead, 'Guard');
  const guardLead = make('span', 'sr-guard-lead', guardHead, '');
  // The language the conductor gives his announcements in: one of the two,
  // chosen here and kept for the rest of the run.
  const guardLanguages = make('div', 'sr-guard-languages', guardCard);
  const guardLanguageRows = ['nl', 'eng'].map((id) => {
    const row = make('button', 'sr-guard-language', guardLanguages, id === 'nl' ? 'Nederlands' : 'English');
    row.type = 'button';
    row.setAttribute('aria-label', id === 'nl' ? 'Dutch' : 'English');
    return { id, row };
  });
  const guardRows = make('div', 'sr-guard-rows', guardCard);
  const guardNote = make('p', 'sr-guard-note', guardCard, '');
  const guardBackButton = make('button', 'sr-guard-close', guardCard, 'Close');
  guardBackButton.type = 'button';
  guardBackButton.setAttribute('aria-label', 'Close the guard panel');

  // The day's card, opened from the next-stop card and closing back onto the
  // desk: the historical workings of the day, a photograph of a vintage
  // working at the platform, and the saloon of the old stock walked through.
  // The photography: a camera flown free round the line, with the frame the
  // picture is composed in, the glass it is taken through and the prints it
  // leaves behind.
  const photoHud = make('div', 'sr-photo-mode', root);
  const photoTop = make('div', 'sr-photo-top', photoHud);
  make('span', 'sr-photo-kicker', photoTop, 'Photography');
  const photoInfo = make('span', 'sr-photo-info', photoTop, '');
  const photoFrame = make('div', 'sr-photo-frame', photoHud);
  make('div', 'sr-photo-thirds', photoFrame);
  const photoPrints = make('div', 'sr-photo-prints', photoHud);
  const photoControls = make('div', 'sr-photo-controls', photoHud);

  const photoButtonOf = (className, icon, label, parent) => {
    const button = make('button', `sr-photo-key ${className}`, parent || photoControls);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    if (icon) button.style.backgroundImage = `var(--icon-${icon})`;
    return button;
  };

  // The pad the camera is flown with, held rather than tapped.
  const photoPad = make('div', 'sr-photo-pad', photoControls);
  const photoForward = photoButtonOf('sr-photo-forward', 'chevron-up', 'Fly forward', photoPad);
  const photoLeft = photoButtonOf('sr-photo-left', 'chevron-left', 'Fly left', photoPad);
  const photoBack = photoButtonOf('sr-photo-back', 'chevron-down', 'Fly back', photoPad);
  const photoRight = photoButtonOf('sr-photo-right', 'chevron-right', 'Fly right', photoPad);

  const photoRise = make('div', 'sr-photo-rise', photoControls);
  const photoUp = photoButtonOf('sr-photo-up', 'arrow-up', 'Rise', photoRise);
  const photoDown = photoButtonOf('sr-photo-down', 'arrow-down', 'Lower', photoRise);

  // The glass: the zoom, the filter and the depth of the picture.
  const photoZoomOut = photoButtonOf('sr-photo-zoom-out', 'zoom-out', 'Zoom out');
  const photoZoomIn = photoButtonOf('sr-photo-zoom-in', 'zoom-in', 'Zoom in');
  const photoFilter = photoButtonOf('sr-photo-filter', null, 'Filter');
  make('span', 'sr-photo-label', photoFilter, 'No filter');
  const photoDepth = photoButtonOf('sr-photo-depth', null, 'Depth');
  make('span', 'sr-photo-label', photoDepth, 'Sharp');

  // The shutter, and the way out of the camera.
  const photoShutter = photoButtonOf('sr-photo-shutter', 'aperture', 'Take the picture');
  const photoClose = photoButtonOf('sr-photo-close', 'arrow-left', 'Leave the camera');
  make('span', 'sr-photo-label', photoClose, 'Back to the desk');

  // The admin's camera: the whole map seen from above, flown free and fast,
  // with the two views that frame the line at once and the way back to the
  // desk. It is behind a code, which is given on the pad below.
  const adminHud = make('div', 'sr-admin-mode', root);
  const adminTop = make('div', 'sr-photo-top', adminHud);
  make('span', 'sr-photo-kicker', adminTop, 'Admin');
  const adminInfo = make('span', 'sr-photo-info', adminTop, '');
  const adminControls = make('div', 'sr-photo-controls', adminHud);
  const adminPad = make('div', 'sr-photo-pad', adminControls);
  const adminForward = photoButtonOf(
    'sr-photo-forward', 'chevron-up', 'Fly forward', adminPad
  );
  const adminLeft = photoButtonOf('sr-photo-left', 'chevron-left', 'Fly left', adminPad);
  const adminBack = photoButtonOf('sr-photo-back', 'chevron-down', 'Fly back', adminPad);
  const adminRight = photoButtonOf(
    'sr-photo-right', 'chevron-right', 'Fly right', adminPad
  );
  const adminRise = make('div', 'sr-photo-rise', adminControls);
  const adminUp = photoButtonOf('sr-photo-up', 'arrow-up', 'Rise', adminRise);
  const adminDown = photoButtonOf('sr-photo-down', 'arrow-down', 'Lower', adminRise);
  const adminOverhead = photoButtonOf(
    'sr-admin-overhead', 'eye', 'Look down on the train', adminControls
  );
  make('span', 'sr-photo-label', adminOverhead, 'Overhead');
  const adminWhole = photoButtonOf(
    'sr-admin-whole', 'maximize', 'See the whole line', adminControls
  );
  make('span', 'sr-photo-label', adminWhole, 'Whole line');
  const adminLock = photoButtonOf(
    'sr-admin-lock', 'lock', 'Lock the camera again', adminControls
  );
  make('span', 'sr-photo-label', adminLock, 'Lock');
  const adminClose = photoButtonOf(
    'sr-photo-close', 'arrow-left', 'Back to the desk', adminControls
  );
  make('span', 'sr-photo-label', adminClose, 'Back to the desk');

  // The code pad: the digits of the code, tapped on the keys or typed on the
  // keyboard, with the dots that count what has been given.
  const passPad = make('div', 'sr-pass', root);
  make('div', 'sr-pass-kicker', passPad, 'Admin');
  make('div', 'sr-pass-title', passPad, 'Enter the code');
  const passDots = make('div', 'sr-pass-dots', passPad);
  const passDotList = [];
  for (let i = 0; i < 5; i++) passDotList.push(make('span', 'sr-pass-dot', passDots));
  const passKeypad = make('div', 'sr-pass-keys', passPad);
  const passKeyButtons = [];
  const passKeyOf = (value, label) => {
    const button = make('button', 'sr-pass-key', passKeypad, label);
    button.type = 'button';
    button.dataset.value = value;
    passKeyButtons.push(button);
    return button;
  };
  for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    passKeyOf(digit, digit);
  }
  make('span', 'sr-pass-blank', passKeypad, '');
  passKeyOf('0', '0');
  passKeyOf('back', '\u232b');
  const passHint = make('p', 'sr-pass-hint', passPad, '');
  const passCancel = make(
    'button', 'sr-button sr-button-quiet sr-pass-cancel', passPad, 'Cancel'
  );
  passCancel.type = 'button';

  // The day's panel: a panel of its own over the line, so the platforms
  // being dressed are seen behind it while the day is set up.
  const dayPanel = make('div', 'sr-panel', root);
  const dayPanelHead = make('div', 'sr-panel-head', dayPanel);
  make('span', 'sr-panel-kicker', dayPanelHead, 'The day in force');
  const dayPanelState = make('span', 'sr-panel-state', dayPanelHead, '');
  const dayPanelNote = make('div', 'sr-panel-note', dayPanel, '');
  const dayPanelRows = make('div', 'sr-panel-rows', dayPanel);
  const dayPanelBack = make(
    'button',
    'sr-button sr-panel-back',
    dayPanel,
    'Back to the desk'
  );
  dayPanelBack.type = 'button';

  const driverCard = card('sr-card-driver');
  make('div', 'sr-picker-kicker', driverCard, 'Soest Openbaar Vervoer · the day');
  const driverTitle = make('h2', 'sr-card-heading', driverCard, "Driver's card");
  const driverLead = make('p', 'sr-card-lead', driverCard, '');
  const driverSchedule = make('div', 'sr-schedule', driverCard);
  const driverPhoto = make('div', 'sr-photo', driverCard);
  const driverPhotoNote = make('span', 'sr-photo-note', driverPhoto, 'No photograph yet');
  const driverPhotoCaption = make('p', 'sr-photo-caption', driverCard, '');
  const driverPhotoButton = make(
    'button',
    'sr-button',
    driverCard,
    'Take the photograph'
  );
  driverPhotoButton.type = 'button';
  const driverSaloonButton = make(
    'button',
    'sr-button sr-button-quiet',
    driverCard,
    'Walk the saloon'
  );
  driverSaloonButton.type = 'button';
  const driverBackButton = make(
    'button',
    'sr-button sr-button-quiet',
    driverCard,
    'Back to the desk'
  );
  driverBackButton.type = 'button';
  make(
    'p',
    'sr-card-hint',
    driverCard,
    'I opens the card · Esc folds it away, back onto the desk'
  );

  // The walk-round: the unit checked over from the outside before the service
  // is taken. The unit behind the card is the one being looked at, so the card
  // itself takes no touch where the train is; only the checklist and the
  // button at the bottom do.
  const walkCard = card('sr-card-walk');
  make('div', 'sr-picker-kicker', walkCard, 'Walk-round');
  const walkName = make('h2', 'sr-card-heading', walkCard, '');
  const walkList = make('div', 'sr-walk', walkCard);
  const walkRows = [
    { id: 'doors', label: 'Doors' },
    { id: 'headlights', label: 'Headlights' },
    { id: 'taillamp', label: 'Tail lamp' },
    { id: 'brakebag', label: 'Brake bag' }
  ].map((item) => {
    const row = make('button', 'sr-walk-row', walkList);
    row.type = 'button';
    row.setAttribute('aria-pressed', 'false');
    make('span', 'sr-walk-tick', row);
    make('span', 'sr-walk-label', row, item.label);
    return { id: item.id, label: item.label, row };
  });
  const walkTakeButton = make(
    'button',
    'sr-button sr-walk-button',
    walkCard,
    'Take charge of the train'
  );
  walkTakeButton.type = 'button';
  walkTakeButton.disabled = true;
  make(
    'p',
    'sr-card-hint',
    walkCard,
    'Check the unit over, then take charge · drag to walk round it'
  );

  return {
    root,
    crane,
    craneKicker,
    craneCount,
    craneTrolley,
    craneRope,
    craneSpreader,
    craneLoad,
    craneWagon,
    craneStack,
    craneSwingOut,
    craneSwingIn,
    craneHoistUp,
    craneHoistDown,
    craneSwingKnob,
    craneHoistKnob,
    craneNote,
    craneDone,
    helpButton,
    helpCard,
    helpList,
    helpFooter,
    helpBack,
    lamps: {
      doors: lampDoors,
      aws: lampAws,
      lights: lampLights,
      wipers: lampWipers,
      emergency: lampEmergency,
      distant: lampDistant,
      guard: lampGuard
    },
    routeStops,
    routeMarker,
    signal,
    signalLamp,
    signalNumber,
    signalDistance,
    clock,
    scoreValue,
    speedValue,
    powerFill: powerBar.querySelector('.sr-bar-fill'),
    brakeFill: brakeBar.querySelector('.sr-bar-fill'),
    powerLabel,
    brakeLabel,
    limit,
    limitValue,
    rightAway,
    rightAwayLamp,
    rightAwayWords,
    gradientValue,
    curve,
    curveValue,
    currentValue,
    overspeed,
    nextName,
    nextPlatform,
    nextDistance,
    nextDisruption,
    nextDue,
    nextEvent,
    nextWeather,
    nextFreight,
    nextGoodsRoad,
    nextFrameRoad,
    nextBanker,
    nextBridge,
    announce,
    announceNl,
    announceEn,
    pauseButton,
    viewButton,
    viewLabel,
    homeButton,
    mapButton,
    departuresButton,
    departuresCard,
    departuresRows,
    departuresBack,
    map,
    modeButton,
    modeLabel,
    nextConnection,
    nextGuard,
    nextPassengers,
    radio,
    radioCall,
    radioButton,
    brandSub,
    message,
    warning,
    tooltip,
    drive,
    powerButton,
    brakeButton,
    driveButtons,
    tutorialButton,
    freeButton,
    walkRoundButton,
    walkCard,
    walkName,
    walkRows,
    walkTakeButton,
    free,
    freeDistance,
    freeSpeed,
    freeWhere,
    tutorial,
    tutorialLine,
    tutorialKey,
    tutorialDots,
    titleCard,
    lineCard,
    lineRows,
    lineButton,
    lineBusButton,
    lineExploreButton,
    startButton,
    lineBackButton,
    jobPassenger,
    jobCargo,
    jobBus,
    departureRows,
    unitRows,
    multipleButton,
    multipleNote,
    pauseCard,
    resumeButton,
    boxButton,
    depotBoxButton,
    soundButtons,
    panelButton,
    photoButton,
    photoHud,
    photoInfo,
    photoFrame,
    photoPrints,
    photoForward,
    photoBack,
    photoLeft,
    photoRight,
    photoUp,
    photoDown,
    photoZoomIn,
    photoZoomOut,
    photoFilter,
    photoDepth,
    photoShutter,
    photoClose,
    cameraButton,
    adminButton,
    adminHud,
    adminInfo,
    adminForward,
    adminBack,
    adminLeft,
    adminRight,
    adminUp,
    adminDown,
    adminOverhead,
    adminWhole,
    adminLock,
    adminClose,
    passPad,
    passDots: passDotList,
    passHint,
    passCancel,
    passKeyButtons,
    dayPanel,
    dayPanelState,
    dayPanelNote,
    dayPanelRows,
    dayPanelBack,
    resultCard,
    resultSummary,
    resultPunctuality,
    resultBadges,
    resultRows,
    restartButton,
    boxButton,
    resultCleanButton,
    washPanel,
    washNote,
    washDone,
    boxCard,
    boxSvg,
    boxLevers,
    boxNote,
    boxBackButton,
    registerButton,
    registerCard,
    registerRows,
    registerNote,
    registerBackButton,
    groundFrameButton,
    groundFrameCard,
    groundFrameSvg,
    groundFrameLevers,
    groundFrameNote,
    groundFrameBackButton,
    depotBoxCard,
    depotBoxSvg,
    depotBoxLevers,
    depotBoxNote,
    depotBoxBackButton,
    handoverCard,
    handoverBrief,
    handoverButton,
    resultBoardButton,
    resultLogButton,
    resultRecordButton,
    recordCard,
    recordRuns,
    recordOnTime,
    recordBest,
    recordBadges,
    recordBackButton,
    driverButton,
    driverCard,
    driverTitle,
    driverLead,
    driverSchedule,
    driverPhoto,
    driverPhotoNote,
    driverPhotoCaption,
    driverPhotoButton,
    driverSaloonButton,
    driverBackButton,
    logCard,
    logRows,
    logBackButton,
    telephone,
    answerButton,
    guardCard,
    guardLead,
    guardRows,
    guardLanguageRows,
    guardNote,
    guardBackButton,
    guardButton,
    cleanButton,
    boardCard,
    boardRows,
    boardNote,
    boardBackButton
  };
}
