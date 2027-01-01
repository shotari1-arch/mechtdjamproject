// sim/body/status.js - read-only questions about the body.
export const airborne = body => body.base === 'jump' && body.phaseName === 'air';
export const operational = body => body.base === 'ground' || body.base === 'jump';
export const altitude = body => (airborne(body) ? body.airY : 0); // feet above whatever is below

// End of the barrel of an arm and the direction it points in. The right arm (1) is held lower and farther back.
export function muzzle(body, arm = 0) {
  const hand = body.pose.hand0, tip = body.pose.tip, d = Math.hypot(tip.x - hand.x, tip.y - hand.y) || 1;
  const dx = (tip.x - hand.x) / d, dy = (tip.y - hand.y) / d;
  return { x: tip.x - arm * dx * .16 * body.H, y: tip.y + arm * .12 * body.H, dx, dy };
}
