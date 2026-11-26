// The train as it is seen from outside: body, cab front, windows, bogies and
// wheels.
//
// Only the chase view ever draws this. From the driving seat the camera sits
// inside the vehicle, and the cab the driver works in is built separately in
// src/cab.js, so the two are never on screen together.
//
// Positions are metres from the rail datum, with the cab's nose ahead of the
// driving position at z = NOSE_Z — the train runs towards -z in its own frame
// — and the vehicle stretching back towards +z. `unit` says how long it is
// and what it is painted in, because the three units are not the same car.

import * as THREE from 'three';
import { RAIL_TOP } from './world.js';

const NOSE_Z = -2.8;

const BODY_BOTTOM = 1.25;
const BODY_TOP = 3.75;
const BODY_HALF = 1.45;

const WHEEL_RADIUS = 0.45;
const WHEEL_Y = RAIL_TOP + WHEEL_RADIUS;

const DEFAULT_LIVERY = {
  body: '#e9edf0',
  band: '#1b5e7a',
  doors: '#2a4d66',
  skirt: '#39434e'
};

/// The flank of the vehicle: a light body, a window band and two pairs of
/// doors, in the unit's own colours. It is symmetrical along its length, so
/// the same texture serves both sides however the faces are wound.
function sideTexture(livery) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = livery.body;
  ctx.fillRect(0, 0, 1024, 256);

  // Waist band and skirt.
  ctx.fillStyle = livery.band;
  ctx.fillRect(0, 146, 1024, 16);
  ctx.fillStyle = livery.skirt;
  ctx.fillRect(0, 226, 1024, 30);

  // The window band, and the panes within it.
  const bandTop = 54;
  const bandHeight = 78;
  ctx.fillStyle = '#121a24';
  ctx.fillRect(0, bandTop, 1024, bandHeight);
  ctx.fillStyle = '#2c485d';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(20 + i * 126, bandTop + 7, 100, bandHeight - 14);
  }

  // Two pairs of doors, with their own glazing.
  for (const x of [238, 664]) {
    ctx.fillStyle = livery.doors;
    ctx.fillRect(x, 0, 118, 256);
    ctx.fillStyle = '#0e161f';
    ctx.fillRect(x + 15, bandTop + 8, 40, 54);
    ctx.fillRect(x + 63, bandTop + 8, 40, 54);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function meshFrom(geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildTrain(unit) {
  const livery = (unit && unit.livery) || DEFAULT_LIVERY;
  const length = (unit && unit.length) || 24;
  const tailZ = NOSE_Z + length;
  const midZ = (NOSE_Z + tailZ) / 2;

  const group = new THREE.Group();
  group.visible = false;

  const sideMaterial = new THREE.MeshStandardMaterial({
    map: sideTexture(livery),
    roughness: 0.6,
    metalness: 0.12
  });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.8 });
  const underMaterial = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.9 });
  const endMaterial = new THREE.MeshStandardMaterial({ color: 0xe7ebee, roughness: 0.6 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x121a24,
    roughness: 0.22,
    metalness: 0.45
  });

  // The body: a textured flank either side, plain roof, floor and ends.
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(BODY_HALF * 2, BODY_TOP - BODY_BOTTOM, length),
    [sideMaterial, sideMaterial, roofMaterial, underMaterial, endMaterial, endMaterial]
  );
  body.position.set(0, (BODY_BOTTOM + BODY_TOP) / 2, midZ);
  group.add(body);
  body.castShadow = true;
  body.receiveShadow = true;

  // A shallow curved roof, which is what stops the body reading as a box.
  const roofGeometry = new THREE.CylinderGeometry(1, 1, length - 0.6, 20);
  roofGeometry.rotateX(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeometry, roofMaterial);
  roof.position.set(0, BODY_TOP, midZ);
  roof.scale.set(BODY_HALF * 0.98, 0.3, 1);
  group.add(roof);
  roof.castShadow = true;

  // Underframe.
  group.add(
    meshFrom(new THREE.BoxGeometry(2.6, 0.34, length - 1.4), underMaterial, 0, 1.14, midZ)
  );

  // The cab end: yellow front, dark surround, and the windscreen in it.
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, 1.3, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf2c40f, roughness: 0.55 }),
      0,
      1.98,
      NOSE_Z - 0.04
    )
  );
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.06, 0.92, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1b2530, roughness: 0.7 }),
      0,
      2.9,
      NOSE_Z - 0.04
    )
  );
  group.add(
    meshFrom(
      new THREE.BoxGeometry(BODY_HALF * 2 - 0.62, 0.64, 0.08),
      glassMaterial,
      0,
      2.95,
      NOSE_Z - 0.1
    )
  );

  // Marker lights either side of the front.
  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff6da,
    emissive: 0xfff0c0,
    emissiveIntensity: 1.8,
    roughness: 0.3
  });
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

  // Bogies, and the wheels that turn with the train: a bogie sits five metres
  // in from either end, however long the unit is.
  const wheelGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.16, 18);
  wheelGeometry.rotateZ(Math.PI / 2);
  const wheelMaterial = new THREE.MeshStandardMaterial({
    color: 0x23272c,
    roughness: 0.55,
    metalness: 0.45
  });

  const wheels = [];
  for (const bogieZ of [NOSE_Z + 5.2, tailZ - 5.2]) {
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

  return {
    group,

    /// Reflects the game's state onto the train: the wheels roll with the
    /// speed and the headlights show while they are switched on, as brightly
    /// as the time of day calls for.
    sync(dt, state) {
      const spin = (state.speed * dt) / WHEEL_RADIUS;
      for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x -= spin;
      const glow = state.glow || 1.8;
      headlightMaterial.emissiveIntensity = state.headlights ? glow : 0.12;
    }
  };
}
