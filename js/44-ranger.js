// Ranger shortbow path skills (Deadeye, Warden, Volley). Numbers: defaults.json `rangerSkills`.

const RANGER_TREE_MIG = 1;
const RSK = () => /** @type {any} */ (D).rangerSkills || {};

function rangerSkillData(m) {
  if (!m || m.cid !== 'ranger') return null;
  if (!m.rangerSk) m.rangerSk = {};
  return m.rangerSk;
}

function hasRangerSkill(m, id) {
  const r = rangerSkillData(m);
  return !!(r && r[id]);
}

function rangerSkillUnlock(m, key) {
  if (!key || m.cid !== 'ranger') return;
  const id = String(key).split('.').pop();
  rangerSkillData(m)[id] = 1;
}

/** Path skills apply only to the starter shortbow — not muskets or upgraded bows. */
function rangerShortbow(m) {
  return !!(m && m.cid === 'ranger' && m.team === 'party' && weaponId(m) === 'shortbow');
}

function migrateRangerSkillTree(m) {
  if (!m || m.cid !== 'ranger' || (m.rangerTreeMig || 0) >= RANGER_TREE_MIG) return;
  m.rangerTreeMig = RANGER_TREE_MIG;
}

function rangerMigrateParty() {
  for (const m of party) migrateRangerSkillTree(m);
}

function rangerUsesArrowRain(m) {
  return rangerShortbow(m) && hasRangerSkill(m, 'arrowRain');
}

function rangerBurningCount() {
  const cap = RSK().fireArrows?.maxBurning || 8;
  let n = 0;
  for (const e of ents) if (e.hp > 0 && e.rangerBurn) n++;
  return { n, cap };
}

function rangerPinDamageMul(t) {
  if (!t || t.team !== 'enemy' || !(t.pinT > 0)) return 1;
  return 1 + (RSK().pinningShot?.bonusDamage || 0.2);
}

function rangerExecutionResists(e) {
  if (!e || e.team === 'party' || e.dummy) return true;
  if (e.boss || e.elite) return true;
  const b = e.b || {};
  if (b.sturdy) return true;
  const H = RSK().heartseeker || {};
  if ((H.immuneAi || []).includes(b.ai)) return true;
  if ((H.immuneTypes || []).includes(e.type)) return true;
  return false;
}

function rangerDrawMoveMul(m) {
  if (!rangerShortbow(m) || !m.bowDrawing || !hasRangerSkill(m, 'steadyDraw')) return 1;
  return RSK().steadyDraw?.walkSpeedMul ?? 0.42;
}

function rangerDrawDamageMul(m, bowMetrics) {
  if (!rangerShortbow(m) || !hasRangerSkill(m, 'steadyDraw') || !bowMetrics) return 1;
  const S = RSK().steadyDraw || {};
  if (bowMetrics.t < BOW_DRAW.fullDraw) return 1;
  let mul = 1 + (S.fullDrawBonus || 0.15);
  if (bowMetrics.phase === 'overhold') mul += (bowMetrics.over || 0) * (S.overholdBonusPerFrac || 0.25);
  return mul;
}

function rangerWeakPointMul(att, t) {
  if (!rangerShortbow(att) || !hasRangerSkill(att, 'weakPoint')) return 1;
  if ((t.stunT || 0) <= 0 && (t.slowT || 0) <= 0 && !(t.pinT > 0)) return 1;
  return 1 + (RSK().weakPoint?.critDamage || 0.55);
}

function rangerConsumeInstantShot(m) {
  const r = rangerSkillData(m);
  if (r && r.instantShots > 0) {
    r.instantShots--;
    return true;
  }
  if (r && r.quickstepT > 0) {
    r.quickstepT = 0;
    return true;
  }
  return false;
}

function rangerTryPerfectDodge(m, incoming) {
  if (!m || incoming <= 0 || !rangerShortbow(m) || !hasRangerSkill(m, 'untouchable') || !m.sliding) return incoming;
  const U = RSK().untouchable || {};
  if ((m.slideT || 0) > (U.perfectWindow || 0.28)) return incoming;
  const r = rangerSkillData(m);
  r.instantShots = U.instantShots || 2;
  if (m === ctrl) say(m, 'Untouchable!', '#7fe3ff', 0.65);
  sfx('slide', m);
  return 0;
}

function rangerOnSlideStart(m) {
  if (!rangerShortbow(m) || !hasRangerSkill(m, 'quickstep')) return;
  rangerSkillData(m).quickstepT = RSK().quickstep?.readySeconds || 2.2;
}

function rangerSafeHop(m, backX, backY) {
  const ox = m.x,
    oy = m.y;
  for (let s = 1; s >= 0.12; s -= 0.11) {
    m.x = ox;
    m.y = oy;
    const dx = backX * s,
      dy = backY * s;
    if (!blocked(m, ox + dx, oy + dy, m.z || 0) && shoreGap(ox + dx, oy + dy, 0.5) >= 0.2) {
      moveBody(m, dx, dy);
      return Math.hypot(m.x - ox, m.y - oy) > 0.08;
    }
  }
  m.x = ox;
  m.y = oy;
  return false;
}

function rangerKickOff(m) {
  if (!rangerShortbow(m) || !hasRangerSkill(m, 'kickOff') || m.hp <= 0 || m.stunT > 0) return false;
  const K = RSK().kickOff || {};
  const cd = rangerSkillData(m).kickCd || 0;
  if (cd > 0) {
    if (m === ctrl) {
      say(m, 'Kick Off: ' + Math.ceil(cd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  let target = null,
    bd = K.range || 1.45;
  for (const e of ents) {
    const d = dist(m, e);
    if (e.hp > 0 && e.team === 'enemy' && d < bd && d < (target ? dist(m, target) : 1e9)) target = e;
  }
  if (!target) {
    if (m === ctrl) {
      say(m, 'No foe in reach', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  if (target.shoveImmuneT > 0) {
    if (m === ctrl) say(m, 'Foe shrugs off another shove', '#8c8578');
    return false;
  }
  const a = Math.atan2(target.y - m.y, target.x - m.x);
  const push = K.shoveDistance || 1.1;
  target.kx += Math.cos(a) * (K.knockback || 5);
  target.ky += Math.sin(a) * (K.knockback || 5);
  target.shoveImmuneT = K.shoveImmune || 2.5;
  const back = rangerSafeHop(m, -Math.cos(a) * (K.hopDistance || 2.1), -Math.sin(a) * (K.hopDistance || 2.1));
  rangerSkillData(m).kickCd = K.cooldown || 6;
  m.bowDrawing = false;
  m.bowDraw = null;
  sfx('slide', m);
  if (m === ctrl) say(m, back ? 'Kick Off!' : 'Kick Off (short hop)', '#f0ede4', 0.7);
  return true;
}

function rangerApplyPin(m, t) {
  if (!hasRangerSkill(m, 'pinningShot') || t.pinImmuneT > 0) return;
  const P = RSK().pinningShot || {};
  t.pinT = P.duration || 3;
  t.slowT = Math.max(t.slowT || 0, P.slowSeconds || 2.2);
  t.pinImmuneT = P.immunity || 3.5;
  t.pinBy = m;
  if (m === ctrl) say(t, 'Pinned', '#9fd6ff', 0.55);
}

function rangerApplyBurn(m, t) {
  if (!hasRangerSkill(m, 'fireArrows')) return;
  const F = RSK().fireArrows || {};
  const { n, cap } = rangerBurningCount();
  if (n >= cap && !t.rangerBurn) return;
  t.rangerBurn = 1;
  t.burn = Math.max(t.burn || 0, F.burnSeconds || 4);
  const spread = F.spreadRadius || 1.15;
  let spreadN = 0;
  for (const o of ents) {
    if (o === t || o.hp <= 0 || o.team !== 'enemy' || spreadN >= (F.spreadMax || 2)) continue;
    if (Math.hypot(o.x - t.x, o.y - t.y) > spread) continue;
    const c = rangerBurningCount();
    if (c.n >= c.cap && !o.rangerBurn) continue;
    o.rangerBurn = 1;
    o.burn = Math.max(o.burn || 0, (F.spreadBurnSeconds || 3) * 0.85);
    spreadN++;
  }
}

function rangerCloneShot(base, angle, extra = {}) {
  const s = {
    ...base,
    x: base.x,
    y: base.y,
    px: base.x,
    py: base.y,
    vx: Math.cos(angle) * Math.hypot(base.vx, base.vy),
    vy: Math.sin(angle) * Math.hypot(base.vx, base.vy),
    hits: new Set(base.hits ? [...base.hits] : []),
    pierce: extra.pierce != null ? extra.pierce : base.pierce,
    dmg: extra.dmg != null ? extra.dmg : base.dmg,
    rangerTag: extra.rangerTag || base.rangerTag,
    ricochet: extra.ricochet != null ? extra.ricochet : base.ricochet,
    noPierce: extra.noPierce || base.noPierce,
    noBurnSpread: extra.noBurnSpread || base.noBurnSpread,
  };
  return s;
}

function rangerExpandBowShot(m, shot, angle) {
  const out = [shot];
  if (!rangerShortbow(m)) return out;
  if (hasRangerSkill(m, 'splitShot') && shot.rangerTag === 'split') {
    const S = RSK().splitShot || {};
    const spread = ((S.spreadDeg || 8) * Math.PI) / 180;
    const fan = S.count || 3;
    out.length = 0;
    for (let i = 0; i < fan; i++) {
      const off = fan === 1 ? 0 : (i / (fan - 1) - 0.5) * spread;
      out.push(rangerCloneShot(shot, angle + off, { pierce: 0, noPierce: true, rangerTag: 'split' }));
    }
  }
  return out;
}

function rangerPierceBonus(m, bowMetrics) {
  if (!rangerShortbow(m) || !hasRangerSkill(m, 'pierce') || !bowMetrics || bowMetrics.t < BOW_DRAW.fullDraw) return 0;
  return RSK().pierce?.extraTargets || 1;
}

function rangerOnProjectileHit(p, t, dealt) {
  if (!p || p.team !== 'party' || !p.src || p.src.cid !== 'ranger') return;
  const m = p.src;
  if (weaponId(m) !== 'shortbow') return;
  if (hasRangerSkill(m, 'pinningShot')) rangerApplyPin(m, t);
  if (hasRangerSkill(m, 'fireArrows') && p.kind === 'arrow' && !p.noBurnSpread) rangerApplyBurn(m, t);
  if (hasRangerSkill(m, 'ricochet') && p.kind === 'arrow' && !p.ricochetDone && !p.noPierce && p.pierce <= 0) {
    const R = RSK().ricochet || {};
    let best = null,
      br = R.range || 4.5;
    for (const e of ents) {
      if (e === t || e.hp <= 0 || e.team !== 'enemy' || (p.hits && p.hits.has(e))) continue;
      const d = Math.hypot(e.x - t.x, e.y - t.y);
      if (d < br && (!best || d < best.d)) best = { e, d };
    }
    if (best) {
      const a = Math.atan2(best.e.y - t.y, best.e.x - t.x);
      const spd = Math.hypot(p.vx, p.vy) * (R.speedMul || 0.82);
      projs.push({
        ...p,
        x: t.x,
        y: t.y,
        px: t.x,
        py: t.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        dmg: p.dmg * (R.damageMul || 0.7),
        pierce: 0,
        hits: new Set(p.hits ? [...p.hits, t] : [t]),
        ricochetDone: true,
        noPierce: true,
        noBurnSpread: true,
        rangerTag: 'ricochet',
      });
    }
  }
}

function rangerTryStartHeartseeker(m) {
  if (!rangerShortbow(m) || !hasRangerSkill(m, 'heartseeker') || m.hp <= 0 || m.stunT > 0) return false;
  const r = rangerSkillData(m);
  const H = RSK().heartseeker || {};
  if (r.heartCd > 0) {
    if (m === ctrl) {
      say(m, 'Heartseeker: ' + Math.ceil(r.heartCd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  if (r.chargeT > 0) return false;
  r.chargeT = H.chargeSeconds || 0.55;
  m.bowDrawing = false;
  m.bowDraw = null;
  if (m === ctrl) say(m, 'Heartseeker…', '#f3c76a', 0.35);
  return true;
}

function rangerFireHeartseeker(m) {
  const r = rangerSkillData(m);
  r.chargeT = 0;
  const H = RSK().heartseeker || {};
  const w = weapon(m);
  if (w.shape !== 'bow' || weaponId(m) !== 'shortbow') return;
  const angle = m.face;
  const shotSpeed = w.projectileSpeed;
  const dmg = w.damage * (1 + (m.mul ? m.mul.damage : 0)) * (H.damageMul || 2.4);
  const shot = {
    team: 'party',
    src: m,
    x: m.x,
    y: m.y,
    px: m.x,
    py: m.y,
    kind: 'arrow',
    vx: Math.cos(angle) * shotSpeed,
    vy: Math.sin(angle) * shotSpeed,
    r: 0.15,
    life: (w.range * shotReach(m)) / shotSpeed,
    dmg,
    pierce: 0,
    hits: new Set(),
    rangerTag: 'heartseeker',
    heartseeker: true,
  };
  applyAim3D(shot, aimProjectile3D(m, mouse.wx, mouse.wy, shotSpeed, { angle }));
  projs.push(shot);
  r.heartCd = H.cooldown || 9;
  sfx('bow_shot', m);
  if (m === ctrl) say(m, 'Heartseeker!', '#f0ede4', 0.55);
}

function rangerHeartseekerOnHit(p, t) {
  if (!p.heartseeker || !t || t.team !== 'enemy') return;
  const H = RSK().heartseeker || {};
  const thr = H.executeThreshold != null ? H.executeThreshold : 0.35;
  if (rangerExecutionResists(t) || t.hp / t.maxhp >= thr) return;
  const fin = t.hp;
  damage(t, fin, p.src, { proj: 'arrow' });
  if (p.src === ctrl) say(t, 'Heartseeker finisher', '#f3c76a', 0.7);
}

function rangerTryArrowRain(m) {
  if (!rangerUsesArrowRain(m) || m.hp <= 0 || m.stunT > 0) return false;
  const r = rangerSkillData(m);
  const A = RSK().arrowRain || {};
  if (r.rainCd > 0) {
    if (m === ctrl) {
      say(m, 'Arrow Rain: ' + Math.ceil(r.rainCd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  const at =
    m === ctrl
      ? { x: mouse.wx, y: mouse.wy }
      : m.gazeAt || { x: m.x + Math.cos(m.face) * 6, y: m.y + Math.sin(m.face) * 6 };
  if (Math.hypot(at.x - m.x, at.y - m.y) > (A.markRange || 9)) {
    if (m === ctrl) say(m, 'Too far to mark', '#8c8578');
    return false;
  }
  r.rain = { x: at.x, y: at.y, t: A.duration || 2.8, tick: 0, arrows: 0 };
  r.rainCd = A.cooldown || 14;
  sfx('ui_click');
  if (m === ctrl) say(m, 'Arrow Rain marked', '#e3c26a', 0.8);
  return true;
}

function tickRangerSkills(m, dt) {
  if (!m || m.cid !== 'ranger') return;
  const r = rangerSkillData(m);
  if (r.kickCd > 0) r.kickCd = Math.max(0, r.kickCd - dt);
  if (r.heartCd > 0) r.heartCd = Math.max(0, r.heartCd - dt);
  if (r.rainCd > 0) r.rainCd = Math.max(0, r.rainCd - dt);
  if (r.chargeT > 0) {
    r.chargeT -= dt;
    if (r.chargeT <= 0) rangerFireHeartseeker(m);
  }
  const rain = r.rain;
  if (!rain) return;
  rain.t -= dt;
  const A = RSK().arrowRain || {};
  const cap = A.activeArrowCap || 24;
  let live = 0;
  for (const p of projs) if (p.rangerRain) live++;
  rain.tick -= dt;
  if (rain.tick <= 0 && rain.t > 0 && live < cap) {
    rain.tick = A.tick || 0.14;
    const w = IT.shortbow;
    const angle = rnd() * Math.PI * 2;
    const rad = (A.radius || 1.8) * (0.35 + rnd() * 0.65);
    const shot = {
      team: 'party',
      src: m,
      x: rain.x + Math.cos(angle) * rad,
      y: rain.y + Math.sin(angle) * rad,
      px: rain.x,
      py: rain.y,
      kind: 'arrow',
      vx: (rnd() - 0.5) * 2,
      vy: (rnd() - 0.5) * 2 + 8,
      r: 0.12,
      life: 0.55,
      dmg: w.damage * (A.damageMul || 0.45) * (1 + (m.mul ? m.mul.damage : 0)),
      pierce: 0,
      hits: new Set(),
      rangerRain: true,
      rangerTag: 'rain',
    };
    projs.push(shot);
    rain.arrows++;
  }
  if (rain.t <= 0) r.rain = null;
}

function tickRangerWorld(dt) {
  for (const e of ents) {
    if (e.pinT > 0) e.pinT = Math.max(0, e.pinT - dt);
    if (e.pinImmuneT > 0) e.pinImmuneT = Math.max(0, e.pinImmuneT - dt);
    if (e.shoveImmuneT > 0) e.shoveImmuneT = Math.max(0, e.shoveImmuneT - dt);
    if (e.burn <= 0) e.rangerBurn = 0;
  }
}

/** Companions use Kick Off when crowded and Heartseeker on weak foes in view. */
function aiRangerTree(m) {
  if (!m.ai || !rangerShortbow(m) || m.stunT > 0 || m.hp <= 0) return;
  const r = rangerSkillData(m);
  if (hasRangerSkill(m, 'kickOff') && !(r.kickCd > 0)) {
    const near = ents.find(
      e => e.hp > 0 && e.team === 'enemy' && dist(e, m) < 1.5 && los(m.x, m.y, e.x, e.y)
    );
    if (near) {
      m.face = Math.atan2(near.y - m.y, near.x - m.x);
      rangerKickOff(m);
      return;
    }
  }
  if (hasRangerSkill(m, 'heartseeker') && !(r.heartCd > 0) && !(r.chargeT > 0)) {
    const H = RSK().heartseeker || {};
    const thr = H.executeThreshold != null ? H.executeThreshold : 0.35;
    let pick = null;
    for (const e of ents) {
      if (e.hp <= 0 || e.team !== 'enemy' || rangerExecutionResists(e)) continue;
      if (e.hp / e.maxhp >= thr || !los(m.x, m.y, e.x, e.y) || dist(e, m) > (H.range || 14)) continue;
      if (!pick || e.hp < pick.hp) pick = e;
    }
    if (pick) {
      m.gazeAt = { x: pick.x, y: pick.y };
      rangerTryStartHeartseeker(m);
    }
  }
}
