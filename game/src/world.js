// The game's rules and state, with no drawing and no browser in it: the turkey,
// the farmer behind it, the obstacles, pickups and haystacks scrolling past,
// the three zones, the score and the hearts. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld
// returns, except the short event list the step returns.
import {
  ESCAPE_DISTANCE, FARMER, FIELD, HAYSTACK, HEARTS, MAX_HEARTS, OBSTACLES,
  PICKUPS, POOL_SIZE, RUN, SCORE, START_GAP, TURKEY, ZONES,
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

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function turkeyBox(state) {
  const t = state.turkey;
  // Ducked low, on the ground: the box hugs the ground, short enough to pass
  // under a branch. In the air the slide is over and the full box applies.
  const sliding = t.slideTimer > 0 && t.y >= FIELD.groundY - TURKEY.height - 0.5;
  if (sliding) {
    return { x: t.x + 6, y: t.groundY - RUN.slideHeight, width: t.width - 12, height: RUN.slideHeight };
  }
  // t.y is the top of the turkey and rises with every jump: the box follows it.
  return { x: t.x + 6, y: t.y, width: t.width - 12, height: t.height };
}

export function zoneAt(distance) {
  for (const zone of ZONES) {
    if (distance >= zone.from && distance < zone.to) return zone;
  }
  return ZONES[ZONES.length - 1];
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY.x,
    y: FIELD.groundY - TURKEY.height,
    width: TURKEY.width,
    height: TURKEY.height,
    groundY: FIELD.groundY,
    vy: 0,
    jumps: 0,
    slideTimer: 0,
    mercy: 0,
    shieldTimer: 0,
    hidden: false,
    hideTimer: 0,
    wingFlap: 0,
  };
  const farmer = { gap: START_GAP, runCycle: 0, angry: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({
      active: false, kind: KIND_OBSTACLE, type: 'fence', x: 0, y: 0,
      width: 0, height: 0, speed: 0, swing: 0, phase: 0, passed: false,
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
    clouds: [], hills: [],
  };
  for (let i = 0; i < 5; i += 1) {
    state.clouds.push({ x: random() * FIELD.width, y: 40 + random() * 130, speed: 8 + random() * 14, size: 50 + random() * 70 });
  }
  for (let i = 0; i < 4; i += 1) {
    state.hills.push({ x: i * 360 + random() * 120, size: 220 + random() * 160 });
  }

  function reset() {
    turkey.y = FIELD.groundY - TURKEY.height;
    turkey.vy = 0;
    turkey.jumps = 0;
    turkey.slideTimer = 0;
    turkey.mercy = 0;
    turkey.shieldTimer = 0;
    turkey.hidden = false;
    turkey.hideTimer = 0;
    turkey.wingFlap = 0;
    farmer.gap = START_GAP;
    farmer.runCycle = 0;
    farmer.angry = 0;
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
    item.height = def.height;
    item.x = FIELD.width + 40;
    item.y = FIELD.groundY - def.height;
    item.speed = 0;
    item.swing = def.swing ? 1 : 0;
    item.phase = random() * Math.PI * 2;
    item.passed = false;
    if (type === 'pumpkin') item.speed = def.rollSpeed;
    // The branch hangs in the air: its hitbox is the branch itself, above the
    // ground, so a sliding turkey passes beneath it.
    if (type === 'branch') item.y = FIELD.groundY - def.hangHeight;
  }

  function spawnPickup(kind, size, y) {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.type = kind === KIND_CORN ? 'corn' : kind === KIND_GOLDEN_CORN ? 'golden' : kind === KIND_GRAVY ? 'gravy' : 'feather';
    item.width = size;
    item.height = size;
    item.x = FIELD.width + 40;
    item.y = y;
    item.speed = 0;
    item.swing = 0;
    item.phase = random() * Math.PI * 2;
    item.passed = false;
  }

  function spawnHaystack() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_HAYSTACK;
    item.type = 'haystack';
    item.width = HAYSTACK.width;
    item.height = HAYSTACK.height;
    item.x = FIELD.width + 40;
    item.y = FIELD.groundY - HAYSTACK.height;
    item.speed = 0;
    item.swing = 0;
    item.phase = 0;
    item.passed = false;
  }

  function currentSpeed() {
    const t = Math.min(1, state.elapsed / RUN.rampSeconds);
    return RUN.startSpeed + (RUN.topSpeed - RUN.startSpeed) * t;
  }

  function intervalFor(zone) {
    const t = Math.min(1, state.elapsed / RUN.rampSeconds);
    return Math.max(zone.minInterval, zone.interval * (1 - 0.45 * t));
  }

  function doJump() {
    if (turkey.hidden) return false;
    turkey.slideTimer = 0;
    if (turkey.y >= FIELD.groundY - TURKEY.height - 0.5) {
      turkey.vy = -RUN.jumpVelocity * (turkey.shieldTimer > 0 ? TURKEY.shieldJump : 1);
      turkey.jumps = 1;
      turkey.wingFlap = 0.35;
      return true;
    }
    if (turkey.jumps < 2) {
      turkey.vy = -RUN.doubleJumpVelocity;
      turkey.jumps = 2;
      turkey.wingFlap = 0.35;
      return true;
    }
    return false;
  }

  function doSlide() {
    if (turkey.hidden) return false;
    if (turkey.y >= FIELD.groundY - TURKEY.height - 0.5) {
      turkey.slideTimer = RUN.slideSeconds;
      return true;
    }
    return false;
  }

  /**
   * One fixed step. `jump` and `slide` are one-shot presses this frame;
   * `downHeld` is true while the slide key is held. With `harmless` set (the
   * title screen's backdrop) the world scrolls but nothing can hurt the turkey.
   */
  function step(dt, jump, slide, downHeld, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.speed = currentSpeed();

    // The zone follows the distance; crossing into a new one is an event.
    const zoneIndex = state.distance < 500 ? 0 : state.distance < 1000 ? 1 : 2;
    if (zoneIndex !== state.zoneIndex) {
      state.zoneIndex = zoneIndex;
      state.zone = ZONES[zoneIndex];
      state.zoneBanner = 2.5;
      events |= EVENT_ZONE;
    }
    if (state.zoneBanner > 0) state.zoneBanner -= dt;

    const onGround = turkey.y >= FIELD.groundY - TURKEY.height - 0.5;
    if (jump && !harmless) doJump();
    if (slide && !harmless) doSlide();
    if (turkey.slideTimer > 0) turkey.slideTimer -= dt;
    // The slide ends the moment no branch is at hand any more, so the turkey
    // never slides on into the next obstacle after the branch has passed.
    if (turkey.slideTimer > 0) {
      let branchNear = false;
      for (const item of items) {
        if (item.active && item.type === 'branch' && item.x + item.width > turkey.x - 10 && item.x < turkey.x + turkey.width + 120) {
          branchNear = true;
          break;
        }
      }
      if (!branchNear) turkey.slideTimer = 0;
    }
    if (turkey.wingFlap > 0) turkey.wingFlap -= dt;

    // Vertical motion.
    if (!onGround || turkey.vy < 0) {
      turkey.vy += RUN.gravity * dt;
      turkey.y += turkey.vy * dt;
      if (turkey.y >= FIELD.groundY - TURKEY.height) {
        turkey.y = FIELD.groundY - TURKEY.height;
        turkey.vy = 0;
        turkey.jumps = 0;
      }
    }

    // Hiding: hold Down while overlapping a haystack and the turkey tucks in.
    turkey.hidden = false;
    if (downHeld && !harmless && onGround) {
      for (const item of items) {
        if (item.active && item.kind === KIND_HAYSTACK && overlaps(turkeyBox(state), item)) {
          turkey.hidden = true;
          turkey.hideTimer += dt;
          break;
        }
      }
    }
    if (!turkey.hidden) turkey.hideTimer = 0;
    if (turkey.hidden && turkey.hideTimer > 0.05 && turkey.hideTimer - dt <= 0.05) events |= EVENT_HIDE;

    // Forward motion and distance.
    const metres = state.speed * RUN.metresPerPixel * dt;
    state.distance += metres;
    state.score += metres * SCORE.perMetre;
    if (turkey.mercy > 0) turkey.mercy -= dt;
    if (turkey.shieldTimer > 0) turkey.shieldTimer -= dt;

    // The farmer: stumbles pull him in, clean running and hiding push him back.
    if (!harmless && !state.escaped && !state.caught) {
      if (turkey.hidden) farmer.gap += FARMER.hideFallBack * dt;
      else if (turkey.mercy > 0) farmer.gap -= FARMER.catchUp * dt;
      else farmer.gap += FARMER.fallBack * dt;
      farmer.gap = Math.max(0, Math.min(60, farmer.gap));
      farmer.runCycle += dt * (6 + state.speed / 90);
      farmer.angry = Math.max(0, farmer.angry - dt);
      state.cleanTime += dt;
      if (state.cleanTime >= FARMER.sprintAfter) {
        state.cleanTime = 0;
        farmer.gap = Math.min(60, farmer.gap + FARMER.sprintBonus);
        events |= EVENT_SPRINT;
      }
      const alarmNow = farmer.gap < 8;
      if (alarmNow && !state.alarmOn) events |= EVENT_ALARM;
      state.alarmOn = alarmNow;
      if (farmer.gap <= 0) {
        state.caught = true;
        events |= EVENT_CAUGHT;
      }
    }

    // Spawning: an obstacle only spawns once the previous one has moved at
    // least a double jump's flight (1.1 s of travel) in from the right edge,
    // so two obstacles never arrive as one impossible wall.
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0 && !state.escaped) {
      let rightmost = -1;
      for (const item of items) {
        if (item.active && item.kind === KIND_OBSTACLE && item.x > rightmost) rightmost = item.x;
      }
      if (rightmost < FIELD.width - Math.ceil(state.speed * 1.1)) {
        spawnObstacle();
        state.obstacleTimer = intervalFor(state.zone) * (0.85 + random() * 0.4);
      } else {
        state.obstacleTimer = 0.1;
      }
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      const low = random() < 0.45;
      spawnPickup(KIND_CORN, PICKUPS.corn.size, low ? FIELD.groundY - 90 - random() * 60 : FIELD.groundY - 190 - random() * 90);
      state.cornTimer = PICKUPS.corn.interval * (0.8 + random() * 0.5);
    }
    state.goldenTimer -= dt;
    if (state.goldenTimer <= 0) {
      spawnPickup(KIND_GOLDEN_CORN, PICKUPS.goldenCorn.size, FIELD.groundY - 150 - random() * 120);
      state.goldenTimer = PICKUPS.goldenCorn.interval * (0.8 + random() * 0.5);
    }
    state.gravyTimer -= dt;
    if (state.gravyTimer <= 0) {
      spawnPickup(KIND_GRAVY, PICKUPS.gravy.size, FIELD.groundY - 160 - random() * 100);
      state.gravyTimer = PICKUPS.gravy.interval;
    }
    state.featherTimer -= dt;
    if (state.featherTimer <= 0) {
      spawnPickup(KIND_FEATHER, PICKUPS.feather.size, FIELD.groundY - 170 - random() * 100);
      state.featherTimer = PICKUPS.feather.interval;
    }
    state.haystackTimer -= dt;
    if (state.haystackTimer <= 0) {
      spawnHaystack();
      state.haystackTimer = HAYSTACK.interval * (0.85 + random() * 0.3);
    }

    // Move everything, collide, collect, count the farmer's gap.
    const box = turkeyBox(state);
    for (const item of items) {
      if (!item.active) continue;
      item.x -= state.speed * dt;
      if (item.type === 'pumpkin') item.x -= item.speed * dt;
      if (item.swing) item.phase += dt * 2.0;
      if (item.x + item.width < -80) {
        item.active = false;
        continue;
      }
      if (item.passed === false && item.x + item.width < turkey.x) {
        item.passed = true;
      }
      if (harmless || turkey.hidden || state.escaped || state.caught) continue;
      if (item.kind === KIND_OBSTACLE) {
        let hitBox = item;
        if (item.type === 'knife') {
          // The swinging blade's danger zone follows its swing.
          const swing = Math.sin(item.phase) * 70;
          hitBox = { x: item.x + swing - 4, y: item.y + 60, width: item.width + 8, height: item.height - 60 };
        } else if (item.type === 'mud') {
          // Mud does not hurt: it slows the turkey and lets the farmer gain.
          if (overlaps(box, item) && turkey.mercy <= 0) {
            turkey.mercy = 0.8;
            state.cleanTime = 0;
            state.combo = 0;
            farmer.gap = Math.max(0, farmer.gap - 2.5);
            events |= EVENT_STUMBLE;
          }
          continue;
        }
        if (overlaps(box, hitBox) && turkey.mercy <= 0) {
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
      } else if (overlaps(box, item)) {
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

    // Scenery drifts with the world.
    for (const cloud of state.clouds) {
      cloud.x -= cloud.speed * dt;
      if (cloud.x < -160) {
        cloud.x = FIELD.width + 40;
        cloud.y = 40 + random() * 130;
      }
    }
    for (const hill of state.hills) {
      hill.x -= state.speed * 0.15 * dt;
      if (hill.x < -400) hill.x = FIELD.width + random() * 200;
    }
    return events;
  }

  return { state, reset, step, doJump, doSlide };
}
