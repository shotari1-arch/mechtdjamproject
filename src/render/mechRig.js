// render/mechRig.js - analytic 2-bone IK (law of cosines, no iterative solvers).
// Input: hip point, foot target, L1, L2, bendDir (1 heavy/human, -1 avian).
// Feet come from render/gait.js; landing: LAND events kick a damped spring under the hip.
// Broken legs: lower hip and a limp (the right step is shortened by 50%). Parts are drawn from data (silhouette + color, no text labels).

import { LAND_BEND } from '../sim/mech.js';
import { createGait, updateGait } from './gait.js';

export function solveKnee(hip, foot, L1, L2, bendDir) {
  let dx = foot.x - hip.x, dy = foot.y - hip.y;
  let d = Math.hypot(dx, dy);
  const maxD = L1 + L2 - 0.01;
  if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
  if (d < 1) { dx = 0; dy = 1; d = 1; }
  const ux = dx / d, uy = dy / d;
  const a = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const cos = Math.cos(-bendDir * a), sin = Math.sin(-bendDir * a);
  return {
    x: hip.x + L1 * (ux * cos - uy * sin),
    y: hip.y + L1 * (ux * sin + uy * cos),
    footX: hip.x + dx, footY: hip.y + dy,
  };
}

export function createRig() {
  return { gait: createGait(), springOff: 0, springVel: 0 };
}

// Hip drop after a landing: an underdamped spring, kicked so that its first swing
// peaks at the bend the mass class calls for (LAND_BEND, a fraction of mech height).
const SPRING_K = 170, SPRING_C = 13;
const OMEGA = Math.sqrt(SPRING_K), ZETA = SPRING_C / (2 * OMEGA);
const KICK_PER_PX = OMEGA * Math.exp(ZETA / Math.sqrt(1 - ZETA * ZETA) * Math.acos(ZETA));
const FULL_BEND_VY = 1100; // landing speed that uses the whole bend

export function updateLandingSpring(rig, mech, events, dt) {
  for (const ev of events) {
    if (ev.type !== 'LAND') continue;
    const k = Math.min(1, ev.vy / FULL_BEND_VY);
    rig.springVel += LAND_BEND[mech.massClass] * mech.h * k * k * KICK_PER_PX;
  }
  // Short substeps keep the depth of the bend independent of the frame rate.
  const n = Math.ceil(dt / 0.002), h = dt / n;
  for (let i = 0; i < n; i++) {
    rig.springVel += (-SPRING_K * rig.springOff - SPRING_C * rig.springVel) * h;
    rig.springOff += rig.springVel * h;
  }
}

function limb(ctx, ax, ay, bx, by, cx, cy, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.stroke();
}

// drawMech(ctx, rig, state, events, dt, groundAt) - groundAt(x, y): first surface Y under x, from y down.
export function drawMech(ctx, rig, state, events, dt, groundAt) {
  const mech = state.mech;
  if (!mech) return;
  const slots = mech.slots;
  const legsBroken = slots.legs.broken;
  const vis = slots.legs.part.visual;
  const L1 = vis.upperLen, L2 = vis.lowerLen;
  const hipH = legsBroken ? 42 : 52;

  updateLandingSpring(rig, mech, events, dt);
  updateGait(rig.gait, mech, dt, groundAt);
  const [footL, footR] = rig.gait.feet;
  const hip = { x: mech.x, y: mech.y - hipH + rig.gait.hipDrop + rig.springOff };
  const bend = mech.facing; // knees bend toward the facing direction
  const kneeL = solveKnee(hip, footL, L1, L2, bend);
  const kneeR = solveKnee(hip, footR, L1, L2, bend);

  // Back leg darker, front leg lighter.
  limb(ctx, hip.x, hip.y, kneeR.x, kneeR.y, kneeR.footX, kneeR.footY, '#4c5a6a', 7);
  limb(ctx, hip.x, hip.y, kneeL.x, kneeL.y, kneeL.footX, kneeL.footY, vis.body, 7);

  const torso = slots.torso.part.visual;
  const torsoTop = hip.y - torso.h;
  const shoulder = { x: mech.x + mech.facing * 5, y: torsoTop + 9 };

  drawArm(ctx, mech, slots.leftArm, shoulder, true);
  // Booster pack behind the torso.
  const bst = slots.booster.part.visual;
  ctx.fillStyle = slots.booster.broken ? '#3a3f4a' : bst.body;
  ctx.fillRect(mech.x - mech.facing * 22 - 6, torsoTop + 4, 12, 30);
  if ((mech.boosting || mech.dashTimer > 0) && !slots.booster.broken) {
    const fl = 16 + Math.random() * 12;
    ctx.fillStyle = bst.flame;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    const bx = mech.x - mech.facing * 28;
    ctx.moveTo(bx, torsoTop + 30);
    ctx.lineTo(bx - mech.facing * fl, torsoTop + 40);
    ctx.lineTo(bx, torsoTop + 46);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Torso + head.
  ctx.fillStyle = state.defeat ? '#4a3f46' : torso.body;
  ctx.fillRect(mech.x - torso.w / 2, torsoTop, torso.w, torso.h);
  ctx.fillStyle = torso.accent;
  ctx.fillRect(mech.x - 3, torsoTop + 8, 6, 10); // chest core
  ctx.fillStyle = '#2b3442';
  ctx.fillRect(mech.x - 9, torsoTop - 11, 18, 11); // head
  ctx.fillStyle = '#57f7ff';
  ctx.fillRect(mech.x + (mech.facing > 0 ? 1 : -7), torsoTop - 8, 6, 3); // visor

  drawArm(ctx, mech, slots.rightArm, shoulder, false);
}

function drawArm(ctx, mech, slot, shoulder, isBack) {
  const weapon = slot.part.weapon;
  const vis = slot.part.visual;
  ctx.lineCap = 'round';
  if (slot.broken) {
    // Broken arm dangles from the shoulder.
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(shoulder.x - mech.facing * 3, shoulder.y + 24);
    ctx.stroke();
    return;
  }
  const aim = mech.aim;
  const handX = shoulder.x + Math.cos(aim) * 30;
  const handY = shoulder.y + Math.sin(aim) * 30;
  const elbowX = shoulder.x + Math.cos(aim + 0.5) * 17;
  const elbowY = shoulder.y + Math.sin(aim + 0.5) * 17 + 3;
  ctx.strokeStyle = isBack ? '#5d6d80' : vis.body;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  // Weapon barrel from the hand along the aim.
  ctx.strokeStyle = vis.body;
  ctx.lineWidth = weapon.archetype === 'maul' ? 8 : 5;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(handX + Math.cos(aim) * vis.length, handY + Math.sin(aim) * vis.length);
  ctx.stroke();
  ctx.fillStyle = vis.accent;
  ctx.fillRect(handX + Math.cos(aim) * vis.length - 2, handY + Math.sin(aim) * vis.length - 2, 4, 4);
}
