// render/scene/towers.js - draws the towers with their shots, the energy line, the carrier with its beam and the scrap that
// kills pay. Game pixels, world coordinates; what shines goes into `glow` as well.
import { CARRIER } from '../../data/economy.js';
import { TOWER_FIGURES, TOWER_LOOKS } from '../../data/towerFigures.js';
import { PAINTS } from '../../data/paints.js';
import { paintRamps } from '../pixel/materials.js';
import { line, text } from '../pixel/draw.js';
import { RAMPS, SCALE, clamp, css, noise } from '../pixel/palette.js';
import { pxX, pxY } from '../space.js';
import { carrierAt, drawBeacon, drawCarrier, drawTower, padAt, tipOf } from '../towerFigure.js';

// Their own buffer pass: `buffer` covers the picture and is committed by the caller.
export function paintTowers(buffer, state, fx, paint, lightsAt, x0, x1) {
  if (state.training) return false;
  const look = { ramps: paintRamps(paint), colors: RAMPS[PAINTS[paint].flame], t: fx.worldTime }, { groundY } = state.grid;
  let any = false;
  state.towers.forEach((tower, pad) => {
    const { x, y } = padAt(pad, groundY, look.t);
    if (x < x0 - 60 || x > x1 + 60) return;
    any = true;
    if (tower) drawTower(buffer, tower, groundY, look, lightsAt(x, y)); else drawBeacon(buffer, pad, groundY, look, lightsAt(x, y));
  });
  const carrier = state.carrier || fx.leaving;
  if (carrier) { const at = carrierAt(carrier); drawCarrier(buffer, carrier, look, lightsAt(at.x, at.y)); any = true; }
  return any;
}

// A jagged line that changes its way many times a second.
function bolt(g, [x0, y0], [x1, y1], seed, rough, width, style) {
  const n = Math.max(2, Math.hypot(x1 - x0, y1 - y0) / 11 | 0), nx = -(y1 - y0), ny = x1 - x0, d = Math.hypot(nx, ny) || 1;
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const u = i / n, off = i === n ? 0 : (noise(i, seed) - 0.5) * rough, x = x0 + (x1 - x0) * u + nx / d * off, y = y0 + (y1 - y0) * u + ny / d * off;
    line(g, px, py, x, y, width, style); px = x; py = y;
  }
}

export function drawTowerShots(g, state, fx, time) {
  const { groundY } = state.grid, { bolts, tracers } = TOWER_LOOKS;
  for (const b of fx.bolts) {
    const tower = state.towers[b.pad];
    if (!tower) continue;
    const from = tipOf(tower, groundY, fx.worldTime), pts = [[from.x, from.y], ...b.points.map(([x, y]) => [x * SCALE, y * SCALE])];
    if (b.kind === 'tracer') {
      const [[x0, y0], [x1, y1]] = pts, u = clamp(b.t / TOWER_LOOKS.tracer, 0, 1), at = k => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k], a = at(u * 0.8), c = at(Math.min(1, u * 0.8 + 0.35));
      line(g, ...a, ...c, 2, css(tracers[0])); line(g, ...a, ...c, 1, css(tracers[1]));
    } else for (let i = 1; i < pts.length; i++) for (const [w, c] of [[3, bolts[0]], [2, bolts[1]], [1, bolts[2]]]) if (w < 3 || b.t < TOWER_LOOKS.bolt * 0.6) bolt(g, pts[i - 1], pts[i], b.seed + (time * 24 | 0) + i * 7, 13, w, css(c));
  }
}

// From the tower to the chest of the mech.
export function drawLine(g, state, fx, time) {
  const { mech } = state, tower = mech.line && state.towers[mech.line.pad];
  if (!tower) return;
  const from = padAt(tower.pad, state.grid.groundY, fx.worldTime), { chest } = mech.body.pose, torso = fx.figure.motion.at?.['torso:torso'], a = [from.x, from.y + TOWER_FIGURES[tower.type].line], b = torso ? [torso.x, torso.y - 14] : [chest.x * SCALE, chest.y * SCALE], { bolts } = TOWER_LOOKS;
  bolt(g, a, b, time * 30 | 0, 7, 3, css(bolts[0])); line(g, ...a, ...b, 2, css(bolts[1])); line(g, ...a, ...b, 1, css(bolts[2]));
}

// The beam that lifts the mech: brighter the closer it is to leaving.
export function drawLift(g, { carrier: c, mech }, time) {
  if (!c || !c.lift) return;
  const { x, y } = carrierAt(c), foot = pxY(mech.y), u = clamp((c.t - CARRIER.arrive) / CARRIER.lift, 0, 1), top = y + 18;
  g.save(); g.fillStyle = css('#3fcbe4');
  for (let j = Math.round(top); j < foot + 4; j += 2) {
    const k = (j - top) / (foot - top), w = Math.round(12 + 30 * k), pulse = (j * 0.09 + time * 9) % 2 < 1 ? 1 : 0.55;
    g.globalAlpha = (0.05 + 0.13 * u) * pulse; g.fillRect(Math.round(x) - w, j, w * 2, 2);
    g.globalAlpha = 0.3 + 0.4 * u; g.fillRect(Math.round(x) - w, j, 1, 2); g.fillRect(Math.round(x) + w, j, 1, 2);
  }
  g.restore();
}

export function drawNotes(g, fx) {
  for (const n of fx.notes) { const t = text('+' + n.amount, TOWER_LOOKS.scrap); g.globalAlpha = clamp((TOWER_LOOKS.note - n.t) * 3, 0, 1); g.drawImage(t, Math.round(n.x * SCALE - t.width / 2), Math.round(n.y * SCALE)); }
  g.globalAlpha = 1;
}
// Towers light the walls around them, a bolt everything.
export function towerLights(state, fx, seen) {
  const L = [];
  if (state.training) return L;
  for (const tower of state.towers) {
    if (!tower || !seen(pxX(tower.x), 120)) continue;
    const arc = fx.bolts.some(b => b.kind === 'arc' && b.pad === tower.pad), { x, y } = padAt(tower.pad, state.grid.groundY, fx.worldTime);
    L.push({ x, y: y + 34, z: 16, r: 90, power: arc ? 1.1 : 0.45, kind: 6, pool: 70 });
  }
  const c = state.carrier;
  if (c && c.lift) L.push({ x: pxX(state.mech.x), y: pxY(state.mech.y) - 50, z: 30, r: 140, power: 0.9, kind: 6, pool: 100 });
  return L;
}
