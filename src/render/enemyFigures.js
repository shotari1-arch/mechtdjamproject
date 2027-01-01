// render/enemyFigures.js - fodder and elites in the pixel buffer, lit like the mech. Only reads state.
// Fodder: dark hunched silhouettes with glowing implants (DESIGN.md section 8).
// Elites: machine parts are drawn from the elite's part list - a lost part is visibly missing.
import { SHIELD } from '../data/damage.js';
import { ENEMIES } from '../data/enemies.js';
import { SANDBOX } from '../data/waves.js';
import { solveTwoBone } from '../sim/body/ik.js';
import { ARMOR, BRASS, DARK, GLOW, JOINT, METAL, PLATE, buildRamps } from './pixel/materials.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { TAU, clamp, css, lerp } from './pixel/palette.js';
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

// A walking leg: the foot is on the ground for half of the stride and swings forward in the other half.
function leg(draw, hip, phase, stride, lift, l, r, bend, material, moving) {
  const p = phase - Math.floor(phase), ground = p < 0.5, u = ground ? p * 2 : (p - 0.5) * 2;
  const foot = moving ? { x: hip.x + stride * (ground ? 0.5 - u : u - 0.5), y: ground ? 0 : -Math.sin(u * Math.PI) * lift } : { x: hip.x + (phase % 1 > 0.5 ? 0.4 : -0.4) * stride * 0.5, y: 0 };
  const ankle = { x: foot.x - 2, y: foot.y - r }, knee = solveTwoBone(hip, ankle, l, l, bend).mid;
  draw(hip, knee, r * 1.25, r, material); draw(knee, ankle, r, r * 0.8, material); draw(ankle, { x: foot.x + r * 1.6, y: foot.y - r * 0.6 }, r * 0.8, r * 0.55, JOINT);
}

// Both poses are built facing right with the feet at y = 0; `draw` mirrors and turns them.
function poseFodder(draw, e, phase) {
  const bob = Math.sin(phase * TAU * 2) * 1.2, hip = { x: -4, y: -19 + bob * 0.5 }, chest = { x: 4, y: -32 + bob }, head = { x: 13, y: -36 + bob * 1.4 }, swing = Math.sin(phase * TAU) * 7;
  const arm = (s, m) => { const a = { x: chest.x + 2, y: chest.y + 2 }, hand = { x: chest.x + 8 + s, y: chest.y + 20 }, b = { x: (a.x + hand.x) / 2 - 3, y: (a.y + hand.y) / 2 + 1 }; draw(a, b, 3, 2.4, m); draw(b, hand, 2.4, 2, m); };
  arm(-swing, DARK);
  leg(draw, hip, phase + 0.5, 17, 5, 10.5, 3, -1, DARK, true);
  leg(draw, hip, phase, 17, 5, 10.5, 3.2, -1, ARMOR, true);
  draw(hip, chest, 7.5, 10, ARMOR); draw({ x: chest.x - 7, y: chest.y - 3 }, { x: chest.x - 1, y: chest.y - 7 }, 5, 4, PLATE);
  draw({ x: chest.x + 4, y: chest.y - 1 }, head, 4, 6, ARMOR);
  draw({ x: head.x + 3, y: head.y - 1 }, { x: head.x + 5, y: head.y - 1 }, 1.6, 1.6, GLOW); draw({ x: chest.x - 7, y: chest.y }, { x: chest.x - 5, y: chest.y + 5 }, 1.5, 1.5, GLOW);
  arm(swing, ARMOR);
}
// tag(id): what follows belongs to this machine part, null = to the body. lost: a part drawn although it is gone.
function poseElite(draw, e, phase, tag, lost) {
  const has = id => { const p = e.parts.find(q => q.id === id); return id === lost || p && !p.broken; }, moving = e.state === 'hunt' && Math.abs(e.vx) > 5;
  const T = ENEMIES.mauler, raise = e.state === 'telegraph' ? clamp(e.stateT / T.telegraphTime * 1.6, 0, 1) : 0, strike = e.state === 'attack' ? clamp(e.stateT / T.attackTime * 2, 0, 1) : 0, lean = strike * 9 - raise * 6;
  const bob = moving ? Math.sin(phase * TAU * 2) * 1.8 : Math.sin(e.seed + phase * 3) * 0.6;
  const hip = { x: -2, y: -42 + bob * 0.5 }, chest = { x: 3 + lean * 0.5, y: -66 + bob }, head = { x: 15 + lean, y: -82 + bob }, back = { x: -14 + lean * 0.5, y: -72 + bob };
  const far = { x: chest.x - 4, y: chest.y - 4 }, farHand = { x: chest.x + 16 + Math.sin(phase * TAU) * 6, y: chest.y + 34 };
  draw(far, { x: far.x + 4, y: far.y + 20 }, 6, 5, DARK); draw({ x: far.x + 4, y: far.y + 20 }, farHand, 5, 4, DARK);
  leg(draw, hip, phase + 0.5, 38, 9, 22, 6, 1, DARK, moving); leg(draw, hip, phase, 38, 9, 22, 6.6, 1, ARMOR, moving);
  draw(back, { x: back.x - 2, y: back.y + 18 }, 7, 6, JOINT); draw(hip, chest, 12, 17, ARMOR); draw({ x: chest.x - 10, y: chest.y - 12 }, { x: chest.x + 8, y: chest.y - 13 }, 6, 6, PLATE);
  draw({ x: head.x - 6, y: head.y + 6 }, head, 6, 8, ARMOR); draw({ x: head.x + 4, y: head.y - 2 }, { x: head.x + 6, y: head.y - 2 }, 1.7, 1.7, GLOW);
  tag('jaw'); if (has('jaw')) draw({ x: head.x - 1, y: head.y + 7 }, { x: head.x + 9, y: head.y + 8 }, 4, 3, METAL);
  tag('core'); if (has('core')) { draw({ x: chest.x + 5, y: chest.y + 4 }, { x: chest.x + 6, y: chest.y + 5 }, 7, 7, JOINT); draw({ x: chest.x + 6, y: chest.y + 4 }, { x: chest.x + 7, y: chest.y + 5 }, 4.4, 4.4, GLOW); }
  tag(has('maul-arm') ? 'maul-arm' : null); if (!has('maul-arm')) { draw({ x: chest.x - 2, y: chest.y - 6 }, { x: chest.x, y: chest.y }, 6, 4, JOINT); return; }
  // The maul hangs low, goes up behind the head on a telegraph and comes down in front on the attack.
  const idle = { a: 0.75, l: 36 }, angle = lerp(lerp(idle.a, -2.1, raise), 0.15, strike), shoulder = { x: chest.x - 2, y: chest.y - 6 };
  const from = e.state === 'attack' ? lerp(-2.1, 0.35, strike) : angle, fist = { x: shoulder.x + Math.cos(from) * idle.l, y: shoulder.y + Math.sin(from) * idle.l }, elbow = solveTwoBone(shoulder, fist, 20, 20, -1).mid;
  draw(shoulder, elbow, 8, 6.5, ARMOR); draw(elbow, fist, 6.5, 6, METAL);
  const nx = -Math.sin(from) * 11, ny = Math.cos(from) * 11; // the hammer head lies across the forearm
  draw({ x: fist.x + nx, y: fist.y + ny }, { x: fist.x - nx, y: fist.y - ny }, 8, 8, METAL); draw({ x: fist.x + nx * 0.5, y: fist.y + ny * 0.5 }, { x: fist.x - nx * 0.5, y: fist.y - ny * 0.5 }, 8.6, 8.6, BRASS);
}

// Draws an enemy into the shared buffer of its kind. o: { flash, lights, lost, shield }
function paint(e, t, { flash, lights, lost, shield }) {
  const fodder = e.kind === 'fodder', { cell, buffer } = toolsFor(e.kind), size = cell.size, x = pxX(e.x), y = pxY(e.y), id = fodder ? 'fodder' : 'mauler';
  const base = size / 2 - 10, turn = e.state === 'launched' ? Math.sign(e.vx || 1) * 0.5 : 0, c = Math.cos(turn), s = Math.sin(turn), mid = -e.h * PER_STREET / 2, side = e.facing < 0 ? -1 : 1;
  const place = p => { const px = p.x * side, py = p.y - mid; return { x: px * c - py * s, y: px * s + py * c + mid + base }; };
  cell.begin();
  (fodder ? poseFodder : poseElite)((a, b, ra, rb, m) => cell.capsule(place(a), place(b), ra, rb, m), e, x * side / (fodder ? 34 : 76) + e.seed, part => { cell.tag = part ? e.parts.findIndex(p => p.id === part) + 1 : 0; }, lost);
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
  const u = e.stateT / ENEMIES.mauler.telegraphTime, fx = x - e.facing * 16, fy = top - 6, r = 10 + u * 12, c = css(Math.sin(t * 40) > 0 ? '#fffaeb' : '#f2be4c');
  for (const q of [g, glow]) { line(q, fx - r, fy, fx + r, fy, 3, c); line(q, fx, fy - r, fx, fy + r, 3, c); }
}
