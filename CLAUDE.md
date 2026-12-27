# WhiskeyTunnels

Read `HANDOFF.md` before changing anything: the rules, how to test, and which file in `docs/handoff/` covers what. Read only the topic files your task touches.

**Mandatory on every web game update:** follow **Record every game update (mandatory)** in `HANDOFF.md`—append `versionNotes` in `js/17-menu.js` (version history) and rely on that entry so the home vs public list stays correct; run `npm test -- menu` and `npm test -- editions`. Do not edit `release.json` or `public.json`. Roblox-only PRs may skip web files; record Roblox-facing updates in `versionNotes` on a separate web PR when needed.
