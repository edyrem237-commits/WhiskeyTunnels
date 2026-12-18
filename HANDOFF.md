# WhiskeyTunnels handoff

Read this before changing anything. It covers the design rules, how the code is laid out, the controls, and how changes ship.

## Design rules (from the designer)

- **No lore from us.** The designer writes all lore and names and makes all the art. Code only. Placeholder shapes for sprites are fine. Never invent names, factions, places, or story.
- **The designer's Google Doc "Game Notes" is the design source of truth.** Class names, items, magic systems and so on come from there.
- **UI style is rough:** no rounded corners, no gradients, no purple. Hard edges, flat colours, chunky borders.
- **This is the beta** (the designer's name for it; not "demo"). **Its content is placeholder.** Stats, kits and maps get tuned by the designer in the editor. Don't treat current numbers as final.
- **Big ideas are pitched first.** Claude may suggest them but must not build them in without the designer's OK.

## Running it

It's a static site with no build step. Serve the folder and open `index.html`, for example `python3 -m http.server`. Opening it with `file://` mostly works too, but localStorage and sprite sheets behave better over http.

Live builds:

- Game: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/editor.html

The URL path is case-sensitive.

## Files

| File                                | What it holds                                                                                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                        | Game page: menu and settings markup, then the script tags in load order                                                                                                                                                      |
| `editor.html`                       | Editor page: Stats, Assets, Maps, Animations and Raw data tabs                                                                                                                                                               |
| `data.js`                           | `WT_DEFAULTS`: every tunable number and list (classes, items, sword, forms, spells, glyphs, enemies, floors, waves, build pieces, levels, controls). `WT_load()` merges the editor's localStorage overrides (`wt-data-v2`)   |
| `maps.js`                           | `WT_MAPS_DEFAULT`: authored maps, one character per tile, legend in `WT_LEGEND`. Overrides live in localStorage `wt-maps-v1`                                                                                                 |
| `anims.js`                          | `WT_animDefaults()`: every animation action (pose keyframes and sprite sheets). `WT_ANIMS_SAVED` is where the designer's exported animations are pasted to make them permanent. Overrides live in localStorage `wt-anims-v1` |
| `css/game.css`, `css/editor.css`    | Page styles                                                                                                                                                                                                                  |
| `js/01-config.js` … `js/15-menu.js` | The game, split by system (below)                                                                                                                                                                                            |
| `js/editor/*.js`                    | The editor, split by tab                                                                                                                                                                                                     |

### Game scripts (load in this order)

These are plain scripts that share one global scope, not modules. A file may use anything from any file inside functions. At load time, top-level code may only use what earlier files define.

1. `01-config.js`: unpacks `data.js` into short names (`CL` classes, `SP` spells, `EN` enemies…), keybinds and settings (`KB`, `SET`), canvas and `ctx`.
2. `02-core.js`: helpers (`rnd`, `clamp`, `dist`), shared game state variables, iso projection (`toScreen`, `screenToWorld`).
3. `03-party.js`: making party members and enemies, the grid inventory.
4. `04-world.js`: building floors and the waves field from `maps.js`.
5. `05-physics.js`: movement and collision (tiles and fortifications), line of sight and fog, flow-field pathing.
6. `06-build.js`: fortifications (barricade, door, wall, ballista), trees, seeds and saplings.
7. `07-combat.js`: swings (hold to wind up, release to strike), block and parry, damage, levels and the skill tree.
8. `08-magic.js`: spells, firewall zones, glyph spellbook, burst glyph.
9. `09-panels.js`: inventory screen, magic radial (Q), spell memory, heal radial.
10. `10-input.js`: keyboard, mouse and wheel.
11. `11-update.js`: the per-frame simulation (party AI, enemies, zombie flow field, waves, ballistas, crowd separation, projectiles).
12. `12-render.js`: world drawing. Contains the draw list, culling, batched floors and baked sprites.
13. `13-anim.js`: weapon poses and sprite sheets from `anims.js`, projectiles.
14. `14-hud.js`: bars, hotbar, prompts.
15. `15-menu.js`: start menu, settings screen, main loop, and the `window.__game` test hooks.

## Performance notes

- **Zombies** read one shared Dijkstra flow field (`flowField` in `05-physics.js`), rebuilt about 3 times a second. Fortifications add path cost by their HP. Separation uses a spatial hash with one bucket per tile.
- **Rendering:**
  - Only on-screen tiles are drawn.
  - Floor tiles are grouped by colour into a few `fill()` calls.
  - Zombies, trees and wall tiles are drawn once into small canvases (`bake`) and stamped with `drawImage` (`stamp`). This works because the iso projection is the same everywhere on screen. If you change how one of those looks, change it inside its `bake(...)` call, and give the key a new name when the look depends on new inputs.
  - The draw list reuses its records (`dpush`).
  - `prismAt` works on plain numbers so no temporary objects are made.
- **Per frame, avoid making new arrays or objects in hot loops.** Use `keepIf(arr, ok)` to filter in place.
- Headless measurements (1600x900, about 1,450 zombies): update about 1.3 ms, render about 1.2 ms. Earlier, 2,640 zombies ran at 60 fps.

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

Class rules:

- Each class keeps one sword form.
- Classes without magic can't use the magic keys.
- The skill tree holds only common stat increases until the designer adds more.

## Editor workflow and integrating the designer's files

- **Stats and items:** the designer edits them and exports JSON. Merge the values into `data.js`, then bump `data.js?v=N` in both HTML files.
- **Maps:** the designer paints a map and exports it. `?` tiles mark areas the designer wants Claude to finish. Fill only those, put the map into `maps.js`, then bump `maps.js?v=N`.
- **Animations:** the designer exports `whiskeytunnels-animations.json`. Paste its `actions` into `WT_ANIMS_SAVED` in `anims.js`, then bump `anims.js?v=N`.
- **Undo and redo:** Ctrl+Z / Ctrl+Y work on the Maps and Animations tabs.

## Shipping

- A push to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`. If the deploy fails once with "No artifacts named github-pages", re-running it fixes it.
- **Cache busting:** every script and style tag has `?v=N`. Bump N whenever that file changes, or players keep the old copy.
- **Every update also updates this file** (designer's rule): new files, controls, systems, data keys or workflow changes go in here in the same commit.
- **Code structure or performance changes go through a pull request.** Gameplay and editor updates go straight to `main`.
- **Test before pushing.** Load the page headless (Playwright), start a run, play a few seconds, and check for page errors. `window.__game` exposes the state and helpers that tests need.
