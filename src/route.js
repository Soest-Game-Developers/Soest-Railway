// The lines of the railway: each a curve with its own height profile, and the
// frames everything along it is placed in.
//
// Heading θ is measured from the -z axis, positive to the right, so forward is
// (sin θ, 0, -cos θ) and right is (cos θ, 0, sin θ). Curvature is radians per
// route metre, positive turning right. `y` is the rail datum: the rail head
// sits on it, and anything lineside stands at that height plus its own.
//
// Both lines are the same length, so everything that walks the line — the
// permanent way, the catenary, the stations and the driving — reads whichever
// line is active without knowing which one it is.

const STEP = 4;

/// How far the line runs, in route metres, on either line.
export const ROUTE_LENGTH = 3000;

// Curves are kept between the platforms, so every platform is laid on
// straight track and lines up with the rails it serves.
const LINES = {
  soest: {
    id: 'soest',
    name: 'Utrecht Centraal – Baarn',
    curves: [
      { from: 600, to: 960, rate: 0.28 / 360 },
      { from: 1180, to: 1500, rate: -0.28 / 320 }
    ],
    heights: [
      { at: 0, y: 0 },
      { at: 800, y: 0 },
      { at: 1300, y: 7 },
      { at: 1700, y: 12 },
      { at: 2200, y: 8 },
      { at: 2600, y: 2 },
      { at: 3000, y: 2 }
    ]
  },
  // The Veluwe line to Amersfoort – Ede-Wageningen: its own sweeps out of
  // Amersfoort, its own long climb over the heath and its own drop into
  // Ede-Wageningen, kept between its platforms as the Soest line's are.
  veluwe: {
    id: 'veluwe',
    name: 'Amersfoort – Ede-Wageningen',
    curves: [
      { from: 380, to: 760, rate: -0.30 / 300 },
      { from: 1180, to: 1520, rate: 0.34 / 280 },
      { from: 2060, to: 2380, rate: -0.26 / 300 }
    ],
    heights: [
      { at: 0, y: 0 },
      { at: 560, y: 2 },
      { at: 1200, y: 14 },
      { at: 1680, y: 22 },
      { at: 2150, y: 9 },
      { at: 2380, y: 6 },
      // The line comes down onto the level and runs level over the river it
      // crosses on its girder bridge, before it drops into Ede-Wageningen.
      { at: 2470, y: 4.2 },
      { at: 2580, y: 4.2 },
      { at: 2660, y: 3 },
      { at: 3000, y: 3 }
    ]
  }
};

let active = LINES.soest;

/// The line being worked: its id and its two ends.
export function lineId() {
  return active.id;
}

export function lineName() {
  return active.name;
}

function heightAt(distance) {
  const heights = active.heights;
  if (distance <= heights[0].at) return heights[0].y;
  for (let i = 1; i < heights.length; i++) {
    const before = heights[i - 1];
    const after = heights[i];
    if (distance <= after.at) {
      const t = (distance - before.at) / (after.at - before.at);
      return before.y + (after.y - before.y) * t;
    }
  }
  return heights[heights.length - 1].y;
}

/// How hard the line is turning at that metre: zero on the straight.
export function routeCurvature(distance) {
  for (const curve of active.curves) {
    if (distance >= curve.from && distance <= curve.to) return curve.rate;
  }
  return 0;
}

// The line is walked out once, in four-metre steps, and everything after
// that reads it back by interpolation. Picking another line walks it again.
const SAMPLES = [];

function walk() {
  SAMPLES.length = 0;
  let x = 0;
  let z = 0;
  let theta = 0;
  const count = Math.ceil(ROUTE_LENGTH / STEP) + 1;

  for (let i = 0; i < count; i++) {
    const distance = i * STEP;
    SAMPLES.push({ d: distance, x, z, y: heightAt(distance), theta });
    theta += routeCurvature(distance + STEP / 2) * STEP;
    x += Math.sin(theta) * STEP;
    z -= Math.cos(theta) * STEP;
  }
}

walk();

/// Picks the line to work: its curves and its gradients are the ones the
/// railway is laid along from here on.
export function setLine(id) {
  if (!LINES[id] || active === LINES[id]) return;
  active = LINES[id];
  walk();
}

/// How steep the line is at that metre, as rise over run: positive climbing,
/// negative falling, zero on the level.
export function routeGrade(distance) {
  const before = routeAt(distance - 10);
  const after = routeAt(distance + 10);
  return (after.y - before.y) / 20;
}

/// Where the line is at that route metre, and which way it is pointing.
export function routeAt(distance) {
  const clamped = Math.max(0, Math.min(ROUTE_LENGTH, distance));
  const raw = clamped / STEP;
  const index = Math.min(SAMPLES.length - 2, Math.floor(raw));
  const t = raw - index;
  const before = SAMPLES[index];
  const after = SAMPLES[index + 1];

  return {
    x: before.x + (after.x - before.x) * t,
    y: before.y + (after.y - before.y) * t,
    z: before.z + (after.z - before.z) * t,
    theta: before.theta + (after.theta - before.theta) * t
  };
}

/// A point `lateral` metres to the right of the centre line and `up` metres
/// above the rail datum, with the line's own heading.
export function routePoint(distance, lateral = 0, up = 0) {
  const point = routeAt(distance);
  const cos = Math.cos(point.theta);
  const sin = Math.sin(point.theta);

  return {
    x: point.x + cos * lateral,
    y: point.y + up,
    z: point.z + sin * lateral,
    theta: point.theta
  };
}
