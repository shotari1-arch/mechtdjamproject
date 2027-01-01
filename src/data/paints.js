// data/paints.js - paint jobs: one base color per material, and the color family of the thruster flames.
// Material order: armor, accent plate, dark frame, joint, bare metal, glow, rubber, brass, glass, white.
// ramps: the painted materials from deep shadow to full light, five colors each, used as they are.
export const PAINTS = {
  bone: { name: 'Bone', flame: 'ice', colors: ['#d8d2bd', '#d2602a', '#3a4254', '#68788f', '#a9bac6', '#3fcbe4', '#272b38', '#d9a53a', '#2c5c6b', '#efe8d4'],
    ramps: { white: ['#42363c', '#7c6c64', '#b8a88c', '#e6dcc2', '#fffaea'], armor: ['#4c1c14', '#8e3a1c', '#d2602a', '#f29a50', '#ffdcae'], dark: ['#0e0f18', '#1e2130', '#343a4e', '#535e76', '#93a0b4'], metal: ['#1c2436', '#3c4a62', '#6c7e96', '#a8b8c8', '#eef4f8'] } },
  steel: { name: 'Steel', flame: 'ember', colors: ['#5c74a8', '#dde5ea', '#2b2f3e', '#5d6470', '#98a2ae', '#ff8b2e', '#231d22', '#d08a34', '#2f4a6e', '#c9d2d6'],
    ramps: { white: ['#2a3358', '#56668e', '#93a6c8', '#d4e0ee', '#ffffff'], armor: ['#0e1c58', '#1b3ea6', '#2f6ce6', '#62a8fc', '#c4e8ff'], dark: ['#0a0e1c', '#161d32', '#27324c', '#40506e', '#7c8ea8'], metal: ['#1c2436', '#3c4a62', '#6c7e96', '#a8b8c8', '#eef4f8'] } },
  olive: { name: 'Olive', flame: 'ember', colors: ['#6c8a63', '#d8a83e', '#2e3a34', '#6d7468', '#aeb6a0', '#e96873', '#20261f', '#c98a34', '#265f4a', '#e6e2c8'],
    ramps: { white: ['#33382e', '#66694e', '#a4a47e', '#dadab4', '#fbfae0'], armor: ['#15281e', '#2f5238', '#568456', '#92b878', '#dcecb0'], dark: ['#0a1210', '#18231f', '#2c3c33', '#4a5e50', '#8ca08c'], metal: ['#1e2822', '#404e44', '#748474', '#b0bea8', '#f0f6e6'] } },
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
