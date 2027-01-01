// tests/damage.test.mjs - damage maps: marks stay on the part, cuts separate it, and hot edges cool to black.
import { DAMAGE, HEAT, PIECES } from '../src/data/damage.js';
import { loadPartImages, partCell, CELL_SIZE } from '../src/render/pixel/partImages.js';
import { DamageMap } from '../src/render/pixel/damageMap.js';
import { BREAKS, MARKS } from '../src/render/pixel/damageMarks.js';
import { seededRandom } from '../src/render/pixel/palette.js';
import { check } from './helpers.mjs';

await loadPartImages();
const ID = 'torso-assault', rng = seededRandom(3), at = (more = {}) => ({ u: 0, v: 0, x: 1, y: 0, rng, now: 0, ...more });
const area = m => m.solid.reduce((n, s, k) => n + (s && !m.gone[k] ? 1 : 0), 0);
const pixels = cell => { let n = 0; for (let i = 2; i < cell.px.length; i += 6) if (cell.px[i]) n++; return n; };
{
  const m = new DamageMap(ID), a = partCell(ID, 0.4, 1), b = m.cellAt(0.4, 1, 0);
  check('an undamaged map changes nothing', a.px.every((v, i) => v === b.px[i]) && b.burn.every(v => !v));
}
{
  const m = new DamageMap(ID);
  MARKS.bullet(m, at());
  const black = [0, 1, 2, 3].map(q => m.cellAt(q * Math.PI / 2, 1, 0).burn.reduce((n, b) => n + (b === 1 ? 1 : 0), 0));
  check('a bullet leaves a small black hole at every angle', black.every(h => h >= 3 && h <= 20));
  check('a hole in the middle of a part is dark, not see-through', m.has(0, 0));
  check('bullet holes alone do not break a part', m.pieces(PIECES.chip).pieces.length === 1);
}
for (const kind of ['bullet', 'shell', 'crush']) {
  const m = new DamageMap(ID);
  MARKS[kind](m, at()); BREAKS[kind](m, at());
  check(`the last ${kind} hit splits the part`, m.pieces(PIECES.chip).pieces.length >= 2);
}
{
  const m = new DamageMap(ID);
  MARKS.blast(m, at()); BREAKS.blast(m, at());
  check('a blast shatters it', m.pieces(PIECES.chip).pieces.length >= 4);
}
{
  const m = new DamageMap(ID), total = area(m);
  MARKS.laser(m, at({ u: 0, v: 0, from: [-30, -4] }));
  check('half a laser cut still holds', m.pieces(PIECES.chip).pieces.length === 1);
  MARKS.laser(m, at({ u: 30, v: 4, from: [0, 0] }));
  const { label, pieces } = m.pieces(PIECES.chip);
  check('a laser cut across the part makes two halves', pieces.length === 2 && area(m) > total * 0.9);
  const halves = pieces.map(p => area(m.only(label, p.id)));
  check('the halves add up to the part', halves[0] + halves[1] === area(m));
  const hottest = t => Math.max(...m.cellAt(0, 1, t).burn), glow = [0, 0.5, 1.2, 1.9, 2.6].map(t => hottest(t * HEAT.span / 2.4));
  check('the cut glows white, then orange, and ends black', glow[0] === HEAT.colors.length && glow.every((g, i) => !i || g < glow[i - 1]) && glow[4] <= 2);
  const end = m.cellAt(0, 1, 99).burn;
  check('the char stays', end.reduce((n, b) => n + (b === 1 ? 1 : 0), 0) > 20);
}
{
  const m = new DamageMap(ID), width = y => { const c = m.cellAt(0, 1, 0); let n = 0; for (let i = 0; i < CELL_SIZE; i++) if (c.px[(y * CELL_SIZE + i) * 6 + 2]) n++; return n; }, before = width(32);
  let edge = -32; while (!m.has(edge, 0)) edge++;
  MARKS.crush(m, at({ u: edge, v: 0 }));
  check('a blow pushes the outline in', width(32) <= before - 2 && DAMAGE.crush.depth > 2);
}
// --- On a figure ---
const { PartDamage, toWorld } = await import('../src/render/fx/partDamage.js');
const host = { spark() {}, smoke() {}, shard() {}, dust() {} };
const arm = side => [ // an outstretched arm: shoulder, forearm, cannon with its barrel
  ['shoulder-standard', 'arm0:shoulder-standard', 0], ['forearm-standard', 'arm0:forearm-standard', 17], ['cannon', 'arm0:cannon', 34], ['barrel', 'arm0:barrel', 40],
].map(([id, key, x]) => ({ q: { id, key, group: 'arm0' }, x: 100 + x * side, y: -60, angle: 0, side }));
for (const side of [1, -1]) {
  const d = new PartDamage(host), placed = arm(side), [x, y] = toWorld(placed[1], 0, 0);
  check(`a shot finds the part it meets (side ${side})`, d.partAt(placed, x, y).q.key.startsWith('arm0:'));
  let from = [x, y - 25];
  for (let i = 1; i <= 50; i++) { const to = [x, y - 25 + i]; d.hit('laser', placed, ...to, 0, 1, { part: placed[1], from }); from = to; }
  check('a cut forearm falls in one body with its gun', d.bodies.length === 1 && d.bodies[0].items.length === 3 && d.missing.has('arm0:cannon') && d.missing.has('arm0:barrel'));
  check('its stump stays on the mech', !d.missing.has('arm0:forearm-standard') && d.maps.get('arm0:forearm-standard').pieces(PIECES.chip).pieces.length === 1);
  for (let i = 0; i < 300; i++) d.step(1 / 60, placed, () => 0);
  const b = d.bodies[0], low = Math.max(...b.hull.map(([a, c]) => b.y + a * Math.sin(b.turn) + c * Math.cos(b.turn)));
  check('and comes to rest on the ground', b.rest > 0.4 && Math.abs(low) < 1.5);
}
{
  const d = new PartDamage(host), placed = arm(1);
  for (let i = 0; i < DAMAGE.blast.hits; i++) d.hit('blast', placed, ...toWorld(placed[1], 0, 0), 1, 0, { part: placed[1] });
  check('a blast leaves nothing of the part on its joint', d.missing.has('arm0:forearm-standard') && !d.missing.has('arm0:shoulder-standard') && d.bodies.length >= 4);
}
{ // parts standing on a shattered or severed carrier may not stay in the air
  const body = [['hips-assault', 'torso:hips-assault', 0], ['torso-assault', 'torso:torso-assault', -12], ['head-antenna', 'head:head-antenna', -45]]
    .map(([id, key, y]) => ({ q: { id, key }, x: 100, y: -60 + y, angle: Math.PI / 2 - Math.PI / 2, side: 1 })), torso = body[1];
  const d = new PartDamage(host);
  for (let i = 0; i < DAMAGE.blast.hits; i++) d.hit('blast', body, ...toWorld(torso, 0, 0), 1, 0, { part: torso });
  check('a shattered torso drops the head but not the hips', d.missing.has('head:head-antenna') && d.missing.has('torso:torso-assault') && !d.missing.has('torso:hips-assault'));
  const all = d.bodies.flatMap(b => b.items.map(i => i.q.key));
  check('every dropped part is in exactly one body', all.filter(k => k.startsWith('head')).length === 1);
  const h = new PartDamage(host);
  for (let i = 0; i < DAMAGE.blast.hits; i++) h.hit('blast', body, ...toWorld(body[0], 0, 0), 1, 0, { part: body[0] });
  check('without hips everything above falls', body.every(p => h.missing.has(p.q.key)));
}
{
  const d = new PartDamage(host), placed = arm(1);
  d.hit('blast', placed, ...toWorld(placed[1], 0, 0), 1, 0, { part: placed[1] });
  const near = d.maps.get('arm0:cannon');
  check('a blast also blackens the parts next to it', !!near && near.soot.some(s => s > 100) && !near.gone.some(g => g));
}
{ // a severed leg may not balance on its end
  const { createBody, stepPieces } = await import('../src/render/fx/pieces.js');
  const b = createBody([], [[6, 26], [-6, 26], [6, -26], [-6, -26]], 0, -40, { spin: 0.1 });
  for (let i = 0; i < 400; i++) stepPieces([b], 1 / 60, () => 0);
  check('a long piece falls over instead of standing', Math.abs(Math.cos(b.turn)) < 0.25 && b.rest > 0.4);
}
{
  const d = new PartDamage(host), placed = arm(1), target = placed[1], [x, y] = toWorld(target, 0, 0);
  const first = d.hit('shell', placed, x, y, 1, 0);
  check('a second shell at the same spot meets the same part', d.hit('shell', placed, x, y, 1, 0) === first);
  check('and breaks it', d.bodies.length >= 1);
}
{ // two parts, one behind the other
  const back = { q: { id: 'torso-assault', key: 'torso:torso-assault' }, x: 100, y: -60, angle: 0, side: 1 }, front = { q: { id: 'shoulder-standard', key: 'arm0:shoulder-standard' }, x: 92, y: -60, angle: 0, side: 1 };
  const d = new PartDamage(host), [x, y] = toWorld(front, 0, 0);
  d.hit('laser', [back, front], x, y + 1, 0, 1, { from: [x, y] });
  check('a beam burns through everything in its line', d.maps.has(back.q.key) && d.maps.has(front.q.key));
  d.hit('bullet', [back, front], x, y, 1, 0);
  check('a bullet stops in the first part', !d.map(back.q).hits.bullet && d.map(front.q).hits.bullet === 1);
}
{ // the center of mass counts the whole load
  const d = new PartDamage(host), placed = arm(1), [x, y] = toWorld(placed[0], 0, 0);
  for (let i = 0, from = [x, y - 25]; i < 50; i++) { const to = [x, y - 24 + i]; d.hit('laser', placed, ...to, 0, 1, { part: placed[0], from }); from = to; }
  check('an arm with a gun balances near the gun', d.bodies.length === 1 && d.bodies[0].x > placed[1].x);
}
{
  const m = new DamageMap(ID);
  MARKS.crush(m, at());
  const a = partCell(ID, 0, 1), b = m.cellAt(0, 1, 0); let changed = 0;
  for (let i = 0; i < a.px.length; i += 6) if (a.px[i + 2] && Math.hypot(a.px[i] - b.px[i], a.px[i + 1] - b.px[i + 1]) > 40) changed++;
  check('a dent visibly bends the surface', changed > 120);
}
{ // the barrel's joint is deep in the cannon, but it is held by the muzzle end
  const [, , cannon, barrel] = arm(1).map(p => ({ ...p, x: 134 })), d = new PartDamage(host), placed = [barrel, cannon], [x, y] = toWorld(cannon, 6, 0);
  for (let i = 0, from = [x, y - 25]; i < 50; i++) { const to = [x, y - 24 + i]; d.hit('laser', placed, ...to, 0, 1, { from }); from = to; }
  check('a cut through the cannon takes its barrel along', d.bodies.length >= 1 && d.bodies.some(b => b.items.some(i => i.q.id === 'barrel')) && !d.missing.has('arm0:cannon'));
}
{ // what is already cut off a carried part no longer touches the ground
  const { hullOf } = await import('../src/render/pixel/damageMap.js'), low = h => Math.min(...h.map(p => p[1])), m = new DamageMap(ID), full = low(hullOf(ID));
  m.around(0, -32, 32, k => m.remove(k));
  check('the outline of a damaged part follows its damage', low(hullOf(ID, m)) > full + 8);
}
