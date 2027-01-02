// sim/towers.js - the floating towers at work. They hit at once and only what they aim at: never the houses or the mech.
// Numbers: data/towers.js. state.towers[pad]: { pad, type, level, spent, x, y, cd: [s] to the next shot, target } or null.
import { TOWERS, TOWER_RULES } from '../data/towers.js';
import { hurtEnemy } from './hurt.js';
import { refill } from './body/drive.js';
import { SLOT_KEYS } from './mechHurt.js';
import { vitalOf } from './parts.js';

export const levelOf = tower => TOWERS[tower.type].levels[tower.level];

const middleOf = e => ({ x: e.x, y: e.y - e.h * 0.55 });
// Raiders before elites, then whoever is closest to the hangar.
const urgent = (a, b) => (a.kind === b.kind ? a.x - b.x : a.kind === 'fodder' ? -1 : 1);
const inReach = (state, tower, reach) => state.enemies.filter(e => e.hp > 0 && Math.abs(e.x - tower.x) <= reach).sort(urgent);

function strike(state, tower, e, damage) {
  const at = middleOf(e), n = Math.hypot(at.x - tower.x, at.y - tower.y) || 1;
  hurtEnemy(state, e, damage * (e.kind === 'elite' ? TOWER_RULES.eliteShare : 1), { by: TOWERS[tower.type].by, dx: (at.x - tower.x) / n, dy: (at.y - tower.y) / n, ...at, part: e.kind === 'fodder' ? vitalOf(e) : null, tower: true });
  return at;
}

const WORK = {
  gun(state, tower, level) {
    const at = strike(state, tower, tower.target, level.damage);
    state.events.push({ type: 'TOWER_SHOT', x: tower.x, y: tower.y, pad: tower.pad, to: at });
  },
  // From the first target to the closest one that it has not struck yet.
  arc(state, tower, { damage, targets, jump, slow, hold }) {
    const struck = [];
    for (let e = tower.target; e && struck.length < targets;) {
      struck.push(e);
      const last = e, far = q => Math.hypot(q.x - last.x, q.y - last.y);
      e = state.enemies.filter(q => q.hp > 0 && !struck.includes(q) && far(q) <= jump).sort((a, b) => far(a) - far(b))[0];
    }
    const points = struck.map(e => strike(state, tower, e, damage));
    for (const e of struck) if (e.kind === 'fodder') e.numb = { t: hold, pace: slow };
    state.events.push({ type: 'TOWER_ARC', x: tower.x, y: tower.y, pad: tower.pad, points });
  },
};

// The shields of the mech count the time without a hit faster, and its energy flows.
function serve({ mech, defeat }, tower, { reach, calm, energy }, dt) {
  tower.target = !defeat && Math.abs(mech.x - tower.x) <= reach ? mech : null;
  if (!tower.target) return;
  for (const key of SLOT_KEYS) mech.slots[key].calm += (calm - 1) * dt;
  if (mech.body.drive.overheat <= 0 && !mech.line) refill(mech.body, energy * dt);
}

// slow: the time of the world, which a dash slows down; what a relay gives runs in the time of the mech.
export function updateTowers(state, dt, slow) {
  for (const tower of state.towers) {
    if (!tower) continue;
    const level = levelOf(tower), work = WORK[tower.type];
    if (!work) { serve(state, tower, level, dt); continue; }
    tower.cd -= slow;
    tower.target = inReach(state, tower, level.reach)[0] || null;
    if (!tower.target) { tower.cd = Math.max(0, tower.cd); continue; }
    if (tower.cd > 0) continue;
    tower.cd += level.interval;
    work(state, tower, level);
  }
}
