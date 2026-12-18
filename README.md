# WhiskeyTunnels

A top-down fantasy roguelite for the browser: tactical sword styles, bows, and drawn glyph magic.

This is the rough demo: one self-contained `index.html`, deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
The full build (TypeScript, Phaser, Vite, content editor) replaces it in Phase 0.

Enable Pages once: Settings > Pages > Build and deployment > Source: GitHub Actions.

Editor: `editor.html` edits every stat in `data.js` (player, sword styles, bow, glyphs, enemies), shows enemy and glyph previews, and saves to this browser's localStorage. Export/import JSON to keep a set of values.
