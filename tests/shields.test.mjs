// tests/shields.test.mjs - the energy shield lights up where it is hit, goes out, and bursts.
import { SHIELD } from '../src/data/damage.js';
import { drawShield } from '../src/render/pixel/shields.js';
import { color } from '../src/render/pixel/palette.js';
import { check } from './helpers.mjs';

const N = 120, size = 60, cell = { px: new Uint8Array(size * size * 6), x0: 15, x1: 45, y0: 10, y1: 50 };
for (let y = 10; y <= 50; y++) for (let x = 15; x <= 45; x++) cell.px[(y * size + x) * 6 + 2] = 1;
const draw = o => { const b = { w: N, h: N, ox: 1000, oy: -500, px: new Uint32Array(N * N), glow: new Uint32Array(N * N) }; drawShield(b, [{ cell, size, X: 30, Y: 30 }], { x: 1000 + 72, y: -500 + 60, t: 0.1, left: 0.8, seed: 3, ...o }); return b; };
const lit = b => b.px.reduce((n, p) => n + (p ? 1 : 0), 0), uses = (b, list) => { const c = new Set(list.map(color)); return b.px.every(p => !p || c.has(p)); };
const hit = draw({ t: 0.02 }), near = hit.px.reduce((n, p, i) => n + (p && Math.hypot(i % N - 72, (i / N | 0) - 60) < 16 ? 1 : 0), 0);
check('a shield lights up at the hit and feeds the bloom', near > 20 && hit.glow.some(p => p));
check('it has gone out in the end', lit(draw({ t: SHIELD.time * 0.97 })) < 60 && lit(draw({ t: SHIELD.time })) === 0);
check('it turns orange when it is weak', uses(draw({}), SHIELD.strong) && uses(draw({ left: 0.1 }), SHIELD.weak));
const burst = draw({ left: 0, t: 0.1 });
check('it bursts outward and is gone', burst.px.some((p, i) => p && (i % N < 39 || i % N > 81)) && lit(draw({ left: 0, t: SHIELD.burst })) === 0);
