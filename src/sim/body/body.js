// sim/body/body.js - the animated mech body: creation, change of parts and the fixed step.
// The body is plain data plus small spring objects. `world` answers for the surroundings:
//   surface(x, yMin) -> y of the highest place to stand that is not above yMin,
//   solid(x, y) -> cell or null,
//   hurt(cell, damage, vx, vy) -> true when the cell breaks; vx, vy: speed given to its debris.
import { BODY_HEIGHT, ENERGY } from '../../data/kits.js';
import { BODY_STEP, HIT_GRAPH, JOINTS } from '../../data/rig.js';
import { CHANNELS, VEC } from './channels.js';
import { noBlow, stepDrive } from './drive.js';
import { gaitAt, stepFeet } from './feet.js';
import { stepJump } from './flight.js';
import { airFeet, fromContact, homeX } from './foot.js';
import { groundAt, sole } from './ground.js';
import { hitLayer, stepWreck } from './hits.js';
import { assembleKit } from './kit.js';
import { lerp, pt } from './math.js';
import { inertialize, targetPose } from './pose.js';
import { stepRoot } from './root.js';
import { solve } from './solve.js';
import { Glide, Inertializer, SecondOrder, Servo } from './springs.js';
import { stepSalvo } from './weapons.js';

const joints = () => Object.fromEntries(JOINTS.map(j => [j, pt()]));

export function createBody({ kit, x = 0, facing = 1, world }) {
  const body = {
    H: BODY_HEIGHT, world, facing, events: [],
    orders: { move: 0, up: false, down: false }, legs: [true, true], // which of them still carry it
    gain: { speed: 1, regen: 1, fireRate: 1, reload: 1, dashCost: 1 }, // multipliers set from outside, see sim/cores.js
    pose: joints(), prev: joints(),
  };
  setKit(body, kit);
  teleport(body, x);
  return body;
}

function setKit(body, spec) {
  const kit = body.kit = assembleKit(spec), L = body.len = {}, H = body.H;
  Object.assign(body, { style: kit.style, stance: kit.stance, tuning: kit.tuning });
  for (const k in kit.bones) L[k] = kit.bones[k] * H;
  L.leg = L.thigh + L.shin;
  L.footBone = Math.hypot(L.foot, L.ankle);
  L.solid = L.foot + L.heel;            // heel to ball
  L.sole = kit.widths.foot * H / 2;
}

// Swaps parts on a live mech: same skeleton state, new bones and mass.
export function applyKit(body, spec) {
  const knee = body.style.knee;
  setKit(body, spec);
  if (knee !== body.style.knee) body.kneeSwap = true;
  for (const f of body.feet) if (f.state === 'plant') fromContact(body, f);
  if (!body.wreck) snapshot(body);
}

const follower = (spring, x = 0) => new SecondOrder(spring[0], spring[1], spring[2], x);
const still = () => ({ x: 0, v: 0 });

function createDrive(feetY) {
  return {
    energy: ENERGY.max, regenDelay: 0, overheat: 0, dash: null, dashCd: 0, hover: false, hoverY: 0,
    feetY, thrust: 0, plumeX: 0, plumeY: 0, power: 0, slide: 0, landing: null,
    leanSpring: follower([2.6, .62, .2]), legDrag: follower([2.0, .5, 0]), reachOut: follower([2.4, .7, 0]),
    target: null, aimWeight: 0, aimServo: new Servo(), aimAngle: 0, kick: 0, kickV: 0,
    swing: { ...noBlow }, commit: null, cannonCd: 0, cannonReload: 1, rocketCd: 0, salvo: 0, salvoT: 0, hatch: 0,
  };
}

function createFoot(body, i) {
  const x = homeX(body, i), turn = body.facing;
  return {
    state: 'plant', cx: x, x, y: sole(body, x), ax: x, ay: 0, pitch: 0, toe: 0, turn, turn0: turn, turnTo: turn,
    load: 1, curDrop: 0, liftDrop: 0, liftT: 1, vx: 0, vy: 0, vp: 0, px: 0, py: 0, pp: 0,
    glides: [new Glide(), new Glide(), new Glide()], gliding: false, from: pt(), to: pt(x, 0),
    s: 0, free: false, dur: 0, p0: 0, lastP: 0, wait: 0, lying: false,
  };
}

// Places the mech at x, standing on the surface at y, and resets everything that moves.
export function teleport(body, x, y = 0) {
  const T = body.tuning, L = body.len, s = body.facing, n = CHANNELS.length;
  Object.assign(body, {
    x, moveV: 0, moveA: 0, accelX: 0, moveTarget: 0, want: 0, pushV: 0, pulse: 1, leadFoot: 1, airY: 0, vy: 0,
    time: Math.abs(x * 0.0137) % 10, freeze: 0, base: 'ground', phaseName: '', phaseT: 0, jumpPower: 1,
    turn: s, headTurn: s, turnTarget: s, lastFacing: s, turnDelay: 0, comp: 0, compV: 0,
    idleW: 0, rock: 0, hipTwist: 0, shoulderSwing: 0, hipKeep: 0, hop: new Glide(), hopping: false,
    clocked: false, phase: 0, stepDelay: 0, stepPause: 0, reachW: 0, reachGoal: null, supportX: 0,
    wreck: null, sockets: {}, socketT: 1, kneeShift: [pt(), pt()], kneeSwap: false,
    hitQ: [], pushQ: [], hitS: Object.fromEntries(Object.keys(HIT_GRAPH).map(k => [k, still()])), hitPx: still(),
    out: new Float64Array(n), outV: new Float64Array(n), targetBuf: new Float64Array(n), hitBuf: new Float64Array(n),
    blends: Array.from({ length: n }, () => new Inertializer()), blend: 0, vec: new Float64Array(VEC.length * 2), servos: {},
  });
  body.springs = {
    lean: follower(T.lean), px: follower(T.px), hip: follower(T.hip, L.leg * 0.965 + L.ankle + L.sole),
    turn: follower(T.turn, s), headTurn: follower(T.headTurn, s), head: follower(T.head),
    arm0: follower(T.arms, 0), fore0: follower(T.arms, 1), arm1: follower(T.arms, 0), fore1: follower(T.arms, 0.3),
  };
  body.drive = createDrive(y);
  body.drive.feetY = groundAt(body, x);
  body.gait = gaitAt(body, 0);
  body.feet = [createFoot(body, 0), createFoot(body, 1)];
  body.fresh = true; // the first pose is taken as is, without blending
  animate(body, BODY_STEP);
  snapshot(body);
  body.fresh = false;
  body.drive = createDrive(groundAt(body, x));
  body.events.length = 0;
}

function snapshot(body) {
  for (const j of JOINTS) { body.prev[j].x = body.pose[j].x; body.prev[j].y = body.pose[j].y; }
}

function animate(body, h) {
  stepRoot(body, h);
  stepJump(body, h);
  if (body.phaseName === 'air') airFeet(body, h); else stepFeet(body, h);
  solve(body, hitLayer(body, inertialize(body, targetPose(body, h), h), h), h);
}

export function stepBody(body, h) {
  snapshot(body);
  if (body.freeze > 0) body.freeze -= h;
  else {
    stepDrive(body, h);
    body.time += h;
    if (body.base === 'wreck') stepWreck(body, h); else animate(body, h);
  }
  if (body.freeze <= 0) stepSalvo(body, h); // the salvo resumes on the step that ends a hit-stop
}

// Joints between the last two steps, written into `out`: the renderer keeps its own pose and only reads the body.
export function viewPose(body, alpha, out) {
  for (const j of JOINTS) {
    const a = body.prev[j], b = body.pose[j], v = out[j] || (out[j] = { x: 0, y: 0 });
    v.x = lerp(a.x, b.x, alpha); v.y = lerp(a.y, b.y, alpha);
  }
  return out;
}
