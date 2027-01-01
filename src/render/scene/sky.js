// render/scene/sky.js - what lies behind the street: a cloudy night sky, three rows of houses in parallax with the
// air between them, and the dark shapes right in front of the camera.
import { PICTURES, repeat } from './pictures.js';

// share of the camera's way, rows below the street level, drift [px/s], color under the houses
const PLANES = [
  { name: 'far', k: 0.10, down: 12, ground: '#3a4a50' },
  { name: 'air0', k: 0.16, at: 0.10, top: -120, drift: 2.5 },
  { name: 'mid', k: 0.24, down: 4, ground: '#2b3a41' },
  { name: 'air1', k: 0.36, at: 0.24, top: -90, drift: -3 },
  { name: 'near', k: 0.50, down: 0, ground: '#1b272d' },
  { name: 'air2', k: 0.70, at: 0.50, top: -34, drift: 3.6 },
];
const SKY = 0.03, FRONT = 1.35, SHADE_TOP = 250;

// The row a plane stands on: all of them share the street level while the mech stands, and part as the frame rises.
const level = (k, floor, rest) => Math.round(rest + (floor - rest) * k);

export function drawBackdrop(g, w, h, kx, floor, rest, t) {
  const { sky, shade } = PICTURES, y = level(SKY, floor, rest) - sky.height;
  g.fillStyle = '#05070e'; g.fillRect(0, 0, w, Math.max(0, y));
  repeat(g, sky, kx * SKY / 2, y, w);
  for (const p of PLANES) {
    const image = PICTURES[p.name];
    if (p.drift) { repeat(g, image, kx * p.k + t * p.drift, level(p.at, floor, rest) + p.top, w); continue; }
    const base = level(p.k, floor, rest) + p.down;
    repeat(g, image, kx * p.k, base - image.height, w);
    g.fillStyle = p.ground; g.fillRect(0, base, w, Math.max(0, h - base));
  }
  // The machines own the light values: behind them the street is darker, most of all at their height.
  const top = floor - SHADE_TOP;
  g.fillStyle = 'rgba(4,7,12,0.14)'; g.fillRect(0, 0, w, Math.max(0, top));
  repeat(g, shade, 0, top, w);
  g.fillStyle = 'rgba(4,7,12,0.44)'; g.fillRect(0, top + shade.height, w, Math.max(0, h - top - shade.height));
}

// Lit windows of the closest row of houses, on the glow layer.
export function drawBackdropGlow(glow, w, kx, floor, rest) {
  const near = PLANES[4], image = PICTURES.nearLight;
  glow.globalAlpha = 0.5; repeat(glow, image, kx * near.k, level(near.k, floor, rest) - image.height, w); glow.globalAlpha = 1;
}

export const drawFront = (g, w, h, kx) => repeat(g, PICTURES.front, kx * FRONT, h - PICTURES.front.height, w);
