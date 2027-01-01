// tests/data-contract.test.mjs - balance lives in src/data/; sim/ modules hold logic only.
import fs from 'node:fs';
import { check } from './helpers.mjs';

const src = new URL('../src/', import.meta.url);
const read = (dir, file) => fs.readFileSync(new URL(`${dir}/${file}`, src), 'utf8');
const files = dir => fs.readdirSync(new URL(dir, src), { recursive: true }).filter(f => f.endsWith('.js'));

// Structural constants of the grid and the pools are not balance.
const STRUCTURAL = ['CELL', 'MAT_FRAME', 'MAT_EXPLOSIVE', 'CANTILEVER_LIMIT', 'MAX_ROWS', 'POOL_SIZE', 'CH', 'VEC', 'SOCKETS', 'FOLDED', 'PI', 'TAU'];
const stray = [];
for (const file of files('sim')) {
  for (const [, name] of read('sim', file).matchAll(/^(?:export )?const ([A-Z_]+) = (?:-?[\d.]+;|[[{].*\d)/gm)) {
    if (!STRUCTURAL.includes(name)) stray.push(`${file}:${name}`);
  }
}
check('sim/ holds no balance constants ' + stray.join(' '), stray.length === 0);
check('data/ imports nothing', files('data').every(f => !/^import /m.test(read('data', f))));
check('sim/ never touches the DOM or Canvas',
  files('sim').every(f => !/\b(document|window|getContext|requestAnimationFrame)\b/.test(read('sim', f).replace(/\/\/.*$/gm, ''))));
check('enemy figures read their colors from data', !/rampsOf\('#/.test(read('render', 'enemyFigures.js')) && /buildRamps\(ENEMIES/.test(read('render', 'enemyFigures.js')));
{ // There is no build step to notice it: every name a module imports is one the other module exports. The names are checked
  // for the whole game before any of it runs, so without a page the first thing to fail may only be the missing document.
  const error = await import('../src/main.js').then(() => null, e => e);
  check('all imports of the game find their exports: ' + (error && error.message), !(error instanceof SyntaxError) && error?.code !== 'ERR_MODULE_NOT_FOUND');
}
