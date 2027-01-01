// sim/body/ground.js - the ground as the mech sees it: roof, slab or street under its own feet,
// walls that stop it, and walls it is fast enough to run through.
import { HANDLING, WALLS } from '../../data/kits.js';
import { emit } from './events.js';
import { pt } from './math.js';
import { airborne } from './status.js';

// Surface under x, seen from the height of the feet. A roof edge does not pull down a foot
// that sticks out over it.
export function groundAt(body, x) {
  const H = body.H, wrecked = body.base === 'wreck', air = airborne(body);
  const ref = wrecked ? body.pose.pelvis.y : body.drive.feetY;
  const y = body.world.surface(x, ref - (air ? 0.10 : wrecked ? 0 : HANDLING.stepUp) * H);
  return !air && !wrecked && y - ref > HANDLING.stepDown * H && Math.abs(x - body.x) < 0.6 * H ? ref : y;
}
export const slopeAt = (body, x, span) => (groundAt(body, x + span) - groundAt(body, x - span)) / (2 * span);

// Height at which a foot rests at x: the sole has a thickness.
export const sole = (body, x) => groundAt(body, x) - body.len.sole;

// On the ground the feet height follows the surface; a drop deeper than a step starts a fall.
export function followGround(body, h) {
  const d = body.drive, H = body.H, top = d.feetY - HANDLING.stepUp * H, surface = x => body.world.surface(x, top);
  const g = Math.min(surface(body.x), surface(body.x - 0.09 * H), surface(body.x + 0.09 * H));
  if (g - d.feetY > HANDLING.stepDown * H) stepOff(body);
  else d.feetY += Math.max(-1.5 * H * h, Math.min(2.2 * H * h, g - d.feetY));
}

// Walked off an edge, or the roof went away.
export function stepOff(body) {
  Object.assign(body, { base: 'jump', phaseName: 'air', phaseT: 0, jumpPower: 0.2, vy: 0, clocked: false });
  for (const f of body.feet) {
    f.state = 'air'; f.free = false; f.curDrop = f.liftDrop = 0;
    f.air = pt((f.x - body.x) * body.facing, body.drive.feetY - f.y);
  }
  emit(body, 'takeoff');
}

const impactEnergy = (body, v) => 0.5 * body.kit.mass * (v / body.H) ** 2;

// Walls stop the body; above the ram speed its kinetic energy goes into the cells first.
export function collideWalls(body, h) {
  const d = body.drive, world = body.world, H = body.H, R = WALLS.halfWidth * H * body.kit.parts.torso.bulk;
  const v = body.moveV + body.pushV, front = Math.sign(v) || body.facing;
  let blocked = 0;
  for (const s of [front, -front]) {
    let depth = 0;
    for (const w of WALLS.probes) {
      const px = body.x + s * R, py = d.feetY - w * H, cell = world.solid(px, py);
      if (!cell) continue;
      if (v * s > WALLS.ramSpeed * H && world.hurt(cell, impactEnergy(body, v) * WALLS.ramShare, v * 0.5, -60)) {
        body.moveV *= WALLS.ramDrag; body.pushV *= WALLS.ramDrag;
        emit(body, 'ram', { x: px, y: py });
        continue;
      }
      let deep = 4;
      while (deep < 44 && world.solid(px - s * deep, py)) deep += 4;
      depth = Math.max(depth, deep);
    }
    if (!depth) continue;
    blocked++;
    body.x -= s * Math.min(depth, 9);
    if (body.moveV * s > 0) body.moveV = 0;
    if (body.pushV * s > 0) body.pushV = 0;
    if (d.dash && d.dash.dir === s) d.dash = null;
  }
  if (blocked === 2) digOut(body, R, h);
  if (airborne(body) && body.vy > 0) bumpHead(body);
}

// Buried on both sides: the mech works itself free.
function digOut(body, R, h) {
  for (const w of WALLS.probes) for (const s of [-1, 1]) {
    const cell = body.world.solid(body.x + s * R, body.drive.feetY - w * body.H);
    if (cell) body.world.hurt(cell, WALLS.digRate * h, 0, 0);
  }
}

function bumpHead(body) {
  const H = body.H, cell = body.world.solid(body.x, body.drive.feetY - 1.02 * H);
  if (!cell) return;
  if (body.vy > WALLS.headSpeed * H) body.world.hurt(cell, impactEnergy(body, body.vy) * WALLS.headShare, 0, -80);
  body.vy = Math.min(body.vy, 20);
  body.drive.hoverY = null;
}
