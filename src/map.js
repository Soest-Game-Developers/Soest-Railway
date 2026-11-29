// The map of the line, unfolded with the M.
//
// It is the line seen from above: the permanent way straightened onto the
// panel, every stop along it, the train the driver has, and every other unit
// working the line, each drawn where it stands. Nothing is drawn from scratch —
// the plan is taken from the route itself, so a curve on the line is a bend on
// the map, and a train halfway to Baarn is halfway across the panel.

import { routeAt, ROUTE_LENGTH } from './route.js';

const SVG = 'http://www.w3.org/2000/svg';

/// The panel's own units, which the picture is scaled from wherever it is
/// shown: the map is drawn once and fits the screen it is opened on.
const WIDTH = 640;
const HEIGHT = 200;
const PAD = 30;

/// How many units are drawn on the map at once: the train the driver has and
/// every other one the line can be working.
const MARKERS = 8;

/// The line measured off the straight run between its two ends: how far along
/// that run each point is, and how far off to the side of it. Straightened
/// this way a line of three kilometres fits a panel, and its curves still read
/// as curves rather than as a straight rule.
function planView() {
  const steps = 160;
  const from = routeAt(0);
  const to = routeAt(ROUTE_LENGTH);
  const runX = to.x - from.x;
  const runZ = to.z - from.z;
  const run = Math.hypot(runX, runZ) || 1;
  const alongX = runX / run;
  const alongZ = runZ / run;
  // The other way across the run, which is where the line wanders off it.
  const acrossX = -alongZ;
  const acrossZ = alongX;

  let reach = 0;
  for (let i = 0; i <= steps; i++) {
    const point = routeAt((i / steps) * ROUTE_LENGTH);
    const across = (point.x - from.x) * acrossX + (point.z - from.z) * acrossZ;
    reach = Math.max(reach, Math.abs(across));
  }

  const scale = Math.min(
    (WIDTH - PAD * 2) / run,
    reach > 0.5 ? (HEIGHT - PAD * 2) / (reach * 2) : Infinity
  );

  return {
    /// Where a point of the railway falls on the panel.
    point(x, z) {
      const dx = x - from.x;
      const dz = z - from.z;
      return {
        x: PAD + (dx * alongX + dz * alongZ) * scale,
        y: HEIGHT / 2 - (dx * acrossX + dz * acrossZ) * scale
      };
    }
  };
}

/// An element of the picture, which is SVG and so has a namespace of its own.
function mark(name, className, parent, text) {
  const element = document.createElementNS(SVG, name);
  if (className) element.setAttribute('class', className);
  if (text !== undefined) element.textContent = text;
  if (parent) parent.appendChild(element);
  return element;
}

/// The map of the line: its plan, its stops, and a marker for every train
/// working it. The card it is drawn on opens and folds away as one piece.
export function buildLineMap(stations, line) {
  const element = document.createElement('div');
  element.className = 'sr-map';

  const head = document.createElement('div');
  head.className = 'sr-map-head';
  element.appendChild(head);
  const kicker = document.createElement('span');
  kicker.className = 'sr-map-kicker';
  kicker.textContent = 'Map of the line';
  head.appendChild(kicker);
  const name = document.createElement('span');
  name.className = 'sr-map-line';
  name.textContent = line || '';
  head.appendChild(name);
  const close = document.createElement('button');
  close.className = 'sr-map-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Fold the map away');
  close.textContent = 'Close';
  head.appendChild(close);

  const svg = mark('svg', 'sr-map-plan', element);
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'The line from above, with the trains on it');

  const plan = planView();
  const onPlan = (distance) => {
    const at = routeAt(Math.max(0, Math.min(ROUTE_LENGTH, distance)));
    return plan.point(at.x, at.z);
  };

  // Which way the line runs at that metre, so a train is drawn along it.
  const heading = (distance) => {
    const ahead = onPlan(distance + 8);
    const behind = onPlan(distance - 8);
    return (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
  };

  // --- the permanent way ---------------------------------------------------
  const steps = 160;
  const path = [];
  for (let i = 0; i <= steps; i++) {
    const point = onPlan((i / steps) * ROUTE_LENGTH);
    path.push(`${i ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`);
  }
  const rails = path.join(' ');
  mark('path', 'sr-map-bed', svg).setAttribute('d', rails);
  mark('path', 'sr-map-way', svg).setAttribute('d', rails);

  // --- the stops -----------------------------------------------------------
  stations.forEach((station, index) => {
    const point = onPlan(station.at);
    const dot = mark('circle', 'sr-map-stop', svg);
    dot.setAttribute(
      'r',
      index === 0 || index === stations.length - 1 ? 4.6 : 3.4
    );
    dot.setAttribute('cx', point.x.toFixed(1));
    dot.setAttribute('cy', point.y.toFixed(1));

    // Every other name hangs below the line, so two long ones side by side
    // never run into one another along the panel.
    const label = mark('text', 'sr-map-name', svg, station.name);
    const below = index % 2 === 1;
    label.setAttribute('x', point.x.toFixed(1));
    label.setAttribute('y', (point.y + (below ? 15 : -10)).toFixed(1));
    if (index === 0) {
      label.setAttribute('text-anchor', 'start');
      label.setAttribute('x', (point.x - 2).toFixed(1));
    } else if (index === stations.length - 1) {
      label.setAttribute('text-anchor', 'end');
      label.setAttribute('x', (point.x + 2).toFixed(1));
    } else {
      label.setAttribute('text-anchor', 'middle');
    }
  });

  // --- the trains working the line ------------------------------------------
  const units = mark('g', 'sr-map-units', svg);
  const markers = [];
  for (let i = 0; i < MARKERS; i++) {
    const group = mark('g', 'sr-map-unit', units);
    const body = mark('rect', 'sr-map-body', group);
    body.setAttribute('x', '-9');
    body.setAttribute('y', '-3');
    body.setAttribute('width', '18');
    body.setAttribute('height', '6');
    body.setAttribute('rx', '2');
    const label = mark('text', 'sr-map-unit-name', group, '');
    // Above the station names rather than across them.
    label.setAttribute('y', '-26');
    label.setAttribute('text-anchor', 'middle');
    group.style.display = 'none';
    markers.push({ group, body, label });
  }

  // --- the foot: what the markers are, and how the card folds away ----------
  const foot = document.createElement('div');
  foot.className = 'sr-map-foot';
  element.appendChild(foot);
  const you = document.createElement('span');
  you.className = 'sr-map-key sr-map-key-you';
  you.textContent = 'Your train';
  foot.appendChild(you);
  const others = document.createElement('span');
  others.className = 'sr-map-key sr-map-key-others';
  others.textContent = 'Other units on the line';
  foot.appendChild(others);
  const hint = document.createElement('span');
  hint.className = 'sr-map-hint';
  hint.textContent = 'M folds the map away';
  foot.appendChild(hint);

  let open = false;

  const api = {
    element,
    close,

    /// Whether the map is unfolded over the picture.
    get isOpen() {
      return open;
    },

    setOpen(value) {
      open = Boolean(value);
      element.classList.toggle('sr-map-open', open);
      return open;
    },

    toggle() {
      api.setOpen(!open);
      return open;
    },

    /// The train the driver has, and every other unit on the line, drawn each
    /// where it stands. `others` is one `{ distance, label }` per unit.
    update(distance, unitName, others) {
      const list = [{ distance, label: unitName, mine: true }];
      for (const other of others || []) {
        list.push({ distance: other.distance, label: other.label, mine: false });
      }

      markers.forEach((marker, index) => {
        const entry = list[index];
        if (!entry || !Number.isFinite(entry.distance)) {
          marker.group.style.display = 'none';
          return;
        }
        const where = onPlan(entry.distance);
        marker.group.style.display = '';
        marker.group.setAttribute(
          'transform',
          `translate(${where.x.toFixed(1)} ${where.y.toFixed(1)})`
        );
        marker.body.setAttribute(
          'transform',
          `rotate(${heading(entry.distance).toFixed(1)})`
        );
        marker.group.classList.toggle('sr-map-you', Boolean(entry.mine));
        const text = entry.label || '';
        if (marker.label.textContent !== text) marker.label.textContent = text;
      });
    }
  };

  return api;
}
