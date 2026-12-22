// Level progression beyond the stat bars: the level 5 class power spikes, spell tiers with spells learned on
// level-up, and the mana skills (spell cost, focused regen, mana per kill, Overchannel). Numbers: defaults.json
// `levels` (spikeLevel, spellTierLevels, spellsPerLevel, spike, overchannelHpPerMana, focusedRegenDelay) and each
// class's hpPerLevel / staminaPerLevel / manaPerLevel / spike text.

/** Spike tunables (levels.spike). @returns {Record<string, number>} */
const SPK = () => /** @type {any} */ (LV).spike || {};

// ---------- level 5 power spikes ----------
/** True once a party member has reached the class power spike level (classless story characters never do). */
const hasSpike = m => !!m && m.team === 'party' && !m.classless && m.level >= (LV.spikeLevel || 5);
const spikeIs = (m, ...cids) => hasSpike(m) && cids.includes(m.cid);
/** Strike classes chain swings: a landed strike skips the next wind-up. */
const hasFollowThrough = m => spikeIs(m, 'knight', 'barbarian', 'carpenter');
/** The party has a carpenter past the spike (shared build resources, so it helps everyone). */
const partyCarpenterSpike = () => party.some(m => m.hp > 0 && spikeIs(m, 'carpenter'));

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
  const cd = (m.abilityCd && m.abilityCd.turnUndead) || 0;
  if (cd > 0) {
    if (m === ctrl) {
      say(m, 'Turn Undead: ' + Math.ceil(cd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  const s = SP.turn_undead;
  if (!s) return false;
  const S = SPK();
  m.abilityCd.turnUndead = S.turnUndeadCooldown || 20;
  sfx('clerical', m);
  spellArea(m.x, m.y, (s.radius || 4) * (S.turnUndeadRadius || 1.5), s, 'clerical', m, { from: m });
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
  // the campaign learns from scrolls, not levels
  if (castsSpells(m) && !story) m.spellPicks = (m.spellPicks || 0) + (to - from) * (LV.spellsPerLevel || 0);
  applySpike(m);
  if (m.ai) autoLearnSpells(m);
  if (m !== ctrl) return;
  const tiers = LV.spellTierLevels || [];
  for (let t = 0; !story && t < tiers.length; t++)
    if (tiers[t] > from && tiers[t] <= to && t > 0 && castsSpells(m))
      say(m, 'TIER ' + (t + 1) + ' SPELLS', '#7fe3ff', 1.8);
  const spike = LV.spikeLevel || 5;
  if (from < spike && to >= spike && !m.classless)
    banner('LEVEL ' + spike + ' POWER SPIKE · SEE ' + keyName(KB.skills), '#f0ede4');
}

// Everything a level-down has to rebuild from a fresh member. Equipment, position and looks are left alone.
const LEVEL_KEYS =
  'c ranks mul add abilities activeAbility dualWieldOn dualHand abilityCd flurry hp maxhp sta mana ink known spellPicks slots mem spell spikeDone'.split(
    ' '
  );
/**
 * Put a member straight at level n, as if it had leveled there: growth, skill points, spell picks and the level 5
 * spike. Going down rebuilds the member, which refunds every skill rank and learned spell. Returns the level.
 */
function setMemberLevel(m, n) {
  const to = clamp(Math.round(n) || 1, 1, LV.maxLevel);
  if (to === m.level) return to;
  if (to < m.level) {
    const base = makeMember({ cid: m.cid, subclass: m.subclass, gender: m.gender }, m.ai);
    for (const key of LEVEL_KEYS) m[key] = base[key];
    m.level = 1;
    m.points = 0;
  }
  const from = m.level;
  m.level = to;
  m.xp = 0;
  m.points += (to - from) * LV.pointsPerLevel;
  applyLevelGrowth(m, to - from);
  gainLevelPerks(m, from, to);
  return to;
}
/** Dev-test level buttons: the whole standing party goes to level n and keeps leveling from kills after that. */
function setPartyLevel(n) {
  for (const m of party) if (m.hp > 0) setMemberLevel(m, n);
  return ctrl ? ctrl.level : 0;
}

// ---------- spell tiers and learning ----------
/** A member who learns spells (elemental caster or clerical). */
const castsSpells = m => !!m && !!m.c && !!(m.c.spells || m.c.clerical);
const spellTier = id => (SP[id] && SP[id].tier) || 1;
const tierLevel = t => (LV.spellTierLevels || [])[t - 1] || 1;
/** The highest spell tier open at this level. */
function maxSpellTier(m) {
  const tiers = LV.spellTierLevels || [1];
  let t = 0;
  for (let i = 0; i < tiers.length; i++) if (m.level >= tiers[i]) t = i + 1;
  return Math.max(1, t);
}
const spellKnown = (m, id) => !m || !m.known || !!m.known[id];
// ---------- spell knowledge (campaign) ----------
// m.discovered: spells the character has found out about in the story. Known is not castable: a discovered spell
// shows greyed out in the radial until it is learned. A member without m.discovered (Freeplay, waves, dev test)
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
/** Can this member learn `id` right now? */
function canLearnSpell(m, id) {
  if (!m || !m.known || m.known[id] || !SP[id]) return false;
  if ((m.spellPicks || 0) <= 0 || !spellDiscovered(m, id)) return false;
  const cat = MAGIC_CATEGORIES.find(c => c.spells.includes(id));
  if (!cat || !magicCatUnlocked(m, cat)) return false;
  return spellTier(id) <= maxSpellTier(m);
}
/** Starting spells for a new member: the `starter` tier 1 spells of their categories. */
function startingSpells(c) {
  const out = [];
  for (const cat of MAGIC_CATEGORIES) {
    if (!cat.integrated || !(cat.clericOnly ? c.clerical : c.spells)) continue;
    for (const id of cat.spells) if (SP[id] && SP[id].starter && spellTier(id) <= 1) out.push(id);
  }
  return out;
}
/** Put a known spell into the first free radial slot, else into spell memory. */
function slotSpell(m, id) {
  if (m.slots.includes(id) || m.mem.includes(id)) return;
  const free = m.slots.indexOf(null);
  if (free >= 0) m.slots[free] = id;
  else m.mem.push(id);
  if (!m.spell) m.spell = id;
}
function learnSpell(m, id) {
  if (!canLearnSpell(m, id)) return false;
  m.known[id] = true;
  m.spellPicks--;
  slotSpell(m, id);
  if (m === ctrl) {
    say(m, 'Learned ' + SP[id].name + (m.spellPicks ? ' (' + m.spellPicks + ' left)' : ''), '#7fe3ff', 1.1);
    sfx('level_up');
  }
  return true;
}
/** AI and companions spend their spell picks on the strongest open spells, damage first. */
function autoLearnSpells(m) {
  if (!m.known) return;
  for (let guard = 0; (m.spellPicks || 0) > 0 && guard < 40; guard++) {
    let best = null,
      score = -1;
    for (const cat of MAGIC_CATEGORIES)
      for (const id of cat.spells) {
        if (!canLearnSpell(m, id)) continue;
        const s = SP[id];
        const v = spellTier(id) * 100 + (id === 'fireball' ? 60 : 0) + (s.damage || s.heal || 0);
        if (v > score) {
          score = v;
          best = id;
        }
      }
    if (!best || !learnSpell(m, best)) break;
  }
}

// ---------- mana skills ----------
/** Spell cost after the member's cost reduction (manaCost skill, capped at 60% off). */
const manaCostOf = (m, cost) => (cost || 0) * (1 - Math.min(0.6, (m && m.mul && m.mul.manaCost) || 0));
const hasOverchannel = m => !!(m && m.add && m.add.overchannel > 0);
/**
 * Pay a spell's mana. With Overchannel, missing mana is paid in HP (overchannelHpPerMana each) as long as the
 * caster survives it. Returns false (and pays nothing) when the caster can't afford it.
 */
function payMana(m, cost) {
  const c = manaCostOf(m, cost);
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
/** Mana regen multiplier: manaRegen skill plus focused regen after not casting for a few seconds. */
function manaRegenMul(m) {
  let k = 1 + ((m.mul && m.mul.manaRegen) || 0);
  if (m.mul && m.mul.manaIdle && time - (m.lastCast ?? -99) > (LV.focusedRegenDelay || 3)) k += m.mul.manaIdle;
  return k;
}
/** Mana per kill skill. */
function onPartyKill(killer) {
  if (!killer || killer.team !== 'party' || !killer.add) return;
  const n = killer.add.manaOnKill || 0;
  if (n > 0 && killer.c.mana > 0) killer.mana = Math.min(killer.c.mana, killer.mana + n);
}
