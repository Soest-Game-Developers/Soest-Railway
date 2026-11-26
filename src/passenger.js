// The people waiting on the platforms.
//
// Each figure is a handful of primitives, and every figure on the line is
// drawn through one InstancedMesh per part: five busy platforms cost six draw
// calls rather than one per person. Boarding is a real walk — each passenger
// leaves their place on the platform, crosses to the doorway of the coach
// beside them and goes through it, so the platform empties as the count on the
// card climbs. Whoever is still on the platform when the doors are shut stays
// where they are and watches the train draw away.

import * as THREE from 'three';
import { PLATFORM_TOP } from './world.js';
import { routePoint } from './route.js';
import { blockSpecs, faceSpec, faceTexture } from './person.js';

/// How many of the crowd are drawn on the busiest platform. The count in the
/// HUD is the real one; this only limits what geometry is on the platform.
const MAX_PER_PLATFORM = 14;

/// How fast the walk to the doorway is, and how far apart in the queue the
/// passengers come: the count climbs one every half second.
const WALK_SPEED = 1.5;
const PACE = 0.55;

/// Where the doorway stands: off the centre of the line on the platform side,
/// and how far along the coach either doorway sits from the stop mark.
const DOOR_LATERAL = -1.35;
const DOOR_ALONG = 1.7;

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
        // The stop mark, and which way the line runs there, so the doorway is
        // found from the platform the passenger is standing on.
        at: station.at,
        theta: point.theta,
        x: point.x,
        y: point.y + PLATFORM_TOP,
        z: point.z,
        // Most of them turn to the track; the rest face along the platform.
        yaw:
          -point.theta +
          (Math.random() < 0.7 ? Math.PI / 2 : -Math.PI / 2) +
          (Math.random() - 0.5) * 0.5,
        state: 'waiting',
        delay: 0,
        progress: 0,
        length: 1,
        from: null,
        to: null,
        coat: pick(COATS),
        trousers: pick(TROUSERS),
        skin: pick(SKIN),
        hair: pick(HAIR),
        scarf: pick(SCARVES)
      });
    }
  });

  const parts = blockSpecs().map((spec) => {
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

  // The face in front of every head, so a figure reads as a person.
  const face = faceSpec();
  const faceMesh = new THREE.InstancedMesh(
    face.geometry,
    new THREE.MeshBasicMaterial({
      map: faceTexture(),
      transparent: true,
      depthWrite: false
    }),
    Math.max(1, people.length)
  );
  faceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  faceMesh.frustumCulled = false;
  group.add(faceMesh);

  const colour = new THREE.Color();
  people.forEach((person, index) => {
    for (const part of parts) {
      colour.set(person[part.colour]);
      part.mesh.setColorAt(index, colour);
    }
  });
  for (const part of parts) {
    if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();
  const write = (person, index) => {
    // Whoever has gone through the doorway is no longer on the platform.
    const shown = person.state !== 'aboard';
    for (const part of parts) {
      dummy.position.set(person.x + part.x, person.y + part.y, person.z + part.z);
      dummy.rotation.set(0, person.yaw, 0);
      dummy.scale.setScalar(shown ? 1 : 0.0001);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    }
    dummy.position.set(person.x + face.x, person.y + face.y, person.z + face.z);
    dummy.rotation.set(0, person.yaw, 0);
    dummy.scale.setScalar(shown ? 1 : 0.0001);
    dummy.updateMatrix();
    faceMesh.setMatrixAt(index, dummy.matrix);
  };

  const flush = () => {
    for (const part of parts) part.mesh.instanceMatrix.needsUpdate = true;
    faceMesh.instanceMatrix.needsUpdate = true;
  };

  people.forEach((person, index) => write(person, index));
  flush();

  return {
    group,

    /// The doors are released: the crowd walks to them, one passenger every
    /// `PACE` seconds, each turning for the doorway of the coach beside them.
    /// `offset` is how far the train stands from the stop mark, so the
    /// doorways are found wherever the coach actually is.
    openDoors(stationIndex, offset = 0) {
      let queue = 0;
      people.forEach((person) => {
        if (person.station !== stationIndex) return;
        if (person.state === 'aboard') return;

        const side = person.order % 2 === 0 ? -1 : 1;
        const door = routePoint(person.at + offset + side * DOOR_ALONG, DOOR_LATERAL);

        person.state = 'walking';
        person.delay = queue * PACE;
        person.progress = 0;
        person.from = { x: person.x, y: person.y, z: person.z };
        person.to = { x: door.x, y: door.y + PLATFORM_TOP, z: door.z };
        person.length = Math.max(
          0.4,
          Math.hypot(door.x - person.x, door.z - person.z)
        );
        // They turn for the doorway they are making for.
        person.yaw = Math.atan2(person.x - door.x, person.z - door.z);
        queue += 1;
      });
    },

    /// The doors are shut: whoever has not gone through the doorway yet is
    /// left on the platform, standing where they are, watching the train draw
    /// away.
    closeDoors(stationIndex) {
      people.forEach((person, index) => {
        if (person.station !== stationIndex) return;
        if (person.state !== 'walking') return;
        person.state = 'waiting';
        person.yaw =
          -person.theta + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
        write(person, index);
      });
      flush();
    },

    /// One frame of the crowd: every passenger on their way crosses another
    /// step of the platform, and goes through the doorway when they reach it.
    update(dt) {
      let walked = false;
      people.forEach((person, index) => {
        if (person.state !== 'walking') return;

        if (person.delay > 0) {
          person.delay -= dt;
          if (person.delay > 0) return;
        }

        person.progress = Math.min(
          1,
          person.progress + (WALK_SPEED * dt) / person.length
        );
        const progress = person.progress;
        person.x = person.from.x + (person.to.x - person.from.x) * progress;
        person.y = person.from.y + (person.to.y - person.from.y) * progress;
        person.z = person.from.z + (person.to.z - person.from.z) * progress;
        if (progress >= 1) person.state = 'aboard';

        write(person, index);
        walked = true;
      });
      if (walked) flush();
    },

    /// How many of a station's crowd have gone through the doorway.
    boarded(stationIndex) {
      let count = 0;
      for (const person of people) {
        if (person.station === stationIndex && person.state === 'aboard') {
          count += 1;
        }
      }
      return count;
    }
  };
}
