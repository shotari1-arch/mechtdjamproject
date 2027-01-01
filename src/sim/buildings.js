// sim/buildings.js - one shared 2D cell grid (CELL = 28 px, max height 14 cells).
// Materials: 1 = FRAME (structure), 2 = EXPLOSIVE (detonates after a 0.08 s delay, chain reactions).
// recomputeSupport(): BFS with cantilever cost - up costs 0, sideways +1, down only from cost 0 (cost 2),
// CANTILEVER_LIMIT = 2. Unsupported cells fall as FallingDebris (damage = 35 + height * 6),
// then become ground decals only - no collision with settled debris.
// Runs only when a cell drops to 0 HP.
export {};
