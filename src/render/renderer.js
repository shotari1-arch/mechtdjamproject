// render/renderer.js - camera (shake, clash zoom), draw layers, the 3 act palettes, debris decals.
// Only reads state and drains state.events. Canvas draws the battlefield, effects and HP bars above objects.
import { CELL, MAT_EXPLOSIVE, cellTopY } from '../sim/buildings.js';
import { SANDBOX } from '../data/waves.js';
import { createRig, drawMech } from './mechRig.js';
import { createVfx, handleVfxEvent, updateVfx, drawVfx } from './vfx.js';
import { drawFodder, drawElite, hpBar } from './enemySprites.js';

// Act 1 night palette (acts 2-3 recolor later; slice ships act 1 only).
const PALETTE = {
  skyTop: '#07070f', skyBottom: '#161a30', far: '#101222',
  ground: '#14131d', groundLine: '#2c2a3d',
  frame: '#262a44', frameDark: '#1d2138', window: '#ffd98a',
  explosive: '#6e2a1a', explosiveCore: '#ff9a3c',
  hangar: '#1b1e2c', hangarDoor: '#0d0e16',
};

function hash2(a, b) {
  let h = (a * 73856093) ^ (b * 19349663);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const rig = createRig();
  const vfx = createVfx();
  let viewW = 0, viewH = 0;
  const stars = [];
  for (let i = 0; i < 130; i++) stars.push({ x: Math.random(), y: Math.random() * 0.55, s: Math.random() * 1.6 + 0.4 });

  // Auto resolution fallback: pixel fill is the bottleneck,
  // JS is only 2-3 ms/frame). If the hardware cannot hold ~50 fps, the canvas
  // backing store steps down (1 -> 0.85 -> 0.7 -> 0.55) while CSS size stays
  // fullscreen. ?dpr=1 in the URL disables the fallback.
  const autoRes = new URLSearchParams(window.location.search).get('dpr') !== '1';
  let renderScale = 1;
  let fpsTime = 0, fpsFrames = 0, fpsLast = performance.now();

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.max(2, Math.round(viewW * renderScale));
    canvas.height = Math.max(2, Math.round(viewH * renderScale));
  }
  window.addEventListener('resize', resize);
  resize();

  function adaptResolution() {
    const now = performance.now();
    const dt = (now - fpsLast) / 1000;
    fpsLast = now;
    if (!autoRes || dt <= 0 || dt > 0.25) return;
    fpsTime += dt;
    fpsFrames++;
    if (fpsTime >= 2) {
      const avgFps = fpsFrames / fpsTime;
      if (avgFps < 50 && renderScale > 0.55) {
        renderScale = Math.max(0.55, renderScale - 0.15);
        resize();
      }
      fpsTime = 0;
      fpsFrames = 0;
    }
  }

  function screenToWorld(sx, sy) {
    const cam = lastCam;
    return {
      x: cam.x + (sx - viewW / 2) / cam.zoom,
      y: cam.y + (sy - viewH / 2) / cam.zoom,
    };
  }
  const lastCam = { x: SANDBOX.mechStartX, y: SANDBOX.groundY - 320, zoom: 1 };

  function groundAt(state, x) {
    const grid = state.grid;
    if (!grid) return SANDBOX.groundY;
    const col = Math.floor(x / CELL);
    if (col < 0 || col >= grid.cols) return grid.groundY;
    for (let r = grid.rows - 1; r >= 0; r--) {
      if (grid.mat[r * grid.cols + col] > 0) return cellTopY(grid, r);
    }
    return grid.groundY;
  }

  function updateCamera(state, events, rdt) {
    const cam = state.camera;
    const mech = state.mech;
    if (cam.zoomTimer > 0) {
      cam.zoomTimer -= rdt;
      cam.zoomTarget = 1.18;
    } else {
      cam.zoomTarget = 1;
    }
    cam.zoom += (cam.zoomTarget - cam.zoom) * Math.min(1, rdt * 9);
    for (const ev of events) {
      if (ev.type === 'CLASH') cam.shake = Math.max(cam.shake, 15);
      else if (ev.type === 'EXPLOSION') cam.shake = Math.max(cam.shake, 9);
      else if (ev.type === 'COLLAPSE') cam.shake = Math.max(cam.shake, 7);
      else if (ev.type === 'IMPACT') cam.shake = Math.max(cam.shake, 8);
      else if (ev.type === 'HEAVY_LAND') cam.shake = Math.max(cam.shake, 5);
      else if (ev.type === 'MECH_DOWN') cam.shake = Math.max(cam.shake, 12);
    }
    cam.shake = Math.max(0, cam.shake - rdt * 34);
    if (mech) {
      const tx = mech.x + mech.facing * 46;
      cam.x += (tx - cam.x) * Math.min(1, rdt * 5);
    }
    const halfW = viewW / 2 / cam.zoom;
    if (SANDBOX.worldWidth > halfW * 2) cam.x = Math.min(SANDBOX.worldWidth - halfW, Math.max(halfW, cam.x));
    else cam.x = SANDBOX.worldWidth / 2;
    cam.y = SANDBOX.groundY - (viewH / cam.zoom) * 0.32; // ground sits ~82% down the screen
    lastCam.x = cam.x; lastCam.y = cam.y; lastCam.zoom = cam.zoom;
  }

  function drawBackground(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
    const cam = state.camera;
    ctx.fillStyle = '#cfd6ff';
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + s.s * 0.3;
      ctx.fillRect(s.x * viewW - (cam.x * 0.02) % viewW, s.y * viewH, s.s, s.s);
    }
    ctx.globalAlpha = 1;
    // Moon.
    ctx.fillStyle = '#e8e4c9';
    ctx.beginPath();
    ctx.arc(viewW - 130 - cam.x * 0.01 % 60, 84, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#11142a';
    ctx.beginPath();
    ctx.arc(viewW - 118 - cam.x * 0.01 % 60, 76, 23, 0, Math.PI * 2);
    ctx.fill();
    // Far skyline with parallax.
    const horizon = (SANDBOX.groundY - cam.y) * cam.zoom + viewH / 2;
    ctx.fillStyle = PALETTE.far;
    const seg = 170;
    const off = cam.x * 0.35;
    const base = Math.floor(off / seg);
    for (let k = -1; k < viewW / seg + 2; k++) {
      const idx = base + k;
      const bx = k * seg - (off - base * seg);
      const bh = 90 + hash2(idx, 7) * 170;
      ctx.fillRect(bx, horizon - bh, seg - 26, bh);
    }
  }

  function drawHangar(state) {
    const gy = SANDBOX.groundY;
    ctx.fillStyle = PALETTE.hangar;
    ctx.fillRect(6, gy - 196, SANDBOX.hangarWidth - 12, 196);
    ctx.fillStyle = PALETTE.hangarDoor;
    ctx.fillRect(52, gy - 128, 120, 128);
    ctx.strokeStyle = '#333850';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(52, gy - 128 + i * 32);
      ctx.lineTo(172, gy - 128 + i * 32);
      ctx.stroke();
    }
    ctx.fillStyle = (Math.sin(state.time * 2.4) > 0) ? '#ff5a4e' : '#5a2320';
    ctx.beginPath();
    ctx.arc(112, gy - 208 + 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a93a6';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('HANGAR', 76, gy - 168);
  }

  function drawGrid(state) {
    const grid = state.grid;
    if (!grid) return;
    const cam = state.camera;
    const halfW = viewW / 2 / cam.zoom + CELL;
    const c0 = Math.max(0, Math.floor((cam.x - halfW) / CELL));
    const c1 = Math.min(grid.cols - 1, Math.ceil((cam.x + halfW) / CELL));
    for (let row = 0; row < grid.rows; row++) {
      const y = cellTopY(grid, row);
      for (let col = c0; col <= c1; col++) {
        const i = row * grid.cols + col;
        const mat = grid.mat[i];
        if (mat === 0) continue;
        const x = col * CELL;
        if (mat === MAT_EXPLOSIVE) {
          ctx.fillStyle = PALETTE.explosive;
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          ctx.fillStyle = PALETTE.explosiveCore;
          ctx.fillRect(x + 9, y + 9, CELL - 18, CELL - 18);
        } else {
          ctx.fillStyle = hash2(col, row) > 0.5 ? PALETTE.frame : PALETTE.frameDark;
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          if (row >= 1 && hash2(col * 3, row * 7) < 0.34) {
            ctx.fillStyle = PALETTE.window;
            ctx.globalAlpha = 0.75;
            ctx.fillRect(x + 10, y + 9, 7, 10);
            ctx.globalAlpha = 1;
          }
        }
        // Damage cracks.
        const frac = grid.hp[i] / grid.maxHp[i];
        if (frac < 0.55) {
          ctx.strokeStyle = `rgba(0,0,0,${0.55 - frac * 0.6})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + 5, y + 4);
          ctx.lineTo(x + 14, y + 13);
          ctx.lineTo(x + 9, y + 23);
          ctx.moveTo(x + 22, y + 6);
          ctx.lineTo(x + 15, y + 16);
          ctx.stroke();
        }
      }
    }
  }

  function drawDecals(state) {
    ctx.fillStyle = '#241f1a';
    for (const d of state.decals) {
      ctx.globalAlpha = 0.55 + d.shade * 0.3;
      ctx.beginPath();
      ctx.ellipse(d.x + CELL / 2, d.y + 5, CELL * 0.62, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMechPips(state) {
    const mech = state.mech;
    if (!mech) return;
    const keys = ['leftArm', 'torso', 'rightArm', 'legs', 'booster'];
    for (let i = 0; i < keys.length; i++) {
      const s = mech.slots[keys[i]];
      hpBar(ctx, mech.x - 30 + i * 13, mech.y - mech.h - 22, 11, s.hp / s.maxHp, 3.4);
    }
  }

  function render(state, events, rdt) {
    adaptResolution();
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    updateCamera(state, events, rdt);
    for (const ev of events) handleVfxEvent(vfx, ev);
    updateVfx(vfx, rdt);
    drawBackground(state);
    const cam = state.camera;
    const shX = (Math.random() - 0.5) * cam.shake;
    const shY = (Math.random() - 0.5) * cam.shake;
    ctx.save();
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x + shX, -cam.y + shY);
    // Ground.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(-80, SANDBOX.groundY, SANDBOX.worldWidth + 160, 320);
    ctx.fillStyle = PALETTE.groundLine;
    ctx.fillRect(-80, SANDBOX.groundY, SANDBOX.worldWidth + 160, 3);
    drawHangar(state);
    drawDecals(state);
    drawGrid(state);
    // Settled debris is visual only; falling debris are live entities.
    for (const d of state.debris) {
      ctx.fillStyle = d.mat === MAT_EXPLOSIVE ? PALETTE.explosive : '#333a58';
      ctx.fillRect(d.x + 1, d.y + 1, CELL - 2, CELL - 2);
    }
    for (const e of state.enemies) {
      if (e.kind === 'fodder') drawFodder(ctx, state, e);
      else drawElite(ctx, state, e);
    }
    drawMech(ctx, rig, state, events, rdt, (x) => groundAt(state, x));
    drawMechPips(state);
    // Projectiles as short glowing tracers.
    for (const p of state.projectiles) {
      if (!p.active) continue;
      ctx.strokeStyle = p.canClash ? '#ffb347' : '#57f7ff';
      ctx.lineWidth = p.canClash ? 4 : 3;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.014, p.y - p.vy * 0.014);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    drawVfx(ctx, vfx);
    ctx.restore();
    // Clash/explosion flash in screen space.
    if (vfx.flash > 0.02) {
      ctx.fillStyle = `rgba(255,246,220,${vfx.flash * 0.4})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (state.defeat) {
      ctx.fillStyle = 'rgba(30,4,6,0.45)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = '#ff8a7a';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MECH DOWN', viewW / 2, viewH / 2 - 12);
      ctx.font = '16px monospace';
      ctx.fillText('press R to restart', viewW / 2, viewH / 2 + 20);
      ctx.textAlign = 'left';
    }
  }

  return { render, screenToWorld, resize };
}
