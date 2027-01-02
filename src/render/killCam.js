// render/killCam.js - a moment for the fall of a big enemy: time slows down and the camera closes in until it has blown up.
// Listens to the events of the fight and only says what should happen: main.js gives `pace` to the simulation and the
// effects, the renderer follows `shot`. Numbers: KILL_CAM in data/tuning.js, options: data/options.js.
import { KILL_CAM } from '../data/tuning.js';

const ENDS = new Set(['DASH', 'MECH_HIT', 'MECH_DOWN']); // the player needs the fight back

// options: { killCam, slow, zoom }, read anew every time. Returns { pace, shot: { enemy, x, y, t } or null, zoom, watch, step, reset }.
export function createKillCam(options) {
  let down = false; // the mech is: its own end comes at full speed
  const cam = {
    pace: 1, shot: null,
    get zoom() { return KILL_CAM.zoom[options.zoom]; },
    reset() { cam.pace = 1; cam.shot = null; down = false; },
    // visible(enemy): it is in the picture.
    watch(events, visible) {
      for (const e of events) {
        if (e.type === 'MECH_DOWN') { down = true; cam.pace = 1; }
        if (ENDS.has(e.type)) cam.shot = null;
        if (e.type !== 'DEATH' || down || !KILL_CAM[e.kind] || options.killCam === 'off' || (options.killCam === 'boss' && e.kind !== 'boss')) continue;
        if ((cam.shot && e.kind !== 'boss') || !visible(e.enemy)) continue;
        cam.shot = { enemy: e.enemy, kind: e.kind, x: e.x, y: e.y, t: 0 };
      }
    },
    // dt: [s] of the player.
    step(dt) {
      const { shot } = cam, rule = shot && KILL_CAM[shot.kind];
      if (shot && (shot.t += dt * cam.pace) >= (shot.enemy.doomed ? rule.smashed : rule.lasts)) cam.shot = null;
      const goal = cam.shot && options.slow === 'on' ? rule.slow : 1;
      cam.pace += (goal - cam.pace) * (1 - Math.exp(-(goal < cam.pace ? KILL_CAM.enter : KILL_CAM.leave) * dt));
      if (Math.abs(goal - cam.pace) < 0.01) cam.pace = goal;
    },
  };
  return cam;
}
