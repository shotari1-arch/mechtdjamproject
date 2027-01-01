// render/enemySprites.js - canvas drawing for fodder and elites (split out of renderer.js).
// Only reads state. Fodder: dark hunched silhouettes with glowing implants (DESIGN.md section 8).
// Elites: machine parts are drawn from the elite's part list - a lost part is visibly missing.

import { ENEMIES } from '../data/enemies.js';

export function hpBar(ctx, x, y, w, frac, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = frac > 0.5 ? '#7dd069' : frac > 0.25 ? '#ffb347' : '#ff5a4e';
  ctx.fillRect(x, y, w * Math.max(0, frac), h);
}

export function drawFodder(ctx, state, e) {
  const vis = ENEMIES.fodder.visual;
  const bob = Math.sin(state.time * 9 + e.seed * 7) * 2.2;
  const cy = e.y - 20 + bob * 0.3;
  ctx.fillStyle = vis.body;
  ctx.beginPath(); // hunched torso
  ctx.ellipse(e.x, cy, 15, 17, 0.35 * e.facing, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath(); // head, low and forward
  ctx.arc(e.x + e.facing * 11, e.y - 34 + bob * 0.4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = vis.body; // legs
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const lp = Math.sin(state.time * 9 + e.seed * 7) * 7;
  ctx.beginPath();
  ctx.moveTo(e.x - 3, e.y - 14); ctx.lineTo(e.x - 3 + lp, e.y);
  ctx.moveTo(e.x + 4, e.y - 14); ctx.lineTo(e.x + 4 - lp, e.y);
  ctx.stroke();
  ctx.fillStyle = vis.implant; // glowing implants
  ctx.shadowColor = vis.implant;
  ctx.shadowBlur = 7;
  ctx.fillRect(e.x + e.facing * 9, e.y - 36 + bob * 0.4, 3.4, 3.4);
  ctx.fillRect(e.x - 4, cy - 8, 3, 3);
  ctx.shadowBlur = 0;
  hpBar(ctx, e.x - e.w / 2, e.y - e.h - 9, e.w, e.hp / e.maxHp, 3);
}

export function drawElite(ctx, state, e) {
  const vis = ENEMIES.mauler.visual;
  const cx = e.x, top = e.y - e.h;
  ctx.save();
  if (e.state === 'launched') {
    ctx.translate(cx, e.y - e.h / 2);
    ctx.rotate(Math.sign(e.vx || 1) * 0.5);
    ctx.translate(-cx, -(e.y - e.h / 2));
  }
  ctx.fillStyle = vis.body;
  ctx.fillRect(cx - 24, top + 16, 48, 52); // torso
  ctx.fillStyle = vis.accent;
  ctx.fillRect(cx - 24, top + 40, 48, 5); // belt line
  const jaw = e.parts.find(p => p.id === 'jaw');
  ctx.fillStyle = vis.body;
  ctx.fillRect(cx + e.facing * 4 - 11, top, 22, 18); // head
  if (jaw && !jaw.broken) {
    ctx.fillStyle = vis.accent;
    ctx.fillRect(cx + e.facing * 4 - 11, top + 14, 22, 5); // servo jaw
  }
  const arm = e.parts.find(p => p.id === 'maul-arm');
  if (arm && !arm.broken) {
    ctx.fillStyle = vis.accent;
    const ax = cx + e.facing * 30;
    ctx.fillRect(Math.min(ax, ax + 16) - (e.facing < 0 ? 16 : 0), top + 26, 16, 34); // maul arm
    ctx.fillStyle = vis.implant;
    ctx.fillRect(ax + (e.facing > 0 ? 12 : -16), top + 52, 4, 8);
  }
  ctx.strokeStyle = vis.body; // legs
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const lp = e.state === 'hunt' ? Math.sin(state.time * 7 + e.seed * 5) * 8 : 3;
  ctx.beginPath();
  ctx.moveTo(cx - 10, e.y - 16); ctx.lineTo(cx - 10 + lp, e.y);
  ctx.moveTo(cx + 10, e.y - 16); ctx.lineTo(cx + 10 - lp, e.y);
  ctx.stroke();
  // Glowing core (hidden once the core part is lost).
  const core = e.parts.find(p => p.id === 'core');
  if (core && !core.broken) {
    ctx.fillStyle = vis.implant;
    ctx.shadowColor = vis.implant;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, top + 30, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  // Telegraph: bright cross flash on the weapon (DESIGN.md section 9).
  if (e.state === 'telegraph') {
    const t = e.stateT / ENEMIES.mauler.telegraphTime;
    const fx = cx + e.facing * 42, fy = top + 34;
    ctx.strokeStyle = `rgba(255,233,90,${0.55 + 0.45 * Math.sin(state.time * 40)})`;
    ctx.lineWidth = 3.4;
    const s = 9 + t * 7;
    ctx.beginPath();
    ctx.moveTo(fx - s, fy); ctx.lineTo(fx + s, fy);
    ctx.moveTo(fx, fy - s); ctx.lineTo(fx, fy + s);
    ctx.stroke();
  }
  hpBar(ctx, cx - e.w / 2, top - 16, e.w, e.hp / e.maxHp, 5);
  // Part pips: one square per machine part, hollow when lost.
  for (let i = 0; i < e.parts.length; i++) {
    ctx.fillStyle = e.parts[i].broken ? 'rgba(255,79,216,0.25)' : vis.implant;
    ctx.fillRect(cx - 13 + i * 10, top - 26, 7, 5);
  }
}
