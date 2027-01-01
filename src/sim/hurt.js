// sim/hurt.js - the one place where enemies lose health. The last wound decides how they die: `by` is a kind of
// damage (data/damage.js), dx, dy its direction. Burning damage ignores armor and keeps the kind that lit it.
export function hurtEnemy(e, amount, by, dx = 0, dy = 0) {
  e.hp -= amount;
  e.wound = { by, dx, dy };
}

export function ignite(e, burn, by) { e.burn = { t: burn.time, dps: burn.dps, by }; }

export function updateBurns(state, dt) {
  for (const e of state.enemies) {
    if (!e.burn || e.hp <= 0) continue;
    hurtEnemy(e, e.burn.dps * Math.min(dt, e.burn.t), e.burn.by, e.wound.dx, e.wound.dy);
    e.burn.t -= dt;
    if (e.burn.t <= 1e-9) e.burn = null;
  }
}
