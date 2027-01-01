// sim/body/solve.js - pose channels to joint positions: servos, leg IK, arms, the aimed cannon.
import { LAUNCHER } from '../../data/kits.js';
import { CH, VEC, VI } from './channels.js';
import { fromAnkle, footOffset, lift } from './foot.js';
import { groundAt, sole } from './ground.js';
import { solveFabrik, solveTwoBone } from './ik.js';
import { clamp, lerp, pt, smooth, softPos, wrapPi } from './math.js';
import { Servo } from './springs.js';
import { airborne, operational } from './status.js';

const put = (joint, x, y) => { joint.x = x; joint.y = y; };

// Bone directions; every joint except the shoulder offsets turns through a servo.
function directions(body, P, h) {
  const V = body.vec, servo = body.style.servo;
  const set = (k, x, y) => { V[VI[k]] = x; V[VI[k] + 1] = y; };
  for (const [k, c] of [['sp1', 'spine1'], ['sp2', 'spine2'], ['nk', 'neck'], ['hd', 'head']]) set(k, Math.sin(P[CH[c]]), -Math.cos(P[CH[c]]));
  const shoulders = body.shoulderSwing + P[CH.twist] * 0.052, hips = body.hipTwist * 0.018 + P[CH.twist] * 0.018;
  for (const i of [0, 1]) {
    const upper = P[CH['arm' + i]], fore = P[CH['fore' + i]];
    set('so' + i, i ? -shoulders : shoulders, 0); set('ho' + i, i ? -hips : hips, 0);
    set('ua' + i, Math.sin(upper), Math.cos(upper)); set('fa' + i, Math.sin(fore), Math.cos(fore));
  }
  for (const k of VEC) {
    const i = VI[k], length = Math.hypot(V[i], V[i + 1]);
    if (k.startsWith('so') || k.startsWith('ho') || length < 0.05) continue;
    const S = body.servos[k] || (body.servos[k] = new Servo()), slow = k[0] === 's' ? 0.55 : k === 'hd' ? 0.8 : 1;
    const angle = S.update(h, Math.atan2(V[i], V[i + 1]), { speed: servo.speed * slow, accel: servo.accel * slow, dead: servo.dead, ring: servo.ring });
    V[i] = Math.sin(angle) * length; V[i + 1] = Math.cos(angle) * length;
  }
  return V;
}

// How far the hips must sink so that both legs reach their feet. Also re-steps a foot out of reach.
function hipDrop(body, hip, h) {
  const { H, len: L, feet } = body, crouching = body.phaseName === 'crouch';
  const give = crouching ? 1 - smooth(0.30, 0.98, body.phaseT / body.tuning.jumpCrouch) : 1;
  let drop = 0;
  feet.forEach((f, i) => {
    if (body.phaseName === 'air' || f.lying) { f.curDrop = 0; return; }
    const R = L.leg * 0.9992, { x, y } = hip(i), dx = clamp(Math.abs(x - f.ax), 0, R * 0.98), need = f.ay - Math.sqrt(R * R - dx * dx) - y;
    if (f.state === 'swing') {
      f.liftT += h;
      const landing = smooth(0.28, 0.96, f.s) * give, release = f.liftDrop * (1 - smooth(0, 0.24, f.liftT)) * give;
      f.curDrop = Math.max(release, softPos(need, 0.026 * H) * landing);
      const over = Math.hypot(f.ax - x, f.ay - y) / (L.leg * 0.988);
      if (over > 1) { // the swinging foot stays within the leg's length
        const k = lerp(1, 1 / over, 1 - landing);
        f.ax = x + (f.ax - x) * k; f.ay = Math.min(y + (f.ay - y) * k, f.ay + 0.02 * H);
        fromAnkle(body, f);
      }
    } else f.curDrop = softPos(need, 0.026 * H) * give;
    drop = Math.max(drop, f.curDrop);
    const tooFar = need > 0.20 * H || (need > 0.12 * H && feet[1 - i].state === 'plant');
    if (f.state === 'plant' && body.base !== 'getup' && tooFar) lift(body, f, 0, 0.20);
  });
  return Math.min(drop, 0.30 * H);
}

function solveLeg(body, i, hipPoint) {
  const { pose: J, len: L, turn: t } = body, f = body.feet[i], ankle = pt(f.ax, f.ay), knee = body.style.knee;
  put(J['hip' + i], hipPoint.x, hipPoint.y);
  const leg = bend => solveTwoBone(J['hip' + i], ankle, L.thigh, L.shin, bend);
  let r = leg(t * knee);
  const floor = sole(body, r.mid.x);
  if (r.mid.y > floor) { const flat = leg(0).mid.y; r = leg(t * knee * clamp((floor - flat) / (r.mid.y - flat || 1), 0, 1)); }
  const shift = body.kneeShift[i]; // after a change of legs the knee glides over to its new side
  if (body.kneeSwap) put(shift, body.prev['knee' + i].x - r.mid.x, body.prev['knee' + i].y - r.mid.y);
  shift.x *= 0.86; shift.y *= 0.86;
  put(J['knee' + i], r.mid.x + shift.x, r.mid.y + shift.y);
  put(J['ankle' + i], r.end.x, r.end.y);
  put(J['toe' + i], f.x, f.y);
  const heel = footOffset(f, -L.heel, -L.ankle);
  put(J['heel' + i], f.ax + heel.x, Math.min(f.ay + heel.y, sole(body, f.ax)));
  let tx = f.x + Math.cos(f.toe) * L.toes * f.turn, ty = f.y + Math.sin(f.toe) * L.toes;
  const toeFloor = sole(body, tx);
  if (ty > toeFloor) {
    ty = toeFloor;
    const dy = clamp((ty - f.y) / Math.max(1e-4, L.toes), -1, 1);
    tx = f.x + Math.sqrt(Math.max(0, 1 - dy * dy)) * L.toes * f.turn;
  }
  put(J['tiptoe' + i], tx, ty);
}

// Ankle velocities, handed to the next swing.
function trackFeet(body, h) {
  const H = body.H;
  for (const f of body.feet) {
    if (body.fresh || (f.state === 'plant' && f.gliding)) f.vx = f.vy = 0;
    else {
      f.vx = clamp((f.ax - f.px) / h, -9 * H, 9 * H); f.vy = clamp((f.ay - f.py) / h, -9 * H, 9 * H);
      if (f.state !== 'plant') f.vp = clamp((f.pitch - f.pp) / h, -22, 22);
    }
    f.px = f.ax; f.py = f.ay; f.pp = f.pitch;
  }
}

export function solve(body, P, h) {
  const { pose: J, len: L, H, turn: t } = body, V = directions(body, P, h), depth = Math.sqrt(Math.max(0, 1 - t * t));
  const px = body.x + P[CH.px] * t;
  let py = body.groundY - P[CH.hip] - body.airY;
  const hip = i => pt(px + V[VI['ho' + i]] * H * t + (i ? -1 : 1) * depth * L.hipHalf, py + V[VI['ho' + i] + 1] * H);
  py += hipDrop(body, hip, h);
  py = Math.min(py, groundAt(body, px) - 0.04 * H);
  put(J.pelvis, px, py);
  const q = P[CH.squash], ht = body.headTurn;
  let x = px, y = py;
  for (const [j, k, length, turn] of [['mid', 'sp1', L.spineLow * q, t], ['chest', 'sp2', L.spineHigh * q, t], ['neck', 'nk', L.neck, lerp(t, ht, 0.35)], ['head', 'hd', L.headRadius, ht]]) {
    x += V[VI[k]] * length * turn; y += V[VI[k] + 1] * length;
    put(J[j], x, y);
  }
  for (const i of [0, 1]) solveLeg(body, i, hip(i));
  body.kneeSwap = false;
  trackFeet(body, h);
  const { gun } = body.kit;
  for (const i of [0, 1]) {
    const so = VI['so' + i], ua = VI['ua' + i], fa = VI['fa' + i], S = J['shoulder' + i], E = J['elbow' + i];
    put(S, J.chest.x + V[so] * H * t + (i ? -1 : 1) * depth * L.shoulderHalf + (i ? 0 : gun.x * H * t), J.chest.y + V[so + 1] * H + (i ? 0 : gun.y * H));
    put(E, S.x + V[ua] * L.upperArm * t, S.y + V[ua + 1] * L.upperArm);
    put(J['hand' + i], E.x + V[fa] * L.foreArm * t, E.y + V[fa + 1] * L.foreArm);
  }
  for (const i of [0, 1]) { // hands do not go through the ground
    const hand = J['hand' + i], floor = sole(body, hand.x);
    if (hand.y <= floor) continue;
    const r = solveTwoBone(J['shoulder' + i], pt(hand.x, floor), L.upperArm, L.foreArm, -t);
    put(J['elbow' + i], r.mid.x, r.mid.y); put(hand, r.end.x, r.end.y);
  }
  put(J.tip, J.hand0.x, J.hand0.y);
  pushOffGround(body, h);
  aimCannon(body, h);
  blendPlume(body, h);
}

// While getting up the free hand finds the ground and the torso follows it part of the way.
function pushOffGround(body, h) {
  const { pose: J, len: L } = body, u = body.phaseT / body.tuning.getUpTime;
  const active = body.base === 'getup' && u > 0.10 && u < 0.58;
  body.reachW += ((active ? 1 : 0) - body.reachW) * (1 - Math.exp(-9 * h));
  if (active) body.reachGoal = pt(body.supportX, groundAt(body, body.supportX) - L.sole);
  if (body.reachW <= 0.01 || !body.reachGoal) return;
  const goal = body.reachGoal, w = smooth(0, 1, body.reachW), seg = Math.hypot(J.chest.x - J.mid.x, J.chest.y - J.mid.y) || 1;
  const c0 = { ...J.chest }, chain = [{ ...J.mid }, { ...J.chest }, { ...J.elbow1 }, { ...J.hand1 }];
  solveFabrik(chain, [seg, L.upperArm, L.foreArm], pt(lerp(J.hand1.x, goal.x, w), lerp(J.hand1.y, goal.y, w)), 10);
  const angle = q => Math.atan2(q.x - J.mid.x, q.y - J.mid.y), a0 = angle(c0);
  const a1 = a0 + clamp(wrapPi(angle(chain[1]) - a0) * 0.5, -0.35, 0.35) * w;
  const dx = J.mid.x + Math.sin(a1) * seg - c0.x, dy = J.mid.y + Math.cos(a1) * seg - c0.y;
  for (const j of ['chest', 'neck', 'head', 'shoulder0', 'elbow0', 'hand0', 'shoulder1', 'tip']) put(J[j], J[j].x + dx, J[j].y + dy);
  const r = solveTwoBone(J.shoulder1, chain[3], L.upperArm, L.foreArm, -body.turn);
  put(J.elbow1, lerp(J.elbow1.x + dx, r.mid.x, w), lerp(J.elbow1.y + dy, r.mid.y, w));
  put(J.hand1, r.end.x, r.end.y);
}

// The left arm. swing: what a melee weapon adds to the aim (sim/melee.js). A servo turns it to the target, a two-bone solve places it, the recoil pulls it in.
function aimCannon(body, h) {
  const { pose: J, len: L, H, turn: t, drive: d } = body, m = body.kit.massRatio, S = J.shoulder0, c = d.target;
  d.aimWeight += ((c && operational(body) ? 1 : 0) - d.aimWeight) * (1 - Math.exp(-8 * h));
  d.kickV += (-900 * d.kick - 38 * d.kickV) * h;
  d.kick = clamp(d.kick + d.kickV * h, -.2, 1);
  const goal = c ? clamp(Math.atan2(c.y - S.y, Math.max(20, Math.abs(c.x - S.x))), -1.30, 1.05) : d.aimAngle;
  const a = d.aimAngle = d.aimServo.update(h, goal, { speed: 7 / m ** .4, accel: 90 / m ** .5, dead: .004, ring: .012 });
  const at = a + d.swing.angle, dx = Math.cos(at) * t, dy = Math.sin(at), reach = (L.upperArm + L.foreArm) * (.84 + d.swing.reach - .30 * Math.max(0, d.kick)), w = smooth(0, 1, d.aimWeight);
  const r = solveTwoBone(S, pt(S.x + dx * reach, S.y + dy * reach + .035 * H), L.upperArm, L.foreArm, -t);
  const E = J.elbow0, hand = J.hand0;
  put(E, lerp(E.x, r.mid.x, w), lerp(E.y, r.mid.y, w));
  const hx = lerp(hand.x, r.end.x, w) - E.x, hy = lerp(hand.y, r.end.y, w) - E.y;
  const keep = Math.min(1, L.foreArm * Math.max(.2, Math.abs(t)) / (Math.hypot(hx, hy) || 1)); // the bone keeps its length while blending
  if (w > .98) put(hand, r.end.x, r.end.y); else put(hand, E.x + hx * keep, E.y + hy * keep);
  const lx = lerp(hx, dx * 40, w), ly = lerp(hy, dy * 40, w), n = Math.hypot(lx, ly) || 1, barrel = body.kit.gun.barrel * H;
  put(J.tip, hand.x + lx / n * barrel, hand.y + ly / n * barrel);
}

// Direction and strength of the exhaust: against the acceleration the thrusters give.
function blendPlume(body, h) {
  const d = body.drive, k = 1 - Math.exp(-20 * h);
  const ax = d.dash ? d.dash.dir * 1.25 : airborne(body) ? clamp((body.moveTarget - body.moveV) / body.H * .7, -.6, .6) : 0;
  d.plumeX += (-ax - d.plumeX) * k;
  d.plumeY += (d.thrust * (d.dash ? .35 : 1) - d.plumeY) * k;
  d.power += (Math.min(1.25, Math.hypot(ax, d.thrust)) - d.power) * k;
  d.hatch += ((d.salvo > 0 || d.rocketCd > LAUNCHER.reload - .7 ? 1 : 0) - d.hatch) * (1 - Math.exp(-14 * h));
}
