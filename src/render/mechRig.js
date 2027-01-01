// render/mechRig.js - analytic 2-bone IK (law of cosines, no iterative solvers).
// Input: hip point, foot target, L1, L2, bendDir (1 heavy/human, -1 avian).
// Procedural step ellipse driven by mech.vx; landing: hip impulse on a damped spring + HEAVY_LAND event.
// Broken legs: lower hip, one leg's step shortened by 50%. Parts are drawn from data (silhouette + color, no text labels).
export {};
