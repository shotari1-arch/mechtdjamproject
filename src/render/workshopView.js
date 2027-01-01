// render/workshopView.js - the parts workshop: every limb of the build in its own cell, lit by a lamp under the
// cursor, and a second set that flies out of the cells and assembles on a walking skeleton.
import { createBody, stepBody, applyKit, viewPose } from '../sim/body/body.js';
import { line, ring, text } from './pixel/draw.js';
import { FigureBuffer, view } from './pixel/figureBuffer.js';
import { groupRamps } from './pixel/materials.js';
import { partList, placeParts } from './pixel/mechFigure.js';
import { partCell } from './pixel/partImages.js';
import { createMotion, stepMotion } from './pixel/rigPose.js';
import { SCALE, clamp, css, lerp } from './pixel/palette.js';
import { layer } from './scene/layers.js';
import { bloom } from './scene/lighting.js';
import { createDamageRange } from './damageRange.js';

const STEP = 1 / 60, R = Math.round, GAP = 8, PAD = 4;
const LABELS = { head: 'head', torso: 'chest', pack: 'back', launcher: 'rockets', arm0: 'left arm', arm1: 'right arm', leg0: 'left leg', leg1: 'right leg' };
const SIDES = [['head', 'launcher', 'torso', 'pack', 'arm1'], ['arm0', 'leg0', 'leg1']]; // left and right of the mech
const SKELETON = [['pelvis', 'mid'], ['mid', 'chest'], ['neck', 'head'], ['hand0', 'tip'],
  ...[0, 1].flatMap(i => [['shoulder' + i, 'elbow' + i], ['elbow' + i, 'hand' + i], ['hip' + i, 'knee' + i], ['knee' + i, 'ankle' + i], ['heel' + i, 'toe' + i]])];
const FLAT = { surface: () => 0, solid: () => null, hurt: () => false };

export function createWorkshop(look) {
  const w = { open: false, assembled: false, walking: false, wear: 0, mode: 0, mouse: null, testing: false, range: createDamageRange(look), draw, show };
  const pose = {};
  let body = null, frame = null, held = null, other = null, list = [], motion = null, boxes = {}, t = 0, rest = 0, mix = 0, buffer = null;

  function show(open) { w.open = open; if (open) { mix = 0; w.assembled = false; w.testing = false; t = 0; } }
  function mount(next, leftArm, rightArm) {
    if (!body) body = createBody({ kit: next, world: FLAT });
    else applyKit(body, next);
    frame = next; held = leftArm; other = rightArm; list = partList(next, leftArm, rightArm); motion = createMotion(next, leftArm, rightArm); boxes = {};
    const rest = createBody({ kit: next, world: FLAT });
    for (const p of placeParts({ list, motion: createMotion(next, leftArm, rightArm) }, rest.pose, rest, 1)) { // the limbs as they hang on the mech
      const c = partCell(p.q.id, p.angle, 1), x = p.x + c.dx - c.size / 2, y = p.y + c.dy - c.size / 2, b = boxes[p.q.group] || (boxes[p.q.group] = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, parts: [] });
      b.x0 = Math.min(b.x0, x + c.x0); b.x1 = Math.max(b.x1, x + c.x1 + 1); b.y0 = Math.min(b.y0, y + c.y0); b.y1 = Math.max(b.y1, y + c.y1 + 1); b.parts.push(p);
    }
  }
  // Cells in two blocks beside the mech; in a narrow window in rows above it.
  function layout(cam) {
    const { w: bw, h: bh, scale } = cam, cells = [], narrow = bw < 560, floor = bh - (narrow ? 70 : 236 / scale + 6), width = narrow ? bw - 16 : (bw - 176) / 2 - 12;
    for (const side of narrow ? [0] : [0, 1]) {
      let x = 0, y = narrow ? 96 : 18, tall = 0;
      for (const group of narrow ? SIDES.flat() : SIDES[side]) {
        const b = boxes[group];
        if (!b) continue;
        const w = Math.max(text(LABELS[group], '#c8b069', false).width, Math.ceil(b.x1 - b.x0) + PAD * 2), h = Math.ceil(b.y1 - b.y0) + PAD * 2;
        if (x && x + w > width) { x = 0; y += tall + GAP + 8; tall = 0; }
        cells.push({ group, b, x: R((side ? bw - 12 - width : 12) + x), y: R(y), w, h });
        x += w + GAP; tall = Math.max(tall, h);
      }
    }
    return { cells, mx: bw >> 1, my: R(Math.max(190, floor)) };
  }

  function draw(g, cam, state, dt) {
    if (frame !== state.mech.frame || held !== state.mech.leftArm || other !== state.mech.rightArm) mount(state.mech.frame, state.mech.leftArm, state.mech.rightArm);
    const { w: bw, h: bh } = cam, { cells, mx, my } = layout(cam), ramps = groupRamps(look.paints), wear = w.wear;
    t += dt; body.orders.move = w.walking ? 1 : 0; body.drive.target = { x: body.x + 600, y: body.pose.chest.y - 20 + Math.sin(t * 0.7) * 130 };
    for (rest += dt; rest >= STEP; rest -= STEP) { stepBody(body, STEP); stepMotion(motion, body, STEP); body.events.length = 0; }
    mix = clamp(mix + Math.sign((w.assembled ? 1 : 0) - mix) * dt * 1.1, 0, 1);
    const e = mix * mix * (3 - 2 * mix);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = css('#111523'); g.fillRect(0, 0, bw, bh); g.fillStyle = css('#272b38');
    for (let y = my % 16; y < bh; y += 16) for (let x = mx % 16; x < bw; x += 16) g.fillRect(x, y, 1, 1);
    if (w.testing) { // the damage range takes the place of the cells
      const m = w.mouse, y = bh - Math.max(40, R(250 / cam.scale));
      g.fillStyle = css('#2c5c6b'); g.fillRect(0, y, bw, 2); g.fillStyle = '#07080f'; g.fillRect(0, y + 2, bw, 3);
      w.range.aim = m ? { x: m.x / cam.scale - mx, y: m.y / cam.scale - y } : null;
      w.range.draw(g, cam, state, dt, mx, y);
      return;
    }
    const V = viewPose(body, rest / STEP, pose), ox = R(body.x * SCALE) - mx, oy = -my, m = w.mouse;
    const lx = m ? m.x / cam.scale : mx - 90 + Math.sin(t) * 60, ly = m ? m.y / cam.scale : my - 150, lamp = [{ x: lx, y: ly, z: 30, r: 190, power: 1.25, kind: 1 }];
    g.fillStyle = css('#2c5c6b'); g.fillRect(mx - 120, my, 240, 2); g.fillStyle = '#07080f'; g.fillRect(mx - 120, my + 2, 240, 3); g.fillStyle = css('#3f807a');
    for (let i = 0; i < 9; i++) g.fillRect(mx - 120 + ((i * 30 - R(body.x * SCALE)) % 240 + 240) % 240, my, 8, 2);
    for (const { x, y, w: cw, h: ch, group } of cells) {
      g.fillStyle = css('#07080f'); g.fillRect(x, y, cw, ch); g.fillStyle = css('#37436c');
      for (const a of [0, 1]) for (const b of [0, 1]) { g.fillRect(x + a * (cw - 6), y + b * (ch - 1), 6, 1); g.fillRect(x + a * (cw - 1), y + b * (ch - 6), 1, 6); }
      g.drawImage(text(LABELS[group], '#c8b069', false), x, y - 12);
    }
    if (!buffer || buffer.w !== bw || buffer.h !== bh) buffer = new FigureBuffer(bw, bh);
    buffer.clear(); view.mode = w.mode;
    const home = new Map();
    for (const { b, x, y } of cells) for (const p of b.parts) {
      const c = { x: x + PAD + p.x - b.x0, y: y + PAD + p.y - b.y0, angle: p.angle };
      home.set(p.q.key, c); buffer.part(p.q.id, c.x, c.y, c.angle, { ramps: ramps[p.q.group], side: 1, crisp: true, wear, power: 1 }, lamp);
    }
    if (e > 0.004) for (const p of placeParts({ list, motion }, V, body, 1)) {
      const c = home.get(p.q.key), turn = Math.atan2(Math.sin(p.angle - c.angle), Math.cos(p.angle - c.angle));
      if (p.q.id === 'launcher' && e === 1) continue; // folded away behind the torso
      buffer.part(p.q.id, lerp(c.x, p.x - ox, e), lerp(c.y, p.y - oy, e), c.angle + turn * e, { ramps: ramps[p.q.group], side: 1, crisp: true, wear, power: 1 }, lamp);
    }
    view.mode = 0;
    g.drawImage(buffer.commit(), 0, 0);
    const glow = layer('glow', bw, bh);
    glow.globalAlpha = 0.6; glow.drawImage(buffer.commitGlow(), 0, 0); bloom(g, glow, bw, bh);
    if (e < 0.02) drawSkeleton(g, V, ox, oy);
    if (m) { ring(g, lx, ly, 4, 4, 1, css('#f2be4c')); g.fillStyle = css('#fffaeb'); g.fillRect(R(lx), R(ly), 1, 1); }
  }
  return w;
}

export function drawSkeleton(g, V, ox, oy) {
  for (const [a, b] of SKELETON) line(g, V[a].x * SCALE - ox, V[a].y * SCALE - oy, V[b].x * SCALE - ox, V[b].y * SCALE - oy, 1, css('#52b2c2'));
  g.fillStyle = css('#efdc9f');
  for (const j in V) g.fillRect(R(V[j].x * SCALE - ox) - 1, R(V[j].y * SCALE - oy) - 1, 3, 3);
}
