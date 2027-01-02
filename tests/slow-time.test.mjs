// tests/slow-time.test.mjs - the dash that slows the world instead of speeding up the mech (DASH in data/tuning.js).
import { DASH } from '../src/data/tuning.js';
import { ENERGY } from '../src/data/kits.js';
import { spawnElite } from '../src/sim/elites.js';
import { spawnFodder } from '../src/sim/enemies.js';
import { spawnProjectile } from '../src/sim/projectiles.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { DT, block, check, count, placeMech, run, sandbox } from './helpers.mjs';

const LENGTH = Math.round((DASH.rampIn + DASH.hold + DASH.rampOut) / DT);
// How far everything moves in `n` steps from the middle of the slow time on, with or without a dash before.
function race(dashes, n = 15) {
  const s = sandbox([], 'medium', { core: 'duelist' });
  s.input.right = true; run(s, 60);
  spawnFodder(s, s.mech.x + 500); spawnElite(s, s.mech.x + 600); s.enemies[1].cooldown = 99;
  if (dashes) s.input.dashPressed = true;
  const first = run(s, Math.round(DASH.rampIn / DT) + 2);
  const theirs = spawnProjectile(s, 'slug', s.mech.x + 900, 200, 0, {}, { hostile: true, from: s.enemies[1] }), own = spawnProjectile(s, 'tracer', s.mech.x + 300, 150, 0, {}, { from: s.mech });
  const at = () => ({ mech: s.mech.x, fodder: s.enemies[0].x, elite: s.enemies[1].x, theirs: theirs.x, own: own.x, clock: s.time }), a = at();
  run(s, n); const b = at(), far = {};
  for (const k in a) far[k] = Math.abs(b[k] - a[k]);
  return { s, far, first };
}
{
  const plain = race(false), slow = race(true), share = k => slow.far[k] / plain.far[k];
  check('a dash costs what it did', Math.abs(slow.s.mech.energy - plain.s.mech.energy + ENERGY.dash) < 1 && count(slow.first, 'DASH') === 1);
  check('the mech keeps its speed, no less and no more', Math.abs(share('mech') - 1) < 0.06);
  for (const k of ['fodder', 'elite', 'theirs']) check(`${k}: slowed down to the pace of the data`, Math.abs(share(k) - DASH.pace) < 0.06);
  check('what the mech has fired flies on', Math.abs(share('own') - 1) < 0.02);
  check('the clock of the mech runs on', Math.abs(share('clock') - 1) < 1e-9);
}
{ // ramps, no cuts
  const s = sandbox(), seen = [1]; s.input.dashPressed = true;
  const events = run(s, LENGTH + 10, () => seen.push(s.pace)), steps = seen.slice(1).map((v, i) => v - seen[i]);
  check('it eases in and out', Math.max(...steps.map(Math.abs)) < (1 - DASH.pace) * 0.5 && seen.filter(v => v > DASH.pace + 0.02 && v < 0.98).length >= 12);
  check('the way back is slower than the way in', Math.max(...steps) < -Math.min(...steps));
  check('it reaches the full depth, and ends', Math.abs(Math.min(...seen) - DASH.pace) < 1e-9 && s.pace === 1 && s.slow === null);
  check('its end is announced once', count(events, 'SLOW_END') === 1);
}
{ // another dash in the middle
  const s = sandbox(); s.input.dashPressed = true; run(s, LENGTH - 8);
  s.mech.body.drive.dashCd = 0; const was = s.pace; s.input.dashPressed = true; run(s, 1);
  check('a second dash takes over from where the first one is', was < 0.99 && s.pace <= was && was - s.pace < 0.45);
}
{ // it still breaks nothing and answers a telegraph
  const s = sandbox([block(18, 1, 8)]); placeMech(s, 400); s.input.right = true; run(s, 30); s.input.dashPressed = true;
  check('without the speed it does not break walls', count(run(s, 40), 'RAM') === 0);
  const q = sandbox(); run(q, 40); spawnElite(q, q.mech.x + 100); Object.assign(q.enemies[0], { state: 'telegraph', stateT: 0 }); q.input.dashPressed = true;
  check('it is still the answer to a telegraph', count(run(q, 1), 'CLASH') === 1);
}
{ // the former dash is one word away
  const s = sandbox(); s.dashStyle = 'boost'; s.input.right = true; run(s, 40); const x = s.mech.x; s.input.dashPressed = true; run(s, 12);
  check('the style "boost" is the burst of speed', s.mech.x - x > 100 && s.pace === 1);
}
{ // the picture: after-images behind a mech that moves, and the world of the effects slows down too
  const s = sandbox([], 'duelist', { core: 'duelist' }), fx = createEffects(s, () => 2); s.input.right = true;
  for (let i = 0; i < 60; i++) updateEffects(fx, s, run(s, 1), DT);
  const a = fx.worldTime; s.input.dashPressed = true;
  let most = 0; for (let i = 0; i < 24; i++) { updateEffects(fx, s, run(s, 1), DT); most = Math.max(most, fx.echoes.length); }
  check('the clock of the scene slows down', fx.worldTime - a < 24 * DT * 0.6);
  check('it leaves a row of after-images', most >= 3);
  const gaps = fx.echoes.slice(1).map((e, i) => e.x - fx.echoes[i].x);
  check('evenly spaced behind it', gaps.every(v => v > 0 && v < 40));
  for (let i = 0; i < 90; i++) updateEffects(fx, s, run(s, 1), DT);
  check('and they fade away', fx.echoes.length === 0);
}
