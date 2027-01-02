# Spirit Tunnels (Roblox) — version notes

Internal changelog for the Roblox build. The web game’s public `versionNotes` in `js/17-menu.js` are updated on web branches only. This file is the Roblox home/personal list; nothing here is public until a release.

## 2027-01-02 — Menu-picked Mage can cast

A Mage picked on the menu now opens the spell wheel, casts, draws glyphs and gets mana back. A Mage's wheel no longer takes clerical spells. Two test faults behind random test failures are fixed (a dead zombie put back into wave 1, and a stray pinch of powder); neither was in the game.

- **Tests:** `luau --codegen test.luau`, `node tools/check-roblox-data.js`, `node tools/roblox-parity.js`. Not checked in Studio.

## 2027-01-02 Cleric and Nun paths

- Companion Clerics learn Zeal, Bulwark and Mercy, and Nuns Mercy, Supplication and Grace, as they level, with the web's numbers.

**Suggested web `versionNotes` line (do not commit on this branch):** `['Roblox: Cleric and Nun paths', 'Clerics and Nuns learn their path skills in Roblox Zombie Waves.', ['Classes', 'Class skills added.']]`

## 2027-01-02 Ranger skills

- Companion Rangers learn the web's Deadeye, Warden and Volley skills as they level, for the starter shortbow. Arrow Rain replaces Mark Target once learned.
- A Ranger you control: Q is Heartseeker, Y is Kick Off, E rains arrows on the toughest foe ahead.
- Differs from the web: Steady Draw does not slow walking, and Arrow Rain is not placed with the cursor.

**Suggested web `versionNotes` line (do not commit on this branch):** `['Roblox: Ranger skills', 'Rangers learn the web\'s shortbow skills in Roblox Zombie Waves.', ['Classes', 'Class skills added.']]`

## 2027-01-02 Points as on the web

- Levels give a path point at 3, 5, 8, 10, 13, 15, 18 and 20 and a perk point otherwise. The Mage also gets spell points.
- The old three-points-a-level radial tree is gone. The spell page sells only spells, and the Mage starts with Firebolt alone.
- Companion Mages know only the spells their level has bought.
- Knight path skills cost path points, and the Knightly Oath is free.

**Suggested web `versionNotes` line (do not commit on this branch):** `['Roblox: points as on the web', 'Path, perk and spell points replace the old skill tree; companion Mages learn spells by level.', ['Progression', 'Progression changes.']]`

## 2027-01-02 — Second playtest faults

Fixed the `Fog is locked` errors after Start the Waves (fog reused parts that had been destroyed), heads missing when a figure faces away, and an error on every spawn (the avatar hider read a member a Humanoid does not have).

- **Tests:** `luau --codegen test.luau -a quick`, `node tools/check-roblox-data.js`. Not checked in Studio.

## 2027-01-02 (cz) — Mage spells match the web

Firebolt, Fireball, Flamethrower, Firewall, Stream, Freeze and Lightning use the web's mana, cooldowns, damage and targets. Firebolt passes through 1, 2 then 4 enemies by tier, 25% less each time; Fireball flies through what it kills; Flamethrower pours for 4 seconds and takes 20 to come back; Firewall is drawn under the cursor while held (8 tiles, one wall, 18 seconds); Lightning and Freeze run only through water that touches, and fire thaws the frozen. The wheel holds one special spell from level 5 and two from level 9, and they cannot be swapped with enemies near. The Mage companion casts Lightning too and saves specials for crowds and bosses.

Not yet like the web: water flies instantly (no travel time for Stream), water and ice are whole tiles, frozen ground is not slippery, and there is no ice, lightning-bolt, bigger-fireball or wheel-countdown picture.

- **Tests:** `luau --codegen test.luau`, `node tools/check-roblox-data.js`, `node tools/roblox-parity.js`. Not checked in Studio. Spell numbers refresh with `node tools/roblox-game.js patch-numbers`.

## 2027-01-02 (cy) — Zombie Waves rules match the web

XP is shared by whoever takes part in a round. Skipping a wave has the web's safeguards (hold N, everyone holding in co-op, no skip with someone down, and so on), and a skipped wave pays once all of it is dead. Bombers leak powder that fire lights and water washes away, and their kegs break forts and go for walls that shield the party. The last tenth of a wave is marked. No infection in the warm-up, a break does more against it with no healer, bigger parties meet tougher zombies and earn more, wave 1 is 60 for any party, the first revive costs 100, and a wipe ends the run. Companions guard later and casters back away.

Different from the web, because Roblox can't draw it the same way: a marked zombie is tinted red with a marker above scenery, not a flat red outline; powder is drawn as plain dark grains and the existing ground-fire picture.

- **Tests:** `luau --codegen test.luau` (all), `node tools/check-roblox-data.js`, `node tools/roblox-parity.js`. Not checked in Studio.

## 2027-01-02 (cx) — Screen errors

Fixed the error that repeated on every dark frame (and stopped the rest of that frame drawing), the crash on damage of 10 or more (the 2–5 digit hit and hurt pictures are filmed again, `node tools/roblox-game.js screen-missing`), and a missing picture can no longer crash a number or a tree. Ranger, Engineer and Bard have their own emblems, emblems no longer cover class names, subclasses go by their own names, F4 lists Firebolt and Flamethrower by name, "+0" no longer pops up, and the main menu no longer reads two names before they exist.

- **Tests:** `node tools/check-roblox-data.js` now fails on a name used before it is declared; `test.luau -a quick` checks every number and emblem picture. Not checked in Studio.

## 2027-01-02 (cw) — Combat numbers match the web

Barbarian, Engineer and Carpenter melee, the 3-cut greataxe, sword/axe/mace target caps, musket pierce, the late Zombie Waves help, companion level stats, and Smite's numbers now follow the web game. A player's bow and crossbow no longer pass through one extra zombie.

- **Tests:** `luau --codegen test.luau -a quick`, `node tools/check-roblox-data.js`, `node tools/roblox-parity.js`. Not checked in Studio.

## 2027-01-02 (cv) — F4 dev kit locked

Any player could turn on god mode or All spells. The server now honors the F4 kit only in Studio or for the game's owner (the creating account, or rank 255 in a creating group), and the panel opens only for them.

- **Tests:** `luau --codegen test.luau -a quick` (who is allowed and refused). Not checked in Studio.

## 2026-12-31 (cu) — Knight swings land; F3 combat log

Studio swings always missed, even standing still, because `FireServer("attack", nil, face, slot)` is a Roblox RemoteEvent: everything after the first nil is dropped, so the server never got facing or the aimed zombie and `cut` used spawn face. Attack/strike/ability now send MoveSeq in that slot. `cut` rewinds party and horde poses to that seq for ~200 ms (no double hits). F3 lists the last ~20 hurt/hit/miss/refuse lines with kind + source (bite slot, infect, fire, blast, trap, companion). Companion overlap uses the web crowd hash (both halves) and the client predicts the held body's half. A refused swing (`winded`) rolls back the local combo. Enemies in melee still draw when unlit. Web: mage/ground fire does hurt the player; bite ties prefer the Knight. Phantom belt HP with no fire/bomber is unseen bites and infection — both now show in F3. Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (Act packing miss vs hit, 8-tick delayed walk-in, rewind, 3-companion clump, refuse rollback, companion bite does not flash the Knight, infection log, draw melee, party shove). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-31 (ct) — Draw-layer parity and sprite identity

Studio kept showing swapped sprites (zombies as pines, hair in the sword slot, knight film on forts) because pooled parts recycled UV without an owner, and missing pics fell back to `idle_0`. Every panel now carries owner kind + cell; `give` parks first; `show` refuses a picture whose family does not match the owner. Dolls paint through the same kind-keyed `DrawPool.apply` the CLI tests use, so Load pre-warm / BulkMoveTo still hit those rules. Trees gather `Field.isTree` tiles (web `map[i]===2`), not forts. Web Playwright golden (`tools/roblox-draw-golden.js`, 912 cases) compared to live `Doll.plan` + pool: 57 quick cases match kind/order/cell/flip. Old give/`idle_0` path still reports 8 swap bugs; the live path is clean after spawn/kill/stream/`~`/weapon swap. Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (sprite-identity sequence through DrawPool; 57 golden dolls; Field.isTree occupancy). `node tools/check-roblox-data.js`.
- **Sizes:** no new packed pictures. Golden fixture is tool-written (`DrawGolden.luau`).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-31 (cs) — Load pre-warm, pooled sprites, fewer mid-fight hitches

Anthony's F3 on the 87 MB place showed ~53 fps, 18.8 ms, and 8 hitches in 0.5 s. Sheet UV looked up WaitForChild once per atlas cell (~19k), DyeRun still stepped a sheet during play, and zombie/tree/FX/HP-bar pools grew with Instance.new in the horde.

Play's Load wait now finishes the active party's idle doll cells, T2+ dye jobs, and pre-sized sprite/fog/tree/FX/HP-bar/tell pools (wave maxAlive 250 plus bodies, dolls, effects, trees, forts). Sheet size is cached per unique sheet. Per-frame: BulkMoveTo for world panels, fog, and dust; skip Size/UV/Color when the same cell is already showing; park zombies outside vision; no mid-fight sheet unpack, dye, or pool mint on the Load budget. What is drawn (cells, order, size, position) is unchanged; movement feel is unchanged.

Luau `PerfBench` prints F3 section ms (sim dye party vis zom fx flush hud) for a 250-zombie wave-20 scene, naive vs Load-warmed.

- **Tests:** `luau --codegen test.luau -a quick` (SheetSize unique vs naive, WarmPool grow vs fill, OutfitDiff.finish/pending, PlayStart.dollPics/poolNeed, PerfBench 8 sections). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures. Place stays under 100 MB. Uploading sheets as Roblox image assets (Assets scope) is still the way to drop unpack+EditableImage from Load; not done here (API key lacks that scope).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-31 (cr) — Wandering Mage rear hair over the face

Anthony's Studio shot of `c68a78c` showed the default Female Wandering Mage (slot-1 `f_long` class-film tail) facing the camera with a brown hair slab covering the face.

Kind-keyed pooling creates `tail` only after a N/NW/NE → S/SW/SE turn, so that 188×270 rear-hair part was a later sibling than skin/eyes. Billboard depths of 0.012 studs lost to the cell's AABB, and `back = headView or bodyView` could still stamp `rear-tail` on a front coat. Head now stays on the same hemisphere as the body (`nearestFront` when the body faces SE/S/SW; web `back = j > 4`), unused rear-tail parks, shown parts restack in painter order, and layer Z is 0.08. Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (every party class × hair sample: front views have a face and never draw a back-dir / rear-tail cell above it; leftover north state then south; ~ mage→knight). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement. Simulated Mage 8-dir contact: `dump-mage-contact.luau`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cq) — Hair-as-sword, Wave 1 chase, paper-doll polish

Anthony's Studio play of `bef0f01` (`SpiritTunnels-dec30-v5.rbxl`) showed a hair sprite in the sword slot, zombies ignoring the PC, and paper dolls that needed a pass on all 8 facings.

`doll_weapon_sword_0` is a 730×255 crop of foe sheet 35; `WeaponPose.resolvePic` used to fall back to that `_0` cell, and class-film `doll_*_weapon` stills (oy ≈ −178) could replace a missing 2D blade. Overlay panels were pooled by plan index, so a hair layer on shared sheet 113 could keep UV/ImageContent when the slot became the sword; `showDoll` skipped UV when the pic name matched and `park` only hid the current sheet. Weapon layers now bind by kind, `picOk` refuses hair names and oversized/`_0` foe crops, every show writes UV and hides leftover decals, and Play pre-warms the party's 2D weapon sheets.

The client predictor started at `Field.size/2` and map news never `plantRoot`s, so after Play the Humanoid sat at map centre while the sim party (and the horde) used `Field.home`. `sendHorde` also scanned around the parked Knight after `~`. Map/delve/Play now snap the held body to home, the horde packet is around `pilotOf`, and wave spawns set `aggro=true` like web `spawnZombieEdge` (chase still has no aggro gate — movement feel unchanged). HideAvatar also turns off collision on the 0.05-scale dummy so it cannot snag the predictor.

Doll painter order is unchanged (weapon-back, body, weapon-front; N/NW/NE vs S still follow `WeaponPose.behind`). Kind-keyed parking stops stray/swapped sprites when turning, attacking, or switching class. ImageLabels use Pixelated resample. A simulated contact sheet (`dump-doll-contact.luau`) shows 8-dir idle/walk plus a sword swing.

- **Tests:** `luau --codegen test.luau -a quick` (weapon layers never a hair pic/cell; Wave 1 zombies target and close on the PC, including after `~`; 8-dir painter order). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cp) — Play sheet load crash (`attempt to call a nil value`)

Anthony's Studio play of `e36c552` (includes `a09e0b8` Play pre-warm) crashed on Play: `The art could not load. (Players.Remedy237.PlayerScripts.Client.Panels:111: attempt...)`. Boot still worked.

Lua does not hoist `local function`. `Panels.loadSheets` at line 111 called `loadList`, but `local function loadList` was declared later (line 145), so Play looked up a nil global. Boot used `loadMode`, which sat after `loadList`, so it never hit that path. `loadList` also unpacked with raw `loadSheet`, skipping the in-flight lock.

Unpack/ensure/loadList now live in shared `SheetLoad`; Panels binds the Roblox loader and delegates. Empty lists, failed unpacks, and overlapping Play / map / creator loads go through the same lock. `dress()` no longer indexes a removed `sheets` table. Character Creator retries the looks catalog if that unpack fails. Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (SheetLoad ensure/cache, loadList via ensure, in-flight coroutine lock, Play warmModes + party look sheets). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (co) — Spell wheel matches the web radial

Anthony asked for the Roblox radial spell UI to match web. The old wheel used a 176 px ring, 28×28 icons on 108×46 tiles (labels cramped), a rectangle hub, hardcoded names/colours, no spell list, and no UIScale. E while it was open was ignored, and GameProcessed clicks never landed.

The wheel is now web's 158 desktop ring (196×112 on a tall phone), 108×46 charcoal tiles with a 4 px element strip, centred name + mana line, no icons, gothic peak hub ("Spell list" / hovered name / "CHOOSE THE 8"), and the same hover wedges (dead zone 46). Hover ivory+ink, current spell a 2 px stroke. Centre or empty slot or right-click opens the category list (Fire/Water/Air/Earth for a mage, Clerical for a cleric) with drag-to-place, right-click clear, and the last spell staying. UIScale is Hud's 0.65–1.35 so a phone stays legible. E tap leaves it open; E again closes without picking; hold-point-release picks if the cursor moved. Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (158 radius, no tile overlap, scale 0.65/1.35, list rows, place/takeOff, Game.placeSpell). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cn) — Back-facing eyes, Play pre-warm, F3 hitch sections

Anthony's Studio play of `09b7778` showed gigantic stretched cartoon eyes on N/NW/NE, match-start stutters under 10 FPS, and F3 `hitch 8 in 0.5s` with SNAP keep (pure client CPU/GPU, no movement tug).

Gaze toward the mouse (often the camera) pulled `headView` onto SE while the body stayed N/NW/NE. Front-eye cells then stamped across the back of the hair. Head stays on a back cell whenever the body faces away; web `face()` `i > 4` also skips eyes/brows/mouth; `Looks.pic` no longer falls back to view 0 for those parts on dirs 5–7. Overlay layers park instead of resizing to `idle_0`. Packed N/NE skins that reuse the S/SE face cell are not drawn on back views.

Play no longer `task.spawn`s the 150-hairstyle `looks` catalog (or carpenter) after Wave 1 starts. The Load button stays boot/menu only. Clicking Play waits behind the overlay — with stage % and `task.wait()` — until the active mode's sheets plus the four party members' looks (and carpenter only if that class is in the party) are ready. Sheet `ensure` has an in-flight lock so rapid clicks cannot double-unpack. The full hair catalog unpacks when Character Creator opens. DyeRun no longer steps once outfits are ready; zombie HP bars skip redundant Size writes. F3 prints per-section ms/frame (`sim dye party vis zom fx flush hud`). Movement feel unchanged.

- **Tests:** `luau --codegen test.luau -a quick` (no eyes/brows/mouth on N/NW/NE even with south gaze; lookPic nil on back dirs; warmModes skips `looks`; carpenter pack only when in party). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cm) — Studio floor, party scale, topbar inset

Anthony's Studio play of `35a2e3f` showed outfit mosaics on every grass tile and pine, party dolls 2–3× the zombies with bald back-facing heads, and the party list under Roblox's menu/chat buttons. Local 2D dump-review never bound `Texture` or measured Billboard studs, so none of that fired.

`Atlas.grounds` 13–16 were ~1000×800 sprite sheets (squeeze copied the wrong pixels after boot pack grew). `paintGround` tiles the whole image at 8 world-tiles, so each tile showed one outfit. Grounds are 256×256 Wang sheets again; Texture is refused if the sheet is not 256×256 or holds `Atlas.pics`. Trees no longer fall back to `idle_0`.

Paper dolls used film `STUDS_PER_PIXEL` on the 192-px canvas (head at art y=86 → ~11 studs) while zombies are ~5.5. `ArtScale.dollWorld` maps that canvas to 30/24 of a zombie. Back views with a missing custom-hair cell fall back to class hair. HideAvatar also covers SpecialMesh / clothing.

Party cards used `GetGuiInset` in pre-`UIScale` pixels (`0.65×66 = 43` px under the 58 px topbar). `HudView.partyTop(inset, guiScale)` divides by scale. The `<` `v` `^` squares are the web wind-up / cursor DIRSYM boxes, not debug.

- **Tests:** `luau --codegen test.luau -a quick` (ground 256×256, no pics on those sheets, doll coat vs zombie studs, back hair, partyTop at UIScale 0.65). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` movement.
- **Sizes:** four 256×256 ground sheets replaced the corrupt sprite-sheet copies.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cl) — Hill spawns stand on the floor so the horde arrives

Web `placeZombieEdge` sets `z.z = elevAt(x, y)`. Roblox `spawnAt` used `z = 0`, so a spawn on a hill sat inside the floor (`Field.collides`: `fz > z + WALK_STEP`), never walked, and stuck-rotted after 12s. Seed 1 before the fix: wave sizes matched web (190/285/380/285/523, 28+54+23 runners), but 364 of 1663 stuck-rotted (~22%), 1299 kills vs web 1660, dieWave 4.40 vs 2.70, retreats 1.30 vs 3.60. Spawn height is now `Field.floorZ`; `moveBody` also snaps a body up if it is already 0.05 below the floor. Soak `startRun` loads `WaveLand(seed)` like web `waves-1`. Movement traces unchanged.

After the fix, seed 1 kite vs web `593edb72`: both clear wave 5, 1663 vs 1660 kills, rot 0 vs 3. Per wave spawn/die (rbx): w1 190z/190, w2 257z+28 runner/285, w3 326z+54 runner/380, w4 285z/285, w5 500z+23 runner/523. Web TRACE census is 196/282/380/287/518 spawned (leftover carry in the wrap). Seeds 1, 3, and 4 were easier on Roblox because those hill zombies never arrived, not damage cadence, targeting, or cleric heal/retreat. Web 900s cap on wave 1 (this run seeds 1 and 7; earlier 5–7) is the kite parking 4 tiles from a leftover (inside `STRAY_PARTY` 16), so lonely rot never fires — harness, not Roblox.

10-seed mean±SE (web then rbx): dieWave 1.80±0.53 vs 3.50±0.58; kills 375±158 vs 1033±220; potions 0.60±0.16 vs 0.90±0.10; revives 0 vs 0.30±0.15; retreats 2.90±0.48 vs 3.40±0.52 (inside 1 SE); seconds 390±128 vs 543±111 (inside 1 SE). Retreats now match; remaining dieWave/kills is who dies on wave 1 (web leftover cap vs rbx still clearing).

- **Not this stage:** Studio play. Drawing, menu, Knight combat. Small knight crowding from (ci) left as-is.
- **Tests:** `luau --codegen test.luau -a quick` (spawn z matches floorZ; spawn ring has a hill). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` walk/slide/slideJump. 10-seed `--waves5` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (ck) — Wave 1–5 kite soak; downed lastBy still scores; corpses do not block a lift

Stand and all-AI both wiped on wave 1, so waves 2–5 were never compared. The held Knight now uses the same kite script on both sides (hold ~4 tiles from the nearest zombie, orbit the pack, cut in reach), no 45s warmup, 60 Hz. 10 seeds vs web `593edb72` reach later waves on both sides.

Revive counting is the lifter tally (`addTally(by,'revives')` / `helper.revives`), not “someone left the party” vs “someone stood up”. A corpse next to the helper no longer blocks `aiRevive` (web `ents` `hp>0`). A downed lastBy still gets the kill (`onPartyKill` tallies before the hp≤0 return). Movement feel unchanged.

10-seed mean±SE (web then rbx): dieWave 2.70±0.63 vs 4.40±0.43; kills 777±228 vs 1068±136; potions 0.60±0.16 vs 0.40±0.16 (inside 1 SE); revives 0 vs 0.30±0.21; retreats 3.60±0.88 vs 1.30±0.52; seconds 621±110 vs 585±64 (inside 1 SE). TRACE seed 1: web potion 16 vs rbx 1 was party-index counting when downed left `party`; identity-stable inv shrink is 1 vs 0 on that seed. Remaining dieWave/kills/retreats/revives gaps are who lives long enough to fight, not a second counting bug.

- **Not this stage:** Studio play. Drawing, menu, Knight combat. Small knight crowding from (ci) left as-is.
- **Tests:** `luau --codegen test.luau -a quick` (corpse does not block a lift; downed lastBy still scores). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` walk/slide/slideJump. 10-seed `--waves5` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cj) — Platforms lift the floor; bowman is a crossbow

Web platforms and steps (`build.platform.rise` 1, `steps.rise` 0.5) raise `floorZAt`, so anyone on a finished platform is `perched` (z > 0.9 and rise ≥ 1). Shooters and casters climb with you by the steps (`formZ` 0.55), hold their place, and come down the same way; shots pass over a wall (`shotOver`: z > base+1.3, or z0 ≥ base+1.4 from within 2.5 tiles); zombies cannot reach (`heightGap` 0.7). Roblox `Field.elev` was terrain only, so z never rose and none of that ran. Floor is now terrain plus `Fort.rise`, numbers from `build.perch` through the data tool.

Bowman shots/min (46.9 vs 20.0) was the soak parenting Bowman to Ranger, so web used a shortbow (1 s). Bowman is the Knight's alternate and starts with a crossbow (`alternateItems`). One 20 s trace after that: both fire a crossbow every 2.6 s (7 shots, 21/min). Reload and draw already matched; not ported.

Wave 1–5, 10 seeds, stand, knight held, vs web `593edb72`: both die on wave 1. Outside 1 SE: kills 128 vs 92, potions 3.0 vs 0.9, retreats 5.9 vs 3.9, duration 38 s vs 49 s. Roblox counts 3 companion lifts every seed; web 0 (the dead leave the party). Small knight crowding from (ci) left as-is.

- **Not this stage:** Studio play. Drawing, menu, Knight combat. Stand wipes on wave 1, so waves 2–5 were not reached.
- **Tests:** `luau --codegen test.luau -a quick` (walk onto steps then platform; side-step blocked; shotOver from the platform). `node tools/check-roblox-data.js`. Bowman trace and 10-seed `--waves5` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (ci) — Horde paths pay for water and diagonals

Web `flowCost` (`js/05-physics.js`) counts a water tile as `1 / water.speedMultiplier` (about 2.86) and a diagonal step as 1.414 times that, so the horde takes a bridge or the bank when that is quicker. Roblox `Field.flow` charged every neighbour 1, so zombies waded the river (seed 1: 6% of walk time in water vs 1% on web). Paths now use the same water and diagonal costs. Spawn cadence, lurch speed, knockback, and the party walking into the horde already matched. 40-seed dNear is now 5.07/5.07/4.33/4.40 vs web 4.87/5.06/4.39/4.16 (was 5.69/5.52/4.77/4.89); knight crowd 0.77 vs 1.06 (was 0.37 vs 1.08).

- **Not this stage:** Studio play. Drawing, menu, Knight combat. 3D perch still differs. Bowman shots/min next.
- **Tests:** `luau --codegen test.luau -a quick` (spawn-to-home flow wades 29/2035 steps). `node tools/check-roblox-data.js`. 40-seed `--stand` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (ch) — Companions drink and fall back as on web

Web companions drink from the pack (`quickUse` health_potion then bandage) when below 40% health, wait 3s after a drink or 1s after a miss, and skip the drink while they are falling back (below 25%). They walk to three tiles behind your facing and come back when they are no longer low. Roblox had potion _counters_ and an empty pack, so a Mage’s starting health potion never sat in inventory, and a drink always posted as a bandage. Starting kits now place those items in the pack the way `startingItems` does (`data/defaults.json` class `items` / `companions.kits` potions and bandages, heal 40 / 15, `DOWN.low` 0.25). AI uses the same `quickUse` path. Class abilities still tick while they fall back, but no longer skip the drink pass.

Web `updateZombie` leaves spawn `st:'idle'` until a wind-up. Roblox was forcing `chase` on every walk, so a ticketed lurcher was already chasing before it had a ticket. Walk and ticket-hold no longer change state.

- **Not this stage:** Studio play. Drawing, menu, Knight combat. 3D perch still differs. Knight crowding vs web is still mostly who the horde nearest-targets (companions intercept on web).
- **Tests:** `luau --codegen test.luau -a quick` (mage kit potion in inv; drink at 32%; no drink while retreating; first frame inside 2.5 only queues, second grants one; waiters stay idle). `node tools/check-roblox-data.js`. 40-seed `--stand` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cg) — Ticket ring wait; wave props stop arrows

Web #343: a zombie without a ticket walks to `zombieRing+r` (~1.97) and shuffles there (`ticketHold` in `js/41-tickets.js`: inward to the ring at full step, then `zombiePace` 0.45 shuffle and `tktSide` spread; `st` unchanged). Web `updateZombie` holds only inside `approach` 2.5 and only _queues_ (`ticketFor`) there; farther away they `stepFlow`. Roblox already had that gate; this ports spawn `idle` (web), keeps idle while waiting, and takes the ring numbers from `sword.tickets` through the data tool. Ticketed walkers lurch in (`zombieLurch` 1.6).

Web `buildWaves` `addProp` stamps a chest (`cx-3,cy-3`), crate (`cx+3,cy-3`) and supply post (`cx+6,cy`) as map tile 6: `solidT` for arrows (top elev+1) but not `opaqueT` for vision. Soak seed 4 inflight miss: tile (69,69), t=6, topZ=1, arrow z=0.534 / z0=0.55 / arc=0. WaveLand.land never emits 6, and packed Field.json soak does not run `beginPlay`, so Roblox had floor there (arrows sailed through). Field.load now marks those three tiles `blocksShot` so `terrainHit` kills the arrow; they stay out of `solid[]` so companion `los` (web `opaqueT`) still takes the shot. Launch height already matched.

- **Not this stage:** Studio play. Drawing, menu, Knight combat. Potion/retreat timing and 3D perch still differ.
- **Tests:** `luau --codegen test.luau -a quick` (12 waiters sit on the ring; chest tile wall-misses an arrow at z=0.53). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` walk/slide/slideJump. 20-seed `--stand` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cf) — Arrow terrain before body; one overlap pass

Web `projLoop` (`js/11-update.js`) kills a shot with `projectileTerrainHit` (solidT / tree top, not `blocked`) on the new sub-step point **before** the body loop. Terrain now wins that sub-step and the bolt stays on the blocking tile (web only rewinds AoE). Bow/crossbow/musket spawn on the shooter like `js/07-combat.js`, including companion `shootMissile` (that path still used a 0.4 muzzle). Overlap is one hash of party + horde, `A.r+B.r`, both halves queued, one `moveBody` each — z-z LOD-gated, party always `sepBodyActive`. A biting zombie is still outside the body sum (`td - r < reach - 0.1`). Walking, sliding and the slide jump are unchanged.

- **Not this stage:** Studio play. Drawing, menu, Knight combat.
- **Tests:** `luau --codegen test.luau -a quick` (tree arrow misses a body on the same tile; one summed pile shove). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` walk/slide/slideJump. 20-seed `--stand` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bw) — Spikes, hide class hair, party 80%, menu #331/#334/#336/#338

The 128×192 compose canvas was clipping `drawHairParts` spikes (packed `hair_m_spiky_2` oy=236, h=208 → 34 art-px above y=0). Proofs now pad 48px. Live `stampGui` already placed from the origin; party `ClipsDescendants` is off. Chosen styles no longer stamp class `tail` / `rear-tail` / class hair — f_bob is short, f_braid hangs to one side, f_long’s behind fill tints with `shade(hex,0.55)` inner strokes. Party zoom 78→97.5 (~80% height).

Menu since `a1dd9b8`: Load button, then `music_menu` (loop, 5s fade, Music bus; **upload `sounds/music_menu-1.mp3`**), attract `noMuffle`, dark window plate until the live fight, packed #336 window art.

- **Not this stage:** Studio. Party AI. Combat files left to the character agent except this merge.
- **Tests:** `luau --codegen test.luau -a quick` (class tail hidden for every catalog style front and back; spiky oy>h; Load screen; HairGold; Teto/Miku cells).
- **Sizes:** 8766 hair cells, sheets 159–331; Teto/Miku kept on 332–335. Place **86.89 MiB** (`rojo build`, 91108602 bytes), under 90.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (ce) — Carpenter melee uses the axe, not the engineer kit film

Web `startSwing` (`js/07-combat.js`) multiplies the equipped weapon by subclass `meleeDamage` / `meleeSpeed` and the matching melee style. Roblox scaled the parent kit’s filmed combo (engineer was filmed as the knight iron sword: 8.526 first hit). Carpenter therefore dealt sword damage (~10.9 with vigor) instead of axe damage (24.817 first / 28.704 combo average at vigor 1). Live `Melee.comboOf` now matches web on the same inputs; `Gear.defaultWeapon` starts carpenter on `one_handed_axe`. Knight, barbarian, cleric, bard, mage tome, and mage dagger first-hits match web. Mage dagger is in loot so that style can resolve.

- **Not this stage:** Studio play. Party AI (`Companion.luau`) and menu files.
- **Tests:** `luau --codegen test.luau -a quick` (carpenter 24.817 / 4 axe steps; knight 8.526; engineer hammer 13.041; bard 6.09; cleric 14.742; barbarian 35.152; mage dagger 5.096; player carpenter outfit).
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cd) — Body-radius collision; arrow lifetime per sub-step; fort outlines

Web `moveBody` (`js/05-physics.js`) tests four corners at the creature’s radius and slides along walls. Roblox walking used a single-point `Field.passable`, so zombies packed into trees and corridors. Shared `Field.moveBody` now does the same radius, sub-steps, unstick, and axis slide for the horde, companions, overlap, and the player (client prediction and server `SimMove.locomote`, matching web `moveBody(m, m.vx*dt, m.vy*dt)`). Forts use `fortPen` thickness instead of a full tile, including carpenter field barricades, so the horde can stand on a spiked piece. Projectile life ticks inside each flight sub-step the way `projLoop` does, so an arrow can expire mid-frame instead of always finishing the step. Bow, crossbow and musket bolts use web `r: 0.15` (they were 0.35, the ballista size), so they can miss a body the fat bolt still overlapped. Barricade and floor spikes multiply by `Fort.skill` (`fortPerLevel`).

- **Not this stage:** Studio play. Drawing, menu, Knight combat files.
- **Tests:** `luau --codegen test.luau -a quick` (radius stops short of a tree; slide along a wall). `node tools/check-roblox-data.js`. `node tools/roblox-parity.js` walk/slide/slideJump. 20-seed `--stand` vs web `593edb72`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cc) — U screen Overchannel, Knightly Oath line, serif title

Web Overchannel row title is `OVERCHANNEL: 2 HP PER MISSING MANA` (`js/07-combat.js` `skillLabel`). Knightly Oath’s detail body is `Choose a path below.` The U title uses the theme display serif (`uiDisplay` → Garamond); row titles are bold system-ui → GothamBold. Roblox keeps stored rank amounts on HEALTH and percent blurbs (web `shown()` and `skillDesc` `amt*100` stay web bugs). Archived wave maps stay off Roblox: web players cannot pick them on the Battlefield list.

- **Not this stage:** Studio. DEV F4 and Scene finished stay web-only.
- **Tests:** `luau --codegen test.luau -a quick` (Overchannel HP line, Knightly Oath blurb, HEALTH +10, pct `+10% manaRegen`).
- **Sizes:** no new packed pictures. Place still **80.60 MiB**.
- **GIFs:** `/opt/cursor/artifacts/item8-u-class.png`, `item8-u-general.png`, `item8-u-paths.png`, `item8-u-screen.gif`.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (ca) — U screen RANK UP / LEARN, wood arch, HEALTH +10

Web `js/07-skills-screen.js`: the detail box always shows the selected perk or node. RANK UP (class/general) and LEARN (paths) appear when `state === 'available'` (points left, not maxed, level met, prior node owned) and cost 1 skill point; a confirm BUY/CANCEL follows. First tap on touch selects, second tap buys. CLOSE hides when touch is on. Wood backdrop + arch cap from `drawArchPanel` / `woodBackdrop`. Roblox HEALTH is **+10 per rank** / **+10 hp** — web `skillLabel` still runs `shown(sk.amt)` (`js/07-combat.js` line 848) so Waves level 20 reads HEALTH +35,000.

- **Not this stage:** Studio. DEV F4 and Scene finished stay web-only.
- **Tests:** `luau --codegen test.luau -a quick` (RANK UP / LEARN enable, 0-points still selects, server `buySkill` Shield Drill + Knightly Oath, mobile 390, close hidden on touch, arch cap, HEALTH +10 not 35,000).
- **Sizes:** no new packed pictures. Place still **80.60 MiB**.
- **GIFs:** `/opt/cursor/artifacts/item8-u-class.png`, `item8-u-general.png`, `item8-u-paths.png` (web left, Roblox right, 1280×800 each side). `/opt/cursor/artifacts/item8-u-screen.gif`.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (cb) — Rain loop stand-in (#342)

Web `#342` is an 18s padded CC0 rain MP3. Roblox cannot pack it into the place; `Sounds.weather` loops a water stand-in at web rainy/thunder/windy gains (0.12 / 0.17 rain, 0.015 / 0.045 / 0.085 wind). Upload `weather_rain-1` later to replace the stand-in. Loop length 18s.

- **Tests:** `Look.weatherGain` rainy/thunder/windy/sunny; `Look.rainLoopSeconds() == 18`.
- **Sizes:** no new files packed.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bz) — Teto drills and Miku twin-tails (#332)

Web `js/19-hair.js` `f_teto` (Teto drills) and `f_miku` (Miku twin-tails) filmed with `tools/roblox-hair-from-web.js --ids=f_teto,f_miku` (six facings, composite + fill/shade/hi/outline). Generator still skips them on `--all`; `--ids=` packs only the named styles. Looks catalog labels match web. Place **80.60 MiB** (84509748 bytes), under 90.

- **Not this stage:** Studio. Packed cells soften the drill hollows vs live `drawHairParts`.
- **Tests:** `luau --codegen test.luau -a quick` (Looks labels; six facings of fill+outline for both styles; Atlas.sheets ≥ 278).
- **Sizes:** 90 cells on sheets 275–278 (~0.25 MiB luau). Place **80.60 MiB**.
- **GIFs:** `/opt/cursor/artifacts/item7-teto-miku.gif` (web left, Roblox right; Teto then Miku).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (by) — U screen #326/#329/#333

Web `js/07-skills-screen.js` (#333): U opens Class perks / General perks / Skill tree. Tree pane toggles Class paths and Spell tree. Knight paths sit at Warden cx 0.5, Vanguard 0.12, Duelist 0.88. Skill points are `m.points`; tree points are `m.treePts`. General ids are `gen_` plus the parsed stat; mana rows follow class mana (knight 20, barbarian 0), ink only for mage. Class perks are `levels.classPerks` (Shield Drill, Reflex Guard, Blade Rhythm, Steadfast Guard). Confirm BUY/CANCEL is centred. Dots pane uses `js/50-skilltree.js` layoutTree (STEP 50) under a 132px chrome bar, not the old orders list.

**Compare (web `origin/main` `js/07-skills-screen.js` vs Roblox `SkillsView` at 1280×800):**

| Item        | Web                           | Roblox |
| ----------- | ----------------------------- | ------ |
| tabs        | class / general / tree        | same   |
| paths panel | 940×640 at 170,80             | same   |
| board       | 182,236 916×336               | same   |
| close       | 1010,90 92×28                 | same   |
| path cx     | 0.5 / 0.12 / 0.88             | same   |
| dots chrome | 132                           | same   |
| treeLayout  | 16,148 1248×636 cx 640 cy 486 | same   |

- **Not this stage:** Studio play-test. Wood-arch chrome and Waves `shown()` HP labels (web HEALTH +35,000 at look 3.83).
- **Tests:** `luau --codegen test.luau -a quick` (tabs, 1280×800 paths geometry, gen_hp / gen_mana on knight, no ink, barbarian hides mana, buy trait:shield_drill and gen_hp). `node tools/check-roblox-data.js`.
- **Sizes:** no new packed pictures.
- **GIFs:** `/opt/cursor/artifacts/item6-u-screen.gif` (web left, Roblox right; class → general → paths).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bx) — Execution face, strike arc, touch EXECUTE

Web Execution face is the attack mood in `js/24-characters.js` `face()`: fierce brows, open mouth, lids closed when `t % 3.9 < 0.12` (same blink as riposte, Wheel, Flurry, Dual Wield). Roblox already had that formula; compare GIFs had used clock 1.6 (open) against a frozen web blink. Strike smear at Waves powerLook ≥ 2 is `js/64-power.js` `drawPowerSmear` (cutReach past the tip, steel-blue bands, `#a9dcff` glow) times Execution `smear: 1.2`. Dungeons stay the gray blade wedge. Touch pad from `js/60-touch.js` is up for the Knight with label EXECUTE; Mage/Cleric E is still the spell wheel.

**Web skin-circle bug (not ported):** `js/64-knight-execution.js` `drawKnightHiltGrip` lines 196–210. Condition: `o.atk.hiltGrip` and `o.atk.t >= o.atk.wind * 0.2` and `back` where `back = (pass === 'back') === behind(o, o.face, 1)`. It fills a `#d4a88c` ellipse 5.5×6.5 at `toScreen(o.x + cos(o.face+grip)*o.r*0.35, o.y + sin(...))` plus `Dolls.offset` — world screen mixed with doll-local pixels, so a large skin disc sits near the feet while mailed gauntlets are on. Called from `js/13-anim.js` ~448. Roblox still skips mailed hands during the hilt-grip and does not draw that ellipse.

- **Not this stage:** Studio play-test. Teto/Miku (#332).
- **Tests:** `luau --codegen test.luau -a quick` (powerLook 20 waves ≈ 3.83 / dungeon 1, cutReach, blue smear layers, blink at 0.05, EXECUTE pad, Mage/Cleric E = wheel).
- **Sizes:** no new packed pictures.
- **GIFs:** `/opt/cursor/artifacts/item5-knight-execution-arc.gif` (web left, Roblox right; lids closed; blue-white arc at the strike; web still shows the skin disc).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bw) — Arrow flight after the horde; attack tickets; target priority

Web arrows miss about a fifth of the time because they fly _after_ zombies take their step (and the overlap push). Roblox had `Magic.step` before `stepZombies`, so every shot landed. Projectiles now move at the end of the frame, same as `js/11-update.js`. Melee enemies take turns: `Tickets.luau` is `#343` / `js/41-tickets.js` (`sword.tickets`). A walker this close needs a free ticket on its target or it waits on the ring and shuffles; bombers, forts, and bosses skip the line. Companions keep a Target order (`threat` / closest / highest HP / lowest HP) from `860747ec`; Venor still defaults to the toughest, everyone else to the biggest threat.

- **Not this stage:** Studio play. Drawing, menu, Knight combat files.
- **Tests:** `luau --codegen test.luau -a quick` (ticket caps 6→12, eight walkers hold at most six, Target row cycles threat→near). `node tools/check-roblox-data.js`.
- **Sizes:** no new packed pictures.

## 2026-12-30 (bv) — Hair styles from web drawHairParts; party figure matches web height

Chosen hairstyles are filmed from web `drawHairParts` the same way class hair is: full front and rear-tail, gameplay facings, head origin (64,84), on a skin with no baked cap. Web hair is not four hair-derived flats — fill is the hair hex (ties `shade(hex,0.65)`, inner lines `shade(hex,0.55)`), shade is fixed `rgba(24,10,15,.58)`, highlight is fixed peach `rgba(255,207,147,.33)`, outline is `#231410`. Outline/shade/highlight stay baked and untinted; fill is a light mask × the hair hex (0–1). Default dark_brown still uses the composite picture (class film from 0dd38c60, or the new composite for other styles). Teto drills and Miku twin-tails are skipped. The generator (`tools/roblox-hair-from-web.js`) picks up new `HAIR_STYLES` ids.

Party portrait is web’s square canvas (drawSlotLook 1/78, feet 0.92) with the name and subclass/weapon directly under the feet, not a 3:2 fill that cropped the spikes.

- **Not this stage:** Studio. Clothing ivory on mixed coats. Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (HairGold vs 0dd38c60 for 7 classes × 2 genders; ponytail 202×174 with fill+outline; blonde fill+outline share the hair pivot; party art not taller than square; name under canvas).
- **Sizes:** 150 styles × 6 facings × layers, 6516 cells, sheets 159–274 (~8.1 MB luau). Place **80.22 MiB** (`rojo build`, 84120837 bytes), under 90. Draw cost: class film 12 layers; trial 6×3×3 mean 13.09, max 15 (+3). Blonde fill+shade+hi+outline; rear facing adds rear layers.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bu) — Knight Execution finisher (#324)

Web `js/64-knight-execution.js`: Galvanian Knights with the Duelist Execution node finish a stunned foe below 30% health with `;` (rebindable). A short two-handed thrust kills ordinary enemies and restores 35% max stamina; heavies, trolls, brutes, elites and bosses take a 45% weapon hit and knockback 4. On-screen `[;] EXECUTION` in `#e14b4b` over the target. Server owns pick and resolve; the client sends the key. Numbers from `sword.knightExecution`. Not the Executioner perk.

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                           | Web                                     | Roblox    |
| ------------------------------ | --------------------------------------- | --------- |
| healthThreshold / reachMul     | 0.3 / 1.05                              | same      |
| staminaRestore                 | 0.35                                    | same      |
| heavyHitShare / knockback      | 0.45 / 4                                | same      |
| wind / strike / recover / land | 0.38 / 0.22 / 0.34 / 0.52               | same      |
| hitStop / forward              | 0.11 / 0.42                             | same      |
| immuneAi / types / flags       | heavy / troll,brute / sturdy,boss,elite | same      |
| pose keys                      | 5 (8°→4°)                               | same      |
| default key                    | `;`                                     | Semicolon |
| gated on Duelist node 31       | yes                                     | yes       |

- **Roblox-only:** Prompt slot is server `ExecSlot` (client packets have no stun flag). Mailed gauntlets are omitted during the hilt-grip (web draws a skin ellipse). U Paths layout is #326/#329/#333.
- **Not this stage:** Studio play-test. U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (data, gate, orc kill + 35% sta, troll heavy hit, mid-anim death, no skill, no mailed hands, `;` bind). Face/arc/touch: (bv).
- **Sizes:** no new packed pictures. Place still **71.69 MiB**.
- **GIFs:** `/opt/cursor/artifacts/item5-knight-execution.gif` (web left, Roblox right, `[;] EXECUTION`). Hair brown with outlines (crop mean ~89,69,54).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bt) — Client compiles under Roblox's 200-local limit

`0612e53c` (#330 safer melee) added `local Melee = require(Shared.Melee)` as the 200th top-level local in `init.client.luau`. Luau and Roblox cap locals at 200 per function, so the client script failed to compile (`Out of local registers` at `updateVision` / `sinceVis`). Requires stay in the chunk; the rest of the client runs in `clientMain` so each function has its own register file. No drawing or input change. `node tools/check-roblox-data.js` now compiles every client and server script at `-O2` (Studio live) against that same 200-register limit.

- **Not this stage:** Studio play. Behaviour of melee, vision, or HUD.
- **Tests:** `node tools/check-roblox-data.js` (init.client compiles; GetService is the expected CLI miss). `luau --codegen test.luau -a quick`.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bs) — Knight tree: Warden, Vanguard, Duelist (#322/#325/#327)

Web three-path Galvanian Knight tree (11 nodes, 10 links). Warden: Cover, Arrow Parry, Last Stand. Vanguard: Sweeping ender, Parry shock, Wheel strike on V. Duelist: Riposte (gates #323), Execution flag, Dual Wield on V (+35% speed, 75% damage), Sword Flurry capstone (15 thrusts / 2s / 35% / 17s, parry extend +4 hits / +0.65s). Older `node:` ranks refund into `points` once (`knightTreeMig` 2). Numbers from `knightSkills` in defaults.json. Server owns damage, cover, last stand, shock, wheel, flurry; the client sends V and skill buys.

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                                       | Web                          | Roblox  |
| ------------------------------------------ | ---------------------------- | ------- |
| nodes / links                              | 11 / 10                      | 11 / 10 |
| cover range / arc / allyDamageMul          | 2.5 / 1.35 / 0.45            | same    |
| lastStand recharge / leftover              | 180 s / hp−1                 | same    |
| arrowParry reflectSpeed / dmg              | 36 / 0.85                    | same    |
| sweepingEnder reach / dmg                  | 1.12 / 0.88 / 2π             | same    |
| parryShock radius / stun                   | 2.8 / 0.45                   | same    |
| wheel sta/s / tick / dmg / arc / reach     | 24 / 0.2 / 0.55 / 3.6 / 2.25 | same    |
| flurry hits / duration / dmg / cd / extend | 15 / 2 / 0.35 / 17 / 0.65+4  | same    |
| Dual Wield speed / dmg                     | +0.35 / 0.75                 | same    |
| old node:14+node:27 refund                 | points 1→3, mig 2            | same    |
| riposte without Duelist node               | no                           | no      |

- **Roblox-only:** U Paths tab layout is #326/#329/#333 (this stage buys through `Game.buySkill` / `ClassTree`). Enemy arrow simulation is still thin — Arrow Parry is the reflect helper, wired when a parry-timed enemy `arrow`/`bolt`/`ebolt` exists. Execution finisher motion is #324 (flag unlocks here).
- **Not this stage:** Studio play-test. Execution animation, U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (tree shape, Warden last stand 4→1 HP, reflect 17, Vanguard wheel stamina, sweep 1.12/0.88, Duelist flags, Flurry extend, Dual Wield 0.35/0.75, V denied locked, old ranks refund, riposte gated).
- **Sizes:** no new packed pictures. Place still **71.69 MiB**.
- **GIFs:** riposte + two-handed re-renders after hair restore.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (br) — Wave walk, barricade los, ranger mark and plate

A 20-seed Hz swap (web 30 / Roblox 60) left knight crowd at 1.08 vs 0.32, so 30 vs 60 Hz is not the pile-on gap. Wave chase is web `updateZombie` (`td < 2` walk at the body, else FLOW_E, no LoS), not dungeon `updateEnemy` (`td < 4 && sees`). Carpenter `quickBarricade` uses web `los` (eye 0.85, opaque trees/walls) instead of ground `Field.clear`. Ranger AI `markTarget` writes `markT` on the zombie (clears others, vis[], 8s / 12s cd) and `damage()` applies +15% from that; crossbow shots skip plate (`o.heavy`), bows do not; pierce 0 stops after the first hit.

- **Not this stage:** Studio play. Tuning crowd, builds, or ranger numbers. Knight crowd 0.89 vs 0.29 and cleric taken 1.8% vs 15.2% remain (target% matches; Hz and the dungeon `td<4` rule are not the cause). Bard switches stay 5.8 vs 3.1 at both 30 Hz and 60 Hz.
- **Tests:** `luau --codegen test.luau -a quick` (zombie within 2 tiles walks at the knight; carpenter three-tile barricade; `Field.los` on open ground). `node tools/check-roblox-data.js`. `node tools/roblox-party-parity.js --stand` (20 seeds, 20s). Bard class run also at Roblox 60 Hz.
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bq) — Knight riposte: pulsing cyan RIPOSTE WINDOW ring (#323)

Web `drawRiposteWindowCue`: a cyan `#7fe3ff` ring 28 px above the RIPOSTE WINDOW tag, radius `18+pulse*4`, stroke alpha `0.35*pulse`, pulse `0.7+0.3*sin(time*7)`. The HUD label alone was not equal.

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                  | Web           | Roblox      |
| --------------------- | ------------- | ----------- |
| pulse at t=0          | 0.7           | 0.7         |
| alpha / radius at t=0 | 0.245 / 20.8  | same        |
| pulse peak (t=π/14)   | 1 / 0.35 / 22 | same        |
| tag Y / ring offset   | 68% / −28 px  | same        |
| colour                | #7fe3ff       | 127,227,255 |

- **Roblox-only:** `UIStroke` circle (web is a canvas arc). Tag stays opaque (web `drawUiTag` does not fade).
- **Not this stage:** Studio play-test. Knight tree, Execution, U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (pulse/alpha/radius at t=0 and peak).
- **Sizes:** no new packed pictures.
- **GIFs:** re-rendered after hair restore; see item 1 and item 3 match GIFs.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bp) — Knight riposte: counter animation and 1.5× damage (#323)

Web `#323`: after a parry or block stagger, a Knight with a sword skips the combo choreograph and uses `combatIntensity.knightRiposte` — short two-handed hilt thrust, 1.5× **weapon** damage (not combo-step damage), knockback 4.2×1.65, RIPOSTE WINDOW tag, Riposte! callout. Barbarian and other classes keep the generic `riposteWindup` 0.12. Server owns damage, timing and the window; the client sends face and the aimed slot. Tree gate is **not** this stage (#327).

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                          | Web                                        | Roblox   |
| ----------------------------- | ------------------------------------------ | -------- |
| damageMul                     | 1.5                                        | 1.5      |
| iron riposte damage (vigor 1) | 28×0.7×1.5 = 29.4                          | 29.4     |
| knockback                     | 4.2×1.65 = 6.93                            | 6.93     |
| wind (haste 1)                | 0.16×0.12×0.52 = 0.009984                  | 0.009984 |
| strike / recover (haste 1)    | 0.13×1.15 = 0.1495 / 0.22×0.4 = 0.088      | same     |
| a.reach / swingReach          | 1.62×1.12 = 1.8144 / ×1.2 thrust = 2.17488 | same     |
| arc / land / hitStop          | 0.52 / 0.3 / 0.07                          | same     |
| window                        | 0.55                                       | 0.55     |
| grip2 / crouch / smear        | 0.12 / 0.26 / 1.18                         | same     |
| barbarian knightRip           | no                                         | no       |

- **Roblox-only:** no packed `riposte` sound — Riposte! uses the existing parry stand-in. Co-op guests get flag 2 on `swing` news instead of a host snap row. Pulsing cyan ring is (bq).
- **Not this stage:** Studio play-test. Knight tree (#322/#325/#327), Execution, U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (1.5× vs weapon×meleeDamage, wind 0.009984, kb ≥ 6.5, swing flag 2, barbarian generic, support hand on the hilt).
- **Sizes:** no new packed pictures. Place still **71.69 MiB** (item 1).
- **GIFs:** `/opt/cursor/artifacts/item3-knight-riposte-match.gif` (web left, Roblox right). Hair was white in that capture; restored packed cells land in this merge.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bo) — Safer melee combos: stop at weapon reach, light flinch (#330)

Web `#330`: combo steps stop at `max(body+gap, swingReach×spacing)` instead of up against the enemy (`spacing` 0.85, `gap` 0.25). A party melee hit on a light enemy in its wind-up sets recover for 0.35 s and 2.5 s immunity — not a stun, so it opens no Riposte or Execution. Heavies (`ai` heavy / duelist / voidcaster / prince), troll, brute, armored zombies, sturdy, bosses and elites never flinch. Horde `zombieHit` (wind/rec → chase) stays only on zombies/runners/bombers/armored, matching web `t.zombie`. Server owns the lunge and the flinch; the client sends face and the aimed slot.

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                           | Web                              | Roblox     |
| ------------------------------ | -------------------------------- | ---------- |
| assist.spacing                 | 0.85                             | 0.85       |
| opener swingReach              | 1.62×1.08×1.2 = 2.09952          | 2.0995     |
| opener keep                    | max(0.55, 2.09952×0.85) = 1.7846 | 1.7846     |
| step 2 keep                    | max(0.55, 1.62×0.85) = 1.377     | 1.377      |
| lunge from 2.6 vs orc (r 0.36) | 0.4554                           | 0.4554     |
| flinch seconds / immunity      | 0.35 / 2.5                       | 0.35 / 2.5 |
| flinch sets stun               | no                               | no         |

- **Roblox-only:** no dedicated foe “flinch” film — recover at 0.35 s is web `st='rec'`. Combo carry on the server used to move 1 tile along facing; it now uses the web `fwd` (step.forward, capped by keep).
- **Not this stage:** Studio play-test. Riposte, tree, execution, U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (keep vs web formula, orc flinch, troll/brute/armored/boss/elite immune, horde still chase, parked knight does not close from inside keep).
- **Sizes:** no new packed pictures. Place still **71.69 MiB** (item 1).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bn) — Longer, slimmer knight swords (#337)

Web `#337`: all ten knight swords have 20% more reach and a longer, thinner blade. Other classes' blades are unchanged. Numbers go through `node tools/roblox-game.js patch-numbers` (loot `reach` plus knight combo `steps[].reach` scaled by iron_sword new/old). Live hitboxes multiply baked combo reach by `Gear.reachScale` (equipped / class start), matching web `startSwing` `w.reach`. Packed `doll_weapon_{id}` cells recapture the slim drawing (`look.slim`, tip+16, bw 6.5/8). `WeaponPose.canonLen(..., slim)` adds the same +16 so the stamp does not double-length.

**Compare (web `origin/main` `593edb72` vs Roblox):**

| Item                       | Web                         | Roblox           |
| -------------------------- | --------------------------- | ---------------- |
| iron_sword reach           | 1.62                        | 1.62             |
| mythril zweihander reach   | 2.28                        | 2.28             |
| opener (thrust) reach      | 1.62 × 1.08 × 1.2 = 2.09952 | 2.0995           |
| step 2 reach               | 1.62                        | 1.62             |
| step 5 reach               | 1.62 × 1.12 = 1.8144        | 1.8144           |
| opener wind / strike / rec | 0.0693 / 0.2158 / 0.1173    | same (unchanged) |
| opener damage              | 8.526                       | 8.526            |
| combo reset / link         | 0.5 / 0.1                   | 0.5 / 0.1        |
| mythril reachScale         | 2.28 / 1.62                 | 2.28 / 1.62      |
| slim sword tip             | 112+16 / 120+16             | canonLen +16     |

- **Not this stage:** Studio play-test. Safer melee (#330), riposte, tree, execution, U screen, Teto/Miku.
- **Tests:** `luau --codegen test.luau -a quick` (iron 1.62, mythril 2.28, combo opener 1.7496×1.62/1.35, reachScale, canonLen+16).
- **Sizes:** atlas **158** sheets (157 → 158; 10 knight swords recaptured + 3 new cells). Place **71.69 MiB** (`rojo build`, 75177300 bytes). Hard limit 100 MB; this stage under 90 MB.
- **GIFs:** `/opt/cursor/artifacts/item1-knight-sword-attack.gif` (web left, Roblox right), `item1-knight-sword-twohand.gif`, `item1-knight-sword-moments.gif`. Stand tipErr **0.13** / spanErr **0.12**. Two-hand tip **0.2** / grip **0.0** / span **151.4**.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bm) — Restore in-match hair from 0dd38c60

Class-film and overlay hair/beard cells are the pre-lift pictures from `0dd38c60`. Default dark_brown no longer tints (ImageColor3 1,1,1), so outline, shade and highlight stay in the packed pixels. A checksum test covers T1 hair for every class and both genders against that commit.

- **Not this stage:** Chosen-style overlay cells vs web `drawHairParts`. Layered colour tints.
- **Tests:** `luau --codegen test.luau -a quick` (HairGold vs 0dd38c60 for 7 classes × 2 genders; default hairMul is identity).
- **Sizes:** extra atlas cells **0** (1976 hair cells rewritten in place to the old pixels).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bl) — Menu dolls use in-match drawing

Party, ally cards, creator preview and hair tiles all call the same `Doll.plan` as the in-match doll (`customHair = not Looks.hairOnFilm`). The slot-default knight uses the class-film spikes, not a second overlay pasted on a baked cap. Menu-only differences are pose (π/4), scale (`height/73` or hair-tile `1/34`) and crop. The overlay-origin remap in `Doll.addM` is reverted so in-match default hair matches `0dd38c60`.

Party figure uses the full 3:2 canvas in the remaining column with feet and shadow just above the name. Creator preview fills the arch the same way. Theme “Behind the whole menu” still fills the screen with `MenuAttract` (ViewportFrame + IslandDock 3D parts); the left side now fades to the backdrop colour like web (`85%` at 0, clear at `62%`).

- **Not this stage:** Studio play-test of ViewportFrame lighting. Chosen (non-default) styles still use packed overlay cells. Clothing ivory on mixed coats.
- **Tests:** `luau --codegen test.luau -a quick` (party hair cell equals in-match class film, feet sit on the name, creator preview ≥55% of the arch, behind has `fightFade`).
- **Sizes:** extra atlas cells **0**. Place **71.58 MiB** (`rojo build`, 75054781 bytes), under 90 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bk) — Attack-step feet, smear outer edge, action blends

Web lifts and turns the feet on the attack stride (`movementPose`: `attack.move.foot * sin(π t / (wind+strike))` while `t < wind+strike`). Live and GIF input now pass `atk.move.foot` from combo `n` the same way web `aimSwing` does (`n%2 ? -1 : 1`, Roblox `n` 1-based), so every melee class that has an attack step does the web leg/hip. Ranger and gun stay planted when `move` is missing. Web smear strokes a thin white line along the wedge’s outer edge (`#ffffff`, α 0.85×fade, 1.2px); compositor and live both draw that after the gray fill. Walk→attack, attack→walk, walk→block, hit during walk, and turn-while-walk keep the last view per GIF clip instead of resetting each job. Draw of 8 party + 40 foes is not slower (walk 0.2149→0.2092 ms, attack+smear 0.7877→0.7531 ms) after reusing smear sample tables.

- **Not this stage:** Studio play-test. Packed 2D weapons vs 3D `Weapons2D` span.
- **Tests:** `luau --codegen test.luau -a quick` (white smear edge, combo step |step|>0.4 for knight/mage/cleric/barbarian/bard/carpenter, no-move attack planted, 8+40 bench).
- **Sizes:** atlas **157** sheets. Place **71.66 MiB** (`rojo build`, 75136821 bytes). Hard limit 100 MB; this stage under 95 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bj) — Party knight size, hair tiles, behind chrome, Color3 0–1

Party portrait uses web’s `characterCanvas` zoom (`height/73` × Dolls.scale) and the CSS slot (`margin-top: 44%` minus canvas `−23%`), so the knight stands in the arch instead of filling it. Overlay hair cells keep a feet origin below the crop; attaching that to the head with the 1.15 scale clipped the crown off the 192 frame — the leftover is pulled back so the packed spikes sit on the scalp. Theme “Behind the whole menu” no longer paints wood or the window mask; the attract is the page, like web.

Hair/beard cells are a light-neutral albedo rewritten in place (no extra atlas cells). ImageColor3 is the web hair hex, channels 0–1. Clothing still uses filmed mixed coat layers; multipliers above 1 are clamped (ivory cannot brighten metal+cloth).

- **Not this stage:** Studio play-test. Clothing ivory on mixed knight coats. ViewportFrame attract (proof is IslandPaint 2D). Packed overlay is a filmed crown, not web’s vector outline.
- **Tests:** `luau --codegen test.luau -a quick` (portrait sits down in the arch, behind has no wood, every default hair tint is Color3 0–1, ivory cloth ≤1). `node tools/roblox-hair-tint.js` (in-place lift).
- **Sizes:** extra atlas cells **0** (1919 hair/beard cells rewritten in place). Place **71.58 MiB** (`rojo build`, 75054805 bytes), under 90 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bi) — Blade smear wedge, musket raise, open mouths, undead frames

Fixes from the GIFs at `4ccc73bd`. Strike smear is a flat gray wedge between the last and current outer blade edge (web `#d9dde0`, α 0.42×fade, strike through rec+0.16) — never a see-through copy of the whole sword, never the handle. Two-handed mid-strike lean matches web (`still` was left true from earlier GIF jobs; web `movementPose` lean is 0 when still). Musket reload pose follows web `o.reloads?.[weaponId]` (live `Reload` still maps to `reloadLeft`); a raise that is not reloading stays low-ready instead of snapping level. Attack / hurt pack web’s real open-cavity mouth (teeth) per mouth style instead of scaling the closed line. The six undead extra-dir cells that clipped at FIGURE (`foe22_00/01` rec1 right, wind1 thrust, rec1 thrust) recapture on a larger scratch and pack on sheet 156.

**Compare (`node tools/roblox-doll.js --quick --outfits`):** two-hand tip **0.2** / grip **0.0** / hand1 **0.0** / hand2 **0.1** / span **126.2** / ang **0.0°**. Musket hand1 **0.0** / hand2 **0.0** / span **81.5** / ang **0.0°**. Knight 1H atk tip **0.6** / grip **0.2**. T2–T5 outfit sheet (8 classes × both genders × stand/walk/attack/block, web beside Roblox): hands, faces and T5 plate present; no missing parts spotted.

- **Not this stage:** Studio play-test. 3D imported weapons. Span gap on 2H blades is still packed 2D identity vs 3D `Weapons2D` length, not this fix list.
- **Tests:** `luau --codegen test.luau -a quick` (smear pic empty, attack `_open` mouth, musket boolean without reloads stays low-ready, `reloads[weaponId]` is reload pose, six undead cells exist).
- **Sizes:** atlas **155 → 157** sheets (156 undead 6 cells, 157 open/hurt mouths). Place **72.74 MiB** (`rojo build`, 76278485 bytes). Hard limit 100 MB; this stage under 95 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox smear, musket raise and open mouths',
  'Spirit Tunnels on Roblox now draws the web gray blade trail, keeps the musket raise at the web angle, and uses the real shout mouth with teeth.',
  ['Zombie Waves', 'Party swings and guns on Roblox now follow the web trail and faces more closely.'],
]
```

## 2026-12-30 (bh) — Arrow height, carpenter axe, soak formation

Bows, crossbows, muskets and spell bolts now use web `aimProjectile3D` for hits and misses: launch 0.55, chest 0.5, clear 0.3, tree top 1.8, body height feet−0.15..+1.2. A carpenter only throws at a ranged foe in the 4–8 band (web `aiClassAbility`), not at melee walkers. Companion target pick skips the dead. Party spawn matches web `placeParty` (0.8-tile grid from the home tile, knight at i=0). Held bodies get `rts` from web `makeMember`. Party overlap pushes the held body too (web `moveBody` on both). Soak stand pins the web cursor on the knight (`steerFacing` 0.15 deadzone) so formation uses spawn face 0, not Playwright’s corner mouse. `tools/roblox-parity.js` finds luau with `--help` (0.751 has no `-e`).

- **Not this stage:** Studio play. Invented standoff distances.
- **Tests:** `luau --codegen test.luau -a quick` (arrow above a tree is not a wall; carpenter does not throw at a walker; held knight rts.dist close and is pushed out of overlap). `node tools/roblox-ai-trace.js` (same-seed tick dump). 20-seed stand/knight: knight taken 55.0±7.4% web vs 40.5±9.6% rbx (match); cleric 1.5±1.2 vs 15.2±5.8 (target share matches, pile-on-tank crowd 0.91 vs 0.29).
- **Sizes:** no new packed pictures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-30 (bg) — Menu volumes, hair colour, behind-the-menu fight

Settings > Sound has web’s five rows (Master volume, Effects, Interface, Ambience and horde, Music), each 0–1 in 0.05 steps, default 1. A row only changes that bus; play multiplies `master × bus` (sounds.json mix is not applied, so 100% stays as loud as before). Saved on the player as `Volumes` like key binds; Reset restores all 1 and the window fight.

Hair colour is web’s 30 `HAIR_COLORS` swatches on Appearance > Hair. Packed cells stay the filmed brown; ImageColor3 / Decal multiply is `target / dark_brown` (values above 1 brighten). No extra atlas bytes. Looks CSV field 10 carries `hairColor` so other players see it; 9-field strings still decode. Creator Color cycles villager cloth (default, ivory, wine, forest, navy, soot) on coat/mantle the same way (field 11).

Theme “Behind the whole menu” fills the screen with the attract fight and hides the window frame, like web `SET.menuFight = behind`. “In the window” stays in the arch.

Party knight uses match overlay `hair_m_spiky` at web portrait face π/4, feet 0.91, scale 0.85 — the 73×69 spike cell, not the 200×176 class-film hair that made the head large and the hair flat.

- **Not this stage:** Studio play-test of ViewportFrame attract behind the chrome, live bus mix in Studio, clothing tint on class outfits (creator villager coat is still knight T1). Multiply-tint is not web’s vector fill+shade (mean error vs a fill-approx 17–67 on six colours; identity dark_brown is 0).
- **Tests:** `luau --codegen test.luau -a quick` (SoundsVol bump/gain/encode/reset, vol:sfx dest, hairColor encode, 9-field decode, blonde G>1, lookcolor:ginger, clothcolor ivory, fight:behind full-screen no frame, party overlay `hair_m_spiky`). `node tools/roblox-hair-tint.js` (six colours, 0 extra atlas bytes).
- **Sizes:** place **72.56 MiB** (`rojo build`, 76081716 bytes) after merging two-handed/enemy-swing atlas. Extra atlas for colour **0**. Hard limit 100 MB; this stage under 95 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu volumes, hair colour and behind-the-menu fight',
  'Spirit Tunnels on Roblox now has web’s five sound rows, hair and clothes colour on looks, and the attract fight behind the whole menu.',
  ['Zombie Waves', 'The Roblox menus now have separate sound sliders, hair colour, and the fight behind the menu.'],
]
```

## 2026-12-30 (bf) — Two-handed grips, attack faces, smear, and enemy side swings

Ranger’s second hand now reaches the bowstring (web `bowStringPoint` / `grip2`); after the shot the packed draw cell stays (`bowDrawStep` snaps to filmed 0/4/8/12/16 so a missing `_7` no longer falls through to a tiny class still). Classes ExtraItems that omitted `twoHanded` now match web defaults.json for bow, crossbow, musket and staff. Compare measures both hands plus weapon span and angle. Attack / hurt / block drop brows (web fierce +4 / tired +3) and open the mouth (scale 2.8). Strike draws a cheap gray smear (four tinted weapon stamps, web `#d9dde0` α 0.42×fade, strike through rec+0.16). Outfit `Diff_*` films (504 files, 33 MiB) dropped: live party already uses packed `doll_{class}_{gender}_{tier}_{view}_{kind}` for T1–T5. That room packed armed-dungeon `left`/`right`/`thrust` wind×4 strike×3 rec×3 (1554 cells; 6 undead frames that clip at FIGURE stay on `over`). Zombies still use `over` (claws, no DIRS).

**Compare (`node tools/roblox-doll.js --quick`, 554 jobs, both hands + span + angle):** bow **0.0 / 0.0 / 36.2 px / 0.0°**; crossbow **0.0 / 0.0 / 24.8 px / 0.0°**; musket full-aim and reload **0**; musket **partial aimBlend** worst **hand1 3.3 / hand2 109.8 / span 108 / 60.1°** (web 3D tip vs doll during the raise); two-hand claymore grip/hands/tip **9.5 px**, span **126 px** (2D packed identity vs 3D `Weapons2D` length), angle **0.0°**; axe / mace / book / 1H sword hands **≤0.1**, span 68–157 px is the same 2D-vs-3D size gap. Knight T1–T5 stand miss **1756 / 1753 / 1749 / 1740 / 1735**, walk **1522 / 1497 / 1490 / 1478 / 1474** (same ballpark; T5 plate matches web without Diff_*).

- **Not this stage:** Studio play-test. 3D imported weapons. Musket raise in-between. Web’s open-cavity mouth (packed mouth is a scaled closed line). Web’s 3D smear ribbon (Roblox uses four gray stamps). Staff GIF (same `Gear.twoHanded` path as bow). Six clipped undead extra-dir cells.
- **Tests:** `luau --codegen test.luau -a quick` (twoHanded, bow string hand, fierce/tired brows, smear, Doll.has T1–T5 all 8 classes both genders, goblin/troll left/right/thrust cells). `node tools/roblox-doll.js --quick`.
- **Sizes:** atlas **117 → 155** sheets. Place **72.61 MiB** (`rojo build`, 76133166 bytes). Hard limit 100 MB; this stage under 95 MB. Diff_* −33 MiB, extra foe dirs +~17.5 MiB luau.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox two-handed grips, faces and enemy side swings',
  'Spirit Tunnels on Roblox now puts both hands on bows, crossbows, guns and two-handed blades, opens the attack face, draws a gray swing trail, and plays dungeon enemy side and thrust swings.',
  ['Zombie Waves', 'Party two-handed weapons and dungeon enemy swings on Roblox now follow the web poses more closely.'],
]
```

## 2026-12-30 (be) — Last menu polish before play

Party arch fills the column from the Class/Appearance tabs down; the character fills that opening (portrait scale 0.92). Map button is a wide landscape thumb with a padded label. Creator tile names wrap to two lines inside the tile and the Search box is drawn. Phone Settings/Back sit on their own row above the roster; the arch cap stays inside the portrait so it does not cross the Start bar. Joining players see the host’s party, pick their own slot and looks, and start as that member. Home window ViewportFrame still needs a Studio play — unconfirmed.

- **Not this stage:** Studio play-test of the home ViewportFrame (camera, Decals in WorldModel, lighting, Field untouched). Hair/clothing tints. Web attract’s live Game sim.
- **Tests:** `luau --codegen test.luau -a quick` (arch at tabs, landscape map, creator wrap + search, phone nav row, guest HostParty / pickSlot / looks, guest host slot is not a button).
- **Sizes:** place **87.81 MiB** (`rojo build`, 92076203 bytes). No new packed pictures. Hard limit 100 MB; this stage under 95 MB. Merged on top of party-pose atlas 117 sheets.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu last polish',
  'Spirit Tunnels on Roblox matches web party rectangles, creator labels, phone nav, and lets joining players pick a slot and looks before the host starts.',
  ['Zombie Waves', 'The Roblox menus match the web menus more closely, including friends who join.'],
]
```

## 2026-12-30 (bd) — Party attack, block, bow, gun and cast follow web poses

A rest sword that never moved through a swing was worse than the old films. `WeaponPose` now runs web `comboPose` (Hermite keys from `WeaponAnims.styles`) for every class and held shape that has a style — blade, blunt, dagger, staff, book, fists — at the same wind/strike/rec clocks as `Swing`. Combo step `n` is 1-based on Roblox (`combo.n+1`); chained steps keep the previous blade as `from` (web `swingFrom`). `angDiff` matches `js/10-input.js` (`a−b` on the short arc), so recover lands on rest and the guard stance points the same way as web.

Block/parry uses `guard.stance` hand `[ahead, right, height]` and weapon `a`/`tilt`. Bows use `{a:0,z:0,ext:1.3}` plus `bowStringPoint` / draw 0..0.55s. Muskets use `musketPose` (aimBlend, recoil 0.2s, reload bob). Cast is mood `aim` + aimBlend 1. Crouch, slide, down, get-up and revive use `DollPose` / `FallPose` from `js/59-falls.js`. Eating and drinking have no web body pose. Back facings stay gameplay views `{1,2,3,5,6,7}`. Hurt flash is `Color3.new(1+hurt*0.55)` (decal multiply stand-in for web `flashing()` add). Mage stowed dagger is still `a=0,z=42`, face `2.356`.

**Compare (same facing, view, clock, pose, whole figure, weapon + mouth):** dest-px grip. Worst weapon-tip / hand on a full swing: knight atk **0.6 / 0.2**, engineer **0.3 / 0.0**, cleric **0.2 / 0.0**, barbarian **0.2 / 0.1**, mage **0.2 / 0.0**, ranger **0.1 / 0.0**, bard/carpenter cut **0.2 / 0.0**. Block **0.0 / 0.0** every class. Bow **0.0 / 0.0**. Gun **0.1 / 0.0**. Cast **0.1 / 0.0**. Down/revive ~**4 px** (weapon hidden). Stand outline after packing origin: knight **182**, engineer **134**, mage **225** (dagger angle), ranger **3872** (2D bow vs 3D string). Pixel miss on attack is still tens of thousands: web 3D `Weapons2D` + smear vs packed identity sprite; outline vs fill is that gap, not the grip.

**Size:** extra overlay _sheets_ dropped (no second copy of the pixels). `hair_*` / `eyes_*` / `mouth_*` / `beard_*` stay as **736** atlas _names_ pointing at the same `doll_look_*` cells with feet origin (`oy + 108×k`) so menu `Looks.pic` still finds unshifted hair. `dump-review.luau` `emit("hair-default", "hair_m_spiky_2")` is a debug name, not a second sheet. Party walk/cut films were already gone. Squeeze trimmed empty pixels and aliased identical cells (each name keeps its own origin). Atlas **140 → 117** sheets. Place **87.92 MiB** (`rojo build` 92188327 bytes) — above 85, under 100. Outfit `Diff_*` is 33 MiB and still used. Extra foe `left`/`right`/`thrust` films: **960** cells, about **16 MB** packed; **87.87 + 16 > 100**, so armed dungeon swings still use the `over` cell.

- **Not this stage:** Studio play-test. 3D imported weapon models. Spear/thrown styles (none in web `WeaponAnims`). Extra foe swing dirs.
- **Tests:** `luau --codegen test.luau -a quick` (sword moves, combo recover → rest, attack mouth 2.8, block raises, bowDrawFrac, musketPose). `node tools/roblox-doll.js` (30 fps GIFs).
- **Frame cost:** 5 party × 17 layers + 60 foe films = **145** visible; script **0.27 → 0.34 ms**/frame. Budget 90 + 60.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party swings, blocks, bows and guns match the web poses',
  'Zombie Waves on Roblox now moves each party weapon through the web combo, guard, bow draw and musket aim, with the mouth open on a strike.',
  ['Zombie Waves', 'Party attacks and blocks on Roblox now follow the web poses.'],
]
```

## 2026-12-30 (bc) — Menu hair, pose, phone bar, Islands dock window

`forceHair` was dropping packed class hair then placing `doll_look_hair_*` (oy shifted −108k for idle-film feet) on `M_head`, so the overlay sat on the chest and every portrait looked bald. Overlays now use `hair_{id}` (unshifted). Default slot hair is the packed class layer. Bust crop pins art y=8 through the chin so tiles show the style. Every male and female hairstyle has a hair layer inside the head tile (luau). Menu / creator pass `menuPose` to DollDraw: open eyes (`clock` 1.6), no weapon, hands on hips. Phone party: classes first, arch cap sits below the class row, `partyBody` clips above the map/Start bar. Laptop: kit one item per line, map label padded beside the thumb, character scaled inside the arch. Creator tile labels are a full line; clothes read **Class clothes** (villager coat is not packed). Home window is a client-only ViewportFrame of the Islands dock at web ATTRACT_ZOOM; 2D fallback/`IslandDock.preview` uses IslandPaint (Islands `=` roads are web’s plank boards) plus prefabs, party and zombies. Field is restored; it stops when the menu closes. No server / Game.luau.

- **Not this stage:** Studio play-test. Hair/clothing tints (packed cells are already coloured). Villager coat sheet. Web attract’s live Game sim (spells, campfire FX). Proof PNGs cannot show ViewportFrame (they show the same IslandDock.preview the live fallback uses).
- **Tests:** `luau --codegen test.luau -a quick` (hair-in-head-tile, menuPose, IslandDock restores Field and paints plank-coloured dock, phone class-then-portrait with arch below Bard, map beside thumb, kit line height).
- **Sizes:** place **90.43 MiB** (`rojo build`, 94824935 bytes). No new packed pictures. Hard limit 100 MB; this stage under 95 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu hair, pose and Islands dock window',
  'Spirit Tunnels on Roblox now draws the chosen hairstyle on menu portraits and creator tiles, uses web’s unarmed menu pose, and shows The Islands dock in the home window without touching the run.',
  ['Zombie Waves', 'The Roblox menu portraits and home window match the web menu more closely.'],
]
```

## 2026-12-29 (bb) — Menu seed is the run; creator heads; home dock fight

The Zombie Field seed on the menu is the land you play. `waveLand` from web `js/04-world.js` is now `WaveLand.luau` (same mulberry32, hash2D, fbm2D, trees, river, spawn ring). Changing the seed, New random map, or Start sends that seed through `MenuParty.encode` → `PlayStart.begin` → `Game.setMap` → `Field.load(Maps.get("field", seed))` → news `map(id, seed)` so every client loads the same land. The preview is `MapPreview.raster` of that generator. Ten seeds (7, 1, 42, 99, 12345, 481516, 999999, 2024, 314159, 65536) match web tiles, heights and spawns (`mapSum` / `spawnN` / cell samples). Packed `Field.json` is no longer the run. Islands keep their authored map; seed controls hide there.

Creator look tiles are live `DollDraw.stampGui` heads (`MenuDoll.bust`), web hair names, a scrolling 72px grid, only visible rows stamped. Brows / Mustache / Marks / Extras and hair-colour swatches stay hidden until they paint. Name, gender, clothes, turn and randomize sit on the left. Default clothes are web’s Plain clothes. The arch sits on the portrait box. Chat is hidden while the menu is open. Class and button type uses Garamond (web `--display`). Phone party scrolls to the character, stats and kit. Home Islands is a close dock crop of the same picture as the map thumbnail, clipped inside the arch, with moving party and foes.

- **Not this stage:** Studio play-test. Hair/clothing tints on DollDraw (separate; character agent owns that file). Villager coat sheet (plain clothes currently draw knight T1). Doll rest pose is still the packed weapon hold, not web’s hands-on-hips. Attract is the Islands close iso + stamped dolls/foes, not a live Game sim.
- **Tests:** `luau --codegen test.luau -a quick` (WaveLand 10 seeds, PlayStart seed 99 reloads Field, look heads, phone scroll). `node tools/dump-waveland.js` vs `roblox/game/dump-waveland.luau` — 10/10 match. `node tools/check-roblox-data.js`.
- **Sizes:** place **90.42 MiB** (`rojo build`, 94816273 bytes). No new packed pictures. Hard limit 100 MB; this stage under 95 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Zombie Field seed is the map you play',
  'Spirit Tunnels on Roblox now builds the procedural field from the same seed as the web game, so the menu picture, New random map, and the run are one land.',
  ['Zombie Waves', 'The Roblox menu seed now builds the map you fight on.'],
]
```

## 2026-12-29 (ba) — Party AI: retreat uses facing, bow/crossbow match startSwing

Badly hurt companions fall back behind `ctrl.face` (web `aiRetreat`), not last-walk `heading`. From there they still shoot a ranged weapon. Bow and crossbow companions both use web’s `w.range` path: pay stamina, set reload from `w.reload / attackSpeedOf` (crossbow also the knight spike), no extra `mind.cast`. Bowman with a crossbow actually fires. Engineers place a turret then keep fighting like web — they do not camp the gun.

- **Not this stage:** Studio play-test / `.rbxl`. `aimProjectile3D` (arrows stay 2D). Perched platforms.
- **Tests:** `luau --codegen test.luau -a quick` (retreat behind face, bowman crossbow pays stamina and reloads, no invented cast). `node tools/roblox-party-parity.js` (20 seeds, mean ± SE).
- **Still vs web:** 30 Hz vs 60 Hz. RNGs differ. 2D arrows vs web 3D aim.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-29 (az) — Main menu equal-to-web: numbers, maps, party, home, creator

Class Health is `round(hp * SC.base)` (Knight 30, not 120); Engineer sits before Ranger, same as web `Object.keys(CL)`. `tools/roblox-game.js menu` writes `MenuStats.luau` from `defaults.json` and the look lists; the luau check fails if the card disagrees. Map pictures use web snow/forest/water colours, trees, the party mark and zombie spawns on the packed Field/Islands the run loads. Seed is typed or rolled. Party arch is 44% of width so the character stands in the tall frame; blurbs wrap; subclass and weapon sit in the arch; roster tabs are head-and-shoulders; the map button is bottom-left with its picture and seed. Phone classes are five columns including Bard; ally names ellipsis. Headings use **Garamond** (closest built-in to Cormorant/Georgia); body and buttons use **Gotham / GothamBold** (closest to system-ui 400/600). Home puts Multiplayer where web does (Roblox invite); the window shows The Islands at web zoom with party members via `DollDraw.stampGui` and foes via `FoePose.pic`. Creator look tiles use packed `doll_look_*` (head coordinates). Claude save/comment and the level editor stay out. MenuDoll is a thin wrapper around `DollDraw.stampGui` so the menu cannot drift from the game.

- **Not this stage:** Studio play-test. Live per-seed `waveLand` (other seeds still show packed seed-7 Field). Hair-colour tints, brows/mustache/marks/extras art, clothing-colour tints (lists and controls are there; the doll drawer does not paint them). Attract is Islands iso + stamped dolls/foes, not a live Game sim. Web P2P lobby; level editor.
- **Character agent:** look-picker tiles still need a head-and-shoulders bust per style (web draws the face with that hair); tiles now use `doll_look_*` overlays, not film `hair_*`. Packed look tiles for `brows_*` / `mustache_*` / `blemish_*` / `acc_*`. Hair-colour and clothing-colour tints on DollDraw. Attract window is not the live Islands Game at `ATTRACT_ZOOM 16/22`.
- **Tests:** `luau --codegen test.luau -a quick` (Health 30, Engineer before Ranger, MenuStats vs web formula, five phone class columns + Bard, snow/water map pixels, look tabs, Multiplayer on home, MenuDoll calls stampGui). `node tools/check-roblox-data.js`.
- **Sizes:** place **90.41 MiB** (`rojo build`, 94803112 bytes). FoeArt (ay) was **91 MB**. This stage adds **no packed pictures** — only luau — so the place did not grow. Hard limit 100 MB.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu class numbers and map pictures match the web',
  'Spirit Tunnels on Roblox now shows web class Health, Engineer before Ranger, the packed map you fight on, and the web party/home/creator layout.',
  ['Zombie Waves', 'The Roblox menu now uses the web class numbers and map pictures.'],
]
```

## 2026-12-29 (ay) — Zombies and dungeon foes use web FoeArt frames every draw

Web `js/59-foeart.js` paints parts once into a baked canvas and stamps one image (`WALK=8`, `IDLE=4`, `WIND=4`, `STRIKE=3`, `REC=3`). Roblox was showing only the 8 walk cells (even k plus `_w1/3/5/7`), so attacks and idle looked like a frozen walk. This stage films the missing idle/wind/strike/rec/hurt cells (claws also land + odd fall; armed also block) at 2×, keeps **one ImageLabel per foe**, and sends pose `n` plus look 0–31 in the existing horde packet (look used to wrap at `*16`, so troll 19 drew as bomber). `FoePose` ports `count` / `pick` / ownPace recover windows from web. Health, damage, speed, AI and hit clocks are unchanged.

**Cost (60 foes + 5 party, lua compose):** visible **145** before and after (60 films + 5×17 doll layers). Script **0.23 ms** walk-name pick vs **0.32 ms** `FoePose.pic` + `Doll.plan`. Live parts would be ~8 paint pieces × 60 = 480 + 85 dolls = **565** instances — too heavy; no far LOD switch (web also stamps one baked frame). `ZOMBIE_LOD_NEAR` 36 is sim skip, not draw.

**Compare (same facing, view, clock, pose, whole FoeArt scratch):** 144 rows, 0 missing, worst max **39** miss **4** (troll odd-walk, ox/oy round). Armed `left`/`right`/`thrust` were not filmed this pass so those swings use the `over` cell (size). Web-only looks not in Roblox spawn: bear, trader, demon_red/blue/prince.

- **Not this stage:** Studio play-test. Extra swing directions. Party attack/block (still rest weapon).
- **Tests:** `luau --codegen test.luau -a quick` (FoePose n, packet look 19, idle/wind/strike pics). `node tools/roblox-foe.js` (30 fps GIFs). `node tools/check-roblox-data.js`.
- **Sizes:** atlas **140 sheets** / +1192 pose pics. Place **91 MB** (`rojo build`). Extra DIRS skipped so the add stayed ~16 MB of sheets.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox zombies and dungeon foes match the web walk and swing frames',
  'Zombie Waves on Roblox now plays the same baked idle, walk, wind-up, strike and recover pictures as the web game for every zombie type and dungeon enemy, including the troll boss.',
  ['Zombie Waves', 'Zombies and dungeon enemies on Roblox now move like the web game.'],
]
```

## 2026-12-29 (ax) — Doll comparison uses the same mouse, frame, and weapons as web

The 40,000-pixel rest misses were mostly a bad test: web treated the doll as `ctrl` and turned the head toward a mouse behind it, the crop cut hair and weapons, and the two sides could disagree on view / hair / blink before pixels were counted. Live frames now put the mouse along facing (and a second gaze_left/right pair with the same mouse on both sides), pad 80 px so hair and weapons stay in frame (416×544), and skip a row only when those asserts fail (0 skipped this run).

**Fixes from the corrected pictures:** both gloves (`hand` + `hand-2`). Mage default is the web start kit — tome plus the sidearm dagger `makeMember` gives every book; the large blade in the GIFs is that dagger, not a 3D tome. Packed `Weapons2D` identity art is `doll_weapon_{itemId}` for every shop/loot weapon (bows keep a draw suffix). Hair follows web: party-slot default on the packed cell, player choice as `doll_look_hair_*` with origin in the head’s own coordinates (eyes/mouth/beard the same). Shared menu stamp is **`DollDraw.stampGui`**. T1–T5 stand/walk jobs run for every class.

**Looked at 4× and 30 fps GIFs (knight, mage, cleric, barbarian walk/run/turn/attack):** front rest/walk for knight/cleric/barbarian/engineer/bard/carpenter is in the slight-edge band (outline ~90–150). Mage rest/walk ~3.3k — dagger is present on both sides but a few degrees off. Ranger rest/walk ~5–7k — bow string/angle. **Not done:** block (mage 67692), cuts/attack GIFs (weapon still in rest while web swings; mouth stays idle), hurt flash, ranger bow, mage dagger angle.

- **Not this stage:** Studio play-test. Attack/block/cut pose match. 3D imported weapon models.
- **Tests:** `luau --codegen test.luau -a quick` (two gloves; mage stowed dagger; clock-0 eyes open; `hairOnFilm(look, className)` slot default; instance budget 90). `node tools/roblox-doll.js` (1126 jobs, 0 setup skips). `node tools/check-roblox-data.js`.
- **Sizes:** atlas **111 sheets** / 8122 pics (136 item weapons, 736 head-space look aliases). Place **76 MB** (`rojo build`). Frame parts: 5 party × 17 kinds = 85 doll layers + 60 zombie films = 145 visible; budget 90 + 60.
- **Menu:** `DollDraw.stampGui(box, { className, look, feetX, feetY, scale, partyIndex, clock = 0, stride = 0, prefix = "d", weaponId, secondaryId, tier, face })`.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party dolls match the web rest poses',
  'Zombie Waves on Roblox now draws each party member from the same nested body parts, both gloves, and the web’s weapon pictures, including the mage’s starting dagger.',
  ['Zombie Waves', 'Party characters on Roblox now match the web rest poses.'],
]
```

## 2026-12-29 (aw) — Party AI vs web: held-body bites, axe numbers, order menu

The comparison now starts both games when a zombie is within 12 tiles and steers the held body at zombies only (not other party members). Close melee walks in to weapon reach×0.9 like web. Throwing-axe, rune AI ranges, sight, stride and subclass `aiDist` come from `tools/roblox-game.js` into `Numbers.luau` so they cannot be typed apart. Carpenter stands close (web `alternateStats.aiDist`), bowman mid with the crossbow, nun far. Companions only notice zombies on a sensed tile with line of sight, like web `computeVis` sense. Bard finishes a song before switching instruments. Order list: checkboxes on On their own, Attack a target greyed with none in sight. Heal / revive / potion / retreat scenes report reaction time. Mid-fight `~` keeps health, credit, reload, swing and standing orders on that body; the guard drops on the one you leave (web `switchControl`).

- **Not this stage:** Outfit layers. Studio play-test / `.rbxl`. Perched 3D platforms. Web bow/musket 3D aim (`aimProjectile3D`).
- **Tests:** `luau --codegen test.luau -a quick` (throwingAxe from Numbers; carpenter/bowman/nun aiDist; parked Knight close melee walks in; switch vitals). `node tools/check-roblox-data.js`. `node tools/roblox-party-parity.js` (20 seeds, 3 behaviours × knight/mage/cleric/barbarian, 12 classes, orders, menu pictures).
- **Still vs web:** 30 Hz vs 60 Hz. RNGs differ. Zombies pick the nearest living member (first in party order on a tie), same as web. Ranger/bowman shot damage can still differ because Roblox arrows are 2D.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-29 (av) — Original hair no longer floats at the held character after ~

Designer: “when you switch, PC originals' hair still renders” / later “floating in center.” After `~` the Humanoid root is moved onto the companion you hold (camera centre). Three things could put hair there without a body: the Roblox avatar (hair accessories / face / layered clothes the client never hid, or that ApplyDescription put back), overlay and DollDraw layers left at the last Humanoid pose (including a picture that loads late), and Player attributes that mixed the held look onto the parked Knight.

The avatar is hidden on server and client, again after appearance loads, including Texture and LocalTransparencyModifier — a dummy without hair would not have shown this. Overlay and DollDraw layers of a hidden, removed, or renderer-changed figure park off-world. Looks, clothes, block, crouch, slide, face, torch and orb used to _draw_ a body are that body’s; the HUD satchel still reads the one you hold.

- **Not this stage:** Studio play-test / `.rbxl`. Outfit Diff_* layers. MenuDoll.
- **Tests:** `luau --codegen test.luau -a quick` (8a4ce51 mix writes Mage hair on the Knight card and leaves Texture hair visible; current hide + draw looks fail that; Knight→each companion and back, companion→companion, walk/crouch/slide/block/down/death, two players; parts-based dolls and picture fallback; no hair without a body at the held spot).
- **Reproduced:** likely cause from a mock (avatar Handle/Texture/layered clothes still visible after snap-to-pilot), not Studio. Call it likely until the owner plays it.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox switch no longer leaves the original hair floating',
  'Switching party member on Roblox no longer leaves the first character’s hair hanging in the middle of the screen.',
  ['Zombie Waves', 'Switching characters on Roblox no longer leaves the original hair floating in the middle of the screen.'],
]
```

## 2026-12-29 (au) — Main menu match: party card, maps, creator grid, party of 7

Phone home no longer covers TUNNELS with the arch; Version history and Credits stay inside the panel. Party setup puts the heading in the top bar, the character inside the arch, then name, subclass and a Usual/weapon choice below. Phone party classes sit on a panel that fills the column. Settings and map choice use the web dim; the Settings title sits in the panel, each key in its own box on the right, plus Facing and Controls guide. Map choice draws a picture of The Islands and the packed Procedural field (top-down 0.92 ms, iso-step-2 1.71 ms on the baked seed-7 export — live `waveLand` is not in the port). The creator is a tabbed grid of hair/eyes/mouth/beard from packed look art, with turn, clothes and gender; web Claude save/comment tools stay out. Party size follows web PARTY_MAX=7 for Waves and Dungeons, separate from the Roblox 4-player server cap. Doll.plan for 7 is ~1.75× the pooled instances of 4 (77 vs 44) and still well under a millisecond; fill uses the six companion classes. MenuDoll sizes parts by packed pixels ÷ atlas `k`, passes a running clock and the party slot, and uses slot hair from `Looks.defaultHair`.

**Web settings not in this port:** Edit mode (no in-run editor), Graphics / render scale and soft lighting (Roblox draws the world), AI detection (no captions on packed art), Captions, Export save (DataStores), Keyboard map layout editor, Touch button size / swap sides (Roblox jump/move), Ignore Ctrl+W (no browser tab), Wheel step / smoothing (mouse-delta look; hold vs toggle is ported), Settings search (tabs instead of one scrolling card).

- **Not this stage:** Studio play-test. Live per-seed `waveLand` (baked Field/Islands only). Hair-color tints (styles packed, not recolors). Brows/mustache/marks/extras (no packed art). Attract is a clustered walking party, not The Islands fight — no packed zombie dolls. Web Claude creator tools.
- **Tests:** `luau --codegen test.luau -a quick` (title vs arch, name vs character, news/credits inside the panel, weapon choice, look grid, map picture+seed, key boxes, party of 7, map preview timing, doll 4 vs 7, MenuDoll ÷k and slot hair). `node tools/check-roblox-data.js`.
- **Sizes:** place ~70 MB after the doll agent dropped party films. No new packed UI.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu matches the web party card and map pictures',
  'Spirit Tunnels on Roblox now uses the web party layout with weapon choice, a look-art creator grid, map pictures, and parties of up to seven.',
  ['Zombie Waves', 'The Roblox menu now matches the web party card and map pictures.'],
]
```

## 2026-12-29 (at) — Party dolls compared with live web using real Doll.plan

The earlier 0-pixel “match” was web stamped on web. This stage runs **Luau `Doll.plan`** (same inputs as `init.client`) and stamps packed cells with **`Panels.showDoll` placement** (origin, angle, sx/sy, draw order, eyes, mouth, brows, hair, beard, weapon). Proof GIFs are that stamp beside live `drawWeapon` + `Dolls.body`, weapon included.

**Fixes from that comparison:** nested affines like web `drawBody` (roll around 64,170; bodyScale at the feet; lean at 64,135; head rotate 64,84 then scale 64,86). Weapon/hand use `WeaponPose` combo keys from `defaults.json`, not `(u-0.5)*1.6`. Missing parts are listed; no silent view-2 / T1 swap. Blink squashes eyes at y=54 (closed lids) instead of hiding them. Clock 0 (frozen menu) skips the web `t%3.9<0.12` window so rest eyes stay open. The character you hold looks at the mouse (`gaze`). Packed class hair follows web `defaultHair` slots (knight `m_spiky`/`f_twintails`, mage `m_swept`/`f_long`, cleric `m_slick`/`f_ponytail`, barbarian `m_curtain`/`f_bob`). Omitted `weaponId` uses the class start kit (sword, tome, morning star, greataxe). Party walk/run/cut/crouch/slide/block/cast/down/getup/hurt **films are gone**, including female `fwalk*`/`frun*` that the first strip missed; **idle portraits stay** for Hud. Zombie, dungeon foe, hair/eyes/mouth/beard/armor/slot/ship/dprop/fort pictures still draw from the atlas.

**Menu previews (MenuDoll, not edited here):** heads look huge because ImageLabel `Size` uses packed px × sx and never divides by atlas `k` (usually 2). In-game `Panels.showDoll` does. `Doll.plan` head scale is web’s 1.15 around (64,86). Portraits pass `clock=0` and `partyIndex=0` for every slot — that used to close every eye (`blinkClosed`); rest is open now. Eyes missing was the 0.15 blink squash plus Size ignoring `k`.

**Still vs web (looked at 4× and 30 fps GIFs):** worst-first miss **cleric f hurt 48386**, **mage f walkToRun 47936**, **mage f walkFrac 47308**, **cleric f stand 45578** (358 default-party jobs with slot hair). Full-set earlier: ranger f hurtCut 50630. Body coat/legs/mantle attach. Remaining: weapon is the 2D `Weapons2D` picture on `artGrip` (knight sword short vs live 3D; mage tome is the short book stub, CANON 130 vs live pages); stamp head is a little large vs live (1.15 is web-correct; menu 2× is MenuDoll). Male mage packed hair still reads closer to spiky than live swept. Hurt is Color3 flash vs web `flashing()`. No averages.

- **Not this stage:** Studio play-test. Perfect weapon 3D projection. Smear trails. Zombie/foe dolls. Editing MenuDoll (Size / `k` / partyIndex).
- **Tests:** `luau --codegen test.luau -a quick` (clock 0 eyes open; class hair cells differ; omitted weaponId is the class kit; idle fallback; missing view is nil; comboPose ≠ invented swing; instance budget 80). `node tools/roblox-doll.js` (Playwright, worst-first table). `node tools/check-roblox-data.js`.
- **Sizes:** atlas **65 sheets**, unpacked sheet RGBA **230.20 MB** after dropping 48 female party films (`fwalk*`/`frun*`; male films were already gone). Place **70 MB** (`rojo build`, not zipped). Before doll work the place was **91 MB**; with menu art it was **96 / 100 MiB**.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party dolls use the web’s live poses',
  'Zombie Waves on Roblox now composes the party from the same nested body parts and weapon poses as the browser, instead of six walk pictures.',
  ['Zombie Waves', 'Party characters on Roblox use the web’s live poses.'],
]
```

## 2026-12-29 (as) — After you switch, hits stay on that body

Designer: “current character saps all damage from party members” / “its when i switched teammates.” On the build he played (`8a4ce51`) a hit on the Knight you just left still used `UserId`, so the hurt number, riposte window, “is down”, and zombie-kill numbers read as yours, and the parked Knight only walked at the nearest zombie in 9 tiles. Hurt numbers now follow the body you hold (`pilotId`); a parked Knight runs the same AI as web (block, fall back, items, keepFoe, close melee). Portrait click and “Let me take over” can take the Knight back. Health, burn, knockback and combo stay on their own body. `~` walks party order (knight → mage → cleric → barbarian). The carpenter throws the axe; engineers no longer camp an auto turret; musketeers shoot when loaded and close; bow shots use web radius.

- **Not this stage:** Outfit layers. Studio play-test / `.rbxl`. Perched 3D platforms.
- **Tests:** `luau --codegen test.luau -a quick` (8a4ce51 `id ~= UserId` fails the current hurt/dealt rule; 10 parked-knight bites would all be self on 8a4ce51 and none now; ~ / portrait / Let me take over; combo and zombie target stay; parked Knight blocks; two players; 10s wave). `node tools/roblox-switch-log.js`. `node tools/check-roblox-data.js`.
- **Still vs web:** 30 Hz vs 60 Hz. RNGs differ. Web still piles more bites on the body you hold; a fighting parked Knight on Roblox takes a larger share of the 10s wave.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-29 (ar) — Main menu polish: party start, attract, host/guest

The menu now matches web spacing and alignment: centered button labels, uppercase spaced version/credits with a dividing line, modes that are not both highlighted. Party setup uses the web forge: class emblems, roster portraits, the selected member standing in the arch with Health/Stamina/Mana bars and a named starting kit, and Start the Waves. The in-menu creator puts the body on the left and named hair/eyes/mouth/beard swatches on the right. Settings theme shows the six window thumbnails plus fight-in-window; keys are labelled rows; sound has the five volume bars. Play sends the chosen classes, subclasses and looks; the server checks them against the allowed list and starts that party, including the class you play. Guests see “Joined — waiting for the host to start.” and cannot pick the map; Begun hides the menu for everyone. The home window runs the attract fight from the game’s dolls. Brows, mustache, marks and extras stay hidden — the atlas has no packed art for them.

- **Not this stage:** Studio play-test. Web letter-spacing on the title (Roblox TextLabel has none). IM Fell / Cormorant — nearest Roblox fonts unchanged. Independent SFX/music buses (Roblox master volume only). Full Game sim in the attract window (four idle dolls in the window instead of The Islands fight). Creator.html face grid, colours, clothing, brows/mustache/marks/extras. Settings Facing/Graphics/AI/Edit mode (Roblox tabs). Archived wave maps. Live map-preview canvas.
- **Tests:** `luau --codegen test.luau -a quick` (4 sizes × 12 screens; player class change; guest cannot start; unknown classes refused; chosen ranger/cleric/engineer start the run; kit names; theme thumbnails; ally drop). `node tools/check-roblox-data.js`.
- **Sizes:** packed UI art unchanged **5.38 MiB** (windows 2.70, backs 1.52, frames 0.75, arches 0.33, icons 0.07). No new sheets. Place ~96 MiB of 100.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox menu starts the party you picked',
  'Spirit Tunnels on Roblox now starts the run with the classes and looks chosen in the menu, and the home window shows the attract fight.',
  ['Zombie Waves', 'The Roblox menu now starts the party you picked.'],
]
```

## 2026-12-29 (aq) — Party AI and damage share measured against the live web game

The previous party traces never ran web AI (self-compared formOffset, scripted rails, pinned knight). `node tools/roblox-party-parity.js` now runs the real web `update()` in Chromium (Zombie Waves, default party, AI on, nobody pinned) and the same seeds through Roblox `Game.step`. Companions notice zombies around the party without line of sight, prefer a marked target, turn at 12 rad/s, inscribe runes (crowd ≥3 at the foe), shoot the musket when not charging, walk unfinished forts, pick bard instruments, auto-use class abilities (charge lane, mark toughest, swivel/glyph turret at 3+ or a heavy, carpenter barricade, glyph fold), and kite as a cleric only when piled or a nun / not ordered close. The parked Knight after `~` fights in the close band. Health bars and hit flash on companion cards follow the body that was hit.

- **Not this stage:** Outfit difference layers (other agent). Studio play-test / `.rbxl` for the designer. Perched 3D platforms. Campaign `supporting()`. Carpenter `throwingAxe` (no flying-axe sim).
- **Tests:** `luau --codegen test.luau -a quick` (face lerp, musketeer shot, companion card hit/bars). `node tools/roblox-parity.js` shells `roblox-party-parity.js --quick`. Full: `node tools/roblox-party-parity.js` (20 seeds, 3 behaviours × knight/companion, every class, orders at 5s/15s). Order menu pictures from OrdersMenu/Hud layout vs a web `openOrders` screenshot, PC and phone, SourceSans ASCII labels.
- **Still vs web:** 30 Hz vs 60 Hz; RNGs differ so traces are averages across seeds. Carpenter throwingAxe is missing. Musketeer bayonet thrusts are not `swing` news. Mage-musketeer shoots less while inscribing. Web still concentrates bites on the body you hold; Roblox spreads them (the close-band Barbarian eats more when you pilot a companion). Heals, revives and item use were 0 on both sides in these 12–20 s wave-1 windows (unmeasured).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-29 (ap) — Main menu matches the web menu

The boot screen was a dark stack of plain buttons. It now uses the web home layout from `js/17-menu.js` / `css/game.css`: mahogany wood, pointed arch panel, ivory Play, the arched window with a living idle preview, Fondamento (Gothic/Runestone Antique, Brass Garamond, Barebones SourceSans). Play opens Zombie Waves and Dungeons; party setup, character creator (gender, hair, eyes, mouth, beard, clothing), settings (all six themes, rebindable keys, volume, touch), version history, and credits. Campaign, editor, invite codes, and a public lobby list are left out because Roblox servers handle joining — no dead buttons and no “Campaign is not in this build.” Menu lives in `Menu.luau` / `MenuView.luau`, not Hud.

- **Not this stage:** Studio play-test. Attract fight in the window (web `js/64-attract.js`). Archived wave maps. Letter-spacing on the title (Roblox TextLabel has none). IM Fell / Cormorant web fonts — nearest Roblox fonts named above. Brows / mustache / marks / extras cycle (Looks has hair, eyes, mouth, beard). Setting a companion class before Play (server only cycles in-run).
- **Tests:** `luau --codegen test.luau -a quick` (4 sizes × 12 screens: no overlap, nothing under the Roblox top bar or chat, every button has a destination, start returns waves/islands/delve, Knight slot cannot change class). `node tools/check-roblox-data.js` compiles every `src` script. Proof sheets are MenuView layout simulations beside the designer web screenshot, not Studio.
- **Sizes:** packed UI art `src/client/uiart` **5.5 MB** (half-res backs, full arches/windows/frames, 80×80 class icons). Place file **95 MB**.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox main menu matches the web menu',
  'Spirit Tunnels on Roblox now opens on the same arched mahogany menu as the web game, with Zombie Waves, Dungeons, party setup, the character creator, themes, and version history.',
  ['Zombie Waves', 'The Roblox menu now matches the web menu.'],
]
```

## 2026-12-29 (ao) — Party dolls: web parts every frame

Designer: animations are stuttery; equal the web; rework only where Roblox cannot. Outfit-difference pose-align tooling stays on `cursor/outfit-pose-align-07c2`, not this ship.

**Causes (measured, not guessed):**

- **Real, primary:** `Pose.party` swaps baked cells. Walk **8.35 pic/s** (6 cells, 3.2 tiles/s, 2.3-tile cycle; ~120 ms hold). Run **13.36 pic/s**. Idle breath **1.91 pic/s**. Own walk over 2 s at 60 fps: **8.00 picture changes/s**.
- **Real, turning:** `facingHeld` **8 snaps** per 360°. Web gameplay `spriteFacing` **6 snaps** (skips E/W). Dolls use the 6.
- **Not the stutter:** own position at 60 fps is **0.053 tiles/frame** (smooth). Companion `Interp.at` at 18 Hz, **0.01 tile** snaps, **100 ms extra lag**, uneven packets: speed stddev **0.125 tiles/s**, max step **0.056 tiles** — small next to an 8 Hz picture swap. Face attributes at 0.05 rad are the turn _target_; companions already ease toward them.
- Zombies use **8 walk cells** (`Pose.zombieWalkCell`); same class of hitch. Not started. Dungeon foes are the same baked-cell pattern. Porting them would mean filming `foeart` parts + a foe `movementPose` (no party lean/hair), on the order of one sheet per archetype, not started.

**Trial held, then the rest of the party:** export web `cached()` parts (legs, coat, mantle, skin, hair, tail, hands) plus a **rest-pose weapon** still, per facing and outfit tier, for knight, mage, cleric, barbarian, ranger, engineer, bard, carpenter, both genders, T1–T5. Port `movementPose` / `spriteFacing` / lift / crouch to `DollPose.luau`; draw every frame with pooled panels (`DollDraw`, nothing created per frame). Stamp-replay vs live `Dolls.body`: **stand/walk/run max 0–3, miss 0, outline 0** on every class. Turn/crouch/slide/block/cast/down/get-up/cuts: **~17–21 pixels**, outline 0 (non-cached face strokes). Hurt: **flash tint** (web `flashing()` scratch+filter), not a different body.

**Closest methods where a part changes shape:**

- Weapon: rest-pose blade rotated around the torso pivot (no reach stretch, no smear; bows/muskets stay the rest picture).
- Blink: hide the eye overlay for 0.12 s of each 3.9 s cycle (not packed closed lids).
- Hurt: Color3 flash.
- Gaze: companion overlay eyes do not track the mouse (web `face()` does).

- **Size:** doll sheets 112–116, **3672 cells**, ~0.84 MB luau / **16.43 MB** unpacked RGBA. Party films stay in mixed atlas sheets (dropping pic names would not shrink the place; a full repack is a later job). Outfit pose-align branch not merged.
- **Frame:** `Doll.plan` **0.0076 ms/frame** for a 5-person party (Luau). **55** pooled panels (10 parts + hidden film) × 5; 0 per-frame Instance.new. Phone/PC Studio MicroProfiler not measured here. Five dolls + 60 zombie films is ~115 panels, in the same class as the current horde budget.
- **Not this stage:** deleting mixed party films; zombie/dungeon-foe dolls; Studio play-test; bow-string / musket pose films.
- **Tests:** `luau --codegen test.luau -a quick` (picHz, facing snaps, companion 0.01+100 ms lag, instance budget 55). `node tools/roblox-doll.js` (Playwright). `node tools/check-roblox-data.js`. GIFs are web live vs part replay at 30 fps, labelled simulations, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party walks in the web’s own poses',
  'Zombie Waves on Roblox draws the party from the web’s body parts every frame instead of six walk pictures, so the step matches the browser.',
  ['Zombie Waves', 'Party walking on Roblox matches the web’s own poses.'],
]
```

## 2026-12-29 (an) — Party damage credit and companion orders equal to web

The character you hold was taking hits and XP that belonged to the rest of the party, and companion orders were a one-column list with the wrong Hold/Fight sharing an id. Incoming bites already went to the member zombies aimed at; the sap was (1) spike/ballista kills always credited to `members[1]`, (2) damage numbers after `~` still keyed off the Knight’s UserId, (3) clustered nearest-living first-wins (same as web). `Fort.place` now stores `f.by` like web `f.by = m`. Hurt numbers use the piloted body. The order list is the web RimWorld two-column WHERE / DO NOW / FIGHTING / ON THEIR OWN: Hold here vs Fight: Nobody, Go and hold a spot, Shift+click everyone, short right-click on a companion or their card (touch tap on the card). Class defaults match `AI_CLASS_DEFAULTS` (ranger far, not knight close). O is scores again, not orders.

- **Not this stage:** Studio play-test. Perched platforms / 3D height in formation. Web `stamina` own-flag shares an id with Restore my stamina; Roblox uses `stamina_own` only in the wire. Draw/animation (other agent).
- **Tests:** `luau --codegen test.luau -a quick` (pinned mage bite not on Knight; after `~` parked Knight bite not on mage; spike `lastBy` is the builder; `hurtNumberOther` follows `ctrl`; Hold here does not set fire=hold; ranger dist far; Go row; two-column layout). `node tools/roblox-parity.js` 60s traces (idle mage d=2.18 far, cleric 0.50 mid, barbarian 1.41 close). Compile of every `src` script.
- **Still vs web:** order menu is ScreenGui not canvas; world RMB uses viewport distance 28 not `ZS`; companions do not climb web platforms.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox companions take their own hits and orders',
  'Zombie Waves on Roblox credits spike kills to whoever built them, shows hurt numbers on the body you hold after ~, and opens the same two-column companion order list as the web game.',
  ['Zombie Waves', 'Roblox companions take their own hits and follow the same orders as the web game.'],
]
```

## 2026-12-29 (am) — T2–T5 outfits as T1 + packed difference layers

Designer hold-back of `26124d5`: Dye LUT + 1-bit masks kept T1 hair and poses, but the clothes were a recolor, not the web outfits (mage white hem went brown; no cape/pauldrons), knights and feminine bodies never matched (`|` is not alternation in Luau), and EditableImages from a finished promote were never destroyed.

Worn T2–T5 (and subclass T1+ that is not the parent film) now compose the T1 body film with a **clothing-only difference layer** filmed from web `drawEnt` at the worn tier, same T1 hair/face/weapon. Face, eyes, hair outline and sword stay the T1 pixels at full resolution. Palettes are **per outfit** (median-cut, seeded with `OUTFIT_TIERS` trim/metal/cloth) so rare gold and white survive. Encoding: **pal128 full-res**. Next better (pal256 full-res clothing-only) is ~+4.2 MB zlib / ~+6.5 MiB .rbxl and would go over the 95 MiB cap. Half-res pal256 was the fallback, not used. Complete set: 110 outfits, 16,620 cells, every class, both genders, every pose/dir on that gender’s T1 film. No Roblox image uploads. No steel plate on any class outfit. Until a job is ready the person stays entirely on T1, then switches once. One composed sheet per frame, shared, freed when nobody wears it.

- **Not this stage:** Studio play-test. Campaign Venor/Beatrice excluded. Carpenter has no packed feminine T1 film (same as before). pal256 / lossless do not fit.
- **Tests:** `luau --codegen test.luau -a quick` (isFilmPic without `|`; every class+gender T2–T5 non-empty; stubbed hold/step/release destroys what it created; pic is nil until ready; non-clothing pixels identical to T1; clothing vs web stated pal128 max-channel tol 255 including AA alpha; pose cycles still one prefix/one hair, would fail on `26124d5`). `node tools/check-roblox-data.js` compiles every `src` script. Proof grid + GIFs are the real OutfitDiff pipeline vs web `drawEnt` (simulation, not Studio).
- **Sizes:** `.rbxl` **89.55 MiB** / zip **70.53 MB** (67.26 MiB), under ~70 MB zip and 95 MiB place. Packed luau 35.0 MB. Film 403 s, rss ~800 MB (node+Chromium). Packed 11–1346 KB/outfit (avg 311 KB). `mage_idle_2` compose 0.50 ms / 62 KB.
- **Still vs web:** pal128 banding on cloth/gold; hair AA fringe can keep the T1 clothing-edge colour; T1 baked ground shadow; feminine coverage is the packed T1 feminine film (8 poses for most classes, 56 for knight/bowman).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox outfits match the web clothes on every pose',
  'Zombie Waves on Roblox draws each class’s T2–T5 clothes from the web outfit on the full walk and attack film, keeping the T1 hair and sword sharp.',
  ['Zombie Waves', 'Roblox outfits match the web clothes on every pose.'],
]
```

## 2026-12-29 (al) — Recolor worn outfits on the full T1 film

Designer hold-back of `39a2de6`: plates-off was right and the compact T2–T5 drawings looked faithful, but in play they almost never appeared and they flashed when they did. Pose.party fell back to the T1 film for every missing cell (`mage_walk1` → `mage_t3_walk2` → `mage_walk3`; mage hair flipped because T1 has baked hair and T2+ was filmed with m_spiky). Compact films (480 cells, sheets 112–121) are dropped.

Worn T2–T5 outfits now recolor the existing T1 film: `OUTFIT_TIERS` cloth/metal/trim (and shades) map through `Dye`, with a 1-bit clothing mask from `node tools/roblox-game.js clothes-mask` so skin, hair, eyes and weapons stay. Same poses and the same hair as T1. Load on demand, one sheet per frame, shared by everyone in that outfit, freed when nobody wears it. Subclass ladders (nun, musketeer, bowman, glyph_engineer, mage_musketeer) dye the parent film the way web `outfitOf` does. Feminine bodies use the packed T1 feminine film.

**Missing vs web (geometry, not a packed detail layer):** T2 hem trim / straps; T3 vest / pauldrons; T4 gilding, shoulder+3, hem+2; T5 cape, shoulder+5, hem+4; class-specific extra pieces. A clothing-only detail film covering every pose did not fit the ~60 MB zip cap, so this ship is recolor alone.

- **Not this stage:** Studio play-test. Geometry extras listed above. Campaign Venor/Beatrice excluded.
- **Tests:** `luau --codegen test.luau -a quick` (every class, both genders, tiers 1–5, dirs 0–7, stand/walk/run/crouch/slide/swing/cast/block/down/get-up: one prefix, one hair, distinct frames == T1; would fail on 39a2de6). Dye 0.52 ms / 55 KB for an 80×173 cell; mage outfit estimate 149 ms / 15.9 MB (288 cells); real `mage_idle_2` 0.41 ms / 61 KB. Masks: 53 sheets, 1012 KB luau, 2380/2380 T1 body cells. `node tools/roblox-parity.js` (added-lag 0.000). Compile of every `src` script. `.rbxl` 57.43 MiB / zip 43.08 MiB (45.17 MB, under ~60). Proof GIF + grid are Dye pipeline vs web `drawEnt` (simulation, not Studio).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox outfits keep their colour on every pose',
  'Zombie Waves on Roblox recolors each class’s clothes on the full walk and attack film so the outfit and hair no longer flash between frames.',
  ['Zombie Waves', 'Roblox outfits keep their colour on every pose.'],
]
```

## 2026-12-29 (ak) — Clothing T3–T9 real classClothes films

Designer hold-back of `8a4ce51`: plate overlay on robes was wrong. `showsTierOverlay` is off; `usesPlateLayer` is only the web generic chestplate (`!armorClass` and not the class kit). Mage/cleric/nun/bard/ranger coats never get `armor_<dir>`. Visual tiers 2–5 are filmed from web `drawEnt` (`mage_t2_idle_2`, `t3_cut00_2`, …) for compact poses (idle 0–7, walk2 cardinals, crouch/slide/attack dir 2). Mage trial: 60 cells, 2 sheets, +0.53 MB. All unique drawings (knight, mage, cleric, barbarian, ranger, engineer, bard, carpenter): 480 cells, 10 sheets (112–121), +5.0 MB data. Clothes sheets load when someone wears T3+, per class prefix, not at boot. Subclass ladders (nun, musketeer, bowman, glyph_engineer) share the parent film, matching web `outfitOf`. Feminine T2–T5 unfilmed (T1 feminine film).

- **Not this stage:** Studio play-test. Feminine T2–T5. Run/hurt/full 8-dir cut sets. Campaign Venor/Beatrice excluded.
- **Tests:** `luau --codegen test.luau -a quick` (no plate on any `armorClass` item; cloth classes; `mage_t2_` packed off the boot pack). `node tools/roblox-parity.js` (added-lag 0.000). Compile of every `src` script. `.rbxl` 61.26 MiB / zip 46.0 MiB (48.23 MB, under ~60). Proof grid is atlas film vs web `drawEnt` (simulation, not Studio).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox clothing tiers match the web outfits',
  'Zombie Waves on Roblox films each class’s T3–T9 clothes from the web drawing and no longer stamps knight plate on robes.',
  ['Zombie Waves', 'Roblox clothing tiers from the web outfits.'],
]
```

## 2026-12-29 (aj) — Mage orb leak, Islands packs/art, clothing overlays

Held `5f21e2a`: a mage light created a neon ball every frame (looked up on the sprite, parented to workspace). One orb per party id now; hide on off; destroy on switch/death/leave/map/restart. Fire vs white matches web `orbOf` (including mage_musketeer) with trail + bob; white heat is 0. `binds` only stores a valid encoding of known actions/keys, max 400 chars. Islands map-change loads **waves then ships** (not ships instead of waves). Dock planks have board gaps; `signal_tower` at 103,111 is the upper wooden platform; tall_grass uses `plant1` films. Clothing T3–T9 reuses the armor overlay tinted with `OUTFIT_TIERS` metal (0 extra atlas sheets).

- **Not this stage:** Studio play-test. Unique T3–T9 straps still unfilmed (overlay only). Campaign excluded.
- **Tests:** `luau --codegen test.luau -a quick` (MageLight 300-frame leak vs 5f21e2a, orb/burst/crossbow instance budgets, `Keys.validEncode`, `artModes` islands, signal_tower + grass, clothing overlay tints). `node tools/roblox-parity.js` (added-lag 0.000). Compile of every `src` script. `.rbxl` 59.32 MB / zip 44.54 MB (under ~60 MB; overlay adds no atlas sheets). Proof images are atlas/IslandPaint simulations, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox mage light, Islands packs and clothing overlays',
  'Zombie Waves on Roblox keeps one mage orb, loads Islands art packs together, and tints clothing tiers on the existing armor overlay.',
  ['Zombie Waves', 'Roblox mage light, Islands and clothing overlays.'],
]
```

## 2026-12-29 (ai) — Catch-up to web `a1dd9b8` (waves, party, light, burst, crossbow, clothing)

Merged `origin/main` `a1dd9b8` into `roblox` (no force-push). Numbers from `node tools/roblox-game.js patch-numbers` (loot clothing; no atlas film). Movement from (af) is unchanged.

- **Waves (#300 / #303):** Half as many standing at once, evenly spaced runners, catch-up levels after the three warmup rounds, double kill XP (`levelsPerRound` 2), and wave-clear XP from wave 4 (`Waves.clearXp`). Roblox still pays wood/iron at 90% plus the web floor/clear XP.
- **Party:** Lifting keeps going while the helper is hit (`down.hitSlow` 0.5); REVIVING count and a bigger bar; party rows flash red on a hit and on going down. Companion stride/blast wait were already matched. Paid full-party revival stays Roblox-only; paid single revive at the supply post stays.
- **Light / keys (#301):** **L** toggles party torches and mage orbs (two-handed stow). Skill tree is **U**. Hints, keymap, and saved binds migrate `skills=L` → U.
- **Firebolt burst:** Tier-1 `shotEnd` on a body, wall, or ground spawns 9 shards, 14 sparks, 4 smoke puffs, a ring, and a 2s scorch (`js/26-fx.js fireboltBurst`).
- **Crossbow:** RMB aims; crouch shortens `aimRaise` by `crouch.spread` 0.7 and speeds the stirrup pull. Reload widget draws the string and seated bolt.
- **Clothing:** All 70 armor items (14 ladders × tiers 1/3/5/7/9) in Numbers. Everyone starts in their Tier 1 kit; gamble can roll clothing and upgrade a companion. Stats from the item (armor, stamina, speed). Filmed sprites are still the Tier 1 drawing — unique T3–T9 straps/pauldrons need a looks film.
- **Maps / chat:** Switching Field ↔ Islands ↔ Dungeons clears forts, Decor, and Island albedo. Roblox chat is pinned bottom-left, off the party rows; typing in it does not move, attack, or jump.
- **Not this stage:** Studio play-test. Campaign, Venor, cutscenes, dialogue page, editor tools excluded. Web P2P lobbies/chat excluded (Roblox has its own). Archived wave maps still low priority. Atlas not regenerated (still 111 sheets).
- **Tests:** `luau --codegen test.luau -a quick` (clear XP, lift-while-hit, L/U keys, FireFx counts + shotEnd, crouch aim/pull, 70 clothing items, map leftover forts, partyTop vs chat). `node tools/roblox-parity.js` (added-lag still 0.000). `node tools/check-roblox-data.js` compiles every `src` script. Proof images are simulations, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves catch-up: light, burst, clothing and chat',
  'Zombie Waves on Roblox matches today’s web rounds, party lift, L for light and U for skills, firebolt bursts, crossbow aim, and five clothing tiers.',
  ['Zombie Waves', 'Roblox Waves catch-up with light, bursts and clothing.'],
]
```

## 2026-12-28 (ah) — Firebolt path, Islands prefabs, airship crop, hair, E kit

- **Firebolt after ~:** The live client dropped `shot` news `n[8]` (the caster id) and always spawned the bolt at the server row's `x,y`. After switching to the Wandering Mage that row can still look like the parked Knight if you compare to predicted feet. Unpack now passes `by`; the body you hold uses predicted feet (same as the flame stream). A normal Waves party (clustered spawn, walk, `fire_bolt`) is covered. WalkSteer order from (ag) is unchanged; movement from (af) is unchanged.
- **Islands:** Ground is `js/67-islandlook.js` islandGround per pixel (web hash2D, foam, six water depths, paths, plank boards, wind ripples) mapped as an albedo Texture on each Ground part, not 5×5 flat bands. Dock scenery is the original `prefabs.json` boxes (huts, crane, lamps, benches, flags) on Wood/Metal, not one timber block each. Collisions unchanged.
- **Airship:** Hull UV is `art * p[8]` packed pixels (large_0 is 538 of 996, not the whole cell). Propeller/gear parts from `AIRSHIP_ART.dirs.parts` animate at 8 fps. Size is still 1 web pixel = `STUDS_PER_PIXEL` vs the character film.
- **Hair:** Default `m_spiky` / `f_twintails` is already on the body film. Overlaying it drew a second hair, which floated on crouch because hair cells use idle originY. Default styles skip the overlay; a chosen style still uses originY lift. The earlier “after” picture composited idle+hair twice — that was the illustration, not a second in-game sprite once default overlay is off.
- **F4 / E:** All spells fills the wheel with every web id (not the first eight alphabetically) and the F4 list still picks each one. After `~` the new body is unlocked if All spells is on, and E opens the wheel on any class while the kit is on (the old SpellRadial.open returned false for anyone but Mage/Cleric). Ranger/Engineer/Bard/Barbarian E stay mark/turret/tune/charge when the kit is off.
- **Not this stage:** Studio play-test. Campaign excluded. Spell/combat balance unchanged. SFX still not uploaded. Atlas not regenerated.
- **Tests:** `luau --codegen test.luau -a quick` (clustered-spawn fire_bolt + news `by`, hairOnFilm, hull `p[8]` crop + parts every heading, IslandPaint vs ocean, prefab box counts, ranger E with a book). `node tools/roblox-parity.js`. `node tools/check-roblox-data.js` compiles every `src` script. Proof images are atlas/simulations plus a web gameplay-camera shot, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves firebolt, Islands port, airships and hair',
  'Zombie Waves on Roblox fires from the party member you hold, draws Islands docks from the web prefabs, crops airships with spinning props, and sits hair on each head.',
  ['Zombie Waves', 'Roblox firebolt origin, Islands prefabs, airships and hair.'],
]
```

## 2026-12-28 (ag) — Switch-cast origin, F4 kit, Islands look, hair, airship scale

- **Firebolt after ~:** Switching onto the Wandering Mage still fired from the parked Knight. The stream ran before the held body's walk, and flame news had no pose. WalkSteer now runs first; flame/hose/water news carry `x,y`; the client uses predicted feet for the body you hold. Instant `fire_bolt` already left `m.x,m.y` of the pilot. Four-player bolts stay on each player's own body. Movement from (af) is unchanged.
- **F4 DEV kit:** **F4** opens a visible panel (web `js/52-devlab.js` subset). **God mode** toggles `devGod` (refills hp/sta/mana each step, skips party damage). **All spells** unlocks every web book spell on the body you hold, including the Knight, without writing saves. Off = normal play. Class E abilities (charge, mark, turret, tunes) stay on E, not the spell book.
- **Islands:** Shore is ISLE bands (foam / shallows / water1–3 / deep / sand / path / plank) with 5×5 merges instead of one brown/blue slab. Dock huts and props are timber boxes. Collisions and layout unchanged.
- **Hair:** Crouch/slide use the body pose's originY vs idle so hair sits on that head. Companions without Looks use their gender default, not the PC's hair.
- **Airship:** Packed cells included the propeller strip (~991 px vs hull 527). Display crops to `js/66-airshipart.js` and sizes at 1 web pixel = `STUDS_PER_PIXEL`. Camera (iso FOV 20) was not the zoom. Packer crop added for the next atlas regen; current Atlas is unchanged.
- **Not this stage:** Studio play-test. Campaign excluded. Spell/combat balance unchanged. SFX still not uploaded.
- **Tests:** `luau --codegen test.luau -a quick` (switch+walk+fire_bolt/firebolt origin, four-player bolts, All spells + Knight cast, god on/off, hair originY, packed-too-tall ship vs AIRSHIP_ART, IslandLook bands). `node tools/roblox-parity.js`. `node tools/check-roblox-data.js` compiles every `src` script. Proof images are atlas/simulations, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves switch-cast, F4 kit, Islands and airship scale',
  'Zombie Waves on Roblox fires from the party member you hold, has an F4 god/spells kit, sharper Islands shores, and airships at web size.',
  ['Zombie Waves', 'Roblox switch-cast, F4 kit, Islands and airships.'],
]
```

## 2026-12-28 (af) — Switch seq, every-frame draw, bursted inputs

- **Found (on `02c58d3`):** (1) The client has one rising `inputSeq`, but `Game.applyMove` compared it to the _body_. `switch`, control orders and `fresh()` on restart left a companion at 0, so after ~48 inputs the server rejected every move (`seq > last + 48`). (2) `control()` only stepped `pred` at 30 Hz, and `Snap.draw` keep snapped to that pose, so 60/144 Hz frames were still and a key waited for the next tick; small replay errors also snapped. (3) `applyMove` acked seq immediately. A burst of more than two samples dropped later jumps while still advancing seq; 45 remotes/s dropped hitch catch-up.
- **Fix:** Switch / control copy the player's last seq onto the new body; restart folds the highest seq onto the Knight. Inputs queue and `Game.step` processes one; seq advances only then, so a burst still delivers its jump and its stop. Admit 90 remotes/s into the queue. The client previews leftover dt with current keys (`SimMove.preview`) so a press moves this frame at 60/144 Hz; `Snap.draw` follows one frame of motion and eases larger corrections.
- **Not this stage:** Studio play-test. Campaign excluded. Combat/content/balance unchanged.
- **Tests:** `luau --codegen test.luau -a quick` (switch after 3 s, switch-back, control order, restart, 60/144 Hz preview, burst jump+stop, four players). `node tools/roblox-parity.js`. Compile of every `src` script. GIF is a SimMove simulation, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves switching and walking stay smooth',
  'Zombie Waves on Roblox keeps walking when you switch party members, and your figure moves on the next frame even with ping.',
  ['Zombie Waves', 'Roblox switching and walking stay smooth.'],
]
```

## 2026-12-28 (ae) — Predicted web movement (no SNAP tug)

- **Cause (proven on `0e3953d`, with 200 ms added ping):** One key never reached the screen on the next frame. The client ran `Stance.tick` + constant-speed `Move.advance` and sent unnumbered `steer`. The server ran `Stance.drive` accel/friction, then `Snap.place()` tugged the Humanoid CFrame toward that delayed pose. Jumps used `Humanoid.JumpHeight = jump.up * STEP * 2`, not web `vz`/`gravity`. At 200 ms the SNAP error sat past `keep` (0.62 tiles) every walk, so the figure rubber-banded. Turning and wall-slides fought the same tug because client speed ≠ server speed.
- **Fix:** Shared `SimMove` is the web locomote (`Stance.drive` + jumpV 7.8 + gravity 24) on both sides. The client sends only numbered inputs (seq, steer, face, crouch/sprint/jump), never a position. It predicts every sim tick and draws every frame. On a `MoveSeq` update it restores the server pose and replays unacked samples; `Snap.draw` eases small errors and hard-snaps teleports/switch. Other players, companions and zombies stay on `Interp`. The server unit-clamps steer, rejects stale/far-ahead seq, allows two samples per step, and caps 45 move remotes/s. `CharacterJumpHeight` is 0. Slide `slideT` now increments on the start frame, matching `js/11-update.js`.
- **Not this stage:** Studio play-test. Campaign excluded. Combat/content/balance unchanged.
- **Tests:** `luau --codegen test.luau -a quick` (prediction vs `Game.step`, 200 ms replay flush, cheat steer, stale/ahead seq, per-step inbox, jump apex, walls, four players, `Snap.draw`). `node tools/roblox-parity.js` (web exporter vs sim/game traces, delay 0/100/200, dt60). `node tools/check-roblox-data.js` compiles every `src` script. GIF is a SimMove simulation, not Studio.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves walking matches the web game',
  'Zombie Waves on Roblox now predicts your steps with the same movement as the browser, so walking stays smooth even with ping.',
  ['Zombie Waves', 'Roblox walking is smooth and matches the web game.'],
]
```

## 2026-12-27 (ad) — LocalScript actually compiles

- **Cause (proven):** `UserInputService.InputEnded:Connect(function(input)` was closed with `end` instead of `end)`. Luau refuses to compile the LocalScript, so none of it runs: default camera, World() terrain, no HUD, no loading text, no BootFail. The 9s Studio video matches that. `luau --codegen init.client.luau` failed with `Expected ')'` before the fix and reaches `GetService` after it. The same missing `)` is in git `3452920`; that commit could not have run this LocalScript either if built from this source.
- **Not the cause of this video:** `run.begun`, Rojo script location, and the 5bd2a3e Boot.start/need/bootFail wrappers. Those never ran. PlayStart→Game was a real footgun and is still gone; it was not what left 5bd2a3e on terrain.
- **Fix:** Close InputEnded with `end)`. Restore the `3452920` load path (`follow(0)`, `Hud.loading`, `pcall(Panels.load)`, wait for Ground). No BootFail/need/Boot.start on the client. Dungeons/Islands (`PlayStart` Game-free + server `play`), kinematic walk, and Roblox-only party revive kept.
- **Not this stage:** Studio play-test of this build. Campaign excluded.
- **Tests:** `luau --codegen` of `init.client.luau` and `init.server.luau` (parse/compile; runtime is GetService without Roblox). `node tools/check-roblox-data.js` fails on a bare `end` after InputEnded. `luau --codegen test.luau -a quick`. Place file contains `end)` after InputEnded.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves client script compiles again',
  'Zombie Waves on Roblox was sitting on empty terrain because the client script did not compile; that parse error is fixed.',
  ['Zombie Waves', 'Roblox client loads again.'],
]
```

## 2026-12-27 (ac) — Boot no longer stuck on 3D terrain

- **Cause:** `67c0f42` made the LocalScript `require(PlayStart)` before `Hud.loading` / the isometric camera. PlayStart required `--!native` `Game` (~3760 lines). The client compiled the whole sim, never reached loading text or sprites, and Studio sat on World() terrain. Working `3452920` did not require PlayStart (or Game) on the client.
- **Fix:** PlayStart requires `Boot` only (`CLIENT_SAFE`). Menu pack/label helpers live on Boot. `Boot.start` is the real join sequence (require, yielding unpack, Ground wait) with a 90s load timeout and 15s Ground timeout. A failed require or missing Shared/Horde/News/Act/Ground shows a full-screen BootFail / Hud.loading message instead of a silent field. Dungeons/Islands buttons, kinematic walk, and Roblox-only paid party revive are unchanged.
- **Not this stage:** Studio play-test of the new boot. Automated luau + source scan only. Campaign excluded. SFX still not uploaded.
- **Tests:** `Boot.start` happy path, PlayStart→Game, require throw, EditableImage error, hung unpack timeout, missing Ground; server `Game.new` + `begun=false` + join/step + `PlayStart.begin`. `node tools/check-roblox-data.js` refuses `require("./Game")` from every client module and from shared except `Game.luau`. `luau --codegen test.luau -a quick`. Place file grepped for the fix.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves loads again after a stuck boot',
  'Zombie Waves on Roblox was sitting on empty terrain after a bad client require; it now unpacks pictures and shows an error if loading fails.',
  ['Zombie Waves', 'Roblox boot loads again.'],
]
```

## 2026-12-27 (ab) — Play buttons, party revive, kinematic walk

- **Play buttons:** The boot menu has Play Zombie Waves, Play The Islands, and Play Dungeons. Clicks go through `PlayStart` on client and server (same function the tests press). The rest timer does not run until Play, so Dungeons can no longer fail because a wave already started behind the menu. In-game rest picker is right-aligned under Skip so the wave slate, Skip, and party cards do not cover it. Host checks use the Knight, not the body `~` is holding.
- **Party revive:** Whole-party buy on a wipe is still Roblox-only (300, then 600, 1200…; everyone up at 25% on the same wave). The Revive button sits above Play again on a high ZIndex board and fires as soon as the offer news arrives. Supply-post slot 6 still revives one dead member mid-run.
- **Stutter:** Client Humanoid WalkSpeed no longer walks at the same time as the server sim. The figure uses `Move.advance` from the same steer the server uses. Crowd separation is server-only (it was applied on the client _and_ the server, then SNAP tugged). Camera follows the figure with no extra XZ ease. F3 still splits hitch vs SNAP.
- **Measured (luau --codegen, not Studio):** menu wait 0.00 ms/tick (was counting the rest timer). Solo rest 2.22 ms. Crowded 40: 1.69 ms. Crowded 300: 3.71 ms. Play Dungeons 1.50 ms. mapBar Islands 7.22 ms (Field.load). SNAP: one walk step 0.107 tiles = keep; eight uncorrected Humanoid steps = lerp (the old hitch); kinematic residual 0.05 = keep. Full bot run slowest step 16–23 ms at 30 Hz.
- **Not this stage:** Studio play-test, uploaded SFX, archived wave maps. Campaign excluded. Automated luau + parity only.
- **Tests:** `PlayStart.click` for menu / mapBar / revive, HudView overlap at 800/1280/1920, host vs `~`. `node tools/roblox-parity.js`. `luau --codegen test.luau`. `npm run check`.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves, Islands and Dungeons actually start',
  'Zombie Waves on Roblox waits on the boot menu until you pick Waves, The Islands, or Dungeons, and walking no longer fights the server.',
  ['Zombie Waves', 'Roblox mode buttons and smoother walking.'],
]
```

## 2026-12-27 (aa) — Customization, deaths, airships, loading

- **Deaths:** Zombie deaths use the web game’s `DeathArt` / `FoeArt.fall` (hurt pose, rotate, fade). The eight ship-drop FALLS apply only while a zombie is leaving an Islands airship (`air` packet byte). Extra CLAWS.fall cells `_f1`/`_f3` are packed.
- **Gender / looks:** Menu Appearance swaps filmed feminine bodies (`fidle`, `fmage_idle`, …) so the character changes. Hair (150), beards, eyes and mouths are layered 2× overlays; faces stay on the body film. Armor `eq.body` draws `armor_{d}`.
- **Inventory:** Held item follows the pointer as a ghost the size of the item (web `itemBox` at the mouse). 7×7 grid paints spanning boxes; cells under the ghost go green/red. Rotate and equip unchanged.
- **Settings:** Esc/K rebind rows (WASD/LMB/RMB stay locked) and a theme cycle matching `css/themes.css`.
- **Islands:** Four airships from `maps.json`; plank drop uses FALLS squash while in the air.
- **Horde / companions:** `Fort.pathCost` already detours flow around walls. Companion stride easing from web `478632a` (ease 9 / dodge 20).
- **Shop revive:** Supply-post 6th slot (key **6** and the 6th tile) revives the first dead mid-run (`da3d7bc`). The wiped-party offer is **kept** (web removed it).
- **XP:** Waves kills give double XP (`levelsPerRound` 2), matching `b2fc09d`.
- **Loading:** Boot unpacks HUD/idle/grounds only. Play loads waves or delve before the run starts. Hair, carpenter, and ships unpack during the menu / map change, not on the loading bar. Not all 111 sheets at join. Dungeons no longer decode every leftover sheet.
- **Firebolt:** Impact burst of untextured flame shards (`d141211`).
- **Building:** Chip lists pieces 1–9 (wall through piano).
- **Not this stage:** Archived wave maps, uploaded SFX, Studio play-test. Campaign excluded. Automated luau only.
- **Tests:** `node tools/roblox-parity.js`. `luau --codegen test.luau` (Death vs Falls, Looks feminine/hair/armor/ships/eyes, class-kit armor skip, Keys, Themes, Ships.board, companion pace, shop revive slot 6, 111 sheets).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves shows hair, deaths and airships',
  'Zombie Waves on Roblox now uses the web death animations, a gender that changes the body, layered hair and armor, and the Islands airship drop.',
  ['Zombie Waves', 'Roblox customization, deaths and airships.'],
]
```

## 2026-12-27 (z) — Faster decode, preload, satchel grid, carpenter, menu

- **Decoder:** Luau `Pixels.bunzip` vs `Pixels.inflate` on the same pixels (71 sheets). Without codegen: boot 40.8s bz vs 7.3s deflate; dungeon/fort 12.9s vs 2.8s. With `--codegen`: boot 12.1s vs 3.7s; play 3.8s vs 1.5s. Per-sheet during play with codegen: troll 144ms bz vs 86ms deflate; fort 229ms vs 81ms. Bzip2 is slower on every path, including mid-run loads (Anthony's stutter risk). Sheets are **raw DEFLATE** again. Compact 71-pack kept; carpenter film appended (75 sheets).
- **Preload:** `Panels.load` unpacks **all** sheets on the loading screen (core 0–70%, dungeon/forts 70–100%) so play never hitch-decodes. Smoothness over zip size.
- **Inventory:** Web 7×7 `fits` / `autoPlace` / `eq` slots. **Tab** grid, click pick/place, **R** rotate, right-click use/equip. `eq.body` armor stacks in `hurtMember`. Item `w`/`h`/`armor`/`heal` from `defaults.json` via `patch-numbers`. Held item does not follow the pointer. Not Studio.
- **Carpenter:** Unique `carpenter_` film (168 pictures, sheets 72–75) from web `classClothes`. `Pose.prefix` uses it when packed.
- **Menu / settings:** Boot overlay: Play Waves, Play Dungeons, portrait class cycle, gender, volume. Keymap still not rebindable; no theme picker; 150 hairs stay baked.
- **Falls / weather:** Eight ship-drop FALLS squash/turn on zombie death. Wind particles when the hash weather is windy. Islands airship drop still missing. Filmed foe fall cells still 3 of 5.
- **Not this stage:** Hair/face picker, key rebinds, theme, armor overlay layers, archived wave maps, uploaded SFX, campaign. Automated luau only — not a Studio play test.
- **Tests:** `node tools/roblox-parity.js`. `luau --codegen test.luau` (deflate sheets, 7×7 inv, 8 FALLS, carpenter film, 12-floor Dungeons).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Waves loads faster and the satchel is a grid',
  'Zombie Waves on Roblox unpacks its pictures before a run so it does not hitch mid-fight, and the pack is the same 7×7 grid as the web game.',
  ['Zombie Waves', 'Smoother Roblox loading and a grid pack.'],
]
```

## 2026-12-27 (y) — Place file under 24 MB (lossless)

- **Zip size:** The def1c32 place zipped to 32.8 MB (over a 25 MB attachment cap). Sheets are now **bzip2** instead of raw DEFLATE, still the same 2× pixels, colours, and faces. Unused leftover sheets (old clipped-zombie packs that no picture pointed at) were dropped and the rest packed tight. Atlas **71 sheets** / boot **50** (wave zombies still at boot; dungeon + forts on demand). Data folder 44 MB → 30 MB. Place ~29 MB; download zip ~22 MB (under 24). `node tools/roblox-game.js squeeze` redid this without re-filming.
- **Boot:** 50 sheets at join, under the 64 EditableImage cap. Dungeon preload starts at `coreSheets+1`.
- **Not this stage:** Carpenter as its own atlas prefix, web 2D satchel grid + rotate, key rebinds, archived wave maps, remaining fall cells, uploaded original SFX. Automated luau only — not a Studio play test.
- **Tests:** `node tools/roblox-parity.js`. `luau --codegen test.luau` unpacks bzip2 sheets (codec `bz`), checks wave zombies stay in the boot pack and the troll stays on-demand, and still runs the 12-floor Dungeons pass.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox place file shrunk without dropping art',
  'Zombie Waves on Roblox still shows the unclipped troll and dungeon furniture, and the Studio file is now small enough to send as an attachment.',
  ['Zombie Waves', 'Smaller Roblox place file, same 2× sprites.'],
]
```

## 2026-12-27 (x) — Unclipped foes, furniture art, bayonet charge, satchel, forts

- **Clip (in-game too):** The troll boss (`foe19`) and other large LOOKS were filmed into a fixed 216×192 cell with feet at y=172. At 2× that box is shorter than a troll (size 0.84), brute, undead, and even wave zombies (size 0.45). Previews and atlas cells were the same crop. `node tools/roblox-game.js foes` now films `FoeArt.frame` at 2× into a scratch that scales with LOOKS.size, keeps the trimmed sprite (original proportions and relative sizes), and **throws** if paint reaches the scratch edge. Generator `assertPicsUnclipped` fails any leftover 216×192 cell. Luau fails any `foe*_` pic still 216×192, and checks the troll is taller than a goblin and taller than 192px. Troll idle is 298×252; goblin 134×136.
- **Atlas:** 98 sheets. Boot `coreSheets` 69 (HUD, party, unclipped wave zombies 63–69). Dungeon looks 10–22 on 70–96, furniture `dprop_*` on 97, original fort pieces on 98. On-demand load still converts each EditableImage to Content then destroys it.
- **Furniture:** 13 dungeon props filmed from web `paintPrism` / `boxModel` at 2× (`dprop_brazier`, table, shelf, …). Untextured Parts remain only if a kind has no pic.
- **Forts:** 19 pieces (`fort_wall_wood`, gate, spikes, ballista, piano, …) filmed from `js/12-forts.js` at 2× onto sheet 98. Forts command now appends after the current atlas instead of overwriting sheet 48.
- **Bayonet:** Matches web `js/07-combat.js` / `js/11-update.js`. **V** starts a 1.0s fix/remove. While fixed, LMB thrusts (0.45s, 0.7s cooldown, 0.16 of musket damage, reach +0.6, 8 stamina, 0.12 lunge) and does not shoot. Musketeer AI closes in to 3, charges by 6, slacks 1.5, leash 9. Reload pauses while bayonet-busy or in water.
- **Musket / rune HUD:** Five load tiles (R/G/X steps) with a pan sweet-spot gauge; Explosive / Piercing / Volley rune tiles with counts.
- **Clothes (compared to web `classClothes`):** Not palette-only. Each class already draws unique shapes on the filmed sprites (knight plate, mage fastening, cleric stole, barbarian sash, bard sash, engineer/carpenter apron). Carpenter is the only subclass with its own outfit table; nun / musketeer / bowman / glyph_engineer share the parent drawing (`Pose.prefix`). The “14 ladders × 5 tiers (~70 outfits)” note was wrong for Waves: that five-tier path is campaign Venor/Beatrice (`CHARACTER_OUTFIT_TIERS`), excluded here. The Waves supply post does not sell clothing (repairs, bandages, potions, wood, iron). Armor kits are loot `eq.body` overlays, still unfilmed as separate layers.
- **Satchel / settings:** **Tab** opens a SATCHEL panel (PRIMARY / SECONDARY / TORCH / BODY + pack list; click a row to equip). **I** still cycles. **Esc** / **K** opens a read-only keymap. Not the web drag-grid inventory or rebindable keys / theme picker.
- **Not this stage:** Carpenter as its own atlas prefix, web 2D satchel grid + rotate, key rebinds, archived wave maps, remaining fall cells beyond 0/2/4, uploaded original SFX, campaign. Automated luau only — not a Studio play test.
- **Tests:** `node tools/roblox-parity.js` (movement + visionRange). `luau --codegen test.luau` includes the 12-floor Dungeons run, unclipped foe sizes, fort pics, satchel click-equip, bayonet 1.0s mount + thrust.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox unclipped foes and furniture',
  'Zombie Waves on Roblox no longer cuts off the troll’s head, shows original dungeon furniture and fort pieces, and uses the web musket bayonet charge, satchel key, and reload widgets.',
  ['Zombie Waves', 'Unclipped foes, furniture art, bayonet and satchel on Roblox.'],
]
```

## 2026-12-27 (w) — Playable Dungeons; musket, runes, glyphs, extra spells

- **Atlas cap:** Roblox still allows 64 concurrent EditableImages. The generator now writes **101 sheets** at 2×, original colours, faces visible. Boot loads `coreSheets` 62 (HUD, party, wave zombies). Dungeon packs 63–101 load on demand (`Panels.preload`); each sheet is CreateEditableImage → Content → Destroy, so stored sheets can exceed 64. Never hand-edit `src/shared/data`; `node tools/roblox-game.js foes` / `patch-numbers`.
- **Dungeons (playable run):** Rest-phase **Dungeons** on the map picker. 12 floors, four areas (Mines, Flooded Halls, Crypt, Depths), 9/8/6 rooms, furniture as untextured Parts from web `DUNGEON_PROPS` colours, hatch stairs, vault key, secret cracked wall, fountain, graves, spikes, mimics. Goblin / grunt / archer / brute / orc / skeleton / troll / mercenary / undead filmed as `foe{look}_` cells (looks 10–22) so `Pose.zombie` uses original art. Area bosses (troll, orc chief, bone mage, iron brute): summon, enrage ×1.25 speed, quake, volley, blink. Stairs stay sealed while the boss lives and while you stand on the hatch (web: loot first). Floor XP matches `levelsPerFloor`. Killing a floor of foes in luau, then F on the hatch, goes through all 12 floors and returns to Waves.
- **Musketeer:** Portrait cycle includes nun, bowman, musketeer, mage_musketeer, glyph_engineer, carpenter. **R/G** load the flintlock (web steps), **X** dumps, **V** fixes/removes a bayonet (melee instead of a shot; not the full charge lunge). Mage Musketeer: same keys inscribe explode / pierce / volley on a **loaded** musket (5 s each, up to three). HUD strip names the keys.
- **Glyphs / Turn Undead / extra spells:** Mage **Q** cycles Light / Dark / Crossed Eight, click a tile, Shift+click a trap. Cleric **Q** or **V** Turn Undead (nearby undead stun + 12). Mage wheel also has stream, freeze (three shards), lightning (wet surge), firewall (mana per tile), water, air, earth from `Numbers.book`.
- **Clothes:** 13 class/subclass palettes + 4 armor kit names. Filmed sprites already wear class colours. The web shop’s ~70 ladders are not seventy unique drawings in this atlas.
- **Sounds:** `Sounds.luau` now lists all 131 ids / 370 files. Still stand-ins in play. Exact Studio upload is `roblox/SOUNDS-UPLOAD.md` — do not upload or publish from this run.
- **Not this stage:** Full bayonet charge/lunge, 70 unique outfit films, archived wave maps, original SFX in the place, campaign. Automated luau only — not a Studio play test.
- **Tests:** `node tools/roblox-parity.js` (movement + visionRange). `luau --codegen test.luau` includes a 12-floor Dungeons run, musket/runes/glyphs/freeze, vault key, and earlier regressions (interp jump 0.00, Snap jitter, pull-only crossbow).

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Dungeons, musket and glyphs',
  'Zombie Waves on Roblox can start a 12-floor Dungeons run with original goblin, orc, skeleton and boss pictures, and the Musketeer, runes, glyphs and remaining mage spells from the web game.',
  ['Zombie Waves', 'Dungeons, musket, runes and glyphs on Roblox.'],
]
```

## 2026-12-27 (v) — Islands, water, pull-only crossbow, interp jump, double XP

- **Interp jump (companions and zombies):** A new snapshot used to set `from` to the previous destination. If the packet arrived before that lerp finished, the drawn pose jumped (measured **0.50 tiles** at u=0.5). `Interp.push` now starts from the pose currently on screen. Early-packet jump is **0.00 tiles**. After a pause both methods stay put. Snap keep/tau/hard and camera XZ ease are unchanged.
- **Crossbow:** Matches main `cd67459` / #294. **R** opens a 220×200 pull-only widget; pulling straight down latches the string and finishes the load. No quiver, no bolt seat. Companions still reload on a timer. Hip 17° / tight 2.5° aim cone unchanged.
- **The Islands:** Rest-phase map picker (host). 168×150 from `maps.json`, padded south to 168×168 so `Field.size` stays square. Home 86,39. Deep water from 3 tiles offshore (`deepFrom`). Companions and the horde shun deep; the player may swim, spends stamina, drowns after 1.5 s, and drifts toward shore while down. Three named lanes take 45% of a wave. World rebuilds on swap.
- **Water (both maps):** Wade sink still 0.58 of height, now scaled by shore distance (shallow → deep). Walking in water makes cyan rings and a splash on entry. Speed 0.35 already. Seed-7 field river stays shallow (no `deepFrom`).
- **XP:** Web `b2fc09d` — a round is worth two levels (`levelsPerRound` 2), so every Waves kill is double XP. `Waves.xp` matches; `check.luau` xp rows updated to the same until the next `roblox-game.js` export. `Numbers.luau` is not hand-edited.
- **Sounds:** More stand-in ids (steps, hits, splash, bow, bard, coin, crossbow). Still Roblox built-ins — original `sounds/` files are not uploaded this run.
- **Clothes:** Class palettes (knight, mage, cleric, barbarian, ranger, engineer, bard, carpenter). Shop 70-outfit ladders still unfilmed: Atlas is 62 of 64 sheets.
- **Dungeons:** Floor gen (12 floors, 4 areas, 9/8/6 rooms, connected, `reviveHealth` 0.5, boss numbers). `Delve.toMap` loads a floor as Field tiles (stone, flooded hallways on floors 4–6). **Not a playable mode:** goblin / orc / skeleton bodies are not in the Roblox atlas, so there is no dungeon run, stairs, key, or boss fight.
- **Not this stage:** 70 clothing outfits, original SFX uploads, archived wave maps, musket, dungeon foes/furniture, campaign.
- **Tests:** `node tools/roblox-parity.js` (movement + visionRange). `luau --codegen test.luau` covers interp jump 0.50 vs 0.00, pause, pull-only latch, Islands deep/home/lanes, drown numbers, Delve rooms/areas/toMap, double XP vs `check.luau`, and earlier regressions. Automated only — not a Roblox Studio play test. Previews are Field tiles and luau measurements, not Studio captures. Snap/camera were not retuned.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox The Islands, water and a smoother party',
  'Zombie Waves on Roblox can switch to The Islands, wades and drowns as on the web, reloads the crossbow by pulling the string, and no longer jumps when a companion or zombie update arrives early.',
  ['Zombie Waves', 'The Islands, water, crossbow pull, and smoother companions on Roblox.'],
]
```

## 2026-12-27 (u) — Walk, camera, companions and zombies no longer hitch-step

- **Cause (measured in luau, not Studio):** Walking sat the server in `Snap.lerp` every 30 Hz tick. Keep was 0.28 tiles (~2 sim frames at 3.2 tiles/s), and lerp closed 42% of the gap each tick, so the HumanoidRootPart and the isometric camera hitch-stepped. Companions and zombies chased 18 Hz snapshots with an exponential ease that never arrived before the next packet (jitter stddev 0.90 tiles/s vs 0.00 with a one-packet delayed lerp). Camera XZ copied the root instantly, so every tug was on screen. Fog still wrote CFrame on unchanged slabs; party portraits recropped every 0.1 s.
- **Fix:** Keep 0.62 tiles, lerp with a 0.28 s time constant, hard snap at 2.2. Server tugs _after_ the sim step. Companions and zombies draw one send-interval behind and lerp between the last two snapshots (constant walk speed when packets are on time; chase jitter 0.90 tiles/s stddev, delayed lerp 0.00). Camera eases XZ with a 0.055 s constant (iso angle, FOV 20, 2× art, faces, 1:1 balance and server authority unchanged). Fog skips identical CFrames. Walk/idle uses hysteresis. Loadout and portraits skip unchanged class art.
- **F3 overlay (Studio):** Frames per second and hitch count (dropped frames) vs SNAP keep / lerp / hard and error in tiles. `lerp`/`hard` while walking is a motion tug; hitch with `keep` is a GPU/CPU spike. Press **F3** to show or hide.
- **Also in this zip:** Ranger, Engineer and Bard from (t) — portrait cycle, bow, turret, bard tunes — when those tests pass. Islands, 70 clothing outfits, Dungeons and campaign are still later.
- **Tests:** `node tools/roblox-parity.js`. `luau --codegen test.luau -a quick` covers Snap keep/lerp/hard thresholds, snap `k` vs the old 0.42 cut, snapshot-lerp jitter vs chase, extra-class kits, and earlier regressions. Automated only — not a Roblox Studio play test. Frame time in Studio (MicroProfiler) could not be measured here.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox movement no longer hitch-steps',
  'Walking, the camera, companions and zombies in Zombie Waves on Roblox ease between updates instead of hitching toward the server every tick.',
  ['Zombie Waves', 'Smoother walking, camera, companions and zombies on Roblox.'],
]
```

## 2026-12-27 (t) — Ranger, Engineer, Bard; bow; turret; aim cone

- **Classes:** Ranger, Engineer and Bard join Zombie Waves. Party size stays four; left-click a companion portrait to cycle that slot through Mage, Cleric, Barbarian, Ranger, Engineer, Bard. Each extra class is filmed at 2× (idle, walk, run, crouch, slide, block, down, get-up, and a five-cell swing for Engineer and Bard). Faces stay visible. Atlas is 62 of 64 EditableImage sheets.
- **Ranger:** RMB draws the bow (Mount & Blade sweet spot and overhold), LMB looses. **E** marks a zombie in front (8s, +15% damage, 12s cooldown). Companions shoot on a timer.
- **Engineer:** **E** plants a swivel gun. Hold **F** beside it to man it; **F** again picks it up. Companions plant and man their own. The gun uses the Engineer’s block picture.
- **Bard:** **E** cycles lute, snare, protoguitar, fife, protosax, trumpet. Hold LMB to play; songs linger, rhythms last while you play. Guard / power / pace / thrift reach anyone in 8 tiles.
- **Aim cone:** Two ivory lines from the body while a crossbow is held (hip 17°, tight 2.5°) or a bow is drawn (green in the sweet spot, red on overhold).
- **Clothes:** Class palettes from the web painter (the colours already on the filmed sprites). The shop’s 70-outfit ladders are not filmed — two sheets left, and those outfits would need many more.
- **Sounds:** Bow, ballista, musket and bard ids map to Roblox stand-ins until uploads are approved.
- **Not this stage:** The Islands and archived wave maps, musket play, carpenter / musketeer / glyph-engineer subclasses as separate bodies, 70 clothing outfits, Dungeons, campaign.
- **Tests:** `node tools/roblox-parity.js`. `luau --codegen test.luau -a quick` covers bow phases, turret place/pickup, bard cycle and party buff, companion class cycle, extra-class atlas names, sheet cap 64, and earlier regressions. Automated only — not a Roblox Studio play test. Previews are filmed sprites, not Studio captures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Ranger, Engineer and Bard',
  'In Zombie Waves on Roblox you can play the Ranger’s bow, the Engineer’s swivel gun and the Bard’s instruments, with their original pictures and an aim cone on bows and crossbows.',
  ['Zombie Waves', 'Ranger, Engineer and Bard, plus bow and crossbow aim lines, on Roblox.'],
]
```

## 2026-12-27 (s) — Fog cheaper; five-cut companions; zombie walk; crossbow reload

- **Fog:** Hidden ground is still dark, but neighbouring tiles of the same height share one slab instead of one Part per tile. Vision fade and the overlay tick at 12 Hz with the vis compute, not every rendered frame. Tiles the party can see stay clear. Trees, forts, the supply post and the Mystery Chest fade with the same overlay as the web fog canvas, so tall things outside vision no longer stick up through the dark. Lighting haze stays behind the isometric camera.
- **Pictures:** Cleric and Barbarian swings now have all five filmed cells (2×, faces visible). Zombie walks use eight phases: the old even frames plus `_w1/_w3/_w5/_w7`. Knight already had five cut cells.
- **Crossbow:** After a shot, **R** opens the reload widget. Pull the mouse straight down to draw the string, then pick a bolt from the quiver and push it into the rail. Companions still reload on a timer. Right-click aim and hip vs tight spread are unchanged. Touch/gamepad still need the timer until a reload button is wired.
- **Water:** Bodies in a water tile sink by 0.58 of their height, matching the web wade. Speed was already 0.35. Ripples, deep water and The Islands are still later.
- **Not this stage:** Extra classes, clothing, The Islands, Dungeons, campaign.
- **Tests:** `node tools/roblox-parity.js` (movement + visionRange). `luau --codegen test.luau -a quick` covers strip count vs window tiles, vis tiles staying out of slabs, tree cover, pull-latch-seat, player reload not auto-ticking, five-cut atlas names, and earlier regressions. Automated only — not a Roblox Studio play test. Previews are filmed sprites and Vision maps, not Studio captures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox fog, swings and crossbow reload',
  'In Zombie Waves on Roblox, fog no longer stutters, companions show every swing picture, zombies walk on eight frames, and a crossbow is reloaded by pulling the string and seating a bolt.',
  ['Zombie Waves', 'Fog, companion swings, zombie walks and crossbow reload on Roblox.'],
]
```

## 2026-12-27 (r) — Fog of war: dark ground, vision cone, torch

- **Fog of war:** Unexplored ground is black. Explored tiles stay dim. What the party can see is fully clear from the isometric camera. Lighting haze stays _behind_ the playfield (the (q) green-screen fix). Vision is a circle around you plus a cone the way you face; companions add only their circle. Night shrinks both. **3** (belt torch) widens the circle, restores the night cone, and lightens the dim. Enemies and their health bars hide when they are out of sight.
- **Torch:** Starts on for the Knight (web loadout). Toggle with **3** or the torch belt slot.
- **Not this stage:** Companion cut art is still three filmed cells (timing is five). Zombie walks still use four filmed cells (timing is eight). Crossbow gesture reload is still missing; auto-reload and the bar remain. Islands, extra classes, clothing, Dungeons, and campaign stay later.
- **Tests:** `node tools/roblox-parity.js` runs web `visionRange` against Roblox `Vision.range` with the same inputs, plus the earlier movement replay. `luau --codegen test.luau -a quick` covers cone, night, torch, overlay transparency, haze vs camera, and earlier regressions. Automated only — not a Roblox Studio play test. Previews are labeled maps from `Vision.compute`, not Studio captures.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox fog of war matches the web game',
  'In Zombie Waves on Roblox, ground outside what the party can see is dark, night shrinks your view, a torch brings it back, and zombies hide when they are out of sight.',
  ['Zombie Waves', 'Fog of war, night vision and torches work on Roblox.'],
]
```

## 2026-12-27 (q) — World visible again; party cards below the Roblox bar

- **Cause:** Lighting fog used the web _vision_ radii (about 4–16 tiles → 16–64 studs). The isometric camera sits ~146 studs from the ground, past FogEnd, so Roblox filled the viewport with day FogColor `{148,158,148}`. HUD and AlwaysOnTop names still drew; terrain, figures and zombies did not.
- **Fix:** Lighting haze starts _behind_ the playfield (`Look.haze`). Web vision numbers stay for gameplay. Night still darkens ambient and ClockTime; rain is unchanged. The world is visible in day and night.
- **HUD:** Party cards start below the Roblox menu/chat buttons (`GetGuiInset`, at least 58px + 8).
- **Tests:** camera vs vision vs haze; cards sit below the top bar. Automated only — not a Studio play test.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-27 (p) — Movement and animation closer to the web game

Inventory vs web `origin/main` `dbb1554` is in `roblox/PORT-CHECKLIST.md` (every mode, map, class, key, screen, pose, sound, and asset). Campaign stays excluded.

- **Move:** Walking eases in and out with the web `MOVE` numbers (ground accel 26, friction 14, air accel/drag). A jump still works 0.12s after leaving the ground (coyote). Space a moment before you land is a jump buffer (0.14s), including when Roblox eats the Space key.
- **Slide:** Ivory floor puffs (`#d8d0b8`, every 0.09s above 1.2 tiles/s) match the web trail. Distance and stamina are unchanged.
- **Pictures:** A hit tints the current pose instead of swapping to `hurt_`. Companion swings use five timing cells and the nearest filmed cut (0, 2, 3) until the next film. Zombie walks use the web 8-phase cadence on the four filmed cells. Faces stay visible; sprites stay 2×; combo hits still do not shake the screen.
- **Horde:** Snaps at 18 Hz (web MP) and lerp catches that rate.
- **Crossbow:** Right-click aims and tightens spread; hip fire stays wide. Gesture reload and the quiver widget are still missing.
- **Sky:** Day/night 300s, weather spans 75–135s like the web timer, rain heavier in thunder, ClockTime for night.
- **Tests:** `node tools/roblox-parity.js` runs the same sprint→slide→slide-jump inputs through the web `js/11-update.js` movement block and Roblox `Game.step`. `luau --codegen test.luau -a quick` covers coyote, buffer, accel, poses, and earlier regressions. Automated only — not a Roblox Studio play test.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox movement matches the web game more closely',
  'In Zombie Waves on Roblox, walking eases in, you can still jump just after leaving the ground, slides leave an ivory streak, and hits tint the body you are controlling instead of swapping the picture.',
  ['Zombie Waves', 'Walking, jumping and slides follow the web game more closely.'],
]
```

## 2026-12-27 (o) — Slide, stray rot, melee pictures

- **Slide:** Sprint+**C** slides again, and **Space** during a slide is a slide jump, for the Knight and every companion you hold. Distance, speed and stamina match the web game. Plain **C** is still a crouch; a standing jump is still a jump. The sprint key stays counted while C is down (web `canSprint`), so server-authoritative steer no longer cancels the slide.
- **Zombies:** Walking zombies no longer rot after twelve seconds. Chew stuck and stray decay use separate spots, as in the web game (`stillX` vs `strayX`/`stillT`). End-of-wave leftover carry is unchanged. A zombie that truly stands still still decays after 12s + 4s.
- **Melee pictures:** A cut keeps its swing frames when you are hit (web hurt is a face/flash, not a replacement body). Facing holds the last octant near a boundary so cuts and walks do not flicker. The server still walks from steer; small figure error is left to the client instead of a hard snap every tick.
- **Tests:** Input remotes (the same tell() path as the client) through `Game.step` for slide, slide jump, crouch, and stray rot; pose tests that a hurt cut is still a cut. Automated only — not a Roblox Studio play test.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-27 (n) — HUD layout: belt gap, compact cards, wheel, hit flash

- **Belt:** XP sits fully above the hotbar slots with 10px padding, including with mana and infection. The panel grows instead of overlapping.
- **Cards:** Party rows are compact (40/52px), closer to the web roster, with 34px idle faces still readable.
- **Spell wheel:** Tiles are 108×46 on a 176px radius so neighbours no longer overlap. Orders sit below the wave/skip slate.
- **Hits:** Any damage briefly flashes that member's own card. The full-screen flash is still only for the body you hold. Low HP keeps a red edge.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-27 (m) — HUD pass: portraits, loadouts, hurt cards

- **Portraits:** Party cards use idle sprites (faces visible) plus the class emblem, at web-like spacing. Selected row gets the diamond and a bright edge.
- **Loadout:** The bottom panel names who you hold and shows that class's real web hotbar: Knight sword/torch/bandage, Mage tome/dagger/bandage, Cleric mace/bandage, Barbarian axe/bandage. Casters get a 68px mana well on the left of Stamina/Health/XP.
- **Hurt:** A parked member below 25% HP fills the card red, thickens the edge, writes HURT, and keeps a health bar. The screen still only flashes for the body you hold.
- **Slots:** Filmed from the web hotbar at native 160×58 (`slot_{class}_{0-3}` on sheet 47), drawn with Fit so the item art is not stretched into noise.

**Home vs public:** personal/home list only. Do not publish. `release.json` untouched.

## 2026-12-27 (l) — HUD: party switch, hurt flash, readable belt

- **Hurt flash:** The red screen flash (and camera shove) follows the body you hold, matching web `ctrl`. Hitting the parked Knight no longer washes the screen; his party card still shows the damage.
- **Party cards:** Each row keeps that member’s own emblem, name, health, stamina, mana and XP. `~` moves the diamond and selected edge to the companion, and back to the Knight when you switch home — including after damage, downing and revival. The belt bars, XP and spells read the body you hold.
- **Layout:** Stamina, Health, then a thinner gold XP strip (web order). Weapon, bandage and potion sit inside the belt instead of overflowing it. Wave x, timer and resources sit top-right; party cards top-left. The HUD scales with the window. The screen still says **Wave x** only, never a zombie count.
- **Sword:** Click still cuts. No attacking while blocking. No screen shake on combo hits.

**Home vs public:** this Roblox-only test build is on the personal/home list only. Do not edit `release.json`. Do not publish to Roblox from this branch.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox HUD follows who you control',
  'In Zombie Waves on Roblox, the bars and the red hit flash follow the party member you are controlling, companion cards keep their own look when you switch, and the belt is Stamina, Health and a thinner XP strip.',
  ['Zombie Waves', 'The HUD follows who you control, and the hit flash no longer fires for a parked Knight.'],
]
```

## 2026-12-27 (k) — Waves parity: authority, walls, tree, F/E, HP bars

Web baseline `6d823f99557b3020727f6544525bc9a9c4c4b060`. Checklist: `roblox/PORT-CHECKLIST.md`.

- **Authority:** The server walks from steer. It snaps the Roblox figure to the sim and never copies client XZ into the rules.
- **Walls:** Built walls use the web wood/iron costs, show as timber boxes (`#8a6a3a`), block movement, and zombies chew them (`kind.damage`, armored ×4).
- **Skip:** Only the host (first joined player) can skip. Leftover carry is unchanged.
- **Keys:** **F** revive/interact, **E** spell wheel, right-click block. HUD says **Hold F to help up**. The screen still says **Wave x** only.
- **Skill tree:** Three points per level on the radial trees for Knight, Mage, Cleric and Barbarian (web `levels.tree`). Companions still auto-spend.
- **Hurt HP bars:** Horde packets carry an hp share; a short bar sits over a zombie that is not at full health.
- **Sword:** Click still cuts. No attacking while blocking. No screen shake on combo hits.
- **Kept:** paid party revive, wave-skip carry, Mage/Cleric spells, crouch/slide, party sync, gold XP bar, Mystery Chest, 2× sprites and faces, isometric camera (`BACK` from +x+z, FOV 20).

**Home vs public:** this Roblox-only test build is on the personal/home list only. Do not edit `release.json`. Do not publish to Roblox from this branch.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox walls, tree and host skip',
  'In Zombie Waves on Roblox, built walls now show and zombies can chew them, the skill tree gives three points a level for every class, only the host can skip a wave, and you hold F to help a friend up.',
  ['Zombie Waves', 'Walls show and can be chewed, the skill tree matches the web game, and F helps a friend up.'],
]
```

## 2026-12-27 (j) — Combined Roblox test build

- **Together:** Clearer 2× party and zombie sprites, wave-skip carry (N), Mage and Cleric spells from the E wheel, crouch and slide, independent party cuts and companion follow, and the gold XP bar under health.
- **Art:** Crouch and slide frames are filmed at the same twice-web pixels and original colours as idle and walk. Slide sprites still omit the web game’s ivory floor streak.
- **Loading:** Sheets pack more tightly (skyline, cropped width, HUD pictures share leftover space) and DEFLATE unpack copies longer runs at once. Visual quality is unchanged. 46 sheets (42 art + 4 ground), about 25 MB of data, each within Roblox’s 1024 EditableImage size; uncompressed pixels stay under 256 MB.
- **Sword:** Click still cuts. No attacking while blocking. No screen shake on combo hits. The screen says **Wave x**, never a zombie count.

**Home vs public:** this Roblox-only test build is on the personal/home list only. Do not edit `release.json`. Do not publish to Roblox from this branch.

## 2026-12-27 (i) — Experience bar visibility

- **Belt HUD:** A bright gold experience strip sits directly under the health bar (6px tall vs 11px health fill), with a gold outline so it reads clearly against the charcoal belt. A small **XP** label lines up with Stamina, Health, and Infected on the left. It tracks whoever you are controlling (`bodyFacts`, including after `~` party switch).
- **Party cards:** Companion XP uses the same gold fill on a dark track instead of a nearly invisible ivory hairline.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox experience bar easier to see',
  'In Zombie Waves on Roblox, your experience toward the next level shows as a bright gold bar right under your health bar, and updates when you switch which party member you control.',
  ['Zombie Waves', 'A labeled gold experience bar sits under your health bar.'],
]
```

## 2026-12-27 (h) — Party cuts and follow

- **Cuts:** Only the member who actually swings plays a cut. The Knight no longer copies a companion’s attack (or yours while you hold someone with `~`). Each body keeps its own combo clock; a party news `swing` never starts the combo of the person you hold.
- **Follow:** Companions form up on the body you are holding, as in the web game, and keep walking after you switch away and back. A piloted companion is still not walked a second time by AI.
- **Ids:** Companion ids sit below Studio’s playtest UserIds (−1, −2, …), so a local test player no longer shares a figure with the Mage.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party cuts and follow',
  'In Zombie Waves on Roblox, only the party member who is actually attacking plays a cut, and companions keep walking and follow whoever you are holding after you switch with ~.',
  ['Zombie Waves', 'Party members cut and walk on their own, and still follow after you switch.'],
]
```

## 2026-12-27 (g) — Crouch and slide

- **Crouch:** Hold **C** (gamepad **B**, or the Crouch button on a phone). Half walking speed, stamina returns 1.4× as fast, same numbers as the web game. The Knight and every companion you control (`~`) use the filmed crouch idle and crouch-walk pictures.
- **Slide:** Press crouch while sprinting at speed: a short peak, then a decay into a crouch. 1 s cooldown after the slide ends, slide stamina cost 14 then 4/s. Jumping during the slide or 0.15 s after is a slide jump (keeps sprint speed plus a quarter of the extra).
- **Why it looked missing:** C already halved WalkSpeed, but there were no crouch/slide poses, the art export never filmed them, and `slideGrace` was never used for a jump.
- **Slide pictures:** the web game draws a thin ivory streak on the ground while you slide (`UI.paper`, 28×4 px). That is a floor mark, not body art, so the Roblox sheets do not bake it onto the sprite.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

## 2026-12-27 (f) — Mage and Cleric spells from the E wheel

- **Casting:** Picking a spell from the E wheel readies it and keeps it ready. Hold left click to aim, let go to cast (the four held spells still work while the button is down). A later click casts again; right click cancels the aim without swinging a sword.
- **Aim:** Bolts fly toward the cursor. They no longer need a zombie under the mouse, so a shot still leaves the hand in an empty field.
- **Mage:** Fire bolt on release, 8 mana, 1.5 s cooldown, 32 damage and a short burn. Flamethrower while held. Fireball and Smite on release when known.
- **Cleric:** Simple Heal while held (2.5 HP/s, 2 tiles). Fatigue Sapping, Big Heal and Healing Prayer match the web costs and times when known.
- **Q** cycles the filled wheel slots and keeps the spell ready. Sword still cannot attack while blocking. No screen shake on combo hits.
- **Tests:** Radial pick, hold, release, a second cast, and Q for both Mage and Cleric.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox Mage and Cleric spells',
  'In Zombie Waves on Roblox, picking a spell from the E wheel now readies it: hold left click to aim, let go to cast, and you can cast again. Mage fire bolts fly toward where you point, Cleric simple heal works while held, and Q cycles the wheel.',
  ['Zombie Waves', 'Mage and Cleric spells on the E wheel now cast.'],
]
```

## 2026-12-27 (e) — Wave skip carry

- **Skip into the next wave:** Pressing **N** or **Start now** during an active wave immediately starts the next wave. Every zombie still unspawned or alive from that wave is carried forward, in addition to the new wave’s normal count.
- **Progress:** Carried zombies do not count toward the current wave’s clear quota. Only that wave’s own spawns and living zombies matter for ending the wave and for skip payouts (wood, iron, heals).
- **Rewards:** Carried zombies still grant kill points and XP from their source wave (`carryWave` / `carryTotal`). Carried bombers still leave a death fuse. Repeated skips stack batches again.
- **Break:** **N** during intermission still starts the next wave immediately. A normal clear leaves carried zombies in the field. New runs reset carry batches.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox wave skip carry',
  'In Zombie Waves on Roblox, skipping a wave during the fight now carries every leftover zombie into the next wave immediately, matching the web game. Carried zombies do not count toward clearing the new wave but still pay their original kill rewards.',
  ['Zombie Waves', 'Skip carries leftovers into the next wave on Roblox, like the web game.'],
]
```

## 2026-12-27 (d) — Clearer party and zombie sprites

- **Figures:** The Knight, Mage, Cleric, Barbarian and zombies are filmed at twice the web game’s pixels, with the original colours and smooth edges instead of a 160-colour sheet and three levels of transparency. Faces stay readable at the normal camera distance. They still stand the same size in the world, on the same foot marks.
- **Storage:** Sheets keep every colour, compressed losslessly (40 EditableImage sheets, about 21 MB of data, up from 17 sheets and 6 MB). Loading unpacks every sheet once at start. Trees, spells, numbers and the belt are unchanged.
- **Balance:** No combat or movement numbers change.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Clearer Roblox sprites',
  'In Zombie Waves on Roblox, the Knight, companions and zombies use the web game’s pictures at twice the pixels, with the original colours, so faces stay clear at the usual camera distance. They are the same size in the world.',
  ['Zombie Waves', 'Party and zombie pictures are sharper, with faces you can still make out.'],
]
```

## 2026-12-27 (c) — Party movement and animations

- **Movement:** WASD is isometric in world space (same as the web game), not Roblox’s camera stick, so the Knight and every companion still walk after `~` and after switching back. A snap onto a companion plants the Humanoid (clears velocity, leftover swings, and ragdoll) instead of leaving them stuck.
- **Speed:** Walk and sprint use each class’s web tiles-per-second (Knight 3.2, Mage 3, Cleric 3.1, Barbarian 3.4, times the usual sprint, block, water, and crouch). A piloted companion is no longer walked a second time by companion AI.
- **Animations:** Idle breathe, walk and run sheets, hits, casts, downed/get-up, and zombie fall frames match the web game’s pictures and cadence (1.15 tiles a step, body bob). Missing pictures fall back so a panel never asks for a blank.
- **Input:** `tileHere` is declared before click-to-build and go-orders, so a click no longer hits a nil function. Tests run the same startup, `~`, WASD, and pose paths.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party walk and animations',
  'In Zombie Waves on Roblox, switching party member with ~ still lets that person walk at the web game\'s speed, and idle, walk, run, hits, spells, downed and get-up pictures match the web game.',
  ['Zombie Waves', 'Party switch keeps walking at the right speed, with the web game\'s animations.'],
]
```

## 2026-12-27 — Party wipe revive

- When the whole party is dead, if you have enough points you can spend them to stand everyone back up (including members who already bled out) and keep the same wave.
- The first revive in a run costs **300** points; each later one in that run costs twice as much (300, 600, 1200, …). A new run starts at 300 again.
- If you cannot pay, the usual game over stays. You can also decline and end the run as before.
- They get up at a quarter health, same as a hold-to-help revive, with the same get-up sound. Ordinary individual revives are unchanged.
- The server takes the points once, so two players cannot both pay.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Spend points to revive a wiped party',
  'When the whole party is dead in Zombie Waves, you can spend points to stand everyone back up, including those who already bled out, and keep the same wave. The first revive in a run costs 300 points and each later one costs twice as much. If you cannot pay, or you decline, the run ends as before.',
  ['Zombie Waves', 'A wiped party can be revived for points, if you have enough.'],
]
```

## 2025-12-27 (b) — Review fixes

- Declare **`bodyFacts`** before `spellKnown` / `pilotSpeed`; move the party helpers (`everyone`, `snapToPilot`, …) above combat input so Luau does not treat them as nil globals.
- **Camera:** X and Z follow feet immediately again; only **Y** eases on ledges (including after `~` switch).
- **`~` return to Knight:** snap Humanoid and camera to **`KnightX`/`KnightY`** when piloting yourself again; server **snap** news uses ground height.
- **E:** downed-friend revive (**help**) wins over the spell wheel; releasing attack after casting clears spell-hand so the next click is melee.

## 2025-12-27 — Playtest movement, camera, spell wheel

- **Party switch:** Teleport the invisible Humanoid to the companion’s server tile immediately (not after panel interpolation). Listen for `Pilot` attribute changes so `~` feels instant.
- **Movement:** While piloting a companion, draw that companion at your Humanoid feet with local input (sprites were stuck on lagged server X/Y). Use pilot class speed, stamina, and swing costs; read stun/slow/fury from player attributes the server mirrors from the pilot.
- **Camera:** Smooth follow on X/Y/Z with a short tight follow window after switching.
- **Spell wheel:** Hold **E** on Mage or Cleric to open the eight-slot radial (web layout). Release **E** to pick under the cursor; **left click** to cast the readied spell. Server publishes `SpellWheel` slot order.
- **Regression tests:** Spell wheel CSV/hover and pilot position sanity in `test.luau`.

**Suggested web `versionNotes` line (do not commit on this branch):** “Roblox Zombie Waves: fixed party switch lag and invisible movement when piloting companions, smoother follow camera, and the E-key magic spell wheel for casters.”
