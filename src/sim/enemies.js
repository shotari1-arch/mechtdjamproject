// sim/enemies.js - the sandbox director and the death of every enemy. Fodder: sim/fodder.js, elites: sim/elites.js.
import { SANDBOX } from '../data/waves.js';
import { DIRECTOR, IMPACT } from '../data/tuning.js';
import { eliteDropX, spawnElite, updateElite } from './elites.js';
import { spawnFodder, updateFodder } from './fodder.js';
import { addWreck } from './wrecks.js';

export { spawnFodder };

export function spawnInitial(state) {
  // Spawn clear of the last building (it ends at x = 2352).
  for (let i = 0; i < DIRECTOR.initialFodder; i++) spawnFodder(state, SANDBOX.spawnX - i * DIRECTOR.fodderSpacing);
  state.director.fodderTimer = DIRECTOR.fodderInterval;
  state.director.eliteTimer = DIRECTOR.firstElite; // early, so the clash can be tested
}

// Sandbox director: endless fodder trickle (capped), the elites in turn.
function updateDirector(state, dt) {
  const dir = state.director;
  let fodder = 0;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind === 'fodder') fodder++;
  }
  dir.fodderTimer -= dt;
  if (dir.fodderTimer <= 0) {
    dir.fodderTimer = DIRECTOR.fodderInterval;
    if (fodder < DIRECTOR.maxFodder) spawnFodder(state, SANDBOX.spawnX + Math.random() * DIRECTOR.spawnJitter);
  }
  dir.eliteTimer -= dt;
  if (dir.eliteTimer <= 0) {
    dir.eliteTimer = DIRECTOR.eliteInterval;
    const id = DIRECTOR.eliteOrder[dir.elites++ % DIRECTOR.eliteOrder.length];
    if (!state.enemies.some(e => e.id === id && e.hp > 0)) spawnElite(state, eliteDropX(state), SANDBOX.groundY - DIRECTOR.eliteDropHeight, id);
  }
}

export function updateEnemies(state, dt) {
  updateDirector(state, dt);
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.kind === 'fodder') updateFodder(state, e, dt);
    else updateElite(state, e, dt);
  }
  // Death processing: anything at hp <= 0 dies here, whatever damaged it.
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp > 0) continue;
    state.enemies.splice(i, 1);
    if (!e.reachedBase) {
      state.kills++;
      if (e.kind === 'elite') state.hitStop = Math.max(state.hitStop, IMPACT.kill);
      const wreck = e.kind === 'fodder' ? addWreck(state, { side: 'enemy', kind: e.kind, x: e.x, y: e.y, facing: e.facing }) : null;
      state.events.push({ type: 'DEATH', x: e.x, y: e.y - e.h / 2, kind: e.kind, enemy: e, wreck, by: 'crush', dx: 0, dy: 0, ...e.wound });
    }
  }
}
