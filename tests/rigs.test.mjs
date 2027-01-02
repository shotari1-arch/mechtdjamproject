// tests/rigs.test.mjs - the painted machines: every Core has one of its own, it stands the way it was painted, it comes
// apart limb by limb, and its silhouette alone tells which Core it is.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';
import { RIGS, TEXELS } from '../src/data/rigs.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { partList, placeParts } from '../src/render/pixel/mechFigure.js';
import { IMAGES, loadPartImages, partCell } from '../src/render/pixel/partImages.js';
import { SCALE } from '../src/render/pixel/palette.js';
import { createMotion, poseRig, stepMotion } from '../src/render/pixel/rigPose.js';
import { createBody, stepBody } from '../src/sim/body/body.js';
import { DT, breakSlot, check, sandbox } from './helpers.mjs';

await loadPartImages();
const FLAT = { surface: () => 0, solid: () => null, hurt: () => false }, ids = Object.keys(CORES);

for (const id of ids) {
  const frame = FRAMES[id], list = partList(frame, CORES[id].weapon, CORES[id].second);
  check(`${id}: a machine of its own`, frame.legs === id && frame.torso === id && frame.arms === id && !!RIGS[id]);
  check(`${id}: arms, legs, head and chest have a shield and armor`, ['arms', 'legs', 'head', 'chest'].every(slot => PARTS.some(p => p.slot === slot && p.frame === id && p.shield > 0 && p.hp > 0)));
  check(`${id}: every part has a picture`, list.every(q => IMAGES[q.id]) && new Set(list.map(q => q.key)).size === list.length);
  const body = createBody({ kit: frame, world: FLAT }), motion = createMotion(frame, CORES[id].weapon, CORES[id].second), { parts, floor } = RIGS[id];
  const still = placeParts({ list, motion }, body.pose, body, 1).filter(p => /^(torso|pack:(?!pod)|head)/.test(p.q.key) && parts[p.q.key]);
 // pods hover
  const off = Math.max(...still.map(p => Math.hypot(p.x - body.x * SCALE - parts[p.q.key][0], p.y + floor - parts[p.q.key][1]))), turned = Math.max(...still.map(p => Math.abs(Math.atan2(Math.sin(p.angle), Math.cos(p.angle)))));
  check(`${id}: at rest it stands the way it was painted`, off < 3 && turned < 0.12);
  check(`${id}: with its feet apart`, Math.abs(motion.feet[0].x - motion.feet[1].x) > 30);
}

// --- Limbs come off ---
for (const id of ids) {
  const s = sandbox([], id, { core: id }), fx = createEffects(s, () => 2), { damage, list } = fx.figure;
  for (const [slot, group] of [['leftLeg', 'leg0'], ['rightLeg', 'leg1'], ['leftArm', 'arm0'], ['rightArm', 'arm1'], ['head', 'head']]) {
    breakSlot(s, slot, { by: 'shell', dx: -1, dy: 0 });
    updateEffects(fx, s, s.events.splice(0), DT);
    const lost = list.filter(q => q.group === group);
    check(`${id}: a lost ${slot} is off in the picture`, lost.length > 0 && lost.every(q => damage.missing.has(q.key)) && damage.bodies.some(b => b.items.some(i => i.q.group === group)));
  }
  check(`${id}: the torso is still there`, !damage.missing.has('torso:torso') && !damage.missing.has('torso:hips'));
}

// --- Silhouettes at the scale of the game: what two machines share, of all that either covers ---
const W = 440, H = 240;
function silhouette(id, pose) {
  const body = createBody({ kit: FRAMES[id], world: FLAT }), weapon = CORES[id].weapon, motion = createMotion(FRAMES[id], weapon, CORES[id].second), mask = new Uint8Array(W * H);
  if (pose === 'walking') body.orders.move = 1;
  motion.alert = pose === 'aiming';
  for (let i = 0; i < 100; i++) { body.drive.target = { x: body.x + 500, y: -120 }; stepBody(body, DT); stepMotion(motion, body, DT); body.events.length = 0; }
  for (const p of placeParts({ list: partList(FRAMES[id], weapon, CORES[id].second), motion }, body.pose, body, 1)) {
    if (p.q.id === 'launcher') continue; // folded away
    const c = partCell(p.q.id, p.angle, 1), X = Math.round(p.x - body.x * SCALE) + 200 + c.dx - c.size / 2, Y = Math.round(p.y) + 220 + c.dy - c.size / 2;
    for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0; i <= c.x1; i++) if (c.px[(j * c.size + i) * 6 + 2] && X + i >= 0 && X + i < W && Y + j >= 0 && Y + j < H) mask[(Y + j) * W + X + i] = 1;
  }
  return mask;
}
// The best match over small shifts, so that a difference in place does not count as one in shape.
function alike(a, b) {
  let best = 0;
  for (let dx = -16; dx <= 16; dx += 4) for (let dy = -8; dy <= 8; dy += 4) {
    let both = 0, any = 0;
    for (let y = 8; y < H - 8; y++) for (let x = 16; x < W - 16; x++) { const p = a[y * W + x], q = b[(y + dy) * W + x + dx]; both += p & q; any += p | q; }
    best = Math.max(best, both / any);
  }
  return best;
}
for (const pose of ['standing', 'walking', 'aiming']) {
  const shapes = ids.map(id => silhouette(id, pose));
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b, k) => {
    const same = alike(shapes[i], shapes[i + 1 + k]);
    if (process.env.SHOW) console.log(pose, a, b, same.toFixed(2));
    check(`${pose}: ${a} and ${b} have different silhouettes`, same < 0.64);
  }));
}

// The leg that the street shows twice is painted from the side. It faces where the machine faces, or its knees look turned back.
for (const [id, { joints: J, parts }] of Object.entries(RIGS)) {
  check(`${id}: the painted leg steps forward`, (J.j1 ? J.k1 : J.a1)[0] > J.hip1[0]);
  const [x, , left, , w] = parts['leg1:shin'], end = J.j1 || J.a1;
  check(`${id}: its shin lies on the bone`, end[0] > x + left - 4 && end[0] < x + left + w / TEXELS + 4);
}

// The Duelist stands like a fencer: a flat foot on either side of the hips, and legs that are far from folded.
{
  const body = createBody({ kit: FRAMES.duelist, world: FLAT }), m = createMotion(FRAMES.duelist, 'saber', 'feather-blades');
  for (let i = 0; i < 60; i++) { stepBody(body, DT); stepMotion(m, body, DT); }
  const at = poseRig(m, body.pose, body, body.facing), hips = at['torso:pelvis'] || at['torso:torso'], off = m.feet.map(f => (f.x - hips.x) * body.facing);
  check('duelist: one foot ahead of the hips, one behind', Math.max(...off) > 15 && Math.min(...off) < -15);
  check('duelist: both feet lie flat on the street', [0, 1].every(i => Math.abs(at[`leg${i}:foot`].a - m.fit.legs[i].flat) < 0.06));
}
