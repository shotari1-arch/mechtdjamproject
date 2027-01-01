// render/damageRange.js - the damage range of the workshop: the chosen build on a stand, and one weapon per kind
// of damage fired at it with the mouse. Every slot starts with a full shield, as in the fight. Shows data/damage.js at work; the running game is not touched.
import { DAMAGE, SHIELD } from '../data/damage.js';
import { PROJECTILES } from '../data/projectiles.js';
import { applyKit, createBody, stepBody, viewPose } from '../sim/body/body.js';
import { Clouds, DUST, FIRE, PLASMA, SMOKE } from './fx/clouds.js';
import { SLOTS } from './fx/mechDamage.js';
import { PartDamage } from './fx/partDamage.js';
import { Particles } from './fx/particles.js';
import { Shake } from './fx/shake.js';
import { line, ring } from './pixel/draw.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { groupRamps } from './pixel/materials.js';
import { FIGURE_SIZE, drawMechFigure, partList, placeParts } from './pixel/mechFigure.js';
import { SCALE, TAU, css } from './pixel/palette.js';
import { createMotion, stepMotion } from './pixel/rigPose.js';
import { layer } from './scene/layers.js';
import { bloom } from './scene/lighting.js';
import { drawClouds, drawFlashes, drawParticles } from './scene/movers.js';

const STEP = 1 / 60, R = Math.round, FLAT = { surface: () => 0, solid: () => null, hurt: () => false };
const SHELL_SPEED = 900, PAUSE = { bullet: DAMAGE.bullet.interval, shell: 0.5, laser: 0, plasma: 0.5, blast: 0.7, incendiary: 0.09, crush: 0.6, claw: 0.35 }, MUZZLE = { x: -210, y: -96 };

export function createDamageRange(look) {
  const range = { weapon: 'bullet', fire: false, aim: null, shielded: true, draw, reset, toggleShield() { range.shielded = !range.shielded; reset(); } }; // aim: game pixels, the stand at (0, 0)
  const particles = new Particles(400), clouds = new Clouds(260), shake = new Shake(), figure = new FigureBuffer(...FIGURE_SIZE), pose = {}, U = 1 / SCALE;
  const host = {
    spark: (x, y, dx, dy, n, speed) => particles.sparks(x * U, y * U, dx, dy, n, speed * U, dx || dy ? 1.5 : TAU),
    smoke: (x, y, n) => { for (let i = 0; i < n; i++) clouds.add(SMOKE, x * U, y * U, (Math.random() - 0.5) * 12, -22, 3, 9, 1.1, 0.35); },
    shard: (x, y, dx, dy) => particles.sparks(x * U, y * U, dx, dy - 0.6, 2, 260, 2.4),
    dust: (x, y, v) => { clouds.add(DUST, x * U, y * U, 0, -14, 5 + v / 60, 26, 0.6, 0.3); if (v > 170) shake.add(0.05); },
  };
  const damage = new PartDamage(host), tracers = [], shells = [], flashes = [];
  const slotOf = p => Object.keys(SLOTS).find(k => SLOTS[k].groups.includes(p.q.group)), shields = {}, strength = {};
  let body = null, frame = null, held = null, other = null, list = [], motion = null, placed = [], rest = 0, wait = 0, beam = null, pieces = null, heat = 0;
  range.damage = damage;

  function reset() { damage.reset(); for (const k in SLOTS) { strength[k] = range.shielded ? 1 : 0; delete shields[k]; } tracers.length = shells.length = flashes.length = 0; beam = null; }
  function mount(next, leftArm, rightArm) {
    if (!body) body = createBody({ kit: next, world: FLAT }); else applyKit(body, next);
    frame = next; held = leftArm; other = rightArm; list = partList(next, leftArm, rightArm); motion = createMotion(next, leftArm, rightArm); reset();
    for (let i = 0; i < 90; i++) stepBody(body, STEP);
  }
  function place() {
    const V = viewPose(body, 1, pose), dx = body.x * SCALE;
    placed = placeParts({ list, motion }, V, body, 1).map(p => ({ ...p, x: p.x - dx }));
    return V;
  }
  const flash = (x, y, r, kind = 1) => flashes.push({ x: x * U, y: y * U, r, t: 0, kind });

  // A hit of the weapon. The shield of the slot takes it; the hit that breaks the shield reaches the part and breaks it.
  // Returns the part it met.
  function strike(kind, x, y, dx, dy, o) {
    const p = damage.partAt(placed, x, y), slot = p && slotOf(p), D = DAMAGE[kind];
    if (!slot || strength[slot] <= 0) return damage.hit(kind, placed, x, y, dx, dy, o);
    strength[slot] -= D.drain;
    if (strength[slot] < 1e-6) strength[slot] = 0;
    const broke = !strength[slot], old = shields[slot];
    if (kind === 'laser' && old && !broke) Object.assign(old, { x, y, t: Math.min(old.t, 0.12), left: strength[slot] });
    else shields[slot] = { x, y, t: 0, left: strength[slot], groups: SLOTS[slot].groups, seed: Math.random() * 99 | 0 };
    particles.sparks(x * U, y * U, -dx, -dy - 0.3, broke ? 14 : kind === 'laser' ? 1 : 4, broke ? 520 : 320, 3, true);
    if (broke) { // the bolt is stopped by the shield: several holes at once, then the break
      flash(x, y, 70, 6); shake.add(0.22);
      for (let i = D.volley; i > 1; i--) damage.hit(kind, placed, x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14, dx, dy, { part: p, whole: true });
      damage.hit(kind, placed, x, y, dx, dy, { part: p, breaks: true });
    }
    return p;
  }

  function shoot({ x, y }) {
    const kind = range.weapon, D = DAMAGE[kind];
    if (kind === 'laser') {
      const p = damage.partAt(placed, x, y), from = beam && Math.hypot(beam.x - x, beam.y - y) < 40 ? beam : { x, y }, n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 2));
      if (p && strength[slotOf(p)] > 0) strike('laser', x, y, 0.9, 0.4);
      else for (let i = 1; i <= n; i++) { // the part under the beam can change along the way
        const a = from.x + (x - from.x) * (i - 1) / n, b = from.y + (y - from.y) * (i - 1) / n, c = from.x + (x - from.x) * i / n, d = from.y + (y - from.y) * i / n;
        damage.hit('laser', placed, c, d, 0, 1, { from: [a, b] });
      }
      beam = { x, y, on: !!p };
      if (p) { heat = 1; if (Math.random() < 0.8) host.spark(x, y, -0.6, -1, 2, 190); if (Math.random() < 0.15) host.smoke(x, y, 1); }
      return;
    }
    if (wait > 0) return;
    wait = PAUSE[kind];
    if (kind === 'bullet') {
      const tx = x + (Math.random() - 0.5) * D.spread * 2, ty = y + (Math.random() - 0.5) * D.spread * 2, n = Math.hypot(tx - MUZZLE.x, ty - MUZZLE.y), dx = (tx - MUZZLE.x) / n, dy = (ty - MUZZLE.y) / n;
      const p = strike('bullet', tx, ty, dx, dy);
      tracers.push({ x: MUZZLE.x, y: MUZZLE.y, dx, dy, length: p ? n : 900, t: 0 });
      if (p) host.spark(tx, ty, -dx, -dy, 4, 240);
    } else if (kind === 'shell' || kind === 'plasma') shells.push({ kind, x: MUZZLE.x, y: MUZZLE.y, tx: x, ty: y });
    else if (kind === 'blast') {
      const p = strike('blast', x, y, 1, -0.3);
      flash(x, y, 120); shake.add(0.45); host.spark(x, y, 0, 0, 20, 420);
      for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 90; clouds.add(i < 7 ? FIRE : SMOKE, x * U, y * U, Math.cos(a) * v, Math.sin(a) * v - 20, 7 + Math.random() * 7, i < 7 ? 20 : 26, i < 7 ? 0.35 : 1, 0.6); }
      particles.add({ kind: 'ring', x: x * U, y: y * U, r: 16, grow: 420, life: 0.22 });
      heat = p ? 1 : heat;
    } else {
      const n = Math.hypot(x - MUZZLE.x, y - MUZZLE.y), dx = (x - MUZZLE.x) / n, dy = (y - MUZZLE.y) / n;
      if (strike(kind, x, y, dx, dy)) { shake.add(0.3); host.spark(x, y, -dx, -dy, 10, 300); }
      particles.add({ kind: 'ring', x: x * U, y: y * U, r: 8, grow: 260, life: 0.16 });
    }
  }
  function step(h) {
    stepBody(body, h); body.events.length = 0; stepMotion(motion, body, h); place();
    wait -= h; heat = Math.max(0, heat - h * 2);
    if (range.fire && range.aim) shoot(range.aim); else beam = null;
    for (const s of shells) {
      const dx = s.tx - s.x, dy = s.ty - s.y, n = Math.hypot(dx, dy) || 1;
      s.dx = dx / n; s.dy = dy / n;
      if (n > SHELL_SPEED * h) { s.x += s.dx * SHELL_SPEED * h; s.y += s.dy * SHELL_SPEED * h; continue; }
      s.done = true;
      if (s.kind === 'plasma') {
        strike('plasma', s.tx, s.ty, s.dx, s.dy); flash(s.tx, s.ty, 60, 6); shake.add(0.1);
        for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 120; clouds.add(PLASMA, s.tx * U, s.ty * U, Math.cos(a) * v, Math.sin(a) * v, 6, 14, 0.35, 0.9); }
      } else if (strike('shell', s.tx, s.ty, s.dx, s.dy)) { flash(s.tx, s.ty, 60); shake.add(0.25); host.spark(s.tx, s.ty, -s.dx, -s.dy, 12, 360); host.smoke(s.tx, s.ty, 3); }
    }
    for (let i = shells.length - 1; i >= 0; i--) if (shells[i].done) shells.splice(i, 1);
    for (const q of [tracers, flashes]) { for (const t of q) t.t += h; while (q.length && q[0].t > 0.22) q.shift(); }
    for (const k in shields) if ((shields[k].t += h) > SHIELD.time) delete shields[k];
    damage.step(h, placed, () => 0); particles.step(h); clouds.step(h, 0); shake.step(h);
  }

  function weapons(g, glow) {
    for (const t of tracers) {
      const a = Math.min(t.length, t.t * 3600), b = Math.max(0, a - 70);
      if (a < t.length || t.t < 0.03) line(g, t.x + t.dx * b, t.y + t.dy * b, t.x + t.dx * a, t.y + t.dy * a, 1, css('#f2be4c'));
    }
    for (const s of shells) for (const [a, b, w, c] of PROJECTILES[s.kind].visual.rays) line(g, s.x - s.dx * a, s.y - s.dy * a, s.x - s.dx * b, s.y - s.dy * b, w, css(c));
    if (!beam) return;
    const end = beam.on ? beam : { x: MUZZLE.x + (beam.x - MUZZLE.x) * 4, y: MUZZLE.y + (beam.y - MUZZLE.y) * 4 };
    line(g, MUZZLE.x, MUZZLE.y, end.x, end.y, 3, css('#c64f21')); if (!glow) line(g, MUZZLE.x, MUZZLE.y, end.x, end.y, 1, css('#fffaeb'));
  }

  const shifted = (all, dx) => Object.fromEntries(Object.entries(all).map(([k, s]) => [k, { ...s, x: s.x + dx }]));

  // Draws into the picture with the floor at (mx, my).
  function draw(g, { w: bw, h: bh }, state, dt, mx, my) {
    if (frame !== state.mech.frame || held !== state.mech.leftArm || other !== state.mech.rightArm) mount(state.mech.frame, state.mech.leftArm, state.mech.rightArm);
    for (rest += dt; rest >= STEP; rest -= STEP) step(STEP);
    const V = place(), dx = R(body.x * SCALE), jolt = shake.offset, sx = R(mx + jolt.x * SCALE), sy = R(my + jolt.y * SCALE);
    const lights = [{ x: -90, y: -170, z: 60, r: 260, power: 0.75, kind: 3 }];
    if (heat > 0 && range.aim) lights.push({ ...range.aim, z: 12, r: 46, power: heat * 0.9, kind: 1 });
    const stand = placed.find(p => p.q.key === 'torso:hips');
    g.setTransform(1, 0, 0, 1, sx, sy);
    g.fillStyle = css('#272b38'); g.fillRect(R(stand.x) - 4, R(stand.y) - 6, 8, -R(stand.y) + 6); g.fillRect(R(stand.x) - 26, -4, 52, 4);
    g.fillStyle = css('#37436c'); g.fillRect(R(stand.x) - 4, R(stand.y) - 6, 2, -R(stand.y) + 2); g.fillRect(R(stand.x) - 26, -4, 52, 1);
    drawClouds(g, clouds, -999, 999, 0);
    drawMechFigure(figure, V, body, { paints: look.paints, list, motion, leftArm: held, damage, shields: shifted(shields, dx), lights: lights.map(l => ({ ...l, x: l.x + dx })) });
    g.drawImage(figure.commit(), figure.ox - dx, figure.oy);
    if (!pieces || pieces.w !== bw || pieces.h !== bh) pieces = new FigureBuffer(bw, bh);
    pieces.clear(); pieces.ox = -mx; pieces.oy = -my; damage.draw(pieces, { groups: groupRamps(look.paints) }, lights);
    g.drawImage(pieces.commit(), -mx, -my);
    drawClouds(g, clouds, -999, 999, 1); drawClouds(g, clouds, -999, 999, 2);
    weapons(g, false); drawParticles(g, particles.list, false); drawFlashes(g, flashes);
    const glow = layer('glow', bw, bh);
    glow.setTransform(1, 0, 0, 1, sx, sy);
    glow.drawImage(figure.commitGlow(), figure.ox - dx, figure.oy); glow.drawImage(pieces.commitGlow(), -mx, -my);
    drawClouds(glow, clouds, -999, 999, 2); weapons(glow, true); drawParticles(glow, particles.list, true); drawFlashes(glow, flashes);
    g.setTransform(1, 0, 0, 1, 0, 0); bloom(g, glow, bw, bh);
    if (range.aim) { ring(g, mx + range.aim.x, my + range.aim.y, 5, 5, 1, css('#f2be4c'), 0, TAU, 3); }
  }
  return range;
}
