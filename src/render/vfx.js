// render/vfx.js - particle pool: sparks, smoke, fire, debris shards, lost arms; the clash flash.
// Driven by events from state.events.
import { partById } from '../data/parts.js';

const POOL_SIZE = 640;
const LIMB_LIFE = 12; // seconds before a lost arm fades out

export function createVfx() {
  const pool = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', grav: 0, drag: 0, shape: 0, grow: 0 });
  }
  return { pool, cursor: 0, rings: [], limbs: [], flash: 0 };
}

function spawn(vfx, x, y, vx, vy, life, size, color, grav, drag, shape, grow) {
  const p = vfx.pool[vfx.cursor];
  vfx.cursor = (vfx.cursor + 1) % POOL_SIZE;
  p.active = true;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.maxLife = life; p.size = size; p.color = color;
  p.grav = grav; p.drag = drag; p.shape = shape; p.grow = grow || 0;
}

function burst(vfx, x, y, n, color, speed, life, size, grav, shape) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.9);
    spawn(vfx, x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.25,
      life * (0.5 + Math.random() * 0.8), size * (0.6 + Math.random() * 0.8),
      color, grav, 1.2, shape, 0);
  }
}

function dust(vfx, x, y, n, spread) {
  for (let i = 0; i < n; i++) {
    spawn(vfx, x + (Math.random() - 0.5) * spread, y - Math.random() * 4,
      (Math.random() - 0.5) * 90, -20 - Math.random() * 60,
      0.5 + Math.random() * 0.6, 5 + Math.random() * 7, 'rgba(122,110,96,0.5)', -60, 1.6, 1, 14);
  }
}

// A broken arm tumbles off with its weapon and lies on the surface for a while.
function dropLimb(vfx, ev) {
  const part = partById(ev.partId);
  if (!part || part.slot !== 'arm') return;
  vfx.limbs.push({
    x: ev.x, y: ev.y - 20, vx: -ev.facing * 90, vy: -260, angle: ev.facing > 0 ? 0 : Math.PI, spin: -ev.facing * 7,
    half: (30 + part.visual.length) / 2, color: part.visual.body, life: LIMB_LIFE,
  });
}

function updateLimbs(vfx, dt, groundAt) {
  for (const l of vfx.limbs) {
    l.life -= dt;
    if (l.vx === 0 && l.vy === 0) continue;
    l.vy += 1700 * dt;
    const floor = groundAt(l.x, l.y) - 4;
    l.x += l.vx * dt;
    l.y += l.vy * dt;
    l.angle += l.spin * dt;
    if (l.y >= floor) {
      l.y = floor;
      l.vx = l.vy = 0;
      l.angle = Math.round(l.angle / Math.PI) * Math.PI; // lies flat
    }
  }
  vfx.limbs = vfx.limbs.filter(l => l.life > 0);
}

export function handleVfxEvent(vfx, ev) {
  switch (ev.type) {
    case 'SHOT': {
      const c = ev.archetype === 'maul' ? '#ffb347' : '#57f7ff';
      for (let i = 0; i < 3; i++) {
        spawn(vfx, ev.x, ev.y, Math.cos(ev.angle) * (160 + Math.random() * 120), Math.sin(ev.angle) * (160 + Math.random() * 120),
          0.12, 2.4, c, 0, 2, 0, 0);
      }
      break;
    }
    case 'HIT_CELL': burst(vfx, ev.x, ev.y, 5, '#9aa3b5', 190, 0.32, 2.4, 500, 0); break;
    case 'HIT_ENEMY': burst(vfx, ev.x, ev.y, 5, ev.kind === 'elite' ? '#ff4fd8' : '#57f7ff', 210, 0.3, 2.4, 420, 0); break;
    case 'DEBRIS_HIT': burst(vfx, ev.x, ev.y, 6, '#8a6f4d', 200, 0.4, 3, 620, 0); break;
    case 'CELL_BREAK': burst(vfx, ev.x, ev.y, 8, ev.mat === 2 ? '#ff9a3c' : '#4a5170', 240, 0.5, 3.4, 700, 0); break;
    case 'COLLAPSE': dust(vfx, ev.x, ev.y, 20, 130); burst(vfx, ev.x, ev.y, 10, '#5a5148', 170, 0.6, 3.4, 560, 0); break;
    case 'EXPLOSION': {
      burst(vfx, ev.x, ev.y, 20, '#ff9a3c', 330, 0.45, 3.6, 200, 0);
      burst(vfx, ev.x, ev.y, 10, '#ffd23c', 200, 0.3, 3, 100, 0);
      for (let i = 0; i < 8; i++) {
        spawn(vfx, ev.x, ev.y - 6, (Math.random() - 0.5) * 70, -50 - Math.random() * 80,
          0.8 + Math.random() * 0.5, 8 + Math.random() * 8, 'rgba(70,64,70,0.55)', -120, 1.4, 1, 18);
      }
      vfx.flash = Math.max(vfx.flash, 0.35);
      break;
    }
    case 'CLASH': {
      vfx.flash = 0.8;
      vfx.rings.push({ x: ev.x, y: ev.y, r: 8, life: 0.38, maxLife: 0.38 });
      burst(vfx, ev.x, ev.y, 30, '#fff6c9', 460, 0.5, 3, 300, 0);
      burst(vfx, ev.x, ev.y, 14, '#ffb347', 320, 0.6, 3.4, 380, 0);
      break;
    }
    case 'PART_BROKEN': dropLimb(vfx, ev); // falls through to the sparks
    case 'PART_LOST': burst(vfx, ev.x, ev.y, 13, '#ff4fd8', 280, 0.55, 3.2, 640, 0); break;
    case 'MECH_HIT': burst(vfx, ev.x, ev.y, 6, '#ff5a4e', 220, 0.35, 2.6, 420, 0); break;
    case 'LAND': dust(vfx, ev.x, ev.y, 5, 36); break;
    case 'HEAVY_LAND': dust(vfx, ev.x, ev.y, 15, 64); vfx.rings.push({ x: ev.x, y: ev.y, r: 10, life: 0.3, maxLife: 0.3 }); break;
    case 'FOOTSTEP': dust(vfx, ev.x, ev.y, 1, 14); break;
    case 'DASH': burst(vfx, ev.x, ev.y, 8, '#7dd0ff', 130, 0.3, 2.6, 0, 0); break;
    case 'DEATH': {
      if (ev.kind === 'elite') {
        burst(vfx, ev.x, ev.y, 26, '#ff4fd8', 360, 0.7, 3.6, 480, 0);
        vfx.rings.push({ x: ev.x, y: ev.y, r: 10, life: 0.35, maxLife: 0.35 });
      } else {
        burst(vfx, ev.x, ev.y, 10, '#2e8f9e', 240, 0.5, 3, 520, 0);
      }
      break;
    }
    case 'TELEGRAPH': burst(vfx, ev.x, ev.y, 4, '#ffe95a', 60, 0.4, 2.6, -160, 0); break;
    case 'GNAW': burst(vfx, ev.x, ev.y, 3, '#6b7280', 130, 0.3, 2.2, 500, 0); break;
    case 'IMPACT': dust(vfx, ev.x, ev.y, 12, 60); burst(vfx, ev.x, ev.y, 14, '#5a5148', 280, 0.55, 3.4, 640, 0); break;
    case 'MECH_DOWN': burst(vfx, ev.x, ev.y, 34, '#ff5a4e', 380, 0.9, 3.8, 420, 0); vfx.flash = 0.6; break;
    case 'OVERHEAT': {
      for (let i = 0; i < 10; i++) {
        spawn(vfx, ev.x + (Math.random() - 0.5) * 22, ev.y + Math.random() * 10,
          (Math.random() - 0.5) * 30, -60 - Math.random() * 70,
          0.7 + Math.random() * 0.5, 6 + Math.random() * 6, 'rgba(150,150,160,0.5)', -90, 1.2, 1, 16);
      }
      break;
    }
  }
}

// groundAt(x, y): first surface Y under x, from y down.
export function updateVfx(vfx, dt, groundAt) {
  updateLimbs(vfx, dt, groundAt);
  if (vfx.flash > 0) vfx.flash = Math.max(0, vfx.flash - dt * 2.4);
  for (const p of vfx.pool) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    const dragK = Math.max(0, 1 - p.drag * dt);
    p.vx *= dragK; p.vy = p.vy * dragK + p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.grow) p.size += p.grow * dt;
  }
  for (let i = vfx.rings.length - 1; i >= 0; i--) {
    const r = vfx.rings[i];
    r.life -= dt;
    r.r += 340 * dt;
    if (r.life <= 0) vfx.rings.splice(i, 1);
  }
}

// Drawn inside the world transform.
export function drawVfx(ctx, vfx) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  for (const l of vfx.limbs) {
    const dx = Math.cos(l.angle) * l.half, dy = Math.sin(l.angle) * l.half;
    ctx.globalAlpha = Math.min(1, l.life);
    ctx.strokeStyle = l.color;
    ctx.beginPath();
    ctx.moveTo(l.x - dx, l.y - dy);
    ctx.lineTo(l.x + dx, l.y + dy);
    ctx.stroke();
  }
  for (const p of vfx.pool) {
    if (!p.active) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.shape === 1 ? a * 0.55 : a;
    ctx.fillStyle = p.color;
    if (p.shape === 1) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
  for (const r of vfx.rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.8;
    ctx.strokeStyle = '#fff6c9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
