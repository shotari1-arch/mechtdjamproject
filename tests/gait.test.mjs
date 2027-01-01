// tests/gait.test.mjs - the painted machines walk with their whole body: a foot lands, holds its place on the street, pushes off and
// is carried forward; the hips, the trunk and the arms work with the legs, and no machine moves like another. Then how they leave
// the ground, hang in the air and land.
import { CORES } from '../src/data/cores.js';
import { GAITS } from '../src/data/gaits.js';
import { FRAMES } from '../src/data/kits.js';
import { createMotion, pointOf, poseRig, stepMotion } from '../src/render/pixel/rigPose.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { dash } from '../src/sim/body/flight.js';
import { loseLeg } from '../src/sim/body/drive.js';
import { DT, check } from './helpers.mjs';

const FLAT = { surface: () => 0, solid: () => null, hurt: () => false }, DEG = 180 / Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dirOf = v => Math.atan2(-v[1], v[0]);
const HOPS = { grasshopper: [1] }; // legs with a joint more: they stay folded
// A machine on a flat street. go(n, each): n steps, each({ at: parts from the root of the body, feet: soles in the street, body, m }).
function machine(id) {
  const body = createBody({ kit: FRAMES[id], world: FLAT }), m = createMotion(FRAMES[id], CORES[id].weapon, CORES[id].second);
  const view = () => {
    const at = poseRig(m, body.pose, body, body.facing), x = body.x * SCALE, now = {};
    for (const k in at) now[k] = { x: (at[k].x - x) * body.facing, y: at[k].y, a: at[k].a };
    const feet = m.stride.feet.map((f, i) => { // where the picture really has the sole: the end of the shin, moved as the foot is turned
      const end = m.feet[i], want = f.ankle; return { mode: f.mode, x: f.sole, miss: Math.hypot(end.x - want.x, end.y - want.y), lift: f.lift };
    });
    const knees = m.fit.legs.map((l, i) => Math.abs(wrap(dirOf(l.thigh) + at[`leg${i}:thigh`].a - dirOf(l.shin) - at[`leg${i}:shin`].a)) * DEG);
    return { at: now, feet, knees, body, m };
  };
  const go = (n, each) => { let q = null; for (let i = 0; i < n; i++) { body.drive.target = { x: body.x + body.facing * 600, y: -120 }; stepBody(body, DT); stepMotion(m, body, DT); body.events.length = 0; q = view(); if (each) each(q, i); } return q; };
  return { body, m, go, view };
}
// Walks for 6 s and watches the last 3.
function walk(id, { alert = true, dir = 1 } = {}) {
  const { body, m, go } = machine(id), span = {}, far = {}, feet = [0, 1].map(() => ({ lift: 0, slip: 0, miss: 0, land: [], leave: [], steps: 0 }));
  let passes = 0, ahead = 0, last = null, air = 0;
  const see = (k, v) => { const q = span[k] || (span[k] = [v, v]); q[0] = Math.min(q[0], v); q[1] = Math.max(q[1], v); };
  m.alert = alert; body.orders.move = dir;
  go(360, (q, i) => {
    if (i < 180) { last = q; return; }
    const { at } = q, x = body.x * SCALE;
    see('hips', at['torso:hips'].y); see('trunk', at['torso:torso'].a * DEG); see('free arm', at['arm1:shoulder'].a * DEG); see('weapon arm', at['arm0:shoulder'].y); see('shoulder', at['arm1:shoulder'].x - at['torso:torso'].x); see('head', at['head:head'].a * DEG);
    q.knees.forEach((v, k) => see('knee' + k, v));
    const d = Math.sign(q.feet[0].x - q.feet[1].x); if (ahead && d && d !== ahead) passes++; ahead = d || ahead;
    for (const k in at) far[k] = Math.max(far[k] || 0, Math.hypot(at[k].x - last.at[k].x, at[k].y - last.at[k].y), Math.abs(wrap(at[k].a - last.at[k].a)) * 30);
    q.feet.forEach((f, k) => {
      const w = feet[k], p = last.feet[k], off = (f.x - x) * dir;
      w.lift = Math.max(w.lift, f.lift);
      if (f.mode === 'plant') { w.miss = Math.max(w.miss, f.miss); if (p.mode === 'plant') w.slip = Math.max(w.slip, Math.abs(f.x - p.x)); else { w.land.push(off); w.steps++; } } else if (p.mode === 'plant') w.leave.push(off);
    });
    if (q.feet.every(f => f.mode !== 'plant')) air++;
    last = q;
  });
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  return { ...Object.fromEntries(Object.entries(span).filter(([k]) => !k.startsWith('knee')).map(([k, [a, b]]) => [k, b - a])), knee: [0, 1].map(k => span['knee' + k][0]), fold: [0, 1].map(k => span['knee' + k][1]), passes, slip: Math.max(...feet.map(f => f.slip)), miss: Math.max(...feet.map(f => f.miss)), lift: Math.min(...feet.map(f => f.lift)), stride: Math.min(...feet.map(f => mean(f.land) - mean(f.leave))), steps: (feet[0].steps + feet[1].steps) / 3, air: air / 180, jump: Math.max(...Object.values(far)) };
}
const seen = {}, show = (...a) => { if (process.env.SHOW) console.log(...a.map(v => (typeof v === 'object' ? JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toFixed(2) : x)) : v))); };
for (const id in FRAMES) {
  const w = seen[id] = walk(id), runs = GAITS[id].duty < 0.5;
  show(id, w);
  check(`${id}: a foot on the street stays where it landed`, w.slip < 0.01 && w.miss < 1.5);
  check(`${id}: it leaves the street on its way forward`, w.lift >= (runs ? 16 : 9));
  check(`${id}: it lands ahead and pushes off behind`, w.stride >= 40);
  check(`${id}: the legs stretch in every step`, w.knee.every((v, i) => (HOPS[id] || []).includes(i) || v < 34));
  check(`${id}: and fold on their way`, w.fold.every(v => v > (runs ? 75 : 55)));
  check(`${id}: long steps, not a patter`, w.steps > 1.6 && w.steps < 3.1);
  check(`${id}: ${runs ? 'it runs, with both feet off the street between the steps' : 'it walks, one foot is always down'}`, runs ? w.air > 0.1 && w.air < 0.6 : w.air < 0.02);
  check(`${id}: the legs pass each other`, w.passes >= 4);
  check(`${id}: the hips rise and fall`, w.hips >= 4 && w.hips < 20);
  check(`${id}: the trunk swings with the steps`, w.trunk >= 6 && w.trunk < 24);
  check(`${id}: the shoulders turn`, w.shoulder >= 4);
  check(`${id}: the head stays calmer than the trunk`, w.head < w.trunk * 0.85);
  check(`${id}: so do the arms, in a fight as well`, w['free arm'] >= (id === 'gunslinger' ? 5 : 14) && w['weapon arm'] >= 4);
  check(`${id}: nothing jumps`, w.jump < 18);
  const back = walk(id, { dir: -1 }); check(`${id}: backward as well`, back.passes >= 4 && back.slip < 0.01 && back.miss < 1.5);
}
const ids = Object.keys(FRAMES), style = id => ['hips', 'trunk', 'free arm', 'shoulder'].map(k => seen[id][k]);
ids.forEach((a, i) => ids.slice(i + 1).forEach(b => check(`${a} and ${b} walk differently`, style(a).some((v, k) => Math.abs(v - style(b)[k]) > 0.15 * Math.max(v, style(b)[k])))));

// --- It stops with steps, not with a slide ---
for (const id of ids) {
  const { body, m, go } = machine(id), rest = go(40); body.orders.move = 1; go(120); body.orders.move = 0;
  let slip = 0, last = null;
  const end = go(110, q => { if (last) q.feet.forEach((f, i) => { if (f.mode === 'plant' && last[i].mode === 'plant') slip = Math.max(slip, Math.abs(f.x - last[i].x)); }); last = q.feet; }), off = ['leg0:shin', 'leg1:shin', 'torso:torso'].map(k => Math.hypot(end.at[k].x - rest.at[k].x, end.at[k].y - rest.at[k].y));
  show(id, 'stop', slip, off);
  check(`${id}: it stops with steps and stands the way it was painted`, slip < 0.01 && off.every(v => v < 6));
}
// --- In the air and back ---
for (const id of ids) {
  const { body, go } = machine(id), rest = go(40), tilt = [], legs = new Set(); body.orders.up = true; body.orders.move = 1;
  const note = q => { if (body.phaseName === 'air') { tilt.push(Math.abs(q.at['torso:torso'].a * DEG)); legs.add(Math.round(q.knees[0] / 12)); } };
  go(30, note); dash(body, 1); go(25, note); body.orders.up = false; body.orders.move = 0;
  let deep = -1e9, when = -1, pitch = 1, feet = null, n = 0;
  go(260, q => { note(q); if (body.phaseName === 'air') return; if (when < 0) { when = 0; feet = q.feet.map(f => f.mode); } if (n++ < 30) { const d = q.at['torso:hips'].y - rest.at['torso:hips'].y; if (d > deep) { deep = d; when = n; } pitch = Math.min(pitch, q.at['torso:torso'].a * DEG); } });
  const up = Math.abs(go(1).at['torso:hips'].y - rest.at['torso:hips'].y);
  show(id, 'air', Math.max(...tilt), 'legs', legs.size, 'landing', deep, when, pitch, feet);
  check(`${id}: it hangs upright in the air`, tilt.length > 20 && Math.max(...tilt) < 24);
  check(`${id}: its legs work in the air`, legs.size >= 3);
  check(`${id}: it lands on both feet and its legs take the fall`, feet.every(f => f === 'plant') && deep > 14 && deep < 46 && when > 2);
  check(`${id}: the trunk bows over them`, pitch < -8);
  check(`${id}: then it stands up again`, up < 4);
}
// --- A dash lifts the feet off the street ---
for (const id of ids) {
  const { body, go } = machine(id); go(40); dash(body, 1);
  let low = 0, n = 0; go(14, (q, i) => { if (i < 4 || !body.drive.dash) return; n++; if (q.feet.some(f => f.mode === 'plant')) low++; });
  check(`${id}: a dash carries it, no foot scrapes along`, n > 3 && low === 0);
}
// --- On one leg, on none ---
for (const id of ids) {
  const one = machine(id); loseLeg(one.body, 1); one.body.orders.move = 1; let slip = 0, last = null;
  one.go(160, q => { const f = q.feet[0]; if (last && f.mode === 'plant' && last.mode === 'plant') slip = Math.max(slip, Math.abs(f.x - last.x)); last = f; });
  const none = machine(id); loseLeg(none.body, 0); loseLeg(none.body, 1); const q = none.go(120);
  check(`${id}: it limps on one leg and sits on none`, slip < 0.01 && q.at['torso:torso'].y > -24 && Math.abs(q.at['torso:torso'].a) < 0.5);
}
