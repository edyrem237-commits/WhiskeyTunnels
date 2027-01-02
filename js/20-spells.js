// Data-driven spell forms. Every spell in data/defaults.json that has a `form` is cast through here, so new
// spells are added as data only. Forms:
//   bolt  projectile(s): count, spread (deg), speed, pierce, life, size
//   ball  projectile that bursts in a radius
//   nova  instant area around the caster
//   burst instant area at the aimed point (within range)
//   cone  instant cone in front: range, arc (deg)
//   beam  instant line: range, width (stops at walls)
//   rain  delayed impacts around the aimed point: count, delay, duration, radius, impactRadius, seek (hit enemies)
//   zone  lingering area (at the aimed point, or at the caster with at: 'self'): duration, damagePerSecond, healPerSecond
//   chain jumps between enemies: jumps, jumpRange, falloff
//   dash  moves the caster up to range, hitting enemies on the way
//   strike  a lightning bolt that runs on through water (js/63-stream.js): range, waterRange
//   tornado  a funnel that carries enemies off (js/63-tornado.js): duration, speed, catch, pullRadius
//   wave  a wall of water that rolls toward the cursor (js/63-wave.js): width, length, speed, push
//   stream / hose / whip / gust / orbit  held spells, in js/58-held.js
//   buff / heal  support: target 'self' | 'allies' (around the caster) | 'point'; heal, regen, haste, ward,
//         stamina, manaRestore, cleanse, duration
// Shared effect keys: damage, undeadDamage (extra vs undead), undeadOnly, burnTime, slowTime, stun, knockback, pull,
// freeze (seconds; a bolt that lands in water freezes everyone in it, js/63-freeze.js), kind (how a bolt looks and
// what it does when it isn't its element's), plain (a bolt cast without a ring or a burst of light), douse (puts out fire), cooldown (seconds).
let spellZones = []; // lingering form-spell areas
let spellEvents = []; // pending impacts (rain, meteor)
const PROJECTILE_FORMS = { bolt: 1, ball: 1, chain: 1, strike: 1 };
const DEG = Math.PI / 180;

const isFormSpell = id => !!(SP[id] && SP[id].form);
function canAimSpell(m) {
  if (!m) return false;
  const id = m.spell || SPELLS[0],
    s = SP[id];
  if (!s) return false;
  if (s.form) return magicSpellUnlocked(m, id);
  return !!m.c.spells;
}
const spellCdLeft = (m, id) => (m && m.spellCd && m.spellCd[id]) || 0;
function startSpellCd(m, id, s = SP[id]) {
  if (!m || !id || !s || !(s.cooldown > 0)) return;
  (m.spellCd = m.spellCd || {})[id] = s.cooldown;
}
function spellRechargeBonus(m) {
  const cap = SP.maxRechargeBonus != null ? SP.maxRechargeBonus : 0.4;
  const raw =
    (typeof tuneOf === 'function' ? tuneOf(m, 'quick') : 0) + (typeof closeCast === 'function' ? closeCast(m) : 0);
  return Math.min(cap, Math.max(0, raw));
}
const spellRechargeRate = m => 1 + spellRechargeBonus(m);

// ---------- timed buffs on party members ----------
const buffVal = (m, k) => (m && m.buffs && m.buffs[k] && m.buffs[k].t > 0 ? m.buffs[k].v : 0);
const hasteMul = m => buffVal(m, 'haste') || 1;
function addBuff(m, k, v, t, by = null) {
  m.buffs = m.buffs || {};
  waveActed(by);
  const b = m.buffs[k];
  if (!b || b.t <= 0 || Math.abs(v - 1) >= Math.abs(b.v - 1)) m.buffs[k] = { v, t, by };
  else b.t = Math.max(b.t, t);
}
function tickBuffs(m, dt) {
  if (m.spellCd) {
    const rate = spellRechargeRate(m);
    for (const id in m.spellCd) {
      const left = Math.max(0, m.spellCd[id] - dt * rate);
      if (left > 0) m.spellCd[id] = left;
      else delete m.spellCd[id];
    }
  }
  if (!m.buffs) return;
  for (const k in m.buffs) m.buffs[k].t -= dt;
  const r = buffVal(m, 'regen');
  if (r && m.hp > 0) {
    const h = Math.min(r * dt, m.maxhp - m.hp);
    m.hp += h;
    healXp(m.buffs.regen.by, h, m);
  }
}

// ---------- targeting helpers ----------
function clampToRange(m, tx, ty, range) {
  const d = Math.hypot(tx - m.x, ty - m.y);
  if (!range || d <= range) return { x: tx, y: ty };
  return { x: m.x + ((tx - m.x) / d) * range, y: m.y + ((ty - m.y) / d) * range };
}
const isUndead = t => !!(t.b && t.b.undead);
function enemiesNear(x, y, r) {
  return ents.filter(e => e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= r + (e.r || 0.3));
}
function alliesNear(x, y, r) {
  return party.filter(p => p.hp > 0 && Math.hypot(p.x - x, p.y - y) <= r + (p.r || 0.3));
}

/** One hit of a form spell on an enemy. base is the damage before the undead bonus (defaults to s.damage). */
function spellHit(t, s, el, from, base, scale = 1, opt = {}) {
  if (!t || t.hp <= 0) return false;
  const undead = isUndead(t);
  if (s.undeadOnly && !undead) return false;
  const dmg = ((base ?? s.damage ?? 0) + (undead ? s.undeadDamage || 0 : 0)) * scale;
  const kb = s.knockback ?? (el === 'air' ? 4 : 1.5);
  if (dmg > 0)
    damage(t, dmg, from, {
      col: ELCOL[el] || '#fff',
      kb: kb * scale,
      noZombieHit: opt.noZombieHit || opt.tick || !!s.echo,
      die: spellDeath(s, el),
    });
  else if (kb) {
    const a = Math.atan2(t.y - from.y, t.x - from.x);
    t.kx += Math.cos(a) * kb * scale;
    t.ky += Math.sin(a) * kb * scale;
  }
  if (s.brandTime && (!undead || (s.brandZombies && t.zombie)) && t.team === 'enemy' && t.hp > 0)
    brand(t, s, from.src || from);
  if (s.brandTime && undead && t.hp > 0 && pathHas(from.src || from, 'judgement')) t.judgeT = PSK().judgement.seconds;
  if (s.burnTime) t.burn = Math.max(t.burn || 0, s.burnTime);
  if (s.slowTime) t.slowT = Math.max(t.slowT || 0, s.slowTime);
  if (s.stun) {
    t.stunT = Math.max(t.stunT || 0, s.stun);
    if (t.team === 'enemy' && (t.st !== 'stun' || t.t < s.stun)) {
      t.st = 'stun';
      t.t = s.stun;
    }
  }
  if (el === 'water') {
    t.burn = 0;
    t.soakedUntil = time + FOCUS.storm.soak;
  }
  return true;
}

/**
 * Holy brand (Smite on a living enemy): party members who hit it heal a little. Each heals at most once every
 * `brandGap` seconds and a brand gives out `brandPool` health in all, so fast weapons and full parties gain no more.
 */
function brand(t, s, by) {
  t.brand = { t: s.brandTime, heal: s.brandHeal, gap: s.brandGap, left: s.brandPool, by, next: new Map() };
}
/** `m` hit `t`: pay out of its brand. */
function brandPay(t, m) {
  const B = t.brand;
  if (!B || !(B.t > 0) || !m || m.team !== 'party' || !(m.hp > 0) || m.hp >= m.maxhp || (B.next.get(m) || 0) > time)
    return;
  const h = Math.min(B.heal, B.left, m.maxhp - m.hp);
  if (h <= 0) return;
  B.next.set(m, time + B.gap);
  B.left -= h;
  m.hp += h;
  healXp(B.by, h, m);
  texts.push({ x: m.x, y: m.y, z: 1.4, s: '+' + fmtNum(shown(h, m)), c: '#7ee07e', t: 0.6 });
  if (B.left <= 0) t.brand = null;
}
function tickBrands(dt) {
  for (const e of ents) if (e.brand && (e.brand.t -= dt) <= 0) e.brand = null;
}
/** A gold cross over the branded, with the ring under them shrinking as the brand runs out. */
function drawBrands() {
  for (const e of ents) {
    if (!e.brand || e.hp <= 0 || !vis[Math.floor(e.y) * MW + Math.floor(e.x)]) continue;
    groundRing(e.x, e.y, e.z || 0, e.r + 0.1 + 0.06 * e.brand.t, '#f3e2a0', 0.12, 2);
    const s = toScreenZ(e.x, e.y, e.z || 0),
      y = s.y - 78 * ZS + Math.sin(time * 4) * 2;
    ctx.fillStyle = '#241512';
    ctx.fillRect(s.x - 4, y - 10, 8, 22);
    ctx.fillRect(s.x - 9, y - 5, 18, 8);
    ctx.fillStyle = '#f3e2a0';
    ctx.fillRect(s.x - 2, y - 8, 4, 18);
    ctx.fillRect(s.x - 7, y - 3, 14, 4);
  }
}

// ---------- water conduction helpers for lightning spells ----------
function isWetAt(x, y) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tileAt(tx, ty) === 11 && !deckAt(tx, ty)) return true;
  if (wetTiles && tx >= 0 && ty >= 0 && tx < MW && ty < MH && wetTiles.has(ty * MW + tx)) return true;
  if (puddles && puddles.some(pd => Math.hypot(x - pd.x, y - pd.y) <= pd.r + 0.35)) return true;
  return false;
}
const isWetBody = o => !!(o && (o.inWater || isWetAt(o.x, o.y)));
const isLightningSpell = (s, el) =>
  el === 'air' && !!(s && (s.form === 'chain' || s.seek || /lightning|storm|thunder/i.test(s.name || '')));
function fxLightningArc(a, b) {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    pts.push({
      x: a.x + (b.x - a.x) * k + (i % 6 ? (Math.random() - 0.5) * 0.35 : 0),
      y: a.y + (b.y - a.y) * k + (i % 6 ? (Math.random() - 0.5) * 0.35 : 0),
      z: 24 + Math.sin(k * Math.PI) * 14,
    });
  }
  fxAdd({ kind: 'bolt', x: a.x, y: a.y, pts, t: 0.28, dur: 0.28 });
  if (isWetBody(b)) fxRing(b.x, b.y, 0.12, 0.75, 2, '#7fe3ff', 0.28);
}
function conductLightningWater(x, y, s, el, src, hitSet, dmgMul = 0.65) {
  const maxTargets = D.water.lightningExtraJumps || 2;
  const reach = (D.water.lightningSplashRadius || 2.6) * (D.water.lightningRangeMult || 1.75);
  const dmg = (s.damage || 0) * dmgMul;
  let count = 0;
  for (const e of enemiesNear(x, y, reach)) {
    if (count >= maxTargets) break;
    if ((hitSet && hitSet.has(e)) || !isWetBody(e)) continue;
    if (hitSet) hitSet.add(e);
    e.lastBy = src;
    fxLightningArc({ x, y }, e);
    spellHit(e, s, el, { x, y, src }, dmg);
    count++;
  }
  return count;
}

/** Instant area effect at (x, y): hits enemies, supports allies, and fire/water touch the ground. */
function spellArea(x, y, r, s, el, src, o = {}) {
  const from = o.from || { x, y, src };
  const hitSet = new Set();
  let anyWet = isWetAt(x, y);
  let n = 0;
  if (s.damage || s.undeadDamage || s.stun || s.slowTime || s.knockback || s.burnTime)
    for (const e of enemiesNear(x, y, r)) {
      if (src && src.team === 'party') e.lastBy = src; // kill credit (mana per kill)
      if (spellHit(e, s, el, from, o.base, o.scale)) {
        n++;
        hitSet.add(e);
        if (isWetBody(e)) anyWet = true;
      }
    }
  if (isLightningSpell(s, el) && !o.conducted && anyWet) n += conductLightningWater(x, y, s, el, src, hitSet, 0.65);
  if (s.pull)
    for (const e of enemiesNear(x, y, r)) {
      const d = Math.hypot(x - e.x, y - e.y) || 1;
      e.kx += ((x - e.x) / d) * s.pull * (o.scale || 1);
      e.ky += ((y - e.y) / d) * s.pull * (o.scale || 1);
    }
  if (s.heal && !o.noSupport) supportAllies(alliesNear(x, y, r), s, src, 1);
  if (el === 'fire' && (s.damage || o.base) && !s.echo)
    igniteArea(x, y, Math.max(0.9, r * 0.7), src, r >= 2 ? 1.5 : 0.6);
  if (el === 'water' && (s.douse || o.splash)) douseFire(x, y, r, 14);
  if (!o.quiet) spellImpactFx(x, y, r, el);
  return n;
}

function spellImpactFx(x, y, r, el, angle = 0) {
  fx.push({ kind: 'ring', x, y, r: Math.max(0.6, r), t: 0.5, c: ELCOL[el] || '#e9e4d4' });
  fxImpact(el, x, y, r, angle);
  const n = Math.min(10, 3 + Math.round(r * 2));
  if (el === 'fire') emitFireFx(x, y, n);
  else if (el === 'water') emitWaterSplash(x, y, n, r > 0.8);
  else if (el === 'air') emitAirGust(x, y, angle, Math.max(0.5, r / 3));
  else if (el === 'earth' || el === 'clerical')
    fx.push({ kind: 'puff', x, y, t: 0.4, c: el === 'earth' ? ELCOL.earth : ELCOL.clerical });
}

/** Heal, restore and buff a list of party members. */
function supportAllies(list, s, src, scale = 1) {
  for (const p of list) {
    if (s.excludeSelf && p === src) continue;
    if (s.heal) {
      const h = Math.min(s.heal * scale, p.maxhp - p.hp);
      spareHeal(src, p, s.heal * scale - h);
      if (h > 0) {
        p.hp += h;
        healXp(src, h, p);
        texts.push({ x: p.x, y: p.y, z: 1.4, s: '+' + fmtNum(shown(h, p)), c: '#7ee07e', t: 0.8 });
      }
    }
    if (s.stamina) p.sta = Math.min(maxSta(p), p.sta + s.stamina * scale);
    if (s.manaRestore) p.mana = Math.min(maxMana(p), p.mana + s.manaRestore * scale);
    if (s.heal) spikeCleanse(src, p);
    if (s.cleanse) {
      p.burn = 0;
      p.slowT = 0;
      p.stunT = 0;
    }
    const dur = s.duration || 0;
    if (dur) {
      if (s.haste) addBuff(p, 'haste', s.haste, dur);
      if (s.ward) addBuff(p, 'ward', s.ward, dur);
      if (s.regen) addBuff(p, 'regen', s.regen, dur, src);
    }
    if (!s.heal && (s.haste || s.ward || s.regen || s.stamina || s.manaRestore || s.cleanse))
      texts.push({ x: p.x, y: p.y, z: 1.5, s: s.name.toUpperCase(), c: ELCOL[s.element] || '#e9e4d4', t: 0.9 });
  }
}

/** What a heal restores when m casts it: some grow with the caster's level. */
const healOf = (m, s) => (s.heal || 0) + (s.healPerLevel || 0) * ((m.level || 1) - 1);
const healRateOf = (m, s) => (s.healPerSecond || 0) + (s.healPerLevel || 0) * ((m.level || 1) - 1);
/** The most hurt ally near the aimed point. */
function healPatient(m, s, tx, ty) {
  const p = clampToRange(m, tx, ty, s.range || 6);
  // the most hurt; among the unhurt (a mercy staff shields them) the one you point at
  const need = o => (o.hp < o.maxhp ? o.hp / o.maxhp : 1 + Math.hypot(o.x - p.x, o.y - p.y));
  return alliesNear(p.x, p.y, s.radius || 1.5)
    .filter(o => canMend(m, o))
    .reduce((a, o) => (!a || need(o) < need(a) ? o : a), null);
}

// ---------- casting ----------
function castFormSpell(m, id, tx, ty, floorZ) {
  const s = SP[id],
    el = spellEl(id);
  if (!magicSpellUnlocked(m, id)) {
    if (m === ctrl) say(m, m.c.spells || m.c.clerical ? 'Not unlocked' : 'This class has no spells', '#8c8578');
    return false;
  }
  if (HELD_FORMS[s.form]) return heldCast(m, id, tx, ty, floorZ);
  const cd = spellCdLeft(m, id);
  if (cd > 0) {
    if (m === ctrl) say(m, s.name + ' ' + Math.ceil(cd) + 's', '#8c8578', 0.6);
    return false;
  }
  // a heal for one ally looks for them first, so it never spends mana on nobody
  const patient = s.single ? healPatient(m, s, tx, ty) : null;
  if (s.single && !patient) {
    if (m === ctrl) say(m, 'Nobody hurt there', '#8c8578', 0.8);
    return false;
  }
  if (!payMana(m, s.mana || 0)) {
    if (m === ctrl) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
    }
    return false;
  }
  if (s.cooldown) (m.spellCd = m.spellCd || {})[id] = s.cooldown;
  sfx(el === 'clerical' ? 'clerical' : isLightningSpell(s, el) ? 'cast_lightning' : 'cast_' + el, m);
  const a = Math.atan2(ty - m.y, tx - m.x);
  m.face = a;
  const f = s.form;
  if (f === 'bolt' || f === 'ball') {
    castFormBolts(m, id, s, el, tx, ty, floorZ, a);
    queueEcho(m, 'bolts', s, { id, x: tx, y: ty, z: floorZ });
  } else if (f === 'nova') spellArea(m.x, m.y, s.radius || 2.5, s, el, m, { from: m });
  else if (f === 'burst') {
    const p = clampToRange(m, tx, ty, s.range || 8);
    spellArea(p.x, p.y, s.radius || 1.5, s, el, m);
  } else if (f === 'petrify') castPetrify(m, s, a);
  else if (f === 'cone') castCone(m, s, el, a);
  else if (f === 'beam') castBeam(m, s, el, a);
  else if (f === 'rain') {
    const p = clampToRange(m, tx, ty, s.range || 9);
    const n = Math.max(1, s.count || 1),
      t0 = s.delay || 0,
      span = s.duration || 0;
    for (let i = 0; i < n; i++) {
      // the first impact lands where you aimed; the rest scatter inside the radius
      const ang = rnd() * Math.PI * 2,
        rr = i === 0 ? 0 : Math.sqrt(rnd()) * (s.radius || 0);
      spellEvents.push({
        t: t0 + (n > 1 ? (span * i) / (n - 1) : 0),
        x: p.x + Math.cos(ang) * rr,
        y: p.y + Math.sin(ang) * rr,
        r: s.impactRadius || 1,
        cx: p.x,
        cy: p.y,
        s,
        el,
        src: m,
      });
    }
  } else if (f === 'zone') {
    const p = s.at === 'self' ? { x: m.x, y: m.y } : clampToRange(m, tx, ty, s.range || 8);
    spellZones.push({
      x: p.x,
      y: p.y,
      r: s.radius || 2,
      t: s.duration || 5,
      dur: s.duration || 5,
      tick: 0,
      s,
      el,
      src: m,
    });
    spellImpactFx(p.x, p.y, s.radius || 2, el);
  } else if (f === 'chain') castChain(m, s, el, tx, ty);
  else if (f === 'strike') {
    castStrike(m, s, tx, ty);
    queueEcho(m, 'strike', s, { x: tx, y: ty });
  } else if (f === 'tornado') castTornado(m, s, tx, ty);
  else if (f === 'wave') castTidalWave(m, s, tx, ty);
  else if (f === 'dash') castDash(m, s, el, a);
  else if (f === 'buff' || f === 'heal') {
    const tg = s.target || (f === 'heal' ? 'point' : 'self');
    let list, cx, cy;
    if (patient) {
      list = [patient];
      cx = patient.x;
      cy = patient.y;
    } else if (tg === 'self') {
      list = s.radius ? alliesNear(m.x, m.y, s.radius) : [m];
      cx = m.x;
      cy = m.y;
    } else if (tg === 'allies') {
      list = alliesNear(m.x, m.y, s.radius || 3);
      cx = m.x;
      cy = m.y;
    } else {
      const p = clampToRange(m, tx, ty, s.range || 6);
      list = alliesNear(p.x, p.y, s.radius || 1.5);
      cx = p.x;
      cy = p.y;
    }
    supportAllies(list, s.healPerLevel ? { ...s, heal: healOf(m, s) } : s, m);
    fx.push({ kind: 'ring', x: cx, y: cy, r: s.radius || 0.8, t: 0.5, c: ELCOL[el] || '#e9e4d4' });
    if (el === 'clerical') fxImpact(el, cx, cy, s.radius || 0.8);
    const look = f === 'heal' ? spellLook(m, id) : 1;
    if (look >= 2) powerBlessing(cx, cy, look);
    if (s.undeadDamage || s.damage) spellArea(cx, cy, s.radius || 1.5, s, el, m, { noSupport: true, quiet: true });
  }
  return true;
}

function castFormBolts(m, id, s, el, tx, ty, floorZ, a) {
  const n = Math.max(1, s.count || 1),
    spread = (s.spread || 0) * DEG,
    d = Math.max(1, Math.hypot(tx - m.x, ty - m.y)),
    speed = s.speed || 10;
  const cx = m.x + Math.cos(a) * 0.45,
    cy = m.y + Math.sin(a) * 0.45;
  if (s.plain && el === 'fire') emitFireFx(cx, cy, 1);
  else if (el === 'fire') emitFireFx(cx, cy, 3);
  else if (el === 'water') emitWaterSplash(cx, cy, 4, false);
  else if (el === 'air') emitAirGust(cx, cy, a, 0.8);
  // tier 1 spells look stronger with every power tier (js/64-power.js, js/64-powershots.js)
  const look = s.tier === 1 && POWER_SHOTS.has(s.kind || el) ? powerLook(m) : 1;
  fxCast(m, el, a, !!s.plain && look < 2);
  if (look >= 3 && el !== 'earth') powerCast(m, el === 'fire' ? undefined : el === 'clerical' ? '#fff6c0' : '#bfe9ff');
  for (let i = 0; i < n; i++)
    for (const part of splitCast(m, s)) {
      const off = (n > 1 ? -spread / 2 + (spread * i) / (n - 1) : 0) + part.off,
        b = a + off;
      const p = {
        x: m.x + Math.cos(b) * 0.4,
        y: m.y + Math.sin(b) * 0.4,
        vx: Math.cos(b) * speed,
        vy: Math.sin(b) * speed,
        team: 'party',
        kind: s.kind || el,
        spell: id,
        s: part.s, // as cast: mastery and clerical power still count when it lands
        form: true,
        dmg: part.s.damage || 0,
        burn: s.burnTime || 0,
        aoe: s.form === 'ball' ? s.radius || 1.8 : 0,
        life: s.life || SPELL_LIFE,
        r: s.size || (s.form === 'ball' ? 0.26 : 0.16),
        // Firebolt passes through more enemies in a higher look: it hits 1, 2, then 4
        pierce: s.piercePerTier ? Math.round(s.piercePerTier * (Math.floor(look) - 1)) : s.pierce || 0,
        falloff: s.pierceFalloff, // damage kept after each enemy passed
        hits: part.hits || new Set(),
        side: part.side,
        src: m,
        look,
      };
      applyAim3D(p, aimProjectile3D(m, m.x + Math.cos(b) * d, m.y + Math.sin(b) * d, speed, { floorZ, angle: b }));
      placeProjectileSpawn(m, b, 0.4, p);
      if (s.freeze && isWetAt(tx, ty)) p.life = Math.min(p.life, (d - 0.4) / speed); // ice comes down in the water aimed at
      projs.push(p);
    }
}

function castCone(m, s, el, a) {
  const range = s.range || 4,
    half = ((s.arc || 60) * DEG) / 2;
  for (const e of enemiesNear(m.x, m.y, range)) {
    const da = Math.abs(((Math.atan2(e.y - m.y, e.x - m.x) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (da <= half && los(m.x, m.y, e.x, e.y)) spellHit(e, s, el, m);
  }
  if (el === 'air') emitAirGust(m.x, m.y, a, range / 4.2);
  for (let k = 0; k < 5; k++) {
    const b = a - half + (half * 2 * k) / 4,
      dd = range * (0.5 + 0.4 * rnd());
    const x = m.x + Math.cos(b) * dd,
      y = m.y + Math.sin(b) * dd;
    if (el === 'fire') {
      emitFireFx(x, y, 2);
      if (!solidAt(x, y)) igniteTile(Math.floor(x), Math.floor(y), false, m, 0.25);
    } else if (el === 'water') {
      emitWaterSplash(x, y, 3, k % 2 === 0);
      if (s.douse) douseFire(x, y, 1, 14);
    } else if (el !== 'air') fx.push({ kind: 'puff', x, y, t: 0.35, c: ELCOL[el] || '#e9e4d4' });
  }
}

/** Line from the caster along a, cut short by walls. Returns the end point. */
function beamEnd(m, a, range) {
  let d = 0.4;
  while (d < range && !solidAt(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d)) d += 0.25;
  return {
    x: m.x + Math.cos(a) * Math.min(d, range),
    y: m.y + Math.sin(a) * Math.min(d, range),
    d: Math.min(d, range),
  };
}
function castBeam(m, s, el, a) {
  const end = beamEnd(m, a, s.range || 8),
    w = s.width || 0.6,
    ux = Math.cos(a),
    uy = Math.sin(a),
    hit = new Set(),
    wetSources = [];
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const px = e.x - m.x,
      py = e.y - m.y,
      along = px * ux + py * uy;
    if (along < 0 || along > end.d + e.r) continue;
    if (Math.abs(px * uy - py * ux) <= w / 2 + e.r) {
      spellHit(e, s, el, m);
      hit.add(e);
      if (isWetBody(e)) wetSources.push({ x: e.x, y: e.y });
    }
  }
  fx.push({
    kind: 'tracer',
    x: m.x,
    y: m.y,
    x0: m.x + ux * 0.4,
    y0: m.y + uy * 0.4,
    x1: end.x,
    y1: end.y,
    w: Math.max(3, Math.round(w * 10)),
    c: ELCOL[el] || '#e9e4d4',
    t: 0.3,
    dur: 0.3,
  });
  for (let d = 1; d < end.d; d += 1.5) {
    const x = m.x + ux * d,
      y = m.y + uy * d;
    if (el === 'fire') {
      emitFireFx(x, y, 1);
      igniteTile(Math.floor(x), Math.floor(y), false, m, 0.25);
    } else if (el === 'water') {
      emitWaterSplash(x, y, 2, false);
      if (s.douse) douseFire(x, y, Math.max(1, w), 14);
    } else if (el === 'earth') fx.push({ kind: 'puff', x, y, t: 0.35, c: ELCOL.earth });
    else if (isLightningSpell(s, el) && isWetAt(x, y)) wetSources.push({ x, y });
  }
  if (isLightningSpell(s, el)) for (const pt of wetSources) conductLightningWater(pt.x, pt.y, s, el, m, hit, 0.65);
}

function castChain(m, s, el, tx, ty) {
  const range = s.range || 8,
    jr = s.jumpRange || 4,
    rangeMult = D.water.lightningRangeMult || 1.75,
    maxBonus = D.water.lightningExtraJumps || 2;
  let best = null,
    bd = Infinity;
  for (const e of enemiesNear(m.x, m.y, range)) {
    const d = Math.hypot(e.x - tx, e.y - ty);
    if (d < bd && los(m.x, m.y, e.x, e.y)) {
      bd = d;
      best = e;
    }
  }
  const zap = (a, b) =>
    fx.push({
      kind: 'tracer',
      x: a.x,
      y: a.y,
      x0: a.x,
      y0: a.y,
      x1: b.x,
      y1: b.y,
      w: 3,
      c: '#fff6c0',
      t: 0.25,
      dur: 0.25,
    });
  if (!best) {
    const end = beamEnd(m, Math.atan2(ty - m.y, tx - m.x), range);
    zap(m, end);
    return;
  }
  const hit = new Set();
  let cur = best,
    prev = m,
    dmg = s.damage || 0,
    bonusJumps = 0;
  for (let j = 0; j <= (s.jumps || 0) + bonusJumps && cur; j++) {
    zap(prev, cur);
    cur.lastBy = m;
    spellHit(cur, s, el, { x: prev.x, y: prev.y, src: m }, dmg);
    hit.add(cur);
    const wetCur = isWetBody(cur);
    const hopRange = jr * rangeMult;
    let nxt = null,
      nd = hopRange;
    for (const e of enemiesNear(cur.x, cur.y, hopRange)) {
      if (hit.has(e)) continue;
      const d = Math.hypot(e.x - cur.x, e.y - cur.y);
      const allowed = wetCur || isWetBody(e) ? hopRange : jr;
      if (d <= allowed && d < nd) {
        nd = d;
        nxt = e;
      }
    }
    const wetHop = !!(nxt && (wetCur || isWetBody(nxt)));
    if (wetHop) {
      fxLightningArc(cur, nxt);
      if (bonusJumps < maxBonus && j >= (s.jumps || 0)) bonusJumps++;
      dmg *= Math.max(s.falloff ?? 0.8, 0.9);
    } else {
      dmg *= s.falloff ?? 0.8;
    }
    prev = cur;
    cur = nxt;
  }
}

function castDash(m, s, el, a) {
  const range = s.range || 4,
    hit = new Set(),
    step = 0.2;
  for (let d = 0; d < range; d += step) {
    const x0 = m.x,
      y0 = m.y;
    moveBody(m, Math.cos(a) * step, Math.sin(a) * step);
    if (Math.hypot(m.x - x0, m.y - y0) < step * 0.3) break;
    for (const e of enemiesNear(m.x, m.y, 0.8))
      if (!hit.has(e)) {
        hit.add(e);
        e.lastBy = m;
        spellHit(e, s, el, { x: x0, y: y0, src: m });
      }
    if (Math.round(d / step) % 3 === 0) {
      if (el === 'fire') {
        emitFireFx(m.x, m.y, 1);
        igniteTile(Math.floor(m.x), Math.floor(m.y), false, m);
      } else if (el === 'water') emitWaterSplash(m.x, m.y, 2, true);
      else if (el === 'air') emitAirGust(m.x, m.y, a + Math.PI, 0.4);
      else fx.push({ kind: 'puff', x: m.x, y: m.y, t: 0.3, c: ELCOL[el] || '#e9e4d4' });
    }
  }
}

// ---------- per-frame: pending impacts and lingering zones ----------
function updateSpellWorld(dt) {
  updateEchoes(dt);
  tickShields(dt);
  if (spellEvents.length) {
    for (const ev of spellEvents) {
      ev.t -= dt;
      if (ev.t <= 0 && !ev.done) {
        ev.done = true;
        if (ev.s.seek) {
          // seeking impacts (lightning) strike a random enemy inside the spell radius when there is one
          const near = enemiesNear(ev.cx, ev.cy, ev.s.radius || 0);
          if (near.length) {
            const t = near[Math.floor(rnd() * near.length)];
            ev.x = t.x;
            ev.y = t.y;
          }
        }
        spellArea(ev.x, ev.y, ev.r, ev.s, ev.el, ev.src);
      }
    }
    spellEvents = spellEvents.filter(ev => !ev.done);
  }
  if (!spellZones.length) return;
  for (const z of spellZones) {
    z.t -= dt;
    z.tick -= dt;
    if (z.tick > 0) continue;
    z.tick = 0.5;
    const s = z.s,
      hits = s.damagePerSecond || s.undeadDamage || s.slowTime || s.stun || s.burnTime,
      tickS = hits ? Object.assign({}, s, { knockback: 0, undeadDamage: (s.undeadDamage || 0) * 0.5 }) : null;
    for (const e of enemiesNear(z.x, z.y, z.r)) {
      e.lastBy = z.src;
      if (tickS) spellHit(e, tickS, z.el, z, (s.damagePerSecond || 0) * 0.5, 1, { tick: true });
      if (s.pull) {
        const d = Math.hypot(z.x - e.x, z.y - e.y) || 1;
        e.kx += ((z.x - e.x) / d) * s.pull;
        e.ky += ((z.y - e.y) / d) * s.pull;
      }
    }
    if (s.healPerSecond)
      for (const p of alliesNear(z.x, z.y, z.r)) {
        const h = Math.min(s.healPerSecond * 0.5, p.maxhp - p.hp);
        if (h > 0) {
          p.hp += h;
          healXp(z.src, h, p);
        }
      }
    if (z.el === 'fire' && s.damagePerSecond) igniteArea(z.x, z.y, z.r * 0.8, z.src, 0.8);
    if (z.el === 'water' && s.douse) douseFire(z.x, z.y, z.r, 14);
  }
  spellZones = spellZones.filter(z => z.t > 0);
}
function resetSpellWorld() {
  spellZones = [];
  spellEvents = [];
  shockTraps = [];
  echoes = [];
  resetHeld();
}

// ---------- drawing ----------
function spellRing(x, y, r, col, alpha, fill) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 6.283;
    pts.push(toScreen(x + Math.cos(a) * r, y + Math.sin(a) * r));
  }
  ctx.globalAlpha = alpha;
  poly(pts, fill ? col : null, col);
  ctx.globalAlpha = 1;
}
function drawSpellWorld() {
  const f = Math.floor(time * 10);
  for (const z of spellZones) {
    const idx = Math.floor(z.y) * MW + Math.floor(z.x);
    if (seen && !seen[idx]) continue;
    const col = ELCOL[z.el] || '#e9e4d4',
      fade = Math.min(1, z.t);
    spellRing(z.x, z.y, z.r, col, 0.18 * fade, true);
    ctx.lineWidth = 2;
    spellRing(z.x, z.y, z.r, col, 0.8 * fade, false);
    ctx.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047 + time * (z.el === 'air' || z.s.pull ? 2.5 : 0.4),
        rr = z.r * (0.3 + 0.12 * ((k + f) % 5));
      const q = toScreen(z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr);
      if (z.el === 'fire') {
        const wind = (typeof weather !== 'undefined' && weather && weather.wind) || 0;
        drawArcaneFlame(q.x, q.y, z.r >= 2.2 ? 0.95 : 0.72, k * 2.3 + z.x, 0.88 * fade, wind);
      } else if (z.el === 'water') {
        const bob = Math.sin(time * 6 + k * 1.9) * 3;
        const y0 = q.y - 4 + bob;
        ctx.save();
        ctx.globalAlpha = 0.88 * fade;
        ctx.fillStyle = '#4ba8e1';
        ctx.strokeStyle = FX_INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(q.x, y0 - 8);
        ctx.quadraticCurveTo(q.x + 5, y0 - 1, q.x, y0 + 2);
        ctx.quadraticCurveTo(q.x - 5, y0 - 1, q.x, y0 - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d8f0ff';
        ctx.beginPath();
        ctx.arc(q.x - 1.2, y0 - 2.2, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (z.el === 'air') {
        const ang = time * 5 + k * 1.1;
        ctx.save();
        ctx.translate(q.x, q.y - 8 + Math.sin(time * 4 + k) * 3);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.82 * fade;
        ctx.strokeStyle = k % 2 ? '#7fe3ff' : '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, -0.9, 1.2);
        ctx.stroke();
        ctx.restore();
      } else if (z.el === 'earth') {
        const ey = q.y - 3 + Math.sin(time * 3 + k * 1.4) * 1.5;
        ctx.save();
        ctx.globalAlpha = 0.9 * fade;
        poly(
          [
            { x: q.x, y: ey - 10 },
            { x: q.x + 4.5, y: ey - 2 },
            { x: q.x, y: ey + 1 },
            { x: q.x - 4.5, y: ey - 2 },
          ],
          '#cfa063',
          FX_INK
        );
        poly(
          [
            { x: q.x, y: ey - 10 },
            { x: q.x, y: ey + 1 },
            { x: q.x - 4.5, y: ey - 2 },
          ],
          '#6e4d27'
        );
        ctx.restore();
      } else {
        const sy = q.y - 8 + Math.sin(time * 5 + k * 1.7) * 3;
        const sz = 4.5 + (k % 2) * 1.5;
        ctx.save();
        ctx.globalAlpha = 0.9 * fade;
        poly(
          [
            { x: q.x, y: sy - sz },
            { x: q.x + sz * 0.28, y: sy - sz * 0.28 },
            { x: q.x + sz, y: sy },
            { x: q.x + sz * 0.28, y: sy + sz * 0.28 },
            { x: q.x, y: sy + sz },
            { x: q.x - sz * 0.28, y: sy + sz * 0.28 },
            { x: q.x - sz, y: sy },
            { x: q.x - sz * 0.28, y: sy - sz * 0.28 },
          ],
          k % 2 ? col : '#fff6c0'
        );
        ctx.restore();
      }
    }
  }
  // warning rings where delayed impacts will land
  for (const ev of spellEvents) {
    if (ev.t > 1.5) continue;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    spellRing(ev.x, ev.y, ev.r, ELCOL[ev.el] || '#e9e4d4', 0.85, false);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }
}

/** Aim preview for form spells that aren't projectiles (projectiles use drawElevationAim). */
function drawFormPreview(m, id) {
  const s = SP[id],
    col = ELCOL[spellEl(id)] || '#e9e4d4',
    c = cursorWorld(),
    a = Math.atan2(c.y - m.y, c.x - m.x),
    f = s.form;
  const line = (x0, y0, x1, y1) => {
    const p = toScreen(x0, y0),
      q = toScreen(x1, y1);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  };
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  if (f === 'nova' || ((f === 'buff' || f === 'heal') && s.target !== 'point') || (f === 'zone' && s.at === 'self'))
    spellRing(m.x, m.y, s.radius || 1, col, 0.9, false);
  else if (f === 'burst' || f === 'rain' || f === 'zone' || f === 'buff' || f === 'heal') {
    const p = clampToRange(m, c.x, c.y, s.range || 8);
    line(m.x, m.y, p.x, p.y);
    spellRing(p.x, p.y, (s.radius || 0) + (s.impactRadius || 0) || 1, col, 0.9, false);
  } else if (f === 'tornado') {
    const p = clampToRange(m, c.x, c.y, s.range);
    line(m.x, m.y, p.x, p.y);
    spellRing(p.x, p.y, s.catchRadius, col, 0.9, false);
  } else if (f === 'wave') {
    const h = s.width / 2,
      at = (d, off) => [m.x + Math.cos(a) * d - Math.sin(a) * off, m.y + Math.sin(a) * d + Math.cos(a) * off];
    line(...at(0.5, -h), ...at(s.length, -h));
    line(...at(s.length, -h), ...at(s.length, h));
    line(...at(s.length, h), ...at(0.5, h));
  } else if (f === 'cone') {
    const r = s.range || 4,
      half = ((s.arc || 60) * DEG) / 2;
    line(m.x, m.y, m.x + Math.cos(a - half) * r, m.y + Math.sin(a - half) * r);
    line(m.x, m.y, m.x + Math.cos(a + half) * r, m.y + Math.sin(a + half) * r);
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const b = a - half + (half * 2 * i) / 10;
      pts.push(toScreen(m.x + Math.cos(b) * r, m.y + Math.sin(b) * r));
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (f === 'beam' || f === 'dash') {
    const end = beamEnd(m, a, s.range || 6);
    ctx.lineWidth = f === 'beam' ? Math.max(2, Math.round((s.width || 0.6) * 12)) : 2;
    ctx.globalAlpha = f === 'beam' ? 0.5 : 0.9;
    line(m.x, m.y, end.x, end.y);
  }
  ctx.restore();
  const cd = spellCdLeft(m, id);
  drawUiTag(
    mouse.sx,
    mouse.sy - 24,
    s.name.toUpperCase() + '  ' + (s.mana || 0) + ' MP' + (cd > 0 ? '  CD ' + Math.ceil(cd) + 'S' : ''),
    { color: col }
  );
}
