// What a magic weapon does for the magic of whoever holds it as their main weapon (numbers in `focus`,
// data/defaults.json). Tomes make spells stronger with every tier; staffs give half of that and bend the spell by
// their `twist`. A tier never adds to stun, slow or knockback, so control effects can't grow out of hand.
// Echo (`twist: 'echo'`): a harmful spell or glyph lands again a moment later, for a share of its damage and nothing
// else: no stun, slow, push, burn, fire on the ground or drained life. An echo never echoes, and heals don't.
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
const hasEcho = m => (focusItem(m) || {}).twist === 'echo';
/** What m reads about an item's magic in the satchel. */
function focusText(it, m) {
  const pct = k => '+' + Math.round((k - 1) * 100) + '%',
    dmg = focusDamage(it),
    heal = focusHeal(it);
  return [
    dmg > 1 && castsSpells(m) ? 'Spells ' + pct(dmg) : '',
    heal > 1 && m.c.clerical ? 'Healing ' + pct(heal) : '',
    it.twist === 'echo' ? 'Spells echo' : '',
  ].filter(Boolean);
}

// ---------- echo ----------
/** The same spell as its own echo: a share of the damage, and nothing else it does. */
function echoSpell(s) {
  const k = FOCUS.echo.damage,
    e = { ...s, echo: true, stun: 0, slowTime: 0, knockback: 0, burnTime: 0, pull: 0 };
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
      damage(e, o.dmg, m, { col: ECHO_COL, kb: 0, by: m, noZombieHit: true });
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
}
