// render/fx/clouds.js - dust (0), smoke (1), fire (2) and plasma (3): a ring buffer of soft balls in body units.
import { seededRandom } from '../pixel/palette.js';

const FIELDS = ['x', 'y', 'vx', 'vy', 'r', 'grow', 't', 'life', 'alpha'];
export const DUST = 0, SMOKE = 1, FIRE = 2, PLASMA = 3;

export class Clouds {
  constructor(max = 420) {
    this.max = max; this.next = 0; this.kind = new Uint8Array(max); this.rng = seededRandom(99);
    for (const f of FIELDS) this[f] = new Float32Array(max);
  }
  add(kind, x, y, vx, vy, r, grow, life, alpha) {
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.r[i] = r; this.grow[i] = grow; this.t[i] = 0; this.life[i] = life; this.alpha[i] = alpha;
  }
  step(h, wind) {
    const k = Math.exp(-1.9 * h);
    for (let i = 0; i < this.max; i++) {
      if (this.t[i] >= this.life[i]) continue;
      this.t[i] += h; this.x[i] += (this.vx[i] + wind) * h; this.y[i] += this.vy[i] * h; this.vx[i] *= k;
      this.vy[i] = this.vy[i] * k + (this.kind[i] === SMOKE ? -26 : this.kind[i] === DUST ? 5 : 0) * h;
      this.r[i] += this.grow[i] * h;
    }
  }
}
