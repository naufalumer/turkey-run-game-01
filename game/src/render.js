// Everything the player sees, drawn on one canvas with plain 2D shapes: the
// turkey, the farmer, the farmyard, the barn, the kitchen, the HUD and the
// screens. All art is original and drawn here in code; no images are loaded.
// The renderer scales a fixed 1280x720 logical field to the canvas, so the game
// looks the same at any window size.
import { ESCAPE_DISTANCE, FIELD, HEARTS, PALETTE, FONT, START_GAP } from './config.js';
import { KIND_CORN, KIND_FEATHER, KIND_GOLDEN_CORN, KIND_GRAVY, KIND_HAYSTACK, KIND_OBSTACLE } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = { x: 1, y: 1 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    scale.x = canvas.width / FIELD.width;
    scale.y = canvas.height / FIELD.height;
  }

  function drawSky(state, zoneIndex) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    if (zoneIndex === 2) {
      // Inside the kitchen: warm walls instead of sky.
      g.addColorStop(0, PALETTE.kitchenWall);
      g.addColorStop(1, '#d9c49a');
    } else {
      g.addColorStop(0, PALETTE.skyTop);
      g.addColorStop(0.55, PALETTE.skyMid);
      g.addColorStop(1, PALETTE.skyLow);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    if (zoneIndex !== 2) {
      ctx.fillStyle = PALETTE.sun;
      ctx.beginPath();
      ctx.arc(1120, 96, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 233, 163, 0.35)';
      ctx.beginPath();
      ctx.arc(1120, 96, 66, 0, Math.PI * 2);
      ctx.fill();
      for (const cloud of state.clouds) {
        ctx.fillStyle = PALETTE.cloud;
        ctx.beginPath();
        ctx.ellipse(cloud.x, cloud.y, cloud.size, cloud.size * 0.38, 0, 0, Math.PI * 2);
        ctx.ellipse(cloud.x + cloud.size * 0.6, cloud.y + 8, cloud.size * 0.6, cloud.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.farHill;
      for (const hill of state.hills) {
        ctx.beginPath();
        ctx.ellipse(hill.x, FIELD.groundY + 6, hill.size, 74, 0, Math.PI, 0);
        ctx.fill();
      }
    } else {
      // Kitchen window with the farm outside, and a checked floor line.
      ctx.fillStyle = '#7fae6e';
      ctx.fillRect(88, 90, 260, 190);
      ctx.fillStyle = '#cfe8a8';
      ctx.fillRect(88, 90, 260, 190);
      ctx.fillStyle = '#7fae6e';
      ctx.beginPath();
      ctx.ellipse(200, 250, 120, 40, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#8a5a34';
      ctx.lineWidth = 10;
      ctx.strokeRect(88, 90, 260, 190);
      ctx.beginPath();
      ctx.moveTo(218, 90);
      ctx.lineTo(218, 280);
      ctx.moveTo(88, 185);
      ctx.lineTo(348, 185);
      ctx.stroke();
    }
  }

  function drawGround(state, zoneIndex) {
    if (zoneIndex === 2) {
      ctx.fillStyle = PALETTE.kitchenFloor;
      ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
      ctx.fillStyle = '#a06a3e';
      for (let x = 0; x < FIELD.width; x += 96) {
        ctx.fillRect(x, FIELD.groundY, 3, FIELD.height - FIELD.groundY);
      }
      return;
    }
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 10);
    ctx.fillStyle = PALETTE.grass;
    for (let x = (state.distance * 42 % 64); x < FIELD.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, FIELD.groundY);
      ctx.lineTo(x + 8, FIELD.groundY - 12);
      ctx.lineTo(x + 16, FIELD.groundY);
      ctx.fill();
    }
    if (zoneIndex === 1) {
      // Barn wall and beams behind the run.
      ctx.fillStyle = PALETTE.barnRed;
      ctx.fillRect(0, 150, FIELD.width, FIELD.groundY - 150);
      ctx.fillStyle = PALETTE.barnDark;
      for (let x = 0; x < FIELD.width; x += 140) ctx.fillRect(x, 150, 14, FIELD.groundY - 150);
      ctx.fillStyle = '#f7e3b0';
      ctx.beginPath();
      ctx.arc(640, 300, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.barnDark;
      ctx.beginPath();
      ctx.arc(640, 300, 70, 0, Math.PI);
      ctx.fill();
    }
  }

  function drawTurkey(state) {
    const t = state.turkey;
    if (t.hidden) return; // tucked inside the haystack: only a tail feather shows
    const sliding = t.slideTimer > 0 && t.y >= FIELD.groundY - t.height - 0.5;
    const x = t.x;
    const y = t.y;
    const bob = Math.sin(state.elapsed * 14) * (t.y >= FIELD.groundY - t.height - 0.5 ? 2 : 0);
    const blink = t.mercy > 0 && Math.floor(state.elapsed * 12) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.35;
    ctx.translate(x, y + bob);
    if (sliding) ctx.translate(0, t.height - 30);
    const bodyH = sliding ? 30 : 62;
    // Tail fan.
    ctx.fillStyle = PALETTE.turkeyTail[0];
    for (let i = -2; i <= 2; i += 1) {
      ctx.save();
      ctx.translate(16, 26);
      ctx.rotate(i * 0.38);
      ctx.fillStyle = PALETTE.turkeyTail[i + 2] || PALETTE.turkeyTail[2];
      ctx.beginPath();
      ctx.ellipse(-16, -22, 9, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Body.
    ctx.fillStyle = PALETTE.turkeyBody;
    ctx.beginPath();
    ctx.ellipse(34, bodyH - 18, 30, sliding ? 15 : 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.turkeyBelly;
    ctx.beginPath();
    ctx.ellipse(42, bodyH - 12, 16, sliding ? 9 : 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wing, flapping on a jump.
    const flap = t.wingFlap > 0 ? -0.9 : Math.sin(state.elapsed * 14) * 0.25;
    ctx.save();
    ctx.translate(30, bodyH - 22);
    ctx.rotate(flap);
    ctx.fillStyle = '#6e3f22';
    ctx.beginPath();
    ctx.ellipse(-8, 0, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Legs, running.
    const run = Math.sin(state.elapsed * 16) * 8;
    ctx.strokeStyle = '#e8a33c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, bodyH - 4);
    ctx.lineTo(24 + run, bodyH + 8);
    ctx.moveTo(42, bodyH - 4);
    ctx.lineTo(46 - run, bodyH + 8);
    ctx.stroke();
    // Neck and head.
    ctx.fillStyle = PALETTE.turkeyHead;
    ctx.beginPath();
    ctx.ellipse(58, bodyH - 44, 8, 16, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(62, bodyH - 56, 11, 0, Math.PI * 2);
    ctx.fill();
    // Beak, wattle, eye.
    ctx.fillStyle = PALETTE.turkeyBeak;
    ctx.beginPath();
    ctx.moveTo(70, bodyH - 58);
    ctx.lineTo(82, bodyH - 54);
    ctx.lineTo(70, bodyH - 50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.turkeyWattle;
    ctx.beginPath();
    ctx.ellipse(66, bodyH - 46, 4, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(65, bodyH - 59, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(66, bodyH - 60, 1, 0, Math.PI * 2);
    ctx.fill();
    // Gravy shield shimmer.
    if (t.shieldTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(34, bodyH - 28, 46, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFarmer(state) {
    const f = state.farmer;
    // The farmer runs in from the left edge: at a full gap he is already
    // peeking in with his spoon, and as the gap closes he looms right behind
    // the turkey.
    const x = 130 - f.gap * 4 + Math.sin(f.runCycle) * 3;
    const y = FIELD.groundY;
    const legSwing = Math.sin(f.runCycle) * 14;
    ctx.save();
    ctx.translate(x, y);
    // Legs.
    ctx.strokeStyle = PALETTE.farmerOveralls;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(-8 + legSwing, 0);
    ctx.moveTo(0, -52);
    ctx.lineTo(10 - legSwing, 0);
    ctx.stroke();
    // Body: overalls and shirt.
    ctx.fillStyle = PALETTE.farmerShirt;
    roundRect(ctx, -22, -108, 46, 58, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.farmerOveralls;
    ctx.fillRect(-20, -72, 42, 22);
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(-20, -72, 42, 5);
    // Arms pumping, one waving a wooden spoon.
    ctx.strokeStyle = PALETTE.farmerShirt;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-18, -96);
    ctx.lineTo(-34, -70 + legSwing * 0.5);
    ctx.moveTo(20, -96);
    ctx.lineTo(38, -76 - legSwing * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(38, -76 - legSwing * 0.5);
    ctx.lineTo(52, -96 - legSwing * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#d9c9a8';
    ctx.beginPath();
    ctx.ellipse(54, -100 - legSwing * 0.5, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, hat, moustache, angry brows when close.
    ctx.fillStyle = PALETTE.farmerSkin;
    ctx.beginPath();
    ctx.arc(2, -126, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.farmerHat;
    ctx.beginPath();
    ctx.ellipse(2, -138, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-12, -156, 28, 20);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-10, -140, 24, 4);
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -120);
    ctx.lineTo(10, -120);
    ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(-3, -130, 2.2, 0, Math.PI * 2);
    ctx.arc(8, -130, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (f.gap < 10) {
      ctx.strokeStyle = '#7e2c1e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-7, -136);
      ctx.lineTo(1, -133);
      ctx.moveTo(12, -136);
      ctx.lineTo(4, -133);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawObstacle(item, time) {
    const x = item.x;
    const y = item.y;
    ctx.save();
    if (item.type === 'fence') {
      ctx.fillStyle = '#8a5a34';
      ctx.fillRect(x, y + 8, 6, item.height - 8);
      ctx.fillRect(x + item.width - 6, y + 8, 6, item.height - 8);
      ctx.fillStyle = '#a06a35';
      ctx.fillRect(x - 4, y + 14, item.width + 8, 10);
      ctx.fillRect(x - 4, y + 40, item.width + 8, 10);
    } else if (item.type === 'haybale') {
      ctx.fillStyle = '#d9a83c';
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a87c22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + item.height / 2, item.width / 2 - 8, item.height / 2 - 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 12);
      ctx.lineTo(x + item.width - 8, y + item.height - 12);
      ctx.moveTo(x + item.width - 8, y + 12);
      ctx.lineTo(x + 8, y + item.height - 12);
      ctx.stroke();
    } else if (item.type === 'mud') {
      ctx.fillStyle = '#5a3a1e';
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + item.height / 2, item.width / 2, item.height / 2 + 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.beginPath();
      ctx.ellipse(x + item.width * 0.3, y + 6, 16, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(x + item.width * 0.7, y + 8, 20, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('MUD!', x + item.width / 2, y - 8);
    } else if (item.type === 'pumpkin') {
      ctx.fillStyle = '#e8762a';
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b85a1a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + item.height / 2, item.width / 4, item.height / 2 - 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3a6e2a';
      ctx.fillRect(x + item.width / 2 - 3, y - 8, 6, 12);
      ctx.fillStyle = '#1c1c1c';
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 22);
      ctx.lineTo(x + 22, y + 30);
      ctx.lineTo(x + 14, y + 30);
      ctx.closePath();
      ctx.moveTo(x + 42, y + 22);
      ctx.lineTo(x + 34, y + 30);
      ctx.lineTo(x + 42, y + 30);
      ctx.closePath();
      ctx.fill();
    } else if (item.type === 'crate') {
      ctx.fillStyle = '#a8763e';
      ctx.fillRect(x, y, item.width, item.height);
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, y + 2, item.width - 4, item.height - 4);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + item.width, y + item.height);
      ctx.moveTo(x + item.width, y);
      ctx.lineTo(x, y + item.height);
      ctx.stroke();
    } else if (item.type === 'pitchfork') {
      ctx.strokeStyle = '#8a8f96';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + 15, y + item.height);
      ctx.lineTo(x + 15, y + 26);
      ctx.stroke();
      ctx.lineWidth = 4;
      for (const px of [4, 15, 26]) {
        ctx.beginPath();
        ctx.moveTo(x + px, y + 26);
        ctx.lineTo(x + px, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 28);
      ctx.lineTo(x + 28, y + 28);
      ctx.stroke();
      ctx.strokeStyle = '#8a5a34';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x + 15, y + 26);
      ctx.lineTo(x + 15, y + item.height);
      ctx.stroke();
    } else if (item.type === 'oven') {
      ctx.fillStyle = PALETTE.ovenBody;
      roundRect(ctx, x, y, item.width, item.height, 8);
      ctx.fill();
      ctx.fillStyle = '#1c1c22';
      roundRect(ctx, x + 12, y + 44, item.width - 24, 56, 6);
      ctx.fill();
      // Fire inside the oven door.
      const flick = Math.sin(time * 11 + item.phase) * 4;
      ctx.fillStyle = PALETTE.ovenFire[2];
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 94);
      ctx.quadraticCurveTo(x + 30, y + 58 + flick, x + 48, y + 66);
      ctx.quadraticCurveTo(x + 66, y + 58 + flick, x + 76, y + 94);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.ovenFire[0];
      ctx.beginPath();
      ctx.moveTo(x + 32, y + 94);
      ctx.quadraticCurveTo(x + 40, y + 72 + flick, x + 48, y + 78);
      ctx.quadraticCurveTo(x + 56, y + 72 + flick, x + 64, y + 94);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c9ced6';
      ctx.fillRect(x + 12, y + 12, item.width - 24, 8);
      ctx.fillStyle = '#ff5544';
      ctx.beginPath();
      ctx.arc(x + 24, y + 30, 5, 0, Math.PI * 2);
      ctx.arc(x + 44, y + 30, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('HOT!', x + item.width / 2, y - 8);
    } else if (item.type === 'knife') {
      const swing = Math.sin(item.phase) * 70;
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 17, y - 40);
      ctx.lineTo(x + 17 + swing, y + 40);
      ctx.stroke();
      ctx.save();
      ctx.translate(x + 17 + swing, y + 40);
      ctx.rotate(Math.sin(item.phase) * 0.5);
      ctx.fillStyle = PALETTE.knifeHandle;
      roundRect(ctx, -7, 0, 14, 42, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.knifeBlade;
      ctx.beginPath();
      ctx.moveTo(-9, 42);
      ctx.lineTo(9, 42);
      ctx.lineTo(0, 150);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(-5, 48, 3, 80);
      ctx.restore();
    } else if (item.type === 'branch') {
      // A low apple-tree branch: leaves hang at head height, slide beneath it.
      ctx.strokeStyle = '#5a3a1e';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 6);
      ctx.lineTo(x + item.width + 6, y + 10);
      ctx.stroke();
      ctx.fillStyle = '#3a6e2a';
      for (let i = 0; i < 5; i += 1) {
        const lx = x + 8 + i * 18;
        ctx.beginPath();
        ctx.ellipse(lx, y + 22 + (i % 2) * 10, 14, 9, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e5534b';
      ctx.beginPath();
      ctx.arc(x + 26, y + 34, 7, 0, Math.PI * 2);
      ctx.arc(x + 62, y + 40, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SLIDE!  ↓', x + item.width / 2, y - 10);
    } else if (item.type === 'pot') {
      ctx.fillStyle = '#4a4a55';
      roundRect(ctx, x, y + 8, item.width, item.height - 8, 10);
      ctx.fill();
      ctx.fillStyle = '#6e6e7a';
      ctx.fillRect(x - 8, y + 16, 10, 8);
      ctx.fillRect(x + item.width - 2, y + 16, 10, 8);
      ctx.fillStyle = '#ffdd55';
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + 12, item.width / 2 - 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      const bubble = Math.sin(time * 6 + item.phase) * 3;
      ctx.fillStyle = '#fff3c9';
      ctx.beginPath();
      ctx.arc(x + 24, y + 8 + bubble, 5, 0, Math.PI * 2);
      ctx.arc(x + 52, y + 10 - bubble, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPickup(item, time) {
    const x = item.x;
    const y = item.y;
    const bob = Math.sin(time * 4 + item.phase) * 4;
    ctx.save();
    ctx.translate(x + item.width / 2, y + item.height / 2 + bob);
    if (item.kind === KIND_CORN || item.kind === KIND_GOLDEN_CORN) {
      const golden = item.kind === KIND_GOLDEN_CORN;
      ctx.fillStyle = golden ? PALETTE.goldenCorn : PALETTE.corn;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let r = -1; r <= 1; r += 1) {
        ctx.beginPath();
        ctx.arc(r * 5, -6, 1.6, 0, Math.PI * 2);
        ctx.arc(r * 5, 0, 1.6, 0, Math.PI * 2);
        ctx.arc(r * 5, 6, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.cornHusk;
      ctx.beginPath();
      ctx.moveTo(-9, 8);
      ctx.lineTo(-14, 20);
      ctx.lineTo(-2, 14);
      ctx.closePath();
      ctx.moveTo(9, 8);
      ctx.lineTo(14, 20);
      ctx.lineTo(2, 14);
      ctx.closePath();
      ctx.fill();
      if (golden) {
        ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 20 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (item.kind === KIND_GRAVY) {
      ctx.fillStyle = PALETTE.gravy;
      ctx.beginPath();
      ctx.ellipse(0, 4, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8a888';
      ctx.fillRect(-16, -4, 32, 6);
      ctx.fillStyle = '#8a5a34';
      ctx.beginPath();
      ctx.arc(-18, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SHIELD', 0, -14);
    } else if (item.kind === KIND_FEATHER) {
      ctx.fillStyle = '#ff9d5c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 16, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c96a2e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(-6, 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHaystack(item, state) {
    const x = item.x;
    const y = item.y;
    ctx.save();
    ctx.fillStyle = '#d9a83c';
    ctx.beginPath();
    ctx.moveTo(x, y + item.height);
    ctx.quadraticCurveTo(x + item.width / 2, y - 18, x + item.width, y + item.height);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a87c22';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + item.width / 2 + i * 18, y + 6);
      ctx.quadraticCurveTo(x + item.width / 2 + i * 24, y + 44, x + item.width / 2 + i * 30, y + item.height - 4);
      ctx.stroke();
    }
    if (state.turkey.hidden) {
      // A tail feather pokes out of the hay: the only sign the turkey is in there.
      ctx.fillStyle = PALETTE.turkeyTail[1];
      ctx.beginPath();
      ctx.ellipse(x + item.width / 2, y + 2, 7, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#fff6e0';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('HIDE!  ↓', x + item.width / 2, y - 10);
    }
    ctx.restore();
  }

  function drawForestGate(state) {
    // The gate appears in the last stretch, marking the finish line.
    const remaining = ESCAPE_DISTANCE - state.distance;
    if (remaining > 120 || remaining < -40) return;
    const x = FIELD.width - 120 + remaining * 2.2;
    ctx.save();
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(x, FIELD.groundY - 190, 16, 190);
    ctx.fillRect(x + 120, FIELD.groundY - 190, 16, 190);
    ctx.fillStyle = '#3a6e2a';
    ctx.beginPath();
    ctx.ellipse(x + 68, FIELD.groundY - 190, 90, 46, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('FREEDOM', x + 68, FIELD.groundY - 150);
    ctx.fillStyle = '#7ddc7d';
    ctx.beginPath();
    ctx.moveTo(x + 68, FIELD.groundY - 140);
    ctx.lineTo(x + 68, FIELD.groundY - 120);
    ctx.stroke();
    ctx.restore();
  }

  function drawHud(state, best, muted) {
    const remaining = Math.max(0, Math.ceil(ESCAPE_DISTANCE - state.distance));
    ctx.save();
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 16, 14, 470, 92, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('SCORE ' + Math.floor(state.score), 32, 48);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('BEST ' + Math.floor(best), 32, 74);
    ctx.fillText(state.zone.name.toUpperCase(), 300, 48);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText(remaining + 'm to freedom', 300, 76);
    // Hearts: one path per heart, two lobes meeting at a point below.
    for (let i = 0; i < HEARTS + 1; i += 1) {
      const hx = 520 + i * 36;
      if (i < state.hearts) {
        ctx.fillStyle = '#ff5a6e';
        ctx.beginPath();
        ctx.moveTo(hx + 7, 60);
        ctx.bezierCurveTo(hx - 6, 47, hx - 4, 32, hx + 7, 40);
        ctx.bezierCurveTo(hx + 18, 32, hx + 20, 47, hx + 7, 60);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx + 7, 44, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Farmer gap meter.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 16, 116, 300, 44, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    const gapFrac = Math.min(1, state.farmer.gap / 26);
    ctx.fillStyle = state.farmer.gap < 8 ? PALETTE.danger : PALETTE.good;
    roundRect(ctx, 24, 128, 180 * gapFrac, 20, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'left';
    if (state.farmer.gap < 8 && Math.floor(state.elapsed * 4) % 2 === 0) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText("HE'S RIGHT BEHIND YOU!", 214, 144);
    } else {
      ctx.fillText('FARMER GAP', 214, 144);
    }
    // Small floating labels sit on a dark pill, so they read on any backdrop.
    function pillText(text, x, y, align, size) {
      ctx.font = 'bold ' + size + 'px ' + FONT;
      const w = ctx.measureText(text).width;
      const px = align === 'right' ? x - w - 24 : x - 8;
      ctx.fillStyle = 'rgba(43, 26, 12, 0.72)';
      roundRect(ctx, px, y - size - 4, w + 16, size + 12, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.textAlign = align;
      ctx.fillText(text, align === 'right' ? x - 16 : x, y);
      ctx.textAlign = 'left';
    }
    if (state.turkey.shieldTimer > 0) {
      pillText('GRAVY SHIELD ' + Math.ceil(state.turkey.shieldTimer) + 's', 940, 44, 'left', 16);
    }
    if (state.combo >= 3) {
      pillText('COMBO x' + state.combo, 1264, 44, 'right', 16);
    }
    pillText(muted ? 'M: sound off' : 'M: sound on · P: pause', 1264, 700, 'right', 13);
    ctx.restore();
  }

  function drawPanel(title, lines, accent) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 12, 6, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 340, 110, 600, 470, 18);
    ctx.fill();
    ctx.strokeStyle = accent || PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(title, 640, 180);
    ctx.font = '19px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    let y = 226;
    for (const line of lines) {
      ctx.fillText(line, 640, y);
      y += 32;
    }
    ctx.restore();
    return y;
  }

  function drawTitle(state, best) {
    drawSky(state, 0);
    drawGround(state, 0);
    drawTurkey(state);
    drawFarmer(state);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(43, 26, 12, 0.72)';
    roundRect(ctx, 290, 60, 700, 150, 18);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('GOBBLE RUN', 640, 128);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px ' + FONT;
    ctx.fillText('The Great Thanksgiving Escape', 640, 168);
    // The how-to sits on its own dark panel: white text on the bright sky
    // would wash out.
    ctx.fillStyle = 'rgba(43, 26, 12, 0.72)';
    roundRect(ctx, 300, 232, 680, 268, 18);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText('Thanksgiving is coming. The farmer is coming faster. Run, turkey, run!', 640, 252);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px ' + FONT;
    ctx.fillText('SPACE / ↑ / CLICK — jump (twice for a double jump)', 640, 300);
    ctx.fillText('↓ — slide under, or hide in a haystack when the farmer is close', 640, 330);
    ctx.fillText('Grab corn for points · gravy boat = shield · feather = +1 heart', 640, 360);
    ctx.fillText('Reach the forest gate, 1500m away, before the farmer catches you.', 640, 390);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 22px ' + FONT;
    const pulse = 0.7 + Math.sin(state.elapsed * 4) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('PRESS SPACE OR CLICK TO START', 640, 452);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '17px ' + FONT;
      ctx.fillText('Best score: ' + Math.floor(best), 640, 490);
    }
    ctx.restore();
  }

  function drawPaused(state, best) {
    drawWorld(state, best);
    drawPanel('PAUSED', ['Take a breath. The farmer waits for no turkey,', 'but this one will. Press P or Space to keep running.'], PALETTE.panelEdge);
  }

  function drawOver(state, best) {
    drawWorld(state, best);
    if (state.escaped) {
      const y = drawPanel('YOU ESCAPED!', [
        'Gobble ran ' + Math.floor(ESCAPE_DISTANCE) + 'm, outran the farmer,',
        'and spent Thanksgiving in the forest, alive and unbasted.',
        '',
        'Score: ' + Math.floor(state.score) + '   ·   Best combo: x' + state.bestCombo,
        'Best score: ' + Math.floor(best),
        '',
        'Press SPACE or CLICK to run again.',
      ], PALETTE.good);
      void y;
    } else {
      const y = drawPanel('CAUGHT!', [
        'The farmer got his turkey after ' + Math.floor(state.distance) + 'm.',
        'Thanksgiving dinner is served. Better luck next run, bird.',
        '',
        'Score: ' + Math.floor(state.score) + '   ·   Best combo: x' + state.bestCombo,
        'Best score: ' + Math.floor(best),
        '',
        'Press SPACE or CLICK to run again.',
      ], PALETTE.danger);
      void y;
    }
  }

  function drawWorld(state, best) {
    const zoneIndex = state.zoneIndex;
    drawSky(state, zoneIndex);
    drawGround(state, zoneIndex);
    drawForestGate(state);
    for (const item of state.items) {
      if (!item.active) continue;
      if (item.kind === KIND_OBSTACLE) drawObstacle(item, state.elapsed);
      else if (item.kind === KIND_HAYSTACK) drawHaystack(item, state);
      else drawPickup(item, state.elapsed);
    }
    drawFarmer(state);
    drawTurkey(state);
  }

  function draw(state, screen, best, muted) {
    resize();
    ctx.setTransform(scale.x, 0, 0, scale.y, 0, 0);
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused(state, best);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else {
      drawWorld(state, best);
      drawHud(state, best, muted);
    }
    // Zone banner, briefly, when a zone changes: the world carries the flag.
    if (screen === SCREEN_PLAY && state.zoneBanner > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.zoneBanner);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(43, 26, 12, 0.8)';
      roundRect(ctx, 440, 180, 400, 64, 14);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 34px ' + FONT;
      ctx.fillText(state.zone.name.toUpperCase(), 640, 224);
      ctx.restore();
    }
  }

  return { draw, resize };
}
