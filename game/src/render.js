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
  // Toy-plastic look: MeshStandardMaterial with a soft specular lobe, so
  // round forms catch a warm highlight from the sun instead of going flat.
  // (Lambert has no specular at all, which is why v3 read as flat low-poly.)
  return new THREE.MeshStandardMaterial({ color: hex(color), roughness: 0.55, metalness: 0.0, ...(extra || {}) });
}

/** Glossier toy plastic: beaks, feet, fruit, anything that should shine. */
function toy(color, extra) {
  return new THREE.MeshStandardMaterial({ color: hex(color), roughness: 0.3, metalness: 0.0, ...(extra || {}) });
}

/** Clearcoat plastic: the shiniest bits (beak, golden corn, gravy). */
function toyShiny(color, extra) {
  return new THREE.MeshPhysicalMaterial({ color: hex(color), roughness: 0.22, metalness: 0.0, clearcoat: 0.7, clearcoatRoughness: 0.35, ...(extra || {}) });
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
        ctx.fillStyle = (x + y) % 2 === 0 ? '#f2e3c0' : '#c97b4a';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    ctx.fillStyle = 'rgba(120,60,20,0.10)';
    ctx.fillRect(0, 0, 256, 256);
  } else if (kind === 'forest') {
    ctx.fillStyle = '#4a6a3a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = ['#5e8a4a', '#3a5e2e', '#6b9a52'][i % 3];
      ctx.beginPath();
      ctx.arc((i * 53) % 256, (i * 97) % 256, 4 + (i % 5) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fallen autumn leaves on the forest floor.
    for (let i = 0; i < 46; i += 1) {
      ctx.fillStyle = ['#d97b2e', '#e8b23c', '#c95a1e'][i % 3];
      ctx.beginPath();
      ctx.ellipse((i * 71) % 256, (i * 113) % 256, 5, 3, (i % 5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Grass: a dirt path down the middle, flowers and tufts at the sides.
    ctx.fillStyle = '#6fae4a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = ['#7fbe5a', '#5f9e3e', '#8fc86a'][i % 3];
      ctx.fillRect((i * 37) % 256, (i * 71) % 256, 5, 9);
    }
    // Little wildflowers on the grass (never on the path).
    for (let i = 0; i < 26; i += 1) {
      const fx = (i * 97) % 256;
      if (fx > 88 && fx < 168) continue;
      const fy = (i * 131) % 256;
      ctx.fillStyle = ['#f2a0c0', '#ffd94d', '#e88ab0'][i % 3];
      ctx.beginPath();
      ctx.arc(fx, fy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a7a2e';
      ctx.fillRect(fx - 1, fy + 3, 2, 5);
    }
    ctx.fillStyle = '#d9a05b';
    ctx.fillRect(96, 0, 64, 256);
    ctx.fillStyle = '#c98a4b';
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

/** The turkey: fanned tail, blue head, red wattle, flapping wings. Faces -Z.
 * v3: bigger, brighter, rounder — a toy hero, not a dark blob. Big
 * expressive eyes (white + pupil + highlight), a fat cream belly, rounded
 * wings, toes, and a snood above the beak. */
function buildTurkey() {
  const group = new THREE.Group();
  // Plump round body, warm golden-brown; big cream belly facing the camera.
  const body = ball(0.58, PALETTE.turkeyBody, 0, 0.64, 0, {}, 20, 16);
  body.scale.set(1, 0.95, 1.25);
  group.add(body);
  const belly = ball(0.42, PALETTE.turkeyBelly, 0, 0.52, -0.3, {}, 16, 12);
  belly.scale.set(0.95, 0.9, 1);
  group.add(belly);
  // Tail fan: seven flattened feathers fanned behind, bright autumn colours.
  const tail = new THREE.Group();
  for (let i = 0; i < 7; i += 1) {
    const angle = (i - 3) * 0.3;
    const feather = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      lambert(PALETTE.turkeyTail[i % PALETTE.turkeyTail.length]),
    );
    feather.scale.set(0.6, 1.55, 0.2);
    feather.position.set(Math.sin(angle) * 0.58, 0.82 + Math.cos(angle) * 0.38, 0.66);
    feather.rotation.z = -angle * 0.9;
    feather.rotation.x = -0.35;
    tail.add(feather);
    // A cream eye-spot near the tip of each feather, like a real tom.
    const spot = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 6),
      lambert('#f2d5a0'),
    );
    spot.scale.set(1, 1.6, 0.4);
    spot.position.set(Math.sin(angle) * 0.62, 1.28 + Math.cos(angle) * 0.3, 0.52);
    spot.rotation.z = -angle * 0.9;
    spot.rotation.x = -0.35;
    tail.add(spot);
  }
  group.add(tail);
  // Head, beak, wattle, snood, and big expressive Pixar eyes.
  const head = ball(0.28, PALETTE.turkeyHead, 0, 1.24, -0.52, {}, 18, 14);
  group.add(head);
  const beak = cone(0.1, 0.3, PALETTE.turkeyBeak, 0, 1.2, -0.82);
  beak.material = toyShiny(PALETTE.turkeyBeak);
  beak.rotation.x = -Math.PI / 2;
  group.add(beak);
  // Tiny white shine on the beak: toy plastic catches the light.
  const beakShine = ball(0.028, '#ffffff', -0.03, 1.26, -0.88, {}, 6, 5);
  beakShine.material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  group.add(beakShine);
  // Rosy cheeks: the Toy Story blush that makes the face read as cute.
  for (const side of [-1, 1]) {
    const cheek = ball(0.055, '#f2a0a0', side * 0.2, 1.18, -0.68, {}, 8, 6);
    cheek.scale.set(1, 0.75, 0.4);
    group.add(cheek);
  }
  // Snood: the red drop hanging over the beak.
  const snood = ball(0.06, PALETTE.turkeyWattle, 0.05, 1.14, -0.78, {}, 8, 6);
  snood.scale.set(1, 1.8, 1);
  group.add(snood);
  const wattle = ball(0.1, PALETTE.turkeyWattle, 0, 1.04, -0.66, {}, 8, 6);
  wattle.scale.set(1, 1.7, 1);
  group.add(wattle);
  // Eyes: white sclera, dark pupil, tiny white highlight — the face reads.
  for (const side of [-1, 1]) {
    group.add(ball(0.075, '#ffffff', side * 0.13, 1.32, -0.72, {}, 8, 6));
    group.add(ball(0.038, '#1a1a1a', side * 0.13, 1.32, -0.79, {}, 6, 5));
    group.add(ball(0.014, '#ffffff', side * 0.13 - 0.015, 1.335, -0.825, {}, 6, 5));
  }
  // Wings: rounded flattened spheres that flap with the run cycle.
  const wingL = ball(0.34, '#7a4520', -0.58, 0.78, 0.05, {}, 10, 8);
  const wingR = ball(0.34, '#7a4520', 0.58, 0.78, 0.05, {}, 10, 8);
  wingL.scale.set(0.35, 1, 1.9);
  wingR.scale.set(0.35, 1, 1.9);
  group.add(wingL);
  group.add(wingR);
  // Legs and three-toed feet.
  const legL = cylinder(0.055, 0.055, 0.42, '#f2a93c', -0.18, 0.21, 0);
  const legR = cylinder(0.055, 0.055, 0.42, '#f2a93c', 0.18, 0.21, 0);
  group.add(legL);
  group.add(legR);
  for (const side of [-1, 1]) {
    group.add(box(0.26, 0.05, 0.36, '#f2a93c', side * 0.18, 0.03, -0.08));
    for (let t = -1; t <= 1; t += 1) {
      const toe = box(0.07, 0.04, 0.16, '#f2a93c', side * 0.18 + t * 0.09, 0.03, -0.28);
      toe.rotation.y = t * 0.35;
      group.add(toe);
    }
  }
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd94d, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shield.position.y = 0.7;
  shield.visible = false;
  group.add(shield);
  // No blob shadow any more: the sun's real shadow map grounds the turkey
  // now, and a fake disc under it would double-darken the contact patch.
  // Every solid mesh casts; the transparent shield must not.
  group.traverse((m) => { if (m.isMesh && m !== shield) m.castShadow = true; });
  group.scale.set(1.15, 1.15, 1.15);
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
  // Round toy belly instead of a sharp box: a scaled sphere reads as a
  // plush Toy Story farmer, and it meets the arms without hard corners.
  const belly = ball(0.34, PALETTE.farmerOveralls, 0, 1.05, -0.02, {}, 16, 12);
  belly.scale.set(1, 0.95, 0.68);
  group.add(belly);
  const armL = box(0.16, 0.7, 0.18, PALETTE.farmerShirt, -0.42, 1.05, 0);
  const armR = box(0.16, 0.7, 0.18, PALETTE.farmerShirt, 0.42, 1.05, 0);
  armL.geometry.translate(0, -0.28, 0);
  armR.geometry.translate(0, -0.28, 0);
  armL.position.y = 1.32;
  armR.position.y = 1.32;
  group.add(armL);
  group.add(armR);
  group.add(ball(0.26, PALETTE.farmerSkin, 0, 1.62, 0, {}, 12, 10));
  // Angry face: big white eyes with pupils, heavy eyebrows angled down,
  // a bushy moustache and an open shouting mouth.
  for (const side of [-1, 1]) {
    group.add(ball(0.07, '#ffffff', side * 0.1, 1.68, -0.22, {}, 8, 6));
    group.add(ball(0.035, '#1a1a1a', side * 0.1, 1.68, -0.28, {}, 6, 5));
    const brow = box(0.16, 0.05, 0.05, '#5d3a1c', side * 0.1, 1.78, -0.22);
    brow.rotation.z = side * -0.5;
    group.add(brow);
  }
  group.add(box(0.3, 0.07, 0.06, '#8a5a34', 0, 1.52, -0.24));
  group.add(box(0.14, 0.1, 0.06, '#7a2a1a', 0, 1.44, -0.24));
  // Straw hat: crown + wide brim.
  group.add(cylinder(0.2, 0.24, 0.22, PALETTE.farmerHat, 0, 1.86, 0, {}, 12));
  const brim = cylinder(0.52, 0.52, 0.04, PALETTE.farmerHat, 0, 1.76, 0, {}, 14);
  group.add(brim);
  // Red neckerchief: the one thing that reads from behind while he chases.
  group.add(box(0.34, 0.12, 0.1, '#c94a2e', 0, 1.42, 0.16));
  group.add(cone(0.09, 0.22, '#c94a2e', 0, 1.32, 0.18));
  // Back pocket patch, so the overalls read from behind too.
  group.add(box(0.2, 0.22, 0.04, '#2c4a72', -0.14, 0.95, 0.21));
  group.add(box(0.2, 0.22, 0.04, '#2c4a72', 0.14, 0.95, 0.21));
  // (Eyes, brows, moustache and mouth are built above, at the head.)
  // Pitchfork in the LEFT hand, tucked close and angled toward the turkey,
  // so the tines stay inside the frame instead of stabbing past the fence.
  const fork = new THREE.Group();
  fork.add(cylinder(0.035, 0.035, 1.7, '#8a6a3a', 0, 0.85, 0, {}, 8));
  for (let i = -1; i <= 1; i += 1) {
    fork.add(cylinder(0.02, 0.02, 0.4, '#d9a83c', i * 0.12, 1.85, 0, {}, 6));
  }
  fork.position.set(-0.44, 0.9, -0.1);
  fork.rotation.z = 0.08;
  group.add(fork);
  // Real shadows replace the fake disc, same as the turkey.
  group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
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
    const p = ball(0.48, '#f07820', 0, 0.44, 0, {}, 14, 12);
    p.scale.set(1, 0.85, 1);
    group.add(p);
    // Ribs around the pumpkin, so it reads as a pumpkin, not a ball.
    for (let i = 0; i < 3; i += 1) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.025, 6, 20), lambert('#d95a10'));
      rib.rotation.y = (i * Math.PI) / 3;
      rib.scale.set(1, 0.85, 1);
      rib.position.y = 0.44;
      group.add(rib);
    }
    group.add(cylinder(0.06, 0.09, 0.22, '#5e7a3a', 0, 0.9, 0, {}, 8));
  } else if (type === 'crate') {
    group.add(box(w, h, d, '#a06a35', 0, h / 2, 0));
    group.add(box(w + 0.06, 0.1, d + 0.06, '#7a4a22', 0, h * 0.85, 0));
    group.add(box(w + 0.06, 0.1, d + 0.06, '#7a4a22', 0, h * 0.15, 0));
  } else if (type === 'pitchfork') {
    group.add(cylinder(0.05, 0.05, 1.4, '#8a6a3a', 0, 0.7, 0, {}, 8));
    for (let i = -1; i <= 1; i += 1) {
      group.add(cone(0.05, 0.5, '#d9a83c', i * 0.14, 1.55, 0));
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
  // Real shadows for solid obstacles (the flat mud disc casts nothing
  // visible, so it is simply included); the blob disc stays as a contact
  // shadow so the obstacle never floats.
  group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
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

/** A vertical gradient sky texture: warm horizon fading into a soft top. */
function skyTexture(top, horizon) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.55, horizon);
  grad.addColorStop(1, horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A soft radial glow for the sun. */
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 244, 200, 1)');
  grad.addColorStop(0.35, 'rgba(255, 220, 130, 0.75)');
  grad.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A toy tree, Pixar style: a stubby trunk and three stacked round canopy
 * blobs, the top one a touch lighter so the crown reads in the sun. */
function buildTree(height, color) {
  const group = new THREE.Group();
  const base = new THREE.Color(color);
  const light = base.clone().offsetHSL(0, 0.02, 0.09);
  const mid = base.clone().offsetHSL(0, 0.01, 0.04);
  group.add(cylinder(0.16, 0.24, height * 0.38, '#7a4a26', 0, height * 0.19, 0, {}, 8));
  const blob1 = ball(height * 0.3, '#' + base.getHexString(), 0, height * 0.55, 0, {}, 10, 8);
  blob1.scale.set(1, 0.85, 1);
  blob1.castShadow = true;
  group.add(blob1);
  const blob2 = ball(height * 0.24, '#' + mid.getHexString(), 0.1, height * 0.8, 0, {}, 10, 8);
  blob2.scale.set(1, 0.9, 1);
  group.add(blob2);
  const blob3 = ball(height * 0.17, '#' + light.getHexString(), -0.06, height * 1.0, 0, {}, 10, 8);
  group.add(blob3);
  // A soft shadow disc grounds the tree, or it floats over the grass.
  group.add(blobShadow(height * 0.3));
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
  // Filmic tone mapping: the warm rolloff that makes Toy Story frames feel
  // like film instead of flat computer graphics. Exposure tuned so the
  // sunlit dirt stays bright without blowing out the cream belly.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Soft real shadows from the key light only. 1024px over a tight frustum
  // around the play strip: crisp enough to ground the turkey, cheap enough
  // to keep the scene light on a real GPU.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = hex(ZONES[0].sky);
  scene.fog = new THREE.Fog(hex(ZONES[0].fog), 55, 175);
  const camera = new THREE.PerspectiveCamera(62, 1280 / 720, 0.1, 400);
  camera.position.set(0, 3.4, 7.8);

  const hemi = new THREE.HemisphereLight(0xfff2cc, 0x7a4a22, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe9a3, 1.9);
  sun.position.set(-18, 30, -20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 100;
  sun.shadow.bias = -0.0005;
  sun.target.position.set(0, 0, -5);
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.45);
  fill.position.set(12, 8, 14);
  scene.add(fill);
  // Cool rim light from behind the camera side: it separates the warm
  // turkey and farmer from the warm sky, the way a Toy Story key/rim pair
  // separates a character from its background.
  const rim = new THREE.DirectionalLight(0xa8c4ff, 1.0);
  rim.position.set(8, 12, 20);
  scene.add(rim);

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
  ground.receiveShadow = true;
  scene.add(ground);

  // Sky dome: a big gradient shell, one warm gradient per zone, so the sky
  // is never a flat colour. Vertex colours, not a texture: a full-screen
  // texture sample is the slowest thing in a software renderer, while
  // interpolated vertex colours cost almost nothing on any hardware.
  // Repainted in applyZone.
  const skyGeo = new THREE.SphereGeometry(190, 16, 12);
  const skyColors = new Float32Array(skyGeo.attributes.position.count * 3);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyDome = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  skyDome.position.set(0, 0, -40);
  scene.add(skyDome);
  const skyTop = new THREE.Color();
  const skyHorizon = new THREE.Color();
  function paintSky(zone) {
    skyTop.copy(hex(zone.sky)).offsetHSL(0, 0.05, 0.12);
    skyHorizon.copy(hex(zone.fog)).offsetHSL(0, 0.02, 0.06);
    const pos = skyGeo.attributes.position;
    const col = skyGeo.attributes.color;
    for (let i = 0; i < pos.count; i += 1) {
      const t = Math.max(0, Math.min(1, (pos.getY(i) / 190) * 0.5 + 0.5));
      const k = t * t * (3 - 2 * t);
      col.setXYZ(i,
        skyHorizon.r + (skyTop.r - skyHorizon.r) * k,
        skyHorizon.g + (skyTop.g - skyHorizon.g) * k,
        skyHorizon.b + (skyTop.b - skyHorizon.b) * k);
    }
    col.needsUpdate = true;
  }
  paintSky(ZONES[0]);

  // Sun: a soft glowing disc with a halo, not a flat circle.
  const sunGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  sunGlow.position.set(-55, 38, -150);
  sunGlow.lookAt(camera.position);
  scene.add(sunGlow);
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(5.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false }),
  );
  // Brighter than 1.0 per channel, so ACES keeps it a glowing sun instead
  // of a flat grey disc.
  sunDisc.material.color.setRGB(2.5, 2.3, 1.7);
  sunDisc.position.set(-55, 38, -149);
  sunDisc.lookAt(camera.position);
  scene.add(sunDisc);
  const clouds = [];
  for (let i = 0; i < 8; i += 1) {
    const cloud = new THREE.Group();
    cloud.add(ball(3.4, PALETTE.cloud, 0, 0, 0, { transparent: true, opacity: 0.95 }, 8, 6));
    cloud.add(ball(2.5, PALETTE.cloud, 3.1, -0.4, 0.5, { transparent: true, opacity: 0.95 }, 8, 6));
    cloud.add(ball(2.2, PALETTE.cloud, -3.0, -0.5, -0.4, { transparent: true, opacity: 0.95 }, 8, 6));
    cloud.add(ball(1.8, PALETTE.cloud, 0.6, 1.1, 0.3, { transparent: true, opacity: 0.95 }, 8, 6));
    cloud.position.set(-70 + i * 20 + (i % 3) * 6, 20 + (i % 3) * 5, -120 - (i % 4) * 12);
    scene.add(cloud);
    clouds.push(cloud);
  }
  const hills = [];
  for (let i = 0; i < 5; i += 1) {
    const hill = ball(26 + (i % 3) * 10, i % 2 === 0 ? '#b0703a' : '#96683e', -80 + i * 38, 0, -145, {}, 16, 12);
    hill.scale.set(1, 0.24, 1);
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
  barn.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  scene.add(barn);

  // Kitchen walls: close in on both sides while in the Kitchen zone.
  const kitchenWalls = new THREE.Group();
  for (const side of [-1, 1]) {
    kitchenWalls.add(box(0.5, 5.5, 180, '#e8d9b8', side * 6.2, 2.75, -80));
    kitchenWalls.add(box(0.6, 0.4, 180, '#8a5a34', side * 6.2, 5.5, -80));
    // Warm wainscot along the bottom of each wall.
    kitchenWalls.add(box(0.56, 1.1, 180, '#a06a35', side * 6.18, 0.55, -80));
    for (let i = 0; i < 5; i += 1) {
      kitchenWalls.add(box(0.2, 2.0, 2.2, '#ffb347', side * 5.9, 2.8, -150 + i * 34, { emissive: 0xcc7722, emissiveIntensity: 0.7 }));
    }
    // Kitchen set dressing: the walls were bare, so the zone read as a
    // corridor. Hanging pots, a shelf of jars and a wall clock, placed
    // between the windows, make it read as a kitchen at a glance.
    const propZ = [-133, -99, -65, -31, 3];
    for (let p = 0; p < propZ.length; p += 1) {
      const z = propZ[p];
      const x = side * 5.82;
      if (p % 2 === 0) {
        // Hanging pot: dark body + a little handle, swaying slightly.
        kitchenWalls.add(cylinder(0.28, 0.24, 0.32, '#3c3c46', x, 3.1, z, {}, 12));
        kitchenWalls.add(box(0.06, 0.22, 0.06, '#3c3c46', x, 3.35, z));
      } else if (p === 1) {
        // Shelf with three jars.
        kitchenWalls.add(box(0.3, 0.06, 2.2, '#8a5a34', x, 2.6, z));
        const jarColors = ['#c94a2e', '#7fae4e', '#e8b23c'];
        for (let j = 0; j < 3; j += 1) {
          kitchenWalls.add(cylinder(0.12, 0.12, 0.3, jarColors[j], x, 2.78, z - 0.7 + j * 0.7, {}, 8));
        }
      } else {
        // Round wall clock: white face, two hands.
        const face = cylinder(0.45, 0.45, 0.08, '#fff6e0', x, 3.8, z, {}, 16);
        face.rotation.z = Math.PI / 2;
        kitchenWalls.add(face);
        const handH = box(0.05, 0.3, 0.04, '#2c2c34', x - side * 0.06, 3.85, z);
        handH.rotation.x = 0.5;
        kitchenWalls.add(handH);
        const handM = box(0.04, 0.38, 0.04, '#2c2c34', x - side * 0.06, 3.8, z + 0.08);
        handM.rotation.x = -0.9;
        kitchenWalls.add(handM);
      }
    }
  }
  // BIG props on the far (left) wall, right in the side camera's line of
  // sight (the camera sits at x +5 looking -x/-z, so the left wall near
  // z -14..4 fills the frame). Small far props do not read; these do.
  const lx = -5.82;
  const bigClock = cylinder(0.9, 0.9, 0.1, '#fff6e0', lx, 3.6, -22, {}, 20);
  bigClock.rotation.z = Math.PI / 2;
  kitchenWalls.add(bigClock);
  const bigHandH = box(0.09, 0.55, 0.05, '#2c2c34', lx + 0.08, 3.72, -22);
  bigHandH.rotation.x = 0.5;
  kitchenWalls.add(bigHandH);
  const bigHandM = box(0.07, 0.7, 0.05, '#2c2c34', lx + 0.08, 3.6, -21.85);
  bigHandM.rotation.x = -0.9;
  kitchenWalls.add(bigHandM);
  for (const z of [-2, -14]) {
    kitchenWalls.add(cylinder(0.5, 0.42, 0.55, '#3c3c46', lx, 2.9, z, {}, 14));
    kitchenWalls.add(box(0.08, 0.35, 0.08, '#3c3c46', lx, 3.3, z));
    kitchenWalls.add(cylinder(0.54, 0.54, 0.08, '#2c2c34', lx, 3.18, z, {}, 14));
  }
  kitchenWalls.add(box(0.35, 0.08, 3.2, '#8a5a34', lx, 2.4, 4));
  const bigJars = ['#c94a2e', '#7fae4e', '#e8b23c', '#5b9bd5'];
  for (let j = 0; j < 4; j += 1) {
    kitchenWalls.add(cylinder(0.24, 0.24, 0.55, bigJars[j], lx, 2.72, 2.8 + j * 0.8, {}, 10));
  }
  // A long countertop along the far (left) wall: the one piece of furniture
  // that makes a room read as a kitchen at a glance. Stove, sink, cutting
  // board and tomatoes on top; cabinet doors on the front face.
  kitchenWalls.add(box(0.9, 1.0, 48, '#8a5a34', -5.45, 0.5, -16));
  kitchenWalls.add(box(1.0, 0.08, 48.5, '#d9b98a', -5.45, 1.04, -16));
  for (let i = 0; i < 6; i += 1) {
    kitchenWalls.add(box(0.04, 0.7, 1.8, '#a06a35', -4.98, 0.5, -36 + i * 8));
  }
  // Stove: dark top, four burners, a pot on one of them.
  kitchenWalls.add(box(0.8, 0.12, 2.4, '#2c2c34', -5.45, 1.14, -12));
  for (const bx of [-5.65, -5.25]) {
    for (const bz of [-12.7, -11.3]) {
      kitchenWalls.add(cylinder(0.16, 0.16, 0.04, '#1a1a1a', bx, 1.22, bz, {}, 10));
    }
  }
  kitchenWalls.add(cylinder(0.3, 0.26, 0.35, '#3c3c46', -5.45, 1.4, -11.3, {}, 12));
  // Sink with a faucet.
  kitchenWalls.add(box(0.7, 0.2, 1.8, '#c8ccd4', -5.45, 1.15, 2));
  kitchenWalls.add(cylinder(0.04, 0.04, 0.5, '#c8ccd4', -5.75, 1.4, 2, {}, 6));
  kitchenWalls.add(box(0.04, 0.04, 0.4, '#c8ccd4', -5.55, 1.62, 2));
  // Cutting board with a tomato and a lime.
  kitchenWalls.add(box(0.5, 0.04, 0.8, '#d9b98a', -5.45, 1.1, -22));
  kitchenWalls.add(ball(0.12, '#c94a2e', -5.45, 1.2, -22, {}, 10, 8));
  kitchenWalls.add(ball(0.1, '#7fae4e', -5.2, 1.18, -21.7, {}, 10, 8));
  // A wooden rail with hooks, so the hanging pots are visibly hung on
  // something instead of floating on the wall.
  kitchenWalls.add(box(0.08, 0.08, 14, '#6e4520', -5.8, 3.5, -8));
  for (const z of [-2, -14]) {
    kitchenWalls.add(box(0.04, 0.35, 0.04, '#3c3c46', -5.8, 3.32, z));
  }
  // Cross beams under the ceiling: the flat dark slab reads as a ceiling
  // once it has beams, instead of a void.
  for (const z of [-10, -40, -70, -100, -130]) {
    kitchenWalls.add(box(13, 0.3, 0.6, '#6e4520', 0, 5.45, z));
  }
  // A big stove unit on the near (right) wall, close to the side camera:
  // the one object large enough to read as "kitchen" at a glance, with
  // burners, a pot, and a warm glowing window beside it.
  kitchenWalls.add(box(0.9, 1.1, 3.0, '#3c3c46', 5.5, 0.55, -12));
  kitchenWalls.add(box(1.0, 0.08, 3.1, '#2c2c34', 5.5, 1.14, -12));
  for (const bz of [-13, -11]) {
    kitchenWalls.add(cylinder(0.2, 0.2, 0.05, '#1a1a1a', 5.5, 1.2, bz, {}, 10));
  }
  kitchenWalls.add(cylinder(0.34, 0.3, 0.4, '#3c3c46', 5.5, 1.42, -11, {}, 12));
  kitchenWalls.add(box(0.2, 2.4, 2.4, '#ffb347', 5.9, 2.8, -20, { emissive: 0xcc7722, emissiveIntensity: 0.9 }));
  // A warm ceiling over the corridor: without it the top of the frame is
  // open sky, which reads as a hallway, not a room. It does not cast
  // shadows, so the sun still lights the floor.
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 180),
    new THREE.MeshLambertMaterial({ color: 0xe8d9b8 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 5.6, -80);
  kitchenWalls.add(ceiling);
  // Hanging lamps down the middle of the kitchen, glowing warm.
  for (let i = 0; i < 5; i += 1) {
    const z = -150 + i * 34;
    kitchenWalls.add(cylinder(0.03, 0.03, 1.4, '#3c3c46', 0, 4.9, z, {}, 6));
    kitchenWalls.add(cone(0.5, 0.55, '#c94a2e', 0, 4.15, z, { emissive: 0x881100, emissiveIntensity: 0.6 }));
    kitchenWalls.add(ball(0.16, '#ffe9a3', 0, 3.9, z, { emissive: 0xffcc55, emissiveIntensity: 1.5 }, 10, 8));
  }
  kitchenWalls.visible = false;
  kitchenWalls.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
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
  // Squash-and-stretch state: landing squash timer + previous turkey height.
  let prevTurkeyY = 0;
  let squashTimer = 0;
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
    paintSky(zone);
    ground.material.map = groundTextures[zone.ground];
    ground.material.needsUpdate = true;
    kitchenWalls.visible = zoneIndex === 2;
    sunDisc.visible = zoneIndex !== 2;
    sunGlow.visible = zoneIndex !== 2;
    for (const cloud of clouds) cloud.visible = zoneIndex !== 2;
    // The woods are thick with trees; the kitchen has none at all.
    for (const tree of trees) {
      tree.mesh.visible = zoneIndex !== 2;
    }
    barn.visible = zoneIndex === 0;
    if (state) {
      // Kitchen keeps more sun/hemi than v3: Standard materials need the
      // light, and the lamps alone cannot carry the corridor.
      sun.intensity = zoneIndex === 2 ? 1.5 : 1.9;
      hemi.intensity = zoneIndex === 2 ? 1.0 : 0.95;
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
      // (v3 cropped him at the frame bottom; the extra pull keeps his hat
      // and pitchfork inside the shot.)
      const close = Math.max(0, Math.min(1, (10 - state.farmer.gap) / 10));
      wantPos = new THREE.Vector3(tx * 0.55, 3.0 + ty * 0.25 + close * 3.0, 6.9 + dashKick + close * 5.4);
      wantLook = new THREE.Vector3(tx * 0.8, 1.15 + ty * 0.3, -9);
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
    // Squash and stretch, Toy Story style: a quick squash on landing, a
    // slight stretch while rising. Cheap, and it sells the turkey as soft.
    if (prevTurkeyY > 0.05 && t.y <= 0.05) squashTimer = 0.14;
    prevTurkeyY = t.y;
    if (squashTimer > 0) squashTimer -= dt;
    const squashY = squashTimer > 0 ? 0.82 : t.vy > 2 ? 1.06 : 1;
    const squashXZ = squashTimer > 0 ? 1.1 : t.vy > 2 ? 0.96 : 1;
    turkey.scale.set(squashXZ, t.slideTimer > 0 ? 0.62 : squashY, squashXZ);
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
