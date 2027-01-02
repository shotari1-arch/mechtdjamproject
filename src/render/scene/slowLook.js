// render/scene/slowLook.js - how the slow time of a dash looks: the street loses its color, so that the mech and its
// enemies stand out, and after-images of the mech burn down behind it. When and where: fx/echoes.js.
import { DASH } from '../../data/tuning.js';
import { ECHO } from '../fx/echoes.js';
import { BAYER, clamp, css, makeCanvas } from '../pixel/palette.js';

// From new to old: the color and the share of its pixels that is left. Every step keeps some of the pixels of the last one.
const BURNS = { fire: ['#ff8b2e', '#e46b26', '#c64f21', '#a14e2f'], ice: ['#3fcbe4', '#37a5cd', '#2f86c4', '#1d3f6b'] }, LEFT = [0.5, 0.38, 0.25, 0.12];
const DRAIN = 0.7, CHILL = 0.42; // how much color goes, how much night blue comes
const sieves = {};

function sieve(g, flame, i) {
  const key = flame + i;
  if (!sieves[key]) {
    const k = makeCanvas(4, 4), q = k.getContext('2d'); q.fillStyle = css(BURNS[flame][i]);
    for (let n = 0; n < 16; n++) if (BAYER[n] < LEFT[i]) q.fillRect(n & 3, n >> 2, 1, 1);
    sieves[key] = g.createPattern(k, 'repeat');
  }
  return sieves[key];
}

// The newest echo gets the picture of this moment. image: of the figure, whose corner is at (ox, oy).
export function catchEcho(echoes, image, { w, h, ox, oy }, flame) {
  const e = echoes.at(-1);
  if (!e || e.image) return;
  e.image = makeCanvas(w, h); e.image.getContext('2d').drawImage(image, 0, 0);
  Object.assign(e, { ox, oy, flame: flame === 'ice' ? 'ice' : 'fire' });
}

export function drawEchoes(g, glow, echoes) {
  for (const e of echoes) {
    if (!e.image) continue;
    const level = Math.min(LEFT.length - 1, e.t / ECHO.life * LEFT.length | 0);
    if (level !== e.level) {
      const q = e.image.getContext('2d'); e.level = level;
      q.globalCompositeOperation = 'source-in'; q.fillStyle = sieve(q, e.flame, level); q.fillRect(0, 0, e.image.width, e.image.height);
    }
    g.drawImage(e.image, e.ox, e.oy);
    glow.globalAlpha = 0.3 - level * 0.07; glow.drawImage(e.image, e.ox, e.oy); glow.globalAlpha = 1;
  }
}

export function drainColor(g, pace, w, h) {
  const k = clamp((1 - pace) / (1 - DASH.pace), 0, 1);
  if (k < 0.02) return;
  for (const [mode, color, share] of [['saturation', '#808080', DRAIN], ['multiply', '#5b7fc7', CHILL]]) {
    g.globalCompositeOperation = mode; g.globalAlpha = k * share; g.fillStyle = color; g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}
