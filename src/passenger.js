// The people waiting on the platforms.
//
// Each figure is a handful of primitives, and every figure on the line is
// drawn through one InstancedMesh per part: five busy platforms cost a few
// draw calls rather than one per person. The crowd is not one person copied:
// each stands at their own height and width, in their own coat, trousers, hair
// and scarf, some with a bag at their feet, some walking about the platform
// towards the station building and the footpaths instead of standing still, and
// on a day the old stock is out, a few of them are at the platform edge with
// a camera raised to photograph it.
//
// Boarding is a real walk — each passenger leaves their place on the platform,
// crosses to the doorway of the coach beside them and goes through it, so the
// platform empties as the count on the card climbs. Whoever is still on the
// platform when the doors are shut stays where they are and watches the train
// draw away.

import * as THREE from 'three';
import { PLATFORM_TOP } from './world.js';
import { routePoint } from './route.js';
import { blockSpecs, faceSpec, faceTexture } from './person.js';

/// How many of the crowd are drawn on the busiest platform. The count in the
/// HUD is the real one; this only limits what geometry is on the platform.
const MAX_PER_PLATFORM = 22;

/// How fast the walk to the doorway is, and how fast the crowd strolls about
/// the platform: a stroll is slower, because nobody is in a hurry for a train.
const WALK_SPEED = 1.5;
const STROLL_SPEED = 0.85;
const PACE = 0.55;

/// Where the doorway stands: off the centre of the line on the platform side,
/// and how far along the coach either doorway sits from the stop mark.
const DOOR_LATERAL = -1.35;
const DOOR_ALONG = 1.7;

const COATS = [
  0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a, 0x1d2230, 0x6b5a3f, 0x3f5f4a
];
const TROUSERS = [0x1e242e, 0x33383f, 0x2b3340, 0x1a1d24, 0x4a4a4a];
const SKIN = [0xe8c3a0, 0xc99b74, 0x8d5f42, 0xf0d3b6, 0x6d4630];
const HAIR = [0x2a1d16, 0x5b3a22, 0xa8792f, 0x6b6b6b, 0xd8d4cc];
const SCARVES = [0xb23a2f, 0xd8a02a, 0x2f7a8a, 0x7a3f7a, 0x3f6b3f, 0x8a8f95];
const BAGS = [0x8a5a2c, 0x33404d, 0x6b3f4a, 0x2f5f6a, 0x4a4034];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function buildPassengers(stations, options = {}) {
  const group = new THREE.Group();
  // The old stock is out on the day's festival, so the enthusiasts turn out
  // to photograph it.
  const festival = Boolean(options.historical);
  const people = [];

  stations.forEach((station, stationIndex) => {
    const count = Math.min(station.waiting || 0, MAX_PER_PLATFORM);
    for (let i = 0; i < count; i++) {
      const spread = count > 1 ? i / (count - 1) : 0.5;
      // They stand along the platform, which follows the line it serves.
      // They are spread the whole length of the platform, from the entrance
      // and the footbridge steps to the far end, rather than in one knot.
      const back = -32 + spread * 64 + (Math.random() - 0.5) * 5;
      const spotter = festival && Math.random() < 0.45;
      // A photographer works the platform edge; the rest are waiting, and one
      // in three of those is walking about instead of standing still.
      const lateral = spotter
        ? -2.1
        : -2.35 - Math.random() * 2.3;
      const point = routePoint(station.at - back, lateral);

      const person = {
        station: stationIndex,
        order: i,
        at: station.at,
        theta: point.theta,
        x: point.x,
        y: point.y + PLATFORM_TOP,
        z: point.z,
        yaw: -point.theta + (Math.random() < 0.7 ? Math.PI / 2 : -Math.PI / 2) +
          (Math.random() - 0.5) * 0.5,
        state: spotter ? 'spotting' : 'waiting',
        delay: 0,
        progress: 0,
        length: 1,
        from: null,
        to: null,
        // Nobody is the same person: their own height and build, their own
        // clothes, and some of them out with a bag.
        size: 0.86 + Math.random() * 0.24,
        bag: Math.random() < 0.38 ? pick(BAGS) : null,
        camera: spotter && Math.random() < 0.75,
        strollFrom: null,
        strollTo: null,
        coat: pick(COATS),
        trousers: pick(TROUSERS),
        skin: pick(SKIN),
        hair: pick(HAIR),
        scarf: pick(SCARVES)
      };

      // A stroll runs between two ends of the platform, the second of them
      // nearer the station building and the footpath.
      if (!spotter && Math.random() < 0.34) {
        const walkBack = 9 + Math.random() * 7;
        const near = routePoint(station.at - back - walkBack, lateral - 0.7);
        const far = routePoint(station.at - back + walkBack, lateral + 0.5);
        person.state = 'strolling';
        person.strollFrom = { x: near.x, z: near.z };
        person.strollTo = { x: far.x, z: far.z };
        person.progress = Math.random();
        person.length = Math.hypot(
          person.strollTo.x - person.strollFrom.x,
          person.strollTo.z - person.strollFrom.z
        );
      }

      people.push(person);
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

  // The bags and the cameras, drawn the same way: a bag on the ground beside
  // whoever is waiting, and a camera held up by whoever is photographing.
  const bagMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.3, 0.42, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    Math.max(1, people.length)
  );
  bagMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bagMesh.frustumCulled = false;
  group.add(bagMesh);

  const cameraMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.5 }),
    Math.max(1, people.length)
  );
  cameraMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cameraMesh.frustumCulled = false;
  group.add(cameraMesh);

  const colour = new THREE.Color();
  people.forEach((person, index) => {
    for (const part of parts) {
      colour.set(person[part.colour]);
      part.mesh.setColorAt(index, colour);
    }
    colour.set(person.bag === null ? 0x2a3038 : person.bag);
    bagMesh.setColorAt(index, colour);
  });
  for (const part of parts) {
    if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
  }
  if (bagMesh.instanceColor) bagMesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  const write = (person, index) => {
    // Whoever has gone through the doorway is no longer on the platform.
    const shown = person.state !== 'aboard';
    if (!shown) {
      dummy.position.set(0, -50, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      for (const part of parts) part.mesh.setMatrixAt(index, dummy.matrix);
      faceMesh.setMatrixAt(index, dummy.matrix);
      bagMesh.setMatrixAt(index, dummy.matrix);
      cameraMesh.setMatrixAt(index, dummy.matrix);
      return;
    }

    const size = person.size;
    for (const part of parts) {
      dummy.position.set(
        person.x + part.x * size,
        person.y + part.y * size,
        person.z + part.z * size
      );
      dummy.rotation.set(0, person.yaw, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    }

    dummy.position.set(
      person.x + face.x * size,
      person.y + face.y * size,
      person.z + face.z * size
    );
    dummy.rotation.set(0, person.yaw, 0);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    faceMesh.setMatrixAt(index, dummy.matrix);

    // The bag: on the ground beside whoever is waiting, or in their hand once
    // they are walking to the doorway.
    const walking = person.state === 'walking';
    const bagShown = person.bag !== null;
    const aside = walking ? 0.26 : 0.34;
    const bagY = walking ? 1.02 : 0.22;
    dummy.position.set(
      person.x + Math.cos(person.yaw) * aside,
      person.y + bagY * size,
      person.z + Math.sin(person.yaw) * aside
    );
    dummy.rotation.set(0, person.yaw, 0);
    dummy.scale.setScalar(bagShown ? size : 0.0001);
    dummy.updateMatrix();
    bagMesh.setMatrixAt(index, dummy.matrix);

    // The camera: held up in front of the face by whoever is photographing,
    // and out of the picture for everyone else.
    dummy.position.set(
      person.x + Math.sin(person.yaw) * 0.3,
      person.y + 1.55 * size,
      person.z + Math.cos(person.yaw) * 0.3
    );
    dummy.rotation.set(0, person.yaw, 0);
    dummy.scale.setScalar(person.camera && person.state === 'spotting' ? 1 : 0.0001);
    dummy.updateMatrix();
    cameraMesh.setMatrixAt(index, dummy.matrix);
  };

  const flush = () => {
    for (const part of parts) part.mesh.instanceMatrix.needsUpdate = true;
    faceMesh.instanceMatrix.needsUpdate = true;
    bagMesh.instanceMatrix.needsUpdate = true;
    cameraMesh.instanceMatrix.needsUpdate = true;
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
        person.yaw = Math.atan2(door.x - person.x, door.z - person.z);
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

    /// One frame of the crowd: everyone on their way to the doorway crosses
    /// another step of the platform, and has gone through it when they reach
    /// it; everyone strolling walks on towards the other end.
    update(dt) {
      let moved = false;
      people.forEach((person, index) => {
        if (person.state === 'strolling') {
          person.progress += (STROLL_SPEED * dt) / Math.max(1, person.length);
          if (person.progress >= 1) {
            // They turn at the end of the platform and walk back the other
            // way, which is what keeps the platform moving.
            person.progress = 0;
            const swap = person.strollFrom;
            person.strollFrom = person.strollTo;
            person.strollTo = swap;
          }
          const t = person.progress;
          const dx = person.strollTo.x - person.strollFrom.x;
          const dz = person.strollTo.z - person.strollFrom.z;
          person.x = person.strollFrom.x + dx * t;
          person.z = person.strollFrom.z + dz * t;
          person.yaw = Math.atan2(dx, dz);
          write(person, index);
          moved = true;
          return;
        }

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
        moved = true;
      });
      if (moved) flush();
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
