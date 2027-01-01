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
  healEvery: 0.4,
  attackEvery: 1.35,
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
  return moved;
}
