// Gobble Run v2 — the Three.js renderer. Everything the player sees is
// original low-poly geometry built in code: a fanned-tail turkey, a farmer
// with a pitchfork, fences, hay bales, ovens, knives, a four-zone farm, and
// a camera that can follow, sit to the side, orbit, or look down from above.
// The HUD and the title/pause/end screens are DOM over the canvas, so they
// stay crisp in screenshots.
import * as THREE from '../vendor/three.module.min.js';
import { ESCAPE_DISTANCE, LANES, OBSTACLES, PALETTE, ZONES } from './config.js';
import { KIND_CORN, KIND_FEATHER, KIND_GOLDEN_CORN, KIND_GRAVY, KIND_HAYSTACK, KIND_OBSTACLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const CAM_FOLLOW = 0;
export const CAM_SIDE = 1;
export const CAM_ORBIT = 2;
export const CAM_TOP = 3;
export const CAM_NAMES = ['Follow', 'Side', 'Orbit', 'Top'];

const TAUNTS = [
  "C'MERE, DINNER!",
  'THAT TURKEY IS MINE!',
  'NO ESCAPE, GOBBLER!',
  'THANKSGIVING IS COMING!',
  'GET BACK HERE!',
];

function hex(color) {
  return new THREE.Color(color);
}

function lambert(color, extra) {
  return new THREE.MeshLambertMaterial({ color: hex(color), ...(extra || {}) });
}

function box(w, h, d, color, x, y, z, extra) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

function ball(r, color, x, y, z, extra, ws, hs) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, ws || 12, hs || 10), lambert(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

function cone(r, h, color, x, y, z, extra) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), lambert(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

function cylinder(rt, rb, h, color, x, y, z, extra, seg) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), lambert(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

/** A soft dark disc under a character or obstacle: a cheap shadow. */
function blobShadow(radius) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 16),
    new THREE.MeshBasicMaterial({ color: 0x1a0d04, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

/** Paint a 256px ground tile for a zone on a canvas. */
function groundTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#835631' : '#8f5f38';
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(0, y + 30, 256, 2);
      ctx.fillRect(((y * 7) % 256), y, 2, 30);
    }
    for (let i = 0; i < 160; i += 1) {
      ctx.fillStyle = ['#7a4a26', '#96683e', '#835631'][i % 3];
      ctx.fillRect((i * 41) % 256, (i * 83) % 256, 3, 2);
    }
  } else if (kind === 'checker') {
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#e8d9b8' : '#3c3c46';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, 256, 256);
  } else if (kind === 'forest') {
    ctx.fillStyle = '#4a5e3a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = ['#5e7a4a', '#3a4e2e', '#6b8a52'][i % 3];
      ctx.beginPath();
      ctx.arc((i * 53) % 256, (i * 97) % 256, 4 + (i % 5) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // grass: a dirt path down the middle, grass at the sides.
    ctx.fillStyle = '#7fae4e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = ['#8fbe5e', '#6f9e3e', '#a8c86a'][i % 3];
      ctx.fillRect((i * 37) % 256, (i * 71) % 256, 5, 9);
    }
    ctx.fillStyle = '#c98a3d';
    ctx.fillRect(96, 0, 64, 256);
    ctx.fillStyle = '#b57a30';
    for (let i = 0; i < 40; i += 1) {
      ctx.fillRect(100 + ((i * 29) % 56), (i * 61) % 256, 4, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // One dirt path down the middle of the grass; other tiles repeat across.
  texture.repeat.set(kind === 'grass' ? 1 : kind === 'checker' ? 3 : 4, kind === 'checker' ? 20 : 26);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The turkey: fanned tail, blue head, red wattle, flapping wings. Faces -Z. */
function buildTurkey() {
  const group = new THREE.Group();
  const body = ball(0.55, PALETTE.turkeyBody, 0, 0.62, 0, {}, 14, 12);
  body.scale.set(1, 0.92, 1.25);
  group.add(body);
  const belly = ball(0.38, PALETTE.turkeyBelly, 0, 0.5, -0.22, {}, 12, 10);
  belly.scale.set(0.9, 0.85, 1);
  group.add(belly);
  // Tail fan: seven flattened feathers fanned behind.
  const tail = new THREE.Group();
  for (let i = 0; i < 7; i += 1) {
    const angle = (i - 3) * 0.32;
    const feather = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 6),
      lambert(PALETTE.turkeyTail[i % PALETTE.turkeyTail.length]),
    );
    feather.scale.set(0.55, 1.5, 0.18);
    feather.position.set(Math.sin(angle) * 0.55, 0.75 + Math.cos(angle) * 0.35, 0.62);
    feather.rotation.z = -angle * 0.9;
    feather.rotation.x = -0.35;
    tail.add(feather);
  }
  group.add(tail);
  // Head, beak, wattle, eyes.
  const head = ball(0.26, PALETTE.turkeyHead, 0, 1.18, -0.5, {}, 12, 10);
  group.add(head);
  const beak = cone(0.09, 0.28, PALETTE.turkeyBeak, 0, 1.14, -0.78);
  beak.rotation.x = -Math.PI / 2;
  group.add(beak);
  const wattle = ball(0.08, PALETTE.turkeyWattle, 0, 1.0, -0.62, {}, 8, 6);
  wattle.scale.set(1, 1.6, 1);
  group.add(wattle);
  group.add(ball(0.045, '#1a1a1a', -0.11, 1.24, -0.68, {}, 6, 5));
  group.add(ball(0.045, '#1a1a1a', 0.11, 1.24, -0.68, {}, 6, 5));
  // Wings: flattened boxes that flap with the run cycle.
  const wingL = box(0.12, 0.5, 0.7, '#6e3f1e', -0.55, 0.72, 0.05);
  const wingR = box(0.12, 0.5, 0.7, '#6e3f1e', 0.55, 0.72, 0.05);
  wingL.geometry.translate(0, -0.2, 0);
  wingR.geometry.translate(0, -0.2, 0);
  wingL.position.y = 0.95;
  wingR.position.y = 0.95;
  group.add(wingL);
  group.add(wingR);
  // Legs and feet.
  const legL = cylinder(0.05, 0.05, 0.42, '#e8a33c', -0.18, 0.21, 0);
  const legR = cylinder(0.05, 0.05, 0.42, '#e8a33c', 0.18, 0.21, 0);
  group.add(legL);
  group.add(legR);
  group.add(box(0.22, 0.05, 0.34, '#e8a33c', -0.18, 0.03, -0.06));
  group.add(box(0.22, 0.05, 0.34, '#e8a33c', 0.18, 0.03, -0.06));
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd94d, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shield.position.y = 0.7;
  shield.visible = false;
  group.add(shield);
  group.add(blobShadow(0.85));
  group.userData = { wingL, wingR, legL, legR, tail, shield, body };
  return group;
}

/** The farmer: straw hat, blue overalls, pitchfork, and a lot of anger. Faces -Z. */
function buildFarmer() {
  const group = new THREE.Group();
  const legL = box(0.22, 0.85, 0.24, PALETTE.farmerOveralls, -0.18, 0.43, 0);
  const legR = box(0.22, 0.85, 0.24, PALETTE.farmerOveralls, 0.18, 0.43, 0);
  group.add(legL);
  group.add(legR);
  group.add(box(0.34, 0.5, 0.3, PALETTE.farmerShirt, 0, 1.05, 0));
  group.add(box(0.62, 0.62, 0.4, PALETTE.farmerOveralls, 0, 1.05, -0.02));
  const armL = box(0.16, 0.7, 0.18, PALETTE.farmerShirt, -0.42, 1.05, 0);
  const armR = box(0.16, 0.7, 0.18, PALETTE.farmerShirt, 0.42, 1.05, 0);
  armL.geometry.translate(0, -0.28, 0);
  armR.geometry.translate(0, -0.28, 0);
  armL.position.y = 1.32;
  armR.position.y = 1.32;
  group.add(armL);
  group.add(armR);
  group.add(ball(0.26, PALETTE.farmerSkin, 0, 1.62, 0, {}, 12, 10));
  // Straw hat: crown + wide brim.
  group.add(cylinder(0.2, 0.24, 0.22, PALETTE.farmerHat, 0, 1.86, 0, {}, 12));
  const brim = cylinder(0.46, 0.46, 0.04, PALETTE.farmerHat, 0, 1.76, 0, {}, 14);
  group.add(brim);
  group.add(ball(0.05, '#1a1a1a', -0.1, 1.66, -0.24, {}, 6, 5));
  group.add(ball(0.05, '#1a1a1a', 0.1, 1.66, -0.24, {}, 6, 5));
  // Pitchfork in the right hand, held high.
  const fork = new THREE.Group();
  fork.add(cylinder(0.035, 0.035, 1.7, '#8a6a3a', 0, 0.85, 0, {}, 8));
  for (let i = -1; i <= 1; i += 1) {
    fork.add(cylinder(0.02, 0.02, 0.4, '#c8c8c8', i * 0.12, 1.85, 0, {}, 6));
  }
  fork.position.set(0.52, 0.9, -0.1);
  fork.rotation.z = -0.25;
  group.add(fork);
  group.add(blobShadow(0.8));
  group.userData = { armL, armR, legL, legR, fork };
  return group;
}

/** One obstacle mesh group, built to the config's width/depth/height. */
function buildObstacle(type) {
  const def = OBSTACLES[type];
  const group = new THREE.Group();
  const w = def.width;
  const d = def.depth;
  const h = def.height;
  if (type === 'fence') {
    group.add(box(0.14, h, 0.14, '#7a4a22', -w / 2 + 0.1, h / 2, 0));
    group.add(box(0.14, h, 0.14, '#7a4a22', w / 2 - 0.1, h / 2, 0));
    group.add(box(w + 0.3, 0.1, 0.08, '#a06a35', 0, h * 0.72, -0.05));
    group.add(box(w + 0.3, 0.1, 0.08, '#a06a35', 0, h * 0.38, -0.05));
  } else if (type === 'haybale') {
    const bale = cylinder(0.55, 0.55, w, '#e8c85a', 0, 0.55, 0, {}, 12);
    bale.rotation.z = Math.PI / 2;
    group.add(bale);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.03, 6, 16), lambert('#c9a83c'));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(-w / 2 + 0.05, 0.55, 0);
    group.add(ring);
  } else if (type === 'mud') {
    const mud = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 14), lambert('#4a2c14'));
    mud.rotation.x = -Math.PI / 2;
    mud.scale.set(1, d / w, 1);
    mud.position.y = 0.03;
    group.add(mud);
    group.add(ball(0.16, '#5d3a1c', -0.4, 0.06, 0.3, {}, 8, 6));
    group.add(ball(0.14, '#5d3a1c', 0.45, 0.06, -0.35, {}, 8, 6));
  } else if (type === 'pumpkin') {
    const p = ball(0.48, '#e07820', 0, 0.44, 0, {}, 12, 10);
    p.scale.set(1, 0.85, 1);
    group.add(p);
    group.add(cylinder(0.06, 0.09, 0.22, '#5e7a3a', 0, 0.9, 0, {}, 8));
  } else if (type === 'crate') {
    group.add(box(w, h, d, '#a06a35', 0, h / 2, 0));
    group.add(box(w + 0.06, 0.1, d + 0.06, '#7a4a22', 0, h * 0.85, 0));
    group.add(box(w + 0.06, 0.1, d + 0.06, '#7a4a22', 0, h * 0.15, 0));
  } else if (type === 'pitchfork') {
    group.add(cylinder(0.05, 0.05, 1.4, '#8a6a3a', 0, 0.7, 0, {}, 8));
    for (let i = -1; i <= 1; i += 1) {
      group.add(cone(0.05, 0.5, '#c8c8c8', i * 0.14, 1.55, 0));
    }
  } else if (type === 'oven') {
    group.add(box(w, h, d, PALETTE.ovenBody, 0, h / 2, 0));
    const door = box(w * 0.7, h * 0.45, 0.08, '#ff9933', 0, h * 0.42, d / 2 + 0.02, { emissive: 0xcc5500, emissiveIntensity: 0.7 });
    group.add(door);
    group.add(box(0.3, 0.5, 0.3, '#2c2c34', w * 0.25, h + 0.2, -d * 0.2));
    group.add(box(w + 0.1, 0.12, d + 0.1, '#2c2c34', 0, h + 0.02, 0));
    const flame = cone(0.22, 0.5, '#ffdd55', 0, h * 0.42, d / 2 + 0.08, { emissive: 0xff8800, emissiveIntensity: 0.9 });
    flame.rotation.x = Math.PI;
    group.add(flame);
    group.userData.flame = flame;
  } else if (type === 'knife') {
    // A giant carving knife hanging from above, swinging: blade + handle.
    const pivot = new THREE.Group();
    pivot.position.y = 3.1;
    const blade = box(0.1, 2.2, 0.55, PALETTE.knifeBlade, 0, -1.15, 0, { metalness: 0.4, roughness: 0.35 });
    const handle = box(0.14, 0.7, 0.3, PALETTE.knifeHandle, 0, -2.55, 0);
    pivot.add(blade);
    pivot.add(handle);
    group.add(pivot);
    group.userData.pivot = pivot;
  } else if (type === 'pot') {
    group.add(cylinder(0.62, 0.5, 0.9, '#3c3c46', 0, 0.45, 0, {}, 14));
    group.add(cylinder(0.66, 0.66, 0.12, '#2c2c34', 0, 0.92, 0, {}, 14));
    group.add(box(0.9, 0.3, 0.3, '#e8e0d0', 0, 0.9, 0));
    const steam = cone(0.3, 0.7, '#ffffff', 0, 1.4, 0, { transparent: true, opacity: 0.35 });
    group.add(steam);
    group.userData.steam = steam;
  } else if (type === 'branch') {
    const branch = cylinder(0.12, 0.12, 2.4, '#6e4520', 0, 1.05, 0, {}, 8);
    branch.rotation.z = Math.PI / 2;
    group.add(branch);
    group.add(ball(0.4, '#5e7a3a', -0.9, 1.2, 0, {}, 8, 6));
    group.add(ball(0.35, '#6b8a42', 0.8, 1.15, 0.15, {}, 8, 6));
    group.add(ball(0.3, '#4a6a2e', 0.2, 1.25, -0.1, {}, 8, 6));
  } else if (type === 'cart') {
    group.add(box(w, 0.8, d, '#8a5a34', 0, 0.9, 0));
    group.add(box(w + 0.2, 0.12, d + 0.2, '#6e4520', 0, 1.32, 0));
    const wheelL = cylinder(0.42, 0.42, 0.12, '#3a2a18', -w / 2 - 0.04, 0.42, 0.5, {}, 12);
    const wheelR = cylinder(0.42, 0.42, 0.12, '#3a2a18', w / 2 + 0.04, 0.42, 0.5, {}, 12);
    wheelL.rotation.z = Math.PI / 2;
    wheelR.rotation.z = Math.PI / 2;
    group.add(wheelL);
    group.add(wheelR);
    group.add(ball(0.4, '#e8c85a', -0.4, 1.45, -0.3, {}, 8, 6));
    group.add(ball(0.35, '#e8c85a', 0.35, 1.45, 0.4, {}, 8, 6));
    group.userData.wheelL = wheelL;
    group.userData.wheelR = wheelR;
  }
  group.add(blobShadow(Math.max(w, d) * 0.55));
  return group;
}

/** Corn, golden corn, gravy boat, feather, haystack. */
function buildPickup(kind) {
  const group = new THREE.Group();
  if (kind === KIND_CORN || kind === KIND_GOLDEN_CORN) {
    const gold = kind === KIND_GOLDEN_CORN;
    const cob = cylinder(0.16, 0.16, 0.62, gold ? PALETTE.goldenCorn : PALETTE.corn, 0, 0, 0, gold ? { emissive: 0xaa7700, emissiveIntensity: 0.6 } : {}, 10);
    group.add(cob);
    const huskL = cone(0.12, 0.5, PALETTE.cornHusk, -0.16, -0.3, 0);
    huskL.rotation.z = 0.5;
    const huskR = cone(0.12, 0.5, PALETTE.cornHusk, 0.16, -0.3, 0);
    huskR.rotation.z = -0.5;
    group.add(huskL);
    group.add(huskR);
  } else if (kind === KIND_GRAVY) {
    group.add(box(0.55, 0.25, 0.35, PALETTE.gravy, 0, 0, 0));
    group.add(cone(0.1, 0.3, PALETTE.gravy, 0.3, 0.1, 0));
    group.add(box(0.5, 0.06, 0.3, '#fff8e8', 0, 0.14, 0));
  } else if (kind === KIND_FEATHER) {
    const f = cone(0.16, 0.7, '#ffffff', 0, 0, 0, {});
    f.scale.set(1, 1, 0.3);
    group.add(f);
  }
  return group;
}

function buildHaystack() {
  const group = new THREE.Group();
  group.add(cone(1.15, 1.1, '#e8c85a', 0, 0.55, 0));
  group.add(cone(0.85, 0.9, '#d9b84a', 0, 1.15, 0));
  group.add(cone(0.5, 0.7, '#c9a83c', 0, 1.7, 0));
  group.add(blobShadow(1.2));
  return group;
}

/** A low-poly tree: trunk + two or three cones. */
function buildTree(height, color) {
  const group = new THREE.Group();
  group.add(cylinder(0.14, 0.2, height * 0.35, '#6e4520', 0, height * 0.17, 0, {}, 8));
  group.add(cone(height * 0.32, height * 0.55, color, 0, height * 0.55, 0));
  group.add(cone(height * 0.24, height * 0.45, color, 0, height * 0.85, 0));
  return group;
}

/** The forest gate: two tall pines and a warm glow between them. */
function buildGate() {
  const group = new THREE.Group();
  const left = buildTree(7, '#2e4a22');
  left.position.set(-3.4, 0, 0);
  const right = buildTree(7, '#2e4a22');
  right.position.set(3.4, 0, 0);
  group.add(left);
  group.add(right);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 4.5),
    new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
  );
  glow.position.set(0, 2.2, 0);
  group.add(glow);
  const banner = box(5.6, 0.7, 0.15, '#a83c2a', 0, 4.6, 0);
  group.add(banner);
  return group;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = hex(ZONES[0].sky);
  scene.fog = new THREE.Fog(hex(ZONES[0].fog), 45, 150);
  const camera = new THREE.PerspectiveCamera(62, 1280 / 720, 0.1, 400);
  camera.position.set(0, 3.4, 7.8);

  const hemi = new THREE.HemisphereLight(0xfff2cc, 0x7a4a22, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe9a3, 1.6);
  sun.position.set(-18, 30, -20);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.35);
  fill.position.set(12, 8, 14);
  scene.add(fill);

  // Ground: one long plane, texture swapped + scrolled per zone.
  const groundTextures = {
    grass: groundTexture('grass'),
    wood: groundTexture('wood'),
    checker: groundTexture('checker'),
    forest: groundTexture('forest'),
  };
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 240),
    new THREE.MeshLambertMaterial({ map: groundTextures.grass }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -95);
  scene.add(ground);

  // Sun disc + clouds + far hills.
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(9, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe9a3, fog: false }),
  );
  sunDisc.position.set(-55, 38, -150);
  sunDisc.lookAt(camera.position);
  scene.add(sunDisc);
  const clouds = [];
  for (let i = 0; i < 7; i += 1) {
    const cloud = new THREE.Group();
    cloud.add(ball(2.6, PALETTE.cloud, 0, 0, 0, { transparent: true, opacity: 0.9 }, 10, 8));
    cloud.add(ball(1.9, PALETTE.cloud, 2.4, -0.3, 0.4, { transparent: true, opacity: 0.9 }, 10, 8));
    cloud.add(ball(1.7, PALETTE.cloud, -2.3, -0.4, -0.3, { transparent: true, opacity: 0.9 }, 10, 8));
    cloud.position.set(-70 + i * 22 + (i % 3) * 6, 20 + (i % 3) * 5, -120 - (i % 4) * 12);
    scene.add(cloud);
    clouds.push(cloud);
  }
  const hills = [];
  for (let i = 0; i < 5; i += 1) {
    const hill = cone(26 + (i % 3) * 10, 16 + (i % 2) * 8, i % 2 === 0 ? '#b0703a' : '#96683e', -80 + i * 38, 0, -145);
    scene.add(hill);
    hills.push(hill);
  }

  // Side scenery, recycled as the world rushes past: fences, trees, barn.
  const fencePosts = [];
  for (let i = 0; i < 28; i += 1) {
    for (const side of [-1, 1]) {
      const post = box(0.16, 1.1, 0.16, '#7a4a22', side * 5.6, 0.55, 0);
      scene.add(post);
      fencePosts.push({ mesh: post, z: -160 + i * 6, side });
    }
  }
  // Two long rails per side (offset by one length), scrolling with the world,
  // so the posts read as a fence. Each wraps by two lengths to stay covering.
  const fenceRails = [];
  for (const side of [-1, 1]) {
    for (const y of [0.5, 0.9]) {
      for (const z of [-80, -260]) {
        const rail = box(0.08, 0.08, 180, '#a06a35', side * 5.6, y, z);
        scene.add(rail);
        fenceRails.push({ mesh: rail, z, side, y });
      }
    }
  }
  const trees = [];
  const treeColors = ['#5e7a3a', '#6b8a42', '#4a6a2e', '#c96a2e'];
  for (let i = 0; i < 16; i += 1) {
    const tree = buildTree(3.5 + (i % 4), treeColors[i % treeColors.length]);
    const side = i % 2 === 0 ? -1 : 1;
    tree.position.set(side * (7.5 + (i % 5) * 2.2), 0, -155 + i * 10);
    scene.add(tree);
    trees.push({ mesh: tree, side });
  }
  const barn = new THREE.Group();
  barn.add(box(10, 5, 7, PALETTE.barnRed, 0, 2.5, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), lambert(PALETTE.barnDark));
  roof.position.y = 6.4;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.75);
  barn.add(roof);
  barn.add(box(3, 3.4, 0.2, '#5d3a1c', 0, 1.7, 3.55));
  barn.add(box(10.4, 0.3, 7.4, '#e8e0d0', 0, 5.05, 0));
  barn.position.set(-13, 0, -70);
  scene.add(barn);

  // Kitchen walls: close in on both sides while in the Kitchen zone.
  const kitchenWalls = new THREE.Group();
  for (const side of [-1, 1]) {
    kitchenWalls.add(box(0.5, 5.5, 180, '#e8d9b8', side * 6.2, 2.75, -80));
    kitchenWalls.add(box(0.6, 0.4, 180, '#8a5a34', side * 6.2, 5.5, -80));
    for (let i = 0; i < 5; i += 1) {
      kitchenWalls.add(box(0.2, 1.4, 1.6, '#3c3c46', side * 5.9, 2.8, -150 + i * 34));
    }
  }
  kitchenWalls.visible = false;
  scene.add(kitchenWalls);

  const gate = buildGate();
  gate.position.set(0, 0, -70);
  gate.visible = false;
  scene.add(gate);

  // The two actors.
  const turkey = buildTurkey();
  scene.add(turkey);
  const farmer = buildFarmer();
  scene.add(farmer);

  // Item meshes, keyed by the world's pooled item objects.
  const itemMeshes = new Map();
  function meshFor(item) {
    let mesh = itemMeshes.get(item);
    if (mesh) return mesh;
    if (item.kind === KIND_OBSTACLE) mesh = buildObstacle(item.type);
    else if (item.kind === KIND_HAYSTACK) mesh = buildHaystack();
    else mesh = buildPickup(item.kind);
    scene.add(mesh);
    itemMeshes.set(item, mesh);
    return mesh;
  }

  // HUD + screens live in the DOM.
  const el = (id) => document.getElementById(id);
  const hud = {
    score: el('hud-score'),
    distance: el('hud-distance'),
    zone: el('hud-zone'),
    hearts: el('hud-hearts'),
    best: el('hud-best'),
    combo: el('hud-combo'),
    dashFill: el('dash-fill'),
    farmerFill: el('farmer-fill'),
    farmerLabel: el('farmer-label'),
    banner: el('zone-banner'),
    taunt: el('taunt'),
    camLabel: el('cam-label'),
    hudBox: el('hud'),
    title: el('screen-title'),
    pause: el('screen-pause'),
    over: el('screen-over'),
    overTitle: el('over-title'),
    overStats: el('over-stats'),
    titleBest: el('title-best'),
    muteLabel: el('mute-label'),
  };

  let currentZone = -1;
  let orbitAngle = 0.9;
  let camPos = new THREE.Vector3(0, 3.4, 7.8);
  let camLook = new THREE.Vector3(0, 1, -8);
  let tauntIndex = 0;
  let tauntTimer = 0;
  let lastScreen = null;

  function applyZone(zoneIndex, state) {
    if (zoneIndex === currentZone) return;
    currentZone = zoneIndex;
    const zone = ZONES[zoneIndex];
    scene.background = hex(zone.sky);
    scene.fog.color = hex(zone.fog);
    ground.material.map = groundTextures[zone.ground];
    ground.material.needsUpdate = true;
    kitchenWalls.visible = zoneIndex === 2;
    sunDisc.visible = zoneIndex !== 2;
    for (const cloud of clouds) cloud.visible = zoneIndex !== 2;
    // The woods are thick with trees; the kitchen has none at all.
    for (const tree of trees) {
      tree.mesh.visible = zoneIndex !== 2;
    }
    barn.visible = zoneIndex === 0;
    if (state) {
      sun.intensity = zoneIndex === 2 ? 1.0 : 1.6;
      hemi.intensity = zoneIndex === 2 ? 0.7 : 0.95;
    }
  }

  function setScreen(screen, state, best) {
    if (screen === lastScreen) return;
    lastScreen = screen;
    hud.hudBox.classList.toggle('hidden', screen !== SCREEN_PLAY);
    hud.title.classList.toggle('hidden', screen !== SCREEN_TITLE);
    hud.pause.classList.toggle('hidden', screen !== SCREEN_PAUSED);
    hud.over.classList.toggle('hidden', screen !== SCREEN_OVER);
    if (screen === SCREEN_TITLE && hud.titleBest) {
      hud.titleBest.textContent = best > 0 ? `Best score: ${best}` : 'Your first escape starts here.';
    }
    if (screen === SCREEN_OVER && state) {
      const score = Math.floor(state.score);
      if (hud.overTitle) {
        hud.overTitle.textContent = state.escaped ? 'YOU ESCAPED!' : 'CAUGHT!';
        hud.overTitle.classList.toggle('escaped', state.escaped);
      }
      if (hud.overStats) {
        const rank = state.escaped
          ? 'Free at last — the forest gate is behind you.'
          : 'Dinner is served. Gobble was the main course.';
        hud.overStats.innerHTML = `${rank}<br>Score <b>${score}</b> · Distance <b>${Math.floor(state.distance)} m</b> · Best combo <b>${state.bestCombo}</b> · Hearts left <b>${state.hearts}</b>`;
      }
    }
  }

  function updateCamera(state, cameraMode, dt, time, snap) {
    const t = state.turkey;
    const tx = t.x;
    const ty = t.y;
    let wantPos;
    let wantLook;
    if (cameraMode === CAM_SIDE) {
      // Inside the kitchen the walls sit at x = ±6.2, so the side camera
      // must come inside the corridor instead of behind the wall.
      const sideX = state.zoneIndex === 2 ? 5.0 : 10.5;
      const sideZ = state.zoneIndex === 2 ? 3.5 : 0.5;
      wantPos = new THREE.Vector3(sideX, 2.6, sideZ);
      wantLook = new THREE.Vector3(tx, 1.0, -6);
    } else if (cameraMode === CAM_ORBIT) {
      orbitAngle += dt * 0.25;
      wantPos = new THREE.Vector3(tx + Math.sin(orbitAngle) * 8.5, 3.6 + Math.sin(orbitAngle * 0.7) * 1.2, Math.cos(orbitAngle) * 8.5);
      wantLook = new THREE.Vector3(tx, 1.0, 0);
    } else if (cameraMode === CAM_TOP) {
      wantPos = new THREE.Vector3(tx * 0.5, 15, 5.5);
      wantLook = new THREE.Vector3(tx, 0, -6);
    } else {
      const dashKick = t.dashTimer > 0 ? 1.6 : 0;
      // When the farmer closes in, pull the camera up and back so he stays
      // in frame, looming behind the turkey instead of under the lens.
      const close = Math.max(0, Math.min(1, (10 - state.farmer.gap) / 10));
      wantPos = new THREE.Vector3(tx * 0.55, 3.3 + ty * 0.25 + close * 2.2, 7.8 + dashKick + close * 4.2);
      wantLook = new THREE.Vector3(tx * 0.8, 1.0 + ty * 0.3, -9);
    }
    if (snap) {
      camPos.copy(wantPos);
      camLook.copy(wantLook);
    } else {
      const k = 1 - Math.exp(-dt * 7);
      camPos.lerp(wantPos, k);
      camLook.lerp(wantLook, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const fovTarget = t.dashTimer > 0 ? 70 : 62;
    if (Math.abs(camera.fov - fovTarget) > 0.1) {
      camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
    if (hud.camLabel) hud.camLabel.textContent = `Cam: ${CAM_NAMES[cameraMode]} (C)`;
  }

  function draw(state, screen, best, muted, opts) {
    const options = opts || {};
    const cameraMode = options.cameraMode || CAM_FOLLOW;
    const dt = options.dt || 0.016;
    const time = options.time || 0;
    applyZone(state.zoneIndex, state);
    setScreen(screen, state, best);

    const t = state.turkey;
    // Turkey pose: run cycle, jump tilt, slide crouch, hide tuck.
    turkey.position.set(t.x, t.y, 0);
    turkey.rotation.x = t.y > 0.05 ? -0.18 : t.slideTimer > 0 ? 0.35 : 0.06;
    turkey.rotation.y = (t.targetX - t.x) * -0.12;
    turkey.scale.set(1, t.slideTimer > 0 ? 0.62 : 1, 1);
    turkey.visible = !t.hidden;
    const u = turkey.userData;
    const flap = t.wingFlap > 0 ? Math.sin(time * 40) * 0.9 : Math.sin(t.runCycle * 2) * 0.35;
    u.wingL.rotation.z = 0.25 + flap;
    u.wingR.rotation.z = -0.25 - flap;
    u.legL.rotation.x = Math.sin(t.runCycle * 2) * 0.7;
    u.legR.rotation.x = -Math.sin(t.runCycle * 2) * 0.7;
    u.tail.rotation.x = t.y > 0.05 ? -0.3 : 0;
    u.shield.visible = t.shieldTimer > 0;
    u.shield.material.opacity = 0.14 + 0.08 * Math.sin(time * 6);

    // Farmer: runs a lane over, looming in from the right as the gap closes.
    const f = state.farmer;
    const caught = state.caught;
    farmer.position.set(caught ? t.x : t.x + 2.2, 0, f.z);
    farmer.rotation.y = caught ? Math.PI : 0;
    farmer.visible = screen === SCREEN_PLAY || screen === SCREEN_OVER;
    const fu = farmer.userData;
    fu.armL.rotation.x = Math.sin(f.runCycle * 2) * 0.8;
    fu.armR.rotation.x = -Math.sin(f.runCycle * 2) * 0.8;
    fu.legL.rotation.x = Math.sin(f.runCycle * 2) * 0.8;
    fu.legR.rotation.x = -Math.sin(f.runCycle * 2) * 0.8;
    fu.fork.rotation.z = -0.25 + Math.sin(f.runCycle * 2) * 0.12;

    // Items: place the mesh for every active item, hide the rest.
    for (const item of state.items) {
      const mesh = meshFor(item);
      if (!item.active) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(item.x, item.y !== undefined ? item.y : 0, item.z);
      if (item.kind === KIND_OBSTACLE) {
        if (item.type === 'pumpkin' || item.type === 'cart') {
          mesh.rotation.x = item.spin;
          if (item.type === 'cart' && mesh.userData.wheelL) {
            mesh.userData.wheelL.rotation.x = item.spin;
            mesh.userData.wheelR.rotation.x = item.spin;
          }
        } else if (item.type === 'knife' && mesh.userData.pivot) {
          mesh.userData.pivot.rotation.z = Math.sin(item.phase) * 0.45;
        } else if (item.type === 'oven' && mesh.userData.flame) {
          mesh.userData.flame.scale.y = 0.85 + 0.3 * Math.sin(time * 9 + item.phase);
        } else if (item.type === 'pot' && mesh.userData.steam) {
          mesh.userData.steam.position.y = 1.4 + 0.15 * Math.sin(time * 3 + item.phase);
        }
      } else if (item.kind === KIND_HAYSTACK) {
        // no animation
      } else {
        // Pickups bob and spin.
        mesh.position.y = (item.y || 0) + Math.sin(time * 3 + item.phase) * 0.12;
        mesh.rotation.y = time * 2 + item.phase;
      }
    }

    // Ground scrolls with the distance; scenery recycles past the camera.
    ground.material.map.offset.y = (state.distance % 10) / 10;
    for (const post of fencePosts) {
      post.z += state.speed * dt;
      if (post.z > 12) post.z -= 168;
      post.mesh.position.set(post.side * 5.6, 0.55, post.z);
      post.mesh.visible = state.zoneIndex !== 2;
    }
    for (const rail of fenceRails) {
      rail.z += state.speed * dt;
      if (rail.z > 100) rail.z -= 360;
      rail.mesh.position.set(rail.side * 5.6, rail.y, rail.z);
      rail.mesh.visible = state.zoneIndex !== 2;
    }
    for (const tree of trees) {
      tree.mesh.position.z += state.speed * dt * 0.9;
      if (tree.mesh.position.z > 12) {
        tree.mesh.position.z -= 165;
        tree.mesh.position.x = tree.side * (7.5 + Math.random() * 10);
      }
    }
    for (const cloud of clouds) {
      cloud.position.x += dt * 1.2;
      if (cloud.position.x > 90) cloud.position.x = -90;
    }
    // Forest gate approaches in the last stretch.
    const gateZ = -(ESCAPE_DISTANCE - state.distance);
    gate.visible = state.distance > ESCAPE_DISTANCE - 80 && !state.escaped;
    if (gate.visible) gate.position.set(0, 0, gateZ);

    updateCamera(state, cameraMode, dt, time, !!options.snap);
    if (hud.muteLabel) hud.muteLabel.textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';

    // HUD numbers.
    if (screen === SCREEN_PLAY && hud.score) {
      hud.score.textContent = `${Math.floor(state.score)}`;
      hud.distance.textContent = `${Math.floor(state.distance)} m / 1500 m`;
      hud.zone.textContent = state.zone.name;
      hud.hearts.textContent = '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 4 - state.hearts));
      hud.best.textContent = `Best ${best}`;
      hud.combo.textContent = state.combo > 1 ? `Combo x${state.combo}` : '';
      hud.dashFill.style.width = state.dashReady ? '100%' : `${Math.max(0, 100 - (t.dashCooldown / 5) * 100)}%`;
      const gap = Math.round(f.gap);
      hud.farmerFill.style.width = `${Math.max(0, Math.min(100, (1 - gap / 30) * 100))}%`;
      hud.farmerLabel.textContent = gap < 8 ? `FARMER ${gap}m — RUN!` : `Farmer ${gap}m behind`;
      hud.farmerLabel.classList.toggle('danger', gap < 8);
      if (state.zoneBanner > 0) {
        hud.banner.textContent = state.zone.name;
        hud.banner.classList.remove('hidden');
      } else {
        hud.banner.classList.add('hidden');
      }
    }
    if (tauntTimer > 0) {
      tauntTimer -= dt;
      if (tauntTimer <= 0) hud.taunt.classList.add('hidden');
    }

    renderer.render(scene, camera);
  }

  function showTaunt() {
    if (!hud.taunt) return;
    hud.taunt.textContent = TAUNTS[tauntIndex % TAUNTS.length];
    tauntIndex += 1;
    hud.taunt.classList.remove('hidden');
    tauntTimer = 2.2;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  resize();

  return { draw, showTaunt, resize, CAM_FOLLOW, CAM_SIDE, CAM_ORBIT, CAM_TOP };
}
