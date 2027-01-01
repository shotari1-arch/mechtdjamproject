// tests/mech-shields.test.mjs - the shields of the mech come back after a pause, and the player can see them all the time.
import { SHIELD } from '../src/data/damage.js';
import { FRAMES } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';
import { ENEMIES } from '../src/data/enemies.js';
import { RECHARGE } from '../src/data/tuning.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { color } from '../src/render/pixel/palette.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { drawField } from '../src/render/pixel/shields.js';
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

// --- The field: a shell around every part whose shield is up ---
const N = 120, size = 60, cell = { px: new Uint8Array(size * size * 6), x0: 15, x1: 45, y0: 10, y1: 50 };
for (let y = 10; y <= 50; y++) for (let x = 15; x <= 45; x++) cell.px[(y * size + x) * 6 + 2] = 1;
const field = (o, t = 1) => { const b = { w: N, h: N, ox: 0, oy: 0, px: new Uint32Array(N * N), glow: new Uint32Array(N * N) }; drawField(b, [{ cells: [{ cell, size, X: 30, Y: 30 }], left: 1, rise: 9, ...o }], t); return b; };
const outside = b => b.px.filter((p, i) => p && (i % N < 45 || i % N > 75 || (i / N | 0) < 40 || (i / N | 0) > 80)), ring = 2 * (31 + 41);
const uses = (b, list) => { const c = new Set(list.map(color)); return b.px.every(p => !p || c.has(p)); };
check('a working shield shows all around the part, two pixels thick and more', [0, 0.4, 1.1, 2.3].every(t => outside(field({}, t)).length > ring * 2));
check('it shines', field({}).glow.some(p => p));
check('the armor below stays readable', (b => b.px.filter((p, i) => p && i % N >= 47 && i % N <= 73 && (i / N | 0) >= 42 && (i / N | 0) <= 78).length)(field({})) < 27 * 37 * 0.4);
check('a weak one is orange', uses(field({}), SHIELD.strong) && uses(field({ left: 0.1 }), SHIELD.weak));
check('no shield, no shell', field({ left: 0 }).px.every(p => !p));
const half = field({ rise: SHIELD.rise / 2 });
check('it rises from the ground up when it comes back', half.px.some((p, i) => p && (i / N | 0) > 75) && !half.px.some((p, i) => p && (i / N | 0) < 45));

await loadPartImages();
{
  const s = sandbox([], 'duelist'), fx = createEffects(s, () => 2), play = n => { for (let i = 0; i < n; i++) updateEffects(fx, s, run(s, 1), DT); };
  play(2);
  check('all six shields of a fresh mech are on', SLOT_KEYS.every(k => fx.figure.field[k].left === 1));
  damageMechSlot(s, 'leftArm', 5); play(1);
  check('a hit runs over the whole machine', fx.figure.shields.leftArm.groups.includes('leg1') && fx.figure.shields.leftArm.groups.includes('head'));
  damageMechSlot(s, 'leftArm', 999); play(1);
  check('a burst stays with its part', fx.figure.shields.leftArm.groups.join() === 'arm0' && fx.figure.field.leftArm.left === 0);
  play(steps(RECHARGE.reboot)); const { rise } = fx.figure.field.leftArm;
  check('the figure sees it come back', fx.figure.field.leftArm.left > 0 && rise < SHIELD.rise);
}
