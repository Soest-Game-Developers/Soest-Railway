// The permanent-way crew of a day of snow.
//
// The plough on the front of the unit takes the drifts out of the four-foot,
// and the men come out with it: on the platform ends and at the level crossing,
// in their orange jackets, shovelling the snow off the stop marks and the
// footpaths as the train goes by. What they clear stays clear behind the train —
// the platforms show their paving and the path shows through the verge — and
// the snow they shift stands in a heap beside them.

import * as THREE from 'three';
import { routePoint } from './route.js';
import { buildPerson } from './person.js';

/// The platform surface above the rail datum, which is where the crew stand to
/// shovel the snow off it: the platforms are built to the same height.
const PLATFORM_WALK = 1.0;

/// The train has to be within this much of a man before he leans into the
/// shovel, and past him by this much before what he was clearing is clear.
const WORK_NEAR = 190;
const CLEAR_BEHIND = 24;

const HI_VIS = 0xf07a1e;
const TROUSERS = [0x2c3441, 0x3a3f46, 0x24303c];
const SKINS = [0xe4b48f, 0xc98f66, 0x8d5c3c, 0xf1d0ad];
const HAIRS = [0x2a1d16, 0x4a3524, 0x6b6660, 0x1d1a18];

/// The path under the snow, once it has been swept: wet gravel, not white.
const SWEPT = 0x5f6458;

/// A shovel, stood on its blade: the blade on the paving and the shaft
/// rising from it to the hands, so the whole thing swings from the ground.
export function buildShovel() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xa8763f, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa2ac,
    roughness: 0.5,
    metalness: 0.55
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 6), wood);
  shaft.position.set(0, 0.73, 0);
  group.add(shaft);

  // The blade lies flat on the paving, ahead of the shaft's foot.
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.5), steel);
  blade.position.set(0, 0.03, 0.2);
  group.add(blade);

  return group;
}

/// The crew: two men on each platform and two at the crossing, each with a
/// shovel and a heap for what he has shifted.
///
/// `snow` is the snow lying over the line, as the world builds it: a platform
/// the crew have cleared is taken off it, so the paving shows behind the train.
export function buildPloughCrew({
  stations = [],
  crossingAt = null,
  snow = [],
  platformTop = PLATFORM_WALK
}) {
  const group = new THREE.Group();
  const men = [];
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xe9eff5,
    roughness: 0.95,
    flatShading: true
  });
  const sweptMat = new THREE.MeshStandardMaterial({ color: SWEPT, roughness: 1 });

  let picked = 0;

  /// One man, stood at a route metre and a lateral, facing along the line.
  const stand = (at, lateral, up, facing, stationIndex) => {
    const point = routePoint(at, lateral, up);
    const model = buildPerson({
      coat: HI_VIS,
      trousers: TROUSERS[picked % TROUSERS.length],
      skin: SKINS[picked % SKINS.length],
      hair: HAIRS[picked % HAIRS.length]
    });
    picked += 1;
    model.position.set(point.x, point.y, point.z);
    // The figure faces its own front, which is put along the line — or back
    // down it, so the two ends of a platform face each other.
    model.rotation.y = -point.theta + facing;
    group.add(model);

    // The shovel stands on its blade in front of him, and swings from there
    // as he works.
    const shovel = buildShovel();
    shovel.position.set(0.16, 0.02, 0.3);
    shovel.rotation.x = -0.4;
    model.add(shovel);

    // What he has shifted, in a heap at his feet: it grows as he works.
    const heap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), snowMat);
    heap.position.set(0.55, 0.1, 0.5);
    heap.scale.set(0.9, 0.5, 0.9);
    heap.visible = false;
    model.add(heap);

    const man = {
      model,
      shovel,
      heap,
      at,
      station: stationIndex,
      phase: men.length * 1.3,
      heapSize: 0,
      cleared: false,
      // The swept path, where the man is clearing a footpath rather than a
      // platform: it shows through the snow once he has been through it.
      swept: null
    };
    men.push(man);
    return man;
  };

  // --- the platform ---------------------------------------------------------
  // One man at the stop mark, where the cab comes to a stand, and one at the
  // far end of the platform: between them they have the snow off the mark the
  // train is stopping at and off the end the platform is walked from.
  stations.forEach((station, index) => {
    const half = (station.length || 160) / 2 - 7;
    // Just beyond the mark the cab stops at, so he is in the driver's window
    // as the train draws in and keeps working as it goes by.
    stand(station.at + 10, -3.2, platformTop, 0, index);
    stand(station.at + half, -3.3, platformTop, Math.PI, index);
  });

  // --- the crossing --------------------------------------------------------
  // Two men on the footpath beside the crossing, clearing it either side of
  // the road, with the swept path showing where they have been.
  if (crossingAt !== null && crossingAt !== undefined) {
    for (const side of [-1, 1]) {
      const at = crossingAt + side * 15;
      const man = stand(at, -8.8, 0, side > 0 ? Math.PI : 0, -1);
      const point = routePoint(at, -8.8, 0.05);
      const path = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 7), sweptMat);
      path.position.set(point.x, point.y, point.z);
      path.rotation.y = -point.theta;
      path.visible = false;
      group.add(path);
      man.swept = path;
    }
  }

  // The platforms the crew have been through, so a platform is only called
  // out once however many men are working it.
  const clearedStations = new Set();

  /// The snow a man has cleared is gone: the platform he stands on shows its
  /// paving, or the footpath he has been down shows through the verge.
  const clear = (man, onCleared) => {
    if (man.station >= 0) {
      for (const cover of snow) {
        if (cover && cover.clear) cover.clear(man.station);
      }
      if (clearedStations.has(man.station)) return;
      clearedStations.add(man.station);
      const station = stations[man.station];
      if (onCleared && station) onCleared(station.name);
    } else if (man.swept) {
      man.swept.visible = true;
    }
  };

  return {
    group,

    /// One frame of the crew: every man works his shovel, faster as the train
    /// comes up to him, and what he clears behind the train stays clear.
    /// `onCleared` is called with the name of a station as its platform is
    /// left clear behind the train.
    update(dt, distance, onCleared) {
      for (const man of men) {
        const gap = distance - man.at;
        const near = gap > -WORK_NEAR && gap < WORK_NEAR;
        // The shovel swings from the shaft: slow while the train is away, a
        // steady rhythm as it goes by.
        man.phase += dt * (near ? 5.0 : 2.2);
        const swing = Math.sin(man.phase);
        man.shovel.rotation.x = -0.5 + swing * (near ? 0.5 : 0.3);
        man.shovel.rotation.z = swing * 0.1;

        if (!man.cleared && gap > CLEAR_BEHIND) {
          man.cleared = true;
          clear(man, onCleared);
        }

        // The heap of cleared snow grows while he is working and stands once
        // the snow about him is clear.
        if (man.cleared) {
          man.heap.visible = true;
          man.heapSize = Math.min(1, man.heapSize + dt * 1.6);
          const size = 0.25 + man.heapSize * 0.75;
          man.heap.scale.set(0.9 * size, 0.5 * size, 0.9 * size);
        }
      }
    }
  };
}
