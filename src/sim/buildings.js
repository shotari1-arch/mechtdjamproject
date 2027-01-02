// sim/buildings.js - one shared 2D cell grid (CELL = 28 px, max height 14 cells).
// Materials: 1 = FRAME (structure), 2 = EXPLOSIVE (detonates after a 0.08 s delay, chain reactions).
// recomputeSupport(): BFS with cantilever cost - up costs 0, sideways +1, down only from cost 0 (cost 2),
// CANTILEVER_LIMIT = 2. Unsupported cells fall as FallingDebris (damage = 35 + height * 6),
// then break into rubble (DEBRIS_LAND) - visual only, no collision with settled debris.
// Runs only when a cell drops to 0 HP.
import { SANDBOX, SANDBOX_LAYOUT } from '../data/waves.js';
import { BLAST } from '../data/tuning.js';
import { hurtEnemy } from './hurt.js';
import { targetsOf } from './parts.js';

export const CELL = 28;
export const MAT_FRAME = 1;
export const MAT_EXPLOSIVE = 2;
export const CANTILEVER_LIMIT = 2;
export const MAX_ROWS = 14;

export function debrisDamage(height) {
  return 35 + height * 6;
}

export function createGrid(worldWidth, groundY, layout) {
  const cols = Math.ceil(worldWidth / CELL);
  const grid = {
    cols, rows: MAX_ROWS, groundY, worldWidth,
    mat: new Uint8Array(cols * MAX_ROWS),
    hp: new Float32Array(cols * MAX_ROWS),
    maxHp: new Float32Array(cols * MAX_ROWS),
    cost: new Int32Array(cols * MAX_ROWS), // scratch for recomputeSupport
  };
  for (const b of layout) {
    const boom = new Set((b.explosiveCells || []).map(([dx, dy]) => dx + ',' + dy));
    for (let dx = 0; dx < b.w; dx++) {
      for (let dy = 0; dy < b.h; dy++) {
        const col = b.col + dx, row = b.row + dy;
        if (col < 0 || col >= cols || row < 0 || row >= MAX_ROWS) continue;
        const i = row * cols + col;
        grid.mat[i] = boom.has(dx + ',' + dy) ? MAT_EXPLOSIVE : MAT_FRAME;
        grid.hp[i] = b.hp;
        grid.maxHp[i] = b.hp;
      }
    }
  }
  return grid;
}

export function buildStreet(state, layout = SANDBOX_LAYOUT) {
  state.layout = layout;
  state.grid = createGrid(SANDBOX.worldWidth, SANDBOX.groundY, layout);
  state.debris.length = 0;
  state.pendingBooms.length = 0;
}

export function inBounds(grid, col, row) {
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows;
}
export function cellIndex(grid, col, row) { return row * grid.cols + col; }
export function isSolid(grid, col, row) {
  return inBounds(grid, col, row) && grid.mat[cellIndex(grid, col, row)] > 0;
}
export function cellLeftX(col) { return col * CELL; }
export function cellTopY(grid, row) { return grid.groundY - (row + 1) * CELL; }
export function cellBottomY(grid, row) { return grid.groundY - row * CELL; }
export function colAtX(x) { return Math.floor(x / CELL); }
export function rowAtY(grid, y) { return Math.floor((grid.groundY - y) / CELL); }


// Y of the first surface at world x, searching down from height y (a body's feet).
export function surfaceBelow(grid, x, y) {
  const col = colAtX(x);
  for (let r = Math.min(grid.rows - 1, rowAtY(grid, y)); r >= 0; r--) {
    if (isSolid(grid, col, r)) {
      const top = cellTopY(grid, r);
      if (top >= y) return top;
    }
  }
  return grid.groundY;
}

// --- Support: Dijkstra over solid cells (edge weights are only 0, 1, 2). ---
const heapIdx = [];
const heapCost = [];
function heapPush(idx, cost) {
  heapIdx.push(idx); heapCost.push(cost);
  let i = heapIdx.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapCost[p] <= heapCost[i]) break;
    [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
    [heapCost[p], heapCost[i]] = [heapCost[i], heapCost[p]];
    i = p;
  }
}
function heapPop() {
  const topIdx = heapIdx[0], topCost = heapCost[0];
  const lastIdx = heapIdx.pop(), lastCost = heapCost.pop();
  if (heapIdx.length > 0) {
    heapIdx[0] = lastIdx; heapCost[0] = lastCost;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < heapIdx.length && heapCost[l] < heapCost[m]) m = l;
      if (r < heapIdx.length && heapCost[r] < heapCost[m]) m = r;
      if (m === i) break;
      [heapIdx[m], heapIdx[i]] = [heapIdx[i], heapIdx[m]];
      [heapCost[m], heapCost[i]] = [heapCost[i], heapCost[m]];
      i = m;
    }
  }
  return [topIdx, topCost];
}

function relax(grid, col, row, newCost) {
  if (!isSolid(grid, col, row)) return;
  const i = cellIndex(grid, col, row);
  if (grid.cost[i] !== -1 && grid.cost[i] <= newCost) return;
  grid.cost[i] = newCost;
  heapPush(i, newCost);
}

export function recomputeSupport(state) {
  const grid = state.grid;
  if (!grid) return;
  grid.cost.fill(-1);
  heapIdx.length = 0; heapCost.length = 0;
  for (let col = 0; col < grid.cols; col++) {
    if (isSolid(grid, col, 0)) { grid.cost[cellIndex(grid, col, 0)] = 0; heapPush(cellIndex(grid, col, 0), 0); }
  }
  while (heapIdx.length > 0) {
    const [i, c] = heapPop();
    if (grid.cost[i] !== c) continue;
    const col = i % grid.cols, row = (i / grid.cols) | 0;
    relax(grid, col, row + 1, c);          // up: cost 0
    relax(grid, col - 1, row, c + 1);      // sideways: cantilever +1
    relax(grid, col + 1, row, c + 1);
    if (c === 0) relax(grid, col, row - 1, 2); // down: only from cost 0, lands at cost 2
  }
  let fell = 0, firstX = 0, firstY = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const i = cellIndex(grid, col, row);
      if (grid.mat[i] === 0) continue;
      if (grid.cost[i] === -1 || grid.cost[i] > CANTILEVER_LIMIT) {
        const mat = grid.mat[i];
        grid.mat[i] = 0; grid.hp[i] = 0;
        state.debris.push({
          x: cellLeftX(col), y: cellTopY(grid, row), vy: 0,
          mat, height: row, hits: new Set(),
        });
        if (fell === 0) { firstX = cellLeftX(col) + CELL / 2; firstY = cellTopY(grid, row) + CELL / 2; }
        fell++;
      }
    }
  }
  if (fell > 0) state.events.push({ type: 'COLLAPSE', x: firstX, y: firstY, cellsCount: fell });
}

// Damage one cell. On death: EXPLOSIVE schedules a detonation, then support is recomputed.
// vx, vy: push on its shards in body units per second, for the renderer.
export function damageCell(state, col, row, dmg, vx = 0, vy = 0) {
  const grid = state.grid;
  if (!grid || !isSolid(grid, col, row)) return false;
  const i = cellIndex(grid, col, row);
  grid.hp[i] -= dmg;
  if (grid.hp[i] > 0) return false;
  const mat = grid.mat[i];
  grid.mat[i] = 0; grid.hp[i] = 0;
  if (mat === MAT_EXPLOSIVE) state.pendingBooms.push({ col, row, t: BLAST.delay });
  state.events.push({ type: 'CELL_BREAK', x: cellLeftX(col) + CELL / 2, y: cellTopY(grid, row) + CELL / 2, mat, col, row, vx, vy });
  recomputeSupport(state);
  return true;
}

// Destroy a 2x2 area (launched elite impact, DESIGN.md section 9).
export function destroyArea2x2(state, col, row) {
  for (let dr = 0; dr < 2; dr++) {
    for (let dc = 0; dc < 2; dc++) damageCell(state, col + dc, row + dr, 1e9);
  }
}

function detonate(state, col, row) {
  const grid = state.grid;
  const cx = cellLeftX(col) + CELL / 2, cy = cellTopY(grid, row) + CELL / 2;
  state.events.push({ type: 'EXPLOSION', x: cx, y: cy });
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dc === 0 && dr === 0) continue;
      if (isSolid(grid, col + dc, row + dr)) damageCell(state, col + dc, row + dr, BLAST.cellDamage);
    }
  }
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    for (const t of targetsOf(e)) {
      const dx = t.x - cx, dy = t.y - cy;
      if (dx * dx + dy * dy <= BLAST.radius * BLAST.radius) hurtEnemy(state, e, BLAST.enemyDamage, { by: 'blast', dx, dy, ...t });
    }
  }
}

export function applyGravity(b, dt) {
  b.vy = Math.min(1500, b.vy + SANDBOX.gravity * dt);
}

// AABB vs grid movement for bodies { x (center), y (feet), w, h, vx, vy }.
export function moveAndCollide(state, b, dt) {
  const grid = state.grid;
  const res = { grounded: false, hitWall: false, wallDir: 0, wallRow: -1, landedVy: 0, groundRow: -1 };
  // X axis. Row indices grow upward: the feet row has the SMALLER index.
  b.x += b.vx * dt;
  if (b.vx !== 0) {
    const rLo = rowAtY(grid, b.y - 1), rHi = rowAtY(grid, b.y - b.h + 1);
    if (b.vx > 0) {
      const c = colAtX(b.x + b.w / 2 - 1);
      for (let r = rLo; r <= rHi; r++) {
        if (isSolid(grid, c, r)) { b.x = cellLeftX(c) - b.w / 2; res.hitWall = true; res.wallDir = 1; res.wallRow = r; b.vx = 0; break; }
      }
    } else {
      const c = colAtX(b.x - b.w / 2);
      for (let r = rLo; r <= rHi; r++) {
        if (isSolid(grid, c, r)) { b.x = cellLeftX(c) + CELL + b.w / 2; res.hitWall = true; res.wallDir = -1; res.wallRow = r; b.vx = 0; break; }
      }
    }
  }
  if (b.x < b.w / 2) b.x = b.w / 2;
  if (b.x > grid.worldWidth - b.w / 2) b.x = grid.worldWidth - b.w / 2;
  // Y axis
  const prevVy = b.vy;
  b.y += b.vy * dt;
  if (b.vy > 0) {
    const cL = colAtX(b.x - b.w / 2 + 1), cR = colAtX(b.x + b.w / 2 - 1);
    // Probe at the feet line itself: a resting body sinks by less than 1 px per step.
    const r = rowAtY(grid, b.y);
    for (let c = cL; c <= cR; c++) {
      if (isSolid(grid, c, r)) {
        b.y = cellTopY(grid, r);
        res.grounded = true; res.landedVy = prevVy; res.groundRow = r; b.vy = 0;
        break;
      }
    }
  } else if (b.vy < 0) {
    const cL = colAtX(b.x - b.w / 2 + 1), cR = colAtX(b.x + b.w / 2 - 1);
    const r = rowAtY(grid, b.y - b.h + 1);
    for (let c = cL; c <= cR; c++) {
      if (isSolid(grid, c, r)) { b.y = cellBottomY(grid, r) + b.h; b.vy = 0; break; }
    }
  }
  if (b.y >= grid.groundY) {
    if (!res.grounded && prevVy > 0) { res.landedVy = prevVy; res.groundRow = -1; }
    b.y = grid.groundY; res.grounded = true; if (b.vy > 0) b.vy = 0;
  }
  return res;
}

// Per-step building work: scheduled detonations and falling debris.
export function updateBuildings(state, dt) {
  const grid = state.grid;
  for (let i = state.pendingBooms.length - 1; i >= 0; i--) {
    const boom = state.pendingBooms[i];
    boom.t -= dt;
    if (boom.t <= 0) { state.pendingBooms.splice(i, 1); detonate(state, boom.col, boom.row); }
  }
  const g = SANDBOX.gravity;
  for (let i = state.debris.length - 1; i >= 0; i--) {
    const d = state.debris[i];
    d.vy += g * dt;
    d.y += d.vy * dt;
    // Damage enemies on the way down, once per enemy per debris piece.
    for (const e of state.enemies) {
      if (e.hp <= 0 || d.hits.has(e)) continue;
      if (e.x + e.w / 2 > d.x && e.x - e.w / 2 < d.x + CELL &&
          e.y > d.y && e.y - e.h < d.y + CELL) {
        hurtEnemy(state, e, debrisDamage(d.height), { by: 'crush', dy: 1, x: d.x + CELL / 2, y: Math.min(e.y, d.y + CELL) });
        d.hits.add(e);
        state.events.push({ type: 'DEBRIS_HIT', x: e.x, y: e.y - e.h / 2 });
      }
    }
    // Settle on the ground plane or on top of a solid cell.
    const colC = colAtX(d.x + CELL / 2);
    const rowBelow = rowAtY(grid, d.y + CELL + 1);
    let restY = grid.groundY;
    if (isSolid(grid, colC, rowBelow)) restY = cellTopY(grid, rowBelow);
    if (d.y + CELL >= restY) {
      state.debris.splice(i, 1);
      if (d.mat === MAT_EXPLOSIVE) {
        // Explosive debris detonates where it lands (detonate() emits the event).
        const col = colAtX(d.x + CELL / 2), row = rowAtY(grid, restY - 1);
        state.pendingBooms.push({ col, row: Math.max(0, row), t: BLAST.delay });
      } else {
        state.events.push({ type: 'DEBRIS_LAND', x: d.x + CELL / 2, y: restY - CELL / 2, vy: d.vy, col: colC, row: d.height });
      }
    }
  }
}
