// tests/camera.test.mjs - the frame follows the mech, returns to the street and zooms on a clash.
import { spawnElite } from '../src/sim/enemies.js';
import { createCamera, defaultZoom, resizeCamera, screenToWorld, updateCamera } from '../src/render/camera.js';
import { pxX, pxY } from '../src/render/space.js';
import { DT, check, placeMech, run, sandbox } from './helpers.mjs';

const still = { x: 0, y: 0 };
function setup(x = 1000) {
  const s = sandbox(), cam = createCamera(s.mech.body);
  placeMech(s, x); cam.x = pxX(x); resizeCamera(cam, 1280, 720, 2);
  return { s, cam, follow: (n, each) => run(s, n, () => { updateCamera(cam, s, [], still, DT); if (each) each(); }) };
}
check('the picture scale is a whole number that grows with the window', defaultZoom(360) === 1 && defaultZoom(720) === 2 && defaultZoom(2160) === 4);
{
  const { s, cam, follow } = setup();
  check('the buffer covers the window at the chosen scale', cam.w === 640 && cam.h === 360);
  follow(1);
  const street = cam.ky;
  s.input.up = true;
  let top = Infinity;
  follow(200, () => { top = Math.min(top, pxY(s.mech.y - s.mech.h) - cam.ky); });
  check('a long climb keeps the mech in the frame', s.grid.groundY - s.mech.y > 300 && top > 5);
  s.input.up = false;
  follow(400);
  check('the frame comes back down to the street', Math.abs(cam.ky - street) <= 1);
}
{
  const { s, cam, follow } = setup();
  s.input.mouseWorldX = s.mech.x + 400; follow(120);
  const right = cam.x - pxX(s.mech.x);
  s.input.mouseWorldX = s.mech.x - 400; follow(200);
  check('the frame leads toward the facing', right > 60 && cam.x - pxX(s.mech.x) < -60);
  s.input.mouseWorldX = s.mech.x - 400;
  spawnElite(s, s.mech.x + 200); s.enemies[0].state = 'recover'; s.enemies[0].stateT = -99;
  follow(120);
  check('a nearby elite is taken into the frame', cam.x > pxX(s.mech.x) + 60);
}
{
  const { s, cam, follow } = setup(70);
  follow(200);
  check('the frame stops at the end of the street', cam.kx === 0);
}
{
  const { s, cam } = setup();
  updateCamera(cam, s, [{ type: 'CLASH' }], still, DT);
  let peak = 0, at = 0;
  for (let t = DT; t < 1.5; t += DT) { updateCamera(cam, s, [], still, DT); if (cam.zoom > peak) { peak = cam.zoom; at = t; } }
  check('a clash zooms in to 1.18', peak > 1.16 && peak <= 1.18);
  check('the zoom holds for 0.4 s and then releases', Math.abs(at - 0.4) < 0.03 && cam.zoom < 1.01);
}
{
  const { s, cam, follow } = setup();
  follow(60);
  for (const zoom of [1, 1.18]) {
    cam.zoom = zoom;
    const p = screenToWorld(cam, 640 + 2 * zoom * (pxX(1100) - cam.kx - 320), 360 + 2 * zoom * (pxY(500) - cam.ky - 180));
    check(`the cursor maps back to the street at zoom ${zoom}`, Math.abs(p.x - 1100) < 0.01 && Math.abs(p.y - 500) < 0.01);
  }
}
