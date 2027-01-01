# mechtdjamproject

A game built for Asmongold's AI Game Jam: a mech survivor combined with real-time hangar defense. A mech built from swappable parts fights waves of cyber-plague corrupted, and a single scrap currency pays for both mech parts and base defense.

- Work started: **2027-01-01** (repository created on the first day of the jam window; the commit history documents the progress)
- Stack: native ES Modules with no build step, Canvas + HTML overlays, fixed-step simulation at 1/60
- Architecture: hard split between `src/sim/` (pure logic, no DOM/Canvas) and `src/render/` + `src/ui/`; all game data lives in `src/data/`

## Run

The game needs a web server because it loads native modules:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. The controls are listed in section 4 of `docs/DESIGN.md`.

Tests (Node, no dependencies):

```bash
node tests/sim-smoke.mjs
```

The font is Jersey 10 (SIL Open Font License, see `assets/fonts/LICENSE.txt`).

See the file headers in `src/` for the module contracts. All documentation in this repository is written in English (see `AGENTS.md`).
