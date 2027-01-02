// sim/mech.js - the player's mech: its parts and the orders for the animated body (sim/body/).
// What its arms hold: sim/arsenal.js. What hits do to it: sim/mechHurt.js.
// Slots: leftArm (the near one, on the left button), rightArm (right button), leftLeg, rightLeg, head, chest.
// Each has a shield, hp (the armor) and broken. A lost arm takes its weapon along, a lost leg half of the speed and of the
// energy pool, the head the active skill. Without its chest the mech collapses.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
import { DASH_BUFFER, FRAMES, LANDING, WALLS } from '../data/kits.js';
import { CORES, FIRST_CORE } from '../data/cores.js';
import { partByFrame } from '../data/parts.js';
import { DEFEAT } from '../data/tuning.js';
import { SANDBOX } from '../data/waves.js';
import { applyKit, createBody, stepBody } from './body/body.js';
import { dash, setHover } from './body/flight.js';
import { rechargeShields } from './mechHurt.js';
import { mountWeapon, stepArms } from './arsenal.js';
import { createGear } from './cores.js';
import { stepLine } from './line.js';
import { stepStrike, updateSwing } from './melee.js';
import { createMechWorld, syncMech, toBodyX, toBodyY, toStreetX, toStreetY } from './mechWorld.js';
import { slowTime } from './slowTime.js';
import { rocketTarget, spawnProjectile } from './projectiles.js';

const FRAMED = [['leftArm', 'arms', 'arms'], ['rightArm', 'arms', 'arms'], ['leftLeg', 'legs', 'legs'], ['rightLeg', 'legs', 'legs'], ['head', 'head', 'torso'], ['chest', 'chest', 'torso']]; // slot, slot of its part, set of the frame

const makeSlot = part => ({ part, shield: part.shield, maxShield: part.shield, hp: part.hp, maxHp: part.hp, broken: false, calm: 0, weapon: null, buffer: 0 });

// loadout: { core: key of CORES, leftArm?, rightArm?: ids of weapons instead of those the Core brings, frame?: instead of its machine }
export function spawnMech(state, { core = FIRST_CORE, leftArm = CORES[core].weapon, rightArm = CORES[core].second, frame = FRAMES[core] } = {}) {
  const body = createBody({ kit: frame, x: toBodyX(SANDBOX.mechStartX), world: createMechWorld(state) });
  const slots = Object.fromEntries(FRAMED.map(([key, slot, set]) => [key, makeSlot(partByFrame(slot, frame[set]))]));
  state.mech = { body, frame, slots, gear: createGear(core), dashBuffer: 0 };
  mountWeapon(state.mech, leftArm); mountWeapon(state.mech, rightArm, 'rightArm');
  state.defeat = false; state.downFor = 0;
  syncMech(state);
}

// Swaps frame parts in the field: what is left of a shield and of armor cannot exceed what the new part holds.
export function changeFrame(state, frame) {
  const mech = state.mech;
  if (state.defeat) return;
  mech.frame = frame;
  for (const [key, slot, set] of FRAMED) {
    const s = mech.slots[key], part = s.part = partByFrame(slot, frame[set]);
    Object.assign(s, { maxShield: part.shield, maxHp: part.hp, shield: Math.min(s.shield, part.shield), hp: Math.min(s.hp, part.hp) });
  }
  applyKit(mech.body, frame);
  syncMech(state);
}

function giveOrders(state, mech, input, dt) {
  const body = mech.body, { orders, drive } = body, dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  orders.move = dir; orders.up = input.up; orders.down = input.down;
  drive.target = { x: toBodyX(input.mouseWorldX), y: toBodyY(state, input.mouseWorldY) };
  if (input.dashPressed) mech.dashBuffer = DASH_BUFFER;
  if (mech.dashBuffer > 0) {
    mech.dashBuffer -= dt;
    const slows = state.dashStyle === 'time';
    if (dash(body, dir || body.facing, !slows)) { mech.dashBuffer = 0; if (slows) slowTime(state); }
  }
  if (input.hoverPressed) setHover(body, !drive.hover);
  const gun = mech.slots.leftArm, { rounds = [] } = gun.weapon;
  if (input.ammoPressed && rounds.length > 1) { gun.round = rounds[(rounds.indexOf(gun.round) + 1) % rounds.length]; state.events.push({ type: 'AMMO', x: mech.x, y: mech.y, round: gun.round }); }
  stepStrike(state, mech, input.strikePressed, dt);
  stepArms(state, mech, input, dt);
  stepLine(state, dt); // last: it overrules the thrusters
}

// Body events happen in body units; the rest of the game gets them in street pixels.
function forwardEvents(state, mech) {
  const body = mech.body;
  for (const e of body.events) {
    const x = toStreetX(e.x ?? body.x), y = toStreetY(state, e.y ?? body.drive.feetY), push = more => state.events.push({ x, y, ...more });
    switch (e.type) {
      case 'shot': {
        const slot = e.weapon === 'cannon' ? mech.slots.leftArm : mech.slots.rightArm;
        const target = e.weapon === 'launcher' && body.drive.target ? rocketTarget(state, toStreetX(body.drive.target.x), toStreetY(state, body.drive.target.y)) : null;
        spawnProjectile(state, e.kind, x, y, e.angle, slot.weapon, { index: e.index, target, from: mech });
        push({ type: 'SHOT', kind: e.kind, angle: e.angle, arm: e.weapon === 'cannon' ? 0 : null, index: e.index, ...(e.weapon === 'launcher' ? { from: 'rack' } : {}) });
        break;
      }
      case 'land': landOn(state, body, e); push({ type: 'LAND', speed: e.speed, force: e.force }); break;
      case 'footstep': push({ type: 'FOOTSTEP', weight: body.kit.massRatio }); break;
      case 'dust': push({ type: 'DUST', power: e.power, dir: e.dir }); break;
      case 'dash': push({ type: 'DASH', dir: e.dir, slow: !!state.slow }); break;
      case 'ram': push({ type: 'RAM', dir: Math.sign(body.moveV || 1) }); break;
      case 'overheat': push({ type: 'OVERHEAT' }); break;
      case 'takeoff': push({ type: 'TAKEOFF' }); break;
    }
  }
  body.events.length = 0;
}

// A hard landing cracks the roof under the feet.
function landOn(state, body, e) {
  if (e.force <= LANDING.roofForce) return;
  const damage = LANDING.roofDamage * e.force * e.speed / LANDING.roofSpeed * Math.sqrt(body.kit.massRatio);
  for (const dx of LANDING.roofProbes) {
    const cell = body.world.solid(body.x + dx, e.y + 6);
    if (cell) body.world.hurt(cell, damage, 0, LANDING.roofPush);
  }
}

export function updateMech(state, dt) {
  const mech = state.mech;
  if (!mech) return;
  const body = mech.body, input = state.input;
  if (input.frame) { changeFrame(state, input.frame); input.frame = null; }
  if (!state.defeat) giveOrders(state, mech, input, dt);
  else if (state.defeat === 'hangar') { state.downFor += dt; Object.assign(body.orders, { move: 0, up: false, down: false }); }
  else { const t = state.downFor; state.downFor += dt; if (t < DEFEAT.blast && state.downFor >= DEFEAT.blast) state.events.push({ type: 'MECH_BLAST', x: mech.x, y: mech.y - mech.h * 0.2 }); }
  updateSwing(state, mech, dt);
  rechargeShields(state, dt);
  stepBody(body, dt);
  const edge = WALLS.worldEdge, width = toBodyX(state.grid.worldWidth);
  body.x = Math.max(edge, Math.min(width - edge, body.x));
  const end = body.x <= edge ? -1 : body.x >= width - edge ? 1 : 0; // the end of the street is a wall
  if (body.moveV * end > 0) body.moveV = 0;
  if (body.pushV * end > 0) body.pushV = 0;
  forwardEvents(state, mech);
  syncMech(state);
}
