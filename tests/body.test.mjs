// tests/body.test.mjs - the mech body: stored motion of every preset over a fixed course, and the
// rules its movement must obey whatever the build.
import { energyMax, loseLeg } from '../src/sim/body/drive.js';
import fs from 'node:fs';
import { ENERGY } from '../src/data/kits.js';
import { PRESETS } from './frames.mjs';
import { BODY_STEP } from '../src/data/rig.js';
import { applyKit, createBody, stepBody, viewPose } from '../src/sim/body/body.js';
import { dash, setHover } from '../src/sim/body/flight.js';
import { applyHit, getUp, knockDown } from '../src/sim/body/hits.js';
import { airborne } from '../src/sim/body/status.js';
import { fireCannon, fireRockets } from '../src/sim/body/weapons.js';
import { ORDERS, SAMPLED, STEPS, createCourse } from './bodyScript.mjs';
import { check } from './helpers.mjs';

const actions = {
  aim: (b, v) => { b.drive.target = v && { x: v[0], y: v[1] }; },
  move: (b, v) => { b.orders.move = v; }, up: (b, v) => { b.orders.up = v; }, down: (b, v) => { b.orders.down = v; },
  cannon: fireCannon, rockets: fireRockets, dash, hover: setHover,
  hit: (b, v) => applyHit(b, { x: v[0], y: v[1] }), knockDown: (b, v) => knockDown(b, { x: v[0], y: v[1] }),
  getUp, kit: (b, v) => applyKit(b, PRESETS[v]),
};

// Joints may not drift from the stored motion by more than a hundredth of a unit.
const stored = JSON.parse(fs.readFileSync(new URL('./fixtures/body-motion.json', import.meta.url), 'utf8'));
for (const [name, rows] of Object.entries(stored)) {
  const body = createBody({ kit: PRESETS[name], world: createCourse() });
  let worst = 0;
  for (let i = 0; i < STEPS; i++) {
    for (const [step, order, value] of ORDERS) if (step === i) actions[order](body, value);
    stepBody(body, BODY_STEP);
    if (i % 12 !== 11) continue;
    const now = [body.x, body.vy, body.drive.energy, body.drive.feetY, ...SAMPLED.flatMap(j => [body.pose[j].x, body.pose[j].y])];
    rows[(i - 11) / 12].forEach((v, k) => { const d = Math.abs(v - now[k]); if (!(d <= worst)) worst = d; });
  }
  check(`${name} build moves as stored (drift ${worst.toExponential(1)})`, worst < 0.01);
}

const flat = { surface: () => 0, solid: () => null, hurt: () => false };
const stand = (preset = 'medium') => createBody({ kit: PRESETS[preset], world: flat });
const steps = (b, n, each) => { for (let i = 0; i < n; i++) { stepBody(b, BODY_STEP); if (each) each(i); } };
const takeEvents = (b, type) => b.events.filter(e => e.type === type);

{ // Planted feet do not skate while the mech walks.
  const b = stand();
  b.orders.move = 1;
  steps(b, 90);
  let slip = 0;
  steps(b, 120, () => b.feet.forEach(f => {
    if (f.state === 'plant' && f.standing) slip = Math.max(slip, Math.abs(f.cx - f.seen));
    f.standing = f.state === 'plant'; f.seen = f.cx;
  }));
  check('planted feet do not slide while walking', b.x > 200 && slip < 1e-9);
}
{ // Mass orders the builds: lighter walks and dashes faster, heavier lands harder.
  const speeds = ['light', 'medium', 'heavy'].map(p => { const b = stand(p); b.orders.move = 1; steps(b, 150); return b.moveV; });
  check('lighter builds walk faster', speeds[0] > speeds[1] && speeds[1] > speeds[2] && speeds[2] > 0);
  const dashes = ['light', 'medium', 'heavy'].map(p => { const b = stand(p); dash(b, 1); steps(b, 12); return b.moveV; });
  check('lighter builds dash faster', dashes[0] > dashes[1] && dashes[1] > dashes[2]);
}
{ // A dash costs energy, has a cooldown and needs dashMin.
  const b = stand();
  check('dash starts', dash(b, 1) && b.drive.energy === ENERGY.max - ENERGY.dash);
  check('dash has a cooldown', !dash(b, 1));
  b.drive.dashCd = 0; b.drive.energy = ENERGY.dashMin - 0.1;
  check('dash needs its minimum energy', !dash(b, 1));
  b.drive.energy = ENERGY.dashMin;
  check('dash on the last energy overheats', dash(b, 1) && b.drive.overheat > 0 && takeEvents(b, 'overheat').length === 1);
}
{ // Hover holds an altitude and only works in the air.
  const b = stand();
  check('no hover on the ground', !setHover(b, true));
  b.orders.up = true; steps(b, 60); b.orders.up = false;
  check('W takes off', airborne(b) && b.airY > 60);
  setHover(b, true); steps(b, 60);
  const y = b.drive.feetY; steps(b, 60);
  check('hover holds its altitude', airborne(b) && Math.abs(b.drive.feetY - y) < 4);
  loseLeg(b, 0); loseLeg(b, 1); steps(b, 120);
  check('without legs the mech comes down and cannot dash', !airborne(b) && !dash(b, 1) && !setHover(b, true));
}
{ // A hard landing stops the walk until the legs have absorbed it.
  const b = stand('heavy');
  b.orders.up = true; steps(b, 110); b.orders.up = false; b.orders.down = true;
  steps(b, 240, () => { if (b.drive.landing && !b.landed) { b.landed = b.drive.landing.force; b.orders.down = false; b.orders.move = 1; } });
  check('a fall from height lands hard', b.landed > 0.3 && takeEvents(b, 'land').length === 1);
  check('the mech walks on after the landing', b.moveV > 0);
}
{ // Each leg gives half of the speed and half of the pool.
  const whole = stand(), one = stand(), none = stand();
  loseLeg(one, 1); loseLeg(none, 0); loseLeg(none, 1);
  check('a lost leg takes its half of the energy along', one.drive.energy === ENERGY.max / 2 && energyMax(one) === ENERGY.max / 2 && none.drive.energy === 0);
  for (const b of [whole, one, none]) { b.orders.move = 1; steps(b, 200); }
  check('on one leg it walks half as fast', Math.abs(one.moveV / whole.moveV - 0.5) < 0.02);
  check('the pool does not fill beyond what the leg gives', one.drive.energy === ENERGY.max / 2);
  check('without legs it does not move', Math.abs(none.moveV) < 1 && none.drive.energy === 0 && !dash(none, 1));
  one.drive.energy = 10; loseLeg(one, 1);
  check('less energy than that stays as it was', one.drive.energy === 10);
  none.orders.up = true; steps(none, 30);
  check('and it cannot jump', none.base === 'ground');
  check('it sits on the ground', none.pose.pelvis.y > -0.25 * none.H);
}
{ // Recoil is momentum / mass: the light build is thrown back more, and the barrel must be on target.
  const kicks = ['light', 'heavy'].map(p => {
    const b = stand(p); b.drive.target = { x: 900, y: -140 };
    if (fireCannon(b)) return NaN; // the arm is still down
    steps(b, 60); const x = b.x; fireCannon(b); steps(b, 30); return x - b.x;
  });
  check('recoil throws the light build back further', kicks[1] > 0 && kicks[0] > kicks[1]);
  const b = stand(); fireRockets(b); steps(b, 120);
  check('a salvo launches six rockets', takeEvents(b, 'shot').length === 6);
}
{ // The wreck folds up on the ground; bones keep their length; the mech stands up again.
  const b = stand(); knockDown(b, { x: 500, y: -200 }); steps(b, 180);
  const J = b.pose, thigh = Math.hypot(J.knee0.x - J.pelvis.x, J.knee0.y - J.pelvis.y);
  check('the wreck lies on the ground in one piece', b.base === 'wreck' && J.chest.y > -90 && Math.abs(thigh - b.len.thigh) < 2);
  getUp(b); steps(b, 180);
  check('the mech gets up', b.base === 'ground' && b.pose.head.y < -130);
}
{ // The renderer's pose lies between two steps and never touches the body.
  const b = stand();
  b.orders.move = 1; steps(b, 60);
  const before = JSON.stringify([b.pose, b.prev]), v = viewPose(b, 0.5, {});
  check('the view pose is interpolated without writing to the body', JSON.stringify([b.pose, b.prev]) === before &&
    Math.abs(v.mid.x - (b.pose.mid.x + b.prev.mid.x) / 2) < 1e-9 && b.pose.mid.x !== b.prev.mid.x);
}
