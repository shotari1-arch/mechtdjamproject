// tests/stabilizers.test.mjs - the small engine that opens at the hip once a leg is off. Only a picture.
import { CORES } from '../src/data/cores.js';
import { ENEMIES } from '../src/data/enemies.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { partList } from '../src/render/pixel/mechFigure.js';
import { engineBefore, stabilizers } from '../src/render/pixel/stabilizer.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { poseRig } from '../src/render/pixel/rigPose.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { spawnElite } from '../src/sim/elites.js';
import { hurtEnemy } from '../src/sim/hurt.js';
import { DT, breakSlot, check, run, sandbox } from './helpers.mjs';

await loadPartImages();
// It burns where the leg was: under everything the leg was under.
for (const core in CORES) for (const i of [0, 1]) {
  const keys = partList({ legs: core, torso: core, arms: core }).map(q => q.key), k = keys.findIndex(q => q === `leg${i}:thigh`);
  check(`${core}: the engine of leg ${i} has the layer of its leg`, engineBefore(keys[k]) === i && keys.filter(q => engineBefore(q) === i).length === 1 && k < keys.indexOf('torso:hips'));
}
const LEGS = ['leftLeg', 'rightLeg'];
function stage(core, lost) {
  const s = sandbox([], core, { core }), fx = createEffects(s, () => 2), play = n => { for (let i = 0; i < n; i++) updateEffects(fx, s, run(s, 1), DT); };
  play(20); lost.forEach(k => breakSlot(s, k)); play(60);
  const at = poseRig(fx.figure.motion, s.mech.body.pose, s.mech.body, 1); return { s, fx, play, at, jets: stabilizers(s.mech.body, at, s.mech.body.drive.feetY * SCALE) };
}
for (const core in CORES) {
  check(`${core}: none while it stands on both legs`, stage(core, []).jets.length === 0);
  LEGS.forEach((leg, i) => {
    const { jets, at } = stage(core, [leg]), [j] = jets, hip = at[`leg${i}:thigh`];
    check(`${core}: without its ${leg} one engine burns where that leg was`, jets.length === 1 && j.leg === i && Math.hypot(j.x - hip.x, j.y - hip.y) < 12 && j.dy > 0.8);
    check(`${core}: a sign of an engine, much shorter than the leg`, j.length > 4 && j.length < 20 && j.width < 4);
  });
  const { jets, s } = stage(core, LEGS); check(`${core}: without both there are two, and they do not reach through the ground`, jets.length === 2 && jets.every(j => j.y + j.dy * j.length <= s.mech.body.drive.feetY * SCALE + 8));
}
{ // elites too, wrecks not
  const { s, fx, play } = stage('duelist', []);
  for (const id of ['mauler', 'gunner'].filter(k => ENEMIES[k])) {
    s.enemies.length = 0; spawnElite(s, s.mech.x + 400, undefined, id); const e = s.enemies[0]; play(30);
    const f = fx.elites.get(e), look = () => stabilizers(f.body, poseRig(f.motion, f.body.pose, f.body, 1), f.body.drive.feetY * SCALE);
    check(`${id}: none at first`, look().length === 0);
    { const part = e.parts.find(p => p.id === 'rightLeg'); for (let i = 0; i < 9 && !part.broken; i++) hurtEnemy(s, e, 60, { by: 'crush', dx: 1, part }); } play(20);
    check(`${id}: one where its leg was`, look().length === 1 && look()[0].leg === 1);
    f.body.base = 'wreck'; check(`${id}: a wreck has none`, look().length === 0);
  }
}
