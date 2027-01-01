// render/fx/loose.js - parts that come off the mech: a broken arm drops its weapon, a wreck loses its head,
// arms and launcher. They fly in game pixels, bounce and stay on the street.
import { placePart } from '../pixel/mechFigure.js';
import { SCALE, TAU } from '../pixel/palette.js';
import { DUST } from './clouds.js';

const WRECK = /^(head|launcher|arm1|arm0:(barrel|cannon|forearm))/;
const BY_SLOT = { rightArm: /^arm0:(barrel|cannon|forearm)/, leftArm: /^(launcher|arm1)/ };
const at = { x: 0, y: 0, angle: 0 };

export function breakOff(figure, body, slot) {
  const match = slot ? BY_SLOT[slot] : WRECK, side = body.facing >= 0 ? 1 : -1;
  if (!match) return;
  for (const q of figure.list) {
    if (!match.test(q.key) || figure.missing.has(q.key)) continue;
    placePart(q, body.pose, body, side, at);
    const a = Math.random() * TAU, v = 60 + Math.random() * 150;
    figure.loose.push({ q, x: at.x, y: at.y, angle: at.angle, vx: body.moveV * 0.4 + Math.cos(a) * v, vy: -120 - Math.random() * 230, spin: (Math.random() - 0.5) * 13, side });
    figure.missing.add(q.key);
  }
}

export function stepLoose(loose, h, fx) {
  for (const l of loose) {
    l.vy += 800 * h; l.x += l.vx * h; l.y += l.vy * h; l.angle += l.spin * h;
    const x = l.x / SCALE, floor = fx.floorAt(x, l.y / SCALE) * SCALE - 7;
    if (l.y <= floor) continue;
    l.y = floor;
    if (l.vy > 60) fx.clouds.add(DUST, x, l.y / SCALE, 0, -20, 6, 30, 0.6, 0.3);
    l.vy *= -0.32; l.vx *= 0.6; l.spin *= 0.5;
    if (Math.abs(l.vy) < 30) { l.vy = 0; l.vx *= 0.8; l.spin = 0; }
  }
}
