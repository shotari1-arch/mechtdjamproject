// tests/mech-shields.test.mjs - the shields of the mech come back after a pause, and they show only while they are hit.
import { SHIELD } from '../src/data/damage.js';
import { FRAMES } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';
import { ENEMIES } from '../src/data/enemies.js';
import { RECHARGE } from '../src/data/tuning.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { SLOT_KEYS, damageMechSlot } from '../src/sim/mechHurt.js';
import { DT, breakSlot, check, count, run, sandbox } from './helpers.mjs';

const steps = time => Math.round(time / DT);
{
  const s = sandbox([], 'duelist'), arm = s.mech.slots.leftArm;
  damageMechSlot(s, 'leftArm', arm.maxShield * 0.6);
  const left = arm.shield; run(s, steps(RECHARGE.delay) - 5);
  check('a shield that was hit waits', arm.shield === left);
  run(s, steps(1 / RECHARGE.rate) + 10);
  check('then it is full again', arm.shield === arm.maxShield);
}
{
  const s = sandbox([], 'duelist'), arm = s.mech.slots.leftArm;
  damageMechSlot(s, 'leftArm', 999); s.events.length = 0;
  check('a broken shield stays down longer', count(run(s, steps(RECHARGE.reboot) - 5), 'SHIELD_UP') === 0 && arm.shield === 0);
  const up = run(s, steps(1 / RECHARGE.rate) + 10).filter(e => e.type === 'SHIELD_UP');
  check('and comes back with a signal', up.length === 1 && up[0].slot === 'leftArm' && arm.shield === arm.maxShield);
  damageMechSlot(s, 'leftArm', 999); run(s, steps(RECHARGE.reboot) - 20); damageMechSlot(s, 'leftArm', 1); run(s, 60);
  check('a hit on the armor starts the pause anew', arm.shield === 0 && arm.hp < arm.maxHp);
  breakSlot(s, 'rightLeg'); run(s, steps(RECHARGE.reboot + 2));
  check('a part that is off gets no shield', s.mech.slots.rightLeg.shield === 0);
}
{ // the blow of an elite lights a fresh shield before one breaks it
  const worst = Math.max(...ENEMIES.mauler.melee.map(m => m.damage)), own = PARTS.filter(p => p.shield && p.frame in FRAMES);
  check('every fresh shield holds the first blow', own.length === 28 && own.every(p => p.shield > worst));
}

await loadPartImages();
{
  const s = sandbox([], 'duelist'), fx = createEffects(s, () => 2), play = n => { for (let i = 0; i < n; i++) updateEffects(fx, s, run(s, 1), DT); };
  play(2);
  check('a shield nobody hits is not drawn', Object.keys(fx.figure.shields).length === 0);
  damageMechSlot(s, 'leftArm', 5); play(1);
  check('a hit runs over the whole machine', fx.figure.shields.leftArm.groups.includes('leg1') && fx.figure.shields.leftArm.groups.includes('head'));
  play(steps(SHIELD.time) + 2);
  check('and is gone again', Object.keys(fx.figure.shields).length === 0);
  damageMechSlot(s, 'leftArm', 999); play(1);
  check('a burst stays with its part', fx.figure.shields.leftArm.groups.join() === 'arm0');
  play(steps(RECHARGE.reboot + 1));
  check('it comes back without a show', s.mech.slots.leftArm.shield > 0 && Object.keys(fx.figure.shields).length === 0);
}
