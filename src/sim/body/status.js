// sim/body/status.js - read-only questions about the body.
export const airborne = body => body.base === 'jump' && body.phaseName === 'air';
export const operational = body => body.base === 'ground' || body.base === 'jump';
export const altitude = body => (airborne(body) ? body.airY : 0); // feet above whatever is below

// End of the cannon barrel and the direction it points in.
export function muzzle(body) {
  const hand = body.pose.hand0, tip = body.pose.tip, d = Math.hypot(tip.x - hand.x, tip.y - hand.y) || 1;
  return { x: tip.x, y: tip.y, dx: (tip.x - hand.x) / d, dy: (tip.y - hand.y) / d };
}
