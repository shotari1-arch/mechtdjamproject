// tests/damage.test.mjs - damage maps: marks stay on the part, cuts separate it, and hot edges cool to black.
import { DAMAGE, HEAT, PIECES } from '../src/data/damage.js';
import { loadPartImages, partCell } from '../src/render/pixel/partImages.js';
import { DamageMap } from '../src/render/pixel/damageMap.js';
import { BREAKS, MARKS } from '../src/render/pixel/damageMarks.js';
import { seededRandom } from '../src/render/pixel/palette.js';
import { check } from './helpers.mjs';

await loadPartImages();
const ID = 'duelist/torso:torso', rng = seededRandom(3), at = (more = {}) => ({ u: 0, v: 0, x: 1, y: 0, rng, now: 0, ...more });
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
  const m = new DamageMap(ID), width = y => { const c = m.cellAt(0, 1, 0); let n = 0; for (let i = 0; i < c.size; i++) if (c.px[(y * c.size + i) * 6 + 2]) n++; return n; }, before = width(m.HALF);
  let edge = -m.HALF; while (!m.has(edge, 0)) edge++;
  MARKS.crush(m, at({ u: edge, v: 0 }));
  check('a blow pushes the outline in', width(m.HALF) <= before - 2 && DAMAGE.crush.depth > 2);
}
{ // plasma burns a hole through the armor: its rim glows blue, cools and stays charred
  const m = new DamageMap(ID); MARKS.plasma(m, at());
  const ring = (t, want) => { const c = m.cellAt(0, 1, t); return c.burn.reduce((n, b) => n + (want(b) ? 1 : 0), 0); }, B = HEAT.colors.length, blue = t => ring(t, b => b > B + 3);
  check('plasma goes through: one can see what is behind', !m.has(0, 0) && m.removed > 90 && m.removed < 380);
  check('its rim glows blue', blue(0) > 30 && ring(0, b => b > 3 && b <= B) === 0);
  check('the glow fades and leaves it charred', blue(1) < blue(0) && blue(99) === 0 && ring(99, b => b === 1) > 25);
  check('a hole alone does not break the part', m.pieces(PIECES.chip).pieces.length === 1);
}
{ // fire never cuts: it chars, and the longer it burns the more paint is gone
  const m = new DamageMap(ID), share = (layer, least) => m.solid.reduce((n, s, k) => n + (s && m[layer][k] > least ? 1 : 0), 0) / area(m), seen = [];
  for (let i = 1; i <= 40; i++) { MARKS.incendiary(m, at({ u: (rng() - 0.5) * 16, v: (rng() - 0.5) * 16 })); if (i === 2 || i === 12 || i === 40) seen.push([share('soot', 120), share('bare', 0)]); }
  check('fire chars more and more', seen[0][0] < seen[1][0] && seen[1][0] < seen[2][0] && seen[2][0] > 0.35);
  check('and burns the paint off to the metal', seen[0][1] < 0.01 && seen[2][1] > 0.05);
  check('it takes nothing away', m.removed === 0);
  const p = new DamageMap(ID), deep = [0, 0, 0], all = [0, 0, 0]; for (let i = 0; i < 60; i++) MARKS.incendiary(p, at());
  p.around(0, 3, DAMAGE.incendiary.radius * 1.5, (k, x, y, d) => { const ring = Math.min(2, d / DAMAGE.incendiary.radius * 2 | 0); all[ring]++; if (p.soot[k] > 200 || p.bare[k]) deep[ring]++; });
  const burnt = deep.map((n, i) => n / all[i]);
  check('a long fire chars the middle and only licks the edge, without a hard rim', burnt[0] > 0.85 && burnt[1] > 0.1 && burnt[1] < 0.75 && burnt[2] < 0.1);
}
// --- On a figure ---
const { PartDamage, toWorld } = await import('../src/render/fx/partDamage.js');
const host = { spark() {}, smoke() {}, shard() {}, dust() {} };
const arm = side => [ // an outstretched arm: shoulder, forearm, cannon with its barrel
  ['turbine/arm0:shoulder', 'arm0:shoulder', 0, 1.26], ['turbine/arm0:forearm', 'arm0:forearm', 33, 1.12], ['cannon', 'arm0:cannon', 76, 0], ['barrel', 'arm0:barrel', 82, 0],
].map(([id, key, x, angle]) => ({ q: { id, key, group: 'arm0' }, x: 100 + x * side, y: -60, angle, side })); // painted hanging, turned level
for (const side of [1, -1]) {
  const d = new PartDamage(host), placed = arm(side), [x, y] = toWorld(placed[1], 0, 0);
  check(`a shot finds the part it meets (side ${side})`, d.partAt(placed, x, y).q.key.startsWith('arm0:'));
  let from = [x, y - 32];
  for (let i = 1; i <= 64; i++) { const to = [x, y - 32 + i]; d.hit('laser', placed, ...to, 0, 1, { part: placed[1], from }); from = to; }
  check('a cut forearm falls in one body with its gun', d.bodies.length === 1 && d.bodies[0].items.length === 3 && d.missing.has('arm0:cannon') && d.missing.has('arm0:barrel'));
  check('its stump stays on the mech', !d.missing.has('arm0:forearm') && d.maps.get('arm0:forearm').pieces(PIECES.chip).pieces.length === 1);
  for (let i = 0; i < 300; i++) d.step(1 / 60, placed, () => 0);
  const b = d.bodies[0], low = Math.max(...b.hull.map(([a, c]) => b.y + a * Math.sin(b.turn) + c * Math.cos(b.turn)));
  check('and comes to rest on the ground', b.rest > 0.4 && Math.abs(low) < 1.5);
}
{
  const d = new PartDamage(host), placed = arm(1);
  for (let i = 0; i < DAMAGE.blast.hits; i++) d.hit('blast', placed, ...toWorld(placed[1], 0, 0), 1, 0, { part: placed[1] });
  check('a blast leaves nothing of the part on its joint', d.missing.has('arm0:forearm') && !d.missing.has('arm0:shoulder') && d.bodies.length >= 4);
}
{
  const d = new PartDamage(host), placed = arm(1);
  for (let i = 0; i < 60; i++) d.hit('incendiary', placed, ...toWorld(placed[1], 0, 0), 1, 0, { part: placed[1], breaks: i === 30 });
  check('no fire cuts a part off', d.bodies.length === 0 && d.missing.size === 0);
}
{ // parts standing on a shattered or severed carrier may not stay in the air
  const body = [['duelist/torso:hips', 'torso:hips', 0], ['duelist/torso:torso', 'torso:torso', -12], ['duelist/head:head', 'head:head', -45]]
    .map(([id, key, y]) => ({ q: { id, key }, x: 100, y: -60 + y, angle: Math.PI / 2 - Math.PI / 2, side: 1 })), torso = body[1];
  const d = new PartDamage(host);
  for (let i = 0; i < DAMAGE.blast.hits; i++) d.hit('blast', body, ...toWorld(torso, 0, 0), 1, 0, { part: torso });
  check('a shattered torso drops the head but not the hips', d.missing.has('head:head') && d.missing.has('torso:torso') && !d.missing.has('torso:hips'));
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
  const back = { q: { id: 'duelist/torso:torso', key: 'torso:torso' }, x: 88, y: -17, angle: 0, side: 1 }, front = { q: { id: 'turbine/arm0:shoulder', key: 'arm0:shoulder' }, x: 92, y: -60, angle: 0, side: 1 };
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
