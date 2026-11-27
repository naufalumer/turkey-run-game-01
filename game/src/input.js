// Keyboard, mouse and touch input. Jump and slide are one-shot presses queued as
// bit flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice; held keys are read every frame for hiding.

export const ACTION_JUMP = 1;
export const ACTION_SLIDE = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const SLIDE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let downHeld = false;
  let actions = 0;

  function press(code, repeat) {
    if (repeat) return;
    if (JUMP.has(code)) actions |= ACTION_JUMP | ACTION_CONFIRM;
    else if (SLIDE.has(code)) actions |= ACTION_SLIDE;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (RESTART.has(code)) actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', (event) => {
    if (SLIDE.has(event.code)) downHeld = true;
    if (
      JUMP.has(event.code) || SLIDE.has(event.code) || CONFIRM.has(event.code) ||
      PAUSE.has(event.code) || MUTE.has(event.code) || RESTART.has(event.code)
    ) {
      press(event.code, event.repeat);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (SLIDE.has(event.code)) downHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    downHeld = false;
  });
  // Click or tap: jump while playing, confirm on the menus.
  target.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    actions |= ACTION_JUMP | ACTION_CONFIRM;
  });

  return {
    /** True while the slide/hide key is held down. */
    downHeld() {
      return downHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
