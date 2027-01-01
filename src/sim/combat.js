// sim/combat.js - projectiles, hitboxes, the clash window, hit-stop, debris damage.
// Clash: an elite enters TELEGRAPH (0.45 s); a dash or a canClash weapon attack inside the window triggers
// hitStop 0.30, camera zoom 1.18 for 0.4 s, the elite loses 1 random machine part and takes
// clashBonusKnockback; launchedTimer 0.6: hitting a building destroys a 2x2 cell area and fires recomputeSupport().
export {};
