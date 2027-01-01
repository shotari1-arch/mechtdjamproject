// tests/debris-limb.test.mjs - a broken arm falls off as debris.
import { SANDBOX } from '../src/data/waves.js';
import { damageMechSlot } from '../src/sim/mech.js';
import { createVfx, handleVfxEvent, updateVfx } from '../src/render/vfx.js';
import { DT, block, check, sandbox } from './helpers.mjs';
import { surfaceBelow } from '../src/sim/buildings.js';

function breakSlot(key, layout = [], lift = 0) {
  const s = sandbox(layout);
  s.mech.y -= lift;
  damageMechSlot(s, key, 9999);
  const vfx = createVfx();
  for (const ev of s.events) handleVfxEvent(vfx, ev);
  return { s, vfx };
}
function settle({ s, vfx }, seconds) {
  for (let t = 0; t < seconds; t += DT) updateVfx(vfx, DT, (x, y) => surfaceBelow(s.grid, x, y));
  return vfx.limbs[0];
}
{
  const r = breakSlot('rightArm');
  check('a broken arm drops off', r.vfx.limbs.length === 1 && r.vfx.limbs[0].y < SANDBOX.groundY - 50);
  const limb = settle(r, 2);
  check('it comes to rest on the street', limb.vx === 0 && limb.vy === 0 && Math.abs(limb.y - SANDBOX.groundY) < 8);
  settle(r, 20);
  check('it disappears in the end', r.vfx.limbs.length === 0);
}
{
  const limb = settle(breakSlot('leftArm', [block(4, 30, 3)], 84), 2);
  check('on a roof it comes to rest on the roof', Math.abs(limb.y - (SANDBOX.groundY - 84)) < 8);
}
check('broken legs stay on the mech', breakSlot('legs').vfx.limbs.length === 0);
