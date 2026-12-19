# WhiskeyTunnels handoff

Read this before changing anything. It covers the design rules, how the code is laid out, the controls, and how changes ship.

## Design rules (from the designer)

- **No lore from us.** The designer writes all lore and names and makes all the art. Code only. Placeholder shapes for sprites are fine. Never invent names, factions, places, or story.
- **The designer's Google Doc "Game Notes" is the design source of truth.** Class names, items, magic systems and so on come from there.
- **UI style is rough:** no rounded corners, no gradients, no purple. Hard edges, flat colours, chunky borders.
- **This is the beta** (the designer's name for it; not "demo"). **Its content is placeholder.** Stats, kits and maps get tuned by the designer in the editor. Don't treat current numbers as final.
- **Big ideas are pitched first.** Claude may suggest them but must not build them in without the designer's OK.
- **Always polish entries that are in JSON** (designer's rule, from Node 1 of the Knight tree). Entries in `data/skills.json` and future skill/data exports are rewritten into one clean, consistent format before they reach players: attribute lines like `+5 Stamina/s`, `+25% Sword Damage`, `+5% Max Stamina`, `+5% Damage`, `+25% Attack Speed`, `+10% Max Stamina`; ability lines like `Ability [V]: Sword Flurry — ...`. Raw developer-note parentheticals such as `(add functionality ...)` are carried out and stripped from player-facing text. Node names are left as the designer wrote them (unnamed nodes stay unnamed). The game reads these polished lines for skill effects, ignoring numbers inside ability descriptions.

## Running it

It's a static site with no build step. Serve the folder and open `index.html`, for example `python3 -m http.server`. It must be served over http: the game fetches its data files, which browsers block on `file://` (the page says so if that happens).

Live builds:

- Game: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/?stage=devtest (or pick **Dev test stage** in the menu)

The URL path is case-sensitive.

## Main menu

The title is at the top, with **Play** and **Settings** stacked on the left. Play is replaced by three mode buttons: **Dungeon**, **Zombie waves** and **Dev test**. Choosing one opens the existing party-size and class setup beside the buttons, then the start button begins the selected mode. Back returns to mode selection or the home menu. The editor link is still on the left, and the detailed controls guide is now in Settings. Returning from a run opens the home menu. `?stage=devtest` still starts the dev-test stage directly. `tools/smoke.js` checks the menu navigation, mode launches and party selection.

## Files

| File                                                   | What it holds                                                                                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`                                            | Short standing rules every Claude Code session reads first; points here for details                                                                                                           |
| `index.html`                                           | Game page: menu and settings markup, then `WT_boot([...])` with the game scripts in load order                                                                                                |
| `editor.html`                                          | Editor page: Stats, Assets, Maps, Animations and Raw data tabs, and the Check button                                                                                                          |
| `data/defaults.json`                                   | Every tunable number and list (classes, items, sword, forms, spells, glyphs, enemies, floors, waves, build pieces, levels, controls). Becomes `WT_DEFAULTS`                                   |
| `data/schema.json`                                     | The shape of `defaults.json` with descriptions of what keys mean. Generated: run `npm run schema` after adding or removing a key                                                              |
| `data/maps.json`                                       | `legend` (map character -> meaning) and `maps`: the authored maps, one character per tile, including the dev-test stage                                                                       |
| `data/anims.json`                                      | `actions`: the designer's exported animations, made permanent                                                                                                                                 |
| `data/sounds.json`                                     | `mix` (bus volumes, voice limit, distances, reverb) and `sounds`: every sound with its label, category, bus, `files`, tuning and FX, and the `synth` recipe of its placeholder                |
| `sounds/`                                              | The designer's audio, written by `npm run import` from a sounds export as `<id>-<n>.wav/mp3/ogg`                                                                                              |
| `js/sound.js`                                          | Shared by game and editor: the sound manager `WT_SND` (Web Audio), the placeholder synth, the IndexedDB store of uploaded files and `WT_checkSounds`                                          |
| `js/models.js`                                         | Shared by game and editor: `WT_MODELS`, the designer's 3D weapon models (.glb) drawn into the 2D canvas (see "3D weapon models")                                                              |
| `js/vendor/three-gltf.min.js`                          | The parts of three.js the models need (MIT, licence beside it), bundled from `tools/three-entry.mjs` with `npm run vendor`. Loaded only once a weapon has a model                             |
| `models/`                                              | The designer's weapon models, written by `npm run import` from an animations export as `models/weapon.<item id>.glb`                                                                          |
| `js/boot.js`                                           | Fetches `data/*.json`, then loads the page's scripts in order. Holds the build id used for cache busting                                                                                      |
| `js/data.js`                                           | Shared by game, editor and CI: loaders that merge the editor's localStorage overrides (`wt-data-v2`, `wt-maps-v1`, `wt-anims-v1`), the built-in animation list, and the data check `WT_check` |
| `css/game.css`, `css/editor.css`                       | Page styles                                                                                                                                                                                   |
| `js/01-config.js` … `js/17-menu.js`                    | The game, split by system (below)                                                                                                                                                             |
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
16. `16-audio.js`: the game side of sound (`js/sound.js`, loaded right after `data.js`, is the manager). `sfx(id, at)` plays a sound (positional when `at` has x and y), `idleSound(e, dt)` gives enemies random idle noises, and `audioFrame(dt)` (called at the top of `update`) sets the listener, footsteps, ambience, the horde beds, the firewall loop and the UI open/close/hover/pick sounds. Its `AUD` constant holds the horde tuning.
17. `17-menu.js`: start menu, settings screen, main loop, `?stage=devtest`, and the `window.__game` test hooks (`paused` stops the real loop so a test can step frames itself).
18. `19-hair.js`: placeholder anime hairstyles (the `HAIR_STYLES` registry, hair drawing and picker helpers) and the footstep-synced walk bob (`updateWalkBob`). Loaded before `17-menu.js`, which builds the party cards.

## Sound

- **All sound goes through `WT_SND`** in `js/sound.js`. Add a sound by adding an entry to `data/sounds.json` (copy a similar one and give it a `synth` placeholder recipe), then call `sfx('id', where)` from the game code. It shows up in the editor's Sounds tab by itself.
- **Where audio comes from,** first match wins: the designer's files from the editor (this browser's IndexedDB, `wt-sounds`), then `files` in `data/sounds.json`, then the placeholder made from `synth` (3 variations; loops get crossfaded ends).
- **Crowd rules** (built for zombie waves): `mix.maxVoices` one-shots at once and each sound's own `maxVoices`. When a limit is hit, the new sound replaces the voice with the lowest score (priority x loudness at the listener) or is skipped. Same-sound `cooldown`. Random `pitchVar` and `volVar` per play. Positional sounds fade, get duller with distance and pan by screen position; past `mix.maxDistance` they are dropped before any audio work. Enemies roll idle timers (4-12 s) for groans and rattles. Two looping horde beds, `horde_near` and `horde_far`, fade with the count of zombies near and far (counted 5 times a second), and the far one pans toward the horde.
- **Incidental and environment sounds** (`16-audio.js`): footsteps for the character you control pick `step_stone` on stone, road, stairs and dungeon floors and `step_grass` elsewhere. Switching hands with 1 / 2 plays `draw_weapon` / `ready_item`. Every 5-14 s a random environment one-shot (`AUD.ambSurface`: birds, crow, owl, wolf, leaves; `AUD.ambDungeon`: drips, rumble, creak) plays 9-18 tiles away in a random direction, so it pans and is dulled by distance.
- **Per-sound FX:** `pitch`, `pitchVar`, `volVar`, `lowpass`, `highpass` and a `reverb` send to one shared reverb (`mix.reverb`, `mix.reverbSeconds`).
- **Music slots:** `music_menu`, `music_surface`, `music_dungeon`, `music_waves` and `music_wave_fight` (falls back to `music_waves` when empty) are sounds on the `music` bus with no placeholder: they stay silent until the designer adds tracks. They stream through `<audio>` elements (not decoded into memory) and `WT_SND.setMusic(id)` crossfades over `mix.musicFade` seconds. `musicSlot()` in `16-audio.js` picks the slot. Several tracks in a slot = one picked at random.
- **Buses:** `sfx`, `ui`, `ambience` and `music`, each under `master`. The player's own volume sliders are on the game's settings screen (`SET.vol`).
- Audio files start preloading and decoding in a silent `OfflineAudioContext` as the page loads; `js/sound-worker.js` synthesizes placeholder PCM off the main thread using the existing recipes. The live AudioContext still starts only on the first user gesture; audio preparation never blocks menu navigation. `WT_SND.click()` plays menu/settings clicks immediately when possible or once the UI-click buffer and live output are ready, without waiting for the rest of the library. The smoke test covers an intentionally delayed UI click file on a fresh page. `window.__game.sound` returns voice counts and how many sounds were played, skipped, replaced, held back by cooldowns or too far.

## 3D weapon models

- **Every weapon item gets an action `weapon.<item id>`** (kind `model`, category Weapons in the editor's Animations tab), made from `data/defaults.json` so new weapons appear by themselves. With no `file` the game keeps the placeholder shape.
- **Editor:** load a `.glb` (or a `.gltf` with everything embedded). `axis` is the model's length axis (`auto` = longest side of its bounding box), `flip` puts the tip at the low end of that axis, `grip` is where the hand holds it (0 butt, 1 tip), `roll` turns it about its length (degrees), `scale` is its grip-to-tip length against the weapon's reach. The preview plays the right swing in the game's view at 2x and shows the inventory picture.
- **Game:** `drawBlade` in `13-anim.js` calls `WT_MODELS.draw` with the hand's screen point and the same hand-to-tip line the placeholder uses, so rest, block, every swing pose and the motion trail all use the model. Inventory boxes (`itemBox` in `09-panels.js`) show `WT_MODELS.icon`.
- **How it draws:** one 320 px WebGL canvas with an orthographic camera that matches the game's projection exactly (from the +x +y corner, 30 degrees up, 44 px per half tile; game (x, y, up) = three (x, up, y)). Each weapon draw poses the model, renders it and stamps the canvas at the hand with `drawImage`. Lit by an ambient and one directional light; the model's own materials and textures are used. If WebGL is unavailable the game keeps the placeholders and the editor says so.
- **Cost:** one small render per held weapon per frame (plus trail ghosts during a strike). Fine for a party of 6. Don't put models on crowd enemies without batching first.
- **Integrating:** the designer exports animations; `npm run import -- whiskeytunnels-animations.json` writes each model to `models/<action id>.glb` and stores that path in `data/anims.json`. The data check fails if a listed model file is missing.
- **Updating three.js:** change the version in `package.json`, `npm i`, `npm run vendor`.

## Stamina tuning

Designer's ask (2026-12-19): stamina drains less but also comes back slower. Swing costs (`items.*.staminaCost`) iron sword 10, morning star 11, two handed axe 15, one handed axe 8, `unarmed` 6 (all about 0.7x the old values); `sword.blockCostPerDamage` 0.8 (was 1.1); `sword.staminaRegen` 5 per second (designer's number; was 30). Still placeholders for the designer to tune in the Stats tab. Sprint (hold Shift, rebindable): `sprint.speedMultiplier` 1.6, `sprint.staminaPerSecond` 14; at 0 stamina it stops with "Winded".

## Tree chopping

Per weapon in `data/defaults.json` items (and `unarmed`): `chopHits` (> 0: fells a tree in that many hits; 0: the swing's damage against `resources.treeHp`), `chopOneHitChance` (chance the first hit on an uncut tree fells it at once) and `chopRadius` (> 0: also hits every tree within that many tiles of the one struck). Defaults from the designer: morning star cuts every tree within 1.6 tiles (2 hits each), the large two handed axe fells in one hit, the one handed axe usually in one hit (75%) and otherwise two. Swords keep damage against tree HP. Code: `treeDamage` and `chopSwing` in `06-build.js`.

## The dev-test stage

A small fixed map (`devtest` in `data/maps.json`, editable in the editor's Maps tab) for trying mechanics and for the smoke test. It has one of each enemy, a chest, a crate and a barrel, trees to cut, a stone pad to build on, and three zombie spawn points. Its map entry also holds `seed` (random numbers start from it, so every run plays out the same), `intermission` (seconds before each wave) and `waves` (zombies per scripted wave; the last number repeats). It plays like zombie waves but never changes the best-wave record. When a new enemy, item or mechanic is added, add it to this stage and to `tools/smoke.js`.

## Performance notes

- **Zombies** read one shared Dijkstra flow field (`flowField` in `05-physics.js`), rebuilt about 3 times a second. Fortifications add path cost by their HP. Separation uses a spatial hash with one bucket per tile.
- **Bodies must never start inside a solid tile.** `moveBody` refuses any step that still collides, so a body overlapping a tree or the map edge (out of bounds counts as solid) freezes. Spawns go through `spawnInTile`, which keeps the whole body inside the spawn tile, and `moveBody` first calls `unstick`, which pulls an overlapping body back inside its own tile. This was the "zombies stuck at spawn" bug: edge spawn points let zombies spawn half outside the map.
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

| Key                                           | Action                                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| WASD                                          | Move (screen-relative)                                                                                                       |
| Mouse                                         | Face the cursor; mouse movement also sets the attack and guard direction                                                     |
| Alt (hold or toggle, set in settings) + wheel | Turn with the scroll wheel instead (up = clockwise, weighted)                                                                |
| Left click                                    | Click to shoot a ranged weapon. Hold and release for melee.                                                                  |
| Right click                                   | Hold to block with melee weapons. With the musket, hold to aim at half speed and narrow the spread to 10 degrees.            |
| Shift (hold)                                  | Sprint: faster (`sprint.speedMultiplier`), drains `sprint.staminaPerSecond` and pauses regen; not while blocking or swinging |
| 1 / 2                                         | Select the primary / secondary weapon outside build mode                                                                     |
| 3 / 4                                         | Ready a torch / healing. Hold 4 for the heal radial                                                                          |
| Q                                             | Magic radial (8 slots, MEMORY button for extra spells)                                                                       |
| E                                             | Hold to aim magic, release to cast. Firewall: hold E, then hold left click and drag                                          |
| R                                             | Hold for the glyph spellbook; draw with left click, release to cast. Also rotates in build mode and inventory                |
| G / C                                         | Burst glyph / clerical magic                                                                                                 |
| F                                             | Interact (containers)                                                                                                        |
| Tab                                           | Inventory                                                                                                                    |
| L                                             | Levels and skill tree                                                                                                        |
| B                                             | Build mode: 1-4 pieces, T wood or iron, X grid or free                                                                       |
| Z / V                                         | Bandage / health potion                                                                                                      |
| P                                             | Plant a seed                                                                                                                 |
| N                                             | Start the next wave                                                                                                          |
| ~                                             | Control the next party member                                                                                                |
| Esc / H                                       | Settings (keys, turning, volume, and Exit to main menu during a run) / menu                                                  |
| F3                                            | Performance overlay                                                                                                          |

Class rules:

- Each member selects a school separately from their subclass. The base class supplies the default kit and school. alternateItems supplies the alternate subclass kit. The musket reloads only while held. Selecting another item pauses the remaining reload time.
- Classes without magic can't use the magic keys.
- The skill tree holds only common stat increases until the designer adds more.

## Editor workflow and integrating the designer's files

- **Import any export with one command:** `npm run import -- path/to/file.json`. It works out the kind of file, merges it into the right `data/*.json` file and runs the data check:
  - **Stats and items** (`whiskeytunnels-data.json`) are merged into `data/defaults.json`.
  - **Maps** (`whiskeytunnels-map-*.json`) replace the map with the same id in `data/maps.json`. `?` tiles mark areas the designer wants Claude to finish. Fill only those; the check warns while any are left.
  - **Animations** (`whiskeytunnels-animations.json`) are added to `data/anims.json`. 3D weapon models in it are written to `models/<action id>.glb`.
  - **Sounds** (`whiskeytunnels-sounds.json`, from the editor's Sounds tab) are written to `sounds/<id>-<n>.<ext>` (replacing that sound's old files), and their settings and `files` lists are merged into `data/sounds.json`. The check fails if a listed file is missing.
- **Sounds tab:** Play and Play x5 (to hear the variation) for every sound. **Use my file** takes wav, mp3 or ogg (several files = random variations), and the game uses them at once. Per-sound volume, FX, voice cap, cooldown and priority, plus the mix. **Crowd test** fires 300 zombie sounds around you and reports what the rules did.
- **Check button** in the editor runs the same check over what is being edited (it also runs on Save): wrong types, unknown keys, item, enemy and form ids that don't exist, map characters missing from the legend, uneven map rows, waves maps without spawn points.
- **Undo and redo:** Ctrl+Z / Ctrl+Y work on the Maps and Animations tabs.

## Checks and tests

Run `npm ci` once, then:

- `npm run check`: Prettier formatting, ESLint, TypeScript type checking of the plain JS (game and editor), and the data check. `npm run fix` formats and fixes what it can.
- `npm run smoke`: the headless smoke test. It serves the folder, plays the dev-test stage with real keys and mouse plus the `window.__game` hooks (tree chopping per weapon, a 3D weapon model from `tools/fixtures/test-weapon.glb`, moving, swinging, blocking, panels, building, spells, a scripted wave, a same-seed replay), starts the forest, zombie waves (checking that no zombie stays stuck at the edge spawn points) and floor 1, then opens the editor and runs Check. Any page error, console error, failed request or broken expectation fails it. Screenshots go to `smoke-shots/`. It needs Playwright with Chromium (`npm i --no-save playwright`); CI installs it.
- Types: the data's shape comes straight from `data/defaults.json` (see `types/globals.d.ts`), so a misspelled data key like `SW.windupp` is a type error. Use JSDoc casts such as `/** @type {HTMLInputElement} */ (el)` for DOM elements.

## Shipping

- `.github/workflows/deploy.yml` runs the checks and the smoke test on every push and pull request. A push to `main` deploys to GitHub Pages only when they pass. If the deploy fails once with "No artifacts named github-pages", re-running it fixes it. Smoke test screenshots are kept as the run's `smoke-shots` artifact.
- **Cache busting is automatic.** Pages, scripts, styles and data carry `?v=__BUILD__`, and the deploy stamps the commit id in its place. Never bump version numbers by hand.
- **Every update also updates this file** (designer's rule); the designer also wants Claude's "Implemented in beta" tab in the Game Notes doc updated with every change: new files, controls, systems, data keys or workflow changes go in here in the same commit.
- **Every update goes on a branch, and Claude asks the designer whether to make it a pull request before shipping** (designer's rule, 2026-12-18). Nothing goes straight to `main`.
- **Test before pushing:** `npm run check && npm run smoke`.

## Skill design and Godmode

Open **Editor → Skills** and select the class. Use **Skill tree** for progression and **Skills** for individual ability designs. Click to create a dot, drag to move it, then fill in the name, unlock level, and entry. Select a source, press **Connect**, and select the destination. Repeating that connection removes it. Arrows mean the source unlocks the destination.

**Open Godmode** launches the selected class in a separate invulnerable run. XP is paused. Use the level and floor controls independently, or type a number and press Enter. Floor 0 is the surface. Changing floors rebuilds the destination. Lowering the character level clears purchased ranks and recalculates available points. Press **L** to try the current in-game skills. Collapse the panel to see more of the game.

Both pages autosave drafts in the same browser and origin, separately from game data. Use **Export all drafts** on either page and share `whiskeytunnels-skills.json` for integration. The export groups boards, links, and level and floor notes by class ID. Coordinates are percentages from the upper left. Dot IDs are local to each board. The regular game data import and export buttons handle a different file format.

## Recent updates (Editor Undo/Redo, Galvanian Knight Skill Tree, Musket Feel)

- **Universal Ctrl+Z / Ctrl+Y (and Ctrl+Shift+Z) undo/redo:** Available across every editing tab in `editor.html` (Stats, Assets, Raw data, Skills boards, Maps, Animations, and Sounds) via `js/editor/4-history.js` (plus header **Undo** / **Redo** buttons), and across Godmode level/floor notes in `js/18-godmode.js`. Focused text inputs and textareas keep native typing undo while modified; once unmodified (including after auto-focus on dot placement) or blurred, `Ctrl+Z` / `Ctrl+Y` steps the editor history.
- **`data/skills.json` & `tools/import.js`:** `js/boot.js` and `tools/load-data.js` now load `data/skills.json` (`whiskeytunnels-skill-drafts-v1`) into `WT_SKILLS_DEFAULT`. `js/skill-drafts.js` uses saved repo data as defaults while still respecting `localStorage` drafts, and `npm run import -- <file>` / `npm run data` now import and validate `whiskeytunnels-skill-drafts-v1` exports.
- **Galvanian Knight skill tree & Sword Flurry:** Pressing **L** on Galvanian Knight renders the spatial skill tree from `data/skills.json` (Node 1 **Knightly Training**: `+5 stamina/s` and `+25%` sword damage; Node 2: `+5%` max stamina; Nodes 11–13: empty placeholder nodes; Node 14 **Speed**: `+25%` attack speed, `+10%` max stamina, and active ability **Sword Flurry**). Keybind **V** (`KB.ability`) now triggers the class ability instead of health potion (health potion remains on hotbar **4** / heal radial and inventory). **Sword Flurry** chains 5 rapid sword-only thrusts at 75% damage within 1 second on a 17s cooldown, with a rough-style HUD readiness/cooldown badge.
- **Musket shot feel:** Firing a musket now spawns a brief muzzle flash and expanding flat-colored smoke puffs (`muzzle` / `smoke` FX in `js/07-combat.js`, `js/11-update.js`, `js/12-render.js`), pushes the shooter backward with collision-safe `moveBody` + recoil velocity (`kx`/`ky`), and plays the new heavy black-powder `musket_shot` sound from `data/sounds.json` (tunable in **Editor → Sounds**).

## Recent updates (Knight skill tree polish, Dual Wield, Sword Flurry 15 thrusts)

- **`data/skills.json` polished:** the designer's updated Knight export (7 nodes, `nextId` 22, link 11 → 20) is stored with polished entries. Node 1 **Knightly Training**: `+5 Stamina/s`, `+25% Sword Damage`. Node 2 (now **level 2**): `+5% Max Stamina`. Node 11: `+5% Damage` (no longer a placeholder). Nodes 12 and 13 stay empty placeholders. Node 14 **Speed** (now **level 3**): `+25% Attack Speed`, `+10% Max Stamina`, Sword Flurry. Node 20: Dual Wield.
- **Level gates:** a tree node can only be learned when the character level is at least `node.level` and every parent node is learned. The L panel shows `NEEDS LV n` on the node and `[NEEDS LEVEL n]` in the detail box.
- **Node 11:** adds `+5%` to all damage (`mul.damage`).
- **Sword Flurry (V):** now 15 sword-only thrusts at 35% damage each, all started within 1 second, 17s cooldown.
- **Dual Wield (Node 20, V):** V toggles Dual Wield ON/OFF. While on, the primary and secondary weapons are held one in each hand (the off-hand weapon is drawn with placeholder shapes or its model; the torch is stowed; a missing secondary is handled and shown as a message), swings alternate between the two hands, attacks are 35% quicker and deal 25% less damage. The Dual Wield speed bonus stacks additively with Node 14 (`1 + 0.25 + 0.35`). The rough-style HUD badge reads `[V] DUAL WIELD ON` / `OFF`.
- **Two V abilities:** the first of Sword Flurry / Dual Wield learned equips itself on V. When both are learned, clicking a learned ability node in the L panel equips it on V; the equipped node shows `[EQUIPPED]`. Switching to Sword Flurry turns Dual Wield off.

## Recent updates (Designer's musket sound, global musket muffle)

- **Designer's sounds export imported** (`npm run import -- whiskeytunnels-sounds*.json`, type `whiskeytunnels-sounds`). It added the designer's `musket_shot` audio (`sounds/musket_shot-1.mp3`, "Musket Single Shot Close 1") and changed its settings to `pitch` 0.97, `pitchVar` 0.11, `volVar` 0.04. The `tree_fall` and `ui_click` files in the export were byte-identical to the ones already in the repo. Mix levels and all other sound settings were unchanged. The export held no designer notes or instructions, and `data/skills.json` was not touched.
- **Global musket muffle:** a master `BiquadFilterNode` (`lowpass`, Q 0.7) now sits between the master gain and the output, so SFX, UI, ambience, music and reverb all pass through it. Idle it is open at 20000 Hz (transparent). When any musket fires (`startSwing` in `js/07-combat.js`, player or AI), `WT_SND.muffle()` keeps it open for 35 ms so the shot's crack punches through, drops the cutoff to 1000 Hz over 25 ms, holds 200 ms, then rises back to 20000 Hz exponentially over 0.85 s. Noticeable but not heavy. A shot during recovery cancels the scheduled automation, anchors the current cutoff, reopens quickly within the 35 ms so the new crack still punches through, and dips again, with no jumps. It does nothing without a live context or filter. Tuning is in `WT_MUFFLE` (`js/sound.js`). The smoke test checks the filter, the dip and recovery after a real musket shot, retriggering, and the imported file.

## Recent updates (Walk bobbing, placeholder anime hairstyles)

- **Walk bobbing synced to footsteps:** party members (you and AI companions) bob up and down while walking. The bob is driven by the same stride counter that plays the footstep sounds (`m.stride`, `walkSound` in `js/16-audio.js`, one step every `AUD.stepDistance` = 1.15 tiles): `bob = BOB.height * ZS * sin(pi * stride / stepDistance)`, so the body is at the bottom (0) exactly when a foot lands and highest half-way between steps. Peak is about 8 px on screen. After stopping, the bob eases back to 0 exponentially (`BOB.settle`), with no snap. `updateMember` in `js/11-update.js` records the position and stride before the move and calls `updateWalkBob` (`js/19-hair.js`) afterwards; AI companions, which make no footstep sounds, advance their own stride by the distance they walked. In `drawEnt` (`js/12-render.js`) the body, head, hair and held items are lifted by the bob, while the ground shadow, the facing arrow, the player outline and the labels' anchor stay on the floor (labels are raised with the head).
- **10 placeholder anime hairstyles** (very simple flat, hard-edged placeholders for the designer to model later): male `m_spiky` (Spiky), `m_swept` (Messy / side-swept), `m_slick` (Slicked back), `m_curtain` (Curtain bangs), `m_ponytail` (Short ponytail / wolf); female `f_twintails` (Twin-tails), `f_long` (Long straight), `f_ponytail` (High ponytail), `f_bob` (Bob + ahoge), `f_braid` (Side braid / side-tail). Each style has front, side and back shapes in `HAIR_STYLES` (`js/19-hair.js`), picked from the facing angle (`hairView`; side shapes are mirrored for facing left). Long hair, tails and braids are drawn behind the body, except when seen from behind, when they are drawn over it. Hair bobs with the body, turns white with the hit flash, and is hidden if a head slot (`eq.head`) is ever equipped (there are no helmets yet). Ten hair colours, none purple (`HAIR_COLORS`).
- **Choosing hair:** party members store `hair` and `hairColor` (`makeMember`, `js/03-party.js`). Without a choice, defaults depend on gender and party slot, so hair shows up right away. Each party card in the party setup has **Hair** and **Hair color** selects, and the portrait shows the chosen hair; Female / Male offer their own five styles, Unspecified and Nonbinary offer all ten. The Godmode panel has Hair (with − / + to step through all ten) and Hair color selects. `tools/smoke.js` checks the bob (idle 0, phase-locked to the stride, bottom at each footstep sound, smooth settle, AI cadence) and the hairstyles (registry, all views render, cycling, defaults, palette).

### AI Formations, F1 RTS Radial, Fog of War, 70 Class Weapons, 2-Tier Magic & Clerical Spells, Intercardinal Hair, and Rigid-Body 3D Weapons

- **Tile size:** 1 × 1 world unit per tile, rendered as an isometric diamond **88 px wide (`2 * HW`, `HW = 44`) × 44 px tall (`2 * HH`, `HH = 22`)** (`js/01-config.js`).
- **Lightweight class AI formations & `F1` RTS radial:** Every class has default formation rank, standoff distance, and allowed combat types in `AI_CLASS_DEFAULTS` / `AI_DIST` (`js/01-config.js`, `js/03-party.js`, `js/11-update.js`): Barbarian / frontline up front (`close`, rank 0), Cleric 2nd (`mid`, rank 1, clerical enabled), Mage / ranged in back (`far`, rank 2). Pressing `F1` opens a 2-step rough-style RTS radial (`js/09-panels.js`): Step 1 picks an AI teammate; Step 2 sets enemy distance (`CLOSE` / `MID` / `FAR`) and toggles allowed combat types (`MELEE`, `RANGED`, `CLERICAL`, `MAGIC`). AI combat strictly obeys both distance and allowed combat flags.
- **Fog of War:** 3-state tile Fog of War (unexplored shroud, explored-but-dimmed terrain with enemies hidden, currently visible around party light/vision radius) now runs across Dungeon, Zombie Waves, and Dev Test (`js/04-world.js`, `js/05-physics.js`, `js/11-update.js`, `js/12-render.js`).
- **70 class upgrade weapons in devkit:** 10 progression tiers per class (70 total) in `data/defaults.json` (Knight `iron_sword` → `knight_mythril_zweihander`, Barbarian `two_handed_axe` → `barb_mythril_greataxe`, Cleric `morning_star` → `cleric_mythril_warhammer`, Mage `tome` → `mage_mythril_codex`, Dark Priest `dp_spiked_mace` → `dp_mythril_spiked_maul`, Carpenter `one_handed_axe` → `carp_mythril_axe`, Ranger 5 bows + 5 muskets). No special FX; tagged with `weaponClass` and `tier`. Editable in `editor.html` with a class filter bar in the Stats tab (`js/editor/1-stats.js`) and selectable in Godmode (`js/18-godmode.js`).
- **2-tier modular `Q` magic radial & Clerical spells:** `Q` opens `MAGIC_CATEGORIES` (Fire, Clerical, Water, Air, Earth) first, then the selected category's spells (`js/01-config.js`, `js/08-magic.js`, `js/09-panels.js`). Unintegrated or class-restricted categories/spells stay visible and greyed out rather than disappearing. Clerical magic is unique to Clerics: **Simple Heal** (max 2 tiles, highlights hovered teammate, hold left click to heal 2 HP/s while draining 3 mana/s) and **Healing Prayer** (hold `E` for 3.5s, releasing early spills progress to 0; completing heals party within 2.5 tiles for 50 HP, 55 mana, 45s cooldown).
- **Intercardinal hair projection:** `hairView` and `drawHair` (`js/19-hair.js`) now map facing to the 4 intercardinal isometric quadrants (`se`, `sw`, `ne`, `nw`) with diagonal hairline tilt so hair aligns with the intercardinal body prism.
- **Rigid-body 3D weapon models:** `weaponRigidPose`, `drawBox3D`, and `drawTip3D` (`js/13-anim.js`) replace stretching 2D lines with constant-length rigid-body 3D weapon models (swords, axes, maces/warhammers, bows, muskets, tomes, fists) for both party members and enemies; `pose.ext` translates the grip/arm instead of elongating the blade.

## Recent beta updates (Ctrl+W guard, menu hair popout, fire spread & water, Cleric & movement overhaul)

- **Ignore `Ctrl+W` (`js/10-input.js`, `index.html`, `js/17-menu.js`)**: Active gameplay (`state === 'play'`) intercepts `Ctrl+W` in `keydown` (keeping `W` + slide active), enables a `beforeunload` tab-close guard (configurable in Settings via `#sCtrlW`), and offers a Fullscreen Keyboard Lock toggle (`#sFsLock`, locking `KeyW` via `navigator.keyboard.lock`).
- **Menu preview hair & enlarged party slot (`js/17-menu.js`, `css/game.css`)**: `drawPortrait` now renders the exact same intercardinal (`'se'`) behind/front hair layers and diagonal hairline tilt as `drawHair` in-game, on an enlarged `220×220` portrait occupying the majority of each party slot. Clicking the Hair button opens a non-blocking floating `#hairPopout` positioned outside the portrait rect; hovering previews immediately, leaving reverts, and clicking commits.
- **Spreadable forest fire & Water negation (`js/08-magic.js`, `js/12-render.js`, `data/defaults.json`)**: Fireball, Firebolt, and Firewall ignite flammable tiles (trees, grass, saplings, stumps) that spread across adjacent forest tiles and burn down into charred stumps (tile `13`) or scorched ground (tile `14`). The `Water` category is now unlocked on the `Q` radial and extinguishes burning tiles/firewalls while wetting ground tiles to resist re-ignition.
- **Cleric updates (`js/08-magic.js`, `js/10-input.js`, `js/14-hud.js`, `data/defaults.json`)**: Added **Fatigue Sapping** (`fatigue_sapping`: 5-tile range, hover ally + hold LMB for `+5 stamina/s` and `-7 mana/s`). Removed the old `C` clerical pulse ability, keybind, and HUD button completely.
- **Movement overhaul (`js/05-physics.js`, `js/11-update.js`, `js/12-render.js`, `js/14-hud.js`)**: Added horizontal momentum (`vx, vy`) and vertical jump physics (`z, vz`) with sub-stepped collision and a strict `5x` base speed velocity cap. Holding `Ctrl` grinds/slides on the floor to build momentum; `Space` jumps (~1.27 blocks high) to traverse 1-block obstacles; jumping out of a slide bhops for a chained velocity boost.

## Recent beta updates (Multi-Biome Maps, Hybrid 0.5-Step Z-Levels & Bridges, Voxel Prefabs & Editor, Firefox/Chrome Ctrl Safeties, Apex Slide)

- **Multi-biome maps (`js/01-config.js`, `js/04-world.js`, `js/08-magic.js`, `js/12-render.js`, `data/maps.json`)**: Per-tile biome grid (`biome[y][x]`: `forest`, `snow`, `desert`, `ash`) allows multiple biomes to blend on the same map with flat-color palettes and biome-specific trees/props. Gameplay tie-in: Snow slows/resists fire spread (`fireMult: 0.15`), while dry Desert burns faster (`fireMult: 1.45`). `devtest` blends Forest, Snow, and Desert regions.
- **Hybrid Z-levels & walkable-under bridges (`js/02-core.js`, `js/04-world.js`, `js/05-physics.js`, `js/11-update.js`, `js/12-render.js`)**: Per-tile `0.5`-step heightmap (`elev[y][x]`, `0.5` step = `22 px` = `1 * HH`, `1.0` = `44 px` = `Z_PX`) paired with sparse upper bridge/overpass decks (`decks`). `Δz <= 0.5` is walkable/slideable/bhoppable, `Δz <= 1.0` is traversable with `Space` jump, and `Δz >= 1.5` acts as a solid cliff wall. Characters walk both _under_ (`z < deck.z - 0.5`) and _over_ (`z >= deck.z - 0.5`) bridge decks, with ceiling clamping underneath. Upgraded mouse picking (`pickWorld`) to be height- and translucency-aware, upgraded `computeVis()`/`losZ()` for high-ground Fog of War sight radius and cliff occlusion, and updated flow-field & AI movement for `0.5` steps and `5x` bhop collision safety.
- **Voxel-prism buildings/props & unified partial translucency (`data/prefabs.json`, `js/boot.js`, `js/data.js`, `js/12-render.js`)**: Added 12 flat-shaded stacked 3D box prefabs (enterable `timber_cabin`, `stone_outpost`, `sandstone_ruin`, `watchtower`, plus `well`, `crate_stack`, `stone_pillar`, `snow_pine`, `ice_boulder`, `cactus`, `desert_arch`, `bridge_span`). Unified partial translucency fades building roofs, front-blocking walls, overhead bridges, and front-blocking cliffs whenever a party member is inside/under/behind them, OR on cursor hover strictly gated by Fog of War visibility (`vis > 0`).
- **Devkit Prefabs tab & Map layer editing (`editor.html`, `js/editor/8-prefabs.js`, `js/editor/2-maps.js`, `tools/check-data.js`, `tools/import.js`)**: Added the **Prefabs** tab with a live interactive isometric 3D preview canvas, box stacking/editing (`x, y, z, w, d, h, color, part, solid`), yaw rotation, roof-fade preview, JSON export/import, and full `Ctrl+Z`/`Ctrl+Y` undo/redo. Extended the **Maps** tab with `Tiles`, `Biome`, `Elevation (0.5)`, `Bridges`, and `Prefabs` paint layers.
- **Firefox & Chrome `Ctrl` safeties + `C` slide key (`js/10-input.js`, `js/11-update.js`, `index.html`)**: Bound `C` as a built-in alternate Slide key alongside `Ctrl` so both Firefox and Chrome slide without browser-shortcut conflicts; hardened `beforeunload`; blocked interceptable `Ctrl/Cmd` gameplay shortcuts (`S/D/F/P/A/G/R/W/U/L/K/Space`); expanded Chrome/Edge Fullscreen Keyboard Lock to `['KeyW', 'KeyR', 'KeyT', 'KeyN', 'Tab']`; and added a clear Settings note.
- **Apex-style slide momentum, jump retention & stamina costs (`js/01-config.js`, `js/05-physics.js`, `js/11-update.js`)**: Sliding costs `SLIDE_STAM_COST = 14` stamina to initiate (plus `SLIDE_STAM_PER_SEC = 4`/s while holding slide), jumping costs `JUMP_STAM_COST = 12` stamina (`BHOP_JUMP_STAM_COST = 10` on a slide-jump/bhop), both trigger a `0.55 s` stamina regen delay (`MOVE_STAM_DELAY`), respect `godmode`, and are blocked when stamina is insufficient. Slides grant a `0.25 s` peak-momentum window (`MOVE.slidePeakWindow`, extended on downhill `0.5`-step slopes) before decaying toward crouch speed (`MOVE.slideDecayFriction`); jumping during the peak window boosts into a bhop, and jumping after decay starts retains/recovers the pre-decay peak slide speed (capped at `5x` base speed).

## Zombie World, Weather & Day/Night, FX, Glyph Cursor & Building Overhaul

- **4× Procedural Zombie Map (`js/04-world.js`, `js/12-render.js`)**: Zombie waves mode (`mode === 'waves'`) now procedurally generates a `144×144` map (4× the area of the `72×72` map) using seeded 2D value noise / fBm (`buildWaves(customSeed)`) with hills (`0.5`–`1.5` terraced steps), a winding river (`tile 11`) with wooden bridge crossings and animated waterfalls (`waterfalls`), a coherent `snow` biome, steep `>= 1.5` cliffs, 1–2 tall mountains (`z >= 2.5–3.5`), safe spawn clearing & verified `zSpawns`, and deterministic per-tile tree variations (small/medium/tall heights + 4 flat-shaded color palettes per biome).
- **Random Weather & 5m Day/Night Cycle (`js/01-config.js`, `js/02-core.js`, `js/05-physics.js`, `js/11-update.js`, `js/12-render.js`, `js/14-hud.js`, `js/16-audio.js`)**: Weather randomly cycles through `sunny`, `rainy`, `thunder`, and `windy`. Zombie waves mode runs a 5-minute day / 5-minute night cycle (`DAY_SECONDS = 300`, `NIGHT_SECONDS = 300`) with harsh night darkness and reduced Fog of War radius without a lit torch (torches and fires restore night vision). Dungeons have no day/night cycle, while weather still applies with muffled lowpass-filtered (`360 Hz`) rain/thunder audio underground.
- **Magic FX, Weapon FX & Caster Secondary Dagger (`data/defaults.json`, `js/03-party.js`, `js/07-combat.js`, `js/08-magic.js`, `js/12-render.js`, `js/13-anim.js`)**: Fire spells emit billowing dark smoke clouds (`dark_smoke`) and bright flames (`blaze`); Water splashes (`splash`) and leaves persistent ground puddles (`puddles`); Air is now integrated and unleashes sweeping wind gusts (`gust`). Melee swings emit crisp flat-color slash arcs (`slash`), and bows/muskets emit tracer streaks (`tracer`). Spellbook/tome classes (Mage) equip a secondary `dagger` (14 damage, 4 stamina cost, rigid 3D dagger render).
- **Bottom-Right `G` Spellbook, 2nd World Cursor & AoE Fatigue Sapping (`js/01-config.js`, `js/08-magic.js`, `js/10-input.js`, `js/12-render.js`)**: `G` toggles the bottom-right spellbook (`Y` is Burst glyph). Opening the spellbook or selecting Cleric's Fatigue Sapping activates a secondary world cursor (`auxCursor`) that you place and drag with left-click on the map. Drawing a glyph in the spellbook casts at `auxCursor`; Fatigue Sapping channels an AoE zone (`radius: 2.8`) around `auxCursor` restoring stamina to all teammates inside.
- **Building System Overhaul (`data/defaults.json`, `js/06-build.js`, `js/10-input.js`, `js/12-render.js`, `js/14-hud.js`)**: Seven pieces (`1 Plank`, `2 Palisade`, `3 Gate`, `4 Door`, `5 Wall`, `6 Barricade`, `7 Ballista`) with `wood` and `iron` variants (`T`). `1×1` wooden planks cost `1 wood`. Placing any piece drops an unbuilt blueprint requiring `5.0s` of build effort (hold Interact `F` or left-click near the blueprint; accumulated effort is retained if interrupted). `1×2` tall thin palisades, `1×2` gates (connect to palisades), and `1×2` doors (connect to walls) snap to the grid by default with a free-place toggle (`X` or hold `Alt`) and auto-connect within `1.1` tiles.
