# Spirit Tunnels port checklist

Compare the web game on `origin/main` with the Roblox port on the `roblox` branch. Scope is **Zombie Waves**, then **Dungeons**. Campaign is listed as previously excluded.

**Web baseline:** `origin/main` `6d823f99557b3020727f6544525bc9a9c4c4b060` (clothing-tiers merge).  
**Roblox baseline before this stage:** `1dcbbcc0369d53e085941fda3748beae83140572`.  
**Name:** Spirit Tunnels. Gamble chest stays **Mystery Chest**.  
**Art rule:** never hand-edit `src/shared/data`; generate with `node tools/roblox-game.js`. 2× sprites and visible faces stay. Balance 1:1 from the web game.

Status: `done` playable and checked against the web game · `partial` present but not faithful or not compared · `missing` · `excluded` on purpose.

**Verification (every build):** feed the same inputs to web numbers and Roblox `Game.step` (movement, slide, slide jump, damage, zombie deaths, cooldowns, rewards). Cover the client tell() → server path, not only isolated helpers. Rerun `luau --codegen test.luau -a quick` before a zip. Automated checks are not Studio play tests — say so. Do not mark `done` if the system uses placeholder art or has not been compared with the web game. Port art, animations and UI with the gameplay.

Priority: **P0** foundation / authority · **P1** combat, waves, party, building · **P2** remaining Waves content · **P3** Dungeons · **P4** campaign (out of scope).

| ID  | System                                                         | Web source                                          | Roblox                                           | Deps          | Pri | Status                | Verification                                 |
| --- | -------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------ | ------------- | --- | --------------------- | -------------------------------------------- |
| F0  | Server does not copy client positions; sim walks from steer    | `js/11-update.js` movement                          | `Game.steer` / `walkSteer`; server snaps HRP     | —             | P0  | **done** (this stage) | `test.luau` steer walk; skip client HRP copy |
| F1  | Built walls block `passable`                                   | `js/06-build.js` `fortStands`                       | `Field.passable` → `Field.solid` / `Fort.blocks` | F0            | P0  | **done** (this stage) | fort solid + passable asserts                |
| F2  | Zombies chew walls (`kind.damage`, armored ×4)                 | `js/11-update.js` ~619–758                          | `Game` wind-on-fort + `Fort.hit`                 | F1            | P0  | **done** (this stage) | chew test drops wall HP                      |
| F3  | Walls visible as 3D timber boxes                               | `js/12-forts.js`                                    | `workspace.Forts` parts                          | F1            | P1  | **done** (this stage) | server publishes Forts folder                |
| F4  | Host-only wave skip; leftovers still carry                     | web MP host; Roblox carry already                   | `Game.skip(by)` first player                     | —             | P1  | **done** (this stage) | second joiner skip is a no-op                |
| F5  | F = revive/interact, E = spell wheel, RMB = block              | `js/01-config.js` KB                                | client KEYS                                      | —             | P1  | **done** (this stage) | Play.help F; ability E                       |
| F6  | Radial skill tree, 3 pts/level, all four classes               | `js/50-skilltree.js`, `defaults.json` `levels.tree` | `Skills.luau`                                    | numbers patch | P1  | **done** (this stage) | 6 pts after 2 levels; perk buy               |
| F7  | Enemy HP bars when hurt                                        | `js/12-actors.js`                                   | Packet hp share + billboard                      | Packet        | P1  | **done** (this stage) | packet round-trip; client bar                |
| F8  | Build wood/iron costs from web `woodCost`                      | `data/defaults.json` `build`                        | `Numbers.build` via `patch-numbers`              | exporter      | P1  | **done** (this stage) | wall wood=2                                  |
| C1  | Sword five-cut combo, no attack while blocking, no combo shake | `js/07-combat.js`                                   | `Swing` + client                                 | —             | P1  | done                  | existing tests                               |
| C2  | Block four sides, parry, counter                               | combat.md                                           | `Game.block`                                     | —             | P1  | done                  | existing                                     |
| C3  | Sprint, jump, crouch, slide, slide jump                        | `js/11-update.js`                                   | `Controls` + `Stance` + `walkSteer`              | F0            | P1  | **done** (this stage) | tell()→`Game.step` slide, jump, crouch; not Studio |
| C4  | Infection, bandage, downed, F-revive                           | combat.md                                           | `Game`                                           | F5            | P1  | done                  | existing; key remapped                       |
| C5  | Paid party revive                                              | WaveKit                                             | `Game.reviveParty`                               | —             | P1  | done                  | keep                                         |
| C6  | Wave skip carry-over                                           | later web / Roblox                                  | `Game.skip` carryBatches                         | F4            | P1  | done                  | keep                                         |
| C7  | Mage/Cleric spells from wheel                                  | `js/20-spells.js`                                   | `Magic` + SpellRadial                            | F5            | P1  | done                  | keep                                         |
| C8  | Companion AI, `~` switch, orders                               | Companion                                           | Companion, Orders                                | —             | P1  | done                  | keep                                         |
| C9  | XP bar                                                         | HUD                                                 | Hud gold XP                                      | —             | P1  | done                  | keep                                         |
| C12 | Stray rot (`strayX`/`stillT`), not chew `stillX`               | `js/11-update.js` `tickStrays`                      | `Game.stepStrays`                                | —             | P1  | **done** (this stage) | walking 13s alive; pinned 16s dead           |
| C10 | Crossbow RMB aim, manual reload                                | main clothing/combat PRs                            | `Crossbow.luau` + reload bar                     | C1            | P2  | **partial**           | luau reload numbers; not Studio aim/gesture  |
| C11 | Clothing 5-tier ladders (~70 outfits)                          | clothing-tiers on main                              | —                                                | art export    | P2  | **missing**           | —                                            |
| W1  | Zombie Field seed 7                                            | `js/04-world.js`                                    | `data/Field.luau`                                | —             | P1  | done                  | parity waves                                 |
| W2  | Other wave maps                                                | world.md                                            | —                                                | W1            | P2  | **missing**           | —                                            |
| W3  | Fog / vision                                                   | `js/11-update.js`                                   | `Look.luau` + `Weather.luau`                     | —             | P2  | **partial**           | web vision numbers; not Studio compared      |
| W4  | Night and weather                                              | world.md                                            | `Look.sky` cycle                                 | W3            | P2  | **partial**           | 90s weather cycle coded; not Studio          |
| W5  | Horde flow extra cost through forts                            | web weighted flow                                   | `Field.flow` Dijkstra + `Fort.pathCost`          | F2            | P2  | **partial**           | luau flow tests; not Studio horde pathing    |
| W6  | Gates, spikes, platforms, steps, ballista, brazier, piano      | `js/06-build.js`                                    | `BuildKinds` + `Forts.luau` panels               | F3            | P2  | **partial**           | kinds/spikes/ballista coded; not all filmed compared |
| W7  | Supply post + Mystery Chest                                    | WaveKit                                             | Props                                            | —             | P1  | done                  | keep name                                    |
| W8  | Most SFX from `sounds/`                                        | `data/Sounds.luau`                                  | stand-ins until upload                           | —             | P2  | **partial**           | README                                       |
| P1a | Playable classes: Knight, Mage, Cleric, Barbarian              | party                                               | companions                                       | —             | P1  | done                  | —                                            |
| P1b | Other classes (Musketeer, Bard, …)                             | combat.md                                           | —                                                | P1a           | P2  | **missing**           | —                                            |
| UI1 | HUD “Wave x” only, never a zombie count                        | menu / waves                                        | Hud                                              | —             | P1  | done                  | keep                                         |
| UI2 | Isometric camera                                               | client BACK CFrame                                  | `init.client.luau`                               | —             | P1  | done                  | keep                                         |
| UI3 | Party cards follow `ctrl` on `~` (emblem, bars, diamond)       | `js/14-hud.js` `drawRoster`                         | `HudView.partyCards` + `Hud.party`               | C8            | P1  | **done** (this stage) | switch tests; parked Knight keeps class      |
| UI4 | Screen hurt flash is the body you hold                         | web `ctrl`; sprite `hurtT` on the victim            | `HudView.screenFlash`                            | C8            | P1  | **done** (this stage) | parked Knight does not flash the screen      |
| UI5 | Belt Stamina, Health, thinner XP; no overlap; scales           | `js/14-hud.js` `drawHotbar`                         | `Hud.luau` belt + UIScale                        | UI1           | P1  | **done**              | slots inside the panel; wave top-right       |
| UI6 | Portraits, class loadouts, mana well, hurt card fill           | web roster + hotbar                                 | `Hud.luau` + `slot_{class}_*`                    | UI5           | P1  | **done**              | idle faces; filmed 160×58 slots              |
| UI7 | Belt XP/slot gap; compact cards; wheel tiles; any-hit card     | web roster + hotbar + radial                        | `Hud.luau` / `HudView` / `SpellWheel`            | UI6           | P1  | **done** (this stage) | 8px pad; 40/52 cards; 108×46 tiles           |
| D1  | Dungeons mode                                                  | `js` dungeon                                        | —                                                | Waves done    | P3  | **missing**           | after Waves                                  |
| X1  | Campaign, villages, story                                      | `docs/handoff/campaign.md`                          | —                                                | —             | P4  | **excluded**          | previously excluded                          |

## Recheck of earlier review (not assumed)

| Claim                               | Recheck                                                                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server trusts client HRP            | **Was true** (`place()` copied `HumanoidRootPart`). This stage: steer → `Move.advance` on server, snap HRP, do not copy client XZ.                        |
| Built walls invisible               | **Was true** (news unused). This stage: `workspace.Forts` wood boxes.                                                                                     |
| Zombies don’t damage walls          | **Was true** (`Fort.damageAt` unused; `passable` ignored forts). This stage: `Field.passable` uses `Field.solid`; chew on wind.                           |
| Skill tree 1 pt/level, Knight only  | **Was true** (`pointsPerLevel=1`, `data/Skills.luau` L-panel). This stage: `levels.tree.pointsPerLevel=3`, radial trees for knight/mage/cleric/barbarian. |
| Any player can skip                 | **Was true**. This stage: first joined player only.                                                                                                       |
| Revive/interact on E not F          | **Was true**. This stage: F help/interact, E wheel, RMB block.                                                                                            |
| Fog, night, weather                 | Still missing (P2).                                                                                                                                       |
| Enemy health bars                   | **Were missing** (Packet 8 bytes). This stage: 9th byte hp share.                                                                                         |
| Most sounds                         | Still stand-ins (P2).                                                                                                                                     |
| Other maps and classes              | Still missing (P2).                                                                                                                                       |
| Dungeons                            | Still missing (P3).                                                                                                                                       |
| Crossbow aim/reload, clothing tiers | On `origin/main` since baseline; still missing on Roblox (P2).                                                                                            |
| Skip leftovers                      | Roblox already carries (keep). Older `roblox` JS crumbled; do not regress.                                                                                |

## Licensing / policy (new assets this stage)

Walls are untextured brown parts using the web puff colour `#8a6a3a` (timber), not new character art. No new sound files. No uploaded marketplace assets. 2× filmed sprites unchanged.

## This stage vs later

Finish whole playable systems: authority, walls that exist and can be chewed, host skip, F/E keys, 3-point class trees, hurt HP bars. Next: remaining Waves (fog/night/weather, sounds, maps, classes, clothing, crossbow), then Dungeons. Campaign stays excluded.
