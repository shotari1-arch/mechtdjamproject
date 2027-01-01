// ui/workshop.js - controls of the parts workshop: pick legs, torso, arms, thrusters and paint.
import { ARMS, CANNON, LAUNCHER, FRAMES, LEGS, THRUSTERS, TORSOS } from '../data/kits.js';
import { CORES } from '../data/cores.js';
import { partById } from '../data/parts.js';
import { DAMAGE } from '../data/damage.js';
import { PAINTED, PAINTS } from '../data/paints.js';

const GROUPS = [['legs', 'Legs', LEGS], ['torso', 'Torso', TORSOS], ['arms', 'Arms', ARMS], ['thrusters', 'Thrusters', THRUSTERS]];
const MODES = ['picture', 'normals', 'materials'], WEAR = [0, 0.45, 0.9];

// Returns { toggle, setFrame, refresh }. Opening the workshop pauses the game.
// run: { changeCore(), mount(weapon id) } - what reaches beyond the look and the frame.
export function createWorkshopUi(renderer, getState, run) {
  const view = renderer.workshop, look = renderer.look, root = document.getElementById('bench'), buttons = [];
  const button = (parent, label, onClick) => {
    const b = document.createElement('button');
    b.textContent = label; b.addEventListener('click', () => { onClick(); refresh(); b.blur(); }); parent.append(b);
    return b;
  };
  const frame = () => getState().input.frame || getState().mech.frame;
  const setFrame = next => { getState().input.frame = next; refresh(); };
  const row = name => { const box = document.createElement('div'); box.className = name; root.append(box); return box; };
  const machines = row('actions'), sets = row('actions'), labels = [], KEYS = GROUPS.map(g => g[0]);
  for (const id in FRAMES) buttons.push([button(machines, FRAMES[id].name, () => setFrame(FRAMES[id])), () => KEYS.every(k => frame()[k] === FRAMES[id][k])]);
  for (const [key, title, options] of GROUPS) { // a click takes the next set
    const all = Object.keys(options), next = () => all[(all.indexOf(frame()[key]) + 1) % all.length];
    labels.push([button(sets, '', () => setFrame({ ...frame(), [key]: next(), name: 'Custom' })), () => `${title}: ${options[frame()[key]].name}`]);
  }
  const mech = () => getState().mech, own = () => CORES[mech().gear.core].weapon;
  labels.push([button(sets, '', () => run.mount(mech().leftArm === 'arm-cannon' ? own() : 'arm-cannon')), () => `Left arm: ${partById(mech().leftArm).name}`]);
  const paints = document.createElement('div');
  paints.className = 'paints'; root.append(paints);
  for (const part in PAINTED) {
    const box = document.createElement('div'), head = document.createElement('span');
    head.textContent = PAINTED[part].name; box.append(head); paints.append(box);
    for (const id in PAINTS) {
      const { name, colors } = PAINTS[id], b = button(box, '', () => { look.paints = { ...look.paints, [part]: id }; });
      b.className = 'swatch'; b.title = name; b.setAttribute('aria-label', `${PAINTED[part].name}: ${name}`);
      b.style.background = `linear-gradient(90deg, ${colors[0]} 45%, ${colors[9]} 45% 75%, ${colors[1]} 75%)`;
      buttons.push([b, () => look.paints[part] === id]);
    }
  }
  const actions = document.createElement('div');
  actions.className = 'actions'; root.append(actions);
  const build = button(actions, '', () => { view.assembled = !view.assembled; });
  const walk = button(actions, '', () => { view.walking = !view.walking; if (view.walking) view.assembled = true; });
  const wear = button(actions, '', () => { view.wear = WEAR[(WEAR.indexOf(view.wear) + 1) % WEAR.length]; });
  const mode = button(actions, '', () => { view.mode = (view.mode + 1) % MODES.length; });
  const test = button(actions, '', () => { view.testing = !view.testing; });
  const core = button(actions, '', () => { toggle(); run.changeCore(); });
  button(actions, 'Back to the street', toggle);
  const weapons = document.createElement('div');
  weapons.className = 'actions'; weapons.hidden = true; root.append(weapons);
  for (const id in DAMAGE) buttons.push([button(weapons, DAMAGE[id].name, () => { view.range.weapon = id; }), () => view.range.weapon === id]);
  const shield = button(weapons, '', view.range.toggleShield);
  button(weapons, 'Repair', view.range.reset);

  function refresh() {
    for (const [b, text] of labels) b.textContent = text();
    core.textContent = `Core: ${CORES[mech().gear.core].name} (new run)`;
    for (const [b, on] of buttons) b.setAttribute('aria-pressed', on());
    build.textContent = view.assembled ? 'Take apart' : 'Assemble'; walk.textContent = view.walking ? 'Stop' : 'Walk';
    wear.textContent = `Wear ${Math.round(view.wear * 100)}%`; mode.textContent = `View: ${MODES[view.mode]}`;
    test.textContent = view.testing ? 'Leave the range' : 'Damage range'; weapons.hidden = !view.testing;
    shield.textContent = `Shield: ${view.range.shielded ? 'on' : 'off'}`;
    for (const b of [build, walk, wear, mode]) b.hidden = view.testing;
    const f = frame(), parts = [['legs', LEGS], ['torso', TORSOS], ['arms', ARMS], ['thrusters', THRUSTERS]], guns = CANNON.mass + LAUNCHER.mass;
    document.getElementById('build').textContent = `${parts.reduce((sum, [k, set]) => sum + set[f[k]].mass, guns)} t: ` +
      parts.map(([k, set]) => `${k} ${set[f[k]].name} ${set[f[k]].mass}`).join(', ') + `, weapons ${guns}`;
  }
  function toggle() { view.show(!view.open); document.body.classList.toggle('workshop', view.open); renderer.resize(); refresh(); }
  refresh();
  return { toggle, setFrame, refresh };
}
