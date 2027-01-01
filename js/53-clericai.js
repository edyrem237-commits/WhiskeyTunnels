// Companion AI for clerical members (cleric, nun, Dark Priest). Triage: dodge blasts and pile-ons, critical heals,
// infection before it snowballs, revives (aiRevive, js/43-downed.js), group prayer when stable, then stamina/Smite.
// Player-controlled members are never touched.

const CLERIC_AI = {
  critical: 0.3,
  urgent: 0.58,
  patch: 0.84,
  keep: 0.88,
  swap: 0.14,
  danger: 2.1,
  pileOn: 1.65,
  reach: 14,
  tired: 0.38,
  infectWatch: 0.4,
  infectUrgent: 0.52,
  healEvery: 0.4,
  attackEvery: 1.35,
  prayerHurt: 0.68,
  prayerMin: 2,
  manaReserve: 18,
};
const clericCrowded = (p, r) => ents.some(e => e.hp > 0 && e.team === 'enemy' && Math.hypot(e.x - p.x, e.y - p.y) < r);

const hpShare = p => p.hp / p.maxhp;
const infectShare = p => p.infection || 0;
/** The nun's melee is a last resort. */
const meleeShy = m => m.subclass === 'nun';

/** How badly someone needs triage (hp + infection pressure). Higher = worse. */
function triageBurden(p) {
  let b = 1 - hpShare(p);
  const inf = infectShare(p);
  const sick = (WV.infection && WV.infection.sickAt) || 0.5;
  if (inf >= sick) b += 0.42;
  else if (inf >= CLERIC_AI.infectWatch) b += inf * 0.55;
  return b;
}

/** The party member to heal: highest triage burden in reach, without flicking between two. */
function healTarget(m) {
  const near = party.filter(
    p =>
      p.hp > 0 &&
      (p.hp < p.maxhp || infectShare(p) >= CLERIC_AI.infectWatch) &&
      (p === m || dist(p, m) <= CLERIC_AI.reach)
  );
  const worst = near.reduce((a, p) => (!a || triageBurden(p) > triageBurden(a) ? p : a), null);
  const cur = m.healT;
  const stay =
    cur &&
    near.includes(cur) &&
    (hpShare(cur) < CLERIC_AI.keep || infectShare(cur) >= CLERIC_AI.infectWatch) &&
    triageBurden(worst) - triageBurden(cur) < CLERIC_AI.swap &&
    (needsHealNow(cur) || !needsHealNow(worst));
  m.healT = stay ? cur : worst;
  return m.healT;
}

function needsHealNow(p) {
  if (!p || p.hp <= 0) return false;
  if (hpShare(p) < CLERIC_AI.urgent) return true;
  if (mode === 'waves' && infectShare(p) >= CLERIC_AI.infectUrgent && p.hp < p.maxhp) return true;
  return false;
}

function partyCrisis(m) {
  return party.some(
    p => p.hp > 0 && p !== m && (hpShare(p) < CLERIC_AI.critical || infectShare(p) >= CLERIC_AI.infectUrgent)
  );
}

function partyStable(m) {
  return !party.some(p => p.hp > 0 && p !== m && needsHealNow(p));
}

/** Can cast `id` now, leaving `reserve` mana behind. */
const aiCanCast = (m, id, reserve = 0) => {
  if (!SP[id] || !spellKnown(m, id) || spellCdLeft(m, id)) return false;
  const cost = manaCostOf(m, SP[id].mana || 0);
  return cost <= 0 || m.mana >= cost + reserve;
};

/** One second of Simple Heal on p. */
function aiSimpleHeal(m, p) {
  return withMastery(m, 'simple_heal', () => {
    const s = SP.simple_heal;
    if (!s || !spellKnown(m, 'simple_heal') || dist(p, m) > s.maxRange) return false;
    const cost = manaCostOf(m, s.manaPerSecond);
    if (m.mana < cost + CLERIC_AI.manaReserve * 0.25) return false;
    m.mana -= cost;
    m.lastCast = time;
    const rate = healRateOf(m, s),
      h = Math.min(rate, p.maxhp - p.hp);
    const low = p.hp / p.maxhp < 0.7;
    spareHeal(m, p, rate - h);
    if (h > 0) {
      p.hp += h;
      healXp(m, h, p);
    } else if (p.hp >= p.maxhp && infectShare(p) > 0) healXp(m, 1, p);
    spikeCleanse(m, p);
    practice(m, 'simple_heal');
    if (h > 0) texts.push({ x: p.x, y: p.y, z: 1.35, s: '+' + Math.round(h), c: '#7ee07e', t: 0.7 });
    m.castT = 1;
    if (p !== m && low) partyQuip('heal_ally', p, m.storyId);
    return true;
  });
}

/** One burst of Big Heal on p, once they are hurt enough to use all of it. */
function aiBigHeal(m, p) {
  if (!aiCanCast(m, 'big_heal') || dist(p, m) > (SP.big_heal.range || 5)) return false;
  if (p.maxhp - p.hp < withMastery(m, 'big_heal', () => healOf(m, SP.big_heal))) return false;
  return castSpell(m, 'big_heal', p.x, p.y, p.z || 0);
}

/** Channel and finish Healing Prayer when it would reach two or more hurt allies, or because you asked. */
function aiHealingPrayer(m, dt, asked = false) {
  return withMastery(m, 'healing_prayer', () => {
    const sp = SP.healing_prayer;
    const near = sp ? party.filter(p => p.hp > 0 && dist(p, m) <= sp.radius) : [];
    if (
      !sp ||
      !spellKnown(m, 'healing_prayer') ||
      m.prayerCd > 0 ||
      !canPayMana(m, sp.mana) ||
      (!asked && near.filter(p => hpShare(p) < CLERIC_AI.prayerHurt).length < CLERIC_AI.prayerMin)
    ) {
      m.prayerT = 0;
      return false;
    }
    m.prayerT = (m.prayerT || 0) + dt;
    if (m.prayerT >= sp.holdTime) {
      finishPrayer(m, sp);
      m.castT = CLERIC_AI.attackEvery;
    }
    return true;
  });
}

/** One second of Fatigue Sapping around the most drained ally, or `asked`. */
function aiStamina(m, reserve, asked = null) {
  return withMastery(m, 'fatigue_sapping', () => {
    const s = SP.fatigue_sapping;
    if (!s || !spellKnown(m, 'fatigue_sapping')) return false;
    const share = p => p.sta / maxSta(p);
    const who =
      asked ||
      party
        .filter(p => p.hp > 0 && share(p) < CLERIC_AI.tired && dist(p, m) <= s.maxRange)
        .sort((a, b) => share(a) - share(b))[0];
    const cost = manaCostOf(m, s.manaPerSecond);
    if (!who || m.mana < cost + reserve) return false;
    m.mana -= cost;
    m.lastCast = time;
    for (const p of alliesNear(who.x, who.y, s.radius)) p.sta = Math.min(maxSta(p), p.sta + s.staminaPerSecond);
    practice(m, 'fatigue_sapping');
    fx.push({ kind: 'ring', x: who.x, y: who.y, r: s.radius, t: 0.5, c: '#f3c76a' });
    m.castT = 1;
    return true;
  });
}

/** Walk to p: straight when in sight, else along the path to the leader. */
function aiWalkTo(m, p, sp, dt) {
  if (los(m.x, m.y, p.x, p.y)) {
    m.face = Math.atan2(p.y - m.y, p.x - m.x);
    moveBody(m, Math.cos(m.face) * sp * dt, Math.sin(m.face) * sp * dt);
  } else stepFlow(m, nextP, sp * dt);
}

function aiClericKite(m, foe, sp, dt, free) {
  if (!foe || !free) return false;
  const close = dist(foe, m) < CLERIC_AI.danger;
  const piled = foesAround(m, CLERIC_AI.pileOn) >= 2;
  if (!(close && (meleeShy(m) || m.rts.dist !== 'close')) && !piled) return false;
  const a = Math.atan2(m.y - foe.y, m.x - foe.x),
    x = m.x,
    y = m.y;
  m.face = a + Math.PI;
  moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
  return Math.hypot(m.x - x, m.y - y) > sp * dt * 0.2;
}

/**
 * A clerical companion's turn: casts when it can and moves them when danger or a patient calls for it.
 * True when it moved them (or swung), so the usual combat movement is skipped. `held` keeps them where
 * retreat put them.
 */
function aiCleric(m, sp, dt, foe, allow, held) {
  const free = !held && !m.blocking;
  let moved = false;
  if (free && aiDodgeBlasts(m, sp, dt)) moved = true;
  else if (aiClericKite(m, foe, sp, dt, free)) moved = true;
  else if (
    free &&
    foe &&
    dist(foe, m) < CLERIC_AI.danger &&
    allow.melee &&
    !m.atk &&
    !weapon(m).range &&
    m.sta > actionCost(m, weapon(m).staminaCost) &&
    foesAround(m, CLERIC_AI.pileOn) >= 2
  ) {
    startSwing(m, DIRS[ri(0, 3)]);
  }
  if (!allow.clerical) return moved;
  // what they may do on their own (js/54-orders.js)
  const heals = allows(m, 'heal'),
    crisis = heals && partyCrisis(m);

  const reserve = CLERIC_AI.manaReserve;
  const p = heals ? healTarget(m) : null;
  const healFocus = p && needsHealNow(p);

  // a prayer once begun is finished; otherwise the one worst off gets a Big Heal first
  if (!m.prayerT && healFocus && m.castT <= 0 && los(m.x, m.y, p.x, p.y) && aiBigHeal(m, p)) {
    m.castT = CLERIC_AI.healEvery;
    if (p !== m) partyQuip('heal_ally', p, m.storyId);
    return moved;
  }
  if (heals && aiHealingPrayer(m, dt)) return moved;

  if (healFocus) {
    const range = (SP.simple_heal || {}).maxRange || 2,
      sees = p === m || los(m.x, m.y, p.x, p.y);
    if (clericCrowded(p, 2.6) && p !== m && clericCrowded(m, CLERIC_AI.danger)) return moved;
    if (sees && dist(p, m) <= range) {
      if (m.castT <= 0 && aiSimpleHeal(m, p)) {
        m.castT = CLERIC_AI.healEvery;
        if (p !== m) partyQuip('heal_ally', p, m.storyId);
      }
    } else if (free && !moved && spellKnown(m, 'simple_heal')) {
      aiWalkTo(m, p, sp, dt);
      moved = true;
    }
    return moved;
  }

  if (m.castT > 0 && !crisis) return moved;

  if (!crisis && allows(m, 'stamina') && aiStamina(m, reserve)) return moved;

  if (
    !crisis &&
    allows(m, 'smite') &&
    foe &&
    smiteWorthy(foe) &&
    aiCanCast(m, 'smite', reserve) &&
    !(m.c.glyphs && allow.magic && m.ink >= GL.dark.ink) &&
    los(m.x, m.y, foe.x, foe.y) &&
    dist(foe, m) <= 9 &&
    castSpell(m, 'smite', foe.x, foe.y, foe.z || 0)
  ) {
    m.castT = CLERIC_AI.attackEvery;
    return moved;
  }

  if (p && partyStable(m) && hpShare(p) < CLERIC_AI.patch) {
    const range = (SP.simple_heal || {}).maxRange || 2;
    if (dist(p, m) <= range && m.castT <= 0) aiSimpleHeal(m, p);
    else if (free && !foe && dist(p, m) > 1.5 && dist(m, ctrl) < 7) {
      aiWalkTo(m, p, sp, dt);
      moved = true;
    }
  }
  return moved;
}
