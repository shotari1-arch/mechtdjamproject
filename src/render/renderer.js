// render/renderer.js - composes the frame in a small pixel buffer that CSS scales up by a whole number.
// Only reads state and its events. Order: sky, world layer times the light map, dust behind, figures, effects, bloom, overlay.
import { PAINTS } from '../data/paints.js';
import { groundAt } from '../sim/body/ground.js';
import { viewPose } from '../sim/body/body.js';
import { createCamera, defaultZoom, resizeCamera, screenToWorld, updateCamera, ZOOMS } from './camera.js';
import { drawEnemy, drawEnemyMarks } from './enemyFigures.js';
import { createEffects, updateEffects } from './fx/effects.js';
import { collectLights, lightsNear } from './lights.js';
import { drawArrow, drawCrosshair } from './overlay.js';
import { disc } from './pixel/draw.js';
import { FigureBuffer } from './pixel/figureBuffer.js';
import { paintRamps } from './pixel/materials.js';
import { drawMechFigure } from './pixel/mechFigure.js';
import { SCALE, clamp, css, makeCanvas } from './pixel/palette.js';
import { drawShadow } from './pixel/sprites.js';
import { createCity, drawCity, drawFalling, inView, tileKind } from './scene/city.js';
import { breakLamps, createLamps, drawHangar, drawLampCones, drawLampGlow, drawLamps } from './scene/fixtures.js';
import { layer } from './scene/layers.js';
import { bloom, lightWorld } from './scene/lighting.js';
import { drawClouds, drawFires, drawFlashes, drawParticles, drawProjectiles, drawShards } from './scene/movers.js';
import { drawBackdrop, sun } from './scene/sky.js';
import { createStamps, drawStreet } from './scene/street.js';
import { createWorkshop, drawSkeleton } from './workshopView.js';

const SLOT_OF = { head: 'torso', torso: 'torso', arm0: 'rightArm', arm1: 'leftArm', launcher: 'leftArm', leg0: 'legs', leg1: 'legs', pack: 'booster' };
const MECH_LIGHTS = 6, ENEMY_LIGHTS = 3;

export function createRenderer(canvas) {
  const g = canvas.getContext('2d', { alpha: false }), look = { paint: 'bone', skeleton: false, zoom: defaultZoom(window.innerHeight) };
  const figure = new FigureBuffer(272, 244), small = new FigureBuffer(68, 68), sieves = {}, workshop = createWorkshop(look);
  let cam = null, fx = null, city = null, lamps = null, stamps = null, frames = 0;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight, scale = workshop.open ? Math.max(1, Math.floor(Math.min(w / 640, h / 360))) : look.zoom;
    resizeCamera(cam, w, h, scale);
    canvas.width = cam.w; canvas.height = cam.h; canvas.style.width = cam.w * scale + 'px'; canvas.style.height = cam.h * scale + 'px';
    g.imageSmoothingEnabled = false;
  }
  // A new run starts with a fresh city, effects and camera.
  function reset(state) {
    cam = createCamera(state.mech.body); city = createCity(state.grid); lamps = createLamps(); stamps = createStamps();
    fx = createEffects(state, (c, r) => tileKind(city, c, r));
    resize();
  }
  window.addEventListener('resize', () => { if (cam) resize(); });

  const sieve = c => { // a checkerboard of one color, for dash ghosts
    if (!sieves[c]) { const k = makeCanvas(2, 2), q = k.getContext('2d'); q.fillStyle = c; q.fillRect(0, 0, 1, 1); q.fillRect(1, 1, 1, 1); sieves[c] = g.createPattern(k, 'repeat'); }
    return sieves[c];
  };

  function drawMech(state, L, glow, alpha) {
    const { mech } = state, body = mech.body, V = viewPose(body, alpha), x = body.pose.mid.x * SCALE, y = body.pose.mid.y * SCALE, lights = lightsNear(L, x, y, MECH_LIGHTS), wear = {};
    for (const k in SLOT_OF) { const s = mech.slots[SLOT_OF[k]]; wear[k] = 1 - s.hp / s.maxHp; }
    for (const i of [1, 0]) {
      const a = V['ankle' + i], ground = groundAt(body, a.x);
      drawShadow(g, a.x * SCALE, ground * SCALE, 24 * clamp(1 - (ground - a.y) / 130, 0, 1) * body.kit.parts.legs.bulk ** 0.5);
    }
    const f = fx.figure;
    drawMechFigure(figure, V, body, { paint: look.paint, list: f.list, missing: f.missing, flash: f.flash > 0, wear, lights });
    const image = figure.commit();
    if (body.drive.dash && frames % 4 === 0) {
      const k = makeCanvas(figure.w, figure.h), q = k.getContext('2d');
      q.drawImage(image, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = sieve(css(PAINTS[look.paint].flame === 'ice' ? '#37a5cd' : '#e46b26')); q.fillRect(0, 0, k.width, k.height);
      fx.ghosts.push({ image: k, x: figure.ox, y: figure.oy, t: 0 });
    }
    g.drawImage(image, figure.ox, figure.oy);
    glow.globalCompositeOperation = 'destination-out'; glow.drawImage(image, figure.ox, figure.oy); glow.globalCompositeOperation = 'source-over'; // covers the lights behind, adds its own
    glow.globalAlpha = 0.4; glow.drawImage(figure.commitGlow(), figure.ox, figure.oy); glow.globalAlpha = 1;
    for (const l of f.loose) {
      small.clear(); small.ox = Math.round(l.x) - 34; small.oy = Math.round(l.y) - 34;
      small.part(l.q.id, l.x, l.y, l.angle, { ramps: paintRamps(look.paint), side: l.side, far: false, wear: Math.max(0.35, wear[l.q.group]), power: 0.1 }, lights);
      g.drawImage(small.commit(), small.ox, small.oy);
    }
  }

  function drawWorld(state, alpha) {
    const { kx, ky, w, h } = cam, x0 = kx - 40, x1 = kx + w + 40, L = collectLights(state, fx, city, lamps, look.paint, kx, kx + w), toWorld = q => q.setTransform(1, 0, 0, 1, -kx, -ky), toScreen = q => q.setTransform(1, 0, 0, 1, 0, 0);
    frames++;
    toScreen(g);
    drawBackdrop(g, w, h, kx, ky + h, h - Math.min(116 / cam.scale + 8, h * 0.24) - Math.min(0, ky + h - 74) * 0.12 | 0);
    // glow: everything that shines. world: walls and street, multiplied by the light map.
    const glow = layer('glow', w, h), world = layer('world', w, h), { sx, sy } = sun();
    glow.fillStyle = css('#f2be4c'); disc(glow, sx, sy, 18);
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
    for (const d of fx.ghosts) g.drawImage(d.image, d.x, d.y);
    for (const e of state.enemies) drawEnemy(g, glow, e, fx.time, (fx.enemyFlash.get(e) || 0) > 0, lightsNear(L, e.x * SCALE / 0.7, (e.y - e.h / 2 - state.grid.groundY) * SCALE / 0.7, ENEMY_LIGHTS), x0, x1);
    drawMech(state, L, glow, alpha);
    drawFires(g, fx.fires, fx.time, x0, x1, false); drawShards(g, fx.rubble, x0, x1); drawProjectiles(g, state.projectiles, false);
    drawClouds(g, fx.clouds, x0, x1, 1); drawClouds(g, fx.clouds, x0, x1, 2); drawParticles(g, fx.particles.list, false); drawFlashes(g, fx.flashes);
    for (const e of state.enemies) drawEnemyMarks(g, glow, e, fx.time, x0, x1);
    drawFires(glow, fx.fires, fx.time, x0, x1, true); drawProjectiles(glow, state.projectiles, true); drawClouds(glow, fx.clouds, x0, x1, 2); drawParticles(glow, fx.particles.list, true); drawFlashes(glow, fx.flashes);
    toScreen(g); bloom(g, glow, w, h);
    if (look.skeleton) drawSkeleton(g, state.mech.body.view, kx, ky);
    drawArrow(g, cam, state); drawCrosshair(g, cam, state, fx.time);
  }

  // alpha: how far the picture is between the last two simulation steps.
  function render(state, events, dt, alpha) {
    if (workshop.open) { workshop.draw(g, cam, state, dt); return; }
    updateEffects(fx, state, events, dt); breakLamps(lamps, fx.burstLamps.splice(0));
    updateCamera(cam, state, events, fx.shake.offset, dt);
    canvas.style.transform = cam.zoom > 1.002 ? `scale(${cam.zoom.toFixed(3)})` : '';
    drawWorld(state, alpha);
  }

  return {
    render, reset, resize, look, workshop,
    screenToWorld: (x, y) => screenToWorld(cam, x, y),
    nextZoom() { look.zoom = look.zoom % ZOOMS + 1; resize(); },
  };
}
