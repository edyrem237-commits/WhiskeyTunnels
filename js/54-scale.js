// The number curve, from single digits to five digits (data `scaling`), and what hangs off it.
// Health, damage, stamina and heals are stored in one level-free unit. A level difference between attacker and
// target multiplies the damage (`gap`); the numbers on screen are the stored ones times the target's level
// multiplier (`shown`). Equal levels therefore fight the same at level 1 and level 20, with bigger numbers.
const SC = D.scaling;

/** The level everyone else is measured against: your character in the campaign, else the party's highest. */
function leadLevel() {
  if (story) {
    const p = storyPlayer();
    if (p) return p.level;
  }
  let n = 1;
  for (const m of party || []) n = Math.max(n, m.level || 1);
  return n;
}
const isMember = u => !!(u && u.team === 'party' && u.c);
/** The level a member or enemy fights at. */
function combatLevel(u) {
  if (isMember(u)) {
    const lead = leadLevel(),
      least = lead - SC.companionLag;
    // campaign companions never fight above you, and nobody trails the leader far enough to be useless
    if (story && u.storyId && u.storyId !== 'player') return clamp(u.level || 1, Math.max(1, least), lead);
    return Math.max(u.level || 1, least);
  }
  if (u && u.team === 'enemy') return u.lvl || leadLevel();
  return leadLevel();
}
const levelPower = level => Math.pow(SC.perLevel, level - 1);
/** Damage multiplier of attacker on target. No attacker (weather, spreading fire) counts as an equal. */
function gap(att, def) {
  if (!att) return 1;
  const g = levelPower(combatLevel(att)) / levelPower(combatLevel(def));
  // enemies you have left far behind can still scratch you, so a crowd of them is not harmless
  return isMember(def) && att.team === 'enemy' ? Math.max(SC.weakHitFloor, g) : g;
}
/** Who is behind a hit: `o.by`, the source itself, or the `src` a projectile or zone carries. */
function attackerOf(src, o) {
  let a = (o && o.by) || (src && (src.team && (src.c || src.b) ? src : src.src));
  if (a && !a.c && !a.b) a = a.by || a.src; // a ballista or lingering effect answers for its owner
  return isMember(a) || (a && a.team === 'enemy') ? a : null;
}
/** A stored number as the player reads it: v for someone at u's level. */
const shown = (v, u) => v * SC.base * levelPower(combatLevel(u));
/** 7, 340, 12,400. Anything above zero shows at least 1. */
function fmtNum(v) {
  const n = v > 0 ? Math.max(1, Math.round(v)) : 0;
  return n.toLocaleString('en-US');
}
/** 7, 340, 4.8k, 124k: for totals. */
function shortNum(v) {
  if (v < 1000) return fmtNum(v);
  return (v < 99950 ? (v / 1000).toFixed(1) : String(Math.round(v / 1000))) + 'k';
}

// ---------- stamina ----------
/**
 * Stamina an action takes from m. The data's points are for a pool of `scaling.staminaReference`; everyone pays
 * the same share of their own maximum, so a bigger pool makes a stronger guard, not free swings and sprints.
 */
const actionCost = (m, points) => (points * maxSta(m)) / SC.staminaReference;
/** A melee kill gives back part of the swing that made it, never more than that swing cost. */
function refundSwing(m) {
  const a = m.atk;
  if (!a || !a.cost) return;
  const back = Math.min(a.cost - a.refunded, a.cost * SC.killRefund);
  if (back <= 0) return;
  a.refunded += back;
  m.sta = Math.min(maxSta(m), m.sta + back);
}

// ---------- enemy levels and kill XP ----------
/** Campaign tier 1 to `scaling.storyTiers`, by how far the hex is from home towards the lair. */
function storyTier() {
  if (story.visits <= 1) return 1;
  const h = HEXES.get(story.hex),
    home = HEXES.get(HOME_HEX),
    lair = [...HEXES.values()].find(x => x.t === 'L');
  if (!h || !home || !lair) return 1;
  const far = (h.c - home.c) / Math.max(1, lair.c - home.c);
  return clamp(1 + Math.floor(far * SC.storyTiers), 1, SC.storyTiers);
}
/** The level an enemy spawns at. */
function spawnLevel() {
  if (mode === 'waves') return clamp(isPrelimWave(wave) ? 1 : waveScale(wave), 1, LV.maxLevel);
  if (mode === 'devtest') return leadLevel();
  const lv = story ? SC.tierLevels[storyTier() - 1] : 1 + Math.max(0, depth - 1) * SC.levelsPerFloor;
  // never more than one tier ahead of you
  return Math.min(lv, LV.maxLevel, leadLevel() + SC.maxTierLead);
}
/**
 * XP for a kill. Waves: clearing round n is worth about one level n for each member, whatever the count.
 * Elsewhere the enemy type's `xp`, raised by its tier and lowered once you have left that tier behind.
 */
function enemyXp(t) {
  const b = t.b || {};
  if (delving() && t.xpPart !== undefined) return delve.floor.pool * t.xpPart; // a share of the floor's (js/62-delve.js)
  if (mode === 'waves' && t.zombie && waveTotal > 0) {
    const n = Math.max(1, party.length);
    const lv = clamp(isPrelimWave(wave) ? 1 : waveScale(wave), 1, LV.maxLevel - 1);
    const scale = isPrelimWave(wave) ? WV.prelim.xpScale : 1;
    return (((xpNeed(lv) / waveTotal) * n) / (1 + LV.teamXpShare * (n - 1))) * scale;
  }
  const base =
    typeof b.xp === 'number'
      ? b.xp * (b.hp > 0 ? t.maxhp / b.hp : 1)
      : t.maxhp * LV.xpPerEnemyHp * (t.zombie ? LV.zombieXp : 1);
  const lv = t.lvl || 1,
    over = Math.max(0, leadLevel() - lv - SC.xpOutlevelFrom);
  const falloff = Math.max(SC.xpOutlevelMin, 1 - SC.xpOutlevelStep * over);
  return base * Math.pow(SC.xpPerTier, (lv - 1) / 3) * falloff;
}

// ---------- damage numbers, and caps on a big swing ----------
/** One number per swing: hits by the same attacker within a moment add up, as "x12 · 4.8k". */
function damageText(t, amount, att, color) {
  const prev = att && att.dmgText;
  if (t.team === 'enemy' && prev && prev.t > 0 && time - att.dmgTextAt < SC.mergeSeconds && texts.includes(prev)) {
    prev.n++;
    prev.v += amount;
    prev.s = 'x' + prev.n + ' · ' + shortNum(prev.v);
    return;
  }
  const text = {
    x: t.x,
    y: t.y,
    z: 1.3,
    s: (t.team === 'party' ? '-' : '') + fmtNum(amount),
    c: color,
    t: 0.7,
    num: true,
    n: 1,
    v: amount,
  };
  texts.push(text);
  if (att && t.team === 'enemy') {
    att.dmgText = text;
    att.dmgTextAt = time;
  }
}
let burstAt = -1,
  burstSounds = 0,
  burstSparks = 0;
/** Whether one more hit sound or spark burst fits in this moment (`scaling.hitSounds`, `hitSparks`). */
function burstRoom(kind) {
  if (Math.abs(time - burstAt) > SC.mergeSeconds) {
    burstAt = time;
    burstSounds = burstSparks = 0;
  }
  return kind === 'sound' ? burstSounds++ < SC.hitSounds : burstSparks++ < SC.hitSparks;
}

// ---------- zombie waves: unlocked starting weapons ----------
// Clearing every `waves.unlockEvery`th round opens another weapon to start with: its look, reach and speed,
// at the damage per second of the class's usual one. Unlocks add choice, never power. Kept in `wt-best-wave`.
/** The weapons a party-setup slot can start a waves run with: `{ id, round, open }`. */
function waveWeapons(cid, subclass) {
  const kit = parseList(startingItems(cid, subclass)).find(([id]) => IT[id] && IT[id].type === 'weapon');
  if (!kit) return [];
  const base = IT[kit[0]];
  const out = [];
  WV.unlockTiers.forEach((tier, i) => {
    const id = Object.keys(IT).find(k => {
      const w = IT[k];
      return (
        !k.includes('~') &&
        w.type === 'weapon' &&
        w.weaponClass === cid &&
        w.tier === tier &&
        !!w.range === !!base.range &&
        (!(base.range || cid === 'engineer') || w.shape === base.shape)
      );
    });
    const round = (i + 1) * WV.unlockEvery + wavePrelimN();
    if (id) out.push({ id, round, open: bestWave >= round });
  });
  return out;
}
/** Start m with the unlocked weapon its slot picked. */
function equipWaveWeapon(m, slot) {
  const pick = waveWeapons(slot.cid, slot.subclass).find(w => w.id === slot.waveWeapon && w.open),
    base = IT[m.eq.weapon];
  if (!pick || !base) return;
  const w = IT[pick.id],
    id = pick.id + '~waves';
  const even = base.range
    ? { damage: base.damage, reload: base.reload, maxTargets: base.maxTargets }
    : { damage: (base.damage * base.speed) / w.speed };
  IT[id] = Object.assign({}, w, even, { staminaCost: base.staminaCost, tier: base.tier, value: base.value });
  m.eq.weapon = id;
}
