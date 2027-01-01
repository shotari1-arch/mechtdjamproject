// sim/mech.js - the player's mech: parts in 5 slots, orders for the animated body (sim/body/), weapons,
// slot HP and loss of function.
// Slots: leftArm, rightArm, legs, torso, booster. Each has hp and broken (hp === 0).
// broken arm -> that slot's weapon cannot fire. broken legs -> 35% speed, no jump.
// broken booster -> no flight/hover and no dash. broken torso -> defeat, the mech collapses.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
import { BODY_HEIGHT, DASH_BUFFER, FIRE_BUFFER, HANDLING, LANDING, PRESETS, UNIT, WALLS } from '../data/kits.js';
import { partByFrame, partById } from '../data/parts.js';
import { SANDBOX } from '../data/waves.js';
import { applyKit, createBody, stepBody } from './body/body.js';
import { dash, setHover } from './body/flight.js';
import { applyHit, freeze, knockDown } from './body/hits.js';
import { airborne } from './body/status.js';
import { fireCannon, fireRockets } from './body/weapons.js';
import { launchClash } from './clash.js';
import { createMechWorld, toBodyX, toBodyY, toStreetX, toStreetY } from './mechWorld.js';
import { rocketTarget, spawnProjectile } from './projectiles.js';

export const SLOT_KEYS = ['leftArm', 'rightArm', 'legs', 'torso', 'booster'];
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

// The street-pixel view of the body that enemies, the camera and the HUD work with.
function syncMech(state) {
  const mech = state.mech, body = mech.body, drive = body.drive;
  Object.assign(mech, {
    x: toStreetX(body.x), y: toStreetY(state, body.wreck ? body.pose.pelvis.y + HANDLING.wreckFeet * BODY_HEIGHT : drive.feetY),
    vx: toStreetX(body.moveV + body.pushV), vy: -toStreetX(body.vy),
    w: 2 * WALLS.halfWidth * BODY_HEIGHT * body.kit.parts.torso.bulk * UNIT, h: 0.92 * BODY_HEIGHT * UNIT,
    facing: body.facing, grounded: !airborne(body), dashing: !!drive.dash, hovering: drive.hover,
    energy: drive.energy, overheated: drive.overheat > 0, mass: body.kit.mass,
  });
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

// impulse: optional momentum { x, y } of the hit [t * body units / s]; the mass decides how far it throws.
// wound: { by, dx, dy } - the kind of damage (data/damage.js) and its direction, for the marks it leaves.
// A slot's HP is its energy shield: MECH_HIT.left is what remains of it, and the hit that breaks it reaches the part.
export function damageMechSlot(state, slotKey, dmg, impulse = null, wound = { by: 'crush', dx: 0, dy: 0 }) {
  const mech = state.mech;
  if (!mech || state.defeat) return;
  const slot = mech.slots[slotKey], body = mech.body;
  if (!slot || slot.broken) return;
  const J = impulse && { x: impulse.x / mech.mass, y: impulse.y / mech.mass };
  slot.hp -= dmg;
  state.events.push({ type: 'MECH_HIT', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey, heavy: !!J, left: Math.max(0, slot.hp) / slot.maxHp, ...wound });
  if (slot.hp <= 0) {
    slot.hp = 0;
    slot.broken = true;
    state.events.push({ type: 'PART_BROKEN', x: mech.x, y: mech.y - mech.h / 2, slot: slotKey, partId: slot.part.id, facing: mech.facing, ...wound });
    body.disabled.legs = mech.slots.legs.broken;
    body.disabled.thrusters = mech.slots.booster.broken;
    if (slotKey === 'leftArm') body.drive.salvo = 0; // the rest of a salvo goes down with the launcher
    if (slotKey === 'torso') {
      state.defeat = true;
      state.events.push({ type: 'MECH_DOWN', x: mech.x, y: mech.y - mech.h / 2, ...wound });
      const push = J || { x: -body.facing * 60, y: 0 };
      knockDown(body, { x: push.x * 2.2 + body.moveV * 0.4, y: push.y - 120 });
      syncMech(state);
      return;
    }
  }
  if (!J) return;
  applyHit(body, J);
  if (airborne(body)) body.vy -= J.y * 0.5;
  freeze(body, 0.045);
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
