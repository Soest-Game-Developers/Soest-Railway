// Rain falling past the train.
//
// Three has no particle system, so this is one Points cloud the game moves
// itself: the drops live in a box just beyond the glass, fall at their own
// speed, and stream towards the driver faster the quicker the train runs.

import * as THREE from 'three';

const COUNT = 1200;
const DEPTH = 44;
const HALF_WIDTH = 26;
const HEIGHT = 26;

/// One drop: a soft streak, brightest at its head.
function streakTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, 'rgba(200, 226, 246, 0)');
  gradient.addColorStop(0.45, 'rgba(214, 236, 252, 0.4)');
  gradient.addColorStop(1, 'rgba(246, 252, 255, 0.95)');
  ctx.fillStyle = gradient;
  ctx.fillRect(13, 0, 6, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildRainfall() {
  const positions = new Float32Array(COUNT * 3);
  const local = new Float32Array(COUNT * 3);
  const fall = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    local[i * 3] = (Math.random() - 0.5) * HALF_WIDTH * 2;
    local[i * 3 + 1] = Math.random() * HEIGHT - 6;
    local[i * 3 + 2] = Math.random() * DEPTH;
    fall[i] = 7 + Math.random() * 7;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // The cloud is drawn all around the camera and is never culled, so its
  // bounds are given rather than measured: measuring a cloud of drops that
  // has not moved yet is wasted work, and a bad reading would hide it.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);

  const material = new THREE.PointsMaterial({
    map: streakTexture(),
    size: 0.85,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.5,
    color: 0xd7e9f8,
    depthWrite: false
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;

  return {
    points,

    /// `near` is how far in front of the camera the drops begin, so none of
    /// them is ever drawn inside the cab.
    update(dt, camera, speed, near) {
      const stream = Math.min(speed, 55) * 0.95;

      for (let i = 0; i < COUNT; i++) {
        const y = (local[i * 3 + 1] -= fall[i] * dt);
        if (y < -6) local[i * 3 + 1] = y + HEIGHT + 6;

        let depth = (local[i * 3 + 2] += stream * dt);
        if (depth > DEPTH) {
          depth -= DEPTH;
          local[i * 3 + 2] = depth;
          local[i * 3] = (Math.random() - 0.5) * HALF_WIDTH * 2;
        }

        positions[i * 3] = camera.x + local[i * 3];
        positions[i * 3 + 1] = camera.y + local[i * 3 + 1];
        positions[i * 3 + 2] = camera.z - near - (DEPTH - depth);
      }

      geometry.attributes.position.needsUpdate = true;
    }
  };
}
