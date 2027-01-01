// render/magnifier.js - the clash zoom. Scaling the small picture by 1.18 directly would make some pixels wider
// than others. A copy is enlarged by the whole-number scale first and only then zoomed smoothly, so every pixel
// keeps the same size. The copy exists only while the zoom runs.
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
    copy.style.transformOrigin = `${cam.viewW / 2}px ${cam.viewH / 2}px`;
    copy.style.transform = `scale(${cam.zoom.toFixed(3)})`;
  };
}
