// tests/paints.test.mjs - every part of the mech has its own paint, and the picture is drawn with it.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { DEFAULT_PAINTS, PAINTED, PAINTS } from '../src/data/paints.js';
import { paintRamps } from '../src/render/pixel/materials.js';
import { drawMechFigure, partList } from '../src/render/pixel/mechFigure.js';
import { createMotion } from '../src/render/pixel/rigPose.js';
import { check, sandbox } from './helpers.mjs';

// Draws the mech into a buffer that only notes down which ramps each part was drawn with.
function drawnWith(paints) {
  const s = sandbox([], 'duelist'), { body } = s.mech, used = {}, flames = []; let n = 0;
  body.drive.hatch = 1; // the launcher is out
  const buffer = { w: 272, h: 244, ox: 0, oy: 0, clear() {}, flame(...a) { flames.push(a[6]); }, part(id, x, y, angle, o) { used[list[n++].key] = o.ramps; } }; // in the order of the list
  const list = partList(s.mech.frame);
  drawMechFigure(buffer, body.pose, body, { paints, list, motion: createMotion(s.mech.frame), lights: [] });
  return Object.fromEntries(list.map(q => [q.key, { group: q.group, ramps: used[q.key] }]));
}
const hue = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return b > r && b > g; };

check('the paintable parts are both arms, the head, the chest and the legs', Object.keys(PAINTED).join() === 'leftArm,rightArm,head,chest,legs');
check('no new paints', Object.keys(PAINTS).join() === 'bone,steel,olive');
// Large surfaces are materials 0 armor, 1 plate, 8 glass, 9 white; red or orange there reads as an enemy.
const warm = hex => { const [r, , b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return r > b; };
check('the default paint has no red accents', Object.values(DEFAULT_PAINTS).every(id => [0, 1, 8, 9].every(m => !warm(PAINTS[id].colors[m]))));
check('by default every part is blue and white', Object.keys(PAINTED).every(k => { const { colors } = PAINTS[DEFAULT_PAINTS[k]]; return hue(colors[0]) && colors[9] === '#c9d2d6'; }));
for (const build in FRAMES) check(`every group of the ${build} build belongs to one painted part`, partList(FRAMES[build], CORES[build].weapon).every(q => Object.values(PAINTED).filter(p => p.groups.includes(q.group)).length === 1));
{
  const plain = drawnWith(DEFAULT_PAINTS);
  check('the picture uses the default paint everywhere', Object.values(plain).every(p => p.ramps === paintRamps(DEFAULT_PAINTS.chest)));
  for (const part in PAINTED) {
    const mixed = drawnWith({ ...DEFAULT_PAINTS, [part]: 'olive' });
    check(`the paint of ${part} is drawn on it and on nothing else`, Object.values(mixed).every(p => p.ramps === paintRamps(PAINTED[part].groups.includes(p.group) ? 'olive' : DEFAULT_PAINTS.chest)));
  }
}
{ // light kinds run from 0 (none) to 6 (ice blue, see render/lights.js): a kind without colors would paint black holes into the armor
  const { buildRamps, MATERIALS, STEPS } = await import('../src/render/pixel/materials.js');
  for (const id in PAINTS) {
    const r = buildRamps(PAINTS[id]), size = MATERIALS * STEPS;
    check(`${id}: every kind of light has its colors`, r.length === 7 * size && r.every(c => c >>> 24 === 255));
  }
}
