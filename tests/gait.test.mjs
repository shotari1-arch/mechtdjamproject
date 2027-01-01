// tests/gait.test.mjs - the painted machines walk with their whole body: the legs pass each other, the weight sinks into every
// step, the trunk and the arms work against the legs, and no machine moves like another.
import { CORES } from '../src/data/cores.js';
import { GAITS } from '../src/data/gaits.js';
import { FRAMES } from '../src/data/kits.js';
import { createMotion, poseRig, stepMotion } from '../src/render/pixel/rigPose.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { DT, check } from './helpers.mjs';

const FLAT = { surface: () => 0, solid: () => null, hurt: () => false }, DEG = 180 / Math.PI;
// Walks for 6 s and watches the last 3. Returns how far each thing moves, and the worst jump between two frames.
function walk(id, { alert = true, dir = 1 } = {}) {
  const body = createBody({ kit: FRAMES[id], world: FLAT }), m = createMotion(FRAMES[id], CORES[id].weapon, CORES[id].second), span = {}, far = {};
  let passes = 0, ahead = 0, slip = 0, last = null;
  const see = (k, v) => { const q = span[k] || (span[k] = [v, v]); q[0] = Math.min(q[0], v); q[1] = Math.max(q[1], v); };
  m.alert = alert; body.orders.move = dir;
  for (let i = 0; i < 360; i++) {
    body.drive.target = { x: body.x + 600, y: -120 }; stepBody(body, DT); stepMotion(m, body, DT); body.events.length = 0;
    if (i < 180) continue;
    const at = poseRig(m, body.pose, body, 1), x = body.x * SCALE, now = {};
    for (const k in at) now[k] = { x: at[k].x - x, y: at[k].y, a: at[k].a };
    see('hips', now['torso:hips'].y); see('trunk', now['torso:torso'].a * DEG); see('free arm', now['arm1:shoulder'].a * DEG); see('weapon arm', now['arm0:shoulder'].y); see('shoulder', now['arm1:shoulder'].x - now['torso:torso'].x);
    const d = Math.sign(m.feet[0].x - m.feet[1].x); if (ahead && d && d !== ahead) passes++; ahead = d || ahead;
    if (last) for (const k in now) far[k] = Math.max(far[k] || 0, Math.hypot(now[k].x - last[k].x, now[k].y - last[k].y), Math.abs(Math.atan2(Math.sin(now[k].a - last[k].a), Math.cos(now[k].a - last[k].a))) * 30);
    body.feet.forEach((f, j) => { const p = m.feet[j]; if (f.state === 'plant' && f.was && f.load > 0.3) slip = Math.max(slip, Math.hypot(p.x - f.was.x, 0)); f.was = f.state === 'plant' ? { ...p } : null; });
    last = now;
  }
  return { ...Object.fromEntries(Object.entries(span).map(([k, [a, b]]) => [k, b - a])), passes, slip, jump: Math.max(...Object.values(far)) };
}
const seen = {};
for (const id in FRAMES) {
  const w = seen[id] = walk(id);
  if (process.env.SHOW) console.log(id, JSON.stringify(w, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
  check(`${id}: a gait of its own`, !!GAITS[id]);
  check(`${id}: the legs pass each other`, w.passes >= 4);
  check(`${id}: the weight sinks into every step`, w.hips >= 5 && w.hips < 26);
  check(`${id}: trunk and shoulders work`, w.trunk >= 3 && w.shoulder >= 4);
  check(`${id}: so do the arms, in a fight as well`, w['free arm'] >= (id === 'gunslinger' ? 4 : 14) && w['weapon arm'] >= 4);
  check(`${id}: planted feet do not slide`, w.slip < 1.2);
  check(`${id}: nothing jumps`, w.jump < 16);
  check(`${id}: backward as well`, walk(id, { dir: -1 }).passes >= 4);
}
const ids = Object.keys(FRAMES), style = id => ['hips', 'trunk', 'free arm', 'shoulder'].map(k => seen[id][k]);
ids.forEach((a, i) => ids.slice(i + 1).forEach(b => check(`${a} and ${b} walk differently`, style(a).some((v, k) => Math.abs(v - style(b)[k]) > 0.15 * Math.max(v, style(b)[k])))));
