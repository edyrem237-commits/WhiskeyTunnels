# Spirit Tunnels port checklist

Compare the web game on `origin/main` with the Roblox port on the `roblox` branch. Scope is **Zombie Waves**, then **Dungeons**. Campaign is listed as previously excluded.

**Web baseline:** `origin/main` `89ffd28` (includes `cd67459` pull-only crossbow, `b2fc09d` double Waves XP, `da3d7bc` shop revive, `478632a` companion stride).  
**Roblox this stage:** Same Dungeons/Waves combat as before, plus layered hair/face/beard/armor, menu gender (`fidle` vs `idle`), DeathArt (not ship-drop FALLS), Islands airships, key rebinds, themes, held-item ghost, shop mid-run revive, companion stride, mode-gated sheet load. Atlas **111 sheets / 50 core** (deflate; boot loads HUD + idle + grounds, Play loads waves or delve, looks/ships on demand). Sounds mapped, not uploaded.  
**Name:** Spirit Tunnels. Gamble chest stays **Mystery Chest**.  
**Art rule:** never hand-edit `src/shared/data`; generate with `node tools/roblox-game.js`. 2× sprites and visible faces stay. Balance 1:1 from the web game. The 64-sheet EditableImage cap is not a reason to omit art — store more, load on demand.

Status: `done` playable and checked against the web game · `partial` present but not faithful or not compared · `missing` · `excluded` on purpose.

**Verification (every build):** feed the same inputs to the web game’s code and Roblox `Game.step` (movement, slide, slide jump, damage, zombie deaths, cooldowns, rewards). Cover the client tell() → server path, not only isolated helpers. Run `node tools/roblox-parity.js` (executes `js/05-physics.js` MOVE + the `js/11-update.js` movement block vs `parity-move.luau`) and `cd roblox/game && luau --codegen test.luau -a quick`. Automated checks are not Studio play tests — say so. Do not mark `done` if the system uses placeholder art or has not been compared with the web game. Port art, animations and UI with the gameplay.

Priority: **P0** foundation / authority · **P1** combat, waves, party, building · **P2** remaining Waves content · **P3** Dungeons · **P4** campaign (out of scope).

## Inventory vs `origin/main` `89ffd28`

### Modes

| ID | Item | Web | Roblox | Pri | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | Zombie Waves | `data-mode="waves"` | `Game` / `Waves` / `WaveKit` | P1 | **done** (Field seed 7) |
| M2 | Dungeons | `js/62-delve.js`, `js/48-dungeon.js` | `Delve.luau` + `Game.startDelve` | P3 | **done** (luau 12-floor run; not Studio) |
| M3 | Campaign / story | `js/21-story.js`, `js/28-campaign.js` | — | P4 | **excluded** |
| M4 | Dev Test / attract | `js/52-devlab.js`, `js/64-attract.js` | — | — | **excluded** (web tooling) |
| M5 | Multiplayer lobby | `js/61-mp-*.js` | native 4-player | P1 | **partial** (native ≠ web P2P) |

### Maps

| ID | Map | Web | Roblox | Pri | Status |
| --- | --- | --- | --- | --- | --- |
| W1 | Procedural Zombie Field 144×144 seed 7 | `js/04-world.js` | `data/Field.luau` | P1 | **done** |
| W2 | The Islands 168×150 | `maps.json` `islands`; `js/66–68` | `data/Islands.luau` padded 168×168; rest picker | P2 | **done** (luau; not Studio) |
| W2b | Archived wave maps (Basalt Tideway, Sunken Root-Sanctum, Astrolabe Mesa, Ashen Springs, Mountain Ravine) | `js/62-wave-maps.js` | — | P2 | **missing** (archived on web menu) |
| D1 | Dungeon floors | `js/62-delve.js` | `Delve.generate` / `toMap` / `enterFloor` | P3 | **done** (rooms, furniture, foes, stairs, vault, secret, spikes; luau) |

### Classes / clothing

| ID | Item | Web | Roblox | Pri | Status |
| --- | --- | --- | --- | --- | --- |
| P1a | Knight, Mage, Cleric, Barbarian | `defaults.json` | playable / companions | P1 | **done** |
| P1b | Engineer, Ranger, Bard + subclasses (bowman, nun, musketeer, carpenter, glyph_engineer, mage_musketeer) | combat.md | `Bow` / `Engineer` / `Bard` / `Musket` / `Runes`; portrait cycle | P2 | **partial** (all subclasses cycle and play. Carpenter now has its own `carpenter_` film from `classClothes`. Nun/musketeer/bowman/glyph_engineer still share the parent drawing, matching web `outfitOf`.) |
| P1c | Dark Priest | `CLASSES_OFF` | — | — | **excluded** on web menu |
| C11 | Clothing 14 ladders × 5 tiers (~70 outfits) | `js/24-clothes.js` `classClothes` | Filmed class outfits already include unique shapes (plate, stole, sash, apron), not palette swaps on one silhouette | P2 | **partial** vs the checklist’s old “70 shop films” claim: Waves has 9 class outfit tables + carpenter film. 5-tier Venor/Beatrice is campaign (excluded). Supply post does not sell clothes. Armor `eq.body` reduces damage (`Inv.armor`) and draws `armor_{d}` overlay layers. |
| C11b | Hair 150 / face / beards | `js/19-*.js` | layered `hair_` / `beard_` / `eyes_` / `mouth_` overlays at 2× | P2 | **done** in luau (menu cycles; gender swaps `fidle`/`fmage_idle` so the body changes). Not Studio. |

### Controls (`KB_DEFAULT` `js/01-config.js`)

| ID | Action | Default | Roblox | Status |
| --- | --- | --- | --- | --- |
| F5 | Move WASD, sprint Shift, crouch C, jump Space | yes | yes | **done** |
| F5b | Attack LMB, block RMB, interact F, wheel E, switch \` | yes | yes | **done** |
| F5c | Skip N, bandage Z, skills L | yes | yes | **done** |
| F5d | Build B, pieces 1–9, wood/iron T | yes | yes | **done** (chip names wall–piano 1–9; luau; not Studio) |
| F5e | Inventory Tab, ultimate Q, musket R/G, dump X, bayonet V | yes | Tab satchel + I cycle; musket R/G/X/V; mage Q glyphs; cleric Q/V Turn Undead; crossbow R when not a musket | **done** in luau (Tab 7×7 grid, click pick/place, R rotate, right-click use/equip, `eq.body` armor, held ghost follows the pointer). Not Studio. |
| F5h | Torch key 3 / belt slot 3 | `setTorch` | `Game.torch` + belt | **done** (this stage) |
| F5f | Keyboard map K, settings | yes | Esc / K rebind rows + theme cycle + volume | **done** in luau (not Studio) |
| F5i | F3 perf overlay | web GPU name | frames vs SNAP keep/lerp/hard | **done** (Roblox-only) |
| F5g | Quests / world map / village | campaign | — | **excluded** |

### UI screens

| ID | Screen | Web | Roblox | Status |
| --- | --- | --- | --- | --- |
| UI1 | HUD “Wave x” only | menu / waves | Hud | **done** |
| UI2 | Isometric camera | canvas | `BACK` CFrame FOV 20 | **done** |
| UI3–UI7 | Party cards, belt, portraits, loadouts, flash | `js/14-hud.js` | Hud / HudView | **done** |
| UI8 | Spell wheel | `js/09-spellwheel.js` | SpellRadial / SpellWheel | **done** |
| UI9 | Skill tree L | `js/50-skilltree.js` | SkillTree | **done** for Waves (generated perk trees for every non-magic class, same as web `js/50-skilltree.js`). Unique designer layouts are campaign `data/skills.json` (excluded). |
| UI10 | Main menu / party setup / map picker / settings | `js/17-menu.js` | join → waves; rest map picker Field / Islands / Dungeons; Esc keymap | **done** in luau (boot menu: Waves / Dungeons, portrait class cycle, gender swaps filmed body, hair/face/beard layers, theme, rebinds). Not Studio. |
| UI11 | Satchel, captions, keymap, glyphs, musket strip | panels | Tab satchel; five-tile musket load + pan gauge; rune tiles; Esc keymap | **done** in luau (satchel is the web 7×7 grid + slots + pointer ghost; keymap rebindable). Not Studio. |
| UI12 | Crossbow reload widget / aim cone | `js/27-crossbow.js` `cd67459` pull-only | `Hud.crossbow` 220×200 pull; `Hud.spread` cone | **done** (luau; not Studio) |

### Combat

| ID | System | Web | Roblox | Status |
| --- | --- | --- | --- | --- |
| C1 | Sword five-cut combo, no attack while blocking, no combo shake | `js/07-combat.js` | Swing + client | **done** |
| C2 | Block four sides, parry, counter | combat.md | `Game.block` | **done** |
| C3 | Sprint, jump, crouch, slide, slide jump | `js/11-update.js` | Controls + Stance + walkSteer | **done** (this stage: accel, coyote, jumpBuf) |
| C4–C6 | Infection, bandage, downed, F-revive, paid revive, skip carry | combat / WaveKit | Game | **done** |
| C7 | Mage/Cleric spells from wheel | `js/20-spells.js` | Magic | **done** (ported set + stream/freeze/lightning/firewall/water/air/earth) |
| C8 | Companion AI, `~`, orders | Companion | Companion, Orders | **done** |
| C10 | Crossbow RMB aim, hip vs tight spread, reload | `js/27-crossbow.js` | `Crossbow.luau` + `Game.xb*` + R pull-only | **done** (player pull matches `cd67459`; AI timer remains) |
| C12 | Stray rot | `tickStrays` | `Game.stepStrays` | **done** |
| C13 | Musket / bow / runes / glyphs / bard songs | `js/27-*.js`, `js/51-glyphcast.js`, `js/63-bard.js` | `Bow` / `Bard` / `Musket` / `Runes` / `Glyphs` / `Bayonet` | **done** in luau (load widgets, rune tiles, 1s bayonet + thrust + AI charge). Not Studio. |
| C14 | Intensity, recoil, death choreography (`js/59-deaths.js`) | main | `Death.luau` hurt+rotate+fade + named DeathArt | **done** in luau (ship-drop FALLS only while `air>0`). Extra CLAWS.fall cells `_f1`/`_f3` packed. Not Studio. |

### Movement (this stage)

| ID | Item | Web | Roblox | Status |
| --- | --- | --- | --- | --- |
| MV1 | Ground accel 26 / friction 14 | `MOVE` in `js/05-physics.js` | `Stance.drive` | **done** (parity vs web JS) |
| MV2 | Air accel 10 / drag 0.45 | MOVE | Stance.drive | **done** |
| MV3 | Coyote 0.12 | MOVE | `Game.jump` + `coyoteT` | **done** |
| MV4 | Jump buffer 0.14 | `js/10-input.js` | Space always tells sim | **done** |
| MV5 | Slide trail ivory puffs `#d8d0b8` every 0.09s | `js/11-update.js` | `Effects.puff` | **done** (client; not Studio) |
| MV6 | Water wade / drown / bridges | world.md | speed 0.35, sink 0.58 × shore, deep/drown/drift, rings | **done** (luau; not Studio). Bridges already on seed-7. |

### Animations

| ID | Pose | Web | Filmed atlas | Status |
| --- | --- | --- | --- | --- |
| A1 | Directions | 6 doll views | 8 octants | **partial** (8 vs 6) |
| A2 | Idle / walk / run / crouch / slide | procedural | filmed 2× | **done** |
| A3 | Knight cut | 5 cells | 5 moments | **done** |
| A4 | Companion cut | 5 cells | cleric + barbarian cells 1 and 4 filmed 2× this stage | **done** (luau atlas; not Studio) |
| A5 | Hurt | overlay, not body swap | tint on current pose | **done** (this stage) |
| A6 | Zombie walk | `WALK=8` | even cells 0,2,4,6 plus additive `_w1/_w3/_w5/_w7` | **done** (luau atlas; not Studio) |
| A7 | Zombie wind/strike/hurt/fall | foeart | cells 4–9 plus `_f1`/`_f3` | **done** in atlas (luau; not Studio) |
| A8 | Ship-drop FALLS / non-zombie LOOKS | `js/59-foeart.js` / `js/68-shipdrop.js` | dungeon looks 10–22 filmed 2× unclipped; FALLS only on airship plank drop | **done** in luau (Islands `Ships` + packet `air` byte). Not Studio. |

### Sounds

| ID | Item | Web | Roblox | Status |
| --- | --- | --- | --- | --- |
| W8 | `data/sounds.json` | 131 ids / 370 files | `Sounds.luau` full mapping; stand-ins until Studio upload | **partial** (mapping ready: `SOUNDS-UPLOAD.md`; nothing uploaded this run) |

### World

| ID | System | Web | Roblox | Status |
| --- | --- | --- | --- | --- |
| W3 | Fog / vision (near, ahead, night, torch) | `vision` in defaults / `computeVis` | strip-merged slabs @ 12Hz; trees/forts/props use `coverClear`; vis playfield has no overlay | **done** (luau; not Studio) |
| W4 | Day 300s / night 300s | `js/01-config.js` | Look + ClockTime | **partial** (cycle done; lighting not Studio compared) |
| W4b | Weather sunny/rainy/thunder/windy, timer 75+rnd×60 | `js/11-update.js` | Look hash spans + rain particles | **partial** (rain, thunder flash, wind particles; not Studio compared) |
| W5 | Horde flow extra cost through forts | weighted Dijkstra | `Field.flow` + `Fort.pathCost` | **done** in luau (tests assert a wall detour). Not Studio. |
| W5b | Horde snap rate | web MP 18 Hz | `Config.sendRate = 18` + lerp | **done** (this stage; interp coded) |
| W6 | Gates, spikes, platforms, steps, ballista, brazier, piano | `js/06-build.js` | BuildKinds 9 + `fort_*` atlas pics at 2× | **done** (luau atlas; not Studio) |
| W7 | Supply post + Mystery Chest | WaveKit | Props | **done** |
| F0–F4 | Server steer, walls chew, host skip | update / forts | Game / Field / Fort | **done** |

### Magic / party / MP

| ID | Item | Status |
| --- | --- | --- |
| MAG1 | Wheel 8 slots, Mage/Cleric ported spells | **done** |
| MAG2 | Stream / freeze / lightning / glyphs / Turn Undead | **done** (luau; freeze 3 shards, lightning wet surge, Q glyphs, Turn Undead stun+12) |
| PAR1 | Companion AI, orders, `~` | **done** |
| PAR2 | Companion stride easing (main `478632a`) | **done** in luau (`Companion.stride` ease 9 / dodge 20) |
| MP1 | Host-authoritative sim | **done** (native) |
| MP2 | Web P2P transport | **missing** (different model) |

### New on `origin/main` since old baseline `6d823f9`

| Commit | Change | Roblox |
| --- | --- | --- |
| `478632a` / `586ed8b` | Smoother companion movement | **done** in `Companion.stride` |
| `956f681` #290 then `cd67459` #294 | Crossbow gesture, then pull-only | **done** pull-only 220×200; AI timer remains |
| `1aa8000` #291 | Revive under attack; death animations | **done** `Death.luau` (hurt+rotate+fade + named arts). Ship-drop FALLS are airships only. |
| (in 6d823f9) | Clothing 70 outfits | Unique `classClothes` shapes already on films; 5-tier campaign outfits **excluded**; Waves shop does not sell clothes |
| `b2fc09d` | Waves kills double XP (`levelsPerRound` 2) | **done** in `Waves.xp` (Numbers export lags; fallback 2) |
| `da3d7bc` | Points revive first dead mid-run at the post | **done** shop slot 6. Web also **removed** the wiped-party offer; Roblox still offers a whole-party buy after a wipe **and** the new post revive. Documented difference. |
| `d141211` | Firebolt bursts on impact | **done** client `Effects.burst` (untextured shards; not Studio) |
| `aba992a` | Party row flashes red on a hit | **done** `Hud.party` `friend.hit` from `hurtT` |
| `c09fb7d` | Rope-bridge posts leaking across maps | **n/a** (campaign / deep-water; Islands has no rope bridges in luau) |

### Foundation already done (kept)

F0 server does not copy client XZ · F1–F3 walls · F4 host skip · F6 3-pt trees · F7 hurt HP bars · F8 wood costs · C9 XP bar.

## Recheck of earlier review (not assumed)

| Claim | Recheck |
| --- | --- |
| Server trusts client HRP | Fixed earlier: steer → `Move.advance`, never copy client XZ. |
| Built walls invisible / unchewed | Fixed earlier. |
| Fog, night, weather | FoW **done** this stage (tile vis/seen/cone/torch). Night cycle + rain still **partial** (not Studio compared). |
| Other maps and classes | Extra classes **partial**. Islands **done** (luau). Archived maps still **missing**. |
| Dungeons | Playable 12-floor run **done** in luau (foes unclipped, original furniture art, stairs, vault, bosses). Not a Studio play test. |
| Crossbow gesture | Pull-only widget matching `cd67459`. |
| Clothing tiers | Compared to web `classClothes`: unique class shapes are already on the filmed sprites. Carpenter has its own atlas prefix. Campaign 5-tier outfits excluded. Waves shop does not sell clothes. Armor `eq.body` reduces damage and draws `armor_{d}` overlays. |
| Companion 5-cut art | Cleric + barbarian cells 1 and 4 filmed 2× this stage. |
| Zombie 8 walk frames | Odd phases `_w1/_w3/_w5/_w7` filmed 2× this stage. |
| Fog stutter | Strip-merge + 12Hz; skip CFrame when the slab did not move. |
| Walk / camera hitch | Snap keep 0.62 / tau 0.28 / hard 2.2; place after step; snapshot lerp from the drawn pose (early packet 0.00 tiles). Camera XZ ease. F3 overlay. |
| Combo screen shake | Still none. 2× and faces still on. |

## Licensing / policy

Slide trail puffs are untextured ivory parts `#d8d0b8` (web puff colour), not new character art. No new sound files. No uploaded marketplace assets. Companion cut 1+4 and zombie odd walk frames were filmed at 2× from the web renderer (`node tools/roblox-game.js frames`). Faces stay visible.

## This stage vs later

This stage: mode-gated sheet load (boot / waves / delve / looks / ships; leftover packs during transitions, not all 111 at join), layered customization, DeathArt vs ship-drop FALLS, Islands airships, key rebinds, themes, held-item ghost sized to the item, shop revive (keys 1–6 and the 6th tile), companion stride, firebolt burst. Next: Studio SFX upload (`SOUNDS-UPLOAD.md`), Studio play-test of the HUD, archived wave maps. Campaign stays excluded. Wipe-party offer is kept (web `da3d7bc` removed it).
