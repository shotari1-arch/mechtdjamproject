// render/fx/effects.js - everything that burns, flies, smokes and shakes, driven by state.events.
// Works in body units at fixed steps; reads the state, never writes it. No Canvas here.
import { DAMAGE, SHIELD } from '../../data/damage.js';
import { BODY_HEIGHT, CELL_UNITS, UNIT } from '../../data/kits.js';
import { PROJECTILES } from '../../data/projectiles.js';
import { BLAST } from '../../data/tuning.js';
import { altitude, airborne } from '../../sim/body/status.js';
import { createMechWorld } from '../../sim/mechWorld.js';
import { SCALE, clamp } from '../pixel/palette.js';
import { WORLD_UNITS, unitX, unitY } from '../space.js';
import { Clouds, DUST, FIRE, PLASMA, SMOKE } from './clouds.js';
import { dropElite, endFall, fallOf, hitElite, hitFall, kickElite, loseElitePart, stepElites } from './eliteDamage.js';
import { breakFodder, crumble, hitFodder, killFodder, stepFodder } from './fodderDamage.js';
import { ageGibs, shatter } from './gibs.js';
import { ICE, IMPACTS, flash, spark, strikeSparks } from './impacts.js';
import { launchLook, muzzleFire, stepBeamLook, vortexLook } from './launches.js';
import { blowUp, breakSlot, createFigure, hitSlot, muzzleOf, remountFigure, stepFigure, workArm } from './mechDamage.js';
import { Particles } from './particles.js';
import { SKILL_EVENTS, stepSkills } from './skills.js';
import { TOWER_EVENTS, stepTowerLooks } from './towerLooks.js';
import { kickPieces, stepPieces } from './pieces.js';
import { Rubble } from './rubble.js';
import { Shake } from './shake.js';

const STEP = 1 / 60, WIND = 14, FLASH_TIME = 0.22, GHOST_TIME = 0.22, HIT_FLASH = 0.06, MAX_GIBS = 70, BRUSH = 16; // BRUSH: [game px] how close a shot passes a piece that it touches
const STREAMS = new Set(['incendiary', 'laser']); // they hit many times a second: a white flash for each would hide what they do

// tileKind(col, row): what the cell was made of, for the look of its shards. picture(enemy, part): its last picture,
// with a lost machine part still on (see shatter() in gibs.js); without it elites vanish when they die. bake(body): the
// picture of a piece of a wreck (see wreckPicture() in fodderFigure.js); without it fodder leaves nothing.
export function createEffects(state, tileKind, picture = null, bake = null) {
  const world = createMechWorld(state), rubble = new Rubble(WORLD_UNITS, world.solid);
  const fx = {
    time: 0, rest: 0, world, rubble, tileKind, picture, bake, clouds: new Clouds(), particles: new Particles(), shake: new Shake(),
    flashes: [], cuts: [], fires: [], burstLamps: [], ghosts: [], gibs: [], bolts: [], notes: [], leaving: null, // the last three: see towerLooks.js
    enemyFlash: new WeakMap(), enemyPush: new WeakMap(), // enemy -> [px] how far a hit has thrown its picture
    enemyShields: new WeakMap(), // elite -> { part: see drawShield in pixel/shields.js }
    elites: new Map(), falls: [], // see eliteDamage.js
    fodder: new Map(), wreckPieces: new Map(), // see fodderDamage.js
    groundAt: x => -rubble.heightAt(x),
    floorAt: (x, y) => Math.min(world.surface(x, y - 24), -rubble.heightAt(x)),
  };
  fx.figure = createFigure(state, fx);
  return fx;
}

const isCold = by => by === 'plasma';
// The enemy, or one machine part of it, comes apart the way its killer works.
function tearApart(fx, e, by, part) {
  const snap = fx.picture && e.enemy && fx.picture(e.enemy, part);
  if (!snap) return;
  fx.gibs.push(...shatter(snap, by, e.dx || 0, e.dy || 0, fx.clouds.rng, snap.part));
  if (fx.gibs.length > MAX_GIBS) fx.gibs.splice(0, fx.gibs.length - MAX_GIBS);
}
// A shield that took a blow; a broken one goes out with a bang.
function shieldLight(fx, at, broken) {
  if (!at) return;
  spark(fx, ...at, 0, -1, broken ? 24 : 12, broken ? 620 : 440, 6, true);
  if (!broken) { flash(fx, ...at, 62, ICE); fx.particles.add({ kind: 'ring', x: at[0], y: at[1], r: 10, grow: 260, life: 0.2, cold: true }); }
  if (!broken) return;
  flash(fx, ...at, 110, ICE); fx.shake.add(0.26);
  fx.particles.add({ kind: 'ring', x: at[0], y: at[1], r: 14, grow: 380, life: 0.24, cold: true });
}

// The shield of one part of an elite lights up where it was hit; left: 0 = it bursts.
function lightEnemy(fx, { enemy, part }, x, y, left) {
  const all = fx.enemyShields.get(enemy) || {};
  fx.enemyShields.set(enemy, all);
  all[part] = { x: x * SCALE, y: y * SCALE, ox: x - unitX(enemy.x), oy: y - unitY(enemy.y), t: 0, left, seed: fx.time * 60 | 0 };
}

// Metal and paint fly off where something is torn apart.
function burst(fx, [x, y], { dx, dy }, n = 12) {
  const r = fx.clouds.rng;
  for (let i = 0; i < n; i++) fx.rubble.shard(x + (r() - 0.5) * 16, y + (r() - 0.5) * 16, (dx || 0) * 160 + (r() - 0.5) * 420, (dy || 0) * 120 - 60 - r() * 260, 2.6 + r() * 4, i % 3 ? 1 : 5);
  for (let i = 0; i < 4; i++) fx.clouds.add(FIRE, x, y, (dx || 0) * 90 + (r() - 0.5) * 140, -30 - r() * 90, 9, 40, 0.28, 0.95);
}

function cellDust(fx, x, y, power) {
  const r = fx.clouds.rng, n = power > 0.9 ? 2 : r() < power ? 1 : 0, S = CELL_UNITS;
  for (let i = 0; i < n; i++) {
    fx.clouds.add(DUST, x + (r() - 0.5) * S, y + (r() - 0.5) * S, (r() - 0.5) * 120, -r() * 40, 14 + power * 12, 34, 1.1 + r() * 1.3, 0.22 + power * 0.20);
  }
}

// What is left of an enemy that is destroyed.
function comeApart(fx, e, x, y) {
  const r = fx.clouds.rng, elite = e.kind === 'elite', cold = isCold(e.by), n = (elite ? 6 : 2) * (e.by === 'blast' ? 2 : 1);
  if (e.kind === 'fodder') killFodder(fx, e); else tearApart(fx, e, e.by);
  spark(fx, x, y, 0, -1, elite ? 16 : 6, 460, 4, cold);
  if (cold) for (let i = 0; i < n * 3; i++) fx.clouds.add(PLASMA, x + (r() - 0.5) * 30, y + (r() - 0.5) * 50, 0, -30 - r() * 70, 5, -4, DAMAGE.plasma.gibs.melt * r(), 0.9);
  else     for (let i = 0; i < n; i++) fx.clouds.add(SMOKE, x + (r() - 0.5) * 30, y + (r() - 0.5) * 40, (r() - 0.5) * 90, -20 - r() * 40, 9, 40, 0.7 + r() * 0.5, 0.4);
  if (elite) { flash(fx, x, y, 130, cold ? ICE : 1); fx.shake.add(0.2); }
  if (elite) { burst(fx, [x, y], { dx: 0, dy: -1 }, 16); for (let i = 0; i < 9; i++) fx.clouds.add(FIRE, x + (r() - 0.5) * 50, y - r() * 24, (r() - 0.5) * 220, -40 - r() * 120, 11, 52, 0.42, 0.95); }
}

const HANDLERS = {
  ...SKILL_EVENTS,
  ...TOWER_EVENTS,
  SHOT(fx, e, x, y, state) {
    if (e.arm != null) [x, y] = muzzleOf(fx.figure, x, y, e.arm);
    workArm(fx.figure, e, state.mech.body.kit.mass); if (e.arm == null) kickElite(fx, e, state.enemies); muzzleFire(fx, e, x, y);
    if (launchLook(fx, e, x, y)) return;
    const c = Math.cos(e.angle), s = Math.sin(e.angle), { by, guided, visual } = PROJECTILES[e.kind], cold = isCold(by);
    if (visual.flash) flash(fx, x, y, visual.flash, visual.light === ICE ? ICE : 1);
    if (guided || visual.burns) return;
    if (visual.effect === 'small') { fx.shake.add(0.03); spark(fx, x, y, c, s, 3, 480, 1); return; }
    fx.shake.add(cold ? 0.07 : 0.16); spark(fx, x, y, c, s, 9, 620, 1.6, cold);
    if (cold) { for (let i = 0; i < 5; i++) fx.clouds.add(PLASMA, x, y, c * (60 + i * 90), s * (60 + i * 90), 6 - i * 0.8, 20, 0.22, 0.9); return; }
    for (let i = 0; i < 6; i++) fx.clouds.add(SMOKE, x, y, c * (80 + i * 60), s * (80 + i * 60) - 10, 7 + i, 50, 0.6, 0.4);
  },
  BEAM(fx, e, x, y, state) { workArm(fx.figure, e, state.mech.body.kit.mass); flash(fx, x, y, 130, ICE); fx.particles.add({ kind: 'ring', x, y, r: 90, grow: -300, life: 0.26, cold: true }); fx.shake.add(0.2); },
  BLAST(fx, e, x, y) { const p = PROJECTILES[e.kind]; kickPieces(fx.gibs, x * SCALE, y * SCALE, (p.blast * 1.5 + 16) * SCALE, 120 + p.force); fx.rubble.blast(x, y, p.blast, p.force); IMPACTS[p.visual.effect](fx, x, y, e.vx, e.vy, p.blast); },
  EXPLOSION(fx, e, x, y) { const R = BLAST.radius / UNIT; fx.rubble.blast(x, y, R, PROJECTILES.shell.force); IMPACTS.shell(fx, x, y, 0, 1, R); },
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
  QUAKE(fx, e, x, y) { // a heavy blow ends in the ground
    const r = fx.clouds.rng;
    fx.shake.add(0.2); fx.particles.add({ kind: 'wave', x, y: y - 3, r: 16, grow: 420, life: 0.26 });
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; fx.clouds.add(DUST, x + s * r() * 30, y - 6, s * (80 + r() * 220), -30 - r() * 90, 9, 44, 0.5 + r() * 0.5, 0.36); }
    spark(fx, x, y - 4, 0, -1, 10, 480, 2.4);
  },
  HIT_ENEMY(fx, e, x, y) {
    if (e.blade) { // the sparks fly where the blow goes
      fx.shake.add(e.heavy ? 0.34 : 0.13); flash(fx, x, y, e.heavy ? 130 : 74);
      spark(fx, x, y, e.dx, e.dy - 0.2, e.heavy ? 26 : 12, e.heavy ? 820 : 600, 1.5);
      if (e.heavy) fx.particles.add({ kind: 'ring', x, y, r: 18, grow: 460, life: 0.22 });
      return;
    }
    if (e.strike) { strikeSparks(fx, x, y, e.dx); return; }
    spark(fx, x, y, -e.dx, -e.dy - 0.6, 5, 380, 2, isCold(e.by));
  },
  DEBRIS_HIT(fx, e, x, y) { spark(fx, x, y, 0, -1, 5, 320); cellDust(fx, x, y, 0.5); },
  GNAW(fx, e, x, y) { spark(fx, x, y, 0, -1, 2, 260); cellDust(fx, x, y, 0.3); },
  IMPACT(fx, e, x, y) { fx.shake.add(0.3); cellDust(fx, x, y, 1); cellDust(fx, x, y, 1); fx.particles.add({ kind: 'ring', x, y, r: 20, grow: 300, life: 0.2 }); },
  CLASH(fx, e, x, y) {
    fx.shake.add(0.45); flash(fx, x, y, 190); spark(fx, x, y, 0, -1, 26, 760, 6.28);
    fx.particles.add({ kind: 'ring', x, y, r: 26, grow: 420, life: 0.3 });
  },
  PART_HIT(fx, e, x, y) {
    const fodder = e.enemy.kind === 'fodder';
    if (!fodder) hitElite(fx, e);
    if (e.layer === 'shield') { if (e.left > 0) { lightEnemy(fx, e, x, y, e.left); shieldLight(fx, [x, y], false); } return; }
    if (!STREAMS.has(e.by)) fx.enemyFlash.set(e.enemy, HIT_FLASH);
    fx.enemyPush.set(e.enemy, clamp((fx.enemyPush.get(e.enemy) || 0) + Math.sign(e.dx) * (1.2 + Math.min(5, (e.amount || 0) / 9)), -7, 7));
    if (fodder) hitFodder(fx, e); else if (e.left > 0) { spark(fx, x, y, -e.dx, -e.dy - 0.5, 8, 420, 2.4); fx.clouds.add(SMOKE, x, y, 0, -20, 5, 26, 0.5, 0.35); }
  },
  SHIELD_BROKEN(fx, e, x, y, state) {
    if (e.enemy) { lightEnemy(fx, e, x, y, 0); shieldLight(fx, [x, y], true); } else shieldLight(fx, hitSlot(fx, e, state), true);
  },
  PART_LOST(fx, e, x, y) {
    spark(fx, x, y, 0, -1, 14, 520, 3, isCold(e.by));
    if (e.enemy.kind === 'fodder') { breakFodder(fx, e); return; }
    tearApart(fx, e, 'crush', e.part);
    const at = loseElitePart(fx, e);
    if (at) { burst(fx, at, e, 8); flash(fx, ...at, 64); }
  },
  HULK_HIT(fx, e, x, y) {
    const part = hitFall(fx, e);
    spark(fx, x, y, -e.dx, -e.dy - 0.5, 6, 420, 2.4, isCold(e.by)); fx.clouds.add(SMOKE, x, y, 0, -20, 5, 26, 0.5, 0.35);
    if (part) { tearApart(fx, e, 'crush', part); const at = loseElitePart(fx, { ...e, part }); if (at) burst(fx, at, e, 6); }
  },
  HULK_BURST(fx, e, x, y) {
    const { ev } = fx.falls.find(f => f.enemy === e.enemy) || {}, at = fallOf(fx, e.enemy);
    if (ev) comeApart(fx, ev, ...(at ? [at.x / SCALE, at.y / SCALE] : [x, y]));
    endFall(fx, e.enemy);
  },
  WRECK_CRUMBLE(fx, e) { crumble(fx, e.wreck); },
  DEATH(fx, e, x, y) {
    if (e.kind === 'elite' && dropElite(fx, e)) { spark(fx, x, y, e.dx || 0, -1, 18, 560, 3, isCold(e.by)); flash(fx, x, y, 90, isCold(e.by) ? ICE : 1); fx.shake.add(0.16); return; }
    comeApart(fx, e, x, y);
  },
  OVERHEAT(fx, e, x, y) {
    const r = fx.clouds.rng;
    for (let i = 0; i < 8; i++) fx.clouds.add(SMOKE, x + (r() - 0.5) * 30, y - 20, (r() - 0.5) * 120, -40 - r() * 60, 7, 40, 0.8, 0.4);
  },
  MECH_HIT(fx, e, x, y, state) {
    const at = hitSlot(fx, e, state), bare = e.layer === 'armor';
    if (e.heavy) fx.shake.add(0.12);
    if (bare) { if (!STREAMS.has(e.by)) fx.figure.flash = HIT_FLASH; if (at) spark(fx, ...at, -e.dx, -0.5, 8, 420, 2.4); } else if (e.left > 0) shieldLight(fx, at, false);
  },
  PART_BROKEN(fx, e, x, y, state) {
    const at = breakSlot(fx, e, state);
    fx.figure.flash = HIT_FLASH; fx.shake.add(0.3); if (at) burst(fx, at, e);
    if (at) { flash(fx, ...at, 70); spark(fx, ...at, e.dx, e.dy - 0.5, 14, 480, 2.4, isCold(e.by)); fx.clouds.add(isCold(e.by) ? PLASMA : SMOKE, ...at, 0, -20, 8, 40, 0.6, 0.5); }
  },
  MECH_DOWN(fx, e, x, y) { fx.shake.add(0.4); flash(fx, x, y, 150, isCold(e.by) ? ICE : 1); },
  MECH_BLAST(fx, e, x, y, state) {
    const [a, b, by] = blowUp(fx, state), r = fx.clouds.rng;
    IMPACTS.shell(fx, a, b, 0, 1, 120); fx.shake.add(0.6); flash(fx, a, b, 320, isCold(by) ? ICE : 1); burst(fx, [a, b], { dx: 0, dy: -1 }, 26); spark(fx, a, b, 0, -1, 34, 900, 6.28);
    for (let i = 0; i < 16; i++) fx.clouds.add(i % 2 ? SMOKE : FIRE, a + (r() - 0.5) * 60, b - r() * 30, (r() - 0.5) * 260, -60 - r() * 160, 14, 60, i % 2 ? 1.6 : 0.5, i % 2 ? 0.5 : 0.95);
  },
};

export function effectEvent(fx, e, state) {
  const handle = HANDLERS[e.type];
  if (handle) handle(fx, e, unitX(e.x ?? 0), unitY(e.y ?? 0), state);
}

// Smoke, flames and dust the mech leaves behind while it moves.
function trail(fx, state, h) {
  const body = state.mech.body, { drive } = body, r = fx.clouds.rng, often = h / STEP; // in slow motion the same smoke, not more
  if (body.base === 'wreck') return;
  if (drive.power > 0.3 && r() < 0.35 * drive.power * often) {
    const p = body.pose.mid, height = altitude(body);
    fx.clouds.add(SMOKE, p.x - body.facing * 24, p.y + 30, drive.plumeX * 260, drive.plumeY * 260, 5, 34, 0.45, 0.16);
    if (airborne(body) && height > 0 && height < 150 && r() < 0.5) { // the jets stir up the street
      const s = r() < 0.5 ? -1 : 1;
      fx.clouds.add(DUST, body.x + s * 20, drive.feetY + height - 6, s * (160 + r() * 200) * (1 - height / 150), -14, 12, 60, 0.7, 0.30);
    }
  } else if (drive.slide > 0.4 && r() < 0.6 * often) {
    fx.clouds.add(DUST, body.x - Math.sign(body.moveV) * 30, drive.feetY - 6, -body.moveV * 0.12, -40, 9, 70, 0.7, 0.34);
  }
}

// A shot that flies through a piece in the air spins it on and goes its way.
function brushPieces(fx, state) {
  for (const p of state.projectiles) if (p.active && !p.hostile) for (const b of fx.gibs) {
    if (b.rest > 0 || b.brushed === p || Math.hypot(b.x - unitX(p.x) * SCALE, b.y - unitY(p.y) * SCALE) > BRUSH) continue;
    b.brushed = p; b.vx += p.vx * 0.06; b.vy -= 60; b.spin += Math.sign(p.vx) * 5; spark(fx, b.x / SCALE, b.y / SCALE, -Math.sign(p.vx), -0.6, 3, 320, 2);
  }
}

function step(fx, state, h) {
  fx.time += h;
  fx.clouds.step(h, WIND); fx.particles.step(h); fx.shake.step(h); fx.rubble.update(h);
  trail(fx, state, h);
  stepSkills(fx, state, h); stepBeamLook(fx, state);
  for (const p of state.projectiles) {
    const visual = p.active && PROJECTILES[p.kind].visual;
    if (visual && visual.effect === 'plasma' && fx.clouds.rng() < 30 * h) fx.clouds.add(PLASMA, unitX(p.x), unitY(p.y), (fx.clouds.rng() - 0.5) * 40, (fx.clouds.rng() - 0.5) * 40, 5, -8, 0.3, 0.9);
    if (visual && visual.shape === 'vortex') vortexLook(fx, p);
    if (visual && visual.smoke && ((p.t * 60 | 0) & 1) === 0) fx.clouds.add(SMOKE, unitX(p.x - p.vx * 0.016), unitY(p.y - p.vy * 0.016), 0, 0, 4, 17, 0.75, 0.34);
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
  stepTowerLooks(fx, h);
  stepFigure(fx, state, h);
  stepFodder(fx, state, h);
  stepElites(fx, state, h); brushPieces(fx, state);
  stepPieces(fx.gibs, h, (x, y) => fx.floorAt(x / SCALE, y / SCALE) * SCALE);
  fx.gibs = ageGibs(fx.gibs, h);
  for (const e of state.enemies) {
    fx.enemyFlash.set(e, Math.max(0, (fx.enemyFlash.get(e) || 0) - h));
    fx.enemyPush.set(e, (fx.enemyPush.get(e) || 0) * 0.8);
    const shields = fx.enemyShields.get(e), r = fx.clouds.rng;
    for (const k in shields) { const s = shields[k]; s.t += h; s.x = (unitX(e.x) + s.ox) * SCALE; s.y = (unitY(e.y) + s.oy) * SCALE; if (s.t > (s.left > 0 ? SHIELD.time : SHIELD.burst)) delete shields[k]; }
    if (e.burn && r() < 30 * h) fx.clouds.add(isCold(e.burn.by) ? PLASMA : FIRE, unitX(e.x + (r() - 0.5) * e.w), unitY(e.y - r() * e.h), 0, -50 - r() * 50, 3 + r() * 3, -3, 0.35, 0.9);
  }
}

// pace: see advance() in loop.js.
export function updateEffects(fx, state, events, dt, pace = 1) {
  if (fx.figure.frame !== state.mech.frame || fx.figure.leftArm !== state.mech.leftArm || fx.figure.rightArm !== state.mech.rightArm) remountFigure(fx, state);
  for (const e of events) effectEvent(fx, e, state);
  for (fx.rest += dt; fx.rest >= STEP - 1e-9; fx.rest -= STEP) step(fx, state, STEP * pace);
}
