// tests/paints.test.mjs - every part of the mech has its own paint, and the picture is drawn with it.
import { PRESETS } from '../src/data/kits.js';
import { DEFAULT_PAINTS, PAINTED, PAINTS } from '../src/data/paints.js';
import { paintRamps } from '../src/render/pixel/materials.js';
import { drawMechFigure, partList } from '../src/render/pixel/mechFigure.js';
import { check, sandbox } from './helpers.mjs';

// Draws the mech into a buffer that only notes down which ramps each part was drawn with.
function drawnWith(paints) {
  const s = sandbox(), { body } = s.mech, used = {}, flames = [];
  const buffer = { w: 272, h: 244, ox: 0, oy: 0, clear() {}, flame(...a) { flames.push(a[6]); }, part(id, x, y, angle, o) { used[group(id, o)] = o.ramps; } };
  const list = partList(s.mech.frame), at = list.values(), group = () => at.next().value.key;
  drawMechFigure(buffer, body.pose, body, { paints, list, lights: [] });
  return Object.fromEntries(list.map(q => [q.key, { group: q.group, ramps: used[q.key] }]));
}
const hue = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return b > r && b > g; };

check('the paintable parts are both arms, the head, the chest and the legs', Object.keys(PAINTED).join() === 'leftArm,rightArm,head,chest,legs');
check('no new paints', Object.keys(PAINTS).join() === 'bone,steel,olive');
// Large surfaces are materials 0 armor, 1 plate, 8 glass, 9 white; red or orange there reads as an enemy.
const warm = hex => { const [r, , b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return r > b; };
check('the default paint has no red accents', Object.values(DEFAULT_PAINTS).every(id => [0, 1, 8, 9].every(m => !warm(PAINTS[id].colors[m]))));
check('by default every part is blue and white', Object.keys(PAINTED).every(k => { const { colors } = PAINTS[DEFAULT_PAINTS[k]]; return hue(colors[0]) && colors[9] === '#c9d2d6'; }));
for (const build in PRESETS) check(`every group of the ${build} build belongs to one painted part`, partList(PRESETS[build]).every(q => Object.values(PAINTED).filter(p => p.groups.includes(q.group)).length === 1));
{
  const plain = drawnWith(DEFAULT_PAINTS);
  check('the picture uses the default paint everywhere', Object.values(plain).every(p => p.ramps === paintRamps(DEFAULT_PAINTS.chest)));
  for (const part in PAINTED) {
    const mixed = drawnWith({ ...DEFAULT_PAINTS, [part]: 'olive' });
    check(`the paint of ${part} is drawn on it and on nothing else`, Object.values(mixed).every(p => p.ramps === paintRamps(PAINTED[part].groups.includes(p.group) ? 'olive' : DEFAULT_PAINTS.chest)));
  }
}
