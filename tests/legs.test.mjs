// tests/legs.test.mjs - the legs of a painted machine in the view of the street: both are seen from the side and are a pair, the
// far one darker and a little higher up the street; at full speed every machine walks, with its knees ahead and its trunk upright.
import { FRAMES } from '../src/data/kits.js';
import { CORES } from '../src/data/cores.js';
import { partList } from '../src/render/pixel/mechFigure.js';
import { createMotion, poseRig, stepMotion } from '../src/render/pixel/rigPose.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { FigureBuffer } from '../src/render/pixel/figureBuffer.js';
import { groupRamps } from '../src/render/pixel/materials.js';
import { loadPartImages, partCell } from '../src/render/pixel/partImages.js';
import { PAINTED, PAINTS } from '../src/data/paints.js';
import { DT, check, run, sandbox } from './helpers.mjs';

const WORLD = { surface: () => 0, solid: () => null, hurt: () => false }, DEG = 180 / Math.PI;
// Walks for 5 s and measures the last 3. Angles in degrees: thigh and shin from straight down, ahead is positive.
function walk(id, dir) {
  const body = createBody({ kit: FRAMES[id], world: WORLD }), m = createMotion(FRAMES[id], CORES[id].weapon, CORES[id].second), { legs } = m.fit;
  const w = { thigh: [99, -99], shin: [99, -99], knee: 99, bend: 0, trunk: [], flat: 0, down: 2, both: 0, n: 0, hips: [1e9, -1e9], cross: 0 };
  body.orders.move = dir;
  for (let i = 0; i < 300; i++) {
    body.drive.target = { x: body.x + 600, y: -120 }; stepBody(body, DT); stepMotion(m, body, DT); body.events.length = 0;
    if (i < 120) continue;
    const at = poseRig(m, body.pose, body, 1), modes = m.stride.feet.map(f => f.mode); w.n++;
    w.trunk.push(at['torso:torso'].a * DEG); w.down = Math.min(w.down, modes.filter(k => k === 'plant').length); if (modes.every(k => k === 'plant')) w.both++;
    w.hips = [Math.min(w.hips[0], m.hips.y), Math.max(w.hips[1], m.hips.y)];
    legs.forEach((l, k) => {
      const hip = at[`leg${k}:thigh`], knee = at[`leg${k}:shin`], end = m.feet[k], lean = (p, q) => Math.atan2(q.x - p.x, q.y - p.y) * DEG, t = lean(hip, knee), s = lean(knee, end);
      w.thigh = [Math.min(w.thigh[0], t), Math.max(w.thigh[1], t)];
      if (!l.last) { w.shin = [Math.min(w.shin[0], s), Math.max(w.shin[1], s)]; w.knee = Math.min(w.knee, t - s); w.bend = Math.max(w.bend, t - s); }
      const f = m.stride.feet[k], u = ((m.stride.phase + 0.5 * k) % 1) / m.stride.duty; if (f.mode === 'plant' && u > 0.25 && u < 0.5) w.flat = Math.max(w.flat, Math.abs(f.turn));
    });
  }
  return { ...w, trunk: w.trunk.reduce((a, b) => a + b, 0) / w.trunk.length, both: w.both / w.n, rise: w.hips[1] - w.hips[0] };
}
for (const id of Object.keys(FRAMES)) {
  const { legs } = createMotion(FRAMES[id], null, null).fit, list = partList(FRAMES[id], CORES[id].weapon, CORES[id].second), of = k => list.filter(q => q.group === k), at = k => list.findIndex(q => q.group === k);
  check(`${id}: its legs are a pair`, ['l1', 'l2', 'l3', 'high'].every(k => Math.abs(legs[0][k] - legs[1][k]) < 1e-6) && of('leg0').map(q => q.id).join() === of('leg1').map(q => q.id).join() && of('leg0').length > 1);
  check(`${id}: the far leg is behind the near one and darker`, of('leg1').every(q => q.far && list.indexOf(q) < at('leg0')) && of('leg0').every(q => !q.far));
  for (const dir of [1, -1]) {
    const w = walk(id, dir), way = dir > 0 ? 'ahead' : 'backward', hops = !!legs[0].last;
    if (process.env.SHOW) console.log(id, way, JSON.stringify(w, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    check(`${id} ${way}: it walks, a foot is always on the street and both are between the steps`, w.down >= 1 && w.both > 0.06);
    check(`${id} ${way}: the thighs swing, but not up to the chest`, w.thigh[1] < 76 && w.thigh[0] > -46 && w.thigh[1] - w.thigh[0] > 25);
    if (!hops) check(`${id} ${way}: the shins stay below the knees`, w.shin[1] < 42 && w.shin[0] > -76);
    if (!hops) check(`${id} ${way}: the knees point ahead and fold on the way`, w.knee > -1 && w.bend > 35 && w.bend < 100);
    check(`${id} ${way}: the sole is flat while it carries the machine`, w.flat < 0.06);
    check(`${id} ${way}: the trunk stays upright`, Math.abs(w.trunk) < 9);
    check(`${id} ${way}: the hips rise over the leg that carries it`, w.rise > 3 && w.rise < 16);
  }
}

// --- What lies in the shade is drawn darker ---
await loadPartImages();
const paint = Object.keys(PAINTS)[0], ramps = groupRamps(Object.fromEntries(Object.keys(PAINTED).map(k => [k, paint]))).leg0;
const cell = partCell('turbine/leg1:shin', 0, 1), light = far => { // only the lighting of the buffer: the canvas itself needs a browser
  const b = { w: cell.size, h: cell.size, ox: 0, oy: 0, px: new Uint32Array(cell.size ** 2), glow: new Uint32Array(cell.size ** 2) };
  FigureBuffer.prototype.shade.call(b, cell, cell.size, 0, 0, { ramps, side: 1, far, crisp: true, power: 1 }, []);
  return b.px.reduce((sum, c) => sum + (c & 255) + (c >> 8 & 255) + (c >> 16 & 255), 0);
};
check('a far limb is clearly darker than the same limb near by', light(true) < light(false) * 0.8 && light(true) > light(false) * 0.35);

// --- At the end of the street it stops ---
{
  const s = sandbox([], 'duelist'); s.input.left = true; run(s, 600);
  const { body } = s.mech, feet = [], m = createMotion(FRAMES.duelist, null, null); run(s, 60, () => { stepMotion(m, body, DT); feet.push(Math.abs(body.moveV)); });
  check('the end of the street stops the mech, its legs do not walk on', Math.max(...feet) < 0.12 && m.stride.feet.every(f => f.mode === 'plant'));
}
