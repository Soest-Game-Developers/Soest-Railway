// Life about the stations and the crossing: cars driving the forecourt road
// past each platform, people walking the footpaths in and out, and the queue at
// the level crossing with its brake lights on while the barriers are down and
// drawing away once they lift. It all works by itself.

import * as THREE from 'three';
import { routePoint } from './route.js';
import { buildPerson } from './person.js';

const PAINT = [0xb3402f, 0x2f5f8a, 0xdfe3e6, 0x3b3f44, 0x8a8f95, 0x6a7f4a];
const COATS = [0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a];

// The wheels are the same on every car that passes, so they are made once.
const TYRE = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.95 });
const TYRE_GEO = new THREE.BoxGeometry(0.22, 0.52, 0.62);

function car(colour) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.9, 4.0),
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.45, metalness: 0.25 })
  );
  body.position.y = 0.6;
  group.add(body);
  group.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.7, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x1b2530, roughness: 0.3, metalness: 0.4 })
    )
  ).children.at(-1).position.set(0, 1.25, -0.2);
  // The car stands on four wheels rather than lying on the road as a box.
  for (const along of [-1.25, 1.25]) {
    for (const across of [-0.82, 0.82]) {
      const wheel = new THREE.Mesh(TYRE_GEO, TYRE);
      wheel.position.set(across, 0.28, along);
      group.add(wheel);
    }
  }
  const brake = new THREE.MeshStandardMaterial({
    color: 0x3a0d0a,
    emissive: 0xff2a1a,
    emissiveIntensity: 1.3
  });
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.05), brake);
    lamp.position.set(side * 0.65, 0.7, 2.02);
    group.add(lamp);
  }
  return { group, brake };
}

function figure(coat) {
  return buildPerson({
    coat,
    trousers: 0x2b3340,
    skin: 0xe8c3a0,
    hair: 0x2a1d16
  });
}


export function buildLife(stations, crossing) {
  const group = new THREE.Group();

  // --- the forecourt road past each station ------------------------------
  const drivers = [];
  const walkers = [];
  stations.forEach((station, stationIndex) => {
    for (let i = 0; i < 2; i++) {
      const model = car(PAINT[(stationIndex + i) % PAINT.length]);
      group.add(model.group);
      drivers.push({
        model,
        lateral: -22 - i * 4,
        from: station.at - 26,
        to: station.at + 26,
        distance: station.at - 26 + ((i + 1) / 3) * 52,
        speed: i % 2 ? -6 : 6
      });
    }
    for (let i = 0; i < 3; i++) {
      const model = figure(COATS[(stationIndex + i) % COATS.length]);
      group.add(model);
      walkers.push({
        model,
        lateral: -14.5 - (i % 2) * 1.6,
        from: station.at - 22,
        to: station.at + 22,
        distance: station.at - 22 + ((i + 1) / 4) * 44,
        speed: i % 2 ? -1.3 : 1.3
      });
    }
  });

  // --- the staff at every station, off the train and back on again --------
  const crew = [];
  stations.forEach((station, stationIndex) => {
    const model = figure(0xd9a521);
    model.visible = false;
    group.add(model);
    crew.push({
      model,
      at: station.at,
      phase: 'rest',
      timer: 2 + stationIndex * 1.6,
      lateral: -1.35
    });
  });

  // --- the queue at the level crossing -----------------------------------
  // The cars wait in the lane of the road that runs across the line, drawn up
  // behind the barriers rather than on the rails the road crosses.
  const queue = [];
  if (crossing) {
    for (let i = 0; i < 4; i++) {
      const model = car(PAINT[i % PAINT.length]);
      const x = 12.5 + i * 5.8;
      model.group.position.set(x, 0, -2.7);
      // They stand along the road, facing the crossing they are held at.
      model.group.rotation.y = Math.PI / 2;
      crossing.add(model.group);
      queue.push({ model, x });
    }
  }

  let barriersOpen = false;
  let flashClock = 0;
  let ringing = false;

  return {
    group,

    /// Whether the crossing is warning: the lamps flash and the bell rings.
    get ringing() {
      return ringing;
    },

    /// One frame of the life about the line: the cars and the people go
    /// about their business, and the crossing warns as the train comes up to
    /// it — the red lamps flashing, the queue held with its brake lights
    /// on — until it has passed and the barriers lift for the road again.
    update(dt, playerDistance) {
      for (const drive of drivers) {
        drive.distance += drive.speed * dt;
        if (drive.distance > drive.to) drive.distance = drive.from;
        if (drive.distance < drive.from) drive.distance = drive.to;
        const point = routePoint(drive.distance, drive.lateral);
        drive.model.group.position.set(point.x, 0, point.z);
        drive.model.group.rotation.y = -point.theta + (drive.speed < 0 ? Math.PI : 0);
      }

      for (const walk of walkers) {
        walk.distance += walk.speed * dt;
        if (walk.distance > walk.to) walk.distance = walk.from;
        if (walk.distance < walk.from) walk.distance = walk.to;
        const point = routePoint(walk.distance, walk.lateral);
        walk.model.position.set(point.x, 0, point.z);
        walk.model.rotation.y = -point.theta + (walk.speed < 0 ? Math.PI : 0);
      }

      // The staff: one steps off the train at every station, blows the
      // whistle along the platform, and steps back aboard again.
      for (let i = 0; i < crew.length; i++) {
        const member = crew[i];
        if (member.phase === 'rest') {
          member.timer -= dt;
          if (member.timer <= 0) {
            member.phase = 'out';
            member.timer = 0;
            member.model.visible = true;
          }
          continue;
        }

        member.timer += dt;
        if (member.phase === 'out') {
          const step = Math.min(1, member.timer / 1.2);
          member.lateral = -1.35 - step * 2.3;
          if (step >= 1) {
            member.phase = 'whistle';
            member.timer = 0;
          }
        } else if (member.phase === 'whistle') {
          if (member.timer > 1.5) {
            member.phase = 'back';
            member.timer = 0;
          }
        } else {
          const step = Math.min(1, member.timer / 1.2);
          member.lateral = -3.65 + step * 2.3;
          if (step >= 1) {
            member.phase = 'rest';
            member.model.visible = false;
            member.timer = 7 + Math.random() * 7;
          }
        }

        const point = routePoint(member.at, member.lateral);
        member.model.position.set(point.x, 0, point.z);
        member.model.rotation.y =
          -point.theta + (member.phase === 'whistle' ? Math.PI / 2 : 0);
      }

      if (!crossing) return;

      // The crossing is closed for the train as it comes up to it, and the
      // road runs again once it has gone through: the queue waits with its
      // brake lights on, and then draws away.
      const gap = playerDistance - 250;
      if (!barriersOpen && gap >= 40) {
        barriersOpen = true;
        ringing = false;
        queue.forEach((entry, index) => {
          entry.model.brake.emissiveIntensity = 0.05;
        });
      }

      ringing = !barriersOpen && gap > -280 && gap < 40;

      // The lamps flash on the posts while it is warning, and go out once
      // the barriers are up.
      const lamps = crossing.userData.lamps;
      flashClock += dt;
      const lit = ringing && Math.floor(flashClock / 0.26) % 2 === 0;
      if (lamps) lamps.material.emissiveIntensity = lit ? 1.9 : 0.06;

      const target = barriersOpen ? 1 : 0;
      for (const barrier of crossing.userData.barriers || []) {
        // The arm turns up about its pivot, the same way on both sides of
        // the road, so `lift` carries which way that is.
        barrier.pivot.rotation.x +=
          (barrier.lift * target - barrier.pivot.rotation.x) * Math.min(1, dt * 2.4);
      }

      for (const entry of queue) {
        if (barriersOpen) {
          entry.model.brake.emissiveIntensity = 0.05;
          entry.x -= 7 * dt;
          if (entry.x < -36) entry.model.group.visible = false;
          entry.model.group.position.x = entry.x;
        } else {
          entry.model.brake.emissiveIntensity = 1.3;
        }
      }
    }
  };
}
