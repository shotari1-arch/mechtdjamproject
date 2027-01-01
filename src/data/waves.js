// data/waves.js - 12 waves in 3 acts (color palettes, enemy budgets, cyber-plague pylon drops in waves 5 and 9).
// Target full-run length: 34-38 minutes.
// Slice scope: no waves yet. This file carries the sandbox world constants and the street layout.
export const WAVES = [];

// Sandbox world: side-view street, hangar on the left, fodder enters from the right, elites drop in near the mech.
export const SANDBOX = {
  worldWidth: 2600,
  groundY: 620,
  gravity: 2100,
  hangarWidth: 230, // x < hangarWidth is the hangar zone fodder march toward
  mechStartX: 340,
  spawnX: 2480,
};

// Street layout: rectangles of cells. col/row are grid coords (row 0 = ground row),
// style: 0 concrete, 1 corrugated panels, 2 brick; bay: pillar spacing in cells. Both are looks only.
// explosiveCells are [dx, dy] offsets inside the rect that use the EXPLOSIVE material.
export const SANDBOX_LAYOUT = [
  { col: 16, row: 0, w: 5, h: 6, hp: 60, style: 0, bay: 3, explosiveCells: [[2, 5]] },
  { col: 25, row: 0, w: 6, h: 9, hp: 60, style: 1, bay: 5, explosiveCells: [[0, 8], [5, 8], [3, 4]] },
  { col: 36, row: 0, w: 5, h: 5, hp: 60, style: 2, bay: 2, explosiveCells: [[2, 2]] },
  { col: 45, row: 0, w: 7, h: 11, hp: 60, style: 0, bay: 3, explosiveCells: [[3, 6], [1, 10], [5, 10]] },
  { col: 57, row: 0, w: 5, h: 7, hp: 60, style: 2, bay: 2, explosiveCells: [[2, 3]] },
  { col: 67, row: 0, w: 6, h: 4, hp: 60, style: 1, bay: 5, explosiveCells: [] },
  { col: 79, row: 0, w: 5, h: 8, hp: 60, style: 0, bay: 2, explosiveCells: [[2, 7], [2, 4]] },
];
