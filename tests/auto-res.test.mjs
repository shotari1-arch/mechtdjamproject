// tests/auto-res.test.mjs - the resolution fallback steps down, recovers, and gives up when it does not help.
import { createAutoRes, sampleAutoRes } from '../src/render/autoRes.js';
import { check } from './helpers.mjs';

// Feeds `seconds` of frames; fpsAt(scale) models the hardware.
function play(res, seconds, fpsAt) {
  const scales = [];
  for (let t = 0; t < seconds;) {
    const dt = 1 / fpsAt(res.scale);
    sampleAutoRes(res, dt);
    scales.push(res.scale);
    t += dt;
  }
  return scales;
}
{
  const res = createAutoRes();
  play(res, 30, () => 60);
  check('a fast machine stays at full resolution', res.scale === 1);
}
{
  const res = createAutoRes();
  play(res, 12, scale => Math.min(60, 34 / scale)); // fill-bound: fewer pixels, more fps
  check('a fill-bound machine settles at a resolution that holds 50 fps', res.scale < 0.75 && 34 / res.scale >= 50);
  play(res, 40, () => 60);
  check('resolution recovers once the load is gone', res.scale === 1);
}
{
  const res = createAutoRes();
  const scales = play(res, 30, () => 30); // capped display or CPU-bound: pixels do not matter
  check('a fallback that does not help is undone', res.scale === 1 && Math.min(...scales) >= 0.85);
}
{
  const res = createAutoRes();
  const scales = play(res, 120, scale => (scale > 0.9 ? 40 : 60));
  let changes = 0;
  for (let i = 1; i < scales.length; i++) if (scales[i] !== scales[i - 1]) changes++;
  check('a borderline machine does not flip back and forth', changes <= 9);
}
{
  const res = createAutoRes();
  for (let i = 0; i < 100; i++) sampleAutoRes(res, 0.5);
  check('pauses such as a hidden tab are ignored', res.scale === 1);
}
