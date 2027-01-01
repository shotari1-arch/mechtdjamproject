// sim/body/channels.js - indices of the pose vector and of the direction vector.
// Pose channels: one number per joint angle or offset; every pose is a flat array of these.
export const CH = {
  px: 0, hip: 1, spine1: 2, spine2: 3, neck: 4, head: 5, arm0: 6, fore0: 7, arm1: 8, fore1: 9, squash: 10, twist: 11,
};
export const CHANNELS = Object.keys(CH);

// Bone directions as [x, y] pairs: spine, neck, head, shoulder offsets, upper arms, forearms, hip offsets.
export const VEC = ['sp1', 'sp2', 'nk', 'hd', 'so0', 'so1', 'ua0', 'fa0', 'ua1', 'fa1', 'ho0', 'ho1'];
export const VI = Object.fromEntries(VEC.map((k, i) => [k, i * 2]));
