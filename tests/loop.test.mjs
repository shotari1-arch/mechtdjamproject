// tests/loop.test.mjs - fixed-step loop, hit-stop, input lifetime and input buffering.
import { createState, releaseHeldInput } from '../src/state.js';
import { FIXED_DT, advance } from '../src/loop.js';
import { dashCooldownForMass } from '../src/sim/mech.js';
import { spawnElite } from '../src/sim/enemies.js';
import { check, count, run, sandbox } from './helpers.mjs';

// --- Fixed step ---
{
  const s = sandbox();
  const rest = advance(s, FIXED_DT * 2.5);
  check('the loop runs whole steps and keeps the remainder',
    Math.abs(s.time - FIXED_DT * 2) < 1e-9 && Math.abs(rest - FIXED_DT * 0.5) < 1e-9);
}
{
  const s = sandbox();
  s.input.jumpPressed = true;
  advance(s, FIXED_DT * 0.5);
  check('a key press survives a frame without a step', s.input.jumpPressed === true);
  advance(s, FIXED_DT);
  check('a key press is consumed by the first step', s.input.jumpPressed === false && s.mech.vy < 0);
}
{
  const s = sandbox();
  spawnElite(s, s.mech.x + 100);
  s.enemies[0].state = 'telegraph';
  s.input.dashPressed = true;
  const rest = advance(s, FIXED_DT * 3);
  check('hit-stop freezes the rest of the frame', s.hitStop > 0 && s.time < FIXED_DT * 1.5 && rest === 0);
}

// --- Input lifetime ---
{
  const old = createState();
  Object.assign(old.input, { right: true, fireL: true, mouseX: 640, mouseY: 200, dashPressed: true, restartPressed: true });
  const s = createState(old.input);
  check('a restart keeps held keys and the mouse position',
    s.input.right && s.input.fireL && s.input.mouseX === 640 && s.input.mouseY === 200);
  check('a restart drops pending key presses', !s.input.dashPressed && !s.input.restartPressed);
}
{
  const s = createState();
  Object.assign(s.input, { left: true, up: true, fireR: true, dashPressed: true, mouseX: 300 });
  releaseHeldInput(s.input);
  check('losing focus releases every key and button but keeps the mouse position',
    Object.entries(s.input).every(([k, v]) => k.startsWith('mouse') || v === false) && s.input.mouseX === 300);
}

// --- Dash buffer ---
function dashPressedBeforeReady(seconds) {
  const s = sandbox();
  s.mech.dashCd = seconds;
  s.input.dashPressed = true;
  return count(run(s, 30), 'DASH');
}
check('a dash pressed 0.1 s early fires when the cooldown ends', dashPressedBeforeReady(0.1) === 1);
check('a dash pressed 0.3 s early is forgotten', dashPressedBeforeReady(0.3) === 0);
{
  const s = sandbox();
  s.input.dashPressed = true;
  check('one press gives one dash', count(run(s, Math.ceil(dashCooldownForMass(s.mech.mass) * 60) + 10), 'DASH') === 1);
}
