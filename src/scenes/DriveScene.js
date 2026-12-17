// The working day: drive the train, take the signals, stop at the platforms.
//
// The whole game is one scene with four states — title, running, paused and
// results — so there is no scene switching to leak listeners between.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import {
  buildWorld,
  STATIONS,
  DEPARTURES,
  RAIL_TOP,
  PLATFORM_TOP,
  ROUTE_END,
  BUFFER_STOP_AT,
  WEATHERS,
  TIMES,
  buildEmergencyRestriction,
  setWorldLine,
  setWorking,
  setCalls,
  setCrowdScale,
  setEventDay,
  setSeason,
  eventById,
  eventWords,
  dayWorkings,
  bookedWorkings,
  lineStations,
  setEventWorkings,
  redressStations,
  EVENTS,
  LANDMARKS
} from '../world.js';
import { drawSeason, weatherIdFor } from '../season.js';
import { buildCab, CAB_FLOOR_Y, EYE_Y, EYE_Z, EYE_PITCH } from '../cab.js';
import { buildTrain, saloonSpan } from '../train.js';
import { buildPassengers } from '../passenger.js';
import { buildPerson } from '../person.js';
import { buildRainfall, buildSnowfall, buildLeaffall } from '../rainfall.js';
import { recordRun } from '../scores.js';
import { recordLog, readLog } from '../log.js';
import { addRun, readRecord } from '../record.js';
import {
  routePoint,
  routeCurvature,
  routeGrade,
  lineName,
  lineId,
  ROUTE_LENGTH
} from '../route.js';
import { unitById, UNITS } from '../units.js';
import { buildTraffic } from '../traffic.js';
import { buildFreight, LOOP } from '../freight.js';
import { buildBanker, BANKER_LENGTH } from '../banker.js';
import { buildLife } from '../life.js';
import { buildPloughCrew } from '../ploughcrew.js';
import { buildWorksites } from '../worksite.js';
import { recordVisit } from '../district.js';
import { adminUnlocked, unlockAdmin, lockAdmin } from '../admin.js';
import { GUARD_CALLS, callWords } from '../guard.js';
import {
  badgeRows,
  noteStop,
  notePhotograph,
  noteCleanArrival
} from '../badges.js';
import { buildHUD } from '../ui.js';
import { BusScene } from './BusScene.js';
import { ExploreScene } from './ExploreScene.js';
import {
  unlockAudio,
  click,
  awsAlert,
  chime,
  radioCall,
  setFreightNoise,
  freightHorn,
  sparkCrackle,
  crossingDing,
  speedWarning,
  chuff,
  crash,
  guardWhistle as guardWhistleSound,
  successTone,
  failTone,
  hornStart,
  hornStop,
  setRailNoise,
  switchClunk,
  setMusicMood,
  setChannel,
  isChannelOn,
  channelState,
  setMuted,
  isMuted
} from '../audio.js';
import { haptic } from '../haptics.js';
import { announce, quietStation } from '../announce.js';

const MAX_POWER_ACCEL = 0.95;

/// What a banker pushing on the back adds to the train's acceleration, in
/// metres per second squared: a third of the power of a unit at full notch,
/// which is what gets a heavy formation up the ridge.
const BANKER_PUSH = 0.34;
/// The middle road the banker waits in, measured from the running line.
const BANKER_LATERAL = 4.2;
const MAX_BRAKE_ACCEL = 2.1;
// The ceiling of the line, in metres a second: the high-speed set runs to
// 300 km/h, and the older units still cannot pass their own top speed.
const MAX_SPEED = 84;
const STOP_TOLERANCE = 6;
// A connection is held for at most so long, and the bonus is for keeping it
// rather than taking the train away early.
const CONNECTION_WAIT = 32;
const CONNECTION_BONUS = 60;
const CONNECTION_EARLY_PENALTY = 80;
// A busy platform is one the guard walks: a crowd of this many or more he
// steps down to look along the train before he gives the right-away.
const GUARD_WALK_CROWD = 8;
// The walk is the length of the train each way, at a brisk pace: long enough
// to be waited for, short enough not to hold the platform all day.
const GUARD_WALK_SECONDS = 7.5;
const GUARD_OUTSIDE_PENALTY = 60;

// The glass the picture is taken through: the tint over it, and the depth of
// field left behind what the camera is focused on. Both are the picture itself,
// so the print carries them as the view does.
const PHOTO_FILTERS = [
  { name: 'No filter', css: 'none' },
  { name: 'Warm', css: 'sepia(0.45) saturate(1.2) contrast(1.05)' },
  { name: 'Cool', css: 'saturate(0.9) hue-rotate(-14deg) brightness(1.04)' },
  { name: 'Mono', css: 'grayscale(1) contrast(1.14)' },
  { name: 'Faded', css: 'saturate(0.55) contrast(0.86) brightness(1.08)' },
  { name: 'Vivid', css: 'saturate(1.55) contrast(1.12)' }
];

// The depth of the picture: how far behind the train the background is left
// sharp, as a share of the distance the camera stands off it.
const PHOTO_DEPTHS = [
  { name: 'Sharp', near: 0, far: 0 },
  { name: 'Soft', near: 0.9, far: 5 },
  { name: 'Shallow', near: 0.7, far: 2.4 }
];

/// How fast the camera is flown, in metres a second.
const PHOTO_SPEED = 11;
/// The admin's camera crosses the whole map, so it is flown far faster.
const ADMIN_SPEED = 48;
const SIGNAL_CLEAR_SPEED = 20;
// A signal comes off as the train comes down to it, which is at the distant
// board: that is what makes the board worth reading.
const SIGNAL_CLEAR_RANGE = 360;
/// How long the right-away lamp says go after the doors are shut at a worked
/// platform, in seconds: the train draws away from it and the lamp goes out.
const RIGHT_AWAY_SECONDS = 3.2;
/// How far a distant board stands before its signal, in metres: the caution the
/// board shows is read on the desk from there.
const DISTANT_OFFSET = 350;

// A distant board at caution means the signal ahead is at danger, so the
// brake has to be going on by the time it is passed.
const DISTANT_APPROACH_MAX = 30;
const DISTANT_PENALTY = 30;

// The timetable is only worth keeping if it is kept to the second, so a stop
// counts as on time inside a window of a few seconds either side of the book.
const ON_TIME_WINDOW = 8;
const ON_TIME_BONUS = 60;
const MAX_EARLY_PENALTY = 30;
const MAX_LATE_PENALTY = 60;

// A restriction is only worth keeping if the train is held to it, so a little
// over the board is allowed for and the rest is not.
const SPEED_LIMIT_GRACE = 1;
const OVERSPEED_PENALTY = 45;

// A passenger walks across the platform and through the doorway at their own
// pace (src/passenger.js), so a busy platform holds the train far longer than
// a quiet one. The doors can still be shut early, but whoever is left on the
// platform is a train's worth of complaint.
const LEFT_BEHIND_PENALTY = 10;
const ALL_ABOARD_BONUS = 90;

// The goods yard is worked by its crane: a container is swung across every
// few seconds, and the wagons are only ready to go once the load is off them.
// A wagon drawn away with the load still on it is the load left there.
const CARGO_SWING = 3.2;
// The yard crane is worked by hand from its panel: a container lifted off the
// wagon and set down on the stack is worth more than one the automatic crane
// hands over, and one knocked down with the crane is worth less.
const CARGO_HANDOVER = 40;
const CRANE_HANDOVER = 60;
const CRANE_KNOCKED = 20;
/// What a knock with the crane costs the run, and what a container left
/// hanging on its spreader costs when the train draws away with it — and how
/// far the train can draw before the load is down as left there.
const CRANE_KNOCK = 25;
const CRANE_LEFT = 80;
const CRANE_LEFT_DISTANCE = 8;
/// How far a lever moves with each nudge, and how fast it runs while the
/// lever is held on: the jib or the spreader covers its whole travel in a
/// second or so. The spreader has to be this far up before the container is
/// clear of the stack as the jib is swung across it.
const CRANE_STEP = 0.2;
const CRANE_RATE = 1.4;
const CRANE_CLEAR = 0.5;

/// The keys that work the yard crane's levers: A and D swing the jib out over
/// the wagon and back to the stack, W and S lower and raise the spreader.
const CRANE_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyA', 'KeyD', 'KeyW', 'KeyS'
]);
const CARGO_DELIVERED = 70;
const CARGO_LEFT = 60;

// The overhead line can give so much current; a unit that draws more than
// that for too long has its power cut off until the handle is brought back.
// What the overhead line can give, in amps, for a unit of ordinary power: a
// unit that draws harder — the high-speed set does — is given a limit of its
// own in proportion, so the protection is against a fault rather than against
// a train doing the work it is booked for.
const TRACTION_LIMIT = 1150;

/// How long the signaller's call waits on the telephone before it is counted
/// against the run.
const TELEPHONE_SECONDS = 20;

/// The current the unit on this run can draw before the line cuts it off.
function tractionLimitFor(unit) {
  const power = unit && unit.power ? unit.power : 1;
  return TRACTION_LIMIT * Math.max(1, power);
}
const OVERLOAD_SECONDS = 6;

// The signaller calls once in every service with what is happening ahead, and
// the call is answered on the radio. A call left unanswered is a few points off
// the run, so the box is never left hanging on it.
const RADIO_ANSWER_SECONDS = 12;
const RADIO_UNANSWERED_PENALTY = 25;

const HANDLED_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'Space', 'Enter', 'Escape', 'KeyP', 'KeyE', 'KeyF', 'KeyK', 'KeyQ', 'KeyB',
  'KeyL', 'KeyV', 'KeyC', 'KeyM', 'KeyR', 'KeyT', 'KeyX', 'KeyB', 'KeyG',
  'KeyN', 'KeyO', 'KeyJ', 'KeyU', 'KeyZ', 'KeyI'
]);

/// What each control on the desk does, said beside the pointer on hover.
const CONTROL_LABELS = {
  emergency: 'Emergency brake — full braking, held on until released',
  headlights: 'Headlights on or off',
  wipers: 'Windscreen wipers on or off',
  cablight: 'Cab light on or off',
  doors: 'Release or close the doors',
  aws: 'Reset the AWS alarm',
  horn: 'Sound the horn',
  reverser: 'Reverser — forward, off, reverse',
  controller: 'Power and brake — drag up or down'
};

/// Keeps a value between two limits.
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatDistance(metres) {
  if (metres <= 0) return '0 yd';
  if (metres > 400) return `${(metres / 1609.34).toFixed(2)} miles`;
  return `${Math.round(metres / 0.9144)} yd`;
}

/// Seconds since the service left, as a clock face: 09:01:54.
/// The hour a working is booked, as a timetable writes it: 10:15.
function bookedTime(seconds) {
  const total = ((Math.round(seconds) % 86400) + 86400) % 86400;
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}`;
}

function formatClock(seconds) {
  const total = ((Math.round(seconds) % 86400) + 86400) % 86400;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
}

/// Writes the words of a readout only when they have changed: every readout is
/// written again each frame, and setting the same words again throws away the
/// text node and lays the desk out anew sixty times a second.
function write(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/// How the train stands against the book at `deviation` seconds, and what that
/// looks like on the card.
function punctualityState(deviation) {
  if (Math.abs(deviation) <= ON_TIME_WINDOW) {
    return { timing: 'on time', kind: 'ontime' };
  }
  if (deviation < 0) {
    return { timing: `${Math.round(-deviation)}s early`, kind: 'early' };
  }
  return { timing: `${Math.round(deviation)}s late`, kind: 'late' };
}

export class DriveScene extends Scene {
  /// `departureIndex` is the departure chosen on the picker and `unitIndex`
  /// the unit taken for it. `autoStart` is set when the line has just been
  /// built for that pair: the picker has been answered, so the run begins.
  constructor(game, departureIndex = 0, unitIndex = null, autoStart = false, mode = 'service', multiple = false, line = null) {
    super(game);
    this.departureIndex = departureIndex;
    this.unitIndex = unitIndex;
    this.autoStart = autoStart;
    this.mode = mode;
    // The line the railway is laid along, once it has been picked.
    this.line = line;
    // A second unit of the same class coupled behind the first: the two work
    // in multiple, and the train is twice as long and twice as heavy.
    this.multiple = multiple;
  }

  create() {
    // A line already picked is the one the railway is laid along: its
    // alignment, its stations and its working are what the world is built to.
    if (this.line) setWorldLine(this.line);
    // The brand card names the road the service is on, rather than one of them.
    if (this.ui && this.ui.brandSub) {
      this.ui.brandSub.textContent = lineName();
    }
    // The unit picked names itself beside it.
    if (this.ui && this.ui.brandSub && this.unit && this.unit.name) {
      this.ui.brandSub.textContent = `${this.unit.name.split(' · ')[0]} · ${lineName()}`;
    }

    // The working picked decides where the train calls: a service at the
    // platforms, or a freight at the goods yards.
    const cargo = (DEPARTURES[this.departureIndex] || {}).cargo;
    this.working = cargo ? 'freight' : 'passengers';
    setWorking(this.working);

    this.time = 0;
    this.state = 'title';
    this.distance = 0;
    this.speed = 0;
    this.controller = 0;
    this.reverser = 1;
    this.headlights = true;
    this.wipers = false;
    this.cabLight = false;
    this.doorsOpen = false;
    this.doorWarning = false;
    this.powerHintClock = 0;
    this.dwell = 0;
    this.stationIndex = 0;
    this.stopPhase = 'approach';
    this.score = 0;
    this.log = [];
    this.clock = 0;
    this.onTimeCount = 0;
    this.arrivalTiming = '';
    this.arrivalKind = 'none';
    this.awsPending = false;
    this.awsTimer = 0;
    this.hornOn = false;
    this.hornLowOn = false;
    this.look = 0;
    this.lookTarget = 0;
    this.messageTimer = 0;
    this.messageKind = 'info';
    this.dragState = null;
    this.keys = new Set();
    // The way the train is being worked: standard, speed, climbing or eco.
    this.driveMode = 'standard';
    // The traction current drawn, and what the line makes of it.
    this.amps = 0;
    this.overload = 0;
    this.powerCut = false;
    // The spark at the pantograph, and the neutral sections it comes up to.
    this.sparkLevel = 0;
    this.sparkClock = 0;
    this.neutralFlash = 0;
    // The steam engine's own working: the beat of its exhaust, the steam off
    // the chimney and the fire in the box.
    this.steamLevel = 0;
    this.chuffPhase = 0;
    this.chuffClock = 0;
    this.fireGlow = 0.5;
    this.sparkCrackleTimer = 0;
    this.neutralSections = [1120, 1820, 2460].map((at) => ({ at, done: false }));
    // The bell at the level crossing, which only rings as the train comes up
    // to it with the barriers down.
    this.bellTimer = 0;
    this.speedWarnTimer = 0;

    // The walk-round, which happens before the service is taken: the unit is
    // checked over from the outside, and the card is dark until it has been.
    this.walkOpen = false;
    this.walkChecks = new Set();
    this.walkDone = false;

    // The departure brings the hour and the time of day; the weather is the
    // day's own and is drawn afresh for every run, so it cannot be chosen.
    const departure = DEPARTURES[this.departureIndex] || DEPARTURES[0];
    this.serviceStart = departure.start;
    this.chosen = this.departureIndex;

    // The driver takes the unit they want. Until they choose one, each
    // departure starts with its own.
    if (this.unitIndex === null || this.unitIndex === undefined) {
      const own = UNITS.findIndex((unit) => unit.id === departure.unit);
      this.unitIndex = own < 0 ? 0 : own;
    }
    this.unitIndex = clamp(this.unitIndex, 0, UNITS.length - 1);
    this.chosenUnit = this.unitIndex;
    this.unit = UNITS[this.unitIndex];

    // The year the day sits in, which is what the weather is drawn from: a
    // season is the weather the line already works in rather than another
    // kind of it.
    this.season = drawSeason();
    this.weather =
      WEATHERS.find((entry) => entry.id === weatherIdFor(this.season)) ||
      WEATHERS[0];

    // The day throws one thing in: a restriction put up mid-section, a late
    // train across the junction, or a signal the signaller puts back.
    this.disruption = ['esr', 'junction', 'signal'][Math.floor(Math.random() * 3)];
    this.disruptionAt = 0;
    this.junctionHit = false;
    this.putBackSignal = null;
    this.putBackDone = false;
    this.putBackHold = 0;

    // Which way the run is taken: a service keeps the book and the score, a
    // lesson teaches the desk, and a free drive has the line to itself.
    this.chosenMode = this.mode;
    this.tutorialStep = 0;
    this.tutorialPlan = [];
    this.rightAwayClock = 0;
    this.tutorialDoorsClosed = false;
    this.tutorialSignalCleared = false;

    this.waiting = 0;
    this.boarded = 0;
    this.boardClock = 0;
    // The order at every stop: those on the train get off before anyone on
    // the platform is let through the doors.
    this.alightClock = 0;
    this.alighting = 0;
    this.alighted = 0;
    this.crowdReleased = true;
    // The station's voice: what was last said, and how long it stays up.
    this.announceTimer = 0;
    // Everyone taken on since the start is aboard, and weighs on the train.
    this.load = 0;
    this.emergency = false;
    this.board = null;
    this.boardOpen = false;
    // The log of the last ten runs, and whether its card is up.
    this.logOpen = false;
    this.logBook = null;
    // The driver's record, and whether its card is up.
    this.recordOpen = false;
    this.recordBook = null;
    // The day's card, the photograph taken from it, and the saloon walked
    // through: only an event day keeps a card, and only the old stock has a
    // saloon to walk.
    this.driverOpen = false;
    this.photograph = null;
    this.saloonRange = null;
    this.saloonStep = 0;
    // The festival badges this run has earned, which the results name.
    this.badgesEarned = [];
    this.lean = 0;
    this.grade = 0;
    this.slipping = false;
    this.brakeHeat = 0;
    // A collision or a derailment: the wreck, its animation and the debris it
    // throws, which is what is drawn for the last few seconds of the run.
    this.crash = null;
    this.debris = [];
    this.curveAlarm = 0;
    this.curveClock = 0;
    this.curveWarned = false;
    this.driveHold = 0;
    this.whistle = false;
    this.whistlePending = false;
    this.dispatchLeft = 0;
    // A late working is due at one station of this run: the guard holds the
    // doors there until it has come in and its people are across.
    this.connection = null;
    this.connectionHeld = false;
    this.connectionLeftEarly = false;
    // The guard on the platform: on a busy stop he steps down and walks the
    // length of the train before he gives the right-away.
    this.guardWalk = null;

    // The time of day, which sets the sky, the colour and strength of the
    // light and how hard the headlights have to work.
    this.timeOfDay = TIMES.find((entry) => entry.id === departure.time) || TIMES[0];
    const time = this.timeOfDay;

    const foggy = this.weather.id === 'fog';
    const wet = this.weather.id === 'rain';

    const background = new THREE.Color(time.background);
    if (wet) background.multiplyScalar(0.82);
    // A snowy day is a pale one, whatever the hour under the cloud.
    if (this.weather.id === 'snow') {
      background.lerp(new THREE.Color(0xdfe7ee), 0.45);
    }
    // An autumn afternoon turns the whole line a warm brown.
    if (this.weather.id === 'leaf') {
      background.lerp(new THREE.Color(0xd8b071), 0.25);
    }
    this.root.background = background;
    this.root.fog = new THREE.Fog(
      background.clone(),
      this.weather.fogNear,
      this.weather.fogFar
    );

    const ambient = new THREE.AmbientLight(
      time.ambientColour,
      foggy ? time.ambientIntensity + (time.id === 'night' ? 0.12 : 0.45) : time.ambientIntensity
    );
    this.root.add(ambient);
    this.ambient = ambient;
    // The year's own light: a summer day is the brightest, a winter one the
    // palest.
    this.ambientBase = ambient.intensity * this.season.ambient;

    // The sun is low at dusk, which is what throws the long shadows across
    // the platforms; at night it is only the moon, and the lamps and the
    // headlights have to light the line.
    const sun = new THREE.DirectionalLight(time.sunColour, time.sunIntensity);
    this.root.add(sun);
    this.sun = sun;
    this.sunLight = sun;
    this.sunBase = sun.intensity * this.season.sun;
    // The sun carries the year's colour: gold in the summer, copper in the
    // autumn and a cold white in the winter.
    sun.color.lerp(new THREE.Color(this.season.sunTint), 0.45);

    this.sunTarget = new THREE.Object3D();
    this.root.add(this.sunTarget);
    sun.target = this.sunTarget;

    this.game.renderer.shadowMap.enabled = true;
    this.game.renderer.shadowMap.type = THREE.PCFShadowMap;
    if (time.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -85;
      sun.shadow.camera.right = 85;
      sun.shadow.camera.top = 85;
      sun.shadow.camera.bottom = -85;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 780;
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.03;
      sun.shadow.camera.updateProjectionMatrix();
    }

    const fill = new THREE.DirectionalLight(0x33506e, foggy ? 0.9 : 0.6);
    fill.position.set(-60, 40, -90);
    this.root.add(fill);

    // The headlights are a real beam down the line, which is what makes the
    // railway drivable once it is dark.
    this.beam = new THREE.SpotLight(0xfff2d6, 0, 170, 0.34, 0.5, 1.1);
    this.beam.position.set(0, 1.9, 0);
    this.root.add(this.beam);
    this.root.add(this.beam.target);

    // The day's event, which dresses the stations and is what they say: it
    // is chosen with the service, and an ordinary working books none.
    this.event = eventById((DEPARTURES[this.departureIndex] || {}).event);
    setEventDay(this.event ? this.event.id : null);
    // The day's panel: the event in force, which of its workings run, the
    // crowd it turns out, how long it lasts and whether the stations speak.
    // The panel is opened from the pause card and takes effect at once.
    this.panel = {
      event: this.event ? this.event.id : null,
      crowds: 1,
      hours: 6,
      announce: true,
      workings: new Set(
        (this.event ? bookedWorkings() : [])
          .map((working) => working.number)
          .filter(Boolean)
      )
    };
    this.panelOpen = false;
    this.panelRow = 0;
    // The photographer's camera: where it stands, which way it looks, the
    // glass it takes the picture through and the prints it has kept.
    this.photo = {
      open: false,
      position: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      fov: 62,
      savedFov: 62,
      focus: 30,
      filter: 0,
      depth: 0,
      frames: [],
      fog: null,
      fogColour: 0x9fb4c8
    };
    this.photoHold = { forward: 0, back: 0, left: 0, right: 0, up: 0, down: 0 };
    this.photoDrag = null;
    this.photoFocusPoint = new THREE.Vector3();
    // The admin's camera, flown over the whole map, and the code pad that
    // opens it the first time it is wanted on this device.
    this.admin = {
      open: false,
      unlocked: adminUnlocked(),
      position: new THREE.Vector3(),
      yaw: 0,
      pitch: -0.6,
      fov: 62,
      savedFov: 62,
      savedNear: 0.1,
      savedFar: 2000,
      savedFog: null
    };
    this.adminHold = { forward: 0, back: 0, left: 0, right: 0, up: 0, down: 0 };
    this.adminDrag = null;
    this.adminClock = 0;
    this.pass = { open: false, entry: '', pausedByPad: false };
    // The guard's panel: the announcements the conductor gives from his desk.
    this.guardOpen = false;
    this.guardSaid = null;
    // The wash the unit is given once the service is over: the side of the
    // train is scrubbed clean with the pointer.
    this.washOpen = false;
    this.wash = null;
    this.washDrag = false;
    // The language the conductor gives his announcements in: Dutch, unless he
    // is asked for English from his panel.
    this.guardLanguage = 'nl';
    this.announceOn = true;
    this.eventEnd = this.event ? this.serviceStart + this.panel.hours * 3600 : 0;
    // The year is turned over the line before it is laid, so the country is
    // painted and crowned for the season the day is worked in.
    setSeason(this.season);
    const world = buildWorld(this.root, this.timeOfDay, this.weather);
    this.sky = world.sky;
    // The river bridge on the line ahead, and the cars working its far bank.
    this.bridgeInfo = LANDMARKS.bridge || null;
    this.bridge = world.bridge || null;
    // The drifts the plough takes out of the four-foot, on a day of snow.
    this.ploughWork = world.plough || null;
    // The tractors working the fields beside the line.
    this.tractors = world.tractors || null;
    // The racing circuit in the dunes at Zandvoort, and the aircraft working
    // the airport beside Schiphol.
    this.circuit = world.circuit || null;
    this.aircraft = world.aircraft || null;
    // The pointwork at the throat: the run takes the road it was booked on,
    // which the switch is set for before the train is taken. On a day of snow
    // the pointwork is frozen and the ice has to be worked off it.
    this.junctions = world.junctions || [];
    this.pointsFrozen = this.weather.id === 'snow';
    this.frozenWarned = false;
    // The signal box: which signals are held by hand from the frame, and what
    // the box has already charged the run for.
    this.boxOpen = false;
    this.boxHolds = new Map();
    this.boxPunished = new Set();
    this.boxRoad = 0;
    // The train register: each working entered as it passes the box, newest
    // at the bottom of the page.
    this.trainRegister = [];
    this.registerOpen = false;
    this.registerWritten = new Set();
    // The box at the terminus: the yard road the unit is being put away on,
    // and the signal over it, which is set by hand from the frame.
    this.depotBoxOpen = false;
    this.depotRoad = 1;
    this.depotSignal = 'danger';
    this.depotPunished = new Set();
    // The signaller's call on the telephone, which is answered or left.
    this.telephone = null;
    for (const junction of this.junctions) {
      junction.setFrozen(this.pointsFrozen);
    }
    // The new district going up past the town, a stage further on with
    // every service that is worked.
    this.district = world.district || null;
    // The goods yards, and the load the crane works at each of them.
    this.yards = world.yards || [];
    this.cargoWork = null;
    // A goods working has to stop at the ground frame by the yard points and
    // set the road for the dock by hand, before it can draw into the yard.
    this.yardPoints = this.yards.map(() => 'running');
    this.groundFrameOpen = false;
    this.groundFrameYard = -1;
    this.cargoTotals = { loaded: 0, done: 0, left: 0 };

    // The working booked: its own stopping pattern, and its own train number
    // where the festival timetable books one. The world is laid out along the
    // whole line, and the run is then worked at the calls it books.
    this.departureNumber = (DEPARTURES[this.departureIndex] || {}).number || '';
    this.callsKey = ((DEPARTURES[this.departureIndex] || {}).calls || []).join(',');
    setCalls((DEPARTURES[this.departureIndex] || {}).calls);

    // The crowd turns out with the hour, the weekend and the day's festival:
    // a busy morning, a quieter evening, a night platform almost empty, and a
    // platform full of people when the old stock is out.
    setCrowdScale(this.crowdFactor());
    this.landmarks = world.landmarks;
    this.depot = world.depot;
    this.shuntStep = null;
    this.tunnelFade = 0;
    // The sky is the time of day's own: pale in the morning, amber at dusk
    // and almost gone at night.
    this.sky.material.color
      .copy(new THREE.Color(time.skyTint))
      .lerp(new THREE.Color(this.season.skyTint), 0.4);
    // In fog there is no sky to see, only the mist closing the view down.
    if (foggy) this.sky.visible = false;
    // The station lamps only light the platforms after dark.
    this.lampGlow = world.lampGlow;
    this.lampGlow.visible = time.lampGlow;
    this.signals = world.signals;
    // The life about the stations and the crossing, which works by itself.
    // The crossing is worked from the box as well as by itself, so the life is
    // given the metre it actually stands at on this line.
    this.crossingPunished = false;
    this.life = buildLife(
      STATIONS,
      world.crossing,
      this.landmarks.crossing ? this.landmarks.crossing.at : 250
    );
    this.root.add(this.life.group);
    // On a day the line is under snow the permanent-way crew come out with the
    // plough: men in orange at the platform ends and at the crossing, working
    // the snow off the stop marks and the footpaths as the train goes by.
    this.ploughCrew =
      this.weather.id === 'snow'
        ? buildPloughCrew({
            stations: STATIONS,
            crossingAt: this.landmarks.crossing ? this.landmarks.crossing.at : null,
            snow: world.snow || []
          })
        : null;
    if (this.ploughCrew) {
      this.root.add(this.ploughCrew.group);
      // A platform the crew have cleared is behind the train by the time they
      // are through it, so the desk says so as it happens.
      this.crewCleared = (name) =>
        this.flash(`The crew have cleared ${name} behind you`, 'info');
    }

    // The permanent-way gang beside the line, with their machines, who work
    // whatever the day is doing: kept clear of the tunnel, the viaduct, the
    // crossing, the bridge and the depot at the end of the line.
    const landmarks = this.landmarks;
    const avoid = [];
    if (landmarks.tunnel) avoid.push(landmarks.tunnel);
    if (landmarks.viaduct) avoid.push(landmarks.viaduct);
    if (landmarks.bridge) avoid.push(landmarks.bridge);
    if (landmarks.crossing) {
      avoid.push({
        from: landmarks.crossing.at - 40,
        to: landmarks.crossing.at + 40
      });
    }
    if (this.depot) {
      avoid.push({ from: this.depot.boardAt - 60, to: this.depot.markAt + 60 });
    }
    this.worksites = buildWorksites({ stations: STATIONS, avoid });
    this.root.add(this.worksites.group);
    for (const signal of this.signals) {
      signal.passed = false;
      signal.awsFired = false;
      signal.tripped = false;
      signal.clearTimer = 0;
      this.setSignal(signal, true);
    }

    // The distant boards, each repeating the aspect of the signal ahead.
    this.distants = world.distants;
    for (const distant of this.distants) {
      distant.passed = false;
      this.setDistant(distant, true);
    }

    this.restrictions = world.restrictions.map((entry) => ({
      ...entry,
      entered: false,
      exceeded: false
    }));
    this.limit = 0;
    this.overLimit = false;

    this.cab = buildCab(this.root, this.unit);

    // The train seen from outside, and which of the two cameras is looking.
    // Swapping them is a change of view, never a pause: the run carries on.
    // Before the service is taken the unit stands there to be seen, so the
    // opening screen looks at it from outside.
    this.view = this.state === 'title' ? 'outside' : 'cab';
    // Where the chase camera stands: round the train and how far off, which
    // the driver can drag anywhere and pull in or push out.
    this.chase = {
      yaw: -0.42,
      pitch: 0.18,
      distance: Math.max(44, this.formationLength() + 16)
    };
    this.chaseFocus = new THREE.Vector3();
    this.chasePointers = new Map();
    this.chaseDrag = null;
    this.chasePinch = 0;
    // One unit outside for each of the three, so the train being taken is
    // seen on the opening screen as it is picked; only the chosen is shown.
    this.trains = UNITS.map((unit) => buildTrain(unit));
    for (const model of this.trains) this.root.add(model.group);
    this.train = this.trains[this.unitIndex];
    // The second unit of the same class behind the first, built the first time
    // it is coupled and kept for the run.
    this.trailerModels = UNITS.map(() => null);
    this.showChosenUnit();

    // The signaller's radio: one call in the run, with what is happening
    // ahead. Which call it is and where it comes are the run's own, and it is
    // answered on the radio in the cab.
    this.radioKind = null;
    this.radioAt = 0;
    this.radio = null;
    this.radioClock = 0;
    this.radioMade = false;
    this.radioPlatform = null;

    // The road the box has given the goods working: nothing until the loop
    // points are pulled over for it, and the loop from then until they are
    // put back the other way.
    this.goodsRoad = null;

    // The other trains on the line: two passing the other way down the far
    // road, and one standing beyond the next signal on our own road.
    // The other trains and the day's disruption belong to a service: a free
    // drive has the line to itself, and a lesson has nothing thrown at it.
    if (this.mode === 'service') {
      this.traffic = buildTraffic();
      this.root.add(this.traffic.group);
      this.setupDisruption();
      this.setupRadio();
      // The goods workings: a container set the other way down the far road,
      // and a coal rake put into the loop ahead of the driver.
      this.freight = buildFreight();
      this.root.add(this.freight.group);
      this.freightHorned = false;
    } else {
      this.traffic = null;
      this.freight = null;
    }

    // The banker at the foot of the bank, waiting in the middle road for a
    // train heavy enough to need pushing. The ridge is on the Soest road, so
    // that is the line it is out on.
    this.bankerRun = null;
    if (lineId() === 'soest') {
      const bank = this.findBank();
      if (bank) {
        const model = buildBanker();
        this.root.add(model.group);
        this.bankerRun = {
          model,
          foot: bank.foot,
          top: bank.top,
          standAt: Math.max(160, bank.foot - 80),
          lateral: BANKER_LATERAL,
          state: 'waiting',
          distance: Math.max(160, bank.foot - 80),
          speed: 0,
          gap: 34,
          smoke: 0
        };
      }
    }

    // The crowd waiting on every platform.
    // The old stock brings the enthusiasts out: on a festival working the
    // crowd is at the platform edge with their cameras.
    this.crowd = buildPassengers(STATIONS, {
      historical: Boolean(this.unit && this.unit.historical)
    });
    this.root.add(this.crowd.group);

    // The guard himself, in his uniform with his flag: he stands on the
    // platform at a busy stop, walking the length of the train, and is not in
    // the picture while he is aboard.
    const guardModel = buildPerson({
      coat: 0x1f3350,
      trousers: 0x1a222c,
      skin: 0xe8c3a0,
      hair: 0x2a1d16
    });
    const guardVest = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.52, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xd8e24a, roughness: 0.85 })
    );
    guardVest.position.set(0, 1.08, 0);
    guardModel.add(guardVest);
    const guardFlag = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.22, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x2f9a45, roughness: 0.8 })
    );
    guardFlag.position.set(0.34, 1.5, 0.06);
    guardModel.add(guardFlag);
    guardModel.visible = false;
    this.root.add(guardModel);
    this.guardModel = guardModel;
    this.guardFlag = guardFlag;

    // Rain, snow or leaves falling past the train, whichever the day is doing.
    this.rainfall = buildRainfall();
    this.rainfall.points.visible = wet;
    this.snowfall = buildSnowfall();
    this.snowfall.points.visible = this.weather.id === 'snow';
    this.leaffall = buildLeaffall();
    this.leaffall.points.visible = this.weather.id === 'leaf';
    this.root.add(this.rainfall.points);
    this.root.add(this.snowfall.points);
    this.root.add(this.leaffall.points);

    this.ui = buildHUD(STATIONS, DEPARTURES);
    // The brand card names the road the service is on and the unit working it.
    this.nameTheBrand();
    // The day's card is kept for the event days alone: on an ordinary day
    // there is no historical working to read about or to photograph.
    this.ui.driverButton.style.display = this.event ? '' : 'none';
    this.ui.driverButton.addEventListener('click', () => this.openDriverCard());
    this.ui.driverPhotoButton.addEventListener('click', () => this.takePhotograph());
    this.ui.driverSaloonButton.addEventListener('click', () => this.walkSaloon());
    this.ui.driverBackButton.addEventListener('click', () => this.closeDriverCard());
    // The line is picked first, on a card of its own, and the departures
    // come after it; a line already picked goes straight to the departures.
    this.ready = false;
    this.showScreen(this.line ? 'picker' : 'line');
    // The road picked on the card is the one every button under it works:
    // the rail, the bus and the passenger challenge all go the same way.
    this.chosenLine = this.line || 'soest';
    this.ui.lineButton.addEventListener('click', () => this.takeLine(this.chosenLine));
    this.ui.lineBusButton.addEventListener('click', () => this.takeBus());
    this.ui.lineExploreButton.addEventListener('click', () => this.takeExplore());
    this.ui.lineRows.forEach((entry) => {
      if (!entry.open) return;
      entry.row.addEventListener('click', () => this.chooseLine(entry.id || 'soest'));
    });
    this.renderLineChoice();

    // Every road is worked by the whole fleet: the same units are offered
    // whichever line is picked, so a class is never kept off a line it can
    // work. A line has a unit that belongs on it, and that one is the run
    // the picker opens on.
    const protos = UNITS.findIndex((unit) => unit.id === 'protos');
    for (const entry of this.ui.unitRows) entry.row.style.display = '';
    if (this.unitIndex === null || this.unitIndex === undefined) {
      this.unitIndex = this.line === 'veluwe' && protos >= 0 ? protos : 0;
    }
    this.ui.lineBackButton.addEventListener('click', () => this.backToLine());
    // The clean screen: everything about the desk goes, and the line is left
    // to be looked at. The button stays, so it is one press back.
    this.ui.cleanButton.addEventListener('click', () => this.toggleCleanHud());
    this.ui.startButton.addEventListener('click', () => this.begin());
    // The yard crane at the dock: a swing lever and a hoist lever, each of
    // them held on by a thumb on its buttons and nudged by a tap, worked from
    // the keys beside them, and one button to let the crane go again.
    this.craneOpen = false;
    this.craneSwing = 0;
    this.craneHoist = 0;
    this.craneHolding = false;
    this.craneKnocked = false;
    this.craneKeys = new Set();
    this.craneHold = { swing: 0, hoist: 0 };
    const craneLever = (button, axis, direction) => {
      const press = (event) => {
        event.preventDefault();
        unlockAudio();
        this.craneHold[axis] = direction;
        button.classList.add('sr-crane-held');
      };
      const release = () => {
        if (this.craneHold[axis] === direction) this.craneHold[axis] = 0;
        button.classList.remove('sr-crane-held');
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);

      // A tap is a nudge of its own, so the lever works by click alone too.
      button.addEventListener('click', (event) => {
        event.preventDefault();
        if (axis === 'swing') this.swingCrane(direction * CRANE_STEP);
        else this.hoistCrane(direction * CRANE_STEP);
      });
    };
    craneLever(this.ui.craneSwingOut, 'swing', 1);
    craneLever(this.ui.craneSwingIn, 'swing', -1);
    craneLever(this.ui.craneHoistDown, 'hoist', 1);
    craneLever(this.ui.craneHoistUp, 'hoist', -1);
    this.ui.craneDone.addEventListener('click', () => this.closeCrane());

    // The tutorial is taken on from the departures card, and can be taken
    // again from it: a run already out keeps its clock and its timetable.
    this.ui.tutorialButton.addEventListener('click', () => this.startTutorial());
    this.ui.freeButton.addEventListener('click', () => this.startMode('drive'));
    // A departure is chosen by tapping it, and the one button takes the train.
    this.ui.departureRows.forEach((entry, index) => {
      entry.row.addEventListener('click', () => this.chooseDeparture(index));
    });
    this.chooseDeparture(this.departureIndex, true);
    // What the picker offers: the passenger services, the goods workings, or
    // the town bus out on the road beside the line.
    this.ui.jobPassenger.addEventListener('click', () => this.chooseJob('passengers'));
    this.ui.jobCargo.addEventListener('click', () => this.chooseJob('cargo'));
    this.ui.jobBus.addEventListener('click', () => this.chooseJob('bus'));
    // A run started for a goods working keeps that working: opening the
    // picker on the passenger tab would replace the cargo departure with the
    // first passenger one and the yards would never be built.
    this.chooseJob(
      (DEPARTURES[this.departureIndex] || {}).cargo ? 'cargo' : 'passengers',
      true
    );
    this.ready = true;

    this.ui.unitRows.forEach((entry, index) => {
      entry.row.addEventListener('click', () => this.chooseUnit(index));
    });
    this.chooseUnit(this.unitIndex, true);
    // A service that starts working in multiple is already coupled up.
    if (this.multiple) {
      this.ui.multipleButton.setAttribute('aria-pressed', 'true');
      this.ui.multipleButton.textContent = 'Uncouple the second unit';
      this.ui.multipleNote.textContent =
        `2 × ${UNITS[this.unitIndex].name} in multiple`;
      this.ui.multipleNote.classList.add('sr-shown');
    }
    this.ui.resumeButton.addEventListener('click', () => this.resetView());
    // The help is read while the run is held, and handed back to the desk.
    this.helpOpen = false;
    this.ui.helpButton.addEventListener('click', () => this.openHelp());
    this.ui.helpBack.addEventListener('click', () => this.closeHelp());
    this.ui.panelButton.addEventListener('click', () => this.openEventPanel());
    this.ui.photoButton.addEventListener('click', () => this.openPhotoMode());
    this.ui.photoClose.addEventListener('click', () => this.closePhotoMode());
    this.ui.photoShutter.addEventListener('click', () => this.takePicture());
    this.ui.photoZoomIn.addEventListener('click', () => this.setPhotoZoom(-5));
    this.ui.photoZoomOut.addEventListener('click', () => this.setPhotoZoom(5));
    this.ui.photoFilter.addEventListener('click', () => this.cyclePhotoFilter(1));
    this.ui.photoDepth.addEventListener('click', () => this.cyclePhotoDepth(1));

    // The pad and the rise buttons fly the camera while they are held.
    for (const [button, key] of [
      [this.ui.photoForward, 'forward'],
      [this.ui.photoBack, 'back'],
      [this.ui.photoLeft, 'left'],
      [this.ui.photoRight, 'right'],
      [this.ui.photoUp, 'up'],
      [this.ui.photoDown, 'down']
    ]) {
      const press = (event) => {
        event.preventDefault();
        this.photoHold[key] = 1;
        button.classList.add('sr-photo-held');
      };
      const release = () => {
        this.photoHold[key] = 0;
        button.classList.remove('sr-photo-held');
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
    }

    // The camera within reach of the driver, and the admin's camera over the
    // whole map behind its own code.
    this.ui.cameraButton.addEventListener('click', () => this.openCamera());
    this.ui.adminButton.addEventListener('click', () => this.toggleAdminEntry());
    this.ui.passCancel.addEventListener('click', () => this.closePassPad());
    for (const key of this.ui.passKeyButtons) {
      key.addEventListener('click', () => {
        if (key.dataset.value === 'back') this.backspaceAdminCode();
        else this.typeAdminCode(key.dataset.value);
      });
    }
    this.ui.adminClose.addEventListener('click', () => this.closeAdminCamera());
    this.ui.adminOverhead.addEventListener('click', () => this.adminOverheadView());
    this.ui.adminWhole.addEventListener('click', () => this.adminWholeLineView());
    this.ui.adminLock.addEventListener('click', () => this.lockAdminCamera());
    for (const [button, key] of [
      [this.ui.adminForward, 'forward'],
      [this.ui.adminBack, 'back'],
      [this.ui.adminLeft, 'left'],
      [this.ui.adminRight, 'right'],
      [this.ui.adminUp, 'up'],
      [this.ui.adminDown, 'down']
    ]) {
      const press = (event) => {
        event.preventDefault();
        this.adminHold[key] = 1;
        button.classList.add('sr-photo-held');
      };
      const release = () => {
        this.adminHold[key] = 0;
        button.classList.remove('sr-photo-held');
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
    }

    // The guard's panel: one button to open it from the cab, and one row for
    // each announcement he can give from it.
    this.ui.guardButton.addEventListener('click', () => this.openGuardPanel());
    this.ui.groundFrameButton.addEventListener('click', () => this.openGroundFrame());
    this.ui.groundFrameBackButton.addEventListener('click', () => this.closeGroundFrame());
    // Pausing from the desk, on a screen with no keyboard.
    this.ui.pauseButton.addEventListener('click', () => this.pause());
    this.ui.guardBackButton.addEventListener('click', () => this.closeGuardPanel());
    this.ui.guardButtons = GUARD_CALLS.map((call, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sr-job sr-guard-call';
      button.textContent = call.title;
      button.addEventListener('click', () => this.sayGuardCall(index));
      this.ui.guardRows.append(button);
      return button;
    });
    this.ui.guardNote.textContent = '1 to 6 give them too \u00b7 Escape closes it';
    for (const entry of this.ui.guardLanguageRows) {
      entry.row.addEventListener('click', () => this.setGuardLanguage(entry.id));
    }
    this.ui.dayPanelBack.addEventListener('click', () => this.closeEventPanel(true));
    this.ui.restartButton.addEventListener('click', () => this.restart());

    // A free drive has no timetable at all: there is no platform to work and
    // no score anywhere on the screen. A lesson says what to try next.
    if (this.mode === 'drive') {
      this.stopPhase = 'free';
      this.ui.root.classList.add('sr-free-mode');
    }
    if (this.mode === 'tutorial') {
      this.tutorialPlan = this.tutorialSteps();
      this.ui.tutorial.classList.add('sr-shown');
      this.renderTutorial();
    }
    // The wash, from the result: the unit is cleaned down before it is put
    // away, and the side of it is scrubbed with the pointer.
    this.ui.resultCleanButton.addEventListener('click', () => this.openWash());
    this.ui.washDone.addEventListener('click', () => this.closeWash());
    // The box at the junction, from the pause card and from the backslash.
    // The five groups of sounds, each turned off and on from the desk.
    for (const sound of this.ui.soundButtons || []) {
      sound.button.addEventListener('click', () => {
        setChannel(sound.id, !isChannelOn(sound.id));
        this.renderSoundSwitches();
        click();
        haptic('switchClick');
      });
    }
    this.renderSoundSwitches();
    this.ui.boxButton.addEventListener('click', () => {
      this.resume();
      this.openSignalBox();
    });
    this.ui.boxBackButton.addEventListener('click', () => this.closeSignalBox());
    this.ui.registerButton.addEventListener('click', () => this.openRegister());
    this.ui.registerBackButton.addEventListener('click', () => this.closeRegister());
    // The box at the terminus, from the pause card.
    this.ui.depotBoxButton.addEventListener('click', () => {
      this.resume();
      this.openDepotBox();
    });
    this.ui.depotBoxBackButton.addEventListener('click', () =>
      this.closeDepotBox()
    );
    // The telephone: answered on its button, or on the O.
    this.ui.answerButton.addEventListener('click', () => this.answerTelephone());
    this.ui.handoverButton.addEventListener('click', () => this.handOverTheDesk());
    this.ui.resultBoardButton.addEventListener('click', () => this.openBoard());
    this.ui.resultLogButton.addEventListener('click', () => this.openLog());
    this.ui.logBackButton.addEventListener('click', () => this.closeLog());
    this.ui.resultRecordButton.addEventListener('click', () => this.openRecord());
    this.ui.recordBackButton.addEventListener('click', () => this.closeRecord());
    this.ui.boardBackButton.addEventListener('click', () => this.closeBoard());
    this.ui.viewButton.addEventListener('click', () => this.toggleView());
    this.ui.homeButton.addEventListener('click', () => this.goHome());
    // The map is unfolded with the button or the M, and a tap on the map
    // itself folds it away again.
    this.ui.mapButton.addEventListener('click', () => this.toggleMap());
    // The cab departures, opened from the desk beside the map.
    this.departuresOpen = false;
    this.departuresClock = -60;
    this.ui.departuresButton.addEventListener('click', () => this.toggleDepartures());
    this.ui.departuresBack.addEventListener('click', () => this.closeDepartures());
    this.ui.map.element.addEventListener('click', () => this.setMapOpen(false));
    this.ui.modeButton.addEventListener('click', () => this.cycleDriveMode());
    this.ui.radioButton.addEventListener('click', () => this.answerRadio());
    this.ui.walkRoundButton.addEventListener('click', () => this.openWalkRound());
    this.ui.walkTakeButton.addEventListener('click', () => this.takeCharge());
    this.ui.multipleButton.addEventListener('click', () => this.toggleMultiple());
    this.ui.walkRows.forEach((entry) => {
      entry.row.addEventListener('click', () => this.toggleWalkCheck(entry.id));
    });

    // The outside view's own controls, since its desk is out of reach: power
    // and brake while held, and every desk button on a tap — all of them but
    // the power and the brake themselves.
    for (const [button, hold] of [
      [this.ui.powerButton, 1],
      [this.ui.brakeButton, -1]
    ]) {
      const press = (event) => {
        event.preventDefault();
        unlockAudio();
        this.driveHold = hold;
        button.classList.add('sr-drive-held');
      };
      const release = () => {
        if (this.driveHold === hold) this.driveHold = 0;
        button.classList.remove('sr-drive-held');
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);

      // A tap is a notch of its own, so the button also works by click alone.
      button.addEventListener('click', (event) => {
        event.preventDefault();
        this.setController(this.controller + hold * 0.24);
      });
    }

    for (const [id, button] of Object.entries(this.ui.driveButtons)) {
      if (id === 'horn') {
        // The horn sounds while the button is held, as it does on the desk.
        button.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          unlockAudio();
          this.startHorn();
          button.classList.add('sr-drive-held');
        });
        for (const end of ['pointerup', 'pointercancel', 'pointerleave']) {
          button.addEventListener(end, () => {
            this.stopHorn();
            button.classList.remove('sr-drive-held');
          });
        }
        continue;
      }

      button.addEventListener('click', (event) => {
        event.preventDefault();
        this.pressButton(id);
      });
    }

    const camera = this.game.camera;
    camera.rotation.order = 'YXZ';
    camera.near = 0.1;

    this.canvas = this.game.renderer.domElement;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.bindInput();
    this.positionCamera(0);
    this.cab.sync(0, this.cabState());
    this.refreshHUD();

    // The line was just built for a departure already chosen: the picker has
    // been answered, so the run starts at once.
    if (this.autoStart) this.begin();
  }

  // -------------------------------------------------------------------------
  // input
  // -------------------------------------------------------------------------

  bindInput() {
    const canvas = this.canvas;

    this.onPointerDown = (event) => {
      unlockAudio();
      // The camera over the map is turned by dragging, as the photographer's
      // is: the picture comes round with the pointer.
      if (this.admin.open) {
        event.preventDefault();
        this.adminDrag = { x: event.clientX, y: event.clientY };
        return;
      }
      // The camera is turned by dragging anywhere off its own controls.
      if (this.photo.open) {
        event.preventDefault();
        this.photoDrag = { x: event.clientX, y: event.clientY };
        return;
      }
      // The wash is scrubbed with the pointer: the side of the unit is
      // taken clean where the finger is drawn over it.
      if (this.washOpen) {
        event.preventDefault();
        this.washDrag = true;
        this.eraseWash(event);
        return;
      }
      if (this.state === 'title' && !this.walkOpen) {
        this.begin();
        return;
      }
      if (this.state !== 'running' && !this.walkOpen) return;

      // Outside the cab, dragging the picture walks the camera round the
      // train, and two fingers pinch it in and out. That is the same in the
      // walk-round before the service, which is a look round the unit.
      if (this.outsideView()) {
        event.preventDefault();
        this.chasePointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY
        });
        if (this.chasePointers.size === 1) {
          this.chaseDrag = { x: event.clientX, y: event.clientY };
        } else if (this.chasePointers.size === 2) {
          this.chaseDrag = null;
          this.chasePinch = this.pointerSpread();
        }
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Capture is a nicety; a drag still works without it.
        }
        return;
      }

      const control = this.pickControl(event);
      if (!control) return;

      event.preventDefault();

      if (control.type === 'button') {
        this.pressButton(control.id);
      } else if (control.type === 'lever') {
        this.dragState = { startY: event.clientY, startValue: this.controller };
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Capture is a nicety; a drag still works without it.
        }
      }
    };

    this.onPointerMove = (event) => {
      // The wash: the grime comes off wherever the finger is drawn.
      if (this.washOpen) {
        if (!this.washDrag) return;
        event.preventDefault();
        this.eraseWash(event);
        return;
      }
      // The admin's camera: the same drag as the photographer's, with the
      // whole of the map under it.
      if (this.admin.open) {
        if (!this.adminDrag) return;
        event.preventDefault();
        this.admin.yaw -= (event.clientX - this.adminDrag.x) * 0.004;
        this.admin.pitch = clamp(
          this.admin.pitch - (event.clientY - this.adminDrag.y) * 0.003,
          -1.5,
          1.5
        );
        this.adminDrag = { x: event.clientX, y: event.clientY };
        return;
      }

      // The photographer's camera is turned by the drag: the picture comes
      // round with the pointer rather than the camera being thrown about.
      if (this.photo.open) {
        if (!this.photoDrag) return;
        event.preventDefault();
        this.photo.yaw -= (event.clientX - this.photoDrag.x) * 0.004;
        this.photo.pitch = clamp(
          this.photo.pitch - (event.clientY - this.photoDrag.y) * 0.003,
          -1.15,
          1.15
        );
        this.photoDrag = { x: event.clientX, y: event.clientY };
        return;
      }

      // The chase camera: one finger drags it round the train, two pinch it
      // closer or further out.
      if (this.outsideView()) {
        if (!this.chasePointers.has(event.pointerId)) return;
        this.chasePointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY
        });

        if (this.chasePointers.size >= 2) {
          event.preventDefault();
          const pinch = this.pointerSpread();
          if (this.chasePinch > 0 && pinch > 0) {
            this.setChaseDistance(this.chase.distance * (this.chasePinch / pinch));
            this.chasePinch = pinch;
          }
          return;
        }

        if (!this.chaseDrag) return;
        event.preventDefault();
        this.chase.yaw -= (event.clientX - this.chaseDrag.x) * 0.005;
        // The head turns further in the saloon than the chase camera does,
        // so the seats above and below the aisle can be looked at.
        const low = this.view === 'saloon' ? -0.7 : 0.02;
        const high = this.view === 'saloon' ? 0.7 : 1.1;
        this.chase.pitch = clamp(
          this.chase.pitch + (event.clientY - this.chaseDrag.y) * 0.004,
          low,
          high
        );
        this.chaseDrag = { x: event.clientX, y: event.clientY };
        return;
      }

      if (!this.dragState) {
        this.hoverControl(event);
        return;
      }
      event.preventDefault();
      const delta = (this.dragState.startY - event.clientY) / 170;
      this.setController(this.dragState.startValue + delta);
    };

    this.onPointerUp = (event) => {
      if (event && event.pointerId !== undefined) {
        this.chasePointers.delete(event.pointerId);
      } else {
        this.chasePointers.clear();
      }
      if (this.chasePointers.size === 0) {
        this.chaseDrag = null;
        this.chasePinch = 0;
      }
      this.dragState = null;
      this.washDrag = false;
      this.photoDrag = null;
      this.adminDrag = null;
      this.hideTooltip();
      if (this.hornOn) this.stopHorn();
    };

    // A mouse wheel pulls the chase camera in and pushes it out.
    this.onWheel = (event) => {
      if (this.admin.open) {
        event.preventDefault();
        this.setAdminZoom(event.deltaY * 0.03);
        return;
      }
      if (this.photo.open) {
        event.preventDefault();
        this.setPhotoZoom(event.deltaY * 0.03);
        return;
      }
      if (!this.outsideView()) return;
      event.preventDefault();
      this.setChaseDistance(this.chase.distance + event.deltaY * 0.06);
    };

    this.onPointerLeave = () => this.hideTooltip();

    this.onKeyDown = (event) => {
      const code = event.code;
      if (HANDLED_KEYS.has(code)) event.preventDefault();
      unlockAudio();

      if (this.state === 'title') {
        if (this.screen === 'line') {
          if (code === 'Enter' || code === 'Space') this.takeLine();
          return;
        }
        if (this.walkOpen) {
          // The walk-round is worked down the list, and once it has been the
          // train is taken on. The arrows still walk the camera round it.
          if (code.startsWith('Arrow')) {
            this.keys.add(code);
            return;
          }
          if (code === 'Enter' || code === 'Space') {
            if (this.walkDone) this.takeCharge();
            else this.checkNextWalkItem();
          }
          return;
        }
        if (code === 'ArrowUp' || code === 'KeyW') this.chooseDeparture(this.chosen - 1);
        else if (code === 'ArrowDown' || code === 'KeyS') this.chooseDeparture(this.chosen + 1);
        else if (code === 'ArrowLeft' || code === 'KeyA') this.chooseUnit(this.chosenUnit - 1);
        else if (code === 'ArrowRight' || code === 'KeyD') this.chooseUnit(this.chosenUnit + 1);
        else if (code === 'KeyM') this.toggleMultiple();
        else if (code === 'Enter' || code === 'Space') this.begin();
        return;
      }
      if (this.state === 'results') {
        if (this.boardOpen) {
          if (
            code === 'Escape' ||
            code === 'Enter' ||
            code === 'Space' ||
            code === 'KeyB'
          ) {
            this.closeBoard();
          }
          return;
        }
        if (this.logOpen) {
          if (
            code === 'Escape' ||
            code === 'Enter' ||
            code === 'Space' ||
            code === 'KeyO'
          ) {
            this.closeLog();
          }
          return;
        }
        if (this.recordOpen) {
          if (
            code === 'Escape' ||
            code === 'Enter' ||
            code === 'Space' ||
            code === 'KeyJ'
          ) {
            this.closeRecord();
          }
          return;
        }
        if (code === 'KeyB') {
          this.openBoard();
          return;
        }
        if (code === 'KeyO') {
          this.openLog();
          return;
        }
        if (code === 'KeyJ') {
          this.openRecord();
          return;
        }
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') this.restart();
        return;
      }
      // The code pad and the guard's panel sit over everything, so they are
      // read first: the digits go to whichever of them is up.
      if (this.pass.open) {
        if (code === 'Escape') {
          this.closePassPad();
          return;
        }
        if (code === 'Backspace') {
          this.backspaceAdminCode();
          return;
        }
        if (code === 'Enter' || code === 'NumpadEnter') {
          this.submitAdminCode();
          return;
        }
        if (code.startsWith('Digit')) this.typeAdminCode(code.slice(5));
        else if (code.startsWith('Numpad')) this.typeAdminCode(code.slice(6));
        return;
      }
      if (this.guardOpen) {
        if (code === 'Escape' || code === 'KeyY') {
          this.closeGuardPanel();
          return;
        }
        // The digits give the guard's announcements; every other key is still
        // the desk's, so the train keeps being worked with the panel up.
        if (code.startsWith('Digit')) {
          const index = Number(code.slice(5)) - 1;
          if (index >= 0 && index < GUARD_CALLS.length) {
            this.sayGuardCall(index);
            return;
          }
        }
      }
      if (this.admin.open) {
        // The camera over the map is flown with the same keys as the
        // photographer's, fast on Shift, and the two views on 1 and 2.
        if (code === 'Escape' || code === 'KeyT') {
          this.closeAdminCamera();
          return;
        }
        if (!event.repeat) {
          if (code === 'Digit1' || code === 'Numpad1') this.adminOverheadView();
          else if (code === 'Digit2' || code === 'Numpad2') this.adminWholeLineView();
          else if (code === 'KeyZ') this.setAdminZoom(5);
          else if (code === 'KeyX') this.setAdminZoom(-5);
        }
        this.keys.add(code);
        return;
      }
      // The backquote opens the admin's camera, or asks for its code.
      if (code === 'Backquote' || code === 'IntlBackslash') {
        this.toggleAdminEntry();
        return;
      }

      if (this.photo.open) {
        // The camera is flown with W A S D and Q E, turned with the arrows,
        // and the glass is set with Z X, C and V. Space works the shutter.
        if (code === 'Escape' || code === 'KeyT') {
          this.closePhotoMode();
          return;
        }
        if (code === 'Space' || code === 'Enter') {
          this.takePicture();
          return;
        }
        if (!event.repeat) {
          if (code === 'KeyZ') this.setPhotoZoom(5);
          else if (code === 'KeyX') this.setPhotoZoom(-5);
          else if (code === 'KeyC') this.cyclePhotoFilter(1);
          else if (code === 'KeyV') this.cyclePhotoDepth(1);
        }
        this.keys.add(code);
        return;
      }

      if (this.panelOpen) {
        // The panel is walked with the arrows: up and down between its
        // rows, left and right to change the one under the highlight.
        if (code === 'Escape') this.closeEventPanel(false);
        else if (code === 'ArrowUp' || code === 'KeyW') this.movePanelRow(-1);
        else if (code === 'ArrowDown' || code === 'KeyS') this.movePanelRow(1);
        else if (code === 'ArrowLeft' || code === 'KeyA') this.stepPanelAt(this.panelRow, -1);
        else if (code === 'ArrowRight' || code === 'KeyD') this.stepPanelAt(this.panelRow, 1);
        else if (code === 'Enter' || code === 'Space') {
          this.closeEventPanel(true);
        }
        return;
      }

      // The ground frame is worked with its own levers, and left with J or
      // the Escape.
      if (this.groundFrameOpen) {
        if (code === 'Escape' || code === 'KeyJ') this.closeGroundFrame();
        return;
      }

      // Either box is left with the Escape.
      if (this.depotBoxOpen) {
        if (code === 'Escape') this.closeDepotBox();
        return;
      }
      if (this.registerOpen) {
        if (code === 'Escape' || code === 'Backslash' || code === 'Enter') {
          this.closeRegister();
        } else if (code === 'KeyO' && this.telephone) {
          this.answerTelephone();
        }
        return;
      }
      if (this.boxOpen) {
        if (code === 'Escape' || code === 'Backslash') this.closeSignalBox();
        // The digits work the levers on the frame, in the order they stand.
        else if (code.startsWith('Digit')) this.pullBoxLever(Number(code.slice(5)) - 1);
        return;
      }

      // The handover at the terminus is answered on the Enter, and on the
      // stone of the card's own button.
      if (this.handover) {
        if (code === 'Enter' || code === 'Space' || code === 'KeyE') {
          this.handOverTheDesk();
        }
        return;
      }

      // The wash is left with the Escape, as a card is.
      if (this.washOpen) {
        if (code === 'Escape') this.closeWash();
        return;
      }

      if (this.state === 'paused') {
        if (code === 'Escape' || code === 'KeyP' || code === 'Enter' || code === 'Space') {
          this.resume();
        }
        return;
      }

      // The crane at the dock is worked from its panel: A and D swing the
      // jib, W and S work the hoist, and the Escape lets the crane go. The
      // levers are held on, so they run while the key is down; the desk's
      // own keys are still read, so the train can be paused and put away.
      if (this.craneOpen) {
        if (code === 'Escape') {
          this.closeCrane();
          return;
        }
        if (CRANE_KEYS.has(code)) {
          this.craneKeys.add(code);
          event.preventDefault();
          return;
        }
      }

      this.keys.add(code);
      if (event.repeat) return;

      switch (code) {
        // The desk as the driver's hand falls on it: the emergency brake on
        // the E, the doors on the F beside it, and the AWS reset on the K.
        case 'KeyE': this.toggleEmergency(); break;
        case 'KeyF': this.toggleDoors(); break;
        // The K resets the AWS, and works the ice off the frozen points of
        // a snow day, which is the same hand on the same sort of job.
        case 'KeyK':
          if (this.pointsFrozen) this.workThePoints();
          else this.resetAWS();
          break;
        case 'KeyL': this.toggleHeadlights(); break;
        case 'KeyV': this.toggleWipers(); break;
        case 'KeyC': this.toggleCabLight(); break;
        // The AWS is answered on the Q: while its horn is sounding the key
        // acknowledges it, and the reverser is turned with it the rest of the
        // time — which is what the desk's own button does as well.
        case 'KeyQ':
          if (this.awsPending) this.resetAWS();
          else this.cycleReverser();
          break;
        // The two horns of the unit: the high one on H and the low one on
        // the B beside it, each held as long as the key is.
        case 'KeyH': this.startHorn('high'); break;
        case 'KeyB': this.startHorn('low'); break;
        case 'KeyG': this.guardWhistle(); break;
        case 'KeyR': this.answerRadio(); break;
        case 'KeyX': this.toggleEmergency(); break;
        case 'KeyT': this.toggleView(); break;
        // Home is on the U, because the H is the high horn now; the home
        // button on the screen is there either way.
        case 'KeyU': this.goHome(); break;
        case 'KeyN': this.cycleDriveMode(); break;
        // The map of the line is unfolded with the M, as the diagram on a
        // desk would be, so the sound is put on the Z beside it.
        case 'KeyM': this.toggleMap(); break;
        case 'KeyZ': this.toggleMute(); break;
        // The day's card, which the event days keep.
        case 'KeyI': this.openDriverCard(); break;
        // The clean screen, which leaves the line and nothing else.
        case 'Slash': this.toggleCleanHud(); break;
        // The box at the junction, where the line is set by hand.
        case 'Backslash': this.openSignalBox(); break;
        // The ground frame of the goods yard, worked from the cab.
        case 'KeyJ': this.openGroundFrame(); break;
        // The signaller's call is taken off the telephone on the O.
        case 'KeyO': this.answerTelephone(); break;
        // The guard's panel, where the conductor gives his announcements.
        case 'KeyY':
        case 'KeyG': this.openGuardPanel(); break;
        case 'Space': this.startHorn(); break;
        case 'Escape':
        case 'KeyP':
          // The cards are folded away before the run is paused.
          if (this.helpOpen) this.closeHelp();
          else if (this.driverOpen) this.closeDriverCard();
          else if (this.departuresOpen) this.closeDepartures();
          else if (this.ui.map && this.ui.map.isOpen) this.setMapOpen(false);
          else this.pause();
          break;
        // The departures card, opened on the desk beside the map.
        case 'Digit3':
        case 'Numpad3': this.toggleDepartures(); break;
        // What the desk is for, opened from the pause card on the 7.
        case 'Digit7':
        case 'Numpad7':
          if (this.state === 'paused') this.openHelp();
          break;
        default: break;
      }
    };

    this.onKeyUp = (event) => {
      this.keys.delete(event.code);
      this.craneKeys.delete(event.code);
      if (event.code === 'Space' || event.code === 'KeyH') this.stopHorn('high');
      if (event.code === 'KeyB') this.stopHorn('low');
    };

    this.onBlur = () => {
      this.keys.clear();
      this.craneKeys.clear();
      this.craneHold = { swing: 0, hoist: 0 };
      this.stopHorn();
      if (this.state === 'running') this.pause();
    };

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  pickControl(event) {
    // From outside the cab there is no desk in front of the driver to reach.
    if (this.view !== 'cab') return null;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.game.camera);

    const hits = this.raycaster.intersectObjects(this.cab.interactives, true);
    if (!hits.length) return null;

    let node = hits[0].object;
    while (node && !node.userData.control) node = node.parent;
    return node ? node.userData.control : null;
  }

  /// Hovering a control in the cab says what it does, beside the pointer.
  hoverControl(event) {
    if (this.state !== 'running' || this.view !== 'cab') {
      this.hideTooltip();
      return;
    }

    const control = this.pickControl(event);
    const text = control ? CONTROL_LABELS[control.id] : '';
    if (!text) {
      this.hideTooltip();
      return;
    }

    // The layer is inset by the device's safe area, so the pointer is taken
    // from its corner rather than the window's.
    const host = this.ui.root.getBoundingClientRect();
    this.ui.tooltip.textContent = text;
    this.ui.tooltip.style.left = `${event.clientX - host.left}px`;
    this.ui.tooltip.style.top = `${event.clientY - host.top}px`;
    this.ui.tooltip.classList.add('sr-visible');
  }

  hideTooltip() {
    if (this.ui) this.ui.tooltip.classList.remove('sr-visible');
  }

  pressButton(id) {
    switch (id) {
      case 'headlights': this.toggleHeadlights(); break;
      case 'wipers': this.toggleWipers(); break;
      case 'cablight': this.toggleCabLight(); break;
      case 'doors': this.toggleDoors(); break;
      case 'aws': this.resetAWS(); break;
      case 'horn': this.startHorn(); break;
      case 'guard': this.guardWhistle(); break;
      case 'emergency': this.toggleEmergency(); break;
      case 'reverser': this.cycleReverser(); break;
      default: break;
    }
  }

  // -------------------------------------------------------------------------
  // controls
  // -------------------------------------------------------------------------

  setController(value) {
    // While the emergency brake is on the controller is pinned where it is.
    if (this.emergency) return;

    const next = Math.max(-1, Math.min(1, value));
    if (Math.abs(next - this.controller) > 0.0005) {
      const notch = Math.floor(Math.abs(next) * 4);
      const previous = Math.floor(Math.abs(this.controller) * 4);
      if (notch !== previous) haptic('leverNotch');
      this.controller = next;
    }
  }

  toggleHeadlights() {
    this.headlights = !this.headlights;
    click();
    haptic('switchClick');
    this.flash(this.headlights ? 'Headlights on' : 'Headlights off', 'info');
  }

  toggleWipers() {
    this.wipers = !this.wipers;
    click();
    haptic('switchClick');
    this.flash(this.wipers ? 'Wipers on' : 'Wipers off', 'info');
  }

  toggleCabLight() {
    this.cabLight = !this.cabLight;
    click();
    haptic('switchClick');
    this.flash(this.cabLight ? 'Cab light on' : 'Cab light off', 'info');
  }

  cycleReverser() {
    this.reverser = this.reverser === 1 ? 0 : this.reverser === 0 ? -1 : 1;
    click();
    haptic('switchClick');
    const names = { 1: 'Forward', 0: 'Off', '-1': 'Reverse' };
    this.flash(
      `Reverser: ${names[this.reverser]}`,
      this.reverser === 1 ? 'info' : 'warn'
    );
  }

  toggleMute() {
    setMuted(!isMuted());
    click();
    this.flash(isMuted() ? 'Sound off' : 'Sound on', 'info');
  }

  /// The map of the line, folded and unfolded: with the M on the desk, the
  /// map button under the speed readouts, or a tap on the map itself.
  setMapOpen(open) {
    if (!this.ui || !this.ui.map) return;
    const unfolded = this.ui.map.setOpen(open);
    if (unfolded) this.refreshMap();
  }

  toggleMap() {
    if (!this.ui || !this.ui.map) return;
    click();
    this.setMapOpen(!this.ui.map.isOpen);
  }

  /// The card of the day's workings, opened from beside the map: the next
  /// few departures with their hour, number, destination and platform, read
  /// from the service the driver took rather than out of the window. The
  /// platform the signaller has changed is shown in amber.
  toggleDepartures() {
    click();
    if (this.departuresOpen) this.closeDepartures();
    else this.openDepartures();
  }

  openDepartures() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    this.departuresOpen = true;
    this.departuresClock = -60;
    this.ui.departuresCard.style.display = 'flex';
    this.renderDepartures();
  }

  closeDepartures() {
    if (!this.departuresOpen) return;
    this.departuresOpen = false;
    this.ui.departuresCard.style.display = 'none';
    click();
  }

  /// What the card shows: the workings still to go, in the hour they leave,
  /// each with the unit working it and where it is going, and the platform
  /// it leaves from. The one the signaller has changed is shown in amber.
  renderDepartures() {
    if (!this.departuresOpen) return;
    const now = this.serviceStart + this.clock;
    const workings = DEPARTURES.slice().sort((a, b) => a.start - b.start);
    // The next workings of the day. Once the last of them has gone the card
    // runs on from the start of the day, so it is never bare and never short.
    const ahead = workings.findIndex((entry) => entry.start >= now);
    const first = ahead < 0 ? 0 : ahead;
    const rows = [];
    for (let i = 0; i < 4 && i < workings.length; i++) {
      rows.push(workings[(first + i) % workings.length]);
    }

    rows.forEach((entry, index) => {
      const entries = this.ui.departuresRows[index];
      // The stop a working calls at first, which is where its platform is.
      const first = entry.calls && entry.calls.length ? entry.calls[0] : 0;
      const station = STATIONS[first] || STATIONS[0];
      const platform = this.platformOf(first);
      const changed = Boolean(
        this.radioPlatform && this.radioPlatform.index === first
      );
      const unit = UNITS.find((one) => one.id === entry.unit);
      // The hour the working leaves, to the minute.
      entries.hour.textContent = formatClock(entry.start).slice(0, 5);
      entries.workings.textContent = entry.number
        ? `Trein ${entry.number} · ${entry.destination || lineName().split('–').pop().trim()}`
        : entry.cargo
          ? `Goods · ${entry.cargo}`
          : unit
            ? `${unit.name} · ${STATIONS[STATIONS.length - 1].name}`
            : 'Working';
      entries.platform.textContent = `Platform ${platform}`;
      entries.row.classList.toggle('sr-cab-changed', changed);
    });
    for (let index = rows.length; index < this.ui.departuresRows.length; index++) {
      this.ui.departuresRows[index].row.style.display = 'none';
    }
  }

  /// What the map shows while it is unfolded: the train the driver has, and
  /// every other unit working the line, each where it stands.
  refreshMap() {
    if (!this.ui || !this.ui.map || !this.ui.map.isOpen) return;

    const others = [];
    const add = (distance, name) => {
      if (!Number.isFinite(distance)) return;
      // Only the class is named on a marker this small: the rest of the name
      // is on the next stop's card and in the run's own list.
      others.push({ distance, label: String(name || '').split(' · ')[0] });
    };

    if (this.traffic) {
      for (const car of this.traffic.passers) add(car.distance, car.unit.name);
      add(this.traffic.ahead.distance, this.traffic.ahead.unit.name);
      add(this.traffic.branch.distance, this.traffic.branch.unit.name);
    }
    if (this.freight) {
      add(this.freight.passing.distance, 'Container set');
      add(this.freight.loop.distance, 'Coal rake');
    }

    this.ui.map.update(
      this.distance,
      this.unit ? this.unit.name.split(' · ')[0] : '',
      others
    );
  }

  // -------------------------------------------------------------------------
  // the photographer's camera
  // -------------------------------------------------------------------------

  /// The camera, opened from the pause card: the run stays where the driver
  /// left it, and the picture is composed round it from a camera flown free.
  /// The camera within reach of the driver: the run is held, the picture is
  /// composed round the train, and closing it puts the driver back at the desk.
  openCamera() {
    if (this.photo.open || this.admin.open) return;
    if (this.state === 'running') this.pause();
    if (this.state !== 'paused') return;
    this.openPhotoMode();
  }

  openPhotoMode() {
    if (this.state !== 'paused' || this.photo.open || this.admin.open) return;
    if (this.panelOpen) this.closeEventPanel(false);

    const camera = this.game.camera;
    this.photo.open = true;
    this.photo.position.copy(camera.position);
    this.photo.yaw = camera.rotation.y;
    this.photo.pitch = camera.rotation.x;
    this.photo.fov = camera.fov;
    this.photo.savedFov = camera.fov;
    // The fog the run has is set aside while the depth of the picture is set.
    this.photo.fog = this.root.fog;
    this.photo.fogColour = this.photo.fog
      ? this.photo.fog.color.getHex()
      : new THREE.Color(this.timeOfDay.skyTint).getHex();
    this.photoDrag = null;
    this.keys.clear();

    this.ui.pauseCard.style.display = 'none';
    this.ui.root.classList.add('sr-photo-view');
    this.ui.photoHud.classList.add('sr-photo-open');
    this.applyPhotoLook();
    this.renderPhotoHud();
    click();
    haptic('switchClick');
    this.flash(
      'Photography \u2014 W A S D and Q E fly, drag to turn, Space is the shutter, T leaves the camera',
      'info'
    );
  }

  /// Back to the desk, where the train was left.
  closePhotoMode() {
    if (!this.photo.open) return;
    this.photo.open = false;
    this.photoDrag = null;
    this.keys.clear();
    for (const key of Object.keys(this.photoHold)) this.photoHold[key] = 0;

    // The run's own glass and depth are put back as they were.
    this.root.fog = this.photo.fog;
    this.game.renderer.domElement.style.filter = '';
    const camera = this.game.camera;
    if (camera.fov !== this.photo.savedFov) {
      camera.fov = this.photo.savedFov;
      camera.updateProjectionMatrix();
    }

    this.ui.root.classList.remove('sr-photo-view');
    this.ui.photoHud.classList.remove('sr-photo-open');
    this.ui.pauseCard.style.display = 'flex';
    click();
    haptic('switchClick');
  }

  /// The glass the picture is taken through: the filter over the view and the
  /// depth of field left behind the train.
  applyPhotoLook() {
    const filter = PHOTO_FILTERS[this.photo.filter] || PHOTO_FILTERS[0];
    this.game.renderer.domElement.style.filter =
      filter.css === 'none' ? '' : filter.css;

    const depth = PHOTO_DEPTHS[this.photo.depth] || PHOTO_DEPTHS[0];
    if (!depth.near) {
      this.root.fog = this.photo.fog;
      return;
    }
    const focus = Math.max(6, this.photo.focus);
    this.root.fog = new THREE.Fog(
      this.photo.fogColour,
      focus * depth.near,
      Math.max(focus * depth.near + 20, focus * depth.far)
    );
  }

  /// How far the camera stands off the train, which is what it is focused on.
  focusOnTrain() {
    const at = routePoint(this.distance);
    this.photoFocusPoint.set(at.x, at.y + 2.2, at.z);
    this.photo.focus = this.photo.position.distanceTo(this.photoFocusPoint);
    const fog = this.root.fog;
    if (this.photo.depth > 0 && fog && fog.isFog) {
      const depth = PHOTO_DEPTHS[this.photo.depth];
      fog.near = Math.max(4, this.photo.focus * depth.near);
      fog.far = Math.max(fog.near + 20, this.photo.focus * depth.far);
    }
  }

  /// Puts the camera where the photographer has flown it to.
  placePhotoCamera() {
    const camera = this.game.camera;
    camera.position.copy(this.photo.position);
    camera.rotation.set(this.photo.pitch, this.photo.yaw, 0);
    if (camera.fov !== this.photo.fov) {
      camera.fov = this.photo.fov;
      camera.updateProjectionMatrix();
    }
  }

  /// Flies the camera: forward and back along the way it looks, across it,
  /// and up and down, and turns it on the arrows.
  flyCamera(dt) {
    const keys = this.keys;
    const hold = this.photoHold;
    const grip = (code, key) => (keys.has(code) || hold[key] ? 1 : 0);

    const forward = grip('KeyW', 'forward') - grip('KeyS', 'back');
    const sideways = grip('KeyD', 'right') - grip('KeyA', 'left');
    const rise = grip('KeyE', 'up') - grip('KeyQ', 'down');
    const turn =
      (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    const tilt =
      (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);

    this.photo.yaw += turn * dt * 1.1;
    this.photo.pitch = clamp(this.photo.pitch + tilt * dt * 0.8, -1.15, 1.15);

    if (!forward && !sideways && !rise) return;

    const cos = Math.cos(this.photo.pitch);
    const lookX = -Math.sin(this.photo.yaw) * cos;
    const lookY = Math.sin(this.photo.pitch);
    const lookZ = -Math.cos(this.photo.yaw) * cos;
    const rightX = Math.cos(this.photo.yaw);
    const rightZ = -Math.sin(this.photo.yaw);
    // Shift throws the camera across the line rather than easing it along.
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 1;
    const step = PHOTO_SPEED * boost * dt;

    this.photo.position.x += (lookX * forward + rightX * sideways) * step;
    this.photo.position.z += (lookZ * forward + rightZ * sideways) * step;
    this.photo.position.y = clamp(
      this.photo.position.y + (lookY * forward + rise) * step,
      1.2,
      90
    );
  }

  /// Sets the zoom, which is the field of view the picture is taken at.
  setPhotoZoom(delta) {
    this.photo.fov = clamp(this.photo.fov + delta, 20, 90);
    this.renderPhotoHud();
  }

  /// Turns the glass over the picture.
  cyclePhotoFilter(delta) {
    const count = PHOTO_FILTERS.length;
    this.photo.filter = (this.photo.filter + delta + count) % count;
    this.applyPhotoLook();
    this.renderPhotoHud();
    click();
  }

  /// Sets how deep the picture is: how much of the background falls soft.
  cyclePhotoDepth(delta) {
    const count = PHOTO_DEPTHS.length;
    this.photo.depth = (this.photo.depth + delta + count) % count;
    this.applyPhotoLook();
    this.renderPhotoHud();
    click();
  }

  /// The shutter: the picture in the frame is taken through the glass and
  /// kept as a print of its own.
  takePicture() {
    if (!this.photo.open) return;
    const renderer = this.game.renderer;
    const source = renderer.domElement;

    // The frame is drawn again as the camera has it, and its own corner of
    // the picture is cut out of the renderer.
    this.placePhotoCamera();
    renderer.render(this.root, this.game.camera);

    const shot = document.createElement('canvas');
    shot.width = 600;
    shot.height = 400;
    shot.className = 'sr-photo-print';
    const ctx = shot.getContext('2d');
    if (!ctx) return;

    const frame = this.ui.photoFrame.getBoundingClientRect();
    const whole = source.getBoundingClientRect();
    const ratio = source.width / Math.max(1, whole.width);
    const width = Math.max(1, frame.width * ratio);
    const height = Math.max(1, frame.height * ratio);
    const left = clamp((frame.left - whole.left) * ratio, 0, source.width - 1);
    const top = clamp((frame.top - whole.top) * ratio, 0, source.height - 1);

    const filter = PHOTO_FILTERS[this.photo.filter] || PHOTO_FILTERS[0];
    ctx.filter = filter.css;
    ctx.drawImage(
      source,
      left,
      top,
      Math.min(width, source.width - left),
      Math.min(height, source.height - top),
      0,
      0,
      shot.width,
      shot.height
    );

    // The print is kept with the others, newest first.
    this.photo.frames.unshift(shot);
    this.photo.frames = this.photo.frames.slice(0, 4);
    this.renderPhotoHud();
    click();
    haptic('switchClick');
  }

  /// Paints the camera's own readout: the glass it is taking the picture
  /// through, and the prints it has kept.
  renderPhotoHud() {
    const ui = this.ui;
    const filter = PHOTO_FILTERS[this.photo.filter] || PHOTO_FILTERS[0];
    const depth = PHOTO_DEPTHS[this.photo.depth] || PHOTO_DEPTHS[0];

    ui.photoInfo.textContent =
      `FOV ${Math.round(this.photo.fov)}\u00b0 \u00b7 ${filter.name} \u00b7 ${depth.name}`;
    const filterLabel = ui.photoFilter.querySelector('.sr-photo-label');
    if (filterLabel) filterLabel.textContent = filter.name;
    const depthLabel = ui.photoDepth.querySelector('.sr-photo-label');
    if (depthLabel) depthLabel.textContent = depth.name;

    ui.photoPrints.replaceChildren();
    for (const shot of this.photo.frames) ui.photoPrints.append(shot);
  }

  // -------------------------------------------------------------------------
  // the admin's camera, and the code that opens it
  // -------------------------------------------------------------------------

  /// The camera over the whole map: the code is asked for the first time it is
  /// wanted, and after that it opens at once.
  toggleAdminEntry() {
    if (this.admin.open) {
      this.closeAdminCamera();
      return;
    }
    if (this.guardOpen) this.closeGuardPanel();
    if (this.admin.unlocked) {
      this.openAdminCamera();
      return;
    }
    this.openPassPad();
  }

  openPassPad() {
    if (this.pass.open || this.admin.open || this.photo.open) return;
    if (this.state !== 'running' && this.state !== 'paused') return;
    // The run is held while the code is given, and let go again if it is not.
    this.pass.pausedByPad = this.state === 'running';
    if (this.state === 'running') this.pause();
    this.pass.open = true;
    this.pass.entry = '';
    this.ui.passPad.classList.add('sr-pass-open');
    this.renderPassPad();
    click();
  }

  closePassPad() {
    if (!this.pass.open) return;
    this.pass.open = false;
    this.pass.entry = '';
    this.ui.passPad.classList.remove('sr-pass-open');
    this.renderPassPad();
    click();
    if (this.pass.pausedByPad) {
      this.pass.pausedByPad = false;
      this.resume();
    }
  }

  renderPassPad() {
    const given = this.pass.entry.length;
    this.ui.passDots.forEach((dot, index) => {
      dot.classList.toggle('sr-pass-dot-full', index < given);
    });
    this.ui.passHint.textContent =
      given === 0
        ? 'Five digits \u00b7 Enter tries the code, Escape leaves the pad'
        : `${given} of 5 given \u00b7 Enter to try the code`;
  }

  typeAdminCode(value) {
    if (!this.pass.open) return;
    if (this.pass.entry.length >= 5) return;
    this.pass.entry += String(value);
    click();
    this.renderPassPad();
    if (this.pass.entry.length === 5) this.submitAdminCode();
  }

  backspaceAdminCode() {
    if (!this.pass.open) return;
    this.pass.entry = this.pass.entry.slice(0, -1);
    this.renderPassPad();
  }

  submitAdminCode() {
    if (!this.pass.open) return;
    if (this.pass.entry.length < 5) {
      this.ui.passHint.textContent = 'The code is five digits.';
      return;
    }
    if (!unlockAdmin(this.pass.entry)) {
      this.pass.entry = '';
      this.renderPassPad();
      this.ui.passHint.textContent = 'That is not the code.';
      failTone();
      haptic('spad');
      return;
    }
    this.pass.open = false;
    this.pass.entry = '';
    this.pass.pausedByPad = false;
    this.ui.passPad.classList.remove('sr-pass-open');
    this.admin.unlocked = true;
    successTone();
    this.openAdminCamera();
  }

  /// Opens the free camera high over the train, with the fog lifted so the far
  /// end of the map is in the picture.
  openAdminCamera() {
    if (this.admin.open || this.photo.open) return;
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.state === 'running') this.pause();
    if (this.panelOpen) this.closeEventPanel(false);
    if (this.driverOpen) this.closeDriverCard();
    if (this.guardOpen) this.closeGuardPanel();

    const camera = this.game.camera;
    const target = routePoint(this.distance);
    this.admin.open = true;
    // It opens high behind the train and looks down on it, so the whole of its
    // working is in the picture from the first frame.
    this.admin.position.set(target.x, target.y + 150, target.z + 95);
    const dx = target.x - this.admin.position.x;
    const dy = target.y + 2 - this.admin.position.y;
    const dz = target.z - this.admin.position.z;
    this.admin.yaw = Math.atan2(-dx, -dz);
    this.admin.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.5, 1.5);
    this.admin.fov = 62;
    this.admin.savedFov = camera.fov;
    this.admin.savedNear = camera.near;
    this.admin.savedFar = camera.far;
    this.admin.savedFog = this.root.fog;
    this.adminDrag = null;
    this.adminClock = 0;
    this.keys.clear();
    for (const key of Object.keys(this.adminHold)) this.adminHold[key] = 0;

    this.root.fog = null;
    camera.near = 0.5;
    camera.far = 12000;
    camera.fov = this.admin.fov;
    camera.updateProjectionMatrix();

    this.ui.pauseCard.style.display = 'none';
    this.ui.root.classList.add('sr-admin-view');
    this.ui.adminHud.classList.add('sr-photo-open');
    this.renderAdminHud();
    click();
    haptic('switchClick');
    this.flash(
      'Admin \u2014 W A S D and Q E fly, Shift is fast, 1 above the train, 2 the whole line, T back to the desk',
      'info'
    );
  }

  closeAdminCamera() {
    if (!this.admin.open) return;
    this.admin.open = false;
    this.adminDrag = null;
    this.keys.clear();
    for (const key of Object.keys(this.adminHold)) this.adminHold[key] = 0;

    const camera = this.game.camera;
    this.root.fog = this.admin.savedFog;
    camera.fov = this.admin.savedFov;
    camera.near = this.admin.savedNear;
    camera.far = this.admin.savedFar;
    camera.updateProjectionMatrix();

    this.ui.root.classList.remove('sr-admin-view');
    this.ui.adminHud.classList.remove('sr-photo-open');
    if (this.state === 'paused') this.ui.pauseCard.style.display = 'flex';
    click();
    haptic('switchClick');
  }

  /// Locks the camera again, so the code has to be given afresh.
  lockAdminCamera() {
    lockAdmin();
    this.admin.unlocked = false;
    this.closeAdminCamera();
    this.flash('Admin locked \u2014 the code is needed again', 'info');
  }

  /// Straight down on the train, so its own working is the whole picture.
  adminOverheadView() {
    if (!this.admin.open) return;
    const at = routePoint(this.distance);
    this.admin.position.set(at.x, at.y + 240, at.z + 0.5);
    this.admin.pitch = -1.42;
    this.admin.yaw = 0;
    this.admin.fov = 62;
    this.renderAdminHud();
    click();
  }

  /// The whole map at once: the line from above with both its ends in frame.
  adminWholeLineView() {
    if (!this.admin.open) return;
    const at = routePoint(ROUTE_LENGTH / 2);
    this.admin.position.set(at.x, at.y + 1900, at.z);
    this.admin.pitch = -1.5;
    this.admin.yaw = 0;
    this.admin.fov = 62;
    this.renderAdminHud();
    click();
  }

  setAdminZoom(delta) {
    this.admin.fov = clamp(this.admin.fov + delta, 20, 100);
    this.renderAdminHud();
  }

  placeAdminCamera() {
    const camera = this.game.camera;
    camera.position.copy(this.admin.position);
    camera.rotation.set(this.admin.pitch, this.admin.yaw, 0);
    if (camera.fov !== this.admin.fov) {
      camera.fov = this.admin.fov;
      camera.updateProjectionMatrix();
    }
  }

  /// Flies the camera over the map: W A S D along and across it, Q E down and
  /// up, Shift for the whole line at a rush, and the arrows to turn it.
  flyAdminCamera(dt) {
    const keys = this.keys;
    const hold = this.adminHold;
    const grip = (code, key) => (keys.has(code) || hold[key] ? 1 : 0);

    const forward = grip('KeyW', 'forward') - grip('KeyS', 'back');
    const sideways = grip('KeyD', 'right') - grip('KeyA', 'left');
    const rise = grip('KeyE', 'up') - grip('KeyQ', 'down');
    const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    const tilt = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);

    this.admin.yaw += turn * dt * 1.1;
    this.admin.pitch = clamp(this.admin.pitch + tilt * dt * 0.8, -1.5, 1.5);

    if (!forward && !sideways && !rise) return;

    const cos = Math.cos(this.admin.pitch);
    const lookX = -Math.sin(this.admin.yaw) * cos;
    const lookY = Math.sin(this.admin.pitch);
    const lookZ = -Math.cos(this.admin.yaw) * cos;
    const rightX = Math.cos(this.admin.yaw);
    const rightZ = -Math.sin(this.admin.yaw);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5 : 1;
    const step = ADMIN_SPEED * boost * dt;

    this.admin.position.x += (lookX * forward + rightX * sideways) * step;
    this.admin.position.z += (lookZ * forward + rightZ * sideways) * step;
    this.admin.position.y = clamp(
      this.admin.position.y + (lookY * forward + rise) * step,
      3,
      2600
    );
  }

  renderAdminHud() {
    this.ui.adminInfo.textContent =
      `${Math.round(this.admin.position.y)} m up \u00b7 FOV ` +
      `${Math.round(this.admin.fov)}\u00b0 \u00b7 train at ${Math.round(this.distance)} m`;
  }

  // -------------------------------------------------------------------------
  // the guard's compartment
  // -------------------------------------------------------------------------

  /// The small panel in the guard's compartment: the announcements he gives
  /// while the train is worked From the desk. It is a popup over the cab, so the
  /// line stays in sight and the run is never held up by it.
  openGuardPanel() {
    if (this.guardOpen) {
      this.closeGuardPanel();
      return;
    }
    if (this.photo.open || this.admin.open) return;
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.driverOpen) this.closeDriverCard();
    this.guardOpen = true;
    this.renderGuardPanel();
    this.ui.guardCard.classList.add('sr-guard-open');
    click();
    haptic('switchClick');
  }

  closeGuardPanel() {
    if (!this.guardOpen) return;
    this.guardOpen = false;
    this.ui.guardCard.classList.remove('sr-guard-open');
    click();
  }

  /// The language the conductor speaks in: his announcements are given in the
  /// one chosen here, rather than in Dutch with the English under them.
  setGuardLanguage(id) {
    const language = id === 'eng' ? 'eng' : 'nl';
    if (language === this.guardLanguage) return;
    this.guardLanguage = language;
    this.renderGuardPanel();
    this.flash(
      language === 'eng'
        ? 'The conductor speaks English'
        : 'De conducteur spreekt Nederlands',
      'info'
    );
    click();
    haptic('switchClick');
  }

  /// The guard says the announcement he has chosen, naming the station the
  /// train is actually coming to, in the language he has been given.
  sayGuardCall(index) {
    const call = GUARD_CALLS[index];
    if (!call) return;
    const station = (this.ui.nextName && this.ui.nextName.textContent) || 'het volgende station';
    const words = callWords(call, { station });
    const english = this.guardLanguage === 'eng';
    // The card carries the words as they are said, so what is read is what is
    // heard: the one language, not both.
    announce(english ? null : words.nl, english ? words.en : null);
    this.ui.announce.style.display = 'block';
    this.ui.announceNl.textContent = english ? words.en : words.nl;
    this.ui.announceNl.classList.toggle('sr-announce-single', english);
    this.ui.announceEn.textContent = english ? '' : words.en;
    this.ui.announceEn.style.display = english ? 'none' : 'block';
    this.guardSaid = call.title;
    this.renderGuardPanel();
    click();
    haptic('switchClick');
  }

  renderGuardPanel() {
    if (this.ui.guardLanguageRows) {
      for (const entry of this.ui.guardLanguageRows) {
        const chosen = entry.id === this.guardLanguage;
        entry.row.classList.toggle('sr-guard-language-on', chosen);
        entry.row.setAttribute('aria-pressed', chosen ? 'true' : 'false');
      }
    }
    this.ui.guardLead.textContent = this.guardSaid ? `\u00b7 ${this.guardSaid}` : '';
    this.ui.guardButtons.forEach((button, index) => {
      button.classList.toggle(
        'sr-job-chosen',
        Boolean(this.guardSaid) && GUARD_CALLS[index].title === this.guardSaid
      );
    });
  }

  // -------------------------------------------------------------------------
  // the day's panel
  // -------------------------------------------------------------------------

  /// The crowd the day turns out: the hour and the weekend, the day's own
  /// event, and the density set on the panel.
  crowdFactor() {
    const booked = DEPARTURES[this.departureIndex] || {};
    const hour =
      this.timeOfDay.id === 'morning' ? 1.35 : this.timeOfDay.id === 'night' ? 0.45 : 0.95;
    const weekend = booked.weekend ? 1.25 : 1;
    const event = this.event ? this.event.crowd : 1;
    return hour * weekend * event * this.panel.crowds;
  }

  /// The rows of the day's panel, in the order they are listed and walked
  /// with the arrows: each one is a label, a value and the way it is stepped.
  panelRows() {
    const rows = [];

    // The event in force: an ordinary day, or one of the days of the line.
    const order = [null, ...EVENTS.map((entry) => entry.id)];
    const current = EVENTS.find((entry) => entry.id === this.panel.event) || null;
    rows.push({
      id: 'event',
      label: 'The event',
      value: current ? current.name : 'Ordinary day',
      step: (delta) => {
        const at = Math.max(0, order.indexOf(this.panel.event));
        const next = order[(at + delta + order.length) % order.length];
        this.setDayEvent(next);
      }
    });

    // The historical workings of the day, each of them on or off.
    for (const working of bookedWorkings()) {
      if (!working.number) continue;
      const running = this.panel.workings.has(working.number);
      rows.push({
        id: `work-${working.number}`,
        label: `Trein ${working.number} \u00b7 ${working.from} \u2013 ${working.to}`,
        value: running ? 'Running' : 'Cancelled',
        step: () => this.toggleDayWorking(working.number)
      });
    }

    // The crowd the day turns out.
    const densities = [0.5, 0.75, 1, 1.25, 1.5, 2];
    rows.push({
      id: 'crowd',
      label: 'The crowd',
      value: `${Math.round(this.panel.crowds * 100)}%`,
      step: (delta) => {
        const at = densities.indexOf(this.panel.crowds);
        const index = clamp((at < 0 ? 2 : at) + delta, 0, densities.length - 1);
        this.panel.crowds = densities[index];
        this.applyDay();
      }
    });

    // How long the day lasts.
    rows.push({
      id: 'hours',
      label: 'The day lasts',
      value: `${this.panel.hours} h`,
      step: (delta) => {
        this.panel.hours = clamp(this.panel.hours + delta, 1, 8);
        this.applyDay();
      }
    });

    // Whether the stations say what is happening.
    rows.push({
      id: 'announce',
      label: 'The stations speak',
      value: this.panel.announce ? 'On' : 'Off',
      step: () => {
        this.panel.announce = !this.panel.announce;
        this.applyDay();
      }
    });

    return rows;
  }

  /// Starts or ends the day's event: the line is dressed for it at once.
  setDayEvent(id) {
    this.panel.event = id || null;
    setEventDay(this.panel.event);
    this.panel.workings = new Set(
      bookedWorkings()
        .map((working) => working.number)
        .filter(Boolean)
    );
    this.applyDay();
  }

  /// Leaves one of the day's workings out, or puts it back on the line.
  toggleDayWorking(number) {
    if (!number) return;
    if (this.panel.workings.has(number)) this.panel.workings.delete(number);
    else this.panel.workings.add(number);
    this.applyDay();
  }

  /// Puts the day as the panel has it onto the line in front of the driver.
  applyDay() {
    const id = this.panel.event;
    const changed = (this.event ? this.event.id : null) !== id;
    this.event = eventById(id);
    setEventDay(id);
    setEventWorkings([...this.panel.workings]);

    // The platforms are hung with the day now in force — which only has to be
    // done again when the day itself is another one.
    if (changed) redressStations();
    // The crowd turns out for the day at the density set here.
    this.applyCrowd();

    this.announceOn = this.panel.announce;
    this.eventEnd = this.event ? this.serviceStart + this.panel.hours * 3600 : 0;
    this.ui.driverButton.style.display = this.event ? '' : 'none';
    if (this.driverOpen) this.renderDriverCard();
    this.renderDayPanel();
  }

  /// Turns the platform crowd out again at the density the day has: the old
  /// crowd goes and a new one is built on the platforms.
  applyCrowd() {
    if (this.working === 'freight') return;
    setCrowdScale(this.crowdFactor());
    if (!this.crowd || this.stopPhase === 'stopped') return;

    this.root.remove(this.crowd.group);
    // The crowd's own geometry goes with it; the faces and the materials are
    // shared with the crowd that takes its place.
    this.crowd.group.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
    });
    this.crowd = buildPassengers(STATIONS, {
      historical: Boolean(this.unit && this.unit.historical)
    });
    this.root.add(this.crowd.group);
  }

  /// The day's panel, opened from the pause card: the line stays behind it,
  /// so the platforms being dressed are seen while the day is set up.
  openEventPanel() {
    if (this.state !== 'paused' || this.panelOpen) return;
    this.panelOpen = true;
    this.panelRow = 0;
    this.ui.pauseCard.style.display = 'none';
    this.ui.dayPanel.classList.add('sr-panel-open');
    this.renderDayPanel();
    click();
  }

  closeEventPanel(resumeRun = false) {
    if (!this.panelOpen) return;
    this.panelOpen = false;
    this.ui.dayPanel.classList.remove('sr-panel-open');
    if (resumeRun) {
      this.resume();
    } else {
      this.ui.pauseCard.style.display = 'flex';
    }
    click();
  }

  /// Paints the day's panel: the day in force, and a row for each thing the
  /// day is set up by.
  renderDayPanel() {
    const ui = this.ui;
    const rows = this.panelRows();
    this.panelRow = clamp(this.panelRow, 0, Math.max(0, rows.length - 1));

    ui.dayPanelState.textContent = this.event ? this.event.name : 'Ordinary day';
    const count = this.panel.workings.size;
    ui.dayPanelNote.textContent = this.event
      ? `${bookedTime(this.serviceStart)} \u00b7 ${this.panel.hours} h \u00b7 ${count} working${count === 1 ? '' : 's'} of the day`
      : 'No event is running: the line is worked as it always is.';

    ui.dayPanelRows.replaceChildren();
    rows.forEach((row, index) => {
      const line = document.createElement('div');
      line.className =
        index === this.panelRow ? 'sr-panel-row sr-panel-picked' : 'sr-panel-row';

      const label = document.createElement('span');
      label.className = 'sr-panel-label';
      label.textContent = row.label;

      const down = document.createElement('button');
      down.className = 'sr-panel-step sr-panel-down';
      down.type = 'button';
      down.setAttribute('aria-label', `Less ${row.label}`);
      down.addEventListener('click', () => this.stepPanelAt(index, -1));

      const value = document.createElement('span');
      value.className = 'sr-panel-value';
      value.textContent = row.value;

      const up = document.createElement('button');
      up.className = 'sr-panel-step sr-panel-up';
      up.type = 'button';
      up.setAttribute('aria-label', `More ${row.label}`);
      up.addEventListener('click', () => this.stepPanelAt(index, 1));

      line.append(label, down, value, up);
      ui.dayPanelRows.append(line);
    });
  }

  /// Steps the row of the panel that has been walked to, and points the
  /// highlight at it.
  stepPanelAt(index, delta) {
    this.panelRow = index;
    const row = this.panelRows()[index];
    if (row) row.step(delta);
    else this.renderDayPanel();
  }

  /// Walks the highlight up and down the panel.
  movePanelRow(delta) {
    const rows = this.panelRows();
    if (!rows.length) return;
    this.panelRow = (this.panelRow + delta + rows.length) % rows.length;
    this.renderDayPanel();
    click();
  }

  /// Ends the day when the hours booked for it have run out: the line goes
  /// on as it always does, and the stations stop saying it.
  endTheDay() {
    if (!this.event) return;
    this.panel.event = null;
    this.event = null;
    setEventDay(null);
    setEventWorkings([]);
    this.panel.workings = new Set();
    redressStations();
    this.applyCrowd();
    this.eventEnd = 0;
    this.ui.driverButton.style.display = 'none';
    this.flash('The day\u2019s event is over', 'info');
  }

  // -------------------------------------------------------------------------
  // the festival badges
  // -------------------------------------------------------------------------

  /// Notes something towards the day's badges, and keeps any badge it has
  /// just completed for the results card to name.
  awardBadges(change) {
    const before = badgeRows(lineStations())
      .filter((row) => row.earned)
      .map((row) => row.id);
    change();

    for (const row of badgeRows(lineStations())) {
      if (!row.earned || before.includes(row.id)) continue;
      this.badgesEarned.push(row.name);
      this.flash(`Badge earned \u2014 ${row.name}`, 'good');
      chime();
      haptic('stationStop');
    }
  }

  // -------------------------------------------------------------------------
  // the day's card
  // -------------------------------------------------------------------------

  /// The day's card, opened from the next-stop card: the workings the event
  /// day puts on the line, the photograph taken of one of them, and the
  /// saloon of the old stock to walk through. It is read with the train at a
  /// stand, and closes back onto the desk.
  openDriverCard() {
    if (this.state !== 'running' || this.driverOpen) return;

    if (!this.event) {
      this.flash('The day\u2019s card is kept for the event days', 'warn');
      return;
    }
    if (Math.abs(this.speed) > 0.6) {
      this.flash('Draw up to a stand to read the card', 'warn');
      return;
    }

    this.driverOpen = true;
    this.keys.clear();
    this.lookTarget = 0;
    this.renderDriverCard();
    this.ui.driverCard.style.display = 'flex';
    click();
  }

  closeDriverCard() {
    if (!this.driverOpen) return;
    this.driverOpen = false;
    this.ui.driverCard.style.display = 'none';
    click();
  }

  /// Paints the card: the day, the workings it puts on the line, and the
  /// photograph that has been taken of one of them, if one has.
  renderDriverCard() {
    const ui = this.ui;
    const workings = dayWorkings();

    ui.driverTitle.textContent = this.event ? this.event.name : 'Ordinary day';
    ui.driverLead.textContent = workings.length
      ? `The workings the day puts on the line: ${workings.length} of them.`
      : 'No historical working is booked today.';

    ui.driverSchedule.replaceChildren();
    for (const working of workings) {
      const row = document.createElement('div');
      row.className = 'sr-schedule-row';

      const time = document.createElement('span');
      time.className = 'sr-schedule-time';
      time.textContent = bookedTime(working.start);

      const number = document.createElement('span');
      number.className = 'sr-schedule-number';
      number.textContent = working.number ? `Trein ${working.number}` : 'Extra';

      const route = document.createElement('span');
      route.className = 'sr-schedule-route';
      route.textContent = `${working.from} \u2013 ${working.to}`;

      const unit = document.createElement('span');
      unit.className = 'sr-schedule-unit';
      unit.textContent = working.unit;

      row.append(time, number, route, unit);
      ui.driverSchedule.append(row);
    }

    ui.driverPhotoNote.style.display = this.photograph ? 'none' : '';
    ui.driverPhotoCaption.textContent = this.photograph
      ? this.photograph.caption
      : '';
    ui.driverPhotoCaption.classList.toggle(
      'sr-shown',
      Boolean(this.photograph)
    );
    ui.driverPhotoButton.textContent = this.photograph
      ? 'Take another photograph'
      : 'Take the photograph';
  }

  /// Whether there is a vintage working standing at a platform to be
  /// photographed: it takes an event day, the old stock and a stand.
  photographReady() {
    return Boolean(
      this.event &&
        this.unit &&
        this.unit.historical &&
        this.platformBeside() &&
        Math.abs(this.speed) < 1.2
    );
  }

  /// The photograph on the card: the vintage working standing at the
  /// platform, taken from the platform with the picture the game is drawing.
  takePhotograph() {
    if (!this.photographReady()) {
      if (!this.event) this.flash('Only the event days are photographed', 'warn');
      else if (!this.unit || !this.unit.historical) {
        this.flash('Only a vintage working is photographed at the platform', 'warn');
      } else {
        this.flash('Draw up to a platform and stand to photograph it', 'warn');
      }
      return;
    }

    const beside = this.platformBeside();
    const camera = this.game.camera;
    const renderer = this.game.renderer;

    // The shot is taken from the platform a little ahead of the train,
    // looking back along it: the whole unit standing at the platform.
    const stand = routePoint(this.distance + 18, -8.5, 3.2);
    const along = routePoint(
      this.distance - Math.min(16, this.formationLength() / 2),
      0,
      2.2
    );
    this.train.group.visible = true;
    this.cab.group.visible = false;
    camera.position.set(stand.x, stand.y, stand.z);
    camera.lookAt(along.x, along.y, along.z);
    renderer.render(this.root, camera);

    // The print on the card is the middle of the picture, cropped to the
    // frame it hangs in rather than stretched to fill it.
    const source = renderer.domElement;
    const shot = document.createElement('canvas');
    shot.width = 384;
    shot.height = 248;
    const ctx = shot.getContext('2d');
    if (ctx) {
      const scale = Math.max(shot.width / source.width, shot.height / source.height);
      const width = shot.width / scale;
      const height = shot.height / scale;
      ctx.drawImage(
        source,
        (source.width - width) / 2,
        (source.height - height) / 2,
        width,
        height,
        0,
        0,
        shot.width,
        shot.height
      );
    }

    const where = beside ? beside.station.name : 'the platform';
    const caption =
      `${this.unit.name.split(' \u00b7 ')[0]} at ${where} \u00b7 ` +
      bookedTime(this.serviceStart + this.clock);
    this.photograph = { caption };
    this.ui.driverPhoto.replaceChildren(shot);
    this.renderDriverCard();
    click();
    haptic('switchClick');
    this.flash(`Photographed \u2014 ${caption}`, 'good');

    // A photograph at each station is what the badge is for.
    this.awardBadges(() => notePhotograph(where));
  }

  /// The saloon of the old stock, walked through from the card: the camera
  /// goes inside the coach and the run is looked at from the aisle.
  walkSaloon() {
    if (this.state !== 'running') return;
    if (!this.unit || !this.unit.historical) {
      this.flash('Only the old stock has a saloon to walk through', 'warn');
      return;
    }

    this.closeDriverCard();
    this.saloonRange = saloonSpan(this.unit);
    this.saloonStep = this.saloonRange.from;
    this.chase.yaw = 0;
    this.chase.pitch = 0.06;
    this.view = 'saloon';
    this.keys.clear();
    this.lookTarget = 0;
    this.ui.viewButton.classList.add('sr-view-outside');
    this.ui.viewButton.setAttribute('aria-label', 'Back to the cab');
    this.ui.viewButton.title = 'Back to the cab';
    if (this.ui.viewLabel) this.ui.viewLabel.textContent = 'Back in the cab';
    this.ui.root.classList.add('sr-outside');
    this.hideTooltip();
    click();
    haptic('switchClick');
    this.flash(
      'Walk the saloon \u2014 W and S along the aisle, drag to look, T back to the cab',
      'info'
    );
  }

  /// The guard's whistle, which goes before the doors are shut: it is the
  /// guard looking along the platform, and the doors wait for it.
  guardWhistle() {
    unlockAudio();
    if (this.state !== 'running') return;

    // A free drive has no platform, so the whistle goes whenever the driver
    // wants it.
    if (this.mode === 'drive') {
      this.whistle = true;
      guardWhistleSound();
      haptic('doorChime');
      this.flash('Guard’s whistle', 'info');
      return;
    }

    if (this.stopPhase !== 'stopped' && this.stopPhase !== 'dispatch') {
      click();
      this.flash('There is no platform to dispatch from', 'warn');
      return;
    }
    if (this.stopPhase === 'dispatch') {
      click();
      this.flash('The right-away has been given', 'info');
      return;
    }
    if (!this.connectionCleared()) {
      click();
      this.flash('The guard is still holding for the connection', 'warn');
      return;
    }
    // A busy platform is walked before the right-away, even if the whistle is
    // asked for before he has stepped down.
    const atStation = STATIONS[this.stationIndex];
    if (
      !this.guardWalk &&
      this.mode === 'service' &&
      atStation &&
      (atStation.waiting || 0) >= GUARD_WALK_CROWD
    ) {
      this.startGuardWalk(atStation);
      this.flash('The guard steps down to walk the train', 'info');
      return;
    }
    if (!this.guardAboard()) {
      click();
      this.flash('The guard is still out on the platform', 'warn');
      return;
    }

    this.whistle = true;
    guardWhistleSound();
    haptic('doorChime');
    this.flash('Guard’s whistle — close the doors', 'info');
  }

  /// Takes the run in another way: a service, a lesson at the desk, or a free
  /// drive with the line to itself.
  startMode(mode) {
    unlockAudio();
    if (this.state === 'running') return;
    // A cargo working is booked to the freight set, whatever unit was picked
    // for a passenger service above it.
    const unit = this.bookedUnit();
    this.game.start(
      DriveScene,
      this.chosen,
      unit,
      true,
      mode,
      this.multiple,
      this.line
    );
  }

  /// Whether the picture is the unit seen from outside: the chase camera
  /// with the train in it, during a run or the walk-round before one.
  outsideView() {
    return (
      (this.view === 'outside' || this.view === 'saloon') &&
      (this.state === 'running' || (this.state === 'title' && this.walkOpen))
    );
  }

  /// Back to the driving seat, from the outside view of the opening screen or
  /// from the walk-round: the service is driven from the cab.
  toCab() {
    this.view = 'cab';
    this.keys.clear();
    this.ui.viewButton.classList.remove('sr-view-outside');
    this.ui.viewButton.setAttribute('aria-label', 'Outside view');
    this.ui.viewButton.title = 'Outside view';
    if (this.ui.viewLabel) this.ui.viewLabel.textContent = 'Outside view';
    this.ui.drive.classList.remove('sr-shown');
    this.ui.root.classList.remove('sr-outside', 'sr-walk-mode');
    for (const model of this.trains) model.group.visible = false;
  }

  // -------------------------------------------------------------------------
  // working in multiple
  // -------------------------------------------------------------------------

  /// How long the whole train is: two units of the class work in multiple, so
  /// the formation is twice as long as one.
  formationLength() {
    return UNITS[this.chosenUnit].length * (this.multiple ? 2 : 1);
  }

  /// A formation of two is twice as heavy, so the power takes longer to tell
  /// and the brake far longer to bite than a single unit's.
  powerScale() {
    return this.multiple ? 0.52 : 1;
  }

  brakeScale() {
    return this.multiple ? 0.46 : 1;
  }

  /// The marks either side of a stop, which the longer train has to be put
  /// down within more exactly than a single unit.
  stopTolerance() {
    return this.multiple ? STOP_TOLERANCE * 0.55 : STOP_TOLERANCE;
  }

  /// Where the train stands for the picture: on the opening screen a formation
  /// is put a formation's length down the line, so both units are in view.
  previewDistance() {
    if (this.state === 'title' && this.multiple) return this.formationLength();
    return this.distance;
  }

  /// The second unit of the same class behind the leading one, built when it
  /// is first coupled and kept for the run.
  trailerFor() {
    const index = this.chosenUnit;
    if (!this.trailerModels[index]) {
      this.trailerModels[index] = buildTrain(UNITS[index]);
      this.root.add(this.trailerModels[index].group);
      this.trailerModels[index].group.visible = false;
    }
    return this.trailerModels[index];
  }

  /// Couples a second unit of the same class onto the train, or uncouples it:
  /// the formation is twice as long and twice as heavy.
  toggleMultiple() {
    if (this.state !== 'title') return;
    this.multiple = !this.multiple;
    const ui = this.ui;
    ui.multipleButton.setAttribute(
      'aria-pressed',
      this.multiple ? 'true' : 'false'
    );
    ui.multipleButton.textContent = this.multiple
      ? 'Uncouple the second unit'
      : 'Couple a second unit';
    ui.multipleNote.textContent = this.multiple
      ? `2 × ${UNITS[this.chosenUnit].name} in multiple`
      : '';
    ui.multipleNote.classList.toggle('sr-shown', this.multiple);

    // The formation is longer, so the chase camera has to stand further off.
    if (this.multiple) this.trailerFor();
    this.setChaseDistance(this.chase.distance);
    click();
    haptic('switchClick');
  }

  /// The walk-round: the unit looked over from the outside before it is
  /// taken on, with the four things to check on the card.
  openWalkRound() {
    if (this.state !== 'title' || this.walkOpen) return;
    unlockAudio();
    this.walkOpen = true;
    this.walkChecks.clear();
    this.walkDone = false;
    this.ui.walkName.textContent = UNITS[this.chosenUnit].name;
    this.renderWalkRound();
    this.ui.titleCard.style.display = 'none';
    this.ui.walkCard.style.display = 'flex';
    this.ui.root.classList.add('sr-walk-mode');

    // The unit is looked over from the outside, which is dragged round it as
    // any walk-round is.
    this.view = 'outside';
    this.chase.yaw = -0.42;
    this.chase.pitch = 0.18;
    this.setChaseDistance(Math.max(30, this.unit.length + 12));
    click();
    haptic('switchClick');
  }

  /// Paints the checklist: each line ticks as it is checked, and the button
  /// under them stays dark until all four have been.
  renderWalkRound() {
    const ui = this.ui;
    for (const entry of ui.walkRows) {
      const done = this.walkChecks.has(entry.id);
      entry.row.classList.toggle('sr-walk-done', done);
      entry.row.setAttribute('aria-pressed', done ? 'true' : 'false');
    }
    this.walkDone = this.walkChecks.size === ui.walkRows.length;
    ui.walkTakeButton.disabled = !this.walkDone;
  }

  toggleWalkCheck(id) {
    if (!this.walkOpen) return;
    if (this.walkChecks.has(id)) this.walkChecks.delete(id);
    else this.walkChecks.add(id);
    this.renderWalkRound();
    click();
    haptic('switchClick');
  }

  /// The next line of the checklist, so the walk-round can be worked down by
  /// key alone.
  checkNextWalkItem() {
    const next = this.ui.walkRows.find((entry) => !this.walkChecks.has(entry.id));
    if (next) this.toggleWalkCheck(next.id);
  }

  /// Takes the service on, once the unit has been checked over.
  takeCharge() {
    if (!this.walkOpen || !this.walkDone) return;
    unlockAudio();
    this.walkOpen = false;
    this.ui.walkCard.style.display = 'none';
    this.ui.root.classList.remove('sr-walk-mode');
    this.startMode('service');
  }

  /// The tutorial, taken on from the departures card: the whole first service
  /// driven with one thing at a time to do on it. Started while the train is
  /// already out it begins where the train is, so the clock and the timetable
  /// are not disturbed for it, and it can be taken again from the card.
  startTutorial() {
    unlockAudio();
    this.tutorialPlan = this.tutorialSteps();
    this.tutorialStep = 0;
    this.tutorialDoorsClosed = false;
    this.tutorialSignalCleared = false;
    this.mode = 'tutorial';
    this.ui.tutorial.classList.add('sr-shown');
    this.renderTutorial();
    click();
    // A run already being driven keeps its clock, its timetable and its place
    // on the line: the lesson is worked over what is in front of the train.
    if (this.state === 'running') return;
    this.game.start(
      DriveScene,
      this.chosen,
      this.bookedUnit(),
      true,
      'tutorial',
      this.multiple,
      this.line
    );
  }

  /// The steps of the tutorial, in the order a first service is worked: what
  /// to do, the key or the touch control that does it, and what makes it done.
  /// The hold for a connection is only put in on a run the day books one on,
  /// so the lesson follows the service being driven rather than a fixed list.
  tutorialSteps() {
    return [
      {
        id: 'power',
        text: 'Open the power with the controller',
        key: 'W',
        done: (run) => run.controller > 0.35
      },
      {
        id: 'brake',
        text: 'Bring it back to a stand on the brake',
        key: 'S',
        done: (run) => run.controller < -0.2 && Math.abs(run.speed) < 0.2
      },
      {
        id: 'signal',
        text: 'Ease off for the red signal to clear it',
        key: 'S',
        done: (run) => run.tutorialSignalCleared
      },
      {
        id: 'doors',
        text: 'Open the doors at the platform',
        key: 'E',
        done: (run) => run.doorsOpen
      },
      {
        id: 'boarding',
        text: 'Let the passengers aboard, then close the doors',
        key: 'E',
        done: (run) => run.tutorialDoorsClosed
      },
      {
        id: 'whistle',
        text: 'Give the guard\u2019s whistle for the right-away',
        key: 'Space \u00b7 G',
        done: (run) => run.whistle
      },
      {
        id: 'platform',
        text: 'Take the train into the next platform',
        key: 'W \u00b7 S \u00b7 E',
        done: (run) =>
          run.stationIndex >= 1 && run.stopPhase === 'stopped' && run.doorsOpen
      }
    ];
  }

  /// The hold for a connection, which is only worked when the day books one
  /// for a stop the train is at: the guard holds the doors until it is in.
  connectionStep() {
    return {
      id: 'connection',
      text: 'Hold the train for the connection',
      key: 'E \u00b7 the guard\u2019s whistle',
      done: (run) => run.connectionHeld
    };
  }

  /// The tutorial: one thing at a time, and the dots fill as each is done.
  /// The last of them hands the desk back, and the service runs on from there.
  updateTutorial() {
    if (this.mode !== 'tutorial') return;
    const plan = this.tutorialPlan || [];
    if (this.tutorialStep >= plan.length) return;

    // A connection the day books for a stop is put into the lesson when the
    // train comes to it, in among the boarding and the way into the platform.
    if (
      this.connection &&
      !plan.some((step) => step.id === 'connection')
    ) {
      const at = plan.findIndex((step) => step.id === 'platform');
      plan.splice(at < 0 ? plan.length : at, 0, this.connectionStep());
      this.renderTutorial();
    }

    const step = plan[this.tutorialStep];
    if (!step.done(this)) return;

    this.tutorialStep += 1;
    click();

    if (this.tutorialStep >= plan.length) {
      this.ui.tutorial.classList.remove('sr-shown');
      // The desk is handed back and the service carries on to the terminus.
      this.mode = 'service';
      this.flash('That is the desk — the line is yours', 'good');
    } else {
      this.renderTutorial();
    }
  }

  renderTutorial() {
    const plan = this.tutorialPlan || [];
    const step = plan[this.tutorialStep];
    if (!step) return;

    this.ui.tutorialLine.textContent = step.text;
    this.ui.tutorialKey.textContent = step.key;
    // A dot for every step of this service, filled in as each is done.
    this.ui.tutorialDots.replaceChildren();
    for (let index = 0; index < plan.length; index++) {
      const pip = document.createElement('span');
      pip.className = index < this.tutorialStep
        ? 'sr-tutorial-dot sr-done'
        : 'sr-tutorial-dot';
      this.ui.tutorialDots.append(pip);
    }
  }

  /// Where the train stands on the line, for the free drive's panel.
  whereOnTheLine() {
    let previous = null;
    let next = null;
    for (const station of STATIONS) {
      if (station.at <= this.distance) previous = station;
      else if (!next) next = station;
    }
    if (!previous) return next ? `Before ${next.name}` : 'Utrecht Centraal';
    if (!next) return `Past ${previous.name}`;
    return `Between ${previous.name} and ${next.name}`;
  }

  /// Chooses one of the three units to take charge of on the opening screen.
  /// The unit a run is worked by: a goods working is booked to the freight
  /// set, since a rake of containers is not pulled by a passenger unit.
  bookedUnit() {
    const departure = DEPARTURES[this.chosen] || {};
    if (departure.cargo) {
      const own = UNITS.findIndex((entry) => entry.id === departure.unit);
      if (own >= 0) return own;
    }
    return this.chosenUnit;
  }

  chooseUnit(index, silent = false) {
    const count = UNITS.length;
    if (!this.ui.unitRows.length) return;

    // Only the stock that can work the chosen job is pickable: the rows of
    // the other kind are hidden, and a key cannot step onto one of them.
    const wanted = ((index % count) + count) % count;
    const unit = UNITS[wanted];
    const cargo = (DEPARTURES[this.chosen] || {}).cargo;
    const fit = (entry) =>
      cargo ? !entry.seats || Boolean(entry.wagons || entry.flats) : entry.seats > 0;
    if (unit && !fit(unit)) return;

    this.chosenUnit = wanted;
    this.ui.unitRows.forEach((entry, row) => {
      const picked = row === this.chosenUnit;
      entry.row.classList.toggle('sr-train-chosen', picked);
      entry.row.setAttribute('aria-pressed', picked ? 'true' : 'false');
    });
    // What is picked is what is standing there to be seen.
    if (this.trains) this.showChosenUnit();
    if (!silent) click();
  }

  /// Shows the unit picked, so the train is seen before it is taken: on the
  /// opening screen all three are built, and the chosen one alone is drawn.
  showChosenUnit() {
    this.trains.forEach((model, index) => {
      model.group.visible = index === this.chosenUnit;
    });
    this.train = this.trains[this.chosenUnit];
    // A second unit belongs to the class picked, so a change of class drops
    // the one behind until it is coupled again.
    for (const model of this.trailerModels) {
      if (model) model.group.visible = false;
    }
    if (this.multiple && this.ui) {
      this.ui.multipleNote.textContent =
        `2 × ${UNITS[this.chosenUnit].name} in multiple`;
    }
  }

  /// The way the train is being worked, cycled on the button or N: standard
  /// as it comes, speed for the fast runs, climbing for the bank, and eco to
  /// get the best out of the current.
  cycleDriveMode() {
    const order = ['standard', 'speed', 'climb', 'eco'];
    const names = { standard: 'Standard', speed: 'Speed', climb: 'Climbing', eco: 'Eco' };
    const next = order[(order.indexOf(this.driveMode) + 1) % order.length];
    this.driveMode = next;
    this.ui.modeLabel.textContent = `Mode · ${names[next]}`;
    click();
    haptic('switchClick');
    this.flash(`Driving mode: ${names[next]}`, 'info');
  }

  /// Back to the home screen, from wherever the run has got to.
  goHome() {
    this.stopHorn();
    setRailNoise(0);
    setFreightNoise(0);
    this.game.start(this.game.home);
  }

  /// Swaps the camera between the driving cab and a chase view behind and
  /// above the train. Nothing is paused: the service clock keeps running.
  toggleView() {
    this.view = this.view === 'cab' ? 'outside' : 'cab';
    const outside = this.view === 'outside';
    click();
    haptic('switchClick');
    this.ui.viewButton.classList.toggle('sr-view-outside', outside);
    this.ui.viewButton.setAttribute(
      'aria-label',
      outside ? 'Back to the cab' : 'Outside view'
    );
    this.ui.viewButton.title = outside ? 'Back to the cab' : 'Outside view';
    this.ui.viewLabel.textContent = outside ? 'Back in the cab' : 'Outside view';
    this.ui.drive.classList.toggle('sr-shown', outside);
    // The readouts step up out of the way of the strip along the bottom.
    this.ui.root.classList.toggle('sr-outside', outside);
    // The crane's levers are out of reach from outside the cab, so the crane
    // is let go rather than left with the keys working it out of sight.
    if (outside && this.craneOpen) this.closeCrane();
    this.hideTooltip();
    this.flash(
      outside
        ? 'Outside view — drag to move the camera, T to return to the cab'
        : 'Back in the cab',
      'info'
    );
  }

  /// The horn on the desk: the high horn of the two, which is the one the
  /// button and the space bar sound. `low` is the second tone, on its own key,
  /// for the long blast.
  startHorn(which = 'high') {
    if (which === 'low') {
      if (this.hornLowOn) return;
      this.hornLowOn = true;
      hornStart(this.unit && this.unit.steam ? 'steamLow' : 'low');
      haptic('hornBlast');
      this.flash(this.unit && this.unit.steam ? 'The whistle' : 'Low horn', 'info');
      return;
    }
    if (this.hornOn) return;
    this.hornOn = true;
    hornStart(this.unit && this.unit.steam ? 'steam' : 'high');
    haptic('hornBlast');
  }

  /// Silences a horn. Called with no argument it silences both, which is what
  /// a pause, a page going away or the end of the run needs.
  stopHorn(which) {
    const steam = Boolean(this.unit && this.unit.steam);
    if (which !== 'low' && this.hornOn) {
      this.hornOn = false;
      hornStop(steam ? 'steam' : 'high');
    }
    if (which !== 'high' && this.hornLowOn) {
      this.hornLowOn = false;
      hornStop(steam ? 'steamLow' : 'low');
    }
  }

  resetAWS() {
    if (!this.awsPending) {
      click();
      this.flash('Nothing to reset', 'info');
      return;
    }
    this.awsPending = false;
    this.awsTimer = 0;
    click();
    haptic('switchClick');
    this.flash('AWS answered', 'good');
  }

  /// The emergency brake: full braking at once and harder than the service
  /// brake, held on until it is released. The controller cannot override it.
  toggleEmergency() {
    if (this.emergency) {
      this.emergency = false;
      this.controller = 0;
      click();
      haptic('switchClick');
      this.flash('Emergency brake released', 'info');
      return;
    }
    this.emergency = true;
    this.controller = -1;
    haptic('spad');
    this.flash('Emergency brake applied — the EMERG button releases it', 'bad');
  }

  toggleDoors() {
    // A freight has no one to take on and no doors to work: the crane at the
    // dock does the work, and the wagon goes when the load is off it.
    if (this.working === 'freight') {
      this.flash('The crane works the load at the dock', 'info');
      return;
    }
    if (this.doorsOpen) {
      // The doors stay open while the guard is out on the platform: he has to
      // be back aboard before they can be shut, and shutting them on him costs
      // the run's points.
      if (this.stopPhase === 'stopped' && !this.guardAboard()) {
        this.penaliseGuardOutside();
        this.flash('The guard is still on the platform — the doors stay open', 'bad');
        return;
      }
      if (this.stopPhase === 'stopped' && !this.connectionCleared()) {
        this.penaliseEarlyDeparture();
        this.flash('The connection is not in — the guard is holding the doors', 'bad');
        return;
      }
      this.doorsOpen = false;
      chime();
      haptic('doorChime');
      // The station says what is actually happening: the doors are closing.
      this.say(
        'Dames en heren, let op de sluitende deuren.',
        'Please stand clear of the closing doors.'
      );

      const stopped = this.stopPhase === 'stopped';
      // Whoever has not gone through the doorway is left standing on the
      // platform, watching the train draw away.
      if (stopped) {
        this.crowd.closeDoors(this.stationIndex);
        this.boarded = this.crowd.boarded(this.stationIndex);
      }
      const station = STATIONS[this.stationIndex];
      const aboard = this.waiting;
      const left = stopped ? Math.max(0, aboard - this.boarded) : 0;
      this.tutorialDoorsClosed = true;

      if (stopped && left > 0) {
        // The doors went shut with people still on the platform.
        this.addPenalty(
          left * LEFT_BEHIND_PENALTY,
          `Left ${left} behind at ${station.name}`,
          true
        );
      } else if (stopped && aboard > 0) {
        this.score += ALL_ABOARD_BONUS;
        this.log.push({
          label: `All ${aboard} aboard at ${station.name}`,
          points: ALL_ABOARD_BONUS
        });
        this.flash(`All ${aboard} aboard · +${ALL_ABOARD_BONUS}`, 'good');
        successTone();
        haptic('stationStop');
      } else {
        this.flash('Doors closed', 'info');
      }

      // The guard looks along the platform and gives the whistle before the
      // doors go shut; doing it the other way round is not a dispatch.
      if (stopped && !this.whistle) {
        this.addPenalty(40, 'Doors shut without the whistle', true);
      }
      if (stopped && !this.connectionCleared()) this.penaliseEarlyDeparture();

      if (stopped) {
        // The right-away is given on the doors going shut at a worked
        // platform, with the whistle made and the connection kept: the lamp
        // beside the speedometer says go as the train draws away from it.
        const clean = this.whistle && this.connectionCleared() && left === 0;
        if (clean) this.rightAwayClock = RIGHT_AWAY_SECONDS;
        this.departStation();
      }

      // Calling the next stop would bury the word on this one, so it is said
      // again after the departure.
      if (stopped && left > 0) {
        this.flash(
          `Left ${left} behind at ${station.name} · −${left * LEFT_BEHIND_PENALTY}`,
          'bad'
        );
      } else if (stopped && aboard > 0) {
        this.flash(`All ${aboard} aboard · +${ALL_ABOARD_BONUS}`, 'good');
      }
      return;
    }

    if (Math.abs(this.speed) > 0.25) {
      this.addPenalty(10, 'Doors released on the move', true);
      return;
    }
    // A free drive has no platform to work, so the doors go wherever the
    // driver happens to be.
    if (this.stopPhase !== 'stopped' && this.mode === 'drive') {
      // Nothing to hold it back to.
    } else if (this.stopPhase !== 'stopped') {
      // The train may be at a stand beside a platform the card has already
      // moved on from — a stop made late, or one gone by. A stand beside a
      // platform is still a platform, so the stop is taken there and worked
      // rather than refused.
      const beside = this.platformBeside();
      if (!beside) {
        click();
        this.flash('No platform here — draw up to one', 'warn');
        return;
      }

      this.stationIndex = beside.index;
      this.stopPhase = 'stopped';
      this.waiting = beside.station.waiting || 0;
      this.boarded = 0;
      this.boardClock = 0;
      this.alightClock = 0;
      this.alighted = 0;
      this.alighting = Math.min(8, 0.9 + this.load * 0.035);
      this.crowdReleased = this.alighting <= 0;
      this.whistle = false;
      this.whistlePending = false;
      this.dispatchLeft = 0;
      this.doorsOpen = true;
      this.dwell = 0;
      chime();
      haptic('doorChime');
      this.flash(`${beside.station.name} · doors open`, 'good');
      return;
    }

    this.doorsOpen = true;
    this.dwell = 0;
    // Nobody is let through the doors yet: the people on the train come off
    // first, and the crowd walks to the doorways after them.
    chime();
    haptic('doorChime');
    this.flash('Doors open — close them to depart', 'info');
  }

  // -------------------------------------------------------------------------
  // the run
  // -------------------------------------------------------------------------

  begin() {
    unlockAudio();
    if (this.state === 'running') return;
    if (this.screen === 'line') {
      this.takeLine();
      return;
    }

    // The departure and the unit are the run: a change of either means the
    // line is built again, and starts as soon as it is up. A goods working is
    // booked to the freight set, whatever is picked above it.
    const booked = this.bookedUnit();
    if (
      this.departureIndex !== this.chosen ||
      this.unitIndex !== booked ||
      this.mode !== this.chosenMode
    ) {
      this.game.start(
        DriveScene,
        this.chosen,
        booked,
        true,
        this.chosenMode,
        this.multiple,
        this.line
      );
      return;
    }

    this.state = 'running';
    this.keys.clear();
    this.toCab();
    // The cab is worked to the quieter score, and the night to the sparsest
    // of the three.
    setMusicMood(this.timeOfDay && this.timeOfDay.id === 'night' ? 'night' : 'drive');
    // The picker is behind us now: the screen is the run itself, so the desk
    // is not put away again on the next frame.
    this.screen = 'drive';
    this.ui.root.classList.remove('sr-picker-mode');
    this.ui.titleCard.style.display = 'none';
    this.ui.pauseCard.style.display = 'none';
    this.ui.resultCard.style.display = 'none';
    // A run always starts with the map folded away on the desk.
    this.setMapOpen(false);
    this.flash('Power on with W, or drag the controller in front of you', 'info');
  }

  /// Puts the desk away or brings it back after a pause, so a run that was
  /// left on the clean screen does not come back to an empty one.
  showDesk(shown) {
    if (!this.ui || !this.ui.root) return;
    this.ui.root.classList.toggle('sr-clean', !shown);
    this.ui.cleanButton.classList.toggle('sr-clean-on', shown ? false : true);
  }

  // -------------------------------------------------------------------------
  // the wash: the unit cleaned down at the end of the service
  // -------------------------------------------------------------------------

  /// The unit came in dirty: a picture of its side is put up in front of the
  /// camera, grimy from the line, and the pointer scrubs it clean.
  openWash() {
    if (!this.washOpen) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const context = canvas.getContext('2d');

      // The grime: a dusty film over the whole side, with the clumps of the
      // line thrown up along it.
      context.fillStyle = 'rgba(88, 80, 68, 0.62)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 240; i++) {
        const shade = 62 + Math.floor(Math.random() * 54);
        context.fillStyle = `rgba(${shade}, ${Math.round(shade * 0.86)}, ${Math.round(
          shade * 0.7
        )}, 0.8)`;
        context.beginPath();
        context.arc(
          Math.random() * canvas.width,
          20 + Math.random() * (canvas.height - 40),
          6 + Math.random() * 24,
          0,
          Math.PI * 2
        );
        context.fill();
      }

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(11.6, 3.2),
        new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false
        })
      );

      // The side of the coach that stands beside the platform: the train runs
      // back from its nose, so the picture is of that coach and not of the
      // empty line in front of it.
      const point = routePoint(this.distance - 9, -1.7);
      plane.position.set(point.x, point.y + 2.1, point.z);
      plane.rotation.y = -point.theta - Math.PI / 2;
      plane.name = 'wash';
      this.root.add(plane);

      this.wash = {
        canvas,
        context,
        texture,
        plane,
        theta: point.theta,
        clean: 0,
        spot: new THREE.Vector3(point.x, point.y + 2.1, point.z)
      };
      this.washOpen = true;
      this.ui.resultCard.style.display = 'none';
    }

    this.ui.washPanel.classList.add('sr-wash-open');
    this.ui.washNote.textContent = '0% clean — drag over the side of the train';
    click();
    haptic('tick');
  }

  /// The pointer scrubs the side of the unit: the grime is taken off where it
  /// passes, and the readout says how much of the side is clean.
  eraseWash(event) {
    if (!this.wash || !this.canvas) return;

    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.game.camera);
    const hit = this.raycaster.intersectObject(this.wash.plane, false)[0];
    if (!hit || !hit.uv) return;

    const context = this.wash.context;
    const x = hit.uv.x * this.wash.canvas.width;
    const y = (1 - hit.uv.y) * this.wash.canvas.height;

    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.beginPath();
    context.arc(x, y, 40, 0, Math.PI * 2);
    context.fill();
    context.restore();
    this.wash.texture.needsUpdate = true;
    this.measureWash();
  }

  /// How much of the side has been scrubbed clean, which is what the readout
  /// over the picture says.
  measureWash() {
    if (!this.wash) return;
    const data = this.wash.context.getImageData(
      0,
      0,
      this.wash.canvas.width,
      this.wash.canvas.height
    ).data;
    let clean = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 8) {
      total += 1;
      if (data[i] < 24) clean += 1;
    }
    const share = total > 0 ? clean / total : 0;
    this.wash.clean = share;
    const percent = Math.round(share * 100);
    this.ui.washNote.textContent =
      percent < 100
        ? `${percent}% clean — drag over the side of the train`
        : 'Clean · +120';

    if (share >= 0.85 && !this.wash.paid) {
      this.wash.paid = true;
      this.score += 120;
      this.log.push({ label: 'Washed the unit', points: 120 });
      this.ui.washNote.textContent = 'Clean · +120';
      this.flash('The unit is washed down · +120', 'good');
      successTone();
      haptic('tick');
    }
  }

  /// The wash is done: the picture comes down and the result is read again.
  closeWash() {
    if (!this.washOpen) return;
    this.washOpen = false;
    this.washDrag = false;
    if (this.wash) {
      this.wash.plane.removeFromParent();
      this.wash.texture.dispose();
      this.wash.plane.geometry.dispose();
      this.wash.plane.material.dispose();
      this.wash = null;
    }
    this.ui.washPanel.classList.remove('sr-wash-open');
    this.ui.resultCard.style.display = 'flex';
    click();
  }

  // -------------------------------------------------------------------------
  // the signal box: the line set by hand on the frame
  // -------------------------------------------------------------------------

  /// The number a working carries, as the box reads it off the frame.
  workingNumber(index) {
    const departure = DEPARTURES[index % Math.max(1, DEPARTURES.length)];
    if (departure && departure.number) return departure.number;
    return String(4050 + index * 22);
  }

  /// The whole line on the frame: every train on it read by its number, and
  /// the levers that set the points and the signals.
  openSignalBox() {
    if (this.state !== 'running' || this.boxOpen) return;
    this.boxOpen = true;
    this.ui.boxCard.style.display = 'flex';
    this.renderSignalBox();
    this.ringTelephone();
    this.flash('In the signal box — the line is set by hand from here', 'info');
    click();
  }

  closeSignalBox() {
    if (!this.boxOpen) return;
    if (this.registerOpen) this.closeRegister();
    this.boxOpen = false;
    this.ui.boxCard.style.display = 'none';
    click();
  }

  /// The box's register: a page in the box where every working that passes
  /// the junction is written down with its number, the time it went by and
  /// the road it took. It can be read back from the frame at any time.
  openRegister() {
    if (!this.boxOpen || this.registerOpen) return;
    if (this.telephone) this.answerTelephone();
    this.registerOpen = true;
    this.ui.registerCard.style.display = 'flex';
    this.renderRegister();
    click();
  }

  closeRegister() {
    if (!this.registerOpen) return;
    this.registerOpen = false;
    this.ui.registerCard.style.display = 'none';
    click();
  }

  /// The road a working took through the junction, in the box's own words.
  registerRoad(entry) {
    return entry.road === 'loop'
      ? 'the loop'
      : entry.road === 'branch'
        ? 'the other road'
        : 'the running line';
  }

  /// Writes one working into the register, once only, as it clears the box.
  writeRegister(key, number, road, clock) {
    if (this.registerWritten.has(key)) return;
    this.registerWritten.add(key);
    this.trainRegister.push({
      number: String(number),
      road,
      clock: clock === undefined ? this.serviceStart + this.clock : clock,
      mine: key === 'mine'
    });
    if (this.registerOpen) this.renderRegister();
  }

  /// One frame of the day at the box: each working is entered as it passes
  /// the junction at 400 m, including the driver's own service.
  updateRegister() {
    if (this.state !== 'running') return;
    const passed = 400;
    if (this.registerLastDistance === undefined && this.freight) {
      // The coal rake went by before the driver took charge, so its line in
      // the book is backdated from where it stands now and how fast it came.
      const rake = this.freight.loop;
      const ago = Math.max(0, rake.distance - passed) / rake.speed;
      this.writeRegister(
        'rake',
        'coal rake',
        this.goodsRoad === 'loop' ? 'loop' : 'running',
        Math.max(0, this.serviceStart - ago)
      );
    }
    const previous = this.registerLastDistance === undefined
      ? this.distance
      : this.registerLastDistance;
    this.registerLastDistance = this.distance;
    if (previous >= passed || this.distance < passed) return;

    // The driver's working, with the road the points were lying for it.
    this.writeRegister(
      'mine',
      this.departureNumber || this.workingNumber(this.departureIndex),
      this.boxRoad === 0 ? 'running' : 'loop',
      this.serviceStart + this.clock
    );

    if (!this.traffic) return;

    // The coal rake on the loop road, and the container set and the two
    // passenger workings on the far road: each is written when it passes.
    const traffic = this.traffic;
    if (this.freight && this.freight.loop.phase !== 'run') {
      this.writeRegister('rake', 'coal rake', 'loop');
    }
    if (this.freight && this.freight.passing.distance < passed) {
      this.writeRegister('containers', 'container set', 'branch');
    }
    traffic.passers.forEach((car, index) => {
      if (car.distance < passed) {
        this.writeRegister(`passer${index}`, this.workingNumber(index + 1), 'branch');
      }
    });
    if (traffic.ahead.distance < passed) {
      this.writeRegister('ahead', this.workingNumber(4), 'branch');
    }
    if (traffic.branch.distance < passed) {
      this.writeRegister('branch', this.workingNumber(5), 'branch');
    }
  }

  /// The ruled page: the time on the left, the number and the road across the
  /// middle, with the newest entry at the bottom.
  renderRegister() {
    const ui = this.ui;
    ui.registerRows.replaceChildren();

    const heading = document.createElement('div');
    heading.className = 'sr-register-row sr-register-head';
    for (const label of ['Time', 'Working', 'Road taken']) {
      const cell = document.createElement('span');
      cell.textContent = label;
      heading.append(cell);
    }
    ui.registerRows.append(heading);

    if (!this.trainRegister.length) {
      const empty = document.createElement('div');
      empty.className = 'sr-register-empty';
      empty.textContent = 'No working has passed the box yet.';
      ui.registerRows.append(empty);
    }

    for (const entry of this.trainRegister) {
      const row = document.createElement('div');
      row.className = `sr-register-row${entry.mine ? ' sr-register-mine' : ''}`;
      const time = document.createElement('span');
      time.textContent = formatClock(entry.clock);
      const number = document.createElement('span');
      number.textContent = entry.number;
      const road = document.createElement('span');
      road.textContent = this.registerRoad(entry);
      row.append(time, number, road);
      ui.registerRows.append(row);
    }

    ui.registerNote.textContent =
      `${this.trainRegister.length} working${this.trainRegister.length === 1 ? '' : 's'} entered · the page is written as each one passes the box`;
  }

  /// The frame is drawn as the box is opened and as a lever is pulled: the
  /// line from end to end, the stations on it and every train on it.
  renderSignalBox() {
    const ui = this.ui;
    const stations = STATIONS;
    const lastAt = stations[stations.length - 1].at || 1;
    const svg = ui.boxSvg;
    const ns = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();

    // The frame is drawn in units of its own height, so the width it is given
    // decides how many there are. The picture then keeps its proportions
    // whatever shape the card is, and the names on it stay the size of names
    // rather than being stretched across the panel.
    const box = svg.getBoundingClientRect();
    const wide = box.width > 0 && box.height > 0 ? (box.width / box.height) * 34 : 100;
    const frame = { width: clamp(wide, 60, 420), height: 34 };
    svg.setAttribute('viewBox', `0 0 ${frame.width} ${frame.height}`);
    // The drawing is measured from its own edges.
    const left = 3;
    const right = frame.width - 3;
    const span = right - left;

    const add = (tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
      }
      if (text !== undefined) node.textContent = text;
      svg.appendChild(node);
      return node;
    };

    // The line, drawn straight across the frame, with the stations on it.
    add('line', {
      x1: left,
      y1: 17,
      x2: right,
      y2: 17,
      stroke: '#7f97b4',
      'stroke-width': 0.5
    });
    stations.forEach((station, index) => {
      const x = left + (station.at / lastAt) * span;
      add('circle', { cx: x, cy: 17, r: 1.1, fill: '#93a9c0' });
      // The two end names are set in from the ends, so they sit inside the
      // frame rather than half over its border.
      const anchor =
        index === 0 ? 'start' : index === stations.length - 1 ? 'end' : 'middle';
      add(
        'text',
        {
          x: index === 0 ? left : index === stations.length - 1 ? right : x,
          y: 24.4,
          fill: '#8ba3bb',
          'font-size': 2.6,
          'text-anchor': anchor
        },
        station.name
      );
    });

    // Every train on the line, read by its number: the one being worked in
    // amber, the others in steel.
    const train = (fraction, number, mine, above) => {
      // The marker and its headcode are kept inside the frame, so a train at
      // either end is drawn whole rather than clipped by the border.
      const x = clamp(left + Math.max(0, Math.min(1, fraction)) * span, left + 1, right - 1);
      add('rect', {
        x: x - 1.8,
        y: above ? 12.4 : 18.4,
        width: 3.6,
        height: 2,
        rx: 0.6,
        fill: mine ? '#ffd98a' : '#8ba0b6'
      });
      add(
        'text',
        {
          x,
          y: above ? 10.6 : 30.6,
          fill: mine ? '#ffd98a' : '#93a9c0',
          'font-size': 2.4,
          'text-anchor': 'middle'
        },
        number
      );
    };

    train(this.distance / lastAt, this.departureNumber || this.workingNumber(0), true, false);
    if (this.traffic) {
      const others = [this.traffic.ahead, this.traffic.branch, ...this.traffic.passers];
      others.forEach((car, index) => {
        if (!car) return;
        train(car.distance / lastAt, this.workingNumber(index + 1), false, index % 2 === 0);
      });
    }

    // The goods working on the frame, read by the road it has been given: in
    // steel once it is off the running line, in red while it is still on it.
    // Once it has been let out and gone, nothing of it is on the frame.
    if (this.freight && this.freight.loop.phase !== 'gone') {
      const rake = this.freight.loop;
      const x = 2 + Math.max(0, Math.min(1, rake.distance / lastAt)) * 96;
      const clear =
        rake.phase === 'loop' ||
        rake.phase === 'take' ||
        rake.phase === 'release' ||
        rake.phase === 'away';
      add('rect', {
        x: x - 2.4,
        y: 18.2,
        width: 4.8,
        height: 2.6,
        rx: 0.8,
        fill: clear ? '#8ba0b6' : '#d08a7a'
      });
      add(
        'text',
        { x, y: 25, fill: clear ? '#93a9c0' : '#d08a7a', 'font-size': 3.2, 'text-anchor': 'middle' },
        'rake'
      );
    }

    // The levers: the points first, then the loop points worked for the goods
    // working, then a lever for every signal on the line.
    ui.boxLevers.replaceChildren();
    // Every lever on the frame, in the order it stands, so the digits on the
    // desk work them as the buttons do.
    const actions = [];
    const lever = (number, label, on, action) => {
      actions.push(action);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `sr-box-lever${on ? ' sr-box-lever-on' : ''}`;
      const head = document.createElement('span');
      head.className = 'sr-box-lever-number';
      head.textContent = String(number);
      const text = document.createElement('span');
      text.className = 'sr-box-lever-label';
      text.textContent = label;
      button.append(head, text);
      button.addEventListener('click', action);
      ui.boxLevers.append(button);
    };

    let number = 1;
    lever(
      number++,
      this.boxRoad === 0 ? 'Points · the road worked' : 'Points · the other road',
      this.boxRoad === 0,
      () => this.pullPointsLever()
    );
    if (this.freight) {
      const goods =
        this.goodsRoad === 'loop'
          ? 'Goods road · the loop'
          : this.goodsRoad === 'running'
            ? 'Goods road · the running line'
            : 'Goods road · not set';
      lever(number++, goods, this.goodsRoad === 'loop', () => this.pullGoodsLever());
      // The loop points come back behind the train, so the coal rake can be
      // let out of the loop and away up the line.
      const rake = this.freight.loop.phase;
      const out = rake === 'release' || rake === 'away' || rake === 'gone';
      lever(
        number++,
        out
          ? 'Loop points · back · the rake is out'
          : rake === 'loop'
            ? 'Loop points · back · let the rake out'
            : 'Loop points · back · no rake in the loop',
        out,
        () => this.releaseRake()
      );
    }
    // The level crossing, worked by hand from the frame: the barriers are
    // dropped before the train comes up to them and put back once it is through.
    if (this.landmarks.crossing && this.life) {
      const down = this.life.crossingDown;
      lever(
        number++,
        down ? 'Crossing · barriers down' : 'Crossing · barriers up',
        down,
        () => this.pullCrossingLever()
      );
    }
    this.signals.forEach((signal, index) => {
      const clear = this.boxHolds.get(index) === 'clear';
      lever(
        number++,
        `Signal ${index + 1} · ${clear ? 'off' : 'at danger'}`,
        clear,
        () => this.pullSignalLever(index)
      );
    });

    this.boxLeverActions = actions;

    ui.boxNote.textContent = this.freight
      ? 'The points are set for the road you are working · the goods road takes the freight into the loop · the loop points go back behind your train to let the rake out · the levers under them are the signals, worked by the digits'
      : 'The points are set for the road you are working · the levers under them are the signals · the crossing is worked by hand';
  }

  /// A lever on the frame, worked by the digit that stands against it: 1 is
  /// the points, and the levers after it are read in the order they stand.
  pullBoxLever(index) {
    if (!this.boxOpen) return;
    const action = this.boxLeverActions && this.boxLeverActions[index];
    if (action) action();
  }

  /// The lever for the level crossing: it drops the barriers by hand before
  /// the train comes up to them and puts them back once it has gone through.
  /// Shutting them on a car on the road, or leaving them down behind the
  /// train, costs the run.
  pullCrossingLever() {
    if (!this.life) return;
    if (this.life.crossingDown) {
      if (!this.life.raise(this.distance)) {
        this.flash(
          'The barriers will not come up · the train is on the crossing',
          'bad'
        );
        switchClunk();
        this.renderSignalBox();
        return;
      }
      this.crossingPunished = false;
      this.flash('The barriers are up · the road is running again', 'good');
    } else {
      if (this.life.lower()) {
        this.flash('The barriers are down · the road is held before the train', 'good');
      } else {
        this.flash('The barriers came down on the road · a car was on it', 'bad');
        if (!this.boxPunished.has('crossing-road')) {
          this.boxPunished.add('crossing-road');
          this.addPenalty(50, 'Dropped the barriers on the road', true);
        }
      }
    }
    switchClunk();
    haptic('switchClick');
    this.renderSignalBox();
  }

  /// The loop points come back behind the train and the signal is off for the
  /// coal rake, which draws out of the loop and away up the line: the loop is
  /// left empty. Reaching for them with the train still in the loop is
  /// refused, and costs the run.
  releaseRake() {
    const freight = this.freight;
    if (!freight) return;
    const phase = freight.loop.phase;
    if (phase === 'release' || phase === 'away' || phase === 'gone') {
      this.flash('The rake is already out of the loop', 'info');
      click();
      return;
    }
    if (phase !== 'loop') {
      this.flash('There is no rake standing in the loop to let out', 'bad');
      switchClunk();
      this.renderSignalBox();
      return;
    }

    // The service has to be clear of the loop before the points come back
    // under it: the tail of the train is what the box watches.
    const tail = this.distance + 2.8 - this.formationLength();
    if (tail < LOOP.to + 40) {
      this.flash(
        'The points will not come back · your train is still at the loop',
        'bad'
      );
      switchClunk();
      haptic('impact');
      if (!this.boxPunished.has('rake')) {
        this.boxPunished.add('rake');
        this.addPenalty(40, 'Reached for the loop points under the train', true);
      }
      this.renderSignalBox();
      return;
    }

    freight.release();
    // The signal off the loop for the rake, which is what gives it the road.
    const index = this.signals.findIndex((signal) => signal.at > LOOP.to);
    if (index >= 0) {
      this.boxHolds.set(index, 'clear');
      this.setSignal(this.signals[index], false);
    }
    switchClunk();
    haptic('switchClick');
    successTone();
    this.flash('Loop points back · the signal is off for the coal rake', 'good');
    this.renderSignalBox();
  }

  /// The points lever: it sets the road, and setting it against the working
  /// costs the run.
  pullPointsLever() {
    const junction = this.junctions[0];
    if (!junction) return;
    const next = this.boxRoad === 0 ? 1 : 0;
    this.boxRoad = next;
    junction.setRoad(next);
    switchClunk();
    haptic('switchClick');
    if (next !== 0 && !this.boxPunished.has('points')) {
      this.boxPunished.add('points');
      this.addPenalty(30, 'Set the points against the working', true);
    }
    this.renderSignalBox();
  }

  /// The loop points, pulled for the goods working: over, the freight is
  /// worked into the loop; back the other way it is sent on down the running
  /// line, which the train being worked is using, and that costs the run.
  pullGoodsLever() {
    const next = this.goodsRoad === 'loop' ? 'running' : 'loop';
    this.goodsRoad = next;
    switchClunk();
    haptic('switchClick');

    // The running line is the road the train being worked is on, so giving the
    // freight that road costs the run — unless the working has already been
    // put into the loop and the points are only standing normal for the next.
    const alreadyIn = Boolean(this.freight) && this.freight.loop.phase === 'loop';
    if (next === 'running' && !alreadyIn) {
      this.flash('The loop points are back · the freight takes the running line', 'bad');
      if (!this.boxPunished.has('goods')) {
        this.boxPunished.add('goods');
        this.addPenalty(45, 'Set the goods working onto the running line', true);
      }
    } else if (next === 'running') {
      this.flash('The loop points stand normal · the rake is already in the loop', 'info');
    } else {
      this.flash('The loop points are pulled for the goods working', 'good');
    }
    this.renderSignalBox();
  }

  /// A signal lever: it holds that signal at the aspect it is set to by hand,
  /// and leaving one off behind a train costs the run.
  pullSignalLever(index) {
    const clear = this.boxHolds.get(index) !== 'clear';
    this.boxHolds.set(index, clear ? 'clear' : 'danger');
    const signal = this.signals[index];
    if (signal) signal.red = !clear;
    haptic('switchClick');
    click();
    if (clear && signal && this.distance > signal.at && !this.boxPunished.has(index)) {
      this.boxPunished.add(index);
      this.addPenalty(25, 'Left a signal off behind the train', true);
    }
    this.renderSignalBox();
  }

  /// The brand card in the cab names the road the service is on and the unit
  /// working it, rather than the Soest line's own on every road.
  nameTheBrand() {
    if (!this.ui || !this.ui.brandSub) return;
    const unit = this.unit && this.unit.name ? this.unit.name.split(' · ')[0] : '';
    this.ui.brandSub.textContent = unit ? `${unit} · ${lineName()}` : lineName();
  }

  /// The switches on the pause card say which groups of sounds are on.
  renderSoundSwitches() {
    if (!this.ui || !this.ui.soundButtons) return;
    const state = channelState();
    for (const sound of this.ui.soundButtons) {
      const on = state[sound.id] !== false;
      sound.button.classList.toggle('sr-sound-on', on);
      sound.button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  // -------------------------------------------------------------------------
  // the box at the terminus: the yard set by hand on its own frame
  // -------------------------------------------------------------------------

  /// The yard at the terminus, drawn on its own frame: the three roads, the
  /// shed, the stop board, the mark and the turntable, with the unit on it.
  renderDepotBox() {
    const ui = this.ui;
    const depot = this.depot;
    const svg = ui.depotBoxSvg;
    const ns = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();

    const add = (tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
      }
      if (text !== undefined) node.textContent = text;
      svg.appendChild(node);
      return node;
    };

    // The yard, measured along the line from the buffer stop to the turntable.
    const from = depot.bufferAt - 30;
    const to = depot.turnAt + 12;
    const xOf = (at) => 2 + ((at - from) / (to - from)) * 96;

    for (let road = 0; road < 3; road++) {
      const y = 9 + road * 6;
      // The road the unit will be put away on is the one lit.
      const chosen = road + 1 === this.depotRoad;
      add('line', {
        x1: 2,
        y1: y,
        x2: 98,
        y2: y,
        stroke: chosen ? '#ffd98a' : '#7f97b4',
        'stroke-width': chosen ? 1.4 : 1
      });
      add(
        'text',
        { x: 1.5, y: y - 2, fill: chosen ? '#ffd98a' : '#7f97b4', 'font-size': 3 },
        `Road ${road + 1}`
      );
    }

    // The shed over the roads, the board and the mark the unit is put at.
    add('rect', {
      x: xOf(depot.shedFrom),
      y: 5.5,
      width: xOf(depot.shedTo) - xOf(depot.shedFrom),
      height: 16,
      fill: 'rgba(120, 172, 226, 0.12)',
      stroke: '#7f97b4',
      'stroke-width': 0.8
    });
    for (const [at, label] of [
      [depot.boardAt, 'board'],
      [depot.markAt, 'mark']
    ]) {
      const x = xOf(at);
      add('circle', { cx: x, cy: 17, r: 1.5, fill: '#93a9c0' });
      add(
        'text',
        { x, y: 31, fill: '#7f97b4', 'font-size': 3, 'text-anchor': 'middle' },
        label
      );
    }

    // The turntable at the end of the yard.
    add('circle', {
      cx: xOf(depot.turnAt),
      cy: 17,
      r: 4,
      fill: 'none',
      stroke: '#7f97b4',
      'stroke-width': 0.9
    });

    // The unit being put away, on the road it is standing on.
    const unitX = xOf(Math.max(from, Math.min(to, this.distance)));
    add('rect', {
      x: unitX - 2.6,
      y: 8.2 + (this.depotRoad - 1) * 6,
      width: 5.2,
      height: 2,
      rx: 0.7,
      fill: '#ffd98a'
    });

    // The levers: the road the unit is put away on, and the signal over it.
    ui.depotBoxLevers.replaceChildren();
    const lever = (number, label, on, action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `sr-box-lever${on ? ' sr-box-lever-on' : ''}`;
      const head = document.createElement('span');
      head.className = 'sr-box-lever-number';
      head.textContent = String(number);
      const text = document.createElement('span');
      text.className = 'sr-box-lever-label';
      text.textContent = label;
      button.append(head, text);
      button.addEventListener('click', action);
      ui.depotBoxLevers.append(button);
    };

    lever(1, `Road points · road ${this.depotRoad}`, true, () =>
      this.pullDepotPoints()
    );
    lever(
      2,
      `Depot signal · ${this.depotSignal === 'clear' ? 'off' : 'at danger'}`,
      this.depotSignal === 'clear',
      () => this.pullDepotSignal()
    );

    ui.depotBoxNote.textContent =
      'Road 2 holds the stored rake · the unit is put away on a free road, with the signal off';
  }

  /// The box at the terminus is opened once the unit is being put away.
  openDepotBox() {
    if (this.state !== 'running' || this.depotBoxOpen) return;
    if (this.stopPhase !== 'shunt') {
      this.flash('The yard box is worked once the unit is put away', 'info');
      return;
    }
    this.depotBoxOpen = true;
    this.ui.depotBoxCard.style.display = 'flex';
    this.renderDepotBox();
    click();
  }

  closeDepotBox() {
    if (!this.depotBoxOpen) return;
    this.depotBoxOpen = false;
    this.ui.depotBoxCard.style.display = 'none';
    click();
  }

  /// The road points at the terminus: the road the unit is put away on. Road 2
  /// is the one the stored rake stands in, so setting the unit into it costs
  /// the run.
  pullDepotPoints() {
    this.depotRoad = (this.depotRoad % 3) + 1;
    switchClunk();
    haptic('switchClick');
    if (this.depotRoad === 2 && !this.depotPunished.has('points')) {
      this.depotPunished.add('points');
      this.addPenalty(30, 'Set the road into an occupied siding', true);
    }
    this.renderDepotBox();
  }

  /// The signal over the yard: leaving it off behind the train costs the run.
  pullDepotSignal() {
    const clear = this.depotSignal !== 'clear';
    this.depotSignal = clear ? 'clear' : 'danger';
    haptic('switchClick');
    click();
    if (clear && !this.depotPunished.has('signal')) {
      this.depotPunished.add('signal');
      this.addPenalty(25, 'Left the depot signal off behind the train', true);
    }
    this.renderDepotBox();
  }

  // -------------------------------------------------------------------------
  // the telephone: the signaller calls the box with what the frame is showing
  // -------------------------------------------------------------------------

  /// The signaller telephones the box as it is opened, with what the frame is
  /// showing: a signal left off behind the train, the road set against the
  /// working, the plough still out on the line, or the run losing minutes.
  ringTelephone() {
    if (this.telephone) return;
    const reports = [];

    for (const [index, aspect] of this.boxHolds) {
      const signal = this.signals[index];
      if (aspect === 'clear' && signal && this.distance > signal.at) {
        reports.push(`signal ${index + 1} is off behind you`);
      }
    }
    if (this.boxRoad !== 0) reports.push('the road is set against your working');
    if (this.ploughWork) reports.push('the plough is still out on the line');

    const ahead = this.stopAhead();
    const station = ahead >= 0 ? STATIONS[ahead] : null;
    if (station) {
      const late = Math.round((this.clock - station.due) / 60);
      if (late > 0) reports.push(`you are ${late} min late for ${station.name}`);
    }

    if (!reports.length) return;

    this.telephone = { text: reports[0], clock: TELEPHONE_SECONDS };
    this.ui.telephone.textContent =
      `The signaller · ${reports[0]}\nAnswer it · O or the telephone`;
    this.ui.telephone.style.display = 'block';
    this.ui.answerButton.style.display = 'block';
    radioCall();
    haptic('tick');
  }

  /// The call is answered: the signaller is told and the desk goes on.
  answerTelephone() {
    if (!this.telephone) return;
    this.telephone = null;
    this.ui.telephone.style.display = 'none';
    this.ui.answerButton.style.display = 'none';
    this.flash('Signaller answered', 'good');
    click();
    haptic('switchClick');
  }

  /// A call left unanswered is a few points off the run.
  updateTelephone(dt) {
    if (!this.telephone) return;
    this.telephone.clock -= dt;
    if (this.telephone.clock > 0) return;
    this.telephone = null;
    this.ui.telephone.style.display = 'none';
    this.ui.answerButton.style.display = 'none';
    this.addPenalty(15, 'Left the signaller’s call unanswered', true);
  }

  /// Hides every readout and button but the one that brings them back, so
  /// the line is watched rather than the desk.
  toggleCleanHud() {
    if (!this.ui || !this.ui.root) return;
    // The clean screen is for the run: a card on the screen keeps the buttons
    // it needs, so nothing puts the desk away while a card is up.
    if (this.state !== 'running') return;
    const hidden = this.ui.root.classList.toggle('sr-clean');
    this.ui.cleanButton.classList.toggle('sr-clean-on', hidden);
    this.ui.cleanButton.setAttribute(
      'aria-label',
      hidden ? 'Show the buttons' : 'Hide the buttons'
    );
    // Nothing on the desk is left hanging open behind the clean screen.
    if (hidden) {
      this.setMapOpen(false);
      this.closeGuardPanel(true);
    }
    click();
  }

  /// Puts one screen up and takes the others down. The line card and the
  /// departures are never on screen together, so the picker always reads as
  /// one card rather than two cards laid over each other.
  showScreen(name) {
    this.screen = name;
    const ui = this.ui;
    if (!ui) return;
    ui.lineCard.style.display = name === 'line' ? 'flex' : 'none';
    ui.titleCard.style.display = name === 'picker' ? 'flex' : 'none';
    // The driving layer is put away while either card is up, so the cards are
    // read on their own rather than over a half-drawn cab.
    ui.root.classList.toggle('sr-picker-mode', name === 'line' || name === 'picker');
    // The cards are read to the whole score; the cab takes the quieter one.
    setMusicMood(name === 'line' || name === 'picker' ? 'menu' : 'drive');
  }

  /// Picks what the picker offers: the passenger services, the goods
  /// workings, or the town bus on the road beside the line.
  chooseJob(job, silent = false) {
    if (job === 'bus') {
      this.takeBus();
      return;
    }

    const cargo = job === 'cargo';
    this.jobs = cargo ? 'cargo' : 'passengers';
    if (!silent) click();

    // A goods working is worked by a goods set, and a passenger service by
    // something that carries people. The picker only offers stock for the
    // working in hand, so the two cannot be crossed over by accident.
    const fit = (unit) =>
      cargo ? !unit.seats || Boolean(unit.wagons || unit.flats) : unit.seats > 0;
    UNITS.forEach((unit, index) => {
      this.ui.unitRows[index].row.style.display = fit(unit) ? '' : 'none';
    });
    const current = UNITS[this.chosenUnit];
    if (!current || !fit(current)) {
      const wanted = cargo
        ? UNITS.findIndex((unit) => unit.id === (DEPARTURES[this.chosen] || {}).unit)
        : 0;
      const fallback = wanted >= 0 ? wanted : UNITS.findIndex((unit) => fit(unit));
      if (fallback >= 0) {
        this.chosenUnit = fallback;
        this.unitIndex = fallback;
        this.chooseUnit(fallback, true);
      }
    }

    // Each working is listed where it belongs: a goods working is not offered
    // among the passenger services, or the other way round.
    let first = -1;
    this.ui.departureRows.forEach((entry, index) => {
      const departure = DEPARTURES[index] || {};
      const mine = Boolean(departure.cargo) === cargo;
      entry.row.style.display = mine ? '' : 'none';
      if (mine && first < 0) first = index;
    });

    const passengerChosen = !cargo;
    this.ui.jobPassenger.setAttribute('aria-pressed', passengerChosen ? 'true' : 'false');
    this.ui.jobCargo.setAttribute('aria-pressed', cargo ? 'true' : 'false');
    this.ui.jobBus.setAttribute('aria-pressed', 'false');
    this.ui.jobPassenger.classList.toggle('sr-job-chosen', passengerChosen);
    this.ui.jobCargo.classList.toggle('sr-job-chosen', cargo);
    this.ui.jobBus.classList.remove('sr-job-chosen');

    // The working already chosen is kept while it is in the list.
    const chosenIsMine = first >= 0 && Boolean((DEPARTURES[this.chosen] || {}).cargo) === cargo;
    if (!chosenIsMine && first >= 0) this.chooseDeparture(first, true);

    // A goods working is worked by the freight set, so that is the unit the
    // card shows picked once the cargo is chosen.
    this.chooseUnit(this.bookedUnit(), true);
  }

  /// Goes back to the line card, so another line can be taken.
  backToLine() {
    if (this.state !== 'title') return;
    click();
    this.game.start(DriveScene);
  }

  /// Takes the service on the line picked: another line is laid afresh and the
  /// railway is built to it, while the line already laid goes straight on to
  /// the departures.
  /// Picks the road on the card, which is the one the buttons under it take:
  /// the row is lit in the line's blue rather than the service being started
  /// the moment it is touched.
  chooseLine(id = 'soest') {
    this.chosenLine = id;
    this.renderLineChoice();
    click();
  }

  /// The road picked on the card is the one lit on it.
  renderLineChoice() {
    if (!this.ui || !this.ui.lineRows) return;
    for (const entry of this.ui.lineRows) {
      const chosen = entry.id === this.chosenLine;
      entry.row.classList.toggle('sr-line-chosen', chosen);
      entry.row.setAttribute('aria-pressed', chosen ? 'true' : 'false');
    }
  }

  takeLine(id = null) {
    if (this.screen !== 'line') return;
    unlockAudio();
    click();

    const road = id || this.chosenLine || 'soest';
    if (road === this.line) {
      this.showScreen('picker');
      return;
    }

    this.game.start(DriveScene, 0, null, false, this.mode, false, road);
  }

  /// Takes the bus out on the road beside the line picked, instead of a train:
  /// the railway is built as it is and the bus works the stops along it. The
  /// service picked on the card is the bus's own hour, so an evening or a
  /// night run is taken out as the railway's evening runs are.
  takeBus() {
    unlockAudio();
    click();
    this.game.start(BusScene, this.chosenLine || this.line || 'soest', this.chosen);
  }

  /// Takes the line as a passenger: the challenge of riding from one end of
  /// it to the other on whatever service comes in.
  takeExplore() {
    unlockAudio();
    click();
    this.game.start(ExploreScene, this.chosenLine || this.line || 'soest');
  }

  /// Chooses one of the day's departures on the opening screen.
  chooseDeparture(index, silent = false) {
    const count = this.ui.departureRows.length;
    if (!count) return;

    this.chosen = ((index % count) + count) % count;
    this.ui.departureRows.forEach((entry, row) => {
      const picked = row === this.chosen;
      entry.row.classList.toggle('sr-departure-chosen', picked);
      entry.row.setAttribute('aria-pressed', picked ? 'true' : 'false');
    });
    if (!silent) click();

    // A working with a stopping pattern of its own is laid afresh, so the run
    // is worked at the platforms its pattern books.
    const key = ((DEPARTURES[this.chosen] || {}).calls || []).join(',');
    if (this.ready && key !== this.callsKey) {
      this.game.start(DriveScene, this.chosen, null, false, this.mode, false, this.line);
    }
  }

  pause() {
    if (this.state !== 'running') return;
    if (this.registerOpen) this.closeRegister();
    if (this.boxOpen) this.closeSignalBox();
    if (this.groundFrameOpen) this.closeGroundFrame();
    this.state = 'paused';
    this.keys.clear();
    // The crane is stood where the driver left it, and the panel comes back
    // with the desk when the run is resumed.
    this.craneKeys.clear();
    this.craneHold = { swing: 0, hoist: 0 };
    if (this.craneOpen && this.ui.crane) {
      this.ui.crane.classList.remove('sr-shown');
    }
    this.lookTarget = 0;
    this.stopHorn();
    setRailNoise(0);
    this.hideTooltip();
    this.setMapOpen(false);
    this.ui.pauseCard.style.display = 'flex';
    this.showDesk(true);
    setMusicMood('menu');
  }

  resume() {
    if (this.state !== 'paused') return;
    if (this.photo.open) this.closePhotoMode();
    if (this.admin.open) this.closeAdminCamera();
    if (this.pass.open) this.closePassPad();
    if (this.guardOpen) this.closeGuardPanel();
    if (this.panelOpen) this.closeEventPanel(false);
    this.state = 'running';
    this.ui.pauseCard.style.display = 'none';
    this.helpOpen = false;
    this.ui.helpCard.style.display = 'none';
    // A run that was paused on the clean screen comes back to the whole desk.
    this.ui.root.classList.remove('sr-clean');
    this.ui.cleanButton.classList.remove('sr-clean-on');
    // The crane is still in the driver's hands, so its panel comes back up
    // where he left the levers.
    if (this.craneOpen && this.ui.crane) {
      this.ui.crane.classList.add('sr-shown');
      this.renderCrane();
    }
    setMusicMood(this.timeOfDay && this.timeOfDay.id === 'night' ? 'night' : 'drive');
  }

  /// The help card, reached from the pause card: every piece of the new desk
  /// that is on the line being worked, one paragraph and its key or button
  /// each. It follows the run, so nothing is explained that is not out today.
  openHelp() {
    if (this.state !== 'paused' || this.helpOpen) return;
    this.helpOpen = true;
    this.ui.pauseCard.style.display = 'none';
    this.renderHelp();
    this.ui.helpCard.style.display = 'flex';
    click();
    haptic('switchClick');
  }

  closeHelp() {
    if (!this.helpOpen) return;
    this.helpOpen = false;
    this.ui.helpCard.style.display = 'none';
    this.resume();
    click();
  }

  /// What the help lists: the pieces of the desk about the line being worked,
  /// each in a short paragraph with the key or the button that works it.
  renderHelp() {
    const entries = [
      {
        title: 'The signal box',
        text: 'At the junction the line is worked by hand from the box. Its levers set the points, the road the goods working is given, and each signal; a signal left off behind a train costs the run.',
        key: 'Backslash opens the box · Escape closes it'
      },
      {
        title: 'The train register',
        text: 'Every working that passes the box is written into the register, with its number, the time it passed and the road it took, newest at the bottom.',
        key: 'The register button, inside the box'
      },
      {
        title: 'The depot box',
        text: 'At the terminus a second frame works the depot roads, the stop marks and the terminating signals. Setting a road into an occupied siding costs the run.',
        key: 'The depot box button, on the desk'
      }
    ];
    // Only what is on the line being worked is explained: the goods yards are
    // out on a goods working, the banker on the Soest road, and the loop with
    // the freight.
    if (this.working === 'freight') {
      entries.push({
        title: 'The lineside ground frame',
        text: 'In each goods yard the points are worked by hand from the frame beside them. Stop beside the frame and work the road from it, and only then can the dock be taken.',
        key: 'J, from the cab'
      });
    }
    if (lineId() === 'soest') {
      entries.push({
        title: 'The banker',
        text: 'When the train is heavy or the rail is wet, greasy or icy, a banker buffers up behind at the foot of the Soest climb, pushes you to the top and drops off with a whistle.',
        key: 'No key · it comes out by itself'
      });
    }
    if (this.freight) {
      entries.push({
        title: 'The loop points',
        text: 'The coal rake waits in the loop. Once your train has cleared it, the loop points lever in the box pulls the points back and lets the rake out.',
        key: 'The loop points lever, inside the box'
      });
    }
    entries.push({
      title: 'The curve speed readout',
      text: 'CURVE, under the gradient, names the most the line will take through the bend in front. Carry more than that into it and the unit is thrown out of the curve.',
      key: 'No key · it is read on the desk'
    });

    this.ui.helpList.replaceChildren();
    for (const entry of entries) {
      const row = document.createElement('div');
      row.className = 'sr-help-row';
      const title = document.createElement('div');
      title.className = 'sr-help-title';
      title.textContent = entry.title;
      const text = document.createElement('p');
      text.className = 'sr-help-text';
      text.textContent = entry.text;
      const key = document.createElement('div');
      key.className = 'sr-help-key';
      key.textContent = entry.key;
      row.append(title, text, key);
      this.ui.helpList.append(row);
    }
    // However many pieces are out, the card says how many are being explained.
    this.ui.helpFooter.textContent = `${entries.length} pieces of the desk on this line · everything works by touch as well as by key`;
  }

  /// The pause card's button doubles as a resume; the manager rebuilds the
  /// scene on a restart so nothing is left behind.
  resetView() {
    this.resume();
  }

  restart() {
    // The line is kept with the service, so a run driven again on the coast
    // road is not put back on the Soest road behind the driver.
    this.game.start(
      DriveScene,
      this.departureIndex,
      this.unitIndex,
      false,
      this.mode,
      this.multiple,
      this.line
    );
  }

  finish() {
    if (this.state === 'results') return;
    this.state = 'results';
    if (this.registerOpen) this.closeRegister();
    if (this.boxOpen) this.closeSignalBox();
    if (this.groundFrameOpen) this.closeGroundFrame();
    // The crane is put away with the desk, and its panel folds away with it.
    this.craneOpen = false;
    this.craneHolding = false;
    this.craneKeys.clear();
    this.craneHold = { swing: 0, hoist: 0 };
    if (this.ui.crane) this.ui.crane.classList.remove('sr-shown');
    quietStation();
    this.ui.announce.style.display = 'none';
    this.driverOpen = false;
    this.ui.driverCard.style.display = 'none';
    this.panelOpen = false;
    this.ui.dayPanel.classList.remove('sr-panel-open');
    if (this.photo.open) this.closePhotoMode();
    if (this.admin.open) this.closeAdminCamera();
    if (this.pass.open) this.closePassPad();
    if (this.guardOpen) this.closeGuardPanel();
    this.setMapOpen(false);
    this.stopHorn();
    this.radio = null;
    setRailNoise(0);

    // The coal rake is still standing in the loop behind the train: the box
    // never let it out, and the goods was held there for the rest of the run.
    if (
      this.freight &&
      (this.freight.loop.phase === 'loop' || this.freight.loop.phase === 'hold')
    ) {
      this.addPenalty(30, 'Left the coal rake standing in the loop', false);
    }

    // A goods working is down as what it carried and what it left behind; a
    // service is down as the book it kept.
    if (this.working === 'freight') {
      const carried = this.cargoTotals.done;
      const left = this.cargoTotals.left;
      this.ui.resultSummary.textContent =
        left === 0 && carried > 0
          ? 'A clean working, driver. Every yard made, and the load off the wagons at each of them.'
          : 'Working complete. The yards were all made, but the load was left on the wagon.';
      this.ui.resultPunctuality.textContent =
        `${carried} of ${this.cargoTotals.loaded} handed over · ` +
        (left > 0
          ? `${left} left on the wagon${left === 1 ? '' : 's'}`
          : 'nothing left on the wagons');
    } else {
      this.ui.resultSummary.textContent =
        this.score >= 900
          ? 'A clean run, driver. Every platform called at to the second, every signal taken properly.'
          : 'Service complete. The platforms were all made, but the railway noticed the rough edges.';

      this.ui.resultPunctuality.textContent =
        this.onTimeCount === STATIONS.length
          ? `On time at all ${STATIONS.length} stops.`
          : `On time at ${this.onTimeCount} of ${STATIONS.length} stops.`;
    }

    // The badges the run has earned, named above the figures.
    this.ui.resultBadges.textContent = this.badgesEarned.length
      ? `Badge${this.badgesEarned.length === 1 ? '' : 's'} earned \u00b7 ${this.badgesEarned.join(' \u00b7 ')}`
      : '';
    this.ui.resultBadges.classList.toggle(
      'sr-shown',
      this.badgesEarned.length > 0
    );

    this.ui.resultRows.replaceChildren();
    for (const entry of this.log) {
      const line = document.createElement('div');
      line.className = 'sr-result-row';
      const label = document.createElement('span');
      label.textContent = entry.label;
      const points = document.createElement('span');
      points.textContent = entry.points > 0 ? `+${entry.points}` : String(entry.points);
      points.className = entry.points >= 0 ? 'sr-plus' : 'sr-minus';
      line.append(label, points);
      this.ui.resultRows.append(line);
    }

    const total = document.createElement('div');
    total.className = 'sr-result-row sr-result-total';
    const totalLabel = document.createElement('span');
    totalLabel.textContent = 'Final score';
    const totalPoints = document.createElement('span');
    totalPoints.textContent = String(Math.round(this.score));
    total.append(totalLabel, totalPoints);
    this.ui.resultRows.append(total);

    this.ui.resultCard.style.display = 'flex';
    successTone();

    // The best runs kept on this device, with this one on the board if it
    // earned a place.
    this.board = recordRun({
      score: this.score,
      onTime: this.onTimeCount,
      stops: STATIONS.length
    });
    this.boardOpen = false;
    this.ui.boardCard.style.display = 'none';

    // The run goes into the log with what it cost: the worst thing that
    // happened to it, or nothing at all on a clean one.
    const worst = this.log.reduce(
      (lowest, entry) => (entry.points < lowest.points ? entry : lowest),
      { label: '', points: 0 }
    );
    const now = new Date();
    const units = this.multiple ? `2 × ${this.unit.name}` : this.unit.name;
    this.logBook = recordLog({
      date: `${now.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })} · ${now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`,
      service: `${formatClock(this.serviceStart)} · ${units}`,
      score: Math.round(this.score),
      cost: worst.points < 0 ? `${worst.label} · ${worst.points}` : 'Nothing cost points'
    });
    this.logOpen = false;
    this.ui.logCard.style.display = 'none';

    // The run goes on the driver's record as well: another run taken, the
    // stops made on time added, and the best score kept if this one beats it.
    this.recordBook = addRun({
      onTime: this.onTimeCount,
      score: this.score
    });
    this.recordOpen = false;
    this.ui.recordCard.style.display = 'none';

    // The service worked is another visit to the new district beyond the
    // town: the works move on a stage, and what has been built is kept on
    // the device for the next one.
    if (this.mode === 'service') recordVisit();
  }

  /// The driver's record, a card of its own reached from the result beside
  /// the log: the name at the top, the line on the front, and the figures.
  openRecord() {
    if (this.recordOpen) return;
    this.recordOpen = true;
    this.renderRecord();
    this.ui.resultCard.style.display = 'none';
    this.ui.recordCard.style.display = 'flex';
    click();
  }

  closeRecord() {
    if (!this.recordOpen) return;
    this.recordOpen = false;
    this.ui.recordCard.style.display = 'none';
    this.ui.resultCard.style.display = 'flex';
    click();
  }

  /// Paints the record: the runs taken, the stops made on time and the
  /// best score, as the device remembers them.
  renderRecord() {
    const book = this.recordBook || readRecord();
    this.ui.recordRuns.innerHTML = `Runs taken <span>${book.runs}</span>`;
    this.ui.recordOnTime.innerHTML =
      `Stops on time <span>${book.onTime}</span>`;
    this.ui.recordBest.innerHTML = `Best score <span>${book.best}</span>`;

    // The festival badges kept beside the record, with what is still to do.
    this.ui.recordBadges.replaceChildren();
    for (const row of badgeRows(lineStations())) {
      const line = document.createElement('div');
      line.className = row.earned ? 'sr-badge sr-badge-earned' : 'sr-badge';

      const tick = document.createElement('span');
      tick.className = 'sr-badge-tick';

      const name = document.createElement('span');
      name.className = 'sr-badge-name';
      name.textContent = row.name;

      const note = document.createElement('span');
      note.className = 'sr-badge-note';
      note.textContent = row.earned ? 'Earned' : `${row.done} of ${row.goal}`;

      line.append(tick, name, note);
      this.ui.recordBadges.append(line);
    }
  }

  /// The log card: the last ten runs, a card of its own reached from the
  /// result beside the best runs.
  openLog() {
    if (this.logOpen) return;
    this.logOpen = true;
    this.renderLog();
    this.ui.resultCard.style.display = 'none';
    this.ui.logCard.style.display = 'flex';
    click();
  }

  closeLog() {
    if (!this.logOpen) return;
    this.logOpen = false;
    this.ui.logCard.style.display = 'none';
    this.ui.resultCard.style.display = 'flex';
    click();
  }

  /// Paints the last ten runs, newest first, with the run just finished
  /// outlined in the line's blue.
  renderLog() {
    const book = this.logBook || { runs: readLog(), index: -1 };
    this.ui.logRows.replaceChildren();

    const runs = [...book.runs].reverse();
    runs.forEach((run, position) => {
      const row = document.createElement('div');
      row.className = 'sr-log-row';
      if (book.runs.length - 1 - position === book.index) {
        row.classList.add('sr-log-mine');
      }

      const what = document.createElement('div');
      what.className = 'sr-log-what';
      const date = document.createElement('span');
      date.className = 'sr-log-date';
      date.textContent = run.date || '';
      const service = document.createElement('span');
      service.className = 'sr-log-service';
      service.textContent = run.service || '';
      const cost = document.createElement('span');
      cost.className = 'sr-log-cost';
      cost.textContent = run.cost || '';
      what.append(date, service, cost);

      const score = document.createElement('span');
      score.className = 'sr-log-score';
      score.textContent = String(run.score);
      row.append(what, score);
      this.ui.logRows.append(row);
    });
  }

  /// Where the goods workings are, for the next-stop card: the container
  /// set ahead, passing or gone by on the far road, and the coal rake ahead,
  /// at the loop or gone by on the driver's own road.
  freightNote() {
    const passing = this.freight.passing;
    const loop = this.freight.loop;

    const where = (entry, label) => {
      const gap = entry.distance - this.distance;
      if (Math.abs(gap) < 40) return `${label} alongside`;
      if (gap > 0) return `${label} ${Math.round(gap / 0.9144)} yd ahead`;
      return `${label} gone by`;
    };

    let rake;
    if (loop.phase === 'release') rake = 'rake drawing out of the loop';
    else if (loop.phase === 'away') rake = 'loop empty · the rake is out behind us';
    else if (loop.phase === 'gone') rake = 'loop empty';
    else if (loop.phase === 'hold') rake = 'rake held at the loop points';
    else if (loop.phase === 'take') rake = 'rake taking the loop';
    else if (loop.phase === 'loop') {
      const tail = this.distance + 2.8 - this.formationLength();
      if (this.distance < loop.distance - loop.set.length) rake = 'rake at the loop';
      else if (tail > LOOP.to + 40) rake = 'rake in the loop · the box can let it out';
      else rake = 'rake in the loop, gone by';
    } else if (loop.phase === 'line') rake = where(loop, 'rake on the running line');
    else rake = where(loop, 'rake');

    return `${where(passing, 'container set')} · ${rake}`;
  }

  /// The road the box has given the goods working, named on the card so the
  /// driver reads which road the freight is being worked over before the
  /// points come up.
  goodsRoadNote() {
    if (this.goodsRoad === 'loop') return 'Goods road · the loop';
    if (this.goodsRoad === 'running') return 'Goods road · the running line';
    return 'Goods road · not set · the rake waits at the loop points';
  }

  /// The platform the train is standing beside, if it is standing beside one:
  /// the stop card may have moved on, but a stand at a platform is still a
  /// stand at a platform and the doors are worked there.
  platformBeside() {
    if (Math.abs(this.speed) > 0.25) return null;
    for (let index = 0; index < STATIONS.length; index++) {
      const station = STATIONS[index];
      const half = (station.length || 160) / 2;
      // A door has to be within the platform's length of the stop mark, and
      // the train has to be at a stand.
      if (this.distance >= station.at - half - 4 && this.distance <= station.at + half) {
        return { index, station };
      }
    }
    return null;
  }

  /// The station's voice at the stop: what is said is drawn from the working
  /// in front of the driver — the day's festival, the old stock on a heritage
  /// working, or the ordinary service — and never from anything else.
  callStation(station) {
    if (!station) return;
    const platform = this.platformOf(this.stationIndex);
    const terminus = STATIONS[STATIONS.length - 1].name;
    const booked = DEPARTURES[this.departureIndex] || {};

    // The day's event is named at the station it is being held at, in the
    // event's own words.
    const words = eventWords(this.event, station.name);
    if (words) {
      this.say(words.nl, words.en);
      return;
    }

    // A held connection is announced as a hold, so the platform is told why
    // the doors are staying open.
    if (this.connection) {
      this.say(
        `Dames en heren, wij wachten op trein ${this.connection.number}. De deuren blijven open.`,
        `Ladies and gentlemen, we are waiting for train ${this.connection.number}. The doors remain open.`
      );
      return;
    }

    if (this.unit && this.unit.historical) {
      this.say(
        `Dames en heren, de historische trein naar ${terminus} rijdt binnen op spoor ${platform}.`,
        `Attention passengers, a heritage service to ${terminus} is arriving on platform ${platform}.`
      );
      return;
    }

    this.say(
      `Dames en heren, de trein naar ${terminus} staat gereed op spoor ${platform}.`,
      `Attention passengers, the service to ${terminus} is ready on platform ${platform}.`
    );
  }

  /// Says one announcement: the Dutch line out loud, and both lines on the card
  /// until the next one is said.
  say(nl, en) {
    // A day whose stations have been told to keep quiet says nothing.
    if (!this.announceOn) return;
    this.announceTimer = 8;
    this.ui.announceNl.textContent = nl;
    this.ui.announceEn.textContent = en;
    this.ui.announce.style.display = 'block';
    announce(nl, en);
  }

  /// The board of best runs, a card of its own reached from the result.
  openBoard() {
    if (this.boardOpen) return;
    this.boardOpen = true;
    this.renderBoard();
    this.ui.resultCard.style.display = 'none';
    this.ui.boardCard.style.display = 'flex';
    click();
  }

  closeBoard() {
    if (!this.boardOpen) return;
    this.boardOpen = false;
    this.ui.boardCard.style.display = 'none';
    this.ui.resultCard.style.display = 'flex';
    click();
  }

  /// Paints the five best runs, ranking first, with the run just finished
  /// outlined in the line's blue.
  renderBoard() {
    const board = this.board || { runs: [], index: -1 };
    this.ui.boardRows.replaceChildren();

    board.runs.forEach((run, position) => {
      const row = document.createElement('div');
      row.className = 'sr-board-row';
      if (position === board.index) row.classList.add('sr-board-mine');

      const rank = document.createElement('span');
      rank.className = 'sr-board-rank';
      rank.textContent = String(position + 1);

      const score = document.createElement('span');
      score.className = 'sr-board-score';
      score.textContent = String(run.score);

      const onTime = document.createElement('span');
      onTime.className = 'sr-board-ontime';
      onTime.textContent = `${run.onTime} of ${run.stops} on time`;

      row.append(rank, score, onTime);
      this.ui.boardRows.append(row);
    });

    this.ui.boardNote.textContent =
      board.index >= 0
        ? `This run stands at number ${board.index + 1}.`
        : 'This run did not make the five.';
  }

  addPenalty(points, reason, sound) {
    // A free drive is not scored: nothing is taken off it, and nothing goes
    // on the record either.
    if (this.mode === 'drive') {
      if (sound) failTone();
      haptic('spad');
      return;
    }

    // A bad enough run can put the score under nothing: it is what the
    // railway thinks of the driving, not a count that stops at zero.
    this.score -= points;
    this.log.push({ label: reason, points: -points });
    this.flash(`${reason} · −${points}`, 'bad');
    if (sound) failTone();
    haptic('spad');
  }

  flash(text, kind = 'info') {
    this.messageText = text;
    this.messageKind = kind;
    this.messageTimer = 2.8;
  }

  setSignal(signal, red) {
    signal.red = red;
    signal.redMat.emissiveIntensity = red ? 1.8 : 0.04;
    signal.greenMat.emissiveIntensity = red ? 0.04 : 1.8;
  }

  setDistant(distant, caution) {
    distant.caution = caution;
    distant.cautionMat.emissiveIntensity = caution ? 1.8 : 0.04;
    distant.clearMat.emissiveIntensity = caution ? 0.04 : 1.8;
  }

  raiseAWS() {
    if (this.awsPending) return;
    this.awsPending = true;
    this.awsTimer = 4.5;
    awsAlert();
    haptic('awsAlert');
    this.flash('AWS horn — press Q', 'warn');
  }

  arriveAtStation(station, remaining) {
    if (this.working === 'freight') {
      this.arriveAtYard(station, remaining);
      return;
    }
    this.stopPhase = 'stopped';
    // The guard is aboard until the platform is worked and he steps down.
    this.guardWalk = null;
    this.guardOutsidePenalised = false;
    if (this.guardModel) this.guardModel.visible = false;

    // One station of the day has a connection off a late working: the guard
    // holds the departure for the people coming across, and will not whistle
    // them away before the working has arrived.
    this.setupConnection(station);

    // The crowd on the platform, waiting to be taken on.
    this.waiting = station.waiting || 0;
    this.boarded = 0;
    this.boardClock = 0;
    // The people on the train come off first, through the doors of the coach
    // beside the platform: a full train takes longer to empty than an empty
    // one, and the platform stands still until the last of them is out.
    this.alightClock = 0;
    this.alighted = 0;
    this.alighting = Math.min(8, 0.9 + this.load * 0.035);
    this.crowdReleased = this.alighting <= 0;
    this.whistle = false;
    this.whistlePending = false;
    this.dispatchLeft = 0;

    // How well the cab was put beside the mark, which the longer train has to
    // be put down within more exactly.
    const accuracy = Math.max(0, 1 - Math.abs(remaining) / this.stopTolerance());
    const stopPoints = 120 + Math.round(80 * accuracy);

    // And how well the book was kept. An early arrival costs a little — the
    // platform was not ready for you — but running late costs more, and more
    // the longer it has gone on.
    const deviation = this.clock - station.due;
    const state = punctualityState(deviation);
    let timingPoints;
    let verdict;
    if (state.kind === 'ontime') {
      timingPoints = ON_TIME_BONUS;
      verdict = 'On time';
      this.onTimeCount += 1;
    } else if (deviation < 0) {
      timingPoints = -Math.min(
        MAX_EARLY_PENALTY,
        Math.max(6, Math.round((-deviation - ON_TIME_WINDOW) * 0.6))
      );
      verdict = 'Early';
    } else {
      timingPoints = -Math.min(
        MAX_LATE_PENALTY,
        Math.max(8, Math.round((deviation - ON_TIME_WINDOW) * 1.1))
      );
      verdict = 'Late';
    }

    const points = stopPoints + timingPoints;
    this.score += points;

    this.arrivalTiming = state.timing;
    this.arrivalKind = state.kind;
    this.log.push({ label: `${station.name} · ${state.timing}`, points });

    const headline =
      state.kind === 'ontime'
        ? `On time at ${station.name}`
        : `${verdict} by ${Math.abs(Math.round(deviation))}s at ${station.name}`;
    this.flash(`${headline} · ${points >= 0 ? '+' : ''}${points}`, state.kind === 'ontime' ? 'good' : state.kind === 'early' ? 'warn' : 'bad');

    successTone();
    haptic('stationStop');

    // The stop counts towards the day's badges: a station called at on an
    // event day, and an old unit brought cleanly to the mark.
    this.awardBadges(() => {
      if (!this.event) return;
      noteStop(station.name);
      if (this.unit.historical && Math.abs(remaining) <= this.stopTolerance()) {
        noteCleanArrival();
      }
    });
  }

  /// Whether any door of the train is alongside the platform. One door at
  /// the whole length of the platform is enough to work it, however short of
  /// the mark the train has been stopped, so a platform reached early is
  /// never missed.
  doorsOnPlatform(station) {
    const half = (station.length || 160) / 2;
    const from = station.at - half;
    const to = station.at + half;
    const unit = this.unit.length;
    const units = this.multiple ? 2 : 1;

    for (let i = 0; i < units; i++) {
      for (const fraction of [0.3, 0.68]) {
        // The doors of each unit, measured back from its nose: the leading
        // unit's nose stands just ahead of the driving position.
        const door = this.distance + 2.8 - i * unit - fraction * unit;
        if (door >= from && door <= to) return true;
      }
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // the guard on the platform: the walk along the train before the right-away
  // -------------------------------------------------------------------------

  /// At a busy platform the guard steps down once the crowd is aboard and
  /// walks the length of the train, checking the doors and the platform edge.
  /// He gives the right-away only when he is back in the cab.
  startGuardWalk(station) {
    // A walk that has finished does not hold the next platform: the guard
    // goes down again at the next busy stop.
    if (this.guardWalk && !this.guardWalk.done) return;
    if (this.mode !== 'service' || this.working === 'freight') return;
    if (!station) return;
    this.guardWalk = {
      station: station.name,
      // 0 at the nose, 1 at the tail, and back again: the walk is his own
      // length of the platform rather than a fixed pause.
      progress: 0,
      direction: 1,
      done: false
    };
    this.flash('The guard is stepping down to walk the train', 'info');
    chime();
    haptic('tick');
  }

  /// One frame of the walk: the guard goes down the platform along the train
  /// and comes back, his step swinging as he goes.
  updateGuardWalk(dt) {
    const walk = this.guardWalk;
    if (!walk) return;

    const span = Math.max(6, this.formationLength() + 6);
    walk.progress += (walk.direction * dt) / GUARD_WALK_SECONDS;

    if (walk.progress >= 1 && walk.direction > 0) {
      walk.progress = 1;
      walk.direction = -1;
      this.flash('The guard is coming back along the platform', 'info');
    } else if (walk.progress <= 0 && walk.direction < 0) {
      walk.progress = 0;
      walk.direction = 0;
      walk.done = true;
      this.guardModel.visible = false;
      this.flash('The guard is back aboard — the right-away is yours', 'good');
      chime();
      haptic('doorChime');
      return;
    }

    if (walk.direction === 0) return;

    // Where he is on the platform: down the side of the train, from the nose
    // at the cab to the tail, a little in from the edge.
    const at = this.distance + 1 - walk.progress * span;
    const point = routePoint(at, -2.7, PLATFORM_TOP);
    this.guardModel.visible = true;
    this.guardModel.position.set(point.x, point.y, point.z);
    // He faces the way he is walking: down the train, then back to the cab.
    this.guardModel.rotation.y =
      -point.theta + (walk.direction > 0 ? Math.PI : 0);
    this.guardModel.userData.setGait(this.time * 7.5);
    if (this.guardFlag) this.guardFlag.rotation.z = Math.sin(this.time * 4) * 0.2;
  }

  /// Where the guard is, for the next-stop card.
  guardNote() {
    const walk = this.guardWalk;
    if (!walk) return '';
    if (walk.done) return 'Guard back aboard';
    if (walk.direction > 0) {
      return `Guard walking the platform · ${Math.round(walk.progress * 100)}% along the train`;
    }
    return 'Guard coming back along the platform';
  }

  /// The right-away waits for the guard to be back aboard.
  guardAboard() {
    return !this.guardWalk || this.guardWalk.done;
  }

  /// Trying to shut the doors on the guard costs points once per stop.
  penaliseGuardOutside() {
    if (this.guardOutsidePenalised) return;
    this.guardOutsidePenalised = true;
    this.addPenalty(GUARD_OUTSIDE_PENALTY, 'Doors shut with the guard outside', true);
  }

  // -------------------------------------------------------------------------
  // the connection: the guard holds the train for a late working
  // -------------------------------------------------------------------------

  /// One working of the day is booked to arrive late at one station, where
  /// the driver's own service waits for it. A late arrival picks a station
  /// that is still to come, so the hold is part of the run rather than a card
  /// that never comes to anything.
  setupConnection(station) {
    this.connection = null;
    this.connectionHeld = false;
    this.connectionLeftEarly = false;
    if (this.mode !== 'service' || this.working === 'freight') return;

    // The hold is made at the first platform that still has a call after it:
    // a late working is due in while the driver is taking passengers on.
    if (this.stationIndex !== 0) return;

    // The other working is booked a little after this one, and runs in late.
    const index = (this.departureIndex + 1) % Math.max(1, DEPARTURES.length);
    const due = station.due - 18;
    this.connection = {
      station: station.name,
      number: this.workingNumber(index),
      due,
      // Seconds until the working is expected, counted down on the card.
      left: CONNECTION_WAIT,
      arrived: false,
      crossed: false
    };
    this.flash(
      `Holding for ${this.connection.number} — the connection is running late`,
      'warn'
    );
    chime();
  }

  /// The working comes in and its people walk across the platform while the
  /// doors are still open. The guard gives the whistle only once the last of
  /// them is aboard.
  updateConnection(dt) {
    const hold = this.connection;
    if (!hold || this.stopPhase !== 'stopped') return;

    hold.left = Math.max(0, hold.left - dt);
    if (!hold.arrived && hold.left <= 0) {
      hold.arrived = true;
      // The late working has drawn in: more people come across than the
      // platform was already holding, so the boarding takes noticeably longer.
      this.waiting += 4;
      this.flash(`${hold.number} is in — four passengers coming across`, 'info');
      chime();
      haptic('doorChime');
      this.crowd.arriveOnPlatform(this.stationIndex, 4);
      if (this.doorsOpen) {
        this.crowd.openDoors(this.stationIndex, this.distance - STATIONS[this.stationIndex].at);
      }
    }
    if (hold.arrived && !hold.crossed && this.boarded >= this.waiting) {
      hold.crossed = true;
      this.connectionHeld = true;
      this.flash(`Connection made · +${CONNECTION_BONUS}`, 'good');
      this.score += CONNECTION_BONUS;
      this.log.push({ label: `Held the connection at ${hold.station}`, points: CONNECTION_BONUS });
      successTone();
      haptic('stationStop');
    }
  }

  /// The connection hold for the card: how long is left, and whether the
  /// guard is still waiting for the working or for its people to cross.
  connectionNote() {
    const hold = this.connection;
    if (!hold || this.stopPhase !== 'stopped') return '';
    if (hold.crossed) return `Connection made with ${hold.number}`;
    if (!hold.arrived) {
      return `Holding for ${hold.number} · ${Math.ceil(hold.left)}s to arrive`;
    }
    return `Connection ${hold.number} in · ${Math.max(0, this.waiting - this.boarded)} crossing`;
  }

  /// The departure is ready only once the connection's people are across.
  connectionCleared() {
    const hold = this.connection;
    return !hold || hold.crossed;
  }

  /// Leaving before the connection is made costs the run.
  penaliseEarlyDeparture() {
    const hold = this.connection;
    if (!hold || hold.crossed || this.connectionLeftEarly) return;
    this.connectionLeftEarly = true;
    this.addPenalty(
      CONNECTION_EARLY_PENALTY,
      `Left before ${hold.number} at ${hold.station}`,
      true
    );
  }

  /// The freight comes to a stand at the dock: the work of loading or
  /// unloading starts as the wagon is put alongside it, a container at a time.
  arriveAtYard(station, remaining) {
    this.stopPhase = 'stopped';
    this.waiting = 0;
    this.boarded = 0;
    this.whistle = false;
    this.whistlePending = false;
    this.dispatchLeft = 0;

    const accuracy = Math.max(0, 1 - Math.abs(remaining) / this.stopTolerance());
    const points = 120 + Math.round(80 * accuracy);
    this.score += points;
    this.onTimeCount += 1;

    const cargo = station.cargo === 'coal' ? 'Coal' : 'Containers';
    const loaded = cargo === 'Coal' ? 5 : 4;
    this.cargoWork = {
      index: this.stationIndex,
      name: station.name,
      at: station.at,
      loaded,
      done: 0,
      clock: 0,
      yard: this.yards[this.stationIndex] || null
    };
    this.cargoTotals.loaded += loaded;

    this.log.push({ label: `At the dock · ${station.name}`, points });
    this.flash(`${cargo} at the dock · working the load`, 'info');
    successTone();
    haptic('stationStop');
    // The panel of the yard crane is opened at the dock, so the driver works
    // the load by hand, or lets the crane go and the automatic crane has it.
    this.openCrane();

    // The station calls the service that has just drawn in.
    this.callStation(station);
  }

  /// One frame at the dock: the crane swings a container across, and the
  /// count on the card climbs as each one is handed over.
  updateCargo(dt) {
    const work = this.cargoWork;
    if (!work) return;

    // A container still hanging on the spreader as the train draws away with
    // the wagons is the load left there for someone else to shift, and it is
    // down against the run.
    if (
      this.craneHolding &&
      this.distance > work.at + CRANE_LEFT_DISTANCE
    ) {
      this.craneHolding = false;
      this.cargoTotals.left += 1;
      this.addPenalty(
        CRANE_LEFT,
        `Container left hanging at ${work.name}`,
        true
      );
      this.flash('A container was left hanging on the crane', 'bad');
    }

    // The train has been drawn away with the wagons still loaded, which is
    // the load left there for someone else to shift.
    if (this.distance > work.at + 20) {
      const left = work.loaded - work.done;
      this.cargoTotals.left += left;
      this.addPenalty(
        left * CARGO_LEFT,
        left === 1
          ? `Load left on the wagon at ${work.name}`
          : `${left} left on the wagons at ${work.name}`,
        true
      );
      this.clearCargo();
      this.departStation();
      return;
    }

    // The crane is taken by hand at the dock, so the automatic handover waits
    // until it is let go: nothing is swung across behind the driver's back.
    if (this.craneOpen) {
      this.updateCrane(dt);
      return;
    }

    work.clock += dt;

    // The jib swings out over the wagon and comes back for the next one.
    if (work.yard) {
      const phase = Math.min(1, work.clock / CARGO_SWING);
      work.yard.arm.rotation.y = -Math.sin(phase * Math.PI) * 1.1;
      work.yard.load.visible = true;
    }

    while (work.clock >= CARGO_SWING && work.done < work.loaded) {
      work.clock -= CARGO_SWING;
      work.done += 1;
      this.cargoTotals.done += 1;

      // The container comes off the dock's stack as it is handed over.
      if (work.yard) {
        const index = work.yard.stack.length - work.done;
        if (index >= 0) work.yard.stack[index].visible = false;
      }

      this.score += CARGO_HANDOVER;
      this.log.push({
        label: `${work.done} of ${work.loaded} at ${work.name}`,
        points: CARGO_HANDOVER
      });
      this.flash(
        `${work.done} of ${work.loaded} handed over · +${CARGO_HANDOVER}`,
        'good'
      );
      click();
      haptic('tick');
    }

    // The load is off: the wagons are ready to go, and the delivery is down
    // as it was made.
    if (work.done >= work.loaded) this.finishCargo();
  }

  /// The load is off: the wagons are ready to go and the delivery is down as
  /// it was made, whether the crane was worked by hand or by itself.
  finishCargo() {
    const work = this.cargoWork;
    if (!work) return;
    this.score += CARGO_DELIVERED;
    this.log.push({ label: `Load off at ${work.name}`, points: CARGO_DELIVERED });
    this.flash(`Load off at ${work.name} · +${CARGO_DELIVERED}`, 'good');
    successTone();
    haptic('stationStop');
    this.clearCargo();
    this.departStation();
  }

  /// The yard crane: a panel across the lower third of the picture with a
  /// swing lever and a hoist lever, so the driver swings the jib out over the
  /// wagon, lowers the spreader, lifts the container, swings it back to the
  /// stack and sets it down there, one container at a time, with the load
  /// counted as it lands. Working it cleanly is worth more than the automatic
  /// handover, and a container left hanging when the train draws away costs
  /// the run.
  openCrane() {
    if (this.craneOpen) return;
    if (!this.cargoWork) {
      this.flash('The crane is worked at a goods yard, with the wagons at the dock', 'warn');
      return;
    }
    if (this.stopPhase !== 'stopped') {
      this.flash('The crane is worked with the wagons alongside the dock', 'warn');
      return;
    }
    this.craneOpen = true;
    this.craneSwing = 0;
    this.craneHoist = 0;
    this.craneHolding = false;
    this.craneKnocked = false;
    // The desk is put down while the crane is taken, so a key held for the
    // jib does not power the train away from the dock behind the driver.
    this.keys.clear();
    this.craneKeys.clear();
    this.craneHold = { swing: 0, hoist: 0 };
    // The brake is put on while the crane is worked, so the train stands at
    // the dock rather than running away from it on the grade.
    this.setController(-1);
    this.ui.crane.classList.add('sr-shown');
    this.placeCrane();
    this.renderCrane();
    click();
    this.flash('The yard crane is yours — swing out, or let it go', 'info');
  }

  /// The crane is let go: the container on its spreader is set back on the
  /// wagon, and the automatic crane hands the rest of the load over.
  closeCrane() {
    if (!this.craneOpen) return;
    this.craneOpen = false;
    this.craneSwing = 0;
    this.craneHoist = 0;
    this.craneHolding = false;
    this.craneKnocked = false;
    this.craneKeys.clear();
    this.craneHold = { swing: 0, hoist: 0 };
    this.ui.crane.classList.remove('sr-shown');
    const work = this.cargoWork;
    if (work && work.yard) {
      work.yard.arm.rotation.y = 0;
      work.yard.load.visible = false;
      work.yard.load.position.y = -3.7;
    }
    click();
    haptic('switchClick');
    this.flash('The crane is let go — it hands the rest over', 'info');
  }

  /// One frame with the crane in hand: each lever runs on while its key or its
  /// button is held, and the crane is stood where the levers have put it.
  updateCrane(dt) {
    if (!this.cargoWork) return;
    let swing = this.craneHold.swing;
    let hoist = this.craneHold.hoist;
    if (this.craneKeys.has('ArrowLeft') || this.craneKeys.has('KeyA')) swing += 1;
    if (this.craneKeys.has('ArrowRight') || this.craneKeys.has('KeyD')) swing -= 1;
    if (this.craneKeys.has('ArrowUp') || this.craneKeys.has('KeyW')) hoist -= 1;
    if (this.craneKeys.has('ArrowDown') || this.craneKeys.has('KeyS')) hoist += 1;

    if (!swing && !hoist) return;
    this.moveCrane('swing', swing * CRANE_RATE * dt);
    this.moveCrane('hoist', hoist * CRANE_RATE * dt);
    this.placeCrane();
    this.renderCrane();
  }

  /// The swing lever: the jib swings out over the wagon and back to the
  /// stack. Swung while the container is still low, it is run against the
  /// stack standing beside the yard, which is a knock.
  swingCrane(step) {
    if (!this.craneOpen || !step) return;
    if (!this.moveCrane('swing', step)) return;
    switchClunk();
    haptic('switchClick');
    this.placeCrane();
    this.renderCrane();
  }

  /// The hoist lever: the spreader is lowered onto the wagon to lift a
  /// container off it, and lowered onto the stack to set one down on it.
  hoistCrane(step) {
    if (!this.craneOpen || !step) return;
    if (!this.moveCrane('hoist', step)) return;
    switchClunk();
    haptic('switchClick');
    this.placeCrane();
    this.renderCrane();
  }

  /// A lever moved by a nudge or held on: the jib is swung out over the
  /// wagon and back to the stack, and the spreader is lowered onto the wagon
  /// to lift a container off it and onto the stack to set one down, one at a
  /// time. A container swung across while it is still low is run into the
  /// stack, which is a knock.
  moveCrane(axis, step) {
    if (!this.craneOpen || !step) return false;
    const work = this.cargoWork;
    if (!work) return false;

    if (axis === 'swing') {
      const before = this.craneSwing || 0;
      this.craneSwing = clamp(before + step, 0, 1);
      if (this.craneSwing === before) return false;
      // A container swung across while it is still down is run into the
      // stack, which is the one way the crane is knocked.
      if (
        this.craneHolding &&
        (this.craneHoist || 0) >= CRANE_CLEAR &&
        !this.craneKnocked
      ) {
        this.craneKnocked = true;
        this.addPenalty(CRANE_KNOCK, 'Swung the container into the stack', true);
        this.flash('The container was swung into the stack', 'bad');
        haptic('impact');
        return true;
      }
      // A spreader already down at the wagon takes a container off it as the
      // jib comes out over it, so the crane is worked out, up, back and down.
      if (
        !this.craneHolding &&
        (this.craneHoist || 0) >= 0.99 &&
        this.craneSwing >= 0.88 &&
        work.done < work.loaded
      ) {
        this.takeUpLoad(work);
      }
      return true;
    }

    const before = this.craneHoist || 0;
    this.craneHoist = clamp(before + step, 0, 1);
    if (this.craneHoist === before) return false;
    // The spreader has come down to the bottom: a container is lifted off the
    // wagon there, or one is set down on the stack.
    if (this.craneHoist >= 0.99 && before < 0.99) this.setDownLoad(work);
    return true;
  }

  /// A container taken off the wagon and hung on the spreader, one at a time.
  takeUpLoad(work) {
    this.craneHolding = true;
    this.craneKnocked = false;
    switchClunk();
    haptic('switchClick');
    this.flash(
      `A container on the spreader · ${work.done} of ${work.loaded} landed`,
      'info'
    );
  }

  /// The spreader at the bottom: over the wagon it takes a container off it,
  /// over the stack it sets one down on it, and anywhere between the two it
  /// comes down against the stack.
  setDownLoad(work) {
    const swing = this.craneSwing || 0;
    const atWagon = swing >= 0.88;
    const atStack = swing <= 0.12;

    if (this.craneHolding) {
      // A container set back on the wagon it was lifted from is no harm done.
      if (atWagon) {
        this.craneHolding = false;
        this.flash('The container is set back on the wagon', 'info');
        return;
      }
      // Set down on the stack, the load is counted as it lands, and it is
      // worth the clean handover only if it was not knocked on the way.
      if (atStack && !this.craneKnocked) {
        this.landLoad(work, false);
        return;
      }
      this.landLoad(work, true);
      return;
    }

    // An empty spreader comes down on the wagon and takes a container off it.
    if (atWagon && work.done < work.loaded) {
      this.takeUpLoad(work);
      return;
    }
    this.flash(
      atStack
        ? 'The spreader is down beside the stack, with nothing on it'
        : 'The spreader is down between the wagon and the stack',
      'warn'
    );
  }

  /// A container set down on the stack: the load is counted as it lands, and
  /// one knocked on the way is worth less than the clean handover.
  landLoad(work, knocked) {
    this.craneHolding = false;
    work.done += 1;
    this.cargoTotals.done += 1;
    const points = knocked ? CRANE_KNOCKED : CRANE_HANDOVER;
    this.score += points;
    this.log.push({
      label: `${work.done} of ${work.loaded} landed at ${work.name}`,
      points
    });
    if (knocked) {
      this.flash(
        `Landed on the stack · ${work.done} of ${work.loaded} · +${CRANE_KNOCKED}`,
        'warn'
      );
      failTone();
      haptic('impact');
    } else {
      this.flash(`Landed · ${work.done} of ${work.loaded} · +${CRANE_HANDOVER}`, 'good');
      successTone();
      haptic('stationStop');
    }
    this.craneKnocked = false;
    if (work.done >= work.loaded) this.finishCargo();
  }

  /// The crane in the world beyond the cab: the jib swung out over the wagon
  /// and back to the stack, and the load riding the spreader.
  placeCrane() {
    const work = this.cargoWork;
    const yard = work ? work.yard : null;
    if (!yard) return;
    yard.arm.rotation.y = -(this.craneSwing || 0) * 1.1;
    yard.load.visible = Boolean(this.craneHolding);
    yard.load.position.y = -3.7 + (1 - (this.craneHoist || 0)) * 2.5;
  }

  /// What the panel shows: the trolley run out along the jib over the wagon
  /// and back to the stack, the spreader lowered and raised with the
  /// container on it, the wagons emptying and the stack filling, and what the
  /// driver has to do next.
  renderCrane() {
    const ui = this.ui;
    if (!ui || !ui.crane) return;
    const work = this.cargoWork;
    if (!work) return;
    const swing = this.craneSwing || 0;
    const hoist = this.craneHoist || 0;

    // The trolley runs out along the jib to the wagon and back to the stack,
    // with the spreader hanging under it and the container on the spreader.
    const across = 250 - swing * 176;
    const spreaderY = 50 + hoist * 24;
    ui.craneTrolley.setAttribute('x', String((across - 8).toFixed(1)));
    ui.craneRope.setAttribute('x1', String(across.toFixed(1)));
    ui.craneRope.setAttribute('x2', String(across.toFixed(1)));
    ui.craneRope.setAttribute('y2', String(spreaderY.toFixed(1)));
    ui.craneSpreader.setAttribute('x', String((across - 10).toFixed(1)));
    ui.craneSpreader.setAttribute('y', String(spreaderY.toFixed(1)));
    ui.craneLoad.setAttribute('x', String((across - 22).toFixed(1)));
    ui.craneLoad.setAttribute('y', String((spreaderY + 4).toFixed(1)));
    ui.craneLoad.style.display = this.craneHolding ? '' : 'none';

    // The wagons empty as the containers are lifted off them, and the stack
    // fills as each one is set down on it.
    const lifted = work.done + (this.craneHolding ? 1 : 0);
    ui.craneWagon.forEach((slot, index) => {
      slot.style.display = index < work.loaded - lifted ? '' : 'none';
    });
    ui.craneStack.forEach((slot, index) => {
      slot.setAttribute('fill', index < work.done ? '#9a6a2c' : '#2f3e51');
    });

    // The knobs show where the two levers are stood: both are harder pulled
    // the higher they stand, as a lever on a frame is.
    const knob = (value) => `calc(${Math.round(value * 100)}% - ${Math.round(value * 10)}px)`;
    ui.craneSwingKnob.style.bottom = knob(swing);
    ui.craneHoistKnob.style.bottom = knob(1 - hoist);

    ui.craneKicker.textContent = `The yard crane · ${work.name}`;
    ui.craneCount.textContent = `${work.done} of ${work.loaded} landed`;
    ui.craneNote.textContent = this.craneNote();
  }

  /// What the crane's panel tells the driver to do next, a step at a time.
  craneNote() {
    const work = this.cargoWork;
    if (!work) return '';
    const swing = this.craneSwing || 0;
    const hoist = this.craneHoist || 0;
    if (!this.craneHolding) {
      if (work.done >= work.loaded) return 'The load is off — let the crane go';
      if (swing < 0.88) return 'Swing the jib out over the wagon';
      if (hoist < 0.99) return 'Lower the spreader and lift a container off the wagon';
      return 'Raise the spreader with the container';
    }
    if (hoist >= CRANE_CLEAR) return 'Raise the container clear of the stack';
    if (swing > 0.12) return 'Swing the jib back to the stack';
    if (hoist < 0.99) return 'Lower the container onto the stack';
    return 'Set the container down on the stack';
  }

  /// The crane is put back where it stands, and the container it was
  /// carrying is taken out of the picture.
  clearCargo() {
    const work = this.cargoWork;
    if (work && work.yard) {
      work.yard.arm.rotation.y = 0;
      work.yard.load.visible = false;
      work.yard.load.position.y = -3.7;
    }
    this.cargoWork = null;
    // The crane is let go with the load, and the panel folds away with it.
    this.craneOpen = false;
    this.craneHolding = false;
    this.craneKnocked = false;
    this.craneSwing = 0;
    this.craneHoist = 0;
    this.craneKeys.clear();
    this.craneHold = { swing: 0, hoist: 0 };
    if (this.ui && this.ui.crane) this.ui.crane.classList.remove('sr-shown');
  }

  departStation() {
    this.guardWalk = null;
    if (this.guardModel) this.guardModel.visible = false;
    if (this.connection && this.stopPhase === 'stopped') {
      this.penaliseEarlyDeparture();
      this.connection = null;
    }
    this.load += this.boarded;
    this.stopPhase = 'approach';
    this.stationIndex += 1;
    this.dwell = 0;
    this.waiting = 0;
    this.boarded = 0;
    this.boardClock = 0;
    this.alightClock = 0;
    this.alighting = 0;
    this.alighted = 0;
    this.crowdReleased = true;
    this.arrivalTiming = '';
    this.arrivalKind = 'none';

    if (this.stationIndex >= STATIONS.length) {
      // Every platform has been worked: at the terminus the desk is handed to
      // the relief driver, and only then is the unit put away in the depot —
      // or, for a freight, the run is over with the last yard.
      this.beginHandover();
      return;
    }
    this.flash(`Next stop ${STATIONS[this.stationIndex].name}`, 'info');
  }

  // -------------------------------------------------------------------------
  // frame
  // -------------------------------------------------------------------------

  update(dt) {
    this.time += dt;
    // The right-away lamp burns on for a moment after the doors go shut.
    this.rightAwayClock = Math.max(0, this.rightAwayClock - dt);
    // The banker is part of the line rather than of any one camera: it stands
    // in the middle road at the foot of the bank, and is passed on the way in
    // to it from the cab as well as seen from outside.
    this.placeBanker(dt);

    // The tunnel closes the light and the sound of the line in for the few
    // seconds the unit is inside the ridge.
    const tunnel = this.landmarks.tunnel;
    const insideTunnel = this.distance > tunnel.from && this.distance < tunnel.to;
    this.tunnelFade +=
      ((insideTunnel ? 1 : 0) - this.tunnelFade) * Math.min(1, dt * 5);
    this.ambient.intensity = this.ambientBase * (1 - 0.82 * this.tunnelFade);
    this.sunLight.intensity = this.sunBase * (1 - 0.85 * this.tunnelFade);

    if (this.state === 'running') {
      // The service clock only advances while the train is in the driver's
      // hands: it stops for a pause and never runs on the title card.
      this.clock += dt;
      // The day is booked for so many hours: once the clock has run past
      // them, the event is over and the line goes on as it always does.
      if (this.event && this.eventEnd > 0 && this.serviceStart + this.clock >= this.eventEnd) {
        this.endTheDay();
      }
      this.readHeldKeys(dt);
      this.stepTrain(dt);
      // The pointwork at the throat, kept where the switch is set for the
      // run, and heard as the wheels run across it.
      for (const junction of this.junctions) {
        junction.update(dt);
        if (!junction.heard && this.distance > junction.from + 6) {
          junction.heard = true;
          switchClunk();
        }
      }
      this.updateSparks(dt);
      this.updateSteam(dt);
      this.updateRegister();
      this.updateWorld(dt);
      this.updateTutorial();
    } else if (this.state === 'crash') {
      // The last few seconds of the run: the wreck is carried on, comes to
      // rest and the line about it keeps working.
      this.updateCrash(dt);
      this.updateWorld(dt);
    } else if (this.photo.open || this.admin.open) {
      // The camera is off the train: the unit stands where it was left, and
      // the line about it carries on rather than freezing for the picture.
      // The other units run, the cars drive, the crowd walks and the signals
      // change while the camera is being flown.
      this.updateWorld(dt);
    }

    this.positionCamera(dt);
    this.cab.sync(dt, this.cabState());
    this.refreshHUD();
    this.updateMessage(dt);
  }

  /// The line about the train, which keeps working whatever the camera is
  /// doing: the other units on the road, the cars about the stations and the
  /// crossing, the crowd, the signals and the boat on the river.
  updateWorld(dt) {
    if (this.traffic) this.updateTraffic(dt);
    this.updateConnection(dt);
    this.updateGuardWalk(dt);
    if (this.freight) this.updateFreight(dt);
    this.updateBanker(dt);
    // The cars on the far bank of the river work along under the bridge.
    if (this.bridge) this.bridge.update(dt);
    // The site's lorries come and go along the road past the new district,
    // and its crane slews over the houses it is raising.
    if (this.district) this.district.update(dt);
    this.life.update(dt, this.distance);
    // The barriers are left down across the road after the train has gone
    // through: the lever on the frame was never put back for the road.
    const crossingAt = this.landmarks.crossing ? this.landmarks.crossing.at : null;
    if (
      this.life.crossingDown &&
      crossingAt !== null &&
      this.distance > crossingAt + 70 &&
      !this.crossingPunished
    ) {
      this.crossingPunished = true;
      this.addPenalty(60, 'Left the barriers down behind the train', true);
      this.flash('Left the crossing down · the road is held up behind us', 'bad');
    }
    // The crew with the plough, working their shovels along the platforms and
    // at the crossing, and leaving what they clear clear behind the train.
    if (this.ploughCrew) this.ploughCrew.update(dt, this.distance, this.crewCleared);
    // The maintenance works about the line: the excavator digs and swings, the
    // dumper runs, and the gang works about them.
    if (this.worksites) this.worksites.update(dt);
    // The bell rings at the crossing only as the train comes up to it, and
    // stops the moment the barriers are up.
    if (this.life.ringing && Math.abs(this.distance - 250) < 230) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        crossingDing();
        this.bellTimer = 1.25;
      }
    } else {
      this.bellTimer = 0;
    }
    this.updateWinter(dt);
    this.updateTelephone(dt);
    // The day's work in the fields, which goes on whatever the train is doing.
    if (this.tractors) this.tractors.update(dt);
    // The cars going round the circuit at the coast, and the aircraft leaving
    // the airport, both working whatever the railway is doing.
    if (this.circuit) this.circuit.update(dt);
    if (this.aircraft) this.aircraft.update(dt);
    this.updateRoute(dt);
    this.updateRadio(dt);
    this.crowd.update(dt);
    this.updateCargo(dt);
  }

  readHeldKeys(dt) {
    // The saloon is walked rather than driven: the desk is out of reach from
    // the aisle, so the keys step along it and turn the head.
    if (this.view === 'saloon') {
      const span = this.saloonRange || saloonSpan(this.unit);
      const forward = this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0;
      const back = this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0;
      this.saloonStep = clamp(
        this.saloonStep + (forward - back) * dt * 2.2,
        span.from,
        span.to
      );
      const turn =
        (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0) -
        (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0);
      this.chase.yaw += turn * dt * 1.1;
      this.lookTarget = 0;
      return;
    }

    const powerUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const brakeDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const lookLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const lookRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');

    if (powerUp) this.setController(this.controller + dt * 1.0);
    if (brakeDown) this.setController(this.controller - dt * 1.9);

    // The outside view's buttons work the controller exactly as the keys do.
    if (this.driveHold > 0) this.setController(this.controller + dt * 1.0);
    else if (this.driveHold < 0) this.setController(this.controller - dt * 1.9);

    this.lookTarget = (lookLeft ? 1 : 0) * 0.5 + (lookRight ? 1 : 0) * -0.5;
  }

  stepTrain(dt) {
    // The door interlock: with the doors off the closed position the unit
    // takes no power and is held where it stands, so the platform cannot be
    // left with the doors open. Only a freight has no doors to hold it.
    const interlocked = this.doorsOpen && this.working !== 'freight';
    if (interlocked && this.controller > 0.04 && !this.doorWarning) {
      this.doorWarning = true;
      this.flash('Doors open — the power is off until they are shut', 'bad');
    } else if (!interlocked) {
      this.doorWarning = false;
    }

    const power = interlocked ? 0 : Math.max(0, this.controller);
    const brake = Math.max(0, -this.controller);
    const direction = this.reverser;

    // The gradient: a climb holds the train back and a falling grade runs it
    // away, so the same controller setting does not hold the same speed twice.
    const grade = routeGrade(this.distance);
    this.grade = grade;

    // Wheelslip: opening the power from walking pace scrubs the wheels, and
    // on a wet rail they lose their grip on it altogether.
    // The rail is slippery in rain and iced over in snow, so the wheels let go
    // of it sooner on a cold day than they do on a wet one.
    const slip = this.weather.slip || 0;
    // Climbing works the power out gently from a stand instead of opening it
    // hard, so the wheels do not let go of the rail on the bank.
    this.slipping =
      !interlocked &&
      slip > 0 &&
      this.driveMode !== 'climb' &&
      !this.emergency &&
      direction !== 0 &&
      Math.abs(this.speed) < 1.6 * slip &&
      this.controller > 0.45 / slip;
    const wheelsGrip = this.slipping ? 0.26 : 1;

    // Brake fade: a brake left on down a falling grade heats up and fades, so
    // the handle has to come back to nothing before it bites again.
    if (brake > 0.05 && grade < -0.004) {
      this.brakeHeat = Math.min(1, this.brakeHeat + dt * 0.22 * brake);
    } else if (brake < 0.05) {
      this.brakeHeat = Math.max(0, this.brakeHeat - dt * 0.32);
    } else {
      this.brakeHeat = Math.max(0, this.brakeHeat - dt * 0.06);
    }
    const fade = 1 - 0.45 * this.brakeHeat;

    // The rails are the same, but a wet one gives less grip, so the brake has
    // to go on earlier and the train takes longer to pull up. The emergency
    // brake pulls harder than the service brake, and the unit's own rates are
    // what it can actually do.
    const grip =
      this.weather.brake *
      this.unit.brake *
      (this.emergency ? 1.35 : 1) *
      fade;

    // Power opened with nothing happening is never silent: the driver is told
    // which of the interlocks is holding the unit, so a train that will not
    // move is a train with a reason rather than a bug.
    if (this.powerHintClock > 0) this.powerHintClock -= dt;
    if (
      power > 0.08 &&
      Math.abs(this.speed) < 0.25 &&
      this.powerHintClock <= 0
    ) {
      this.powerHintClock = 5;
      if (this.emergency) {
        this.flash('The emergency brake is on — press EMERG to release it', 'bad');
      } else if (direction === 0) {
        this.flash('The reverser is in Off — set it to Forward', 'bad');
      } else if (this.powerCut) {
        this.flash('The power is cut — bring the handle back to nothing', 'bad');
      } else if (interlocked) {
        this.flash('Doors open — shut them to take power', 'bad');
      }
    }

    // The train rolls either way: the reverser says which way power takes it,
    // and the brake and the rolling resistance always work against whichever
    // way it is already going.
    const moving = Math.abs(this.speed) > 0.01;
    const rolling = this.speed >= 0 ? 1 : -1;

    let accel = 0;
    if (direction !== 0 && !this.emergency && !this.powerCut) {
      // An empty train is a light one: with nobody aboard it gets away from
      // a stand quicker than a loaded one. The mode the train is being
      // worked in changes how hard it pulls and how far it will coast.
      const load = this.load > 0 ? 1 : 1.12;
      // Climbing is worked out from a stand and on the bank: it pulls far
      // harder at walking pace, which is what gets a train away from a
      // complete stop on a gradient, and gives that up above the speed the
      // bank is taken at.
      const modePower =
        this.driveMode === 'speed'
          ? 1.15
          : this.driveMode === 'climb'
            ? 1.15 + 1.15 * Math.max(0, 1 - Math.abs(this.speed) / 12)
            : this.driveMode === 'eco'
              ? 0.86
              : 1;
      accel +=
        direction *
        power *
        MAX_POWER_ACCEL *
        this.unit.power *
        this.powerScale() *
        load *
        modePower *
        wheelsGrip;
    }
    if (moving) {
      accel -= rolling * brake * MAX_BRAKE_ACCEL * grip * this.brakeScale();
      const coast = this.driveMode === 'eco' ? 0.72 : 1;
      accel -= rolling * (0.02 + 0.00034 * this.speed * this.speed) * coast;
    }

    // A gradient is a real weight on a train, so it is counted for more than
    // the slope alone says. Climbing works the bank with the power held up,
    // which is what gets it over a climb the other modes cannot take.
    const gradePull = this.driveMode === 'climb' ? 1.65 : 2.2;
    accel -= 9.81 * grade * gradePull;

    // A brake on a train standing still holds it, on a hill as on the level.
    if (!moving && brake > 0.2) accel = 0;

    // The banker on the back, its weight going into the train.
    if (this.bankerRun && this.bankerRun.state === 'pushing' && direction > 0) {
      accel += BANKER_PUSH;
    }

    const next = this.speed + accel * dt;
    if (moving && brake > 0.05 && next * rolling <= 0) {
      // It has been brought to a stand rather than rolling back through it.
      this.speed = 0;
    } else if (!moving && this.driveMode === 'climb' && power > 0.05) {
      // Climbing holds the train from the first notch: it takes its weight
      // on the bank rather than running back down it while the power is
      // opened from a stand.
      this.speed = Math.max(0, next);
    } else if (!moving && Math.abs(accel) < 0.06) {
      this.speed = 0;
    } else {
      // No unit runs faster than the one the driver took on, and the mode
      // the train is worked in trims the top speed with it.
      const ceiling =
        Math.min(MAX_SPEED, this.unit.topSpeed / 2.23694) *
        (this.driveMode === 'speed'
          ? 1.08
          : this.driveMode === 'climb'
            ? 0.88
            : this.driveMode === 'eco'
              ? 0.92
              : 1);
      this.speed = clamp(next, -ceiling, ceiling);
    }

    // Held at a stand while the doors are open, whatever the bank it is on.
    if (interlocked) this.speed = 0;

    this.distance += this.speed * dt;

    // The terminus stands behind the starting point, so the unit is held at
    // it rather than running out past the buffer stops.
    if (this.distance < 0) {
      this.distance = 0;
      if (this.speed < 0) this.speed = 0;
    }

    if (this.distance > BUFFER_STOP_AT - 6) {
      this.distance = BUFFER_STOP_AT - 6;
      if (this.speed > 1.5) {
        this.speed = 0;
        this.addPenalty(150, 'Struck the buffer stops', true);
        if (this.mode !== 'drive') this.finish();
      } else {
        this.speed = 0;
      }
    }

    // How the unit is taking the curve it is in: a long body laid round a
    // bend is thrown outwards, and taken too fast it leaves the rails.
    this.checkCurve(dt);

    setRailNoise(
      ((Math.abs(this.speed) / 50) * 0.22 + (Math.abs(this.speed) > 0.2 ? 0.02 : 0)) *
        this.unit.rail *
        (1 - 0.62 * this.tunnelFade)
    );

    // The traction current: it climbs with the notch and the speed, and drops
    // to next to nothing when coasting or on the brake. Drawing more than the
    // overhead line can give for too long cuts the power off until the handle
    // is brought back.
    //
    // A steam engine draws nothing: its power is the fire and the boiler, and
    // there is no third rail or overhead wire in it to draw a current from.
    const draw = this.unit.steam
      ? 0
      : Math.max(0, this.controller) *
          this.unit.power *
          (this.driveMode === 'eco' ? 760 : this.driveMode === 'speed' ? 1040 : 900) +
        (this.controller > 0.02 ? Math.abs(this.speed) * 5 : 0);
    this.amps += (draw - this.amps) * Math.min(1, dt * 3);

    if (this.unit.steam) {
      this.overload = 0;
      this.powerCut = false;
    }

    if (!this.unit.steam && this.amps > tractionLimitFor(this.unit)) {
      this.overload += dt;
    } else if (!this.unit.steam) {
      this.overload = Math.max(0, this.overload - dt * 1.5);
    }

    if (this.unit.steam) {
      // Nothing to cut off, and nothing to restore.
    } else if (this.powerCut) {
      if (this.controller < 0.05) {
        this.powerCut = false;
        this.flash('Traction current restored', 'good');
      }
    } else if (this.overload > OVERLOAD_SECONDS) {
      this.overload = 0;
      this.powerCut = true;
      this.flash('Overload — power cut · bring the handle back', 'bad');
      haptic('spad');
    }
  }

  /// The last platform has been worked: a relief driver comes up to the cab
  /// and the driver briefs him on the run — the minutes lost, the stops still
  /// to work and what the unit is doing — before the desk is handed over. The
  /// same unit carries on, so the line is not left standing while the shift
  /// changes.
  beginHandover() {
    if (this.handover) return;

    const stations = STATIONS;
    const last = stations[stations.length - 1];
    const first = stations[0];
    // The minutes lost on the run, against the time the terminus was booked.
    const lost = Math.max(0, Math.round((this.clock - (last ? last.due : 0)) / 60));
    // The stops the relief driver has to work on the way back.
    const stops = stations.length;
    const unitWords =
      `The unit stands with the doors ${this.doorsOpen ? 'open' : 'shut'}, ` +
      `the brake ${this.controller < -0.05 ? 'on' : 'off'}, ` +
      (this.unit.steam ? 'the boiler alight' : 'the pantograph up');

    this.handover = {
      then:
        this.mode === 'service' && this.working !== 'freight'
          ? () => this.beginShunt()
          : () => this.finish()
    };

    this.ui.handoverBrief.forEach((entry) => {
      if (entry.id === 'minutes') {
        entry.row.textContent = lost > 0
          ? `The run lost ${lost} min at the stops`
          : 'The run was kept to the book, not a minute lost';
      } else if (entry.id === 'stops') {
        entry.row.textContent =
          `The ${first ? first.name : 'return'} working is ${stops} stops to work`;
      } else {
        entry.row.textContent = unitWords;
      }
    });
    this.ui.handoverCard.style.display = 'flex';
    // The unit is brought to a stand for the change of driver.
    this.setController(-1);
    this.flash('The relief driver is at the cab — press Enter to hand over', 'info');
    chime();
    haptic('tick');
  }

  /// The desk is handed over: a brief that names all three earns its point,
  /// and the relief driver takes the same unit on.
  handOverTheDesk() {
    if (!this.handover) return;
    const then = this.handover.then;
    this.handover = null;
    this.ui.handoverCard.style.display = 'none';
    this.score += 20;
    this.log.push({ label: 'Briefed the relief driver', points: 20 });
    this.flash('Desk handed over · +20', 'good');
    successTone();
    haptic('switchClick');
    click();
    then();
  }

  /// The depot shunt at Baarn: draw forward off the platform to the shunt
  /// board, then set back into the shed road and stop at the mark.
  beginShunt() {
    this.stopPhase = 'shunt';
    this.shuntStep = 'draw';
    this.flash('Put the unit away — draw forward to the board, watch the shunter', 'info');
    chime();
  }

  finishShunt() {
    this.stopPhase = 'done';
    this.score += 150;
    this.log.push({ label: 'Put away at Baarn', points: 150 });
    this.flash('Put away at Baarn · +150', 'good');
    successTone();
    haptic('stationStop');
    this.finish();
  }

  /// The speed restriction the train is running through, if any.
  currentRestriction() {
    for (const restriction of this.restrictions) {
      if (this.distance >= restriction.from && this.distance <= restriction.to) {
        return restriction;
      }
    }
    return null;
  }

  /// The other trains on the line: two running the other way down the far
  /// road, and the unit standing beyond the next signal on our own road.
  updateTraffic(dt) {
    const traffic = this.traffic;

    for (const car of traffic.passers) {
      car.distance -= 38 * dt;
      if (car.distance < -320) car.distance = ROUTE_LENGTH + 420;
      if (car.distance > ROUTE_LENGTH + 420) car.distance = -320;
    }

    const ahead = traffic.ahead;
    const guard = this.signals.find((signal) => !signal.passed);

    // The late-running train at the junction draws away down the road, and
    // catching it up is what it costs to ignore the delay.
    if (this.disruption === 'junction' && !this.junctionHit) {
      const branch = traffic.branch;
      const gap = branch.distance - this.distance;
      if (gap < 420 && gap > 20) branch.distance += 9 * dt;
      if (gap <= 20 && gap > -30) {
        this.junctionHit = true;
        this.addPenalty(200, 'Struck the train at the junction', true);
        this.speed = 0;
      }
    }

    if (!guard) {
      ahead.standing = false;
      ahead.guard = null;
    } else if (!guard.red) {
      // The signal has come off, so the unit it was holding draws away: a
      // green must never be left with a train standing beyond it.
      ahead.standing = false;
    } else if (
      guard.red &&
      this.distance < guard.at - 20 &&
      ahead.guard !== guard
    ) {
      // The signal is at danger for the unit standing beyond it.
      ahead.guard = guard;
      ahead.distance = guard.at + 130;
      ahead.standing = true;
    }

    if (!ahead.standing && ahead.guard) {
      // The signal has come off: the unit it was holding goes on ahead.
      ahead.distance += 22 * dt;
    }

    // Catching up the unit ahead is a collision, which is what the signal
    // was there to prevent in the first place.
    if (
      ahead.guard &&
      ahead.guard.passed &&
      Math.abs(this.distance - ahead.distance) < 18
    ) {
      this.beginCrash('train', {
        reason: 'Ran into the train ahead',
        point: ahead.distance - this.distance
      });
      return;
    }

    for (const car of [ahead, traffic.branch, ...traffic.passers]) {
      const gap = Math.abs(car.distance - this.distance);
      // The other units work the far road, so they are never on the rails the
      // driver is on: they are drawn until they are out of sight in the haze,
      // and a unit is watched coming up and past rather than vanishing.
      car.model.group.visible = gap < 900;

      const point = routePoint(car.distance, car.lateral);
      car.model.group.position.set(point.x, point.y, point.z);
      car.model.group.rotation.set(
        0,
        -point.theta + (car.backs ? Math.PI : 0),
        0
      );
      car.model.sync(dt, {
        speed: car.standing ? 0 : car.backs ? -30 : 22,
        headlights: true,
        glow: this.timeOfDay.headlightGlow,
        doorsOpen: false
      });
    }
  }

  /// The day's disruption, set up with the line: one thing is thrown in, and
  /// the next-stop card names it.
  setupDisruption() {
    if (this.disruption === 'esr') {
      // An emergency restriction put up in the middle of a section, in the
      // same orange boards a temporary one is marked with.
      const from = Math.random() < 0.5 ? 1450 : 2530;
      const to = from + 130;
      buildEmergencyRestriction(this.root, from, to, 20);
      this.restrictions.push({
        from,
        to,
        limit: 20,
        entered: false,
        exceeded: false
      });
      this.disruptionAt = from;
    } else if (this.disruption === 'junction') {
      // A late-running train, already off the branch and drawing away down
      // the road ahead.
      this.traffic.branch.distance = 1075;
      this.traffic.branch.standing = false;
      this.disruptionAt = 1010;
    } else {
      // The signaller puts the second signal back to danger once it is off.
      this.putBackSignal = this.signals[1];
      this.disruptionAt = this.signals[1].at;
    }
  }

  // -------------------------------------------------------------------------
  // the signaller's radio
  // -------------------------------------------------------------------------

  /// Draws the one call the signaller makes in this run: which call it is and
  /// where on the line it comes. Every service draws its own, so the box is
  /// never saying the same thing twice.
  setupRadio() {
    this.radioKind = ['platform', 'path', 'signal', 'cross'][
      Math.floor(Math.random() * 4)
    ];
    this.radioAt = 700 + Math.random() * 1500;
  }

  /// The stop ahead of the train: the platform it is standing at has already
  /// been made, so the one after it is the one the signaller is talking about.
  stopAhead() {
    const index = this.stopPhase === 'stopped' ? this.stationIndex + 1 : this.stationIndex;
    return index < STATIONS.length ? index : -1;
  }

  /// The platform a stop is worked from, which the signaller can change.
  platformOf(index) {
    const changed = this.radioPlatform;
    if (changed && changed.index === index) return changed.platform;
    return STATIONS[index].platform;
  }

  /// The signaller calls with what is happening ahead: a platform changed, a
  /// later path, a signal to be held at, or a unit to be crossed over into
  /// the depot road. The call stands on the HUD until it is answered.
  ringSignaller() {
    const ahead = this.stopAhead();
    const station = ahead >= 0 ? STATIONS[ahead] : null;
    let kind = this.radioKind;
    let text = '';

    if (kind === 'platform' && station) {
      // The platform ahead has been changed: the train is worked from the
      // other side of the island, which the next-stop card names too.
      const platform = station.platform === 1 ? 2 : 1;
      this.radioPlatform = { index: ahead, platform };
      text = `${station.name} is working from platform ${platform} today`;
    } else if (kind === 'path' && station) {
      // A later path: another unit is booked away ahead of the train.
      const hour = formatClock(this.serviceStart + Math.max(30, station.due - 120));
      text = `You have a later path at ${station.name} — the ${hour} goes first`;
    } else if (kind === 'signal') {
      // The signal ahead: the signaller says the train is to be held at it.
      const signal = this.signals.find((entry) => !entry.passed);
      if (signal) {
        const number = this.signals.indexOf(signal) + 1;
        text = `You are to be held at signal ${number}`;
      }
    }

    if (!text) {
      // A unit is being crossed over into the depot road at Baarn.
      kind = 'cross';
      const hour = formatClock(this.serviceStart + (station ? station.due : 302) + 120);
      text = `The ${hour} to Baarn is being crossed into the depot road`;
    }

    this.radio = { kind, text };
    this.radioClock = 0;
    radioCall();
    haptic('tick');
  }

  /// Answers the signaller: the call is acknowledged on the radio, which is
  /// what keeps it out of the run's record.
  answerRadio() {
    unlockAudio();
    if (this.state !== 'running') return;
    if (!this.radio) {
      click();
      this.flash('The signaller has not called', 'info');
      return;
    }

    const answered = this.radio;
    this.radio = null;
    this.radioClock = 0;
    click();
    haptic('switchClick');
    this.flash('Signaller answered', 'good');

    // A platform the signaller has changed is said at the station it is at, so
    // the platform on the card is the one the station is calling.
    if (answered && answered.kind === 'platform') {
      const ahead = this.stopAhead();
      const station = ahead >= 0 ? STATIONS[ahead] : null;
      if (station) {
        const platform = this.platformOf(ahead);
        this.say(
          `Dames en heren, het vertrek te ${station.name} gaat van spoor ${platform}.`,
          `Attention passengers, the service at ${station.name} now leaves from platform ${platform}.`
        );
      }
    }
  }

  /// The radio: the call comes once in the run, and a call that is still
  /// waiting on an answer when the time is up is a few points off the run.
  updateRadio(dt) {
    if (!this.radioKind) return;

    if (this.radio) {
      this.radioClock += dt;
      if (this.radioClock < RADIO_ANSWER_SECONDS) return;
      this.radio = null;
      this.radioClock = 0;
      this.addPenalty(
        RADIO_UNANSWERED_PENALTY,
        'Signaller’s call left unanswered',
        true
      );
      return;
    }

    if (!this.radioMade && this.distance >= this.radioAt) {
      this.radioMade = true;
      this.ringSignaller();
    }
  }

  /// The goods workings: the container set passing on the far road and the
  /// coal rake standing in the loop. Catching the rake up is a collision,
  /// which is why the signals and the next stop are read for it.
  updateFreight(dt) {
    const freight = this.freight;
    const result = freight.update(dt, this.distance, this.goodsRoad);
    setFreightNoise(result.sound);

    if (Number.isFinite(result.gap) && result.gap < 16) {
      // The rake is struck from behind: it is shunted forward by the blow and
      // the unit is brought to a stand against it.
      this.beginCrash('rake', {
        reason: 'Caught up the coal rake',
        point: result.gap
      });
      return;
    }

    // The goods horn as the container set comes past on the far road.
    const gap = Math.abs(freight.passing.distance - this.distance);
    if (!this.freightHorned && gap < 10) {
      this.freightHorned = true;
      freightHorn();
    } else if (this.freightHorned && gap > 60) {
      this.freightHorned = false;
    }
  }

  // -------------------------------------------------------------------------
  // crashes: the impact, the wreck on the ground and the debris it throws
  // -------------------------------------------------------------------------

  /// How fast the unit may be taken round the curve it is in. A train lays its
  /// whole length round a bend, so the speed that can be held through it is
  /// worked out from the radius: a sharp sweep is taken slowly, a long one
  /// quickly. Carrying too much speed into it throws the unit out of the
  /// curve, and it is off the rails.
  curveLimit(at = null) {
    const curvature = Math.abs(routeCurvature(at === null ? this.distance : at));
    if (curvature < 0.00002) return Infinity;
    const radius = 1 / curvature;
    // The lateral the body can take before it is thrown out, in metres per
    // second squared. A wet or iced rail holds it to less, and a longer
    // formation swings wider round the same bend.
    const grip = this.weather.slip ? 0.66 : 0.85;
    const length = (this.unit && this.unit.length) || 50;
    return Math.sqrt(grip * radius) * (1 + Math.min(0.16, length / 1200));
  }

  /// The tightest curve within the next stretch of line, which is what the
  /// driver has to have the speed down for before reaching it.
  curveAhead() {
    let tightest = this.curveLimit();
    for (const along of [40, 80, 130, 190, 260]) {
      tightest = Math.min(tightest, this.curveLimit(this.distance + along));
    }
    return tightest;
  }

  checkCurve(dt) {
    if (this.state !== 'running' || this.crash) return;

    const limit = this.curveLimit();
    const speed = Math.abs(this.speed);
    if (!Number.isFinite(limit)) {
      this.curveAlarm = 0;
      this.curveClock = 0;
      return;
    }

    const over = speed - limit;
    if (over <= 0) {
      this.curveAlarm = 0;
      this.curveClock = 0;
      this.curveWarned = false;
      return;
    }

    // Over the limit the body is thrown outwards, and it stays out there
    // until it goes: the further over the limit the sooner the wheels lift,
    // and a shade over it can be held for a couple of seconds.
    this.curveAlarm = Math.min(1, over / Math.max(1, limit * 0.5));
    this.curveClock += dt;

    const mph = Math.round(speed * 2.23694);
    const curveMph = Math.round(limit * 2.23694);
    if (this.curveClock > 3.2 - 2 * this.curveAlarm) {
      this.beginCrash('derail', {
        reason: `Thrown out of the curve at ${mph} mph`,
        limit: curveMph
      });
      return;
    }

    if (this.curveAlarm > 0.15 && this.curveWarned !== true) {
      this.curveWarned = true;
      speedWarning();
      haptic('awsAlert');
      this.flash(`Too fast into the curve · ${curveMph} mph is the most it will take`, 'bad');
    }
  }

  /// A collision or a derailment. The run is over, but it is not over at once:
  /// the impact is played out first — the jolt, the wreck swinging round, the
  /// debris and the dust — and the results come up when it has come to rest.
  beginCrash(kind, options = {}) {
    if (this.crash) return;

    const carried = Math.abs(this.speed);
    const weight = clamp(carried / 22, 0.25, 1);
    // The run is over, but the last few seconds of it are played out first.
    this.state = 'crash';

    this.crash = {
      kind,
      clock: 0,
      weight,
      // The speed it went in at, which is what the wreck is carried on by.
      entered: carried,
      // How far the wreck is thrown off the rails, in metres to the right of
      // the line, and how high it is off them.
      lateral: 0,
      lift: 0,
      roll: 0,
      pitch: 0,
      yaw: 0,
      slide: 0,
      // The frame it comes to rest on, and the point of the impact.
      rest: 2.4 + weight * 3.4,
      reason: options.reason || 'Collision'
    };

    // The other train is shunted by the blow: the rake ahead of the unit is
    // pushed forward, and the unit's own speed is taken by it.
    if (kind === 'rake' && this.freight) {
      this.freight.loop.distance += 2 + weight * 9;
    }

    // The driver is put outside to see it: the wreck is not a thing the cab
    // can show. The chase camera comes in close for the impact.
    if (this.view !== 'cab') this.view = 'cab';
    this.toggleView();
    this.chase.distance = Math.max(26, UNITS[this.chosenUnit].length * 0.9);
    this.chase.yaw = -0.75;
    this.chase.pitch = 0.3;
    this.keys.clear();
    this.lookTarget = 0;
    this.look = 0;

    this.speed = 0;
    this.controller = 0;
    this.doorsOpen = false;
    this.stopHorn();
    setRailNoise(0);
    setMusicMood('night');

    this.addPenalty(250, this.crash.reason, false);
    crash(0.4 + weight * 0.6);
    haptic('crash');
    this.flash(
      kind === 'derail'
        ? 'Off the rails — the unit has left the line'
        : 'Collision — the unit has run into the one ahead',
      'bad'
    );
    this.spawnDebris(weight);
  }

  /// The wreckage thrown off the front of the unit: plates and frames of the
  /// body, thrown forward and out, turning over and coming down on the ballast.
  spawnDebris(weight) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.6, metalness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.85 });
    const painted = new THREE.MeshStandardMaterial({
      color: (this.unit && this.unit.livery && this.unit.livery.body) || '#f0c00d',
      roughness: 0.6
    });
    const materials = [steel, dark, painted];

    // The nose of the unit as it stands on the line, which is where the
    // wreckage comes from and where it falls.
    this.train.group.updateMatrixWorld();
    const nose = new THREE.Vector3(0, 1.4, -1.6);
    this.train.group.localToWorld(nose);

    const count = Math.round(10 + weight * 20);
    for (let i = 0; i < count; i++) {
      const size = 0.25 + Math.random() * 0.75;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, size * (0.3 + Math.random()), size * (0.6 + Math.random())),
        materials[i % materials.length]
      );
      // Thrown from the nose, forward and out to either side.
      const throwOut = (Math.random() - 0.5) * 2;
      mesh.position.set(
        nose.x + (Math.random() - 0.5) * 2.4,
        nose.y + Math.random() * 2.2,
        nose.z - Math.random() * 3
      );
      this.root.add(mesh);
      this.debris.push({
        mesh,
        vx: throwOut * (3 + weight * 8),
        vy: 2 + Math.random() * (3 + weight * 6),
        vz: -(2 + Math.random() * (4 + weight * 12)),
        spinX: (Math.random() - 0.5) * 12,
        spinY: (Math.random() - 0.5) * 12,
        spinZ: (Math.random() - 0.5) * 12,
        life: 0
      });
    }

    // The dust and the steam off the wreck, which settles over the line.
    const dustMaterial = new THREE.MeshBasicMaterial({
      color: 0xcfc9bd,
      transparent: true,
      opacity: 0.6,
      depthWrite: false
    });
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), dustMaterial.clone());
      puff.position.set(
        nose.x + (Math.random() - 0.5) * 4,
        nose.y + Math.random() * 1.6,
        nose.z - Math.random() * 4
      );
      this.root.add(puff);
      this.debris.push({
        mesh: puff,
        vx: (Math.random() - 0.5) * 3,
        vy: 0.6 + Math.random() * 1.2,
        vz: -(0.6 + Math.random() * 2),
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        drift: 0.9 + Math.random(),
        life: 0
      });
    }
  }

  /// One frame of the wreck: it is carried on off the rails, thrown outwards
  /// and down, rolls onto its side and slides to a stand, while the debris
  /// falls out of the air around it.
  updateCrash(dt) {
    const crashState = this.crash;
    if (!crashState) return;

    const t = (crashState.clock += dt);
    const weight = crashState.weight;

    // The jolt: the frame is thrown back and up on the impact and settles.
    const jolt = Math.max(0, 1 - t / 0.35);
    crashState.pitch = -0.16 * weight * jolt + Math.sin(t * 9) * 0.05 * weight * jolt;
    crashState.lift = Math.sin(Math.min(1, t / 0.9) * Math.PI) * 0.35 * weight;

    if (crashState.kind === 'derail') {
      // Out of the curve: the unit is carried on along the ground beside the
      // rails, rolling over as it goes and coming to rest on its side.
      const run = Math.min(1, t / crashState.rest);
      const ease = 1 - Math.pow(1 - run, 2);
      const side = Math.sign(routeCurvature(this.distance)) || 1;
      crashState.lateral = side * (1.4 + crashState.entered * 0.28) * ease;
      crashState.slide = crashState.entered * crashState.rest * 0.4 * ease;
      crashState.roll = -side * 0.85 * Math.min(1, (t / crashState.rest) * 1.4) * weight;
      crashState.yaw = side * 0.22 * ease;
      // The wheels dig in and it drops off the ballast as it turns over.
      crashState.lift -= 0.18 * ease;
    } else {
      // A collision: the unit is stopped by what it has hit, its nose lifted
      // and the frames skewed round by the blow.
      const run = Math.min(1, t / crashState.rest);
      const ease = 1 - Math.pow(1 - run, 2);
      crashState.slide = -0.4 * ease;
      crashState.lateral = (Math.random() - 0.5) * 0.02 * weight;
      crashState.roll = 0.1 * Math.sin(t * 6) * Math.max(0, 1 - run) * weight;
      crashState.yaw = 0.12 * weight * Math.sin(t * 5) * Math.max(0, 1 - run);
    }

    // The debris: thrown, turned over and brought down by the ground.
    for (const bit of this.debris) {
      bit.life += dt;
      bit.vy -= 9.81 * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y += bit.vy * dt;
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.rotation.x += bit.spinX * dt;
      bit.mesh.rotation.y += bit.spinY * dt;
      bit.mesh.rotation.z += bit.spinZ * dt;

      // The ballast under it: a plate comes down and stays where it lands.
      const floor = bit.mesh.geometry && bit.mesh.geometry.type === 'SphereGeometry' ? 0.8 : 0.08;
      if (bit.mesh.position.y < floor) {
        bit.mesh.position.y = floor;
        bit.vy *= -0.28;
        bit.vx *= 0.62;
        bit.vz *= 0.62;
        bit.spinX *= 0.5;
        bit.spinY *= 0.5;
        bit.spinZ *= 0.5;
      }

      // The dust swells and fades away rather than falling.
      if (bit.drift) {
        bit.vy = 0.4;
        bit.mesh.scale.setScalar(1 + bit.life * bit.drift * 1.6);
        bit.mesh.material.opacity = Math.max(0, 0.5 - bit.life * 0.22);
      }
    }

    // The run is closed once the wreck has come to rest.
    if (t > crashState.rest + 1.1) {
      this.speed = 0;
      this.finish();
    }
  }

  /// The debris and the dust of the last crash, cleared away when the scene is
  /// left or a new run started.
  clearDebris() {
    for (const bit of this.debris) {
      bit.mesh.removeFromParent();
      if (bit.mesh.geometry) bit.mesh.geometry.dispose();
      if (bit.mesh.material) bit.mesh.material.dispose();
    }
    this.debris.length = 0;
    this.crash = null;
  }

  // -------------------------------------------------------------------------
  // the ground frame at a goods yard
  // -------------------------------------------------------------------------

  /// The yard being worked toward, and the state of its points. The frame is
  /// a thing of the yard, so each one keeps its own road.
  yardAhead() {
    if (this.working !== 'freight') return -1;
    const index = this.stationIndex;
    return this.yards[index] ? index : -1;
  }

  /// The frame is opened from the cab, but its levers can only be reached
  /// while the train stands beside it: the driver walks to the points before
  /// drawing into the yard.
  atGroundFrame(index) {
    const yard = this.yards[index];
    if (!yard) return false;
    return (
      Math.abs(this.distance - yard.pointsAt) <= 40 && Math.abs(this.speed) < 0.08
    );
  }

  openGroundFrame() {
    if (this.state !== 'running' || this.groundFrameOpen) return;
    // The frame is a card of its own, so the crane is let go before it is
    // opened rather than left standing behind the card with no way back.
    if (this.craneOpen) this.closeCrane();
    const index = this.yardAhead();
    if (index < 0) {
      this.flash('There is no yard to work on this service', 'bad');
      return;
    }
    this.groundFrameOpen = true;
    this.groundFrameYard = index;
    this.ui.groundFrameCard.style.display = 'flex';
    this.renderGroundFrame();
    click();
  }

  closeGroundFrame() {
    if (!this.groundFrameOpen) return;
    this.groundFrameOpen = false;
    this.groundFrameYard = -1;
    this.ui.groundFrameCard.style.display = 'none';
    click();
  }

  /// A lever on the frame: the running line, which takes the train past the
  /// yard, or the dock road, which lets it be drawn in.
  pullYardLever(road) {
    if (!this.groundFrameOpen) return;
    const index = this.groundFrameYard;
    const yard = this.yards[index];
    if (!yard) return;

    if (!this.atGroundFrame(index)) {
      this.flash('Stop beside the ground frame to work the points', 'bad');
      this.renderGroundFrame();
      return;
    }
    if (this.yardPoints[index] === road) {
      this.renderGroundFrame();
      return;
    }

    this.yardPoints[index] = road;
    // The levers on the frame itself stand to show which way the road lies.
    yard.levers.forEach((lever, slot) => {
      lever.rotation.x = (slot === 0) === (road === 'running') ? -0.6 : 0.6;
    });
    switchClunk();
    haptic('switchClick');
    this.flash(
      road === 'dock'
        ? 'The points are lying for the dock road'
        : 'The points are lying for the running line',
      road === 'dock' ? 'good' : 'info'
    );
    this.renderGroundFrame();
  }

  /// The small card: the running line straight through, the yard road
  /// trailing off it, and a lever for either road.
  renderGroundFrame() {
    const ui = this.ui;
    const index = this.groundFrameYard;
    const yard = this.yards[index];
    const road = this.yardPoints[index] || 'running';
    const ns = 'http://www.w3.org/2000/svg';
    ui.groundFrameSvg.replaceChildren();
    const add = (tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) {
        node.setAttribute(key, String(value));
      }
      if (text !== undefined) node.textContent = text;
      ui.groundFrameSvg.appendChild(node);
      return node;
    };

    // The running line, with the points at its throat and the road into the
    // yard trailing away below it.
    add('line', { x1: 2, y1: 10, x2: 98, y2: 10, stroke: '#9fb6cc', 'stroke-width': 1.4 });
    add('line', { x1: 2, y1: 27, x2: 98, y2: 27, stroke: '#7f97b4', 'stroke-width': 1.2 });
    // The blade lies straight on the running line when normal, and trails
    // down onto the dock road when it is pulled for the yard.
    add('line', {
      x1: 26,
      y1: 10,
      x2: road === 'dock' ? 58 : 50,
      y2: road === 'dock' ? 27 : 10,
      stroke: '#ffd98a',
      'stroke-width': 2.2
    });
    add('circle', { cx: 26, cy: 10, r: 1.8, fill: '#ffb020' });
    add('text', { x: 75, y: 7, fill: '#93a9c0', 'font-size': 3.4, 'text-anchor': 'middle' }, 'running line');
    add('text', { x: 76, y: 24, fill: '#93a9c0', 'font-size': 3.4, 'text-anchor': 'middle' }, yard ? 'dock road' : 'yard road');
    add(
      'text',
      { x: 29, y: 16, fill: '#ffd98a', 'font-size': 3.4, 'text-anchor': 'middle' },
      road === 'dock' ? 'set for the yard' : 'normal'
    );

    ui.groundFrameLevers.replaceChildren();
    const lever = (label, value, on) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `sr-box-lever${on ? ' sr-box-lever-on' : ''}`;
      const number = document.createElement('span');
      number.className = 'sr-box-lever-number';
      number.textContent = value === 'running' ? '1' : '2';
      const text = document.createElement('span');
      text.className = 'sr-box-lever-label';
      text.textContent = label;
      button.append(number, text);
      button.addEventListener('click', () => this.pullYardLever(value));
      ui.groundFrameLevers.append(button);
    };
    lever('Running line', 'running', road === 'running');
    lever('Dock road', 'dock', road === 'dock');

    const near = this.atGroundFrame(index);
    const distance = yard
      ? Math.round(Math.abs(this.distance - yard.pointsAt))
      : 0;
    ui.groundFrameNote.textContent = !near
      ? `The points are ${distance} m away — bring the train to a stand beside the frame to work them.`
      : road === 'dock'
        ? 'The road is lying for the dock — you may draw into the yard.'
        : 'The road is normal — the train will be taken past the yard.';
  }

  /// The right-away, as the lamp beside the speedometer shows it: green once
  /// the platform is worked, the crowd is aboard, the doors are shut, any
  /// connection has been kept and the guard is back on the train; amber while he
  /// is out walking the train with the words he is walking; and out at the
  /// terminus. It follows the same rules as the guard's key, so it can never say
  /// go where the whistle would refuse.
  rightAwayState() {
    if (this.state !== 'running') return { state: 'out', words: '' };

    // The right-away given as the doors were shut at a worked platform: the
    // lamp says go while the train draws away from it.
    if (this.rightAwayClock > 0) return { state: 'green', words: 'Right-away' };

    // The guard out on the platform, walking the length of the train: the lamp
    // shows amber with the words he is walking.
    if (this.guardWalk && !this.guardWalk.done) {
      return { state: 'amber', words: this.guardNote() };
    }

    // At the terminus the right-away is given up for the day.
    const atTerminus = this.stationIndex >= STATIONS.length - 1;
    if (atTerminus && this.stopPhase !== 'dispatch') {
      return { state: 'out', words: 'Terminus' };
    }

    // The platform is worked, whether the train is still standing at it or is
    // drawing away with the right-away already given.
    if (this.stopPhase !== 'stopped' && this.stopPhase !== 'dispatch') {
      return { state: 'out', words: 'No platform' };
    }
    if (!this.connectionCleared()) {
      return { state: 'out', words: 'Holding for the connection' };
    }
    if (!this.guardAboard()) {
      return { state: 'out', words: 'The guard is out on the platform' };
    }
    // A busy platform is walked before the right-away is given: green before
    // the guard has been down the train would say go too soon.
    const atStation = STATIONS[this.stationIndex];
    if (
      !this.guardWalk &&
      this.mode === 'service' &&
      atStation &&
      (atStation.waiting || 0) >= GUARD_WALK_CROWD
    ) {
      return { state: 'out', words: 'The guard walks the train first' };
    }
    if (this.doorsOpen) return { state: 'out', words: 'Doors open' };
    if (this.waiting > this.boarded) {
      return { state: 'out', words: `Boarding ${this.boarded} of ${this.waiting}` };
    }
    return { state: 'green', words: 'Right-away' };
  }


  /// The signal the cab desk shows: the next colour-light signal the train is
  /// coming up to, with the board's number, so the driver reads what is coming
  /// without leaning to the window. It follows the signal the train is actually
  /// approaching rather than a fixed list.
  nextSignal() {
    for (let index = 0; index < this.signals.length; index++) {
      const signal = this.signals[index];
      // Only the signal ahead: one the train has already come past is behind it,
      // whether or not it was marked as passed.
      if (signal.passed || signal.at <= this.distance) continue;
      return { index, number: index + 1, signal };
    }
    return null;
  }

  /// The aspect the lamp on the desk shows for the next signal: amber while a
  /// distant board is at caution before the signal itself is in sight, green the
  /// moment the signal comes off, and red when the train has been brought up at
  /// a signal at danger.
  signalAspect(ahead) {
    if (!ahead) return 'none';
    if (!ahead.signal.red) return 'green';
    const remaining = ahead.signal.at - this.distance;
    return remaining <= 8 ? 'red' : remaining <= DISTANT_OFFSET ? 'amber' : 'dark';
  }

  // -------------------------------------------------------------------------
  // the banker: the engine that pushes a heavy train up the ridge
  // -------------------------------------------------------------------------

  /// The bank the banker works: the longest climb on the line, read from the
  /// grade the railway is actually laid at, so the engine stands at the foot
  /// of the real climb rather than at a figure picked by hand.
  findBank() {
    let best = null;
    let start = -1;
    for (let at = 260; at <= ROUTE_LENGTH - 200; at += 10) {
      const climbing = routeGrade(at) > 0.006;
      if (climbing && start < 0) start = at;
      const last = at >= ROUTE_LENGTH - 210;
      if ((!climbing || last) && start >= 0) {
        const end = at;
        if (end - start > 140 && (!best || end - start > best.top - best.foot)) {
          best = { foot: start, top: end };
        }
        start = -1;
      }
    }
    return best;
  }

  /// Whether the train needs banking: a formation of two units is twice the
  /// weight, and a wet, greasy or iced rail will not hold the wheels of even
  /// a single one.
  needsBanker() {
    return Boolean(this.bankerRun) && (this.multiple || (this.weather.slip || 0) > 0);
  }

  /// The banker: it waits at the foot of the bank, comes out behind the train
  /// as it goes into the climb, pushes for the length of it and drops off at
  /// the top with a whistle, setting back down the line as the train draws
  /// away.
  updateBanker(dt) {
    const banker = this.bankerRun;
    if (!banker) return;

    // The tail of the formation, which is what the banker buffers up to. The
    // unit's nose stands 2.8 m ahead of the driving position, so the tail is
    // that much further back than the length alone.
    const tail = this.distance + 2.8 - this.formationLength();

    if (banker.state === 'waiting') {
      banker.speed = 0;
      // It comes out once the tail of the train has drawn past it and the
      // train is going into the bank.
      if (
        this.state === 'running' &&
        this.needsBanker() &&
        this.distance > banker.foot - 220 &&
        this.distance < banker.top - 40 &&
        tail > banker.standAt + 8
      ) {
        banker.state = 'coming';
        banker.gap = 30;
        this.flash('The banker is coming up behind us', 'info');
        click();
      }
    } else if (banker.state === 'coming') {
      // It draws out of the siding and comes up to the tail of the train.
      banker.lateral += (0 - banker.lateral) * Math.min(1, dt * 2.4);
      banker.gap = Math.max(1.2, banker.gap - dt * 11);
      banker.speed = Math.max(Math.abs(this.speed), 7);
      if (banker.gap <= 1.2) {
        banker.state = 'pushing';
        banker.lateral = 0;
        switchClunk();
        haptic('impact');
        this.flash('Banker on the back · pushing up the ridge', 'good');
      }
    } else if (banker.state === 'pushing') {
      banker.gap = 1.2;
      banker.lateral = 0;
      banker.speed = this.speed;
      // Its exhaust, heard in the cab behind the train.
      banker.smoke += dt;
      if (banker.smoke > 0.5 && this.state === 'running') {
        banker.smoke = 0;
        chuff(0.045);
      }
      if (this.distance > banker.top - 8) {
        banker.state = 'released';
        banker.speed = Math.abs(this.speed);
        freightHorn();
        haptic('hornBlast');
        this.flash('Banker off at the top of the bank — thanks, driver', 'info');
      }
    } else if (banker.state === 'released') {
      // Set back: it runs on a little, comes to a stand, and the train draws
      // away up the line from it.
      banker.speed = Math.max(0, banker.speed - dt * 2.6);
      banker.distance += banker.speed * dt;
      if (this.distance - banker.distance > 320) banker.state = 'gone';
    }

    // Where it stands on the line: in the middle road while it waits, and on
    // the train's own tail once it is on the back.
    if (banker.state === 'waiting') {
      banker.distance = banker.standAt;
      banker.lateral = BANKER_LATERAL;
    } else if (banker.state === 'coming' || banker.state === 'pushing') {
      banker.distance = tail - banker.gap - BANKER_LENGTH / 2;
    }
  }

  /// The banker as it is drawn: standing in the middle road, coming up behind
  /// the train or pushing on the back of it. It is always in the picture,
  /// since the driver passes it on the way in to the bank.
  placeBanker(dt) {
    const banker = this.bankerRun;
    if (!banker) return;

    const point = routePoint(
      Math.max(2, Math.min(ROUTE_LENGTH - 2, banker.distance)),
      banker.lateral
    );
    banker.model.group.position.set(point.x, point.y, point.z);
    banker.model.group.rotation.order = 'YXZ';
    banker.model.group.rotation.set(
      Math.atan(routeGrade(banker.distance)),
      -point.theta,
      0
    );
    banker.model.sync(dt, {
      speed: banker.state === 'waiting' ? 0 : banker.speed,
      pushing: banker.state === 'pushing'
    });
    banker.model.group.visible = banker.state !== 'gone';
  }

  /// The steam engine's own working: four beats of exhaust to a turn of the
  /// driving wheels, heard in the cab and seen as a puff at the chimney, and
  /// the fire in the box, which is worked up as the regulator is opened.
  updateSteam(dt) {
    if (!this.unit || !this.unit.steam) {
      this.steamLevel = 0;
      this.fireGlow = 0;
      return;
    }

    const speed = Math.abs(this.speed);
    const regulator = Math.max(0, this.controller);
    this.steamLevel = regulator * (0.45 + Math.min(0.55, speed / 16));
    this.fireGlow = 0.45 + regulator * 0.55;

    if (this.state !== 'running') return;

    this.chuffClock += dt;
    const beats = (speed / (2 * Math.PI * 0.82)) * 4;
    const before = Math.floor(this.chuffPhase);
    this.chuffPhase += beats * dt;
    // The beat is heard as often as it happens, but never faster than the ear
    // can take it apart.
    if (Math.floor(this.chuffPhase) !== before && this.chuffClock > 0.09) {
      this.chuffClock = 0;
      chuff(0.05 + regulator * 0.07);
    }
  }

  /// The spark at the pantograph: it shows when the power is opened hard,
  /// brighter under rain, snow and leaf fall, flickers rather than burning
  /// steadily, and flashes at each neutral section where the wire meets the
  /// pantograph again. It is only in the picture in the outside view.
  updateSparks(dt) {
    // A steam engine has no pantograph on the wire: there is nothing to
    // spark and no neutral section to pass.
    if (this.unit.steam) {
      this.sparkLevel = 0;
      return;
    }
    const wet =
      this.weather.id === 'rain' ||
      this.weather.id === 'snow' ||
      this.weather.id === 'leaf';
    const hard =
      this.controller > 0.55 && !this.powerCut && Math.abs(this.speed) > 1;

    this.sparkClock += dt;
    let spark = hard ? (wet ? 1 : 0.6) : 0;
    if (spark > 0) {
      spark *= 0.55 + 0.45 * Math.abs(Math.sin(this.sparkClock * 17));
    }

    // A neutral section: the wire meets the pantograph again in a flash.
    for (const section of this.neutralSections) {
      if (section.done || this.distance < section.at - 3) continue;
      section.done = true;
      this.neutralFlash = 0.9;
      sparkCrackle();
    }
    if (this.neutralFlash > 0) {
      this.neutralFlash = Math.max(0, this.neutralFlash - dt * 2.2);
      spark = Math.max(spark, this.neutralFlash);
    }

    // The crackle, now and then, while the unit is drawing hard.
    if (this.sparkCrackleTimer > 0) this.sparkCrackleTimer -= dt;
    if (hard && this.sparkCrackleTimer <= 0) {
      sparkCrackle();
      this.sparkCrackleTimer = 0.9 + Math.random() * 1.6;
    }

    this.sparkLevel = spark;
  }

  /// The winter: the plough takes the drifts out of the four-foot as the
  /// unit goes through them, and the pointwork at the throat is frozen until
  /// the ice is worked off it.
  updateWinter(dt) {
    if (this.ploughWork) {
      this.ploughWork.update(this.distance);
      const drift = this.ploughWork.ahead(this.distance);
      if (drift && !drift.hit && this.distance > drift.at - 2.5) {
        drift.hit = true;
        // The plough throws the drift aside: a jolt through the unit and a
        // few points off the run.
        this.speed *= 0.45;
        this.addPenalty(30, 'Drove into a drift', true);
        this.flash('The plough takes a drift · the four-foot is clear', 'warn');
        haptic('impact');
        failTone();
      }
    }

    // The points are frozen: the road cannot be worked and the unit is held
    // at them until the ice is off.
    if (!this.pointsFrozen) return;
    for (const junction of this.junctions) {
      if (this.distance < junction.from - 10 || this.distance > junction.to) continue;
      this.distance = junction.from - 10;
      this.speed = 0;
      if (!this.frozenWarned) {
        this.frozenWarned = true;
        this.flash('The points are frozen — K works the ice off them', 'bad');
        failTone();
        haptic('spad');
      }
    }
  }

  /// The ice is worked off the pointwork: the blades answer again and the
  /// road is made for the unit.
  workThePoints() {
    if (!this.pointsFrozen) return;
    this.pointsFrozen = false;
    this.frozenWarned = false;
    for (const junction of this.junctions) junction.workFree();
    switchClunk();
    haptic('impact');
    this.score += 20;
    this.log.push({ label: 'Worked the ice off the points', points: 20 });
    this.flash('The points are worked free · +20', 'good');
    successTone();
  }

  updateRoute(dt) {
    // A signal held by hand from the box keeps the aspect it was set to.
    this.signals.forEach((signal, index) => {
      if (!this.boxHolds.has(index)) return;
      signal.red = this.boxHolds.get(index) === 'danger';
    });
    for (const signal of this.signals) {
      const remaining = signal.at - this.distance;

      if (!signal.awsFired && remaining < 130 && remaining > 0) {
        signal.awsFired = true;
        this.raiseAWS();
      }

      if (!signal.passed && remaining <= 0) {
        if (signal.red) {
          // A red is not passed: the train is brought up at the signal, and
          // the driver has to take it on again once the signal comes off.
          this.distance = signal.at - 1;
          this.speed = 0;
          this.controller = -1;
          this.emergency = true;
          if (!signal.tripped) {
            signal.tripped = true;
            this.addPenalty(80, 'Passed a signal at danger', true);
            haptic('spad');
            this.flash('SPAD — stopped at the signal · X to release', 'bad');
          }
          break;
        }
        signal.passed = true;
      }

      if (signal.red && !signal.passed && !signal.putBack) {
        if (remaining < SIGNAL_CLEAR_RANGE && this.speed <= SIGNAL_CLEAR_SPEED) {
          signal.clearTimer += dt;
          if (signal.clearTimer > 1.1) {
            this.setSignal(signal, false);
            this.tutorialSignalCleared = true;
            this.flash('Signal cleared — proceed', 'good');
          }
        } else {
          signal.clearTimer = 0;
        }
      }
    }

    // Distant boards repeat the signal ahead, so the driver reads the board
    // on the way up to it rather than the signal itself. Passing one that is
    // at caution at speed is what costs, once for each board.
    for (let i = 0; i < this.distants.length; i++) {
      const distant = this.distants[i];
      const signal = this.signals[i];
      const caution = signal.red;
      if (distant.caution !== caution) this.setDistant(distant, caution);

      if (!distant.passed && this.distance >= distant.at) {
        distant.passed = true;
        if (caution && this.speed > DISTANT_APPROACH_MAX) {
          this.addPenalty(DISTANT_PENALTY, 'Passed a distant at caution at speed', true);
        }
      }
    }

    // The signaller putting a signal back: it drops to danger again once the
    // driver has already seen it come off, and it is a few seconds before it
    // can be cleared a second time.
    const putBack = this.putBackSignal;
    if (putBack) {
      if (!this.putBackDone) {
        const remaining = putBack.at - this.distance;
        if (!putBack.red && remaining < 300 && remaining > 40) {
          this.setSignal(putBack, true);
          putBack.putBack = true;
          this.putBackDone = true;
          this.putBackHold = 5;
          this.flash('Signal put back to danger', 'warn');
          haptic('awsAlert');
        }
      } else if (this.putBackHold > 0) {
        this.putBackHold -= dt;
        if (this.putBackHold <= 0) {
          putBack.putBack = false;
          this.flash('The signal is working again', 'good');
        }
      }
    }

    if (this.awsPending) {
      this.awsTimer -= dt;
      if (this.awsTimer <= 0) {
        // The AWS was not answered: the brake comes on by itself, and the
        // driver has to release it and take the train on again.
        this.awsPending = false;
        this.addPenalty(25, 'AWS not acknowledged', true);
        this.emergency = true;
        this.controller = -1;
        haptic('spad');
        this.flash('AWS not answered — emergency brake applied · EMERG releases it', 'bad');
      }
    }

    // Lineside speed restrictions: the limit in force over this piece of line,
    // and what it costs to carry on through one regardless.
    const mph = this.speed * 2.23694;
    const restriction = this.currentRestriction();
    this.limit = restriction ? restriction.limit : 0;
    this.overLimit = restriction ? mph > restriction.limit + SPEED_LIMIT_GRACE : false;

    // The one beep the cab sounds while driving: it goes when the train is
    // more than five kilometres an hour over the limit in force.
    const overKmh = restriction
      ? (mph - restriction.limit) * 1.60934
      : 0;
    if (restriction && overKmh > 5) {
      this.speedWarnTimer -= dt;
      if (this.speedWarnTimer <= 0) {
        speedWarning();
        this.speedWarnTimer = 2.2;
      }
    } else {
      this.speedWarnTimer = 0;
    }

    for (const entry of this.restrictions) {
      if (!entry.entered && this.distance >= entry.from) {
        entry.entered = true;
        if (this.distance <= entry.to) {
          this.flash(`Speed restriction ${entry.limit} mph`, 'warn');
        }
      }
      if (entry.exceeded || !entry.entered) continue;
      if (this.distance > entry.to) continue;
      if (mph > entry.limit + SPEED_LIMIT_GRACE) {
        entry.exceeded = true;
        this.addPenalty(
          OVERSPEED_PENALTY,
          `Exceeded the ${entry.limit} mph restriction`,
          true
        );
      }
    }

    if (this.doorsOpen && this.stopPhase === 'stopped') {
      this.dwell += dt;

      // The right order: those on the train get off first, and only then is
      // the crowd on the platform let through the doors.
      if (!this.crowdReleased) {
        this.alightClock = Math.min(
          this.alighting,
          this.alightClock + dt
        );
        const share = this.alighting > 0
          ? this.alightClock / this.alighting
          : 1;
        this.alighted = Math.round(this.load * share);

        if (this.alightClock >= this.alighting) {
          this.crowdReleased = true;
          this.alighted = this.load;
          const station = STATIONS[this.stationIndex];
          // Now the crowd walks to the open doorways and goes through them,
          // wherever along the platform the train has come to a stand.
          this.crowd.openDoors(
            this.stationIndex,
            station ? this.distance - station.at : 0
          );
          this.flash(
            this.load > 0
              ? `${this.load} off — now the platform boards`
              : 'Now boarding — the platform is walking to the doors',
            'info'
          );
        }
      } else if (this.boarded < this.waiting) {
        // They come aboard a passenger at a time while the doors are open:
        // each walks across the platform to the doorway, so the wait is the
        // size of the crowd, not a fixed pause.
        this.boarded = this.crowd.boarded(this.stationIndex);
        if (this.boarded >= this.waiting) {
          this.flash(`All ${this.waiting} aboard — close the doors`, 'good');
          haptic('doorChime');
          // A busy platform is one the guard walks before the right-away.
          const station = STATIONS[this.stationIndex];
          if (station && (station.waiting || 0) >= GUARD_WALK_CROWD) {
            this.startGuardWalk(station);
          }
        }
      }
    }

    // The guard's dispatch: the chime rings as the doors meet, the right-away
    // comes with the end of it, and a train that moves before then has not
    // waited for it.
    if (this.stopPhase === 'dispatch') {
      this.dispatchLeft -= dt;

      if (this.dispatchLeft > 0 && Math.abs(this.speed) > 0.1) {
        this.dispatchLeft = 0;
        this.whistlePending = false;
        this.addPenalty(50, 'Pulled away before the right-away', true);
      }

      if (this.dispatchLeft <= 0) {
        const station = STATIONS[this.stationIndex];
        if (this.whistlePending && station) {
          this.score += 60;
          this.log.push({
            label: `Clean dispatch at ${station.name}`,
            points: 60
          });
          this.flash('Clean dispatch · +60', 'good');
        }
        this.whistlePending = false;
        this.departStation();
        return;
      }
    }

    // The shunt at Baarn: forward to the board, then back into the shed.
    if (this.stopPhase === 'shunt') {
      const depot = this.depot;
      const standing = Math.abs(this.speed) < 0.08;

      // The shunter waves the unit back to the mark, faster as it comes in.
      if (depot.shunter) {
        const close = Math.max(
          0,
          1 - Math.abs(depot.markAt - this.distance) / 60
        );
        depot.shunter.arm.rotation.z =
          -1.1 + Math.sin(this.time * (4 + close * 5)) * (0.4 + close * 0.35);
      }

      if (this.shuntStep === 'draw') {
        if (standing && Math.abs(this.distance - depot.boardAt) <= this.stopTolerance()) {
          this.shuntStep = 'setback';
          this.flash('Set back and stop where the shunter waves you', 'info');
          chime();
        }
      } else if (standing && Math.abs(this.distance - depot.markAt) <= this.stopTolerance()) {
        this.finishShunt();
        return;
      }

      // The buffer stops at the back of the shed road are left alone.
      if (this.distance < depot.bufferAt + 5) {
        this.distance = depot.bufferAt + 5;
        if (this.speed < -1.5) {
          this.speed = 0;
          this.addPenalty(150, 'Struck the depot buffer stops', true);
        } else {
          this.speed = 0;
        }
      }
      return;
    }

    const station = STATIONS[this.stationIndex];
    if (!station) return;

    const remaining = station.at - this.distance;
    // A freight can only take the dock road if the ground frame has been
    // worked for it. With the points lying normal the train is taken past the
    // yard and the load is left on the wagon.
    const yardIndex = this.stationIndex;
    const road =
      this.working === 'freight' ? this.yardPoints[yardIndex] || 'running' : null;
    const dockReady = road === 'dock';

    if (
      this.stopPhase === 'approach' &&
      this.speed >= 0 &&
      this.speed < 0.08 &&
      // A stand anywhere beside the platform is a stop: the tighter marks
      // only change the score, and one door at the platform is enough to
      // work the station. A freight has to be put at the dock itself, since
      // stopping short leaves the load on the wagon.
      ((this.working === 'freight' && dockReady && Math.abs(remaining) <= STOP_TOLERANCE) ||
        (this.working !== 'freight' &&
          (Math.abs(remaining) <= STOP_TOLERANCE || this.doorsOnPlatform(station))))
    ) {
      this.arriveAtStation(station, remaining);
    } else if (
      this.working === 'freight' &&
      !dockReady &&
      this.stopPhase === 'approach' &&
      this.distance > station.at - 32 &&
      this.distance < station.at + 8
    ) {
      // The points are lying for the running line, so the train is carried
      // past the yard rather than into it: the load stays on the wagon and
      // the yard is missed.
      this.addPenalty(
        120,
        `Taken past ${station.name} — the yard points were not set`,
        true
      );
      this.flash('The points are lying for the running line', 'bad');
      this.departStation();
      this.distance = station.at + 24;
      this.speed = Math.max(this.speed, 4);
    } else if (this.stopPhase === 'approach' && remaining < -14) {
      // The platform has gone by without a stand being made, so it is down as
      // missed and the service goes on to the next one. A yard run past
      // leaves the load on the wagon and is down as it is.
      if (this.working === 'freight') {
        this.addPenalty(
          120,
          `Ran past ${station.name} — load left on the wagon`,
          true
        );
      } else {
        this.addPenalty(120, `Missed ${station.name}`, true);
      }
      this.departStation();
    }
  }

  positionCamera(dt) {
    const camera = this.game.camera;

    // The admin's camera is flown over the whole map: the train is left
    // standing where the run was held, and nothing of the cab is in the way.
    if (this.admin.open) {
      this.train.group.visible = true;
      this.cab.group.visible = false;
      for (const model of this.trailerModels) {
        if (model) model.group.visible = this.multiple;
      }
      this.flyAdminCamera(dt);
      this.placeAdminCamera();
      this.updateRain(dt, 1.2);
      this.sky.position.copy(camera.position);
      this.adminClock += dt;
      if (this.adminClock > 0.25) {
        this.adminClock = 0;
        this.renderAdminHud();
      }
      return;
    }

    // The photographer's camera is flown free: the train stands where the run
    // left it, with nothing of the cab in the way of the picture.
    if (this.photo.open) {
      this.train.group.visible = true;
      this.cab.group.visible = false;
      for (const model of this.trailerModels) {
        if (model) model.group.visible = this.multiple;
      }
      this.flyCamera(dt);
      this.placePhotoCamera();
      this.focusOnTrain();
      this.updateRain(dt, 1.2);
      this.sky.position.copy(camera.position);
      return;
    }

    // The wash: the camera stands off the side of the unit, square on to
    // the picture of it, while the side is scrubbed clean.
    if (this.washOpen && this.wash) {
      const camera = this.game.camera;
      this.train.group.visible = true;
      this.cab.group.visible = false;
      const normal = new THREE.Vector3(
        -Math.cos(this.wash.theta),
        0,
        -Math.sin(this.wash.theta)
      );
      camera.position.copy(this.wash.spot).addScaledVector(normal, 9);
      camera.position.y += 0.6;
      camera.lookAt(this.wash.spot);
      this.sky.position.copy(camera.position);
      return;
    }

    // Where the train is on the line, and which way the line runs there. A
    // wreck is carried on past its own stopping point and off to the side of
    // the rails, so the wreck's place is taken from the crash as well.
    const wreck = this.crash;
    const here = routePoint(this.previewDistance() + (wreck ? wreck.slide : 0));
    const forwardX = Math.sin(here.theta);
    const forwardZ = -Math.cos(here.theta);
    const rightX = Math.cos(here.theta);
    const rightZ = Math.sin(here.theta);

    // The unit leans into the curve: cant is the speed squared over the
    // radius, kept to a few degrees either way.
    const cant = clamp(
      (this.speed * this.speed * routeCurvature(this.distance)) / 9.81,
      -0.075,
      0.075
    );
    this.lean += (cant - this.lean) * Math.min(1, dt * 3);

    this.train.group.position.set(
      here.x + rightX * (wreck ? wreck.lateral : 0),
      here.y + (wreck ? wreck.lift : 0),
      here.z + rightZ * (wreck ? wreck.lateral : 0)
    );
    // The unit follows the grade as well as the curve, so a long body does
    // not float off the rails on a climb.
    this.train.group.rotation.order = 'YXZ';
    this.train.group.rotation.set(
      Math.atan(routeGrade(this.previewDistance())) + (wreck ? wreck.pitch : 0),
      -here.theta + (wreck ? wreck.yaw : 0),
      -this.lean + (wreck ? wreck.roll : 0)
    );
    this.train.sync(dt, {
      speed: this.speed,
      headlights: this.headlights,
      glow: this.timeOfDay.headlightGlow,
      doorsOpen: this.doorsOpen,
      aboard: this.load,
      spark: this.view === 'outside' ? this.sparkLevel : 0,
      // A steam engine works its chimney with the power it is pulling: the
      // puffs are let go at each beat of the exhaust, and the fire shows in
      // the box under the cab.
      steam: this.unit.steam ? this.steamLevel : 0,
      beat: this.unit.steam ? this.chuffPhase : 0,
      fire: this.fireGlow,
      // The plough on the nose, on a day the line is under snow.
      plough: this.weather.id === 'snow'
    });

    // The second unit coupled behind the leading one, which is the formation
    // the chase camera has to clear. It is only in the picture once its own
    // place on the line is behind the stops.
    let trailer = null;
    if (this.multiple) {
      const behindAt = this.previewDistance() - UNITS[this.chosenUnit].length - 1;
      if (behindAt > 2) {
        const behind = routePoint(behindAt);
        trailer = this.trailerFor();
        trailer.group.position.set(behind.x, behind.y, behind.z);
        trailer.group.rotation.order = 'YXZ';
        trailer.group.rotation.set(
          Math.atan(routeGrade(behindAt)),
          -behind.theta,
          -this.lean
        );
        trailer.sync(dt, {
          speed: this.speed,
          headlights: this.headlights,
          glow: this.timeOfDay.headlightGlow,
          doorsOpen: this.doorsOpen,
          aboard: this.load,
          spark: this.view === 'outside' ? this.sparkLevel : 0
        });
        trailer.group.visible = this.view === 'outside';
      }
    }
    for (const model of this.trailerModels) {
      if (model && model !== trailer) model.group.visible = false;
    }

    // The sun and the headlight beam ride with the train, so the shadows and
    // the lit stretch of line stay where the driving is.
    const ahead = routePoint(this.distance + 20);
    const offset = this.timeOfDay.sunOffset;
    this.sunTarget.position.set(ahead.x, ahead.y, ahead.z);
    this.sun.position.set(
      ahead.x + offset[0],
      ahead.y + offset[1],
      ahead.z + offset[2]
    );

    this.beam.position.set(
      here.x + forwardX * 2.9,
      here.y + 1.9,
      here.z + forwardZ * 2.9
    );
    this.beam.target.position.set(
      here.x + forwardX * 80,
      here.y + 0.2,
      here.z + forwardZ * 80
    );
    this.beam.intensity = this.headlights ? this.timeOfDay.beam : 0;

    if (this.view === 'saloon') {
      // The saloon of the old stock, seen from the aisle of the leading
      // coach: the seats either side, the windows and the doors, with the
      // head turned wherever the pointer or the keys have put it.
      this.train.group.visible = true;
      this.cab.group.visible = false;
      this.look = 0;

      const inside = routePoint(this.distance - this.saloonStep, 0, 2.7);
      camera.position.set(inside.x, inside.y, inside.z);
      // The head is turned from the coach's own heading, so the saloon turns
      // with the curve, and it leans as the unit does.
      camera.rotation.y = -here.theta + Math.PI + this.chase.yaw;
      camera.rotation.x = this.chase.pitch;
      camera.rotation.z = this.lean * 0.6;

      this.updateRain(dt, 1);
      this.sky.position.copy(camera.position);
      return;
    }

    if (this.view === 'outside') {
      // Behind and above the train at first, looking along it: the line it is
      // running away into its next curve, and the platform it is standing at,
      // with the cab out of the way. The driver can drag the camera anywhere
      // round the train from here, and pull it in close or push it out.
      this.train.group.visible = true;
      this.cab.group.visible = false;
      this.look = 0;

      const orbit =
        (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0) -
        (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0);
      this.chase.yaw += orbit * dt * 1.3;

      const focus = routePoint(this.distance + 4);
      if (this.crash) {
        // The camera watches the wreck where it actually is, rather than the
        // line it has left, and shakes with the blow for the first moments.
        this.chaseFocus.copy(this.train.group.position);
        const shake = Math.max(0, 1 - this.crash.clock / 0.8) * 0.35 * this.crash.weight;
        this.chaseFocus.x += (Math.random() - 0.5) * shake;
        this.chaseFocus.y += 1.9 + (Math.random() - 0.5) * shake;
        this.chaseFocus.z += (Math.random() - 0.5) * shake;
      } else {
        this.chaseFocus.set(focus.x, focus.y + 2.4, focus.z);
      }

      // The orbit is measured from the train's own heading, so the camera
      // stays behind it round every curve.
      const yaw = this.chase.yaw - here.theta;
      const level = Math.cos(this.chase.pitch);
      camera.position.set(
        this.chaseFocus.x + Math.sin(yaw) * level * this.chase.distance,
        this.chaseFocus.y + Math.sin(this.chase.pitch) * this.chase.distance,
        this.chaseFocus.z + Math.cos(yaw) * level * this.chase.distance
      );
      camera.lookAt(this.chaseFocus);
      this.updateRain(dt, 1.6);
      this.sky.position.copy(camera.position);
      return;
    }

    this.train.group.visible = false;
    for (const model of this.trailerModels) {
      if (model) model.group.visible = false;
    }
    this.cab.group.visible = true;

    this.cab.group.position.set(here.x, here.y + CAB_FLOOR_Y, here.z);
    this.cab.group.rotation.set(0, -here.theta, -this.lean);

    this.look += (this.lookTarget - this.look) * Math.min(1, dt * 6);

    const speedRatio = Math.min(this.speed / 40, 1);
    const bob = Math.sin(this.time * 8.4) * 0.009 * speedRatio;
    const sway = Math.cos(this.time * 3.1) * 0.006 * speedRatio;
    const shudder = Math.sin(this.time * 47) * 0.0025 * Math.max(0, -this.controller);

    // The driver's eye sits a little behind the route point under the cab,
    // and rolls with the unit as it leans into the curve.
    camera.position.set(
      here.x + rightX * sway - forwardX * EYE_Z,
      here.y + CAB_FLOOR_Y + EYE_Y + bob + shudder,
      here.z + rightZ * sway - forwardZ * EYE_Z
    );
    camera.rotation.y = -here.theta + this.look;
    camera.rotation.x = EYE_PITCH;
    camera.rotation.z = Math.sin(this.time * 5.3) * 0.0022 * speedRatio - this.lean;

    this.updateRain(dt, 3.2);
    this.sky.position.copy(camera.position);
  }

  /// How far apart two fingers are on the glass, for pinching the chase
  /// camera in and out.
  pointerSpread() {
    const points = [...this.chasePointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  /// How far the chase camera stands from the train, kept clear of the whole
  /// formation so it never ends up inside it — a longer train needs more room.
  setChaseDistance(value) {
    this.chase.distance = clamp(
      value,
      this.formationLength() + 6,
      Math.max(90, this.formationLength() + 26)
    );
  }

  /// The rain falling past the train, kept beyond the glass so no drop is ever
  /// drawn inside the cab.
  updateRain(dt, near) {
    if (this.rainfall.points.visible) {
      this.rainfall.update(dt, this.game.camera, this.speed, near);
    }
    if (this.snowfall.points.visible) {
      this.snowfall.update(dt, this.game.camera, this.speed, near);
    }
    if (this.leaffall.points.visible) {
      this.leaffall.update(dt, this.game.camera, this.speed, near);
    }
  }

  cabState() {
    return {
      controller: this.controller,
      reverser: this.reverser,
      headlights: this.headlights,
      wipers: this.wipers,
      cabLight: this.cabLight,
      doorsOpen: this.doorsOpen,
      awsPending: this.awsPending,
      horn: this.hornOn,
      speed: this.speed,
      limit: this.state === 'running' ? this.limit : 0,
      overLimit: this.state === 'running' && this.overLimit,
      emergency: this.emergency,
      whistle: this.whistle,
      rain: this.weather.rain,
      time: this.time
    };
  }

  updateMessage(dt) {
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.messageText = '';
    }
    write(this.ui.message, this.messageText);
    this.ui.message.className = `sr-message sr-${this.messageKind}`;
    if (this.messageTimer > 0) this.ui.message.classList.add('sr-visible');

    // The station's voice is taken down again once it has been said.
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) this.ui.announce.style.display = 'none';
    }
  }

  refreshHUD() {
    const ui = this.ui;
    const running = this.state === 'running';
    const overLimit = running && this.overLimit;
    const limitMph = running ? this.limit : 0;

    write(ui.speedValue, String(Math.round(Math.abs(this.speed) * 2.23694)));
    ui.speedValue.classList.toggle('sr-speed-over', overLimit);
    write(ui.scoreValue, String(Math.round(this.score)));
    ui.powerFill.style.width = `${Math.max(0, this.controller) * 100}%`;
    ui.brakeFill.style.width = `${Math.max(0, -this.controller) * 100}%`;

    // The numbers the controller is giving: what the unit is pulling with and
    // what the brake is holding it back with, in metres per second squared.
    const pull =
      Math.max(0, this.controller) *
      MAX_POWER_ACCEL *
      this.unit.power *
      this.powerScale() *
      (this.slipping ? 0.26 : 1);
    const hold =
      Math.max(0, -this.controller) *
      MAX_BRAKE_ACCEL *
      this.weather.brake *
      this.unit.brake *
      this.brakeScale() *
      (this.emergency ? 1.35 : 1) *
      (1 - 0.45 * this.brakeHeat);

    write(ui.powerLabel, pull > 0.005 ? `POWER ${pull.toFixed(1)}` : 'POWER');
    write(ui.brakeLabel, hold > 0.005 ? `BRAKE ${hold.toFixed(1)}` : 'BRAKE');

    // The free drive's own panel: the run, the speed, and where the line has
    // taken the train.
    if (this.mode === 'drive') {
      write(ui.freeDistance, `${(this.distance / 1000).toFixed(2)} km`);
      write(ui.freeSpeed, `${Math.round(Math.abs(this.speed) * 2.23694)} mph`);
      write(ui.freeWhere, this.whereOnTheLine());
    }

    write(ui.limitValue, limitMph > 0 ? `${limitMph} mph` : '—');
    ui.limit.classList.toggle('sr-limit-active', limitMph > 0);
    ui.limit.classList.toggle('sr-limit-over', overLimit);

    // The current drawn, red once it is over what the line can give. A steam
    // engine is not drawing anything from the line at all, so it reads as a
    // dash rather than a figure.
    write(ui.currentValue, this.unit.steam
      ? '—'
      : `${Math.round(running ? this.amps : 0)} A`);
    ui.currentValue.classList.toggle(
      'sr-current-over',
      !this.unit.steam &&
      running &&
      (this.amps > tractionLimitFor(this.unit) || this.powerCut)
    );

    // The gradient under the wheels, and which way it runs.
    const steep = Math.abs(this.grade) > 0.0012;
    if (steep) {
      const run = Math.round(1 / Math.abs(this.grade));
      write(
        ui.gradientValue,
        `1 in ${run} ${this.grade > 0 ? 'climbing' : 'falling'}`
      );
      ui.gradientValue.classList.remove('sr-level');
    } else {
      write(ui.gradientValue, 'level');
      ui.gradientValue.classList.add('sr-level');
    }

    // The curve the unit is laid round, and the most it will take: the figure
    // goes red as the handle is left open past it.
    const curveLimit = this.curveAhead();
    if (Number.isFinite(curveLimit)) {
      const keepTo = Math.round(curveLimit * 2.23694);
      write(ui.curveValue, `${keepTo} mph`);
      ui.curveValue.classList.remove('sr-level');
      ui.curve.classList.add('sr-limit-active');
      ui.curve.classList.toggle('sr-limit-over', Math.abs(this.speed) > curveLimit);
    } else {
      write(ui.curveValue, 'straight');
      ui.curveValue.classList.add('sr-level');
      ui.curve.classList.remove('sr-limit-active');
      ui.curve.classList.remove('sr-limit-over');
    }

    const chip = (entry, active, text) => {
      entry.chip.classList.toggle('sr-chip-on', active);
      write(entry.text, text);
    };
    chip(ui.lamps.doors, this.doorsOpen, this.doorsOpen ? 'OPEN' : 'CLOSED');
    chip(ui.lamps.aws, this.awsPending, this.awsPending ? 'PRESS Q' : 'CLEAR');
    chip(ui.lamps.lights, this.headlights, this.headlights ? 'ON' : 'OFF');
    chip(ui.lamps.wipers, this.wipers, this.wipers ? 'ON' : 'OFF');
    chip(ui.lamps.emergency, this.emergency, this.emergency ? 'ON' : 'OFF');
    chip(ui.lamps.guard, this.whistle, this.whistle ? 'BLOWN' : '—');

    // The distant board in view, named with the aspect it is showing.
    let distantShown = false;
    let distantCaution = false;
    let distantText = '—';
    if (this.state === 'running') {
      const range = Math.min(650, this.weather.signalRange);
      for (const distant of this.distants) {
        const remaining = distant.at - this.distance;
        if (distant.passed || remaining <= 0 || remaining > range) continue;
        distantShown = true;
        distantCaution = distant.caution;
        distantText = distant.caution ? 'CAUTION' : 'CLEAR';
        break;
      }
    }
    chip(ui.lamps.distant, distantShown, distantText);
    ui.lamps.distant.chip.classList.toggle(
      'sr-chip-warn',
      distantShown && distantCaution
    );
    ui.lamps.distant.chip.style.display = distantShown ? '' : 'none';

    // What the day has thrown in, named while it still matters.
    let disruptionNote = '';
    if (this.state === 'running') {
      if (this.disruption === 'esr' && this.distance < this.disruptionAt - 20) {
        disruptionNote = 'Emergency restriction 20 mph ahead';
      } else if (
        this.disruption === 'junction' &&
        this.distance < this.disruptionAt + 40
      ) {
        disruptionNote = 'Late-running train at the junction';
      } else if (
        this.disruption === 'signal' &&
        this.putBackSignal &&
        !this.putBackSignal.passed
      ) {
        const remaining = this.putBackSignal.at - this.distance;
        if (remaining > 0 && remaining < 700) {
          disruptionNote = 'Signal put back to danger';
        }
      }
    }
    write(ui.nextDisruption, disruptionNote);
    ui.nextDisruption.classList.toggle('sr-shown', disruptionNote !== '');

    // The signaller's call, named on the radio until it has been answered.
    // The ground frame belongs to a goods working: its button is there from
    // the moment the run starts, and folded away for a passenger service.
    if (this.ui.groundFrameButton) {
      this.ui.groundFrameButton.style.display =
        this.working === 'freight' && this.state !== 'results' ? '' : 'none';
    }

    const call = this.state === 'running' ? this.radio : null;
    ui.radio.classList.toggle('sr-shown', !!call);
    if (call) write(ui.radioCall, call.text);

    const station = STATIONS[this.stationIndex];
    // The road lying at the ground frame of the yard ahead, named on the card
    // the whole way in, so the driver knows whether the points have been
    // worked before the yard comes up.
    let frameNote = '';
    if (this.working === 'freight') {
      const index = this.yardAhead();
      if (index >= 0) {
        const yard = this.yards[index];
        const road = this.yardPoints[index] || 'running';
        const at = yard ? Math.round(Math.abs(this.distance - yard.pointsAt)) : 0;
        const near = this.atGroundFrame(index);
        frameNote =
          road === 'dock'
            ? near
              ? 'Ground frame · points for the dock road · stop here to work them'
              : `Ground frame · points for the dock road · ${at} m`
            : near
              ? 'Ground frame · points still for the running line · open J to work them'
              : `Ground frame · points still for the running line · ${at} m`;
      }
    }
    write(ui.nextFrameRoad, frameNote);
    ui.nextFrameRoad.classList.toggle('sr-shown', frameNote !== '');
    ui.nextFrameRoad.classList.toggle(
      'sr-goods-wrong',
      this.working === 'freight' && (this.yardPoints[this.yardAhead()] || 'running') === 'running'
    );

    // The goods workings, named on the card: where the container set is and
    // where the coal rake is, so the freight is read from the card as well as
    // from the signals.
    const freightNote =
      this.state === 'running' && this.freight ? this.freightNote() : '';
    // The formation and the weather the run is given, so the driver knows what
    // is on the front and what it is being driven into. Working in multiple
    // names the count of units.
    const units = this.multiple ? `2 × ${this.unit.name}` : this.unit.name;
    write(ui.nextFreight, freightNote);
    ui.nextFreight.classList.toggle('sr-shown', freightNote !== '');

    // The road the box has given the goods working, named while a run is on.
    const goodsRoad =
      this.state === 'running' && this.freight ? this.goodsRoadNote() : '';
    write(ui.nextGoodsRoad, goodsRoad);
    ui.nextGoodsRoad.classList.toggle('sr-shown', goodsRoad !== '');
    ui.nextGoodsRoad.classList.toggle('sr-goods-wrong', this.goodsRoad === 'running');

    // The banker, named while it is at the bank: waiting, coming up behind,
    // on the back and pushing, or off at the top.
    let bankerNote = '';
    const banker = this.bankerRun;
    if (banker) {
      if (banker.state === 'coming') bankerNote = 'Banker coming up behind';
      else if (banker.state === 'pushing') bankerNote = 'Banker on the back · pushing up the ridge';
      else if (banker.state === 'released') bankerNote = 'Banker off at the top of the bank';
      else if (banker.state === 'waiting' && this.state === 'running' && this.needsBanker()) {
        bankerNote = 'Banker at the foot of the bank';
      }
    }
    write(ui.nextBanker, bankerNote);
    ui.nextBanker.classList.toggle('sr-shown', bankerNote !== '');

    // The season is named beside the weather it brings, so the year in front
    // of the driver is read on the card as well as seen.
    write(
      ui.nextWeather,
      `${units} · ${this.season.name} · ${this.weather.name} · ${this.timeOfDay.name}`
    );
    ui.nextWeather.className = `sr-next-weather sr-${this.weather.id}`;
    if (this.stopPhase === 'shunt') {
      const depot = this.depot;
      const target = this.shuntStep === 'draw' ? depot.boardAt : depot.markAt;
      write(ui.nextName, 'Baarn depot');
      write(
        ui.nextPlatform,
        this.shuntStep === 'draw' ? 'Shunt board' : 'Shed road'
      );
      write(ui.nextDistance, `in ${formatDistance(Math.abs(target - this.distance))}`);
      write(
        ui.nextDue,
        this.shuntStep === 'draw'
          ? 'Draw forward and come to a stand'
          : 'Set back and stop at the mark'
      );
      ui.nextDue.className = 'sr-next-due sr-early';
    } else if (station) {
      write(ui.nextName, station.name);
      // The day's event is named on the card beside the stop it is at.
      write(ui.nextEvent, this.event ? this.event.name : '');
      ui.nextEvent.classList.toggle('sr-shown', Boolean(this.event));
      write(
        ui.nextPlatform,
        this.working === 'freight'
          ? `${station.cargo === 'coal' ? 'Coal' : 'Containers'} · dock`
          : `Platform ${this.platformOf(this.stationIndex)}${
              this.departureNumber ? ` · trein ${this.departureNumber}` : ''
            }`
      );
      write(
        ui.nextDistance,
        this.stopPhase === 'stopped'
          ? this.working === 'freight' ? 'At the dock' : 'At the platform'
          : `in ${formatDistance(station.at - this.distance)}`
      );

      const booked = `Due ${formatClock(this.serviceStart + station.due)}`;
      if (this.state === 'running') {
        const state =
          this.stopPhase === 'stopped' && this.arrivalTiming
            ? { timing: this.arrivalTiming, kind: this.arrivalKind }
            : punctualityState(this.clock - station.due);
        write(ui.nextDue, `${booked} · ${state.timing}`);
        ui.nextDue.className = `sr-next-due sr-${state.kind}`;
      } else {
        write(ui.nextDue, booked);
        ui.nextDue.className = 'sr-next-due';
      }

      // The guard's hold for a late connection, with the seconds counted down.
      const connectionNote = this.connectionNote();
      write(ui.nextConnection, connectionNote);
      ui.nextConnection.classList.toggle('sr-shown', connectionNote !== '');

      // Where the guard is while he walks the platform.
      const guardNote = this.guardNote();
      write(ui.nextGuard, guardNote);
      ui.nextGuard.classList.toggle('sr-shown', guardNote !== '');

      // The crowd on the platform, and the count as they come aboard. At a
      // goods yard it is the load being handed over that climbs.
      const crowd = this.stopPhase === 'stopped' && this.waiting > 0;
      const handover = this.working === 'freight' ? this.cargoWork : null;
      write(ui.nextPassengers, handover
        ? `${handover.done} of ${handover.loaded} handed over`
        : crowd
          ? this.doorsOpen && !this.crowdReleased
            ? `${this.alighted} getting off`
            : this.boarded >= this.waiting
              ? `All ${this.waiting} aboard`
              : this.doorsOpen
                ? `Boarding ${this.boarded} of ${this.waiting}`
                : `${this.waiting} waiting`
          : '');
      ui.nextPassengers.classList.toggle('sr-shown', crowd || Boolean(handover));
      ui.nextPassengers.classList.toggle(
        'sr-boarded',
        handover
          ? handover.done >= handover.loaded
          : crowd && this.boarded >= this.waiting
      );

      // The winter on the card: the drift lying in the four-foot ahead, and
      // the frozen pointwork the train is being held at, once it is at it.
      let winter = '';
      const drift = this.ploughWork ? this.ploughWork.ahead(this.distance) : null;
      const frozen =
        this.pointsFrozen &&
        this.junctions.some(
          (junction) =>
            this.distance > junction.from - 600 && this.distance < junction.to
        );
      if (drift) {
        winter = `Drift in the four-foot · ${formatDistance(drift.at - this.distance)} ahead`;
      } else if (frozen) {
        winter = 'Points frozen at the throat · K works the ice off';
      } else if (this.ploughWork) {
        winter = 'The four-foot is ploughed clear';
      }

      // The river the line crosses on its girder bridge, named on the card as
      // other work ahead is.
      const bridge = this.bridgeInfo;
      if (!winter && bridge) {
        const remaining = bridge.at - this.distance;
        winter =
          remaining > 0
            ? remaining < 800
              ? `River bridge ahead · ${formatDistance(remaining)}`
              : ''
            : remaining > -(bridge.to - bridge.from) / 2 - 25
              ? 'On the river bridge'
              : '';
      }
      // The line is shown while it has something to say, and taken off the
      // card under the weather when it has not.
      write(ui.nextBridge, winter);
      ui.nextBridge.classList.toggle('sr-shown', winter !== '');
    } else {
      write(ui.nextName, 'Terminus');
      write(ui.nextPlatform, 'Baarn');
      write(ui.nextDistance, 'Service complete');
      write(ui.nextDue, '');
      ui.nextDue.className = 'sr-next-due';
      write(ui.nextPassengers, '');
      ui.nextPassengers.classList.remove('sr-shown', 'sr-boarded');
      write(ui.nextConnection, '');
      ui.nextConnection.classList.remove('sr-shown');
      write(ui.nextGuard, '');
      ui.nextGuard.classList.remove('sr-shown');
      write(ui.nextBridge, '');
      write(ui.nextEvent, '');
      ui.nextEvent.classList.remove('sr-shown');
    }

    // The departures are kept up to date while the card is up, so the
    // signaller's change and the hour it shows are never stale.
    if (this.departuresOpen && this.clock - this.departuresClock > 20) {
      this.departuresClock = this.clock;
      this.renderDepartures();
    }

    // While a card is up the driving layer is out of the way, every frame:
    // a card opened by any path leaves the desk behind it. It is read from the
    // cards themselves rather than from a screen name, so a path that takes the
    // train without naming the screen cannot leave the desk hidden.
    this.ui.root.classList.toggle(
      'sr-picker-mode',
      ui.lineCard.style.display !== 'none' || ui.titleCard.style.display !== 'none'
    );

    write(ui.clock, formatClock(this.serviceStart + this.clock));

    // The right-away lamp, beside the speedometer: green once the platform is
    // worked and the guard has given it, amber while he walks the train, and out
    // until then.
    const rightAway = this.rightAwayState();
    ui.rightAwayLamp.className = `sr-right-away-lamp sr-right-away-${rightAway.state}`;
    write(ui.rightAwayWords, rightAway.words);
    ui.rightAway.classList.toggle('sr-shown', rightAway.words !== '');

    // The line diagram: the train's place on it, and the stops made so far.
    const lastAt = STATIONS[STATIONS.length - 1].at;
    const travelled = Math.max(0, Math.min(1, this.distance / lastAt));
    ui.routeMarker.style.left = `${8 + travelled * 84}%`;

    // The next signal on the desk: its aspect as a lamp, the board's number and
    // the distance counting down to it.
    const ahead = this.nextSignal();
    const aspect = this.signalAspect(ahead);
    ui.signal.classList.toggle('sr-shown', Boolean(ahead));
    if (ahead) {
      ui.signalLamp.className = `sr-signal-lamp sr-signal-${aspect}`;
      write(ui.signalNumber, `SIGNAL ${ahead.number}`);
      // The lamp only says clear once the signal has come off: out of sight of
      // the distant board it is dark, and the desk gives the distance alone.
      write(
        ui.signalDistance,
        aspect === 'red'
          ? 'At the signal · at danger'
          : aspect === 'amber'
            ? `Caution · ${formatDistance(ahead.signal.at - this.distance)}`
            : aspect === 'green'
              ? `${formatDistance(ahead.signal.at - this.distance)} · clear`
              : `${formatDistance(ahead.signal.at - this.distance)} ahead`
      );
    }
    for (let i = 0; i < ui.routeStops.length; i++) {
      ui.routeStops[i].classList.toggle('sr-route-passed', i < this.stationIndex);
      ui.routeStops[i].classList.toggle('sr-route-current', i === this.stationIndex);
    }

    let warning = '';
    if (this.state === 'running') {
      for (const signal of this.signals) {
        if (signal.red && !signal.passed) {
          const remaining = signal.at - this.distance;
          // Fog hides the signals until they are close, so the cab does not
          // call one that the driver could not possibly have seen.
          if (remaining > -5 && remaining < this.weather.signalRange) {
            warning = `SIGNAL AT DANGER · ${formatDistance(remaining)}`;
            break;
          }
        }
      }

      if (!warning && station && this.stopPhase === 'approach') {
        const remaining = station.at - this.distance;
        if (this.speed > 2 && remaining > 0) {
          const needed = (this.speed * this.speed) / (2 * Math.max(remaining, 1));
          if (needed > MAX_BRAKE_ACCEL * this.weather.brake * this.unit.brake * this.brakeScale() * 0.8) {
            warning = 'BRAKE NOW';
          }
        }
      }

      // A goods working has no doors to open and nobody to board: the crane at
      // the dock does the work, so the doors are never called for.
      if (
        !warning &&
        this.working !== 'freight' &&
        this.stopPhase === 'stopped' &&
        !this.doorsOpen
      ) {
        warning = 'OPEN THE DOORS';
      }
      if (
        !warning &&
        this.working !== 'freight' &&
        this.doorsOpen &&
        this.boarded >= this.waiting &&
        this.stopPhase === 'stopped'
      ) {
        warning = 'CLOSE THE DOORS TO DEPART';
      }
      if (!warning && this.reverser === 0 && Math.max(0, this.controller) > 0.1) {
        warning = 'REVERSER IS OFF';
      }
      if (!warning && this.stopPhase === 'dispatch') {
        warning = 'WAIT FOR THE RIGHT-AWAY';
      }
      // The driving wheels have let go of the rail.
      if (!warning && this.slipping) warning = 'WHEELSLIP';
    }

    write(ui.warning, warning);
    ui.warning.classList.toggle('sr-visible', warning !== '');

    write(ui.overspeed, overLimit ? `OVER LIMIT · ${this.limit} mph` : '');
    ui.overspeed.classList.toggle('sr-visible', overLimit);

    // The map, while it is unfolded: the train and every other unit on the
    // line are drawn where they are, so the driver can read the line ahead.
    if (ui.map && ui.map.isOpen) this.refreshMap();
  }

  resize(width, height) {
    if (!width || !height) return;
    const aspect = width / height;
    const targetHorizontal = THREE.MathUtils.degToRad(88);
    const vertical = 2 * Math.atan(Math.tan(targetHorizontal / 2) / aspect);
    this.game.camera.fov = THREE.MathUtils.clamp(
      THREE.MathUtils.radToDeg(vertical),
      44,
      96
    );
    this.game.camera.updateProjectionMatrix();

    // The box's frame is drawn to the shape it is given, so it is redrawn when
    // the panel changes shape rather than left stretched from the old one.
    if (this.ui && this.boxOpen) this.renderSignalBox();
  }

  dispose() {
    const canvas = this.canvas;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      canvas.removeEventListener('pointercancel', this.onPointerUp);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('wheel', this.onWheel);
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);

    this.stopHorn();
    quietStation();
    setRailNoise(0);
    setFreightNoise(0);
    this.clearDebris();
    if (this.ui) this.ui.root.remove();
  }
}
