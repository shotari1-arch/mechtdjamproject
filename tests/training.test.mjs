// tests/training.test.mjs - the training fight: one elite, the picture stops to explain, and the player does what was explained.
import { CORES } from '../src/data/cores.js';
import { TRAINING } from '../src/data/training.js';
import { advance } from '../src/loop.js';
import { createState, PHASES } from '../src/state.js';
import { closeCard, setupTraining } from '../src/sim/training.js';
import { damageMechSlot } from '../src/sim/mechHurt.js';
import { DT, check, seedRandom } from './helpers.mjs';

function begin(core = 'duelist') {
  const s = createState(); setupTraining(s, { core }); s.phase = PHASES.COMBAT; return s;
}
const FIXED = TRAINING.steps.map(q => q.id), elite = s => s.enemies.find(e => e.kind === 'elite');
// A player who does what the task says. lazy: fires at the chest instead of the marked part. Returns the cards it saw.
function play(core, { lazy = false, seconds = 240, slow = 0, each = () => {} } = {}) {
  const back = seedRandom(7), s = begin(core), cards = []; let n = 0, log = [];
  for (; n < seconds * 60 && !s.training.over; n++) {
    const t = s.training, e = elite(s), i = s.input, aim = !lazy && t.mark ? t.mark : e ? { x: e.x, y: e.y - e.h / 2 } : { x: s.mech.x + 200, y: s.mech.y - 60 };
    if (t.card) { if (cards.at(-1) !== t.card) cards.push(t.card); closeCard(s); }
    if (s.hitStop > 0) { s.hitStop -= DT; continue; }
    const d = e ? e.x - s.mech.x : 0, near = t.task === 'strike' ? 70 : ['duelist', 'grasshopper', 'jump', 'incendiary'].includes(core) ? 85 : 230;
    i.mouseWorldX = aim.x; i.mouseWorldY = aim.y; i.right = d > near; i.left = d < -near;
    const fights = ['parts', 'breach', 'weak'].includes(t.task); i.fireL = i.fireR = fights; if (fights && n % 25 === 0) i.fireLPressed = i.fireRPressed = true;
    if (t.task === 'telegraph' && !t.card && t.time > slow / 60) i.dashPressed = true;
    if (t.task === 'strike' && n % 40 === 0) i.strikePressed = true;
    advance(s, DT + 1e-9); each(s); log.push(...s.events); s.events.length = 0;
  }
  back(); return { s, cards, seconds: n / 60, log };
}

for (const core in CORES) {
  const { s, cards, seconds } = play(core), order = cards.map(c => c.id).filter(id => FIXED.includes(id));
  if (process.env.SHOW) console.log(core, seconds.toFixed(0) + ' s', cards.map(c => c.id).join(' '));
  check(`${core}: a player who follows the tasks gets through every freeze frame in order`, order.join() === FIXED.join() && s.training.over);
  check(`${core}: in a few minutes at most, and alive`, seconds < 150 && !s.defeat);
}
{
  const { s } = play('carrier', { lazy: true }); check('it goes on even if nothing is aimed at the marked part', s.training.over);
}
{ // the picture stops
  const s = begin(); let n = 0; while (!s.training.card && n++ < 900) advance(s, DT + 1e-9);
  const t = s.time, x = elite(s).x; for (let i = 0; i < 30; i++) advance(s, DT + 1e-9);
  check('a freeze frame stops the whole fight', s.training.card.id === 'parts' && s.time === t && elite(s).x === x);
  check('one elite and nobody else', s.enemies.length === 1);
  closeCard(s); advance(s, DT + 1e-9); check('and it goes on from there', s.time > t && !s.training.card && s.training.task === 'parts');
}
{ // the elite waits for its cue
  let hits = 0, held = 0, states = new Set(); // this player takes two seconds to find the key
  play('gunslinger', { slow: 120, each: s => {
    if (s.training.step < FIXED.indexOf('weak')) hits += s.events.filter(e => e.type === 'MECH_HIT').length;
    if (s.training.task === 'telegraph') { held++; states.add(elite(s).state); }
  } });
  check('it does not hurt the player before the fight is explained', hits === 0);
  check('it holds its blow until the player has dashed', held > 100 && [...states].join() === 'telegraph');
}
{ // what happens to the player is explained when it happens, once
  const s = begin(), skip = () => { while (!s.training.card) { advance(s, DT + 1e-9); s.events.length = 0; } }; s.training.step = FIXED.indexOf('weak'); s.training.wait = 1e9;
  damageMechSlot(s, 'leftLeg', 10); skip(); check('the first hit on the player', s.training.card.id === 'hit'); closeCard(s);
  damageMechSlot(s, 'leftLeg', 900); damageMechSlot(s, 'leftLeg', 900); skip(); check('the first part it loses, by name', s.training.card.id === 'loss' && s.training.card.part === 'leftLeg'); closeCard(s);
  for (let i = 0; i < 40; i++) { damageMechSlot(s, 'chest', 60); closeCard(s); advance(s, DT + 1e-9); s.events.length = 0; }
  check('nobody dies in training', !s.defeat);
}
{ // texts
  const all = [...TRAINING.steps, ...Object.values(TRAINING.asides)];
  check('every freeze frame has a title and a short text', all.every(q => q.title && q.text.length > 40 && q.text.length < 330));
  check('each of them points at something', all.every(q => ['elite', 'part', 'mech', 'pips'].includes(q.spot)));
  check('every part has its loss explained', ['leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'head'].every(k => TRAINING.loss[k]));
}
