// tests/tower-figures.test.mjs - the towers, the beacon, the carrier and the drones: one picture for a body and one for a gun that
// turns, each with a name of its own, so that a picture can be replaced without touching anything else.
import { PLACEHOLDERS } from '../src/data/placeholders.js';
import { TOWER_FIGURES } from '../src/data/towerFigures.js';
import { TOWERS } from '../src/data/towers.js';
import { WEAPON_FIGURES } from '../src/data/weaponFigures.js';
import { placeDrone } from '../src/render/droneFigure.js';
import { placeTower } from '../src/render/towerFigure.js';
import { IMAGES, loadPartImages } from '../src/render/pixel/partImages.js';
import { check } from './helpers.mjs';

await loadPartImages();
const { gun, free, carrier } = TOWER_FIGURES, used = new Set();
for (const type in TOWERS) {
  const sets = TOWERS[type].levels.map((_, level) => placeTower(type, { x: 0, y: 0 }, level, 0.5).map(p => p.id));
  sets.flat().forEach(id => used.add(id));
  check(`${type}: a picture of its own for every level`, new Set(sets.map(s => s.join())).size === TOWERS[type].levels.length);
}
[free, carrier].forEach(f => f.body.forEach(id => used.add(id)));
const drone = { x: 0, y: 0, vx: 0, facing: 1, cd: 1, target: null, seed: 0 };
placeDrone(drone).forEach(p => used.add(p.id));
check('no piece of a mech is left in them', [...used].every(id => PLACEHOLDERS[id] && IMAGES[id] && !id.includes('/')));
check('and no picture is made for nothing', Object.keys(PLACEHOLDERS).every(id => used.has(id)));
const at = aim => placeTower('gun', { x: 0, y: 0 }, 0, aim).find(p => p.id === gun.barrel[0]);
check('the barrel turns to the target, on both sides', Math.abs(at(0.5).angle + 0.5) < 1e-9 && at(0.5).side === 1 && at(Math.PI - 0.5).side === -1 && Math.abs(at(Math.PI - 0.5).angle + 0.5) < 1e-9);
check('the gun of a drone turns as well', placeDrone({ ...drone, target: { x: 100, y: 100, h: 0 } }).find(p => p.id === WEAPON_FIGURES.drone.gun.id).angle < -0.5);
