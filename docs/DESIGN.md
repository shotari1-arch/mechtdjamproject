# Design Document - mechtdjamproject

Status: v1, 2027-01-01. Game built for Asmongold's AI Game Jam (build window 2027-01-01 to 2027-01-28).
Architecture contract: see `AGENTS.md`. This document is the game design; `AGENTS.md` is the tech contract.

## 1. Pitch

A mech survivor combined with real-time hangar defense. You pilot a hand-built mech - no neural link,
no automation - against waves of humans turned into machine-zombies by a cyber-plague. Between waves you
spend one shared scrap currency on mech parts and hangar defense. Survive 12 waves and kill the final boss.

## 2. Lore (three sentences)

A cyber-plague hijacks neural implants and rewrites their owners into machine-zombies that build the
plague's towers out of the ruins. The last implant-free planet refuses implants on principle, so its
defenders fight in mechs steered by hand - levers, pedals and muscle - because a mech with no link
cannot be turned. The hangar you defend is the last workshop that can still build them.

## 3. Core loop

1. INTEL - see the next wave's composition, pick nothing yet.
2. GARAGE - spend scrap: swap/upgrade mech parts, upgrade the 3 hangar slots, repair hangar HP.
   After a won wave you also pick 1 of 3 offered parts (elites drop parts directly during combat).
3. COMBAT - one wave in the street in front of the hangar: side-view arena, buildings as destructible cover.
4. Repeat for 12 waves; wave 12 ends with the boss. Win: boss dead. Lose: hangar HP or mech torso at 0.

Target full-run length: 34-38 minutes (waves scale from ~1.5 min to ~4 min).

## 4. Controls (decided)

- A / D: walk. W, arrow up or Space: jump, then climb on the thrusters while held. S: drop faster. Mouse: aim.
- Left mouse (J): arm cannon. Right mouse (K): a salvo of guided rockets. A short press is buffered for 0.15 s.
- Shift, F or a side mouse button: dash in the movement direction, or in the facing direction when no movement key is held (clash window tool, booster-dependent).
- E or Q in the air: hover at the current altitude (W, S or E again ends it). Climbing, hovering and dashing
  share one energy bar; an empty bar overheats the thrusters.
- C: parts workshop (pauses the game). 1 / 2 / 3: light, medium and heavy build. Z: picture scale. T: auto aim.
  B: skeleton. R: restart. H: hide the help bar. On touch screens a tap aims and fires; the other orders have buttons.
- The mech can stand on rooftops. Hard landings damage the cells underneath.

## 5. The mech - 5 slots, loss of function

Slots: leftArm, rightArm, legs, torso, booster. Every part has HP; a slot at 0 HP is broken:

- broken arm: that weapon cannot fire (right arm: the gun and forearm drop off; left arm: the whole arm and the rocket pod)
- broken legs: 35% speed, no jump, the rig limps
- broken booster: no flight/hover, no dash
- broken torso: defeat, the mech goes down as a wreck

The body is an articulated rig in `src/sim/body/`: planted feet, a gait that depends on speed, two-bone legs
and arms, recoil, and compression on landing. Every mass-dependent number (walking speed, turning, dash, landing
force, servo speed) comes from the build in `src/data/kits.js`; `src/data/rig.js` holds the gait and the poses.

Anti-death-spiral: after a won wave, destroyed parts are repaired in the hangar for free. Scrap is spent
only on new parts, base upgrades and hangar HP - never on basic part repairs.

Parts: 15-16 total (data in `src/data/parts.js`). Arm weapons fit both arm slots.
Corruptions: deterministic modifiers attached to parts dropped by elites - a fixed bonus with a fixed
price (e.g. +40% damage, the torso takes 4 damage per shot). Never random malfunctions.

### Part damage (proposal, runs in the workshop only)

Every weapon leaves its own mark, and a part breaks where its marks have separated it. Try it: C, then
"Damage range". Values: `src/data/damage.js`.

| Kind | Mark | Break |
| --- | --- | --- |
| Bullets | small black holes with a bright rim, scratches | after 9 hits a ragged tear across the part |
| Shell | a wide crater with bent metal, soot and cracks | the second hit tears it into about three pieces |
| Laser | a cut that glows white, yellow, orange, red and stays black | wherever the beam has passed through; it reaches every part in its line |
| Blast | soot, embers and cracks, also on the neighbors | the second hit shatters the part; nothing stays on the joint |
| Crush | a dent that bends the outline, folds, flaked paint | the second hit snaps it at the dent |

- The damage of a part is a map in the part's own frame, so it turns with the limb and is lit like the rest.
- A severed piece falls with everything it carries: a cut forearm takes the gun along. The stump stays and sparks.
- Visual only. HP and loss of function stay in the simulation.
- Needed before it enters the fight: damage events must carry the kind, the point and the direction of a hit.

## 6. Hangar defense - 3 fixed slots

Defense is placed on 3 fixed pads on the hangar (no free placement): turret, gate, drone/mines.
The decision is what stands there and how it is upgraded, not where. Hangar has its own HP;
if it falls, the run ends even if the mech is intact.

## 7. Buildings and destruction (the signature system)

One shared 2D cell grid for the whole street (CELL = 28 px, up to 14 cells high). Buildings and the
plague pylons dropped mid-run are just filled cells in the same grid. Two materials: FRAME and
EXPLOSIVE (0.08 s delayed detonation, chain reactions). Support is recomputed with BFS + cantilever
cost only when a cell is destroyed: unsupported cells fall as debris, damage enemies on the way down,
and settle as visual rubble (no collision with settled debris). Full algorithm: header of
`src/sim/buildings.js`. Cyber-plague pylons drop in waves 5 and 9, adding vertical structures mid-run.

## 8. Enemies

- Fodder: cyber-zombies in mass. Dark hunched silhouettes with glowing implants (never bare stick
  figures). They head for the hangar and gnaw through building cells in their path - they cause
  collapses themselves.
- Elites (3 archetypes): zombie-machine hybrids. They hunt the mech, climb and jump, and fight in
  melee clashes. Their machine parts are loot and armor: each intact part lowers the weapon damage that
  gets through (`armor` in `src/data/enemies.js`), so a clash is the fast way to kill one. Falling rubble
  ignores the armor.
- Boss (wave 12): phases driven by its destroyed parts; killing it drops a signature part.
  The boss gets its own spec section before implementation (open point, section 12).

## 9. Clash (the iconic mechanic)

An elite enters TELEGRAPH for 0.45 s (bright cross flash on its weapon, rising audio cue). If the
player dashes at it or launches a canClash weapon close by inside the telegraph/early attack window
(a fresh press; a held trigger does not count): hit-stop
0.30 s, camera zoom 1.18 for 0.4 s, the elite loses 1 random machine part and is launched with heavy
knockback; if it hits a building within 0.6 s it destroys a 2x2 cell area, triggering a support
recompute - the ceiling comes down on the horde. A clash with an elite that has no parts left finishes it
at the end of the flight. No weapon-class tables: one mechanic, readable
in a trailer.

## 10. Waves and acts

12 waves in 3 acts. Each act changes the color palette and the enemy mix; act transitions are marked
by pylon drops (waves 5 and 9). Data in `src/data/waves.js`. A run has a clear beginning (wave 1
tutorializes by doing: move, shoot, one building collapse) and a clear ending (boss, end screen).

## 11. Art direction

Pixel art in one shared night palette. The world is drawn in a small buffer (640 x 360 in a 1280 x 720 window)
and scaled up by a whole number. One building cell is a 32 px tile.

- The mech is composed from 64 px part images that carry normals and materials instead of colors. Every frame
  they are turned with the skeleton, lit by the nearest lights, dithered to the palette and outlined with ink.
- Enemies use the same lighting. Fodder reads as dark masses with glowing implant points.
- The street is multiplied by a light map (lamps, lit windows, neon signs, fires, explosions, thrusters);
  a bloom pass adds the glow. Smoke dissolves through dithered frames, never through transparency.
- Sparks, explosions and rubble carry the impact. No fine detail on parts; text only on signs and in the HUD.

## 12. Open points (decide before the relevant phase)

- Boss spec: parts, phase changes, arena entry (needed by day 8-14 phase).
- Whether the itch.io build ships as one bundled file (esbuild on day 27) or as a folder upload.

## 13. Implementation order (scope guard)

- Days 1-2: Vertical Slice Trailer Test - main, state, mech, buildings, combat (clash), mechRig,
  vfx, audio + 1 elite and 15 fodder. No garage, no waves, no menus. Pass criterion: a 15-second
  recording of this sandbox looks strong on its own.
- Days 3-7: the loop and 12 waves - base, economy, waves, garageUI, 3 acts, pylon drops.
- Days 8-14: content and the boss - full 15 parts, 4 corruptions, 3 elite archetypes, boss.
- Days 15-22: playtest and balance - full 35-minute runs, economy tuning, first-10-seconds clarity.
- Days 23-28: juice, bugfix, trailer (60 s, at least 30 s unedited gameplay), itch.io submission.
