// tests/camera.test.mjs - the camera keeps the mech in view and returns to the street.
import { SANDBOX } from '../src/data/waves.js';
import { updateCamera } from '../src/render/camera.js';
import { DT, check, run, sandbox } from './helpers.mjs';

const view = { w: 1280, h: 720 };
const screenY = (s, y) => (y - s.camera.y) * s.camera.zoom + view.h / 2;
const follow = (s, n) => run(s, n, () => updateCamera(s.camera, s, [], view, DT));
{
  const s = sandbox();
  follow(s, 1);
  check('the street starts in place, without a camera swoop',
    Math.abs(screenY(s, SANDBOX.groundY) - view.h * 0.82) < 1);
  let top = Infinity;
  s.input.jumpPressed = true; s.input.up = true;
  run(s, 200, () => {
    updateCamera(s.camera, s, [], view, DT);
    top = Math.min(top, screenY(s, s.mech.y - s.mech.h));
  });
  check('a long ascent keeps the mech on screen', s.mech.y < SANDBOX.groundY - 600 && top > 20);
  s.input.up = false;
  follow(s, 300);
  check('the camera comes back down to the street', Math.abs(screenY(s, SANDBOX.groundY) - view.h * 0.82) < 2);
}
{
  const s = sandbox();
  follow(s, 1);
  const y = s.camera.y;
  s.input.jumpPressed = true;
  let moved = 0;
  run(s, 50, () => { updateCamera(s.camera, s, [], view, DT); moved = Math.max(moved, Math.abs(s.camera.y - y)); });
  check('a plain jump does not move the camera', moved < 1);
}
