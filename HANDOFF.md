# WhiskeyTunnels handoff

The rulebook. Read this page before changing anything, then only the topic files your task touches. Each topic file says everything there is to know about its part of the game.

## Where to look

| Topic file                      | What it covers                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/handoff/files.md`         | How the scripts fit together and what every file holds                                                                                                                                                                                                                                                                                                                                        |
| `docs/handoff/interface.md`     | Menus, keys and screens: character creator, main menu, keyboard map, who you control, export, themes, dialogue portraits, dialogue history, quest list, captions                                                                                                                                                                                                                              |
| `docs/handoff/art-and-sound.md` | Characters, weapons, ground and building art, sound: sound, footsteps, party artwork, weapon art and effects, 3D weapon models, firelight, trees, grasses and flowers, built things follow the tiles, ground textures, structures                                                                                                                                                             |
| `docs/handoff/combat.md`        | Fighting, classes, levels and loot: enemy archetypes, party quips, the nun and clerical companions, downed and revive, class abilities on `E`, party and classes, weapons, number curve, total playtime target, melee styles, blocking and stamina, Mount & Blade bow, Musketeer, projectiles and 3D elevation, kill and healing XP, big fights, skill tree, loot, coins and traders, stealth |
| `docs/handoff/magic.md`         | Spells and glyphs                                                                                                                                                                                                                                                                                                                                                                             |
| `docs/handoff/world.md`         | Maps, moving, water, fog, building, Dungeons and waves: movement, water, vision and presentation, zombie rounds, zombie world, building, the Dungeons mode, dungeon layout and furniture                                                                                                                                                                                                      |
| `docs/handoff/campaign.md`      | The story, ventures, villages and people: recruiting and joining, the search and the meeting, character personas, ventures, marks and terrain, Act 1 villages, story around a venture, campaign mode, the first venture, apprenticeship                                                                                                                                                       |
| `docs/handoff/village.md`       | The village, its people, rebuilding and managing it: home village, cleanup stages, residents, rebuilding, interiors, notice board, local map and village management, village command mode                                                                                                                                                                                                     |
| `docs/handoff/editor.md`        | The designer's tools and what comes out of them: editor, AI detection, edit mode, imports                                                                                                                                                                                                                                                                                                     |
| `docs/handoff/performance.md`   | Frame budget and the rules of per-frame code                                                                                                                                                                                                                                                                                                                                                  |
| `docs/handoff/testing.md`       | Seeing and testing the game: the dev command, scripts, moments, bug files, the F4 panel, the test parts, shipping                                                                                                                                                                                                                                                                             |
| `docs/handoff/editions.md`      | The public and home editions: releasing, what is home only, the lock, saves                                                                                                                                                                                                                                                                                                                   |
| `docs/handoff/multiplayer.md`   | Serverless P2P co-op: transport modes, host-authoritative protocol, local testing                                                                                                                                                                                                                                                                                                             |

## Agent rules

- **Code only, zero invented lore.** Never invent names, lore, factions, places, or art; use placeholder shapes.
- **Placeholder numbers.** All stats, kits, and maps are tunable by the designer in `editor.html`. Don't treat current numbers as final.
- **Game UI.** Dark mahogany, pointed Gothic arches, charcoal panels, ivory type and class emblems. Keep straight edges on controls. Use the local assets in `ui/` and keep the editor separate. Players pick a theme in Settings, so no new colour literals in panels: use the CSS names in `css/game.css` `:root` and the same names on `UI` in canvas code (Themes in `docs/handoff/interface.md`). Canvas UI uses `js/09-themes.js` (`UI` colours, `uiDisplay` titles in the theme's font, `uiText` system-ui body) and the top of `js/09-panels.js` (`drawSlate`, `drawArchPanel`, `drawUiTile`, `drawUiTag`, `drawUiHint`, `drawHub`): charcoal tiles that turn ivory on hover, colour only as a thin left strip, no Courier/monospace and no yellow (`#f3c76a`) UI accents. Yellow stays only on world things such as fire, muzzle flashes and gold trim.
- **Always polish JSON entries.** Rewrite `data/skills.json` and future JSON exports into one clean, consistent attribute/ability format (for example `+5 Stamina/s`, `+25% Sword Damage`, `Ability [V]: Sword Flurry — ...`). Carry out and strip raw developer-note parentheticals such as `(add functionality ...)` from player-facing text. Leave designer node names as written (unnamed nodes stay unnamed).
- **Constructive critique.** Proactively suggest real, high-value improvements to incoming feature specs and existing game systems. Be honest, not harsh, and skip nitpicks.
- **Pitch big ideas first.** Suggest big design changes before building them in, and wait for the designer's OK.
- **No code walkthroughs.** Keep change summaries concise and outcome-focused; do not walk through code line by line.
- **Visual proof.** Attach screenshots (or a short GIF for motion) for visible changes; skip for tooling/data-only changes.
- **Branch & approval gate.** Always work on a branch off `main`, never push straight to `main`, and ask before opening a PR or merging live. A push to `main` deploys to GitHub Pages.
- **Verify before pushing.** Look at what you changed with `npm run dev` (below), in the normal view and with the fog off (`--both`). Then run `npm run check` and `npm test`, once, after the last edit. Wait for green GitHub Actions CI before merging.
- **Everything new gets a test.** A new mechanic: `tools/smoke/*.js`, `tools/test-matrix.js` or a playthrough in `js/59-devplays.js`. A new kind of place or mode: a scene in `js/52-devlab.js`. Never hardcode machine-specific paths like `/workspace/...` in repo scripts (use `os.tmpdir()`).
- **Editor exports.** Import via `npm run import -- path/to/export.json`; don't hand-edit what an export covers.
- **Dialogue has versions.** Before changing a line, read why it says what it says: `npm run dialogue -- show <words>`. After changing or adding any, write down the reason with `npm run dialogue -- record <slug> --title … --asked … --why … --context …`. `npm run check` fails until you do. How: Dialogue versions in `docs/handoff/campaign.md`.
- **Version notes.** Every update to the game adds an entry at the end of `versionNotes` in `js/17-menu.js`: a title, what changed, and a general spoiler-free line.
- **Keep the handoff canonical.** When a feature changes, update its paragraph in its topic file; never append "Recent updates" blocks. This page stays short: details go to the topic files.

## See it and test it

```
npm run dev -- --list                                  scenes, playthroughs and moments
npm run dev -- village-burned --both                   load a scene; the player's view and fog off, side by side
npm run dev -- --to at-the-rack --do "press interact; expect holds iron_sword"
npm run dev -- --replay bug.json.gz                    play a bug file from the player (F8 in the game) again
npm test                                               everything, about two minutes
npm test -- campaign                                   only the parts with that in their name (--list shows them)
npm test -- --failed                                   only what failed last time
```

`npm run dev` prints a short report in words. Add a picture only when looks matter, and `--strip 8` for motion. Test the way a player plays: scripts press real keys and walk, so they find what calling functions hides. All of it: `docs/handoff/testing.md`.

## Running

A static site with no build step, plain JavaScript in one shared scope. Serve the folder over HTTP (`python3 -m http.server`) and open `index.html`; `file://` doesn't work. Run `npm ci` once for the checks. Tests need Playwright with Chromium (`npm i --no-save playwright`).

- Public edition: https://edyrem237-commits.github.io/WhiskeyTunnels/ (the path is case-sensitive)
- Home edition (every change at once, behind a word): https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/?stage=devtest (or **Dev Test** in the menu)

A push to `main` deploys to the home edition when the checks pass. The public edition stays at the commit in `release.json` until the designer says to release (`docs/handoff/editions.md`). The deploy stamps the commit id into `?v=` by itself; never bump versions by hand.
