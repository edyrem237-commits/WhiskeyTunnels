// The number curve, from single digits to five digits (data `scaling`), and what hangs off it.
// Health, damage, stamina and heals are stored in one level-free unit. A level difference between attacker and
// target multiplies the damage (`gap`); the numbers on screen are the stored ones times the target's level
// multiplier (`shown`). Equal levels therefore fight the same at level 1 and level 20, with bigger numbers.
//
// The campaign has its own curve, in three power tiers (`scaling.powerTiers`, the designer's plan of 2026-12-26): one
// and two digits, three and four, five and six. A tier starts at levels 1, 8 and 15, and each third of the world map
// belongs to one. In a tier the enemies follow your level but fall behind as you near its end (`outgrow`), so an
// ordinary one takes about seven quick sword cuts at its start and two at its end; then the next tier starts over.
const SC = D.scaling,
  PT = SC.powerTiers;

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
      // on the day you reach a new power tier, your companions reach it with you
      least = Math.max(lead - SC.companionLag, tiered() ? PT.from[powerTier(lead) - 1] : 1);
    // campaign companions never fight above you, and nobody trails the leader far enough to be useless
    if (story && u.storyId && u.storyId !== 'player') return clamp(u.level || 1, Math.max(1, least), lead);
    return Math.max(u.level || 1, least);
  }
  if (u && u.team === 'enemy') return u.lvl || leadLevel();
  return leadLevel();
}
/** Whether the three power tiers are in force: the campaign, Zombie Waves, and the dev test to try them in. */
const tiered = () => !!story || wavesMode();
/** The power tier of a level: 1, 2 or 3. */
const powerTier = level => PT.from.filter(l => level >= l).length || 1;
/** The highest level of a power tier. */
const tierEnd = tier => (PT.from[tier] || LV.maxLevel + 1) - 1;
/**
 * How strong the basic attacks of a member look (js/64-power.js): 1, 2 or 3 for the power tier, plus how far through the
 * tier they are (2.5 is halfway through the second). In Dungeons everyone keeps the plain look, 1.
 */
function powerLook(m) {
  if (!tiered() || !isMember(m)) return 1;
  const lv = combatLevel(m),
    tier = powerTier(lv),
    from = PT.from[tier - 1];
  return tier + Math.min(0.99, (lv - from) / (tierEnd(tier) - from + 1));
}
/**
 * What a level multiplies the numbers by. The tiers' curve runs evenly (in digits) between the points of `curve`, and
 * by a fixed step for each level past its end (only Zombie Waves has those).
 */
function levelPower(level) {
  if (!tiered()) return Math.pow(SC.perLevel, level - 1);
  const c = PT.curve;
  const [top, most] = c[c.length - 1];
  if (level > top) return most * WTI.endless.perLevel ** (level - top);
  let i = 1;
  while (i < c.length - 1 && level > c[i][0]) i++;
  const [l0, p0] = c[i - 1],
    [l1, p1] = c[i];
  return p0 * Math.pow(p1 / p0, (level - l0) / (l1 - l0));
}
/** Damage multiplier of attacker on target. No attacker (weather, spreading fire) counts as an equal. */
function gap(att, def) {
  if (!att) return 1;
  const g = ((att.might || 1) * levelPower(combatLevel(att))) / levelPower(combatLevel(def));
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
/** 7, 340, 12,400, 1.2M. Anything above zero shows at least 1. */
function fmtNum(v) {
  const n = v > 0 ? Math.max(1, Math.round(v)) : 0;
  return n < 999950 ? n.toLocaleString('en-US') : (n / 1e6).toFixed(1) + 'M';
}
/** 7, 340, 4.8k, 124k, 1.2M: for totals. */
function shortNum(v) {
  if (v >= 999500) return (v / 1e6).toFixed(1) + 'M';
  if (v < 1000) return fmtNum(v);
  return (v < 99950 ? (v / 1000).toFixed(1) : String(Math.round(v / 1000))) + 'k';
}

// ---------- stamina ----------
/**
 * Stamina an action takes from m. The data's points are for a pool of `scaling.staminaReference`; everyone pays
 * the same share of their own maximum, so a bigger pool makes a stronger guard, not free swings and sprints.
 */
const staShare = (m, points) => (points * maxSta(m)) / SC.staminaReference;
/**
 * The stamina levels gave m that actions don't charge for. In Zombie Waves experience is all that makes you stronger,
 * so there it does buy more swings and a longer sprint.
 */
function staGrown(m) {
  if (mode !== 'waves' || !isMember(m)) return 0;
  const own = (CL[m.cid] || {}).staminaPerLevel;
  return (typeof own === 'number' ? own : LV.staminaPerLevel || 0) * (m.level - 1);
}
/** The share an action takes, less what the protosax takes off (js/63-bard.js). */
const actionCost = (m, points) =>
  staShare(m, points) * (1 - staGrown(m) / Math.max(1, maxSta(m))) * (1 - tuneOf(m, 'thrift'));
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
/** The power tier of the land you are on: each third of the way from home to the lair is one. */
function landTier() {
  if (story.visits <= 1) return 1;
  const h = HEXES.get(story.hex),
    home = HEXES.get(HOME_HEX),
    lair = [...HEXES.values()].find(x => x.t === 'L');
  if (!h || !home || !lair) return 1;
  const far = (h.c - home.c) / Math.max(1, lair.c - home.c);
  return clamp(1 + Math.floor(far * PT.from.length), 1, PT.from.length);
}
/** The level the land goes by: yours, but never past its power tier. */
const landLevel = () => Math.min(leadLevel(), tierEnd(landTier()));
/**
 * The level of a campaign enemy: your own when a power tier begins, `outgrow` levels less when you reach its end. Land
 * of a tier you haven't reached holds enemies a level above you, still of your tier: the jump waits until you are in it.
 */
function storyEnemyLevel() {
  const lv = landLevel(),
    tier = powerTier(lv),
    from = PT.from[tier - 1],
    end = tierEnd(tier);
  if (tier < landTier()) return Math.min(lv + 1, end);
  return lv - (PT.outgrow[tier - 1] * (lv - from)) / Math.max(1, end - from);
}
/** The level an enemy spawns at. */
function spawnLevel() {
  if (mode === 'waves') return waveLevel(wave);
  if (mode === 'devtest') return leadLevel();
  if (story) return storyEnemyLevel();
  const lv = 1 + Math.max(0, depth - 1) * SC.levelsPerFloor;
  return Math.round(Math.min(lv, LV.maxLevel, leadLevel() + SC.maxTierLead));
}
/**
 * What a power tier adds to a campaign enemy on top of its level, to make up for the weapons and health you have by
 * then: `health` for its life, `might` for its blows. In Zombie Waves the wave decides (js/54-wavetiers.js).
 */
function tierGear(level) {
  if (mode === 'waves') return { health: 1, might: waveBite(Math.max(1, wave)) };
  const k = story ? powerTier(level) - 1 : 0;
  return { health: PT.health[k], might: PT.damage[k] };
}
/**
 * XP for a kill. Waves: clearing round n is worth about one level n for each member, whatever the count.
 * Elsewhere the enemy type's `xp`, raised by its level and lowered once you have left it behind.
 */
function enemyXp(t) {
  const b = t.b || {};
  if (delving() && t.xpPart !== undefined) return delve.floor.pool * t.xpPart; // a share of the floor's (js/62-delve.js)
  if (mode === 'waves' && t.zombie && waveTotal > 0) {
    const n = Math.max(1, party.length);
    return ((waveXp() / waveTotal) * n) / (1 + LV.teamXpShare * (n - 1));
  }
  const base =
    typeof b.xp === 'number'
      ? b.xp * (b.hp > 0 ? t.maxhp / (b.hp * (t.gear || 1)) : 1)
      : t.maxhp * LV.xpPerEnemyHp * (t.zombie ? LV.zombieXp : 1);
  if (story) {
    // worth the same share of a level all the way, and next to nothing on land of a tier you have finished
    const past = leadLevel() > tierEnd(landTier()) ? PT.xpPastTier : 1;
    return base * Math.pow(PT.xpPerLevel, landLevel() - 1) * past;
  }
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
