// sim/melee.js - the blade, the pike and the fists of the left arm. A swing moves the arm itself (drive.swing), and the hits
// follow the blade: what you see is what cuts.
import { CORES } from '../data/cores.js';
import { UNIT } from '../data/kits.js';
import { has, hitFoe } from './actors.js';
import { armReady } from './body/weapons.js';
import { muzzle } from './body/status.js';
import { CELL, colAtX, damageCell, isSolid, rowAtY } from './buildings.js';
import { toStreetX, toStreetY } from './mechWorld.js';

const smooth = t => t * t * (3 - 2 * t), share = (t, a, b) => smooth(Math.max(0, Math.min(1, (t - a) / (b - a))));

export function startSwing(state, mech, weapon) {
  const d = mech.body.drive;
  if (!armReady(mech.body)) return false;
  const back = mech.swing && mech.swing.side > 0 ? -1 : 1; // every other cut comes from below
  d.cannonCd = d.cannonReload = weapon.interval;
  mech.swing = { t: 0, weapon, side: back, hits: new Set(), cells: new Set(), live: true, edge: 1 };
  state.events.push({ type: 'SWING', x: mech.x, y: mech.y - mech.h / 2, by: weapon.by });
  return true;
}

// The blade in street pixels: from the hand to its point.
export function bladeOf(state, mech, reach) {
  const hand = mech.body.pose.hand0, { dx, dy } = muzzle(mech.body), x = toStreetX(hand.x), y = toStreetY(state, hand.y);
  return { x0: x, y0: y, x1: x + dx * reach, y1: y + dy * reach, dx, dy };
}

function pose(s) {
  const { from, to, arc } = s.weapon, t = s.t / s.weapon.time, back = share(t, 0, from), cut = share(t, from, to), rest = share(t, to, 1);
  if (arc) return { angle: s.side * arc * (-back + 1.8 * cut - 0.8 * rest), reach: 0.12 * cut * (1 - rest) };
  return { angle: 0, reach: (-0.4 * back * (1 - cut) + 0.15 * cut) * (1 - rest) };
}

function cut(state, mech, s) {
  const { weapon } = s, b = bladeOf(state, mech, weapon.reach), n = Math.ceil(weapon.reach / 6), { grid } = state;
  for (let i = 0; i <= n; i++) {
    const x = b.x0 + (b.x1 - b.x0) * i / n, y = b.y0 + (b.y1 - b.y0) * i / n;
    for (const e of state.enemies) {
      if (e.hp <= 0 || s.hits.has(e) || Math.abs(x - e.x) > e.w / 2 + 4 || y > e.y + 4 || y < e.y - e.h - 4) continue;
      s.hits.add(e);
      if (mech.gear.ready) s.edge = CORES[mech.gear.core].passive.damage || 1; // a riposte: the whole swing that first meets an enemy, and a clash it starts
      hitFoe(state, mech, e, { damage: weapon.damage * s.edge, by: weapon.by, dx: Math.sign(e.x - mech.x) || mech.facing, dy: b.dy, x, y, blade: true, clash: weapon });
      mech.gear.ready = false;
    }
    const c = colAtX(x), r = rowAtY(grid, y), key = c * 1000 + r;
    if (!isSolid(grid, c, r) || s.cells.has(key)) continue;
    s.cells.add(key);
    damageCell(state, c, r, weapon.cells, b.dx * CELL / UNIT * 3, b.dy * CELL / UNIT * 3);
  }
}

export function updateSwing(state, mech, dt) {
  const s = mech.swing, { swing } = mech.body.drive;
  if (!s || !s.live) return;
  s.t += dt * mech.body.gain.fireRate;
  const p = s.t / s.weapon.time;
  if (p >= 1 || !has(mech, 'leftArm') || state.defeat) { s.live = false; swing.angle = swing.reach = 0; return; }
  Object.assign(swing, pose(s));
  if (p >= s.weapon.from && p <= s.weapon.to) cut(state, mech, s);
}
