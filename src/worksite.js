// The maintenance works beside the line.
//
// The permanent-way gang works the formation a little way out from the track:
// a compound boarded off from the running line with a site hut, a heap of
// spoil, a stack of new sleepers and a run of barriers and cones. They work
// with their machines — a mini excavator digging and swinging the spoil out,
// and a site dumper running it between the heap and the compound — while the
// men in orange walk about them with their spades. It all works by itself,
// so the line is a place where work is going on rather than a still picture.

import * as THREE from 'three';
import { routePoint } from './route.js';
import { buildPerson } from './person.js';
import { buildShovel } from './ploughcrew.js';

/// How many workings are put out along the line, and the open verge they are
/// laid on: clear of the cess and of the bus road twenty metres out.
const SITES = 2;
const SITE_LATERAL = -10.5;

/// How far along the line a workings is kept from anything it would be in the
/// way of — the tunnel, the viaduct, the crossing and the bridge.
const SITE_CLEARANCE = 60;

const HI_VIS = 0xf07a1e;
const TROUSERS = [0x2c3441, 0x3a3f46];
const SKINS = [0xe4b48f, 0xc98f66, 0x8d5c3c];
const HAIRS = [0x2a1d16, 0x4a3524, 0x1d1a18];

/// A mini excavator: tracks under a slew ring, a body with its cab, and a boom,
/// a stick and a bucket on the end of it, which is what digs the spoil out.
function buildDigger(materials) {
  const group = new THREE.Group();

  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 2.3), materials.track);
    track.position.set(side * 0.55, 0.23, 0);
    track.castShadow = true;
    group.add(track);
  }

  // The slew ring, which the whole arm turns on.
  const slew = new THREE.Group();
  slew.position.set(0, 0.48, 0);
  group.add(slew);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.62, 1.5), materials.paint);
  body.position.set(0, 0.31, -0.1);
  body.castShadow = true;
  slew.add(body);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.76, 0.72), materials.paint);
  cab.position.set(-0.44, 0.94, 0.34);
  cab.castShadow = true;
  slew.add(cab);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.05), materials.glass);
  glass.position.set(-0.44, 1.04, 0.71);
  slew.add(glass);

  // The boom at the front of the body, the stick at its head and the bucket at
  // the end of the stick: each turns on the one before it.
  const boom = new THREE.Group();
  boom.position.set(0.1, 0.56, 0.6);
  slew.add(boom);
  const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 1.6), materials.paint);
  boomArm.position.set(0, 0, 0.78);
  boomArm.castShadow = true;
  boom.add(boomArm);

  const stick = new THREE.Group();
  stick.position.set(0, 0, 1.58);
  boom.add(stick);
  const stickArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.15), materials.steel);
  stickArm.position.set(0, 0, 0.56);
  stickArm.castShadow = true;
  stick.add(stickArm);

  const bucket = new THREE.Group();
  bucket.position.set(0, 0, 1.14);
  stick.add(bucket);
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.44), materials.steel);
  scoop.position.set(0, -0.2, 0.1);
  scoop.castShadow = true;
  bucket.add(scoop);

  return { group, slew, boom, stick, bucket, clock: 0 };
}

/// A site dumper: a chassis with its skip in front, a roll bar over the seat
/// and four wheels, which carries the spoil about the workings.
function buildDumper(materials) {
  const group = new THREE.Group();
  const wheels = [];

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.34, 1.8), materials.yellow);
  chassis.position.set(0, 0.46, 0);
  chassis.castShadow = true;
  group.add(chassis);

  const skip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 1.05), materials.yellow);
  skip.position.set(0, 0.92, 0.34);
  skip.rotation.x = -0.1;
  skip.castShadow = true;
  group.add(skip);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.16), materials.steel);
  seat.position.set(0, 0.94, -0.66);
  group.add(seat);

  for (const along of [-0.5, -0.82]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), materials.steel);
    post.position.set(-0.3, 1.28, along);
    group.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.08), materials.steel);
  rail.position.set(0, 1.62, -0.66);
  group.add(rail);

  // The wheels lie across their axles, and each turns in an axle group of its
  // own, so the wheels turn as the dumper runs.
  for (const side of [-1, 1]) {
    for (const along of [-0.62, 0.62]) {
      const axle = new THREE.Group();
      axle.position.set(side * 0.58, 0.34, along);
      axle.rotation.z = Math.PI / 2;
      group.add(axle);
      const tyre = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12),
        materials.tyre
      );
      tyre.castShadow = true;
      axle.add(tyre);
      wheels.push(tyre);
    }
  }

  return { group, wheels, travel: 0, direction: 1 };
}

/// One workings beside the line: the compound, the machines and the gang.
function buildWorksite(parent, at) {
  const group = new THREE.Group();
  const point = routePoint(at, SITE_LATERAL, -0.3);
  group.position.set(point.x, point.y, point.z);
  group.rotation.y = -point.theta;
  parent.add(group);

  const materials = {
    paint: new THREE.MeshStandardMaterial({ color: 0xe07b1e, roughness: 0.7 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xd9a821, roughness: 0.75 }),
    track: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8b9098, roughness: 0.55, metalness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.4 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.95 }),
    earth: new THREE.MeshStandardMaterial({ color: 0x6a5238, roughness: 1, flatShading: true }),
    sleeper: new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }),
    board: new THREE.MeshStandardMaterial({ color: 0xd9d5cd, roughness: 0.9 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.85 }),
    hut: new THREE.MeshStandardMaterial({ color: 0xe4e1d8, roughness: 0.9 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x3c444e, roughness: 0.9 }),
    cone: new THREE.MeshStandardMaterial({ color: 0xd9622b, roughness: 0.85 })
  };

  const piece = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };

  // --- the compound, boarded off from the running line ---------------------
  // The barriers stand along the side of the site that faces the track, so the
  // work is kept off the running line while it is going on.
  for (let i = 0; i < 5; i++) {
    const z = -6 + i * 3;
    piece(new THREE.BoxGeometry(0.1, 1.1, 0.1), materials.steel, 3.3, 0.55, z);
    piece(
      new THREE.BoxGeometry(0.08, 0.3, 2.8),
      i % 2 ? materials.red : materials.board,
      3.3,
      0.95,
      z + 1.4
    );
  }
  // A cone at each corner of the compound.
  for (const corner of [[3.1, -6.2], [3.1, 5.8], [-3.1, -6.2], [-3.1, 5.8]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8), materials.cone);
    cone.position.set(corner[0], 0.25, corner[1]);
    group.add(cone);
  }

  // --- the site cabin ----------------------------------------------------
  piece(new THREE.BoxGeometry(2.4, 2.0, 3.2), materials.hut, -2.1, 1.0, -4.2);
  piece(new THREE.BoxGeometry(2.6, 0.16, 3.4), materials.roof, -2.1, 2.08, -4.2);
  piece(new THREE.BoxGeometry(0.07, 1.4, 0.8), materials.steel, -0.88, 0.9, -4.2);
  piece(new THREE.BoxGeometry(0.5, 0.5, 2.2), materials.glass, -0.88, 1.5, -3.0);

  // --- the spoil heap, and the new sleepers beside it ---------------------
  const heap = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), materials.earth);
  heap.position.set(1.1, 0.5, 2.6);
  heap.scale.set(1.5, 0.85, 1.2);
  group.add(heap);

  for (let stack = 0; stack < 2; stack++) {
    for (let row = 0; row < 3; row++) {
      piece(
        new THREE.BoxGeometry(0.26, 0.18, 2.4),
        materials.sleeper,
        -2.2 + stack * 0.9,
        0.1 + row * 0.2,
        2.9
      );
    }
  }

  // --- the machines -----------------------------------------------------
  const digger = buildDigger(materials);
  digger.group.position.set(0.2, 0, 0.3);
  // The arm reaches out toward the heap it is digging over.
  digger.group.rotation.y = Math.atan2(1.1 - 0.2, 2.6 - 0.3);
  group.add(digger.group);

  const dumper = buildDumper(materials);
  dumper.group.position.set(-1.5, 0, 0.4);
  group.add(dumper.group);

  // --- the gang, in orange, about the machines ---------------------------
  const men = [];
  const stand = (x, z, facing) => {
    const model = buildPerson({
      coat: HI_VIS,
      trousers: TROUSERS[men.length % TROUSERS.length],
      skin: SKINS[men.length % SKINS.length],
      hair: HAIRS[men.length % HAIRS.length]
    });
    model.position.set(x, 0, z);
    model.rotation.y = facing;
    group.add(model);

    const shovel = buildShovel();
    shovel.position.set(0.16, 0.02, 0.3);
    shovel.rotation.x = -0.4;
    model.add(shovel);

    men.push({
      model,
      shovel,
      z,
      facing,
      // One spades the heap, the other walks between the cabin and the machines.
      walking: men.length % 2 === 0,
      phase: men.length * 2.1,
      along: 0,
      direction: -1
    });
  };
  stand(1.9, 3.7, Math.PI + 0.6);
  stand(1.6, -1.2, 0);

  return {
    group,
    /// The workings move by themselves: the excavator digs and swings the spoil
    /// out to the dumper, the dumper runs it between the heap and the
    /// compound, and the gang works about the machines.
    update(dt) {
      digger.clock += dt;
      const clock = digger.clock;
      // The body slews a little either side, and the arm reaches out and folds
      // back again, a bucketful at a time.
      digger.slew.rotation.y = Math.sin(clock * 0.21) * 0.55;
      digger.boom.rotation.x = -0.55 + Math.sin(clock * 0.62) * 0.32;
      digger.stick.rotation.x = 0.85 + Math.sin(clock * 0.62 + 1.1) * 0.3;
      digger.bucket.rotation.x = 0.4 + Math.sin(clock * 0.62 + 2.2) * 0.42;

      // The dumper runs along the site between the heap and the compound,
      // turning round at each end, with its wheels turning as it goes.
      dumper.travel += dt * 1.15 * dumper.direction;
      if (dumper.travel > 3.6) {
        dumper.travel = 3.6;
        dumper.direction = -1;
      } else if (dumper.travel < -2) {
        dumper.travel = -2;
        dumper.direction = 1;
      }
      dumper.group.position.z = 0.4 + dumper.travel;
      dumper.group.rotation.y = dumper.direction > 0 ? 0 : Math.PI;
      for (const wheel of dumper.wheels) wheel.rotation.y += dt * 1.15 * 8;

      for (const man of men) {
        if (man.walking) {
          // He walks the ground between the cabin and the machines.
          man.along += dt * 0.85 * man.direction;
          if (man.along > 3.2) {
            man.along = 3.2;
            man.direction = -1;
          } else if (man.along < -3.6) {
            man.along = -3.6;
            man.direction = 1;
          }
          man.model.position.z = man.z + man.along;
          man.model.rotation.y = man.facing + (man.direction > 0 ? 0 : Math.PI);
          man.phase += dt * 2.6;
          man.model.userData.setGait(man.phase);
          continue;
        }
        // He stands at the heap and works his spade, which swings from its
        // blade on the ground.
        man.phase += dt * 4.2;
        const swing = Math.sin(man.phase);
        man.shovel.rotation.x = -0.5 + swing * 0.45;
        man.shovel.rotation.z = swing * 0.1;
      }
    }
  };
}

/// The workings beside the line, each laid between two stations on the open
/// verge and kept clear of everything `avoid` names — the tunnel, the viaduct,
/// the crossing and the bridge.
export function buildWorksites({ stations = [], avoid = [] }) {
  const group = new THREE.Group();
  const sites = [];

  const clear = (at) =>
    avoid.every(
      (range) => at < range.from - SITE_CLEARANCE || at > range.to + SITE_CLEARANCE
    );

  for (let i = 0; i < stations.length - 1 && sites.length < SITES; i++) {
    const at = (stations[i].at + stations[i + 1].at) / 2;
    if (!clear(at)) continue;
    sites.push(buildWorksite(group, at));
  }

  return {
    group,
    /// Every workings about the line moves one frame: the machines work and the
    /// gang works them.
    update(dt) {
      for (const site of sites) site.update(dt);
    }
  };
}
