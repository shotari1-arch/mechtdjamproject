// tests/balance.test.mjs - no weapon is the only good one: what each arm does to an elite that stands still, at the distance
// the weapon is made for. Close weapons may do more, that is what the danger pays for.
import { CORES } from '../src/data/cores.js';
import { spawnElite } from '../src/sim/elites.js';
import { check, run, sandbox, seedRandom, total } from './helpers.mjs';

const CLOSE = { saber: 95, pike: 120, 'jet-gauntlets': 80, flamer: 110, 'scatter-blast': 90 }, FAR = 240, SECONDS = 20;
function rate(core, key, id) {
  const back = seedRandom(3), s = sandbox([], core, { core }), d = CLOSE[id] || FAR; spawnElite(s, s.mech.x + d); const e = s.enemies[0];
  e.parts.forEach(p => Object.assign(p, { shield: 1e6, maxShield: 1e6 }));
  const pin = () => { Object.assign(e, { cooldown: 99, state: 'recover', stateT: 0, x: s.mech.x + d, y: s.grid.groundY, vx: 0, vy: 0, shove: 0 }); e.gear.cooldown = 99; s.input.mouseWorldX = e.x; s.input.mouseWorldY = e.y - e.h * 0.55; };
  pin(); run(s, 50, pin); const before = total(e);
  for (let i = 0; i < SECONDS * 60; i++) { s.input[key] = id !== 'drone-pod' || i % 40 < 20; s.input[key + 'Pressed'] = i % 30 === 0; run(s, 1); pin(); }
  back(); return (before - total(e)) / SECONDS;
}
const sums = {};
for (const core in CORES) {
  const { weapon, second } = CORES[core], [a, b] = [rate(core, 'fireL', weapon), rate(core, 'fireR', second)]; sums[core] = a + b;
  if (process.env.SHOW) console.log(core.padEnd(12), weapon, a.toFixed(0), '|', second, b.toFixed(0), '| both', (a + b).toFixed(0));
  check(`${core}: both arms are worth using`, Math.min(a, b) > 40);
}
const close = Object.keys(CORES).filter(c => CLOSE[CORES[c].weapon]), far = Object.keys(CORES).filter(c => !close.includes(c)), of = list => list.map(c => sums[c]);
check('the Cores that fight from afar are within a third of each other', Math.max(...of(far)) < 1.4 * Math.min(...of(far)));
check('so are those that have to come close', Math.max(...of(close)) < 1.35 * Math.min(...of(close)));
check('coming close pays, but not twice over', Math.min(...of(close)) > Math.max(...of(far)) && Math.max(...of(close)) < 2 * Math.min(...of(far)));
