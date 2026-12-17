// The bus, the road it works and the stops along it.
//
// The buses are the Dutch city buses of the photographs: a low floor, a
// double-leaf middle door, and the number and destination lit in the display
// above the windscreen. The stops are the ones beside the road — a pole with
// its sign, a shelter on the busy ones, the timetable board, the bench and the
// bin, with the people waiting under them.
//
// Every figure in the crowd is drawn through one InstancedMesh per part, as the
// platform crowd is, so a stop full of people costs a handful of draw calls.

import * as THREE from 'three';
import { ROUTE_LENGTH, routePoint } from './route.js';
import { busPoint, ROAD_HALF, ROAD_LATERAL, GROUND, LANE } from './busroute.js';
import { blockSpecs, faceSpec, faceTexture } from './person.js';

const COATS = [0x22304a, 0x3b4450, 0x4a4034, 0x53303a, 0x2c3a3a, 0x1d2230];
const TROUSERS = [0x1e242e, 0x33383f, 0x2b3340, 0x1a1d24];
const SKIN = [0xe8c3a0, 0xc99b74, 0x8d5f42, 0xf0d3b6];
const HAIR = [0x2a1d16, 0x5b3a22, 0xa8792f, 0x6b6b6b];
const BAGS = [0x8a5a2c, 0x33404d, 0x6b3f4a, 0x2f5f6a];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/// The two liveries of the photographs: the blue city bus and the teal
/// regional one, both with the white panels and the lit display.
export const BUS_LIVERIES = [
  {
    id: 'gvb',
    name: 'GVB city bus',
    body: 0xf2f4f5,
    band: 0x1d3f8c,
    trim: 0x2a2f36
  },
  {
    id: 'arriva',
    name: 'Arriva regional bus',
    body: 0xf2f4f5,
    band: 0x2fa5a0,
    trim: 0x2a2f36
  }
];

/// A canvas drawn as a texture: the stop's sign, its timetable and the
/// destination display over the windscreen are all painted into one.
function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  paint(context, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/// The lines a piece of writing is broken into, so it fits the board.
function wrapText(context, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/// The bus's own dimensions: the two axles it stands on, the wheelbase the
/// front wheels turn it about, and the wheel itself. A twelve-metre bus keeps
/// its front axle 2.6 m behind the nose and its rear axle 3.5 m ahead of the
/// tail, so the back end cuts in and swings out when it turns; the body's
/// centre hangs AXLE_TO_CENTRE ahead of the rear axle.
export const WHEELBASE = 5.5;
export const AXLE_TO_CENTRE = 2.3;
export const WHEEL_RADIUS = 0.5;

/// The bus: its body, its saloon, its working doors and its display.
///
/// The body rides on a group of its own so it can lean on its springs in a
/// turn, and the four wheels hang off the frame under it — the front pair in
/// pivots, so they can be steered, and every wheel on a group of its own so it
/// rolls with the road.
export function buildBus(livery) {
  const group = new THREE.Group();
  const shell = new THREE.Group();
  group.add(shell);

  const body = new THREE.MeshStandardMaterial({
    color: livery.body,
    roughness: 0.4,
    metalness: 0.12
  });
  const band = new THREE.MeshStandardMaterial({ color: livery.band, roughness: 0.45 });
  const trim = new THREE.MeshStandardMaterial({ color: livery.trim, roughness: 0.6 });
  // Clear glass: the windscreen and the saloon windows are looked through
  // rather than looked at, so the road is as bright from the seat as it is
  // from outside — only a hint of tint and the sheen on the surface.
  const glass = new THREE.MeshStandardMaterial({
    color: 0xd6ebf7,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.12,
    depthWrite: false
  });
  // The window in the back of the saloon, which is the light the bus stands
  // in after dark: clear glass in the day, and lit from inside once the
  // lamps are switched on, so the bus is seen with its saloon lit rather than
  // as a dark box. The windows down the sides stay clear glass: the driver
  // looks out through them, and a lit pane in front of the seat would be a
  // wall rather than a window.
  const saloonGlass = new THREE.MeshStandardMaterial({
    color: 0xd6ebf7,
    emissive: 0xffe3ab,
    emissiveIntensity: 0,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.26,
    depthWrite: false
  });
  // The lamps at the front of the bus, which are lit after dark and dark in
  // the day, and the light down the middle of the saloon roof, which is on
  // after dark so the saloon is lit from the outside as well as within.
  const headlamp = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    emissive: 0xfff1c6,
    emissiveIntensity: 0,
    roughness: 0.4
  });
  const saloon = new THREE.MeshStandardMaterial({
    color: 0x9a9488,
    emissive: 0xffe3ab,
    emissiveIntensity: 0,
    roughness: 0.6
  });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.95 });
  const hub = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 });

  const box = (width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    shell.add(mesh);
    return mesh;
  };

  // The saloon: the low floor, the white panels over it and the operator's
  // band along the waist.
  box(2.5, 2.2, 11.6, 0, 1.75, 0, body);
  box(2.52, 0.8, 11.6, 0, 1.05, 0, band);
  box(2.34, 0.18, 11.2, 0, 2.93, 0, body);
  box(2.3, 0.42, 11.2, 0, 0.44, 0, trim);

  // The glass: the windscreen, the saloon windows down both sides, and the
  // interior lights that make the inside read once it is dark.
  box(2.22, 1.12, 0.08, 0, 2.12, -5.79, glass);
  box(0.08, 0.92, 9.4, -1.23, 2.16, -0.2, glass);
  box(0.08, 0.92, 9.4, 1.23, 2.16, -0.2, glass);
  // The window in the back of the saloon, which is the light the bus shows
  // the road behind it after dark: the chase view reads the saloon lit.
  box(1.7, 0.9, 0.08, 0, 2.16, 5.82, saloonGlass);
  box(1.7, 0.06, 8.6, 0, 2.82, -0.2, saloon);

  // The doors: two leaves on the middle door, on the kerb side, which slide
  // apart when they are released.
  const leaves = [
    box(0.07, 1.9, 0.62, 1.27, 1.5, 0.35, glass),
    box(0.07, 1.9, 0.62, 1.27, 1.5, 1.05, glass)
  ];

  // The wheels on their two axles, and the hubs that read them from outside.
  // The front pair sit in pivots so they can be turned to the steering angle,
  // and every wheel spins on a group of its own so it rolls along the road.
  const wheelGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.32, 16);
  const hubGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12);
  const frontAxle = AXLE_TO_CENTRE - WHEELBASE;
  const steered = [];
  const rolling = [];

  for (const z of [frontAxle, AXLE_TO_CENTRE]) {
    for (const x of [-1.14, 1.14]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, WHEEL_RADIUS, z);
      group.add(pivot);

      const spin = new THREE.Group();
      pivot.add(spin);

      const wheel = new THREE.Mesh(wheelGeometry, tyre);
      wheel.rotation.z = Math.PI / 2;
      spin.add(wheel);

      const disc = new THREE.Mesh(hubGeometry, hub);
      disc.rotation.z = Math.PI / 2;
      spin.add(disc);

      rolling.push(spin);
      if (z === frontAxle) steered.push(pivot);
    }
  }

  // The headlamps, and the mirrors on their arms.
  box(0.34, 0.22, 0.06, -0.88, 0.98, -5.82, headlamp);
  box(0.34, 0.22, 0.06, 0.88, 0.98, -5.82, headlamp);
  box(0.06, 0.06, 0.42, -1.32, 2.62, -5.5, trim);
  box(0.06, 0.06, 0.42, 1.32, 2.62, -5.5, trim);
  box(0.1, 0.34, 0.16, -1.36, 2.55, -5.72, glass);
  box(0.1, 0.34, 0.16, 1.36, 2.55, -5.72, glass);

  // The destination display, which is painted with the working.
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 512;
  displayCanvas.height = 96;
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.38),
    new THREE.MeshBasicMaterial({ map: displayTexture })
  );
  display.position.set(0, 2.62, -5.86);
  display.rotation.y = Math.PI;
  shell.add(display);

  return {
    group,
    /// The body the driver's cab is built into: it leans on its springs while
    /// the wheels stay flat on the road.
    body: shell,
    /// The front wheels are turned to the angle the steering has given them,
    /// and no further.
    setSteer(angle) {
      for (const pivot of steered) pivot.rotation.y = -angle;
    },
    /// Every wheel rolls at the same rate, so the bus is seen to travel.
    setWheelSpin(angle) {
      for (const spin of rolling) spin.rotation.x = angle;
    },
    /// The headlamps after dark: the two lamps at the front are lit with the
    /// road ahead of the bus, and dark in the day.
    setHeadlights(on) {
      headlamp.emissiveIntensity = on ? 2 : 0;
    },
    /// The saloon after dark: the light along the roof is on and the window
    /// in the back is lit from inside, so a bus in service reads as a lit
    /// saloon at night rather than as a dark box; in the day the glass is
    /// clear and the light is out.
    setSaloon(on) {
      saloon.emissiveIntensity = on ? 1.6 : 0;
      saloonGlass.emissiveIntensity = on ? 1.1 : 0;
      saloonGlass.opacity = on ? 0.94 : 0.26;
    },
    /// The doors are worked by one figure: nothing, shut, or fully open.
    setOpen(value) {
      const open = Math.max(0, Math.min(1, value));
      leaves[0].position.z = 0.35 - open * 0.62;
      leaves[1].position.z = 1.05 + open * 0.62;
    },
    displayCanvas,
    displayTexture
  };
}

/// Paints the working on the display over the windscreen.
export function setDestination(bus, text) {
  const canvas = bus.displayCanvas;
  const context = canvas.getContext('2d');
  context.fillStyle = '#0b0f14';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffd45c';
  context.font = 'bold 50px system-ui, -apple-system, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  bus.displayTexture.needsUpdate = true;
}

/// The inside of the bus, seen from the driving seat: the dashboard with its
/// dials and the three buttons on it, the wheel, the ticket machine, the grab
/// rail and the seats behind — so the driver looks round a bus rather than a box.
///
/// It is built in the bus's own frame, so it is added to the bus and turns
/// with it: the seat sits behind the wheel at local z = -3.3 and the eye looks
/// out through the windscreen at z = -5.8.
export function buildBusInterior(livery) {
  const group = new THREE.Group();

  // The cab is in the shadow of its own roof, so every panel carries a little
  // light of its own rather than reading black from the driving seat.
  const cab = (colour, roughness, metalness = 0.1) =>
    new THREE.MeshStandardMaterial({
      color: colour,
      emissive: colour,
      emissiveIntensity: 0.22,
      roughness,
      metalness
    });
  const trim = cab(0x55606d, 0.85);
  const panel = cab(0x3a434f, 0.9);
  const floor = cab(0x4a525c, 0.95);
  const face = cab(0x2a323c, 0.4, 0.3);
  const seat = new THREE.MeshStandardMaterial({
    color: livery && livery.band ? livery.band : 0x2f4a6a,
    roughness: 0.95
  });
  // The tachograph screen, which is lit all day, and the light down the
  // saloon behind the driver, which is the saloon lit after dark.
  const screenLit = new THREE.MeshStandardMaterial({
    color: 0xfff4d4,
    emissive: 0xffeec4,
    emissiveIntensity: 0.55,
    roughness: 0.5
  });
  const saloonLit = new THREE.MeshStandardMaterial({
    color: 0xfff4d4,
    emissive: 0xffeec4,
    emissiveIntensity: 0,
    roughness: 0.5
  });
  const dial = new THREE.MeshBasicMaterial({ color: 0x0c1117 });

  const box = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The floor of the cab, and the trim up the side of it beside the driver.
  box(2.3, 0.12, 5.2, 0, 0.74, -2.6, floor);
  box(0.1, 1.3, 4.6, -1.18, 1.4, -3.1, trim);
  // The A-pillar at the near top corner of the glass.
  box(0.09, 1.3, 0.1, -1.12, 2.2, -5.7, trim);

  // The dashboard across the front, kept low so the road is seen over it, with
  // the binnacle over the wheel and its two dials facing the driver.
  box(2.28, 0.62, 0.95, 0, 1.31, -5.15, panel);
  box(2.3, 0.06, 0.98, 0, 1.63, -5.15, face);
  box(0.78, 0.28, 0.3, -0.55, 1.5, -4.92, panel);
  for (const x of [-0.72, -0.38]) {
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16), dial);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(x, 1.51, -4.75);
    group.add(gauge);
  }
  // The tachograph screen in the middle of the dash, lit.
  box(0.34, 0.2, 0.03, 0.18, 1.47, -4.76, screenLit);

  // The three buttons on the dash: the doors, the hazard lights and the horn.
  const button = (x, colour) => {
    const material = new THREE.MeshStandardMaterial({
      color: colour,
      emissive: colour,
      emissiveIntensity: 0.15,
      roughness: 0.6
    });
    box(0.11, 0.05, 0.11, x, 1.66, -4.86, material);
    return material;
  };
  const doorsButton = button(0.34, 0x4fd0a0);
  const hazardButton = button(0.52, 0xffb347);
  const hornButton = button(0.7, 0xff5a4a);

  // The wheel on its column, tilted back towards the driver, in a group of its
  // own so it can be turned and seen to come back to the middle.
  const column = new THREE.Group();
  column.position.set(-0.55, 1.42, -4.5);
  column.rotation.x = 1.15;
  group.add(column);

  const rim = new THREE.Group();
  column.add(rim);
  rim.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 24), face));
  for (const turn of [0, Math.PI / 2]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.03), face);
    spoke.rotation.z = turn;
    rim.add(spoke);
  }
  box(0.14, 0.14, 0.52, -0.55, 1.28, -4.86, panel);

  // The indicator and wiper stalks either side of the wheel.
  for (const x of [-0.95, -0.15]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), face);
    stalk.rotation.z = Math.PI / 2;
    stalk.position.set(x, 1.45, -4.66);
    group.add(stalk);
  }

  // The ticket machine at the driver's left hand, as a Dutch city bus has
  // one: its body beside the seat, the head over it with the lit screen that
  // names the fare stage, and the slot a ticket is printed out of.
  const machineX = -1.1;
  box(0.44, 0.72, 0.36, machineX, 1.26, -4.28, panel);
  box(0.48, 0.3, 0.32, machineX, 1.72, -4.24, face);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 256;
  screenCanvas.height = 144;
  const screenContext = screenCanvas.getContext('2d');
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.2),
    new THREE.MeshBasicMaterial({ map: screenTexture })
  );
  screen.position.set(machineX, 1.74, -4.06);
  group.add(screen);

  let stageName = 'FASE 1';
  let sectionName = 'Utrecht Centraal';
  let faresTaken = 0;
  let ticketTimer = 0;

  // The screen is painted rather than written: the fare stage is on it in the
  // operator's yellow, the section the bus is running between under it, and
  // the fares taken in the corner.
  const paintScreen = () => {
    const width = screenCanvas.width;
    screenContext.fillStyle = '#0c1f2c';
    screenContext.fillRect(0, 0, width, screenCanvas.height);
    screenContext.fillStyle = '#1f8a6a';
    screenContext.fillRect(0, 0, width, 30);
    screenContext.fillStyle = '#bff3e0';
    screenContext.font = 'bold 18px -apple-system, system-ui, sans-serif';
    screenContext.textAlign = 'left';
    screenContext.fillText('KAARTJES', 10, 22);
    screenContext.fillStyle = '#ffd45c';
    screenContext.font = 'bold 42px -apple-system, system-ui, sans-serif';
    screenContext.fillText(stageName, 12, 78);
    screenContext.fillStyle = '#dbe8f5';
    screenContext.font = '600 19px -apple-system, system-ui, sans-serif';
    screenContext.fillText(sectionName, 12, 110);
    screenContext.textAlign = 'right';
    screenContext.fillStyle = '#8ef0c0';
    screenContext.font = 'bold 22px -apple-system, system-ui, sans-serif';
    screenContext.fillText(String(faresTaken), width - 12, 110);
    screenTexture.needsUpdate = true;
  };
  paintScreen();

  // The ticket a fare prints: it comes out of the slot and slides back in.
  const paper = new THREE.MeshStandardMaterial({ color: 0xf6f4ec, roughness: 0.9 });
  const ticket = box(0.18, 0.02, 0.12, machineX, 1.03, -4.13, paper);
  ticket.visible = false;

  // The driver's seat, behind the wheel.
  box(0.62, 0.12, 0.6, -0.55, 1.02, -3.2, seat);
  box(0.62, 0.72, 0.14, -0.55, 1.42, -2.92, seat);

  // The grab rail beside the door, and the light down the saloon behind the
  // driver: the saloon is lit after dark, and the light is behind the seat so
  // the road ahead is read through the glass rather than the lamps in the roof.
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8),
    face
  );
  rail.position.set(1.12, 2.05, -2.4);
  group.add(rail);
  box(1.1, 0.05, 3.6, 0, 2.72, 2.6, saloonLit);

  // Two rows of seats behind the driver, so looking round finds a saloon.
  for (const z of [-0.4, 1.7]) {
    for (const x of [-0.62, 0.62]) {
      box(0.88, 0.12, 0.86, x, 1.16, z, seat);
      box(0.88, 0.6, 0.12, x, 1.44, z + 0.4, seat);
    }
  }

  return {
    group,
    /// The fare stage the bus is in, and the section it runs between: the
    /// machine's own screen says which fare is being sold.
    setStage(stage, section) {
      stageName = `FASE ${stage}`;
      sectionName = section || '';
      paintScreen();
    },
    /// One fare: a ticket is printed out of the slot and the count climbs.
    print() {
      faresTaken += 1;
      ticketTimer = 1;
      ticket.visible = true;
      paintScreen();
    },
    /// The ticket slides back into the machine once the driver has handed it
    /// over, and the slot is empty again.
    tick(dt) {
      if (ticketTimer <= 0) return;
      ticketTimer = Math.max(0, ticketTimer - dt);
      const slide = Math.min(1, (1 - ticketTimer) * 2.4);
      ticket.position.z = -4.13 + slide * 0.16;
      ticket.visible = ticketTimer > 0;
    },
    /// The wheel goes round under the driver's hands, and comes back to the
    /// middle with them.
    setSteer(value) {
      rim.rotation.z = -value * 2.4;
    },
    /// The doors button lights up while the doors are released.
    setDoors(on) {
      doorsButton.emissiveIntensity = on ? 1.4 : 0.15;
      hazardButton.emissiveIntensity = on ? 0.9 : 0.15;
    },
    /// The horn button lights up while the horn is held.
    setHorn(on) {
      hornButton.emissiveIntensity = on ? 1.4 : 0.15;
    },
    /// The saloon is lit after dark: the light over the seats behind the
    /// driver is on, so looking round finds a lit bus rather than a dark one.
    setSaloon(on) {
      saloonLit.emissiveIntensity = on ? 0.55 : 0;
    }
  };
}

/// The depot the road trails into past the last stop: a forecourt, the bay
/// the bus is left standing in with its stop mark, the wash it is drawn
/// through, the fuel point beside it and the hut the driver signs off in.
export function buildBusDepot(depot) {
  const group = new THREE.Group();

  const tarmac = new THREE.MeshStandardMaterial({ color: 0x4b4f52, roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8f979e, roughness: 0.6, metalness: 0.4 });
  const brush = new THREE.MeshStandardMaterial({ color: 0x2f6a8a, roughness: 0.9 });
  const cabinet = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.7 });
  const brick = new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.95 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.9 });

  const place = (width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The forecourt, laid on the polder's own ground beside the road: the group
  // stands at the head of the bay, and everything in it is measured up from
  // there, so the wash, the pump and the mark are where the depot says.
  const head = routePoint(depot.from, ROAD_LATERAL);
  group.position.set(head.x, GROUND, head.z);
  group.rotation.y = -head.theta;

  const length = depot.to - depot.from;
  place(ROAD_HALF * 2 + 18, 0.12, length + 26, 0, 0.02, length / 2, tarmac);

  // The bay: its two lines down its sides, the stop mark across it, and the
  // name of the bay painted at its head.
  for (const side of [-1, 1]) {
    place(0.16, 0.04, length - 6, side * (LANE + 1.4), 0.1, length / 2, paint);
  }
  const markAt = depot.mark - depot.from;
  place(LANE * 2 + 2.8, 0.05, 0.42, 0, 0.11, markAt, paint);
  place(2.6, 0.05, 0.42, 0, 0.11, markAt - 3.2, paint);

  // The wash: a gantry over the road with its brushes hanging under it.
  const washAt = ((depot.wash.from + depot.wash.to) / 2) - depot.from;
  for (const side of [-1, 1]) {
    place(0.34, 4.4, 0.34, side * (ROAD_HALF + 1.1), 2.2, washAt, steel);
  }
  place(ROAD_HALF * 2 + 2.8, 0.36, 0.4, 0, 4.5, washAt, steel);
  for (const side of [-1, 1]) {
    for (const z of [washAt - 1.4, washAt + 1.4]) {
      place(0.7, 3.4, 0.7, side * 1.9, 2.1, z, brush);
    }
  }

  // The fuel point beside the bay, with its hose and its small canopy.
  const pumpAt = depot.pump - depot.from;
  place(0.9, 1.5, 0.7, -LANE - 3.4, 0.8, pumpAt, cabinet);
  place(0.2, 0.2, 1.6, -LANE - 2.7, 1.4, pumpAt, steel);
  place(3.6, 0.18, 3.0, -LANE - 3.6, 3.1, pumpAt, roof);
  for (const side of [-1, 1]) {
    place(0.2, 2.1, 0.2, -LANE - 3.6 + side * 1.5, 1.6, pumpAt, steel);
  }

  // The hut the driver signs off in, at the head of the bay.
  const hutAt = depot.hut - depot.from;
  place(4.6, 2.8, 3.6, -LANE - 4.2, 1.4, hutAt, brick);
  place(5.0, 0.3, 4.0, -LANE - 4.2, 2.9, hutAt, roof);
  place(0.9, 1.9, 0.12, -LANE - 2.2, 0.95, hutAt, paint);

  return group;
}

/// The road the bus runs on: the carriageway, the dashed line down it, the
/// edge lines and the kerb the stop is on.
export function buildBusRoad() {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xe6e3d8, roughness: 0.9 });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xa9a59a, roughness: 0.95 });

  const step = 6;
  const count = Math.ceil(ROUTE_LENGTH / step) + 1;
  const surface = new THREE.InstancedMesh(
    new THREE.BoxGeometry(ROAD_HALF * 2, 0.12, step + 0.3),
    asphalt,
    count
  );
  const centre = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.02, 2.6),
    paint,
    count
  );
  const edges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.12, 0.02, step + 0.3),
    paint,
    count * 2
  );
  const kerbs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.36, 0.24, step + 0.3),
    kerb,
    count * 2
  );

  let centreIndex = 0;
  let edgeIndex = 0;
  let kerbIndex = 0;

  for (let i = 0; i < count; i++) {
    const distance = i * step + step / 2;
    const point = busPoint(distance);

    dummy.position.set(point.x, GROUND - 0.04, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    surface.setMatrixAt(i, dummy.matrix);

    dummy.position.set(point.x, GROUND + 0.025, point.z);
    dummy.rotation.set(0, -point.theta, 0);
    dummy.updateMatrix();
    centre.setMatrixAt(centreIndex++, dummy.matrix);

    for (const side of [-1, 1]) {
      const edge = busPoint(distance, side * (ROAD_HALF - 0.4));
      dummy.position.set(edge.x, GROUND + 0.025, edge.z);
      dummy.rotation.set(0, -edge.theta, 0);
      dummy.updateMatrix();
      edges.setMatrixAt(edgeIndex++, dummy.matrix);

      const stone = busPoint(distance, side * (ROAD_HALF + 0.12));
      dummy.position.set(stone.x, GROUND + 0.09, stone.z);
      dummy.rotation.set(0, -stone.theta, 0);
      dummy.updateMatrix();
      kerbs.setMatrixAt(kerbIndex++, dummy.matrix);
    }
  }

  for (const mesh of [surface, centre, edges, kerbs]) {
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  return group;
}

/// A stop's sign: the operator's blue, the route number and the stop's name.
function signTexture(stop) {
  return canvasTexture(128, 168, (context, width, height) => {
    context.fillStyle = '#f4f6f7';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#1d3f8c';
    context.fillRect(0, 0, width, 54);
    context.fillStyle = '#ffd45c';
    context.font = 'bold 26px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('BUS', width / 2, 37);
    context.fillStyle = '#1d3f8c';
    context.font = 'bold 22px system-ui, sans-serif';
    context.fillText('5', width / 2, 78);
    context.fillStyle = '#2a3340';
    context.font = '600 15px system-ui, sans-serif';
    const lines = wrapText(context, stop.name, width - 16);
    lines.forEach((line, index) => {
      context.fillText(line, width / 2, 108 + index * 18);
    });
    context.fillStyle = '#1d3f8c';
    context.fillRect(8, height - 16, width - 16, 6);
  });
}

/// A stop's timetable: the next few workings off it, and the hour they run,
/// read off the day's own book.
function timetableTexture(stop, serviceStart, book) {
  return canvasTexture(256, 344, (context, width, height) => {
    context.fillStyle = '#f7f8f9';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#1d3f8c';
    context.fillRect(0, 0, width, 56);
    context.fillStyle = '#ffd45c';
    context.font = 'bold 22px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('Lijn 5 · Baarn', 14, 26);
    context.font = '600 15px system-ui, sans-serif';
    context.fillText('Vertrek', 14, 46);

    const headway = book ? book.headway : 600;
    context.fillStyle = '#2a3340';
    for (let i = 0; i < 4; i++) {
      const at = Math.round(serviceStart + stop.due + i * headway);
      const hours = Math.floor(((at % 86400) + 86400) % 86400 / 3600);
      const minutes = Math.floor((at % 3600) / 60);
      const face = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      context.font = 'bold 24px system-ui, sans-serif';
      context.fillText(face, 14, 96 + i * 34);
      context.font = '600 14px system-ui, sans-serif';
      context.fillStyle = '#5a6b7c';
      context.fillText('Baarn', 96, 94 + i * 34);
      context.fillStyle = '#2a3340';
    }

    context.fillStyle = '#1d3f8c';
    context.fillRect(12, height - 40, width - 24, 4);
    context.fillStyle = '#5a6b7c';
    context.font = '600 13px system-ui, sans-serif';
    context.fillText('OV · Soest Openbaar Vervoer', 12, height - 20);
  });
}

/// The stops along the road: the pole and its sign, the shelter on the busy
/// ones, the bench, the bin and the timetable.
///
/// `side` is which side of the road they stand on: the kerb side, where the
/// bus being driven calls, or the other side, where the buses working the
/// other way call — a pole and its boards there, and nothing more.
export function buildBusStops(stops, serviceStart = 9 * 3600 + 5 * 60, side = 1, book = null) {
  const group = new THREE.Group();
  const across = (metres) => side * metres;
  const facing = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  // Every stop's real-time display, kept so the road can be read on it as the
  // bus is worked.
  const displays = [];

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8b9299,
    roughness: 0.5,
    metalness: 0.4
  });
  const post = new THREE.MeshStandardMaterial({ color: 0x2f3a44, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa9c6cc,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.32
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a7a4c, roughness: 0.9 });
  const binMaterial = new THREE.MeshStandardMaterial({ color: 0x3b4a3f, roughness: 0.8 });
  const caseMaterial = new THREE.MeshStandardMaterial({ color: 0x272d34, roughness: 0.7 });
  const screenGlow = new THREE.MeshBasicMaterial({
    color: 0xffe6a8,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const place = (parent, width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  stops.forEach((stop) => {
    const point = busPoint(stop.at);
    const node = new THREE.Group();
    node.position.set(point.x, GROUND, point.z);
    node.rotation.y = -point.theta;
    group.add(node);

    // The pole with the sign on it, which the bus is stopped beside.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.9, 10), post);
    pole.position.set(across(ROAD_HALF + 0.85), 1.45, 0);
    node.add(pole);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.66),
      new THREE.MeshBasicMaterial({ map: signTexture(stop) })
    );
    sign.position.set(across(ROAD_HALF + 0.86), 2.6, -0.02);
    sign.rotation.y = facing;
    node.add(sign);

    // The timetable, on the pole under the sign, read from the road.
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 1.24),
      new THREE.MeshBasicMaterial({ map: timetableTexture(stop, serviceStart, book) })
    );
    board.position.set(across(ROAD_HALF + 0.88), 1.55, -0.03);
    board.rotation.y = facing;
    node.add(board);

    // The shelter on the busy stops: the roof, the glass back and sides, and
    // the bench along it. The far side of the road has the pole only.
    if (stop.shelter && side > 0) {
      place(node, 2.8, 0.14, 4.4, ROAD_HALF + 2.8, 2.62, 0, steel);
      for (const z of [-2.0, 2.0]) {
        place(node, 0.12, 2.6, 0.12, ROAD_HALF + 1.5, 1.3, z, steel);
        place(node, 0.12, 2.6, 0.12, ROAD_HALF + 4.1, 1.3, z, steel);
      }
      place(node, 0.08, 2.2, 4.1, ROAD_HALF + 4.15, 1.4, 0, glass);
      place(node, 2.4, 0.1, 3.4, ROAD_HALF + 3.4, 0.55, 0, wood);
      for (const z of [-1.4, 1.4]) {
        place(node, 0.1, 0.5, 0.1, ROAD_HALF + 3.4, 0.25, z, steel);
      }
    }

    // The bin at the head of the stop, on every one of them on the kerb side.
    if (side > 0) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.8, 12), binMaterial);
      bin.position.set(ROAD_HALF + 1.4, 0.4, 2.4);
      node.add(bin);
    }

    // The real-time display, on its own slim mast beside the stop: the next
    // three workings off it, the hour each is actually running at, and the
    // platform or station it connects with. The stop's own lamp stands on top
    // of the mast, and the screen, the sign and the board are lit under it
    // once it is dark.
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8), post);
    mast.position.set(across(ROAD_HALF + 0.5), 1.4, 1.7);
    node.add(mast);

    const screen = document.createElement('canvas');
    screen.width = 256;
    screen.height = 148;
    const screenContext = screen.getContext('2d');
    const screenTexture = new THREE.CanvasTexture(screen);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.anisotropy = 4;

    place(node, 0.16, 0.64, 0.94, across(ROAD_HALF + 0.5), 2.5, 1.7, caseMaterial);

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.52),
      new THREE.MeshBasicMaterial({ map: screenTexture })
    );
    panel.position.set(across(ROAD_HALF + 0.5) - side * 0.09, 2.5, 1.7);
    panel.rotation.y = facing;
    node.add(panel);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), screenGlow);
    glow.position.set(across(ROAD_HALF + 0.5) - side * 0.14, 2.5, 1.7);
    glow.rotation.y = facing;
    glow.visible = false;
    node.add(glow);

    // The lamp over the stop, on the top of the display's own mast.
    const lampMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      emissive: 0xffe9a8,
      emissiveIntensity: 0,
      roughness: 0.4
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lampMaterial);
    lamp.position.set(across(ROAD_HALF + 0.5), 2.9, 1.7);
    node.add(lamp);

    const lampHalo = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), screenGlow);
    lampHalo.position.set(across(ROAD_HALF + 0.5), 2.9, 1.7);
    lampHalo.visible = false;
    node.add(lampHalo);

    displays.push({
      stop,
      side,
      canvas: screen,
      context: screenContext,
      width: 256,
      height: 148,
      texture: screenTexture,
      panel,
      glow,
      lamp,
      lampMaterial,
      lampHalo,
      sign,
      board
    });

    // The bicycle rack beside the shelter, where the metro of the town parks.
    if (stop.station >= 0 && side > 0) {
      for (let i = 0; i < 4; i++) {
        place(node, 0.06, 0.62, 0.5, ROAD_HALF + 5.6, 0.31, -2.6 + i * 0.8, steel);
      }
    }
  });

  return { group, displays };
}

/// Paints a stop's real-time display: the next workings off it, the hour each
/// of them is running at and where it connects, and the light the stop stands
/// in after dark.
///
/// `state.rows` is up to three workings, each `{ time, connection }`, and
/// `state.lit` is the hour after dark, when the screen is lit and the stop's
/// own lamp is on.
export function paintStopDisplay(display, state) {
  const lit = Boolean(state && state.lit);
  const rows = (state && state.rows) || [];
  const context = display.context;
  if (!context) return;
  const width = display.width;
  const height = display.height;

  // The case, and the screen inside it.
  context.fillStyle = '#0e1626';
  context.fillRect(0, 0, width, height);
  context.fillStyle = lit ? '#05080f' : '#eef2f5';
  context.fillRect(5, 5, width - 10, height - 10);

  // The head of the screen: the line and where it runs to.
  context.fillStyle = '#1d3f8c';
  context.fillRect(5, 5, width - 10, 30);
  context.fillStyle = '#ffd45c';
  context.font = 'bold 17px system-ui, sans-serif';
  context.textAlign = 'left';
  context.fillText('Lijn 5', 16, 26);
  context.textAlign = 'right';
  context.fillText('Baarn', width - 16, 26);

  rows.slice(0, 3).forEach((row, index) => {
    const y = 56 + index * 29;
    context.textAlign = 'left';
    context.fillStyle = row.cancelled
      ? lit
        ? '#8fa0b4'
        : '#8a94a2'
      : lit
        ? '#ffd45c'
        : '#1d3f8c';
    context.font = 'bold 20px system-ui, sans-serif';
    context.fillText(row.time, 16, y);

    context.fillStyle = lit ? '#dbe8f5' : '#2a3340';
    context.font = '600 15px system-ui, sans-serif';
    context.fillText(row.connection, 94, y);

    // A working taken off the road is named as it is, and the delay is not
    // said of it: a cancelled bus has no lateness to read.
    if (row.cancelled) {
      context.textAlign = 'right';
      context.fillStyle = lit ? '#ff9c8a' : '#a33a26';
      context.font = 'bold 15px system-ui, sans-serif';
      context.fillText('vervallen', width - 16, y);
      context.textAlign = 'left';
    } else if (row.delay) {
      // The delay the working has run up, read off the clock: it is only said
      // of a bus that is late, so an on-time one is left plain.
      context.textAlign = 'right';
      context.fillStyle =
        row.delay === 'op tijd'
          ? lit ? '#8ef0c0' : '#1f7a4a'
          : lit ? '#ff9c8a' : '#a33a26';
      context.font = 'bold 15px system-ui, sans-serif';
      context.fillText(row.delay, width - 16, y);
      context.textAlign = 'left';
    }

    if (index < Math.min(rows.length, 3) - 1) {
      context.fillStyle = lit ? 'rgba(255, 255, 255, 0.14)' : 'rgba(29, 63, 140, 0.16)';
      context.fillRect(14, y + 10, width - 28, 1);
    }
  });

  // What the stop itself is saying while the bus is at it, along the foot of
  // the screen: the stop has a voice of its own beside the bus's.
  if (state && state.note) {
    context.textAlign = 'center';
    context.fillStyle = lit ? '#8ef0c0' : '#1f7a4a';
    context.font = 'bold 12px system-ui, sans-serif';
    context.fillText(state.note, width / 2, height - 11);
    context.textAlign = 'left';
  }

  display.texture.needsUpdate = true;

  // After dark the screen, the sign, the board and the stop's own lamp are
  // the light the stop stands in.
  display.glow.visible = lit;
  display.lampHalo.visible = lit;
  display.lampMaterial.emissiveIntensity = lit ? 1.8 : 0;
  display.panel.material.color.setHex(lit ? 0xffffff : 0xd8dfe4);
  display.sign.material.color.setHex(lit ? 0xffffff : 0xd8dfe4);
  display.board.material.color.setHex(lit ? 0xffffff : 0xd8dfe4);
}

/// The crowd waiting at the stops: each figure is the same handful of blocks
/// as the platform crowd, drawn through one InstancedMesh per part.
///
/// `spread` is how far the waiting are stood along the road rather than
/// gathered at the stop mark: nothing in the day, and a long way after dark,
/// when the few who are out wait apart from one another. `extras` is a count of
/// people per stop who are still to come across from a late train: they wait
/// out of sight on the station side until the train is in.
export function buildBusCrowd(stops, spread = 0, extras = null) {
  const group = new THREE.Group();
  const people = [];

  stops.forEach((stop) => {
    const count = Math.min(stop.waiting || 0, 8);
    for (let i = 0; i < count; i++) {
      const place = count > 1 ? i / (count - 1) : 0.5;
      const reach = 3.6 * (1 + spread);
      const along = -reach + place * reach * 2 + (Math.random() - 0.5) * 1.4;
      const across = 3.3 + Math.random() * 0.9;
      const point = busPoint(stop.at + along, across);

      people.push({
        stop: stop.index,
        at: stop.at,
        order: i,
        theta: point.theta,
        x: point.x,
        y: point.y,
        z: point.z,
        // Most of them turn to the road the bus comes down.
        yaw: -point.theta - Math.PI / 2 + (Math.random() - 0.5) * 0.6,
        state: 'waiting',
        delay: 0,
        progress: 0,
        length: 1,
        from: null,
        to: null,
        coat: pick(COATS),
        trousers: pick(TROUSERS),
        skin: pick(SKIN),
        hair: pick(HAIR),
        bag: pick(BAGS)
      });
    }

    // The people booked to come across from a late train: they stand on the
    // station side of the stop, out of the picture until it is in, and then
    // walk over to the bus with the rest of the crowd.
    const extra = extras && extras[stop.index] ? extras[stop.index] : 0;
    for (let i = 0; i < extra; i++) {
      const along = (i - (extra - 1) / 2) * 1.2;
      const point = busPoint(stop.at + along, 7.4 + Math.random() * 0.8);
      people.push({
        stop: stop.index,
        at: stop.at,
        order: 99 + i,
        theta: point.theta,
        x: point.x,
        y: point.y,
        z: point.z,
        yaw: -point.theta - Math.PI / 2 + (Math.random() - 0.5) * 0.6,
        state: 'coming',
        delay: 0,
        progress: 0,
        length: 1,
        from: null,
        to: null,
        coat: pick(COATS),
        trousers: pick(TROUSERS),
        skin: pick(SKIN),
        hair: pick(HAIR),
        bag: pick(BAGS)
      });
    }
  });

  const parts = blockSpecs().map((spec) => {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(
      spec.geometry,
      material,
      Math.max(1, people.length)
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { ...spec, mesh };
  });

  const face = faceSpec();
  const faceMesh = new THREE.InstancedMesh(
    face.geometry,
    new THREE.MeshBasicMaterial({
      map: faceTexture(),
      transparent: true,
      depthWrite: false
    }),
    Math.max(1, people.length)
  );
  faceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  faceMesh.frustumCulled = false;
  group.add(faceMesh);

  // A bag at the feet of everyone waiting for a bus, which is what marks the
  // crowd at the stop from the crowd on the platform.
  const bags = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.3, 0.34, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    Math.max(1, people.length)
  );
  bags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bags.frustumCulled = false;
  group.add(bags);

  const colour = new THREE.Color();
  people.forEach((person, index) => {
    for (const part of parts) {
      colour.set(person[part.colour]);
      part.mesh.setColorAt(index, colour);
    }
    colour.set(person.bag);
    bags.setColorAt(index, colour);
  });
  for (const part of parts) {
    if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
  }
  if (bags.instanceColor) bags.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  const hide = (index) => {
    for (const part of parts) {
      dummy.position.set(0, -50, 0);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    }
    dummy.position.set(0, -50, 0);
    dummy.updateMatrix();
    faceMesh.setMatrixAt(index, dummy.matrix);
    bags.setMatrixAt(index, dummy.matrix);
  };

  const write = (person, index) => {
    // Nobody aboard is seen, and nobody still to come across from the train.
    if (person.state === 'aboard' || person.state === 'coming') {
      hide(index);
      return;
    }
    for (const part of parts) {
      dummy.position.set(person.x + part.x, person.y + part.y, person.z + part.z);
      dummy.rotation.set(0, person.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(index, dummy.matrix);
    }
    dummy.position.set(person.x + face.x, person.y + face.y, person.z + face.z);
    dummy.rotation.set(0, person.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    faceMesh.setMatrixAt(index, dummy.matrix);

    dummy.position.set(person.x + 0.28, person.y + 0.17, person.z + 0.12);
    dummy.rotation.set(0, person.yaw, 0);
    dummy.updateMatrix();
    bags.setMatrixAt(index, dummy.matrix);
  };

  const flush = () => {
    for (const part of parts) part.mesh.instanceMatrix.needsUpdate = true;
    faceMesh.instanceMatrix.needsUpdate = true;
    bags.instanceMatrix.needsUpdate = true;
  };

  // Where the door of the bus stands at the stop it is at, which is where
  // everybody waiting walks to.
  let doorPoint = null;

  people.forEach((person, index) => write(person, index));
  flush();

  return {
    group,

    /// The doors are released: the crowd walks to the door of the bus and goes
    /// through it, one person every half second, so the stop empties.
    openDoors(stopIndex, busDistance, lateral = LANE + 1.1) {
      const door = busPoint(busDistance, lateral);
      doorPoint = door;
      let queue = 0;
      people.forEach((person) => {
        if (person.stop !== stopIndex || person.state === 'aboard') return;
        person.state = 'walking';
        person.delay = queue * 0.5;
        person.progress = 0;
        person.from = { x: person.x, y: person.y, z: person.z };
        person.to = { x: door.x, y: door.y + 0.15, z: door.z };
        person.length = Math.max(0.4, Math.hypot(door.x - person.x, door.z - person.z));
        person.yaw = Math.atan2(door.x - person.x, door.z - person.z);
        queue += 1;
      });
    },

    /// The people off the late train come across: they walk from the station
    /// side of the stop to the door of the bus with the rest of the crowd.
    arriveAtStop(stopIndex) {
      if (!doorPoint) return;
      const door = doorPoint;
      let queue = 0;
      people.forEach((person, index) => {
        if (person.stop !== stopIndex || person.state !== 'coming') return;
        person.state = 'walking';
        person.delay = queue * 0.5;
        person.progress = 0;
        person.from = { x: person.x, y: person.y, z: person.z };
        person.to = { x: door.x, y: door.y + 0.15, z: door.z };
        person.length = Math.max(0.4, Math.hypot(door.x - person.x, door.z - person.z));
        person.yaw = Math.atan2(door.x - person.x, door.z - person.z);
        write(person, index);
        queue += 1;
      });
      if (queue) flush();
    },

    /// The doors are shut: whoever has not gone through the door yet turns
    /// back to the road and watches the bus draw away.
    closeDoors(stopIndex) {
      people.forEach((person, index) => {
        if (person.stop !== stopIndex) return;
        if (person.state !== 'walking') return;
        person.state = 'waiting';
        person.yaw = -person.theta - Math.PI / 2;
        write(person, index);
      });
      flush();
    },

    /// One frame of the crowd: everyone on their way to the door crosses
    /// another step, and has gone through it when they reach it.
    update(dt) {
      let walked = false;
      people.forEach((person, index) => {
        if (person.state !== 'walking') return;

        if (person.delay > 0) {
          person.delay -= dt;
          if (person.delay > 0) return;
        }

        person.progress = Math.min(1, person.progress + (1.6 * dt) / person.length);
        const progress = person.progress;
        person.x = person.from.x + (person.to.x - person.from.x) * progress;
        person.y = person.from.y + (person.to.y - person.from.y) * progress;
        person.z = person.from.z + (person.to.z - person.from.z) * progress;
        if (progress >= 1) person.state = 'aboard';

        write(person, index);
        walked = true;
      });
      if (walked) flush();
    }
  };
}
