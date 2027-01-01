// render/autoRes.js - resolution fallback. Pure logic: no Canvas.
// Below 50 fps the backing store steps down; it steps back up after a stretch of full
// speed. A step that does not raise the frame rate is undone: pixels were not the problem.
const MIN_SCALE = 0.55, STEP = 0.15;
const WINDOW = 2;          // seconds per measurement
const LOW_FPS = 50, FULL_FPS = 58;
const MIN_GAIN = 1.08;     // a useful step raises the frame rate by at least 8%
const FIRST_WAIT = 8;      // seconds of full speed before stepping up; doubles when that fails
const MAX_WAIT = 240;

export function createAutoRes() {
  return { scale: 1, time: 0, frames: 0, good: 0, wait: FIRST_WAIT, fpsBefore: 0, steppedUp: false, blocked: 0 };
}

// Feeds one frame time in seconds. Returns true when the scale changed.
export function sampleAutoRes(res, dt) {
  if (dt <= 0 || dt > 0.25) return false; // a pause, not a slow frame
  res.time += dt;
  res.frames++;
  if (res.time < WINDOW) return false;
  const fps = res.frames / res.time;
  if (res.blocked > 0) res.blocked -= res.time;
  res.good = fps >= FULL_FPS ? res.good + res.time : 0;
  res.time = res.frames = 0;

  const before = res.fpsBefore, steppedUp = res.steppedUp, old = res.scale;
  res.fpsBefore = 0;
  res.steppedUp = false;
  if (before > 0 && fps < before * MIN_GAIN) {
    res.scale += STEP;
    res.blocked = MAX_WAIT;
  } else if (fps < LOW_FPS && res.blocked <= 0) {
    if (steppedUp) res.wait = Math.min(MAX_WAIT, res.wait * 2);
    res.scale -= STEP;
    res.fpsBefore = fps;
  } else if (res.good >= res.wait) {
    res.scale += STEP;
    res.good = 0;
    res.steppedUp = true;
  }
  res.scale = Math.round(Math.min(1, Math.max(MIN_SCALE, res.scale)) * 100) / 100;
  if (res.scale === old) { res.fpsBefore = 0; res.steppedUp = false; }
  return res.scale !== old;
}
