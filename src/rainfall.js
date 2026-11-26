// What falls past the train: rain, snow, and the leaves of an autumn day.
//
// Three has no particle system, so each is one Points cloud the game moves
// itself: they live in a box just beyond the glass, and what they do there is
// the difference between the three — rain falls fast and streams past, snow
// drifts down slowly and swings, and leaves tumble down and lift again in the
// slipstream as the train comes through them.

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

/// One leaf: an autumn leaf with its stem, tumbling down the windscreen.
function leafTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  ctx.fillStyle = '#cf8f36';
  ctx.beginPath();
  ctx.ellipse(32, 32, 21, 12, Math.PI / 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(120, 70, 24, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(15, 45);
  ctx.lineTo(47, 17);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const FALLS = {
  rain: {
    count: 1200,
    size: 0.85,
    opacity: 0.5,
    colour: 0xd7e9f8,
    fall: [7, 14],
    stream: 0.95,
    sway: 0,
    lift: 0,
    texture: streakTexture
  },
  snow: {
    count: 900,
    size: 0.38,
    opacity: 0.9,
    colour: 0xffffff,
    fall: [1.2, 2.8],
    stream: 0.5,
    sway: 0.9,
    lift: 0,
    texture: flakeTexture
  },
  leaf: {
    count: 520,
    size: 0.5,
    opacity: 0.95,
    colour: 0xe0a659,
    fall: [2.2, 4.6],
    stream: 0.4,
    sway: 2.4,
    lift: 0.5,
    texture: leafTexture
  }
};

function buildFall(kind) {
  const config = FALLS[kind] || FALLS.rain;
  const count = config.count;
  const positions = new Float32Array(count * 3);
  const local = new Float32Array(count * 3);
  const fall = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    local[i * 3] = (Math.random() - 0.5) * HALF_WIDTH * 2;
    local[i * 3 + 1] = Math.random() * HEIGHT - 6;
    local[i * 3 + 2] = Math.random() * DEPTH;
    fall[i] =
      config.fall[0] + Math.random() * (config.fall[1] - config.fall[0]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // The cloud is drawn all around the camera and is never culled, so its
  // bounds are given rather than measured.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);

  const material = new THREE.PointsMaterial({
    map: config.texture(),
    size: config.size,
    sizeAttenuation: true,
    transparent: true,
    opacity: config.opacity,
    color: config.colour,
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
      const stream = Math.min(speed, 55) * config.stream;

      for (let i = 0; i < count; i++) {
        local[i * 3 + 1] -= fall[i] * dt;

        // Snow and leaves swing as they come down; rain falls straight.
        if (config.sway > 0) {
          local[i * 3] +=
            Math.sin(local[i * 3 + 1] * 0.7 + i) * dt * config.sway;
          if (local[i * 3] > HALF_WIDTH) local[i * 3] -= HALF_WIDTH * 2;
          if (local[i * 3] < -HALF_WIDTH) local[i * 3] += HALF_WIDTH * 2;
        }

        let depth = (local[i * 3 + 2] += stream * dt);
        if (depth > DEPTH) {
          depth -= DEPTH;
          local[i * 3 + 2] = depth;
          local[i * 3] = (Math.random() - 0.5) * HALF_WIDTH * 2;
        }

        // Leaves lift and swirl in the slipstream as the train comes through.
        if (config.lift > 0 && speed > 4 && depth > DEPTH * 0.6) {
          local[i * 3 + 1] = Math.min(12, local[i * 3 + 1] + speed * config.lift * dt);
        }

        if (local[i * 3 + 1] < -6) local[i * 3 + 1] += HEIGHT + 6;

        positions[i * 3] = camera.x + local[i * 3];
        positions[i * 3 + 1] = camera.y + local[i * 3 + 1];
        positions[i * 3 + 2] = camera.z - near - (DEPTH - depth);
      }

      geometry.attributes.position.needsUpdate = true;
    }
  };
}

export const buildRainfall = () => buildFall('rain');
export const buildSnowfall = () => buildFall('snow');
export const buildLeaffall = () => buildFall('leaf');

