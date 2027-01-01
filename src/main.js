// main.js - main loop (rAF + FIXED_DT), input (keyboard + mouse), bridge to the UI.
// Contract: sim/ never touches DOM or Canvas; render/ and ui/ only read state and state.events.
import { createState } from './state.js';

export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;

const state = createState();

// TODO (vertical slice): time accumulator, simulation step, rendering, input handling.
console.log('mechtdjamproject: skeleton ready, phase =', state.phase);
