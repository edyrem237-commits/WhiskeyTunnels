# Original sounds — Studio upload (do not publish)

Roblox only plays audio that exists as an asset in the place. This run **does not upload** anything and **does not publish**. The mapping is ready; Anthony (or whoever has Studio) does this once locally.

## What to upload

Every `files` entry in `roblox/game/src/shared/data/Sounds.luau` (generated from `data/sounds.json` by `node tools/roblox-game.js`). That is **131 sound ids** and **370 mp3 files** under `sounds/` in this repo.

Client loader: `roblox/game/src/client/Sounds.luau`. It scans `SoundService`, `ReplicatedStorage`, and `workspace` for `Sound` instances, matches names by stripping `.mp3` and non-alphanumeric characters (`swing-1` matches `swing-1.mp3` / `Swing-1`), and uses that `SoundId`. Missing files keep a Roblox built-in stand-in. After a successful upload, stand-ins are unused for those ids.

## Exact Studio steps (local, unpublished)

1. Open the zipped `SpiritTunnels.rbxl` in Roblox Studio. Do **not** publish the experience.
2. Experience Settings → Security: **Allow Mesh / Image APIs** already required for EditableImage. No extra audio permission beyond uploading audio.
3. **View → Asset Manager → Bulk Import**.
4. Select every file listed below from the repo folder `sounds/` (they are `sounds/<name>.mp3`). Import into this place, not the toolbox.
5. For each imported audio, insert a `Sound` under **SoundService** (folder `Original` is fine).
6. Name each Sound **exactly** the `files` stem from Sounds.luau (example: `swing-1`, `musket_shot-2`, `glyph_light-1`). No `.mp3` suffix needed; the loader strips it.
7. Set `Sound.SoundId` to the imported `rbxassetid://…`. Leave Volume/PlaybackSpeed at default; the loader sets those at play time from Sounds.luau (`volume`, `vary`, `gap`).
8. Play a Waves round and a Dungeons floor in Studio. If you still hear a stand-in (plastic footsteps, `switch.wav`, `electronicpingshort.wav`), that file’s Sound name did not match `plain(file)` — rename it to the stem in the table.
9. Save the place. Still do **not** publish.

## Mapping (id → files in `sounds/`)

| Id                      | Files (each is `sounds/<name>.mp3`)                                                 |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `swing`                 | `swing-1`, `swing-2`, `swing-3`, `swing-4`                                          |
| `hit_flesh`             | `hit_flesh-1`, `hit_flesh-2`, `hit_flesh-3`, `hit_flesh-4`, `hit_flesh-5`           |
| `hit_bone`              | `hit_bone-1`, `hit_bone-2`, `hit_bone-3`, `hit_bone-4`, `hit_bone-5`                |
| `block`                 | `block-1`, `block-2`, `block-3`, `block-4`, `block-5`                               |
| `parry`                 | `parry-1`, `parry-2`, `parry-3`                                                     |
| `hurt`                  | `hurt-1`, `hurt-2`, `hurt-3`, `hurt-4`                                              |
| `enemy_death`           | `enemy_death-1`, `enemy_death-2`, `enemy_death-3`                                   |
| `member_fall`           | `member_fall-1`, `member_fall-2`, `member_fall-3`                                   |
| `step_grass`            | `step_grass-1`, `step_grass-2`, `step_grass-3`, `step_grass-4`, `step_grass-5`      |
| `step_stone`            | `step_stone-1`, `step_stone-2`, `step_stone-3`, `step_stone-4`, `step_stone-5`      |
| `draw_weapon`           | `draw_weapon-1`, `draw_weapon-2`, `draw_weapon-3`                                   |
| `ready_item`            | `ready_item-1`, `ready_item-2`, `ready_item-3`                                      |
| `winded`                | `winded-1`, `winded-2`, `winded-3`                                                  |
| `cast_fire`             | `cast_fire-1`, `cast_fire-2`, `cast_fire-3`                                         |
| `flame_ignite`          | `flame_ignite-1`, `flame_ignite-2`, `flame_ignite-3`                                |
| `ice_freeze`            | `ice_freeze-1`, `ice_freeze-2`, `ice_freeze-3`                                      |
| `ice_thaw`              | `ice_thaw-1`, `ice_thaw-2`, `ice_thaw-3`                                            |
| `hose_spray`            | `hose_spray-1`, `hose_spray-2`, `hose_spray-3`                                      |
| `flame_roar`            | `flame_roar-1`, `flame_roar-2`, `flame_roar-3`                                      |
| `whip_crack`            | `whip_crack-1`, `whip_crack-2`, `whip_crack-3`                                      |
| `cast_water`            | `cast_water-1`, `cast_water-2`, `cast_water-3`                                      |
| `cast_air`              | `cast_air-1`, `cast_air-2`, `cast_air-3`                                            |
| `cast_earth`            | `cast_earth-1`, `cast_earth-2`, `cast_earth-3`                                      |
| `fireball_boom`         | `fireball_boom-1`, `fireball_boom-2`, `fireball_boom-3`                             |
| `firewall`              | `firewall-1`                                                                        |
| `glyph_draw`            | `glyph_draw-1`, `glyph_draw-2`, `glyph_draw-3`                                      |
| `glyph_light`           | `glyph_light-1`, `glyph_light-2`, `glyph_light-3`                                   |
| `glyph_dark`            | `glyph_dark-1`, `glyph_dark-2`, `glyph_dark-3`                                      |
| `clerical`              | `clerical-1`, `clerical-2`, `clerical-3`                                            |
| `burst_tick`            | `burst_tick-1`, `burst_tick-2`, `burst_tick-3`                                      |
| `burst_miss`            | `burst_miss-1`, `burst_miss-2`, `burst_miss-3`                                      |
| `no_mana`               | `no_mana-1`, `no_mana-2`, `no_mana-3`                                               |
| `enemy_windup`          | `enemy_windup-1`, `enemy_windup-2`, `enemy_windup-3`                                |
| `arrow_shot`            | `arrow_shot-1`, `arrow_shot-2`, `arrow_shot-3`                                      |
| `mage_bolt`             | `mage_bolt-1`, `mage_bolt-2`, `mage_bolt-3`                                         |
| `zombie_groan`          | `zombie_groan-1`, `zombie_groan-2`, `zombie_groan-3`, `zombie_groan-4`              |
| `zombie_attack`         | `zombie_attack-1`, `zombie_attack-2`, `zombie_attack-3`                             |
| `zombie_death`          | `zombie_death-1`, `zombie_death-2`, `zombie_death-3`                                |
| `skeleton_rattle`       | `skeleton_rattle-1`, `skeleton_rattle-2`, `skeleton_rattle-3`                       |
| `horde_near`            | `horde_near-1`                                                                      |
| `horde_far`             | `horde_far-1`                                                                       |
| `chop`                  | `chop-1`, `chop-2`, `chop-3`                                                        |
| `tree_fall`             | `tree_fall-1`, `tree_fall-2`, `tree_fall-3`                                         |
| `plant`                 | `plant-1`, `plant-2`, `plant-3`                                                     |
| `build_place`           | `build_place-1`, `build_place-2`, `build_place-3`                                   |
| `build_remove`          | `build_remove-1`, `build_remove-2`, `build_remove-3`                                |
| `build_denied`          | `build_denied-1`, `build_denied-2`, `build_denied-3`                                |
| `fort_hit`              | `fort_hit-1`, `fort_hit-2`, `fort_hit-3`                                            |
| `fort_break`            | `fort_break-1`, `fort_break-2`, `fort_break-3`                                      |
| `ballista`              | `ballista-1`, `ballista-2`, `ballista-3`                                            |
| `container_open`        | `container_open-1`, `container_open-2`, `container_open-3`                          |
| `heal_item`             | `heal_item-1`, `heal_item-2`, `heal_item-3`                                         |
| `descend`               | `descend-1`, `descend-2`, `descend-3`                                               |
| `wave_start`            | `wave_start-1`                                                                      |
| `wave_clear`            | `wave_clear-1`                                                                      |
| `level_up`              | `level_up-1`                                                                        |
| `ui_click`              | `ui_click-1`                                                                        |
| `ui_hover`              | `ui_hover-1`, `ui_hover-2`, `ui_hover-3`                                            |
| `ui_open`               | `ui_open-1`                                                                         |
| `ui_close`              | `ui_close-1`                                                                        |
| `ui_denied`             | `ui_denied-1`, `ui_denied-2`, `ui_denied-3`                                         |
| `inv_pick`              | `inv_pick-1`, `inv_pick-2`, `inv_pick-3`                                            |
| `inv_place`             | `inv_place-1`, `inv_place-2`, `inv_place-3`                                         |
| `amb_surface`           | `amb_surface-1`                                                                     |
| `amb_dungeon`           | `amb_dungeon-1`                                                                     |
| `amb_bird`              | `amb_bird-1`, `amb_bird-2`, `amb_bird-3`, `amb_bird-4`                              |
| `amb_crow`              | `amb_crow-1`, `amb_crow-2`, `amb_crow-3`                                            |
| `amb_owl`               | `amb_owl-1`, `amb_owl-2`, `amb_owl-3`                                               |
| `amb_wolf`              | `amb_wolf-1`, `amb_wolf-2`, `amb_wolf-3`                                            |
| `amb_leaves`            | `amb_leaves-1`, `amb_leaves-2`, `amb_leaves-3`                                      |
| `amb_drip`              | `amb_drip-1`, `amb_drip-2`, `amb_drip-3`                                            |
| `amb_rumble`            | `amb_rumble-1`, `amb_rumble-2`, `amb_rumble-3`                                      |
| `amb_creak`             | `amb_creak-1`, `amb_creak-2`, `amb_creak-3`                                         |
| `musket_shot`           | `musket_shot-1`, `musket_shot-2`, `musket_shot-3`, `musket_shot-4`                  |
| `coin`                  | `coin-1`, `coin-2`, `coin-3`                                                        |
| `musket_cock`           | `musket_cock-1`, `musket_cock-2`                                                    |
| `musket_snap`           | `musket_snap-1`, `musket_snap-2`                                                    |
| `powder_pour`           | `powder_pour-1`, `powder_pour-2`, `powder_pour-3`                                   |
| `ramrod`                | `ramrod-1`, `ramrod-2`, `ramrod-3`                                                  |
| `swing_sword`           | `swing_sword-1`, `swing_sword-2`, `swing_sword-3`, `swing_sword-4`, `swing_sword-5` |
| `swing_dagger`          | `swing_dagger-1`, `swing_dagger-2`, `swing_dagger-3`, `swing_dagger-4`              |
| `swing_axe`             | `swing_axe-1`, `swing_axe-2`, `swing_axe-3`                                         |
| `swing_mace`            | `swing_mace-1`, `swing_mace-2`, `swing_mace-3`                                      |
| `swing_bayonet`         | `swing_bayonet-1`, `swing_bayonet-2`, `swing_bayonet-3`                             |
| `swing_staff`           | `swing_staff-1`, `swing_staff-2`, `swing_staff-3`                                   |
| `swing_book`            | `swing_book-1`, `swing_book-2`, `swing_book-3`                                      |
| `bow_shot`              | `bow_shot-1`, `bow_shot-2`, `bow_shot-3`, `bow_shot-4`, `bow_shot-5`                |
| `step_water`            | `step_water-1`, `step_water-2`, `step_water-3`, `step_water-4`, `step_water-5`      |
| `step_wood`             | `step_wood-1`, `step_wood-2`, `step_wood-3`, `step_wood-4`, `step_wood-5`           |
| `step_snow`             | `step_snow-1`, `step_snow-2`, `step_snow-3`, `step_snow-4`, `step_snow-5`           |
| `step_sand`             | `step_sand-1`, `step_sand-2`, `step_sand-3`, `step_sand-4`, `step_sand-5`           |
| `step_dirt`             | `step_dirt-1`, `step_dirt-2`, `step_dirt-3`, `step_dirt-4`, `step_dirt-5`           |
| `step_ash`              | `step_ash-1`, `step_ash-2`, `step_ash-3`, `step_ash-4`, `step_ash-5`                |
| `step_rubble`           | `step_rubble-1`, `step_rubble-2`, `step_rubble-3`, `step_rubble-4`, `step_rubble-5` |
| `rustle_grass`          | `rustle_grass-1`, `rustle_grass-2`, `rustle_grass-3`, `rustle_grass-4`              |
| `rustle_grass_crouch`   | `rustle_grass_crouch-1`, `rustle_grass_crouch-2`, `rustle_grass_crouch-3`           |
| `rustle_tall`           | `rustle_tall-1`, `rustle_tall-2`, `rustle_tall-3`, `rustle_tall-4`                  |
| `rustle_tall_crouch`    | `rustle_tall_crouch-1`, `rustle_tall_crouch-2`, `rustle_tall_crouch-3`              |
| `rustle_wheat`          | `rustle_wheat-1`, `rustle_wheat-2`, `rustle_wheat-3`, `rustle_wheat-4`              |
| `rustle_wheat_crouch`   | `rustle_wheat_crouch-1`, `rustle_wheat_crouch-2`, `rustle_wheat_crouch-3`           |
| `rustle_flowers`        | `rustle_flowers-1`, `rustle_flowers-2`, `rustle_flowers-3`, `rustle_flowers-4`      |
| `rustle_flowers_crouch` | `rustle_flowers_crouch-1`, `rustle_flowers_crouch-2`, `rustle_flowers_crouch-3`     |
| `rustle_leaves`         | `rustle_leaves-1`, `rustle_leaves-2`, `rustle_leaves-3`, `rustle_leaves-4`          |
| `rustle_leaves_crouch`  | `rustle_leaves_crouch-1`, `rustle_leaves_crouch-2`, `rustle_leaves_crouch-3`        |
| `rustle_needles`        | `rustle_needles-1`, `rustle_needles-2`, `rustle_needles-3`, `rustle_needles-4`      |
| `rustle_needles_crouch` | `rustle_needles_crouch-1`, `rustle_needles_crouch-2`, `rustle_needles_crouch-3`     |
| `splash_in`             | `splash_in-1`, `splash_in-2`, `splash_in-3`                                         |
| `jump`                  | `jump-1`, `jump-2`, `jump-3`, `jump-4`                                              |
| `land`                  | `land-1`, `land-2`, `land-3`, `land-4`                                              |
| `land_water`            | `land_water-1`, `land_water-2`, `land_water-3`                                      |
| `slide`                 | `slide-1`, `slide-2`, `slide-3`                                                     |
| `cast_lightning`        | `cast_lightning-1`, `cast_lightning-2`, `cast_lightning-3`                          |
| `guard_break`           | `guard_break-1`, `guard_break-2`, `guard_break-3`                                   |
| `knock`                 | `knock-1`, `knock-2`                                                                |
| `weather_rain`          | `weather_rain-1`                                                                    |
| `weather_wind`          | `weather_wind-1`                                                                    |
| `thunder`               | `thunder-1`, `thunder-2`, `thunder-3`                                               |
| `thunder_muffled`       | `thunder_muffled-1`, `thunder_muffled-2`                                            |
| `page_turn`             | `page_turn-1`, `page_turn-2`, `page_turn-3`, `page_turn-4`                          |
| `music_menu`            | `music_menu-1` (**upload this for the main menu track**; 1.6 MB, loops, Music bus)  |

## Not this step

- Do not upload marketplace audio. Use only `sounds/` from this repo.
- Do not change `Sounds.luau` by hand; regenerate with `node tools/roblox-game.js` / `patch-numbers`.
- Do not publish to Roblox.
