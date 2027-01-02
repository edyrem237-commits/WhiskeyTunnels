# WhiskeyTunnels

An isometric party dungeon crawler and zombie waves game for the browser. Lead a party of 1 to 6, played by friends or AI companions.
85% AI, 15% human.

**Play:** https://edyrem237-commits.github.io/WhiskeyTunnels/

- **Dungeons:** a generated run, floor by floor.
- **Zombie Waves:** hold out as long as you can, on several maps.
- **Multiplayer:** host a game and share a room code or link.
- Works on computers and phones. On a phone, add it to the Home Screen to play without internet.
- **Older published builds:** a portable Windows launcher (CI artifact `whiskey-tunnels-launcher-windows`) lists every fiftieth Beta plus the live public release.

## Run locally

The game is a static site with no build step: `index.html` plus the scripts in `js/`.

```
python3 -m http.server
```

Then open `http://localhost:8000/`. Opening the file directly doesn't work, because browsers block the data files on `file://`.

`editor.html` edits the game's data (stats, skills, maps, prefabs, animations, sounds) and saves to this browser's localStorage. Export and import JSON to keep or share a set of values.

## Development

`HANDOFF.md` has the project rules, the workflow and the topic files in `docs/handoff/`. Run `npm ci`, then `npm run check && npm test` before pushing.
