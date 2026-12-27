# Spirit Tunnels (Roblox) — version notes

Internal changelog for the Roblox build. The web game’s public `versionNotes` in `js/17-menu.js` are updated on web branches only. This file is the Roblox home/personal list; nothing here is public until a release.

## 2026-12-27 (d) — Mage and Cleric spells from the E wheel

- **Casting:** Picking a spell from the E wheel readies it and keeps it ready. Hold left click to aim, let go to cast (the four held spells still work while the button is down). A later click casts again; right click cancels the aim without swinging a sword.
- **Aim:** Bolts fly toward the cursor. They no longer need a zombie under the mouse, so a shot still leaves the hand in an empty field.
- **Mage:** Fire bolt on release, 8 mana, 1.5 s cooldown, 32 damage and a short burn. Flamethrower while held. Fireball and Smite on release when known.
- **Cleric:** Simple Heal while held (2.5 HP/s, 2 tiles). Fatigue Sapping, Big Heal and Healing Prayer match the web costs and times when known.
- **Q** cycles the filled wheel slots and keeps the spell ready. Sword still cannot attack while blocking. No screen shake on combo hits.
- **Tests:** Radial pick, hold, release, a second cast, and Q for both Mage and Cleric.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (committed on this branch so the home vs public list names it):**

```
[
  'Roblox Mage and Cleric spells',
  'In Zombie Waves on Roblox, picking a spell from the E wheel now readies it: hold left click to aim, let go to cast, and you can cast again. Mage fire bolts fly toward where you point, Cleric simple heal works while held, and Q cycles the wheel.',
  ['Zombie Waves', 'Mage and Cleric spells on the E wheel now cast.'],
]
```

## 2026-12-27 (c) — Party movement and animations

- **Movement:** WASD is isometric in world space (same as the web game), not Roblox’s camera stick, so the Knight and every companion still walk after `~` and after switching back. A snap onto a companion plants the Humanoid (clears velocity, leftover swings, and ragdoll) instead of leaving them stuck.
- **Speed:** Walk and sprint use each class’s web tiles-per-second (Knight 3.2, Mage 3, Cleric 3.1, Barbarian 3.4, times the usual sprint, block, water, and crouch). A piloted companion is no longer walked a second time by companion AI.
- **Animations:** Idle breathe, walk and run sheets, hits, casts, downed/get-up, and zombie fall frames match the web game’s pictures and cadence (1.15 tiles a step, body bob). Missing pictures fall back so a panel never asks for a blank.
- **Input:** `tileHere` is declared before click-to-build and go-orders, so a click no longer hits a nil function. Tests run the same startup, `~`, WASD, and pose paths.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Roblox party walk and animations',
  'In Zombie Waves on Roblox, switching party member with ~ still lets that person walk at the web game\'s speed, and idle, walk, run, hits, spells, downed and get-up pictures match the web game.',
  ['Zombie Waves', 'Party switch keeps walking at the right speed, with the web game\'s animations.'],
]
```

## 2026-12-27 — Party wipe revive

- When the whole party is dead, if you have enough points you can spend them to stand everyone back up (including members who already bled out) and keep the same wave.
- The first revive in a run costs **300** points; each later one in that run costs twice as much (300, 600, 1200, …). A new run starts at 300 again.
- If you cannot pay, the usual game over stays. You can also decline and end the run as before.
- They get up at a quarter health, same as a hold-to-help revive, with the same get-up sound. Ordinary individual revives are unchanged.
- The server takes the points once, so two players cannot both pay.

**Home vs public:** this Roblox change is on the personal/home list only. Do not edit `release.json`.

**Suggested web `versionNotes` line (do not commit on this branch):**

```
[
  'Spend points to revive a wiped party',
  'When the whole party is dead in Zombie Waves, you can spend points to stand everyone back up, including those who already bled out, and keep the same wave. The first revive in a run costs 300 points and each later one costs twice as much. If you cannot pay, or you decline, the run ends as before.',
  ['Zombie Waves', 'A wiped party can be revived for points, if you have enough.'],
]
```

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
