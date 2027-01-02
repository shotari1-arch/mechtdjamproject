// tests/stances.test.mjs - no arm hangs about in a fight: the right one has a pose for its weapon, for the pause after it and for blows.
import { CORES } from '../src/data/cores.js';
import { FRAMES } from '../src/data/kits.js';
import { STANCES } from '../src/data/stances.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { placeParts } from '../src/render/pixel/mechFigure.js';
import { loadPartImages } from '../src/render/pixel/partImages.js';
import { DT, check, sandbox, step } from './helpers.mjs';

await loadPartImages();
// Where the forearm points, 0 ahead and 90 up, while `press` is held, over `time` seconds after half a second of rest.
function film(core, press, time) {
  const s = sandbox([], core, { core }), fx = createEffects(s, () => 2), { mech } = s, out = [];
  for (let i = 0; i < 30 + time * 60; i++) {
    Object.assign(s.input, { mouseWorldX: mech.x + 400, mouseWorldY: mech.y - 70, [press]: i >= 30, [press + 'Pressed']: i === 30 });
    updateEffects(fx, s, step(s), DT);
    placeParts(fx.figure, mech.body.pose, mech.body, 1);
    const { at, fit } = fx.figure.motion, dir = v => Math.atan2(-v[1], v[0]);
    if (i >= 29) out.push(Math.round((at['arm1:forearm'].a + dir(fit.arms[1].fore)) * 180 / Math.PI));
  }
  return out;
}
const off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
for (const core in CORES) {
  const arms = FRAMES[core].arms;
  if (!STANCES[arms]) continue;
  const shot = film(core, 'fireR', 2), rest = shot[0];
  check(`${core}: the right arm answers the right button`, shot.slice(1, 50).some(a => off(a, rest) > 25));
  check(`${core}: and does not fall back to its side before the weapon is ready again`, shot.slice(40, 100).filter(a => off(a, rest) > 12).length > 48);
  check(`${core}: it moves without a jump`, shot.every((a, i) => !i || off(a, shot[i - 1]) < 75));
  check(`${core}: it is up while the other arm fights`, film(core, 'fireL', 1).slice(20).filter(a => off(a, rest) > 12).length > 30);
}
