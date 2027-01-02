// tests/combo.test.mjs - melee: three blows that belong together, each with the whole machine behind it.
import { COMBOS, CHAIN } from '../src/data/combos.js';
import { CORES } from '../src/data/cores.js';
import { PARTS } from '../src/data/parts.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { UNIT } from '../src/data/kits.js';
import { bladeOf, spanOf } from '../src/sim/melee.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { DT, breakSlot, check, count, run, sandbox } from './helpers.mjs';

await loadPartImages();
const FIGHTERS = ['duelist', 'grasshopper', 'jump'];
const ready = core => { const s = sandbox([], core, { core }); s.input.mouseWorldX = s.mech.x + 300; s.input.mouseWorldY = s.mech.y - 55; run(s, 50); return s; };
const numb = e => { Object.assign(e, { state: 'recover', stateT: 0, cooldown: 99 }); e.gear.cooldown = 99; e.parts.forEach(p => Object.assign(p, { shield: 1e5, maxShield: 1e5 })); };
const swings = all => all.filter(e => e.type === 'SWING');

check('every melee weapon has a combo of three', PARTS.filter(p => p.weapon?.archetype === 'melee').every(p => COMBOS[p.weapon.combo].length === 3));
for (const id of FIGHTERS) {
  const combo = COMBOS[PARTS.find(p => p.id === CORES[id].weapon).weapon.combo], last = combo[2];
  check(`${id}: the third blow is the finisher`, last.damage >= 1.5 * Math.max(combo[0].damage, combo[1].damage) && last.step > combo[0].step && last.stop > combo[0].stop && last.shove > combo[0].shove);
  {
    const s = ready(id); s.input.fireL = true;
    const order = swings(run(s, 150)).map(e => e.n);
    check(`${id}: holding the button runs through the combo and starts over`, order.slice(0, 4).join() === '0,1,2,0');
  }
  {
    const s = ready(id), tap = n => { s.input.fireLPressed = true; return swings(run(s, n)).map(e => e.n); }, t = combo[0].time + CHAIN;
    check(`${id}: a pause starts it over`, [...tap(Math.round(t / DT) + 6), ...tap(20), ...tap(40)].join() === '0,0,1');
  }
  { // commitment
    const s = ready(id), x = s.mech.x, far = []; let from = x;
    s.input.fireL = true;
    run(s, 110, () => { const n = s.mech.swing?.n; if (n !== far.at(-1)?.n) { far.push({ n, x0: s.mech.x }); } far.at(-1).x1 = s.mech.x; });
    check(`${id}: every blow carries the machine forward`, far.slice(0, 3).every((q, i) => q.x1 - q.x0 > combo[i].step * 0.6 && q.x1 - q.x0 < combo[i].step * 1.8));
  }
  {
    const s = ready(id); s.input.fireLPressed = true; s.input.left = true; run(s, 3); s.input.mouseWorldX = s.mech.x - 300;
    const x = s.mech.x, { facing } = s.mech; run(s, Math.round(combo[0].to * combo[0].time / DT) - 5);
    check(`${id}: it cannot turn or walk off in the middle of a blow`, s.mech.facing === facing && s.mech.x > x);
    run(s, 40); check(`${id}: and can right after it`, s.mech.facing === -facing);
  }
  {
    const s = ready(id); spawnElite(s, s.mech.x + 95); const e = s.enemies[0]; let stops = [], over = false, x = e.x, pushed = [];
    s.input.fireL = true;
    const all = run(s, 110, () => { numb(e); e.vx = 0; if (s.hitStop) { stops.push([s.mech.swing.n, s.hitStop]); s.hitStop = 0; } if (s.mech.x > e.x - 20) over = true; e.x = Math.min(e.x, s.mech.x + 100); });
    const stopOf = n => stops.find(q => q[0] === n)?.[1] || 0;
    check(`${id}: the world holds its breath when a blow lands, longer for the finisher`, stopOf(0) > 0.02 && stopOf(2) > stopOf(0) && stopOf(2) < 0.2);
    check(`${id}: one blow, one stop`, stops.filter(q => q[0] === 0).length <= swings(all).filter(q => q.n === 0).length);
    check(`${id}: it does not run through its enemy`, !over);
  }
  {
    const s = ready(id); s.input.fireL = true; run(s, 80); check(`${id}: a blow into the air stops nothing`, s.hitStop === 0);
  }
  {
    const s = ready(id); spawnElite(s, s.mech.x + 90); const e = s.enemies[0]; let x = 0, low = 1e9, far = 0, stunned = 0;
    s.input.fireL = true;
    run(s, 75, () => { s.hitStop = 0; if (!x && s.mech.swing.n < 2) { numb(e); e.x = s.mech.x + 90; } else if (!x) { x = e.x; e.state = 'hunt'; s.input.fireL = false; } else { if (!stunned) low = Math.min(low, e.x); far = Math.max(far, e.x); stunned += e.state === 'recover'; } });
    check(`${id}: the finisher throws an elite back and stuns it`, far > low + 50 && stunned > 12);
  }
  {
    const s = ready(id); for (const d of [60, 80, 100]) spawnFodder(s, s.mech.x + d); s.input.mouseWorldX = s.mech.x + 90; s.input.mouseWorldY = s.mech.y - 30; s.input.fireL = true;
    check(`${id}: one combo clears a crowd of fodder`, count(run(s, 90), 'DEATH') === 3);
  }
  { // the picture: the whole machine strikes
    const s = ready(id), fx = createEffects(s, () => 2), { motion } = fx.figure, play = () => updateEffects(fx, s, run(s, 1), DT), { poseRig } = await import('../src/render/pixel/rigPose.js');
    const look = () => { const at = poseRig(motion, s.mech.body.pose, s.mech.body, 1), x = s.mech.body.x * SCALE; return { trunk: at['torso:torso'].a, hips: at['torso:hips'].y, off: at['arm1:forearm'].a, feet: Math.abs(motion.feet[0].x - motion.feet[1].x), at: Object.fromEntries(Object.entries(at).map(([k, q]) => [k, { x: q.x - x, y: q.y, a: q.a }])) }; };
    for (let i = 0; i < 30; i++) play();
    const rest = look(), span = [0, 1, 2].map(() => ({ trunk: [9, -9], hips: 0, off: [9, -9], feet: 0, near: 999 })); let jump = 0, part = '', was = rest, cuts = 0;
    s.input.fireL = true;
    for (let i = 0; i < 100; i++) {
      play(); const q = look(), b = s.mech.swing && span[s.mech.swing.n]; cuts = Math.max(cuts, fx.cuts.length);
      for (const k in q.at) { const d = Math.hypot(q.at[k].x - was.at[k].x, q.at[k].y - was.at[k].y); if (d > jump) { jump = d; part = `${k} ${s.mech.swing?.n} ${s.mech.swing?.t.toFixed(2)}`; } } was = q;
      if (!b) continue;
      for (const k of ['trunk', 'off']) { b[k][0] = Math.min(b[k][0], q[k]); b[k][1] = Math.max(b[k][1], q[k]); } b.hips = Math.max(b.hips, q.hips - rest.hips); b.feet = Math.max(b.feet, q.feet); b.near = Math.min(b.near, q.feet);
    }
    if (process.env.SHOW) console.log(id, rest.feet.toFixed(0), JSON.stringify(span, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), 'jump', jump.toFixed(1), part, 'cuts', cuts);
    const wide = k => span.map(b => b[k][1] - b[k][0]);
    check(`${id}: the trunk winds up and throws itself into every blow`, wide('trunk').every(v => v > 0.3) && wide('trunk')[2] > 0.55);
    check(`${id}: the free arm works against it`, wide('off').every(v => v > 0.4));
    check(`${id}: the machine goes down into a lunge`, span.every(b => b.hips > 5) && span.every(b => b.hips < 36));
    check(`${id}: its feet go along`, span.every(b => b.feet - b.near > 25));
    check(`${id}: fast, but never a jump of a part`, jump < 80);
    check(`${id}: the blow leaves a trail`, cuts >= 4);
  }
}
{ // the second jab is the other fist's, as long as there is one
  const s = ready('jump'); s.input.fireL = true; run(s, 12); const arms = new Set(); run(s, 60, () => arms.add(s.mech.body.drive.swing.arm));
  check('jump: both fists box', arms.has(0) && arms.has(1) && arms.has(2));
  const q = ready('jump'), seen = new Set(); breakSlot(q, 'rightArm'); q.input.fireL = true; run(q, 90, () => seen.add(q.mech.body.drive.swing.arm));
  check('jump: with one arm only that one', seen.size === 1 && seen.has(0));
}
{
  const s = ready('duelist'); s.dashStyle = 'boost'; s.input.fireLPressed = true; run(s, 14); const x = s.mech.x; s.input.dashPressed = true; s.input.right = true; run(s, 12);
  check('a boost cuts a blow short', s.mech.x - x > 100 && !s.mech.swing.live);
  const q = ready('duelist'); q.input.fireLPressed = true; run(q, 8); q.input.dashPressed = true; run(q, 1);
  check('slow time does not: the blow goes on while the enemy stands still', q.mech.swing.live && q.pace < 1);
}
for (const id of FIGHTERS) { // what you see is what cuts: no blow lands before the picture of the weapon is there
  const s = ready(id), fx = createEffects(s, () => 2), play = () => updateEffects(fx, s, run(s, 1), DT), far = [0, 1, 2].map(() => [0, 0]); play(); s.input.fireL = true;
  for (let i = 0; i < 100; i++) {
    play(); const w = s.mech.swing, c = fx.cuts.at(-1); if (!w?.live || c?.swing !== w || c.t > 0) continue;
    far[w.n][0] = Math.max(far[w.n][0], bladeOf(s, s.mech, spanOf(w)).x1 - s.mech.x); far[w.n][1] = Math.max(far[w.n][1], (c.x + Math.cos(c.a) * c.far) * UNIT - s.mech.x);
  }
  if (process.env.SHOW) console.log(id, far.map(q => q.map(Math.round).join('/')).join(' '));
  check(`${id}: the weapon reaches as far as its blows`, far.every(([hits, seen]) => hits > 0 && seen > hits - 14));
}
