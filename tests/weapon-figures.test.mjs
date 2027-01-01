// tests/weapon-figures.test.mjs - weapons belong to the arms that carry them: painted like the machine, and never beside the hand.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';
import { PIECES } from '../src/data/figures/weapons.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { partList, placeParts } from '../src/render/pixel/mechFigure.js';
import { createMotion, pointOf, poseRig, stepMotion } from '../src/render/pixel/rigPose.js';
import { IMAGES, loadPartImages, partCell } from '../src/render/pixel/partImages.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { DT, check, run, sandbox } from './helpers.mjs';

await loadPartImages();
const world = { surface: () => 0, solid: () => null, hurt: () => false }, LIGHT = new Set(['hand-saber']); // a blade of light is not painted
const spots = p => { // the pixels a part covers
  const c = partCell(p.q.id, p.angle, p.side), out = new Set(), X = Math.round(p.x) + c.dx - c.size / 2, Y = Math.round(p.y) + c.dy - c.size / 2;
  for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0; i <= c.x1; i++) if (c.px[(j * c.size + i) * 6 + 2]) out.add((X + i) * 4096 + Y + j);
  return out;
};
const LEFT = ['arm-cannon', ...new Set(Object.values(CORES).map(c => c.weapon))], RIGHT = [...new Set(Object.values(CORES).map(c => c.second))];
check('every weapon is a part of the game', [...LEFT, ...RIGHT].every(id => PARTS.some(p => p.id === id)));
for (const build in FRAMES) {
  const apart = [], plain = [];
  for (const [left, right] of [...LEFT.map(id => [id, CORES[build].second]), ...RIGHT.map(id => [CORES[build].weapon, id])]) for (const side of [1, -1]) for (const aim of [-0.6, 0, 0.5]) {
    const body = createBody({ kit: FRAMES[build], world }), motion = createMotion(FRAMES[build], left, right), list = partList(FRAMES[build], left, right);
    body.facing = side; motion.alert = true;
    for (let i = 0; i < 60; i++) { body.drive.aimAngle = aim; stepBody(body, 1 / 60); body.facing = side; body.drive.aimAngle = aim; stepMotion(motion, body, 1 / 60); }
    const placed = placeParts({ list, motion }, body.pose, body, side);
    for (const p of placed) {
      if (!p.q.id.startsWith('hand-')) continue;
      if (!PIECES[p.q.id] && !LIGHT.has(p.q.id)) plain.push(p.q.id);
      const arm = spots(placed.find(a => a.q.key === p.q.group + ':forearm')), gun = spots(p); let shared = 0;
      for (const k of gun) if (arm.has(k)) shared++;
      if (shared < (LIGHT.has(p.q.id) ? 6 : 20)) apart.push([left, right, p.q.id, side, aim, shared].join(' '));
    }
  }
  check(`${build}: every weapon is painted ${plain[0] || ''}`, !plain.length);
  check(`${build}: every weapon is joined to its arm (${apart.slice(0, 3).join('; ')})`, !apart.length);
}
check('the pieces have pictures', Object.keys(PIECES).every(id => IMAGES[id]));
// A blow never pulls an arm out of its elbow or its shoulder, whatever arm strikes with whatever weapon.
for (const core in CORES) for (const weapon of ['saber', 'pike', 'jet-gauntlets']) {
  const s = sandbox([], core, { core, leftArm: weapon }), fx = createEffects(s, () => 2), { motion } = fx.figure; let gap = 0, off = 0;
  s.input.mouseWorldX = s.mech.x + 400; s.input.mouseWorldY = s.mech.y - 40; s.input.fireL = true;
  for (let i = 0; i < 110; i++) {
    updateEffects(fx, s, run(s, 1), DT); const at = poseRig(motion, s.mech.body.pose, s.mech.body, 1);
    motion.fit.arms.forEach((arm, k) => { const e = pointOf(at[`arm${k}:shoulder`], arm.upper, 1), f = at[`arm${k}:forearm`]; gap = Math.max(gap, Math.hypot(e.x - f.x, e.y - f.y));
      const s0 = pointOf(at['torso:torso'], arm.shoulder, 1), s1 = at[`arm${k}:shoulder`]; off = Math.max(off, Math.hypot(s0.x - s1.x, s0.y - s1.y)); });
  }
  if (process.env.SHOW) console.log(core, weapon, gap.toFixed(1), off.toFixed(1));
  check(`${core}: the arm holds together in the blows of the ${weapon} (${gap.toFixed(1)}, ${off.toFixed(1)})`, gap < 11 && off < 11);
}
