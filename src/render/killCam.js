// render/killCam.js - a moment for the fall of a big enemy: time slows down and the camera closes in, from just before the last
// hit until it has blown up. Listens to the events of the fight and only says what should happen: main.js gives `pace` to the
// simulation and the effects, the renderer follows `shot`. Numbers: KILL_CAM in data/tuning.js, options: data/options.js.
import { KILL_CAM } from '../data/tuning.js';

const ENDS = new Set(['DASH', 'MECH_HIT', 'MECH_DOWN']); // the player needs the fight back

// options: { killCam, slow, zoom }, read anew every time. Returns { pace, zoom, watch, step, reset, shot: { enemy, kind, x, y, t,
// coming: the hit is still on its way, doubt: [s] since it was last seen coming } or null }.
export function createKillCam(options) {
  let down = false, rest = 0; // down: the mech is, its own end comes at full speed. rest: [s] until it may start early again
  const wanted = (e, visible) => !down && KILL_CAM[e.kind] && (options.killCam === 'all' || (options.killCam === 'boss' && e.kind === 'boss')) && visible(e);
  const open = (enemy, x, y, coming) => { cam.shot = { enemy, kind: enemy.kind, x, y, t: 0, coming, doubt: 0 }; };
  const giveUp = () => { cam.shot = null; rest = KILL_CAM.rest; };
  const cam = {
    pace: 1, shot: null,
    get zoom() {
      const zoom = KILL_CAM.zoom[options.zoom], { shot } = cam;
      if (!zoom || !shot) return zoom;
      return shot.coming ? 1 + (zoom - 1) * KILL_CAM.stand : zoom * (1 + KILL_CAM.creep * shot.t / KILL_CAM[shot.kind].lasts);
    },
    reset() { cam.pace = 1; cam.shot = null; down = false; rest = 0; },
    // visible(enemy): it is in the picture. foresee(): the enemy whose last hit is on its way, or null.
    watch(events, visible, foresee = () => null) {
      for (const e of events) {
        if (e.type === 'MECH_DOWN') { down = true; cam.pace = 1; }
        if (ENDS.has(e.type)) giveUp();
        if (e.type !== 'DEATH' || !wanted(e.enemy, visible)) continue;
        const { shot } = cam;
        if (!shot || shot.coming || (e.kind === 'boss' && shot.enemy !== e.enemy)) open(e.enemy, e.x, e.y, false);
      }
      const { shot } = cam;
      if (shot ? !shot.coming : rest > 0 || down || options.killCam === 'off') return;
      const next = foresee();
      if (shot) { if (next === shot.enemy) shot.doubt = 0; } else if (next && wanted(next, visible)) open(next, next.x, next.y - next.h / 2, true);
    },
    // dt: [s] of the player.
    step(dt) {
      const { shot } = cam, rule = shot && KILL_CAM[shot.kind], h = dt * cam.pace;
      rest = Math.max(0, rest - h);
      if (shot) {
        shot.t += h; shot.doubt += h;
        if (shot.coming) { if (shot.doubt > KILL_CAM.doubt || shot.t > KILL_CAM.patience) giveUp(); } else if (shot.t >= (shot.enemy.doomed ? rule.smashed : rule.lasts)) cam.shot = null;
      }
      const goal = cam.shot ? KILL_CAM.slow[options.slow] : 1;
      cam.pace += (goal - cam.pace) * (1 - Math.exp(-(goal < cam.pace ? KILL_CAM.enter : KILL_CAM.leave) * dt));
      if (Math.abs(goal - cam.pace) < 0.01) cam.pace = goal;
    },
  };
  return cam;
}
