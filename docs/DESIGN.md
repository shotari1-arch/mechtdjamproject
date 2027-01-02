# Design Document - mechtdjamproject

Status: v2, 2027-01-01 (enemies are virus-reanimated mechs, see section 8). Game built for Asmongold's AI Game Jam (build window 2027-01-01 to 2027-01-28).
Architecture contract: see `AGENTS.md`. This document is the game design; `AGENTS.md` is the tech contract.

## 1. Pitch

A mech survivor combined with real-time hangar defense. You pilot a hand-built mech - no neural link,
no automation - against waves of mechs reanimated by a virus. Between waves you spend one shared scrap currency
on mech parts and hangar defense. Survive 12 waves and kill the final boss, which builds itself from the wrecks
you left behind.

## 2. Lore (three sentences)

A virus takes over machines through their control systems: dead mechs get up again, fight for it and build its
towers out of the ruins. The last implant-free planet refuses implants on principle, so its
defenders fight in mechs steered by hand - levers, pedals and muscle - because the virus
finds no way into a mech without a neural link. The hangar you defend is the last workshop that can still build them.

## 3. Core loop

1. INTEL - see the next wave's composition, pick nothing yet.
2. GARAGE - spend scrap: swap/upgrade mech parts, build and upgrade towers, repair the mech and the hangar.
   After a won wave you also pick 1 of 3 offered parts (elites drop parts directly during combat).
3. COMBAT - one wave in the street in front of the hangar: side-view arena, buildings as destructible cover.
4. Repeat for 12 waves; wave 12 ends with the boss. Win: boss dead. Lose: hangar HP or mech chest destroyed.

Target full-run length: 34-38 minutes (waves scale from ~1.5 min to ~4 min).

## 4. Controls (decided)

- A / D: walk. W, arrow up or Space: jump, then climb on the thrusters while held. S: drop faster. Mouse: aim.
- Left mouse (J): the weapon of the left arm. Right mouse (K): the weapon of the right arm. A short press is buffered for 0.15 s.
- V or the middle mouse button: the active skill of the Core (head).
- X: loads the arm cannon with shells or plasma (see Projectiles in section 5).
- Shift, F or a side mouse button: dash (clash window tool, needs a leg).
- G or L: strike, a plain blow that every Core has.
- E in the air: hover at the current altitude (W, S or E again ends it). Climbing, hovering and dashing
  share one energy bar; an empty bar overheats the thrusters.
- Q held: the energy line to a tower. E at the gate of the hangar: build and repair. B: the call for help (all three: section 6).
- Before the run: 1-7 or a click chooses the Core, T starts the training with it.
- C: parts workshop (pauses the game), with the left arm, the paint of every part and another Core (a new run). The workshop swaps legs, torso, arms and thrusters between the seven machines. Z: picture scale. T: auto aim.
  N: skeleton. O: options (pause the game). R: restart. H: the help bar, which hides by itself after 25 s. On touch screens a tap aims and fires; the other orders have buttons.
- The mech can stand on rooftops. Hard landings damage the cells underneath.

## 5. The mech - its parts, loss of function

Decision of the owner: the parts, the Cores and the skills below. Elites use the same full set of parts and the same rules.

The player chooses a Core and the paint of the parts. Every Core comes with a machine of its own; the workshop can mix the
parts of the seven machines.

| Part | What it gives | When it is lost |
| --- | --- | --- |
| Left arm | the weapon on the left mouse button | that weapon is gone, nothing else |
| Right arm | the weapon on the right mouse button | that weapon is gone, nothing else |
| Left leg, right leg | each half of the energy for dashes and half of the walking speed | half of both; the energy in the bar is cut to the new maximum. Without both legs: no walking, no jump, no dash |
| Head | the active skill, on its own key (V) | no active skill |
| Chest | the automatic skill; it also protects the Core | the mech is destroyed |

Where a leg is off, a small engine at the hip lights up and holds the machine upright, on the player's mech and on elites
(`src/render/pixel/stabilizer.js`). It is only a picture: the loss of the leg counts in full.

The Core sits in the chest. It is not a part: it has no armor, no hit zone, and nothing can target it. The thrusters ride on
the chest without armor of their own.

Every part has a shield in front of its armor. While the shield holds, a hit sends a wave over it and the part stays clean.
The hit that breaks it bursts the shield; from then on hits reach the armor and leave marks. At zero armor the part comes
off with the effect of the last kind of damage (table below) and lies on the street. What a broken shield let through is
lost: one hit never takes a fresh part off a mech, except for a clash.

The body is an articulated rig in `src/sim/body/`: planted feet, a gait that depends on speed, two-bone legs
and arms, recoil, and compression on landing. Every mass-dependent number (walking speed, turning, dash, landing
force, servo speed) comes from the build in `src/data/kits.js`; `src/data/rig.js` holds the gait and the poses.

Repairs are made in the hangar and cost scrap by part (section 6). A lost leg always comes back, even without scrap.

### Cores

The Core is the identity of the mech: a passive, a weapon for each arm, an active skill (head) and an automatic skill
(chest). All of it is data (`src/data/cores.js`): a passive and an automatic skill are rules, an event of the fight and an
effect. A new Core that uses known triggers and effects needs no code. An automatic skill fires on its event, never because
time has passed.

| Core | Left arm | Right arm | Passive | Active | Automatic, and its trigger |
| --- | --- | --- | --- | --- | --- |
| Duelist | saber | feather blades | three blade hits in a row ready a riposte: the next hit is stronger, and so is a clash | a lunge with a cut | the shield of any part breaks: a pulse throws close enemies back |
| Gunslinger | minigun | minigun | a kill or six hits in a row on one part: faster fire and reload for 3.5 s | a storm of 44 rounds from both guns | a part is lost: one shot at the nearest enemy |
| Turbine | vortex cannon | core beam | movement and kills charge the energy faster | overdrive: faster fire and energy for 4.5 s | the shield of a leg breaks: a burst of speed for 2 s |
| Incendiary | flamer | fuel mortar | enemies on fire burn on, and dying they can light their neighbors | a fuel burst all around | the shield of the chest breaks: a burning trail for 4 s |
| Grasshopper | pike | javelins | cheaper dashes, a kill makes the next one ready | a long leap in the direction of movement | a hit of 22 damage or more on a leg: a hop away |
| Drone Carrier | drone pod | rocket launcher | two more drones, and each inherits part of the damage of the arms | all drones on one target | a drone is destroyed: a replacement after 1.5 s |
| Jump | jet gauntlets | scatter blast | a dash leaves a wake that hurts | a second dash in the air, the landing strikes the ground | a landing at 260 units per second or faster: a shock wave |

- The rule of the spare drone: it costs 20 energy when the drone is lost. Without that energy there is no replacement.
- Skills that move the mech (lunge, leap, hop, slam) need at least one leg.
- The arm cannon can replace the weapon of the left arm in the workshop. The right arm always keeps the weapon of the Core.

### Weapons

Each arm has its own ammunition, reload and trigger (`src/sim/arsenal.js`, values in `src/data/parts.js`). Every weapon of the
right arm except the minigun can clash on a fresh press.

| Weapon | How it is used |
| --- | --- |
| Saber, pike, jet gauntlets | three ways to strike, each a combo of three blows (below): wide cuts, long thrusts, fast fists |
| Feather blades | five blades from the back at once, in a fan |
| Minigun | the barrels run up for 0.3 s, then 80 rounds as fast as they turn, then a reload of 1.9 s |
| Vortex cannon | a ring of air that goes through a crowd, hits everyone once and throws them back |
| Core beam | 1.2 s of light from the chest: it goes through enemies, follows the aim slowly and burns into walls |
| Flamer | a short stream of fire |
| Fuel mortar | three canisters in an arc to the cursor; each leaves burning ground |
| Javelins | two long throws that go through a whole row |
| Drone pod | releases drones |
| Rocket launcher | six guided rockets |
| Scatter blast | nine pellets that kill at arm's length and reach no farther; the recoil throws the mech back |

#### Combos

Holding the button runs through the three blows of a melee weapon; a pause of more than 0.35 s starts over
(`src/data/combos.js`). Every blow commits the machine: it winds up, steps toward the aim with trunk, hips and free arm, and
cannot turn until the strike is over. A dash cuts it short. The third blow is the finisher.

| Weapon | First | Second | Finisher |
| --- | --- | --- | --- |
| Saber | a cut from above | a cut from below | a long overhead blow that ends in the ground |
| Pike | a thrust | a sweep upward | a leap with the whole machine behind the point |
| Jet gauntlets | left fist | right fist | an uppercut with both that throws the enemy into the air |

A blow that lands stops the world for 0.035 to 0.12 s (half of that for fodder). A finisher does more than twice the damage,
throws the enemy back and makes an elite lose its turn. An elite that loses a part or its life stops the world as well
(`IMPACT` in `src/data/tuning.js`).

#### Strike

A blow without a weapon (`STRIKE` in `src/data/combos.js`): with a hand that holds no blade, else with the other arm, else with
the shoulder. It reaches about as far as the arm, does 16 damage and pushes a little. It costs no energy and no ammunition and works
without arms, so it is there for the last bit of armor and when nothing else is left. An arm that strikes does not shoot. A strike
that lands throws a burst of sparks.

#### Dash

A burst of speed in the direction of movement, on the ground or in the air, with an orange trail. It costs energy, breaks through thin
walls, cuts a blow short and answers a telegraph (section 9). The world around it keeps its pace.

#### Balance

`tests/balance.test.mjs` measures each arm against an elite that stands still. The Cores that fight from afar stay within 40% of
each other, those that have to come close do more, but never twice as much.

### Machines

| Core | Mass | Silhouette |
| --- | --- | --- |
| Duelist | 54 t | a cloak of blades around a thin frame, the saber held low |
| Gunslinger | 69 t | a low body between two miniguns |
| Turbine | 97 t | a ball of a torso around the intake |
| Incendiary | 78 t | two fuel tanks that tower over the shoulders, a shield on the free arm |
| Grasshopper | 56 t | a hunched back on long legs, a pike longer than the machine |
| Drone Carrier | 60 t | a thin body between two pods that hover free |
| Jump | 51 t | two large thrusters on the back, blades on the arm |

Acceptance rule of the owner: the seven machines must be told apart by their silhouette alone, at the scale of the game.
`tests/rigs.test.mjs` compares every pair while standing, walking and aiming.

Each machine has its own skeleton (`src/data/rigs.js`): the joints and the place of every painted part. The simulation in
`src/sim/body/` decides where the feet, the hips and the weapon go; `src/render/pixel/rigPose.js` fits the painted skeleton
to that, each with its own weight and way to hold the weapon. The walk is its own, too (`src/data/gaits.js`): how low it sits,
how hard it steps, how far the trunk turns and the arms swing.

The towers, the beacon of a free place, the carrier and the drones are stand-ins (`src/data/placeholders.js`): one picture for a body,
one for a gun that turns, each with a name of its own. A painted picture replaces the one of the same name; where the gun, the flames
and the energy line sit is data as well (`src/data/towerFigures.js`, `src/data/weaponFigures.js`).

Weapons are painted pieces as well (`src/data/figures/weapons.js`, where they sit: `src/data/weaponFigures.js`). A machine made for
a weapon carries it in its arm: barrels that turn inside the drum, a nozzle at the end of the forearm, a shaft inside the fist. An
arm from another machine wears the weapon over its hand. `tests/weapon-figures.test.mjs` checks that every weapon is painted
and joined to its arm. On every machine white and blue are plates, dark gray is frame and joints, bare metal is a tool.

The street is seen from the side, so the legs are too. The pictures of the machines show one leg from the side and one from the front;
in the game both legs are the one from the side (`leg` in `src/data/rigs.js`), of one length, with the toes ahead. The far leg stands a
little higher up the street and is drawn darker, as is a cloak behind the legs. The upper body keeps its turn toward the viewer.

The walk is made of steps (`src/render/pixel/stride.js`): a foot is set down, stays where it is while the body passes over it, rolls off
over the toes and is carried forward in a low arc. Every machine walks, none runs: one foot is always on the street and both are between two
steps. Knees point ahead and do not rise to the chest, the hips are low between two steps and high over the leg that carries them, the body
slows down a little at every footfall, and the trunk stays upright. What differs is the weight: how long a foot stands, how hard it lands
and how far the shoulders roll (`src/data/gaits.js`). `tests/legs.test.mjs` measures the legs. In the air
the legs trail, climb and reach for the ground, and the trunk stays within a slight tilt; a landing bends the knees by the weight of the
machine, throws up dust and springs back. A shot kicks the arm and the trunk back and lights a flash at the muzzle. A blow jerks the part it hits and
the trunk behind it, and a lost part leaves splinters, sparks and a joint that smokes. A machine whose chest is gone does not burst at once: its
knees give way, it drops on them, slumps, falls on its face and then blows up (`src/render/pixel/collapse.js`, times: `FALL` in
`src/data/gaits.js`); its weapon comes to lie on the street. `tests/gait.test.mjs` and `tests/feel.test.mjs` measure all of this.

No machine is stiff: the trunk follows the aim and throws itself into a dash, every shot and every blow rocks it, and near an
enemy it crouches ready to jump (`src/render/pixel/gait.js`). No arm hangs in a fight: the right one is on guard while the other
fights, works with its own weapon (the Duelist throws the feathers off over its head) and waits in a pose of its own until that weapon
is ready again (`src/data/stances.js`, `tests/stances.test.mjs`).

### Paint

The left arm, the right arm, the head, the chest and the legs each take one of the paints in `src/data/paints.js`; there is
no free choice of color. The default is the blue and white paint on every part. Enemies keep their colors.

Parts: data in `src/data/parts.js`.
Corruptions: deterministic modifiers attached to parts dropped by elites - a fixed bonus with a fixed
price (e.g. +40% damage, the chest takes 4 damage per shot). Never random malfunctions.

### Projectiles

A projectile is data (`src/data/projectiles.js`): its flight, its blast, its look, and `by` - the kind of damage it does.
Flight and impact only read this table; every hit event carries the kind, the direction and the target.

| Projectile | Kind | In the fight |
| --- | --- | --- |
| Shell (arm cannon) | shell | heavy and slow to reload, a wide blast: walls and crowds |
| Rocket (launcher) | blast | a guided salvo of six, can clash |
| Plasma (arm cannon) | plasma | ignores 40% of an elite's armor and burns for 2.5 s; hardly any blast |
| Tracer (minigun) | bullet | fast and weak, in great numbers |
| Feather (feather blades) | claws | medium range |
| Vortex (vortex cannon) | crush | wide, goes through everyone, shoves |
| Canister (fuel mortar) | incendiary | falls in an arc, leaves burning ground |
| Javelin (javelins) | claws | very fast, goes through everyone |
| Pellet (scatter blast) | bullet | strong, gone after a few meters |
| Round (elites, Last word of the Gunslinger) | shell | light and fast, hardly any blast |
| Flame (flamer) | incendiary | short range, sets on fire |
| Dart (drones) | bullet | light |
| Slug (gunner's arm) | shell | slow enough to step aside, takes 17 from a shield |
| Bolt (gunner's coil) | plasma | slower still, takes 14 |

A hostile projectile hits the part of the mech it reaches. A lost part no longer stops it, the chest takes the hit. It flies through the horde and stops at walls, so
buildings are cover until they fall.

### Kinds of damage

Values: `src/data/damage.js`. The mark and the break are what a part gets when its shield is gone; the last column is how
an elite comes apart when it dies, after its fall. Fodder dies by the break of its torso; what is left of it becomes its wreck (section 8). To try all of them: C, then "Damage range".

| Kind | Source | Mark | Break | Enemy death |
| --- | --- | --- | --- | --- |
| Shell | cannon, gunners | a wide crater, bent metal, soot and cracks | torn into about three pieces | torn apart, thrown along the shot |
| Blast | rockets, explosive cells | soot, embers and cracks, also on the neighbors | shattered, nothing stays on the joint | eight charred pieces in all directions |
| Plasma | cannon, gunners | a hole burnt through the armor: its rim glows blue, metal runs down from it, and it cools to a charred edge | a band melts out of the part | an elite dissolves from the top down, fodder halfway: the rest is its wreck |
| Crush | mauls, the vortex, rubble, flights into walls | a dent that bends the outline | snaps at the dent | three pieces |
| Fire | flamer, fuel mortar, burning ground | soot and embers, licking upward; the longer it burns, the more paint is gone down to the metal | never cuts: the part comes off charred but whole | burns and comes apart |
| Claws | blades, feathers, javelins | parallel gashes | a ragged tear | two pieces |
| Laser | core beam | a cut that glows from white to red and stays black | wherever the beam has passed | two halves |
| Bullets | minigun, scatter blast, drones | small black holes with a bright rim | a ragged tear | two pieces |

- Fire and beams hit many times a second, so they do not light up the whole figure in white as the other hits do.
- The damage of a part is a map in the part's own frame, so it turns with the limb and is lit like the rest.
- A severed piece falls with everything it carries. The stump stays and sparks. This holds
  for arms, legs and heads; a broken chest costs the whole mech.
- Fodder has no shields: the first hit reaches the part.
- The shield is drawn over smoke and explosions, so that the answer of the part stays visible.
- A hit sends a wave over the shield (`src/render/pixel/shields.js`): blue while it is strong, orange below 35%.
- The shield shows only when it is hit: a wave runs over the whole machine and is gone within a second. After 5 s without a hit it fills up again; a broken one needs 14 s
  to come back (`RECHARGE` in `src/data/tuning.js`). A lost part has no shield to restore.
- Marks, pieces and shields are visual only. HP and loss of function stay in the simulation.

## 6. Hangar defense - floating towers, scrap, repair

Requirements of the owner: towers against the raiders (fodder) and as support for the mech; they float, so that the rubble of
the houses never blocks them, and help to get around the map by an energy line; the build mode opens in the hangar and
costs scrap; the run starts with scrap to spend; a call for help brings the mech to the hangar; repairs cost scrap by how
many parts are repaired.

### Who does what

- Towers thin out the raiders. They hardly hurt elites (half damage) and aim at them only when no raider is in reach.
- The mech kills the elites, and the raiders that the towers do not get.
- What links the two: every kill pays the same scrap, whoever made it; a tower is an anchor for the line; a relay serves the mech.

Seven places float over the gaps between the houses, 210 px up: above any rubble, below the top of the picture, and the mech
walks underneath. Nothing can damage a tower. The stake is the hangar: every raider that gets in costs 5 of its 100 points,
and at zero the run is over, even with the mech intact.

### Three towers, three jobs (`src/data/towers.js`)

| Tower | Job | Level 1 | Level 2 | Level 3 | Price |
| --- | --- | --- | --- | --- | --- |
| Sentry | one raider after another | 7 damage/s, reach 230 | 12, reach 240 | 21, reach 250 | 100, +70, +130 |
| Arc coil | crowds | 11 to 3 targets every 1.8 s, slowed to 50% | 15 to 4, 45% | 21 to 5, 40% | 120, +84, +156 |
| Relay | the mech | shields return 2 times as fast, +14 energy/s | 2.6, +20 | 3.2, +26 | 80, +56, +104 |

The model behind the numbers:

- A raider has 30 HP in its torso and walks 62 px/s. It is over the reach of a sentry for 2 * 230 / 62 = 7.4 s. Killing one in
  that time takes 30 / 7.4 = 4 damage/s. The first level has 7: a sentry stops one raider at a time (1.7 at most), never a wave.
- The same yield for every level: 0.07 damage/s per scrap for the sentry at level 1 (7/100), 2 (12/170) and 3 (21/300). So a
  second tower and an upgrade are equally good buys, and the place decides. The second level costs less than a new tower,
  the third more.
- The coil does 6 damage/s to one target and 18 to three: worse than a sentry alone, better where raiders gather at a wall.
- Selling returns 70% of everything spent.

### Scrap (`src/data/economy.js`)

One currency. A raider pays 3, an elite 24, straight into the account. At the first level of pressure 40 raiders and 3.3 elites
a minute come in, worth 200 scrap if all of them die: two towers or upgrades a minute without repairs. The run starts with
220: two towers, or one of the second level.

The pressure grows every minute (`THREAT`): raiders come 1.16 times as often with 1.22 times the armor, elites 1.08 times as
often, for 12 minutes. The damage it takes to stop all raiders grows 1.42 times a minute and the income 1.13 times, so more of
the work has to come from what is already built, and no run lasts for ever.

Measured with a simulated player who sees 520 px far (seven Cores, five runs each, 11 minutes at most):

| | Repairs only | Repairs and towers |
| --- | --- | --- |
| Runs that lose the hangar | 18 of 35, after 6.5 to 11 minutes | 1 of 35 |
| Runs that last 11 minutes | 9 of 35 | 21 of 35 |
| Raiders killed by towers | 0 | 54 to 62% for Cores with slow or long weapons, 12 to 27% for the fast blades |
| Elites killed by towers | 0 | 2 to 6% |
| Scrap for repairs, of about 220 a minute | 4 to 42 | 4 to 31 |
| Places filled | - | all seven at the third level after about 10 minutes |

### Hangar and build mode

At the gate E opens the hangar. The game stands still while it is open. It shows the street with its seven places, the towers
with their numbers and prices, the parts of the mech with the price of each, and the gate. Everything is done with one click
and no time limit.

### Repair

The price of a part is `full * missing armor`, plus `rebuild` when it was lost: 26 + 14 for an arm or a leg, 20 + 10 for the
head, 60 for the chest. So the bill grows with every part: a scratched mech pays a few scrap, one that comes home with
everything shot off about 250, which is a little more than a minute of income. Shields come back for free.

Guard against a downward spiral: what the scrap does not cover is repaired in part, legs first, and a lost leg comes back
for nothing with 30% of its armor.

### Energy line

Q held: a line to the tower closest to the aim within 470 px. It hauls the mech there at up to 900 px/s, over walls and roofs in
between, and holds it under the tower. Let go at any time: the mech keeps its speed. It costs 12 energy and 5 more per second. The
places are 266 to 322 px apart, so from under one tower the next is always in range.

### Call for help

B calls the carrier. It is there after 1.3 s and lifts the mech for 1.5 s; the hangar opens by itself. Damage to armor on the way
drives it off (again after 8 s), a hit on a shield does not. After a trip it needs 40 s. The flight is free: it costs the time
away from the front, and the way back is on foot or along the towers.

## 7. Buildings and destruction (the signature system)

One shared 2D cell grid for the whole street (CELL = 28 px, up to 14 cells high). Buildings and the
virus pylons dropped mid-run are just filled cells in the same grid. Two materials: FRAME and
EXPLOSIVE (0.08 s delayed detonation, chain reactions). Support is recomputed with BFS + cantilever
cost only when a cell is destroyed: unsupported cells fall as debris, damage enemies on the way down,
and settle as visual rubble (no collision with settled debris). Full algorithm: header of
`src/sim/buildings.js`. Virus pylons drop in waves 5 and 9, adding vertical structures mid-run.

## 8. Enemies

Enemies of every tier are virus-reanimated mechs. The virus takes over a machine through its control systems. The
player's mech is steered by hand, without a neural link, so the virus cannot take it over.

### Telling them apart

- Shape: enemies are round and triangular, the player's mech is angular.
- Motion: enemies move in jerks and look vicious.
- Color is the tier: fodder is red and black, elites and bosses are violet and black. Violet is the virus core.

### Fodder

Small frames in mass, made of three parts: the arms (one part: one sprite, mirrored for left and right), the legs (one
part) and the torso with the head grown into it. The head can be split off as a fourth part. They head for the hangar
and break through the building cells in their path, so they cause collapses themselves. Fodder never harms the player's
mech: it walks past it. Only elites and bosses fight the mech.

| Lost part | State |
| --- | --- |
| Arms | walks on, but gnaws no more |
| Legs | stays where it is and runs down within 5 s |

These states are loss of function, like a broken slot of the player's mech: fodder does not change its plan because of
them. The visible damage comes from the same damage engine as on the player's mech.

How a hit works (data: `parts` in `src/data/enemies.js`, logic: `src/sim/parts.js`, `src/sim/hurt.js`):

- Every part has its own HP and its own hit zones. A direct hit damages only the part nearest to the place of the hit. A
  blast reaches every part, each by its own distance. Burning stays on the part that was lit.
- A broken part no longer stops a hit, the torso takes it. Only the torso kills: fodder without arms and legs is alive.
- The head is a zone of the torso. Given to a part of its own in the data, it takes its own hits.

### Elites

As tall as the player's mech and with its full set of parts, with the same rules: a shield and armor on every part, the same losses, and a
Core with its skills (mauler: Duelist, gunner: Gunslinger; its special attack is the active skill, announced like the others). Elites and bosses are the only enemies whose AI reacts to a lost part by
changing its behavior. They hunt the mech, climb and jump, and can be clashed (section 9). Three archetypes are planned.
Two are in the game;
they take turns, at most one of each at a time:

- Both are built from the painted parts of the player's machines, in violet and black (`src/data/eliteFigures.js`), and use the same
  skeleton, walk, flinch and fall (`src/render/eliteFigure.js`). The mauler: heavy legs, a huge fist and a blade. The gunner: legs with
  reversed knees, a gun for an arm and the plasma coil on its shoulder. The muzzle on the picture is the muzzle of the simulation.
- Mauler: walks up and strikes with its maul.
- Gunner: the first reanimated frame with a weapon. It stays about 300 px away, backs off when the mech comes close, and
  fires its arm gun and its plasma coil in turn. For 0.8 s a line shows where it aims (red: shell, blue: plasma); for the
  last 0.3 s the line is solid and no longer follows the mech. Each gun is an arm: without it that attack is
  gone, without both it strikes like a mauler. Behind a wall it waits 2 s, then shoots the wall down.

A destroyed elite goes down first and bursts after 1.8 s. Until then it is still in the way (`src/sim/hulks.js`, `HULK` in
`src/data/tuning.js`): the shots, blades and beams of the player meet it, leave their marks and tear parts off, and enough of them
make it burst early. Towers and enemies ignore it. One that is smashed by a clash bursts at once. Loose pieces in the air are thrown
about by blasts and by shots that touch them; that is only for the eye.

### Wrecks

A dead enemy stays on the field as a wreck. The wreck is rendered once into a static sprite (baked) and is not simulated
any further. At most 24 wrecks lie on the field; beyond that the oldest one crumbles into flat rubble. The game counts
the wrecks of enemies and the wrecks of the player's side (for example destroyed turrets) separately.

### The final boss: the symbiont

An amorphous mass that appears in wave 12 and gathers the wrecks from the field: it absorbs their parts and uses them as
its own limbs and weapons. Its strength and its composition depend on what it has gathered, and on whose wrecks they
were. The boss is the consumer of the wrecks: it is what clears the field. It is an original creation, without names or
marks of anyone else.

### State of the build

Fodder has its three parts and leaves wrecks. Without legs it gnaws only at the wall right in front of it, and it runs
down so that it never holds a place in the horde for good.
Elites come apart without a wreck. Nothing of the player's side
leaves a wreck yet, but its count exists (`countWrecks` in `src/sim/wrecks.js`). The boss is a later phase.

### Training

One elite, one player, and a script (`src/data/training.js`, `src/sim/training.js`, `src/ui/training.js`). The picture stops, a card
explains what is in the light, and then the player does it: parts and their shields, a broken shield, a lost part, the telegraph and
the dash, the strike, where an elite is weak. Two more come up the first time the player is hit and loses a part. Until the
last card the elite does not fight back, and nobody dies in training. Esc leaves it at any time.

## 9. Clash (the iconic mechanic)

An elite enters TELEGRAPH for 0.45 s (bright cross flash on its weapon, rising audio cue). If the
player dashes at it or launches a canClash weapon close by inside the telegraph/early attack window
(a fresh press; a held trigger does not count): hit-stop
0.30 s, camera zoom 1.18 for 0.4 s, the elite loses 1 random part, never the chest and is launched with heavy
knockback; if it hits a building within 0.6 s it destroys a 2x2 cell area, triggering a support
recompute - the ceiling comes down on the horde. A clash with an elite that has no parts left finishes it
at the end of the flight. No weapon-class tables: one mechanic, readable
in a trailer.

### Kill cam and options

When an elite or a boss that is in the picture is about to be destroyed, time slows down for everybody: about 0.15 s of game time
before the last hit, so that the hit itself can be seen. The camera first takes in both machines, closes in on the enemy when it is
hit and keeps creeping closer while it falls; it leaves before the wreck lies. Black bars slide in and the panels fade out meanwhile. At a quarter of the
speed this takes about 3 s for an elite, longer for a boss. A dash, a hit on the player's mech or its loss ends it at once, so that it never
costs a fight. A second elite does not pull the camera away, a boss does.

The last hit is foreseen by `src/sim/foresight.js`: shots in flight and those a held trigger is about to fire, the blow that has
begun, the beam, fire, towers and the crash after a clash, followed for a moment on copies. It is an estimate: when the hit
misses, time goes on at once, and a death that nobody saw coming starts the kill cam the moment it happens. Code:
`src/render/killCam.js`, `src/ui/cinema.js`, numbers: `KILL_CAM` in `src/data/tuning.js`. Slow motion makes the simulation steps
shorter, not fewer: everything keeps moving in every frame.

The options (`src/data/options.js`, `src/ui/options.js`) set the kill cam (off, bosses only, elites and bosses), its slow motion
(off, or time at 0.25, 0.5 or 0.75 of its speed; 0.25 by default) and its zoom (off, near, close; off also leaves out the bars).
They are kept in the browser.

## 10. Waves and acts

12 waves in 3 acts. Each act changes the color palette and the enemy mix; act transitions are marked
by pylon drops (waves 5 and 9). Data in `src/data/waves.js`. A run has a clear beginning (wave 1
tutorializes by doing: move, shoot, one building collapse) and a clear ending (boss, end screen).

## 11. Art direction

Hi-bit pixel art: painted surfaces with fine texture, lit at runtime. The world is drawn in a small buffer (640 x 360 in a 1280 x 720 window)
and scaled up by a whole number. One building cell is a 32 px tile.

- The mech is composed of painted part images that carry normals and materials instead of colors (`src/data/figures/`).
  Every frame they are turned with the skeleton, lit by the nearest lights in five flat steps and outlined with ink. The
  colors come from the paint of the part: four ramps of five colors.
- The street is painted (`assets/street/`): a cloudy sky with a moon, three rows of houses in parallax with air between
  them, and dark shapes in front of the camera. Behind the machines it stays two steps darker than they are.
- Buildings are made of painted 32 px tiles in three states of damage and three styles (brick, concrete, plaster). Where
  neighbors are gone the edges tear at runtime. Ground floors are shops and gates, roofs carry tanks and antennas.
- The wet road mirrors the picture above it.
- The player's mech is blue and white by default, with an angular silhouette; each part can take another paint (section 5).
- Enemies use the same lighting. They are round and triangular and move in jerks; fodder is red and black, elites and
  bosses are violet and black (section 8).
- Wrecks are baked: drawn once, then only copied.
- The street is multiplied by a light map (lamps, lit windows, neon signs, fires, explosions, thrusters);
  a bloom pass adds the glow. Smoke dissolves through dithered frames, never through transparency.
- Sparks, explosions and rubble carry the impact. Text only on signs and in the HUD.

## 12. Open points (decide before the relevant phase)

- Boss spec (needed by day 8-14 phase): how wrecks turn into limbs, weapons and HP, what the two wreck counts change,
  its strength when the field is nearly empty, phases, arena entry, and whether it still drops a signature part.
- Wrecks: whether they stay on the field from one wave to the next, whether wrecks of the player's side count toward the
  limit of 24, what happens to a wreck when the roof under it falls, and what is left of an enemy that plasma dissolves.
  Placeholders in the build: they stay, both sides share the limit, the pieces fall with the roof, and plasma leaves the
  lower half.
- Fodder: HP of its parts and whether the head is split off as a fourth part. Placeholders in the build: torso 30,
  arms 20, legs 20, so that one direct hit takes a part; the head belongs to the torso.
- Block: which part it belongs to and what it costs.
- Whether the itch.io build ships as one bundled file (esbuild on day 27) or as a folder upload.

## 13. Implementation order (scope guard)

- Days 1-2: Vertical Slice Trailer Test - main, state, mech, buildings, combat (clash), mechRig,
  vfx, audio + 1 elite and 15 fodder. No garage, no waves, no menus. Pass criterion: a 15-second
  recording of this sandbox looks strong on its own.
- Days 3-7: the loop and 12 waves - base, economy, waves, garageUI, 3 acts, pylon drops.
- Days 8-14: content and the boss - full 15 parts, 4 corruptions, 3 elite archetypes, boss.
- Done ahead of this order: fodder as small mech frames, and its wrecks; the seven painted machines, the
  painted street, and the elites made of painted parts. Towers, the carrier and the drones are plain stand-ins until they are painted.
- Separate phases of their own, not scheduled yet: the wrecks of elites and of the
  player's side.
- Days 15-22: playtest and balance - full 35-minute runs, economy tuning, first-10-seconds clarity.
- Days 23-28: juice, bugfix, trailer (60 s, at least 30 s unedited gameplay), itch.io submission.
