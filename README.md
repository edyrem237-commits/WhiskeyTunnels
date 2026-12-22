# WhiskeyTunnels

An isometric party dungeon crawler and zombie waves game for the browser (party of 1–6, players or AI). All lore and art are the designer's; this repo uses placeholder shapes.

It is a static site with no build step: \`index.html\` plus the scripts in \`js/\`. It is deployed to GitHub Pages by \`.github/workflows/deploy.yml\` on every push to \`main\`.

## Live

- Game: https://edyrem237-commits.github.io/WhiskeyTunnels/
- Editor: https://edyrem237-commits.github.io/WhiskeyTunnels/editor.html
- Dev-test stage: https://edyrem237-commits.github.io/WhiskeyTunnels/?stage=devtest

## Run locally

\`\`\`
python3 -m http.server
\`\`\`

Then open \`index.html\` over HTTP (the game loads its data files, which browsers block on \`file://\`).

## Editor

\`editor.html\` edits the game's data (stats, skills, maps, prefabs, animations, sounds) and saves to this browser's localStorage. Export and import JSON to keep or share a set of values.

## Development

See \`HANDOFF.md\` for the full controls, project rules, file layout, and development workflow. Run \`npm ci\`, then \`npm run check && npm run smoke\` before pushing.

## Working with agents

See the [coordination guide](docs/agents/RULES.md) for worktrees, GitHub task ownership and handoffs.
