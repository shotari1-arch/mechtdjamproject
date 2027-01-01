// render/audio.js - procedural Web Audio API: footsteps, shots, clash, collapses.
// Driven by events from state.events.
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

export function handleAudioEvent(ev) {
  if (!actx) return;
  switch (ev.type) {
    case 'SHOT':
      if (ev.archetype === 'maul') { tone(170, 55, 0.16, 'sawtooth', 0.13); noise(0.1, 'lowpass', 900, 200, 0.1); }
      else tone(880, 210, 0.07, 'square', 0.07);
      break;
    case 'HIT_ENEMY': noise(0.05, 'highpass', 1800, 0, 0.05); break;
    case 'HIT_CELL': noise(0.05, 'lowpass', 900, 300, 0.06); break;
    case 'FOOTSTEP': noise(0.04, 'lowpass', 480, 0, 0.035); break;
    case 'LAND': noise(0.08, 'lowpass', 300, 120, 0.09); break;
    case 'HEAVY_LAND': noise(0.25, 'lowpass', 200, 60, 0.2); tone(72, 38, 0.25, 'sine', 0.2); break;
    case 'DASH': noise(0.18, 'bandpass', 500, 1900, 0.1); break;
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
    case 'MECH_HIT': tone(210, 85, 0.12, 'sawtooth', 0.11); break;
    case 'PART_BROKEN': case 'PART_LOST':
      tone(300, 75, 0.25, 'square', 0.13);
      noise(0.18, 'lowpass', 1000, 200, 0.1);
      break;
    case 'DEATH':
      if (ev.kind === 'elite') { tone(320, 45, 0.5, 'sawtooth', 0.16); noise(0.4, 'lowpass', 600, 80, 0.18); }
      else tone(240, 55, 0.15, 'square', 0.07);
      break;
    case 'GNAW': noise(0.05, 'lowpass', 1500, 700, 0.045); break;
    case 'IMPACT': noise(0.2, 'lowpass', 520, 120, 0.17); break;
    case 'MECH_DOWN': tone(400, 38, 0.85, 'sawtooth', 0.2); noise(0.6, 'lowpass', 500, 60, 0.2); break;
    case 'OVERHEAT': tone(190, 55, 0.35, 'sawtooth', 0.1); noise(0.4, 'highpass', 2400, 900, 0.06); break;
    case 'REACH_BASE': tone(150, 85, 0.22, 'square', 0.1); break;
  }
}
