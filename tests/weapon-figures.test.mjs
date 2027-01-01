// tests/weapon-figures.test.mjs - weapons belong to the arms that carry them: painted like the machine, and never beside the hand.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';
import { PIECES } from '../src/data/figures/weapons.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { partList, placeParts } from '../src/render/pixel/mechFigure.js';
import { createMotion, stepMotion } from '../src/render/pixel/rigPose.js';
import { IMAGES, loadPartImages, partCell } from '../src/render/pixel/partImages.js';
import { check } from './helpers.mjs';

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
