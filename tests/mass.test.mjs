// tests/mass.test.mjs - one mass number steers walk speed, dash speed, dash cooldown and recoil.
import { PARTS } from '../src/data/parts.js';
import { applyMass, dashCooldownForMass, massClassForMass } from '../src/sim/mech.js';
import { check, count, run, sandbox } from './helpers.mjs';

const MASSES = [40, 59, 80];
const near = (a, b, tol) => Math.abs(a - b) <= tol;
function build(mass) {
  const s = sandbox();
  applyMass(s.mech, mass);
  return s;
}
function topSpeed(mass, press) {
  const s = build(mass);
  Object.assign(s.input, press);
  let v = 0;
  run(s, 40, () => { v = Math.max(v, s.mech.vx); });
  return v;
}

{
  const s = sandbox();
  check('the default build weighs 59 and is medium', s.mech.mass === 59 && s.mech.massClass === 'medium');
  check('mass classes split at 50 and 70',
    massClassForMass(49) === 'light' && massClassForMass(50) === 'medium' &&
    massClassForMass(70) === 'medium' && massClassForMass(71) === 'heavy');
}
{
  const [light, medium, heavy] = MASSES.map(m => topSpeed(m, { right: true }));
  const legs = PARTS.find(p => p.id === 'servo-legs').stats;
  check('a medium build walks at the speed of its legs', near(medium, legs.speed, 0.01));
  check('a light build walks about 20% faster', near(light / medium, 1.22, 0.01));
  check('a heavy build walks 30% slower', near(heavy / medium, 0.70, 0.01));
}
{
  const v = MASSES.map(m => topSpeed(m, { dashPressed: true }));
  check('dash speed is booster impulse divided by mass', MASSES.every((m, i) => near(v[i] * m, v[0] * MASSES[0], 1)));
  check('no dash is fast enough to skip a cell in one step', v[0] / 60 < 28);
}
{
  const cd = MASSES.map(dashCooldownForMass);
  check('dash cooldown is 0.63 s light to 0.88 s heavy, growing with mass',
    near(cd[0], 0.63, 1e-9) && near(cd[2], 0.88, 1e-9) && cd[0] < cd[1] && cd[1] < cd[2]);
}

// --- Recoil ---
for (const mass of MASSES) {
  const s = build(mass);
  s.input.fireR = true;
  run(s, 1);
  check(`maul recoil at mass ${mass} is momentum / mass`, near(s.mech.vx, -11800 / mass, 0.01));
}
{
  const s = sandbox();
  Object.assign(s.input, { mouseWorldX: s.mech.x + 100, mouseWorldY: s.mech.y + 60, fireL: true, fireR: true });
  const events = run(s, 120);
  check('firing downward while standing does not fake landings', count(events, 'SHOT') > 10 && count(events, 'LAND') === 0);
}
{
  const s = sandbox();
  s.mech.y -= 300; s.mech.grounded = false;
  Object.assign(s.input, { mouseWorldX: s.mech.x, mouseWorldY: s.mech.y + 500, fireR: true });
  const free = sandbox();
  free.mech.y -= 300; free.mech.grounded = false;
  run(s, 2); run(free, 2);
  check('firing downward in the air slows the fall', s.mech.vy < free.mech.vy - 50);
}
