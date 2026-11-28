// The screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot that judges every obstacle by its time to impact: switch
// lanes when the obstacle owns one lane and another is free, jump when it
// spans all lanes (twice when it is tall), slide under a low branch, dash on
// open ground, and hide in a haystack when the farmer is close. The frame is
// what a short game really looks like, and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import {
  EVENT_CAUGHT, EVENT_ESCAPED, KIND_HAYSTACK, KIND_OBSTACLE,
} from './world.js';
import { CAM_FOLLOW, CAM_ORBIT, CAM_SIDE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const KITCHEN_SECONDS = 200;
const END_LIMIT_SECONDS = 900;

/** The nearest obstacle ahead of the turkey in a given lane, or null. */
function nextObstacleInLane(state, lane) {
  let nearest = null;
  for (const item of state.items) {
    if (!item.active || item.kind !== KIND_OBSTACLE) continue;
    if (item.z > -1) continue;
    if (!item.span && item.lane !== lane) continue;
    if (nearest === null || item.z > nearest.z) nearest = item;
  }
  return nearest;
}

function nearestHaystack(state) {
  for (const item of state.items) {
    if (item.active && item.kind === KIND_HAYSTACK && item.z > -4 && item.z < 2) return item;
  }
  return null;
}

/** Is a lane clear of obstacles for the next few metres? */
function laneClear(state, lane, horizon) {
  for (const item of state.items) {
    if (!item.active || item.kind !== KIND_OBSTACLE) continue;
    if (item.z < -horizon || item.z > -1) continue;
    if (!item.span && item.lane !== lane) continue;
    if (item.span) return false;
  }
  return true;
}

/**
 * Steer one step. Times are in seconds to impact at the world's current
 * speed, so the pilot stays right as the run speeds up.
 */
function autopilot(state) {
  const t = state.turkey;
  const onGround = t.y <= 0.01;
  const haystack = nearestHaystack(state);
  if (state.farmer.gap < 7 && haystack !== null && onGround) {
    if (haystack.lane !== t.lane) return { jump: false, slide: false, down: true, lane: haystack.lane - t.lane, dash: false };
    return { jump: false, slide: false, down: true, lane: 0, dash: false };
  }
  const obstacle = nextObstacleInLane(state, t.lane);
  if (obstacle === null) {
    // Open ground: dash when it is ready, and drift toward the middle lane.
    const dash = state.dashReady && t.dashCooldown <= 0;
    return { jump: false, slide: false, down: false, lane: t.lane === 1 ? 0 : 1 - t.lane, dash };
  }
  const distance = -obstacle.z;
  const timeToImpact = Math.max(0, distance / state.speed);
  if (obstacle.type === 'branch') {
    if (timeToImpact < 0.4 && onGround) return { jump: false, slide: true, down: true, lane: 0, dash: false };
    return { jump: false, slide: false, down: false, lane: 0, dash: false };
  }
  if (obstacle.type === 'mud') {
    if (timeToImpact < 0.35 && onGround) return { jump: true, slide: false, down: false, lane: 0, dash: false };
    return { jump: false, slide: false, down: false, lane: 0, dash: false };
  }
  if (!obstacle.span) {
    // A lane obstacle: change lanes if one is free, else jump it.
    for (const lane of [0, 1, 2]) {
      if (lane === t.lane) continue;
      if (laneClear(state, lane, 14)) {
        return { jump: false, slide: false, down: false, lane: lane - t.lane, dash: false };
      }
    }
    if (obstacle.type === 'cart') {
      // Too tall to jump: wait for a lane to clear, then move.
      return { jump: false, slide: false, down: false, lane: 0, dash: false };
    }
    if (onGround && timeToImpact < 0.42) return { jump: true, slide: false, down: false, lane: 0, dash: false };
    return { jump: false, slide: false, down: false, lane: 0, dash: false };
  }
  if (obstacle.type === 'knife') {
    // Jump late, over the blade, and use the double jump if still rising over it.
    if (timeToImpact < 0.3 && onGround) return { jump: true, slide: false, down: false, lane: 0, dash: false };
    if (!onGround && t.jumps === 1 && timeToImpact < 0.22) return { jump: true, slide: false, down: false, lane: 0, dash: false };
    return { jump: false, slide: false, down: false, lane: 0, dash: false };
  }
  // Jump early enough to be near the apex as the obstacle passes beneath.
  if (onGround && timeToImpact < 0.42) return { jump: true, slide: false, down: false, lane: 0, dash: false };
  // Airborne and coming down onto the next obstacle: spend the double jump
  // while falling, so the second leap carries the turkey over it.
  if (!onGround && t.jumps === 1 && t.vy > 0 && timeToImpact < 0.3) {
    return { jump: true, slide: false, down: false, lane: 0, dash: false };
  }
  return { jump: false, slide: false, down: false, lane: 0, dash: false };
}

/**
 * Set `world` to the named scene (start, play, kitchen or end; any other name
 * is start) and return the screen to draw over it, the best score to show,
 * and the camera mode that shows the scene best.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'kitchen' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, false, false, false, true, 0, false);
    }
    return { screen: SCREEN_TITLE, best: 0, cameraMode: CAM_ORBIT };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'kitchen' ? KITCHEN_SECONDS : PLAY_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    const steer = autopilot(world.state);
    events = world.step(STEP, steer.jump, steer.slide, steer.down, false, steer.lane, steer.dash);
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    if (name === 'kitchen' && world.state.distance >= 1080) break;
  }
  // v3: in the play shot the farmer looms right behind the turkey (gap 4 m),
  // so the chase — the heart of the game — is actually in the frame. (The
  // camera pulls back as he closes in, so a smaller gap puts him further
  // ahead of the lens, not closer under it.)
  if (name === 'play') {
    world.state.farmer.gap = 4;
    world.state.farmer.z = 3.2 + 4 * 0.42;
  }
  const over = world.state.caught || world.state.escaped;
  return {
    screen: over ? SCREEN_OVER : SCREEN_PLAY,
    best: Math.floor(world.state.score),
    cameraMode: name === 'kitchen' ? CAM_SIDE : CAM_FOLLOW,
  };
}
