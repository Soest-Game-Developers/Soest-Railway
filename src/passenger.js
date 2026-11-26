// The people waiting on the platforms.
//
// Each figure is a handful of primitives, and every figure on the line is
// drawn through one InstancedMesh per part: five busy platforms cost six draw
// calls rather than one per person. Boarding hides a figure by shrinking it,
// so the platform empties as the train takes them on.

import * as THREE from 'three';
import { PLATFORM_TOP } from './world.js';
import { routePoint } from './route.js';

/// How many of the crowd are drawn on the busiest platform. The count in the
/// HUD is the real one; this only limits what geometry is on the platform.
const MAX_PER_PLATFORM = 14;

const COATS = [0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a, 0x1d2230];
const TROUSERS = [0x1e242e, 0x33383f, 0x2b3340, 0x1a1d24];
const SKIN = [0xe8c3a0, 0xc99b74, 0x8d5f42, 0xf0d3b6];
const HAIR = [0x2a1d16, 0x5b3a22, 0xa8792f, 0x6b6b6b];
const SCARVES = [0xb23a2f, 0xd8a02a, 0x2f7a8a, 0x7a3f7a, 0x3f6b3f];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function partSpecs() {
  const hair = new THREE.SphereGeometry(0.122, 12, 10);
  hair.scale(1, 0.82, 1);

  return [
    { colourKey: 'trousers', geometry: new THREE.BoxGeometry(0.30, 0.85, 0.20), y: 0.43 },
    { colourKey: 'coat', geometry: new THREE.BoxGeometry(0.42, 0.62, 0.26), y: 1.12 },
    { colourKey: 'coat', geometry: new THREE.BoxGeometry(0.56, 0.52, 0.16), y: 1.14 },
    { colourKey: 'scarf', geometry: new THREE.BoxGeometry(0.26, 0.09, 0.21), y: 1.36 },
    { colourKey: 'skin', geometry: new THREE.SphereGeometry(0.115, 12, 10), y: 1.55 },
    { colourKey: 'hair', geometry: hair, y: 1.60 }
  ];
}

export function buildPassengers(stations) {
  const group = new THREE.Group();

  const people = [];
  stations.forEach((station, stationIndex) => {
    const count = Math.min(station.waiting || 0, MAX_PER_PLATFORM);
    for (let i = 0; i < count; i++) {
      const spread = count > 1 ? i / (count - 1) : 0.5;
      // They stand along the platform, which follows the line it serves.
      const back = -16 + spread * 32 + (Math.random() - 0.5) * 3;
      const point = routePoint(station.at - back, -2.55 - Math.random() * 1.6);
      people.push({
        station: stationIndex,
        order: i,
        x: point.x,
        y: point.y + PLATFORM_TOP,
        z: point.z,
        // Most of them turn to the track; the rest face along the platform.
        yaw:
          -point.theta +
          (Math.random() < 0.7 ? Math.PI / 2 : -Math.PI / 2) +
          (Math.random() - 0.5) * 0.5,
        coat: pick(COATS),
        trousers: pick(TROUSERS),
        skin: pick(SKIN),
        hair: pick(HAIR),
        scarf: pick(SCARVES)
      });
    }
  });

  const parts = partSpecs().map((spec) => {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(
      spec.geometry,
      material,
      Math.max(1, people.length)
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { ...spec, mesh };
  });

  const colour = new THREE.Color();
  people.forEach((person, index) => {
    for (const part of parts) {
      colour.set(person[part.colourKey]);
      part.mesh.setColorAt(index, colour);
    }
  });
  for (const part of parts) {
    if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();
  const write = (person, index, visible) => {
    for (const part of parts) {
      dummy.position.set(person.x, person.y + part.y, person.z);
      dummy.rotation.set(0, person.yaw, 0);
      dummy.scale.setScalar(visible ? 1 : 0.0001);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    }
  };

  people.forEach((person, index) => write(person, index, true));
  for (const part of parts) part.mesh.instanceMatrix.needsUpdate = true;

  return {
    group,

    /// Hides everyone who has boarded a station's train, in the order they
    /// were standing, so the platform empties as the count goes up.
    setBoarded(stationIndex, boarded) {
      people.forEach((person, index) => {
        if (person.station !== stationIndex) return;
        write(person, index, person.order >= boarded);
      });
      for (const part of parts) part.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
