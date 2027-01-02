// tests/life.test.mjs - a machine that is never stiff: it leans into its aim and its dashes, its weapons throw it back, blows
// rock it, it crouches when an enemy is near, and what it breaks makes the world stop for a moment.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { IMPACT } from '../src/data/tuning.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { createCamera, resizeCamera, updateCamera } from '../src/render/camera.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { poseRig } from '../src/render/pixel/rigPose.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { spawnElite } from '../src/sim/elites.js';
import { finish } from '../src/sim/hurt.js';
import { DT, breakPart, check, run, sandbox } from './helpers.mjs';

await loadPartImages();
function stage(id) {
  const s = sandbox([], id, { core: id }), fx = createEffects(s, () => 2);
  s.input.mouseWorldX = s.mech.x + 400; s.input.mouseWorldY = s.mech.y - 60;
  const look = () => { const side = s.mech.facing, at = poseRig(fx.figure.motion, s.mech.body.pose, s.mech.body, side), t = at['torso:torso']; return { trunk: t.a, x: (t.x - s.mech.body.x * SCALE) * side, hips: t.y }; };
  const play = (n, each) => { for (let i = 0; i < n; i++) { updateEffects(fx, s, run(s, 1), DT); if (each) each(look()); } return look(); };
  play(50); return { s, fx, play, look };
}
const reach = (play, n, k) => { let lo = Infinity, hi = -Infinity; play(n, q => { lo = Math.min(lo, q[k]); hi = Math.max(hi, q[k]); }); return [lo, hi]; };

for (const id in FRAMES) {
  {
    const { s, play } = stage(id); spawnElite(s, s.mech.x + 300); Object.assign(s.enemies[0], { state: 'recover', stateT: -99 }); s.input.mouseWorldY = s.mech.y - 400; const up = play(50).trunk; s.input.mouseWorldY = s.mech.y + 200; const down = play(50).trunk;
    check(`${id}: the trunk follows the aim up and down`, up - down > 0.12);
  }
  {
    const { s, play, look } = stage(id), rest = look().trunk; s.dashStyle = 'boost'; s.input.dashPressed = true; s.input.right = true;
    check(`${id}: it throws itself into a boost`, reach(play, 14, 'trunk')[0] < rest - 0.2);
  }
  {
    const { s, play, look } = stage(id), rest = look(); damageMechSlot(s, 'head', 30, null, { by: 'crush', dx: -1, dy: 0 });
    const [lo, hi] = reach(play, 20, 'trunk'); check(`${id}: a blow rocks it`, hi > rest.trunk + 0.06 && hi - lo > 0.08);
    check(`${id}: and it comes to rest again`, Math.abs(play(90).trunk - rest.trunk) < 0.05);
  }
  {
    const { s, play, look } = stage(id), calm = look().hips; spawnElite(s, s.mech.x + 300); Object.assign(s.enemies[0], { state: 'recover', stateT: -99 });
    const low = play(60).hips; if (process.env.SHOW) console.log(id, (low - calm).toFixed(1)); check(`${id}: an enemy near, and it crouches ready to jump`, low > calm + 1.5);
  }
  if (!['carrier'].includes(id)) {
    const { s, play, look } = stage(id), rest = look(); s.input.fireRPressed = s.input.fireR = true;
    const back = reach(play, 45, 'trunk')[1], heavy = !['gunslinger', 'duelist'].includes(id);
    if (process.env.SHOW) console.log(id, 'back', (back - rest.trunk).toFixed(3));     check(`${id}: ${CORES[id].second} throws the trunk back`, back > rest.trunk + (heavy ? 0.06 : 0.015));
  }
}
{ // the world stops
  const s = sandbox(); spawnElite(s, s.mech.x + 200); const e = s.enemies[0];
  breakPart(s, e, 'leftArm'); check('a part that comes off an elite stops the world for a moment', s.hitStop === IMPACT.part);
  s.hitStop = 0; finish(s, e, { by: 'shell' }); run(s, 1); check('its death for longer', s.hitStop === IMPACT.kill && IMPACT.kill > IMPACT.part && IMPACT.kill < 0.15);
}
{ // the camera
  const s = sandbox(), cam = createCamera(s.mech.body); resizeCamera(cam, 1280, 720, 2);
  const go = (n, ev = []) => { for (let i = 0; i < n; i++) { run(s, 1); updateCamera(cam, s, i ? [] : ev, { x: 0, y: 0 }, DT); } };
  s.input.mouseWorldX = s.mech.x + 100; go(200); const near = cam.x; s.input.mouseWorldX = s.mech.x + 420; go(100);
  check('the camera looks where the player aims', cam.x > near + 25);
  const x = cam.kx; updateCamera(cam, s, [{ type: 'HIT_ENEMY', blade: true, heavy: true, dx: 1 }], { x: 0, y: 0 }, DT); go(3);
  check('and goes along with a heavy blow', cam.kx > x + 2); go(60); check('and back', Math.abs(cam.kx - x) <= 1);
}
