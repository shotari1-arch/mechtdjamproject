// render/renderer.js - composes the frame in a small pixel buffer that CSS scales up by a whole number.
// Only reads state and its events. Order: sky, world layer times the light map, dust behind, figures, effects, bloom, overlay.
import { DEFAULT_PAINTS, PAINTS } from '../data/paints.js';
import { KILL_CAM } from '../data/tuning.js';
import { groundAt } from '../sim/body/ground.js';
import { viewPose } from '../sim/body/body.js';
import { createCamera, defaultZoom, resizeCamera, restMargin, screenToWorld, updateCamera, worldToScreen, ZOOMS } from './camera.js';
import { drawEnemy, drawEnemyMarks, enemyPicture, rampsOf } from './enemyFigures.js';
import { drawFodder, wreckPicture } from './fodderFigure.js';
import { createEffects, updateEffects } from './fx/effects.js';
import { fallOf } from './fx/eliteDamage.js';
import { SLOTS } from './fx/mechDamage.js';
import { collectLights, lightsNear } from './lights.js';
import { drawArrow, drawCrosshair, drawGoal, drawMark } from './overlay.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { groupRamps, paintRamps } from './pixel/materials.js';
import { FIGURE_SIZE, drawMechFigure } from './pixel/mechFigure.js';
import { RAMPS, SCALE, clamp, css, makeCanvas } from './pixel/palette.js';
import { drawShadow } from './pixel/sprites.js';
import { createCity, drawCity, drawFalling, inView, tileKind } from './scene/city.js';
import { breakLamps, createLamps, drawHangar, drawLampCones, drawLampGlow, drawLamps } from './scene/fixtures.js';
import { layer } from './scene/layers.js';
import { bloom, lightWorld } from './scene/lighting.js';
import { WEAPON_FIGURES } from '../data/weaponFigures.js';
import { drawClouds, drawCuts, drawFires, drawFlashes, drawGibs, drawParticles, drawShards } from './scene/movers.js';
import { coreOf } from './pixel/rigPose.js';
import { drawBeam, drawProjectiles } from './scene/shots.js';
import { drawLift, drawLine, drawNotes, drawTowerShots, paintTowers } from './scene/towers.js';
import { drawBackdrop, drawBackdropGlow, drawFront } from './scene/sky.js';
import { createStamps, drawStreet, drawWet } from './scene/street.js';
import { pxX, pxY, streetX, streetY } from './space.js';
import { towerPicture } from './towerFigure.js';
import { drawDrone } from './droneFigure.js';
import { createMagnifier } from './magnifier.js';
import { createWorkshop, drawSkeleton } from './workshopView.js';

const MECH_LIGHTS = 6, ENEMY_LIGHTS = 3, WORN = 0.4; // WORN: wear of what is left of a broken part

export function createRenderer(canvas) {
  const g = canvas.getContext('2d', { alpha: false }), look = { paints: { ...DEFAULT_PAINTS }, skeleton: false, zoom: defaultZoom(window.innerHeight) };
  const figure = new FigureBuffer(...FIGURE_SIZE), sieves = {}, pose = {}, workshop = createWorkshop(look), magnify = createMagnifier(canvas);
  let cam = null, fx = null, city = null, lamps = null, stamps = null, frames = 0, pieces = null, veil = null;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight, scale = workshop.open ? Math.max(1, Math.floor(Math.min(w / 640, h / 360))) : look.zoom;
    resizeCamera(cam, w, h, scale);
    canvas.width = cam.w; canvas.height = cam.h; canvas.style.width = cam.w * scale + 'px'; canvas.style.height = cam.h * scale + 'px';
    g.imageSmoothingEnabled = false;
  }
  // A new run starts with a fresh city, effects and camera.
  function reset(state) {
    cam = createCamera(state.mech.body); city = createCity(state.grid, state.layout || undefined); lamps = createLamps(); stamps = createStamps();
    fx = createEffects(state, (c, r) => tileKind(city, c, r), (e, part) => fx.elites.has(e) && enemyPicture(fx.elites.get(e), e, fx.time, part), wreckPicture);
    resize();
  }
  window.addEventListener('resize', () => { if (cam) resize(); });

  const sieve = c => { // a checkerboard of one color, for dash ghosts
    if (!sieves[c]) { const k = makeCanvas(2, 2), q = k.getContext('2d'); q.fillStyle = c; q.fillRect(0, 0, 1, 1); q.fillRect(1, 1, 1, 1); sieves[c] = g.createPattern(k, 'repeat'); }
    return sieves[c];
  };

  // A buffer of the size of the picture, at its place in the world.
  function overPicture(old) {
    const b = old && old.w === cam.w && old.h === cam.h ? old : new FigureBuffer(cam.w, cam.h);
    b.clear(); b.ox = cam.kx; b.oy = cam.ky;
    return b;
  }

  function drawMech(state, L, glow, alpha) {
    const { mech } = state, body = mech.body, V = viewPose(body, alpha, pose), x = body.pose.mid.x * SCALE, y = body.pose.mid.y * SCALE, lights = lightsNear(L, x, y, MECH_LIGHTS), wear = {};
    for (const k in SLOTS) for (const group of SLOTS[k].groups) wear[group] = mech.slots[k].broken ? WORN : 0;
    for (const i of [1, 0]) {
      if (!body.legs[i]) continue;
      const a = V['ankle' + i], ground = groundAt(body, a.x);
      drawShadow(g, a.x * SCALE, ground * SCALE, 24 * clamp(1 - (ground - a.y) / 130, 0, 1) * body.kit.parts.legs.bulk ** 0.5);
    }
    const f = fx.figure;
    drawMechFigure(figure, V, body, { paints: look.paints, list: f.list, motion: f.motion, leftArm: f.leftArm, damage: f.damage, shields: f.shields, veil, flash: f.flash > 0, wear, lights });
    const image = figure.commit();
    if (body.drive.dash && frames % 4 === 0) {
      const k = makeCanvas(figure.w, figure.h), q = k.getContext('2d');
      q.drawImage(image, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = sieve(css(PAINTS[look.paints.chest].flame === 'ice' ? '#37a5cd' : '#e46b26')); q.fillRect(0, 0, k.width, k.height);
      fx.ghosts.push({ image: k, x: figure.ox, y: figure.oy, t: 0 });
    }
    g.drawImage(image, figure.ox, figure.oy);
    glow.globalCompositeOperation = 'destination-out'; glow.drawImage(image, figure.ox, figure.oy); glow.globalCompositeOperation = 'source-over'; // covers the lights behind, adds its own
    glow.globalAlpha = 0.4; glow.drawImage(figure.commitGlow(), figure.ox, figure.oy); glow.globalAlpha = 1;
    drawPieces([f.damage], { groups: groupRamps(look.paints) }, L, glow);
  }

  function beam(g, { mech }, glow) { if (mech.beam) drawBeam(g, mech.beam, coreOf(fx.figure.motion, mech.body.facing), mech.slots.rightArm.weapon.beam.time, glow); }

  function drawDrones(state, L, glow) {
    if (!state.drones.length) return;
    pieces = overPicture(pieces);
    const ramps = paintRamps(look.paints.leftArm), colors = RAMPS[PAINTS[look.paints.leftArm].flame]; // they come out of the left arm
    for (const d of state.drones) {
      drawDrone(pieces, d, { ramps, colors, t: fx.time, power: d.cd < 0.1 || state.focus.enemy ? 1 : 0.5 }, lightsNear(L, pxX(d.x), pxY(d.y), ENEMY_LIGHTS));
    }
    g.drawImage(pieces.commit(), cam.kx, cam.ky); glow.drawImage(pieces.commitGlow(), cam.kx, cam.ky);
  }

  // Behind everyone who fights: the towers, the free places and the carrier.
  function drawTowers(state, L, glow) {
    pieces = overPicture(pieces);
    if (!paintTowers(pieces, state, fx, look.paints.chest, (x, y) => lightsNear(L, x, y, ENEMY_LIGHTS), cam.kx, cam.kx + cam.w)) return;
    g.drawImage(pieces.commit(), cam.kx, cam.ky); glow.drawImage(pieces.commitGlow(), cam.kx, cam.ky);
    drawLift(g, state, fx.time); drawLift(glow, state, fx.time);
  }

  // What came off the figures and still moves. damages: PartDamage[]. paint: { ramps } or { groups: ramps of each group }
  function drawPieces(damages, paint, L, glow) {
    const seen = damages.filter(d => d.bodies.some(b => b.x > cam.kx - 60 && b.x < cam.kx + cam.w + 60));
    if (!seen.length) return;
    pieces = overPicture(pieces);
    for (const d of seen) d.draw(pieces, { ...paint, wear: WORN }, (x, y) => lightsNear(L, x, y, ENEMY_LIGHTS));
    g.drawImage(pieces.commit(), cam.kx, cam.ky); glow.drawImage(pieces.commitGlow(), cam.kx, cam.ky);
  }

  function drawWorld(state, alpha) {
    const { kx, ky, w, h } = cam, x0 = kx - 40, x1 = kx + w + 40, L = collectLights(state, fx, city, lamps, look.paints.chest, kx, kx + w), toWorld = q => q.setTransform(1, 0, 0, 1, -kx, -ky), toScreen = q => q.setTransform(1, 0, 0, 1, 0, 0);
    frames++;
    toScreen(g);
    const floor = -ky, rest = h - Math.min(restMargin(cam), h); // row of the street now, and while the mech stands
    drawBackdrop(g, w, h, kx, floor, rest, fx.time);
    // glow: everything that shines. world: walls and street, multiplied by the light map.
    const glow = layer('glow', w, h), world = layer('world', w, h);
    drawBackdropGlow(glow, w, kx, floor, rest);
    toWorld(world); toWorld(glow);
    drawCity(world, city, x0, x1);
    const signs = layer('signs', w, h); toWorld(signs);
    drawHangar(world, signs, x0); drawLamps(world, lamps, x0, x1); drawStreet(world, fx.rubble, stamps, kx, w, ky + h); drawFalling(world, city, state.debris, x0, x1);
    toScreen(glow); glow.globalCompositeOperation = 'destination-out'; glow.drawImage(world.canvas, 0, 0); glow.globalCompositeOperation = 'source-over'; glow.drawImage(signs.canvas, 0, 0); toWorld(glow);
    for (const b of city.buildings) {
      if (!inView(b, x0, x1)) continue;
      glow.drawImage(b.glow, b.x, b.y);
      if (b.sign) { world.drawImage(b.sign.board, b.sign.x, b.sign.y); if (b.sign.on) { world.drawImage(b.sign.tubes, b.sign.x, b.sign.y); glow.drawImage(b.sign.tubes, b.sign.x, b.sign.y); } }
    }
    drawLampGlow(glow, lamps, x0, x1);
    toScreen(g); lightWorld(g, world, w, h, kx, ky, L, city.buildings, glow.canvas);
    toWorld(g); g.globalCompositeOperation = 'lighter'; drawLampCones(g, lamps, x0, x1); g.globalCompositeOperation = 'source-over';
    drawClouds(g, fx.clouds, x0, x1, 0);
    drawTowers(state, L, glow);
    for (const d of fx.ghosts) g.drawImage(d.image, d.x, d.y);
    for (const bodies of fx.wreckPieces.values()) drawGibs(g, glow, bodies, x0, x1);
    veil = overPicture(veil);
    for (const e of state.enemies) {
      const o = { flash: (fx.enemyFlash.get(e) || 0) > 0, lights: lightsNear(L, pxX(e.x), pxY(e.y - e.h / 2), ENEMY_LIGHTS) };
      const push = Math.round(fx.enemyPush.get(e) || 0); // it jerks under every hit
      if (push) { g.translate(push, 0); glow.translate(push, 0); }
      if (e.kind === 'fodder') drawFodder(g, glow, e, fx.time, { ...o, damage: (fx.fodder.get(e) || {}).damage }, x0, x1);
      else drawEnemy(g, glow, fx.elites.get(e), e, fx.time, { ...o, shields: fx.enemyShields.get(e), veil }, x0, x1);
      if (push) { g.translate(-push, 0); glow.translate(-push, 0); }
    }
    for (const { enemy: e, figure: f } of fx.falls) drawEnemy(g, glow, f, e, fx.time, { lights: lightsNear(L, pxX(e.x), pxY(e.y - e.h / 2), ENEMY_LIGHTS) }, x0, x1);
    drawPieces([...fx.fodder.values()].map(f => f.damage), { ramps: rampsOf('fodder') }, L, glow); drawGibs(g, glow, fx.gibs, x0, x1);
    drawLine(g, state, fx, fx.time); drawMech(state, L, glow, alpha); drawDrones(state, L, glow); drawCuts(g, fx.cuts, WEAPON_FIGURES.trail);
    drawFires(g, fx.fires, fx.time, x0, x1, false); drawShards(g, fx.rubble, x0, x1); drawProjectiles(g, state.projectiles, false); drawTowerShots(g, state, fx, fx.time); beam(g, state, false);
    drawClouds(g, fx.clouds, x0, x1, 1); drawClouds(g, fx.clouds, x0, x1, 2); drawParticles(g, fx.particles.list, false); drawFlashes(g, fx.flashes);
    g.drawImage(veil.commit(), kx, ky); // over the explosion that hit it, or nobody sees the shield
    toScreen(g); drawWet(g, w, h, kx, floor); toWorld(g);
    for (const e of state.enemies) drawEnemyMarks(g, glow, e, fx.time, x0, x1);
    drawFires(glow, fx.fires, fx.time, x0, x1, true); drawCuts(glow, fx.cuts, WEAPON_FIGURES.trail); drawProjectiles(glow, state.projectiles, true); drawTowerShots(glow, state, fx, fx.time); drawLine(glow, state, fx, fx.time); beam(glow, state, true); drawClouds(glow, fx.clouds, x0, x1, 2); drawParticles(glow, fx.particles.list, true); drawFlashes(glow, fx.flashes); glow.drawImage(veil.commitGlow(), kx, ky);
    drawNotes(g, fx);
    toScreen(g); bloom(g, glow, w, h); drawFront(g, w, h, kx);
    if (look.skeleton) drawSkeleton(g, pose, kx, ky);
    drawArrow(g, cam, state); drawGoal(g, cam, state); drawMark(g, cam, state, fx.time); drawCrosshair(g, cam, state, fx.time);
  }

  // What the kill cam looks at: first the enemy and a little of the mech in front of it, then the trunk of the falling machine, and
  // in the end the place where it has blown up.
  function shotOf({ shot, zoom }, { mech }) {
    if (!shot || !zoom) return null;
    if (shot.coming) {
      const { enemy: e } = shot, off = (mech.x - e.x) * KILL_CAM.toward;
      shot.x = e.x; shot.y = e.y - e.h / 2;
      return { x: e.x + Math.max(-KILL_CAM.wide, Math.min(KILL_CAM.wide, off)), y: shot.y, zoom };
    }
    const at = fallOf(fx, shot.enemy);
    if (at) { shot.x = streetX(at.x); shot.y = streetY(at.y); }
    return { x: shot.x, y: shot.y, zoom };
  }

  // alpha: how far the picture is between the last two simulation steps. killCam: see killCam.js.
  function render(state, events, dt, alpha, killCam) {
    if (workshop.open) { magnify(null); workshop.draw(g, cam, state, dt); return; }
    updateEffects(fx, state, events, dt, killCam.pace); breakLamps(lamps, fx.burstLamps.splice(0));
    updateCamera(cam, state, events, fx.shake.offset, dt, shotOf(killCam, state));
    drawWorld(state, alpha);
    magnify(cam);
  }

  return {
    render, reset, resize, look, workshop,
    screenToWorld: (x, y) => screenToWorld(cam, x, y),
    worldToScreen: (x, y) => worldToScreen(cam, x, y),
    towerPicture: (type, level) => towerPicture(type, level, paintRamps(look.paints.chest), RAMPS[PAINTS[look.paints.chest].flame]),
    nextZoom() { look.zoom = look.zoom % ZOOMS + 1; resize(); },
  };
}
