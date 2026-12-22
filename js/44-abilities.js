// The class abilities of Barbarian, Carpenter and Ranger (E), and companions who hold back. Numbers: ABIL.

const ABIL = {
  shoulderCharge: { cooldown: 10, dist: 3, time: 0.22, stun: 0.8, knock: 1.5, damage: 0.5 },
  throwingAxe: { cooldown: 8, range: 8, speed: 14, damage: 0.8 },
  markTarget: { cooldown: 12, time: 8, bonus: 0.15 },
};
const CLASS_ABILITY = { barbarian: 'shoulderCharge', carpenter: 'throwingAxe', ranger: 'markTarget' };
/** The ability a class has from level 1 (classless story characters have none). */
const classAbility = m => (!m.classless && CLASS_ABILITY[m.cid]) || null;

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
/** Use one of the three. Returns true when it went off. */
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
    m.dash = { t: A.time, x: Math.cos(m.face), y: Math.sin(m.face), sp: A.dist / A.time };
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
  } else {
    const e = markPick(m);
    if (!e) return deny('No target');
    for (const o of ents) o.markT = 0;
    e.markT = A.time;
    e.markBy = m;
    sfx('ui_click');
    say(e, 'Marked', '#e3c26a', 1);
  }
  m.abilityCd[id] = A.cooldown;
  if (m === ctrl) say(m, ABILITY_NAME[id] + '!', '#f0ede4', 0.9);
  return true;
}
function updateDash(m, dt) {
  const d = m.dash,
    A = ABIL.shoulderCharge;
  d.t -= dt;
  moveBody(m, d.x * d.sp * dt, d.y * d.sp * dt);
  const e = ents.find(o => o.hp > 0 && dist(o, m) < o.r + m.r + 0.3);
  if (e) {
    m.dash = null;
    e.blocking = false;
    e.guarding = false;
    e.stunT = Math.max(e.stunT || 0, A.stun);
    e.st = 'stun';
    e.t = A.stun;
    e.anim = null;
    moveBody(e, d.x * A.knock, d.y * A.knock);
    damage(e, weapon(m).damage * A.damage, m, { kb: 3 });
    sfx('block', e);
    return;
  }
  if (d.t <= 0) m.dash = null;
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
      damage(e, x.w.damage * (m.c.meleeDamage || 1) * A.damage * (1 + m.mul.damage), m, { kb: 2 });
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
  const id = classAbility(m);
  if (m.abilityCd) for (const k in ABIL) if (m.abilityCd[k] > 0) m.abilityCd[k] = Math.max(0, m.abilityCd[k] - dt);
  if (m.dash) updateDash(m, dt);
  if (m.axe) updateAxe(m, dt);
  if (!id || !m.ai || m.stunT > 0 || (m.abilityCd[id] || 0) > 0) return;
  if (id === 'shoulderCharge') {
    const e = ents.find(o => o.hp > 0 && o.blocking && dist(o, m) < 3 && los(m.x, m.y, o.x, o.y));
    if (e) {
      m.face = Math.atan2(e.y - m.y, e.x - m.x);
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
  } else useClassAbility(m, id);
}
/** Mark timers, run down once a frame. */
function tickMarks(dt) {
  for (const e of ents) if (e.markT > 0) e.markT -= dt;
}
function drawAbilities() {
  for (const e of ents)
    if (e.hp > 0 && e.markT > 0) {
      // a mark stays visible through the fog
      groundRing(e.x, e.y, e.z || 0, e.r + 0.45, '#e3c26a', 0, 3);
      label(e.x, e.y, 70 * ZS, 'MARKED', '#e3c26a');
    }
  for (const m of party) {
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
