// render/fx/effects.js - everything that burns, flies, smokes and shakes, driven by state.events.
// Works in body units at fixed steps; reads the state, never writes it. No Canvas here.
import { BODY_HEIGHT, CANNON, CELL_UNITS, LAUNCHER, UNIT } from '../../data/kits.js';
import { BLAST } from '../../data/tuning.js';
import { altitude, airborne } from '../../sim/body/status.js';
import { createMechWorld } from '../../sim/mechWorld.js';
import { clamp } from '../pixel/palette.js';
import { partList } from '../pixel/mechFigure.js';
import { WORLD_UNITS, unitX, unitY } from '../space.js';
import { Clouds, DUST, FIRE, SMOKE } from './clouds.js';
import { breakOff, stepLoose } from './loose.js';
import { Particles } from './particles.js';
import { Rubble } from './rubble.js';
import { Shake } from './shake.js';

const STEP = 1 / 60, WIND = 14, FLASH_TIME = 0.22, MAX_FIRES = 9, GHOST_TIME = 0.22, HIT_FLASH = 0.06;

// tileKind(col, row): what the cell was made of, for the look of its shards.
export function createEffects(state, tileKind) {
  const world = createMechWorld(state), rubble = new Rubble(WORLD_UNITS, world.solid);
  return {
    time: 0, rest: 0, world, rubble, tileKind, clouds: new Clouds(), particles: new Particles(), shake: new Shake(),
    flashes: [], fires: [], burstLamps: [], ghosts: [], frame: state.mech.frame, hp: new WeakMap(), enemyFlash: new WeakMap(),
    figure: { list: partList(state.mech.frame), missing: new Set(), loose: [], flash: 0 },
    groundAt: x => -rubble.heightAt(x),
    floorAt: (x, y) => Math.min(world.surface(x, y - 24), -rubble.heightAt(x)),
  };
}

const flash = (fx, x, y, r) => fx.flashes.push({ x, y, r, t: 0 });
const spark = (fx, x, y, vx, vy, n, speed, spread) => fx.particles.sparks(x, y, vx, vy, n, speed, spread);

function cellDust(fx, x, y, power) {
  const r = fx.clouds.rng, n = power > 0.9 ? 2 : r() < power ? 1 : 0, S = CELL_UNITS;
  for (let i = 0; i < n; i++) {
    fx.clouds.add(DUST, x + (r() - 0.5) * S, y + (r() - 0.5) * S, (r() - 0.5) * 120, -r() * 40, 14 + power * 12, 34, 1.1 + r() * 1.3, 0.22 + power * 0.20);
  }
}

function blast(fx, x, y, vx, vy, radius, force, big) {
  const r = fx.clouds.rng, R = radius;
  fx.shake.add(big ? 0.22 : 0.10); flash(fx, x, y, R * 2.6); fx.rubble.blast(x, y, R, force);
  for (let i = 0; i < (big ? 7 : 4); i++) {
    const a = r() * 6.28, v = r() * 150, c = Math.cos(a) * v, s = Math.sin(a) * v;
    fx.clouds.add(FIRE, x, y, c, s, R * 0.22, 90, 0.26 + r() * 0.2, 0.95);
    fx.clouds.add(SMOKE, x, y, c * 0.7, s * 0.7 - 40, R * 0.24, 60, 0.9 + r() * 0.7, 0.42);
  }
  spark(fx, x, y, -vx, -vy, big ? 12 : 6, 560);
  fx.particles.add({ kind: 'ring', x, y, r: R * 0.3, grow: R * 5, life: 0.2 });
  if (big || Math.random() < 0.3) {
    fx.fires.push({ x, y, t: 0, life: 7 + Math.random() * 8, size: big ? 1 : 0.7, check: 0, k: 0 });
    if (fx.fires.length > MAX_FIRES) fx.fires.shift();
  }
  fx.burstLamps.push({ x, y, r: R * 1.3 });
}

const HANDLERS = {
  SHOT(fx, e, x, y) {
    const c = Math.cos(e.angle), s = Math.sin(e.angle), cannon = e.kind === 'cannon';
    flash(fx, x, y, cannon ? 120 : 50);
    if (!cannon) return;
    fx.shake.add(0.16); spark(fx, x, y, c, s, 9, 620);
    for (let i = 0; i < 6; i++) fx.clouds.add(SMOKE, x, y, c * (80 + i * 60), s * (80 + i * 60) - 10, 7 + i, 50, 0.6, 0.4);
  },
  BLAST(fx, e, x, y) { const w = e.kind === 'cannon' ? CANNON : LAUNCHER; blast(fx, x, y, e.vx, e.vy, w.blast, w.force, w === CANNON); },
  EXPLOSION(fx, e, x, y) { blast(fx, x, y, 0, 1, BLAST.radius / UNIT, CANNON.force, true); },
  CELL_BREAK(fx, e, x, y) {
    const kind = fx.tileKind(e.col, e.row);
    fx.rubble.breakCell(x, y, e.vx || 0, e.vy || 0, kind, CELL_UNITS); cellDust(fx, x, y, kind === 3 ? 0.5 : 1);
  },
  DEBRIS_LAND(fx, e, x, y) { const kind = fx.tileKind(e.col, e.row); fx.rubble.breakCell(x, y, 0, e.vy / UNIT * 0.2, kind, CELL_UNITS); cellDust(fx, x, y, 1); },
  COLLAPSE(fx, e) { if (e.cellsCount > 11) fx.shake.add(clamp(e.cellsCount / 160, 0.08, 0.4)); },
  LAND(fx, e, x, y) {
    const q = e.force, r = fx.clouds.rng, n = 4 + q * 16 | 0;
    fx.shake.add(clamp(0.05 + q * 0.55, 0, 0.6));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      fx.clouds.add(DUST, x + s * (20 + r() * 30), y - 6, s * (90 + r() * 330) * (0.5 + q), -12 - r() * 46, 10 + q * 9, 58, 0.7 + r() * 0.6, 0.38);
    }
    if (q > 0.2) fx.particles.add({ kind: 'wave', x, y: y - 3, r: 40, grow: 620 * (0.5 + q), life: 0.32 });
  },
  DASH(fx, e, x, y) {
    const r = fx.clouds.rng;
    for (let i = 0; i < 9; i++) fx.clouds.add(SMOKE, x - e.dir * 30, y + (r() - 0.5) * 50, -e.dir * (180 + r() * 260), (r() - 0.5) * 60, 9, 60, 0.5, 0.34);
  },
  FOOTSTEP(fx, e) { fx.shake.add(0.018 * e.weight); },
  DUST(fx, e, x, y) { fx.particles.dust(x, y, e.power, e.dir, BODY_HEIGHT); },
  RAM(fx, e, x, y) { fx.shake.add(0.12); spark(fx, x, y, -e.dir, -0.4, 7, 380); },
  HIT_ENEMY(fx, e, x, y) { spark(fx, x, y, 0, -1, 5, 380); },
  HIT_CELL(fx, e, x, y) { spark(fx, x, y, 0, -1, 4, 300); },
  DEBRIS_HIT(fx, e, x, y) { spark(fx, x, y, 0, -1, 5, 320); cellDust(fx, x, y, 0.5); },
  GNAW(fx, e, x, y) { spark(fx, x, y, 0, -1, 2, 260); cellDust(fx, x, y, 0.3); },
  IMPACT(fx, e, x, y) { fx.shake.add(0.3); cellDust(fx, x, y, 1); cellDust(fx, x, y, 1); fx.particles.add({ kind: 'ring', x, y, r: 20, grow: 300, life: 0.2 }); },
  CLASH(fx, e, x, y) {
    fx.shake.add(0.45); flash(fx, x, y, 190); spark(fx, x, y, 0, -1, 26, 760, 6.28);
    fx.particles.add({ kind: 'ring', x, y, r: 26, grow: 420, life: 0.3 });
  },
  PART_LOST(fx, e, x, y) { spark(fx, x, y, 0, -1, 14, 520, 3); },
  DEATH(fx, e, x, y) {
    const r = fx.clouds.rng, elite = e.kind === 'elite', n = elite ? 6 : 2;
    spark(fx, x, y, 0, -1, elite ? 16 : 6, 460, 4);
    for (let i = 0; i < n; i++) fx.clouds.add(SMOKE, x + (r() - 0.5) * 30, y + (r() - 0.5) * 40, (r() - 0.5) * 90, -20 - r() * 40, 9, 40, 0.7 + r() * 0.5, 0.4);
    if (elite) { flash(fx, x, y, 130); fx.shake.add(0.2); }
  },
  OVERHEAT(fx, e, x, y) {
    const r = fx.clouds.rng;
    for (let i = 0; i < 8; i++) fx.clouds.add(SMOKE, x + (r() - 0.5) * 30, y - 20, (r() - 0.5) * 120, -40 - r() * 60, 7, 40, 0.8, 0.4);
  },
  MECH_HIT(fx, e, x, y) { if (e.heavy) { fx.figure.flash = HIT_FLASH; fx.shake.add(0.12); } spark(fx, x, y, 0, -1, 6, 380, 3); },
  PART_BROKEN(fx, e, x, y, state) { breakOff(fx.figure, state.mech.body, e.slot); spark(fx, x, y, 0, -1, 12, 480, 4); },
  MECH_DOWN(fx, e, x, y, state) { breakOff(fx.figure, state.mech.body, null); fx.shake.add(0.4); flash(fx, x, y, 150); },
};

export function effectEvent(fx, e, state) {
  const handle = HANDLERS[e.type];
  if (handle) handle(fx, e, unitX(e.x ?? 0), unitY(e.y ?? 0), state);
}

// Smoke, flames and dust the mech leaves behind while it moves.
function trail(fx, state) {
  const body = state.mech.body, { drive } = body, r = fx.clouds.rng;
  if (body.base === 'wreck') return;
  if (drive.power > 0.3 && r() < 0.35 * drive.power) {
    const p = body.pose.mid, height = altitude(body);
    fx.clouds.add(SMOKE, p.x - body.facing * 24, p.y + 30, drive.plumeX * 260, drive.plumeY * 260, 5, 34, 0.45, 0.16);
    if (airborne(body) && height > 0 && height < 150 && r() < 0.5) { // the jets stir up the street
      const s = r() < 0.5 ? -1 : 1;
      fx.clouds.add(DUST, body.x + s * 20, drive.feetY + height - 6, s * (160 + r() * 200) * (1 - height / 150), -14, 12, 60, 0.7, 0.30);
    }
  } else if (drive.slide > 0.4 && r() < 0.6) {
    fx.clouds.add(DUST, body.x - Math.sign(body.moveV) * 30, drive.feetY - 6, -body.moveV * 0.12, -40, 9, 70, 0.7, 0.34);
  }
}

function step(fx, state, h) {
  fx.time += h;
  fx.clouds.step(h, WIND); fx.particles.step(h); fx.shake.step(h); fx.rubble.update(h);
  trail(fx, state);
  for (const p of state.projectiles) {
    if (p.active && p.kind === 'rocket' && ((p.t * 60 | 0) & 1) === 0) fx.clouds.add(SMOKE, unitX(p.x - p.vx * 0.016), unitY(p.y - p.vy * 0.016), 0, 0, 4, 17, 0.75, 0.34);
  }
  for (const b of fx.flashes) b.t += h;
  fx.flashes = fx.flashes.filter(b => b.t < FLASH_TIME);
  for (const o of fx.fires) { // a fire sinks with whatever it burns on
    o.t += h; o.check -= h;
    if (o.check <= 0) { o.check = 0.15; o.y = fx.floorAt(o.x, o.y); }
    o.k = Math.min(1, o.t * 4, (o.life - o.t) / 2) * o.size;
  }
  fx.fires = fx.fires.filter(o => o.t < o.life);
  for (const d of fx.ghosts) d.t += h;
  while (fx.ghosts.length && fx.ghosts[0].t >= GHOST_TIME) fx.ghosts.shift();
  stepLoose(fx.figure.loose, h, fx);
  fx.figure.flash = Math.max(0, fx.figure.flash - h);
  for (const e of state.enemies) fx.enemyFlash.set(e, Math.max(0, (fx.enemyFlash.get(e) || 0) - h));
}

export function updateEffects(fx, state, events, dt) {
  const { figure } = fx, { mech } = state;
  if (fx.frame !== mech.frame) { // parts were swapped
    fx.frame = mech.frame; figure.list = partList(mech.frame); figure.missing.clear(); figure.loose.length = 0;
    for (const [slot, s] of Object.entries(mech.slots)) if (s.broken) breakOff(figure, mech.body, slot);
  }
  for (const e of events) effectEvent(fx, e, state);
  for (const e of state.enemies) { // a white flash on every enemy that lost health
    if (fx.hp.has(e) && e.hp < fx.hp.get(e)) fx.enemyFlash.set(e, HIT_FLASH);
    fx.hp.set(e, e.hp);
  }
  for (fx.rest += dt; fx.rest >= STEP - 1e-9; fx.rest -= STEP) step(fx, state, STEP);
}
