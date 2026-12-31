// The class abilities of Barbarian, Engineer, Carpenter and Ranger (E), the Barbarian's rage, and companions who hold back.
// Numbers: ABIL and RAGE.

const _AB = /** @type {any} */ ((typeof D !== 'undefined' && D && D.abilities) || {});
const ABIL = {
  shoulderCharge: Object.assign(
    { cooldown: 10, dist: 4.5, time: 0.32, stun: 0.8, knock: 1.5, damage: 0.6 },
    _AB.shoulderCharge
  ),
  throwingAxe: Object.assign({ cooldown: 8, range: 8, speed: 14, damage: 0.8 }, _AB.throwingAxe),
  markTarget: Object.assign({ cooldown: 12, time: 8, bonus: 0.15 }, _AB.markTarget),
  swivelGun: Object.assign(
    { cooldown: 32, hp: 85, shots: 12, range: 10, reload: 0.9, damage: 2.25, boltSpeed: 18, pierce: 2, back: 5 },
    _AB.swivelGun
  ),
  glyphTurret: Object.assign(
    {
      cooldown: 28,
      hp: 65,
      bolts: 10,
      range: 7.5,
      reload: 1.15,
      damage: 1.38,
      boltSpeed: 15,
      pierce: 1,
      idle: 45,
      back: 4,
    },
    _AB.glyphTurret
  ),
  quickBarricade: Object.assign({ cooldown: 16, hp: 60, time: 12, ahead: 1.6, tiles: 3 }, _AB.quickBarricade),
};
const CLASS_ABILITY = {
  barbarian: ['shoulderCharge'],
  engineer: ['swivelGun'],
  glyph_engineer: ['glyphTurret'],
  carpenter: ['quickBarricade', 'throwingAxe'],
  ranger: ['markTarget'],
};
/** Rage: a Barbarian's kills build it, each stack adding swing damage, attack speed and walking speed. */
const RAGE = Object.assign({ max: 5, time: 6, damage: 0.05, attackSpeed: 0.03, speed: 0.02 }, _AB.rage);
const rageOf = m => (m.rageT > 0 ? m.rage || 0 : 0);
function feedRage(m) {
  if (m.cid !== 'barbarian' || m.classless) return;
  const had = rageOf(m);
  m.rage = Math.min(RAGE.max, had + 1);
  m.rageT = RAGE.time + (typeof traitAdd === 'function' ? traitAdd(m, 'rageTime') : 0);
  if (m.rage === RAGE.max && had < RAGE.max) {
    say(m, 'RAGE!', '#e14b4b', 1);
    fxRing(m.x, m.y, 0.3, 1.6, 3.4, '#e14b4b', 0.4, m.z || 0);
  }
}
/** The abilities a class has from level 1 (classless story characters have none). A subclass may have its own. */
const classAbilities = m => (!m.classless && (CLASS_ABILITY[m.subclass] || CLASS_ABILITY[m.cid])) || [];

/** The enemy a Mark Target would take: under the cursor for you, the toughest in sight for a companion. */
function markPick(m) {
  const seenNow = e => e.hp > 0 && vis[Math.floor(e.y) * MW + Math.floor(e.x)];
  if (m === ctrl) {
    let best = null,
      bd = 1.4;
    for (const e of ents) {
      const d = Math.hypot(e.x - mouse.wx, e.y - mouse.wy);
      if (seenNow(e) && d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  let best = null;
  for (const e of ents) if (seenNow(e) && e.aggro && dist(e, m) < 10 && (!best || e.maxhp > best.maxhp)) best = e;
  return best;
}
/** E for members with a level-1 class ability; everyone else uses the skill-tree ability binding. */
function pressAbilityKey(m) {
  if (!m || m.hp <= 0 || m.stunT > 0) return false;
  const cas = classAbilities(m);
  if (cas.length) return useClassAbility(m, cas.includes(m.activeAbility) ? m.activeAbility : cas[0]);
  return triggerAbility(m);
}
/** The path-ability key: Sword Flurry, Kick Off and the like. */
function triggerPathAbility(m) {
  if (pathCapstone(m)) return usePathAbility(m); // js/44-path-abilities.js
  return triggerAbility(m, pathAbilityOf(m) || activeAbility(m));
}

/** Use one of them. Returns true when it went off. */
function useClassAbility(m, id) {
  const A = ABIL[id],
    cd = (m.abilityCd && m.abilityCd[id]) || 0,
    deny = text => {
      if (m === ctrl) {
        say(m, text, '#8c8578');
        sfx('ui_denied');
      }
      return false;
    };
  if (cd > 0) return deny(ABILITY_NAME[id] + ': ' + Math.ceil(cd) + 's');
  if (id === 'shoulderCharge') {
    const dist = A.dist + (typeof traitAdd === 'function' ? traitAdd(m, 'chargeDist') : 0);
    m.dash = { t: A.time, x: Math.cos(m.face), y: Math.sin(m.face), sp: dist / A.time, hit: new Set() };
    m.atk = null;
    m.blocking = false;
    sfx('slide', m);
  } else if (id === 'throwingAxe') {
    const hand = m.eq.weapon && IT[m.eq.weapon];
    if (!hand || hand.shape !== 'axe') return deny('Axe required');
    const at = m === ctrl ? { x: mouse.wx, y: mouse.wy } : m.gazeAt || { x: m.x + 1, y: m.y },
      a = Math.atan2(at.y - m.y, at.x - m.x);
    m.axe = { x: m.x, y: m.y, a, gone: 0, back: false, hit: new Set(), trees: new Set(), w: hand, z: m.z || 0 };
    m.atk = null;
    // fight with the other weapon while it is away
    if (m.hand === 'weapon' && m.eq.secondary) {
      m.axe.hand = m.hand;
      m.hand = 'secondary';
    }
    sfx('swing_axe', m);
  } else if (id === 'swivelGun' || id === 'glyphTurret' || id === 'quickBarricade') {
    const ok = id === 'quickBarricade' ? setBarricade(m) : id === 'swivelGun' ? setSwivelGun(m) : setGlyphTurret(m);
    if (!ok) return deny('No room');
  } else if (
    id === 'markTarget' &&
    typeof rangerUsesArrowRain === 'function' &&
    rangerUsesArrowRain(m) &&
    typeof rangerTryArrowRain === 'function'
  ) {
    return rangerTryArrowRain(m);
  } else {
    const e = markPick(m);
    if (!e) return deny('No target');
    for (const o of ents) o.markT = 0;
    e.markT = A.time + (typeof traitAdd === 'function' ? traitAdd(m, 'markTime') : 0);
    e.markBy = m;
    sfx('ui_click');
    say(e, 'Marked', '#e3c26a', 1);
  }
  const cdOff = typeof traitAdd === 'function' ? traitAdd(m, 'deployCd') : 0;
  m.abilityCd[id] = Math.max(3, A.cooldown * (1 - Math.min(0.35, cdOff)));
  if (m === ctrl) say(m, ABILITY_NAME[id] + '!', '#f0ede4', 0.9);
  return true;
}
/** The charge knocks lesser enemies aside and runs on; only a heavy (brute, troll, bear) stops it. */
function updateDash(m, dt) {
  const d = m.dash,
    A = ABIL.shoulderCharge;
  d.t -= dt;
  moveBody(m, d.x * d.sp * dt, d.y * d.sp * dt);
  for (const e of enemiesNear(m.x, m.y, m.r + 0.35)) {
    if (d.hit.has(e)) continue;
    d.hit.add(e);
    const heavy = !!(e.b.sturdy || e.boss),
      stun = A.stun + (!heavy && pathHas(m, 'bowlOver') ? PSK().bowlOver.stun : 0),
      // to whichever side of the charge they stand
      side = d.x * (e.y - m.y) - d.y * (e.x - m.x) >= 0 ? 1 : -1,
      kx = heavy ? d.x : d.x * 0.5 - d.y * side,
      ky = heavy ? d.y : d.y * 0.5 + d.x * side;
    e.blocking = false;
    e.guarding = false;
    e.stunT = Math.max(e.stunT || 0, stun);
    e.st = 'stun';
    e.t = stun;
    e.anim = null;
    moveBody(e, kx * A.knock * 0.6, ky * A.knock * 0.6);
    const dmg = weapon(m).damage * (m.c.meleeDamage || 1) * A.damage * (1 + m.mul.damage + rageOf(m) * RAGE.damage);
    damage(e, dmg, { x: e.x - kx, y: e.y - ky, src: m }, { kb: 3, by: m, die: 'fists' });
    if (burstRoom('sound')) sfx('block', e);
    if (heavy) {
      m.dash = null;
      return;
    }
  }
  if (d.t <= 0) m.dash = null;
}
/** Where a companion's charge would do most: an enemy whose guard it breaks, or a lane through three or more. */
function chargeLane(m) {
  const A = ABIL.shoulderCharge,
    near = enemiesNear(m.x, m.y, A.dist).filter(e => (e.aggro || e.zombie) && los(m.x, m.y, e.x, e.y)),
    guard = near.find(e => e.blocking && dist(e, m) < 3);
  if (guard) return Math.atan2(guard.y - m.y, guard.x - m.x);
  let best = null,
    most = 2;
  for (const e of near.slice(0, 12)) {
    const a = Math.atan2(e.y - m.y, e.x - m.x),
      c = Math.cos(a),
      s = Math.sin(a);
    const n = near.filter(
      o => (o.x - m.x) * c + (o.y - m.y) * s > 0 && Math.abs((o.y - m.y) * c - (o.x - m.x) * s) < 0.6
    ).length;
    if (n > most) {
      most = n;
      best = a;
    }
  }
  return best;
}
/** The thrown axe flies out, then homes back, hitting what it passes both ways. */
function updateAxe(m, dt) {
  const x = m.axe,
    A = ABIL.throwingAxe,
    step = A.speed * dt;
  if (!x.back) {
    x.x += Math.cos(x.a) * step;
    x.y += Math.sin(x.a) * step;
    x.gone += step;
    const t = tileAt(Math.floor(x.x), Math.floor(x.y));
    if (x.gone >= A.range || (solid(Math.floor(x.x), Math.floor(x.y)) && t !== 2)) {
      x.back = true;
      x.hit.clear();
    }
  } else {
    const d = Math.hypot(m.x - x.x, m.y - x.y);
    if (d <= step + 0.3) {
      if (x.hand) m.hand = x.hand;
      m.axe = null;
      return;
    }
    x.x += ((m.x - x.x) / d) * step;
    x.y += ((m.y - x.y) / d) * step;
  }
  for (const e of ents)
    if (e.hp > 0 && !x.hit.has(e) && Math.hypot(e.x - x.x, e.y - x.y) < e.r + 0.35) {
      x.hit.add(e);
      damage(e, x.w.damage * (m.c.meleeDamage || 1) * A.damage * (1 + m.mul.damage), m, {
        kb: 2,
        die: 'axe',
        axe: true,
      });
    }
  const tx = Math.floor(x.x),
    ty = Math.floor(x.y),
    i = ty * MW + tx;
  if (tileAt(tx, ty) === 2 && !x.trees.has(i)) {
    x.trees.add(i);
    chopTree(m, tx, ty, treeDamage(x.w, x.w.damage, i));
  }
}
/** Per member, per frame: cooldowns, the dash, the axe, and a companion deciding to use theirs. */
function updateClassAbility(m, dt) {
  updatePaths(m, dt);
  if (m.abilityCd) for (const k in ABIL) if (m.abilityCd[k] > 0) m.abilityCd[k] = Math.max(0, m.abilityCd[k] - dt);
  if (m.dash) updateDash(m, dt);
  if (m.axe) updateAxe(m, dt);
  if (m.rageT > 0) m.rageT -= dt;
  if (!m.ai || m.stunT > 0) return;
  aiFold(m);
  // standing orders: not on their own, or not at the enemies around (js/54-orders.js)
  const fire = (m.rts && m.rts.fire) || 'free';
  if (fire === 'hold' || (fire === 'near' && !nearestFoe(m, 9))) return;
  for (const id of classAbilities(m))
    if (!((m.abilityCd[id] || 0) > 0) && allows(m, id) && !(id === 'shoulderCharge' && holding(m)))
      aiClassAbility(m, id);
  aiPathAbility(m);
}
function aiClassAbility(m, id) {
  if (id === 'shoulderCharge') {
    const a = chargeLane(m);
    if (a !== null) {
      m.face = a;
      useClassAbility(m, id);
    }
  } else if (id === 'throwingAxe') {
    const e = ents.find(
      o => o.hp > 0 && o.aggro && o.b.ranged && dist(o, m) > 4 && dist(o, m) < 8 && los(m.x, m.y, o.x, o.y)
    );
    if (e) {
      m.gazeAt = { x: e.x, y: e.y };
      useClassAbility(m, id);
    }
  } else if (id === 'glyphTurret') aiGlyphTurret(m);
  else if (id === 'swivelGun') aiSwivelGun(m);
  else if (id === 'quickBarricade') aiBarricade(m);
  else useClassAbility(m, id);
  if (typeof aiRangerTree === 'function') aiRangerTree(m);
}
/** Mark timers, run down once a frame. */
function tickMarks(dt) {
  for (const e of ents) if (e.markT > 0) e.markT -= dt;
  tickBrands(dt);
  tickPathWorld(dt);
}
function drawAbilities() {
  if (typeof drawKnightExecutionPrompts === 'function') drawKnightExecutionPrompts();
  drawFieldLabels();
  drawPianoLabel();
  drawBrands();
  drawPaths();
  for (const e of ents)
    if (e.hp > 0 && e.markT > 0) {
      // a mark stays visible through the fog
      groundRing(e.x, e.y, e.z || 0, e.r + 0.45, '#e3c26a', 0, 3);
      label(e.x, e.y, 70 * ZS, 'MARKED', '#e3c26a');
    }
  for (const m of party) {
    const rage = m.hp > 0 ? rageOf(m) : 0;
    if (rage) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (4 + rage * 2));
      groundRing(m.x, m.y, m.z || 0, m.r + 0.12 + 0.03 * rage, '#e14b4b', 0.1 + 0.05 * rage * pulse, 1 + rage * 0.5);
      const s = toScreenZ(m.x, m.y, m.z || 0);
      for (let i = 0; i < RAGE.max; i++) {
        ctx.fillStyle = '#241512';
        ctx.fillRect(s.x - 21 + i * 9, s.y - 66 * ZS, 7, 7);
        ctx.fillStyle = i < rage ? '#e14b4b' : '#49494b';
        ctx.fillRect(s.x - 20 + i * 9, s.y - 66 * ZS + 1, 5, 5);
      }
    }
    const x = m.axe;
    if (!x) continue;
    const s = toScreenZ(x.x, x.y, x.z + 0.7),
      spin = time * 22;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(spin);
    ctx.fillStyle = '#7a5530';
    ctx.fillRect(-2, -14 * ZS, 4, 28 * ZS);
    ctx.fillStyle = '#c9d1da';
    ctx.fillRect(0, -15 * ZS, 11 * ZS, 11 * ZS);
    ctx.restore();
  }
}

// ---------- holding back ----------
const storyPlayer = () => party.find(p => p.storyId === 'player') || null;
/** A story companion who is ahead of you holds back so you can catch up. */
function supporting(m) {
  if (!story || !m || !m.storyId || m.storyId === 'player') return false;
  const p = storyPlayer() || (downed.find(d => d.m.storyId === 'player') || { m: null }).m;
  return !!p && !p.classless && m.level > p.level;
}
const SUPPORT_DAMAGE = 0.5;
