// sim/mech.js - mech movement, energy, boost/hover, recoil, slot HP and loss of function.
// 5 slots: leftArm, rightArm, legs, torso, booster. Each slot has hp and broken (hp === 0).
// broken arm -> that slot's weapon cannot fire. broken legs -> 35% speed, no jump.
// broken booster -> no flight/hover and no dash. broken torso -> defeat.
// Pure logic: no Canvas, document or window. Imports only data/ and sim/.
export {};
