// tests/sim-smoke.mjs - headless test Node: BFS zawalen + symulacja ekonomii 12 fal.
// Uruchomienie: node tests/sim-smoke.mjs
// TODO (vertical slice): przypadki testowe siatek podpor (serce algorytmu zawalen) i ekonomii.
import { createState, PHASES } from '../src/state.js';

const s = createState();
if (s.phase !== PHASES.TITLE) throw new Error('zla faza startowa');
console.log('smoke ok');
