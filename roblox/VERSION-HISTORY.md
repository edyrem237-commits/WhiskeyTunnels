# Spirit Tunnels (Roblox) — version notes

Internal changelog for the Roblox build. The web game’s public `versionNotes` in `js/17-menu.js` are updated on web branches only.

## 2025-12-27 (b) — Review fixes

- Declare **`bodyFacts`** before `spellKnown` / `pilotSpeed`; move the party helpers (`everyone`, `snapToPilot`, …) above combat input so Luau does not treat them as nil globals.
- **Camera:** X and Z follow feet immediately again; only **Y** eases on ledges (including after `~` switch).
- **`~` return to Knight:** snap Humanoid and camera to **`KnightX`/`KnightY`** when piloting yourself again; server **snap** news uses ground height.
- **E:** downed-friend revive (**help**) wins over the spell wheel; releasing attack after casting clears spell-hand so the next click is melee.

## 2025-12-27 — Playtest movement, camera, spell wheel

- **Party switch:** Teleport the invisible Humanoid to the companion’s server tile immediately (not after panel interpolation). Listen for `Pilot` attribute changes so `~` feels instant.
- **Movement:** While piloting a companion, draw that companion at your Humanoid feet with local input (sprites were stuck on lagged server X/Y). Use pilot class speed, stamina, and swing costs; read stun/slow/fury from player attributes the server mirrors from the pilot.
- **Camera:** Smooth follow on X/Y/Z with a short tight follow window after switching.
- **Spell wheel:** Hold **E** on Mage or Cleric to open the eight-slot radial (web layout). Release **E** to pick under the cursor; **left click** to cast the readied spell. Server publishes `SpellWheel` slot order.
- **Regression tests:** Spell wheel CSV/hover and pilot position sanity in `test.luau`.

**Suggested web `versionNotes` line (do not commit on this branch):** “Roblox Zombie Waves: fixed party switch lag and invisible movement when piloting companions, smoother follow camera, and the E-key magic spell wheel for casters.”