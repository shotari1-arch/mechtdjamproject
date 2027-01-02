// tests/kill-cam.test.mjs - the kill cam: who gets it, how time slows down and comes back, where the camera looks, its options.
import { DEFAULTS, OPTIONS } from '../src/data/options.js';
import { ELITE_FALL } from '../src/data/eliteFigures.js';
import { FIXED_DT, advance } from '../src/loop.js';
import { createKillCam } from '../src/render/killCam.js';
import { createCamera, resizeCamera, screenToWorld, updateCamera, worldToScreen } from '../src/render/camera.js';
import { createEffects, updateEffects } from '../src/render/fx/effects.js';
import { pxX, pxY } from '../src/render/space.js';
import { spawnElite } from '../src/sim/elites.js';
import { readOptions } from '../src/ui/options.js';
import { DT, check, placeMech, sandbox } from './helpers.mjs';

const elite = { kind: 'elite', x: 600, y: 600, w: 52, h: 84 }, death = (enemy = elite, more) => ({ type: 'DEATH', kind: enemy.kind, enemy, x: enemy.x, y: enemy.y - 40, ...more });
const seen = () => true;
function play(cam, seconds, each) { for (let t = 0; t < seconds; t += DT) { cam.step(DT); if (each) each(t); } }
const start = (options = {}, enemy = elite, visible = seen) => { const cam = createKillCam({ ...DEFAULTS, ...options }); cam.watch([death(enemy)], visible); return cam; };

// --- Who gets it ---
check('the death of an elite starts the kill cam', start().shot?.enemy === elite);
check('fodder gets none', !start({}, { ...elite, kind: 'fodder' }).shot);
check('an elite that dies out of the picture gets none', !start({}, elite, () => false).shot);
check('with bosses only, an elite gets none and a boss does', !start({ killCam: 'boss' }).shot && !!start({ killCam: 'boss' }, { ...elite, kind: 'boss' }).shot);
check('it can be switched off', !start({ killCam: 'off' }).shot && !start({ killCam: 'off' }, { ...elite, kind: 'boss' }).shot);
{
  const cam = start(), other = { ...elite, x: 700 }, boss = { ...elite, kind: 'boss' };
  cam.watch([death(other)], seen);
  check('a second elite does not pull the camera away from the first', cam.shot.enemy === elite);
  cam.watch([death(boss)], seen);
  check('a boss does', cam.shot.enemy === boss);
}

// --- Time ---
{
  const cam = start(); let low = 1, blast = null, world = 0, over = null, length = 0;
  play(cam, 6, t => { world += DT * cam.pace; low = Math.min(low, cam.pace); if (blast === null && world >= ELITE_FALL.blast) blast = !!cam.shot; if (over === null && !cam.shot) over = world; if (cam.pace < 1) length = t; });
  check('time slows down while it falls', low === 0.25);
  check('the camera stays until it has blown up', blast === true && over > ELITE_FALL.blast);
  check('then time runs at full speed again, within five seconds', cam.pace === 1 && length < 5);
}
{
  const cam = start({ slow: 'off' }); let low = 1;
  play(cam, 1, () => { low = Math.min(low, cam.pace); });
  check('slow motion can be switched off alone', low === 1);
}
for (const slow of ['0.25', '0.5', '0.75']) for (const kind of ['elite', 'boss']) {
  const cam = start({ slow }, { ...elite, kind }); let low = 1, over = 0;
  play(cam, 8, t => { low = Math.min(low, cam.pace); if (cam.shot) over = t; });
  check(`at ${slow} time runs at that pace for the ${kind}, until it has blown up`, low === +slow && over * 1 > ELITE_FALL.blast && cam.pace === 1);
}
for (const [name, more] of [['a dash', { type: 'DASH' }], ['a hit on the mech', { type: 'MECH_HIT' }], ['the loss of the mech', { type: 'MECH_DOWN' }]]) {
  const cam = start(); play(cam, 0.4); cam.watch([more], seen); play(cam, 0.6);
  check(name + ' gives the fight back at once', !cam.shot && cam.pace === 1);
}
{
  const cam = start(); play(cam, 0.3); cam.reset();
  check('a new run starts without it', !cam.shot && cam.pace === 1);
}

// --- Before the last hit ---
const coming = (options = {}, enemy = elite, visible = seen) => { const cam = createKillCam({ ...DEFAULTS, ...options }); cam.watch([], visible, () => enemy); return cam; };
{
  const cam = coming(); let held = true; const near = cam.zoom;
  check('it starts before the last hit, as soon as that is on its way', cam.shot?.enemy === elite && cam.shot.coming);
  play(cam, 0.5, () => { cam.watch([], seen, () => elite); held = held && !!cam.shot; });
  check('time is slow when the hit lands', held && cam.pace < 0.3);
  cam.watch([death()], seen, () => null);
  check('the hit itself starts the fall, with its full length', cam.shot.enemy === elite && !cam.shot.coming && cam.shot.t === 0);
  check('the camera comes closer with the hit, and goes on closing in', cam.zoom > near && (() => { const z = cam.zoom; play(cam, 1); return cam.zoom > z; })());
}
{
  const cam = coming(); play(cam, 1, () => cam.watch([], seen, () => null));
  check('a hit that does not come lets time go on soon', !cam.shot && cam.pace === 1);
  const again = coming(); for (let i = 0; again.shot && i < 120; i++) { again.step(DT); again.watch([], seen, () => null); } again.watch([], seen, () => elite);
  check('and the next one is not tried at once', !again.shot);
  let tried = false; play(again, 3, () => { again.watch([], seen, () => elite); tried = tried || !!again.shot; });
  check('but after a while', tried);
  const late = coming(); let over = false; play(late, 5, () => { late.watch([], seen, () => elite); over = over || !late.shot; });
  check('nobody waits forever for it', over);
}
check('nothing starts early for fodder, out of the picture or when switched off', !coming({}, { ...elite, kind: 'fodder' }).shot && !coming({}, elite, () => false).shot && !coming({ killCam: 'off' }).shot && !coming({ killCam: 'boss' }).shot);
for (const type of ['DASH', 'MECH_HIT', 'MECH_DOWN']) {
  const cam = coming(); play(cam, 0.2); cam.watch([{ type }], seen, () => elite);
  check(`${type} ends it before the hit as well`, !cam.shot);
}
{
  const cam = coming(), other = { ...elite, x: 700 }; cam.watch([death(other)], seen, () => elite);
  check('a fall that is sure goes before a hit that may come', cam.shot.enemy === other && !cam.shot.coming);
}

// --- The simulation in slow motion ---
{
  const a = sandbox(), b = sandbox();
  advance(a, FIXED_DT * 2.5, 0.25);
  check('slow steps are as many as ever, but shorter', Math.abs(a.time - FIXED_DT * 0.5) < 1e-9);
  const s = [a, b].map(q => { q.time = 0; q.input.right = true; placeMech(q, 1000); return q; });
  for (let i = 0; i < 60; i++) { advance(s[1], FIXED_DT + 1e-9); for (let k = 0; k < 4; k++) advance(s[0], FIXED_DT + 1e-9, 0.25); }
  check('the mech walks the same way in slow motion', Math.abs(a.mech.x - b.mech.x) < 6 && a.mech.x > 1040);
}
{
  const s = sandbox([], 'duelist'), fx = createEffects(s, () => 'brick');
  for (let i = 0; i < 20; i++) updateEffects(fx, s, [], DT, 0.25);
  check('the effects slow down with it, in every frame', Math.abs(fx.time - 20 * DT * 0.25) < 1e-6);
}

// --- The camera ---
const calm = { x: 0, y: 0 };
function film(zoom, place, seconds = 1.5) {
  const s = sandbox(), cam = createCamera(s.mech.body);
  placeMech(s, 1000); cam.x = pxX(1000); resizeCamera(cam, 1280, 720, 2);
  for (let t = 0; t < 1; t += DT) updateCamera(cam, s, [], calm, DT);
  const before = { kx: cam.kx, ky: cam.ky };
  for (let t = 0; t < seconds; t += DT) updateCamera(cam, s, [], calm, DT, { ...place, zoom });
  return { s, cam, before };
}
{
  const place = { x: 1260, y: 560 }, { s, cam, before } = film(1.6, place), p = worldToScreen(cam, place.x, place.y);
  check('it zooms in on the one that dies', cam.zoom > 1.55 && Math.abs(p.x - 640) < 30);
  check('the street stays the lower edge of the picture', screenToWorld(cam, 0, 720).y <= screenToWorld({ ...cam, zoom: 1 }, 0, 720).y + 0.5 && p.y > 300 && p.y < 720);
  const q = worldToScreen(cam, 1100, 500), r = screenToWorld(cam, q.x, q.y);
  check('the cursor still points at what is under it', Math.abs(r.x - 1100) < 0.01 && Math.abs(r.y - 500) < 0.01);
  for (let t = 0; t < 2.5; t += DT) updateCamera(cam, s, [], calm, DT);
  check('and the camera goes back to the mech', cam.zoom < 1.002 && Math.abs(cam.kx - before.kx) <= 2 && Math.abs(cam.ky - before.ky) <= 1);
}
check('without the zoom there is no place to look at', start({ zoom: 'off' }).zoom === 0 && start({ zoom: 'close' }).zoom > start({ zoom: 'near' }).zoom);

// --- The options ---
check('every option has its default among its choices', OPTIONS.every(o => o.choices.some(([id]) => id === DEFAULTS[o.id])));
check('stored options are taken over, anything unknown is not', (() => { const o = readOptions('{"killCam":"boss","zoom":"huge","x":1}'); return o.killCam === 'boss' && o.zoom === DEFAULTS.zoom && !('x' in o); })());
check('an older choice that is gone falls back to the default', readOptions('{"slow":"on"}').slow === DEFAULTS.slow);
check('broken storage gives the defaults', JSON.stringify(readOptions('{')) === JSON.stringify(DEFAULTS) && JSON.stringify(readOptions(null)) === JSON.stringify(DEFAULTS));
