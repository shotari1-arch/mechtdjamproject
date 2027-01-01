// tests/camera.test.mjs - the camera keeps the mech in view and returns to the street.
import { SANDBOX } from '../src/data/waves.js';
import { createCamera, updateCamera } from '../src/render/camera.js';
import { DT, check, run, sandbox } from './helpers.mjs';

const view = { w: 1280, h: 720 };
const screenY = (cam, y) => (y - cam.y) * cam.zoom + view.h / 2;
const follow = (cam, s, n) => run(s, n, () => updateCamera(cam, s, [], view, DT));
{
  const s = sandbox(), cam = createCamera();
  follow(cam, s, 1);
  check('the street starts in place, without a camera swoop',
    Math.abs(screenY(cam, SANDBOX.groundY) - view.h * 0.82) < 1);
  let top = Infinity;
  s.input.jumpPressed = true; s.input.up = true;
  run(s, 200, () => {
    updateCamera(cam, s, [], view, DT);
    top = Math.min(top, screenY(cam, s.mech.y - s.mech.h));
  });
  check('a long ascent keeps the mech on screen', s.mech.y < SANDBOX.groundY - 600 && top > 20);
  s.input.up = false;
  follow(cam, s, 300);
  check('the camera comes back down to the street', Math.abs(screenY(cam, SANDBOX.groundY) - view.h * 0.82) < 2);
}
{
  const s = sandbox(), cam = createCamera();
  follow(cam, s, 1);
  const y = cam.y;
  s.input.jumpPressed = true;
  let moved = 0;
  run(s, 50, () => { updateCamera(cam, s, [], view, DT); moved = Math.max(moved, Math.abs(cam.y - y)); });
  check('a plain jump does not move the camera', moved < 1);
}

// --- Clash zoom ---
{
  const s = sandbox();
  const cam = createCamera();
  updateCamera(cam, s, [{ type: 'CLASH' }], view, DT);
  let peak = 0, over = 0;
  for (let t = DT; t < 1.5; t += DT) {
    updateCamera(cam, s, [], view, DT);
    peak = Math.max(peak, cam.zoom);
    if (peak === cam.zoom) over = t;
  }
  check('a clash zooms in to 1.18', peak > 1.16 && peak <= 1.18);
  check('the zoom holds for 0.4 s and then releases', Math.abs(over - 0.4) < 0.03 && cam.zoom < 1.01);
}
{
  const s = sandbox();
  const before = JSON.stringify({ ...s, grid: null });
  const cam = createCamera();
  for (let i = 0; i < 30; i++) updateCamera(cam, s, [{ type: 'CLASH' }], view, DT);
  check('the camera only reads the game state', JSON.stringify({ ...s, grid: null }) === before && !('camera' in s));
}
