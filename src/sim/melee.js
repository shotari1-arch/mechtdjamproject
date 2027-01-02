// sim/melee.js - the blade, the pike and the fists of the left arm. Three blows make a combo (data/combos.js), and the whole
// machine strikes: a blow moves the arm and the trunk (drive.swing) and carries the body along (drive.commit). The hits
// follow the blade: what you see is what cuts. The plain blow of every Core (stepStrike) works the same way.
import { CHAIN, COMBOS, STRIKE } from '../data/combos.js';
import { CORES } from '../data/cores.js';
import { ENEMIES } from '../data/enemies.js';
import { UNIT } from '../data/kits.js';
import { canWalk, has, hitFoe, shove } from './actors.js';
import { noBlow } from './body/drive.js';
import { clamp, lerp } from './body/math.js';
import { muzzle, operational } from './body/status.js';
import { hitHulk, hulkAt } from './hulks.js';
import { armReady } from './body/weapons.js';
import { CELL, colAtX, damageCell, isSolid, rowAtY } from './buildings.js';
import { toStreetX, toStreetY } from './mechWorld.js';

const posed = ['angle', 'reach', 'lean', 'twist', 'sink', 'wide'], fine = 0.1; // fine: [rad] a fast blade is followed in steps of this
const share = (t, a, b) => clamp((t - a) / (b - a), 0, 1), smooth = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) ** 2.4;
const pairOf = (blow, k) => (k === 'angle' ? blow.sweep : blow[k]);

// One step of the plain blow: the hand that holds no blade strikes, else the other arm, else the shoulder.
export function stepStrike(state, mech, pressed, dt) {
  const { slots, swing } = mech, blade = slots.leftArm.weapon.archetype === 'melee', d = mech.body.drive;
  mech.strikeBuffer = pressed ? STRIKE.buffer : Math.max(0, (mech.strikeBuffer || 0) - dt);
  if (!mech.strikeBuffer || (swing && swing.live) || !operational(mech.body)) return;
  const arm = has(mech, 'leftArm') && !(blade && has(mech, 'rightArm')) ? 'leftArm' : has(mech, 'rightArm') ? 'rightArm' : null;
  mech.strikeBuffer = 0;
  swingWith(state, mech, STRIKE, arm);
  const { next } = mech.swing.blow; // an arm that strikes does not shoot
  if (arm === 'leftArm') d.cannonCd = d.cannonReload = Math.max(d.cannonCd, next); else if (arm) slots.rightArm.cd = Math.max(slots.rightArm.cd, next);
}

export function startSwing(state, mech, weapon) {
  if (!armReady(mech.body)) return false;
  swingWith(state, mech, weapon, 'leftArm');
  mech.body.drive.cannonCd = mech.body.drive.cannonReload = mech.swing.blow.next;
  return true;
}

// arm: the slot that strikes, null for the shoulder.
function swingWith(state, mech, weapon, arm) {
  const d = mech.body.drive, last = mech.swing, strike = weapon === STRIKE, combo = weapon.blows || COMBOS[weapon.combo], n = last && last.weapon === weapon && state.time < last.until ? (last.n + 1) % combo.length : 0, blow = combo[n];
  mech.swing = { t: 0, n, weapon, blow, strike, needs: arm, start: { ...d.swing }, was: null, until: state.time + blow.time + CHAIN, hits: new Set(), cells: new Set(), live: true, landed: false, edge: 1 };
  d.swing.arm = arm === 'rightArm' ? 1 : has(mech, 'rightArm') ? blow.arm || 0 : 0;
  state.events.push({ type: 'SWING', x: mech.x, y: mech.y - mech.h / 2, by: weapon.by, n, heavy: !!blow.stun, strike });
}

export const spanOf = ({ weapon, blow }) => weapon.reach * (blow.span || 1);

// The blade in street pixels: from the hand to its point. turn: [rad] off where the arm is now.
export function bladeOf(state, mech, reach, turn = 0) {
  const hand = mech.body.pose.hand0, { dx, dy } = muzzle(mech.body), x = toStreetX(hand.x), y = toStreetY(state, hand.y), a = turn * mech.facing, c = Math.cos(a), s = Math.sin(a), ex = dx * c - dy * s, ey = dx * s + dy * c;
  return { x0: x, y0: y, x1: x + ex * reach, y1: y + ey * reach, dx: ex, dy: ey };
}

// Wind-up, strike, and back: it snaps out of the wind-up, and holds the end for a moment before it lets go.
function pose(s, aim) {
  const { blow, start } = s, t = s.t / blow.time, wind = out(share(t, 0, blow.from)), cut = 1 - (1 - share(t, blow.from, blow.to)) ** 1.7, rest = smooth(share(t, lerp(blow.to, 1, 0.3), 1)), at = {};
  for (const k of posed) { const [back, end] = pairOf(blow, k); at[k] = lerp(lerp(lerp(start[k], back, wind), end, cut), 0, rest); }
  at.angle = clamp(at.angle, -2.45 - aim, 2 - aim); // the shoulder ends there
  at.power = Math.max(start.power * (1 - wind), wind) * (1 - rest);
  return at;
}

// What one blow does to what it meets first and after.
function land(state, mech, s, e, x, y, b) {
  const { weapon, blow } = s, dir = Math.sign(e.x - mech.x) || mech.facing, elite = e.kind === 'elite';
  if (mech.gear.ready && !s.strike) s.edge = CORES[mech.gear.core].passive.damage || 1; // a riposte: the whole blow that first meets an enemy, and a clash it starts
  hitFoe(state, mech, e, { damage: weapon.damage * blow.damage * s.edge, by: weapon.by, dx: dir, dy: b.dy, x, y, blade: !s.strike, strike: s.strike, heavy: !!blow.stun, clash: weapon });
  if (!s.strike) mech.gear.ready = false;
  if (!s.landed) state.hitStop = Math.max(state.hitStop, blow.stop * (elite ? 1 : 0.5));
  s.landed = true;
  if (e.state === 'launched') return; // it is on its way already
  shove(state, e, dir * blow.shove, -blow.rise);
  if (blow.stun && elite) Object.assign(e, { state: 'recover', stateT: 0 });
}

function cut(state, mech, s, turn) {
  const { weapon, blow } = s, reach = spanOf(s), b = bladeOf(state, mech, reach, turn), n = Math.ceil(reach / 6), { grid } = state;
  for (let i = 0; i <= n; i++) {
    const x = b.x0 + (b.x1 - b.x0) * i / n, y = b.y0 + (b.y1 - b.y0) * i / n;
    for (const e of state.enemies) {
      if (e.hp <= 0 || s.hits.has(e) || Math.abs(x - e.x) > e.w / 2 + 4 || y > e.y + weapon.girth || y < e.y - e.h - weapon.girth) continue;
      s.hits.add(e);
      if (s.strike) land(state, mech, s, e, e.x - Math.sign(e.x - mech.x) * e.w * 0.1, clamp(y, e.y - e.h * 0.92, e.y - e.h * 0.1), b); // a fist is thick: it lands on the near side
      else land(state, mech, s, e, x, y, b);
    }
    const hulk = hulkAt(state, x, y, weapon.girth, s.hits);
    if (hulk) { s.hits.add(hulk); hitHulk(state, hulk, weapon.damage * blow.damage, { by: weapon.by, dx: mech.facing, dy: b.dy, x, y }); }
    const c = colAtX(x), r = rowAtY(grid, y), key = c * 1000 + r;
    if (!isSolid(grid, c, r) || s.cells.has(key)) continue;
    s.cells.add(key);
    damageCell(state, c, r, weapon.cells * blow.cells, b.dx * CELL / UNIT * 3, b.dy * CELL / UNIT * 3);
  }
}

// Is someone in front of it, close enough to strike?
const blocked = (state, mech, reach) => state.enemies.some(e => e.hp > 0 && (e.x - mech.x) * mech.facing > 0 && Math.abs(e.x - mech.x) < mech.w / 2 + e.w / 2 + reach && Math.abs(e.y - mech.y) < mech.h);

function stop(mech) { mech.swing.live = false; Object.assign(mech.body.drive.swing, noBlow); mech.body.drive.commit = null; }

export function updateSwing(state, mech, dt) {
  const s = mech.swing, { body } = mech, d = body.drive;
  if (!s || !s.live) return;
  const { blow } = s, before = s.t / blow.time;
  s.t += dt * body.gain.fireRate;
  const p = s.t / blow.time, strikes = p >= blow.from && before <= blow.to;
  if (p >= 1 || (s.needs && !has(mech, s.needs)) || state.defeat || (d.dash && p > blow.from && !mech.gear.rush)) { stop(mech); return; }
  const from = d.swing.angle; Object.assign(d.swing, pose(s, d.aimAngle));
  // The step: it begins with the wind-up and ends with the strike. Until then the machine cannot turn away.
  const first = blow.from * 0.5, steps = p >= first && p <= blow.to && canWalk(mech) && !blocked(state, mech, s.weapon.reach * 0.2);
  d.commit = p < blow.to + 0.08 ? { v: steps ? mech.facing * blow.step / UNIT / ((blow.to - first) * blow.time) * body.gain.fireRate : body.moveTarget * 0.25 } : null;
  if (!strikes) return;
  const turn = d.swing.angle - from, n = Math.max(1, Math.ceil(Math.abs(turn) / fine));
  for (let i = 1; i <= n; i++) if (from + turn * i / n >= (blow.lands ?? -9)) cut(state, mech, s, turn * i / n);
  if (p > blow.to && blow.quake) { const b = bladeOf(state, mech, spanOf(s)); state.events.push({ type: 'QUAKE', x: b.x1, y: Math.min(mech.y, b.y1) }); }
}
