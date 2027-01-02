// render/enemyFigures.js - elites in the pixel buffer, lit like the mech, and the marks over every enemy. Only reads
// state and the figures of the elites (eliteFigure.js). Fodder: fodderFigure.js. A lost part is visibly missing.
import { ENEMIES } from '../data/enemies.js';
import { PROJECTILES } from '../data/projectiles.js';
import { SANDBOX } from '../data/waves.js';
import { canShoot, muzzle } from '../sim/gunner.js';
import { vitalOf } from '../sim/parts.js';
import { placeElite } from './eliteFigure.js';
import { ICE } from './fx/impacts.js';
import { buildRamps } from './pixel/materials.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { RAMPS, SCALE, clamp, css, lerp } from './pixel/palette.js';
import { drawStabilizer, engineBefore, stabilizers } from './pixel/stabilizer.js';
import { drawShield } from './pixel/shields.js';
import { drawShadow } from './pixel/sprites.js';
import { line } from './pixel/draw.js';
import { PER_STREET, pxX, pxY } from './space.js';

const ramps = {};
export const rampsOf = id => ramps[id] || (ramps[id] = buildRamps(ENEMIES[id].visual));
const SIZE = 256, WORN = [0.2, 0.6]; // WORN: of a part whose armor is hit, from almost whole to almost gone
const tagOf = (e, id) => e.parts.findIndex(p => p.id === id) + 1; // what its pixels are marked with
const wearOf = p => (p.hp < p.maxHp && !p.broken ? lerp(WORN[1], WORN[0], p.hp / p.maxHp) : 0);
let buffer = null;

// Draws an elite into the shared buffer. figure: see eliteFigure.js. o: { flash, lights, lost }
function paint(figure, e, t, { flash, lights, lost }) {
  buffer = buffer || new FigureBuffer(SIZE, SIZE);
  buffer.clear(); buffer.ox = Math.round(pxX(e.x)) - SIZE / 2; buffer.oy = Math.round(pxY(e.y)) - Math.round(SIZE * 0.72);
  const placed = placeElite(figure, e, lost), wear = Object.fromEntries(e.parts.map(p => [p.id, wearOf(p)])), down = figure.body.base === 'wreck';
  const charge = e.state === 'telegraph' ? 0.5 + 0.5 * clamp(e.stateT / ENEMIES[e.id].telegraphTime, 0, 1) : 0.6 + 0.2 * Math.sin(t * 5 + e.seed), o = { ramps: rampsOf(e.id), crisp: true, flash, power: down ? 0.2 + 0.2 * Math.sin(t * 24) : charge };
  const hips = stabilizers(figure.body, figure.motion.at, figure.body.drive.feetY * SCALE), engine = i => { for (const j of hips) if (j.leg === i) drawStabilizer(buffer, j, RAMPS[ENEMIES[e.id].visual.flame] || RAMPS.fire, t, lights, figure.spec.scale); };
  const there = new Map(placed.map(p => [p.q, p]));
  for (const q of figure.list) {
    const p = there.get(q);
    engine(engineBefore(q.key));
    if (p) buffer.part(p.q.id, p.x, p.y, p.angle, { ...o, side: p.side, far: p.q.far, wear: wear[p.q.part], damage: figure.damage && figure.damage.maps.get(p.q.key), now: figure.damage && figure.damage.now }, lights);
  }
  return placed;
}
const cellOf = (figure, p, bare) => buffer.locate(p.q.id, p.x, p.y, p.angle, { side: p.side, damage: !bare && figure.damage && figure.damage.maps.get(p.q.key), now: figure.damage && figure.damage.now });

// The last picture of an elite, for shatter() in fx/gibs.js. part: id of a part it has just lost.
export function enemyPicture(figure, e, t, part = null) {
  const placed = paint(figure, e, t, { lights: [], lost: part }), own = new Uint8Array(SIZE * SIZE); // by moonlight: the light of the blast would stay on the pieces
  for (const p of placed) {
    const { cell, size, X, Y } = cellOf(figure, p), tag = tagOf(e, p.q.part);
    for (let j = cell.y0; j <= cell.y1; j++) for (let i = cell.x0; i <= cell.x1; i++) if (cell.px[(j * size + i) * 6 + 2] && X + i >= 0 && X + i < SIZE && Y + j >= 0 && Y + j < SIZE) own[(Y + j) * SIZE + X + i] = tag;
  }
  return { px: buffer.px.slice(), own, size: SIZE, ox: buffer.ox, oy: buffer.oy, part: part ? tagOf(e, part) : 0 };
}

// Draws one elite; o: { flash, lights, shields: { part: see drawShield }, veil: the buffer for the shields, which the
// renderer puts over the explosions }. Nothing outside the view [x0, x1].
export function drawEnemy(g, glow, figure, e, t, o, x0, x1) {
  const x = pxX(e.x), y = pxY(e.y), half = SIZE / 2;
  if (!figure || x < x0 - half || x > x1 + half) return;
  const placed = paint(figure, e, t, o);
  for (const id in o.shields) drawShield(o.veil, placed.filter(p => p.q.part === id).map(p => cellOf(figure, p, true)).map(c => ({ ...c, X: c.X + buffer.ox - o.veil.ox, Y: c.Y + buffer.oy - o.veil.oy })), o.shields[id]);
  const { scale } = figure.spec;
  figure.motion.feet.forEach((q, i) => { if (figure.body.legs[i]) drawShadow(g, q.x * scale, pxY(SANDBOX.groundY), 17 * clamp(1 + y / 200, 0, 1)); });
  const image = buffer.commit();
  g.drawImage(image, buffer.ox, buffer.oy);
  glow.globalCompositeOperation = 'destination-out'; glow.drawImage(image, buffer.ox, buffer.oy); glow.globalCompositeOperation = 'source-over';
  glow.globalAlpha = 0.7; glow.drawImage(buffer.commitGlow(), buffer.ox, buffer.oy); glow.globalAlpha = 1;
}

// What is left of the chest above the head, blue while its shield holds, one pip per part, and the telegraph: a cross flash on the weapon (section 9).
export function drawEnemyMarks(g, glow, e, t, x0, x1) {
  const x = Math.round(pxX(e.x)), top = Math.round(pxY(e.y - e.h - (ENEMIES[e.id]?.crown || 0))), w = Math.round(e.w * PER_STREET), chest = vitalOf(e), frac = clamp((chest.hp + chest.shield) / (chest.maxHp + chest.maxShield), 0, 1);
  if (x < x0 || x > x1) return;
  const h = e.kind === 'elite' ? 4 : 2, y = top - (e.kind === 'elite' ? 20 : 8);
  if (e.kind === 'elite' || frac < 1) {
    g.fillStyle = '#07080f'; g.fillRect(x - (w >> 1) - 1, y - 1, w + 2, h + 2);
    g.fillStyle = css(e.kind === 'elite' ? (chest.shield > 0 ? '#3fcbe4' : '#ff8b2e') : frac > 0.5 ? '#efdc9f' : frac > 0.25 ? '#e68f35' : '#e93c25'); g.fillRect(x - (w >> 1), y, Math.round(w * frac), h);
  }
  if (e.kind !== 'elite') return;
  const parts = e.parts.filter(p => p !== chest), left = x - parts.length * 5 + 1;
  parts.forEach((p, i) => { g.fillStyle = '#07080f'; g.fillRect(left + i * 10, y - 8, 8, 6); g.fillStyle = css(p.broken ? '#37436c' : p.shield > 0 ? '#3fcbe4' : '#ff8b2e'); g.fillRect(left + 1 + i * 10, y - 7, 6, p.broken ? 1 : 4); });
  if (e.state !== 'telegraph') return;
  const shoots = canShoot(e), T = ENEMIES[e.id], u = e.stateT / T.telegraphTime, m = shoots && muzzle(e), fx = shoots ? pxX(m.x) : x - e.facing * 16, fy = shoots ? pxY(m.y) : top - 6, r = 10 + u * 12;
  const c = css(Math.sin(t * 40) > 0 ? '#fffaeb' : '#f2be4c');
  if (shoots) aimLine(g, glow, e, fx, fy, e.stateT > T.telegraphTime - T.lockTime, t);
  for (const q of [g, glow]) { line(q, fx - r, fy, fx + r, fy, 3, c); line(q, fx, fy - r, fx, fy + r, 3, c); }
}

// Where the shot will go: dashes that run along it while the gun still follows the mech, a full line once it is locked.
function aimLine(g, glow, e, x, y, locked, t) {
  const c = Math.cos(e.aim), s = Math.sin(e.aim), far = (e.sight || 0) * PER_STREET, ink = css(PROJECTILES[e.gun.kind].visual.light === ICE ? '#3fcbe4' : '#e93c25');
  const part = (a, b) => { for (const q of [g, glow]) line(q, x + c * a, y + s * a, x + c * b, y + s * b, locked ? 2 : 1, ink); };
  if (locked) { part(0, far); return; }
  for (let a = t * 60 % 12; a < far; a += 12) part(a, Math.min(far, a + 5));
}
