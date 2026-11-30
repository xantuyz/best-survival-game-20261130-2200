// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (craft, eat, swing, pause, confirm) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. The mouse position
// is kept in playfield coordinates (the renderer scales the canvas to the window).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_TORCH = 4;
export const ACTION_BRAZIER = 8;
export const ACTION_FLARE = 16;
export const ACTION_EAT = 32;
export const ACTION_REFILL = 64;
export const ACTION_SWING = 128;
export const ACTION_CRAFT = 256;
export const ACTION_MUTE = 512;
export const ACTION_CLICK = 1024;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const ONE_SHOT = new Map([
  ['Digit1', ACTION_TORCH],
  ['Digit2', ACTION_BRAZIER],
  ['Digit3', ACTION_FLARE],
  ['KeyE', ACTION_EAT],
  ['KeyQ', ACTION_REFILL],
  ['Space', ACTION_SWING],
  ['KeyC', ACTION_CRAFT],
  ['KeyM', ACTION_MUTE],
]);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  const mouse = { x: 640, y: 360, inside: false };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
    mouse.inside = true;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (ONE_SHOT.has(event.code)) {
      if (!event.repeat) actions |= ONE_SHOT.get(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
  });
  canvas.addEventListener('pointermove', toField);
  canvas.addEventListener('pointerdown', (event) => {
    toField(event);
    actions |= ACTION_CLICK;
    event.preventDefault();
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });

  return {
    /** Steering as {x, y}, each -1, 0 or 1, normalised by the caller. */
    direction() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The mouse position in playfield coordinates. */
    mouse() {
      return mouse;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
