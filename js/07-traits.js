// Class perk trait hooks (levels.classPerks). Numbers live on each perk's ranks in data/defaults.json.

function allClassPerkIds() {
  const ids = [];
  const map = LV.classPerks || {};
  for (const cid of Object.keys(map)) for (const pk of map[cid] || []) if (pk && pk.id) ids.push(pk.id);
  return ids;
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
    killer.mana = Math.min(maxMana(killer), killer.mana + traitAdd(killer, 'burnKillMana'));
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
  // a channelled heal comes in small bits: a second of it (`traitHealStaHp` health) is worth the whole amount
  const sta = traitAdd(healer, 'healSta') * Math.min(1, hp / (LV.traitHealStaHp || 2.5));
  if (sta) patient.sta = Math.min(maxSta(patient), patient.sta + sta);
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
