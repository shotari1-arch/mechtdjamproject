// render/droneFigure.js - the drones of the Drone Carrier (WEAPON_FIGURES.drone in data/weaponFigures.js).
// They lean into their flight, point the gun at their target and jerk when they fire. Only reads the drone.
import { WEAPON_FIGURES } from '../data/weaponFigures.js';
import { partById } from '../data/parts.js';
import { clamp } from './pixel/palette.js';
import { pxX, pxY } from './space.js';

const { body, gun, jets } = WEAPON_FIGURES.drone, KICK = 0.12, { interval } = partById('drone-pod').weapon.drone; // [s] the gun jerks after a shot

// Where its pieces are: [{ id, x, y, angle }] in drawing order.
export function placeDrone(d) {
  const x = pxX(d.x), y = pxY(d.y), side = d.facing < 0 ? -1 : 1, lean = -clamp(d.vx * side / 420, -0.45, 0.45), c = Math.cos(lean), s = Math.sin(lean), t = d.target;
  const aim = t ? clamp(Math.atan2(t.y - t.h * 0.55 - d.y, Math.abs(t.x - d.x)), -1.3, 1.5) : 0.25, kick = clamp(1 - (interval - d.cd) / KICK, 0, 1);
  const u = gun.at[0] - Math.cos(aim) * kick * 4, v = gun.at[1] - Math.sin(aim) * kick * 4;
  return [{ id: gun.id, x: x + side * (u * c + v * s), y: y - u * s + v * c, angle: -aim, side }, { id: body, x, y, angle: lean + kick * 0.12, side }];
}
// o: { ramps, colors: of its flames, t: [s], power: of its lights }
export function drawDrone(buffer, d, { ramps, colors, t, power }, lights) {
  const side = d.facing < 0 ? -1 : 1;
  jets.forEach(([u, v], i) => buffer.flame(pxX(d.x) + side * u, pxY(d.y) + v, -d.vx / 700, 1, 12, 2.3, colors, t + d.seed + i));
  for (const p of placeDrone(d)) buffer.part(p.id, p.x, p.y, p.angle, { ramps, side: p.side, crisp: true, power }, lights);
}
