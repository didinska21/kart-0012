// Keyboard + mouse input. Arrows/WASD drive, Space drifts, Shift spends
// slipstream charge, E or mouse click fires the item. Holding the mouse
// also steers toward the pointer for players who prefer it.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    steer: 0, throttle: 0, brake: 0, drift: false, boost: false,
    useItem: false, mouseX: 640, mouseY: 360, mouseDown: false,
    pressed: new Set(), anyKey: false,
  };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) input.pressed.add(e.code);
    keys.add(e.code);
    input.anyKey = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (1280 / r.width);
    input.mouseY = (e.clientY - r.top) * (720 / r.height);
  });
  canvas.addEventListener('pointerdown', (e) => {
    input.mouseDown = true;
    input.pressed.add('MouseClick');
    input.anyKey = true;
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (1280 / r.width);
    input.mouseY = (e.clientY - r.top) * (720 / r.height);
  });
  addEventListener('pointerup', () => { input.mouseDown = false; });

  input.poll = (playerAngle) => {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    input.steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (input.steer === 0 && input.mouseDown) {
      // Mouse steering: turn toward the pointer relative to screen centre.
      const dx = input.mouseX - 640;
      input.steer = Math.max(-1, Math.min(1, dx / 260));
      void playerAngle;
    }
    input.throttle = (keys.has('ArrowUp') || keys.has('KeyW')) ? 1 : 0;
    input.brake = (keys.has('ArrowDown') || keys.has('KeyS')) ? 1 : 0;
    input.drift = keys.has('Space');
    input.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.useItem = input.pressed.has('KeyE') || input.pressed.has('MouseClick');
    return input;
  };
  input.endFrame = () => input.pressed.clear();
  return input;
}
