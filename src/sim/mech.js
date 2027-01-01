// sim/mech.js - the player's mech: parts in 5 slots, orders for the animated body (sim/body/) and weapons.
// What hits do to it: sim/mechHurt.js.
// Slots: leftArm, rightArm, legs, torso, booster. Each has hp and broken (hp === 0).
// broken arm -> that slot's weapon cannot fire. broken legs -> 35% speed, no jump.
// broken booster -> no flight/hover and no dash. broken torso -> defeat, the mech collapses.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
import { DASH_BUFFER, FIRE_BUFFER, LANDING, PRESETS, WALLS } from '../data/kits.js';
import { partByFrame, partById } from '../data/parts.js';
import { SANDBOX } from '../data/waves.js';
import { applyKit, createBody, stepBody } from './body/body.js';
import { dash, setHover } from './body/flight.js';
import { fireCannon, fireRockets } from './body/weapons.js';
import { launchClash } from './clash.js';
import { createMechWorld, syncMech, toBodyX, toBodyY, toStreetX, toStreetY } from './mechWorld.js';
import { rocketTarget, spawnProjectile } from './projectiles.js';

const TRIGGERS = [['rightArm', 'fireL'], ['leftArm', 'fireR']]; // slot, input

function makeSlot(part) {
  return { part, hp: part.maxHp, maxHp: part.maxHp, broken: false, buffer: 0 };
}

export function spawnMech(state, frame = PRESETS.medium) {
  const body = createBody({ kit: frame, x: toBodyX(SANDBOX.mechStartX), world: createMechWorld(state) });
  state.mech = {
    body, frame, paint: 'bone', dashBuffer: 0, round: partById('arm-cannon').weapon.rounds[0], // round: what the gun is loaded with
    slots: {
      leftArm: makeSlot(partById('shoulder-launcher')),
      rightArm: makeSlot(partById('arm-cannon')),
      legs: makeSlot(partByFrame('legs', frame.legs)),
      torso: makeSlot(partByFrame('torso', frame.torso)),
      booster: makeSlot(partByFrame('booster', frame.thrusters)),
    },
  };
  state.defeat = false;
  syncMech(state);
}

// Swaps frame parts in the field: the armor left cannot exceed what the new part holds.
export function changeFrame(state, frame) {
  const mech = state.mech;
  if (state.defeat) return;
  mech.frame = frame;
  for (const [key, slot, id] of [['legs', 'legs', frame.legs], ['torso', 'torso', frame.torso], ['booster', 'booster', frame.thrusters]]) {
    const s = mech.slots[key];
    s.part = partByFrame(slot, id);
    s.maxHp = s.part.maxHp;
    s.hp = Math.min(s.hp, s.maxHp);
  }
  applyKit(mech.body, frame);
  syncMech(state);
}

function triggerWeapons(state, mech, input, dt) {
  for (const [key, trigger] of TRIGGERS) {
    const slot = mech.slots[key];
    slot.buffer = input[trigger + 'Pressed'] ? FIRE_BUFFER : slot.buffer - dt; // a short click is not lost
    if (slot.broken || !(input[trigger] || slot.buffer > 0)) continue;
    const weapon = slot.part.weapon;
    if (!(weapon.archetype === 'cannon' ? fireCannon(mech.body, mech.round) : fireRockets(mech.body))) continue;
    if (slot.buffer > 0) launchClash(state, weapon); // a fresh press: holding the trigger is no answer
    slot.buffer = 0;
  }
}

function giveOrders(state, mech, input, dt) {
  const body = mech.body, { orders, drive } = body, dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  orders.move = dir; orders.up = input.up; orders.down = input.down;
  drive.target = { x: toBodyX(input.mouseWorldX), y: toBodyY(state, input.mouseWorldY) };
  if (input.dashPressed) mech.dashBuffer = DASH_BUFFER;
  if (mech.dashBuffer > 0) {
    mech.dashBuffer -= dt;
    if (dash(body, dir || body.facing)) mech.dashBuffer = 0;
  }
  if (input.hoverPressed) setHover(body, !drive.hover);
  if (input.ammoPressed) { const { rounds } = mech.slots.rightArm.part.weapon; mech.round = rounds[(rounds.indexOf(mech.round) + 1) % rounds.length]; state.events.push({ type: 'AMMO', x: mech.x, y: mech.y, round: mech.round }); }
  triggerWeapons(state, mech, input, dt);
}

// Body events happen in body units; the rest of the game gets them in street pixels.
function forwardEvents(state, mech) {
  const body = mech.body;
  for (const e of body.events) {
    const x = toStreetX(e.x ?? body.x), y = toStreetY(state, e.y ?? body.drive.feetY), push = more => state.events.push({ x, y, ...more });
    switch (e.type) {
      case 'shot': {
        const slot = e.weapon === 'cannon' ? mech.slots.rightArm : mech.slots.leftArm;
        const target = e.weapon === 'launcher' && body.drive.target ? rocketTarget(state, toStreetX(body.drive.target.x), toStreetY(state, body.drive.target.y)) : null;
        spawnProjectile(state, e.kind, x, y, e.angle, slot.part.weapon, { index: e.index, target });
        push({ type: 'SHOT', kind: e.kind, angle: e.angle });
        break;
      }
      case 'land': landOn(state, body, e); push({ type: 'LAND', speed: e.speed, force: e.force }); break;
      case 'footstep': push({ type: 'FOOTSTEP', weight: body.kit.massRatio }); break;
      case 'dust': push({ type: 'DUST', power: e.power, dir: e.dir }); break;
      case 'dash': push({ type: 'DASH', dir: e.dir }); break;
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
  stepBody(body, dt);
  const edge = WALLS.worldEdge, width = toBodyX(state.grid.worldWidth);
  body.x = Math.max(edge, Math.min(width - edge, body.x));
  forwardEvents(state, mech);
  syncMech(state);
}
