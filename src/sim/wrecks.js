// sim/wrecks.js - what the dead leave on the field. A wreck is a record, nothing simulates it: { side, kind, x, y, facing }.
// The field holds WRECKS.limit of them, both sides together; then the oldest crumbles. Each side has its own count.
import { WRECKS } from '../data/tuning.js';

// side: 'enemy' or 'player'.
export function addWreck(state, { side, kind, x, y, facing = 1 }) {
  const wreck = { side, kind, x, y, facing };
  state.wrecks.push(wreck);
  while (state.wrecks.length > WRECKS.limit) {
    const old = state.wrecks.shift();
    state.events.push({ type: 'WRECK_CRUMBLE', x: old.x, y: old.y, wreck: old });
  }
  return wreck;
}

export function countWrecks(state) {
  const count = { enemy: 0, player: 0 };
  for (const w of state.wrecks) count[w.side]++;
  return count;
}
