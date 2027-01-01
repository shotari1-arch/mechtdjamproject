// render/gait.js - foot placement: walk cycle, standing, skid and airborne poses.
// The walk cycle is driven by mech.gaitPhase, which the sim advances by the distance
// actually covered, so a planted foot is locked to the ground at any speed and every
// FOOTSTEP event coincides with a touchdown. Pure math: no Canvas.

const DUTY = 0.6;          // share of the cycle a foot spends on the ground
const LIFT = 12;           // swing height, px
const STAND = [-12, 12];   // standing foot offsets from the hip, px
const RESTEP = 14;         // a standing foot steps again once it is this far off, px
const RESTEP_TIME = 0.2;
const LEDGE = 24;          // a surface further below the soles is a drop, not a foothold
const WALK_ON = 45, WALK_OFF = 25; // smoothed speed thresholds, px/s

export function createGait() {
  const foot = () => ({ x: 0, y: 0, offX: 0, offY: 0, stepT: 1, fromX: 0, fromY: 0 });
  return { feet: [foot(), foot()], mode: 'none', speed: 0, hipDrop: 0 };
}

// Foot offset from the hip at cycle phase p: locked in stance, eased forward in swing.
function cycle(p, stride, out) {
  const half = DUTY * stride / 2;
  if (p < DUTY) { out.dx = half - p * stride; out.lift = 0; return; }
  const s = (p - DUTY) / (1 - DUTY);
  out.dx = half * (2 * s * s * (3 - 2 * s) - 1);
  out.lift = Math.sin(s * Math.PI);
}
const pose = { dx: 0, lift: 0 };

function pickMode(gait, mech) {
  if (!mech.grounded) return 'air';
  if (mech.skidding) return 'skid';
  const limit = gait.mode === 'walk' ? WALK_OFF : WALK_ON;
  return Math.abs(gait.speed) > limit ? 'walk' : 'stand';
}

// Target of foot i for every mode except standing.
function target(mode, i, mech, speed, groundAt, out) {
  if (mode === 'air') { // tucked under the hip, trailing the motion
    out.x = mech.x + (i ? 15 : -13) - Math.max(-16, Math.min(16, mech.vx * 0.03));
    out.y = mech.y - (i ? 16 : 8);
  } else if (mode === 'skid') { // both soles down, trailing the dash
    out.x = mech.x + (i ? 18 : -18) - Math.sign(mech.vx) * 8;
    out.y = foothold(mech, out.x, groundAt);
  } else {
    const limp = mech.slots.legs.broken && i === 1;
    const stride = mech.slots.legs.part.stats.strideLength;
    cycle((mech.gaitPhase + i * 0.5) % 1, stride, pose);
    // Limp: the right foot lands at half the distance and barely leaves the ground.
    out.x = mech.x + pose.dx - (limp ? Math.max(-1, Math.min(1, speed / 60)) * DUTY * stride / 4 : 0);
    out.y = foothold(mech, out.x, groundAt) - pose.lift * LIFT * (limp ? 0.4 : 1);
  }
}
const goal = { x: 0, y: 0 };

function updateStanding(gait, mech, dt, groundAt) {
  for (let i = 0; i < 2; i++) {
    const foot = gait.feet[i], other = gait.feet[1 - i];
    const x = mech.x + STAND[i];
    const astray = Math.abs(foot.x - x) > RESTEP || foot.y < foothold(mech, foot.x, groundAt) - 0.5;
    if (foot.stepT >= 1 && other.stepT >= 1 && astray) {
      foot.stepT = 0; foot.fromX = foot.x; foot.fromY = foot.y;
    }
    if (foot.stepT < 1) {
      foot.stepT = Math.min(1, foot.stepT + dt / RESTEP_TIME);
      const t = foot.stepT;
      foot.x = foot.fromX + (x - foot.fromX) * t;
      foot.y = foot.fromY + (foothold(mech, x, groundAt) - foot.fromY) * t - Math.sin(t * Math.PI) * LIFT * 0.5;
    } else if (foot.y >= foothold(mech, foot.x, groundAt) - 0.5) {
      foot.y = foothold(mech, foot.x, groundAt);
    }
  }
}

// Foothold for a grounded mech: past a ledge the foot stays level with the soles.
function foothold(mech, x, groundAt) {
  const y = groundAt(x, mech.y);
  return y - mech.y > LEDGE ? mech.y : y;
}

// groundAt(x, y) returns the first surface Y under world x, searching down from y.
export function updateGait(gait, mech, dt, groundAt) {
  gait.speed += (mech.vx - gait.speed) * (1 - Math.exp(-10 * dt));
  const mode = pickMode(gait, mech);
  const first = gait.mode === 'none';
  if (first) {
    gait.feet.forEach((foot, i) => { foot.x = mech.x + STAND[i]; foot.y = mech.y; });
  }
  const changed = mode !== gait.mode;
  gait.mode = mode;
  gait.hipDrop = 0;
  if (mode === 'stand') { updateStanding(gait, mech, dt, groundAt); return; }

  const fade = Math.exp(-16 * dt);
  gait.feet.forEach((foot, i) => {
    target(mode, i, mech, gait.speed, groundAt, goal);
    // A mode change keeps the foot where it was and fades the difference out.
    if (changed) { foot.offX = foot.x - goal.x; foot.offY = foot.y - goal.y; foot.stepT = 1; }
    foot.offX *= fade; foot.offY *= fade;
    foot.x = goal.x + foot.offX;
    foot.y = goal.y + foot.offY;
  });
  if (mode === 'walk') {
    // Hips sink on every touchdown; a limp sinks deeper onto the damaged right leg.
    gait.hipDrop = 1.5 * (1 + Math.cos(mech.gaitPhase * Math.PI * 4));
    if (mech.slots.legs.broken && mech.gaitPhase > 0.5) gait.hipDrop += 5 * Math.sin((mech.gaitPhase - 0.5) * Math.PI * 2);
  }
}
