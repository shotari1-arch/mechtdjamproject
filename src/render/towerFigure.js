// render/towerFigure.js - the floating towers, the beacons of free places and the carrier, put together from painted pieces
// (data/towerFigures.js). They sway on their jets and point at their target. Only reads the state.
import { CARRIER } from '../data/economy.js';
import { PADS } from '../data/towers.js';
import { TOWER_FIGURES, TOWER_LOOKS } from '../data/towerFigures.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { clamp, makeCanvas } from './pixel/palette.js';
import { IMAGES, sizedPart } from './pixel/partImages.js';
import { pxX, pxY } from './space.js';

const sway = (pad, t) => Math.sin(t * 1.3 + pad * 1.9) * TOWER_LOOKS.sway;
// Where the middle of a place is now [game px].
export const padAt = (pad, groundY, t) => ({ x: pxX(PADS[pad].x), y: pxY(groundY - PADS[pad].y) + sway(pad, t) });
// Where its shots leave a tower, and where a line holds on to it.
export function tipOf(tower, groundY, t) {
  const at = padAt(tower.pad, groundY, t), { tip } = TOWER_FIGURES[tower.type];
  if (tower.type !== 'gun' || !tower.target) return { x: at.x, y: at.y + tip };
  const a = aimOf(tower, at);
  return { x: at.x + Math.cos(a) * tip, y: at.y + 20 + Math.sin(a) * tip };
}
const aimOf = ({ target: t }, { x, y }) => Math.atan2(pxY(t.y - t.h * 0.55) - y - 20, pxX(t.x) - x);

// o: { ramps, colors: of its flames, t: [s], power: of its lights, lean }
function drawPieces(buffer, { pieces, jets }, x, y, level, aim, { ramps, colors, t, power, lean = 0 }, lights) {
  const c = Math.cos(lean), s = Math.sin(lean), at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  for (const [u, v, length, width] of jets) buffer.flame(...at(u, v), -lean * 0.6, 1, length, width, colors, t + u);
  for (const p of pieces) {
    if ((p.level || 0) > level) continue;
    const back = p.aims ? Math.cos(aim) < 0 : p.flip, angle = p.aims ? (back ? Math.PI - aim : aim) : p.turn || 0;
    const id = sizedPart(p.id, p.size), side = back ? -1 : 1, turn = p.aims ? -angle : angle - lean * side, [X, Y] = at(...p.at), { u, v } = IMAGES[id], a = Math.cos(turn), b = Math.sin(turn);
    // `at` is the middle of the picture; a gun turns around its breech instead
    buffer.part(id, p.aims ? X : X - (u * a - v * b) * side, p.aims ? Y : Y + u * b + v * a, turn, { ramps, side, crisp: true, power }, lights);
  }
}
export function drawTower(buffer, tower, groundY, look, lights) {
  const at = padAt(tower.pad, groundY, look.t), aim = tower.target && tower.type === 'gun' ? aimOf(tower, at) : 0.5;
  drawPieces(buffer, TOWER_FIGURES[tower.type], at.x, at.y, tower.level, aim, { ...look, power: tower.target ? 1 : 0.55 }, lights);
}
export function drawBeacon(buffer, pad, groundY, look, lights) {
  const at = padAt(pad, groundY, look.t);
  drawPieces(buffer, TOWER_FIGURES.free, at.x, at.y, 0, 0, { ...look, power: 0.5 + 0.5 * Math.sin(look.t * 3 + pad) }, lights);
}

// A still of a tower for the hangar: a canvas.
const frame = new FigureBuffer(132, 112), LAMP = [];
export function towerPicture(type, level, ramps, colors) {
  const picture = makeCanvas(132, 112);
  frame.clear(); frame.ox = frame.oy = 0;
  drawPieces(frame, TOWER_FIGURES[type], 66, 52, level, 0.5, { ramps, colors, t: 1, power: 1 }, LAMP);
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
  drawPieces(buffer, TOWER_FIGURES.carrier, x, y, 0, 0, { ...look, lean, power: 1 }, lights);
}
