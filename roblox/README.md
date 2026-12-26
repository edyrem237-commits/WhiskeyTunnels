# Roblox

The Roblox version is planned as a remake of two modes, Zombie Waves and then Dungeons, sharing this repo's `data/`. The campaign is not part of it. Nothing here is loaded by the web game, and the deploy leaves this folder out.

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
