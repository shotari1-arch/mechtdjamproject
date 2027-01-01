// tests/director.test.mjs - the sandbox director brings elites to the player.
import { SANDBOX } from '../src/data/waves.js';
import { CELL, buildStreet } from '../src/sim/buildings.js';
import { eliteDropX, spawnInitial } from '../src/sim/enemies.js';
import { block, check, run, sandbox } from './helpers.mjs';

// The full street with the real director, and a player who only stands there.
function idleRun(seconds) {
  const s = sandbox();
  buildStreet(s);
  spawnInitial(s);
  return run(s, seconds * 60);
}
{
  const first = [];
  for (let i = 0; i < 12; i++) first.push(idleRun(14).find(ev => ev.type === 'TELEGRAPH'));
  check('the first elite always reaches the player within 14 s', first.every(Boolean));
}
{
  const s = sandbox();
  s.director.eliteTimer = 0;
  run(s, 1);
  const e = s.enemies.find(x => x.kind === 'elite');
  check('an elite drops in from above the frame', e && e.y < SANDBOX.groundY - 700);
}

// --- Drop point ---
{
  const s = sandbox();
  s.mech.x = 1000;
  check('on an open street the elite drops in front of the enemy side', eliteDropX(s) > s.mech.x + 150);
}
{ // Landing behind the tower would wall the elite off; its roof or the near side is fine.
  const s = sandbox([block(40, 3, 12)]);
  s.mech.x = 1000;
  check('the drop avoids landing behind a tower', eliteDropX(s) < 43 * CELL);
}
{
  for (const x of [20, SANDBOX.worldWidth - 20]) {
    const s = sandbox();
    s.mech.x = x;
    const d = eliteDropX(s);
    check(`the drop stays inside the world with the mech at ${x}`, d > 30 && d < SANDBOX.worldWidth - 30);
  }
}
