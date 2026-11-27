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
import { ROUTE_LENGTH } from '../route.js';
import { buildWorld, setWorldLine, setWorking, TIMES, WEATHERS } from '../world.js';
import { ROUTE, LANE, KERB, buildStops, busPoint } from '../busroute.js';
import {
  BUS_LIVERIES,
  buildBus,
  buildBusCrowd,
  buildBusRoad,
  buildBusStops,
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
  setRailNoise,
  successTone
} from '../audio.js';
import { haptic } from '../haptics.js';

/// How late or early a stop still counts as on the book, in seconds.
const ON_TIME = 20;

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
  /// place the driver picked on the lines card.
  constructor(game, line = 'soest') {
    super(game);
    this.line = line;
  }

  create() {
    setWorldLine(this.line);
    setWorking('passengers');

    this.time = 0;
    this.state = 'running';
    this.clock = 0;
    this.score = 0;
    this.log = [];
    this.onTime = 0;
    this.missedStops = 0;
    this.carried = 0;
    this.distance = 0;
    this.lateral = LANE;
    this.speed = 0;
    this.steer = 0;
    this.heading = 0;
    // The wheel's own angle, and the camera: the driver sits inside the bus
    // and looks round with a finger or the mouse on the glass.
    this.wheelAngle = 0;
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

    // The day the road is worked on, and the service it is worked as.
    this.timeOfDay = TIMES[Math.floor(Math.random() * TIMES.length)];
    this.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
    this.stops = buildStops(this.timeOfDay.id, 1);
    this.livery = BUS_LIVERIES[Math.floor(Math.random() * BUS_LIVERIES.length)];
    this.startClock = 9 * 3600 + 5 * 60;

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
    this.street = buildBusStops(this.stops, this.startClock);
    this.root.add(this.street.group);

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
    this.crowd = buildBusCrowd(this.stops);
    this.root.add(this.crowd.group);

    // The bus being driven, and the two working the road the other way.
    this.bus = buildBus(this.livery);
    this.root.add(this.bus.group);
    // The inside of the bus is built into the bus itself, so it turns with it.
    this.interior = buildBusInterior(this.livery);
    this.bus.group.add(this.interior.group);
    setDestination(this.bus, `Lijn ${ROUTE.number} ${ROUTE.destination}`);

    this.other = [0.32, 0.71].map((fraction) => {
      const livery = BUS_LIVERIES[Math.floor(Math.random() * BUS_LIVERIES.length)];
      const model = buildBus(livery);
      this.root.add(model.group);
      setDestination(model, `Lijn ${ROUTE.number} ${ROUTE.destination}`);
      return {
        model,
        distance: fraction * ROUTE_LENGTH,
        speed: 8 + Math.random() * 3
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
      'pause'
    ]);
    clearHUD();

    const route = addText('', { left: '18px', top: '18px', ...CARD });
    const score = addText('', { right: '18px', top: '18px', textAlign: 'right', ...CARD });
    const next = addText('', { left: '18px', bottom: '188px', ...CARD });
    const people = addText('', {
      right: '18px',
      bottom: '188px',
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
      results,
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
        'KeyH',
        'KeyP',
        'KeyR',
        'Escape',
        'Enter'
      ];
      if (used.includes(code)) event.preventDefault();

      if (this.state === 'results') {
        if (code === 'KeyR' || code === 'Enter' || code === 'Space') this.restart();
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

  // --- the run ---------------------------------------------------------------

  update(dt) {
    this.time += dt;

    if (this.messageTimer > 0) this.messageTimer -= dt;

    if (this.state === 'running') {
      this.clock += dt;
      this.drive(dt);
      this.workStops(dt);
    }

    // The doors are worked by one figure: shut, opening or open.
    const rate = dt * 1.8;
    if (this.doorsTarget > this.doors) {
      this.doors = Math.min(this.doorsTarget, this.doors + rate);
    } else if (this.doorsTarget < this.doors) {
      this.doors = Math.max(this.doorsTarget, this.doors - rate);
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

    this.steer +=
      ((right ? 1 : 0) - (left ? 1 : 0) - this.steer) * Math.min(1, dt * 5);

    // The book's speed is the top of it: nothing is gained by running past.
    const top = ROUTE.limit / 3.6;
    let accel = 0;

    if (this.doors > 0.05) {
      // The doors are open, so the bus is held where it stands.
      accel = -8;
    } else {
      if (throttle) accel += this.speed < top - 0.4 ? 1.9 : 0.4;
      if (brake) accel -= 3.4;
      accel -= this.speed * 0.06;
    }

    this.speed = clamp(this.speed + accel * dt, 0, top + 0.6);

    // The bus steers like a road vehicle rather than sliding sideways: the
    // wheel turns the front wheels, and the body follows the arc they make —
    // a 5.6 m wheelbase, so a full lock at walking pace is a tight turn and
    // the same lock at speed swings it wide.
    this.wheelAngle +=
      (this.steer * 0.42 - this.wheelAngle) * Math.min(1, dt * 4.5);

    if (this.speed > 0.2) {
      const yawRate = (this.speed / 5.6) * Math.tan(this.wheelAngle);
      this.heading += yawRate * dt;
    }
    // Off the wheel the bus straightens itself up as it rolls, and the head
    // comes back to the road with it.
    if (Math.abs(this.steer) < 0.05) {
      this.heading *= 1 - Math.min(0.9, dt * 1.1);
      this.look.yaw *= 1 - Math.min(0.9, dt * 1.4);
      this.look.pitch *= 1 - Math.min(0.9, dt * 1.4);
    }
    this.heading = clamp(this.heading, -0.4, 0.4);
    this.lateral += Math.sin(this.heading) * this.speed * dt;
    const edge = KERB - 0.05;
    if (Math.abs(this.lateral) > edge) {
      this.lateral = clamp(this.lateral, -edge, edge);
      this.kerbClock -= dt;
      if (this.kerbClock <= 0) {
        this.kerbClock = 1.6;
        this.addPenalty(30, 'Wheel on the kerb');
      }
    }

    this.distance = clamp(this.distance + this.speed * dt, 0, ROUTE_LENGTH);
    setRailNoise(Math.min(1, this.speed / 14));

    if (this.distance >= ROUTE_LENGTH - 18) this.finish();
  }

  workStops(dt) {
    if (this.state !== 'running') return;

    const stop = this.stops[this.stopIndex];
    const last = this.stops[this.stops.length - 1];

    if (!stop) {
      if (this.distance >= last.at + 40) this.finish();
      return;
    }

    const remaining = stop.at - this.distance;

    if (this.stopPhase === 'approach') {
      this.waitingNow = stop.waiting || 0;
      if (this.speed < 0.3 && Math.abs(remaining) <= 8) {
        this.arrive(stop);
      } else if (remaining < -16) {
        // The stop has gone by: the people waiting there are left standing,
        // and the service is down as it is.
        this.missedStops += 1;
        this.addPenalty(110, `Ran past ${stop.name}`);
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
      }
    }

    // The last stop has been worked and the doors are shut, so the run is done.
    if (
      this.stopPhase === 'approach' &&
      this.stopIndex >= this.stops.length &&
      this.distance > last.at
    ) {
      this.finish();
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
    this.crowd.openDoors(stop.index, this.distance);
  }

  closeDoors() {
    const stop = this.stops[this.stopIndex];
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
    click();
  }

  toggleDoors() {
    if (this.state !== 'running') return;

    if (this.stopPhase === 'stopped') {
      if (this.doorsTarget > 0) {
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

  moveOthers(dt) {
    if (this.state === 'paused') return;

    for (const other of this.other) {
      other.distance += other.speed * dt;
      if (other.distance > ROUTE_LENGTH) other.distance -= ROUTE_LENGTH;

      const point = busPoint(other.distance, -LANE);
      other.model.group.position.set(point.x, point.y, point.z);
      other.model.group.rotation.y = -point.theta + Math.PI;
      other.model.setOpen(0);
    }
  }

  placeBus() {
    const point = busPoint(this.distance, this.lateral);
    this.bus.group.position.set(point.x, point.y, point.z);
    this.bus.group.rotation.y = -point.theta + this.heading;
    this.bus.setOpen(this.doors);
    if (this.interior) {
      this.interior.setDoors(this.doors > 0.5);
      this.interior.setHorn(this.hornOn);
    }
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

    if (this.view === 'cab') {
      // The seat is on the left of the bus, behind the wheel, with the eye a
      // little above it looking out through the windscreen.
      const seat = busPoint(this.distance + 3.3, this.lateral - 0.55, 2.32);
      camera.position.set(seat.x, seat.y, seat.z);

      // Where the driver is looking: down the road, with the look-around on
      // top of it, so a finger on the glass turns the head.
      const yaw = this.heading * 0.9 + this.look.yaw;
      const target = busPoint(
        this.distance + 3.3 + Math.cos(yaw) * 26,
        this.lateral - 0.55 + Math.sin(yaw) * 26,
        2.32 + Math.tan(this.look.pitch) * 26
      );
      camera.lookAt(target.x, target.y, target.z);
      return;
    }

    const behind = busPoint(this.distance - 13, this.lateral * 0.5, 6.0);
    const ahead = busPoint(this.distance + 8, this.lateral * 0.5, 1.2);

    this.camPosition.set(behind.x, behind.y, behind.z);
    this.camTarget.set(ahead.x, ahead.y, ahead.z);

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

  finish() {
    if (this.state === 'results') return;

    this.state = 'results';
    this.doorsTarget = 0;
    this.speed = 0;
    setRailNoise(0);

    const stops = this.stops.length;
    const rows = this.log
      .slice(-4)
      .map((entry) => `${entry.label} · ${entry.points >= 0 ? '+' : ''}${entry.points}`)
      .join('\n');

    this.ui.results.textContent =
      `The service is done\n\n` +
      `${this.score} points · ${this.onTime} of ${stops} stops on time\n` +
      `${this.carried} set down · ${this.missedStops} stop${
        this.missedStops === 1 ? '' : 's'
      } run past\n\n` +
      `${rows}\n\nR drives it again · H goes home`;
    this.ui.results.style.display = 'block';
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
      ui.next.textContent =
        `Next stop · ${stop.name}\n` +
        `${where} · due ${clockFace(this.startClock + stop.due)}`;
    } else {
      ui.next.textContent = 'The last stop has been worked';
    }

    const doors =
      this.doorsTarget > 0 ? 'open' : this.doors > 0.02 ? 'shutting' : 'shut';
    ui.people.textContent =
      `${Math.max(0, this.waitingNow - this.boardedNow)} waiting · ` +
      `${this.aboard} aboard\nDoors ${doors}` +
      (this.state === 'paused' ? ' · paused' : after ? ` · then ${after.name}` : '');

    ui.speed.textContent = `${Math.round(this.speed * 3.6)} km/h\nLimit ${
      ROUTE.limit
    } km/h`;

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
    this.game.start(BusScene, this.line);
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
