// Campaign magic: the handmade spellbook (`campaign.spells` in data/story.json), found on scrolls and mastered by
// casting them or by a lesson. A mastered spell gets one of two upgrades; neither is flat damage.
// m.casts counts practice, m.mastery holds the chosen upgrade, m.ripe the spells waiting for a choice.

const MASTERY_CASTS = 20;
const UPGRADES = {
  wide: { label: 'Wider', keys: ['radius', 'fireRadius', 'impactRadius', 'arc', 'width'], mul: 1.35 },
  long: { label: 'Longer', keys: ['duration', 'burnTime', 'slowTime', 'freeze'], mul: 1.5 },
  far: { label: 'Farther', keys: ['range', 'maxRange', 'jumpRange', 'waterRange', 'speed'], mul: 1.35 },
  cheap: { label: 'Cheaper', keys: ['mana', 'manaPerTile', 'manaPerSecond'], mul: 0.7 },
  quick: { label: 'Quicker', keys: ['cooldown'], mul: 0.8 }, // for a spell that costs nothing
};
/** The upgrade a member holds for `id`. Saves from before 'quick' hold 'cheap' on a free spell. */
const masteryOf = (m, id) => {
  const key = m && m.mastery && m.mastery[id];
  return key === 'cheap' && SP[id] ? upgradesFor(id)[1] : key;
};
/** The spells of a category a member deals with: the campaign list (plus any they already know). */
function catSpells(m, cat) {
  const list = m && m.discovered && (CAMPAIGN.spells || {})[cat.id],
    all = m && m.c && m.c.clerical ? cat.spells.filter(id => riteOpen(m.c, id)) : cat.spells;
  return list ? all.filter(id => list.includes(id) || (m.known && m.known[id])) : all;
}
/** The two upgrades on offer for a spell. */
function upgradesFor(id) {
  const s = SP[id],
    has = k => UPGRADES[k].keys.some(key => key !== 'speed' && s[key]);
  return [has('wide') ? 'wide' : has('long') ? 'long' : 'far', has('cheap') ? 'cheap' : 'quick'];
}
const CLERIC_POWER_KEYS = [
  'heal',
  'healPerLevel',
  'healPerSecond',
  'healGrowth',
  'undeadDamage',
  'stamina',
  'staminaPerSecond',
  'regen',
  'brandHeal',
  'brandPool',
];
const DAMAGE_KEYS = ['flingDamage', 'damage', 'damagePerSecond', 'undeadDamage'],
  HEAL_KEYS = ['heal', 'healPerLevel', 'healPerSecond', 'healGrowth', 'regen', 'brandHeal', 'brandPool'];
/** Run something that casts `id` with the caster's upgrade, clerical power and tome or staff in place. */
function withMastery(m, id, fn) {
  const up = UPGRADES[masteryOf(m, id)];
  // the nun's clerical power: more healing, stamina and undead damage; cost, range and cooldown stay
  const pow = (m && m.c && m.c.clericalPower) || 1;
  const boost = pow !== 1 && !!SP[id] && SP[id].element === 'clerical';
  const dmg = focusDamage(focusItem(m)),
    heal = focusHeal(focusItem(m)),
    path = pathCastMods(m), // js/44-paths.js
    reach = shotReach(m) * (path ? path.far : 1); // the trumpet, and standing still
  // already in place when one cast runs inside another
  if (!SP[id] || SP[id].asCast || (!up && !boost && !path && dmg === 1 && heal === 1 && reach === 1)) return fn();
  const base = SP[id],
    s = { ...base, asCast: true };
  if (up) for (const k of up.keys) if (s[k]) s[k] *= up.mul;
  if (reach !== 1) for (const k of UPGRADES.far.keys) if (s[k]) s[k] *= reach;
  if (path) {
    for (const k of PATH_FAST_KEYS) if (s[k]) s[k] *= path.fast;
    for (const k of PATH_LONG_KEYS) if (s[k]) s[k] *= path.long;
  }
  if (boost) for (const k of CLERIC_POWER_KEYS) if (s[k]) s[k] *= pow;
  if (dmg !== 1) for (const k of DAMAGE_KEYS) if (s[k]) s[k] *= dmg;
  if (heal !== 1) for (const k of HEAL_KEYS) if (s[k]) s[k] *= heal;
  SP[id] = s;
  try {
    return fn();
  } finally {
    SP[id] = base;
  }
}
/** A successful cast (or a second of a held spell) is practice. */
function practice(m, id, amount = 1) {
  if (!story || !m || !m.discovered || !SP[id] || (m.mastery && m.mastery[id])) return;
  m.casts = m.casts || {};
  m.casts[id] = (m.casts[id] || 0) + amount;
  if (m.casts[id] >= MASTERY_CASTS) ripen(m, id);
}
/** A spell is ready to be mastered. Companions choose the cheaper cast at once; you are asked when it is quiet. */
function ripen(m, id) {
  m.mastery = m.mastery || {};
  if (m.mastery[id]) return;
  if (m.storyId !== 'player') {
    m.mastery[id] = upgradesFor(id)[1];
    return;
  }
  m.ripe = m.ripe || [];
  if (!m.ripe.includes(id)) {
    m.ripe.push(id);
    say(m, SP[id].name + ' is ready to master', '#e3c26a', 1.6);
  }
}
/** Ask which upgrade, once nothing is close. */
function updateMastery() {
  const m = storyPlayer();
  if (!m || !m.ripe || !m.ripe.length || dialogue || ctrl !== m || aiming || book) return;
  if (ents.some(e => e.hp > 0 && e.aggro && dist(e, m) < 9)) return;
  const id = m.ripe[0],
    [a, b] = upgradesFor(id),
    pick = key => () => {
      m.ripe.shift();
      m.mastery = m.mastery || {};
      m.mastery[id] = key;
      say(m, SP[id].name + ': ' + UPGRADES[key].label.toLowerCase(), '#e3c26a', 1.4);
      sfx('level_up');
    };
  openChoice('Mastery: ' + SP[id].name, 'Choose how this spell grows. The choice is for good.', pick(a), pick(b));
  dialogue.labels = [UPGRADES[a].label.toUpperCase(), UPGRADES[b].label.toUpperCase()];
}

// ---------- scrolls and lessons ----------
/** The campaign spells a member could still learn from a scroll, lowest tiers first. */
function unlearned(m) {
  const out = [];
  for (const cat of MAGIC_CATEGORIES)
    if (magicCatUnlocked(m, cat))
      for (const id of catSpells(m, cat)) if (SP[id] && !(m.known && m.known[id])) out.push(id);
  return out.sort((a, b) => spellTier(a) - spellTier(b));
}
/** Read a scroll: one new spell of a level they have reached, ready to cast. Returns false when there is nothing in it for them. */
function readScroll(m, entry) {
  const no = text => {
    if (m === ctrl) {
      say(m, text, '#8c8578');
      sfx('ui_denied');
    }
    return false;
  };
  if (!story || !m.discovered) return no('Nothing to learn here');
  if (!castsSpells(m)) return no('You can’t read it');
  const left = unlearned(m),
    open = left.filter(id => m.level >= spellLevel(id));
  if (!left.length) return no('You know all it could teach');
  // kept for later: the rest is still above them
  if (!open.length) return no('Too hard before level ' + Math.min(...left.map(spellLevel)));
  // one of the two lowest tiers still open, so the big ones come late
  const tiers = [...new Set(open.map(spellTier))].slice(0, 2),
    pool = open.filter(id => tiers.includes(spellTier(id))),
    id = pool[ri(0, pool.length - 1)];
  m.inv.splice(m.inv.indexOf(entry), 1);
  m.discovered[id] = true;
  m.known[id] = true;
  slotSpell(m, id);
  say(m, 'Learned ' + SP[id].name, '#7fe3ff', 1.8);
  sfx('level_up');
  return true;
}
/** Put a scroll in the player's pack (or at their feet). */
function giveScroll() {
  const m = storyPlayer();
  if (!m || !IT.spell_scroll) return;
  if (!autoPlace(m, 'spell_scroll')) addFloorItem('spell_scroll', m.x, m.y, (m.z || 0) + 0.4, 0, 0, 2);
  banner('A SPELL SCROLL', '#7fe3ff');
}
/** A teacher: the spell you have practised most is ready to master. Without magic, it is a skill point. */
function lesson() {
  const m = storyPlayer();
  if (!m) return;
  const open = Object.keys(m.known || {}).filter(
    id => SP[id] && !SP[id].toggle && !(m.mastery || {})[id] && !(m.ripe || []).includes(id)
  );
  if (!open.length) {
    m.points++;
    banner('A LESSON: +1 SKILL POINT', '#e3c26a');
    return;
  }
  const casts = m.casts || {};
  ripen(m, open.sort((a, b) => (casts[b] || 0) - (casts[a] || 0))[0]);
  banner('A LESSON', '#e3c26a');
}
