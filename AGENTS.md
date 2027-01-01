# Agent instructions - mechtdjamproject

## Language
- ALL documentation, README files, code comments, commit messages and in-game text MUST be in English. No exceptions: the game is submitted to an English-speaking jam.

## Standalone project
- Clean code only: no references to other projects, repositories, prototypes or external benchmarks in code, comments, documentation or commit messages. Tuned values are this game's own design constants - present them as such, without citing where they were measured.

## Architecture contract (accepted Gemini design contract, 2026-12-31)
- Native ES Modules, no build step. `index.html` loads `src/main.js` as `type="module"`. Keep files small (soft limit ~250-350 lines).
- Hard split: nothing in `src/sim/` may touch Canvas, `document` or `window`. The simulation runs on a plain `state` object at FIXED_DT = 1/60 (max dt 0.05).
- Dependency direction: `data/*` imports nothing. `sim/*` imports only `data/*` and other `sim/*`. `render/*` and `ui/*` only read `state` and drain `state.events` (Garage clicks may call specific functions from `sim/economy.js`).
- Audio/VFX are triggered through `state.events` (e.g. `{ type: "CLASH", x, y }`), never called directly from `sim/`.
- The world is drawn on Canvas; menus (Garage, wave Intel, base upgrades, end screen) are HTML/CSS overlays in `src/ui/`.
- All balance data (parts, enemies, waves, base slots) lives in `src/data/*.js` as plain exported objects. Balance changes never touch logic.
- Buildings: one shared 2D cell grid (CELL = 28 px); support is recomputed with BFS + cantilever cost only when a cell hits 0 HP. Falling debris damages enemies; settled debris is visual only.
- After touching `sim/`, run the smoke test: `node tests/sim-smoke.mjs`.
