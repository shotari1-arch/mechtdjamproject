// render/enemyPoses.js - the bodies of the elites as capsules, in game pixels. Only reads the enemy.
// Every pose faces right with the feet at y = 0; `draw(a, b, radiusA, radiusB, material)` mirrors and turns it.
import { ENEMIES } from '../data/enemies.js';
import { solveTwoBone } from '../sim/body/ik.js';
import { TAU, clamp, lerp } from './pixel/palette.js';
import { ARMOR, BRASS, DARK, GLOW, JOINT, METAL, PLATE, RUBBER, WHITE } from './pixel/materials.js';
import { PER_STREET } from './space.js';

// A walking leg: the foot is on the ground for half of the stride and swings forward in the other half.
function leg(draw, hip, phase, stride, lift, l, r, bend, material, moving) {
  const p = phase - Math.floor(phase), ground = p < 0.5, u = ground ? p * 2 : (p - 0.5) * 2;
  const foot = moving ? { x: hip.x + stride * (ground ? 0.5 - u : u - 0.5), y: ground ? 0 : -Math.sin(u * Math.PI) * lift } : { x: hip.x + (p > 0.5 ? 0.2 : -0.2) * stride, y: 0 };
  const ankle = { x: foot.x - 2, y: foot.y - r }, knee = solveTwoBone(hip, ankle, l, l, bend).mid;
  draw(hip, knee, r * 1.25, r, material); draw(knee, ankle, r, r * 0.8, material); draw(ankle, { x: foot.x + r * 1.6, y: foot.y - r * 0.6 }, r * 0.8, r * 0.55, JOINT);
}

// tag(id): what follows belongs to this part. lost: a part drawn although it is gone.
const owns = (e, lost) => id => { const p = e.parts.find(q => q.id === id); return id === lost || !p.broken; };
const isLeg = id => id === 'leftLeg' || id === 'rightLeg';
// How far the body has come down on its stumps; a leg that just comes off is still drawn standing.
const sunk = (e, lost) => (isLeg(lost) ? 0 : e.sunk * PER_STREET);
const stump = (draw, hip) => draw(hip, { x: hip.x + 1, y: hip.y + 7 }, 6, 4, JOINT);

function poseMauler(draw, e, phase, tag, lost) {
  const has = owns(e, lost), drop = sunk(e, lost), moving = e.state === 'hunt' && Math.abs(e.vx) > 5;
  const T = ENEMIES.mauler, maul = e.arm === 'rightArm' ? 0 : 1, raise = e.state === 'telegraph' ? clamp(e.stateT / T.telegraphTime * 1.6, 0, 1) : 0, strike = e.state === 'attack' ? clamp(e.stateT / T.attackTime * 2, 0, 1) : 0, lean = strike * 9 - raise * 6;
  const bob = drop + (moving ? Math.sin(phase * TAU * 2) * 1.8 : Math.sin(e.seed + phase * 3) * 0.6);
  const hip = { x: -2, y: -42 + drop * 0.5 + bob * 0.5 }, chest = { x: 3 + lean * 0.5, y: -66 + bob }, head = { x: 15 + lean, y: -82 + bob }, back = { x: -14 + lean * 0.5, y: -72 + bob };
  const far = { x: chest.x - 4, y: chest.y - 4 }, farHand = { x: chest.x + 16 + Math.sin(phase * TAU) * 6, y: chest.y + 34 };
  const claws = e.arm === 'rightArm' ? raise * 20 - strike * 6 : 0; // the far arm strikes with its claws
  tag('rightArm');
  if (has('rightArm')) {
    const elbow = { x: far.x + 8 + claws * 0.4, y: far.y + 18 - claws * 0.7 }, hand = { x: farHand.x + 4 + strike * 14, y: farHand.y - claws * 1.6 };
    draw(far, elbow, 6, 5, DARK); draw(elbow, hand, 5, 4.4, METAL);
    for (const k of [-4, 0, 4]) draw({ x: hand.x + 2, y: hand.y + k }, { x: hand.x + 11, y: hand.y + k * 1.5 }, 2, 1.2, BRASS);
  }
  for (const [id, k, width, material] of [['rightLeg', 0.5, 6, DARK], ['leftLeg', 0, 6.6, ARMOR]]) {
    tag(id);
    if (has(id)) leg(draw, hip, phase + k, 38, 9, 22, width, 1, material, moving); else { tag('chest'); stump(draw, { x: hip.x + (k ? -5 : 5), y: hip.y }); }
  }
  tag('chest');
  if (!has('rightArm')) draw(far, { x: far.x + 3, y: far.y + 6 }, 5, 3, JOINT);
  draw(back, { x: back.x - 2, y: back.y + 18 }, 7, 6, JOINT); draw(hip, chest, 12, 17, ARMOR); draw({ x: chest.x - 10, y: chest.y - 12 }, { x: chest.x + 8, y: chest.y - 13 }, 6, 6, PLATE);
  draw({ x: chest.x + 5, y: chest.y + 4 }, { x: chest.x + 6, y: chest.y + 5 }, 7, 7, JOINT); draw({ x: chest.x + 6, y: chest.y + 4 }, { x: chest.x + 7, y: chest.y + 5 }, 4.4, 4.4, GLOW);
  if (has('head')) {
    tag('head'); draw({ x: head.x - 6, y: head.y + 6 }, head, 6, 8, ARMOR); draw({ x: head.x - 1, y: head.y + 7 }, { x: head.x + 9, y: head.y + 8 }, 4, 3, METAL);
    draw({ x: head.x + 4, y: head.y - 2 }, { x: head.x + 6, y: head.y - 2 }, 1.7, 1.7, GLOW);
  } else draw({ x: head.x - 8, y: head.y + 11 }, { x: head.x - 5, y: head.y + 7 }, 5, 3, JOINT);
  tag(has('leftArm') ? 'leftArm' : 'chest'); if (!has('leftArm')) { draw({ x: chest.x - 2, y: chest.y - 6 }, { x: chest.x, y: chest.y }, 6, 4, JOINT); return; }
  // The maul hangs low, goes up behind the head on a telegraph and comes down in front on the attack.
  const idle = { a: 0.75, l: 36 }, angle = lerp(lerp(idle.a, -2.1, raise * maul), 0.15, strike * maul), shoulder = { x: chest.x - 2, y: chest.y - 6 };
  const from = e.state === 'attack' && maul ? lerp(-2.1, 0.35, strike) : angle, fist = { x: shoulder.x + Math.cos(from) * idle.l, y: shoulder.y + Math.sin(from) * idle.l }, elbow = solveTwoBone(shoulder, fist, 20, 20, -1).mid;
  draw(shoulder, elbow, 8, 6.5, ARMOR); draw(elbow, fist, 6.5, 6, METAL);
  const nx = -Math.sin(from) * 11, ny = Math.cos(from) * 11; // the hammer head lies across the forearm
  draw({ x: fist.x + nx, y: fist.y + ny }, { x: fist.x - nx, y: fist.y - ny }, 8, 8, METAL); draw({ x: fist.x + nx * 0.5, y: fist.y + ny * 0.5 }, { x: fist.x - nx * 0.5, y: fist.y - ny * 0.5 }, 8.6, 8.6, BRASS);
}

// Squat, on reverse-joint legs, with a gun for an arm and a plasma coil on its back. Both turn with its aim.
function poseGunner(draw, e, phase, tag, lost) {
  const has = owns(e, lost), drop = sunk(e, lost), moving = e.state === 'hunt' && Math.abs(e.vx) > 5;
  const T = ENEMIES.gunner, busy = id => e.gun && e.gun.part === id, kick = e.state === 'attack' ? 1 - clamp(e.stateT / T.attackTime, 0, 1) : 0, charge = e.state === 'telegraph' ? clamp(e.stateT / T.telegraphTime, 0, 1) : 0;
  const bob = drop + (moving ? Math.sin(phase * TAU * 2) * 1.6 : Math.sin(e.seed + phase * 3) * 0.5), crouch = charge * 3;
  const hip = { x: -5, y: -44 + drop * 0.5 + bob * 0.5 + crouch }, chest = { x: 1 - kick * 4, y: -66 + bob + crouch }, head = { x: 17 - kick * 4, y: -76 + bob + crouch };
  // The aim as this pose sees it; a gun that is not in use points a little down.
  const aim = e.aim === undefined ? 0.2 : Math.atan2(Math.sin(e.aim), Math.cos(e.aim) * (e.facing < 0 ? -1 : 1));
  const gun = id => { const q = T.shots.find(k => k.part === id), a = busy(id) ? aim : aim * 0.4 + 0.25, back = busy(id) ? kick * 9 : 0, x = q.pivot[0] * PER_STREET - Math.cos(a) * back, y = q.pivot[1] * PER_STREET + drop - Math.sin(a) * back; return (d, n = 0) => ({ x: x + Math.cos(a) * d - Math.sin(a) * n, y: y + Math.sin(a) * d + Math.cos(a) * n }); };
  const stride = moving ? 34 : 72;
  const limb = (id, at, k, width, material) => { tag(id); if (has(id)) leg(draw, at, phase + k, stride, 8, 24, width, -1, material, moving); else { tag('chest'); stump(draw, at); } };
  limb('rightLeg', { x: hip.x + 4, y: hip.y }, 0.5, 6, DARK);
  tag(has('rightArm') ? 'rightArm' : 'chest');
  const c = gun('rightArm');
  if (has('rightArm')) {
    draw({ x: chest.x - 10, y: chest.y - 10 }, c(0), 5, 5, JOINT); draw(c(-9), c(20), 7, 6, METAL); draw(c(-9), c(-3), 8, 8, ARMOR);
    for (const k of [3, 10, 17]) draw(c(k, -5), c(k, 5), 2.6, 2.6, BRASS);
    draw(c(24), c(30), 3.4 + (busy('rightArm') ? charge * 2 : 0), 3, WHITE);
  } else draw({ x: chest.x - 10, y: chest.y - 10 }, { x: chest.x - 12, y: chest.y - 17 }, 5, 3, JOINT);
  tag('chest');
  draw(hip, { x: chest.x - 2, y: chest.y + 6 }, 11, 14, DARK); draw({ x: chest.x - 9, y: chest.y }, { x: chest.x + 7, y: chest.y - 1 }, 14, 13, ARMOR);
  draw({ x: chest.x - 14, y: chest.y - 9 }, { x: chest.x + 5, y: chest.y - 12 }, 4.5, 4.5, PLATE);
  if (has('head')) tag('head'); else draw({ x: head.x - 9, y: head.y + 9 }, { x: head.x - 5, y: head.y + 7 }, 5, 3, JOINT);
  if (has('head')) { draw({ x: head.x - 7, y: head.y + 5 }, head, 6, 6.5, ARMOR); draw({ x: head.x + 3, y: head.y - 1 }, { x: head.x + 7, y: head.y - 1 }, 3, 2.6, DARK); draw({ x: head.x + 7, y: head.y - 1 }, { x: head.x + 8, y: head.y - 1 }, 1.9, 1.9, GLOW); }
  limb('leftLeg', hip, 0, 7, ARMOR); tag('chest'); draw({ x: hip.x - 1, y: hip.y }, { x: hip.x + 1, y: hip.y }, 8, 8, JOINT);
  draw({ x: chest.x - 7, y: chest.y + 5 }, { x: chest.x - 6, y: chest.y + 5 }, 6.4, 6.4, JOINT); draw({ x: chest.x - 7, y: chest.y + 5 }, { x: chest.x - 6, y: chest.y + 5 }, 3.8, 3.8, GLOW);
  tag(has('leftArm') ? 'leftArm' : 'chest');
  const g = gun('leftArm');
  if (!has('leftArm')) { draw({ x: chest.x + 2, y: chest.y }, { x: chest.x + 6, y: chest.y + 5 }, 6, 4, JOINT); return; }
  draw({ x: chest.x, y: chest.y - 2 }, g(0), 7, 7, JOINT); draw(g(-6), g(18), 9, 8, ARMOR); draw(g(-4, -7), g(14, -7), 3, 3, PLATE); draw(g(2, 8), g(10, 9), 5, 5, RUBBER);
  draw(g(18), g(46), 4.4, 4, METAL); draw(g(26), g(30), 5.6, 5.6, BRASS); draw(g(46), g(52), 6, 6, DARK);
  if (busy('leftArm') && charge > 0) draw(g(53), g(54), 1.5 + charge * 2.5, 1.5 + charge * 2, GLOW);
}
export const POSES = { mauler: poseMauler, gunner: poseGunner };
