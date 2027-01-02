// tests/mass.test.mjs - the mass of the mounted parts steers speed, dash, recoil and armor.
import { UNIT } from '../src/data/kits.js';
import { PRESETS } from './frames.mjs';
import { PROJECTILES } from '../src/data/projectiles.js';
import { changeFrame } from '../src/sim/mech.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { check, run, sandbox } from './helpers.mjs';

const NAMES = ['light', 'medium', 'heavy'];
const ordered = ([a, b, c]) => a > b && b > c;
function top(preset, press) {
  const s = sandbox([], preset);
  Object.assign(s.input, press); s.dashStyle = 'boost';
  let v = 0;
  run(s, 90, () => { v = Math.max(v, s.mech.vx); });
  return v;
}

check('the medium build weighs 67 t', sandbox().mech.mass === 67);
check('lighter builds walk faster', ordered(NAMES.map(n => top(n, { right: true }))));
check('lighter builds get a faster boost', ordered(NAMES.map(n => top(n, { dashPressed: true }))));
check('no boost is fast enough to skip a cell in one step', top('light', { dashPressed: true }) / 60 < 28);
{
  const cooldowns = NAMES.map(n => sandbox([], n).mech.body.kit.dashCd);
  check('heavier builds wait longer between dashes', ordered(cooldowns.reverse()));
}
for (const name of NAMES) { // in the air nothing but the recoil acts sideways
  const s = sandbox([], name);
  s.input.up = true; run(s, 70);
  const before = s.mech.body.moveV;
  s.input.fireL = true; run(s, 1);
  const dv = PROJECTILES.shell.momentum / s.mech.mass;
  check(`${name} cannon recoil is momentum / mass`, Math.abs(before - s.mech.body.moveV - dv) < dv * 0.03);
}
{
  const s = sandbox([], 'heavy');
  check('heavy parts carry more armor', s.mech.slots.chest.maxHp > sandbox([], 'light').mech.slots.chest.maxHp);
  changeFrame(s, PRESETS.light);
  check('a part swap changes the mass and caps the armor', s.mech.mass === 50 && s.mech.slots.chest.hp === s.mech.slots.chest.maxHp && s.mech.slots.chest.maxHp === 70 && s.mech.slots.chest.shield === 60);
  damageMechSlot(s, 'chest', 99); damageMechSlot(s, 'chest', 30);
  changeFrame(s, PRESETS.heavy);
  check('a part swap does not repair', s.mech.slots.chest.hp === 40 && s.mech.slots.chest.shield === 0 && s.mech.slots.chest.maxHp === 170);
}
{
  const s = sandbox();
  s.input.frame = PRESETS.heavy;
  run(s, 2);
  check('the frame order is carried out once', s.mech.frame === PRESETS.heavy && s.input.frame === null && s.mech.w > 48 * UNIT);
}
