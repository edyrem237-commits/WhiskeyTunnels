// Companion AI for clerical members (cleric, nun, Dark Priest). Priority: stay out of reach, lift the fallen
// (aiRevive, js/43-downed.js), heal anyone under CLERIC_AI.urgent, restore stamina, attack, then top off.
// Player-controlled members are never touched.

const CLERIC_AI = {
  urgent: 0.75, // heal first below this share of health
  keep: 0.9, // stay on one patient until here...
  swap: 0.2, // ...unless someone is this much worse off
  danger: 2.2, // back away from a foe closer than this
  reach: 14, // how far away a patient can be and still be walked to
  tired: 0.4, // restore stamina below this share
  healEvery: 1.5,
  attackEvery: 2,
  smiteHp: 0.45, // skip Smite when anyone in the party is below this share of health
};
const clericCrowded = (p, r) => ents.some(e => e.hp > 0 && e.team === 'enemy' && Math.hypot(e.x - p.x, e.y - p.y) < r);

const hpShare = p => p.hp / p.maxhp;
/** The nun's melee is a last resort. */
const meleeShy = m => m.subclass === 'nun';

/** The party member to heal: the lowest share of health (self included), without flicking between two. */
function healTarget(m) {
  const near = party.filter(p => p.hp > 0 && p.hp < p.maxhp && (p === m || dist(p, m) <= CLERIC_AI.reach));
  const worst = near.reduce((a, p) => (!a || hpShare(p) < hpShare(a) ? p : a), null);
  const cur = m.healT;
  const stay =
    cur && near.includes(cur) && hpShare(cur) < CLERIC_AI.keep && hpShare(cur) - hpShare(worst) < CLERIC_AI.swap;
  m.healT = stay ? cur : worst;
  return m.healT;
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
    if (m.mana < cost) return false;
    m.mana -= cost;
    m.lastCast = time;
    const h = Math.min(s.healPerSecond, p.maxhp - p.hp);
    const low = p.hp / p.maxhp < 0.7;
    p.hp += h;
    healXp(m, h, p);
    spikeCleanse(m, p);
    practice(m, 'simple_heal');
    texts.push({ x: p.x, y: p.y, z: 1.35, s: '+' + Math.round(h), c: '#7ee07e', t: 0.7 });
    m.castT = 1;
    if (p !== m && low) partyQuip('heal_ally', p, m.storyId);
    return true;
  });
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

/**
 * A clerical companion's turn: casts when it can and moves them when danger or a patient calls for it.
 * True when it moved them (or swung), so the usual combat movement is skipped. `held` keeps them where
 * retreat put them.
 */
function aiCleric(m, sp, dt, foe, allow, held) {
  const free = !held && !m.blocking;
  let moved = false;
  // out of immediate danger first
  const pressed = !!foe && dist(foe, m) < CLERIC_AI.danger && (meleeShy(m) || m.rts.dist !== 'close');
  if (pressed && free) {
    const a = Math.atan2(m.y - foe.y, m.x - foe.x),
      x = m.x,
      y = m.y;
    m.face = a + Math.PI;
    moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
    moved = true;
    // cornered: swing
    if (Math.hypot(m.x - x, m.y - y) < sp * dt * 0.3 && allow.melee && !m.atk && !weapon(m).range)
      if (m.sta > actionCost(m, weapon(m).staminaCost)) startSwing(m, DIRS[ri(0, 3)]);
  }
  if (!allow.clerical) return moved;
  const p = healTarget(m);
  if (p && hpShare(p) < CLERIC_AI.urgent) {
    const range = (SP.simple_heal || {}).maxRange || 2,
      sees = p === m || los(m.x, m.y, p.x, p.y);
    if (clericCrowded(p, 2.6) && p !== m && clericCrowded(m, CLERIC_AI.danger)) return moved;
    if (sees && dist(p, m) <= range) {
      if (m.castT <= 0 && aiSimpleHeal(m, p)) {
        m.castT = CLERIC_AI.healEvery;
        if (p !== m) partyQuip('heal_ally', p, m.storyId);
      }
    } else if (free && !pressed && spellKnown(m, 'simple_heal')) {
      aiWalkTo(m, p, sp, dt);
      moved = true;
    }
    return moved;
  }
  if (m.castT > 0) return moved;
  if (aiStamina(m, 0)) return moved;
  const partyHurt = party.some(p => p.hp > 0 && hpShare(p) < CLERIC_AI.smiteHp);
  if (
    foe &&
    !partyHurt &&
    aiCanCast(m, 'smite', 0) &&
    // the Dark Priest keeps to glyphs while they can pay for them
    !(m.c.glyphs && allow.magic && m.ink >= GL.dark.ink) &&
    los(m.x, m.y, foe.x, foe.y) &&
    dist(foe, m) <= 9 &&
    castSpell(m, 'smite', foe.x, foe.y, foe.z || 0)
  ) {
    m.castT = CLERIC_AI.attackEvery;
    return moved;
  }
  // top off the last quarter once there is nothing else to do
  if (p && !foe && !aiSimpleHeal(m, p) && free && dist(p, m) > 1.5 && dist(m, ctrl) < 7) {
    aiWalkTo(m, p, sp, dt);
    moved = true;
  }
  return moved;
}
