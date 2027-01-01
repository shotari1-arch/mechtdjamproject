// render/enemyFigures.js - fodder and elites in the pixel buffer, lit like the mech. Only reads state.
// Fodder: dark hunched silhouettes with glowing implants (DESIGN.md section 8).
// Elites: machine parts are drawn from the elite's part list - a lost part is visibly missing.
import { SHIELD } from '../data/damage.js';
import { ENEMIES } from '../data/enemies.js';
import { PROJECTILES } from '../data/projectiles.js';
import { SANDBOX } from '../data/waves.js';
import { canShoot, muzzle } from '../sim/gunner.js';
import { POSES, poseFodder } from './enemyPoses.js';
import { ICE } from './fx/impacts.js';
import { buildRamps } from './pixel/materials.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { clamp, css } from './pixel/palette.js';
import { drawShield } from './pixel/shields.js';
import { ShapeCell } from './pixel/shapeCell.js';
import { drawShadow } from './pixel/sprites.js';
import { line } from './pixel/draw.js';
import { PER_STREET, pxX, pxY } from './space.js';

const ramps = {}, rampsOf = id => ramps[id] || (ramps[id] = buildRamps(ENEMIES[id].visual));
const SIZES = { fodder: 80, elite: 176 }, tools = {};
function toolsFor(kind) {
  return tools[kind] || (tools[kind] = { cell: new ShapeCell(SIZES[kind]), buffer: new FigureBuffer(SIZES[kind], SIZES[kind]) });
}

// Draws an enemy into the shared buffer of its kind. o: { flash, lights, lost, shield }
function paint(e, t, { flash, lights, lost, shield }) {
  const fodder = e.kind === 'fodder', { cell, buffer } = toolsFor(e.kind), size = cell.size, x = pxX(e.x), y = pxY(e.y), id = fodder ? 'fodder' : e.id;
  const base = size / 2 - 10, turn = e.state === 'launched' ? Math.sign(e.vx || 1) * 0.5 : 0, c = Math.cos(turn), s = Math.sin(turn), mid = -e.h * PER_STREET / 2, side = e.facing < 0 ? -1 : 1;
  const place = p => { const px = p.x * side, py = p.y - mid; return { x: px * c - py * s, y: px * s + py * c + mid + base }; };
  cell.begin();
  (fodder ? poseFodder : POSES[id])((a, b, ra, rb, m) => cell.capsule(place(a), place(b), ra, rb, m), e, x * side / (fodder ? 34 : 76) + e.seed, part => { cell.tag = part ? e.parts.findIndex(p => p.id === part) + 1 : 0; }, lost);
  cell.finish();
  buffer.clear(); buffer.ox = Math.round(x) - size / 2; buffer.oy = Math.round(y) - size / 2 - base;
  buffer.shade(cell, size, 0, 0, { ramps: rampsOf(id), flash, power: fodder ? 0.8 : 0.75 + 0.25 * Math.sin(t * 5 + e.seed) }, lights);
  if (shield) drawShield(buffer, [{ cell, size, X: 0, Y: 0 }], shield);
  return { cell, buffer, size };
}

// The last picture of an enemy, for shatter() in fx/gibs.js. part: id of a machine part it has just lost.
export function enemyPicture(e, t, part = null) {
  const { cell, buffer, size } = paint(e, t, { lights: [], lost: part }); // by moonlight: the light of the blast would stay on the pieces
  return { px: buffer.px.slice(), own: cell.own.slice(), size, ox: buffer.ox, oy: buffer.oy, part: part ? e.parts.findIndex(p => p.id === part) + 1 : 0 };
}

// Draws one enemy; o as for paint(). Nothing outside the view [x0, x1].
export function drawEnemy(g, glow, e, t, o, x0, x1) {
  const x = pxX(e.x), y = pxY(e.y), half = SIZES[e.kind] / 2;
  if (x < x0 - half || x > x1 + half) return;
  const { buffer } = paint(e, t, o);
  drawShadow(g, x, pxY(SANDBOX.groundY), e.w * PER_STREET * 0.5 * clamp(1 + y / 200, 0, 1));
  const image = buffer.commit();
  g.drawImage(image, buffer.ox, buffer.oy);
  glow.globalCompositeOperation = 'destination-out'; glow.drawImage(image, buffer.ox, buffer.oy); glow.globalCompositeOperation = 'source-over';
  glow.globalAlpha = 0.7; glow.drawImage(buffer.commitGlow(), buffer.ox, buffer.oy); glow.globalAlpha = 1;
}

// Shield above the head, one pip per machine part, and the telegraph: a cross flash on the weapon (section 9).
export function drawEnemyMarks(g, glow, e, t, x0, x1) {
  const x = Math.round(pxX(e.x)), top = Math.round(pxY(e.y - e.h)), w = Math.round(e.w * PER_STREET), frac = clamp(e.hp / e.maxHp, 0, 1);
  if (x < x0 || x > x1) return;
  const h = e.kind === 'elite' ? 4 : 2, y = top - (e.kind === 'elite' ? 20 : 8);
  if (e.kind === 'elite' || frac < 1) {
    g.fillStyle = '#07080f'; g.fillRect(x - (w >> 1) - 1, y - 1, w + 2, h + 2);
    g.fillStyle = css(e.kind === 'elite' ? (frac > SHIELD.weakBelow ? '#3fcbe4' : '#ff8b2e') : frac > 0.5 ? '#efdc9f' : frac > 0.25 ? '#e68f35' : '#e93c25'); g.fillRect(x - (w >> 1), y, Math.round(w * frac), h);
  }
  if (e.kind !== 'elite') return;
  e.parts.forEach((p, i) => { g.fillStyle = '#07080f'; g.fillRect(x - 14 + i * 10, y - 8, 8, 6); g.fillStyle = css(p.broken ? '#4d4b57' : '#e96873'); g.fillRect(x - 13 + i * 10, y - 7, 6, 4); });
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
