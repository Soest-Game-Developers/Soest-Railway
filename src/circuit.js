// The coast circuit beside Zandvoort aan Zee: the track laid out in the dunes
// with the cars going round it, seen from the line as the train comes in to the
// seaside station.

import * as THREE from 'three';
import { routePoint } from './route.js';

/// The circuit as it lies on the ground, in metres from its own centre: the
/// long straight past the pits, the sweep out through the dunes and the bends
/// that bring the cars back onto the straight.
const SHAPE = [
  [-120, -170],
  [110, -180],
  [165, -120],
  [170, 40],
  [140, 120],
  [70, 150],
  [-30, 145],
  [-110, 105],
  [-160, 30],
  [-165, -80],
  [-150, -150]
];

const TRACK_WIDTH = 15;

/// One racing car: a low monocoque with its nose, both wings, the halo over
/// the cockpit and the four wheels on their axles.
function buildRacer(accent) {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x1a2340, roughness: 0.45, metalness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.85 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.95 });

  const part = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The monocoque, the nose ahead of it and the sidepods.
  part(new THREE.BoxGeometry(0.95, 0.46, 3.0), body, 0, 0.52, 0);
  part(new THREE.BoxGeometry(0.55, 0.28, 1.9), body, 0, 0.46, -2.2);
  part(new THREE.BoxGeometry(0.5, 0.22, 0.5), trim, 0, 0.52, -3.2);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.32, 0.36, 1.2), trim, side * 0.62, 0.46, 0.1);
  }

  // The front wing with its endplates, and the rear wing over its pillar.
  part(new THREE.BoxGeometry(2.0, 0.07, 0.62), carbon, 0, 0.22, -3.0);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.07, 0.28, 0.66), trim, side * 0.98, 0.32, -3.0);
  }
  part(new THREE.BoxGeometry(1.3, 0.1, 0.44), carbon, 0, 1.0, 1.5);
  part(new THREE.BoxGeometry(0.08, 0.5, 0.08), carbon, 0, 0.75, 1.5);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.06, 0.6, 0.72), trim, side * 0.62, 0.86, 1.5);
  }

  // The cockpit opening and the halo over it.
  part(new THREE.BoxGeometry(0.46, 0.12, 0.7), carbon, 0, 0.74, -0.35);
  part(new THREE.BoxGeometry(0.7, 0.06, 0.06), carbon, 0, 0.98, -0.75);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.06, 0.24, 0.06), carbon, side * 0.34, 0.88, -0.5);
  }

  // The wheels, turned on their axles as the car runs.
  const wheels = [];
  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14);
  wheelGeometry.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.18, 0.18, 0.38, 10);
  rim.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.86, -2.0], [0.86, -2.0], [-0.92, 1.5], [0.92, 1.5]]) {
    const wheel = new THREE.Mesh(wheelGeometry, rubber);
    wheel.position.set(x, 0.42, z);
    group.add(wheel);
    wheels.push(wheel);
    const hub = new THREE.Mesh(rim, trim);
    hub.position.set(x, 0.42, z);
    group.add(hub);
  }

  return { group, wheels };
}

/// The circuit at a place on the line, with the cars already going round it.
/// `lateral` is how far off the running line it lies, on the dune side.
export function buildCircuit(at, lateral = 175) {
  const origin = routePoint(at, lateral);
  const group = new THREE.Group();
  group.position.set(origin.x, origin.y, origin.z);
  group.rotation.y = -origin.theta;

  const curve = new THREE.CatmullRomCurve3(
    SHAPE.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'catmullrom',
    0.4
  );
  const length = curve.getLength();

  // --- the track itself ---------------------------------------------------
  // The asphalt is one instanced strip: a short length of road stood at every
  // step of the curve, so the whole circuit costs a single draw.
  const steps = 220;
  const segment = length / steps + 1.4;
  const asphalt = new THREE.InstancedMesh(
    new THREE.BoxGeometry(TRACK_WIDTH, 0.06, 1),
    new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.95 }),
    steps
  );
  const lines = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.55, 0.02, 1),
    new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.9 }),
    steps * 2
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    dummy.position.set(point.x, 0.06, point.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, segment);
    dummy.updateMatrix();
    asphalt.setMatrixAt(i, dummy.matrix);

    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);
    for (const [side, index] of [[-1, 0], [1, 1]]) {
      dummy.position.set(
        point.x + nx * side * (TRACK_WIDTH / 2 - 0.7),
        0.1,
        point.z + nz * side * (TRACK_WIDTH / 2 - 0.7)
      );
      dummy.scale.set(1, 1, segment);
      dummy.updateMatrix();
      lines.setMatrixAt(i * 2 + index, dummy.matrix);
    }
  }
  asphalt.instanceMatrix.needsUpdate = true;
  lines.instanceMatrix.needsUpdate = true;
  group.add(asphalt);
  group.add(lines);

  // The start and finish line, and the gantry over it.
  const start = curve.getPointAt(0);
  const startTangent = curve.getTangentAt(0);
  const startYaw = Math.atan2(startTangent.x, startTangent.z);
  const finish = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_WIDTH, 0.02, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xf2f3f4, roughness: 0.85 })
  );
  finish.position.set(start.x, 0.11, start.z);
  finish.rotation.y = startYaw;
  group.add(finish);

  const gantry = new THREE.Group();
  gantry.position.set(start.x, 0, start.z);
  gantry.rotation.y = startYaw;
  group.add(gantry);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.6, metalness: 0.4 });
  const banner = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), steel);
    post.position.set(side * (TRACK_WIDTH / 2 + 1.4), 4.5, 0);
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH + 3.6, 1.5, 1.2), banner);
  beam.position.y = 9.4;
  gantry.add(beam);

  // The pits and the grandstand along the straight, so the place reads as a
  // race track rather than a road laid out in the sand.
  const pitWall = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.8 });
  const pits = new THREE.Mesh(new THREE.BoxGeometry(9, 6.5, 110), pitWall);
  pits.position.set(-24, 3.2, -30);
  pits.rotation.y = startYaw;
  group.add(pits);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 90), steel);
  stand.position.set(26, 3.4, -30);
  stand.rotation.y = startYaw;
  group.add(stand);

  // --- the cars ------------------------------------------------------------
  const cars = [];
  const accents = [0xc8102e, 0xf2c500, 0x1f9e8f];
  for (let i = 0; i < 3; i++) {
    const racer = buildRacer(accents[i]);
    group.add(racer.group);
    cars.push({
      group: racer.group,
      wheels: racer.wheels,
      t: i * 0.32,
      speed: 46 + i * 2.2
    });
  }

  return {
    group,

    /// One frame of the race: the cars run on round the circuit, each at its
    /// own pace, their wheels turning with the road.
    update(dt) {
      for (const car of cars) {
        car.t = (car.t + (car.speed / length) * dt) % 1;
        const point = curve.getPointAt(car.t);
        const tangent = curve.getTangentAt(car.t);
        car.group.position.set(point.x, 0.09, point.z);
        car.group.rotation.y = Math.atan2(tangent.x, tangent.z);
        const spin = (car.speed * dt) / 0.42;
        for (const wheel of car.wheels) wheel.rotation.x -= spin;
      }
    }
  };
}
