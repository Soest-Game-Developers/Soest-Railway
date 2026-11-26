// The driving cab: walls, windscreen, desk, gauges and every control the driver
// can touch.
//
// The cab is ordinary geometry, but the controls on the desk are raycast
// targets: tapping one is how the game is played on a touch screen, and the
// keyboard drives exactly the same state. Positions are in cab-local metres,
// with y = 0 at the cab floor and the driver's eye at (0, EYE_Y, EYE_Z).

import * as THREE from 'three';

export const CAB_FLOOR_Y = 1.35;
export const EYE_Y = 1.35;
export const EYE_Z = 0.25;
export const EYE_PITCH = -0.072;

const DESK_TOP = 0.72;
const FRONT_Z = -2.35;
const WIN_BOTTOM = 0.8;
const WIN_TOP = 2.02;
const WIN_HALF = 1.4;
const HALF_W = 1.55;
const CEIL = 2.3;
const REAR_Z = 1.9;
const DESK_NEAR_Z = -0.43;
const DESK_FAR_Z = FRONT_Z + 0.02;

const BUTTON_Z = -1.85;

const BUTTON_LAYOUT = [
  { id: 'emergency', x: -1.38, label: 'EMERG', colour: 0xff2d1a },
  { id: 'headlights', x: -1.08, label: 'HEAD', colour: 0xffd24a },
  { id: 'wipers', x: -0.78, label: 'WIPER', colour: 0xdfe9f5 },
  { id: 'cablight', x: -0.48, label: 'CAB', colour: 0xffe6b0 },
  { id: 'doors', x: 0.48, label: 'DOORS', colour: 0x4ade80 },
  { id: 'aws', x: 0.78, label: 'AWS', colour: 0xffb020 },
  { id: 'horn', x: 1.08, label: 'HORN', colour: 0xef4444 },
  { id: 'guard', x: 1.38, label: 'GUARD', colour: 0xf2c40f }
];

/// The cab is the unit's own: its desk is painted in that unit's colours and
/// its instruments sit where that unit puts them.
const DEFAULT_DESK = {
  desk: 0x39455c,
  deskTop: 0x28313f,
  panel: 0x121823,
  trim: 0x8e97a6,
  dialX: 0
};

// Rebuilt for every cab so a restart never tries to draw with a material the
// previous scene already released.
function makeMaterials(unit) {
  const desk = (unit && unit.desk) || DEFAULT_DESK;
  return {
    wall: new THREE.MeshStandardMaterial({
      color: desk.wall === undefined ? 0x222c3d : desk.wall,
      roughness: 0.85
    }),
    wallLight: new THREE.MeshStandardMaterial({
      color: desk.wallLight === undefined ? 0x2e3a4f : desk.wallLight,
      roughness: 0.8
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: desk.ceiling === undefined ? 0x2f3a49 : desk.ceiling,
      roughness: 0.9
    }),
    desk: new THREE.MeshStandardMaterial({ color: desk.desk, roughness: 0.75 }),
    deskTop: new THREE.MeshStandardMaterial({ color: desk.deskTop, roughness: 0.9 }),
    panel: new THREE.MeshStandardMaterial({ color: desk.panel, roughness: 0.6 }),
    trim: new THREE.MeshStandardMaterial({ color: desk.trim, roughness: 0.35, metalness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.5 }),
    bezel: new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.45, metalness: 0.35 }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x0c1119, roughness: 0.2, metalness: 0.4 })
  };
}

const MATERIALS = makeMaterials();

function box(parent, width, height, depth, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function labelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#cdd8e8';
  ctx.font = 'bold 36px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// A speedometer face: a 0-125 mph British EMU dial, pale enough that it
/// reads as a gauge in a dark cab rather than a needle in mid-air.
function dialTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#dde6ef';
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7c8b9c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.stroke();

  const start = -2.4;
  const sweep = 4.8;
  for (let i = 0; i <= 50; i++) {
    const a = start + (i / 50) * sweep;
    const major = i % 10 === 0;
    const outer = 218;
    const inner = major ? 176 : 196;
    ctx.strokeStyle = major ? '#1d2836' : '#68788a';
    ctx.lineWidth = major ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * outer, cy - Math.cos(a) * outer);
    ctx.stroke();

    if (major) {
      ctx.fillStyle = '#1d2836';
      ctx.font = 'bold 42px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i * 2.5), cx + Math.sin(a) * 138, cy - Math.cos(a) * 138);
    }
  }

  ctx.fillStyle = '#54677a';
  ctx.font = 'bold 30px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('mph', cx, cy + 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildShell(group) {
  const shell = new THREE.Group();
  group.add(shell);

  const depth = REAR_Z - FRONT_Z;
  const centreZ = (REAR_Z + FRONT_Z) / 2;

  box(shell, HALF_W * 2, 0.12, depth, 0, -0.06, centreZ, MATERIALS.wallLight);
  box(shell, HALF_W * 2, 0.12, depth, 0, CEIL + 0.06, centreZ, MATERIALS.ceiling);
  box(shell, HALF_W * 2, CEIL, 0.14, 0, CEIL / 2, REAR_Z, MATERIALS.wall);

  for (const side of [-1, 1]) {
    // Solid rearward panel, then the window band forward of it.
    box(shell, 0.12, CEIL, 2.8, side * HALF_W, CEIL / 2, 0.48, MATERIALS.wall);
    box(shell, 0.12, 1.05, 1.45, side * HALF_W, 0.525, -1.62, MATERIALS.wall);
    box(shell, 0.12, CEIL - 1.95, 1.45, side * HALF_W, (1.95 + CEIL) / 2, -1.62, MATERIALS.wall);
  }

  // Front wall around the windscreen.
  box(shell, HALF_W * 2, WIN_BOTTOM, 0.14, 0, WIN_BOTTOM / 2, FRONT_Z, MATERIALS.wall);
  box(shell, HALF_W * 2, CEIL - WIN_TOP, 0.14, 0, (WIN_TOP + CEIL) / 2, FRONT_Z, MATERIALS.wall);

  const pillarWidth = HALF_W - WIN_HALF;
  for (const side of [-1, 1]) {
    box(
      shell,
      pillarWidth + 0.04,
      CEIL,
      0.18,
      side * (WIN_HALF + pillarWidth / 2),
      CEIL / 2,
      FRONT_Z,
      MATERIALS.wallLight
    );
  }

  // Rubber seal around the glass.
  const sealZ = FRONT_Z + 0.09;
  box(shell, WIN_HALF * 2 + 0.12, 0.07, 0.07, 0, WIN_BOTTOM + 0.035, sealZ, MATERIALS.dark);
  box(shell, WIN_HALF * 2 + 0.12, 0.07, 0.07, 0, WIN_TOP - 0.035, sealZ, MATERIALS.dark);
  for (const side of [-1, 1]) {
    box(shell, 0.07, WIN_TOP - WIN_BOTTOM, 0.07, side * WIN_HALF, (WIN_TOP + WIN_BOTTOM) / 2, sealZ, MATERIALS.dark);
  }

  // Ceiling light fitting.
  box(shell, 1.1, 0.05, 0.34, 0, CEIL - 0.03, -0.4, MATERIALS.dark);
  return shell;
}

function buildDesk(group, unit) {
  const desk = new THREE.Group();
  group.add(desk);

  // Every unit puts its instruments in a different place on the desk.
  const dialX = (unit && unit.desk) ? unit.desk.dialX : 0;

  const depth = DESK_NEAR_Z - DESK_FAR_Z;
  const centreZ = (DESK_NEAR_Z + DESK_FAR_Z) / 2;
  const width = (HALF_W - 0.08) * 2;

  box(desk, width, DESK_TOP - 0.06, depth, 0, (DESK_TOP - 0.06) / 2, centreZ, MATERIALS.desk);
  box(desk, width + 0.04, 0.06, depth, 0, DESK_TOP - 0.03, centreZ, MATERIALS.deskTop);

  // A lip along the driver's edge, which is where the hands rest.
  box(desk, width + 0.04, 0.1, 0.12, 0, DESK_TOP + 0.05, DESK_NEAR_Z - 0.04, MATERIALS.trim);

  // Raised instrument pod carrying the speedometer.
  box(desk, 0.78, 0.28, 0.6, dialX, 0.86, -1.95, MATERIALS.panel);

  const dialGroup = new THREE.Group();
  dialGroup.position.set(dialX, 1.06, -1.94);
  dialGroup.rotation.x = -0.3;
  desk.add(dialGroup);

  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 40),
    new THREE.MeshBasicMaterial({
      map: dialTexture(),
      side: THREE.DoubleSide
    })
  );
  face.rotation.x = -Math.PI / 2;
  dialGroup.add(face);

  // The bezel the dial sits in, so the face reads as a gauge in the pod.
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.21, 0.05, 32, 1, true),
    MATERIALS.bezel
  );
  bezel.position.y = -0.02;
  dialGroup.add(bezel);

  const needlePivot = new THREE.Group();
  needlePivot.position.y = 0.006;
  dialGroup.add(needlePivot);

  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.005, 0.15),
    new THREE.MeshBasicMaterial({ color: 0xff7b3d })
  );
  needle.position.z = -0.075;
  needlePivot.add(needle);

  // A yellow tick on the rim at the speed restriction in force, so the dial
  // itself says what the limit is, and a plate in front of it with the number.
  const limitPivot = new THREE.Group();
  limitPivot.position.y = 0.014;
  dialGroup.add(limitPivot);

  const limitMarkerMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
  const limitMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.006, 0.022),
    limitMarkerMat
  );
  limitMarker.position.z = -0.151;
  limitPivot.add(limitMarker);

  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 80;
  const plateCtx = plateCanvas.getContext('2d');
  const plateTexture = new THREE.CanvasTexture(plateCanvas);
  plateTexture.colorSpace = THREE.SRGBColorSpace;

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.11),
    new THREE.MeshBasicMaterial({
      map: plateTexture,
      transparent: true,
      depthWrite: false
    })
  );
  // The plate reads out on the face of the pod, so it is fixed to something
  // rather than lying over it.
  plate.position.set(dialX, 0.95, -1.635);
  desk.add(plate);

  // Small lamp cluster beside the dial, set into a panel of its own so the
  // lamps are on something rather than floating over the desk.
  box(desk, 0.34, 0.17, 0.05, -0.14, 0.9, -1.66, MATERIALS.bezel);

  const lampColours = [0xff4d3d, 0xffc93d, 0x4ade80, 0x4aa8ff];
  const lamps = lampColours.map((colour, index) => {
    const material = new THREE.MeshStandardMaterial({
      color: 0x11161f,
      emissive: colour,
      emissiveIntensity: index === 2 ? 1.2 : 0.15,
      roughness: 0.4
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(-0.22 + index * 0.055, 0.9, -1.63);
    desk.add(mesh);
    return material;
  });

  return { desk, needlePivot, lamps, limitPivot, limitMarker, limitMarkerMat, plateCtx, plateTexture };
}

function buildButton(group, spec) {
  const holder = new THREE.Group();
  holder.position.set(spec.x, DESK_TOP, BUTTON_Z);
  group.add(holder);

  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.128, 0.03, 20),
    MATERIALS.bezel
  );
  bezel.position.y = 0.015;
  holder.add(bezel);

  const capMaterial = new THREE.MeshStandardMaterial({
    color: spec.colour,
    roughness: 0.4,
    emissive: spec.colour,
    emissiveIntensity: 0.12
  });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.09, 0.05, 20), capMaterial);
  cap.position.y = 0.045;
  holder.add(cap);

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.075),
    new THREE.MeshBasicMaterial({
      map: labelTexture(spec.label),
      transparent: true,
      depthWrite: false
    })
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(spec.x, DESK_TOP + 0.004, BUTTON_Z + 0.23);
  group.add(label);

  holder.userData.control = { type: 'button', id: spec.id };
  return { holder, capMaterial, cap };
}

function buildLever(group, spec) {
  const base = box(
    group,
    0.28,
    0.1,
    0.38,
    spec.x,
    DESK_TOP + 0.05,
    spec.z,
    MATERIALS.panel
  );
  base.name = 'lever-base';

  const pivot = new THREE.Group();
  pivot.position.set(spec.x, DESK_TOP + 0.1, spec.z);
  group.add(pivot);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), MATERIALS.trim);
  arm.position.y = 0.17;
  pivot.add(arm);

  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 16, 12),
    new THREE.MeshStandardMaterial({
      color: spec.colour,
      roughness: 0.35,
      emissive: spec.colour,
      emissiveIntensity: 0.08
    })
  );
  knob.position.y = 0.36;
  pivot.add(knob);

  // The slot the lever swings through, so its travel is legible.
  const slot = box(group, 0.06, 0.01, 0.42, spec.x, DESK_TOP + 0.11, spec.z, MATERIALS.dark);
  slot.renderOrder = 1;

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.075),
    new THREE.MeshBasicMaterial({
      map: labelTexture(spec.label),
      transparent: true,
      depthWrite: false
    })
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(spec.x, DESK_TOP + 0.004, spec.z + 0.32);
  group.add(label);

  pivot.userData.control = { type: spec.type || 'lever', id: spec.id };
  return pivot;
}

export function buildCab(root, unit) {
  Object.assign(MATERIALS, makeMaterials(unit));

  const group = new THREE.Group();
  group.position.set(0, CAB_FLOOR_Y, 0);
  root.add(group);

  buildShell(group);
  const deskParts = buildDesk(group, unit);

  const interactives = [];
  const buttons = {};

  for (const spec of BUTTON_LAYOUT) {
    const button = buildButton(group, spec);
    buttons[spec.id] = button;
    interactives.push(button.holder);
  }

  const controllerLever = buildLever(group, {
    id: 'controller',
    x: -0.2,
    z: -1.3,
    colour: 0x2b3444,
    label: 'POWER / BRAKE'
  });
  interactives.push(controllerLever);

  const reverserLever = buildLever(group, {
    id: 'reverser',
    x: 0.2,
    z: -1.3,
    colour: 0xb98b2f,
    label: 'REVERSER',
    type: 'button'
  });
  interactives.push(reverserLever);

  // Windscreen wipers, drawn in front of the glass. They park out of sight
  // below the glass while they are switched off, so they are only in the
  // picture while they are actually working.
  const wipers = [];
  for (const side of [-1, 1]) {
    const wiper = new THREE.Group();
    wiper.position.set(side * 0.42, WIN_BOTTOM + 0.06 - 1.0, FRONT_Z - 0.07);
    wiper.rotation.x = 0.2;
    wiper.rotation.z = side * 1.15;
    group.add(wiper);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.78, 0.025), MATERIALS.dark);
    blade.position.y = 0.39;
    wiper.add(blade);
    wipers.push({ group: wiper, side });
  }

  // Rain on the glass, drawn just beyond the wiper blades so they sweep in
  // front of it. Every drop is simulated: beads stand on the glass, heavy
  // ones run down leaving a wet tail, and a blade clears only what it passes
  // over.
  const rainCanvas = document.createElement('canvas');
  rainCanvas.width = 320;
  rainCanvas.height = 160;
  const rainCtx = rainCanvas.getContext('2d');
  const GLASS_W = rainCanvas.width;
  const GLASS_H = rainCanvas.height;

  const rainTexture = new THREE.CanvasTexture(rainCanvas);
  rainTexture.colorSpace = THREE.SRGBColorSpace;

  const rainMaterial = new THREE.MeshBasicMaterial({
    map: rainTexture,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });

  const beads = [];
  const runners = [];
  const spread = (min, max) => min + Math.random() * (max - min);

  const addBead = (x, y) => {
    if (beads.length >= 190) return;
    beads.push({
      x: x === undefined ? spread(0, GLASS_W) : x,
      y: y === undefined ? spread(0, GLASS_H) : y,
      r: spread(0.9, 2.9),
      alpha: spread(0.16, 0.5)
    });
  };

  const addRunner = () => {
    if (runners.length >= 30) return;
    runners.push({
      x: spread(0, GLASS_W),
      y: spread(-20, GLASS_H * 0.7),
      speed: spread(6, 26),
      tail: spread(5, 22),
      width: spread(0.9, 2.0),
      alpha: spread(0.3, 0.62)
    });
  };

  for (let i = 0; i < 120; i++) addBead();
  for (let i = 0; i < 18; i++) addRunner();

  /// How far a drop lies from a blade, in canvas pixels.
  const distanceToBlade = (x, y, blade) => {
    const dx = blade.x1 - blade.x0;
    const dy = blade.y1 - blade.y0;
    const length = dx * dx + dy * dy;
    let t = length > 0 ? ((x - blade.x0) * dx + (y - blade.y0) * dy) / length : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(x - (blade.x0 + dx * t), y - (blade.y0 + dy * t));
  };

  /// Paints the drops: runners with their wet tails, and the beads standing
  /// on the glass between them.
  const drawGlass = () => {
    rainCtx.clearRect(0, 0, GLASS_W, GLASS_H);
    rainCtx.lineCap = 'round';

    for (const runner of runners) {
      rainCtx.strokeStyle = `rgba(196, 224, 246, ${runner.alpha * 0.7})`;
      rainCtx.lineWidth = runner.width;
      rainCtx.beginPath();
      rainCtx.moveTo(runner.x, runner.y);
      rainCtx.lineTo(runner.x, runner.y - runner.tail);
      rainCtx.stroke();

      rainCtx.fillStyle = `rgba(228, 245, 255, ${Math.min(0.92, runner.alpha + 0.22)})`;
      rainCtx.beginPath();
      rainCtx.arc(runner.x, runner.y, runner.width * 0.95, 0, Math.PI * 2);
      rainCtx.fill();
    }

    for (const bead of beads) {
      rainCtx.fillStyle = `rgba(210, 234, 252, ${bead.alpha})`;
      rainCtx.beginPath();
      rainCtx.arc(bead.x, bead.y, bead.r, 0, Math.PI * 2);
      rainCtx.fill();
    }

    rainTexture.needsUpdate = true;
  };

  let beadClock = 0;

  /// One frame of water on the glass: it beads up in the rain, runs when it
  /// gets heavy, and is wiped away only where a blade actually passes.
  const simulateGlass = (dt, raining, wiping) => {
    const blades = wipers.map((wiper) => {
      const swing = wiper.group.rotation.z;
      const pivotX = GLASS_W * (wiper.side < 0 ? 0.353 : 0.647);
      const pivotY = GLASS_H * 0.95;
      return {
        x0: pivotX,
        y0: pivotY,
        x1: pivotX - Math.sin(swing) * GLASS_W * 0.34,
        y1: pivotY - Math.cos(swing) * GLASS_H * 0.7
      };
    });

    for (const runner of runners) {
      runner.speed = Math.min(runner.speed + dt * 18, 95);
      runner.y += runner.speed * dt;
      runner.x += Math.sin(runner.y * 0.05) * dt * 1.6;

      if (!wiping && Math.random() < dt * 0.8) {
        addBead(runner.x + spread(-2, 2), runner.y);
      }

      if (runner.y - runner.tail > GLASS_H + 6) {
        runner.y = spread(-24, -4);
        runner.x = spread(0, GLASS_W);
        runner.speed = spread(5, 22);
        runner.tail = spread(4, 20);
        runner.alpha = spread(0.28, 0.6);
      }
    }

    if (raining) {
      beadClock += dt * 26;
      while (beadClock >= 1) {
        beadClock -= 1;
        addBead();
      }
      if (runners.length < 30 && Math.random() < dt * 2.2) addRunner();
    }

    if (wiping) {
      const reach = 9;
      for (let i = beads.length - 1; i >= 0; i--) {
        const bead = beads[i];
        if (blades.some((blade) => distanceToBlade(bead.x, bead.y, blade) < reach)) {
          beads.splice(i, 1);
        }
      }
      for (let i = runners.length - 1; i >= 0; i--) {
        const runner = runners[i];
        if (blades.some((blade) => distanceToBlade(runner.x, runner.y, blade) < reach + 3)) {
          runners.splice(i, 1);
        }
      }
    }

    drawGlass();
  };

  const rainGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(WIN_HALF * 2 + 0.06, WIN_TOP - WIN_BOTTOM + 0.04),
    rainMaterial
  );
  rainGlass.position.set(0, (WIN_TOP + WIN_BOTTOM) / 2, FRONT_Z - 0.1);
  group.add(rainGlass);

  // The cab light is a real light so the interior responds when it is switched.
  const cabLight = new THREE.PointLight(0xffd7a0, 0, 6, 1.6);
  cabLight.position.set(0, CEIL - 0.25, -0.6);
  group.add(cabLight);

  let wiperPhase = 0;
  let wetness = 0;
  let plateKey = null;

  /// Repaints the limit plate only when the limit or the overspeed changes.
  const drawLimitPlate = (limit, over) => {
    const key = `${limit}:${over ? 1 : 0}`;
    if (key === plateKey) return;
    plateKey = key;

    const ctx = deskParts.plateCtx;
    ctx.clearRect(0, 0, 256, 80);
    ctx.fillStyle = limit <= 0 ? '#4b5f78' : over ? '#ff6a52' : '#ffd24a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px -apple-system, system-ui, sans-serif';
    ctx.fillText(limit > 0 ? `LIMIT ${limit}` : 'LIMIT —', 128, 42);
    deskParts.plateTexture.needsUpdate = true;
  };

  return {
    group,
    interactives,
    buttons,

    /// Reflects the game's state onto the physical controls.
    sync(dt, state) {
      // Master controller: forward is power, back is brake.
      controllerLever.rotation.x = -0.55 * state.controller;

      // Reverser: three positions, tipped left or right.
      const reverserAngle = state.reverser === 1 ? -0.42 : state.reverser === -1 ? 0.42 : 0;
      reverserLever.rotation.z += (reverserAngle - reverserLever.rotation.z) * Math.min(1, dt * 12);

      buttons.headlights.capMaterial.emissiveIntensity = state.headlights ? 1.15 : 0.1;
      buttons.wipers.capMaterial.emissiveIntensity = state.wipers ? 1.15 : 0.1;
      buttons.cablight.capMaterial.emissiveIntensity = state.cabLight ? 1.15 : 0.1;
      buttons.doors.capMaterial.emissiveIntensity = state.doorsOpen ? 1.15 : 0.1;
      buttons.emergency.capMaterial.emissiveIntensity = state.emergency ? 1.35 : 0.12;

      let awsGlow = 0.1;
      if (state.awsPending) {
        awsGlow = 0.55 + Math.sin(state.time * 9) * 0.55;
      }
      buttons.aws.capMaterial.emissiveIntensity = awsGlow;

      buttons.horn.capMaterial.emissiveIntensity = state.horn ? 1.3 : 0.12;
      // The guard's whistle shows on its own button once it has been given.
      buttons.guard.capMaterial.emissiveIntensity = state.whistle ? 1.3 : 0.12;

      cabLight.intensity = state.cabLight ? 9 : 0;

      // Wipers sweep together while they are switched on, and drop out of
      // sight below the glass the moment they are switched off.
      if (state.wipers) wiperPhase += dt * 3.4;
      for (const wiper of wipers) {
        const parkedY = WIN_BOTTOM + 0.06 - 1.0;
        const runningY = WIN_BOTTOM + 0.06;
        const targetY = state.wipers ? runningY : parkedY;
        wiper.group.position.y +=
          (targetY - wiper.group.position.y) * Math.min(1, dt * 7);

        const swing = Math.sin(wiperPhase) * 0.85 * wiper.side + 0.15 * wiper.side;
        const target = state.wipers ? swing : wiper.side * 1.15;
        wiper.group.rotation.z +=
          (target - wiper.group.rotation.z) * Math.min(1, dt * 9);
      }

      // Rain keeps running down the glass until the wipers are switched on and
      // clear it, and it beads up again from the moment they are switched off.
      const raining = (state.rain || 0) > 0;
      if (raining && !state.wipers) {
        wetness = Math.min(1, wetness + dt * 0.4);
      } else {
        wetness = Math.max(0, wetness - dt * (state.wipers ? 0.7 : 1.6));
      }
      rainMaterial.opacity = wetness * 0.9;
      if (wetness > 0.004) simulateGlass(dt, raining, state.wipers);

      // Speedometer needle.
      const ratio = Math.max(0, Math.min(1, state.speed / 55.5));
      const angle = -2.4 + ratio * 4.8;
      deskParts.needlePivot.rotation.y = -angle;

      // The restriction in force: its tick on the rim, turning red once the
      // train is over it, and its number on the plate below the dial.
      const limit = state.limit || 0;
      deskParts.limitPivot.visible = limit > 0;
      if (limit > 0) {
        const limitRatio = Math.max(0, Math.min(1, limit / 125));
        deskParts.limitPivot.rotation.y = -(-2.4 + limitRatio * 4.8);
        deskParts.limitMarkerMat.color.set(state.overLimit ? 0xff4d3d : 0xffd24a);
        deskParts.limitMarker.scale.x = state.overLimit ? 1.6 : 1;
      }
      drawLimitPlate(limit, state.overLimit);

      // Brake lamps: amber for a light brake, red once it is hard on.
      const brake = Math.max(0, -state.controller);
      deskParts.lamps[0].emissiveIntensity = brake > 0.75 ? 1.3 : 0.06;
      deskParts.lamps[1].emissiveIntensity = brake > 0.06 && brake <= 0.75 ? 1.3 : 0.06;
      deskParts.lamps[2].emissiveIntensity = state.reverser === 1 ? 1.1 : 0.06;
    }
  };
}
