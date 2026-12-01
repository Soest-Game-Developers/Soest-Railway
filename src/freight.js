// The goods workings: a container flat set drawn by an electric locomotive,
// working the other way down the far road, and a rake of coal wagons coming
// the driver's way and put into the loop to stand there. They are long, they
// sound like goods trains, and one of them is always somewhere ahead on the
// line, which is why the signals are read as well as the next stop.

import * as THREE from 'three';
import { routePoint, ROUTE_LENGTH } from './route.js';
import { RAIL_TOP } from './world.js';

const WHEEL_RADIUS = 0.45;
const WHEEL_Y = RAIL_TOP + WHEEL_RADIUS;
const FAR_ROAD = 8.4;
/// Where the loop lies, in route metres, and how far off the running line.
// The loop is the middle road, which is laid there: the rake stands in it
// rather than out on the verge beside the line.
export const LOOP = { from: 1440, to: 1660, lateral: 4.2 };

const CONTAINERS = [0xb3402f, 0x2f5f8a, 0x3f7a4f, 0xc99a3a, 0x6a6f75, 0x8a4f6a];

const steel = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.8 });
const under = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.9 });
const roof = new THREE.MeshStandardMaterial({ color: 0x5b626b, roughness: 0.7 });
const brass = new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 0.6 });
const wagonWood = new THREE.MeshStandardMaterial({ color: 0x6a4a34, roughness: 0.95 });
const coal = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 1 });

function box(parent, width, height, depth, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function bogies(group, length) {
  for (const z of [-length / 2 + 3.2, length / 2 - 3.2]) {
    box(group, 2.2, 0.62, 3.0, 0, 0.95, z, under);
    for (const axle of [-1, 1]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.16, 16),
          under
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.72, WHEEL_Y, z + axle);
        group.add(wheel);
      }
    }
  }
}

/// The diesel locomotive at the head of the container set: a tall orange body
/// with its white band, its cab at the front and its exhaust on the roof.
function buildLoco() {
  const group = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xe2662c, roughness: 0.6 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.6 });
  const glassDark = new THREE.MeshStandardMaterial({ color: 0x121a24, roughness: 0.3 });

  box(group, 2.9, 3.0, 16, 0, 2.7, 0, orange);
  // The white band along both flanks, as the operator paints its diesels.
  for (const side of [-1, 1]) {
    box(group, 0.06, 0.7, 15.4, side * 1.47, 1.55, 0, cream);
  }
  box(group, 2.7, 0.5, 15.6, 0, 4.35, 0, roof);
  box(group, 2.6, 1.5, 2.6, 0, 1.7, -7.2, under);
  for (const side of [-1, 1]) {
    box(group, 0.1, 0.9, 1.6, side * 1.45, 3.4, -4.6, glassDark);
  }
  // A diesel: its exhaust on the roof rather than a pantograph on the wire.
  box(group, 1.7, 0.12, 3.4, 0, 4.57, 2.0, roof);
  box(group, 0.5, 0.4, 0.5, 0, 4.6, 4.6, under);
  bogies(group, 16);
  box(group, 2.6, 0.35, 15, 0, 1.2, 0, under);
  return { group };
}

/// A flat wagon with a container on it.
function buildFlat(colour) {
  const group = new THREE.Group();
  box(group, 2.8, 0.28, 18, 0, 1.25, 0, steel);
  box(
    group,
    2.55,
    2.6,
    12,
    0,
    2.65,
    0,
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8 })
  );
  for (const side of [-1, 1]) {
    box(group, 0.05, 2.4, 0.05, side * 1.29, 2.6, -5.9, steel);
    box(group, 0.05, 2.4, 0.05, side * 1.29, 2.6, 5.9, steel);
  }
  bogies(group, 18);
  return { group };
}

/// An open coal wagon with its heap.
function buildCoalWagon() {
  const group = new THREE.Group();
  box(group, 2.8, 1.7, 12, 0, 2.05, 0, wagonWood);
  box(group, 2.5, 0.7, 10.6, 0, 2.85, 0, coal);
  for (const side of [-1, 1]) {
    box(group, 0.08, 1.7, 12, side * 1.34, 2.05, 0, steel);
  }
  bogies(group, 12);
  return { group };
}

/// One set: a locomotive and its wagons behind it, with each car's place in
/// the formation.
function buildSet(kind, wagons) {
  const group = new THREE.Group();
  const cars = [];
  let offset = 0;
  const add = (model, length) => {
    group.add(model.group);
    cars.push({ group: model.group, offset });
    offset += length + 1.0;
  };

  add(buildLoco(), 16);
  for (let i = 0; i < wagons; i++) {
    add(kind === 'container' ? buildFlat(CONTAINERS[i % CONTAINERS.length]) : buildCoalWagon(), kind === 'container' ? 18 : 12);
  }
  return { group, cars, length: offset };
}

export function buildFreight() {
  const group = new THREE.Group();

  // The container set, working the other way down the far road.
  const container = buildSet('container', 5);
  group.add(container.group);
  const passing = {
    set: container,
    distance: ROUTE_LENGTH * 0.35,
    lateral: FAR_ROAD,
    speed: 22,
    backs: true,
    sound: 0,
    horns: new Set()
  };

  // The coal rake, ahead of the driver on the running line and then put into
  // the loop to stand there.
  const coalSet = buildSet('coal', 6);
  group.add(coalSet.group);
  const loop = {
    set: coalSet,
    distance: 1180 + coalSet.length,
    lateral: 0,
    speed: 18,
    backs: false,
    phase: 'run',
    standing: false,
    sound: 0
  };

  return {
    group,
    passing,
    loop,

    /// The loop points are pulled back behind the train, and the signal is off
    /// for the coal rake: it draws out of the loop and away up the line, and
    /// the loop is left empty. Nothing happens until it is standing in the
    /// loop, which is what the box holds it there for.
    release() {
      if (loop.phase !== 'loop') return false;
      loop.phase = 'release';
      return true;
    },

    /// One frame of the goods workings. The road the box has given the coal
    /// rake is `road`: 'loop' puts it into the loop, 'running' sends it on
    /// down the running line, and nothing at all leaves it standing at the
    /// loop points waiting to be given one. Returns the gap to the rake while
    /// it is on the driver's own road, in metres, and how loud the goods
    /// trains are.
    update(dt, playerDistance, road) {
      // The container set runs the other way and is drawn round again once
      // it has gone off the far end of the line.
      passing.distance -= passing.speed * dt;
      if (passing.distance < -passing.set.length - 120) {
        passing.distance = ROUTE_LENGTH + 260;
        passing.horns.clear();
      }

      // The rake works slowly ahead of the driver and comes to a stand at the
      // loop points, where it waits for the box to set its road: drawn into
      // the loop it stands there for the rest of the day, and sent on down the
      // running line it keeps going past the points.
      if (loop.phase === 'run') {
        loop.distance += loop.speed * dt;
        if (loop.distance >= LOOP.from + loop.set.length) loop.phase = 'hold';
      } else if (loop.phase === 'hold' && road) {
        loop.phase = road === 'loop' ? 'take' : 'line';
      } else if (loop.phase === 'take') {
        // Through the points and into the loop, the road laid in under it.
        loop.distance += loop.speed * dt;
        loop.lateral += (LOOP.lateral - loop.lateral) * Math.min(1, dt * 1.4);
        if (loop.distance >= LOOP.from + loop.set.length + 90) {
          loop.phase = 'loop';
          loop.lateral = LOOP.lateral;
        }
      } else if (loop.phase === 'line') {
        loop.distance += loop.speed * dt;
      } else if (loop.phase === 'release') {
        // The points are back behind the train and the signal is off for the
        // rake: it draws out of the loop road and onto the running line.
        loop.distance += loop.speed * dt;
        loop.lateral += (0 - loop.lateral) * Math.min(1, dt * 1.1);
        if (Math.abs(loop.lateral) < 0.2) {
          loop.lateral = 0;
          loop.phase = 'away';
        }
      } else if (loop.phase === 'away') {
        // Away up the line behind the service, never closing on it: the goods
        // keeps its distance rather than running up the back of the train.
        const keep = Math.max(loop.distance, playerDistance - 200);
        loop.distance = Math.min(keep, loop.distance + loop.speed * 1.3 * dt);
        if (loop.distance > ROUTE_LENGTH + loop.set.length + 240) loop.phase = 'gone';
      }
      loop.standing = loop.phase === 'loop' || loop.phase === 'hold';

      // The cars of each set stand along the line, each in its own place.
      const place = (entry) => {
        for (const car of entry.set.cars) {
          const at = entry.backs
            ? entry.distance + car.offset
            : entry.distance - car.offset;
          const point = routePoint(at, entry.lateral);
          car.group.visible = at > -60 && at < ROUTE_LENGTH + 60;
          car.group.position.set(point.x, point.y, point.z);
          car.group.rotation.order = 'YXZ';
          car.group.rotation.set(
            0,
            -point.theta + (entry.backs ? Math.PI : 0),
            0
          );
        }
        entry.set.group.visible = false;
      };
      place(passing);
      place(loop);

      // How loud the workings are: the nearer one, on either road.
      const near = (entry) => {
        const gap = Math.abs(entry.distance - playerDistance);
        return Math.max(0, 1 - gap / 260) * 0.16;
      };
      const sound = Math.max(near(passing), near(loop));
      passing.sound = near(passing);
      loop.sound = near(loop);

      // The gap to the tail of the rake on the driver's own road, which is
      // what catching it up means: positive while it is still ahead. It is
      // off the driver's road only once it has been drawn into the loop.
      const tail = loop.distance - loop.set.length;
      // Off the driver's own road, so nothing to catch up: standing in the
      // loop, drawing out of it, or away up the line behind the train.
      const off =
        loop.phase === 'loop' ||
        loop.phase === 'release' ||
        loop.phase === 'away' ||
        loop.phase === 'gone';
      const gap = off ? Infinity : tail - playerDistance;

      return { sound, gap, loop, passing };
    }
  };
}
