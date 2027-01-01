// render/scene/layers.js - reusable offscreen layers by name; each call returns the layer cleared and reset.
import { makeCanvas } from '../pixel/palette.js';

const layers = {};
export function layer(name, w, h) {
  let g = layers[name];
  if (!g || g.canvas.width !== w || g.canvas.height !== h) g = layers[name] = makeCanvas(w, h).getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  return g;
}
