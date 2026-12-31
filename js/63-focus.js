// What a magic weapon does for the magic of whoever holds it as their main weapon (numbers in `focus`,
// data/defaults.json). Tomes make spells stronger with every tier; staffs give half of that and bend the spell by
// their `twist`. A tier never adds to stun, slow or knockback, so control effects can't grow out of hand.
// Echo (`twist: 'echo'`): a harmful spell or glyph lands again a moment later, for a share of its damage and nothing
// else: no stun, slow, push, burn, fire on the ground or drained life. An echo never echoes, and heals don't.
// Split (`'split'`): Fireball, stones and Smite leave as three, each weaker; one enemy is hit by one of them at most.
// Storm (`'storm'`): Wind Current sparks between enemies the water has soaked, a few at a time, and
// Lightning leaps on from the water to soaked enemies out of it.
// Mercy (`'mercy'`): healing that finds nothing left to heal becomes a small shield that soon fades.
const FOCUS = D.focus;
let echoes = []; // { t, m, kind, ... } echoes still to come
const ECHO_COL = '#c3b1ff';

const focusItem = m => (m && m.eq && IT[m.eq.weapon]) || null;
const focusTiers = it => Math.max(0, (it.tier || 1) - 1);
/** What a weapon multiplies spell and glyph damage by. */
function focusDamage(it) {
  if (!it || it.type !== 'weapon') return 1;
  if (it.shape === 'book') return 1 + FOCUS.damagePerTier * focusTiers(it);
  if (it.shape === 'staff') return 1 + FOCUS.damagePerTier * FOCUS.staffShare * focusTiers(it);
  return 1;
}
/** What a weapon multiplies healing by. Maces count too, so a Cleric keeps up with a Nun. */
function focusHeal(it) {
  if (!it || it.type !== 'weapon') return 1;
  if (it.shape === 'book' || it.shape === 'mace') return 1 + FOCUS.healPerTier * focusTiers(it);
  if (it.shape === 'staff') return 1 + FOCUS.healPerTier * FOCUS.staffShare * focusTiers(it);
  return 1;
}
const twistOf = m => (focusItem(m) || {}).twist || '';
const hasEcho = m => twistOf(m) === 'echo';
const TWIST_TEXT = {
  echo: 'Spells echo',
  split: 'Bolts split in three',
  storm: 'Wind and lightning leap to soaked enemies',
  mercy: 'Spare healing shields',
};
/** What m reads about an item's magic in the satchel. */
function focusText(it, m) {
  const pct = k => '+' + Math.round((k - 1) * 100) + '%',
    dmg = focusDamage(it),
    heal = focusHeal(it);
  return [
    dmg > 1 && castsSpells(m) ? 'Spells ' + pct(dmg) : '',
    heal > 1 && m.c.clerical ? 'Healing ' + pct(heal) : '',
    TWIST_TEXT[it.twist] || '',
  ].filter(Boolean);
}

// ---------- echo ----------
/** The same spell as its own echo: a share of the damage, and nothing else it does. */
function echoSpell(s) {
  const k = FOCUS.echo.damage,
    e = { ...s, echo: true, stun: 0, slowTime: 0, knockback: 0, burnTime: 0, pull: 0, freeze: 0 };
  for (const key of ['damage', 'undeadDamage', 'damagePerSecond']) if (e[key]) e[key] *= k;
  return e;
}
/** Remember to repeat something m just did, if m holds an echo staff. `s` is the spell as it was cast. */
function queueEcho(m, kind, s, data) {
  if (hasEcho(m)) echoes.push({ t: FOCUS.echo.delay, m, kind, s: s && echoSpell(s), ...data });
}
/** The enemies a held flame or a wall of fire just burned feel it once more. */
function queueAfterburn(m, list, dmg) {
  if (list.length && hasEcho(m))
    echoes.push({ t: FOCUS.echo.delay, m, kind: 'after', list, dmg: dmg * FOCUS.echo.damage });
}
function updateEchoes(dt) {
  if (!echoes.length) return;
  for (const o of echoes) {
    o.t -= dt;
    if (o.t <= 0 && o.m.hp > 0) landEcho(o);
  }
  keepIf(echoes, o => o.t > 0);
}
function landEcho(o) {
  const { m, s } = o;
  if (o.kind === 'after') {
    let shown = 0;
    for (const e of o.list) {
      if (e.hp <= 0) continue;
      damage(e, o.dmg, m, { col: ECHO_COL, kb: 0, by: m, noZombieHit: true, die: 'arcane' });
      if (shown++ < 4) fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.45, t: 0.25, c: ECHO_COL });
    }
    return;
  }
  if (o.kind === 'glyph') return slamGlyph(m, o.glyph);
  if (o.kind === 'burst') return burstHits(m, o.x, o.y, o.dmg * FOCUS.echo.damage, true);
  fx.push({ kind: 'ring', x: m.x, y: m.y, r: 0.7, t: 0.35, c: ECHO_COL });
  if (o.kind === 'bolts') castFormBolts(m, o.id, s, spellEl(o.id), o.x, o.y, o.z, Math.atan2(o.y - m.y, o.x - m.x));
  else if (o.kind === 'plain') launchPlain(m, o.id, s, o.x, o.y, o.z);
  else if (o.kind === 'whip') crackWhip(m, s, o.a);
  else if (o.kind === 'gust') blowGust(m, s, o.a);
  else if (o.kind === 'strike') castStrike(m, s, o.x, o.y);
}

// ---------- split ----------
/**
 * The projectiles one cast sends out: just `s`, or three weaker ones side by side. The three share one list of who
 * they hit, so close up they are worth one weak hit, not three. Only the middle one lights the ground.
 */
function splitCast(m, s) {
  if (twistOf(m) !== 'split') return [{ s, off: 0, hits: null, side: false }];
  const S = FOCUS.split,
    hits = new Set(),
    weak = { ...s };
  for (const key of ['damage', 'undeadDamage']) if (weak[key]) weak[key] *= S.damage;
  return [-1, 0, 1].map(k => ({ s: weak, off: k * S.angle * DEG, hits, side: k !== 0 }));
}

// ---------- storm ----------
const soaked = e => e.soakedUntil > time || isWetBody(e);
/** A gust of wind through soaked enemies: a spark runs from one to the next, and stops after a few. */
function stormSpark(m, s, a) {
  if (twistOf(m) !== 'storm') return;
  const S = FOCUS.storm,
    near = (list, o) => list.reduce((b, e) => (!b || dist(e, o) < dist(b, o) ? e : b), null);
  let from = m,
    next = near(inArc(m, a, s.range, s.arc).filter(soaked), m);
  if (!next) return;
  sfx('cast_lightning', m);
  const pool = enemiesNear(next.x, next.y, S.jump * S.targets).filter(soaked);
  for (let n = 0; next && n < S.targets; n++) {
    const e = next;
    fxLightningArc(from, e);
    pool.splice(pool.indexOf(e), 1);
    damage(e, s.damage * S.damage, m, { col: '#7fe3ff', kb: 0, by: m, noZombieHit: true, die: 'lightning' });
    from = e;
    next = near(
      pool.filter(q => q.hp > 0 && dist(q, e) <= S.jump),
      e
    );
  }
}

/** Lightning with the storm staff: on from whoever it hit to soaked enemies nearby, one to the next. */
function stormLeap(m, s, hits) {
  if (twistOf(m) !== 'storm' || !hits.size) return;
  const S = FOCUS.storm;
  let ends = [...hits];
  const pool = ents.filter(e => e.hp > 0 && !hits.has(e) && soaked(e));
  for (let n = 0; n < S.targets; n++) {
    let from = null,
      to = null,
      best = S.jump;
    for (const e of pool)
      for (const h of ends)
        if (!hits.has(e) && dist(h, e) <= best) {
          best = dist(h, e);
          from = h;
          to = e;
        }
    if (!to) return;
    hits.add(to);
    ends = [...ends, to];
    fxLightningArc(from, to);
    shock(m, s, to, from);
  }
}

// ---------- mercy ----------
const shieldMax = (p, m) => p.maxhp * shieldShare(m); // js/44-paths.js
const shieldOf = p => (p && p.mercy && p.mercy.t > 0 ? p.mercy.v : 0);
/** Whether m's healing could still do something for p: they are hurt, or m can shield them. */
const canMend = (m, p) =>
  p.hp < p.maxhp ||
  (shieldShare(m) > 0 && (shieldOf(p) < shieldMax(p, m) - 0.01 || p.mercy.t < FOCUS.mercy.time / 2)) ||
  (pathHas(m, 'inkblood') && m.ink < m.c.ink);
/** Healing p had no use for, given by m. It earns no XP and pushes no infection back. */
function spareHeal(m, p, spare) {
  if (!(spare > 0)) return;
  spareInk(m, spare);
  if (!shieldShare(m)) return;
  const was = shieldOf(p);
  p.mercy = { v: Math.max(was, Math.min(shieldMax(p, m), was + spare)), t: FOCUS.mercy.time };
  if (!was) fx.push({ kind: 'ring', x: p.x, y: p.y, r: 0.6, t: 0.4, c: '#bfeccb' });
}
/** What is left of a hit after p's shield took its part. */
function throughShield(p, dmg) {
  const v = shieldOf(p);
  if (!v) return dmg;
  p.mercy.v = Math.max(0, v - dmg);
  if (!p.mercy.v) p.mercy = null;
  return Math.round(Math.max(0, dmg - v));
}
function tickShields(dt) {
  for (const p of party) if (p.mercy && ((p.mercy.t -= dt) <= 0 || p.hp <= 0)) p.mercy = null;
}
