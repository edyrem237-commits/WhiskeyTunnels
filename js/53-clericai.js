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
    triageBurden(cur) - triageBurden(worst) < CLERIC_AI.swap;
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
const aiCanCast = (m, id, reserve = 0) =>
  !!SP[id] && spellKnown(m, id) && !spellCdLeft(m, id) && m.mana >= manaCostOf(m, SP[id].mana || 0) + reserve;

/** One second of Simple Heal on p. */
function aiSimpleHeal(m, p) {
  return withMastery(m, 'simple_heal', () => {
    const s = SP.simple_heal;
    if (!s || !spellKnown(m, 'simple_heal') || dist(p, m) > s.maxRange) return false;
    const cost = manaCostOf(m, s.manaPerSecond);
    if (m.mana < cost + CLERIC_AI.manaReserve * 0.25) return false;
    m.mana -= cost;
    m.lastCast = time;
    const h = Math.min(s.healPerSecond, p.maxhp - p.hp);
    const low = p.hp / p.maxhp < 0.7;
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

/** Channel and finish Healing Prayer when the party can afford to group-heal. */
function aiHealingPrayer(m, dt, reserve) {
  const sp = SP.healing_prayer;
  if (!sp || !spellKnown(m, 'healing_prayer') || (m.prayerCd || 0) > 0) return false;
  if (!partyStable(m) || hpShare(m) < CLERIC_AI.critical) {
    m.prayerT = 0;
    return false;
  }
  const hurt = party.filter(
    p =>
      p.hp > 0 &&
      dist(p, m) <= (sp.radius || 2.5) + 0.5 &&
      (hpShare(p) < CLERIC_AI.prayerHurt || infectShare(p) >= CLERIC_AI.infectWatch)
  );
  if (hurt.length < CLERIC_AI.prayerMin) {
    m.prayerT = 0;
    return false;
  }
  if (!aiCanCast(m, 'healing_prayer', reserve)) return false;
  m.prayerT = (m.prayerT || 0) + dt;
  m.castT = Math.max(m.castT, 0.15);
  const hold = sp.holdTime || 3.5;
  if (m.prayerT < hold) return true;
  m.prayerT = 0;
  payMana(m, sp.mana || 55);
  m.prayerCd = sp.cooldown || 45;
  const rad = sp.radius || 2.5;
  const amt = sp.heal || 50;
  sfx('clerical', m);
  fx.push({ kind: 'ring', x: m.x, y: m.y, r: rad, t: 0.55, c: '#7ee07e' });
  for (const p of party) {
    if (p.hp > 0 && dist(p, m) <= rad) {
      const h = Math.min(amt, p.maxhp - p.hp);
      p.hp += h;
      healXp(m, h, p);
      spikeCleanse(m, p);
      if (h > 0) texts.push({ x: p.x, y: p.y, z: 1.4, s: '+' + fmtNum(shown(h, p)), c: '#7ee07e', t: 0.9 });
    }
  }
  m.castT = CLERIC_AI.attackEvery;
  return true;
}

/** One second of Fatigue Sapping around the most drained ally. */
function aiStamina(m, reserve) {
  return withMastery(m, 'fatigue_sapping', () => {
    const s = SP.fatigue_sapping;
    if (!s || !spellKnown(m, 'fatigue_sapping')) return false;
    const share = p => p.sta / maxSta(p);
    const who = party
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

  const reserve = CLERIC_AI.manaReserve;
  const p = healTarget(m);
  const healFocus = p && needsHealNow(p);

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

  if (m.castT > 0 && !partyCrisis(m)) return moved;
  if (aiHealingPrayer(m, dt, reserve)) return moved;

  if (!partyCrisis(m) && aiStamina(m, reserve)) return moved;

  if (
    !partyCrisis(m) &&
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
