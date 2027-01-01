// data/paints.js - paint jobs: one base color per material, and the color family of the thruster flames.
// Material order: armor, accent plate, dark frame, joint, bare metal, glow, rubber, brass, glass, white.
export const PAINTS = {
  bone: { name: 'Bone', flame: 'ice', colors: ['#d8d2bd', '#d2602a', '#3a4254', '#68788f', '#a9bac6', '#3fcbe4', '#272b38', '#d9a53a', '#2c5c6b', '#efe8d4'] },
  steel: { name: 'Steel', flame: 'ember', colors: ['#5c74a8', '#c22e1e', '#2b2f3e', '#5d6470', '#98a2ae', '#ff8b2e', '#231d22', '#d08a34', '#663441', '#c9d2d6'] },
  olive: { name: 'Olive', flame: 'ember', colors: ['#6c8a63', '#d8a83e', '#2e3a34', '#6d7468', '#aeb6a0', '#e96873', '#20261f', '#c98a34', '#265f4a', '#e6e2c8'] },
};
// The parts of the mech that take a paint of their own, and the groups of its figure (see partList() in
// render/pixel/mechFigure.js) that wear it.
export const PAINTED = {
  leftArm: { name: 'Left arm', groups: ['arm0'] },
  rightArm: { name: 'Right arm', groups: ['arm1', 'launcher'] },
  head: { name: 'Head', groups: ['head'] },
  chest: { name: 'Chest', groups: ['torso', 'pack'] },
  legs: { name: 'Legs', groups: ['leg0', 'leg1'] },
};
// The blue and white of the player's side.
export const DEFAULT_PAINTS = { leftArm: 'steel', rightArm: 'steel', head: 'steel', chest: 'steel', legs: 'steel' };
