// render/fodderFigure.js - draws fodder with the part renderer of the mech, and bakes the pieces of its wreck.
// Only reads state; the damage comes from fx/fodderDamage.js.
import { SANDBOX } from '../data/waves.js';
import { rampsOf } from './enemyFigures.js';
import { placeFodder } from './fodderPose.js';
import { PartDamage } from './fx/partDamage.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { clamp } from './pixel/palette.js';
import { drawShadow } from './pixel/sprites.js';
import { PER_STREET, pxX, pxY } from './space.js';

const SIZE = 112, WRECK_SIZE = 144, WORN = 0.4, WRECKED = 0.15, COOLED = 1e9, buffers = {};
const bufferOf = size => buffers[size] || (buffers[size] = new FigureBuffer(size, size));
const place = (buffer, x, y) => { buffer.clear(); buffer.ox = Math.round(x) - buffer.w / 2; buffer.oy = Math.round(y) - buffer.h / 2; };

// o: { flash, lights, damage: its PartDamage, if any }. Nothing outside the view [x0, x1].
export function drawFodder(g, glow, e, t, { flash, lights, damage }, x0, x1) {
  const x = pxX(e.x), y = pxY(e.y), buffer = bufferOf(SIZE);
  if (x < x0 - SIZE / 2 || x > x1 + SIZE / 2) return;
  place(buffer, x, y - e.h * PER_STREET / 2);
  const power = 0.8 + 0.2 * Math.sin(t * 9 + e.seed * 7), broken = e.parts.filter(p => p.broken).map(p => p.id);
  for (const p of placeFodder(e, t)) {
    if (damage ? damage.missing.has(p.q.key) : broken.includes(p.q.part)) continue;
    buffer.part(p.q.id, p.x, p.y, p.angle, { ramps: rampsOf('fodder'), side: p.side, far: p.q.far, flash, power, wear: broken.includes(p.q.part) ? WORN : 0, damage: damage && damage.maps.get(p.q.key), now: damage && damage.now }, lights);
  }
  drawShadow(g, x, pxY(SANDBOX.groundY), e.w * PER_STREET * 0.5 * clamp(1 + y / 200, 0, 1));
  const image = buffer.commit();
  g.drawImage(image, buffer.ox, buffer.oy);
  glow.globalCompositeOperation = 'destination-out'; glow.drawImage(image, buffer.ox, buffer.oy); glow.globalCompositeOperation = 'source-over';
  glow.globalAlpha = 0.7; glow.drawImage(buffer.commitGlow(), buffer.ox, buffer.oy); glow.globalAlpha = 1;
}

// The picture of a piece that has come to rest, for fx/fodderDamage.js: cold, dark and by moonlight, because the light
// of the moment would stay on it. Same form as the items in fx/gibs.js.
export function wreckPicture(body) {
  const buffer = bufferOf(WRECK_SIZE), { w, h, px } = buffer;
  place(buffer, body.x, body.y);
  PartDamage.drawBody(buffer, body, { ramps: rampsOf('fodder'), wear: WRECKED, power: 0, now: COOLED }, []);
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let k = 0; k < px.length; k++) if (px[k]) { const x = k % w, y = k / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cw = Math.max(1, x1 - x0 + 1), ch = Math.max(1, y1 - y0 + 1), pixels = new Uint32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) pixels[y * cw + x] = px[(y + y0) * w + x + x0] || 0;
  return { pixels, source: pixels.slice(), glow: null, w: cw, h: ch, x: x0 - w / 2, y: y0 - h / 2, seed: body.x & 63, version: 0 };
}
