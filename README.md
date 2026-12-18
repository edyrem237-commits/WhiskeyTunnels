# WhiskeyTunnels

An isometric party dungeon crawler for the browser (party of 1-6, players or AI). Design source: the designer's Game Notes. All lore and art are the designer's; this repo uses placeholder shapes.

This is the rough demo: one self-contained `index.html`, deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
The full build (TypeScript, Phaser, Vite, content editor) replaces it in Phase 0.

Enable Pages once: Settings > Pages > Build and deployment > Source: GitHub Actions.

Editor: `editor.html` edits everything in `data.js` (classes, sword and forms, spells, glyphs, clerical magic, enemies, floors), previews placeholder shapes, and saves to this browser's localStorage. Export/import JSON to keep a set of values.

## Zombie waves mode (demo v7)

Pick **Zombie waves** in the menu. Waves grow each round (first wave x growth^n, up to thousands). Zombies share one weighted flow field toward the party and break fortifications that sit on their path.

- **Z** build mode: 1 barricade, 2 door, 3 wall. **T** wood or iron (iron costs iron and is stronger). **X** grid snap or free placement. **R** rotate. Click to place, right click to take down for a partial refund. Pieces may clip walls, trees and each other a little, never heavily.
- Swing at a tree to cut it for wood and seeds. Cut trees never regrow. **P** plants a seed; it grows into a tree after one wave.
- Wave rewards give wood and iron. **N** starts the next wave early.

Dungeon floors now also spawn Skeletons, Skeleton Archers and Skeleton Mages. All numbers are in data.js and the editor.

## Magical ballista and authored maps (demo v8)

- Build mode piece **4: Ballista** costs wood, iron and party mana. It turns to the nearest enemy in range and fires piercing bolts by itself.
- The zombie waves map and the dungeon floors are no longer random. They come from `maps.js` (one character per tile, legend at the top of the file).
- `editor.html` has a **Maps** tab: paint tiles, containers, enemies, zombie spawn points and the party start. Paint **? Claude finishes** over areas to hand off, then **Export map** and send the file.
