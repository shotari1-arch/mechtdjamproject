// main.js - petla glowna (rAF + FIXED_DT), input (klawiatura + mysz), mostek do UI.
// Kontrakt: sim/ nie dotyka DOM ani Canvas; render/ i ui/ tylko czytaja state i state.events.
import { createState } from './state.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

const state = createState();

// TODO (vertical slice): akumulator czasu, krok symulacji, render, obsluga inputu.
console.log('mechtdjamproject: szkielet gotowy, faza =', state.phase);
