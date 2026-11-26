// What falls past the train: rain, and the snow of a cold day.
//
// Three has no particle system, so each is one Points cloud the game moves
// itself: the drops live in a box just beyond the glass, and what they do
// there is the difference between rain and snow — rain falls fast and
// streams past the faster the train runs, snow drifts down slowly and swings
// as it comes.

import * as THREE from 'three';

const DEPTH = 44;
const HALF_WIDTH = 26;
const HEIGHT = 26;

/// One drop of rain: a soft streak, brightest at its head.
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

/// One flake of snow: a soft round flake, brighter in the middle.
function flakeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const flake = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  flake.addColorStop(0, 'rgba(255, 255, 255, 1)');
  flake.addColorStop(0.5, 'rgba(250, 252, 255, 0.7)');
  flake.addColorStop(1, 'rgba(240, 248, 255, 0)');
  ctx.fillStyle = flake;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildFall(snow) {
  const count = snow ? 900 : 1200;
  const positions = new Float32Array(count * 3);
  const local = new Float32Array(count * 3);
  const fall = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    local[i * 3] = (Math.random() - 0.5) * HALF_WIDTH * 2;
    local[i * 3 + 1] = Math.random() * HEIGHT - 6;
    local[i * 3 + 2] = Math.random() * DEPTH;
    fall[i] = snow ? 1.2 + Math.random() * 1.6 : 7 + Math.random() * 7;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // The cloud is drawn all around the camera and is never culled, so its
  // bounds are given rather than measured.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);

  const material = new THREE.PointsMaterial({
    map: snow ? flakeTexture() : streakTexture(),
    size: snow ? 0.38 : 0.85,
    sizeAttenuation: true,
    transparent: true,
    opacity: snow ? 0.9 : 0.5,
    color: snow ? 0xffffff : 0xd7e9f8,
    depthWrite: false
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;

  return {
    points,

    /// `near` is how far in front of the camera the fall begins, so none of
    /// it is ever drawn inside the cab.
    update(dt, camera, speed, near) {
      const stream = Math.min(speed, 55) * (snow ? 0.5 : 0.95);

      for (let i = 0; i < count; i++) {
        const y = (local[i * 3 + 1] -= fall[i] * dt);
        if (y < -6) local[i * 3 + 1] = y + HEIGHT + 6;

        // Snow swings as it comes down, where rain falls straight.
        if (snow) {
          local[i * 3] += Math.sin(local[i * 3 + 1] * 0.7 + i) * dt * 0.9;
          if (local[i * 3] > HALF_WIDTH) local[i * 3] -= HALF_WIDTH * 2;
          if (local[i * 3] < -HALF_WIDTH) local[i * 3] += HALF_WIDTH * 2;
        }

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

export const buildRainfall = () => buildFall(false);
export const buildSnowfall = () => buildFall(true);

