// Level progression beyond the stat bars: the level 5 class power spikes, spell tiers and spell knowledge,
// and the mana skills (spell cost, focused regen, mana per kill, Overchannel). Numbers: defaults.json
// `levels` (spikeLevel, spellTierLevels, spike, overchannelHpPerMana, focusedRegenDelay) and each
// class's hpPerLevel / staminaPerLevel / manaPerLevel / spike text.

/** Spike tunables (levels.spike). @returns {Record<string, number>} */
const SPK = () => /** @type {any} */ (LV).spike || {};

// ---------- level 5 power spikes ----------
/** True once a party member has reached the class power spike level (classless story characters never do). */
const hasSpike = m => !!m && m.team === 'party' && !m.classless && m.level >= (LV.spikeLevel || 5);
const spikeIs = (m, ...cids) => hasSpike(m) && cids.includes(m.cid);
/** Strike classes chain swings: a landed strike skips the next wind-up. */
const hasFollowThrough = m => spikeIs(m, 'knight', 'barbarian') || (hasSpike(m) && isCarpenter(m));
/** The party has a carpenter past the spike (shared build resources, so it helps everyone). */
const partyCarpenterSpike = () => party.some(m => m.hp > 0 && hasSpike(m) && isCarpenter(m));

/** One-time effects of reaching the spike level. Safe to call repeatedly. */
function applySpike(m) {
  if (!hasSpike(m) || m.spikeDone) return;
  m.spikeDone = true;
  const S = SPK();
  if (m.cid === 'mage' && m.c.mana > 0) {
    const before = m.c.mana;
    m.c.mana = Math.round(m.c.mana * (S.mageMana || 1.4));
    m.mana += m.c.mana - before;
  }
  if (m.cid === 'cleric') {
    m.abilities.turnUndead = true;
    if (!m.activeAbility) m.activeAbility = 'turnUndead';
  }
}

/** Follow-through window: set when a swing that hit something finishes. */
function noteSwingEnd(m, a) {
  if (!hasFollowThrough(m) || !a || !a.hit || !a.hit.size) return;
  m.followT = (SPK().followWindow || 0.4) + ((m.add && m.add.followWindow) || 0);
}
/** Turn Undead on V (cleric spike): the Turn Undead spell's burst, free, on its own cooldown. */
function castTurnUndeadAbility(m) {
  return withMastery(m, 'turn_undead', () => castTurnUndeadPlain(m));
}
const TURN_UNDEAD = {
  undeadDamage: 30,
  radius: 4,
  knockback: 6,
  undeadOnly: true,
};
function castTurnUndeadPlain(m) {
  const cd = (m.abilityCd && m.abilityCd.turnUndead) || 0;
  if (cd > 0) {
    if (m === ctrl) {
      say(m, 'Turn Undead: ' + Math.ceil(cd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  const S = SPK();
  m.abilityCd.turnUndead = S.turnUndeadCooldown || 20;
  sfx('clerical', m);
  spellArea(m.x, m.y, TURN_UNDEAD.radius * (S.turnUndeadRadius || 1.5), TURN_UNDEAD, 'clerical', m, { from: m });
  if (pathHas(m, 'consecration')) {
    const C = PSK().consecration;
    pathZone(m, m, C.radius, C.duration, 'clerical', { undeadOnly: true, undeadDamage: C.damage, slowTime: C.slow });
  }
  if (m === ctrl) say(m, 'Turn Undead!', ELCOL.clerical || '#7ee07e', 0.9);
  return true;
}
/** Cleric spike: heals also put out burning and end slows on the healed ally. */
function spikeCleanse(caster, t) {
  if (!t || !spikeIs(caster, 'cleric')) return;
  t.burn = 0;
  t.slowT = 0;
}

// ---------- level-ups ----------
/** Everything a member gains for going from level `from` to `to`, besides stat growth and skill points. */
function gainLevelPerks(m, from, to) {
  if (!(to > from)) return;
  applySpike(m);
  if (usesTree()) learnBonusSpells(m);
  // spell points (js/50-skilltree.js); the campaign learns from scrolls instead
  treeLevelUp(m, from, to);
  if (m.ai) autoSpendPoints(m);
  if (m !== ctrl) return;
  // the best tier that opened, and what is in it
  const opened = story ? [] : ownSpells(m.c).filter(id => spellLevel(id) > from && spellLevel(id) <= to),
    top = Math.max(0, ...opened.map(spellTier));
  if (top) {
    const names = opened.filter(id => spellTier(id) === top).map(id => SP[id].name);
    say(m, 'TIER ' + top + ': ' + names.join(', ').toUpperCase(), '#7fe3ff', 1.8);
  }
  const spike = LV.spikeLevel || 5;
  if (from < spike && to >= spike && !m.classless)
    banner(
      'LEVEL ' + spike + ' POWER SPIKE · ' + (touchOn ? 'SEE LEVELS' : 'PRESS ' + keyName(KB.skills) + ' FOR LEVELS'),
      '#f0ede4'
    );
}

// Everything a level-down has to rebuild from a fresh member. Equipment, position and looks are left alone.
const LEVEL_KEYS =
  'c ranks mul add abilities activeAbility dualWieldOn dualHand abilityCd flurry hp maxhp sta mana ink known slots mem spell spikeDone tree treePts treeNew points pathPts knightSk rangerSk pathSk pathPick'.split(
    ' '
  );
/** Back to a fresh level 1 member of the same class. */
function clearLevels(m) {
  const base = makeMember({ cid: m.cid, subclass: m.subclass, gender: m.gender }, m.ai);
  for (const key of LEVEL_KEYS) m[key] = base[key];
  m.level = 1;
}
/**
 * Put a member straight at level n, as if it had leveled there: growth, points and the level 5 spike. Going down
 * rebuilds the member, which refunds every perk, path skill and learned spell. Returns the level.
 */
function setMemberLevel(m, n) {
  const to = clamp(Math.round(n) || 1, 1, levelCap());
  if (to === m.level) return to;
  if (to < m.level) clearLevels(m);
  const from = m.level;
  m.level = to;
  m.xp = 0;
  grantLevelPoints(m, from, to);
  applyLevelGrowth(m, to - from);
  gainLevelPerks(m, from, to);
  return to;
}
/** Dev-test level buttons: the whole standing party goes to level n and keeps leveling from kills after that. */
function setPartyLevel(n) {
  for (const m of party) if (m.hp > 0) setMemberLevel(m, n);
  gradeForts();
  return ctrl ? ctrl.level : 0;
}

// ---------- spell tiers ----------
/** A member who learns spells (elemental caster or clerical). */
const castsSpells = m => !!m && !!m.c && !!(m.c.spells || m.c.clerical);
const spellTier = id => (SP[id] && SP[id].tier) || 1;
const tierLevel = t => (LV.spellTierLevels || [])[t - 1] || 1;
/** The level a spell opens at: its own `level`, else its tier's. Below it, it can't be learned; one already known still works. */
const spellLevel = id => (SP[id] && SP[id].level) || tierLevel(spellTier(id));
/** Every spell of a class's categories, learned or not. */
const ownSpells = c =>
  MAGIC_CATEGORIES.filter(cat => cat.integrated && (cat.clericOnly ? c.clerical : c.spells)).flatMap(cat =>
    cat.spells.filter(id => SP[id])
  );
/** A subclass's extra spells (`bonusSpells`) cost nothing, but wait for their level too. */
const bonusSpell = (m, id) => spellList(m.c.bonusSpells).includes(id) && m.level >= spellLevel(id);
function learnBonusSpells(m) {
  for (const id of spellList(m.c.bonusSpells))
    if (bonusSpell(m, id) && !m.known[id]) {
      m.known[id] = true;
      slotSpell(m, id);
    }
}
const spellKnown = (m, id) => !m || !m.known || !!m.known[id];
// ---------- spell knowledge (campaign) ----------
// m.discovered: spells the character has found out about in the story. Known is not castable: a discovered spell
// shows greyed out in the spell list until it is learned. A member without m.discovered (Dungeons, waves, dev test)
// knows every spell. Learned spells always count as discovered.
const spellDiscovered = (m, id) => !m || !m.discovered || !!m.discovered[id] || !!(m.known && m.known[id]);
const catDiscovered = (m, cat) => !!cat && catSpells(m, cat).some(id => SP[id] && spellDiscovered(m, id));
/** Mark a spell as known (seen, not castable). Returns 1 when it is new, else 0. */
function discoverSpell(m, id, quiet = false) {
  if (!m || !SP[id] || spellDiscovered(m, id)) return 0;
  m.discovered[id] = true;
  if (m === ctrl && !quiet) say(m, 'New spell known: ' + SP[id].name, '#7fe3ff', 1.2);
  return 1;
}
/** Mark a category's spells up to maxTier as known. Returns how many are new. */
function discoverCategory(m, catId, maxTier = Infinity) {
  const cat = MAGIC_CATEGORIES.find(c => c.id === catId);
  if (!m || !cat) return 0;
  let n = 0;
  for (const id of cat.spells) if (SP[id] && spellTier(id) <= maxTier) n += discoverSpell(m, id, true);
  if (n && m === ctrl) say(m, n + ' new ' + cat.name + ' spell' + (n > 1 ? 's' : '') + ' known', '#7fe3ff', 1.2);
  return n;
}
/** Starting spells for a new member: the `starter` tier 1 spells of their categories. */
function startingSpells(c) {
  return ownSpells(c).filter(id => SP[id].starter && spellTier(id) <= 1);
}
// ---------- the eight on the wheel ----------
// m.slots: the spells on the wheel, in order from the top (null: a free place). m.mem: known spells left off it.
const isSpecialSpell = id => !!(id && SP[id] && SP[id].special);
const maxWheelSpecials = m => (SP.specialLimits || [5, 9]).filter(lv => ((m && m.level) || 1) >= lv).length;
const wheelSpecialCount = m => (m && Array.isArray(m.slots) ? m.slots.filter(isSpecialSpell).length : 0);
const enemyNearForSwap = m =>
  typeof ents !== 'undefined' &&
  !!m &&
  ents.some(e => e.hp > 0 && e.team === 'enemy' && !e.dummy && dist(e, m) < (SP.specialSwapRange || 9));
/** Move any special spells beyond this member's level limit off the wheel into m.mem (keeps cooldowns). */
function trimWheelSpecials(m) {
  if (!m || !Array.isArray(m.slots)) return 0;
  const lim = maxWheelSpecials(m),
    off = [];
  let kept = 0;
  for (let i = 0; i < m.slots.length; i++) {
    const id = m.slots[i];
    if (!isSpecialSpell(id)) continue;
    if (kept < lim) kept++;
    else {
      off.push(id);
      m.slots[i] = null;
    }
  }
  if (!off.length) return 0;
  wheelChanged(m, off);
  if (!m.slots.some(Boolean)) {
    const fb = m.mem.find(id => !isSpecialSpell(id));
    if (fb) {
      m.slots[0] = fb;
      wheelChanged(m);
    }
  }
  return off.length;
}
/** Put a newly learned spell on the first free place of the wheel, else leave it in the spell list. */
function slotSpell(m, id) {
  if (m.slots.includes(id) || m.mem.includes(id)) return;
  if (isSpecialSpell(id) && wheelSpecialCount(m) >= maxWheelSpecials(m)) {
    m.mem.push(id);
    if (!m.spell) m.spell = m.slots.find(Boolean) || id;
    return;
  }
  const free = m.slots.indexOf(null);
  if (free >= 0) m.slots[free] = id;
  else m.mem.push(id);
  if (!m.spell) m.spell = id;
}
/** After the wheel changed: `off` is the spell that left it, and the spell in hand has to be on it. */
function wheelChanged(m, off) {
  m.mem = [...new Set(m.mem.concat(off || []))].filter(id => !m.slots.includes(id));
  if (!m.slots.includes(m.spell)) m.spell = m.slots.find(Boolean) || null;
}
/** Put a known spell on place i of the wheel. One already on the wheel trades places with what was there. */
function placeSpell(m, id, i) {
  if (!magicSpellUnlocked(m, id) || !(i in m.slots)) return false;
  const from = m.slots.indexOf(id),
    old = m.slots[i];
  if (from < 0 && (isSpecialSpell(id) || isSpecialSpell(old))) {
    if (enemyNearForSwap(m)) {
      if (m === ctrl) {
        say(m, 'Cannot swap specials while enemies are near', '#8c8578', 0.9);
        sfx('ui_denied');
      }
      return false;
    }
    const lim = maxWheelSpecials(m);
    if (isSpecialSpell(id) && wheelSpecialCount(m) + 1 - (isSpecialSpell(old) ? 1 : 0) > lim) {
      if (m === ctrl) {
        say(
          m,
          lim === 0 ? 'Specials unlock at level 5' : 'Max ' + lim + ' special' + (lim > 1 ? 's' : '') + ' on the wheel',
          '#8c8578',
          1
        );
        sfx('ui_denied');
      }
      return false;
    }
  }
  if (from >= 0) m.slots[from] = old;
  m.slots[i] = id;
  wheelChanged(m, old);
  return true;
}
/** Take a spell off the wheel. The last one stays, so there is always something to cast. */
function takeOffSpell(m, i) {
  const old = m.slots[i];
  if (!old || m.slots.filter(Boolean).length < 2) return false;
  if (isSpecialSpell(old) && enemyNearForSwap(m)) {
    if (m === ctrl) {
      say(m, 'Cannot swap specials while enemies are near', '#8c8578', 0.9);
      sfx('ui_denied');
    }
    return false;
  }
  m.slots[i] = null;
  wheelChanged(m, old);
  return true;
}
// ---------- mana skills ----------
/** Spell cost after the member's cost reduction (manaCost skill, capped at 60% off). */
const manaCostOf = (m, cost) =>
  (cost || 0) *
  (1 - Math.min(0.6, ((m && m.mul && m.mul.manaCost) || 0) + (m ? bodyBonus(m).manaCost : 0))) *
  (1 - tuneOf(m, 'thrift'));
const hasOverchannel = m => !!(m && m.add && m.add.overchannel > 0);
/**
 * Pay a spell's mana. With Overchannel, missing mana is paid in HP (overchannelHpPerMana each) as long as the
 * caster survives it. Returns false (and pays nothing) when the caster can't afford it.
 */
function payMana(m, cost) {
  const c = manaCostOf(m, cost);
  if (cost > 0) pathOnCast(m);
  if (
    typeof traitAdd === 'function' &&
    traitAdd(m, 'idleCastDmg') &&
    time - (m.lastCast ?? -99) > (LV.focusedRegenDelay || 3)
  )
    m.traitIdleCast = true;
  m.lastCast = time;
  if (m.mana >= c) {
    m.mana -= c;
    return true;
  }
  if (!hasOverchannel(m)) return false;
  const hp = Math.ceil((c - m.mana) * (LV.overchannelHpPerMana || 2));
  if (m.hp <= hp + 1) return false;
  m.mana = 0;
  m.hp -= hp;
  m.flash = 0.12;
  texts.push({ x: m.x, y: m.y, z: 1.3, s: '-' + hp, c: '#c46bff', t: 0.7 });
  return true;
}
/** Could the member pay `cost` (including Overchannel)? */
function canPayMana(m, cost) {
  const c = manaCostOf(m, cost);
  if (m.mana >= c) return true;
  return hasOverchannel(m) && m.hp > Math.ceil((c - m.mana) * (LV.overchannelHpPerMana || 2)) + 1;
}
/** Mana regen multiplier: manaRegen skill, equipped clothing, plus focused regen after not casting for a few seconds. */
function manaRegenMul(m) {
  let k =
    1 +
    ((m.mul && m.mul.manaRegen) || 0) +
    bodyBonus(m).manaRegen +
    (typeof characterOutfitBonus === 'function' ? characterOutfitBonus(m).manaRegen || 0 : 0);
  if (m.mul && m.mul.manaIdle && time - (m.lastCast ?? -99) > (LV.focusedRegenDelay || 3)) k += m.mul.manaIdle;
  if (
    typeof traitAdd === 'function' &&
    traitAdd(m, 'lowHpManaRegen') &&
    m.maxhp > 0 &&
    m.hp / m.maxhp <= (LV.traitLowManaHp || 0.3)
  )
    k += traitAdd(m, 'lowHpManaRegen');
  return k;
}
/** Every kill the party makes comes through here once: the leaderboard, the mana per kill skill, and the tree's health and stamina per kill perks. */
function onPartyKill(killer, victim) {
  addTally(killer, 'kills');
  if (!killer || killer.team !== 'party' || !killer.add || killer.hp <= 0) return;
  feedRage(killer);
  const n = killer.add.manaOnKill || 0;
  if (n > 0 && killer.c.mana > 0) killer.mana = Math.min(killer.c.mana, killer.mana + n);
  if (killer.add.hpOnKill) killer.hp = Math.min(killer.maxhp, killer.hp + killer.add.hpOnKill);
  if (killer.add.staOnKill) killer.sta = Math.min(maxSta(killer), killer.sta + killer.add.staOnKill);
  if (typeof traitOnEnemyKill === 'function') traitOnEnemyKill(killer, victim);
  pathOnKill(killer, victim);
}
