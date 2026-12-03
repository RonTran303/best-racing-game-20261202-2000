// Keyboard and pointer input. Held keys expose the driving controls every
// step; one-shot presses (start, pause, reset, mute) are queued as bit flags
// and taken once by the loop, so a press between frames is never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_MUTE = 8;

const HELD = new Map([
  ['ArrowUp', 'up'], ['KeyW', 'up'],
  ['ArrowDown', 'down'], ['KeyS', 'down'],
  ['ArrowLeft', 'left'], ['KeyA', 'left'],
  ['ArrowRight', 'right'], ['KeyD', 'right'],
  ['Space', 'drift'],
  ['ShiftLeft', 'nitro'], ['ShiftRight', 'nitro'],
]);
const ONESHOT = new Map([
  ['Enter', ACTION_CONFIRM],
  ['KeyP', ACTION_PAUSE], ['Escape', ACTION_PAUSE],
  ['KeyR', ACTION_RESET],
  ['KeyM', ACTION_MUTE],
]);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    const name = HELD.get(event.code);
    if (name) held[name] = true;
    else if (event.code === 'Space') held.drift = true;
    else if (ONESHOT.has(event.code)) {
      if (!event.repeat) actions |= ONESHOT.get(event.code);
    } else if (event.code === 'Space') held.drift = true;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const name = HELD.get(event.code);
    if (name) held[name] = false;
    if (event.code === 'Space') held.drift = false;
  });
  window.addEventListener('blur', () => {
    for (const key of Object.keys(held)) held[key] = false;
  });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  return {
    held,
    /** Steering as -1 (left), 0 or 1 (right). */
    steer() { return (held.right ? 1 : 0) - (held.left ? 1 : 0); },
    /** Throttle as -1 (brake/reverse), 0 or 1 (accelerate). */
    throttle() { return (held.up ? 1 : 0) - (held.down ? 1 : 0); },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
