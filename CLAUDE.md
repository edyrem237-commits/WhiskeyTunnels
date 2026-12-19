# WhiskeyTunnels: rules for Claude

Read `HANDOFF.md` first. It has the file layout, controls, data, tools and how changes ship.

- **No invented lore or names.** The designer writes all lore and names and makes all the art. Write code only; use placeholder shapes for art.
- **Design source of truth:** the designer's Google Doc "Game Notes" (id `1fqwIjE42rg2zUsukUi4SJcifrh4x6fZEWSpHpv7M0KA`). Only Claude's "Implemented in beta" tab may be edited; never touch the designer's tabs.
- **Every change updates `HANDOFF.md` and that Game Notes tab.** If the Google Docs connector isn't available, update `HANDOFF.md` and tell the designer the doc still needs syncing.
- **Work on a branch, and ask the designer whether to open a PR before shipping.** Nothing goes straight to `main`.
- **Visible changes come with a screenshot** (or a short GIF for motion). Skip it for data, tooling or backend-only changes.
- **Call it the beta**, not the demo. Its numbers and content are placeholders the designer tunes in the editor.
- **UI style is rough:** hard edges, flat colours, chunky borders. No rounded corners, no gradients, no purple.
- **Test before pushing:** `npm run check && npm run smoke` (the smoke test plays the dev-test stage, then runs the X-vs-Y matrix `npm run test:matrix`). Add new mechanics to the dev-test stage bays and `tools/smoke.js` or `tools/test-matrix.js`. `npm run capture:bays` screenshots each `?stage=devtest` bay (see `HANDOFF.md`, "Dev-test gym and X-vs-Y test matrix").
- **Editor exports go in with the import command:** `npm run import -- path/to/export.json`. Don't hand-edit what an export covers.
- **Big design ideas go to the designer first.** Pitch them; don't build them in without an OK.
- **One feature per session.** Start fresh between unrelated tasks.
