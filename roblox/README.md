# Roblox

The Roblox version is the main version from now on: a remake of two modes, Zombie Waves and then Dungeons, sharing this repo's `data/`. Its numbers and rules follow the web game exactly. The campaign is not part of it. Nothing here is loaded by the web game, and the deploy leaves this folder out.

## game

The first playable map: the Zombie Field (seed 7) with the Knight, his five-cut sword combo, held swings, a guard with four sides, parry and counter, sprint, jump, bandages, infection, levels, endless waves with every kind of zombie, and up to four players who can help each other up. Companions fill the party to four, as in the web game: the Mage, the Cleric and the Barbarian, with their spells, prayers, Shoulder Charge and rage. The world is 3D; figures and trees are flat panels that face the camera.

| Path               | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/data/` | Numbers, map and art out of the web game. Never edit it: `node tools/roblox-game.js` writes it (Playwright needed), so run that again after the web game changes. The map is kept unless you add `field`                                                                                                                                                                                                                                                  |
| `src/shared/`      | The rules with no Roblox in them: `Waves` (how many zombies, how strong), `Game` (zombies, blows, guard), `WaveKit` (kill points, supply post and gamble chest), `Loot` (gamble weapons), `Fort` (building stub until forts land), `Companion` (what companions decide), `Magic` (their spells), `Fire` (fire on the ground), `Swing` (the combo's clock), `Common` (what these share), `Field` (tiles and paths), `Packet`, and `Config` (our own picks) |
| `src/server/`      | `World` builds the field; the main script runs `Game` 30 times a second and decides every hit                                                                                                                                                                                                                                                                                                                                                             |
| `src/client/`      | Controls, camera and figures; `Panels` (pictures), `Trees`, `Effects` (fire and spells), `Damage` (numbers), `Letters` (the web game's lettering), `Hud`, and `Sounds`                                                                                                                                                                                                                                                                                    |
| `check.luau`       | What the web game makes of its first 60 waves, written by the same script, for the test to compare                                                                                                                                                                                                                                                                                                                                                        |
| `test.luau`        | Tests of the rules, and whole runs played by a simple bot                                                                                                                                                                                                                                                                                                                                                                                                 |

- Build: `rojo build roblox/game -o ZombieField.rbxl`. Test: `cd roblox/game && luau --codegen test.luau` (`-a quick` leaves out the whole runs).
- The balance is the web game's, never our own pick. `test.luau` fails when a wave's size, health, bite, level or XP differs from the web game's, so change numbers there and run the script again.
- In: kill points, the supply post shop and the gamble chest (`WaveKit` in `src/shared/`, props and HUD on the client, `E` and number keys at the post), `~` party switch with companion orders, slide/crouch, building and skill-tree MVP, and the eight-slot magic spell wheel on **E** for Mage/Cleric. Not in yet: full spell list UI to rearrange wheel slots, trees that catch fire, torch, night and weather, other classes and weapons, and the web game's death animations. See `VERSION-HISTORY.md` for Roblox-only release notes.
- All art comes from the web game: `tools/roblox-game.js` films its figures, fire, spells, numbers and lettering, so change them there and run it again.
- Roblox only plays uploaded sounds. Upload the files that `src/shared/data/Sounds.luau` names from `sounds/` and insert them into SoundService; the game finds them by file name. Until then a few Roblox sounds stand in.
- The trees are the painted species instead of the web game's plain blocks.

## horde-test

Answers one question before anything else is built: how many zombies can Roblox show, on a computer and on a phone, and which way of drawing them is fastest. No fighting. It compares panels in 3D, billboards in 3D and flat 2D.

| Path          | What it holds                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/` | Settings (`Config`), the crowd (`Sim`), positions as bytes (`Packet`), the sprite sheet (`Art`, and `ArtData`, which is written by a script) |
| `src/server/` | Builds the field, moves the zombies 30 times a second, sends them 12 times a second                                                          |
| `src/client/` | Camera, buttons, frame rate, the automatic test, and the three ways to draw (`Views`)                                                        |
| `test.luau`   | Tests of everything that needs no Roblox                                                                                                     |

- Build the file for Roblox Studio with [Rojo](https://rojo.space) 7: `rojo build roblox/horde-test -o HordeTest.rbxl`
- Test: `cd roblox/horde-test && luau test.luau` (the [Luau](https://github.com/luau-lang/luau/releases) command line)
- Sprites come from the game's own art code: `node tools/roblox-art.js` writes `ArtData.luau`. They are unpacked into an `EditableImage`, so nothing has to be uploaded. A published game needs **Allow Mesh / Image APIs** turned on in Experience Settings, Security.
