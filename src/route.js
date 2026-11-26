// The line itself: a curve with a height profile, and the frames everything
// along it is placed in.
//
// Heading θ is measured from the -z axis, positive to the right, so forward is
// (sin θ, 0, -cos θ) and right is (cos θ, 0, sin θ). Curvature is radians per
// route metre, positive turning right. `y` is the rail datum: the rail head
// sits on it, and anything lineside stands at that height plus its own.

const STEP = 4;

/// How far the line runs, in route metres. The service ends at the buffer
/// stops before that, and the rest is line beyond them.
export const ROUTE_LENGTH = 3000;

// Curves are kept between the platforms, so every platform is laid on
// straight track and lines up with the rails it serves.
const CURVES = [
  { from: 600, to: 960, rate: 0.28 / 360 },
  { from: 1180, to: 1500, rate: -0.28 / 320 }
];

/// The height of the rail datum: level out of Utrecht, up over the Soest
/// ridge, then the drop into Baarn.
const HEIGHTS = [
  { at: 0, y: 0 },
  { at: 800, y: 0 },
  { at: 1300, y: 7 },
  { at: 1700, y: 12 },
  { at: 2200, y: 8 },
  { at: 2600, y: 2 },
  { at: 3000, y: 2 }
];

function heightAt(distance) {
  if (distance <= HEIGHTS[0].at) return HEIGHTS[0].y;
  for (let i = 1; i < HEIGHTS.length; i++) {
    const before = HEIGHTS[i - 1];
    const after = HEIGHTS[i];
    if (distance <= after.at) {
      const t = (distance - before.at) / (after.at - before.at);
      return before.y + (after.y - before.y) * t;
    }
  }
  return HEIGHTS[HEIGHTS.length - 1].y;
}

/// How hard the line is turning at that metre: zero on the straight.
export function routeCurvature(distance) {
  for (const curve of CURVES) {
    if (distance >= curve.from && distance <= curve.to) return curve.rate;
  }
  return 0;
}

/// How steep the line is at that metre, as rise over run: positive climbing,
/// negative falling, zero on the level.
export function routeGrade(distance) {
  const before = routeAt(distance - 10);
  const after = routeAt(distance + 10);
  return (after.y - before.y) / 20;
}

// The line is walked out once, in four-metre steps, and everything after
// that reads it back by interpolation.
const SAMPLES = [];
{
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
