// render/workshopView.js - the parts workshop: every part of the build in its own cell, lit by a lamp under the
// cursor, and a second set that flies out of the cells and assembles on a walking skeleton.
import { createBody, stepBody, applyKit, viewPose } from '../sim/body/body.js';
import { line, ring, text } from './pixel/draw.js';
import { FigureBuffer, view } from './pixel/figureBuffer.js';
import { groupRamps } from './pixel/materials.js';
import { partList, placePart } from './pixel/mechFigure.js';
import { partCell } from './pixel/partImages.js';
import { SCALE, clamp, css, lerp } from './pixel/palette.js';
import { layer } from './scene/layers.js';
import { bloom } from './scene/lighting.js';
import { createDamageRange } from './damageRange.js';

const STEP = 1 / 60, R = Math.round, C = 66;
const LABELS = { head: 'head', torso: 'chest', pack: 'thrusters', launcher: 'rockets', arm0: 'left arm', arm1: 'right arm', leg0: 'left leg', leg1: 'right leg' };
const ROWS = [[['head', 'launcher', 'pack'], ['torso'], ['arm1']], [['arm0'], ['leg0'], ['leg1']]]; // left side, right side
const SKELETON = [['pelvis', 'mid'], ['mid', 'chest'], ['neck', 'head'], ['hand0', 'tip'],
  ...[0, 1].flatMap(i => [['shoulder' + i, 'elbow' + i], ['elbow' + i, 'hand' + i], ['hip' + i, 'knee' + i], ['knee' + i, 'ankle' + i], ['heel' + i, 'toe' + i]])];
const FLAT = { surface: () => 0, solid: () => null, hurt: () => false };

export function createWorkshop(look) {
  const w = { open: false, assembled: false, walking: false, wear: 0, mode: 0, mouse: null, testing: false, range: createDamageRange(look), draw, show };
  const pose = {};
  let body = null, frame = null, held = null, list = [], t = 0, rest = 0, mix = 0, buffer = null;

  function show(open) { w.open = open; if (open) { mix = 0; w.assembled = false; w.testing = false; t = 0; } }
  function mount(next, leftArm) {
    if (!body) body = createBody({ kit: next, world: FLAT });
    else applyKit(body, next);
    frame = next; held = leftArm; list = partList(next, leftArm);
  }
  // Cells in two blocks beside the mech; in a narrow window one grid above it.
  function layout(cam) {
    const { w: bw, h: bh, scale } = cam, cells = [], labels = [], mx = bw >> 1;
    if (bw < 620) {
      const n = Math.max(3, Math.floor(bw / C)), left = bw - n * C >> 1;
      list.forEach((q, i) => cells.push({ q, x: left + (i % n) * C + 33, y: 100 + (i / n | 0) * C + 33 }));
      return { cells, labels, mx, my: bh - 70 };
    }
    const top = Math.max(4, (bh - 150 / scale - 268) / 2 | 0);
    for (const side of [0, 1]) {
      let y = top;
      for (const row of ROWS[side]) {
        const n = list.filter(q => row.includes(q.group)).length;
        let x = side ? bw - 12 - Math.max(n, 3) * C : 12;
        for (const group of row) { labels.push({ t: LABELS[group], x, y }); for (const q of list) if (q.group === group) { cells.push({ q, x: x + 33, y: y + 50 }); x += C; } }
        y += 88;
      }
    }
    return { cells, labels, mx, my: top + 258 };
  }

  function draw(g, cam, state, dt) {
    if (frame !== state.mech.frame || held !== state.mech.leftArm) mount(state.mech.frame, state.mech.leftArm);
    const { w: bw, h: bh } = cam, { cells, labels, mx, my } = layout(cam), ramps = groupRamps(look.paints), wear = w.wear;
    t += dt; body.orders.move = w.walking ? 1 : 0; body.drive.target = { x: body.x + 600, y: body.pose.chest.y - 20 + Math.sin(t * 0.7) * 130 };
    for (rest += dt; rest >= STEP; rest -= STEP) { stepBody(body, STEP); body.events.length = 0; }
    mix = clamp(mix + Math.sign((w.assembled ? 1 : 0) - mix) * dt * 1.1, 0, 1);
    const e = mix * mix * (3 - 2 * mix);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = css('#111523'); g.fillRect(0, 0, bw, bh); g.fillStyle = css('#272b38');
    for (let y = my % 16; y < bh; y += 16) for (let x = mx % 16; x < bw; x += 16) g.fillRect(x, y, 1, 1);
    if (w.testing) { // the damage range takes the place of the cells
      const m = w.mouse, y = bh - Math.max(40, R(190 / cam.scale));
      g.fillStyle = css('#2c5c6b'); g.fillRect(0, y, bw, 2); g.fillStyle = '#07080f'; g.fillRect(0, y + 2, bw, 3);
      w.range.aim = m ? { x: m.x / cam.scale - mx, y: m.y / cam.scale - y } : null;
      w.range.draw(g, cam, state, dt, mx, y);
      return;
    }
    const V = viewPose(body, rest / STEP, pose), ox = R(body.x * SCALE) - mx, oy = -my, m = w.mouse;
    const lx = m ? m.x / cam.scale : mx - 90 + Math.sin(t) * 60, ly = m ? m.y / cam.scale : my - 150, lamp = [{ x: lx, y: ly, z: 30, r: 190, power: 1.25, kind: 1 }];
    g.fillStyle = css('#2c5c6b'); g.fillRect(mx - 120, my, 240, 2); g.fillStyle = '#07080f'; g.fillRect(mx - 120, my + 2, 240, 3); g.fillStyle = css('#3f807a');
    for (let i = 0; i < 9; i++) g.fillRect(mx - 120 + ((i * 30 - R(body.x * SCALE)) % 240 + 240) % 240, my, 8, 2);
    for (const c of cells) {
      g.fillStyle = css('#07080f'); g.fillRect(c.x - 32, c.y - 32, 64, 64); g.fillStyle = css('#37436c');
      for (const a of [-32, 26]) for (const b of [-32, 31]) { g.fillRect(c.x + a, c.y + b, 6, 1); g.fillRect(c.x + b, c.y + a, 1, 6); }
    }
    for (const n of labels) g.drawImage(text(n.t, '#c8b069', false), n.x, n.y);
    if (!buffer || buffer.w !== bw || buffer.h !== bh) buffer = new FigureBuffer(bw, bh);
    buffer.clear(); view.mode = w.mode;
    const at = { x: 0, y: 0, angle: 0 };
    for (const c of cells) { const k = partCell(c.q.id, 0, 1); buffer.part(c.q.id, c.x - k.dx, c.y - k.dy, 0, { ramps: ramps[c.q.group], side: 1, wear, power: 1 }, lamp); }
    if (e > 0.004) for (const q of list) {
      const c = cells.find(n => n.q.key === q.key), k = partCell(q.id, 0, 1);
      placePart(q, V, body, 1, at);
      buffer.part(q.id, lerp(c.x - k.dx, at.x - ox, e), lerp(c.y - k.dy, at.y - oy, e), at.angle * e, { ramps: ramps[q.group], side: 1, far: q.far && e > 0.9, wear, power: 1 }, lamp);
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
