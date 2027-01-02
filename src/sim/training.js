// sim/training.js - the training fight: one elite, and a script that stops the picture to explain. Texts, order and cues:
// data/training.js. state.training: { step: index, card: the freeze frame on screen or null, task: id of the step the player
// is busy with, mark: { part, x, y } to aim at, count, over }. loop.js stands still while there is a card; ui/training.js
// shows it and calls closeCard().
import { TRAINING } from '../data/training.js';
import { SANDBOX, SANDBOX_LAYOUT } from '../data/waves.js';
import { buildStreet } from './buildings.js';
import { spawnElite } from './elites.js';
import { hurtEnemy } from './hurt.js';
import { ENERGY } from '../data/kits.js';
import { spawnMech } from './mech.js';
import { middle, vitalOf } from './parts.js';
import { initProjectiles } from './projectiles.js';

const { steps, asides } = TRAINING;
const at = id => steps.findIndex(q => q.id === id);

// Takes the place of the street and the waves of a run.
export function setupTraining(state, loadout) {
  buildStreet(state, SANDBOX_LAYOUT.filter(b => b.col >= TRAINING.clear));
  spawnMech(state, loadout);
  initProjectiles(state);
  state.director.fodderTimer = state.director.eliteTimer = Infinity;
  spawnElite(state, SANDBOX.mechStartX + TRAINING.distance, undefined, TRAINING.elite);
  state.training = { step: 0, card: null, task: null, cued: false, wait: 0, time: 0, mark: null, aim: TRAINING.first, count: 0, kept: null, seen: {}, heard: null, over: false };
}

export function closeCard(state) {
  const t = state.training, card = t && t.card;
  if (!card) return;
  t.card = null;
  if (card.aside) return;
  t.task = card.id; t.time = 0; t.count = 0;
  if (!steps[t.step].done) next(t);
}
function next(t) { t.step++; t.task = null; t.cued = false; t.wait = t.time = 0; }

// Is this the moment the step waits for?
function cue(t, e, state, heard) {
  const { id } = steps[t.step], near = Math.abs(e.x - state.mech.x) < TRAINING.near || t.time > TRAINING.patience;
  if (id === 'parts') return near;
  if (id === 'telegraph') return heard('TELEGRAPH');
  if (id === 'strike') return near && (e.state === 'hunt' || t.time > TRAINING.patience);
  return true;
}
const finds = { // what completes a task, where the event alone does not say it
  SHIELD_BROKEN: q => !!q.enemy && q.part !== 'chest', PART_LOST: q => !!q.enemy, HIT_ENEMY: q => q.strike, DASH: () => true, DEATH: q => q.kind === 'elite',
};

// Until the last part of the fight the elite only does what the script wants, and keeps what the script needs.
function direct(state, t, e) {
  const { id } = steps[t.step], strikes = id === 'telegraph', chest = vitalOf(e);
  e.gear.cooldown = Infinity;
  if (!strikes) { e.cooldown = Infinity; if (e.state === 'telegraph') e.state = 'recover'; } else if (e.cooldown > 1) e.cooldown = 1;
  if (strikes && e.state === 'telegraph' && (t.cued || t.task)) e.stateT = Math.min(e.stateT, t.wait || 0.2); // it holds the blow until the player has answered
  Object.assign(chest, { shield: chest.maxShield, hp: chest.maxHp }); e.hp = chest.hp;
  if (t.step <= at('breach')) return;
  t.kept = t.kept || e.parts.map(p => ({ shield: p.shield, hp: p.hp }));
  e.parts.forEach((p, i) => { if (!p.broken) { p.shield = Math.max(p.shield, t.kept[i].shield); p.hp = Math.max(p.hp, t.kept[i].hp); } });
}

function show(t, id, step, more) { t.card = { id, title: step.title, text: step.text, spot: step.spot, part: null, ...more }; }

export function stepTraining(state, dt) {
  const t = state.training, { events, mech } = state, fresh = events.slice(events.lastIndexOf(t.heard) + 1), heard = (type, ok = () => true) => fresh.find(q => q.type === type && ok(q));
  t.heard = events.at(-1) || null;
  const e = state.enemies.find(q => q.kind === 'elite'), step = steps[t.step], last = t.step >= at('weak'), { chest } = mech.slots;
  t.time += dt;
  chest.hp = Math.max(chest.hp, chest.maxHp * TRAINING.floor); // nobody dies here
  if (!step) { if ((t.wait += dt) >= TRAINING.rest) t.over = true; return; }
  if (t.task) {
    const q = heard(step.done, finds[step.done]), lost = t.task === 'parts' && heard('PART_LOST', finds.PART_LOST);
    if (q && q.part && step.done !== 'HIT_ENEMY') t.aim = q.part;
    if (lost) { t.aim = lost.part; next(t); next(t); } else if (q && ++t.count >= (t.task === 'strike' ? TRAINING.blows : 1)) next(t);
    else if (e && !last && t.time > TRAINING.mercy && t.task !== 'strike') for (const hit of fresh) if (hit.type === 'PART_HIT' && hit.part === 'chest' && hit.enemy === e) hurtEnemy(state, e, hit.amount, { by: hit.by, dx: hit.dx, dy: hit.dy, part: e.parts.find(p => p.id === t.aim) });
  } else if (e) {
    if (!t.cued && cue(t, e, state, heard)) { t.cued = true; t.wait = 0; }
    if (t.cued && (t.wait += dt) >= step.delay) {
      if (step.id === 'telegraph') { if (e.state !== 'telegraph') { t.cued = false; return; } mech.body.drive.energy = Math.max(mech.body.drive.energy, ENERGY.dash * 2); }
      show(t, step.id, step, { part: t.aim, task: step.task });
    }
  }
  if (e && !last) direct(state, t, e);
  else if (e && e.cooldown > 1) { e.cooldown = 1; e.gear.cooldown = Math.min(e.gear.cooldown, 6); }
  t.mark = e && (t.task === 'parts' || t.task === 'breach') ? middle(e, e.parts.find(p => p.id === t.aim)) : null;
  if (!last || t.card) return;
  const loss = heard('PART_BROKEN', q => q.slot !== 'chest');
  if (loss && !t.seen.loss) { t.seen.loss = t.seen.hit = true; show(t, 'loss', asides.loss, { part: loss.slot, aside: true }); } else if (heard('MECH_HIT') && !t.seen.hit) { t.seen.hit = true; show(t, 'hit', asides.hit, { aside: true }); }
}
