// Life about the stations and the crossing: cars driving the forecourt road
// past each platform, people walking the footpaths in and out, and the queue at
// the level crossing with its brake lights on while the barriers are down and
// drawing away once they lift. It all works by itself.

import * as THREE from 'three';
import { routePoint } from './route.js';
import { guardWhistle as staffWhistle } from './audio.js';

const PAINT = [0xb3402f, 0x2f5f8a, 0xdfe3e6, 0x3b3f44, 0x8a8f95, 0x6a7f4a];
const COATS = [0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a];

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

function person(colour) {
  const group = new THREE.Group();
  const legs = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.85, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 1 })
  );
  legs.position.y = 0.43;
  group.add(legs);
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.62, 0.26),
    new THREE.MeshStandardMaterial({ color: colour, roughness: 1 })
  );
  torso.position.y = 1.12;
  group.add(torso);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe8c3a0, roughness: 1 })
  );
  head.position.y = 1.55;
  group.add(head);
  return group;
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
      const model = person(COATS[(stationIndex + i) % COATS.length]);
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
    const model = person(0xd9a521);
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
  const queue = [];
  if (crossing) {
    for (let i = 0; i < 4; i++) {
      const model = car(PAINT[i % PAINT.length]);
      model.group.position.set(8 - i * 5.4, 0, 11);
      model.group.rotation.y = Math.PI / 2;
      crossing.add(model.group);
      queue.push({ model, x: 8 - i * 5.4, brake: true });
    }
  }

  let barriersOpen = false;
  let held = 0;
  let rest = 0;

  return {
    group,

    /// One frame of the life about the line: the cars and the people go
    /// about their business, and the crossing queue waits, draws away and
    /// comes back again as the barriers work.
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
            staffWhistle();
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

      // The barriers drop as the train comes up to the crossing and lift
      // once it has gone through it; the queue waits with its brake lights
      // on while they are down.
      if (!crossing) return;
      const at = crossing.position;
      const near = Math.abs(playerDistance - 250) < 620;

      if (!barriersOpen) {
        if (playerDistance > 290) {
          barriersOpen = true;
          held = 0;
        }
      } else {
        held += dt;
        if (held > 11) {
          barriersOpen = false;
          rest = 0;
          queue.forEach((entry, index) => {
            entry.x = 8 - index * 5.4;
            entry.model.group.visible = true;
            entry.model.group.position.x = entry.x;
            entry.model.brake.emissiveIntensity = 1.3;
          });
        }
      }

      const target = barriersOpen ? 1.1 : 0;
      for (const barrier of crossing.userData.barriers || []) {
        barrier.pivot.rotation.z +=
          (barrier.side * target - barrier.pivot.rotation.z) * Math.min(1, dt * 2.4);
      }

      for (const entry of queue) {
        if (barriersOpen) {
          entry.model.brake.emissiveIntensity = 0.05;
          entry.x -= 7 * dt;
          if (entry.x < -44) entry.model.group.visible = false;
          entry.model.group.position.x = entry.x;
        }
      }
      if (!barriersOpen && near) {
        for (const entry of queue) entry.model.brake.emissiveIntensity = 1.3;
      }
    }
  };
}
