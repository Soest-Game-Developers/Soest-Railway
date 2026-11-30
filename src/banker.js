// The banker: the engine that waits in the middle road at the foot of the
// Soest bank and comes out behind a heavy train to push it up the ridge. It is
// a diesel shunter in the old green, with a yellow warning panel on its front
// and its buffers to the train's tail.

import * as THREE from 'three';
import { RAIL_TOP } from './world.js';

/// The banker's own length, buffers to buffers, in metres.
export const BANKER_LENGTH = 13.4;

const LENGTH = BANKER_LENGTH;
const HALF = LENGTH / 2;
const WHEEL_RADIUS = 0.48;

export function buildBanker() {
  const group = new THREE.Group();

  const green = new THREE.MeshStandardMaterial({ color: 0x2c3b34, roughness: 0.62 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe0b81c, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22272b, roughness: 0.85 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x3a4147, roughness: 0.75 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.45 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa8321f, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x141d26,
    roughness: 0.18,
    metalness: 0.4
  });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xfff3d0,
    emissive: 0xfff0c0,
    emissiveIntensity: 1.6,
    roughness: 0.3
  });
  const tail = new THREE.MeshStandardMaterial({
    color: 0xd03a2a,
    emissive: 0x8a1c10,
    emissiveIntensity: 1.2,
    roughness: 0.4
  });

  const part = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // --- the frames and the running plate -----------------------------------
  part(new THREE.BoxGeometry(1.7, 0.42, LENGTH - 1.4), dark, 0, 1.42, 0);
  part(new THREE.BoxGeometry(2.86, 0.14, LENGTH - 0.9), dark, 0, 1.66, 0);

  // --- the long hood, with its louvres and its exhaust --------------------
  // The nose is towards -z, which is the way the train ahead runs: the banker
  // pushes with its front buffers into the tail of the formation.
  const hoodLength = LENGTH - 4.6;
  part(new THREE.BoxGeometry(2.5, 1.85, hoodLength), green, 0, 2.66, -HALF + 0.55 + hoodLength / 2);
  part(new THREE.BoxGeometry(2.34, 0.22, hoodLength - 0.5), roof, 0, 3.66, -HALF + 0.55 + hoodLength / 2);
  // The louvres down each flank of the hood.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      part(
        new THREE.BoxGeometry(0.06, 0.5, 1.1),
        dark,
        side * 1.26,
        2.72,
        -HALF + 1.9 + i * 2.0
      );
    }
  }
  // The exhaust stack on the roof of the hood, where the smoke comes off.
  const stack = part(new THREE.CylinderGeometry(0.2, 0.24, 0.5, 10), dark, 0, 3.98, -HALF + 2.4);
  const stackTop = new THREE.Vector3(0, stack.position.y + 0.3, stack.position.z);

  // --- the cab at the back, glazed all round ------------------------------
  const cabLength = 3.5;
  const cabAt = HALF - cabLength / 2 - 0.35;
  part(new THREE.BoxGeometry(2.62, 2.05, cabLength), green, 0, 2.78, cabAt);
  part(new THREE.BoxGeometry(2.78, 0.18, cabLength + 0.2), roof, 0, 3.88, cabAt);
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.06, 0.85, 1.5), glass, side * 1.32, 3.12, cabAt);
    // The cab door, with its handrail.
    part(new THREE.BoxGeometry(0.05, 1.5, 0.85), green, side * 1.36, 2.52, cabAt + 1.3);
    part(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), steel, side * 1.42, 2.6, cabAt + 0.85);
  }
  // The cab front glass, looking forward over the hood, and its rear light.
  part(new THREE.BoxGeometry(2.2, 0.8, 0.06), glass, 0, 3.14, cabAt - cabLength / 2);
  part(new THREE.BoxGeometry(1.5, 0.05, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd9a4 }), 0, 3.74, cabAt);

  // --- the warning panels, the buffer beams and the couplings -------------
  // A shunter carries yellow across both ends, which is what is seen of the
  // banker from the cab as it comes up behind.
  for (const end of [-1, 1]) {
    const z = end * (HALF - 0.12);
    part(new THREE.BoxGeometry(2.86, 0.9, 0.16), yellow, 0, 2.5, z);
    part(new THREE.BoxGeometry(2.9, 0.34, 0.3), red, 0, 1.36, end * (HALF - 0.02));
    for (const side of [-1, 1]) {
      const buffer = part(
        new THREE.CylinderGeometry(0.23, 0.23, 0.2, 12),
        steel,
        side * 0.86,
        1.34,
        end * (HALF + 0.06)
      );
      buffer.rotation.x = Math.PI / 2;
    }
    // The coupling hook between the buffers.
    part(new THREE.BoxGeometry(0.28, 0.3, 0.34), dark, 0, 1.16, end * (HALF + 0.1));
    // Its own lamps: white at the front, red at the back.
    for (const side of [-1, 1]) {
      part(new THREE.SphereGeometry(0.11, 10, 8), end < 0 ? lamp : tail, side * 0.95, 1.92, end * (HALF + 0.02));
    }
  }

  // --- the wheels, outside the frames, in three axles a side --------------
  const wheels = [];
  const wheelGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.18, 20);
  wheelGeometry.rotateZ(Math.PI / 2);
  for (const z of [-HALF + 2.3, 0.4, HALF - 2.1]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeometry, dark);
      wheel.position.set(side * 1.02, RAIL_TOP + WHEEL_RADIUS, z);
      group.add(wheel);
      wheels.push(wheel);
    }
    // The axle box and the spring gear between the wheels.
    part(new THREE.BoxGeometry(2.2, 0.34, 0.9), dark, 0, 1.02, z);
  }

  // --- the smoke off the exhaust while it is pushing ----------------------
  const puffs = [];
  const puffGeometry = new THREE.SphereGeometry(0.4, 8, 6);
  for (let i = 0; i < 8; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x8f959a,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const puff = new THREE.Mesh(puffGeometry, material);
    puff.visible = false;
    group.add(puff);
    puffs.push({ mesh: puff, material, life: 1 });
  }
  let nextPuff = 0;
  let puffClock = 0;

  return {
    group,
    length: LENGTH,

    /// One frame of the banker: its wheels turn with the speed it is running
    /// at, and it smokes out of the stack while it has its weight on the back
    /// of the train.
    sync(dt, state) {
      const speed = state.speed || 0;
      const spin = (speed * dt) / WHEEL_RADIUS;
      for (const wheel of wheels) wheel.rotation.x -= spin;

      if (state.pushing) {
        puffClock += dt;
        if (puffClock > 0.22) {
          puffClock = 0;
          const puff = puffs[nextPuff % puffs.length];
          nextPuff += 1;
          puff.life = 0;
          puff.mesh.visible = true;
          puff.mesh.position.copy(stackTop);
          puff.mesh.scale.setScalar(0.4);
        }
      }

      for (const puff of puffs) {
        if (puff.life >= 1) {
          puff.mesh.visible = false;
          continue;
        }
        puff.life = Math.min(1, puff.life + dt * 0.8);
        puff.mesh.position.y += dt * 1.5;
        puff.mesh.position.z += dt * (0.6 + speed * 0.12);
        puff.mesh.scale.setScalar(0.4 + puff.life * 1.8);
        puff.mesh.material.opacity = Math.max(0, 0.42 * (1 - puff.life));
      }
    }
  };
}
