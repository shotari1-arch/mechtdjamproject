// render/camera.js - the frame: a small buffer at a whole-number scale that follows the mech, leads toward its
// facing, takes in a nearby elite, zooms on a clash and looks at what the kill cam shows. Pure math in game pixels: no Canvas.
import { CLASH } from '../data/tuning.js';
import { clamp, lerp } from './pixel/palette.js';
import { SCALE } from './pixel/palette.js';
import { WORLD_PX, pxX, pxY, streetX, streetY } from './space.js';

export const ZOOMS = 4;
export const defaultZoom = viewH => clamp(Math.round(viewH / 430), 1, ZOOMS);

export function createCamera(body) {
  return { x: body.pose.mid.x * SCALE + 100, y: null, kx: 0, ky: 0, punch: 0, w: 640, h: 360, scale: 1, zoom: 1, zoomTimer: 0, focus: null };
}
// View in CSS pixels; scale = CSS pixels per game pixel.
export function resizeCamera(cam, viewW, viewH, scale) {
  cam.viewW = viewW; cam.viewH = viewH; cam.scale = scale; cam.w = Math.ceil(viewW / scale); cam.h = Math.ceil(viewH / scale);
}
// Rows below the street while the mech stands on it.
export const restMargin = cam => Math.min(116 / cam.scale + 14, cam.h * 0.26);
// kx, ky: top left corner of the frame. The street stays near the bottom edge; the frame only rises with the mech.
// shot: { x, y, zoom } in street pixels, what the kill cam looks at, or null.
export function updateCamera(cam, state, events, shake, dt, shot = null) {
  const body = state.mech.body, a = body.pose.mid, { drive } = body, { w, h } = cam;
  let elite = null, d = Infinity;
  for (const e of state.enemies) if (e.kind === 'elite' && Math.abs(pxX(e.x) - a.x * SCALE) < d) { elite = e; d = Math.abs(pxX(e.x) - a.x * SCALE); }
  const together = elite ? 1 - clamp((d - w * 0.62) / (w * 0.25), 0, 1) : 0, margin = restMargin(cam);
  const cx = shot ? pxX(shot.x) : lerp(a.x * SCALE + body.facing * w * 0.1 + clamp((drive.target ? drive.target.x - a.x : 0) * SCALE * 0.12, -w * 0.07, w * 0.07), elite ? (a.x * SCALE + pxX(elite.x)) / 2 : 0, together), cy = Math.min(-(h / 2 - margin), shot ? pxY(shot.y) : a.y * SCALE + h * 0.10);
  if (cam.y === null) cam.y = cy;
  cam.x += (cx - cam.x) * (1 - Math.exp(-5.5 * dt)); cam.y += (cy - cam.y) * (1 - Math.exp(-(cy < cam.y ? 6 : 7) * dt));
  cam.x = w >= WORLD_PX ? WORLD_PX / 2 : clamp(cam.x, w / 2, WORLD_PX - w / 2);
  for (const e of events) if (e.type === 'HIT_ENEMY' && e.blade) cam.punch = Math.sign(e.dx) * (e.heavy ? 11 : 4); // it goes along with the blow
  cam.kx = Math.round(cam.x - w / 2 + cam.punch + shake.x * 0.5); cam.punch *= Math.exp(-11 * dt); cam.ky = Math.round(cam.y - h / 2 + shake.y * 0.5);
  for (const e of events) if (e.type === 'CLASH') cam.zoomTimer = CLASH.zoomTime;
  cam.zoom += (Math.max(cam.zoomTimer > 0 ? CLASH.zoom : 1, shot ? shot.zoom : 1) - cam.zoom) * Math.min(1, dt * (shot || cam.focus ? 6 : 9));
  cam.zoomTimer -= dt;
  if (shot) cam.focus = { x: pxX(shot.x), y: pxY(shot.y) }; else if (cam.zoom < 1.01) cam.focus = null; // it lets go of it once it is back
}
// The point of the view that a zoom leaves in its place: the middle, or as near to the focus as the picture reaches, so that
// nothing beyond its edges comes into view.
export function pivotOf(cam) {
  const { viewW: w, viewH: h, zoom, focus: f } = cam, k = zoom / Math.max(zoom - 1, 1e-4), at = (p, size) => clamp((p * cam.scale - size / zoom / 2) * k, 0, size);
  return f ? { x: at(f.x - cam.kx, w), y: at(f.y - cam.ky, h) } : { x: w / 2, y: h / 2 };
}
// Screen point -> street pixels.
export function screenToWorld(cam, sx, sy) {
  const p = pivotOf(cam), x = (sx - p.x) / cam.zoom + p.x, y = (sy - p.y) / cam.zoom + p.y;
  return { x: streetX(x / cam.scale + cam.kx), y: streetY(y / cam.scale + cam.ky) };
}
export function worldToScreen(cam, x, y) {
  const p = pivotOf(cam), sx = (pxX(x) - cam.kx) * cam.scale, sy = (pxY(y) - cam.ky) * cam.scale;
  return { x: (sx - p.x) * cam.zoom + p.x, y: (sy - p.y) * cam.zoom + p.y };
}
export const eliteOnScreen = (cam, e) => { const x = pxX(e.x) - cam.kx, y = pxY(e.y - e.h / 2) - cam.ky; return { x, y, visible: x > -10 && x < cam.w + 10 && y > -10 }; };
