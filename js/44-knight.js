// Galvanian Knight path skills (Warden, Vanguard, Duelist). Numbers: defaults.json `knightSkills`.

const KNIGHT_TREE_MIG = 2;
const KS = () => /** @type {any} */ (D).knightSkills || {};

function knightSkillData(m) {
  if (!m || m.cid !== 'knight') return null;
  if (!m.knightSk) m.knightSk = { lastStand: 1, lastStandT: 0 };
  return m.knightSk;
}

function hasKnightSkill(m, id) {
  const k = knightSkillData(m);
  return !!(k && k[id]);
}

function knightSkillUnlock(m, key) {
  if (!key || m.cid !== 'knight') return;
  const id = String(key).split('.').pop();
  const k = knightSkillData(m);
  k[id] = 1;
  if (id === 'lastStand') k.lastStand = 1;
}

/** Refund old skill-tree node purchases once; strips baked-in bonuses via setMemberLevel rebuild. */
function migrateKnightSkillTree(m) {
  if (!m || m.cid !== 'knight' || (m.knightTreeMig || 0) >= KNIGHT_TREE_MIG) return;
  let refund = 0;
  const ranks = m.ranks || {};
  for (const rk of Object.keys(ranks))
    if (rk.startsWith('node:')) {
      refund += ranks[rk] || 0;
      delete ranks[rk];
    }
  if (refund) {
    const lv = m.level,
      xp = m.xp,
      keepPts = (m.points || 0) + refund,
      hpR = m.maxhp > 0 ? m.hp / m.maxhp : 1,
      sta = m.sta;
    setMemberLevel(m, 1);
    setMemberLevel(m, lv);
    m.xp = xp;
    m.points = keepPts;
    m.hp = Math.max(1, m.maxhp * hpR);
    m.sta = Math.min(maxSta(m), sta);
    if (m === ctrl) say(m, 'Knight skill tree updated — skill points refunded.', '#f0ede4', 2.2);
  }
  m.knightTreeMig = KNIGHT_TREE_MIG;
}

function knightMigrateParty() {
  for (const m of party) migrateKnightSkillTree(m);
}

/** Ally `def` is in cover from knight `ward` against attacker at `ax, ay`. */
function knightCoversAlly(ward, def, ax, ay) {
  if (!hasKnightSkill(ward, 'cover') || !ward.blocking || ward.hp <= 0 || def === ward) return false;
  const C = KS().cover || {};
  if (Math.hypot(def.x - ward.x, def.y - ward.y) > (C.range || 2.5)) return false;
  const toAlly = Math.atan2(def.y - ward.y, def.x - ward.x);
  const toThreat = Math.atan2(ay - ward.y, ax - ward.x);
  const facing = ward.face;
  if (Math.abs(Math.atan2(Math.sin(toThreat - facing), Math.cos(toThreat - facing))) > (C.arc || 1.35)) return false;
  if (Math.abs(Math.atan2(Math.sin(toAlly - facing), Math.cos(toAlly - facing))) > 0.95) return false;
  const threatFromFront = Math.abs(Math.atan2(Math.sin(toThreat - facing), Math.cos(toThreat - facing))) < 1.1;
  return threatFromFront;
}

function knightCoverMul(def, src) {
  if (def.team !== 'party' || def.hp <= 0) return 1;
  let ax = def.x,
    ay = def.y;
  const att = attackerOf(src, {});
  if (att && att.hp > 0) {
    ax = att.x;
    ay = att.y;
  } else if (src && src.x != null) {
    ax = src.x;
    ay = src.y;
  }
  let best = 1;
  for (const w of party) {
    if (!knightCoversAlly(w, def, ax, ay)) continue;
    const mul = (KS().cover && KS().cover.allyDamageMul) || 0.45;
    best = Math.min(best, mul);
  }
  return best;
}

function knightTryLastStand(m, dmg) {
  if (m.team !== 'party' || m.hp <= 0 || dmg < m.hp) return dmg;
  if (!hasKnightSkill(m, 'lastStand')) return dmg;
  const k = knightSkillData(m);
  if (!(k.lastStand > 0)) return dmg;
  k.lastStand = 0;
  k.lastStandT = (KS().lastStand && KS().lastStand.rechargeSeconds) || 180;
  if (m === ctrl) {
    say(m, 'Last Stand!', '#7fe3ff', 1.1);
    sfx('parry', m);
  }
  return Math.max(0, m.hp - 1);
}

function knightRechargeLastStand(reason) {
  for (const m of party) {
    if (!hasKnightSkill(m, 'lastStand')) continue;
    const k = knightSkillData(m);
    k.lastStand = 1;
    k.lastStandT = 0;
    if (m === ctrl && reason === 'wave') say(m, 'Last Stand ready', '#9fb0c8', 0.65);
  }
}

function tickKnightSkills(m, dt) {
  const k = knightSkillData(m);
  if (!k || !(k.lastStandT > 0) || k.lastStand > 0) return;
  k.lastStandT = Math.max(0, k.lastStandT - dt);
  if (k.lastStandT <= 0 && hasKnightSkill(m, 'lastStand')) k.lastStand = 1;
}

/** Enemy shot blocked with parry timing — return a reflected projectile row or null. */
function knightReflectProjectile(def, p) {
  if (!hasKnightSkill(def, 'arrowParry') || def.team !== 'party') return null;
  if (!(def.parryT > 0)) return null;
  if (p.team !== 'enemy') return null;
  const kind = p.kind || '';
  if (kind !== 'arrow' && kind !== 'bolt' && kind !== 'ebolt') return null;
  const A = KS().arrowParry || {};
  const spd = A.reflectSpeed || 36;
  const ang = Math.atan2(p.vy, p.vx) + Math.PI;
  const dmg = Math.max(1, Math.round(p.dmg * (A.reflectDamageMul || 0.85)));
  const refl = {
    x: def.x,
    y: def.y,
    z: (def.z || 0) + PROJECTILE_LAUNCH_Z,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    r: p.r || 0.2,
    dmg,
    team: 'party',
    kind: p.kind,
    src: def,
    life: p.life || 2,
    hits: new Set(),
    aim3d: !!p.aim3d,
    traveled: 0,
    by: def,
  };
  return placeProjectileSpawn(def, ang, PROJ.spawnForward, refl);
}

/** Duelist: knight riposte upgrade and Execution finisher require tree nodes (see #323 / #324 hooks). */
function knightHasRiposteUpgrade(m) {
  return hasKnightSkill(m, 'riposte');
}
function knightHasExecution(m) {
  return hasKnightSkill(m, 'execution');
}

/** Extend Sword Flurry burst when the Knight parries during the active flurry window. */
function knightFlurryParryExtend(m) {
  if (!m.flurry || !hasKnightSkill(m, 'swordFlurry') || m.team !== 'party') return;
  const F = typeof knightFlurryCfg === 'function' ? knightFlurryCfg() : {};
  m.flurry.left = (m.flurry.left || 0) + (F.parryHits || 4);
  if (m.flurry.timeLeft != null) m.flurry.timeLeft += F.parryExtend || 0.65;
  if (m === ctrl) say(m, 'Flurry!', '#e8c86a', 0.55);
}

function knightParryShock(def) {
  if (!hasKnightSkill(def, 'parryShock') || def.team !== 'party') return;
  const P = KS().parryShock || {};
  const r = P.radius || 2.8,
    stun = P.stun || 0.45;
  for (const e of ents) {
    if (e.hp <= 0 || e.team === def.team) continue;
    if (Math.hypot(e.x - def.x, e.y - def.y) > r + e.r) continue;
    stagger(e, stun);
  }
}

function knightFinisherArc(m, a) {
  if (!a.finisher || !hasKnightSkill(m, 'sweepingEnder')) return null;
  const S = KS().sweepingEnder || {};
  return {
    arc: Math.PI * 2,
    reach: a.reach * (S.reachMul || 1.12),
    dmg: a.dmg * (S.damageMul || 0.88),
  };
}

function startWheelStrike(m) {
  if (!hasKnightSkill(m, 'wheelStrike') || m.hp <= 0 || m.stunT > 0) return false;
  const W = KS().wheelStrike || {};
  const need = (W.staPerSecond || 24) * (W.tick || 0.2) * 0.5;
  if (m.sta < need) {
    if (m === ctrl) say(m, 'Not enough stamina', '#8c8578', 0.7);
    return false;
  }
  if (weapon(m).shape !== 'sword') {
    if (m === ctrl) say(m, 'Sword required', '#e14b4b');
    return false;
  }
  m.blocking = false;
  m.parryT = 0;
  m.atk = null;
  m.flurry = null;
  m.wheelSpin = { t: 0 };
  if (m === ctrl) say(m, 'Wheel strike!', '#f0ede4', 0.85);
  return true;
}

function knightWheelSwing(m) {
  const W = KS().wheelStrike || {};
  const w = weapon(m);
  const v = velocity(m);
  const swordBonus = m.mul ? m.mul.swordDamage || 0 : 0;
  const dmg =
    w.damage * (m.c.meleeDamage || 1) * v * (1 + (m.mul ? m.mul.damage : 0) + swordBonus) * (W.damageMul || 0.55);
  m.atk = {
    dir: 'slash',
    t: 0,
    wind: 0.02,
    strike: 0.12,
    rec: 0.06,
    dmg,
    reach: w.reach * armReach(m) * (W.reach || 2.25),
    arc: W.arc || 3.6,
    face: m.face,
    hit: new Set(),
    hold: false,
    wheel: true,
  };
}

function updateWheelStrike(m, dt) {
  if (!m.wheelSpin) return;
  if (m.stunT > 0 || weapon(m).shape !== 'sword' || !hasKnightSkill(m, 'wheelStrike')) {
    m.wheelSpin = null;
    return;
  }
  const W = KS().wheelStrike || {};
  const cost = (W.staPerSecond || 24) * dt;
  if (m.sta < cost * 0.5) {
    m.wheelSpin = null;
    return;
  }
  m.sta = Math.max(0, m.sta - cost);
  m.wheelSpin.t += dt;
  m.face += dt * 4.2;
  if (!m.atk && m.wheelSpin.t >= (W.tick || 0.2)) {
    m.wheelSpin.t = 0;
    knightWheelSwing(m);
  }
}
