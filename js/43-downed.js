// Downed and revive (all modes). At 0 HP a party member goes down instead of dying: they leave `party` (so nothing
// targets them) and wait here. Someone holds them for DOWN.hold seconds to get them up; an interrupted revive
// drains at half rate. After DOWN.time seconds they are dead. Also the low health rules.

const DOWN = { time: 30, hold: 5, reach: 1.4, hp: 0.25, low: 0.25 };
/** @type {{ m: any, t: number, p: number, held: boolean, wasCtrl: boolean }[]} */
let downed = [];

const lowHp = m => m.hp > 0 && m.hp < m.maxhp * DOWN.low;
/** Whether you may ever steer m. A companion marked `noControl` in data/story.json (Venor) never. */
const canControl = m => !(m.storyId && ((STORY.companions || {})[m.storyId] || {}).noControl);
/** You are down and there is nobody you may take over: watch until someone lifts you. */
const spectating = () => !!ctrl && ctrl.hp <= 0 && downed.some(d => d.m === ctrl);
function takeControl(m) {
  if (!m || !canControl(m)) return false;
  if (ctrl) ctrl.ai = true;
  ctrl = m;
  ctrl.ai = false;
  clearOrders(ctrl);
  faceTarget = ctrl.face;
  return true;
}
/** Let go of whatever you were doing with a body that just went down. */
function dropActions() {
  freezeInput();
  book = null;
  burst = null;
  radial = orderMenu = healRad = null;
  healDown = null;
  memOpen = skillsOpen = buildOn = false;
}
/** A party member hit 0 HP. With nobody left to lift them, that is death. */
function memberDown(m) {
  if (!party.some(p => p !== m && p.hp > 0)) return memberDied(m);
  m.hp = 0;
  addTally(m, 'knocks');
  m.atk = m.flurry = null;
  m.blocking = m.sliding = m.sprint = m.crouch = false;
  m.stunT = m.burn = m.slowT = 0;
  clearOrders(m);
  party = party.filter(p => p !== m);
  downed.push({ m, t: DOWN.time, p: 0, held: false, wasCtrl: ctrl === m });
  if (story?.venture?.opening) (story.venture.wentDown ||= new Set()).add(m.storyId);
  say(m, m.c.name + ' is down', '#e14b4b', 1.6);
  partyQuip('down', m);
  if (ctrl === m && !takeControl(party.find(canControl))) dropActions();
}
function getUp(d, frac) {
  const m = d.m;
  downed.splice(downed.indexOf(d), 1);
  m.hp = Math.max(1, Math.round(m.maxhp * frac));
  if (m.infection > 0) m.infection = Math.min(m.infection, WV.infection.afterRevive);
  party.push(m);
  if (d.wasCtrl || m.storyId === 'player' || spectating()) takeControl(m);
  m.ai = m !== ctrl;
  say(m, 'Back up', '#7ee07e', 1.2);
  if (m === ctrl) partyQuip('lifted', m);
}
/** Leaving a floor: whoever is still down is carried along. */
function raiseDowned() {
  for (const d of downed.slice()) getUp(d, DOWN.hp);
}
const nearDowned = m => downed.find(d => Math.hypot(d.m.x - m.x, d.m.y - m.y) < DOWN.reach);
/** Is `r` holding this body up right now? */
const reviving = (r, d) =>
  r.hp > 0 &&
  !(r.stunT > 0) &&
  !(r.hurtT > 0) &&
  Math.hypot(d.m.x - r.x, d.m.y - r.y) < DOWN.reach &&
  (r === ctrl ? !!keys[KB.interact] : r.reviving === d);
function updateDowned(dt) {
  for (const d of downed.slice()) {
    driftDowned(d.m, dt);
    const by = ctrl && reviving(ctrl, d) ? ctrl : party.find(r => reviving(r, d));
    d.held = !!by;
    d.p = d.held ? d.p + dt : Math.max(0, d.p - dt * 0.5);
    if (d.p >= DOWN.hold) {
      addTally(by, 'revives');
      getUp(d, DOWN.hp);
      sfx('level_up');
      continue;
    }
    d.t -= dt;
    if (d.t <= 0) {
      downed.splice(downed.indexOf(d), 1);
      memberDied(d.m);
      if (state !== 'play') return;
    }
  }
}
/** A companion goes to lift whoever is down when it is the nearest one free. True when that is what it is doing. */
function aiRevive(m, sp, dt) {
  m.reviving = null;
  // a hurt companion stays back, unless you are lying there with nobody else to control
  if (!downed.length || (lowHp(m) && !spectating())) return false;
  for (const d of downed) {
    const far = r => Math.hypot(d.m.x - r.x, d.m.y - r.y),
      me = far(m);
    if (me > 14 && d.m !== ctrl) continue;
    // healers leave the lifting to anyone else who can get there; otherwise the nearest one free goes
    const others = party.filter(r => r !== m && r.ai && r.hp > 0 && !lowHp(r)),
      fighters = others.filter(r => !r.c.clerical);
    if (m.c.clerical && fighters.some(r => far(r) <= 14)) continue;
    if ((m.c.clerical ? others : fighters).some(r => far(r) < me)) continue;
    // fight off anyone on top of us first
    if (ents.some(e => e.hp > 0 && dist(e, m) < 1.8)) return false;
    if (me > DOWN.reach * 0.7) {
      if (los(m.x, m.y, d.m.x, d.m.y)) {
        m.face = Math.atan2(d.m.y - m.y, d.m.x - m.x);
        moveBody(m, Math.cos(m.face) * sp * dt, Math.sin(m.face) * sp * dt);
      } else stepFlow(m, nextP, sp * dt);
    } else m.reviving = d;
    return true;
  }
  return false;
}
/**
 * Below a quarter health a companion falls back behind the leader and only fights from range (a ranged second
 * weapon comes out if they carry one). True when it moved them.
 */
function aiRetreat(m, sp, dt) {
  const other = m.eq.secondary && IT[m.eq.secondary];
  if (!lowHp(m)) {
    if (m.fellBack) {
      m.hand = m.fellBack;
      m.fellBack = null;
    }
    return false;
  }
  if (!weapon(m).range && other && other.range && !m.fellBack) {
    m.fellBack = m.hand;
    m.hand = 'secondary';
  }
  const tx = ctrl.x - Math.cos(ctrl.face) * 3,
    ty = ctrl.y - Math.sin(ctrl.face) * 3,
    d = Math.hypot(tx - m.x, ty - m.y);
  if (d > 0.6) {
    if (los(m.x, m.y, tx, ty)) moveBody(m, ((tx - m.x) / d) * sp * dt, ((ty - m.y) / d) * sp * dt);
    else stepFlow(m, nextP, sp * dt);
  }
  const foe = nearestFoe(m, 9);
  if (foe && weapon(m).range && los(m.x, m.y, foe.x, foe.y)) {
    m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
    // a bayonet is no use while backing off: take it off to shoot
    if (m.bayonetFixed && dist(foe, m) > (weapon(m).reach || 1.65) + BAYONET.reachBonus) startBayonetRemove(m);
    else if (!m.atk && m.sta >= actionCost(m, weapon(m).staminaCost)) startSwing(m, 'thrust');
  }
  return true;
}
/** Red rings under the badly hurt, and the bodies of the fallen with their clocks. */
function drawDowned() {
  for (const m of party) if (lowHp(m)) groundRing(m.x, m.y, m.z || 0, m.r + 0.3, '#e14b4b', 1, 2);
  for (const d of downed) {
    const m = d.m,
      z = m.z || 0,
      s = toScreenZ(m.x, m.y, z);
    groundRing(m.x, m.y, z, 0.7, '#e14b4b', d.t / DOWN.time, 2);
    ctx.fillStyle = m.c.color;
    ctx.fillRect(s.x - 17 * ZS, s.y - 9 * ZS, 26 * ZS, 11 * ZS);
    ctx.fillStyle = '#d9b48f';
    ctx.fillRect(s.x + 9 * ZS, s.y - 12 * ZS, 12 * ZS, 12 * ZS);
    if (d.p > 0) {
      ctx.fillStyle = '#000';
      ctx.fillRect(s.x - 25, s.y - 30 * ZS, 50, 7);
      ctx.fillStyle = '#7fe3ff';
      ctx.fillRect(s.x - 24, s.y - 30 * ZS + 1, (48 * d.p) / DOWN.hold, 5);
    }
    const hint = ctrl && nearDowned(ctrl) === d ? 'HOLD ' + keyName(KB.interact) + ': REVIVE' : 'DOWN';
    label(m.x, m.y, 44 * ZS, hint + ' · ' + Math.ceil(d.t) + 's', '#e14b4b');
  }
}
