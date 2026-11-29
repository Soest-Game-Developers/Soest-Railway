// The explore challenge: getting from one end of the line to the other, as a
// passenger, on whatever service comes in.
//
// Nothing here is driven. The player stands at the platform the challenge
// starts from, a service runs in and stops, and the player gets aboard. The
// train carries them on to the next platform, where they get off and wait for
// the next one — modern or historical, it does not matter — so the ride is a
// chain of services and changes until the far end of the line is reached.
//
// Not every service stops: some pass the platform without stopping, and a
// service that is standing only waits so long before it goes on without
// whoever has not got aboard. That is the challenge.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { routePoint, ROUTE_LENGTH } from '../route.js';
import {
  buildWorld,
  setWorldLine,
  setWorking,
  setEventDay,
  PLATFORM_TOP,
  TIMES,
  WEATHERS
} from '../world.js';
import { STATIONS } from '../world.js';
import { buildTrain } from '../train.js';
import { UNITS } from '../units.js';
import { addButton, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { click, chime, failTone, successTone } from '../audio.js';
import { haptic } from '../haptics.js';

/// How long a service stands at the platform before it goes on without
/// whoever has not got aboard.
const DWELL = 14;

const CARD = {
  padding: '10px 14px',
  borderRadius: '12px',
  background: 'rgba(9, 15, 22, 0.72)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  color: '#eef4fa',
  font: '600 13px/1.45 system-ui, -apple-system, sans-serif',
  whiteSpace: 'pre-line'
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatMetres(metres) {
  return `${Math.round(Math.max(0, metres))} m`;
}

export class ExploreScene extends Scene {
  /// `line` is the railway the challenge is run on, so it is the same line
  /// the player picked on the lines card.
  constructor(game, line = 'soest') {
    super(game);
    this.line = line;
  }

  create() {
    setWorldLine(this.line);
    setWorking('passengers');
    setEventDay(null);

    this.time = 0;
    this.state = 'waiting';
    this.stationIndex = 0;
    this.service = null;
    this.waitClock = 0;
    this.dwellLeft = 0;
    this.messageText = 'Wait for a service — not all of them stop';
    this.messageTimer = 4;
    this.riding = null;
    this.keys = new Set();
    this.camTarget = new THREE.Vector3();
    this.paused = false;

    this.timeOfDay = TIMES[Math.floor(Math.random() * TIMES.length)];
    this.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];

    // The hour: the sky, the haze and the two lights, as the railway has it.
    const time = this.timeOfDay;
    const background = new THREE.Color(time.background);
    if (this.weather.id === 'rain') background.multiplyScalar(0.82);
    if (this.weather.id === 'snow') background.lerp(new THREE.Color(0xdfe7ee), 0.45);
    this.root.background = background;
    this.root.fog = new THREE.Fog(background.clone(), this.weather.fogNear, this.weather.fogFar);

    this.root.add(new THREE.AmbientLight(time.ambientColour, time.ambientIntensity));
    const sun = new THREE.DirectionalLight(time.sunColour, time.sunIntensity);
    sun.position.set(time.sunOffset[0], time.sunOffset[1], time.sunOffset[2]);
    this.root.add(sun);

    // The railway itself: the line, its platforms and the country round them.
    const world = buildWorld(this.root, this.timeOfDay, this.weather);
    if (world.sky) world.sky.material.color.copy(new THREE.Color(time.skyTint));
    if (world.sky && this.weather.id === 'fog') world.sky.visible = false;
    if (world.lampGlow) world.lampGlow.visible = time.lampGlow;

    this.ui = this.buildHud();
    this.addListeners();
    this.callService();
    this.render();
  }

  // --- the layer the passenger reads ------------------------------------

  buildHud() {
    registerIcons(['house', 'pause', 'arrow-right', 'chevron-up', 'chevron-down', 'chevron-left', 'chevron-right']);
    clearHUD();

    const journey = addText('', { left: '18px', top: '18px', ...CARD });
    const panel = addText('', {
      right: '18px',
      bottom: '30px',
      textAlign: 'right',
      maxWidth: 'min(320px, 60vw)',
      ...CARD
    });
    // The board: what is coming, whether it stops, and how long there is.
    const board = addText('', {
      left: '50%',
      top: '18px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      minWidth: 'min(300px, 78vw)',
      ...CARD
    });
    const notice = addText('', {
      left: '50%',
      top: '70px',
      transform: 'translateX(-50%)',
      textAlign: 'center',
      ...CARD
    });
    notice.style.display = 'none';

    const action = addButton({
      icon: 'arrow-right',
      label: 'Board',
      style: { position: 'absolute', left: '18px', bottom: '30px', width: '64px', height: '64px' }
    });
    action.addEventListener('pointerdown', () => this.act());

    const home = addButton({
      icon: 'house',
      label: 'Home',
      style: { position: 'absolute', left: '94px', bottom: '30px', width: '64px', height: '64px' }
    });
    home.addEventListener('pointerdown', () => this.goHome());

    const pause = addButton({
      icon: 'pause',
      label: 'Pause',
      style: { position: 'absolute', left: '170px', bottom: '30px', width: '64px', height: '64px' }
    });
    pause.addEventListener('pointerdown', () => this.togglePause());

    // Walking the platform: the feet and the head, held rather than tapped.
    const walkButton = (icon, label, style) => {
      const button = addButton({ icon, label, style });
      const press = (event) => {
        event.preventDefault();
        this.walkHold[label] = 1;
        button.style.opacity = '0.7';
      };
      const release = () => {
        this.walkHold[label] = 0;
        button.style.opacity = '1';
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
      return button;
    };
    walkButton('chevron-up', 'forward', {
      position: 'absolute', left: '104px', bottom: '188px', width: '56px', height: '56px'
    });
    walkButton('chevron-left', 'left', {
      position: 'absolute', left: '40px', bottom: '124px', width: '56px', height: '56px'
    });
    walkButton('chevron-down', 'back', {
      position: 'absolute', left: '104px', bottom: '124px', width: '56px', height: '56px'
    });
    walkButton('chevron-right', 'right', {
      position: 'absolute', left: '168px', bottom: '124px', width: '56px', height: '56px'
    });

    return { journey, panel, notice, board, action, home, pause };
  }

  addListeners() {
    this.keys = this.keys || new Set();
    this.walk = this.walk || { along: 0, yaw: 0 };
    this.walkHold = this.walkHold || {};
    const WALK_KEYS = [
      'KeyW',
      'KeyS',
      'KeyA',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight'
    ];

    this.onKeyDown = (event) => {
      const code = event.code;
      if (['Space', 'Enter', 'KeyH', 'KeyP', 'Escape'].includes(code)) {
        event.preventDefault();
      }
      // The keys that walk the platform are held rather than pressed.
      if (WALK_KEYS.includes(code)) {
        event.preventDefault();
        this.keys.add(code);
        return;
      }
      if (event.repeat) return;
      if (code === 'KeyH') {
        this.goHome();
        return;
      }
      if (code === 'KeyP' || code === 'Escape') {
        this.togglePause();
        return;
      }
      if (code === 'Space' || code === 'Enter' || code === 'KeyE') this.act();
    };
    this.onKeyUp = (event) => this.keys.delete(event.code);
    this.onBlur = () => {
      this.keys.clear();
      if (this.walkHold) {
        for (const key of Object.keys(this.walkHold)) this.walkHold[key] = 0;
      }
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /// Walks the platform: the passenger moves along it with W and S, and turns
  /// their head with A and D, so the platform is walked rather than stood on.
  walkStep(dt) {
    const walk = this.walk;
    const hold = this.walkHold || {};
    const grip = (code, key) => (this.keys.has(code) || hold[key] ? 1 : 0);

    const forward =
      grip('KeyW', 'forward') + grip('ArrowUp', 'forward') -
      (grip('KeyS', 'back') + grip('ArrowDown', 'back'));
    const turn =
      grip('KeyA', 'left') + grip('ArrowLeft', 'left') -
      (grip('KeyD', 'right') + grip('ArrowRight', 'right'));

    if (forward) walk.along += forward * dt * 2.6;
    if (turn) walk.yaw += turn * dt * 1.25;

    const platform = STATIONS[this.stationIndex] || {};
    const span = Math.max(10, (platform.length || 100) / 2 - 5);
    walk.along = Math.max(-span, Math.min(span, walk.along));
    // The head turns all the way round rather than a quarter either way, so
     // the whole platform can be looked at while a service is waited for.
    walk.yaw = ((walk.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) %
      (Math.PI * 2) - Math.PI;
  }

  // --- the services ------------------------------------------------------

  /// Calls the next service into the platform: it is drawn from the stock on
  /// the line — modern or historical, it makes no difference — and some of
  /// them run through without stopping.
  callService() {
    const platform = STATIONS[this.stationIndex];
    if (!platform) return;

    const choice = UNITS[Math.floor(Math.random() * UNITS.length)];
    const unit = choice && choice.id !== 'freight' ? choice : UNITS[0];
    const model = buildTrain(unit);
    this.root.add(model.group);
    model.group.visible = true;

    const stops = Math.random() < 0.72;
    this.service = {
      unit,
      model,
      stops,
      doorsOpen: false,
      doorsTarget: 0,
      speed: 14,
      // It runs in from behind the platform, the way a service comes up to it.
      distance: platform.at - 620,
      target: stops ? platform.at : platform.at + 520,
      passed: false
    };
    this.waitClock = 0;

    this.message(
      stops
        ? `The ${unit.name} is coming in`
        : `The ${unit.name} is coming through — it does not stop`,
      'info'
    );
  }

  /// The platform the passenger is standing at, and the far end of the line
  /// the challenge is run to.
  platforms() {
    return STATIONS;
  }

  // --- the challenge -----------------------------------------------------

  act() {
    if (this.paused) return;

    if (this.state === 'arrived') {
      this.board();
      return;
    }
    if (this.state === 'reached') {
      this.alight();
      return;
    }
    if (this.state === 'won') {
      this.game.start(ExploreScene, this.line);
      return;
    }
    click();
    this.message('Wait for a service to stand at the platform', 'info');
  }

  board() {
    const service = this.service;
    if (!service || !this.state.includes('arrived')) return;

    this.state = 'riding';
    this.riding = {
      unit: service.unit,
      model: service.model,
      distance: service.distance,
      speed: 0,
      from: this.stationIndex,
      to: Math.min(this.stationIndex + 1, STATIONS.length - 1)
    };
    // The service the passenger got off the platform from goes on without
    // them: the ride is the one they are on.
    this.service = null;
    chime();
    haptic('doorChime');
    successTone();
    this.message(`Aboard the ${this.riding.unit.name} — next stop ${STATIONS[this.riding.to].name}`, 'good');
  }

  alight() {
    const station = STATIONS[this.stationIndex];
    // The train the passenger has just left goes on down the line without
    // them, out of the picture.
    if (this.riding) this.root.remove(this.riding.model.group);
    chime();
    haptic('doorChime');
    this.message(`Off at ${station.name}`, 'info');

    if (this.stationIndex >= STATIONS.length - 1) {
      this.win();
      return;
    }

    this.stationIndex += 1;
    this.state = 'waiting';
    this.riding = null;
    this.callService();
  }

  win() {
    this.state = 'won';
    successTone();
    haptic('stationStop');
    const first = STATIONS[0].name;
    const last = STATIONS[STATIONS.length - 1].name;
    this.message(`${last} — you made it from ${first} on the trains alone`, 'good');
  }

  // --- the ride ----------------------------------------------------------

  update(dt) {
    this.time += dt;
    if (this.messageTimer > 0) this.messageTimer -= dt;

    if (!this.paused) {
      if (this.state === 'waiting' || this.state === 'arrived') this.updateService(dt);
      if (this.state === 'riding') this.updateRide(dt);
    }

    // The platform is walked rather than stood on: the passenger moves along
    // it and looks about while the service comes in.
    if (this.state !== 'riding') this.walkStep(dt);

    this.positionCamera(dt);
    this.render();
    this.ui.action.disabled = !(this.state === 'arrived' || this.state === 'reached' || this.state === 'won');
  }

  /// The service coming up to the platform: it runs on a brake curve to where
  /// it is going, stands for its dwell, and then goes on.
  updateService(dt) {
    const service = this.service;
    if (!service) {
      this.waitClock += dt;
      if (this.waitClock > 1) this.callService();
      return;
    }

    const platform = STATIONS[this.stationIndex];
    const gap = service.target - service.distance;
    const want = Math.min(16, Math.sqrt(Math.max(0, 2 * 0.75 * Math.abs(gap))));
    service.speed += (want - service.speed) * Math.min(1, dt * 1.4);
    if (service.speed < 0.2) service.speed = 0;
    service.distance += service.speed * dt;

    // A service that stops is brought up to the mark rather than allowed to
    // run through it, and it counts as standing when it is on it.
    if (service.stops) service.distance = Math.min(service.distance, service.target);
    const atStand =
      service.stops && service.speed < 1.4 && Math.abs(gap) < 3;

    if (service.stops && atStand && this.state === 'waiting') {
      this.state = 'arrived';
      service.doorsTarget = 1;
      this.dwellLeft = DWELL;
      chime();
      haptic('doorChime');
      this.message(
        `The ${service.unit.name} is standing at ${platform.name} — board it`,
        'good'
      );
    } else if (this.state === 'arrived') {
      // The doors are released, and the service waits so long for a passenger.
      this.dwellLeft -= dt;
      service.doorsTarget = 1;
      if (this.dwellLeft <= 0) {
        service.doorsTarget = 0;
        service.stops = false;
        service.target = service.distance + 900;
        this.state = 'waiting';
        this.message('The doors shut and the service goes on without you', 'warn');
        failTone();
        this.waitClock = 0;
      }
    }

    if (!service.stops && service.distance > platform.at + 40 && !service.passed) {
      service.passed = true;
      this.message(`The ${service.unit.name} has gone through without stopping`, 'warn');
      this.waitClock = 0;
    }

    if (service.distance > platform.at + 560) {
      this.service = null;
      this.waitClock = 0;
      this.callService();
      return;
    }

    this.placeTrain(
      service.model,
      service.distance,
      service.speed,
      service.doorsTarget > 0.5
    );
  }

  /// The train the passenger is on: it draws away from the platform and runs
  /// on to the next one, on the same brake curve.
  updateRide(dt) {
    const ride = this.riding;
    if (!ride) return;

    const target = STATIONS[ride.to].at;
    const gap = target - ride.distance;
    const want = Math.min(20, Math.sqrt(Math.max(0, 2 * 0.8 * Math.abs(gap))));
    ride.speed += (want - ride.speed) * Math.min(1, dt * 1.2);
    if (ride.speed < 0.2 && Math.abs(gap) < 2) ride.speed = 0;
    ride.distance = Math.min(target, ride.distance + ride.speed * dt);

    this.placeTrain(ride.model, ride.distance, ride.speed, false);

    if (ride.speed < 0.25 && target - ride.distance < 0.6) {
      // It stands at the platform: the doors go, and the passenger gets off.
      this.stationIndex = ride.to;
      this.state = 'reached';
      chime();
      haptic('doorChime');
      this.message(
        this.stationIndex >= STATIONS.length - 1
          ? `${STATIONS[this.stationIndex].name} — this is the far end`
          : `Off at ${STATIONS[this.stationIndex].name} and wait for the next`,
        'good'
      );
    }
  }

  placeTrain(model, distance, speed, doorsOpen) {
    const point = routePoint(distance, 0);
    model.group.position.set(point.x, point.y, point.z);
    model.group.rotation.y = -point.theta;
    model.sync(1 / 60, {
      speed,
      headlights: true,
      glow: this.timeOfDay.headlightGlow,
      doorsOpen,
      aboard: 12,
      spark: 0,
      steam: 0
    });
  }

  // --- the picture -------------------------------------------------------

  /// Standing on the platform while a service is due, and riding in it once
  /// the passenger is aboard.
  positionCamera(dt) {
    const camera = this.game.camera;

    if (this.state === 'riding' && this.riding) {
      const ride = this.riding;
      const seat = routePoint(ride.distance + 3.2, 0, 2.75);
      camera.position.set(seat.x, seat.y, seat.z);
      const ahead = routePoint(ride.distance + 40, 0, 2.4);
      this.camTarget.set(ahead.x, ahead.y, ahead.z);
      camera.lookAt(this.camTarget);
      return;
    }

    const platform = STATIONS[this.stationIndex];
    if (!platform) return;
    const walk = this.walk || { along: 0, yaw: 0 };
    // The passenger stands at the platform edge, a step up from where they
    // have walked to, looking back down the line the service comes in by.
    const at = platform.at - 6 + walk.along;
    // The passenger waits at the platform edge, in front of the queue that
    // stands behind them rather than inside it.
    const stand = routePoint(at, -1.4, PLATFORM_TOP + 1.65);
    camera.position.set(stand.x, stand.y, stand.z);

    const ahead = routePoint(at - 90, -2.0, PLATFORM_TOP + 1.5);
    const dx = ahead.x - stand.x;
    const dz = ahead.z - stand.z;
    const cos = Math.cos(walk.yaw);
    const sin = Math.sin(walk.yaw);
    this.camTarget.set(
      stand.x + dx * cos + dz * sin,
      ahead.y,
      stand.z - dx * sin + dz * cos
    );
    camera.lookAt(this.camTarget);
  }

  // --- the card ----------------------------------------------------------

  render() {
    const ui = this.ui;
    const first = STATIONS[0].name;
    const last = STATIONS[STATIONS.length - 1].name;
    const station = STATIONS[this.stationIndex];
    const left = STATIONS.length - 1 - this.stationIndex;

    ui.journey.textContent =
      `${first} → ${last}\n` +
      (this.state === 'won'
        ? `${last} · the challenge is done`
        : `${station.name} · ${left} ${left === 1 ? 'stop' : 'stops'} to go`);

    let line = '';
    if (this.state === 'waiting') {
      line = this.service
        ? this.service.stops
          ? `The ${this.service.unit.name} is coming in · ${formatMetres(
              station.at - this.service.distance
            )}`
          : `The ${this.service.unit.name} is passing through`
        : 'Waiting for a service';
    } else if (this.state === 'arrived') {
      line = `The ${this.service.unit.name} is at the platform\n` +
        `Board it · ${Math.ceil(this.dwellLeft)}s before it goes`;
    } else if (this.state === 'riding') {
      line = `Aboard the ${this.riding.unit.name}\n` +
        `Next stop ${STATIONS[this.riding.to].name} · ${formatMetres(
          STATIONS[this.riding.to].at - this.riding.distance
        )}`;
    } else if (this.state === 'reached') {
      line = `At ${STATIONS[this.stationIndex].name}\n` +
        (this.stationIndex >= STATIONS.length - 1
          ? 'Get off — this is the far end'
          : 'Get off and wait for the next');
    } else if (this.state === 'won') {
      line = `You rode the whole line\nPress again to ride it afresh`;
    }

    ui.panel.textContent = line;

    // The board over the platform: the next service, whether it stops at this
    // platform, and how far off it is.
    const service = this.service;
    const coming =
      this.state === 'waiting' || this.state === 'arrived' ? service : null;
    ui.board.textContent =
      `Next at ${station.name}\n` +
      (this.state === 'arrived' && service
        ? `${service.unit.name} · at the platform · ${Math.ceil(this.dwellLeft)}s`
        : coming
          ? `${coming.unit.name} · ${
              coming.stops ? 'stops here' : 'passes through'
            } · ${formatMetres(station.at - coming.distance)}`
          : this.state === 'riding'
            ? `${this.riding.unit.name} · aboard`
            : '—');

    if (this.paused) {
      ui.panel.textContent = 'Paused · P or Escape carries on';
    }

    if (this.messageTimer > 0) {
      ui.notice.style.display = 'block';
      ui.notice.textContent = this.messageText;
    } else {
      ui.notice.style.display = 'none';
    }

    ui.action.setAttribute(
      'aria-label',
      this.state === 'arrived'
        ? 'Board the train'
        : this.state === 'reached'
          ? 'Get off'
          : this.state === 'won'
            ? 'Ride again'
            : 'Wait'
    );
  }

  message(text, kind = 'info') {
    this.messageText = text;
    this.messageTimer = 4.5;
  }

  togglePause() {
    this.paused = !this.paused;
    click();
  }

  goHome() {
    if (this.game.home) this.game.start(this.game.home);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    clearHUD();
  }
}
