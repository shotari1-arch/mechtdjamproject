// render/mechRig.js - analytic 2-bone IK (law of cosines, no iterative solvers).
// Input: hip point, foot target, L1, L2, bendDir (1 heavy/human, -1 avian).
// Procedural step ellipse driven by mech.vx; landing: hip impulse on a damped spring + HEAVY_LAND event.
// Broken legs: lower hip, one leg's step shortened by 50%. Parts are drawn from data (silhouette + color, no text labels).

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
  return {
    footL: { x: 0, y: 0, stepT: 1, fromX: 0, fromY: 0, toX: 0, toY: 0 },
    footR: { x: 0, y: 0, stepT: 1, fromX: 0, fromY: 0, toX: 0, toY: 0 },
    springOff: 0, springVel: 0, init: false,
  };
}

const STEP_LEN = 30;
const STEP_TIME = 0.15; // at the medium-build gait rate (0.86 strides/s)

function updateFoot(foot, plantX, plantY, dt, stepScale, stepTime, stepArc) {
  const dx = plantX - foot.x, dy = plantY - foot.y;
  if (foot.stepT >= 1 && Math.hypot(dx, dy) > STEP_LEN * stepScale) {
    foot.stepT = 0;
    foot.fromX = foot.x; foot.fromY = foot.y;
    foot.toX = plantX; foot.toY = plantY;
  }
  if (foot.stepT < 1) {
    foot.stepT = Math.min(1, foot.stepT + dt / stepTime);
    const t = foot.stepT;
    foot.x = foot.fromX + (foot.toX - foot.fromX) * t;
    foot.y = foot.fromY + (foot.toY - foot.fromY) * t - Math.sin(t * Math.PI) * stepArc;
  } else {
    foot.x = plantX; foot.y = plantY;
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

// drawMech(ctx, rig, state, events, dt, groundAt) - groundAt(x) returns the surface Y at world x.
export function drawMech(ctx, rig, state, events, dt, groundAt) {
  const mech = state.mech;
  if (!mech) return;
  const slots = mech.slots;
  const legsBroken = slots.legs.broken;
  const vis = slots.legs.part.visual;
  const L1 = vis.upperLen, L2 = vis.lowerLen;
  const hipH = legsBroken ? 42 : 52;

  // Landing spring: LAND events kick a damped spring under the hip.
  // Kick strength follows the mass-class hip bend (0.17 / 0.20 / 0.24 H by class).
  const bendK = (mech.landBend || 0.20) / 0.20;
  for (const ev of events) {
    if (ev.type === 'LAND') rig.springVel += Math.min(ev.vy, 1000) * 0.014 * bendK;
    if (ev.type === 'HEAVY_LAND') rig.springVel += 9 * bendK;
  }
  const acc = -170 * rig.springOff - 13 * rig.springVel;
  rig.springVel += acc * dt;
  rig.springOff += rig.springVel * dt;
  if (rig.springOff > 16) rig.springOff = 16;

  const hip = { x: mech.x, y: mech.y - hipH + rig.springOff };
  if (!rig.init) {
    rig.footL.x = mech.x - 12; rig.footL.y = mech.y;
    rig.footR.x = mech.x + 12; rig.footR.y = mech.y;
    rig.init = true;
  }

  // Foot plants: lead with velocity; in the air, tuck under the hip.
  const lead = mech.vx * 0.24;
  let plantL, plantR;
  if (mech.grounded) {
    const lx = mech.x - 11 + lead, rx = mech.x + 13 + lead;
    plantL = { x: lx, y: groundAt(lx) };
    plantR = { x: rx, y: groundAt(rx) };
  } else {
    plantL = { x: mech.x - 13 + lead * 0.4, y: hip.y + hipH - 8 };
    plantR = { x: mech.x + 15 + lead * 0.4, y: hip.y + hipH - 16 };
  }
  // Gait rate comes from the mech's mass (sim/mech.js gaitHzForMass):
  // heavier builds step slower and lower, light builds quicker and higher.
  const gait = mech.gaitHz || 0.86;
  const stepTime = STEP_TIME * (0.86 / gait);
  const stepArc = 11 * (gait / 0.86);
  // Broken legs: the right leg's step is shortened by 50% (the limp).
  updateFoot(rig.footL, plantL.x, plantL.y, dt, 1, stepTime, stepArc);
  updateFoot(rig.footR, plantR.x, plantR.y, dt, legsBroken ? 0.5 : 1, stepTime, stepArc);
  if (!mech.grounded) { rig.footL.x = plantL.x; rig.footL.y = plantL.y; rig.footR.x = plantR.x; rig.footR.y = plantR.y; }

  const bend = mech.facing; // knees bend toward the facing direction
  const kneeL = solveKnee(hip, rig.footL, L1, L2, bend);
  const kneeR = solveKnee(hip, rig.footR, L1, L2, bend);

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
