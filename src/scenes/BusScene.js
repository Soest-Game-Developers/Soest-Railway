// Driving the town bus along the road beside the line.
//
// The bus is worked the way the train is: the controller on the keys or on the
// buttons on screen, the doors at the stops, and the book kept against the
// clock. A stand at the stop's mark is the stop; stopping short leaves the
// people waiting, and running past it costs the service.
//
// Nothing on the railway is touched: the line, its signals and its trains run
// on beside the road, and the bus calls at the station forecourts through the
// stops it works.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { ROUTE_LENGTH, routeCurvature } from '../route.js';
import {
  buildWorld,
  setWorldLine,
  setWorking,
  setEventDay,
  TIMES,
  WEATHERS,
  STATIONS,
  DEPARTURES
} from '../world.js';
import {
  ROUTE,
  LANE,
  KERB,
  bookFor,
  bookedOff,
  delayAt,
  buildStops,
  depotFor,
  busPoint
} from '../busroute.js';
import {
  AXLE_TO_CENTRE,
  BUS_LIVERIES,
  WHEELBASE,
  WHEEL_RADIUS,
  buildBus,
  buildBusCrowd,
  buildBusRoad,
  buildBusStops,
  buildBusDepot,
  paintStopDisplay,
  buildBusInterior,
  setDestination
} from '../bus.js';
import { addButton, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import {
  click,
  failTone,
  hornStart,
  hornStop,
  requestBell,
  setRailNoise,
  successTone
} from '../audio.js';
import { haptic } from '../haptics.js';
import { readBusRecord, addBusRun } from '../busrecord.js';
import { announce } from '../announce.js';
import {
  arriving,
  connectionTo,
  nextStop,
  missedStop,
  cancelledWorking
} from '../voice.js';

/// How late or early a stop still counts as on the book, in seconds.
const ON_TIME = 20;

// A connection is held for at most so long, and the bonus is for keeping it
// rather than taking the bus away before the late train is in.
const CONNECTION_WAIT = 30;
const CONNECTION_BONUS = 45;
const CONNECTION_EARLY_PENALTY = 70;
/// How many people come across from the late train, and how far the bus may
/// draw off the stop before it is down as gone without the connection.
const CONNECTION_PASSENGERS = 3;
const CONNECTION_GONE = 12;

/// How quickly the wheel goes over under a hand: full travel in about a
/// second and a half, which is as fast as a driver throws a bus's wheel.
const WHEEL_TURN_RATE = 1.35;

/// The lock the front wheels are given at a crawl — forty degrees, which puts
/// the front corner of the bus round an eleven-metre sweep — and the most the
/// bus will be leaned: beyond this the speed takes the lock away, so a bus at
/// fifty kilometres an hour turns on a radius of some sixty-five metres.
const LOCK_AT_REST = 0.7;
const LATERAL_LIMIT = 2.6;

/// The most the bus may be turned across the road, radians.
const MAX_HEADING = 0.6;

/// How far the body leans per metre per second squared of lean, and how far
/// its nose dips per metre per second squared of braking. Both are small: a
/// bus is heavy and its springs are stiff.
const BODY_ROLL = 0.011;
const BODY_PITCH = 0.0045;

/// The card the readouts sit in: the same dark panel the cab's use, on the
/// bus's own layer.
const CARD = {
  padding: '10px 14px',
  borderRadius: '12px',
  background: 'rgba(9, 15, 22, 0.68)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  color: '#eef4fa',
  font: '600 13px/1.45 system-ui, -apple-system, sans-serif',
  whiteSpace: 'pre-line'
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function clockFace(seconds) {
  const total = ((Math.round(seconds) % 86400) + 86400) % 86400;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/// How the stop stands against the book, and what that reads as on the card.
function punctuality(deviation) {
  if (Math.abs(deviation) <= ON_TIME) return { kind: 'ontime', text: 'on time' };
  if (deviation < 0) return { kind: 'early', text: `${Math.round(-deviation)}s early` };
  return { kind: 'late', text: `${Math.round(deviation)}s late` };
}

export class BusScene extends Scene {
  /// `line` is the railway the road runs beside, so the bus works the same
  /// place the driver picked on the lines card, and `departure` is the service
  /// the run is picked with: the bus is taken out at that service's hour, as
  /// the railway's evening runs are picked off the day's working.
  constructor(game, line = 'soest', departure = 0) {
    super(game);
    this.line = line;
    this.departure = departure;
  }

  create() {
    setWorldLine(this.line);
    setWorking('passengers');
    // The road is never an event day: the stations are left as they are.
    setEventDay(null);

    // The service the run is picked with, and the hour it is worked in: the
    // evening and the night are taken out on the card like the railway's
    // evening runs, so the bus is worked to the hour that was chosen for it.
    // The weather is not booked with the service: every run draws its own.
    const service = DEPARTURES[this.departure] || DEPARTURES[0];
    this.timeOfDay = TIMES.find((entry) => entry.id === service.time) || TIMES[0];
    this.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];

    this.time = 0;
    this.state = 'running';
    this.clock = 0;
    this.score = 0;
    this.log = [];
    this.onTime = 0;
    this.missedStops = 0;
    this.carried = 0;
    // What the bus is left like at the end of the day: the handbrake is off,
    // and the depot is where the put-away is worked, laid past the last stop.
    this.handbrake = false;
    this.putAway = null;
    this.askedPutAway = false;
    // The minutes of delay the road has carried at the stops, which the
    // driver's record keeps beside the runs and the passengers.
    this.delayCarried = 0;
    this.recordOpen = false;
    this.record = readBusRecord();
    // The fares sold on board: one for every passenger who comes through the
    // door, printed out of the machine beside the driver.
    this.fares = 0;
    // Where the bus is and which way it is pointed. The road holds the rear
    // axle, and the body hangs ahead of it, so what is driven is the axle and
    // what is seen is the body swinging after it.
    this.rearDistance = 0;
    this.rearLateral = LANE;
    this.distance = AXLE_TO_CENTRE;
    this.lateral = LANE;
    this.speed = 0;
    // The wheel under the hand, the angle the front wheels have actually been
    // given, and the most lock the speed allows.
    this.steer = 0;
    this.wheelAngle = 0;
    this.lock = LOCK_AT_REST;
    this.heading = 0;
    this.yawRate = 0;
    this.lateralAccel = 0;
    // The weight of the bus: its lean out of the turn, its nose under the
    // brake, its pedals taking up and its wheels rolling.
    this.roll = 0;
    this.pitch = 0;
    this.accel = 0;
    this.throttlePedal = 0;
    this.brakePedal = 0;
    this.wheelSpin = 0;
    // Where the bus stands in the world, kept as a plain object and rewritten
    // each frame so nothing is allocated for it.
    this.pose = {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      forwardX: 0,
      forwardZ: -1,
      rightX: 1,
      rightZ: 0
    };
    this.view = 'cab';
    this.look = { yaw: 0, pitch: 0 };
    this.drag = null;
    this.camReady = false;
    this.doors = 0;
    this.doorsTarget = 0;
    this.aboard = 6;
    this.waitingNow = 0;
    this.boardedNow = 0;
    this.boardClock = 0;
    this.stopIndex = 0;
    this.stopPhase = 'approach';
    this.messageText = '';
    this.messageKind = 'info';
    this.messageTimer = 0;
    this.kerbClock = 0;
    this.hornOn = false;
    this.keys = new Set();
    this.hold = { throttle: false, brake: false, left: false, right: false };
    this.camPosition = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();
    this.cameraReady = false;

    // The day the road is worked on is the service's own, so the book it is
    // worked to is the one that hour is read off: the rush hour, the evening,
    // the night, and the Sunday and holiday book. The same stops, the same
    // ticket machine and the same records work it.
    this.holiday = Math.random() < 0.2;
    this.book = bookFor(this.timeOfDay.id, this.holiday);
    this.stops = buildStops(this.timeOfDay.id, 1);
    this.depot = depotFor(this.stops);
    this.livery = BUS_LIVERIES[Math.floor(Math.random() * BUS_LIVERIES.length)];
    this.startClock = service.start;
    // After dark the bus runs with its headlamps lit and its saloon lit
    // behind them, and the stops it works are lit as the boards on them glow.
    // In the day the lamps are dark, so they are put out at the depot.
    this.dark = this.timeOfDay.id !== 'morning';
    this.lights = this.dark;

    // The connection: one station forecourt of the run where a late train is
    // still coming in as the bus stands at the stop, and the bus holds the
    // doors for the people crossing from its platform.
    this.connection = null;
    this.connectionHeld = false;
    this.connectionStop = this.chooseConnectionStop();

    // The voice of the OV: the words the bus is saying at this moment, and the
    // working of the day's book that has been taken off the road, which every
    // stop's board names and the bus calls out once on its way.
    this.voiceWords = null;
    this.voiceTimer = 0;
    this.cancelledIndex = 1;
    this.cancelledSaid = false;

    // The stop a passenger has rung for from the saloon: which stop it is,
    // what it is called, and whether it has been stood at or gone past.
    this.request = null;

    // The hour: the sky, the haze and the two lights the railway is lit by.
    const time = this.timeOfDay;
    const background = new THREE.Color(time.background);
    if (this.weather.id === 'rain') background.multiplyScalar(0.82);
    if (this.weather.id === 'fog') background.multiplyScalar(0.9);
    if (this.weather.id === 'snow') background.lerp(new THREE.Color(0xdfe7ee), 0.45);
    this.root.background = background;
    this.root.fog = new THREE.Fog(
      background.clone(),
      this.weather.fogNear,
      this.weather.fogFar
    );

    this.root.add(new THREE.AmbientLight(time.ambientColour, time.ambientIntensity));
    const sun = new THREE.DirectionalLight(time.sunColour, time.sunIntensity);
    sun.position.set(time.sunOffset[0], time.sunOffset[1], time.sunOffset[2]);
    this.root.add(sun);

    // The railway itself, beside the road and untouched by the bus.
    const world = buildWorld(this.root, this.timeOfDay, this.weather);
    if (world.sky) world.sky.material.color.copy(new THREE.Color(time.skyTint));
    if (world.sky && this.weather.id === 'fog') world.sky.visible = false;
    if (world.lampGlow) world.lampGlow.visible = time.lampGlow;

    // The road, its stops and the crowd waiting under them.
    this.root.add(buildBusRoad());
    this.street = buildBusStops(this.stops, this.startClock, 1, this.book);
    this.root.add(this.street.group);
    // The other side of the road: the poles the buses working the other way
    // call at, so the traffic going the other way has stops of its own.
    this.farSide = buildBusStops(this.stops, this.startClock, -1, this.book);
    // The road trails into the depot past the last stop: the bay, the wash and
    // the fuel point the bus is put away at.
    this.root.add(buildBusDepot(this.depot));
    this.root.add(this.farSide.group);

    // The real-time displays at the stops, on both sides of the road: the next
    // workings off each of them, at the hour the road is actually being worked.
    this.displays = [...this.street.displays, ...this.farSide.displays];
    this.late = 0;
    this.displayClock = 0;
    this.displayStamps = new Map();
    // The screens are read once as the road is laid, so no stop is left blank.
    this.updateDisplays(1, true);

    // The next stop is marked over the road: a ring and an arrow, seen from a
    // long way off, so it is clear where the bus has to go.
    this.marker = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.18, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd45c })
    );
    ring.rotation.x = Math.PI / 2;
    this.marker.add(ring);
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.3, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd45c })
    );
    arrow.rotation.x = Math.PI;
    arrow.position.y = -1.5;
    this.marker.add(arrow);
    this.root.add(this.marker);
    // The few waiting after dark are stood along the road rather than
    // gathered at the stop mark, so a night stop is a place people wait at.
    // The people coming across from the late train are there already, out of
    // sight on the station side, until it is in.
    const coming = {};
    if (this.connectionStop >= 0) coming[this.connectionStop] = CONNECTION_PASSENGERS;
    this.crowd = buildBusCrowd(this.stops, this.dark ? 1 : 0, coming);
    this.root.add(this.crowd.group);

    // The bus being driven, and the two working the road the other way.
    this.bus = buildBus(this.livery);
    this.root.add(this.bus.group);
    // The inside of the bus is built into its body, so it leans and pitches
    // with the springs the driver is sitting on.
    this.interior = buildBusInterior(this.livery);
    this.bus.body.add(this.interior.group);
    setDestination(this.bus, `Lijn ${ROUTE.number} ${ROUTE.destination}`);

    // The headlamps after dark: a beam thrown down the road from the front of
    // the bus, lit with the lamps and the saloon and dark in the day.
    this.beam = new THREE.SpotLight(0xfff2d6, 0, 70, 0.42, 0.5, 1.1);
    this.root.add(this.beam);
    this.root.add(this.beam.target);
    this.setLamps();

    // The buses working the road the other way: four of them spaced down the
    // route, each calling at the stops on its own side as it comes to them.
    this.other = [0.18, 0.4, 0.63, 0.86].map((fraction, index) => {
      const livery = BUS_LIVERIES[index % BUS_LIVERIES.length];
      const model = buildBus(livery);
      this.root.add(model.group);
      setDestination(model, `Lijn ${ROUTE.number} ${ROUTE.destination}`);
      // The buses working the road the other way are lit after dark as the
      // driver's is: their headlamps are on and their saloons lit behind them.
      model.setHeadlights(this.dark);
      model.setSaloon(this.dark);

      const distance = fraction * ROUTE_LENGTH;
      let stop = this.stops.length - 1;
      for (let i = 0; i < this.stops.length; i++) {
        if (this.stops[i].at < distance) stop = i;
      }

      return {
        model,
        distance,
        speed: 9 + Math.random() * 2,
        doors: 0,
        wait: 0,
        stop,
        spin: 0
      };
    });

    this.ui = this.buildHud();
    this.addListeners();
    this.addLook();
    this.locate();
    this.message(
      `Lijn ${ROUTE.number} · ${ROUTE.destination} · ${this.timeOfDay.name.toLowerCase()} · ${this.weather.name.toLowerCase()}`,
      'info'
    );
    this.render();
  }

  // --- the layer the driver reads and presses ------------------------------

  buildHud() {
    registerIcons([
      'video',
      'chevron-left',
      'chevron-right',
      'chevron-up',
      'chevron-down',
      'door-open',
      'bell',
      'house',
      'pause',
      'star',
      'arrow-left'
    ]);
    clearHUD();

    const route = addText('', { left: '18px', top: '18px', ...CARD });
    const score = addText('', { right: '18px', top: '18px', textAlign: 'right', ...CARD });
    const next = addText('', { left: '18px', bottom: '188px', ...CARD });
    const people = addText('', {
      right: '18px',
      bottom: '188px',
      maxWidth: 'min(210px, 44vw)',
      textAlign: 'right',
      ...CARD
    });
    const speed = addText('', {
      left: '50%',
      bottom: '26px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      ...CARD
    });
    const notice = addText('', {
      left: '50%',
      top: '76px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      ...CARD
    });
    notice.style.display = 'none';

    // The voice of the OV in the bus: the Dutch line with the English read
    // underneath it, under the notice.
    const voiceNl = addText('', {
      ...CARD,
      left: '50%',
      top: '120px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      maxWidth: 'min(520px, 86vw)'
    });
    const voiceEn = addText('', {
      ...CARD,
      left: '50%',
      top: '152px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      maxWidth: 'min(520px, 86vw)',
      font: '600 12px/1.4 system-ui, -apple-system, sans-serif',
      color: '#a8c0d8'
    });
    voiceNl.style.display = 'none';
    voiceEn.style.display = 'none';

    // The stop a passenger has rung for: the lamp in the cab, naming the stop,
    // and the button that clears it once they are off.
    const request = addText('', {
      ...CARD,
      right: '18px',
      top: '92px',
      textAlign: 'right',
      borderColor: 'rgba(255, 190, 90, 0.75)'
    });
    request.style.display = 'none';
    const requestButton = addButton({
      icon: 'bell',
      label: 'Clear the stop request',
      style: {
        position: 'absolute',
        right: '18px',
        top: '168px',
        width: '64px',
        height: '64px'
      }
    });
    requestButton.style.display = 'none';
    requestButton.addEventListener('pointerdown', () => this.clearRequest());

    const results = addText('', {
      ...CARD,
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      textAlign: 'center',
      padding: '22px 26px',
      maxWidth: 'min(560px, 86vw)',
      fontSize: '14px'
    });
    results.style.display = 'none';

    // The bus driver's record: a card of the runs taken on this device,
    // reached from the result of a service.
    const recordCard = addText('', {
      ...CARD,
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      textAlign: 'center',
      padding: '22px 26px',
      maxWidth: 'min(520px, 86vw)',
      minWidth: 'min(420px, 82vw)',
      fontSize: '14px',
      lineHeight: '1.9'
    });
    recordCard.style.display = 'none';

    const recordButton = addButton({
      icon: 'star',
      label: "The bus driver's record",
      style: {
        position: 'absolute',
        width: '56px',
        height: '56px',
        left: '50%',
        top: 'calc(50% + 116px)',
        transform: 'translateX(-50%)',
        display: 'none'
      }
    });
    recordButton.addEventListener('pointerdown', () => this.openBusRecord());

    const recordBack = addButton({
      icon: 'arrow-left',
      label: 'Back to the result',
      style: {
        position: 'absolute',
        width: '56px',
        height: '56px',
        left: '50%',
        bottom: '28px',
        transform: 'translateX(-50%)',
        display: 'none'
      }
    });
    recordBack.addEventListener('pointerdown', () => this.closeBusRecord());

    const control = (icon, label, style) =>
      addButton({
        icon,
        label,
        style: { position: 'absolute', width: '64px', height: '64px', ...style }
      });

    const steerLeft = control('chevron-left', 'Steer left', {
      left: '18px',
      bottom: '30px'
    });
    const steerRight = control('chevron-right', 'Steer right', {
      left: '94px',
      bottom: '30px'
    });
    const throttle = control('chevron-up', 'Accelerate', {
      right: '94px',
      bottom: '30px'
    });
    const brake = control('chevron-down', 'Brake', {
      right: '18px',
      bottom: '30px'
    });
    const viewButton = control('video', 'View', { right: '18px', bottom: '178px' });
    viewButton.addEventListener('pointerdown', () => this.toggleView());
    const doors = control('door-open', 'Doors', { left: '18px', bottom: '104px' });
    const horn = control('bell', 'Horn', { left: '94px', bottom: '104px' });
    const pause = control('pause', 'Pause', { right: '94px', bottom: '104px' });
    const home = control('house', 'Home', { right: '18px', bottom: '104px' });

    // The movement buttons are held, so they take their state from the press
    // and the release rather than from a single tap.
    const hold = (element, flag) => {
      element.addEventListener('pointerdown', () => {
        this.hold[flag] = true;
      });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
        element.addEventListener(type, () => {
          this.hold[flag] = false;
        });
      }
    };
    hold(steerLeft, 'left');
    hold(steerRight, 'right');
    hold(throttle, 'throttle');
    hold(brake, 'brake');

    doors.addEventListener('pointerdown', () => this.toggleDoors());
    horn.addEventListener('pointerdown', () => {
      this.hornOn = true;
      hornStart();
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      horn.addEventListener(type, () => {
        if (!this.hornOn) return;
        this.hornOn = false;
        hornStop();
      });
    }
    pause.addEventListener('pointerdown', () => this.togglePause());
    home.addEventListener('pointerdown', () => this.goHome());

    return {
      route,
      score,
      next,
      people,
      speed,
      notice,
      voiceNl,
      voiceEn,
      request,
      requestButton,
      results,
      recordCard,
      recordButton,
      recordBack,
      viewButton,
      steerLeft,
      steerRight,
      throttle,
      brake,
      doors,
      horn,
      pause,
      home
    };
  }

  /// A finger or the mouse on the glass turns the driver's head: the look
  /// comes back to the road on its own once it is let go.
  addLook() {
    this.canvas = this.game.renderer.domElement;
    if (!this.canvas) return;

    this.onPointerDown = (event) => {
      if (this.view !== 'cab' || this.state !== 'running') return;
      this.drag = { x: event.clientX, y: event.clientY };
    };
    this.onPointerMove = (event) => {
      if (!this.drag || this.view !== 'cab') return;
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      this.drag = { x: event.clientX, y: event.clientY };
      this.look.yaw = clamp(this.look.yaw - dx * 0.005, -1.3, 1.3);
      this.look.pitch = clamp(this.look.pitch - dy * 0.0035, -0.5, 0.38);
    };
    this.onPointerUp = () => {
      this.drag = null;
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerUp);
  }

  /// Swaps between the driving seat and the view from behind the bus.
  toggleView() {
    this.view = this.view === 'cab' ? 'outside' : 'cab';
    this.look.yaw = 0;
    this.look.pitch = 0;
    this.viewButtonLabel();
    click();
    haptic('switchClick');
  }

  /// The view button says which view it goes to.
  viewButtonLabel() {
    const label = this.view === 'cab' ? 'Outside view' : 'Back in the cab';
    if (this.ui && this.ui.viewButton) {
      this.ui.viewButton.setAttribute('aria-label', label);
    }
  }

  addListeners() {
    this.keyDown = (event) => {
      const code = event.code;
      const used = [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'KeyE',
        'KeyB',
        'KeyL',
        'KeyH',
        'KeyJ',
        'KeyK',
        'KeyP',
        'KeyR',
        'Escape',
        'Enter'
      ];
      if (used.includes(code)) event.preventDefault();

      if (this.state === 'results') {
        if (this.recordOpen) {
          if (code === 'KeyJ' || code === 'Escape' || code === 'Enter') {
            this.closeBusRecord();
          }
          return;
        }
        if (code === 'KeyJ') this.openBusRecord();
        else if (code === 'KeyR' || code === 'Enter' || code === 'Space') this.restart();
        else if (code === 'KeyH') this.goHome();
        return;
      }

      if (event.repeat) return;
      if (code === 'KeyH') {
        this.goHome();
        return;
      }
      if (code === 'KeyR') {
        this.restart();
        return;
      }
      if (code === 'Escape' || code === 'KeyP') {
        this.togglePause();
        return;
      }
      if (code === 'KeyE') {
        this.toggleDoors();
        return;
      }
      if (code === 'KeyC') {
        this.toggleView();
        return;
      }
      // The lamp of the stop a passenger rang for is cleared on the K.
      if (code === 'KeyK') {
        this.clearRequest();
        return;
      }
      // The lamps of the bus, and the handbrake it is left standing on.
      if (code === 'KeyL') {
        this.lights = !this.lights;
        this.setLamps();
        this.message(`Lights ${this.lights ? 'on' : 'off'}`, 'info');
        return;
      }
      if (code === 'KeyB') {
        this.handbrake = !this.handbrake;
        this.message(`Handbrake ${this.handbrake ? 'on' : 'off'}`, this.handbrake ? 'good' : 'warn');
        return;
      }
      if (code === 'Space') {
        this.hornOn = true;
        hornStart();
        return;
      }
      this.keys.add(code);
    };

    this.keyUp = (event) => {
      this.keys.delete(event.code);
      if (event.code === 'Space' && this.hornOn) {
        this.hornOn = false;
        hornStop();
      }
    };

    // A key held as the page loses the keyboard would stay down for ever.
    this.onBlur = () => {
      this.keys.clear();
      for (const flag of Object.keys(this.hold)) this.hold[flag] = false;
      if (this.hornOn) {
        this.hornOn = false;
        hornStop();
      }
    };

    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.onBlur);
  }

  // --- the real-time displays at the stops -------------------------------------

  /// The screens at the stops about the bus, read again about once a second:
  /// the next three workings off each stop, the hour they are actually
  /// running at, and the lamp over the stop once it is dark.
  updateDisplays(dt, force = false) {
    this.displayClock += dt;
    if (!force && this.displayClock < 1) return;
    this.displayClock = 0;

    // The stops are lit and the boards on them glow with the hour after dark:
    // a night stop reads as Dutch public transport rather than a pole in a field.
    const lit = this.dark;
    for (const display of this.displays) {
      // A stop a long way up or down the road is not in the picture: its
      // screen is left as it was until the bus comes up to it.
      if (Math.abs(display.stop.at - this.distance) > 340) continue;

      const rows = this.displayRows(display.stop);
      const note = this.stopNote(display.stop);
      const stamp =
        `${rows
          .map((row) => row.time + row.connection + row.delay + (row.cancelled ? 'X' : ''))
          .join('|')}|${note}` +
        (lit ? 'lit' : 'day');
      if (this.displayStamps.get(display) === stamp) continue;
      this.displayStamps.set(display, stamp);
      paintStopDisplay(display, { rows, lit, note });
    }
  }

  /// The three workings off a stop, at the hour the road is running them: a
  /// bus that is late carries its lateness onto the whole board, so the stop
  /// ahead reads the time the bus will really be there.
  displayRows(stop) {
    const connection = this.connectionOf(stop);
    const rows = [];
    for (let i = 0; i < 3; i++) {
      const booked = bookedOff(stop, this.startClock, this.book, i);
      const late = delayAt(this.startClock, stop, this.book, this.clock, i);
      rows.push({
        time: clockFace(booked),
        connection,
        delay: late > 0 ? `+${late}` : 'op tijd',
        // One working of the book has been taken off the road, and the board
        // of every stop names it as it is.
        cancelled: i === this.cancelledIndex
      });
    }
    return rows;
  }

  /// What a working off the stop connects with: the platform of the station
  /// the stop stands at, or the station the road runs on to between them.
  connectionOf(stop) {
    if (stop.station >= 0) {
      const station = STATIONS[stop.station];
      return station ? `Spoor ${station.platform}` : 'Station';
    }
    const next = STATIONS.find((station) => station.at > stop.at);
    return next ? next.name : 'Baarn';
  }

  /// What the stop itself is saying, along the foot of its screen: the bus is
  /// here, or the road is running late — nothing that is not so.
  stopNote(stop) {
    if (
      this.stopPhase === 'stopped' &&
      this.stops[this.stopIndex] &&
      this.stops[this.stopIndex].index === stop.index
    ) {
      return 'Bus is er';
    }
    if (this.late > 60) return `Vertraagd +${Math.round(this.late / 60)}`;
    return '';
  }

  // --- the voice of the OV ---------------------------------------------------

  /// What the bus says: the Dutch line is spoken where the browser has a Dutch
  /// voice, and the English one is read underneath it on the screen either way.
  speak(words) {
    if (!words) return;
    this.voiceWords = words;
    this.voiceTimer = 7;
    announce(words.nl, words.en);
  }

  /// What the stop connects with, for the announcement: the platform of the
  /// station it stands at, or the station the road runs on to between stops.
  connectionWords(stop) {
    if (stop.station >= 0) {
      const station = STATIONS[stop.station];
      return connectionTo(
        station ? station.platform : null,
        station ? station.name : 'het station'
      );
    }
    const next = STATIONS.find((station) => station.at > stop.at);
    return connectionTo(null, next ? next.name : 'Baarn');
  }

  // --- the connection: the bus holds for a late train --------------------------

  /// One station forecourt of the run has a late train coming in while the bus
  /// stands at the stop: its people cross from the platform, and the bus holds
  /// the doors for them. It is a station stop with another still to come, so
  /// the hold is part of the run rather than something at the very end of it.
  chooseConnectionStop() {
    const places = this.stops.filter(
      (stop) => stop.station >= 0 && stop.index > 0 && stop.index < this.stops.length - 1
    );
    if (!places.length) return -1;
    return places[Math.floor(Math.random() * places.length)].index;
  }

  /// The working the bus is holding for: the railway's next working, read off
  /// the day's timetable as the trains are numbered.
  connectionTrain() {
    const departure = DEPARTURES[(this.departure + 1) % Math.max(1, DEPARTURES.length)];
    if (departure && departure.number) return departure.number;
    return String(4050 + (this.departure + 1) * 22);
  }

  /// The bus draws up at the forecourt where the connection is held: the train
  /// is running late, and its people are still to come across.
  setupConnection(stop) {
    this.connection = {
      station: stop.name,
      number: this.connectionTrain(),
      left: CONNECTION_WAIT,
      arrived: false,
      crossed: false,
      leftEarly: false
    };
    this.message(
      `Holding for trein ${this.connection.number} — the connection is running late`,
      'warn'
    );
    click();
    haptic('doorChime');
  }

  /// One frame of the hold: the seconds count down, the late train comes in and
  /// its people walk across to the bus, and the connection is made once they
  /// are all aboard. A bus that draws away with the hold still on is down as
  /// gone without it.
  updateConnection(dt) {
    const hold = this.connection;
    if (!hold || this.stopPhase !== 'stopped') return;

    // Drawn off the stop with the connection still to be made: the people off
    // the late train are left on the forecourt, which costs the run.
    const stop = this.stops[this.stopIndex];
    if (
      !hold.crossed &&
      !hold.leftEarly &&
      stop &&
      (this.speed > 0.6 || this.distance > stop.at + CONNECTION_GONE)
    ) {
      this.penaliseEarlyDeparture();
      return;
    }

    hold.left = Math.max(0, hold.left - dt);
    if (!hold.arrived && hold.left <= 0) {
      hold.arrived = true;
      // The late train has drawn in: its people come across the forecourt and
      // join the queue at the stop, so the boarding takes longer than it did.
      this.waitingNow += CONNECTION_PASSENGERS;
      if (stop) stop.waiting = this.waitingNow;
      this.crowd.arriveAtStop(stop ? stop.index : this.stopIndex);
      this.message(
        `Trein ${hold.number} is in · ${CONNECTION_PASSENGERS} coming across`,
        'info'
      );
      click();
      haptic('doorChime');
    }

    if (hold.arrived && !hold.crossed && this.boardedNow >= this.waitingNow) {
      hold.crossed = true;
      this.connectionHeld = true;
      this.score += CONNECTION_BONUS;
      this.log.push({
        label: `Held the connection at ${hold.station}`,
        points: CONNECTION_BONUS
      });
      this.message(`Connection made · trein ${hold.number} · +${CONNECTION_BONUS}`, 'good');
      successTone();
      haptic('stationStop');
    }
  }

  /// The hold for the card: the seconds left to wait, the people still
  /// crossing, or the connection made.
  connectionNote() {
    const hold = this.connection;
    if (!hold || this.stopPhase !== 'stopped') return '';
    if (hold.leftEarly) return `Left without trein ${hold.number}`;
    if (hold.crossed) return `Connection made with trein ${hold.number}`;
    if (!hold.arrived) {
      return `Holding for trein ${hold.number} · ${Math.ceil(hold.left)}s to arrive`;
    }
    return `Trein ${hold.number} in · ${Math.max(0, this.waitingNow - this.boardedNow)} crossing`;
  }

  /// Drawing away before the connection's people are across costs the run, and
  /// the hold is given up rather than left counting on the card.
  penaliseEarlyDeparture() {
    const hold = this.connection;
    if (!hold || hold.crossed || hold.leftEarly) return;
    hold.leftEarly = true;
    this.addPenalty(
      CONNECTION_EARLY_PENALTY,
      `Left before trein ${hold.number} at ${hold.station}`
    );
    haptic('spad');
  }

  /// The doors stay open while the connection is held: the late train's people
  /// are still to come across, and the same button and key that hold a train
  /// for a connection hold the bus for one.
  connectionHeldOpen() {
    const hold = this.connection;
    return Boolean(hold && !hold.crossed && !hold.leftEarly);
  }

  // --- the run ---------------------------------------------------------------

  update(dt) {
    this.time += dt;

    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.voiceTimer > 0) this.voiceTimer -= dt;

    if (this.state === 'running') {
      this.clock += dt;
      this.drive(dt);
      this.workStops(dt);
      this.updateConnection(dt);
      this.updateDisplays(dt);
    }

    // The doors are worked by one figure: shut, opening or open.
    const rate = dt * 1.8;
    if (this.doorsTarget > this.doors) {
      this.doors = Math.min(this.doorsTarget, this.doors + rate);
    } else if (this.doorsTarget < this.doors) {
      this.doors = Math.max(this.doorsTarget, this.doors - rate);
    }

    // The look comes back to the road on its own once the glass is let go.
    if (!this.drag) {
      const back = Math.min(1, dt * 2.2);
      this.look.yaw *= 1 - back;
      this.look.pitch *= 1 - back;
    }

    this.moveOthers(dt);
    this.crowd.update(dt);
    this.placeBus();
    this.markStop();
    this.viewButtonLabel();
    this.positionCamera(dt);
    this.render();
  }

  drive(dt) {
    const keys = this.keys;
    const throttle = this.hold.throttle || keys.has('KeyW') || keys.has('ArrowUp');
    const brake = this.hold.brake || keys.has('KeyS') || keys.has('ArrowDown');
    const left = this.hold.left || keys.has('KeyA') || keys.has('ArrowLeft');
    const right = this.hold.right || keys.has('KeyD') || keys.has('ArrowRight');

    this.workWheel(dt, left, right);
    this.workPedals(dt, throttle, brake);
    this.workFrontWheels(dt);
    this.trackAxle(dt);
    this.leanBody(dt);

    setRailNoise(Math.min(1, this.speed / 14));

    if (this.distance >= ROUTE_LENGTH - 18) this.finish(false);
  }

  /// The steering wheel under the driver's hand. It never snaps over: it goes
  /// across at the pace a hand can take it, and once it is let go the castor
  /// brings it back to the middle — hardly at all with the bus standing, and
  /// firmly the faster the bus is rolling.
  workWheel(dt, left, right) {
    const wanted = (right ? 1 : 0) - (left ? 1 : 0);

    if (wanted !== 0) {
      const step = WHEEL_TURN_RATE * dt;
      const gap = wanted - this.steer;
      this.steer =
        Math.abs(gap) <= step ? wanted : this.steer + Math.sign(gap) * step;
    } else {
      const rate = 0.55 + Math.min(1.9, Math.max(0, this.speed) * 0.16);
      const step = rate * dt;
      this.steer =
        Math.abs(this.steer) <= step ? 0 : this.steer - Math.sign(this.steer) * step;
    }

    this.steer = clamp(this.steer, -1, 1);
    if (Math.abs(this.steer) < 1e-4) this.steer = 0;
  }

  /// The pedals. A bus takes up its throttle and its brake over a moment
  /// rather than in a frame, pulls away heavily, and comes up to its speed
  /// slowly, the way twelve tonnes does.
  workPedals(dt, throttle, brake) {
    const ramp = 1 - Math.exp(-dt * 3.4);
    this.throttlePedal += ((throttle ? 1 : 0) - this.throttlePedal) * ramp;
    this.brakePedal += ((brake ? 1 : 0) - this.brakePedal) * ramp;

    const top = ROUTE.limit / 3.6;
    const before = this.speed;
    let accel = 0;

    if (this.doors > 0.05) {
      // The doors are open, so the interlock holds the bus where it stands.
      accel = -4.5;
    } else if (this.handbrake) {
      // The handbrake is on: the bus does not move, whatever the pedals say.
      accel = -4.5;
    } else {
      // The pull tails off as the speed comes up, and the rolling resistance
      // holds it a shade under the limit.
      const pull = 1.5 * (1 - Math.min(1, Math.max(0, this.speed) / top) * 0.55);
      accel += this.throttlePedal * pull;
      accel -= this.brakePedal * 3.1;
      accel -= 0.1 + Math.max(0, this.speed) * 0.02;
    }

    this.speed = clamp(this.speed + accel * dt, 0, top + 0.6);
    if (this.handbrake) this.speed = 0;
    this.accel = dt > 0 ? (this.speed - before) / dt : 0;
  }

  /// The front wheels are given only as much lock as the speed allows — forty
  /// degrees at a crawl, a few degrees at fifty kilometres an hour — and they
  /// take it up with the play in the linkage and the give in the tyres, never
  /// in one frame.
  workFrontWheels(dt) {
    const speed = Math.max(0, this.speed);
    // The most the bus may lean: the lock that asks for it falls away with the
    // square of the speed, so a fast bus answers the wheel much less.
    const allowed = Math.atan(
      (WHEELBASE * LATERAL_LIMIT) / Math.max(speed * speed, 0.05)
    );
    this.lock = Math.min(LOCK_AT_REST, allowed);

    const wanted = this.steer * this.lock;
    this.wheelAngle += (wanted - this.wheelAngle) * (1 - Math.exp(-dt * 8.5));
    if (Math.abs(this.wheelAngle) < 1e-5) this.wheelAngle = 0;
  }

  /// Where the bus actually goes. The rear axle rolls along the line it is
  /// pointed at and the front wheels do the turning, so the back end cuts the
  /// corner, the long tail swings out after it, and the bus takes more room
  /// to come round than a car ever would.
  trackAxle(dt) {
    const speed = Math.max(0, this.speed);

    // The yaw of the body: what the front wheels ask for, less the road
    // turning underneath it, so a bus follows a bend without the wheel on it.
    const curvature = routeCurvature(this.rearDistance);
    let yawRate = 0;
    if (speed > 0.01) {
      yawRate =
        (speed * Math.tan(this.wheelAngle)) / WHEELBASE -
        curvature * speed * Math.cos(this.heading);
    }
    this.yawRate = yawRate;
    this.heading = clamp(this.heading + yawRate * dt, -MAX_HEADING, MAX_HEADING);

    // The rear axle goes where the body points, and it is the part the road
    // holds: the tail follows the front, never the other way about.
    const forward = Math.cos(this.heading);
    const sideways = Math.sin(this.heading);
    this.rearDistance = clamp(
      this.rearDistance + speed * forward * dt,
      0,
      ROUTE_LENGTH
    );
    this.rearLateral += speed * sideways * dt;

    // The body hangs ahead of the rear axle, so the nose leads into the turn.
    let centre = this.rearLateral + AXLE_TO_CENTRE * Math.sin(this.heading);

    // The kerb is the edge of the bus's world. Up against it the wheels cannot
    // be turned into it any further: the bus scrubs along it and loses speed,
    // and it is the driver's own pull that has to be taken off.
    const edge = KERB;
    if (Math.abs(centre) > edge) {
      const side = Math.sign(centre);
      centre = side * edge;
      this.rearLateral = centre - AXLE_TO_CENTRE * Math.sin(this.heading);
      if (Math.sign(this.heading) === side) {
        this.heading *= 1 - Math.min(1, dt * 4);
      }
      this.speed *= 1 - Math.min(1, dt * 2);
      this.kerbClock -= dt;
      if (this.kerbClock <= 0) {
        this.kerbClock = 1.6;
        this.addPenalty(30, 'Wheel on the kerb');
      }
    }

    this.distance = clamp(
      this.rearDistance + AXLE_TO_CENTRE * Math.cos(this.heading),
      0,
      ROUTE_LENGTH
    );
    this.lateral = centre;
    this.wheelSpin -= (speed * dt) / WHEEL_RADIUS;
  }

  /// The weight of the bus on its springs: it leans out of the turn, and its
  /// nose dips when the brake goes down and lifts again as it comes off.
  leanBody(dt) {
    const lean = (this.speed * this.speed * Math.tan(this.wheelAngle)) / WHEELBASE;
    this.lateralAccel = lean;

    const wantedRoll = clamp(lean * BODY_ROLL, -0.05, 0.05);
    const wantedPitch = clamp(this.accel * BODY_PITCH, -0.022, 0.022);
    const k = 1 - Math.exp(-dt * 3.6);

    this.roll += (wantedRoll - this.roll) * k;
    this.pitch += (wantedPitch - this.pitch) * k;
  }

  workStops(dt) {
    if (this.state !== 'running') return;

    const stop = this.stops[this.stopIndex];
    const last = this.stops[this.stops.length - 1];

    if (!stop) {
      // The last stop has been worked: the road runs on into the depot, and
      // the bus is put away there.
      this.workPutAway();
      return;
    }

    const remaining = stop.at - this.distance;

    if (this.stopPhase === 'approach') {
      this.waitingNow = stop.waiting || 0;
      // The stop is called as the bus comes up to it, and the working that has
      // been taken off the road is named on the way there.
      if (!stop.called && remaining <= 260 && remaining > 0) {
        stop.called = true;
        this.speak(nextStop(stop.name));
      }
      if (!this.cancelledSaid && this.stopIndex >= 1 && remaining <= 700 && remaining > 0) {
        this.cancelledSaid = true;
        const booked = bookedOff(stop, this.startClock, this.book, this.cancelledIndex);
        this.speak(cancelledWorking(clockFace(booked)));
      }
      if (this.speed < 0.3 && Math.abs(remaining) <= 8) {
        this.arrive(stop);
      } else if (remaining < -16) {
        // The stop has gone by: the people waiting there are left standing,
        // and the service is down as it is.
        this.missedStops += 1;
        this.speak(missedStop(stop.name));
        // A stop that was rung for and gone past is down as a missed stop, and
        // its request is left on the board naming it.
        const rungFor = Boolean(this.request && this.request.index === this.stopIndex);
        if (rungFor) this.request.missed = true;
        this.addPenalty(
          110,
          rungFor ? `Ran past ${stop.name} · stop request left` : `Ran past ${stop.name}`
        );
        haptic('spad');
        this.stopIndex += 1;
      }
      return;
    }

    // The doors are open: the crowd comes aboard, a passenger every half
    // second, until the stop is empty or the bus is full.
    if (this.stopPhase === 'stopped' && this.doors > 0.6) {
      this.boardClock += dt;
      while (
        this.boardClock >= 0.5 &&
        this.boardedNow < this.waitingNow &&
        this.aboard < 60
      ) {
        this.boardClock -= 0.5;
        this.boardedNow += 1;
        this.aboard += 1;
        // Every one of them is a fare, and the machine prints a ticket for it.
        this.fares += 1;
        if (this.interior) this.interior.print();
        haptic('tick');
      }
    }

    // The last stop has been worked and the doors are shut, so the road runs
    // on to the depot and the bus is put away there.
    if (
      this.stopPhase === 'approach' &&
      this.stopIndex >= this.stops.length &&
      this.distance > last.at
    ) {
      this.askedPutAway = false;
    }
  }

  arrive(stop) {
    this.stopPhase = 'stopped';
    this.doorsTarget = 1;
    this.boardClock = 0;
    this.boardedNow = 0;
    this.waitingNow = stop.waiting;

    const remaining = stop.at - this.distance;
    const deviation = this.clock - stop.due;
    // How late the road is running, which is what the stops ahead show.
    this.late = Math.max(0, Math.min(900, deviation));
    this.delayCarried += Math.round(this.late / 60);
    // The bus calls the stop it has drawn up at, and everything waiting there.
    this.speak(arriving(stop.name, this.connectionWords(stop), Math.round(this.late / 60)));
    // The machine names the fare stage the bus is standing in.
    if (this.interior) this.interior.setStage(this.stopIndex + 1, stop.name);
    const state = punctuality(deviation);
    const accuracy = Math.max(0, 1 - Math.abs(remaining) / 8);

    let points = 90 + Math.round(70 * accuracy);
    if (state.kind === 'ontime') {
      points += 60;
      this.onTime += 1;
    } else if (state.kind === 'early') {
      points -= Math.min(30, Math.max(4, Math.round(-deviation * 0.5)));
    } else {
      points -= Math.min(60, Math.max(6, Math.round(deviation * 1.2)));
    }

    this.score += points;
    this.log.push({ label: `${stop.name} · ${state.text}`, points });

    // The stop a passenger rang for has been stood at: a small bonus for it.
    if (this.request && this.request.index === this.stopIndex && !this.request.served) {
      this.request.served = true;
      this.score += 25;
      this.log.push({ label: `Stop request · ${stop.name}`, points: 25 });
      this.message(`Stop request answered · ${stop.name} · +25`, 'good');
    }
    this.message(
      `${stop.name} · ${state.text} · ${points >= 0 ? '+' : ''}${points}`,
      state.kind === 'ontime' ? 'good' : 'warn'
    );
    successTone();
    haptic('stationStop');

    // The people getting off, and the crowd at the stop walking to the door.
    const off = Math.min(this.aboard, 1 + Math.floor(Math.random() * 3));
    this.aboard -= off;
    this.carried += off;
    this.crowd.openDoors(stop.index, this.distance, this.lateral + 1.15);

    // One forecourt of the run holds for a late train: the bus waits there
    // while its people cross from the platform. It is said after the stop
    // itself, so the driver is told what the hold is for.
    if (stop.index === this.connectionStop && !this.connection) {
      this.setupConnection(stop);
    }
  }

  closeDoors() {
    const stop = this.stops[this.stopIndex];

    // The connection is still held: the doors stay open for the people off the
    // late train, and the bus is not taken away from the stop without them.
    if (this.connectionHeldOpen()) {
      this.doorsTarget = 1;
      const hold = this.connection;
      this.message(
        `Holding for trein ${hold.number} — the doors stay open`,
        'warn'
      );
      click();
      haptic('switchClick');
      return;
    }

    this.doorsTarget = 0;

    if (!stop || this.stopPhase !== 'stopped') return;

    const left = this.waitingNow - this.boardedNow;
    let points = 20 + this.boardedNow * 6;

    if (left > 0) {
      points -= left * 25;
      this.message(`${left} left behind at ${stop.name}`, 'warn');
      failTone();
    } else {
      this.message(`All aboard at ${stop.name} · +${points}`, 'good');
      successTone();
      haptic('doorChime');
    }

    this.score += points;
    this.log.push({ label: `Doors shut at ${stop.name}`, points });
    this.crowd.closeDoors(stop.index);
    this.stopPhase = 'approach';
    this.stopIndex += 1;
    this.waitingNow = 0;
    this.boardedNow = 0;
    // The machine moves on to the fare stage of the section ahead.
    if (this.interior) {
      const ahead = this.stops[this.stopIndex];
      this.interior.setStage(
        this.stopIndex + 1,
        ahead ? `${stop.name} – ${ahead.name}` : stop.name
      );
    }
    // Somebody aboard rings for the stop the bus is now running at.
    this.ringForNext();
    click();
  }

  /// A passenger rings for the stop ahead from the saloon: the bell is struck
  /// in the cab and the lamp comes on naming the stop the bus has to stand at.
  /// Not every stop is asked for, and only somebody aboard can ask for one.
  ringForNext() {
    const stop = this.stops[this.stopIndex];
    if (!stop || this.request) return;
    if (this.aboard <= 0) return;
    if (Math.random() > 0.6) return;
    this.request = { index: this.stopIndex, name: stop.name, served: false, missed: false };
    requestBell();
    haptic('doorChime');
    this.message(`Stop requested · ${stop.name}`, 'info');
  }

  /// The lamp is cleared from the cab once the passenger who rang it is off.
  clearRequest() {
    if (!this.request) return;
    this.request = null;
    this.message('Stop request lamp cleared', 'info');
    click();
    haptic('switchClick');
  }

  toggleDoors() {
    if (this.state !== 'running') return;

    if (this.stopPhase === 'stopped') {
      if (this.doorsTarget > 0) {
        this.closeDoors();
      } else if (this.connectionHeldOpen()) {
        // The doors are shut on the card but the hold is still on: the bus
        // keeps them open for the connection.
        this.closeDoors();
      } else if (this.speed < 0.3) {
        this.doorsTarget = 1;
        this.boardClock = 0;
        haptic('doorChime');
        click();
      } else {
        this.message('The bus is still moving', 'warn');
      }
      return;
    }

    this.message('The doors are worked at the stop', 'warn');
  }

  /// The buses working the road the other way: each runs down to the next stop
  /// on its own side, brakes for it, stands there with its doors open while
  /// people get on and off, and pulls away again — so the road is a road with
  /// a service on it rather than two boxes sliding past.
  moveOthers(dt) {
    if (this.state === 'paused') return;

    for (const other of this.other) {
      if (other.wait > 0) {
        // Standing at the stop, the doors open and the people coming aboard.
        other.wait -= dt;
        other.speed = Math.max(0, other.speed - 8 * dt);
        other.doors = Math.min(1, other.doors + dt * 3);
        if (other.wait <= 0) {
          other.stop = other.stop > 0 ? other.stop - 1 : this.stops.length - 1;
        }
      } else {
        other.doors = Math.max(0, other.doors - dt * 3);
        const stop = this.stops[other.stop];
        const gap = stop ? other.distance - stop.at : 999;
        // Easing down for the stop ahead, and away from it again once it is
        // behind: a bus rarely runs at its limit for long.
        const wanted = gap > 0 && gap < 26 ? Math.min(11, gap * 0.5) : 11;
        other.speed += (wanted - other.speed) * Math.min(1, dt * 1.5);
        if (stop && gap <= 0.7 && other.speed < 1.6) {
          other.distance = stop.at;
          other.speed = 0;
          other.wait = 4 + Math.random() * 3;
        }
      }

      // They work the other way down the road, so the distance runs back.
      other.distance -= other.speed * dt;
      if (other.distance < -4) {
        other.distance += ROUTE_LENGTH;
        other.stop = this.stops.length - 1;
      }

      const point = busPoint(other.distance, -LANE);
      other.model.group.position.set(point.x, point.y, point.z);
      other.model.group.rotation.y = -point.theta + Math.PI;
      other.model.setOpen(other.doors);
      other.spin -= (other.speed * dt) / WHEEL_RADIUS;
      other.model.setWheelSpin(other.spin);
    }
  }

  /// The lamps the bus is running with: after dark the headlamps are lit, the
  /// saloon is lit behind the driver and the beam is thrown down the road; in
  /// the day they are dark, and the depot puts them out at the end of the run.
  setLamps() {
    const on = this.lights;
    const afterDark = this.dark;
    this.bus.setHeadlights(on);
    this.bus.setSaloon(on && afterDark);
    this.interior.setSaloon(on && afterDark);
    // The beam of a bus is a short one: it lights the road just ahead rather
    // than the line the railway's headlight is thrown down.
    this.beam.intensity = on ? this.timeOfDay.beam * 0.5 : 0;
  }

  placeBus() {
    const point = busPoint(this.distance, this.lateral);
    const yaw = point.theta + this.heading;
    const pose = this.pose;

    this.bus.group.position.set(point.x, point.y, point.z);
    this.bus.group.rotation.y = -yaw;
    this.bus.setOpen(this.doors);
    this.bus.setSteer(this.wheelAngle);
    this.bus.setWheelSpin(this.wheelSpin);
    this.bus.body.rotation.set(this.pitch, 0, this.roll);

    if (this.interior) {
      this.interior.setDoors(this.doors > 0.5);
      this.interior.tick(1 / 60);
      this.interior.setHorn(this.hornOn);
      this.interior.setSteer(this.steer);
    }

    // The bus's own frame, which the camera reads: the seat turns with the
    // body, and the chase view sits behind the tail it is following.
    pose.x = point.x;
    pose.y = point.y;
    pose.z = point.z;
    pose.yaw = yaw;
    pose.forwardX = Math.sin(yaw);
    pose.forwardZ = -Math.cos(yaw);
    pose.rightX = Math.cos(yaw);
    pose.rightZ = Math.sin(yaw);

    // The beam is thrown from the headlamps down the road, and nothing behind
    // the bus is lit by it.
    this.beam.position.set(
      pose.x + pose.forwardX * 5.8,
      pose.y + 1.0,
      pose.z + pose.forwardZ * 5.8
    );
    this.beam.target.position.set(
      pose.x + pose.forwardX * 44,
      pose.y + 0.25,
      pose.z + pose.forwardZ * 44
    );
  }

  /// The mark over the next stop, which is where the bus has to be put.
  markStop() {
    const stop = this.stops[this.stopIndex];
    if (!stop) {
      this.marker.visible = false;
      return;
    }
    const spot = busPoint(stop.at, 0, 9);
    this.marker.position.set(spot.x, spot.y, spot.z);
    this.marker.rotation.y = this.time * 0.6;
    this.marker.visible = true;
  }

  /// The bus is seen from behind and above, so the road ahead of it reads as
  /// the line does from the chase view of the train, or from the driving seat
  /// inside the bus with the dashboard in front of the driver.
  positionCamera(dt) {
    const camera = this.game.camera;
    const pose = this.pose;

    if (this.view === 'cab') {
      // The seat is on the left of the bus, behind the wheel: the eye sits over
      // it, above the dash and below the roof, looking out through the glass.
      const eyeX = pose.x + pose.rightX * -0.55 + pose.forwardX * 3.55;
      const eyeZ = pose.z + pose.rightZ * -0.55 + pose.forwardZ * 3.55;
      const eyeY = pose.y + 2.2;

      // Down the road the bus is pointed, with the look-around on top of it so
      // a finger on the glass turns the head.
      const phi = pose.yaw + this.look.yaw;
      const reach = 26;
      camera.position.set(eyeX, eyeY, eyeZ);
      camera.lookAt(
        eyeX + Math.sin(phi) * reach,
        eyeY + Math.tan(this.look.pitch) * reach,
        eyeZ - Math.cos(phi) * reach
      );
      // The bus leans on its springs, and the driver leans with it.
      camera.rotateZ(this.roll * 0.8);
      return;
    }

    this.camPosition.set(
      pose.x - pose.forwardX * 13,
      pose.y + 6.0,
      pose.z - pose.forwardZ * 13
    );
    this.camTarget.set(
      pose.x + pose.forwardX * 8,
      pose.y + 1.2,
      pose.z + pose.forwardZ * 8
    );

    if (this.cameraReady) {
      camera.position.lerp(this.camPosition, Math.min(1, dt * 7));
    } else {
      camera.position.copy(this.camPosition);
      this.cameraReady = true;
    }
    camera.lookAt(this.camTarget);
  }

  locate() {
    this.placeBus();
    this.moveOthers(0);
    this.positionCamera(0);
    this.crowd.update(0);
  }

  /// The bus is put away at the end of the day: it is drawn into the bay at
  /// the depot, stood on the mark, the doors are shut, the lights put out and
  /// the handbrake left on. The put-away is scored on those four things, and
  /// a clean one closes the service with a bonus.
  workPutAway() {
    const depot = this.depot;

    if (!this.askedPutAway && this.distance > depot.from - 70) {
      this.askedPutAway = true;
      this.message('Put the bus away · draw into the bay at the depot', 'info');
    }

    // Ran on past the bay: the bus is left on the road, and the put-away is
    // not the clean one it could have been.
    if (this.distance > depot.to + 6) {
      this.finish(false);
      return;
    }

    const inBay = this.distance > depot.from && this.distance < depot.to;
    const onMark =
      inBay && Math.abs(this.distance - depot.mark) < 4 && Math.abs(this.speed) < 0.3;
    const shut = this.doorsTarget <= 0 && this.doors < 0.05;
    const dark = !this.lights;
    const held = this.handbrake;

    if (onMark && shut && dark && held) this.finish(true);
  }

  /// The bus driver's record, read as a card of its own: the road's name on
  /// the front, the three figures under it, and the delays carried and the
  /// passengers carried under those.
  openBusRecord() {
    if (this.state !== 'results') return;
    const record = readBusRecord();
    this.record = record;
    this.recordOpen = true;
    this.ui.results.style.display = 'none';
    this.ui.recordButton.style.display = 'none';
    this.ui.recordCard.style.display = 'block';
    this.ui.recordBack.style.display = 'block';
    this.ui.recordCard.textContent =
      `BUS DRIVER'S RECORD\n` +
      `Lijn ${ROUTE.number} · ${ROUTE.name}\n\n` +
      `Runs taken · ${record.runs}\n` +
      `Stops on time · ${record.onTime}\n` +
      `Best score · ${record.best}\n\n` +
      `Delays carried · ${record.delay} min\n` +
      `Passengers carried · ${record.carried}`;
    click();
    haptic('tick');
  }

  closeBusRecord() {
    if (!this.recordOpen) return;
    this.recordOpen = false;
    this.ui.recordCard.style.display = 'none';
    this.ui.recordBack.style.display = 'none';
    this.ui.results.style.display = 'block';
    this.ui.recordButton.style.display = 'block';
    click();
  }

  finish(cleanPutAway = false) {
    if (this.state === 'results') return;

    this.state = 'results';
    this.doorsTarget = 0;
    this.speed = 0;
    this.handbrake = true;
    setRailNoise(0);

    // The put-away is what closes the service: a clean one earns its bonus
    // and is named on the result beside everything else the run did.
    if (cleanPutAway) {
      this.score += 150;
      this.log.push({ label: 'Put away at the depot', points: 150 });
    }
    // The run joins the record kept on this device: the stops made on time,
    // the score, the minutes of delay carried and the passengers carried.
    this.record = addBusRun({
      onTime: this.onTime,
      score: this.score,
      delay: this.delayCarried,
      carried: this.carried
    });

    const putAway = cleanPutAway
      ? 'Put away · in the bay, doors shut, lights off, handbrake on · +150'
      : 'Put away · the bus was not left in the bay';

    const stops = this.stops.length;
    const rows = this.log
      .slice(-4)
      .map((entry) => `${entry.label} · ${entry.points >= 0 ? '+' : ''}${entry.points}`)
      .join('\n');

    this.ui.results.textContent =
      `The service is done\n\n` +
      `${this.score} points · ${this.onTime} of ${stops} stops on time\n` +
      `${this.carried} set down · ${this.fares} fares taken · ` +
      `${this.missedStops} stop${
        this.missedStops === 1 ? '' : 's'
      } run past\n\n` +
      `${putAway}\n\n` +
      `${rows}\n\nR drives it again · H goes home · J your record`;
    // The run is over: the bus stops saying anything and the stop's screen is
    // left as it stands.
    this.voiceTimer = 0;
    this.voiceWords = null;

    this.ui.results.style.display = 'block';
    this.ui.recordButton.style.display = 'block';
    successTone();
  }

  // --- what the driver reads -------------------------------------------------

  render() {
    const ui = this.ui;
    const stop = this.stops[this.stopIndex];
    const after = this.stops[this.stopIndex + 1];

    ui.route.textContent =
      `Lijn ${ROUTE.number} · ${ROUTE.destination}\n` +
      `${this.livery.name}\n${this.timeOfDay.name} · ${this.weather.name}`;

    ui.score.textContent = `${this.score} pts\n${clockFace(
      this.startClock + this.clock
    )}`;

    if (stop) {
      const where =
        this.stopPhase === 'stopped'
          ? 'At the stop'
          : `in ${Math.max(0, Math.round(stop.at - this.distance))} m`;
      // The time the working is booked at the stop, and the delay the road
      // has carried on from the stop before it.
      const booked = clockFace(bookedOff(stop, this.startClock, this.book));
      const late = Math.max(0, Math.round(this.late / 60));
      ui.next.textContent =
        `Next stop · ${stop.name}\n` +
        `${where} · due ${booked}\n` +
        `${this.book.name} · ${late > 0 ? `${late} min late` : 'on time'}` +
        // The connection the bus is holding for, with the seconds counted down
        // and which train it is.
        (this.connectionNote() ? `\n${this.connectionNote()}` : '');
    } else {
      // The road runs on into the depot: the bay it is put away in, and what
      // the bus is standing like.
      const depot = this.depot;
      const inBay = this.distance > depot.from && this.distance < depot.to;
      const toMark = Math.round(Math.abs(depot.mark - this.distance));
      const where = inBay
        ? toMark < 4 && Math.abs(this.speed) < 0.3
          ? 'On the mark'
          : `${toMark} m to the mark`
        : this.distance < depot.from
          ? `depot in ${Math.max(0, Math.round(depot.from - this.distance))} m`
          : `${Math.max(0, Math.round(this.distance - depot.to))} m past the bay`;
      ui.next.textContent =
        `Put the bus away · the depot\n${where}\n` +
        `Doors ${this.doorsTarget > 0 ? 'open' : 'shut'} · ` +
        `lights ${this.lights ? 'on' : 'off'} · ` +
        `handbrake ${this.handbrake ? 'on' : 'off'}`;
    }

    const doors =
      this.doorsTarget > 0 ? 'open' : this.doors > 0.02 ? 'shutting' : 'shut';
    ui.people.textContent =
      `${Math.max(0, this.waitingNow - this.boardedNow)} waiting · ` +
      `${this.aboard} aboard · ${this.fares} fares\nDoors ${doors}` +
      (this.state === 'paused' ? ' · paused' : after ? ` · then ${after.name}` : '');

    // What the wheel and the front tyres are doing, so the driver can feel
    // how much lock the speed has left them.
    const wheelDegrees = Math.round((this.wheelAngle * 180) / Math.PI);
    ui.speed.textContent =
      `${Math.round(this.speed * 3.6)} km/h\nLimit ${ROUTE.limit} km/h\n` +
      (wheelDegrees === 0
        ? 'Wheel centred'
        : `Wheel ${Math.abs(wheelDegrees)}° ${wheelDegrees > 0 ? 'right' : 'left'}`);

    if (this.request) {
      ui.request.style.display = 'block';
      ui.requestButton.style.display = '';
      ui.request.textContent =
        `Stop requested\n${this.request.name}\n` +
        (this.request.missed
          ? 'gone past · still on the board'
          : this.request.served
            ? 'stood at · clear it on K'
            : 'stand at it');
    } else {
      ui.request.style.display = 'none';
      ui.requestButton.style.display = 'none';
    }

    if (this.voiceWords && this.voiceTimer > 0) {
      ui.voiceNl.style.display = 'block';
      ui.voiceEn.style.display = 'block';
      ui.voiceNl.textContent = this.voiceWords.nl;
      ui.voiceEn.textContent = this.voiceWords.en;
    } else {
      ui.voiceNl.style.display = 'none';
      ui.voiceEn.style.display = 'none';
    }

    if (this.messageTimer > 0) {
      ui.notice.style.display = 'block';
      ui.notice.textContent = this.messageText;
      ui.notice.style.borderColor =
        this.messageKind === 'warn'
          ? 'rgba(255, 178, 90, 0.7)'
          : this.messageKind === 'good'
            ? 'rgba(120, 220, 150, 0.7)'
            : 'rgba(255, 255, 255, 0.12)';
    } else {
      ui.notice.style.display = 'none';
    }
  }

  message(text, kind = 'info') {
    this.messageText = text;
    this.messageKind = kind;
    this.messageTimer = 3.2;
  }

  addPenalty(points, label) {
    this.score -= points;
    this.log.push({ label, points: -points });
    this.message(`${label} · −${points}`, 'warn');
    failTone();
  }

  togglePause() {
    if (this.state === 'results') return;
    this.state = this.state === 'paused' ? 'running' : 'paused';
    setRailNoise(this.state === 'paused' ? 0 : Math.min(1, this.speed / 14));
    if (this.state === 'paused') this.message('Paused · P or Escape carries on', 'info');
  }

  restart() {
    this.game.start(BusScene, this.line, this.departure);
  }

  goHome() {
    if (this.game.home) this.game.start(this.game.home);
  }

  dispose() {
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.onPointerDown);
      this.canvas.removeEventListener('pointermove', this.onPointerMove);
      this.canvas.removeEventListener('pointerup', this.onPointerUp);
      this.canvas.removeEventListener('pointercancel', this.onPointerUp);
      this.canvas.removeEventListener('pointerleave', this.onPointerUp);
    }
    if (this.hornOn) {
      this.hornOn = false;
      hornStop();
    }
    setRailNoise(0);
    clearHUD();
  }
}
