// sim/body/hits.js - taking hits: a wave through the skeleton, a shove, the wreck and getting up.
import { BODY_STEP, BONES, HIT_GRAPH, HIT_SPREAD } from '../../data/rig.js';
import { CH } from './channels.js';
import { emit } from './events.js';
import { groundAt, sole } from './ground.js';
import { TAU, clamp, lerp, pt, segmentDistance, smooth, wrapPi } from './math.js';
import { createWreck, pushWreck, stepWreckParticles } from './wreck.js';

const isArm = name => name[0] === 'a' || name[0] === 'f';

// Nearest body part to the segment a-b: { joint, point, distance }, or null.
export function hitTest(body, a, b, radius = body.H * 0.03) {
  let best = null;
  for (let s = 0; s <= 6; s++) {
    const x = lerp(a.x, b.x, s / 6), y = lerp(a.y, b.y, s / 6);
    for (const [p, q, width] of BONES) {
      const r = q === 'head' ? body.len.headRadius : body.kit.widths[width] * body.H / 2;
      const distance = segmentDistance(x, y, body.pose[p], body.pose[q]) - r;
      if (distance < radius && (!best || distance < best.distance)) best = { joint: q, point: pt(x, y), distance };
    }
  }
  return best;
}

// Local hit-stop: the body holds still, its timers too.
export function freeze(body, seconds) { body.freeze = Math.max(body.freeze, seconds); }

// impulse: velocity change [units/s]. The hit enters at the nearest bone and travels joint by joint.
export function applyHit(body, impulse, point = body.pose.chest) {
  if (body.base === 'wreck') { pushWreck(body, impulse, point); return; }
  const J = { x: impulse.x / body.H, y: impulse.y / body.H }, T = body.tuning;
  body.blend = T.blendHit;
  let start = 'spine2', nearest = Infinity;
  for (const n in HIT_GRAPH) {
    const [a, b] = HIT_GRAPH[n].bone, distance = segmentDistance(point.x, point.y, body.pose[a], body.pose[b]);
    if (distance < nearest) { nearest = distance; start = n; }
  }
  if (Math.min(body.pose.hip0.y, body.pose.hip1.y) < point.y) start = 'spine1'; // the hips feel a hit to the legs
  const order = { [start]: 0 }, queue = [start];
  while (queue.length) {
    const n = queue.shift(), next = Object.keys(HIT_GRAPH).filter(m => HIT_GRAPH[m].parent === n);
    if (HIT_GRAPH[n].parent) next.push(HIT_GRAPH[n].parent);
    for (const m of next) if (!(m in order)) { order[m] = order[n] + 1; queue.push(m); }
  }
  for (const n in order) {
    const k = HIT_SPREAD.falloff ** order[n] * (order[n] ? HIT_GRAPH[n].whip : 1), t = order[n] * HIT_SPREAD.delay;
    body.hitQ.push({ n, t, J, k: k * 0.45 }, { n, t: t + BODY_STEP, J, k: k * 0.55 });
  }
  body.pushQ.push({
    dv: impulse.x * 0.8 * (1 + 0.5 * T.pushFriction * T.hitPushDur), pxV: J.x * body.facing * 0.25,
    compV: Math.hypot(impulse.x, impulse.y) * 0.25, t: 0, dur: T.hitPushDur, done: 0,
  });
  body.stepDelay = Math.max(body.stepDelay, T.hitStepDelay);
}

function spring(s, [f, zeta], limit, h) {
  const w = TAU * f;
  s.v += (-w * w * s.x - 2 * zeta * w * s.v) * h;
  s.x = clamp(s.x + s.v * h, -limit, limit);
  return s.x;
}

// Adds the travelling hits to the pose: each joint is a damped spring.
export function hitLayer(body, out, h) {
  const P = body.hitBuf, T = body.tuning;
  P.set(out);
  for (const e of body.hitQ) {
    e.t -= h;
    if (e.t > 0) continue;
    e.done = true;
    const a = out[CH[e.n]], along = e.J.x * body.facing * Math.cos(a) + e.J.y * (isArm(e.n) ? -Math.sin(a) : Math.sin(a));
    body.hitS[e.n].v += along * HIT_GRAPH[e.n].gain * e.k;
  }
  body.hitQ = body.hitQ.filter(e => !e.done);
  for (const n in body.hitS) P[CH[n]] += spring(body.hitS[n], isArm(n) ? T.hitLimb : T.hitSpine, n === 'spine1' ? 0.4 : 0.85, h);
  P[CH.px] += spring(body.hitPx, T.hitSpine, 0.12, h) * body.H;
  return P;
}

const SOCKETS = [['shoulder', 'chest'], ['hip', 'pelvis']]; // joints the wreck drives from its torso

export function knockDown(body, impulse, point = body.pose.chest) {
  if (body.base !== 'wreck') {
    body.hitQ = []; body.pushQ = []; body.stepDelay = 0; body.turnDelay = 0;
    body.turn = body.headTurn = body.turnTarget = body.lastFacing = body.facing;
    body.springs.turn.reset(body.facing); body.springs.headTurn.reset(body.facing);
    body.wreck = createWreck(body);
    body.socketT = 0;
    for (const i of [0, 1]) for (const [a, b] of SOCKETS) {
      body.sockets[a + i] = pt(body.pose[a + i].x - body.pose[b].x, body.pose[a + i].y - body.pose[b].y);
    }
    body.base = 'wreck'; body.phaseName = 'fall'; body.airY = 0; body.vy = 0;
    body.moveV = body.pushV = body.moveTarget = 0;
    emit(body, 'knockdown');
  }
  pushWreck(body, impulse, point);
}

export function stepWreck(body, h) {
  stepWreckParticles(body, h);
  const { pose: J, len: L, facing: s } = body, parts = body.wreck.p;
  body.socketT = Math.min(1, body.socketT + h / 0.25);
  const k = 1 - smooth(0, 1, body.socketT);
  for (const n in parts) { J[n].x = parts[n].x; J[n].y = parts[n].y; }
  for (const i of [0, 1]) for (const [a, b] of SOCKETS) {
    const o = body.sockets[a + i];
    J[a + i].x = J[b].x + o.x * k; J[a + i].y = J[b].y + o.y * k;
  }
  for (const i of [0, 1]) { // rigid feet: heel and toes follow from the ankle-to-ball direction
    const a = J['ankle' + i], ball = J['toe' + i], heel = J['heel' + i], tip = J['tiptoe' + i];
    const w = Math.atan2(ball.y - a.y, (ball.x - a.x) * s) - Math.atan2(L.ankle, L.foot), c = Math.cos(w), q = Math.sin(w);
    heel.x = a.x + (-L.heel * c - L.ankle * q) * s; heel.y = a.y - L.heel * q + L.ankle * c;
    tip.x = ball.x + L.toes * c * s; tip.y = ball.y + L.toes * q;
    for (const z of [heel, tip]) z.y = Math.min(z.y, sole(body, z.x));
  }
  body.x = J.pelvis.x;
  body.phaseName = body.wreck.still > 0.2 ? 'rest' : 'fall';
  J.tip.x = J.hand0.x; J.tip.y = J.hand0.y;
}

// Reads the pose channels back from the joints, so that getting up starts from how the wreck lies.
function readPose(body) {
  const { pose: J, facing: s, out } = body;
  const up = (a, b) => Math.atan2((J[b].x - J[a].x) * s, -(J[b].y - J[a].y));
  const down = (a, b) => Math.atan2((J[b].x - J[a].x) * s, J[b].y - J[a].y);
  body.x = J.pelvis.x; body.groundY = groundAt(body, body.x);
  out[CH.px] = 0; out[CH.hip] = body.groundY - J.pelvis.y;
  out[CH.spine1] = up('pelvis', 'mid'); out[CH.spine2] = up('mid', 'chest'); out[CH.neck] = up('chest', 'neck'); out[CH.head] = up('neck', 'head');
  for (const i of [0, 1]) { out[CH['arm' + i]] = down('shoulder' + i, 'elbow' + i); out[CH['fore' + i]] = down('elbow' + i, 'hand' + i); }
  const unwind = (c, near) => { out[c] = near + wrapPi(out[c] - near); };
  unwind(CH.spine2, out[CH.spine1]); unwind(CH.neck, out[CH.spine2]); unwind(CH.head, out[CH.neck]);
  for (const i of [0, 1]) { unwind(CH['arm' + i], 0.95 - out[CH.spine2]); unwind(CH['fore' + i], out[CH['arm' + i]] + 1.27); }
  out[CH.squash] = 1; out[CH.twist] = 0;
  body.outV.fill(0);
}

export function getUp(body) {
  if (body.base !== 'wreck') return false;
  const { pose: J, facing: s, len: L } = body;
  body.drive.feetY = groundAt(body, body.x);
  readPose(body);
  body.feet.forEach((f, i) => {
    const a = J['ankle' + i], t = J['toe' + i];
    Object.assign(f, { state: 'plant', cx: t.x, x: t.x, y: t.y, ax: a.x, ay: a.y, turn: s, load: 0, toe: 0, free: false, lying: true, wait: i ? 0 : 0.22 });
    f.pitch = wrapPi(Math.atan2(t.y - a.y, -(a.x - t.x) * s) - Math.atan2(L.ankle, L.foot));
  });
  for (const k in body.hitS) body.hitS[k].x = body.hitS[k].v = 0;
  body.hitPx.x = body.hitPx.v = 0; body.hitQ = []; body.comp = body.compV = 0;
  body.clocked = false; body.moveTarget = 0; body.reachW = 0;
  body.springs.lean.reset(0); body.springs.head.reset(0); body.springs.hip.reset(L.leg * 0.95 + L.ankle);
  Object.assign(body, { wreck: null, base: 'getup', phaseName: 'gather', phaseT: 0, blend: body.tuning.blendGetUp });
  body.supportX = body.x + s * body.H * 0.20; // the hand pushes off the ground here
  return true;
}
