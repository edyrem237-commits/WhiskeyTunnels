# Roblox

The Roblox version is planned as a remake of two modes, Zombie Waves and then Dungeons, sharing this repo's `data/`. The campaign is not part of it. Nothing here is loaded by the web game, and the deploy leaves this folder out.

## game

The first playable map: the Zombie Field (seed 7) with the Knight, his five-cut sword combo, block and parry, sprint, levels, ten waves, and up to four players who can help each other up. The world is 3D; figures and trees are flat panels that face the camera.

| Path               | What it holds                                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/data/` | Numbers, map and art out of the web game. Never edit it: `node tools/roblox-game.js` writes it (Playwright needed), so run that again after the web game changes |
| `src/shared/`      | The rules with no Roblox in them: `Game` (waves, zombies, blows), `Swing` (the combo's clock), `Field` (tiles and paths), `Packet`, and `Config` (our own picks) |
| `src/server/`      | `World` builds the field; the main script runs `Game` 30 times a second and decides every hit                                                                    |
| `src/client/`      | Controls, camera and figures; `Panels` (pictures), `Trees`, `Hud`, and `Sounds`, which waits for uploaded asset numbers                                          |
| `test.luau`        | Tests of the rules, and whole runs played by a simple bot                                                                                                        |

- Build: `rojo build roblox/game -o ZombieField.rbxl`. Test: `cd roblox/game && luau --codegen test.luau` (`-a quick` leaves out the whole runs).
- Different from the web game, on purpose for now: 35% of its zombies a wave (`crowd`), since there are no buildings, companions or better swords; 15 s between waves; any blow from the front can be blocked, without matching its side; the trees are the painted species instead of the plain blocks.
- Not in yet: building, kill points and the chest, armored and exploding zombies, other classes, night, weather, and the game's own sounds.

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
