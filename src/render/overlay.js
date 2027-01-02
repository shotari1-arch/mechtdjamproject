// render/overlay.js - the crosshair, which carries the gauges, and the arrow toward an elite out of view.
import { ENERGY } from '../data/kits.js';
import { readiness } from '../sim/arsenal.js';
import { operational } from '../sim/body/status.js';
import { line, ring, text } from './pixel/draw.js';
import { SCALE, clamp, css } from './pixel/palette.js';
import { UNIT } from '../data/kits.js';
import { pxX, pxY } from './space.js';
import { eliteOnScreen } from './camera.js';

const METER = 19; // body units
const R = Math.round;

export function drawArrow(g, cam, state) {
  const mech = state.mech;
  let elite = null;
  for (const e of state.enemies) if (e.kind === 'elite' && (!elite || Math.abs(e.x - mech.x) < Math.abs(elite.x - mech.x))) elite = e;
  if (!elite) return;
  const { x, y, visible } = eliteOnScreen(cam, elite);
  if (visible) return;
  const px = R(clamp(x, 14, cam.w - 14)), py = R(clamp(y, 60, cam.h - 96)), a = Math.atan2(y - py, x - px), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < 9; i++) { const h = (8 - i) * 0.8, cx = px + c * i, cy = py + s * i; line(g, cx - s * h, cy + c * h, cx + s * h, cy - c * h, 1, css('#e93c25')); }
  const t = text(R(Math.abs(elite.x - mech.x) / UNIT / METER) + ' m');
  g.drawImage(t, R(clamp(px - t.width / 2, 4, cam.w - t.width - 4)), py + 11);
}

// The part that the training fight wants the player to hit: four corners that close in on it.
export function drawMark(g, cam, { training: t }, time) {
  if (!t || !t.mark || t.card) return;
  const x = R(pxX(t.mark.x) - cam.kx), y = R(pxY(t.mark.y) - cam.ky), r = 15 + R(3 * Math.sin(time * 7));
  for (const [w, c] of [[3, '#07080f'], [1, css('#ffd76a')]]) for (const a of [-1, 1]) for (const b of [-1, 1]) { line(g, x + a * r, y + b * r, x + a * (r - 6), y + b * r, w, c); line(g, x + a * r, y + b * r, x + a * r, y + b * (r - 6), w, c); }
}

// The tower that the energy line would go to: its key above it.
export function drawGoal(g, cam, state) {
  const tower = state.mech.line || state.lineGoal === null || state.defeat ? null : state.towers[state.lineGoal];
  if (!tower) return;
  const x = R(pxX(tower.x) - cam.kx), y = R(pxY(tower.y) - cam.ky) - 46, t = text('Q', '#84e1ed');
  g.drawImage(t, x - (t.width >> 1), y - 8);
  for (const a of [-1, 1]) for (const [w, c] of [[3, '#07080f'], [1, css('#84e1ed')]]) line(g, x + a * 9, y - 5, x + a * 9, y + 5, w, c);
}

// Bottom arc: energy. Left and right arc: the two arms, blue with plasma loaded.
export function drawCrosshair(g, cam, state, time) {
  const body = state.mech.body, d = body.drive, slots = state.mech.slots;
  if (!d.target || !operational(body)) return;
  const x = R(d.target.x * SCALE - cam.kx), y = R(d.target.y * SCALE - cam.ky), r = 18;
  const arc = (a, b, u, c) => { ring(g, x, y, r, r, 3, '#07080f', a, b); if (u > 0.01) ring(g, x + 1, y + 1, r, r, 1, css(c), a, a + (b - a) * u); };
  arc(Math.PI * 0.80, Math.PI * 0.20, d.energy / ENERGY.max, d.overheat > 0 ? (time * 8 % 2 < 1 ? '#e93c25' : '#802318') : d.energy < 30 ? '#e68f35' : '#efdc9f');
  arc(Math.PI * 0.88, Math.PI * 1.20, readiness(state.mech, 'leftArm'), slots.leftArm.round === 'plasma' ? '#3fcbe4' : '#e46b26');
  arc(Math.PI * 0.12, -Math.PI * 0.20, readiness(state.mech, 'rightArm'), '#e46b26');
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [w, c] of [[3, '#07080f'], [1, css('#efdc9f')]]) line(g, x + a * 5, y + b * 5, x + a * 9, y + b * 9, w, c);
  g.fillStyle = css('#fffaeb'); g.fillRect(x, y, 1, 1);
}
