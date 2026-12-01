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
import { blockSpecs, faceSpec, faceTexture, randomOutfit } from './person.js';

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

      // Whoever it is comes out of the wardrobe: their own coat, trousers,
      // head and hair, so the platform is a crowd in a whole catalogue of
      // clothes rather than one figure repeated.
      const outfit = randomOutfit();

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
        // How far through the step the walker is: the legs and the arms are
        // swung off this, so the crowd walks rather than slides.
        gait: Math.random() * Math.PI * 2,
        outfit: outfit.id,
        coat: outfit.coat,
        trousers: outfit.trousers,
        skin: outfit.skin === undefined ? 0xf0e4d6 : outfit.skin,
        hair: outfit.hair === undefined ? 0x2a1d16 : outfit.hair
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

  // The crowd is drawn in instanced meshes with room to spare: people from a
  // late working join those already waiting at the platform.
  const capacity = people.length + 12;
  const parts = blockSpecs().map((spec) => {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(
      spec.geometry,
      material,
      Math.max(1, capacity)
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
    Math.max(1, capacity)
  );
  faceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  faceMesh.frustumCulled = false;
  group.add(faceMesh);

  // The bags and the cameras, drawn the same way: a bag on the ground beside
  // whoever is waiting, and a camera held up by whoever is photographing.
  const bagMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.3, 0.42, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    Math.max(1, capacity)
  );
  bagMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bagMesh.frustumCulled = false;
  group.add(bagMesh);

  const cameraMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.5 }),
    Math.max(1, capacity)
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
    // The walk itself: the legs take the step one ahead of the other, the arms
    // swing against the leg on their own side, and the body rises over the leg
    // that is under it and falls between the steps. It reads as a walk from
    // the platform and from the cab alike.
    const step = Math.sin(person.gait || 0);
    const forwardX = -Math.sin(person.yaw);
    const forwardZ = -Math.cos(person.yaw);
    const bob = Math.abs(step) * 0.03;
    parts.forEach((part, slot) => {
      let along = 0;
      let lift = 0;
      if (slot === 0 || slot === 1) {
        // A leg: half a stride either way from the hip, lifting as it comes
        // under the body.
        const swing = slot === 0 ? step : -step;
        along = swing * 0.17;
        lift = Math.max(0, swing) * 0.05;
      } else if (slot === 3 || slot === 4) {
        // An arm, swinging against the leg on its own side.
        along = (slot === 3 ? -step : step) * 0.13;
      }
      dummy.position.set(
        person.x + part.x * size + forwardX * along * size,
        person.y + part.y * size + (slot <= 1 ? lift : bob) * size,
        person.z + part.z * size + forwardZ * along * size
      );
      dummy.rotation.set(0, person.yaw, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    });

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

    /// The connection has come in: its passengers appear at the platform
    /// entrance and start walking toward the open doors, one after another,
    /// rather than being counted aboard without ever being seen.
    arriveOnPlatform(stationIndex, count = 4) {
      const station = stations[stationIndex];
      if (!station) return;
      for (let i = 0; i < count; i++) {
        const behind = 34 + i * 2.1;
        const point = routePoint(station.at - behind, -3.1 - (i % 2) * 0.8);
        const person = {
          station: stationIndex,
          order: people.length + i,
          at: station.at,
          theta: point.theta,
          x: point.x,
          y: point.y + PLATFORM_TOP,
          z: point.z,
          yaw: -point.theta + Math.PI / 2,
          state: 'waiting',
          delay: i * PACE,
          progress: 0,
          length: 26 + i * 2.1,
          from: null,
          to: null,
          size: 0.86 + Math.random() * 0.24,
          bag: Math.random() < 0.38 ? pick(BAGS) : null,
          camera: false,
          strollFrom: null,
          strollTo: null,
          gait: Math.random() * Math.PI * 2,
          outfit: 'connection',
          coat: 0x8a3340,
          trousers: 0x2b323e,
          skin: 0xd8b291,
          hair: 0x2a1d16
        };
        people.push(person);
      }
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
          // A short step every pace, so the walk keeps to the speed they go.
          person.gait += dt * STROLL_SPEED * 7;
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
        // The walk to the doorway is a walk: a step for every stride made.
        person.gait += dt * WALK_SPEED * 7;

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
