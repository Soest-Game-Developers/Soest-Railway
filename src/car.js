// The road traffic of the line: the cars working the forecourt roads and the
// crossing, the ones standing in the car parks, and the site's lorries.
//
// Each vehicle is a couple of dozen boxes and cylinders merged into two or
// three meshes, with the colour of every piece written per vertex, so a car
// costs two draw calls however many pieces it is built from. The nose of every
// one is at -z and its wheels stand on y = 0, as the units in train.js have
// theirs.

import * as THREE from 'three';

/// One cube of a metre, and its copies are scaled to the piece they make.
const CUBE = new THREE.BoxGeometry(1, 1, 1);
/// One drum of a metre across, scaled to a wheel and turned onto its axle.
const DRUM = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);

// The painted shell takes the light like paint, and the glass and the tyres
// sit duller beside it. Both are made once and shared by every vehicle.
const SHELL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.42,
  metalness: 0.3
});
const DARK = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.58,
  metalness: 0.2
});
const HEADLAMP = new THREE.MeshStandardMaterial({
  color: 0xfff3d0,
  emissive: 0xffe8b0,
  emissiveIntensity: 1.5,
  roughness: 0.4
});

const GLASS = 0x16202c;
const TRIM = 0x23282e;
const TYRE = 0x14171b;
const RIM = 0x9aa1a8;
const PLATE = 0xe4e4dc;
const LAMP = 0xf3ecd6;
const TAIL = 0x5a1210;
const GREEN = 0xd7a51d;
const SOIL = 0x6b5641;
const BODY = 0xb9bfc4;

/// A box of the given size, standing at its own centre.
function box(width, height, length, x, y, z, colour, tilt = 0) {
  return {
    geometry: CUBE,
    colour,
    position: new THREE.Vector3(x, y, z),
    rotation: new THREE.Euler(tilt, 0, 0),
    scale: new THREE.Vector3(width, height, length)
  };
}

/// A wheel with its axle across the vehicle, at `y` above the ground.
function wheel(x, y, z, radius, width, colour) {
  return {
    geometry: DRUM,
    colour,
    position: new THREE.Vector3(x, y, z),
    rotation: new THREE.Euler(0, 0, Math.PI / 2),
    scale: new THREE.Vector3(radius * 2, width, radius * 2)
  };
}

/// Every piece written into one buffer, each with its transform baked in and
/// its colour written per vertex, so the whole of it is a single mesh.
function mergeParts(parts, material) {
  const positions = [];
  const normals = [];
  const colours = [];
  const colour = new THREE.Color();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();

  for (const piece of parts) {
    // A piece is copied before it is laid down: an indexed buffer has to be
    // opened out first, or the triangles come out of the merge tangled.
    const geometry = piece.geometry.index
      ? piece.geometry.toNonIndexed()
      : piece.geometry.clone();
    quaternion.setFromEuler(piece.rotation);
    matrix.compose(piece.position, quaternion, piece.scale);
    geometry.applyMatrix4(matrix);

    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    colour.setHex(piece.colour);
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colours.push(colour.r, colour.g, colour.b);
    }
    geometry.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  merged.computeBoundingSphere();
  return new THREE.Mesh(merged, material);
}

/// One car standing on the road: its body, its glass and its wheels, the lamps
/// at both ends, and the brake lights it is followed by.
///
/// `colour` is its paint, and `headlamps` lights the lenses at its nose for a
/// car working the road after dark.
export function buildCar(options = {}) {
  const colour = options.colour === undefined ? 0xb3402f : options.colour;

  const shell = [
    // The body from the sills to the waist, with the bonnet and the boot lid
    // carrying the shape over the wheels at either end.
    box(1.80, 0.50, 4.16, 0, 0.70, 0, colour),
    box(1.74, 0.16, 1.30, 0, 0.96, -1.30, colour),
    box(1.72, 0.14, 0.76, 0, 0.95, 1.72, colour),
    // The roof, carried on the glass below it.
    box(1.56, 0.10, 1.76, 0, 1.46, 0.22, colour),
    // The bumpers at both ends, and the shadowed sill under the doors.
    box(1.80, 0.34, 0.24, 0, 0.44, -2.10, TRIM),
    box(1.80, 0.34, 0.24, 0, 0.44, 2.10, TRIM),
    box(1.84, 0.16, 3.60, 0, 0.36, 0, TRIM),
    // A mirror on each front door, and the plates on the bumpers.
    box(0.16, 0.10, 0.26, -0.90, 1.04, -0.60, colour),
    box(0.16, 0.10, 0.26, 0.90, 1.04, -0.60, colour),
    box(0.54, 0.13, 0.05, 0, 0.52, -2.23, PLATE),
    box(0.54, 0.13, 0.05, 0, 0.52, 2.23, PLATE),
    // The lenses at the nose, and the housings of the lamps at the tail.
    box(0.44, 0.16, 0.07, -0.58, 0.92, -2.21, LAMP),
    box(0.44, 0.16, 0.07, 0.58, 0.92, -2.21, LAMP),
    box(0.42, 0.16, 0.07, -0.62, 0.92, 2.20, TAIL),
    box(0.42, 0.16, 0.07, 0.62, 0.92, 2.20, TAIL),
    // The rims, standing a little proud of the tyres under them.
    wheel(-0.80, 0.33, -1.42, 0.19, 0.23, RIM),
    wheel(0.80, 0.33, -1.42, 0.19, 0.23, RIM),
    wheel(-0.80, 0.33, 1.40, 0.19, 0.23, RIM),
    wheel(0.80, 0.33, 1.40, 0.19, 0.23, RIM)
  ];

  const dark = [
    // The glasshouse, and the screens raked away from it at either end.
    box(1.60, 0.46, 1.90, 0, 1.20, 0.20, GLASS),
    box(1.52, 0.62, 0.07, 0, 1.24, -0.72, GLASS, 0.52),
    box(1.46, 0.54, 0.07, 0, 1.24, 1.16, GLASS, -0.46),
    // The grille between the headlamps, and the tyres on their axles.
    box(1.16, 0.16, 0.06, 0, 0.72, -2.18, TRIM),
    wheel(-0.80, 0.33, -1.42, 0.33, 0.24, TYRE),
    wheel(0.80, 0.33, -1.42, 0.33, 0.24, TYRE),
    wheel(-0.80, 0.33, 1.40, 0.33, 0.24, TYRE),
    wheel(0.80, 0.33, 1.40, 0.33, 0.24, TYRE)
  ];

  const group = new THREE.Group();
  const body = mergeParts(shell, SHELL);
  body.castShadow = true;
  group.add(body, mergeParts(dark, DARK));

  // The brake lights, which the crossing keeps lit while the queue is held and
  // puts out once the barriers lift.
  const brake = new THREE.MeshStandardMaterial({
    color: 0x3a0d0a,
    emissive: 0xff2a1a,
    emissiveIntensity: 0.5,
    roughness: 0.5
  });
  group.add(
    mergeParts(
      [
        box(0.39, 0.13, 0.04, -0.62, 0.92, 2.245, 0xffffff),
        box(0.39, 0.13, 0.04, 0.62, 0.92, 2.245, 0xffffff)
      ],
      brake
    )
  );

  if (options.headlamps) {
    group.add(
      mergeParts(
        [
          box(0.40, 0.13, 0.04, -0.58, 0.92, -2.25, 0xffffff),
          box(0.40, 0.13, 0.04, 0.58, 0.92, -2.25, 0xffffff)
        ],
        HEADLAMP
      )
    );
  }

  return { group, brake };
}

/// One lorry: the cab in the works' own paint, the box body behind it with its
/// load over the top, and three axles under it.
export function buildLorry(options = {}) {
  const colour = options.colour === undefined ? 0x2f4a6b : options.colour;

  const shell = [
    // The cab, its skirt and the roof over it.
    box(2.30, 1.86, 2.20, 0, 1.34, -3.05, colour),
    box(2.34, 0.30, 2.20, 0, 0.46, -3.05, TRIM),
    box(2.24, 0.14, 2.10, 0, 2.32, -3.05, colour),
    // The box body, the band along its waist and the load over the top.
    box(2.38, 2.28, 4.90, 0, 1.86, 0.62, BODY),
    box(2.42, 0.20, 4.92, 0, 1.02, 0.62, GREEN),
    box(2.12, 0.34, 4.30, 0, 3.16, 0.62, SOIL),
    // The chassis under it all, the bumper and the plates.
    box(2.16, 0.34, 7.60, 0, 0.70, -0.70, TRIM),
    box(2.30, 0.22, 0.30, 0, 0.52, -4.18, TRIM),
    box(0.56, 0.18, 0.05, -0.80, 1.02, -4.20, PLATE),
    box(0.56, 0.18, 0.05, 0.80, 1.02, -4.20, PLATE),
    // The lamps at the nose, and the rims of its six wheels.
    box(0.52, 0.24, 0.07, -0.78, 0.78, -4.19, LAMP),
    box(0.52, 0.24, 0.07, 0.78, 0.78, -4.19, LAMP),
    wheel(-1.02, 0.50, -3.00, 0.24, 0.31, RIM),
    wheel(1.02, 0.50, -3.00, 0.24, 0.31, RIM),
    wheel(-1.02, 0.50, 1.30, 0.24, 0.31, RIM),
    wheel(1.02, 0.50, 1.30, 0.24, 0.31, RIM),
    wheel(-1.02, 0.50, 2.60, 0.24, 0.31, RIM),
    wheel(1.02, 0.50, 2.60, 0.24, 0.31, RIM)
  ];

  const dark = [
    // The windscreen raked over the bonnet, and the windows down the cab.
    box(2.10, 0.76, 0.08, 0, 1.94, -4.10, GLASS, 0.10),
    box(2.32, 0.56, 1.30, 0, 1.96, -3.05, GLASS),
    // The grille, and the tyres on their axles.
    box(1.50, 0.30, 0.07, 0, 1.34, -4.16, TRIM),
    wheel(-1.02, 0.50, -3.00, 0.50, 0.35, TYRE),
    wheel(1.02, 0.50, -3.00, 0.50, 0.35, TYRE),
    wheel(-1.02, 0.50, 1.30, 0.50, 0.35, TYRE),
    wheel(1.02, 0.50, 1.30, 0.50, 0.35, TYRE),
    wheel(-1.02, 0.50, 2.60, 0.50, 0.35, TYRE),
    wheel(1.02, 0.50, 2.60, 0.50, 0.35, TYRE)
  ];

  const group = new THREE.Group();
  const body = mergeParts(shell, SHELL);
  body.castShadow = true;
  group.add(body, mergeParts(dark, DARK));
  return { group };
}
