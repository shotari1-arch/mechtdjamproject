// tests/frames.mjs - three plain builds for the suites: light on reverse joints, medium, heavy. The stored motion in
// fixtures/ was recorded with them, so the rules of the body are tested apart from the machines of the game.
import { ARMS, LEGS, TORSOS } from '../src/data/kits.js';
import { PARTS } from '../src/data/parts.js';

Object.assign(LEGS, {
  reverse: { name: 'Reverse-joint', mass: 14, knee: -1, flex: 56, jump: 1.35, walk: 1.10, bulk: 0.92, bones: { thigh: .225, shin: .252, ankle: .052, foot: .085, heel: .060, toes: .046, hipHalf: .042 } },
  biped: { name: 'Biped', mass: 19, knee: 1, flex: 30, jump: 1, walk: 1, bulk: 1.12, bones: { thigh: .220, shin: .235, ankle: .054, foot: .090, heel: .062, toes: .048, hipHalf: .048 } },
  armored: { name: 'Armored', mass: 31, knee: 1, flex: 34, jump: .72, walk: .80, bulk: 1.52, bones: { thigh: .205, shin: .215, ankle: .062, foot: .105, heel: .078, toes: .055, hipHalf: .062 } },
});
Object.assign(TORSOS, {
  scout: { name: 'Scout', mass: 12, bulk: .86, head: 'visor', bones: { spineLow: .085, spineHigh: .130, neck: .045, headRadius: .046, shoulderHalf: .050 } },
  assault: { name: 'Assault', mass: 19, bulk: 1.06, head: 'antenna', bones: { spineLow: .085, spineHigh: .140, neck: .046, headRadius: .050, shoulderHalf: .058 } },
  fortress: { name: 'Fortress', mass: 30, bulk: 1.36, head: 'dome', bones: { spineLow: .080, spineHigh: .150, neck: .036, headRadius: .050, shoulderHalf: .070 } },
});
Object.assign(ARMS, {
  light: { name: 'Light', mass: 7, bulk: .86, bones: { upperArm: .150, foreArm: .160 } },
  standard: { name: 'Standard', mass: 10, bulk: 1.08, bones: { upperArm: .150, foreArm: .160 } },
  heavy: { name: 'Heavy', mass: 15, bulk: 1.42, bones: { upperArm: .152, foreArm: .165 } },
});

PARTS.push(
  { id: 'light-arms', name: 'Light Arms', slot: 'arms', frame: 'light', cost: 0, tier: 1, shield: 20, hp: 16 },
  { id: 'standard-arms', name: 'Standard Arms', slot: 'arms', frame: 'standard', cost: 0, tier: 1, shield: 24, hp: 20 },
  { id: 'heavy-arms', name: 'Heavy Arms', slot: 'arms', frame: 'heavy', cost: 0, tier: 1, shield: 40, hp: 32 },
  { id: 'reverse-legs', name: 'Reverse-Joint Legs', slot: 'legs', frame: 'reverse', cost: 0, tier: 1, shield: 20, hp: 16 },
  { id: 'biped-legs', name: 'Biped Legs', slot: 'legs', frame: 'biped', cost: 0, tier: 1, shield: 24, hp: 20 },
  { id: 'armored-legs', name: 'Armored Legs', slot: 'legs', frame: 'armored', cost: 0, tier: 1, shield: 44, hp: 36 },
  { id: 'visor-head', name: 'Visor Head', slot: 'head', frame: 'scout', cost: 0, tier: 1, shield: 16, hp: 14 },
  { id: 'antenna-head', name: 'Antenna Head', slot: 'head', frame: 'assault', cost: 0, tier: 1, shield: 22, hp: 18 },
  { id: 'dome-head', name: 'Dome Head', slot: 'head', frame: 'fortress', cost: 0, tier: 1, shield: 34, hp: 28 },
  { id: 'scout-chest', name: 'Scout Chest', slot: 'chest', frame: 'scout', cost: 0, tier: 1, shield: 60, hp: 70 },
  { id: 'assault-chest', name: 'Assault Chest', slot: 'chest', frame: 'assault', cost: 0, tier: 1, shield: 80, hp: 110 },
  { id: 'fortress-chest', name: 'Fortress Chest', slot: 'chest', frame: 'fortress', cost: 0, tier: 1, shield: 130, hp: 170 },
);
export const PRESETS = {
  light: { name: 'Light', legs: 'reverse', torso: 'scout', arms: 'light', thrusters: 'jump' },
  medium: { name: 'Medium', legs: 'biped', torso: 'assault', arms: 'standard', thrusters: 'standard' },
  heavy: { name: 'Heavy', legs: 'armored', torso: 'fortress', arms: 'heavy', thrusters: 'haul' },
};
