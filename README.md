# WhiskeyTunnels

An isometric party dungeon crawler and zombie waves game for the browser (party of 1–6, players or AI).
85% AI, 15% human.

It is a static site with no build step: `index.html` plus the scripts in `js/`. `.github/workflows/deploy.yml` deploys it to GitHub Pages: every push to `main` updates the home edition, and the public one changes only with a release (`docs/handoff/editions.md`).

## Live

- Public edition: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Home edition (every change at once, behind a word): https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/lalulelilo/?stage=devtest

## Run locally

```
python3 -m http.server
```

Then open `index.html` over HTTP (the game loads its data files, which browsers block on `file://`).

## Editor

`editor.html` edits the game's data (stats, skills, maps, prefabs, animations, sounds) and saves to this browser's localStorage. Export and import JSON to keep or share a set of values.

## Development

See `HANDOFF.md` for the project rules, the development workflow and the topic files in `docs/handoff/`. Run `npm ci`, then `npm run check && npm test` before pushing.
