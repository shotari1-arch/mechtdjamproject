// render/scene/pictures.js - the painted pictures of the street, one pixel per game pixel.
import { makeCanvas } from '../pixel/palette.js';

const NAMES = ['sky', 'far', 'air0', 'mid', 'air1', 'near', 'nearLight', 'air2', 'shade', 'road', 'wet', 'front', 'town'];
export const PICTURES = {}; // name -> image
export const TOWN = { w: 0, half: 0, px: null }; // pixels of the tile sheet: colors above, what shines below

export async function loadStreet() {
  await Promise.all(NAMES.map(async name => {
    const image = new Image();
    image.src = new URL(`../../../assets/street/${name}.png`, import.meta.url).href;
    await image.decode();
    PICTURES[name] = image;
  }));
  const { width: w, height: h } = PICTURES.town, g = makeCanvas(w, h).getContext('2d', { willReadFrequently: true });
  g.drawImage(PICTURES.town, 0, 0);
  Object.assign(TOWN, { w, half: h / 2, px: new Uint32Array(g.getImageData(0, 0, w, h).data.buffer) });
}

// Repeats a picture along a row. shift: how far it has moved to the left.
export function repeat(g, image, shift, y, w, x0 = 0) {
  const n = image.width;
  for (let x = x0 - ((Math.round(shift) % n + n) % n); x < x0 + w; x += n) g.drawImage(image, x, y);
}
