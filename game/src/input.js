import { DIRECTIONS } from './config.js';

// Keyboard, mouse, and swipe all speak the same small language of intents,
// so the game rules in main.js never care which device the gardener used.
const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function directionNamed(name) {
  return DIRECTIONS.find((direction) => direction.name === name) || null;
}

export function bindKeyboard(handlers) {
  const held = new Set();
  window.addEventListener('keydown', (event) => {
    const directionName = KEY_DIRECTIONS[event.code];
    if (directionName) {
      event.preventDefault();
      if (!held.has(directionName)) {
        held.add(directionName);
        handlers.onDirection(directionNamed(directionName));
      }
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyC') handlers.onCompass();
    if (event.code === 'KeyX') handlers.onShears();
    if (event.code === 'KeyR') handlers.onRestart();
    if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
    if (event.code === 'Enter' || event.code === 'Space') handlers.onConfirm();
  });
  window.addEventListener('keyup', (event) => {
    const directionName = KEY_DIRECTIONS[event.code];
    if (directionName) {
      held.delete(directionName);
      handlers.onDirectionReleased(directionNamed(directionName));
    }
  });
  window.addEventListener('blur', () => {
    held.clear();
    handlers.onDirectionReleased(null);
  });
  return held;
}

export function bindPointer(canvas, handlers) {
  let swipeStart = null;
  canvas.addEventListener('pointerdown', (event) => {
    swipeStart = { x: event.clientX, y: event.clientY, time: performance.now() };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    const distance = Math.hypot(dx, dy);
    swipeStart = null;
    if (distance > 34) {
      const name = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'east' : 'west')
        : (dy > 0 ? 'south' : 'north');
      handlers.onDirection(directionNamed(name));
      return;
    }
    const rect = canvas.getBoundingClientRect();
    handlers.onTap({
      px: ((event.clientX - rect.left) / rect.width) * canvas.width,
      py: ((event.clientY - rect.top) / rect.height) * canvas.height,
    });
  });
  canvas.addEventListener('pointercancel', () => { swipeStart = null; });
}
