// Companion AI for clerical members (cleric, nun, Dark Priest). Triage: dodge blasts and pile-ons, critical heals,
// infection before it snowballs, revives (aiRevive, js/43-downed.js).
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
  manaReserve: 18,
  crowd: 4, // enemies on their way that are worth a barrier, and from how far
  crowdFar: 8,
  prayHealth: 0.75, // a prayer is worth it below this share of health
  flock: 6, // tiles within which the others count as with her
  leave: 9, // you walked off: she gives the prayer up
  quiet: 11, // no enemy this near before she kneels
  soon: 20, // seconds to the next wave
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
const aiCanCast = (m, id, reserve = 0) =>
  !!SP[id] && spellKnown(m, id) && !spellCdLeft(m, id) && m.mana >= manaCostOf(m, SP[id].mana || 0) + reserve;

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

/** A clerical companion mends the worst hurt in reach, a little every frame, until they are well again. */
function aiHeal(m, sp, dt, foe, free) {
  if (!allows(m, 'heal') || !spellKnown(m, 'heal')) return false;
  const p = healTarget(m);
  if (!p || p.hp >= p.maxhp) return (m.aiHealing = false);
  m.aiHealing = hpShare(p) < (m.aiHealing ? CLERIC_AI.keep : CLERIC_AI.patch) || needsHealNow(p);
  if (!m.aiHealing) return false;
  if (healTick(m, p, dt)) {
    if (p !== m && !m.atk) m.face = Math.atan2(p.y - m.y, p.x - m.x);
    return false;
  }
  // too far: go to them when it can't wait and nobody is on top of m
  if (p === m || !free || !needsHealNow(p) || m.mana < healCost(m) || (foe && dist(foe, m) < CLERIC_AI.danger))
    return false;
  aiWalkTo(m, p, sp, dt);
  return true;
}
/** A Cleric companion lights Melee Divinity for a fight hand to hand, and keeps mana back while someone is hurt. */
function aiDivinity(m, foe, allow) {
  const near = foe && dist(foe, m) < weapon(m).reach + 1.5,
    want = near && allow.melee && allows(m, 'divinity') && !weapon(m).range && !partyCrisis(m);
  if (m.divinity ? !want || m.mana < CLERIC_AI.manaReserve * 0.3 : want && m.mana > m.c.mana * 0.45)
    setDivinity(m, !m.divinity);
}
/** And raises a barrier between a crowd on its way and the party. */
function aiBarrier(m, dt) {
  m.barrierT = (m.barrierT || 0) - dt;
  if (m.barrierT > 0 || !allows(m, 'barrier') || !spellKnown(m, 'divine_barrier')) return;
  m.barrierT = 0.5;
  if (barrierBlocked(m) || m.mana < CLERIC_AI.manaReserve + manaCostOf(m, SP.divine_barrier.mana)) return;
  const crowd = ents.filter(e => e.hp > 0 && e.team === 'enemy' && dist(e, m) < CLERIC_AI.crowdFar);
  if (crowd.length < CLERIC_AI.crowd) return;
  const c = { x: 0, y: 0 };
  for (const e of crowd) {
    c.x += e.x / crowd.length;
    c.y += e.y / crowd.length;
  }
  const d = dist(c, m);
  if (d < 3) return;
  const at = Math.min(d * 0.5, SP.divine_barrier.range);
  // as long as it can be without spending what the healing needs
  const pieces = Math.floor((m.mana - CLERIC_AI.manaReserve) / manaCostOf(m, SP.divine_barrier.mana));
  raiseAcross(
    m,
    m.x + ((c.x - m.x) / d) * at,
    m.y + ((c.y - m.y) / d) * at,
    Math.min(pieces, SP.divine_barrier.segments)
  );
}
/** What a Nun companion would pray for now, as much as her mana allows. */
function aiPrayerList(m) {
  const near = party.filter(p => p.hp > 0 && dist(p, m) < CLERIC_AI.flock),
    out = [];
  if (near.some(p => hpShare(p) < CLERIC_AI.prayHealth)) out.push('restore_health');
  if (near.some(p => p.sta < maxSta(p) * CLERIC_AI.tired)) out.push('restore_stamina');
  if (near.some(p => p !== m && p.c.mana > 0 && p.mana < maxMana(p) * CLERIC_AI.tired)) out.push('restore_mana');
  // blessings don't last, so they wait until a fight is on its way
  const soon = (mode === 'waves' && wphase === 'build' && wT < CLERIC_AI.soon) || !!nearestFoe(m, 20);
  if (!out.length && soon && m.mana > m.c.mana * 0.8)
    for (const [id, k] of [
      ['divine_shield', 'divineShield'],
      ['bless_health', 'maxHealth'],
      ['bless_mana', 'maxMana'],
    ])
      if (near.some(p => (k !== 'maxMana' || p.c.mana > 0) && !buffVal(p, k))) out.push(id);
  const known = out.filter(id => spellKnown(m, id)).slice(0, PRAY.max);
  while (known.length && prayerMana(m, known) > m.mana) known.pop();
  return known;
}
/** A Nun companion prays once it is quiet and you stand near. True when she began. */
function aiPray(m, dt) {
  if (m.c.rite !== 'nun' || !allows(m, 'prayers') || !ctrl) return false;
  m.prayT = (m.prayT || 0) - dt;
  if (m.prayT > 0) return false;
  m.prayT = 1;
  if (
    nearestFoe(m, CLERIC_AI.quiet) ||
    dist(ctrl, m) > CLERIC_AI.flock ||
    ents.some(e => e.hp > 0 && dist(e, ctrl) < 9)
  )
    return false;
  const list = aiPrayerList(m);
  if (!list.length) return false;
  m.prayers = list;
  return startPrayer(m) === '';
}
/** A companion at prayer stays there, unless you walk off or somebody goes down. True while she prays. */
function aiPraying(m) {
  if (!m.pray) return false;
  if (!downed.length && ctrl && dist(ctrl, m) < CLERIC_AI.leave) return true;
  stopPrayer(m);
  m.prayT = 3;
  return false;
}

/**
 * A clerical companion's turn: casts when it can and moves them when danger or a patient calls for it.
 * True when it moved them (or swung), so the usual combat movement is skipped. `held` keeps them where
 * retreat put them.
 */
function aiCleric(m, sp, dt, foe, allow, held) {
  const free = !held && !m.blocking;
  let moved = false;
  if (m.c.rite === 'cleric') {
    aiDivinity(m, foe, allow);
    aiBarrier(m, dt);
  }
  const walked = aiHeal(m, sp, dt, foe, free);
  if (walked) return true;
  if (m.c.rite === 'nun' && free && aiOffense(m, dt)) return true;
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
  return moved;
}
