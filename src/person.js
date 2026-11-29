// The one shape every person on the line is built from: the blocky figure the
// whole wardrobe is drawn on — a square head with a face on it, a block torso
// with an arm either side, and two legs — so a passenger, a member of staff and
// a walker all read as people, each in their own clothes.
//
// Everything any of them wears comes out of one catalogue, so a platform is
// never a crowd in the same coat: a hoodie, a suit, a raincoat, a football
// shirt, camouflage, a Santa and a knight all stand on the same platform, and
// the crowd is only as varied as the wardrobe is.

import * as THREE from 'three';

const FACE_SIZE = 128;

// The head is the same pale block on everyone, which is what makes the figure
// read as a blocky person rather than a mannequin.
const PALE = 0xf0e4d6;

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

// ---------------------------------------------------------------------------
// the wardrobe every person on the line is drawn from
// ---------------------------------------------------------------------------

/// The clothes a person can be drawn in: the shirt and its sleeves (`coat`),
/// the trousers (`trousers`), the head (`skin`) and the hair or cap (`hair`).
export const OUTFITS = [
  { id: 'plain-white', coat: 0xf2f2f0, trousers: 0xdededa, hair: 0x8a8a8a },
  { id: 'plain-black', coat: 0x1c1f24, trousers: 0x14171b, hair: 0x14171b },
  { id: 'grey-hoodie', coat: 0x8d949a, trousers: 0x6f767c, hair: 0x3a3f44 },
  { id: 'black-hoodie', coat: 0x22262a, trousers: 0x15181b, hair: 0x15181b },
  { id: 'blue-shirt', coat: 0x3f7fd0, trousers: 0x2c3240, hair: 0x3a2a1c },
  { id: 'red-shirt', coat: 0xc0392b, trousers: 0x2c3240, hair: 0x2a1d16 },
  { id: 'green-shirt', coat: 0x3f8f4f, trousers: 0x2c3240, hair: 0x5b3a22 },
  { id: 'purple-shirt', coat: 0x7a4fb0, trousers: 0x2c3240, hair: 0x1f1a24 },
  { id: 'beige-outfit', coat: 0xd8cdb4, trousers: 0xbfb49a, hair: 0x8a7350 },
  { id: 'orange-outfit', coat: 0xd98230, trousers: 0xbf6a20, hair: 0x3a2a1c },
  { id: 'white-tshirt', coat: 0xf2f2f0, trousers: 0x3f4650, hair: 0x2a1d16 },
  { id: 'black-tshirt', coat: 0x1f2328, trousers: 0x3f4650, hair: 0x2a1d16 },
  { id: 'striped-shirt', coat: 0xd8d8d4, trousers: 0x30363e, hair: 0x5b3a22 },
  { id: 'checkered-shirt', coat: 0x4f6f9a, trousers: 0x3a4450, hair: 0x2a1d16 },
  { id: 'denim-jacket', coat: 0x4f7fae, trousers: 0x2f4f6f, hair: 0x2a1d16 },
  { id: 'leather-jacket', coat: 0x24272b, trousers: 0x1a1d21, hair: 0x14171b },
  { id: 'suit', coat: 0x14171c, trousers: 0x14171c, hair: 0x1a1410 },
  { id: 'tuxedo', coat: 0x11141a, trousers: 0x11141a, hair: 0x1a1410 },
  { id: 'school-uniform', coat: 0x2a2f3a, trousers: 0x1e222a, hair: 0x3a2a1c },
  { id: 'police-uniform', coat: 0x1d2740, trousers: 0x14171f, hair: 0x1a1410 },
  { id: 'military', coat: 0x4a5a38, trousers: 0x3a4630, hair: 0x2a2418 },
  { id: 'swat', coat: 0x1a1d20, trousers: 0x141619, hair: 0x14171b },
  { id: 'army-camo', coat: 0x4f5a3a, trousers: 0x3f4a30, hair: 0x2a2418 },
  { id: 'tactical-vest', coat: 0x23282c, trousers: 0x2f3238, hair: 0x1a1410 },
  { id: 'riot-gear', coat: 0x1c2026, trousers: 0x2a2e34, hair: 0x14171b },
  { id: 'soldier', coat: 0x6a6a52, trousers: 0x54543e, hair: 0x2a2418 },
  { id: 'desert-camo', coat: 0xc0b287, trousers: 0xa89a72, hair: 0x3a2a1c },
  { id: 'fbi', coat: 0x1a2338, trousers: 0x141a28, hair: 0x1a1410 },
  { id: 'sheriff', coat: 0x8a6a4a, trousers: 0x5b4a33, hair: 0x3a2a1c },
  { id: 'security', coat: 0x1e2228, trousers: 0x161a1f, hair: 0x14171b },
  { id: 'anime', coat: 0x2a2a34, trousers: 0x1c1c24, hair: 0x6a5aa0 },
  { id: 'maid-outfit', coat: 0x1e2228, trousers: 0xf2f2f0, hair: 0x2a1d16 },
  { id: 'cat-ears', coat: 0x1c1f24, trousers: 0x14171b, hair: 0x14171b },
  { id: 'bunny-suit', coat: 0x1c1f24, trousers: 0x14171b, hair: 0xf2f2f0 },
  { id: 'santa', coat: 0xc0392b, trousers: 0xc0392b, hair: 0xf2f2f0 },
  { id: 'elf', coat: 0x2f7a46, trousers: 0x2f7a46, hair: 0xc0a020 },
  { id: 'pirate', coat: 0x3a2a20, trousers: 0x2a1f18, hair: 0x1a1410 },
  { id: 'vampire', coat: 0x4a1f22, trousers: 0x2a1418, hair: 0x1a1410 },
  { id: 'skeleton', coat: 0xe8e8e4, trousers: 0xe8e8e4, skin: 0xf6f6f2, hair: 0xd8d8d4 },
  { id: 'ghost', coat: 0xeef2f6, trousers: 0xeef2f6, skin: 0xf8fafc, hair: 0xe4eaee },
  { id: 'knight', coat: 0x8f959c, trousers: 0x7a8087, skin: 0x9aa0a6, hair: 0x6a7076 },
  { id: 'demon', coat: 0x2a1216, trousers: 0x1c0d10, hair: 0x5a1418 },
  { id: 'angel', coat: 0xf2f2f0, trousers: 0xe8e8e4, hair: 0xf2e0a0 },
  { id: 'wizard', coat: 0x4a3a7a, trousers: 0x3a2f5a, hair: 0x8a8f95 },
  { id: 'ninja', coat: 0x1b1f24, trousers: 0x14171b, hair: 0x14171b },
  { id: 'samurai', coat: 0x8a1f24, trousers: 0x2a2320, hair: 0x1a1410 },
  { id: 'dragon', coat: 0x24503a, trousers: 0x1a3a2a, hair: 0x3a6a4a },
  { id: 'cyberpunk', coat: 0x2a2f4a, trousers: 0x1b2030, hair: 0x30e0c0 },
  { id: 'rainbow', coat: 0xd94f5a, trousers: 0x3f8fd0, hair: 0x5b3a22 },
  { id: 'neon', coat: 0x2a1140, trousers: 0x1a0a2a, hair: 0xff4fd0 },
  { id: 'sports-jersey', coat: 0x2f5fc0, trousers: 0x2f5fc0, hair: 0x2a1d16 },
  { id: 'basketball', coat: 0xb03a2f, trousers: 0x8f2a22, hair: 0x1a1410 },
  { id: 'football', coat: 0x1f3f7a, trousers: 0x2a2f38, hair: 0x2a1d16 },
  { id: 'soccer', coat: 0xe8eef2, trousers: 0x3f6fd0, hair: 0x2a1d16 },
  { id: 'tracksuit', coat: 0x1b1f24, trousers: 0x1b1f24, hair: 0x2a1d16 },
  { id: 'pajamas', coat: 0x9fb6d4, trousers: 0x9fb6d4, hair: 0x4a3a2a },
  { id: 'summer-outfit', coat: 0xdfe8ee, trousers: 0xbfc8d0, hair: 0x8a7350 },
  { id: 'winter-coat', coat: 0x3a3f47, trousers: 0x2a2f36, hair: 0x2a1d16 },
  { id: 'hooded-coat', coat: 0x5a3f2f, trousers: 0x3f2f24, hair: 0x2a1d16 },
  { id: 'raincoat', coat: 0xd8c02a, trousers: 0xd8a020, hair: 0x3a2a1c }
];

/// One outfit by its place in the catalogue, wrapped round so any number picks
/// a coat rather than nothing.
export function outfitFor(index) {
  const count = OUTFITS.length;
  return OUTFITS[((Math.floor(index) % count) + count) % count];
}

/// The colours a figure is drawn in, out of one outfit.
export function outfitColours(outfit) {
  const chosen = outfit || OUTFITS[0];
  return {
    coat: chosen.coat,
    trousers: chosen.trousers,
    skin: chosen.skin === undefined ? PALE : chosen.skin,
    hair: chosen.hair === undefined ? 0x2a1d16 : chosen.hair
  };
}

/// A random outfit, which is what a platform full of people is drawn from.
export function randomOutfit() {
  return OUTFITS[Math.floor(Math.random() * OUTFITS.length)];
}

// ---------------------------------------------------------------------------
// the blocks the figure is made of
// ---------------------------------------------------------------------------

/// The blocks a figure is made of: which colour each one takes, its geometry
/// and where it sits. The crowds draw these through one InstancedMesh each.
export function blockSpecs() {
  return [
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.19, 0.86, 0.22),
      x: -0.105,
      y: 0.43,
      z: 0
    },
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.19, 0.86, 0.22),
      x: 0.105,
      y: 0.43,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.46, 0.66, 0.26),
      x: 0,
      y: 1.19,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.15, 0.66, 0.22),
      x: -0.305,
      y: 1.19,
      z: 0
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.15, 0.66, 0.22),
      x: 0.305,
      y: 1.19,
      z: 0
    },
    {
      colour: 'skin',
      geometry: new THREE.BoxGeometry(0.38, 0.34, 0.32),
      x: 0,
      y: 1.69,
      z: 0
    },
    {
      colour: 'hair',
      geometry: new THREE.BoxGeometry(0.4, 0.09, 0.34),
      x: 0,
      y: 1.9,
      z: 0
    }
  ];
}

/// The face, standing just in front of the head.
export function faceSpec() {
  return {
    geometry: new THREE.PlaneGeometry(0.3, 0.27),
    x: 0,
    y: 1.69,
    z: 0.161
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
    skin: colour(skin === undefined ? PALE : skin),
    hair: colour(hair === undefined ? 0x2a1d16 : hair)
  };

  // The legs and the arms hang from their own pivots at the hip and the
  // shoulder, so the figure can be walked: the blocks are set under the pivot
  // and the pivot is turned, which swings the limb rather than the whole body.
  const limbs = [];
  blockSpecs().forEach((spec, slot) => {
    const mesh = new THREE.Mesh(spec.geometry, materials[spec.colour]);
    mesh.castShadow = true;
    const limb = slot === 0 || slot === 1 || slot === 3 || slot === 4;
    if (!limb) {
      mesh.position.set(spec.x, spec.y, spec.z);
      group.add(mesh);
      return;
    }
    const height = spec.geometry.parameters.height;
    const pivot = new THREE.Group();
    pivot.position.set(spec.x, spec.y + height / 2, spec.z);
    mesh.position.set(0, -height / 2, 0);
    pivot.add(mesh);
    group.add(pivot);
    limbs.push({ pivot, side: slot === 0 || slot === 3 ? -1 : 1, slot });
  });

  /// The figure walks: the legs swing one against the other from the hip and
  /// the arms swing against them, a stride at a time.
  group.userData.setGait = (phase) => {
    const step = Math.sin(phase);
    for (const limb of limbs) {
      const forward = limb.slot <= 1 ? step : -step;
      limb.pivot.rotation.x = forward * limb.side * 0.5;
    }
  };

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

/// The same person sitting down: the thighs go out along the seat, the shins
/// hang under it and the head is over the shoulders where it belongs. y = 0 is
/// the top of the cushion, and the figure faces -z — the way the train runs.
export function seatedSpecs() {
  return [
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.44, 0.6, 0.28),
      x: 0,
      y: 0.36,
      z: 0.02
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.13, 0.5, 0.2),
      x: -0.29,
      y: 0.32,
      z: -0.02
    },
    {
      colour: 'coat',
      geometry: new THREE.BoxGeometry(0.13, 0.5, 0.2),
      x: 0.29,
      y: 0.32,
      z: -0.02
    },
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.34, 0.16, 0.44),
      x: 0,
      y: 0.06,
      z: -0.16
    },
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.14, 0.42, 0.16),
      x: -0.1,
      y: -0.26,
      z: -0.36
    },
    {
      colour: 'trousers',
      geometry: new THREE.BoxGeometry(0.14, 0.42, 0.16),
      x: 0.1,
      y: -0.26,
      z: -0.36
    },
    {
      colour: 'skin',
      geometry: new THREE.BoxGeometry(0.36, 0.32, 0.3),
      x: 0,
      y: 0.83,
      z: 0
    },
    {
      colour: 'hair',
      geometry: new THREE.BoxGeometry(0.38, 0.08, 0.32),
      x: 0,
      y: 1.03,
      z: 0
    }
  ];
}

/// The face of a seated figure, turned to look the way the train is going.
export function seatedFaceSpec() {
  const geometry = new THREE.PlaneGeometry(0.28, 0.25);
  geometry.rotateY(Math.PI);
  return { geometry, x: 0, y: 0.83, z: -0.151 };
}
