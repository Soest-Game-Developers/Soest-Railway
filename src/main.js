// Entry point: the renderer, the camera and the frame loop, and nothing else.
// Gameplay lives in scenes under src/scenes/.

import * as THREE from 'three';
import { SceneManager } from './scene.js';
import { BootScene } from './scenes/BootScene.js';
import { themeColor } from './theme.js';

const stage = document.getElementById('stage');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

// Phones report a device pixel ratio of 3, which means rendering nine times the
// pixels for a difference nobody can see and a frame rate everybody can.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(themeColor('--bg'));
stage.appendChild(renderer.domElement);

// The far plane has to clear the sky dome, which sits 1500 metres out, and the
// near plane has to be close enough that the cab desk never clips.
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
camera.rotation.order = 'YXZ';
camera.position.set(0, 2.7, 0);

// On window so the running game can be inspected from outside the module graph.
window.game = new SceneManager(renderer, camera, stage);
// The home screen is where the game opens, and the home button goes back to.
window.game.home = BootScene;
window.game.start(BootScene);
window.game.run();
