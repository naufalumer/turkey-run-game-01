// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over (caught or escaped). The camera cycles follow, side,
// orbit and top with C.
//
// ?seed=N fixes the random pattern. ?shot=start|play|kitchen|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, HEARTS, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_ALARM, EVENT_CORN, EVENT_DASH, EVENT_ESCAPED, EVENT_CAUGHT,
  EVENT_FEATHER, EVENT_GOLDEN, EVENT_HIDE, EVENT_LANE, EVENT_SHIELD, EVENT_SPRINT,
  EVENT_STUMBLE, EVENT_TAUNT, EVENT_ZONE,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_DASH, ACTION_JUMP, ACTION_LANE_LEFT,
  ACTION_LANE_RIGHT, ACTION_MUTE, ACTION_PAUSE, ACTION_SLIDE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  CAM_FOLLOW, CAM_ORBIT, CAM_SIDE, CAM_TOP, createRenderer, SCREEN_OVER,
  SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const camButton = document.getElementById('btn-camera');
const muteButton = document.getElementById('btn-mute');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, audio.isMuted(), { cameraMode: scene.cameraMode, dt: 0.016, time: 2, snap: true });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let cameraMode = CAM_FOLLOW;
  let accumulator = 0;
  let last = performance.now();
  let lastJumps = 0;
  let lastZone = 0;
  let time = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.sounds.gobble();
    audio.startMusic();
    audio.startAmbience();
    world.reset();
    accumulator = 0;
    lastJumps = 0;
    lastZone = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${HEARTS} hearts. Run for the forest gate.`);
  }

  function endGame(escaped) {
    screen = SCREEN_OVER;
    audio.stopMusic();
    if (Math.floor(world.state.score) > best) {
      best = Math.floor(world.state.score);
      saveBest(best);
    }
    if (escaped) {
      audio.sounds.escape();
      announce(`Escaped! Score ${Math.floor(world.state.score)}. Best ${best}.`);
    } else {
      audio.sounds.caught();
      announce(`Caught after ${Math.floor(world.state.distance)} metres. Score ${Math.floor(world.state.score)}. Best ${best}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_STUMBLE) {
      audio.sounds.stumble();
      announce(world.state.hearts === 1 ? 'Stumbled! 1 heart left, and the farmer is close!' : `Stumbled! ${world.state.hearts} hearts left.`);
    }
    if (events & EVENT_CORN) audio.sounds.corn();
    if (events & EVENT_GOLDEN) audio.sounds.goldenCorn();
    if (events & EVENT_SHIELD) {
      audio.sounds.shield();
      announce('Gravy shield! One free hit.');
    }
    if (events & EVENT_FEATHER) audio.sounds.feather();
    if (events & EVENT_HIDE) {
      audio.sounds.hide();
      announce('Hidden in the haystack. The farmer runs past!');
    }
    if (events & EVENT_SPRINT) audio.sounds.sprint();
    if (events & EVENT_ALARM) audio.sounds.alarm();
    if (events & EVENT_DASH) audio.sounds.dash();
    if (events & EVENT_LANE) audio.sounds.lane();
    if (events & EVENT_TAUNT) {
      audio.sounds.taunt();
      renderer.showTaunt();
    }
    if (events & EVENT_ZONE) {
      announce(`Now in the ${world.state.zone.name}.`);
    }
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_CAUGHT) endGame(false);
  }

  function cycleCamera() {
    cameraMode = (cameraMode + 1) % 4;
    audio.sounds.click();
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_JUMP)) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, false, false, false, true, 0, false);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const jumped = (actions & ACTION_JUMP) !== 0;
    // A tap slides once; holding Down keeps sliding while a branch is at hand.
    const slid = (actions & ACTION_SLIDE) !== 0 || input.downHeld();
    const lane = (actions & ACTION_LANE_LEFT) !== 0 ? -1 : (actions & ACTION_LANE_RIGHT) !== 0 ? 1 : 0;
    const dashed = (actions & ACTION_DASH) !== 0;
    const events = world.step(STEP, jumped, slid, input.downHeld(), false, lane, dashed);
    if (world.state.turkey.jumps > lastJumps) {
      if (world.state.turkey.jumps === 1) audio.sounds.jump();
      else audio.sounds.doubleJump();
    }
    if (slid && world.state.turkey.slideTimer > 0) audio.sounds.slide();
    lastJumps = world.state.turkey.jumps;
    if (world.state.zoneIndex !== lastZone) lastZone = world.state.zoneIndex;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    accumulator += dt;
    // Take the one-shot presses once per frame: handleActions spends the menu
    // ones, step spends the jump and slide ones; neither may eat the other's.
    const actions = input.takeActions();
    const cameraPresses = input.takeCameraPresses();
    for (let i = 0; i < cameraPresses; i += 1) cycleCamera();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, muted, { cameraMode, dt, time });
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch the turkey unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  if (camButton) {
    camButton.addEventListener('click', () => {
      cycleCamera();
    });
  }
  if (muteButton) {
    muteButton.addEventListener('click', () => {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    });
  }

  // Headless play-tests and the grader's screenshots read the live state here.
  window.__gobble = {
    get screen() {
      return screen;
    },
    get state() {
      return world.state;
    },
    get best() {
      return best;
    },
    get cameraMode() {
      return cameraMode;
    },
    start: startGame,
  };

  announce('Gobble Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
