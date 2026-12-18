# WhiskeyTunnels

An isometric party dungeon crawler for the browser (party of 1-6, players or AI). Design source: the designer's Game Notes. All lore and art are the designer's; this repo uses placeholder shapes.

This is the rough demo: one self-contained `index.html`, deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
The full build (TypeScript, Phaser, Vite, content editor) replaces it in Phase 0.

Enable Pages once: Settings > Pages > Build and deployment > Source: GitHub Actions.

Editor: `editor.html` edits everything in `data.js` (classes, sword and forms, spells, glyphs, clerical magic, enemies, floors), previews placeholder shapes, and saves to this browser's localStorage. Export/import JSON to keep a set of values.
