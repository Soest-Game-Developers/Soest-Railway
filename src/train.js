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

const NOSE_Z = -2.8;

const BODY_BOTTOM = 1.25;
const BODY_HALF = 1.45;

const WHEEL_RADIUS = 0.45;
const WHEEL_Y = RAIL_TOP + WHEEL_RADIUS;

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

  // --- the bodies the train is made of -----------------------------------
  const segments = [];
  if (loco) {
    const coachCount = 2;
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
      segments.push({ from: z, length: coachLength, carry: true });
      z += coachLength;
    }
  } else {
    segments.push({ from: NOSE_Z, length, carry: !wagons });
  }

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

  for (const segment of segments) {
    const mid = segment.from + segment.length / 2;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(BODY_HALF * 2, bodyHeight, segment.length - 0.1),
      [sideMaterial, sideMaterial, roofMaterial, underMaterial, endMaterial, endMaterial]
    );
    body.position.set(0, (BODY_BOTTOM + bodyTop) / 2, mid);
    group.add(body);
    body.castShadow = true;
    body.receiveShadow = true;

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

  // --- the cab front -----------------------------------------------------
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, bodyHeight - 1.2, 0.12),
      frontMaterial,
      0,
      BODY_BOTTOM + (bodyHeight - 1.2) / 2,
      NOSE_Z - 0.04
    )
  );
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, 0.92, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1b2530, roughness: 0.7 }),
      0,
      bodyTop - 0.85,
      NOSE_Z - 0.04
    )
  );
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.62, 0.64, 0.08),
      glassMaterial,
      0,
      bodyTop - 0.8,
      NOSE_Z - 0.1
    )
  );

  // An older unit has a rounded nose rather than a flat one: a cap across the
  // front of the body, and the windscreen carried round it.
  if (rounded) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), frontMaterial);
    cap.position.set(0, BODY_BOTTOM + bodyHeight / 2, NOSE_Z + 0.55);
    cap.scale.set(BODY_HALF, bodyHeight / 2, 0.95);
    group.add(cap);
    cap.castShadow = true;

    const brow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), glassMaterial);
    brow.position.set(0, bodyTop - 0.8, NOSE_Z + 0.2);
    brow.scale.set(BODY_HALF - 0.3, 0.42, 0.6);
    group.add(brow);
  }

  // Marker lights either side of the front.
  for (const side of [-1, 1]) {
    group.add(
      meshFrom(
        new THREE.SphereGeometry(0.13, 12, 10),
        headlightMaterial,
        side * 0.9,
        1.84,
        NOSE_Z - 0.11
      )
    );
  }

  // The rear end, with its gangway door.
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.3, 2.2, 0.1),
      underMaterial,
      0,
      2.4,
      tailZ + 0.05
    )
  );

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
  } else {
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

  let doorSlide = 0;

  return {
    group,

    /// Reflects the game's state onto the train: the wheels roll with the
    /// speed, the headlights show while they are on, and the doors slide.
    sync(dt, state) {
      const spin = (state.speed * dt) / WHEEL_RADIUS;
      for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x -= spin;

      const glow = state.glow || 1.8;
      headlightMaterial.emissiveIntensity = state.headlights ? glow : 0.12;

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
