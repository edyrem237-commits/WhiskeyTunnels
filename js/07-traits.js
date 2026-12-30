// Class perk trait hooks (levels.classPerks). Numbers live on each perk's ranks in data/defaults.json.

const CLASS_PERK_REWORK_MIG = 3;
/** Trait ids removed or replaced in the class perk rework (Knight unchanged). */
const OBSOLETE_CLASS_TRAITS = {
  barbarian: ['bloodrush', 'second_wind', 'long_wind', 'executioners_eye'],
  mage: ['arcane_tap', 'focused_mind', 'quick_sigils', 'deep_channel'],
  cleric: ['merciful_cast', 'sacred_breath', 'blessed_ground', 'font_of_grace'],
  darkpriest: ['void_tap', 'shadow_focus', 'glyph_mastery', 'deep_channel'],
  engineer: ['steady_hands', 'reinforced_frame', 'field_stamina', 'demolition'],
  bard: ['encore_stamina', 'stage_presence', 'sharp_ear', 'crowd_pleaser'],
  ranger: ['hunters_pace', 'soft_step', 'quarry_sense', 'steady_aim'],
};

function allClassPerkIds() {
  const ids = [];
  const map = LV.classPerks || {};
  for (const cid of Object.keys(map)) for (const pk of map[cid] || []) if (pk && pk.id) ids.push(pk.id);
  return ids;
}

/** One-time refund for spent ranks on replaced class traits (co-op: runs on each member save). */
function migrateClassPerkRework(m) {
  if (!m || (m.perkSplitMig || 0) >= CLASS_PERK_REWORK_MIG) return;
  if ((m.perkSplitMig || 0) < PERK_SPLIT_MIG && typeof migratePerkSplit === 'function') migratePerkSplit(m);
  let refund = 0;
  for (const id of OBSOLETE_CLASS_TRAITS[m.cid] || []) {
    const key = traitRankKey(id);
    const r = m.ranks[key] || 0;
    if (r) {
      refund += r;
      delete m.ranks[key];
    }
  }
  if (!refund) {
    m.perkSplitMig = CLASS_PERK_REWORK_MIG;
    return;
  }
  const lv = m.level,
    xp = m.xp,
    hpR = m.maxhp > 0 ? m.hp / m.maxhp : 1,
    sta = m.sta,
    mana = m.mana,
    ranks = { ...m.ranks },
    tree = m.tree ? { ...m.tree } : {},
    treePts = m.treePts || 0;
  setMemberLevel(m, 1);
  setMemberLevel(m, lv);
  m.xp = xp;
  m.points += refund;
  m.ranks = ranks;
  m.tree = tree;
  m.treePts = treePts;
  reapplyPurchasedSkills(m);
  m.hp = Math.max(1, m.maxhp * hpR);
  m.sta = Math.min(maxSta(m), sta);
  if (m.c.mana > 0) m.mana = Math.min(m.c.mana, mana);
  m.perkSplitMig = CLASS_PERK_REWORK_MIG;
  if (m === ctrl) say(m, 'Class traits updated — skill points refunded.', '#f0ede4', 2.2);
}

function migrateClassPerkReworkParty() {
  for (const m of party) migrateClassPerkRework(m);
}

function traitAdd(m, key) {
  return (m && m.add && m.add[key]) || 0;
}

/** Stamina regen bonus when no living enemy is within 4 tiles. */
function traitSafeStaRegenMul(m) {
  const b = traitAdd(m, 'safeStaRegen');
  if (!b) return 1;
  for (const e of ents) {
    if (e.team === 'enemy' && e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) < 4) return 1;
  }
  return 1 + b;
}

function engineerFortArmor(m) {
  if (!m || m.cid !== 'engineer' || !traitAdd(m, 'fortArmor')) return 0;
  const r = traitAdd(m, 'fortArmor');
  const reach = (D.levels && D.levels.traitFortTiles) || 2.5;
  for (const f of forts) if (f.by === m && f.built && Math.hypot(f.x - m.x, f.y - m.y) <= reach) return r;
  return 0;
}

/** After any party kill (victim already dead). */
function traitOnEnemyKill(killer, victim) {
  if (!killer || killer.team !== 'party' || !killer.add || killer.hp <= 0 || !victim) return;
  if (traitAdd(killer, 'rageHpOnKill') && rageOf(killer) > 0)
    killer.hp = Math.min(killer.maxhp, killer.hp + traitAdd(killer, 'rageHpOnKill'));
  if (traitAdd(killer, 'burnKillMana') && killer.c.mana > 0 && (victim.burn || 0) > 0)
    killer.mana = Math.min(killer.c.mana, killer.mana + traitAdd(killer, 'burnKillMana'));
  if (traitAdd(killer, 'inkOnKill') && killer.c.ink > 0)
    killer.ink = Math.min(killer.c.ink, killer.ink + traitAdd(killer, 'inkOnKill'));
  const spread = traitAdd(killer, 'burnSpread');
  if (spread > 0 && (victim.burn || 0) > 0) {
    const R = (D.levels && D.levels.traitBurnSpreadTiles) || 2.2,
      dur = (D.levels && D.levels.traitBurnSpreadSeconds) || 2.5;
    for (const e of ents) {
      if (e === victim || e.hp <= 0 || e.team !== 'enemy') continue;
      if (Math.hypot(e.x - victim.x, e.y - victim.y) > R) continue;
      e.burn = Math.max(e.burn || 0, dur);
    }
  }
}

/** Call when a heal actually restores HP. */
function traitOnHeal(healer, patient, hp) {
  if (!healer || !patient || hp <= 0) return;
  if (traitAdd(healer, 'healSta')) patient.sta = Math.min(maxSta(patient), patient.sta + traitAdd(healer, 'healSta'));
  if (traitAdd(healer, 'smiteHealBonus')) healer.healPulseT = time;
}

/** Extra wind-up reduction for the next cast after chaining elements (Mage). */
function traitNoteSpellCast(m, spellId) {
  if (!m || !spellId || !SP[spellId]) return;
  const el = spellEl(spellId);
  const chain = traitAdd(m, 'chainWindup');
  if (chain > 0 && m.traitLastEl && m.traitLastEl !== el) m.traitQuickCast = true;
  m.traitLastEl = el;
}

function traitCastWindupMul(m) {
  let k = 1;
  if (m && m.traitQuickCast && traitAdd(m, 'chainWindup')) {
    k *= 1 - Math.min(0.45, traitAdd(m, 'chainWindup'));
    m.traitQuickCast = false;
  }
  return k;
}

/** Mana discount when healing someone badly hurt (Cleric Triage). */
function traitHealManaMul(healer, patient, baseCost) {
  const cut = traitAdd(healer, 'lowHealMana');
  if (!cut || !patient || patient.maxhp <= 0) return baseCost;
  if (patient.hp / patient.maxhp > ((D.levels && D.levels.traitTriageHp) || 0.4)) return baseCost;
  return baseCost * (1 - Math.min(0.5, cut));
}

function traitExposeFortShot(att, opts) {
  return !!(att && att.cid === 'engineer' && traitAdd(att, 'fortExpose') && opts && opts.fortShot);
}
