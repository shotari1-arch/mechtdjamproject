// tests/feel.test.mjs - what a shot, a blow, a lost part and the end do to the picture of the mech: weapons kick and flash,
// blows are felt where they land, a torn joint smokes, and a destroyed machine falls before it blows up.
import { CORES } from '../src/data/cores.js';
import { FALL } from '../src/data/gaits.js';
import { FRAMES } from '../src/data/kits.js';
import { DEFEAT } from '../src/data/tuning.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { poseRig } from '../src/render/pixel/rigPose.js';
import { jumpAway } from '../src/sim/body/flight.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { DT, breakSlot, check, run, sandbox } from './helpers.mjs';

await loadPartImages();
const show = (...a) => { if (process.env.SHOW) console.log(...a.map(v => (typeof v === 'number' ? +v.toFixed(2) : v))); };
function stage(id) {
  const s = sandbox([], id, { core: id }), fx = createEffects(s, () => 2);
  s.input.mouseWorldX = s.mech.x + 400; s.input.mouseWorldY = s.mech.y - 60;
  const look = () => { const side = s.mech.facing, at = poseRig(fx.figure.motion, s.mech.body.pose, s.mech.body, side), x = s.mech.body.x * SCALE, out = {}; for (const k in at) out[k] = { x: (at[k].x - x) * side, y: at[k].y, a: at[k].a }; return out; };
  const play = (n, each) => { let q = null; for (let i = 0; i < n; i++) { updateEffects(fx, s, run(s, 1), DT); q = look(); if (each) each(q, i); } return q || look(); };
  play(50); return { s, fx, play, look };
}
const bend = (q, k, r) => Math.abs(Math.atan2(Math.sin(q[k].a - r[k].a), Math.cos(q[k].a - r[k].a)));

// --- Recoil ---
const HELD = { gunslinger: ['fireL', 'arm0:hand', 2], turbine: ['fireL', 'arm0:hand', 8], incendiary: ['fireR', 'arm0:forearm', 6], jump: ['fireR', 'arm1:forearm', 4], grasshopper: ['fireR', null, 0], duelist: ['fireR', null, 0] };
for (const [id, [button, part, least]] of Object.entries(HELD)) {
  const { s, fx, play } = stage(id), rest = play(1); let back = 0, trunk = 0, flash = 0, climb = 0;
  s.input[button] = s.input[button + 'Pressed'] = true;
  let near = 1e9, far = -1e9; play(45, (q, i) => { s.input[button + 'Pressed'] = false; if (part) { if (i > 12) { near = Math.min(near, q[part].x); far = Math.max(far, q[part].x); back = far - near; } climb = Math.max(climb, bend(q, part, rest)); } trunk = Math.max(trunk, bend(q, 'torso:torso', rest)); flash += fx.particles.list.filter(p => p.kind === 'muzzle').length; });
  show(id, 'back', back, 'climb', climb, 'trunk', trunk, 'flash', flash);
  if (part) check(`${id}: the arm kicks back`, back >= least);
  check(`${id}: and the trunk with it`, trunk > (id === 'gunslinger' || id === 'duelist' ? 0.03 : 0.08));
  check(`${id}: fire at the muzzle`, flash > 2);
}
// --- Blows ---
for (const id in FRAMES) {
  for (const [slot, part, least] of [['leftArm', 'arm0:forearm', 0.1], ['rightArm', 'arm1:forearm', 0.1], ['head', 'head:head', 0.09]]) {
    const { s, play } = stage(id), rest = play(1); s.mech.slots[slot].shield = 0; damageMechSlot(s, slot, 12, null, { by: 'claw', dx: -1, dy: 0 });
    let far = 0, trunk = 0; play(20, q => { far = Math.max(far, bend(q, part, rest)); trunk = Math.max(trunk, q['torso:torso'].a - rest['torso:torso'].a); });
    show(id, slot, far, trunk); check(`${id}: a blow to the ${slot} throws it back`, far > least && trunk > 0.06);
  }
  const { s, play } = stage(id), rest = play(1); s.mech.slots.leftLeg.shield = 0; damageMechSlot(s, 'leftLeg', 12, null, { by: 'claw', dx: 1, dy: 0 });
  let low = 0, fore = 0; play(20, q => { low = Math.max(low, q['torso:hips'].y - rest['torso:hips'].y); fore = Math.min(fore, q['torso:torso'].a - rest['torso:torso'].a); });
  show(id, 'leg', low, fore); check(`${id}: a blow to a leg buckles it, one from behind throws it forward`, low > 4 && fore < -0.06);
}
// --- A part comes off ---
{
  const { s, fx, play } = stage('turbine'), before = fx.rubble.alive.reduce((a, b) => a + b, 0);
  breakSlot(s, 'rightArm'); play(3);
  check('a part that comes off bursts into shards', fx.rubble.alive.reduce((a, b) => a + b, 0) >= before + 8 && fx.particles.list.filter(p => p.streak).length >= 10);
  const late = (n, t) => { let c = 0; const { smoke, spark } = fx.figure.damage.host; Object.assign(fx.figure.damage.host, { smoke: (...a) => { c++; smoke(...a); }, spark: (...a) => { c++; spark(...a); } }); play(n); Object.assign(fx.figure.damage.host, { smoke, spark }); return c; };
  const first = late(120); play(300); const last = late(240); show('stump', first, last);
  check('the torn joint spits sparks, and still smokes much later', first > 12 && last >= 4);
}
// --- The air, whatever the skill ---
for (const id in FRAMES) {
  const { s, play } = stage(id); let tilt = 0; s.input.up = true; s.input.right = true; play(30); s.input.skillPressed = true; play(1); s.input.skillPressed = false; s.input.up = false;
  play(80, () => { tilt = Math.max(tilt, Math.abs(fx0(s, play).a)); }); show(id, 'skill', tilt * 57);
  jumpAway(s.mech.body, -500, 380); damageMechSlot(s, 'chest', 5, { x: -40000, y: -9000 }, { by: 'crush', dx: -1, dy: 0 }); let blown = 0; play(60, q => { if (!s.mech.grounded) blown = Math.max(blown, Math.abs(q['torso:torso'].a)); });
  check(`${id}: neither a skill nor a blow turns it over in the air`, tilt < 0.75 && blown < 0.6);
}
function fx0(s, play) { return play(1)['torso:torso']; }
// --- The end ---
for (const id in FRAMES) {
  const { s, fx, play } = stage(id), rest = play(1), body = s.mech.body; s.input.right = true; play(40); s.input.right = false;
  s.mech.slots.chest.shield = 0; damageMechSlot(s, 'chest', 9999, null, { by: 'shell', dx: -1, dy: 0 });
  const arms = () => [...fx.figure.damage.missing].filter(k => /^arm/.test(k)).length, seen = []; let jump = 0, last = null;
  play(Math.round(FALL.blast * 60) + 30, (q, i) => { if (last) jump = Math.max(jump, Math.abs(q['torso:torso'].y - last['torso:torso'].y)); last = q; const m = fx.figure.motion, h = m.at['arm0:hand']; seen.push({ tip: h.y - Math.sin(h.a) * (id === 'grasshopper' ? 0 : m.reach), y: q['torso:torso'].y - rest['torso:torso'].y, a: q['torso:torso'].a, arms: arms(), knee: Math.max(q['leg0:shin'].y, q['leg1:shin'].y) }); });
  const at = t => seen[Math.round(t * 60)], down = seen.findIndex(q => q.arms > 0); show(id, 'knees', at(0.5).y, at(0.5).knee, 'slump', at(0.9).a, 'flat', at(FALL.blast - 0.05).a, at(FALL.blast - 0.05).y, 'blast', down / 60, 'jump', jump);
  check(`${id}: its knees give way first`, at(0.1).y < 22 && at(0.5).y > 14 && at(0.5).knee > -16 && Math.abs(at(0.5).a) < 0.5);
  check(`${id}: it slumps and falls on its face`, at(0.9).a < -0.3 && at(FALL.blast - 0.05).a < -1.3 && at(FALL.blast - 0.05).y > at(0.5).y + 6);
  check(`${id}: only then it blows up`, down / 60 > FALL.blast - 0.1 && down / 60 < FALL.blast + 0.2);
  check(`${id}: nothing of it jumps on the way`, jump < 16);
  check(`${id}: its weapon lies on the street, not in it`, seen.every((q, i) => i > FALL.blast * 60 || q.tip < 4));
  check(`${id}: no part of it lies under the street`, play(20)['torso:torso'].y < 2 && body.base === 'wreck');
}
check('the end screen waits for the blast', DEFEAT.screen > DEFEAT.blast && Math.abs(DEFEAT.blast - FALL.blast) < 0.01);
