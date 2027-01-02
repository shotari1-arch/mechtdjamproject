// render/magnifier.js - the zoom of a clash and of the kill cam. Scaling the small picture by 1.18 directly would make some pixels wider
// than others. A copy is enlarged by the whole-number scale first and only then zoomed smoothly, so every pixel
// keeps the same size. The copy exists only while the zoom runs.
import { pivotOf } from './camera.js';

export function createMagnifier(canvas) {
  const copy = document.createElement('canvas'), g = copy.getContext('2d', { alpha: false });
  copy.id = 'zoom'; copy.hidden = true;
  canvas.after(copy);
  return function magnify(cam) {
    const on = !!cam && cam.zoom > 1.002;
    copy.hidden = !on;
    if (!on) return;
    const w = canvas.width * cam.scale, h = canvas.height * cam.scale;
    if (copy.width !== w || copy.height !== h) { copy.width = w; copy.height = h; copy.style.width = w + 'px'; copy.style.height = h + 'px'; }
    g.imageSmoothingEnabled = false;
    g.drawImage(canvas, 0, 0, w, h);
    const p = pivotOf(cam);
    copy.style.transformOrigin = `${p.x}px ${p.y}px`;
    copy.style.transform = `scale(${cam.zoom.toFixed(3)})`;
  };
}
