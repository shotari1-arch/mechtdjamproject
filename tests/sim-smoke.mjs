// tests/sim-smoke.mjs - headless Node test: building-collapse BFS + 12-wave economy simulation.
// Run: node tests/sim-smoke.mjs
// TODO (vertical slice): test cases for the support grid (the heart of the collapse system) and the economy.
import { createState, PHASES } from '../src/state.js';

const s = createState();
if (s.phase !== PHASES.TITLE) throw new Error('wrong starting phase');
console.log('smoke ok');
