// The aircraft working the airport: airliners standing at the threshold,
// rolling down the runway beside the line and climbing away over the polder,
// one after another, so a service into Schiphol sees aeroplanes leaving.

import * as THREE from 'three';
import { routePoint } from './route.js';

const BLUE = 0x0a9ad8;
const WHITE = 0xf2f5f7;
const DARK = 0x1b2026;

/// One airliner: the fuselage with its nose and its cockpit glass, the wings
/// and their engines, the white tail fin and the windows down the side.
function buildAirliner() {
  const group = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.42, metalness: 0.15 });
  const white = new THREE.MeshStandardMaterial({ color: WHITE, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.6 });

  const part = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The fuselage, nose towards -z, and the white belly under it.
  const fuselage = new THREE.CylinderGeometry(1.8, 1.8, 30, 16);
  fuselage.rotateX(Math.PI / 2);
  part(fuselage, blue, 0, 0, 0);
  part(new THREE.BoxGeometry(2.9, 1.1, 26), white, 0, -1.1, 0);
  const nose = new THREE.SphereGeometry(1.8, 16, 12);
  nose.scale(1, 1, 1.5);
  part(nose, blue, 0, 0, -15);
  part(new THREE.BoxGeometry(2.2, 0.5, 0.6), dark, 0, 0.9, -15.4);

  // The windows down each side, one dark strip to a side.
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.12, 0.42, 22), dark, side * 1.72, 0.5, -1);
  }

  // The wings, swept back a little, and the two engines under them.
  for (const side of [-1, 1]) {
    const wing = part(new THREE.BoxGeometry(15, 0.34, 4.6), grey, side * 8.6, -0.7, 1.4);
    wing.rotation.y = side * 0.2;
    const nacelle = new THREE.CylinderGeometry(0.9, 0.9, 3.8, 12);
    nacelle.rotateX(Math.PI / 2);
    part(nacelle, white, side * 5.6, -1.9, 1.0);
    part(new THREE.CylinderGeometry(0.78, 0.78, 0.3, 12).rotateX(Math.PI / 2), dark, side * 5.6, -1.9, -0.95);
  }

  // The tailplane, and the fin standing over the rear of the fuselage.
  part(new THREE.BoxGeometry(11, 0.3, 3.2), grey, 0, 0.4, 13.2);
  const fin = part(new THREE.BoxGeometry(0.4, 5.2, 4.6), white, 0, 3.0, 12.8);
  fin.rotation.x = 0.12;
  part(new THREE.BoxGeometry(0.44, 1.8, 4.4), blue, 0, 1.2, 12.8);

  // The gear, which is under the aircraft until it has rotated off the runway.
  const gear = new THREE.Group();
  group.add(gear);
  const leg = new THREE.CylinderGeometry(0.16, 0.16, 1.6, 8);
  for (const [x, z] of [[0, -11], [-2.4, 4], [2.4, 4]]) {
    const strut = new THREE.Mesh(leg, grey);
    strut.position.set(x, -2.2, z);
    gear.add(strut);
    const tyre = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 10);
    tyre.rotateZ(Math.PI / 2);
    const wheel = new THREE.Mesh(tyre, dark);
    wheel.position.set(x, -3.1, z);
    gear.add(wheel);
  }

  return { group, gear };
}

// One departure to the next: the aircraft stands at the threshold, rolls, and
// is away over the polder before the next one lines up.
const CYCLE = 36;
const WAIT = 6;
const ROLL = 17;
const ACCEL = 3.4;
const CLIMB = 3.6;

/// The runway and the aircraft working it, laid beside the line at the place
/// the service comes into the airport.
export function buildAircraft(at, lateral = -180) {
  const group = new THREE.Group();

  // The runway is a straight line taken from the route, so it lies in the same
  // country and runs the way the line does at that point.
  const threshold = routePoint(at - 200, lateral);
  const ahead = routePoint(at - 80, lateral);
  const dx = ahead.x - threshold.x;
  const dz = ahead.z - threshold.z;
  const span = Math.hypot(dx, dz) || 1;
  const dirX = dx / span;
  const dirZ = dz / span;
  const yaw = Math.atan2(-dirX, -dirZ);

  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(48, 0.12, 1100),
    new THREE.MeshStandardMaterial({ color: 0x43474d, roughness: 0.95 })
  );
  runway.position.set(
    threshold.x + dirX * 500,
    threshold.y + 0.06,
    threshold.z + dirZ * 500
  );
  runway.rotation.y = yaw;
  group.add(runway);

  // The centreline down the middle of it, as dashes.
  const dashes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.1, 0.04, 22),
    new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.9 }),
    22
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 22; i++) {
    const along = 20 + i * 46;
    dummy.position.set(
      threshold.x + dirX * along,
      threshold.y + 0.14,
      threshold.z + dirZ * along
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
  group.add(dashes);

  // The apron it stands on between flights, at the threshold end.
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(120, 0.1, 160),
    new THREE.MeshStandardMaterial({ color: 0x8f9295, roughness: 0.95 })
  );
  apron.position.set(
    threshold.x + dirX * -40,
    threshold.y + 0.05,
    threshold.z + dirZ * -40
  );
  apron.rotation.y = yaw;
  group.add(apron);

  // --- the aircraft ---------------------------------------------------------
  const aircraft = [];
  for (let i = 0; i < 3; i++) {
    const airliner = buildAirliner();
    group.add(airliner.group);
    aircraft.push({
      group: airliner.group,
      gear: airliner.gear,
      clock: (i * CYCLE) / 3
    });
  }

  return {
    group,

    /// One frame of the airport: each aircraft works through its own departure,
    /// standing, rolling, then climbing away over the polder.
    update(dt) {
      for (const plane of aircraft) {
        plane.clock = (plane.clock + dt) % CYCLE;

        let along = 0;
        let height = 0;
        let flying = false;

        if (plane.clock > WAIT) {
          const rolled = plane.clock - WAIT;
          if (rolled <= ROLL) {
            // The take-off run: the engines opened up down the runway.
            along = 0.5 * ACCEL * rolled * rolled;
          } else {
            // Off the ground: the speed it had at the rotation carried on.
            flying = true;
            const flyingFor = rolled - ROLL;
            along = 0.5 * ACCEL * ROLL * ROLL + ACCEL * ROLL * flyingFor;
            height = 0.5 * CLIMB * flyingFor * flyingFor;
          }
        }

        plane.group.position.set(
          threshold.x + dirX * along,
          threshold.y + height + 0.4,
          threshold.z + dirZ * along
        );
        // The nose comes up as it leaves the runway.
        plane.group.rotation.set(flying ? Math.min(0.16, height * 0.002) : 0, yaw, 0);
        plane.gear.visible = !flying || height < 4;
      }
    }
  };
}
