// sim/foresight.js - which elite or boss is about to be destroyed? The kill cam has to start before the last hit, so this looks at
// everything that is on its way to a bare chest: shots in flight and those a held trigger is about to fire, a blow that has begun,
// the beam, fire, towers, a fall against a wall. It follows them for a moment as the game itself would, on copies: nothing in the
// state changes. It is an estimate; a hit can still miss.
import { CORES } from '../data/cores.js';
import { ENEMIES } from '../data/enemies.js';
import { UNIT, WEAPON_EFFECT } from '../data/kits.js';
import { PROJECTILES } from '../data/projectiles.js';
import { TOWER_RULES } from '../data/towers.js';
import { COMBOS } from '../data/combos.js';
import { ARMS, aimFrom, origin } from './arsenal.js';
import { colAtX, isSolid, rowAtY } from './buildings.js';
import { eliteInClashWindow } from './clash.js';
import { clamp, lerp } from './body/math.js';
import { muzzle } from './body/status.js';
import { armUp } from './body/weapons.js';
import { bladeOf, spanOf } from './melee.js';
import { toStreetX, toStreetY } from './mechWorld.js';
import { enemyAt, guide } from './projectiles.js';
import { partAt, vitalOf } from './parts.js';
import { levelOf } from './towers.js';

const STEP = 1 / 60, SWAY = 6, TURN = 0.1; // SWAY: [px] how far off the height of a blow may be, TURN: [rad] a blade is followed in steps of this

// The elites and bosses whose chest has lost its shield: only they can go down with one hit. A clash hits twice.
const bare = e => vitalOf(e).shield <= 0;
// What is left of the chest after a clash and the blow that started it: the hit that breaks the shield stops there.
function clashed(state, e, damage, weapon) {
  const v = vitalOf(e), { gear } = state.mech, edge = gear.ready ? CORES[gear.core].passive.clash || 0 : 0, hits = [ENEMIES[e.id].clashPartDamage + edge, damage]; let { shield, hp } = v;
  if (!weapon.canClash || !eliteInClashWindow(e) || !e.parts.some(p => !p.broken && !p.vital)) return Infinity;
  for (const n of hits) if (shield > 0) shield -= n; else hp -= n;
  return hp;
}
const at = (e, t) => ({ ...e, x: e.x + e.vx * t }); // where it will be

// The shots that held triggers will fire within `lead` seconds, as projectiles with a `delay`. Shells on an arc are in the air long enough.
function pending(state, mech, lead) {
  const list = [], { body } = mech;
  if (!armUp(body)) return list;
  for (const key in ARMS) {
    const slot = mech.slots[key], { weapon, salvo } = slot, left = key === 'leftArm', { shots: n = 1, gap = 0, fan = 0 } = weapon;
    if (slot.broken || slot.reload > 0 || weapon.lob || !(state.input[ARMS[key]] || slot.buffer > 0 || salvo) || (weapon.spin && slot.spin < weapon.catches)) continue;
    const gun = weapon.archetype === 'gun';
    if (!gun && weapon.archetype !== 'volley') continue;
    const type = PROJECTILES[gun ? slot.round : weapon.rounds[0]], every = gun ? (weapon.interval || type.reload) * (weapon.spin ? 2 - slot.spin : 1) : gap, tip = muzzle(body);
    const from = left ? { x: toStreetX(tip.x), y: toStreetY(state, tip.y) } : origin(state, mech, gun ? 'hand' : weapon.from), aim = left ? Math.atan2(tip.dy, tip.dx) : aimFrom(state, from), v = type.launchSpeed * UNIT;
    const first = salvo ? Math.max(0, salvo.t) : Math.max(0, left ? body.drive.cannonCd : slot.cd) / body.gain.fireRate, start = salvo ? salvo.n : 0;
    for (let i = start; i < (gun ? slot.left : n); i++) {
      const delay = first + (i - start) * every, a = aim + (!gun && n > 1 ? (i / (n - 1) - 0.5) * fan : 0);
      if (delay > lead) break;
      list.push({ active: true, kind: gun ? slot.round : weapon.rounds[0], ...from, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: type.life || Infinity, power: type.power, index: i, target: null, met: type.through ? new Set() : null, delay });
    }
  }
  return list;
}

// Damage of every shot that reaches it within `lead` seconds, as far as it goes for the chest.
function shots(state, e, lead, list) {
  const { grid } = state; let sum = 0;
  for (const p of list) {
    if (!p.active || p.hostile || (p.met && p.met.has(e))) continue;
    const type = PROJECTILES[p.kind], far = Math.hypot(p.x - e.x, p.y - e.y + e.h / 2), r = (type.width || WEAPON_EFFECT.hitRadius) * UNIT;
    if (far > (Math.hypot(p.vx, p.vy) + (type.accel || 0) * UNIT * lead + Math.abs(e.vx)) * lead + e.h + r) continue;
    const q = { ...p, target: p.target && { ...p.target } };
    for (let t = p.delay || 0; t < lead; t += STEP) {
      q.t += STEP;
      if (q.t > q.life) break;
      if (type.guided) guide(q, type, STEP); else q.vy += type.drop * UNIT * STEP;
      const n = Math.max(1, Math.ceil(Math.hypot(q.vx, q.vy) * STEP / (15 * UNIT))), foe = at(e, t); let over = false;
      for (let i = 0; i < n && !over; i++) {
        q.x += q.vx * STEP / n; q.y += q.vy * STEP / n;
        if (enemyAt({ enemies: [foe] }, q.x, q.y, r)) {
          const hit = p.power * WEAPON_EFFECT.direct * WEAPON_EFFECT.enemies, part = partAt(foe, q.x, q.y);
          sum += part.vital ? hit : hit * type.pierce; over = true;
        } else if (isSolid(grid, colAtX(q.x), rowAtY(grid, q.y)) || q.y > grid.groundY || (!p.met && enemyAt(state, q.x, q.y, r))) over = true;
      }
      if (over) break;
    }
  }
  return sum;
}

// The blow that has begun, or the next one of a held trigger.
function swingOf({ input, time }, mech) {
  const s = mech.swing, slot = mech.slots.leftArm, { weapon } = slot, wait = Math.max(0, mech.body.drive.cannonCd);
  if (weapon.archetype !== 'melee' || slot.broken || !(input.fireL || slot.buffer > 0) || (s && s.live && s.t < s.blow.to * s.blow.time)) return s;
  const combo = COMBOS[weapon.combo], n = s && s.weapon === weapon && time < s.until ? (s.n + 1) % combo.length : 0;
  return { t: -wait * mech.body.gain.fireRate, weapon, blow: combo[n], hits: new Set(), edge: 1, live: true };
}
// Where its blade will first meet the enemy, and when.
function blow(state, mech, e, lead) {
  const s = swingOf(state, mech);
  if (!s || !s.live || s.hits.has(e)) return null;
  const { blow: b, weapon } = s, reach = spanOf(s), arm = (mech.body.len.upperArm + mech.body.len.foreArm) * UNIT, swing = mech.body.drive.swing, now = s.t / b.time, first = b.from * 0.5, stepped = p => clamp((p - first) / (b.to - first), 0, 1);
  const n = Math.max(10, Math.ceil(Math.abs(b.sweep[1] - b.sweep[0]) / TURN));
  for (let j = 0; j <= n; j++) {
    const f = j / n;
    const p = b.from + (b.to - b.from) * (1 - (1 - f) ** (1 / 1.7)), wait = (p * b.time - s.t) / mech.body.gain.fireRate, angle = lerp(...b.sweep, f);
    if (wait < -STEP || wait > lead || angle < (b.lands ?? -9)) continue;
    const foe = at(e, wait), gap = Math.max(0, Math.abs(foe.x - mech.x) - (foe.w + mech.w) / 2 - weapon.reach * 0.2), go = mech.facing * Math.min(b.step * (stepped(p) - stepped(now)), gap), low = lerp(...b.sink, f) - swing.sink;
    const far = reach + (lerp(...b.reach, f) - swing.reach) * arm, k = bladeOf(state, mech, far, angle - swing.angle);
    for (let i = 0; i <= 8; i++) {
      const x = k.x0 + go + (k.x1 - k.x0) * i / 8, y = k.y0 + low + (k.y1 - k.y0) * i / 8;
      if (Math.abs(x - foe.x) > foe.w / 2 + 4 || y > foe.y + weapon.girth || y < foe.y - foe.h - weapon.girth) continue;
      const edge = s.edge > 1 || !mech.gear.ready || s.strike ? s.edge : CORES[mech.gear.core].passive.damage || 1;
      const px = s.strike ? foe.x - Math.sign(foe.x - mech.x) * foe.w * 0.1 : x, chest = [-SWAY, 0, SWAY].some(off => partAt(foe, px, clamp(y + off, foe.y - foe.h * 0.92, foe.y - foe.h * 0.1)).vital);
      return { damage: chest ? weapon.damage * b.damage * edge : 0, weapon };
    }
  }
  return null;
}

function beam(mech, e, lead) {
  const b = mech.beam, { weapon } = mech.slots.rightArm;
  if (!b) return 0;
  const { tick, width, damage, time } = weapon.beam, n = Math.floor((Math.min(lead, time - b.t) - Math.max(0, b.tick)) / tick) + 1, dx = b.x1 - b.x0, dy = b.y1 - b.y0, far = Math.hypot(dx, dy) || 1;
  for (let d = 0; d < far && n > 0; d += 5) { const x = b.x0 + dx / far * d, y = b.y0 + dy / far * d; if (Math.abs(x - e.x) < e.w / 2 + width && y < e.y + width && y > e.y - e.h - width) return partAt(e, x, y).vital ? n * damage : 0; }
  return 0;
}
const fire = (e, lead) => (e.burn && (e.burn.part ? e.burn.part.vital || e.burn.part.broken : false) ? e.burn.dps * Math.min(e.burn.t, lead) : 0);
const towers = (state, e, lead) => state.towers.reduce((n, t) => { const l = t && t.target === e && levelOf(t); return n + (l && l.damage && t.cd <= lead && partAt(e, e.x, e.y - e.h * 0.55).vital ? l.damage * TOWER_RULES.eliteShare : 0); }, 0);

// Thrown by a clash: against a wall ahead, or down at the end of its flight.
function crash(state, e, lead) {
  if (e.state !== 'launched') return false;
  const { grid } = state, dies = e.doomed || (e.launchedTimer > 0 && vitalOf(e).shield <= 0 && e.hp <= ENEMIES[e.id].launchedImpactDamage), side = Math.sign(e.vx) * e.w / 2;
  if (!dies) return false;
  for (let t = 0; t < Math.min(lead, e.launchedTimer); t += STEP) for (const h of [0.1, 0.5, 0.9]) if (isSolid(grid, colAtX(e.x + e.vx * t + side), rowAtY(grid, e.y + e.vy * t - e.h * h))) return true;
  return !!e.doomed && e.launchedTimer <= lead && grid.groundY - e.y <= Math.max(1, e.vy * lead);
}

// lead: [s] ahead. Returns the enemy or null.
export function comingKill(state, lead) {
  const { mech } = state; let soon = null;
  for (const e of state.enemies) {
    if (e.kind === 'fodder' || e.hp <= 0) continue;
    if (crash(state, e, lead)) return e;
    const cut = mech && !state.defeat ? blow(state, mech, e, lead) : null;
    if (cut && clashed(state, e, cut.damage, cut.weapon) <= 0) return e;
    if (!bare(e)) continue;
    let left = e.hp - fire(e, lead) - towers(state, e, lead) - (cut ? cut.damage : 0);
    if (left > 0 && mech && !state.defeat) left -= beam(mech, e, lead);
    if (left > 0) left -= shots(state, e, lead, state.projectiles);
    if (left > 0 && mech && !state.defeat) left -= shots(state, e, lead, soon = soon || pending(state, mech, lead));
    if (left <= 0) return e;
  }
  return null;
}
