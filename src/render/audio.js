// render/audio.js - procedural Web Audio API: footsteps, shots, clash, collapses.
// Driven by events from state.events.
import { PROJECTILES } from '../data/projectiles.js';
import { LANDING } from '../data/kits.js';

let actx = null;
let master = null;

// Must be called from a user gesture at least once (main.js wires this up).
export function unlockAudio() {
  if (actx) {
    if (actx.state === 'suspended') actx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  master = actx.createGain();
  master.gain.value = 0.38;
  master.connect(actx.destination);
}

function tone(f0, f1, dur, type, gain, delay) {
  if (!actx) return;
  const t = actx.currentTime + (delay || 0);
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, filterType, f0, f1, gain, delay) {
  if (!actx) return;
  const t = actx.currentTime + (delay || 0);
  const len = Math.max(1, (dur * actx.sampleRate) | 0);
  const buffer = actx.createBuffer(1, len, actx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = actx.createBufferSource();
  src.buffer = buffer;
  const filter = actx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(f0, t);
  if (f1) filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
}

// The shots of the two arms. Several at once make one sound.
const LAUNCH = {
  tracer(ev) { noise(0.045, 'bandpass', ev.arm ? 1250 : 1600, 420, 0.1); tone(ev.arm ? 150 : 185, 70, 0.045, 'square', 0.05); },
  feather(ev) { if (!ev.index) { noise(0.24, 'highpass', 2400, 6200, 0.1); tone(1400, 2600, 0.16, 'triangle', 0.05); } },
  vortex() { noise(0.34, 'bandpass', 180, 1100, 0.24); tone(64, 130, 0.3, 'sine', 0.2); },
  canister() { tone(170, 58, 0.2, 'sine', 0.24); noise(0.16, 'lowpass', 900, 200, 0.14); },
  javelin() { noise(0.16, 'bandpass', 2600, 800, 0.12); tone(620, 240, 0.14, 'triangle', 0.08); },
  pellet(ev) { if (!ev.index) { noise(0.34, 'lowpass', 3200, 110, 0.34); tone(120, 34, 0.26, 'sawtooth', 0.22); } },
};

export function handleAudioEvent(ev) {
  if (!actx) return;
  const shot = PROJECTILES[ev.kind], by = shot?.by, light = shot && /small|flame/.test(shot.visual.effect); // what was fired or blew up; light rounds come many at a time
  switch (ev.type) {
    case 'SHOT':
      if (LAUNCH[ev.kind]) LAUNCH[ev.kind](ev);
      else if (light) noise(0.05, 'bandpass', by === 'incendiary' ? 500 : 1500, 300, by === 'incendiary' ? 0.03 : 0.07);
      else if (by === 'plasma') { tone(880, 190, 0.24, 'sawtooth', 0.08); tone(1320, 240, 0.2, 'sine', 0.1); noise(0.14, 'bandpass', 2600, 700, 0.08); }
      else if (by === 'shell') { tone(150, 38, 0.28, 'sawtooth', 0.2); noise(0.3, 'lowpass', 2200, 120, 0.28); }
      else noise(0.16, 'bandpass', 700, 2100, 0.08);
      break;
    case 'BEAM': tone(140, 520, ev.time, 'sawtooth', 0.11); tone(1120, 1480, ev.time, 'triangle', 0.06); noise(ev.time, 'bandpass', 900, 2600, 0.12); break;
    case 'BLAST':
      if (light) break;
      if (by === 'claw') { noise(0.09, 'highpass', 3600, 1800, 0.07); tone(1500, 700, 0.08, 'triangle', 0.05); break; }
      if (by === 'crush') { noise(0.3, 'bandpass', 500, 160, 0.14); break; }
      if (by === 'plasma') { noise(0.4, 'bandpass', 3200, 500, 0.12); tone(420, 90, 0.25, 'triangle', 0.1); }
      else if (by === 'shell') { noise(0.45, 'lowpass', 700, 60, 0.26); tone(95, 34, 0.35, 'sine', 0.2); }
      else noise(0.22, 'lowpass', 900, 120, 0.12);
      break;
    case 'RAM': noise(0.2, 'lowpass', 700, 100, 0.2); tone(110, 45, 0.18, 'square', 0.1); break;
    case 'TAKEOFF': noise(0.22, 'bandpass', 300, 900, 0.07); break;
    case 'SWING': // air, lower and longer the heavier the blow
      if (ev.by === 'crush') noise(0.1, 'bandpass', 380, 1300, 0.12); else { noise(ev.heavy ? 0.3 : 0.15, 'bandpass', ev.heavy ? 500 : 900, ev.heavy ? 2600 : 3400, ev.heavy ? 0.16 : 0.1); tone(ev.heavy ? 220 : 420, ev.heavy ? 620 : 900, 0.12, 'sine', 0.03); }
      break;
    case 'QUAKE': noise(0.32, 'lowpass', 420, 60, 0.26); tone(84, 32, 0.3, 'sine', 0.22); break;
    case 'HIT_ENEMY':
      if (!ev.blade) { noise(0.05, 'highpass', 1800, 0, 0.05); break; }
      noise(ev.heavy ? 0.26 : 0.12, 'lowpass', ev.heavy ? 2600 : 3200, 160, ev.heavy ? 0.34 : 0.2); tone(ev.heavy ? 150 : 210, 46, ev.heavy ? 0.26 : 0.12, 'square', ev.heavy ? 0.2 : 0.11);
      if (ev.by === 'claw') tone(1750, 1180, 0.16, 'triangle', 0.07);
      break;
    case 'FOOTSTEP': noise(0.04, 'lowpass', 480, 0, 0.035); break;
    case 'LAND':
      noise(0.08 + 0.2 * ev.force, 'lowpass', 300, 80, 0.09 + 0.12 * ev.force);
      if (ev.force > LANDING.roofForce) tone(72, 38, 0.25, 'sine', 0.2 * Math.min(1, ev.force * 2));
      break;
    case 'DASH':
      noise(0.18, 'bandpass', 500, 1900, 0.1);
      if (ev.slow) { tone(520, 62, 0.5, 'sine', 0.16); tone(780, 96, 0.42, 'triangle', 0.05); noise(0.5, 'lowpass', 1600, 120, 0.1); } // the world winds down
      break;
    case 'SLOW_END': tone(70, 380, 0.32, 'sine', 0.1); noise(0.3, 'lowpass', 160, 1500, 0.07); break; // and up again
    case 'TELEGRAPH': tone(310, 950, ev.dur || 0.45, 'sine', 0.05); break;
    case 'ELITE_ATTACK': noise(0.12, 'bandpass', 950, 300, 0.08); break;
    case 'CLASH':
      tone(620, 590, 0.3, 'triangle', 0.16);
      tone(1245, 1180, 0.22, 'triangle', 0.1);
      noise(0.2, 'highpass', 2800, 0, 0.13);
      break;
    case 'COLLAPSE': noise(0.6, 'lowpass', 230, 70, 0.24); break;
    case 'EXPLOSION': noise(0.5, 'lowpass', 420, 60, 0.28); tone(95, 34, 0.4, 'sine', 0.24); break;
    case 'CELL_BREAK': noise(0.08, 'lowpass', 1200, 300, 0.07); break;
    case 'DEBRIS_HIT': noise(0.06, 'lowpass', 700, 200, 0.08); break;
    case 'MECH_HIT': // the shield rings, lower as it weakens
      tone(520 + 420 * ev.left, 300 + 240 * ev.left, 0.16, 'triangle', 0.1); noise(0.07, 'highpass', 3000, 0, 0.05);
      break;
    case 'SHIELD_BROKEN': if (!ev.enemy) { tone(1700, 210, 0.34, 'triangle', 0.16); noise(0.3, 'highpass', 4600, 1500, 0.12); } break;
    case 'SHIELD_UP': tone(240, 880, 0.32, 'sine', 0.1); tone(480, 1320, 0.28, 'triangle', 0.05); break;
    case 'AMMO': tone(ev.round === 'plasma' ? 420 : 300, ev.round === 'plasma' ? 760 : 180, 0.1, 'square', 0.05); break;
    case 'PART_BROKEN': tone(1500, 160, 0.3, 'triangle', 0.14); noise(0.25, 'highpass', 4200, 1400, 0.1);
    // falls through
    case 'PART_LOST':
      tone(300, 75, 0.25, 'square', 0.13);
      noise(0.18, 'lowpass', 1000, 200, 0.1);
      break;
    case 'DEATH':
      if (ev.kind === 'elite') { tone(320, 45, 0.5, 'sawtooth', 0.16); noise(0.4, 'lowpass', 600, 80, 0.18); }
      else tone(240, 55, 0.15, 'square', 0.07);
      break;
    case 'GNAW': noise(0.05, 'lowpass', 1500, 700, 0.045); break;
    case 'IMPACT': noise(0.2, 'lowpass', 520, 120, 0.17); break;
    case 'MECH_BLAST': noise(1.1, 'lowpass', 900, 40, 0.42); tone(95, 26, 0.9, 'sine', 0.34); break;
    case 'MECH_DOWN': tone(400, 38, 0.85, 'sawtooth', 0.2); noise(0.6, 'lowpass', 500, 60, 0.2); break;
    case 'OVERHEAT': tone(190, 55, 0.35, 'sawtooth', 0.1); noise(0.4, 'highpass', 2400, 900, 0.06); break;
    case 'TOWER_SHOT': noise(0.03, 'bandpass', 2100, 700, 0.03); break;
    case 'TOWER_ARC': noise(0.16, 'highpass', 3600, 900, 0.09); tone(1500, 260, 0.14, 'sawtooth', 0.04); break;
    case 'TOWER_BUILT': tone(220, 660, 0.22, 'triangle', 0.12); tone(440, 1320, 0.3, 'sine', 0.08, 0.08); break;
    case 'TOWER_SOLD': tone(520, 180, 0.24, 'triangle', 0.1); break;
    case 'REPAIRED': for (let i = 0; i < 3; i++) { noise(0.06, 'bandpass', 2400, 900, 0.12, i * 0.12); tone(340 + i * 90, 300 + i * 90, 0.08, 'square', 0.05, i * 0.12); } break;
    case 'LINE': tone(260, 1500, 0.18, 'sawtooth', 0.07); noise(0.2, 'highpass', 2600, 5200, 0.06); break;
    case 'LINE_OFF': tone(900, 240, 0.12, 'triangle', 0.06); break;
    case 'LINE_NONE': tone(170, 120, 0.09, 'square', 0.05); break;
    case 'CARRIER_CALLED': tone(620, 620, 0.09, 'square', 0.05); tone(820, 820, 0.14, 'square', 0.05, 0.12); noise(1.3, 'lowpass', 160, 700, 0.16); break;
    case 'CARRIER_LIFT': tone(140, 620, 1.4, 'sine', 0.14); break;
    case 'CARRIER_TOOK': noise(0.4, 'highpass', 900, 5200, 0.14); tone(300, 1500, 0.3, 'triangle', 0.1); break;
    case 'CARRIER_GONE': tone(420, 130, 0.4, 'square', 0.08); noise(0.9, 'lowpass', 700, 160, 0.14); break;
    case 'HANGAR_LOST': noise(1.4, 'lowpass', 700, 40, 0.4); tone(110, 24, 1.2, 'sine', 0.34); break;
    case 'REACH_BASE': tone(150, 85, 0.22, 'square', 0.1); break;
  }
}
