// input-controls.js — keyboard and mouse flying: arrows/WASD for pitch and
// bank, Shift/Ctrl for throttle, mouse position steering, Space or click
// to drop a supply pod, and the menu/pause/mute keys.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false, seenAt: -10 };

  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    hooks.onKey(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
    mouse.active = true;
    mouse.seenAt = performance.now() / 1000;
  });
  canvas.addEventListener('mousedown', e => { e.preventDefault(); hooks.onClick(); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    hooks.onWheel(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });

  // Current control deflections, each -1..1. Keyboard wins while held;
  // otherwise the mouse position relative to centre steers the plane.
  function readControls(now) {
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;
    const keyboardFlying = pitch !== 0 || roll !== 0;
    if (!keyboardFlying && mouse.active && now - mouse.seenAt < 6) {
      const dx = (mouse.x - 0.5) * 2, dy = (0.5 - mouse.y) * 2;
      if (Math.abs(dx) > 0.08) roll = clamp(dx * 1.25);
      if (Math.abs(dy) > 0.08) pitch = clamp(dy * 1.15);
    }
    return { pitch, roll, throttleDelta };
  }
  return { readControls, keys };
}
function clamp(v) { return Math.max(-1, Math.min(1, v)); }
