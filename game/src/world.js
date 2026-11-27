// The game's rules and state, with no drawing and no browser in it: the turkey,
// the farmer behind it, the obstacles, pickups and haystacks racing toward the
// camera, the four zones, the score and the hearts. Everything is in metres:
// the turkey runs at z = 0, items spawn far down -Z and rush past toward +Z.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can react without the world knowing about screens or sound. Nothing
// here allocates after createWorld returns, except the short event list the
// step returns.
import {
  DESPAWN_Z, ESCAPE_DISTANCE, FARMER, HAYSTACK, HEARTS, LANES, MAX_HEARTS,
  OBSTACLES, PICKUPS, POOL_SIZE, RUN, SCORE, SPAWN_Z, TURKEY, ZONES,
} from './config.js';
import { pick } from './random.js';

export const KIND_OBSTACLE = 0;
export const KIND_CORN = 1;
export const KIND_GOLDEN_CORN = 2;
export const KIND_GRAVY = 3;
export const KIND_FEATHER = 4;
export const KIND_HAYSTACK = 5;

export const EVENT_STUMBLE = 1;
export const EVENT_CORN = 2;
export const EVENT_GOLDEN = 4;
export const EVENT_SHIELD = 8;
export const EVENT_FEATHER = 16;
export const EVENT_HIDE = 32;
export const EVENT_SPRINT = 64;
export const EVENT_ALARM = 128;
export const EVENT_ESCAPED = 256;
export const EVENT_CAUGHT = 512;
export const EVENT_ZONE = 1024;
export const EVENT_DASH = 2048;
export const EVENT_LANE = 4096;
export const EVENT_TAUNT = 8192;

/** True when the turkey's box meets an item's box in lane, depth and height. */
function overlaps3(state, item) {
  const t = state.turkey;
  const halfDepth = item.depth / 2 + 0.5;
  if (item.z - halfDepth > 0.5 || item.z + halfDepth < -0.5) return false;
  // A spanning obstacle covers every lane; a lane obstacle only its own.
  if (!item.span && item.lane !== t.lane) return false;
  const top = t.y + (t.slideTimer > 0 ? TURKEY.slideHeight : TURKEY.height);
  const bottom = t.y;
  // Pickups float at item.y; obstacles sit on the ground (branch hangs low).
  const itemBottom = item.y !== undefined ? item.y : item.type === 'branch' ? OBSTACLES.branch.hangBottom : 0;
  const itemTop = itemBottom + item.height;
  if (top <= itemBottom) return false;
  if (bottom >= itemTop) return false;
  return true;
}

export function zoneAt(distance) {
  for (const zone of ZONES) {
    if (distance >= zone.from && distance < zone.to) return zone;
  }
  return ZONES[ZONES.length - 1];
}

export function createWorld(random) {
  const turkey = {
    lane: 1,
    x: LANES[1],
    targetX: LANES[1],
    y: 0,
    vy: 0,
    jumps: 0,
    slideTimer: 0,
    mercy: 0,
    shieldTimer: 0,
    hidden: false,
    hideTimer: 0,
    wingFlap: 0,
    dashTimer: 0,
    dashCooldown: 0,
    runCycle: 0,
  };
  const farmer = { gap: 30, runCycle: 0, angry: 0, tauntTimer: 4, z: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({
      active: false, kind: KIND_OBSTACLE, type: 'fence', lane: 1, span: true,
      x: 0, z: 0, width: 0, depth: 0, height: 0, speed: 0, swing: 0,
      phase: 0, passed: false, spin: 0,
    });
  }
  const state = {
    turkey, farmer, items,
    score: 0, distance: 0, hearts: HEARTS, combo: 0, bestCombo: 0,
    elapsed: 0, cleanTime: 0, speed: RUN.startSpeed,
    zone: ZONES[0], zoneIndex: 0,
    obstacleTimer: 1.0, cornTimer: 0.6, goldenTimer: 5, gravyTimer: 10,
    featherTimer: 18, haystackTimer: 8,
    escaped: false, caught: false, alarmOn: false,
    zoneBanner: 0,
    dashReady: true,
  };

  function reset() {
    turkey.lane = 1;
    turkey.x = LANES[1];
    turkey.targetX = LANES[1];
    turkey.y = 0;
    turkey.vy = 0;
    turkey.jumps = 0;
    turkey.slideTimer = 0;
    turkey.mercy = 0;
    turkey.shieldTimer = 0;
    turkey.hidden = false;
    turkey.hideTimer = 0;
    turkey.wingFlap = 0;
    turkey.dashTimer = 0;
    turkey.dashCooldown = 0;
    turkey.runCycle = 0;
    farmer.gap = 30;
    farmer.runCycle = 0;
    farmer.angry = 0;
    farmer.tauntTimer = 4;
    farmer.z = FARMER.baseZ + 30 * FARMER.gapScale;
    for (const item of items) item.active = false;
    state.score = 0;
    state.distance = 0;
    state.hearts = HEARTS;
    state.combo = 0;
    state.bestCombo = 0;
    state.elapsed = 0;
    state.cleanTime = 0;
    state.speed = RUN.startSpeed;
    state.zone = ZONES[0];
    state.zoneIndex = 0;
    state.obstacleTimer = 1.0;
    state.cornTimer = 0.6;
    state.goldenTimer = 5;
    state.gravyTimer = 10;
    state.featherTimer = 18;
    state.haystackTimer = 8;
    state.escaped = false;
    state.caught = false;
    state.alarmOn = false;
    state.zoneBanner = 0;
    state.dashReady = true;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) {
      if (!items[index].active) return items[index];
    }
    return null;
  }

  function spawnObstacle() {
    const item = freeItem();
    if (item === null) return;
    const zone = state.zone;
    const type = pick(random, zone.obstacles);
    const def = OBSTACLES[type];
    item.active = true;
    item.kind = KIND_OBSTACLE;
    item.type = type;
    item.width = def.width;
    item.depth = def.depth;
    item.height = def.height;
    item.span = !!def.span;
    // A lane obstacle owns one lane; a spanning one sits across the middle.
    item.lane = def.span ? 1 : Math.floor(random() * 3);
    item.x = LANES[item.lane];
    item.z = SPAWN_Z;
    item.y = undefined; // pooled slot: never carry a pickup's float height
    item.speed = def.rollSpeed || 0;
    item.swing = def.swing ? 1 : 0;
    item.phase = random() * Math.PI * 2;
    item.passed = false;
    item.spin = 0;
  }

  function spawnPickup(kind, size, y, lane) {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.type = kind === KIND_CORN ? 'corn' : kind === KIND_GOLDEN_CORN ? 'golden' : kind === KIND_GRAVY ? 'gravy' : 'feather';
    item.width = size;
    item.depth = size;
    item.height = size;
    item.span = false;
    item.lane = lane === undefined ? Math.floor(random() * 3) : lane;
    item.x = LANES[item.lane];
    item.z = SPAWN_Z;
    item.y = y;
    item.speed = 0;
    item.swing = 0;
    item.phase = random() * Math.PI * 2;
    item.passed = false;
    item.spin = 0;
  }

  function spawnCornLine() {
    // A little arc of corn in one lane: jump for the high ones, run for the low.
    const lane = Math.floor(random() * 3);
    const low = random() < 0.5;
    for (let i = 0; i < 4; i += 1) {
      const item = freeItem();
      if (item === null) return;
      item.active = true;
      item.kind = KIND_CORN;
      item.type = 'corn';
      item.width = PICKUPS.corn.size;
      item.depth = PICKUPS.corn.size;
      item.height = PICKUPS.corn.size;
      item.span = false;
      item.lane = lane;
      item.x = LANES[lane];
      item.z = SPAWN_Z - i * 2.2;
      item.y = low ? 0.7 : 1.1 + Math.sin((i / 3) * Math.PI) * 0.9;
      item.speed = 0;
      item.swing = 0;
      item.phase = random() * Math.PI * 2;
      item.passed = false;
      item.spin = 0;
    }
  }

  function spawnHaystack() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_HAYSTACK;
    item.type = 'haystack';
    item.width = HAYSTACK.width;
    item.depth = HAYSTACK.depth;
    item.height = HAYSTACK.height;
    item.span = false;
    item.lane = Math.floor(random() * 3);
    item.x = LANES[item.lane];
    item.z = SPAWN_Z;
    item.y = 0;
    item.speed = 0;
    item.swing = 0;
    item.phase = 0;
    item.passed = false;
    item.spin = 0;
  }

  function currentSpeed() {
    const t = Math.min(1, state.elapsed / RUN.rampSeconds);
    let speed = RUN.startSpeed + (RUN.topSpeed - RUN.startSpeed) * t;
    if (turkey.dashTimer > 0) speed *= RUN.dashMultiplier;
    return speed;
  }

  function intervalFor(zone) {
    const t = Math.min(1, state.elapsed / RUN.rampSeconds);
    return Math.max(zone.minInterval, zone.interval * (1 - 0.45 * t));
  }

  function doJump() {
    if (turkey.hidden) return false;
    turkey.slideTimer = 0;
    if (turkey.y <= 0.01) {
      turkey.vy = RUN.jumpVelocity * (turkey.shieldTimer > 0 ? TURKEY.shieldJump : 1);
      turkey.jumps = 1;
      turkey.wingFlap = 0.35;
      return true;
    }
    if (turkey.jumps < 2) {
      turkey.vy = RUN.doubleJumpVelocity;
      turkey.jumps = 2;
      turkey.wingFlap = 0.35;
      return true;
    }
    return false;
  }

  function doSlide() {
    if (turkey.hidden) return false;
    if (turkey.y <= 0.01) {
      turkey.slideTimer = RUN.slideSeconds;
      return true;
    }
    return false;
  }

  function doLane(direction) {
    const next = turkey.lane + direction;
    if (next < 0 || next > 2 || turkey.hidden) return false;
    turkey.lane = next;
    turkey.targetX = LANES[next];
    return true;
  }

  function doDash() {
    if (turkey.dashCooldown > 0 || turkey.hidden) return false;
    turkey.dashTimer = RUN.dashSeconds;
    turkey.dashCooldown = RUN.dashCooldown;
    state.dashReady = false;
    return true;
  }

  /**
   * One fixed step. `jump`, `slide`, `lane` (-1/0/+1) and `dash` are one-shot
   * presses this frame; `downHeld` is true while the slide key is held. With
   * `harmless` set (the title screen's backdrop) the world scrolls but nothing
   * can hurt the turkey.
   */
  function step(dt, jump, slide, downHeld, harmless, lane, dash) {
    let events = 0;
    state.elapsed += dt;
    state.speed = currentSpeed();

    // The zone follows the distance; crossing into a new one is an event.
    const zoneIndex = zoneAt(state.distance) === ZONES[0] ? 0 : zoneAt(state.distance) === ZONES[1] ? 1 : zoneAt(state.distance) === ZONES[2] ? 2 : 3;
    if (zoneIndex !== state.zoneIndex) {
      state.zoneIndex = zoneIndex;
      state.zone = ZONES[zoneIndex];
      state.zoneBanner = 2.5;
      events |= EVENT_ZONE;
    }
    if (state.zoneBanner > 0) state.zoneBanner -= dt;

    if (!harmless) {
      if (jump) doJump();
      if (slide) doSlide();
      if (lane) {
        if (doLane(lane)) events |= EVENT_LANE;
      }
      if (dash) {
        if (doDash()) events |= EVENT_DASH;
      }
    }
    if (turkey.slideTimer > 0) turkey.slideTimer -= dt;
    if (turkey.wingFlap > 0) turkey.wingFlap -= dt;
    if (turkey.dashTimer > 0) turkey.dashTimer -= dt;
    if (turkey.dashCooldown > 0) {
      turkey.dashCooldown -= dt;
      if (turkey.dashCooldown <= 0) state.dashReady = true;
    }

    // Lane glide toward the target lane.
    const dx = turkey.targetX - turkey.x;
    const maxStep = (LANES[2] - LANES[0]) * (dt / RUN.laneSeconds);
    turkey.x += Math.max(-maxStep, Math.min(maxStep, dx));
    turkey.runCycle += dt * (7 + state.speed * 0.9);

    // Vertical motion.
    if (turkey.y > 0 || turkey.vy !== 0) {
      turkey.vy -= RUN.gravity * dt;
      turkey.y += turkey.vy * dt;
      if (turkey.y <= 0) {
        turkey.y = 0;
        turkey.vy = 0;
        turkey.jumps = 0;
      }
    }

    // Hiding: hold Down while overlapping a haystack and the turkey tucks in.
    turkey.hidden = false;
    if (downHeld && !harmless && turkey.y <= 0.01) {
      for (const item of items) {
        if (item.active && item.kind === KIND_HAYSTACK && item.lane === turkey.lane && Math.abs(item.z) < 1.6) {
          turkey.hidden = true;
          turkey.hideTimer += dt;
          break;
        }
      }
    }
    if (!turkey.hidden) turkey.hideTimer = 0;
    if (turkey.hidden && turkey.hideTimer > 0.05 && turkey.hideTimer - dt <= 0.05) events |= EVENT_HIDE;

    // Forward motion and distance.
    const metres = state.speed * dt;
    state.distance += metres;
    state.score += metres * SCORE.perMetre;
    if (turkey.mercy > 0) turkey.mercy -= dt;
    if (turkey.shieldTimer > 0) turkey.shieldTimer -= dt;

    // The farmer: stumbles pull him in, clean running and hiding push him back.
    if (!harmless && !state.escaped && !state.caught) {
      if (turkey.hidden) farmer.gap += FARMER.hideFallBack * dt;
      else if (turkey.mercy > 0) farmer.gap -= FARMER.catchUp * dt;
      else farmer.gap += FARMER.fallBack * dt;
      if (turkey.dashTimer > 0) farmer.gap += 4 * dt;
      farmer.gap = Math.max(0, Math.min(60, farmer.gap));
      farmer.runCycle += dt * (6 + state.speed / 2);
      farmer.angry = Math.max(0, farmer.angry - dt);
      farmer.z = FARMER.baseZ + farmer.gap * FARMER.gapScale;
      state.cleanTime += dt;
      if (state.cleanTime >= FARMER.sprintAfter) {
        state.cleanTime = 0;
        farmer.gap = Math.min(60, farmer.gap + FARMER.sprintBonus);
        events |= EVENT_SPRINT;
      }
      const alarmNow = farmer.gap < 8;
      if (alarmNow && !state.alarmOn) events |= EVENT_ALARM;
      state.alarmOn = alarmNow;
      // He taunts whenever he is close enough to be seen.
      farmer.tauntTimer -= dt;
      if (farmer.gap < 12 && farmer.tauntTimer <= 0) {
        farmer.tauntTimer = 5;
        events |= EVENT_TAUNT;
      }
      if (farmer.gap <= 0) {
        state.caught = true;
        events |= EVENT_CAUGHT;
      }
    }

    // Spawning: an obstacle only spawns once the previous one has moved at
    // least a double jump's flight (1.1 s of travel) in from the far edge,
    // so two obstacles never arrive as one impossible wall.
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0 && !state.escaped) {
      let nearest = SPAWN_Z;
      for (const item of items) {
        if (item.active && item.kind === KIND_OBSTACLE && item.z < nearest) nearest = item.z;
      }
      if (nearest > SPAWN_Z + state.speed * 1.1) {
        spawnObstacle();
        state.obstacleTimer = intervalFor(state.zone) * (0.85 + random() * 0.4);
      } else {
        state.obstacleTimer = 0.1;
      }
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCornLine();
      state.cornTimer = PICKUPS.corn.interval * (1.6 + random() * 0.8);
    }
    state.goldenTimer -= dt;
    if (state.goldenTimer <= 0) {
      spawnPickup(KIND_GOLDEN_CORN, PICKUPS.goldenCorn.size, 1.6 + random() * 0.8);
      state.goldenTimer = PICKUPS.goldenCorn.interval * (0.8 + random() * 0.5);
    }
    state.gravyTimer -= dt;
    if (state.gravyTimer <= 0) {
      spawnPickup(KIND_GRAVY, PICKUPS.gravy.size, 1.2 + random() * 0.7);
      state.gravyTimer = PICKUPS.gravy.interval;
    }
    state.featherTimer -= dt;
    if (state.featherTimer <= 0) {
      spawnPickup(KIND_FEATHER, PICKUPS.feather.size, 1.4 + random() * 0.8);
      state.featherTimer = PICKUPS.feather.interval;
    }
    state.haystackTimer -= dt;
    if (state.haystackTimer <= 0) {
      spawnHaystack();
      state.haystackTimer = HAYSTACK.interval * (0.85 + random() * 0.3);
    }

    // Move everything, collide, collect, count the farmer's gap.
    for (const item of items) {
      if (!item.active) continue;
      item.z += state.speed * dt;
      if (item.type === 'pumpkin') item.z += item.speed * dt;
      if (item.type === 'cart') item.z += item.speed * dt;
      if (item.type === 'pumpkin' || item.type === 'cart') item.spin += dt * 6;
      if (item.swing) item.phase += dt * 2.0;
      if (item.z > DESPAWN_Z) {
        item.active = false;
        continue;
      }
      if (harmless || turkey.hidden || state.escaped || state.caught) continue;
      if (item.kind === KIND_OBSTACLE) {
        if (item.type === 'mud') {
          // Mud does not hurt: it slows the turkey and lets the farmer gain.
          if (overlaps3(state, item) && turkey.mercy <= 0) {
            turkey.mercy = 0.8;
            state.cleanTime = 0;
            state.combo = 0;
            farmer.gap = Math.max(0, farmer.gap - 2.5);
            events |= EVENT_STUMBLE;
          }
          continue;
        }
        if (overlaps3(state, item) && turkey.mercy <= 0) {
          if (turkey.shieldTimer > 0) {
            turkey.shieldTimer = 0;
            turkey.mercy = TURKEY.mercy;
            state.cleanTime = 0;
            events |= EVENT_STUMBLE;
          } else {
            state.hearts -= 1;
            state.combo = 0;
            state.cleanTime = 0;
            turkey.mercy = TURKEY.mercy;
            farmer.gap = Math.max(0, farmer.gap - 5);
            farmer.angry = 1.2;
            events |= EVENT_STUMBLE;
            if (state.hearts <= 0) {
              state.caught = true;
              events |= EVENT_CAUGHT;
            }
          }
        }
      } else if (item.kind === KIND_HAYSTACK) {
        // Haystacks are shelter, never a collision.
        continue;
      } else if (overlaps3(state, item)) {
        item.active = false;
        if (item.kind === KIND_CORN) {
          state.combo += 1;
          state.bestCombo = Math.max(state.bestCombo, state.combo);
          state.score += PICKUPS.corn.points + Math.min(20, (state.combo - 1) * 2);
          events |= EVENT_CORN;
        } else if (item.kind === KIND_GOLDEN_CORN) {
          state.combo += 1;
          state.bestCombo = Math.max(state.bestCombo, state.combo);
          state.score += PICKUPS.goldenCorn.points;
          events |= EVENT_GOLDEN;
        } else if (item.kind === KIND_GRAVY) {
          turkey.shieldTimer = PICKUPS.gravy.shieldSeconds;
          events |= EVENT_SHIELD;
        } else if (item.kind === KIND_FEATHER) {
          if (state.hearts < MAX_HEARTS) state.hearts += 1;
          else state.score += 100;
          events |= EVENT_FEATHER;
        }
      }
    }

    // Reaching the forest gate is the escape.
    if (!state.escaped && !state.caught && state.distance >= ESCAPE_DISTANCE) {
      state.escaped = true;
      state.score += SCORE.escapeBonus + state.hearts * SCORE.heartBonus;
      events |= EVENT_ESCAPED;
    }
    return events;
  }

  return { state, reset, step, doJump, doSlide, doLane, doDash };
}
