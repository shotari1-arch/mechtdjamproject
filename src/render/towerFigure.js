// render/towerFigure.js - the floating towers, the beacons of free places and the carrier
// (data/towerFigures.js). They sway on their jets and point at their target. Only reads the state.
import { CARRIER } from '../data/economy.js';
import { PADS } from '../data/towers.js';
import { TOWER_FIGURES, TOWER_LOOKS } from '../data/towerFigures.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { clamp, makeCanvas } from './pixel/palette.js';
import { pxX, pxY } from './space.js';

const sway = (pad, t) => Math.sin(t * 1.3 + pad * 1.9) * TOWER_LOOKS.sway;
// Where the middle of a place is now [game px].
export const padAt = (pad, groundY, t) => ({ x: pxX(PADS[pad].x), y: pxY(groundY - PADS[pad].y) + sway(pad, t) });
// Where its shots leave a tower, and where a line holds on to it.
export function tipOf(tower, groundY, t) {
  const at = padAt(tower.pad, groundY, t), { tip, breech } = TOWER_FIGURES[tower.type];
  if (!breech || !tower.target) return { x: at.x, y: at.y + tip };
  const a = aimOf(tower, at);
  return { x: at.x + breech[0] + Math.cos(a) * tip, y: at.y + breech[1] + Math.sin(a) * tip };
}
const aimOf = ({ type, target: t }, { x, y }, [u, v] = TOWER_FIGURES[type].breech) => Math.atan2(pxY(t.y - t.h * 0.55) - y - v, pxX(t.x) - x - u);

// The pictures of a tower in drawing order: [{ id, x, y, angle, side }]. aim: where its barrel points [rad], y down.
export function placeTower(type, { x, y }, level, aim, lean = 0) {
  const { body, barrel, breech } = TOWER_FIGURES[type], back = Math.cos(aim) < 0, top = { id: body[level], x, y, angle: -lean, side: 1 };
  return barrel ? [{ id: barrel[level], x: x + breech[0], y: y + breech[1], angle: back ? aim - Math.PI : -aim, side: back ? -1 : 1 }, top] : [top];
}
// look: { ramps, colors: of its flames, t: [s], power: of its lights, lean }
function draw(buffer, type, at, level, aim, { ramps, colors, t, power, lean = 0 }, lights) {
  const c = Math.cos(lean), s = Math.sin(lean);
  for (const [u, v, length, width] of TOWER_FIGURES[type].jets) buffer.flame(at.x + u * c - v * s, at.y + u * s + v * c, -lean * 0.6, 1, length, width, colors, t + u);
  for (const p of placeTower(type, at, level, aim, lean)) buffer.part(p.id, p.x, p.y, p.angle, { ramps, side: p.side, crisp: true, power }, lights);
}
export function drawTower(buffer, tower, groundY, look, lights) {
  const at = padAt(tower.pad, groundY, look.t), aim = tower.target && tower.type === 'gun' ? aimOf(tower, at) : 0.5;
  draw(buffer, tower.type, at, tower.level, aim, { ...look, power: tower.target ? 1 : 0.55 }, lights);
}
export function drawBeacon(buffer, pad, groundY, look, lights) {
  const at = padAt(pad, groundY, look.t);
  draw(buffer, 'free', at, 0, 0, { ...look, power: 0.5 + 0.5 * Math.sin(look.t * 3 + pad) }, lights);
}

// A still of a tower for the hangar: a canvas.
let frame = null;
export function towerPicture(type, level, ramps, colors) {
  const picture = makeCanvas(132, 112);
  frame = frame || new FigureBuffer(132, 112);
  frame.clear(); frame.ox = frame.oy = 0;
  draw(frame, type, { x: 66, y: 52 }, level, 0.5, { ramps, colors, t: 1, power: 1 }, []);
  picture.getContext('2d').drawImage(frame.commit(), 0, 0);
  return picture;
}

// The carrier comes in from the side of the hangar and leaves the same way. gone: [s] since it was driven away.
export function carrierAt({ x, y, t, gone = 0 }) {
  const u = gone ? clamp(gone / 1.2, 0, 1) ** 2 : (1 - clamp(t / CARRIER.arrive, 0, 1)) ** 2;
  return { x: pxX(x) - u * 760, y: pxY(y) - u * 240 + Math.sin(t * 2.4) * 2, lean: gone ? -0.35 * clamp(gone * 3, 0, 1) : 0.3 * u };
}
export function drawCarrier(buffer, carrier, look, lights) {
  const { x, y, lean } = carrierAt(carrier);
  draw(buffer, 'carrier', { x, y }, 0, 0, { ...look, lean, power: 1 }, lights);
}
