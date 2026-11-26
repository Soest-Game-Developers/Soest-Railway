// The start screen: the game's name over a picture of the line, one button to
// go on, and a loading bar that fills while the line is being laid behind it.
// Nothing of the railway is drawn while that is happening — the picture on the
// card is a painting of it, not the world — and the picker comes up only when
// the bar has filled.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { DriveScene } from './DriveScene.js';

const LOAD_SECONDS = 2.2;
const STAGES = [
  'Surveying the line',
  'Laying the permanent way',
  'Raising the catenary',
  'Building the stations',
  'Setting the signals'
];

export class BootScene extends Scene {
  create() {
    this.loading = false;
    this.progress = 0;

    const host = document.getElementById('hud');
    const root = document.createElement('div');
    root.className = 'sr-boot';
    host.appendChild(root);
    this.boot = root;

    const card = document.createElement('div');
    card.className = 'sr-boot-card';
    root.appendChild(card);

    const kicker = document.createElement('div');
    kicker.className = 'sr-boot-kicker';
    kicker.textContent = 'Utrecht Centraal – Baarn';
    card.appendChild(kicker);

    const title = document.createElement('h1');
    title.className = 'sr-boot-title';
    title.textContent = 'Soest Openbaar Vervoer';
    card.appendChild(title);

    // The picture of the line: the polder, the line curving away through it,
    // and a train on it.
    const canvas = document.createElement('canvas');
    canvas.className = 'sr-boot-picture';
    canvas.width = 720;
    canvas.height = 300;
    card.appendChild(canvas);
    drawLine(canvas.getContext('2d'));

    const button = document.createElement('button');
    button.className = 'sr-button sr-boot-button';
    button.type = 'button';
    button.textContent = 'Start the service';
    card.appendChild(button);
    this.button = button;

    const hint = document.createElement('p');
    hint.className = 'sr-card-hint';
    hint.textContent = 'Tap, click or press Enter to go on';
    card.appendChild(hint);

    const load = document.createElement('div');
    load.className = 'sr-boot-load';
    card.appendChild(load);
    const label = document.createElement('div');
    label.className = 'sr-boot-stage';
    label.textContent = STAGES[0];
    load.appendChild(label);
    const track = document.createElement('div');
    track.className = 'sr-boot-bar';
    load.appendChild(track);
    const fill = document.createElement('div');
    fill.className = 'sr-boot-fill';
    track.appendChild(fill);
    this.load = load;
    this.stageLabel = label;
    this.fill = fill;

    this.onStart = () => this.beginLoading();
    button.addEventListener('click', this.onStart);
    this.onKey = (event) => {
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        this.beginLoading();
      }
    };
    window.addEventListener('keydown', this.onKey);

    this.root.background = new THREE.Color(0x0a1420);
  }

  beginLoading() {
    if (this.loading) return;
    this.loading = true;
    this.button.disabled = true;
    this.button.textContent = 'Laying the line…';
    this.load.classList.add('sr-shown');
  }

  update(dt) {
    if (!this.loading) return;

    this.progress = Math.min(1, this.progress + dt / LOAD_SECONDS);
    this.fill.style.width = `${this.progress * 100}%`;
    const stage = Math.min(
      STAGES.length - 1,
      Math.floor(this.progress * STAGES.length)
    );
    this.stageLabel.textContent = STAGES[stage];

    if (this.progress >= 1) this.game.start(DriveScene);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    if (this.button) this.button.removeEventListener('click', this.onStart);
    if (this.boot) this.boot.remove();
  }
}

/// The picture of the line, painted in 2D: the sky over the polder, the
/// fields and their ditches, the line curving away between them, its
/// catenary, and a train standing at the platform.
function drawLine(ctx) {
  // The sky over the polder.
  const sky = ctx.createLinearGradient(0, 0, 0, 190);
  sky.addColorStop(0, '#9ecfef');
  sky.addColorStop(1, '#e3f0f6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 720, 300);

  // The sun low over the line.
  ctx.fillStyle = 'rgba(255, 244, 214, 0.9)';
  ctx.beginPath();
  ctx.arc(560, 58, 26, 0, Math.PI * 2);
  ctx.fill();

  // The treeline along the horizon.
  ctx.fillStyle = '#4a6b45';
  for (let i = 0; i < 40; i++) {
    const x = i * 19 + 4;
    const radius = 8 + ((i * 37) % 9);
    ctx.beginPath();
    ctx.arc(x, 176 - radius * 0.4, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // The fields, in strips, and the ditches between them.
  const fields = ['#7fa353', '#b59a4d', '#6f9346', '#88ad5e', '#c2a75a'];
  for (let row = 0; row < 4; row++) {
    const top = 190 + row * 28;
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = fields[(i + row * 2) % fields.length];
      ctx.fillRect(i * 84 - 10, top, 76, 24);
    }
    ctx.fillStyle = '#3f625c';
    ctx.fillRect(0, top + 25, 720, 3);
  }

  // The permanent way, curving away towards the horizon.
  ctx.strokeStyle = '#7d7a70';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(300, 300);
  ctx.quadraticCurveTo(360, 230, 404, 176);
  ctx.stroke();

  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = 3;
  for (const offset of [-8, 8]) {
    ctx.beginPath();
    ctx.moveTo(300 + offset, 300);
    ctx.quadraticCurveTo(360 + offset * 0.5, 230, 404 + offset * 0.2, 176);
    ctx.stroke();
  }

  // A station canopy along the platform, and the train standing at it.
  ctx.fillStyle = 'rgba(120, 172, 226, 0.35)';
  ctx.fillRect(96, 214, 170, 8);
  ctx.fillStyle = '#7f97b4';
  for (const x of [104, 254]) ctx.fillRect(x, 220, 4, 34);

  ctx.fillStyle = '#1f3576';
  ctx.beginPath();
  ctx.moveTo(104, 268);
  ctx.lineTo(276, 264);
  ctx.lineTo(282, 240);
  ctx.lineTo(96, 244);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f0c00d';
  ctx.fillRect(96, 244, 16, 24);
  ctx.fillStyle = '#9fd4f0';
  for (let i = 0; i < 7; i++) ctx.fillRect(122 + i * 22, 246, 14, 9);

  // The catenary masts down the line.
  ctx.strokeStyle = '#556471';
  ctx.lineWidth = 3;
  for (const [x, y, height] of [[320, 262, 32], [356, 224, 26], [390, 196, 20]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - height);
    ctx.stroke();
  }

  // A windmill on the skyline.
  ctx.fillStyle = '#a89c86';
  ctx.beginPath();
  ctx.moveTo(640, 176);
  ctx.lineTo(654, 118);
  ctx.lineTo(668, 176);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5b4a38';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(654, 118);
    ctx.lineTo(654 + Math.cos(angle) * 26, 118 + Math.sin(angle) * 26);
    ctx.stroke();
  }
}
