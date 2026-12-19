# WhiskeyTunnels handoff

This file is the single summary and rulebook for WhiskeyTunnels. Read it before changing anything. It covers the agent rules, how to run the game, the file layout, the controls, the current gameplay systems, and how to edit, test and ship.

## Agent rules

- **Code only, zero invented lore.** Never invent names, lore, factions, places, or art; use placeholder shapes.
- **Placeholder numbers.** All stats, kits, and maps are tunable by the designer in \`editor.html\`. Don't treat current numbers as final.
- **Rough UI style.** Hard edges, flat colors, chunky borders: no rounded corners, no gradients, no purple.
- **Always polish JSON entries.** Rewrite \`data/skills.json\` and future JSON exports into one clean, consistent attribute/ability format (for example \`+5 Stamina/s\`, \`+25% Sword Damage\`, \`Ability [V]: Sword Flurry — ...\`). Carry out and strip raw developer-note parentheticals such as \`(add functionality ...)\` from player-facing text. Leave designer node names as written (unnamed nodes stay unnamed).
- **Constructive critique.** Proactively suggest real, high-value improvements to incoming feature specs and existing game systems. Be honest, not harsh, and skip nitpicks.
- **Pitch big ideas first.** Suggest big design changes before building them in, and wait for the designer's OK.
- **No code walkthroughs.** Keep change summaries concise and outcome-focused; do not walk through code line by line.
- **Visual proof.** Attach screenshots (or a short GIF for motion) for visible changes; skip for tooling/data-only changes.
- **Branch & approval gate.** Always work on a branch off \`main\`, never push straight to \`main\`, and ask before opening a PR or merging live. A push to \`main\` deploys to GitHub Pages.
- **Verify before pushing.** Run \`npm run check && npm run smoke\` (smoke also runs \`npm run test:matrix\`). Add new mechanics to the \`?stage=devtest\` bays and to \`tools/smoke.js\` or \`tools/test-matrix.js\`. Never hardcode machine-specific paths like \`/workspace/...\` in repo scripts (use \`os.tmpdir()\` with an env override). Wait for green GitHub Actions CI before merging.
- **Editor exports.** Import via \`npm run import -- path/to/export.json\`; don't hand-edit what an export covers.
- **Keep \`HANDOFF.md\` canonical.** Update the existing sections in place when features change; never append stacked "Recent updates" changelog blocks.

## Running and live URLs

WhiskeyTunnels is a static site with no build step. Serve the folder over HTTP and open \`index.html\`, for example \`python3 -m http.server\`. It must be served over HTTP because the game fetches its data files, which browsers block on \`file://\`.

- Game: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/?stage=devtest (or pick **Dev test** in the menu)

The URL path is case-sensitive.

**Main menu.** The title sits at the top with **Play** and **Settings** on the left. **Play** shows three modes: **Dungeon**, **Zombie waves** and **Dev test**. Choosing one opens the party-size and class setup beside the buttons; the start button begins the mode, and Back returns to mode selection or the home menu. The setup lays party cards out in two columns (one column at 980 px wide or less). Each card has an enlarged portrait with hair, and the Hair button opens a floating popout outside the portrait. The editor link is on the left, and the detailed controls guide is in Settings. Returning from a run opens the home menu.

## Architecture and file layout

The game is plain JavaScript scripts sharing one global scope (not modules), loaded in order by \`js/boot.js\` from the list in \`index.html\`. A file may use anything from any file inside functions; at load time, top-level code may only use what earlier files define.

| File                                                              | What it holds                                                                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| \`HANDOFF.md\`                                                    | This file: the canonical summary and rulebook                                                                                                        |
| \`CLAUDE.md\`                                                     | Short pointer to this file                                                                                                                           |
| \`README.md\`                                                     | Short public overview                                                                                                                                |
| \`index.html\`                                                    | Game page: menu and settings markup, then \`WT_boot([...])\` with the scripts in load order                                                          |
| \`editor.html\`                                                   | Editor page                                                                                                                                          |
| \`css/game.css\`, \`css/editor.css\`                              | Page styles                                                                                                                                          |
| \`data/defaults.json\`                                            | Every tunable number and list (classes, items, sword, forms, spells, glyphs, enemies, floors, waves, build pieces, levels, controls)                 |
| \`data/maps.json\`                                                | \`legend\` and the authored maps (one character per tile), including the dev-test stage                                                              |
| \`data/skills.json\`                                              | Polished skill tree and skill drafts (\`whiskeytunnels-skill-drafts-v1\`)                                                                            |
| \`data/anims.json\`                                               | \`actions\`: the designer's exported animations and 3D weapon model paths                                                                            |
| \`data/prefabs.json\`                                             | Voxel-prism building and prop prefabs (12)                                                                                                           |
| \`data/sounds.json\`                                              | Sound mix and every sound's settings, files and placeholder \`synth\` recipe                                                                         |
| \`data/schema.json\`                                              | Generated shape of \`defaults.json\`; run \`npm run schema\` after adding or removing a key                                                          |
| \`sounds/\`                                                       | The designer's audio, written by \`npm run import\`                                                                                                  |
| \`models/\`                                                       | The designer's 3D weapon models (\`.glb\`), written by \`npm run import\` (created when models exist)                                                |
| \`js/boot.js\`, \`js/data.js\`, \`js/skill-drafts.js\`            | Data loading and build id; loaders that merge editor localStorage overrides plus the data check; skill draft loading                                 |
| \`js/sound.js\`, \`js/sound-worker.js\`, \`js/models.js\`         | Shared sound manager \`WT_SND\` and placeholder synth; off-thread placeholder synthesis; 3D weapon models \`WT_MODELS\` (three.js in \`js/vendor/\`) |
| \`js/01-config.js\`                                               | Unpacks data into short names, keybind defaults (\`KB_DEFAULT\`), settings (\`SET\`), AI class defaults                                              |
| \`js/02-core.js\`                                                 | Helpers, shared game state, isometric projection                                                                                                     |
| \`js/03-party.js\`                                                | Party members, enemies, inventory                                                                                                                    |
| \`js/04-world.js\`                                                | Floors, generated room dungeons, procedural zombie world, dev-test stage and bays, biomes, fog                                                       |
| \`js/05-physics.js\`                                              | Movement, momentum slide/jump/bhop, collision, height picking (\`pickWorld\`, \`cursorWorld\`), 3D projectile aiming, line of sight, flow field      |
| \`js/06-build.js\`                                                | Building pieces and blueprints, trees, seeds                                                                                                         |
| \`js/07-combat.js\`                                               | Swings, block and parry, bows, musket aim and bayonet, damage, levels, skill tree and class abilities                                                |
| \`js/08-magic.js\`                                                | Spells, firewall, fire spread and water, spellbook and \`$Q\` glyphs, burst glyph, clerical magic                                                    |
| \`js/09-panels.js\`                                               | Inventory screen, two-tier magic radial, spell memory, heal radial, F1 RTS radial                                                                    |
| \`js/10-input.js\`                                                | Keyboard, mouse and wheel, browser shortcut guards                                                                                                   |
| \`js/11-update.js\`                                               | Per-frame simulation: party AI, enemies, zombies, waves, projectiles, weather and day/night                                                          |
| \`js/12-render.js\`                                               | World drawing, elevation, translucency, fog of war, aim indicators                                                                                   |
| \`js/13-anim.js\`                                                 | Weapon poses, rigid-body 3D weapon drawing, musket poses, projectiles and tracers                                                                    |
| \`js/14-hud.js\`                                                  | Bars, hotbar, prompts, DEV BAYS bar                                                                                                                  |
| \`js/15-perf.js\`                                                 | F3 performance overlay and load-time data check                                                                                                      |
| \`js/16-audio.js\`                                                | Game-side sound: \`sfx(id, at)\`, footsteps, ambience, horde beds, music slots                                                                       |
| \`js/17-menu.js\`                                                 | Main menu, party setup, settings and rebinds, main loop, \`?stage=devtest\`, \`window.__game\` test hooks                                            |
| \`js/18-godmode.js\`                                              | Godmode test runs opened from the editor's Skills tab                                                                                                |
| \`js/19-hair.js\`                                                 | Placeholder hairstyles and the footstep-synced walk bob (loaded before \`17-menu.js\`)                                                               |
| \`js/editor/*.js\`                                                | The editor, split by tab: \`1-stats\`, \`2-maps\`, \`3-anims\`, \`4-history\` (undo/redo), \`5-check\`, \`6-sounds\`, \`7-skills\`, \`8-prefabs\`    |
| \`tools/\`                                                        | \`check-data.js\`, \`import.js\`, \`load-data.js\`, \`make-schema.js\`, \`smoke.js\`, \`test-matrix.js\`, \`capture-bays.js\`, \`three-entry.mjs\`   |
| \`types/\`, \`tsconfig*.json\`, \`package.json\`, ESLint/Prettier | Dev tools only; the site itself needs none of them                                                                                                   |

**Sound.** All sound goes through \`WT_SND\`. Add a sound by adding an entry to \`data/sounds.json\`, then call \`sfx('id', where)\`. Sources, first match wins: the designer's files uploaded in the editor, then \`files\` in \`data/sounds.json\`, then the placeholder from \`synth\`. Music slots stay silent until tracks are added. Any musket shot briefly muffles the master output with a lowpass sweep.

**3D weapon models.** Every weapon item gets a \`weapon.<item id>\` model action. With no \`.glb\` the game draws its rigid-body placeholder shape. The editor's Animations tab loads and tunes models.

## Controls (defaults; rebindable in game with Esc)

| Key                                               | Action                                                                                                                                                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| \`WASD\`                                          | Move                                                                                                                                                                                                                 |
| Mouse                                             | You face the cursor; mouse movement also sets the attack and guard direction                                                                                                                                         |
| \`Alt\` (hold or toggle, set in settings) + wheel | Turn with the scroll wheel instead                                                                                                                                                                                   |
| Left click                                        | Ranged weapon: shoot. Melee: hold to wind up, release to strike. With the musket bayonet fixed: bayonet thrust                                                                                                       |
| Right click                                       | Hold to block/parry with melee weapons. Musket: hold to aim (low ready to shoulder, narrower spread). Bow: hold to draw, left click fires, release cancels. Spellbook open: turn the page and cast at the 2nd cursor |
| \`Space\`                                         | Jump (traverse 1 block up; bhop out of a slide)                                                                                                                                                                      |
| \`Ctrl\` / \`C\`                                  | Hold to slide on the floor and gain momentum (\`C\` is a built-in alternate so browser shortcuts don't conflict)                                                                                                     |
| \`Shift\` (hold)                                  | Sprint (uses stamina)                                                                                                                                                                                                |
| \`1\` / \`2\` / \`3\` / \`4\`                     | Primary weapon / secondary weapon / torch / healing (hold \`4\` for the heal radial)                                                                                                                                 |
| \`Q\`                                             | Two-tier magic radial: pick a category, then a spell                                                                                                                                                                 |
| \`E\`                                             | Hold to aim magic, release to cast. Firewall: hold \`E\`, then hold left click and drag                                                                                                                              |
| \`G\`                                             | Toggle the bottom-right \`$Q\` glyph spellbook. Left click on the map places/drags the 2nd cursor (\`auxCursor\`)                                                                                                    |
| \`Y\`                                             | Burst glyph: click the five points in order as their rings close                                                                                                                                                     |
| \`J\`                                             | Musket: fix the bayonet (1 s), press again to remove it (1 s)                                                                                                                                                        |
| \`V\`                                             | Class ability (for example Sword Flurry or Dual Wield)                                                                                                                                                               |
| \`F\`                                             | Interact (open containers; hold near a blueprint to build)                                                                                                                                                           |
| \`Tab\`                                           | Inventory                                                                                                                                                                                                            |
| \`L\`                                             | Levels and skill tree                                                                                                                                                                                                |
| \`B\`                                             | Build mode: \`1\`–\`7\` pieces, \`T\` wood or iron, \`X\` grid or free, \`R\` rotate                                                                                                                                 |
| \`Z\`                                             | Use a bandage                                                                                                                                                                                                        |
| \`P\`                                             | Plant a seed                                                                                                                                                                                                         |
| \`N\`                                             | Start the next wave                                                                                                                                                                                                  |
| \`F1\`                                            | RTS teammate orders radial                                                                                                                                                                                           |
| \`~\`                                             | Control the next party member                                                                                                                                                                                        |
| \`Esc\` / \`H\`                                   | Settings (rebinds, turning, volume, Ctrl+W guard, Exit to main menu) / party menu                                                                                                                                    |
| \`F3\`                                            | Performance overlay                                                                                                                                                                                                  |

During play, \`Ctrl+W\` and other interceptable browser shortcuts are blocked so sliding and moving keep working; Settings has a tab-close guard toggle and a Fullscreen Keyboard Lock toggle.

## Core gameplay systems

**Party and classes.** A party of 1–6 players or AI. Party select is a two-column card grid. Each member picks a subclass (starting kit) and a school. AI companions use class formation defaults (frontline close, Cleric mid, ranged far). The \`F1\` radial picks a teammate, then sets their enemy distance (\`CLOSE\` / \`MID\` / \`FAR\`) and allowed combat types (\`MELEE\`, \`RANGED\`, \`CLERICAL\`, \`MAGIC\`), and the AI obeys both. Levels grant skill points; the \`L\` panel shows the class skill tree from \`data/skills.json\` with level gates. Galvanian Knight abilities on \`V\`: Sword Flurry (15 quick sword thrusts) and Dual Wield.

**Weapons.** 70 class weapons: 10 progression tiers for each of 7 classes (the Ranger has 5 bows and 5 muskets). The Mage carries a secondary dagger. Weapons are rigid-body 3D shapes, support optional \`.glb\` models, and are editable in the editor with a class filter. Bow and musket projectiles fly at 40 tiles/s, with sub-stepped collision so fast shots don't pass through targets or walls.

**Mount & Blade bow.** Hold right click to draw and aim; left click fires; releasing right click cancels. Spread tightens into a sweet spot, then widens with over-hold sway. A rough-UI reticle shows the accuracy cone and draw bar.

**Musketeer.** The musket is carried at low ready. Holding right click raises it to a shouldered aim and narrows the spread (left click without right click hip-fires). \`J\` fixes or removes the bayonet (1 s each, animated). With the bayonet fixed, left click thrusts, shooting and aiming are off, and reloading continues except while a thrust is in progress. Musketeer AI: when an enemy is close (within 3 tiles, until all are beyond 4.5), it fires once if loaded, then fixes the bayonet and thrusts; if unloaded, it fixes the bayonet right away. It removes the bayonet when no enemy is close, and never switches if its RTS melee flag is off. Balance (designer, 2026-12-19): the starting Musket hits for 100 per shot; a bayonet thrust deals 0.16x the musket's damage every 0.7 s (16 per thrust, about 23 DPS with the Musket, down 20 from about 43). Both tunables are \`damage\` on the musket items in \`data/defaults.json\` and \`BAYONET.damage\` in \`js/07-combat.js\`.

**Projectiles and 3D elevation.** Spells, bow arrows, musket bullets, ballista bolts and enemy bolts aim through one height-aware system: they go to where the cursor lands, including the floor's elevation, a little above the target floor, and arc over stairs or ledges in the way. Bows and muskets face the tile under the cursor across elevations. Tracers and projectile bodies follow the true 3D path. An elevation aim indicator shows the dashed 3D path, a drop line to the floor, a target-floor diamond and a \`+dz Z\` label.

**Magic and glyphs.** The \`Q\` radial shows categories (Fire, Clerical, Water, Air, Earth), then spells; unavailable ones stay visible but greyed out. Fireball, Firebolt and Firewall ignite flammable tiles; fire spreads and leaves charred stumps or scorched ground. Water extinguishes fire and wets ground against re-ignition; Air sends gusts. The \`G\` spellbook recognizes multi-stroke drawings with the \`$Q\` recognizer, scores 0–100% accuracy (below 45% fizzles), and scales potency with accuracy; right click turns the page and casts at the 2nd cursor. Cleric magic: Simple Heal, Healing Prayer, and Fatigue Sapping, an AoE stamina zone around the 2nd cursor. Spell effects show flat-color smoke, flames, splashes, puddles and gusts.

**Movement.** Momentum-based movement with a 5x base speed cap. Sliding (\`Ctrl\`/\`C\`) builds momentum with a short peak window; jumping (\`Space\`) clears 1-block obstacles; jumping out of a slide bhops. Slides and jumps cost stamina. Heights use 0.5-step elevation: steps up to 0.5 are walkable, up to 1.0 need a jump, 1.5+ is a cliff. Characters can walk under or over bridge decks.

**Vision and presentation.** Three-state fog of war (unexplored, explored but dimmed with enemies hidden, visible) in every mode. Building roofs, front walls, bridges and cliffs fade when a party member is inside, under or behind them, or on cursor hover over visible tiles. Placeholder hairstyles and a walk bob synced to footsteps.

**Zombie world.** Zombie waves procedurally generate a 144×144 map with hills, a river with bridges and waterfalls, snow, cliffs and mountains. Tiles carry biomes (forest, snow, desert, ash); snow slows fire and desert speeds it up. Weather cycles through sunny, rainy, thunder and windy. Zombie waves run a 5-minute day and 5-minute night; night is dark with reduced vision unless a torch or fire is lit. Dungeons have no day/night cycle.

**Building.** Build mode has seven pieces: 1 plank, 2 palisade, 3 gate, 4 door, 5 wall, 6 barricade, 7 ballista, in wood or iron. Placing a piece drops a blueprint that needs 5 s of build effort (hold \`F\` or left click nearby). 1×2 palisades, gates and doors snap to the grid by default and auto-connect.

**Dungeons.** Dungeon floors are generated, room-based and vertical, 84–92 × 64–70 tiles. Floors 1/4/… use a 3×3 room grid (9 rooms), 2/5/… 4×2 (8 rooms), 3/6/… 3×2 (6 rooms). Rooms are 13–16 × 11–14, separated by at least 3 tiles of stone, and joined by straight 5-tile-wide hallways and full-width stairs between 0.5-step elevation tiers. Rooms use four bleak flat palettes (slate, basalt, moss, ochre) so neighbours differ, with pale bone-limestone stairs, arches, columns and trim. Room pacing: an oversized central grand chamber, an ochre treasure vault with chests, and a basalt hatch sanctum with a raised ring and pillars. Rooms also include pillared halls, alcoves, archways and balconies. The small legacy \`floor1\`–\`floor3\` maps in \`data/maps.json\` are replaced by generated floors unless an authored floor is at least 72 tiles wide.

## Editor, imports and testing

**Editor (\`editor.html\`).** Tabs: **Stats** (all tunables), **Assets**, **Skills** (skill tree and skill boards, with **Open Godmode** for invulnerable test runs; press \`L\` there to try skills), **Maps** (five paint layers: Tiles, Biome, Elevation (0.5), Bridges, Prefabs), **Prefabs** (3D voxel prefab editor with live isometric preview), **Animations** (poses, sprite sheets, 3D weapon models), **Sounds**, and **Raw data**. \`Ctrl+Z\` / \`Ctrl+Y\` (and \`Ctrl+Shift+Z\`) undo and redo on every tab. The **Check** button validates what is being edited. Edits save to this browser's localStorage; export JSON to share them.

**Imports.** \`npm run import -- path/to/file.json\` detects the export kind and merges it into the right data file, then runs the data check: stats and items into \`data/defaults.json\`, maps into \`data/maps.json\` (\`?\` tiles mark areas left for an agent to finish), animations into \`data/anims.json\` (models to \`models/\`), sounds into \`data/sounds.json\` and \`sounds/\`, skill drafts into \`data/skills.json\`, and prefabs into \`data/prefabs.json\`.

**Dev-test gym.** The \`?stage=devtest\` stage is a fixed 76×48 map: the original test area plus five labeled bays (combat, night, biomes, elevation, building). The **DEV BAYS** bar at the top teleports between bays and toggles day/night and the torch. \`window.WT_DEV\` exposes \`bays\`, \`currentBay\`, \`tpBay(name)\`, \`setTime(seconds)\`, \`setWeather(type)\`, \`setTorch(on)\` and \`isNight\`.

**Checks.** Run \`npm ci\` once, then:

- \`npm run check\`: Prettier, ESLint, TypeScript type checking of the plain JS, and the data check. \`npm run fix\` formats and fixes what it can.
- \`npm run smoke\`: headless Playwright smoke test that plays the dev-test stage and the modes, opens the editor, and fails on any page error. It then runs \`npm run test:matrix\`, the X-vs-Y test matrix (weapon x enemy, spell x target, biome x fire, elevation, night x torch, building, bows, dungeons, glyphs, Musketeer and bayonet, 3D elevation projectiles; 136 assertions). It needs Playwright with Chromium (\`npm i --no-save playwright\`); CI installs it.
- Screenshots: \`tools/smoke.js\` writes some feature screenshots to the OS temp folder \`whiskeytunnels-shots\` (override with \`SMOKE_SHOTS_DIR\`); its other screenshots go to \`smoke-shots/\`. \`npm run capture:bays\` screenshots every dev-test bay into the OS temp folder \`whiskeytunnels-shots/bays\` (override with \`BAY_SHOTS_DIR\`).

**Shipping.** \`.github/workflows/deploy.yml\` runs the checks and smoke test on every push and pull request. A push to \`main\` deploys to GitHub Pages only when they pass. Smoke screenshots are kept as the run's \`smoke-shots\` artifact. Cache busting is automatic: pages, scripts, styles and data carry \`?v=**BUILD**\`, and the deploy stamps the commit id; never bump versions by hand.
