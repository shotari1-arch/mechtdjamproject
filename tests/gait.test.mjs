// tests/gait.test.mjs - foot placement of the mech rig, driven by the real simulation.
import { SANDBOX } from '../src/data/waves.js';
import { damageMechSlot } from '../src/sim/mech.js';
import { createGait, updateGait } from '../src/render/gait.js';
import { DT, check, run, sandbox, step } from './helpers.mjs';

const ground = SANDBOX.groundY;
function walker(layout) {
  const s = sandbox(layout);
  const gait = createGait();
  const draw = () => updateGait(gait, s.mech, DT, () => ground);
  draw();
  return { s, gait, draw };
}
const onGround = foot => foot.y > ground - 0.5;

// --- Steady walk ---
function walkStats(prepare) {
  const w = walker();
  if (prepare) prepare(w.s);
  w.s.input.right = true;
  run(w.s, 60, w.draw);
  const swings = [0, 0], ahead = [-99, -99];
  let slip = 0, bothUp = 0, prev = null, touchdowns = 0, heard = 0;
  for (let i = 0; i < 180; i++) {
    heard += step(w.s).filter(ev => ev.type === 'FOOTSTEP').length;
    w.draw();
    const now = w.gait.feet.map(f => ({ x: f.x, down: onGround(f) }));
    now.forEach((f, k) => {
      if (!f.down) swings[k]++;
      ahead[k] = Math.max(ahead[k], f.x - w.s.mech.x);
      if (prev && f.down && prev[k].down) slip = Math.max(slip, Math.abs(f.x - prev[k].x));
      if (prev && f.down && !prev[k].down) touchdowns++;
    });
    if (!now[0].down && !now[1].down) bothUp++;
    prev = now;
  }
  return { swings, ahead, slip, bothUp, touchdowns, heard };
}
{
  const r = walkStats();
  check('both legs swing while walking', r.swings[0] > 30 && r.swings[1] > 30);
  check('a planted foot does not slide', r.slip < 0.5);
  check('one foot is always on the ground', r.bothUp === 0);
  check('every footstep event matches a touchdown', r.heard > 4 && Math.abs(r.heard - r.touchdowns) <= 1);
}
{
  const r = walkStats(s => damageMechSlot(s, 'legs', 9999));
  check('broken legs limp: the right step is shorter', r.ahead[1] > 0 && r.ahead[1] < r.ahead[0] * 0.6);
}

// --- Standing ---
{
  const w = walker();
  run(w.s, 30, w.draw);
  const x = w.gait.feet.map(f => f.x);
  w.s.input.fireL = true;
  run(w.s, 8, w.draw);
  check('one rifle shot does not move the feet of a standing mech', w.gait.feet.every((f, i) => f.x === x[i]));
}
{
  const w = walker();
  w.s.input.right = true;
  run(w.s, 47, w.draw);
  w.s.input.right = false;
  run(w.s, 60, w.draw);
  const [l, r] = w.gait.feet.map(f => f.x - w.s.mech.x);
  check('stopping plants both feet under the hip', w.gait.feet.every(onGround) && l < 0 && r > 0 && r - l < 50);
}

// --- Dash and reach ---
{
  const w = walker();
  w.s.input.right = true;
  let reach = 0;
  const track = () => {
    w.draw();
    for (const f of w.gait.feet) reach = Math.max(reach, Math.hypot(f.x - w.s.mech.x, f.y - (w.s.mech.y - 52)));
  };
  run(w.s, 30, track);
  w.s.input.dashPressed = true;
  run(w.s, 60, track);
  w.s.input.right = false; w.s.input.left = true;
  run(w.s, 60, track);
  w.s.input.jumpPressed = true;
  run(w.s, 60, track);
  check('feet stay within leg reach through dash, turn and jump', reach < 66);
}
