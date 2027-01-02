// sim/line.js - the energy line from the mech to a tower: a held key hauls the mech there and keeps it under the tower; let go,
// it flies on with the speed it has. Values: LINE in data/towers.js. mech.line: { pad } or null.
import { GRAVITY, UNIT } from '../data/kits.js';
import { LINE } from '../data/towers.js';
import { energyMax, spend } from './body/drive.js';
import { jumpAway } from './body/flight.js';
import { groundAt } from './body/ground.js';
import { airborne, operational } from './body/status.js';
import { toBodyX, toBodyY } from './mechWorld.js';

// A wall between the body and the place it is hauled to: closer than it can stop.
function wallAhead(body, dx, { grip, ahead }) {
  const s = Math.sign(dx), { H, world } = body, far = Math.min(Math.abs(dx), Math.max(ahead / UNIT, Math.abs(body.moveV) / grip * 1.3) + 0.2 * H);
  for (let x = 20; x <= far; x += 20) for (const up of [0.04, 0.3, 0.6, 0.9]) if (world.solid(body.x + s * x, body.drive.feetY - up * H)) return true;
  return false;
}

// Hauls the body for one step so that its feet get to (x, y) [street px], over the walls in between. speed: [px/s].
export function towTo(body, state, x, y, speed, { grip, ease, ahead, float }, dt) {
  const dx = toBodyX(x) - body.x, dy = toBodyY(state, y) - body.drive.feetY, far = Math.hypot(dx, dy) || 1, v = Math.min(speed / UNIT, far * ease), k = 1 - Math.exp(-grip * dt);
  let vx = dx / far * v, up = -dy / far * v;
  const blocked = wallAhead(body, dx, { grip, ahead });
  if (blocked) { vx = 0; up = speed / UNIT * 0.8; }
  if (!airborne(body)) jumpAway(body, body.moveV, 0);
  const clear = groundAt(body, body.x) - body.drive.feetY;
  if (up < 0 && clear < float / UNIT * 2) up = (float / UNIT - clear) * 6; // along a roof, not onto it
  body.moveV += (vx - body.moveV) * k; body.pushV *= 1 - k;
  body.vy += (up - body.vy) * k + GRAVITY * dt;
  Object.assign(body.orders, { up: false, down: false });
}

// The tower that a line would go to: of those in range the one that lies closest to the way the mech walks, else to the aim.
function goalOf(state) {
  const { mech, input, towers } = state, x = mech.x, y = mech.y - mech.h / 2, way = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ax = way || input.mouseWorldX - x, ay = way ? 0 : input.mouseWorldY - y, n = Math.hypot(ax, ay) || 1;
  let best = null, most = -Infinity;
  for (const t of towers) {
    if (!t) continue;
    const dx = t.x - x, dy = t.y - y, far = Math.hypot(dx, dy), here = Math.abs(dx) < mech.w; // the one overhead only if there is no other
    const fits = far > LINE.range ? -Infinity : here ? -2 : (dx * ax + dy * ay) / (far * n || 1);
    if (fits > most) { most = fits; best = t.pad; }
  }
  return best;
}

export function stepLine(state, dt) {
  const { mech, input, towers } = state, { body } = mech, { drive } = body, able = operational(body) && drive.overheat <= 0 && !state.carrier;
  state.lineGoal = able && energyMax(body) ? goalOf(state) : null;
  if (input.linePressed && !mech.line) {
    const goal = state.lineGoal === null ? null : towers[state.lineGoal];
    if (goal && drive.energy >= LINE.cost) {
      mech.line = { pad: goal.pad }; drive.hover = false; drive.landing = null;
      spend(body, LINE.cost);
      state.events.push({ type: 'LINE', x: goal.x, y: goal.y });
    } else state.events.push({ type: 'LINE_NONE', x: mech.x, y: mech.y });
  }
  const line = mech.line, tower = line && towers[line.pad];
  if (!line) return;
  if (!tower || !able || !input.line) { mech.line = null; state.events.push({ type: 'LINE_OFF', x: mech.x, y: mech.y - mech.h / 2 }); return; }
  spend(body, LINE.hold * dt);
  towTo(body, state, tower.x, tower.y + LINE.hang + mech.h, LINE.speed, LINE, dt);
}
