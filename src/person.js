// The one shape every person on the line is built from: a blocky figure with
// a square head, a face with two eyes and a smile, a torso, two arms and two
// legs, so a passenger, a member of staff and a walker all read as people.

import * as THREE from 'three';

const FACE_SIZE = 128;

let sharedFace = null;

/// The face every figure wears: two eyes and a smile on a pale square.
export function faceTexture() {
  if (sharedFace) return sharedFace;

  const canvas = document.createElement('canvas');
  canvas.width = FACE_SIZE;
  canvas.height = FACE_SIZE;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE);

  ctx.fillStyle = '#1b1f24';
  ctx.beginPath();
  ctx.arc(43, 50, 7, 0, Math.PI * 2);
  ctx.arc(85, 50, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1b1f24';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 60, 27, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  sharedFace = new THREE.CanvasTexture(canvas);
  sharedFace.colorSpace = THREE.SRGBColorSpace;
  return sharedFace;
}

/// The blocks a figure is made of: which colour each one takes, its geometry
/// and where it sits. The crowds draw these through one InstancedMesh each.
export function blockSpecs() {
  return [
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.15, 0.8, 0.18),
      x: -0.09,
      y: 0.4,
      z: 0
    },
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.15, 0.8, 0.18),
      x: 0.09,
      y: 0.4,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.5, 0.6, 0.3),
      x: 0,
      y: 1.1,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.15, 0.6, 0.18),
      x: -0.33,
      y: 1.1,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.15, 0.6, 0.18),
      x: 0.33,
      y: 1.1,
      z: 0
    },
    {
      colour: 'skin',
      geometry: new THREE.BoxGeometry(0.26, 0.26, 0.26),
      x: 0,
      y: 1.55,
      z: 0
    },
    {
      colour: 'hair',
      geometry: new THREE.BoxGeometry(0.27, 0.07, 0.27),
      x: 0,
      y: 1.71,
      z: 0
    }
  ];
}

/// The face, standing just in front of the head.
export function faceSpec() {
  return {
    geometry: new THREE.PlaneGeometry(0.2, 0.2),
    x: 0,
    y: 1.55,
    z: 0.131
  };
}

/// A whole figure, for the people who are drawn one at a time.
export function buildPerson({ coat, trousers, skin, hair }) {
  const group = new THREE.Group();
  const colour = (value) =>
    new THREE.MeshStandardMaterial({ color: value, roughness: 0.9 });

  const materials = {
    coat: colour(coat),
    trousers: colour(trousers),
    skin: colour(skin),
    hair: colour(hair)
  };

  for (const spec of blockSpecs()) {
    const mesh = new THREE.Mesh(spec.geometry, materials[spec.colour]);
    mesh.position.set(spec.x, spec.y, spec.z);
    group.add(mesh);
  }

  const face = faceSpec();
  const faceMesh = new THREE.Mesh(
    face.geometry,
    new THREE.MeshBasicMaterial({
      map: faceTexture(),
      transparent: true,
      depthWrite: false
    })
  );
  faceMesh.position.set(face.x, face.y, face.z);
  group.add(faceMesh);

  return group;
}
