// The screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot that judges every obstacle by its time to impact: jump
// when a jumpable one is a third of a second out (twice when it is tall and
// the turkey is still rising), slide under a low branch, and hide in a
// haystack when the farmer is close. The frame is what a short game really
// looks like, and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import {
  EVENT_CAUGHT, EVENT_ESCAPED, KIND_HAYSTACK, KIND_OBSTACLE,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const KITCHEN_SECONDS = 200;
const END_LIMIT_SECONDS = 900;

/** The nearest obstacle ahead of the turkey, or null. */
function nextObstacle(state) {
  let nearest = null;
  for (const item of state.items) {
    if (!item.active || item.kind !== KIND_OBSTACLE) continue;
    if (item.x + item.width < state.turkey.x) continue;
    if (nearest === null || item.x < nearest.x) nearest = item;
  }
  return nearest;
}

function nearestHaystack(state) {
  for (const item of state.items) {
    if (item.active && item.kind === KIND_HAYSTACK && item.x > state.turkey.x - 20 && item.x < state.turkey.x + 240) return item;
  }
  return null;
}

/**
 * Steer one step. Times are in seconds to impact at the world's current
 * speed, so the pilot stays right as the run speeds up.
 */
function autopilot(state) {
  const t = state.turkey;
  const onGround = t.y >= FIELD.groundY - t.height - 0.5;
  if (state.farmer.gap < 7 && nearestHaystack(state) !== null && onGround) {
    return { jump: false, slide: false, down: true };
  }
  const obstacle = nextObstacle(state);
  if (obstacle === null) return { jump: false, slide: false, down: false };
  const distance = obstacle.x - (t.x + t.width);
  const timeToImpact = Math.max(0, distance / state.speed);
  if (obstacle.type === 'branch') {
    if (timeToImpact < 0.35 && onGround) return { jump: false, slide: true, down: true };
    return { jump: false, slide: false, down: false };
  }
  if (obstacle.type === 'mud') {
    if (timeToImpact < 0.32 && onGround) return { jump: true, slide: false, down: false };
    return { jump: false, slide: false, down: false };
  }
  if (obstacle.type === 'knife') {
    // Jump late, over the blade, and use the double jump if still rising over it.
    if (timeToImpact < 0.3 && onGround) return { jump: true, slide: false, down: false };
    if (!onGround && t.jumps === 1 && timeToImpact < 0.22) return { jump: true, slide: false, down: false };
    return { jump: false, slide: false, down: false };
  }
  // Jump early enough to be near the apex as the obstacle passes beneath.
  if (onGround && timeToImpact < 0.42) return { jump: true, slide: false, down: false };
  // Airborne and coming down onto the next obstacle: spend the double jump
  // while falling, so the second leap carries the turkey over it.
  if (!onGround && t.jumps === 1 && t.vy > 0 && timeToImpact < 0.3) {
    return { jump: true, slide: false, down: false };
  }
  return { jump: false, slide: false, down: false };
}

/**
 * Set `world` to the named scene (start, play, kitchen or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'kitchen' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, false, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'kitchen' ? KITCHEN_SECONDS : PLAY_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    const steer = autopilot(world.state);
    events = world.step(STEP, steer.jump, steer.slide, steer.down, false);
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
    if (name === 'kitchen' && world.state.distance >= 1080) break;
  }
  const over = world.state.caught || world.state.escaped;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}
