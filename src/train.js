// The train as it is seen from outside: body, cab front, windows, doors,
// bogies and wheels.
//
// Only the chase view ever draws this. From the driving seat the camera sits
// inside the vehicle, and the cab the driver works in is built separately in
// src/cab.js, so the two are never on screen together.
//
// Positions are metres from the rail datum, with the cab's nose ahead of the
// driving position at z = NOSE_Z — the train runs towards -z in its own frame
// — and the vehicle stretching back towards +z. `unit` says how long it is,
// how many decks, what it is painted in, and what its saloon looks like; a
// locomotive is one body with its coaches behind it, a diesel carries its
// exhaust where an electric carries its pantograph, and a rake of goods wagons
// carries no one at all.

import * as THREE from 'three';
import { RAIL_TOP } from './world.js';
import { seatedSpecs, seatedFaceSpec, faceTexture } from './person.js';

const NOSE_Z = -2.8;

const BODY_BOTTOM = 1.25;
const BODY_HALF = 1.45;

const WHEEL_RADIUS = 0.45;
const WHEEL_Y = RAIL_TOP + WHEEL_RADIUS;

/// Where the leading saloon of a unit lies along the train, in metres behind
/// the nose: the aisle that is walked from the cab door to the far end of the
/// coach. A unit that is all saloon is walked from behind its own cab; one
/// drawn by a locomotive is walked through the coach behind the engine.
export function saloonSpan(unit) {
  const length = (unit && unit.length) || 50;
  const locoLength = (unit && unit.locoLength) || 0;

  if (!locoLength) {
    return { from: NOSE_Z + 4.6, to: NOSE_Z + length - 2.4 };
  }

  const gap = 1.1;
  const coachLength = Math.max(14, (length - locoLength - gap * 2) / 2);
  const start = NOSE_Z + locoLength + gap;
  return { from: start + 1.6, to: start + coachLength - 1.2 };
}

// Where the doors are, as a fraction of the coach's length from its nose.
const DOOR_FRACTIONS = [0.28, 0.72];
const DOOR_HALF = 0.56;

const DEFAULT_LIVERY = {
  body: '#f0c00d',
  band: '#1f3576',
  skirt: '#1f3576',
  doors: '#f0c00d',
  roof: 0x8d949c
};

const DEFAULT_SALOON = {
  light: '#f4e6bd',
  seat: '#2f4f8f',
  floor: '#6a6155'
};

// What the people in the saloon are wearing, so a full coach is a crowd of
// different people rather than one passenger copied down the train.
const COATS = [0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a, 0x5a4632, 0x2f4a48, 0x6a3038];
const TROUSERS = [0x1e242e, 0x33383f, 0x2b3340, 0x4a4a52, 0x5a5248, 0x262b33];
const SKIN = [0xe8c3a0, 0xc99b74, 0x8d5f42, 0xf0d3b6, 0x6f4a33];
const HAIR = [0x2a1d16, 0x5b3a22, 0xa8792f, 0x6b6b6b, 0x1b1b1f];

/// The flank of the vehicle: its body colour, its window band and the band
/// along the bottom. The doors are not painted here — they are real leaves
/// that slide, so the flank itself is what shows between them.
function sideTexture(livery, decks) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = livery.body;
  ctx.fillRect(0, 0, 1024, 256);

  // The band along the bottom of the flank.
  ctx.fillStyle = livery.skirt;
  ctx.fillRect(0, 226, 1024, 30);

  // One window band on a single-decker, two on the double-decker.
  const bands = decks === 2
    ? [{ top: 24, height: 58 }, { top: 118, height: 66 }]
    : [{ top: 54, height: 78 }];

  for (const band of bands) {
    ctx.fillStyle = '#121a24';
    ctx.fillRect(0, band.top, 1024, band.height);
    ctx.fillStyle = '#2c485d';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(14 + i * 101, band.top + 6, 78, band.height - 12);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// What is seen through an open door: a lit saloon with two seat backs.
function saloonTexture(saloon) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = saloon.floor;
  ctx.fillRect(0, 0, 128, 256);

  const glow = ctx.createLinearGradient(0, 0, 0, 256);
  glow.addColorStop(0, saloon.light);
  glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = saloon.seat;
  ctx.fillRect(10, 150, 44, 74);
  ctx.fillRect(74, 150, 44, 74);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function meshFrom(geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildTrain(unit) {
  const livery = (unit && unit.livery) || DEFAULT_LIVERY;
  const saloon = (unit && unit.saloon) || DEFAULT_SALOON;
  const length = (unit && unit.length) || 24;
  const decks = (unit && unit.decks) || 1;
  // A unit that draws its power from the wire, one that burns diesel, a
  // locomotive with its coaches behind it, and a rake of goods wagons.
  const electric = !unit || unit.electric !== false;
  const rounded = Boolean(unit && unit.shape === 'rounded');
  const wagons = Boolean(unit && unit.wagons);
  const loco = Boolean(unit && unit.loco);
  const locoLength = (unit && unit.locoLength) || 16;
  // A steam engine: a boiler on its frames at the front, its coaches behind,
  // and a column of steam off the chimney while it works.
  const steam = Boolean(unit && unit.steam);
  // A goods working runs flat wagons with containers on them behind its
  // engine rather than coaches; `flats` is how many of them there are.
  const flats = (unit && unit.flats) || 0;
  // A modern unit carries a smooth nose pulled over the front of the body, the
  // shape the intercity and the sprinter sets really have, rather than a flat
  // cab face.
  const aero = Boolean(unit && unit.shape === 'aero');
  // The goods locomotive wears a chevron across its cab front.
  const chevron = Boolean(unit && unit.chevron);
  // A modern multiple unit drives from either end, so it carries a cab face at
  // the tail as well as at the nose. The historical stock and the rakes, which
  // run behind an engine or to a gangway, keep a plain end.
  const historical = Boolean(unit && unit.historical);
  const cabsBothEnds = !historical && !wagons && !loco;

  const bodyTop = decks === 2 ? 4.55 : 3.75;
  const bodyHeight = bodyTop - BODY_BOTTOM;
  const tailZ = NOSE_Z + length;

  const group = new THREE.Group();
  group.visible = false;

  const sideMaterial = new THREE.MeshStandardMaterial({
    map: sideTexture(livery, decks),
    roughness: 0.6,
    metalness: 0.12
  });
  const roofMaterial = new THREE.MeshStandardMaterial({
    color: livery.roof || 0x9aa3ad,
    roughness: 0.8
  });
  const underMaterial = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.9 });
  const endMaterial = new THREE.MeshStandardMaterial({ color: 0xe7ebee, roughness: 0.6 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x121a24,
    roughness: 0.22,
    metalness: 0.45
  });
  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff6da,
    emissive: 0xfff0c0,
    emissiveIntensity: 1.8,
    roughness: 0.3
  });
  const panMaterial = new THREE.MeshStandardMaterial({
    color: 0x5b626b,
    roughness: 0.45,
    metalness: 0.6
  });
  const leafMaterial = new THREE.MeshStandardMaterial({
    color: livery.doors || 0xf0c00d,
    roughness: 0.6
  });
  const frontMaterial = new THREE.MeshStandardMaterial({
    color: livery.face || 0xf0c00d,
    roughness: 0.55
  });
  const bandMaterial = new THREE.MeshStandardMaterial({
    color: 0x1b2530,
    roughness: 0.7
  });

  // --- the bodies the train is made of -----------------------------------
  const segments = [];
  if (loco) {
    const coachCount = flats || 2;
    const gap = 1.1;
    const coachLength = Math.max(
      14,
      (length - locoLength - gap * coachCount) / coachCount
    );
    let z = NOSE_Z;
    segments.push({ from: z, length: locoLength, carry: false });
    z += locoLength;
    for (let i = 0; i < coachCount; i++) {
      z += gap;
      segments.push({
        from: z,
        length: coachLength,
        carry: !flats,
        flat: Boolean(flats)
      });
      z += coachLength;
    }
  } else {
    segments.push({ from: NOSE_Z, length, carry: !wagons });
  }

  // --- the steam engine ---------------------------------------------------
  const steamPaint = new THREE.MeshStandardMaterial({
    color: livery.body || '#22302a',
    roughness: 0.6,
    metalness: 0.2
  });
  const steamTrim = new THREE.MeshStandardMaterial({
    color: livery.band || '#8a2a22',
    roughness: 0.55
  });
  const steamBlack = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xc9a24a,
    roughness: 0.35,
    metalness: 0.7
  });
  let chimney = null;
  // The coupling rods, which go round with the driving wheels, and the fire in
  // the box, which shows under the cab once the light goes.
  const rods = [];
  let firebox = null;

  /// The locomotive at the front of a steam working: its frames and running
  /// plate, the boiler with the smokebox ahead of it, the chimney and the dome
  /// on top, the cab at the back, and the driving wheels down both sides with
  /// their coupling rods.
  const buildSteamLoco = (segment) => {
    const from = segment.from;
    const to = segment.from + segment.length;
    const mid = (from + to) / 2;
    const boilerLength = Math.max(3, segment.length - 5.4);

    group.add(
      meshFrom(new THREE.BoxGeometry(1.6, 0.5, segment.length - 1.4), steamBlack, 0, 1.5, mid)
    );
    group.add(
      meshFrom(new THREE.BoxGeometry(2.5, 0.16, segment.length - 1.2), steamBlack, 0, 1.82, mid)
    );

    const boiler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, boilerLength, 20),
      steamPaint
    );
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 2.78, from + 2.2 + boilerLength / 2);
    group.add(boiler);
    boiler.castShadow = true;

    const smokebox = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1.4, 20),
      steamBlack
    );
    smokebox.rotation.x = Math.PI / 2;
    smokebox.position.set(0, 2.78, from + 1.2);
    group.add(smokebox);

    const door = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.14, 20), steamBlack);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 2.78, from + 0.45);
    group.add(door);

    // The chimney on the smokebox with its brass cap, which is where the
    // steam comes off.
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 1.35, 14),
      steamBlack
    );
    stack.position.set(0, 4.1, from + 1.7);
    group.add(stack);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.22, 14), brass);
    cap.position.set(0, 4.84, from + 1.7);
    group.add(cap);
    chimney = { x: 0, y: 4.98, z: from + 1.7 };

    // The dome on the boiler, and the whistle behind it.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), brass);
    dome.position.set(0, 3.6, from + 5.6);
    group.add(dome);
    const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8), brass);
    whistle.position.set(-0.42, 3.92, to - 2.9);
    group.add(whistle);

    // The boiler bands and the handrail down each side of it, which is what
    // makes the engine read as a boiler rather than a barrel.
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.1, 20), brass);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 2.78, from + 2.2 + boilerLength * (0.26 + i * 0.24));
      group.add(band);
    }
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, boilerLength * 0.86, 6),
        brass
      );
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 0.99, 3.44, from + 2.2 + boilerLength / 2);
      group.add(rail);
    }

    // The cylinders low at the front beside the smokebox, with the slide bars
    // run back from them under the boiler.
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.BoxGeometry(0.62, 0.72, 1.9),
          steamBlack,
          side * 1.3,
          1.55,
          from + 2.6
        )
      );
      group.add(
        meshFrom(
          new THREE.BoxGeometry(0.12, 0.12, 1.9),
          steamBlack,
          side * 1.3,
          1.98,
          from + 3.6
        )
      );
    }

    // The fire in the box, which shows under the cab once the light goes.
    const fire = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.5 })
    );
    fire.position.set(0, 1.34, to - 1.7);
    group.add(fire);
    firebox = { material: fire.material };

    // The cab at the back of the engine, with its roof and its windows.
    group.add(
      meshFrom(new THREE.BoxGeometry(2.6, 2.3, 3.6), steamPaint, 0, 3.15, to - 1.9)
    );
    group.add(
      meshFrom(new THREE.BoxGeometry(2.9, 0.16, 4.0), steamBlack, 0, 4.32, to - 1.9)
    );
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.BoxGeometry(0.08, 0.7, 1.1),
          glassMaterial,
          side * 1.32,
          3.72,
          to - 2.7
        )
      );
    }

    // The buffer beam across the front, with its lamps and its buffers.
    group.add(meshFrom(new THREE.BoxGeometry(2.6, 0.34, 0.2), steamTrim, 0, 1.32, from - 0.06));
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.SphereGeometry(0.12, 10, 8),
          headlightMaterial,
          side * 0.95,
          1.72,
          from - 0.12
        )
      );
      const buffer = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), steamTrim);
      buffer.rotation.x = Math.PI / 2;
      buffer.position.set(side * 1.28, 1.16, from - 0.06);
      group.add(buffer);
    }

    // The driving wheels with their coupling rods, and the small wheels that
    // carry the front and the cab.
    const driver = new THREE.CylinderGeometry(0.82, 0.82, 0.18, 20);
    driver.rotateZ(Math.PI / 2);
    for (const z of [from + 3.6, from + 5.6, from + 7.6]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(driver, wheelMaterial);
        wheel.position.set(side * 1.14, 0.82, z);
        group.add(wheel);
        wheels.push(wheel);
      }
    }
    for (const side of [-1, 1]) {
      const rod = meshFrom(
        new THREE.BoxGeometry(0.09, 0.14, 4.6),
        brass,
        side * 1.28,
        0.82,
        from + 5.6
      );
      group.add(rod);
      rods.push({ mesh: rod, at: from + 5.6 });
    }
    for (const z of [from + 1.5, to - 1.3]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.position.set(side * 1.02, 0.5, z);
        group.add(wheel);
        wheels.push(wheel);
      }
    }
  };

  // The steam off the chimney: a puff let go at every beat of the exhaust,
  // which lifts, swells and is left standing in the air behind the engine.
  const puffs = [];
  const PUFF_COUNT = 16;
  let nextPuff = 0;
  let lastBeat = 0;
  let wispClock = 0;
  const puffGeometry = new THREE.SphereGeometry(0.5, 8, 6);

  const buildPuffs = () => {
    if (!chimney) return;
    for (let i = 0; i < PUFF_COUNT; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xdfe3e6,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const puff = new THREE.Mesh(puffGeometry, material);
      puff.visible = false;
      group.add(puff);
      puffs.push({ mesh: puff, material, life: 1, strength: 0 });
    }
  };

  /// One puff at the chimney, let go as the exhaust beats.
  const letGoPuff = (level) => {
    if (!chimney || !puffs.length) return;
    const puff = puffs[nextPuff % puffs.length];
    nextPuff += 1;
    puff.life = 0;
    puff.strength = level;
    puff.mesh.visible = true;
    puff.mesh.position.set(chimney.x, chimney.y, chimney.z);
    puff.mesh.scale.setScalar(0.4);
  };

  // --- the flat wagons of a goods working --------------------------------
  // A container rake: a low deck over the bogies with the boxes lashed down on
  // it, and no roof and no windows, since it carries nothing but the freight.
  const containerMaterials = [0xb3402f, 0x2f5f8a, 0x3f7a4f, 0xc99a3a, 0x6a6f75].map(
    (colour) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85 })
  );

  const buildFlatWagon = (segment, mid) => {
    group.add(
      meshFrom(
        new THREE.BoxGeometry(2.9, 0.28, Math.max(1, segment.length - 1.2)),
        underMaterial,
        0,
        1.56,
        mid
      )
    );
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.BoxGeometry(0.1, 0.22, Math.max(1, segment.length - 1.4)),
          underMaterial,
          side * 1.45,
          1.7,
          mid
        )
      );
    }

    const count = Math.max(1, Math.round(segment.length / 15));
    const seed = Math.abs(Math.round(segment.from));
    for (let i = 0; i < count; i++) {
      const at = segment.from + ((i + 0.5) * segment.length) / count;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.4, segment.length / count - 2.6),
        containerMaterials[(i + seed) % containerMaterials.length]
      );
      box.position.set(0, 2.94, at);
      group.add(box);
      box.castShadow = true;
      // The ribs down the side of the container.
      for (const side of [-1, 1]) {
        group.add(
          meshFrom(
            new THREE.BoxGeometry(0.08, 2.2, 0.14),
            underMaterial,
            side * 1.31,
            2.94,
            at
          )
        );
      }
    }

    // The bogies under the deck, set in from each end.
    for (const bogieZ of [segment.from + 2.7, segment.from + segment.length - 2.7]) {
      group.add(meshFrom(new THREE.BoxGeometry(2.2, 0.62, 3.2), underMaterial, 0, 0.96, bogieZ));
      for (const axle of [-1.05, 1.05]) {
        for (const side of [-1, 1]) {
          const wheel = meshFrom(wheelGeometry, wheelMaterial, side * 0.72, WHEEL_Y, bogieZ + axle);
          group.add(wheel);
          wheels.push(wheel);
        }
      }
    }
  };

  const doorFace = new THREE.MeshBasicMaterial({
    map: saloonTexture(saloon),
    side: THREE.DoubleSide
  });
  const doorway = new THREE.PlaneGeometry(DOOR_HALF * 2, 2.0);
  const leafGeometry = new THREE.BoxGeometry(0.05, 2.0, DOOR_HALF);
  const doorTop = Math.min(bodyTop - 0.35, 3.3);
  const doorCentre = doorTop - 1.0;

  const wheelGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.16, 18);
  wheelGeometry.rotateZ(Math.PI / 2);
  const wheelMaterial = new THREE.MeshStandardMaterial({
    color: 0x23272c,
    roughness: 0.55,
    metalness: 0.45
  });
  const tarpaulinMaterial = new THREE.MeshStandardMaterial({
    color: 0x6d6a5f,
    roughness: 0.95
  });

  const leaves = [];
  const wheels = [];

  // --- the inside of the coaches -------------------------------------------
  // A coach that carries people is built as a real flank — waist below the
  // windows, pillars between them, cant rail over them and glazing across —
  // so the saloon behind the glass is seen rather than painted on. Everything
  // that repeats down the coach goes into one instanced mesh.
  const WINDOW_SILL = BODY_BOTTOM + 0.95;
  const WINDOW_TOP = BODY_BOTTOM + 1.9;
  // A double-decker keeps its upper windows over the saloon built below them:
  // dark glazing, since the lower deck is the one with the seats in it.
  const UPPER_SILL = bodyTop - 1.05;
  const UPPER_TOP = bodyTop - 0.32;
  const SEAT_Y = BODY_BOTTOM + 0.46;

  const tingeColour = new THREE.Color(0x1b2833);

  const paintColour = new THREE.Color(livery.body || '#f0c00d');
  const skirtColour = new THREE.Color(livery.skirt || livery.body || '#1f3576');
  const floorColour = new THREE.Color(saloon.floor || '#6a6155');
  const seatColour = new THREE.Color(saloon.seat || '#2f4f8f');
  const ceilingColour = new THREE.Color(saloon.light || '#f4e6bd');
  const liningColour = new THREE.Color(0xdfe4e8);

  const shell = [];
  const panes = [];
  const seats = [];

  const addCoach = (segment, mid) => {
    const inner = Math.max(2, segment.length - 0.16);
    const skin = BODY_HALF - 0.05;

    for (const side of [-1, 1]) {
      // The waist under the windows, the band over them and the skirt along
      // the bottom, with the window band left open between them.
      shell.push({
        x: side * skin,
        y: (BODY_BOTTOM + WINDOW_SILL) / 2,
        z: mid,
        w: 0.1,
        h: WINDOW_SILL - BODY_BOTTOM,
        d: inner,
        colour: paintColour
      });
      if (decks === 2) {
        // The double-decker's upper windows, dark because the saloon built
        // here is the lower one, over the band between the decks.
        shell.push({
          x: side * skin,
          y: (WINDOW_TOP + UPPER_SILL) / 2,
          z: mid,
          w: 0.1,
          h: Math.max(0.05, UPPER_SILL - WINDOW_TOP),
          d: inner,
          colour: paintColour
        });
        shell.push({
          x: side * skin,
          y: (UPPER_SILL + UPPER_TOP) / 2,
          z: mid,
          w: 0.06,
          h: Math.max(0.05, UPPER_TOP - UPPER_SILL),
          d: inner,
          colour: tingeColour
        });
        shell.push({
          x: side * skin,
          y: (UPPER_TOP + bodyTop) / 2,
          z: mid,
          w: 0.1,
          h: Math.max(0.05, bodyTop - UPPER_TOP),
          d: inner,
          colour: paintColour
        });
      } else {
        shell.push({
          x: side * skin,
          y: (WINDOW_TOP + bodyTop) / 2,
          z: mid,
          w: 0.1,
          h: Math.max(0.05, bodyTop - WINDOW_TOP),
          d: inner,
          colour: paintColour
        });
      }
      shell.push({
        x: side * skin,
        y: BODY_BOTTOM + 0.17,
        z: mid,
        w: 0.11,
        h: 0.34,
        d: inner,
        colour: skirtColour
      });
      panes.push({
        x: side * skin,
        y: (WINDOW_SILL + WINDOW_TOP) / 2,
        z: mid,
        w: 0.05,
        h: WINDOW_TOP - WINDOW_SILL,
        d: inner
      });
    }

    // The pillars between the windows.
    for (let z = segment.from + 1.2; z < segment.from + segment.length - 0.6; z += 2) {
      for (const side of [-1, 1]) {
        shell.push({
          x: side * skin,
          y: (WINDOW_SILL + WINDOW_TOP) / 2,
          z,
          w: 0.11,
          h: WINDOW_TOP - WINDOW_SILL,
          d: 0.32,
          colour: paintColour
        });
        if (decks === 2) {
          shell.push({
            x: side * skin,
            y: (UPPER_SILL + UPPER_TOP) / 2,
            z,
            w: 0.11,
            h: Math.max(0.05, UPPER_TOP - UPPER_SILL),
            d: 0.32,
            colour: paintColour
          });
        }
      }
    }

    // The floor and the ceiling of the saloon, and its two ends.
    shell.push({
      x: 0,
      y: BODY_BOTTOM + 0.03,
      z: mid,
      w: BODY_HALF * 2 - 0.22,
      h: 0.08,
      d: inner,
      colour: floorColour
    });
    shell.push({
      x: 0,
      y: bodyTop - 0.14,
      z: mid,
      w: BODY_HALF * 2 - 0.22,
      h: 0.1,
      d: inner,
      colour: ceilingColour
    });
    for (const end of [-1, 1]) {
      shell.push({
        x: 0,
        y: (BODY_BOTTOM + bodyTop) / 2,
        z: mid + end * (segment.length / 2 - 0.07),
        w: BODY_HALF * 2 - 0.12,
        h: bodyHeight,
        d: 0.1,
        colour: liningColour
      });
    }

    // Two seats each side of the aisle, and the place a passenger sits.
    const last = segment.from + segment.length - 1.9;
    for (let z = segment.from + 1.9; z <= last; z += 1.7) {
      for (const x of [-0.98, -0.5, 0.5, 0.98]) {
        shell.push({ x, y: SEAT_Y, z, w: 0.46, h: 0.1, d: 0.46, colour: seatColour });
        shell.push({
          x,
          y: SEAT_Y + 0.28,
          z: z + 0.22,
          w: 0.46,
          h: 0.46,
          d: 0.1,
          colour: seatColour
        });
        seats.push({ x, y: SEAT_Y + 0.12, z });
      }
    }
  };

  for (const segment of segments) {
    const mid = segment.from + segment.length / 2;

    if (steam && segment.from === NOSE_Z) {
      // The engine itself, standing where the leading body would be.
      buildSteamLoco(segment);
    } else if (segment.carry) {
      addCoach(segment, mid);
    } else if (segment.flat) {
      // A container flat: its own deck, boxes and bogies, with no roof.
      buildFlatWagon(segment, mid);
      continue;
    } else {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(BODY_HALF * 2, bodyHeight, segment.length - 0.1),
        [sideMaterial, sideMaterial, roofMaterial, underMaterial, endMaterial, endMaterial]
      );
      body.position.set(0, (BODY_BOTTOM + bodyTop) / 2, mid);
      group.add(body);
      body.castShadow = true;
      body.receiveShadow = true;
    }

    // The engine carries its own roof, frames and wheels, so the body's are
    // not built on it.
    if (steam && segment.from === NOSE_Z) continue;

    // A shallow curved roof, which is what stops the body reading as a box.
    const roofGeometry = new THREE.CylinderGeometry(1, 1, Math.max(1, segment.length - 0.5), 20);
    roofGeometry.rotateX(Math.PI / 2);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, bodyTop, mid);
    roof.scale.set(BODY_HALF * 0.98, 0.3, 1);
    group.add(roof);
    roof.castShadow = true;

    // The underframe under the whole body.
    group.add(
      meshFrom(
        new THREE.BoxGeometry(2.6, 0.34, Math.max(1, segment.length - 1.4)),
        underMaterial,
        0,
        1.14,
        mid
      )
    );

    // A rake of goods wagons carries a tarpaulin over each of its wagons.
    if (wagons) {
      const count = Math.max(1, Math.round(segment.length / 26));
      for (let i = 0; i < count; i++) {
        const at = segment.from + ((i + 0.5) * segment.length) / count;
        group.add(
          meshFrom(
            new THREE.BoxGeometry(2.3, 0.55, segment.length / count - 1.6),
            tarpaulinMaterial,
            0,
            bodyTop - 0.1,
            at
          )
        );
      }
    }

    // The doors: a lit saloon behind each one, and two leaves that slide
    // apart when the doors are released and come back together when shut.
    if (segment.carry) {
      for (const fraction of DOOR_FRACTIONS) {
        const at = segment.from + fraction * segment.length;
        for (const side of [-1, 1]) {
          const face = new THREE.Mesh(doorway, doorFace);
          face.position.set(side * (BODY_HALF + 0.02), doorCentre, at);
          face.rotation.y = (side * Math.PI) / 2;
          group.add(face);

          for (const edge of [-1, 1]) {
            const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
            leaf.position.set(
              side * (BODY_HALF + 0.06),
              doorCentre,
              at + edge * DOOR_HALF * 0.5
            );
            group.add(leaf);
            leaves.push({ mesh: leaf, at, edge });
          }
        }
      }
    }

    // Bogies and the wheels that turn with the train, set in from each end
    // of the body however long it is.
    if (segment.length > 9) {
      for (const bogieZ of [segment.from + 2.7, segment.from + segment.length - 2.7]) {
        group.add(
          meshFrom(new THREE.BoxGeometry(2.2, 0.62, 3.2), underMaterial, 0, 0.96, bogieZ)
        );
        for (const axle of [-1.05, 1.05]) {
          for (const side of [-1, 1]) {
            const wheel = meshFrom(
              wheelGeometry,
              wheelMaterial,
              side * 0.72,
              WHEEL_Y,
              bogieZ + axle
            );
            group.add(wheel);
            wheels.push(wheel);
          }
        }
      }
    }
  }

  // --- the shell, the glazing and the people in the seats ------------------
  const dummy = new THREE.Object3D();
  const wash = new THREE.Color();

  if (shell.length) {
    // Every opaque box of every saloon in one mesh — flanks, pillars, floors,
    // ceilings and seats — each in its own colour. The boxes are drawn from
    // both sides, so the saloon still has walls when it is walked through
    // from the inside rather than only when it is looked at from the platform.
    const shellMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.04,
        side: THREE.DoubleSide
      }),
      shell.length
    );
    shell.forEach((piece, index) => {
      dummy.position.set(piece.x, piece.y, piece.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(piece.w, piece.h, piece.d);
      dummy.updateMatrix();
      shellMesh.setMatrixAt(index, dummy.matrix);
      shellMesh.setColorAt(index, wash.copy(piece.colour));
    });
    shellMesh.instanceMatrix.needsUpdate = true;
    if (shellMesh.instanceColor) shellMesh.instanceColor.needsUpdate = true;
    group.add(shellMesh);

    // The glazing down both flanks of every coach.
    const glassMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x9fc2d6,
        roughness: 0.08,
        metalness: 0.35,
        transparent: true,
        opacity: 0.22,
        depthWrite: false
      }),
      panes.length
    );
    panes.forEach((pane, index) => {
      dummy.position.set(pane.x, pane.y, pane.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pane.w, pane.h, pane.d);
      dummy.updateMatrix();
      glassMesh.setMatrixAt(index, dummy.matrix);
    });
    glassMesh.instanceMatrix.needsUpdate = true;
    group.add(glassMesh);
  }

  // The people in the seats: one instanced mesh a part, as the platform crowd
  // is drawn, with their own coats and their own faces.
  const travellers = seats.length;
  const travellerParts = [];

  if (travellers) {
    const looks = seats.map(() => ({
      coat: COATS[Math.floor(Math.random() * COATS.length)],
      trousers: TROUSERS[Math.floor(Math.random() * TROUSERS.length)],
      skin: SKIN[Math.floor(Math.random() * SKIN.length)],
      hair: HAIR[Math.floor(Math.random() * HAIR.length)]
    }));

    for (const spec of seatedSpecs()) {
      const mesh = new THREE.InstancedMesh(
        spec.geometry,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
        travellers
      );
      travellerParts.push({ ...spec, mesh });
      group.add(mesh);
    }

    const face = seatedFaceSpec();
    const faceMesh = new THREE.InstancedMesh(
      face.geometry,
      new THREE.MeshBasicMaterial({
        map: faceTexture(),
        transparent: true,
        depthWrite: false
      }),
      travellers
    );
    travellerParts.push({ ...face, colour: null, mesh: faceMesh });
    group.add(faceMesh);

    seats.forEach((slot, index) => {
      const look = looks[index];
      for (const part of travellerParts) {
        if (!part.colour) continue;
        wash.set(look[part.colour]);
        part.mesh.setColorAt(index, wash);
      }
    });
    for (const part of travellerParts) {
      if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  }

  // The order the seats fill in, so a busy train reads as a full one rather
  // than as a few people all in the front coach.
  const fillOrder = seats.map((slot, index) => index);
  for (let i = fillOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = fillOrder[i];
    fillOrder[i] = fillOrder[j];
    fillOrder[j] = swap;
  }
  const fillRank = new Array(travellers);
  fillOrder.forEach((seatIndex, position) => {
    fillRank[seatIndex] = position;
  });

  let seatedShown = -1;
  const seatTravellers = (aboard) => {
    if (!travellers) return;
    const wanted = Math.max(0, Math.min(travellers, Math.round(aboard)));
    if (wanted === seatedShown) return;
    seatedShown = wanted;

    seats.forEach((slot, index) => {
      const visible = fillRank[index] < wanted;
      for (const part of travellerParts) {
        dummy.position.set(slot.x + part.x, slot.y + part.y, slot.z + part.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(visible ? 1 : 0.0001);
        dummy.updateMatrix();
        part.mesh.setMatrixAt(index, dummy.matrix);
      }
    });
    for (const part of travellerParts) part.mesh.instanceMatrix.needsUpdate = true;
  };

  // Nobody aboard until the run says so, but every seat written so nothing
  // sits at the origin of the coach waiting to be seen.
  seatTravellers(0);

  // --- the cab ends -------------------------------------------------------
  // The painted front, the opening for the screen, the windscreen and the
  // marker lights. `out` is which way the end faces: -1 at the nose, 1 at the
  // tail. The screen is glass with the cab built behind it, so the front of
  // the unit reads as a cab with someone at the desk when it is looked at from
  // outside rather than as a blank panel.
  const screenMaterial = new THREE.MeshStandardMaterial({
    color: 0x1b2a3a,
    roughness: 0.1,
    metalness: 0.3,
    transparent: true,
    opacity: 0.46
  });
  const cabShell = new THREE.MeshStandardMaterial({ color: 0x232b36, roughness: 0.85 });
  const cabFloor = new THREE.MeshStandardMaterial({ color: 0x3b4149, roughness: 0.9 });
  const cabGlow = new THREE.MeshBasicMaterial({ color: 0xffd9a4 });
  const crewCoat = new THREE.MeshStandardMaterial({ color: 0x1f3550, roughness: 0.85 });
  const crewSkin = new THREE.MeshStandardMaterial({ color: 0xd8b291, roughness: 0.9 });

  /// The inside of the cab: the floor, the desk across the screen with its
  /// instruments alight, the two seats and the driver at the left-hand one.
  const addCabInside = (at, out) => {
    const deep = (metres) => at - out * metres;
    const floorY = BODY_BOTTOM + 0.16;

    group.add(
      meshFrom(new THREE.BoxGeometry(BODY_HALF * 2 - 0.5, 0.1, 2.9), cabFloor, 0, floorY, deep(1.4))
    );
    // The rear bulkhead of the cab, so the saloon behind it is not seen through
    // the screen as a hole.
    group.add(
      meshFrom(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.3, bodyTop - BODY_BOTTOM - 0.2, 0.1),
        cabShell,
        0,
        BODY_BOTTOM + (bodyTop - BODY_BOTTOM) / 2,
        deep(2.9)
      )
    );

    // The desk under the screen, with the glow of its instruments on it.
    group.add(
      meshFrom(new THREE.BoxGeometry(BODY_HALF * 2 - 0.62, 0.62, 0.5), cabShell, 0, floorY + 0.55, deep(0.55))
    );
    group.add(
      meshFrom(new THREE.BoxGeometry(1.5, 0.1, 0.06), cabGlow, -0.2, floorY + 0.92, deep(0.36))
    );

    // The seats, and the driver in the left-hand one looking down the line.
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(new THREE.BoxGeometry(0.5, 0.62, 0.5), cabShell, side * 0.62, floorY + 0.34, deep(1.5))
      );
      group.add(
        meshFrom(new THREE.BoxGeometry(0.5, 0.7, 0.14), cabShell, side * 0.62, floorY + 0.95, deep(1.75))
      );
    }
    group.add(
      meshFrom(new THREE.BoxGeometry(0.44, 0.62, 0.36), crewCoat, -0.62, floorY + 1.05, deep(1.5))
    );
    group.add(
      meshFrom(new THREE.SphereGeometry(0.15, 10, 8), crewSkin, -0.62, floorY + 1.47, deep(1.45))
    );

    // The cab's own light, which is what makes it read from outside.
    group.add(
      meshFrom(new THREE.BoxGeometry(1.3, 0.03, 0.9), cabGlow, 0, bodyTop - 0.22, deep(1.3))
    );
  };

  const addCabEnd = (at, out) => {
    const face = at + out * 0.04;
    const screenBottom = bodyTop - 1.05;
    const screenTop = bodyTop - 0.38;
    const screenHalf = BODY_HALF - 0.44;
    const screenMid = (screenBottom + screenTop) / 2;
    const pillar = BODY_HALF - 0.03 - screenHalf;

    // The front below the screen, the band over it, and the pillars either
    // side of the opening.
    group.add(
      meshFrom(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, screenBottom - BODY_BOTTOM, 0.12),
        frontMaterial,
        0,
        (BODY_BOTTOM + screenBottom) / 2,
        face
      )
    );
    group.add(
      meshFrom(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, bodyTop - screenTop, 0.12),
        frontMaterial,
        0,
        (screenTop + bodyTop) / 2,
        face
      )
    );
    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.BoxGeometry(pillar, screenTop - screenBottom, 0.12),
          frontMaterial,
          side * (screenHalf + pillar / 2),
          screenMid,
          face
        )
      );
    }

    // The dark apron under the screen.
    group.add(
      meshFrom(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.5, 0.24, 0.14),
        bandMaterial,
        0,
        screenBottom - 0.18,
        face
      )
    );

    // The screen, and the cab behind it.
    group.add(
      meshFrom(
        new THREE.BoxGeometry(screenHalf * 2, screenTop - screenBottom, 0.06),
        screenMaterial,
        0,
        screenMid,
        at + out * 0.12
      )
    );
    if (!wagons) addCabInside(at, out);

    for (const side of [-1, 1]) {
      group.add(
        meshFrom(
          new THREE.SphereGeometry(0.13, 12, 10),
          headlightMaterial,
          side * 0.9,
          1.84,
          at + out * 0.11
        )
      );
    }

    // On the modern units the roof is carried forward over the screen and
    // raked down to it, which is the shape the front of the set really has.
    if (aero) {
      const brow = new THREE.Mesh(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.14, 0.3, 1.5),
        roofMaterial
      );
      brow.position.set(0, bodyTop - 0.06, at + out * 0.62);
      brow.rotation.x = out * 0.32;
      group.add(brow);
      brow.castShadow = true;

      // The lower panel of the nose, stepped in under the screen.
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.34, 0.9, 0.5),
        frontMaterial
      );
      apron.position.set(0, BODY_BOTTOM + 0.5, at + out * 0.22);
      group.add(apron);
    }

    // A goods locomotive carries the operator's white chevron on the front of
    // its cab, which is what reads at a distance on the diesel.
    if (chevron) {
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 1.5, 0.06),
          livery && livery.band ? new THREE.MeshStandardMaterial({
            color: new THREE.Color(livery.band),
            roughness: 0.6
          }) : bandMaterial
        );
        arm.position.set(side * 0.3, BODY_BOTTOM + 1.05, at + out * 0.14);
        arm.rotation.z = out * side * 0.5;
        group.add(arm);
      }
    }
  };

  // The steam engine carries its own front, so the cab face is not built on
  // it — its buffer beam and its lamps are part of the engine.
  if (!steam) addCabEnd(NOSE_Z, -1);

  // An older unit has a rounded nose below the screen: the cap is kept under
  // the windscreen, so the cab behind the glass is still seen from outside.
  if (rounded && !steam) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), frontMaterial);
    cap.position.set(0, BODY_BOTTOM + bodyHeight / 2 - 0.5, NOSE_Z + 0.6);
    cap.scale.set(BODY_HALF, bodyHeight / 2 - 0.55, 0.95);
    group.add(cap);
    cap.castShadow = true;
  }

  // --- the trailing end ---------------------------------------------------
  // The same face as the nose on a unit that drives from either end, and a
  // plain end with its gangway door on the stock that does not.
  if (cabsBothEnds) {
    addCabEnd(tailZ, 1);
  } else {
    group.add(
      meshFrom(
        new THREE.BoxGeometry(BODY_HALF * 2 - 0.3, 2.2, 0.1),
        underMaterial,
        0,
        2.4,
        tailZ + 0.05
      )
    );
  }

  // --- the roof: a pantograph on the wire, or a diesel's exhaust ---------
  const sparks = [];
  const sparkMaterial = new THREE.MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const roofY = bodyTop + 0.34;
  const panZ = tailZ - Math.min(7, length * 0.24);

  if (electric) {
    const insulatorMaterial = new THREE.MeshStandardMaterial({
      color: 0xd8d2c4,
      roughness: 0.6
    });
    const wireY = 5.02;
    const kneeY = roofY + (wireY - roofY) * 0.55;

    // A strut from one point to another in the roof's own frame.
    const strut = (from, to, thickness) => {
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const span = Math.hypot(dy, dz);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(thickness, thickness, span),
        panMaterial
      );
      mesh.position.set(from.x, (from.y + to.y) / 2, (from.z + to.z) / 2);
      mesh.rotation.x = Math.atan2(-dy, dz);
      group.add(mesh);
    };

    // The insulators, the frame they carry, and the arms folded over it.
    for (const x of [-0.5, 0.5]) {
      const insulator = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.24, 8),
        insulatorMaterial
      );
      insulator.position.set(x, roofY + 0.12, panZ);
      group.add(insulator);
    }
    group.add(
      meshFrom(new THREE.BoxGeometry(1.5, 0.1, 0.5), panMaterial, 0, roofY + 0.28, panZ)
    );

    for (const x of [-0.45, 0.45]) {
      strut(
        { x, y: roofY + 0.32, z: panZ },
        { x, y: kneeY, z: panZ + 0.9 },
        0.06
      );
      strut(
        { x, y: kneeY, z: panZ + 0.9 },
        { x, y: wireY, z: panZ },
        0.05
      );
    }

    // The collector head on the wire, with a horn turned up at either end.
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.12), panMaterial);
    head.position.set(0, wireY, panZ);
    group.add(head);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.06), panMaterial);
      horn.position.set(side * 1.04, wireY, panZ + 0.1);
      horn.rotation.y = side * 0.5;
      group.add(horn);
    }

    // The sparks at the collector head: a glow over the wire that only shows
    // while the unit is drawing hard, and a flash when the wire meets it.
    for (const turn of [0, Math.PI / 2]) {
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.55), sparkMaterial);
      glow.position.set(0, wireY + 0.12, panZ);
      glow.rotation.y = turn;
      glow.visible = false;
      group.add(glow);
      sparks.push(glow);
    }
  } else if (!steam) {
    // A diesel carries its exhaust on the roof instead of a pantograph.
    const exhaustZ = NOSE_Z + Math.min(8, length * 0.3);
    group.add(
      meshFrom(
        new THREE.BoxGeometry(2.4, 0.16, 2.6),
        underMaterial,
        0,
        roofY + 0.02,
        exhaustZ
      )
    );
    group.add(
      meshFrom(
        new THREE.CylinderGeometry(0.16, 0.18, 0.4, 10),
        panMaterial,
        0,
        roofY + 0.3,
        exhaustZ
      )
    );
  }

  // The steam is built once the engine's chimney is in place.
  if (steam) buildPuffs();

  let doorSlide = 0;
  let rodAngle = 0;

  // The snow plough: a blade across the nose and a wing either side of it,
  // carried only on a day the line is under snow.
  const plough = new THREE.Group();
  const ploughSteel = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.45,
    metalness: 0.45
  });
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 1.15, 0.45),
    ploughSteel
  );
  blade.position.set(0, 0.78, NOSE_Z - 0.3);
  blade.rotation.x = -0.42;
  plough.add(blade);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.85, 0.4),
      ploughSteel
    );
    wing.position.set(side * 1.6, 0.6, NOSE_Z + 0.35);
    wing.rotation.set(-0.4, side * 0.55, 0);
    plough.add(wing);
  }
  plough.visible = false;
  group.add(plough);

  return {
    group,

    /// Reflects the game's state onto the train: the wheels roll with the
    /// speed, the headlights show while they are on, and the doors slide.
    sync(dt, state) {
      // The steam off the chimney: a column of puffs that lifts and swells
      // as the engine works, and dies away when it is stood still.
      // The steam off the chimney: a puff at every beat of the exhaust, which
      // is what makes a steam engine look as if it is working rather than
      // smoking steadily like a chimney.
      if (puffs.length) {
        const rate = Math.max(0, Math.min(1, state.steam || 0));
        const beat = state.beat || 0;
        if (Math.floor(beat) !== Math.floor(lastBeat)) letGoPuff(rate);
        lastBeat = beat;

        // Standing still, the engine only breathes at the safety valve.
        wispClock += dt;
        if (Math.abs(state.speed) < 0.6 && rate > 0.04 && wispClock > 1.1) {
          wispClock = 0;
          letGoPuff(rate * 0.5);
        }

        for (const puff of puffs) {
          if (puff.life >= 1) {
            puff.mesh.visible = false;
            continue;
          }
          puff.life = Math.min(1, puff.life + dt * 0.55);
          const t = puff.life;
          // Left standing in the air: the engine runs on from under it.
          puff.mesh.position.z += Math.abs(state.speed) * dt;
          puff.mesh.position.y += dt * 2.2 * (1 - t);
          puff.mesh.position.x += Math.sin(t * 6) * dt * 0.5;
          puff.mesh.scale.setScalar(0.4 + t * 2.4);
          puff.material.opacity = Math.max(0, (0.2 + puff.strength * 0.5) * (1 - t));
          puff.mesh.visible = true;
        }
      }

      const spin = (state.speed * dt) / WHEEL_RADIUS;
      for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x -= spin;

      // The coupling rods go round with the driving wheels on their crank
      // pins, which is the motion that says 'steam engine' at a glance.
      if (rods.length) {
        rodAngle -= spin;
        for (const rod of rods) {
          rod.mesh.position.z = rod.at + Math.cos(rodAngle) * 0.32;
          rod.mesh.position.y = 0.82 + Math.sin(rodAngle) * 0.32;
        }
      }

      // The fire in the box, showing under the cab.
      if (firebox) {
        const fire = state.fire === undefined ? 0.5 : state.fire;
        firebox.material.opacity = 0.2 + fire * 0.55;
      }

      // The saloon fills with the crowd on the train, a passenger to a seat.
      seatTravellers(state.aboard || 0);

      const glow = state.glow || 1.8;
      headlightMaterial.emissiveIntensity = state.headlights ? glow : 0.12;

      // The plough is on the nose on a snow day, and off it again any other.
      plough.visible = Boolean(state.plough);

      // The spark at the wire, which flickers rather than burning steadily.
      const spark = state.spark || 0;
      if (spark > 0.02 && sparks.length) {
        sparkMaterial.opacity = spark * (0.55 + Math.random() * 0.45);
        for (const flare of sparks) flare.visible = true;
      } else {
        sparkMaterial.opacity = 0;
        for (const flare of sparks) flare.visible = false;
      }

      // The doors work: the leaves slide apart while they are released and
      // come back together on the chime.
      const target = state.doorsOpen ? 1 : 0;
      doorSlide += (target - doorSlide) * Math.min(1, dt * 2.2);
      for (const leaf of leaves) {
        leaf.mesh.position.z =
          leaf.at + leaf.edge * (DOOR_HALF * 0.5 + doorSlide * 0.62);
      }
    }
  };
}
