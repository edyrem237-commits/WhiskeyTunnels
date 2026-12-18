# WhiskeyTunnels handoff

Read this before changing anything. It covers the design rules, how the code is laid out, the controls, and how changes ship.

## Design rules (from the designer)

- **No lore from us.** The designer writes all lore and names and makes all the art. Code only. Placeholder shapes for sprites are fine. Never invent names, factions, places, or story.
- **The designer's Google Doc "Game Notes" is the design source of truth.** Class names, items, magic systems and so on come from there.
- **UI style is rough:** no rounded corners, no gradients, no purple. Hard edges, flat colours, chunky borders.
- **This is the beta** (the designer's name for it; not "demo"). **Its content is placeholder.** Stats, kits and maps get tuned by the designer in the editor. Don't treat current numbers as final.
- **Big ideas are pitched first.** Claude may suggest them but must not build them in without the designer's OK.

## Running it

It's a static site with no build step. Serve the folder and open `index.html`, for example `python3 -m http.server`. It must be served over http: the game fetches its data files, which browsers block on `file://` (the page says so if that happens).

Live builds:

- Game: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/?stage=devtest (or pick **Dev test stage** in the menu)

The URL path is case-sensitive.

## Files

| File                                                   | What it holds                                                                                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                                           | Game page: menu and settings markup, then `WT_boot([...])` with the game scripts in load order                                                                                                |
| `editor.html`                                          | Editor page: Stats, Assets, Maps, Animations and Raw data tabs, and the Check button                                                                                                          |
| `data/defaults.json`                                   | Every tunable number and list (classes, items, sword, forms, spells, glyphs, enemies, floors, waves, build pieces, levels, controls). Becomes `WT_DEFAULTS`                                   |
| `data/schema.json`                                     | The shape of `defaults.json` with descriptions of what keys mean. Generated: run `npm run schema` after adding or removing a key                                                              |
| `data/maps.json`                                       | `legend` (map character -> meaning) and `maps`: the authored maps, one character per tile, including the dev-test stage                                                                       |
| `data/anims.json`                                      | `actions`: the designer's exported animations, made permanent                                                                                                                                 |
| `js/boot.js`                                           | Fetches `data/*.json`, then loads the page's scripts in order. Holds the build id used for cache busting                                                                                      |
| `js/data.js`                                           | Shared by game, editor and CI: loaders that merge the editor's localStorage overrides (`wt-data-v2`, `wt-maps-v1`, `wt-anims-v1`), the built-in animation list, and the data check `WT_check` |
| `css/game.css`, `css/editor.css`                       | Page styles                                                                                                                                                                                   |
| `js/01-config.js` … `js/16-menu.js`                    | The game, split by system (below)                                                                                                                                                             |
| `js/editor/*.js`                                       | The editor, split by tab. `5-check.js` is the Check button                                                                                                                                    |
| `types/globals.d.ts`, `tsconfig*.json`                 | Type checking of the plain JS (no build)                                                                                                                                                      |
| `tools/`                                               | Node scripts: `check-data.js`, `import.js`, `make-schema.js`, `smoke.js`                                                                                                                      |
| `package.json`, `eslint.config.js`, `.prettierrc.json` | Dev tools only. The site itself needs none of them                                                                                                                                            |

### Game scripts (load in this order)

These are plain scripts that share one global scope, not modules. A file may use anything from any file inside functions. At load time, top-level code may only use what earlier files define. `boot.js` injects them in the order listed in `index.html`; add a new file there.

1. `01-config.js`: unpacks the data into short names (`CL` classes, `SP` spells, `EN` enemies…), keybinds and settings (`KB`, `SET`), canvas and `ctx`.
2. `02-core.js`: helpers (`rnd`, `clamp`, `dist`), shared game state variables, `mode` and `wavesMode()`, iso projection (`toScreen`, `screenToWorld`).
3. `03-party.js`: making party members and enemies, the grid inventory.
4. `04-world.js`: building floors, the waves field and the dev-test stage from `data/maps.json`.
5. `05-physics.js`: movement and collision (tiles and fortifications), line of sight and fog, flow-field pathing.
6. `06-build.js`: fortifications (barricade, door, wall, ballista), trees, seeds and saplings.
7. `07-combat.js`: swings (hold to wind up, release to strike), block and parry, damage, levels and the skill tree.
8. `08-magic.js`: spells, firewall zones, glyph spellbook, burst glyph.
9. `09-panels.js`: inventory screen, magic radial (Q), spell memory, heal radial.
10. `10-input.js`: keyboard, mouse and wheel.
11. `11-update.js`: the per-frame simulation (party AI, enemies, zombie flow field, waves, ballistas, crowd separation, projectiles).
12. `12-render.js`: world drawing. Contains the draw list, culling, batched floors and baked sprites.
13. `13-anim.js`: weapon poses and sprite sheets, projectiles.
14. `14-hud.js`: bars, hotbar, prompts.
15. `15-perf.js`: the performance overlay (F3) and the data check at load (problems go to the console and the overlay).
16. `16-menu.js`: start menu, settings screen, main loop, `?stage=devtest`, and the `window.__game` test hooks (`paused` stops the real loop so a test can step frames itself).

## The dev-test stage

A small fixed map (`devtest` in `data/maps.json`, editable in the editor's Maps tab) for trying mechanics and for the smoke test. It has one of each enemy, a chest, a crate and a barrel, trees to cut, a stone pad to build on, and three zombie spawn points. Its map entry also holds `seed` (random numbers start from it, so every run plays out the same), `intermission` (seconds before each wave) and `waves` (zombies per scripted wave; the last number repeats). It plays like zombie waves but never changes the best-wave record. When a new enemy, item or mechanic is added, add it to this stage and to `tools/smoke.js`.

## Performance notes

- **Zombies** read one shared Dijkstra flow field (`flowField` in `05-physics.js`), rebuilt about 3 times a second. Fortifications add path cost by their HP. Separation uses a spatial hash with one bucket per tile.
- **Rendering:**
  - Only on-screen tiles are drawn.
  - Floor tiles are grouped by colour into a few `fill()` calls.
  - Zombies, trees and wall tiles are drawn once into small canvases (`bake`) and stamped with `drawImage` (`stamp`). This works because the iso projection is the same everywhere on screen. If you change how one of those looks, change it inside its `bake(...)` call, and give the key a new name when the look depends on new inputs.
  - The draw list reuses its records (`dpush`).
  - `prismAt` works on plain numbers so no temporary objects are made.
- **Per frame, avoid making new arrays or objects in hot loops.** Use `keepIf(arr, ok)` to filter in place.
- Headless measurements (1600x900, 3,000 zombies, no GPU): update about 2.4 ms and render about 1.7 ms median, but about every 10th frame draws in about 55 ms, almost all of it in `drawImage`. That may be the software renderer of a GPU-less machine; check with the F3 overlay on real hardware before optimising.
- **F3** shows frame, update and render times (average and worst over the last second), a frame-time graph, counts of what is alive, and data problems. `window.__game.perf` returns the same numbers.

## Controls (defaults; rebindable in game with Esc)

| Key                                           | Action                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| WASD                                          | Move (screen-relative)                                                                                        |
| Mouse                                         | Face the cursor; mouse movement also sets the attack and guard direction                                      |
| Alt (hold or toggle, set in settings) + wheel | Turn with the scroll wheel instead (up = clockwise, weighted)                                                 |
| Left click                                    | Hold to wind up and keep it wound, release to strike (holding costs no extra stamina)                         |
| Space                                         | Block; a well-timed block parries                                                                             |
| 1 / 2                                         | Hotbar: main weapon / healing. Hold 2 for the heal radial                                                     |
| Q                                             | Magic radial (8 slots, MEMORY button for extra spells)                                                        |
| E                                             | Hold to aim magic, release to cast. Firewall: hold E, then hold left click and drag                           |
| R                                             | Hold for the glyph spellbook; draw with left click, release to cast. Also rotates in build mode and inventory |
| G / C                                         | Burst glyph / clerical magic                                                                                  |
| F                                             | Interact (containers)                                                                                         |
| Tab                                           | Inventory                                                                                                     |
| K                                             | Levels and skill tree                                                                                         |
| B                                             | Build mode: 1-4 pieces, T wood or iron, X grid or free                                                        |
| Z / V                                         | Bandage / health potion                                                                                       |
| P                                             | Plant a seed                                                                                                  |
| N                                             | Start the next wave                                                                                           |
| ~                                             | Control the next party member                                                                                 |
| Esc / H                                       | Settings / menu                                                                                               |
| F3                                            | Performance overlay                                                                                           |

Class rules:

- Each class keeps one sword form.
- Classes without magic can't use the magic keys.
- The skill tree holds only common stat increases until the designer adds more.

## Editor workflow and integrating the designer's files

- **Import any export with one command:** `npm run import -- path/to/file.json`. It works out the kind of file, merges it into the right `data/*.json` file and runs the data check:
  - **Stats and items** (`whiskeytunnels-data.json`) are merged into `data/defaults.json`.
  - **Maps** (`whiskeytunnels-map-*.json`) replace the map with the same id in `data/maps.json`. `?` tiles mark areas the designer wants Claude to finish. Fill only those; the check warns while any are left.
  - **Animations** (`whiskeytunnels-animations.json`) are added to `data/anims.json`.
- **Check button** in the editor runs the same check over what is being edited (it also runs on Save): wrong types, unknown keys, item, enemy and form ids that don't exist, map characters missing from the legend, uneven map rows, waves maps without spawn points.
- **Undo and redo:** Ctrl+Z / Ctrl+Y work on the Maps and Animations tabs.

## Checks and tests

Run `npm ci` once, then:

- `npm run check`: Prettier formatting, ESLint, TypeScript type checking of the plain JS (game and editor), and the data check. `npm run fix` formats and fixes what it can.
- `npm run smoke`: the headless smoke test. It serves the folder, plays the dev-test stage with real keys and mouse plus the `window.__game` hooks (moving, swinging, blocking, panels, building, spells, a scripted wave, a same-seed replay), starts the forest, zombie waves and floor 1, then opens the editor and runs Check. Any page error, console error, failed request or broken expectation fails it. Screenshots go to `smoke-shots/`. It needs Playwright with Chromium (`npm i --no-save playwright`); CI installs it.
- Types: the data's shape comes straight from `data/defaults.json` (see `types/globals.d.ts`), so a misspelled data key like `SW.windupp` is a type error. Use JSDoc casts such as `/** @type {HTMLInputElement} */ (el)` for DOM elements.

## Shipping

- `.github/workflows/deploy.yml` runs the checks and the smoke test on every push and pull request. A push to `main` deploys to GitHub Pages only when they pass. If the deploy fails once with "No artifacts named github-pages", re-running it fixes it. Smoke test screenshots are kept as the run's `smoke-shots` artifact.
- **Cache busting is automatic.** Pages, scripts, styles and data carry `?v=__BUILD__`, and the deploy stamps the commit id in its place. Never bump version numbers by hand.
- **Every update also updates this file** (designer's rule): new files, controls, systems, data keys or workflow changes go in here in the same commit.
- **Code structure or performance changes go through a pull request.** Gameplay and editor updates go straight to `main`.
- **Test before pushing:** `npm run check && npm run smoke`.
