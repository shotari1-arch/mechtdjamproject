// sim/body/events.js - what happened to the body during a step; sim/mech.js turns it into game events.
export function emit(body, type, data = {}) {
  body.events.push({ type, ...data });
}

// A puff of dust at the feet. dir: -1, 1 or 0 for both sides.
export function dust(body, x, y, power, dir) {
  emit(body, 'dust', { x, y, power, dir });
}
