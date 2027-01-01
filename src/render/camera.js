// render/camera.js - camera follow, clash zoom and shake. Pure math: no Canvas.
import { CLASH } from '../data/tuning.js';
import { SANDBOX } from '../data/waves.js';

const SHAKE = { CLASH: 15, MECH_DOWN: 12, EXPLOSION: 9, IMPACT: 8, COLLAPSE: 7, HEAVY_LAND: 5 };
const STREET_LINE = 0.32;  // the street sits this far below the screen center (82% down)
const HEADROOM = 0.16;     // a flying mech is held this far above the screen center

export function createCamera() {
  return { x: SANDBOX.mechStartX, y: SANDBOX.groundY, lift: 0, zoom: 1, shake: 0, zoomTimer: 0 };
}

// Reads the state, writes only cam. view: { w, h } in CSS pixels.
export function updateCamera(cam, state, events, view, rdt) {
  const mech = state.mech;
  for (const ev of events) {
    cam.shake = Math.max(cam.shake, SHAKE[ev.type] || 0);
    if (ev.type === 'CLASH') cam.zoomTimer = CLASH.zoomTime;
  }
  const zoomTarget = cam.zoomTimer > 0 ? CLASH.zoom : 1;
  cam.zoomTimer -= rdt;
  cam.zoom += (zoomTarget - cam.zoom) * Math.min(1, rdt * 9);
  cam.shake = Math.max(0, cam.shake - rdt * 34);

  const halfW = view.w / 2 / cam.zoom;
  if (mech) cam.x += (mech.x + mech.facing * 46 - cam.x) * Math.min(1, rdt * 5);
  if (SANDBOX.worldWidth > halfW * 2) cam.x = Math.min(SANDBOX.worldWidth - halfW, Math.max(halfW, cam.x));
  else cam.x = SANDBOX.worldWidth / 2;

  // Vertically the street is the anchor; lift is added only once the mech climbs out of frame.
  const viewH = view.h / cam.zoom;
  const streetY = SANDBOX.groundY - viewH * STREET_LINE;
  const wanted = mech ? Math.min(0, mech.y - mech.h / 2 + viewH * HEADROOM - streetY) : 0;
  cam.lift += (wanted - cam.lift) * Math.min(1, rdt * 7);
  cam.y = streetY + cam.lift;
}
