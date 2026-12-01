// Sprout Hollow — keyboard and pointer input. One-shot key presses are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost or counted twice.
// Pointer moves and clicks are reported in logical 1280x720 coordinates.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_END_DAY = 4;
export const ACTION_MUTE = 8;
export const ACTION_REFILL = 16;
export const ACTION_SHOP = 32;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const END_DAY = new Set(['KeyN']);
const MUTE = new Set(['KeyM']);
const REFILL = new Set(['KeyR']);
const SHOP = new Set(['KeyB']);
const CAN = new Set(['KeyW', 'Digit0']);
const SEED_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

export function createInput(canvas) {
  let actions = 0;
  let seedKey = -1;
  let canKey = false;
  let pointerX = 0;
  let pointerY = 0;
  let pointerInside = false;
  let clickX = -1;
  let clickY = -1;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (END_DAY.has(event.code)) actions |= ACTION_END_DAY;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else if (REFILL.has(event.code)) actions |= ACTION_REFILL;
    else if (SHOP.has(event.code)) actions |= ACTION_SHOP;
    else if (CAN.has(event.code)) canKey = true;
    else if (SEED_KEYS.includes(event.code)) seedKey = SEED_KEYS.indexOf(event.code);
    else return;
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', (event) => {
    const pos = toLogical(event);
    pointerX = pos.x;
    pointerY = pos.y;
    pointerInside = true;
  });
  canvas.addEventListener('pointerleave', () => {
    pointerInside = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const pos = toLogical(event);
    clickX = pos.x;
    clickY = pos.y;
    pointerX = pos.x;
    pointerY = pos.y;
    pointerInside = true;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    pointerInside = false;
  });

  return {
    pointer() {
      return { x: pointerX, y: pointerY, inside: pointerInside };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Index 0-5 of a seed key pressed since the last call, or -1. */
    takeSeedKey() {
      const taken = seedKey;
      seedKey = -1;
      return taken;
    },
    /** True when W or 0 was pressed since the last call. */
    takeCanKey() {
      const taken = canKey;
      canKey = false;
      return taken;
    },
    /** {x, y} of a click since the last call, or null. */
    takeClick() {
      if (clickX < 0) return null;
      const click = { x: clickX, y: clickY };
      clickX = -1;
      clickY = -1;
      return click;
    },
  };
}
