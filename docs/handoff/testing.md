# Testing

Part of [HANDOFF.md](../../HANDOFF.md), which has the rules and the list of topics.

## The dev command

`npm run dev -- <scene>` opens the game in headless Chromium, does what you ask, prints a report in words (place, party, quest, enemies, prompts, the latest events) and exits with code 1 when a step fails or the page has an error. Pictures only on request, to `--out` or the OS temp folder. The top of `tools/dev.js` lists every option.

- `--list`: scenes, playthroughs and their moments.
- `--to <moment>`: play a real playthrough up to that moment, a few seconds for minutes of play. It is a place the game can reach, with everything that led there. `--play <name>` plays all of it.
- `--do "step; step"`: go on with a script.
- `--shot` the player's view, `--both` that and fog off side by side, `--clear` fog off and lights on, `--bare` no HUD, `--zoom 0.3` a large part of the map, `--strip 8 --over 0.8` frames of a movement, `--at <target>` the camera somewhere else.
- `--log <n>`, `--screen` (every word on the screen), `--state` (JSON), `--eval "<js>"`, `--quiet`.
- Scene options: `--class ranger --level 10 --seed 3 --time night --weather rainy --party knight,mage --god --freeze --talk`.

Final checks use both views: fog off shows what is there, and the normal view shows fog and light mistakes.

**Cutscene preview (`tools/cutscene-preview.js`).** `node tools/cutscene-preview.js venor_agrees --out /path` boots the campaign opening, plays one scene headlessly, and writes a step-labeled contact-sheet PNG (and a Playwright webm when supported). Smoke: `npm test -- cutscenes`. Use `?nocutscene=1` on `index.html` only when a test must keep the old dialogue-only path.

## Scripts

A script plays with real key and mouse events (`js/59-devplay.js`; its top lists every step and target): `walk quest`, `press interact`, `talk`, `choose 2`, `fight`, `until quest <words>`, `expect holds iron_sword`. It runs on its own clock, timers and dice, so it plays out the same every time. `cheat <js>` changes the game directly and is named in the report; don't use it for what a player should be able to do.

**Playthroughs** are scripts with a name in `js/59-devplays.js`. Every `mark` in one is a moment to jump to. `npm test` plays them all, so when a feature changes the way through the game, change the playthrough with it, and add marks where people will want to look.

## Bug files

**`F8` in the game** (action `saveBug`, `js/16-recorder.js`) downloads the last half minute or more of play as one small file: a copy of the whole run, every key, mouse move and frame since, the end as it was, a picture, recent errors and the settings. When the designer sends one:

- `npm run dev -- --replay <file>` plays it again and says whether it stayed the same. `--until 12` stops 12 s after its start and `--until -2` two seconds before its end; add `--both`, `--strip` or `--do` to look or go on from there. `--end` shows the end without playing, `--saw` the player's own picture.
- Fix the code and replay it: the run should now go differently, and right.
- It names the build it was made with; when the replay stops matching on newer code, check that commit out.

For this to keep working: everything in play lives in top-level `let`s and lower-case `const`s, and CAPITAL constants are fixed data. A function kept in the run is made with `madeBy(maker, ...args)` (`js/02-core.js`) and a structure names its call in `made`, because a file can't hold a function. The run's dice are `rnd = seededDice(seed)`. Anything that only draws must not change the run. Caches of pictures are left out and have to fill themselves again. The `bug-recorder` test fails when a copy leaves something out.

## In the game

**Dev Test and Dev lab (`js/52-devlab.js`, `css/dev.css`).** The testing ground for the designer and for agents. **Scenes** jump to any part of the game: the gym and each of its bays, a solo empty arena, Dungeons floors and surface, zombie waves, a new campaign, the three weapon ventures, the village before and after the fire, the world map, every venture type, every terrain and every interior version. **Panel** (`F4` or the DEV tab on the right edge, only in the Dev Test and dev scenes): load a scene (class, seed, copy its link); become a class, set the party level, give any item, learn all spells, fill stores, hurt the party, god mode; spawn any enemy live or as a **dummy** (stands still, never dies, and the panel shows last hit, total, damage per second and in how many hits it would have died), clear, freeze; day or night, weather, pause, 0.25x to 4x and single steps. **Links:** `?dev=<scene>&class=ranger&level=10&seed=3&time=night&weather=rainy&god=1&freeze=1&talk=1` (`party=knight,mage` for a party; `?stage=devtest` still opens the gym). **Saves:** while a dev scene runs (`sandbox`), the campaign save and best scores are never written, and dying starts the scene again. **Scripts:** `window.WT_DEV` has `scenes`, `load(id, opts)`, `state`, `step`, `spawn`, `clear`, `give`, `setClass`, `allSpells`, `rich`, `hurt`, `god`, `freeze`, `speed`, `link`, plus `bays`, `tpBay`, `setTime`, `setWeather`, `setTorch`, `setLevel`, `setPartyLevel`. **Public edition** still ships the lab scripts so Codex preview can spawn dummies, but `WT_DEV`, F4, the DEV tab, `?dev=` and `?moment=` do nothing there; players cannot open the lab.

The panel also has **Moments** (jump there, or watch the way there and take over, and a box to type and run a script, with **Copy report**) and **View** (fog off and lights on, hide the HUD, a free camera to drag and zoom, both views, the next second frame by frame). Links: `?moment=<name>`, with `&watch=1` to watch. `window.WT_DEV` also has `report`, `play`, `plays`, `moments`, `goTo`, `goNow`, `view`, `shot`, `both`, `strip`, `replay` and `bugFile`.

**The gym** (`?dev=gym`) is a fixed 76×74 map: the original test area plus seven labeled bays (combat, night, biomes, elevation, building, plants, structures), with a **DEV BAYS** bar to teleport, toggle day/night and the torch, and a **LEVEL** row for the whole party (going down refunds skills, tree dots and learned spells).

**Keeping it current.** Enemy, item, class, weather, terrain, venture-type and interior lists are read from the game's data, so new entries show up by themselves. A new game mode or a new kind of place needs one `add(...)` line in `devScenes()`. `tools/test-devlab.js` (the `devlab` parts of `npm test`) loads every scene, spawns every enemy, gives every item and fails if a menu mode has no scene.

## Checks and tests

- `npm run check`: Prettier, ESLint, TypeScript type checking of the plain JS, a check that no two scripts on a page share a top-level name, the data check, and a rebuild of the attack catalogue that fails when `data/attack-data.json` or `docs/attack-data.md` is stale. `npm run attack-data` writes those files. `npm run fix` formats and fixes what it can.
- `npm test`: every test in parts, several at a time, printing only what failed. `npm test -- editor` runs the parts with that in their name, `--failed` the ones that failed last time, `--verbose` prints every check. The full output of a part is in the OS temp folder `whiskeytunnels-test/`.
  - `smoke/*` (`tools/smoke/`): one file per feature, played in the page; fails on any page error. A new file there is a new part by itself; it needs nothing from the others.
  - `matrix/*` (`tools/test-matrix.js`): the rules against each other (weapon x enemy, spell x target, biome x fire, dungeons, loot, musket reload and more).
  - `devlab/*` (`tools/test-devlab.js`): every scene, enemy and item, the panel, scripts and pictures.
  - `play/*`: the playthroughs.
- Screenshots of the smoke parts go to `smoke-shots/`, some to the OS temp folder `whiskeytunnels-shots`. `npm run capture:bays` screenshots every dev-test bay into `whiskeytunnels-shots/bays` there (override with `BAY_SHOTS_DIR`).
- `npm run bench`: repeatable performance benchmark (`tools/bench.js`). It plays Zombie waves on a fixed seed in headless Chromium and times update and render (render waits for drawing to finish) for 0/300/1,500/3,000 zombies in each weather, plus 3,000 zombies spread where waves spawn them. `-- --compare old.json` compares with an earlier run and fails when a scene got 20% and 1 ms slower; `-- --quick` runs a short subset; `-- --size 2560x1440` another viewport. Headless has no GPU, so compare runs on one machine rather than reading absolute numbers.

**Shipping.** `.github/workflows/deploy.yml` runs the checks and `npm test` on every push and pull request. A push to `main` deploys only when they pass. Smoke screenshots are kept as the run's `smoke-shots` artifact. Cache busting is automatic: pages, scripts, styles and data carry `?v=__BUILD__`, and the deploy stamps the commit id; never bump versions by hand. The deploy also rebuilds `versions.json` (from `js/17-menu.js` history, capped at `release.json`) and publishes it next to the public site so the Windows launcher can pick up new milestones without a new exe.

**Version launcher.** `tools/launcher` is a small Tauri (WebView2) Windows program. It lists the public milestones in `versions.json` (live from `https://edyrem237-commits.github.io/WhiskeyTunnels/versions.json`, which deploy writes to the public site root), downloads that commit's game files (no `roblox/` or tooling), and serves Beta _N_ at `http://127.0.0.1:(19000+N)/` so a restart or a shuffle of the list keeps that version's saves. The same serve path injects `tools/launcher/lock.js`, so F4, `WT_DEV` and `?dev=` / `?moment=` / `?stage=` do nothing even in builds from before the public lock. `npm test -- launcher` checks the map and the lock on the current tree. `node tools/test-milestones.js` boots every listed milestone to the menu and into a short run; a very old build that will not start is reported, not patched. `.github/workflows/launcher.yml` builds the portable exe on `windows-latest` and runs that boot only when launcher files change (or on `workflow_dispatch`), not on every PR.
