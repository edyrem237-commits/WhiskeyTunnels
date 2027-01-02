// Points from levels and the spells they buy. Three currencies, all from data/defaults.json `levels`:
//   m.pathPts  path points, at the levels in `pathPointLevels`; one buys a skill of a class path (data/skills.json)
//   m.points   perk points, at every other level; one buys a rank of a perk
//   m.treePts  spell points, at a caster's own `spellPointLevels`; one buys a spell (never in the campaign, where
//              spells come from scrolls)
// m.tree holds the spells bought. The screen that shows it all is js/07-skills-screen.js.

/** @returns {any} */
const TREE = () => /** @type {any} */ (LV).tree || {};
const usesTree = () => !story;

// ---------- points ----------
const isPathLevel = l => (LV.pathPointLevels || []).includes(l);
const hasPaths = m => !!m && !m.classless && !!classSkillTree(treeClass(m));
/** Path and perk points for going from level `from` to `to`. */
function grantLevelPoints(m, from, to) {
  for (let l = from + 1; l <= to; l++)
    if (isPathLevel(l)) m.pathPts = (m.pathPts || 0) + 1;
    else m.points += LV.pointsPerLevel;
}
/** Spell points a class earns between two levels. */
const spellPointsFor = (cid, from, to) =>
  ((LV.spellPointLevels || {})[cid] || []).filter(l => l > from && l <= to).length;
/** Points waiting to be spent, of every kind this member has a use for. */
const unspentPoints = m =>
  (m.points || 0) + (hasPaths(m) ? m.pathPts || 0 : 0) + (usesTree() && castsSpells(m) ? m.treePts || 0 : 0);

// Raise this when what points buy changes so much that everyone should choose again. The Cleric and Nun have had a new
// kit since: their paths, perks and spells all start over.
const POINTS_MIG = 1,
  CLERIC_MIG = 2;
const pointsMigFor = m => (m.cid === 'cleric' && !m.classless ? CLERIC_MIG : POINTS_MIG);
/** Give back every point a save has spent, once. Spells, gear and looks stay; companions spend theirs again. */
function refundLevelPoints(m) {
  if (m.pointsMig >= pointsMigFor(m)) return false;
  const kit = m.cid === 'cleric'; // the spells they knew are archived: they start with the new ones
  m.pointsMig = pointsMigFor(m);
  const ranks = m.ranks || {},
    spent = Object.values(ranks).reduce((s, n) => s + n, 0),
    // points on top of the levels came from teachers: those stay, as perk points
    extra = Math.max(0, (m.points || 0) + (m.pathPts || 0) + spent - (m.level - 1) * LV.pointsPerLevel);
  if (m.classless) {
    // no class to rebuild from: take the ranks off again
    for (const sk of parseSkills(LV.generalSkills)) {
      const n = ranks['gen_' + sk.id] || 0;
      for (let i = 0; i < n; i++) applySkillRank(m, { ...sk, amt: -sk.amt });
    }
    m.ranks = {};
    m.points = m.pathPts = 0;
    grantLevelPoints(m, 1, m.level);
    m.points += extra;
    m.hp = clamp(m.hp, 1, m.maxhp);
    return spent > 0;
  }
  const { level, xp, known, slots, mem, spell } = m,
    share = m.maxhp > 0 ? m.hp / m.maxhp : 1,
    sta = m.sta,
    mana = m.mana,
    ink = m.ink;
  clearLevels(m);
  setMemberLevel(m, level);
  Object.assign(m, kit ? { xp } : { xp, known, slots, mem, spell });
  m.points += extra;
  if (m.ai) autoSpendPoints(m);
  m.hp = Math.max(1, m.maxhp * share);
  m.sta = Math.min(maxSta(m), sta);
  m.mana = Math.min(m.c.mana, mana);
  m.ink = Math.min(m.c.ink || 0, ink || 0);
  return spent > 0;
}

// ---------- spells to buy ----------
const treeCache = new Map();
/** The spells of a class: { nodes, byId }. The root stands for the class; every other node is a spell behind its `parent`. */
function skillTreeFor(cid, subclass = cid) {
  const key = cid + ':' + subclass;
  if (treeCache.has(key)) return treeCache.get(key);
  const c = { ...CL[cid], ...subclassProfile(cid, subclass) },
    root = { id: 'root', kind: 'root', parent: null, name: c.name, tier: 1 },
    nodes = [root];
  const add = (parent, node) => {
    node.parent = parent;
    node.kind = 'tech';
    nodes.push(node);
    return node;
  };
  if (c.spells || c.clerical) {
    const starters = new Set(startingSpells(c));
    for (const cat of MAGIC_CATEGORIES) {
      if (!cat.integrated || !(cat.clericOnly ? c.clerical : c.spells)) continue;
      const ids = cat.spells
        .filter(id => SP[id] && riteOpen(c, id))
        .sort((a, b) => spellTier(a) - spellTier(b) || (a < b ? -1 : 1));
      // starter spells are known from the start
      const first = ids
        .filter(id => starters.has(id))
        .map(id => add(root, { id, spell: id, free: true, branch: cat.id, tier: 1 }));
      // tier 1 is open to everyone; every later tier sits behind the spells of the tier before it, spread evenly
      let parents = first.length ? first : [root];
      for (let t = 1; t <= 4; t++) {
        const tier = ids.filter(id => !starters.has(id) && spellTier(id) === t);
        if (!tier.length) continue;
        const dots = tier.map((id, i) =>
          add(t > 1 ? parents[i % parents.length] : root, { id, spell: id, branch: cat.id, tier: t })
        );
        parents = t > 1 ? dots : [...first, ...dots];
      }
    }
  }
  const tree = { nodes, byId: new Map(nodes.map(n => [n.id, n])) };
  treeCache.set(key, tree);
  return tree;
}
const treeOwned = (m, n) => n.kind === 'root' || !!n.free || !!(m.tree && m.tree[n.id]);
/** The level a spell opens at. */
const dotLevel = n => (n.spell ? spellLevel(n.spell) : 1);
/** Why `n` can't be bought now, or '' when it can. */
function treeBlocked(m, n) {
  if (treeOwned(m, n)) return 'Learned';
  if (m.level < dotLevel(n)) return 'Opens at level ' + dotLevel(n);
  if (!treeOwned(m, n.parent)) return 'Learn ' + SP[n.parent.spell].name + ' first';
  if ((m.treePts || 0) <= 0) return 'No spell points left';
  return '';
}
function buyDot(m, n) {
  if (treeBlocked(m, n)) return false;
  m.treePts--;
  m.tree[n.id] = 1;
  m.known[n.spell] = true;
  slotSpell(m, n.spell);
  if (m === ctrl) say(m, 'Learned ' + SP[n.spell].name, '#7fe3ff', 1.1);
  return true;
}
/** Level-up: spell points for casters. */
function treeLevelUp(m, from, to) {
  if (usesTree() && castsSpells(m) && !m.classless) m.treePts = (m.treePts || 0) + spellPointsFor(m.cid, from, to);
}
/** Companions take the strongest spell they can: the highest tier first, then damage or healing. */
function autoSpendTree(m) {
  if (!usesTree() || !castsSpells(m)) return;
  const worth = n => n.tier * 1000 + (SP[n.spell].damage || SP[n.spell].heal || 0);
  while ((m.treePts || 0) > 0) {
    const open = skillTreeFor(m.cid, m.subclass).nodes.filter(n => !treeBlocked(m, n));
    if (
      !open.length ||
      !buyDot(
        m,
        open.reduce((a, b) => (worth(b) > worth(a) ? b : a))
      )
    )
      return;
  }
}

/**
 * Spend a point on something named by its kind and id, or put an ability on its key. A guest asks the host, who keeps
 * everyone's levels (js/61-mp-paths.js).
 */
function spendPoint(m, kind, id) {
  if (mpAskSpend(kind, id)) return true;
  if (kind === 'equip') return equipAbility(m, id);
  if (kind === 'spell') {
    const n = usesTree() && skillTreeFor(m.cid, m.subclass).byId.get(id);
    return !!n && buyDot(m, n);
  }
  if (kind === 'skill') {
    const tree = !m.classless && classSkillTree(treeClass(m)),
      n = tree && tree.nodes.find(n => n.id === id);
    return !!n && buyTreeNode(m, tree, n);
  }
  const own = kind === 'perk',
    pk = (own ? classPerks(m) : generalSkills(m)).find(p => p.id === id);
  return !!pk && (own ? buyClassPerk(m, pk) : buySkill(m, pk));
}

// ---------- opening the screen by itself ----------
/** The paths are on screen in a run outside the campaign: the run stands still while you choose. */
const treeOpen = () =>
  skillsOpen && skillTab === 'paths' && usesTree() && !!ctrl && !(typeof MP !== 'undefined' && MP.running); // never in co-op
/** Is there a path skill or spell this member could buy right now? */
function canChoose(m) {
  const tree = hasPaths(m) && classSkillTree(treeClass(m));
  if (tree && tree.nodes.some(n => skillsNodeState(m, tree, n).state === 'available')) return true;
  return usesTree() && castsSpells(m) && skillTreeFor(m.cid, m.subclass).nodes.some(n => !treeBlocked(m, n));
}
function openTree() {
  skillsOpen = true;
  skillTab = 'paths';
  normalizeSkillTab();
  resetSkillsNav();
  radial = null;
  orderMenu = null;
  memOpen = false;
  aiming = false;
  if (ctrl) ctrl.treeNew = false;
}
/** After a level-up that opened a skill or a spell, show them as soon as nothing is close and your hands are free. */
function updateTreePopup() {
  const m = ctrl;
  // never in Zombie Waves: the card's "+2" badge says there is something to spend
  if (!usesTree() || !m || !m.treeNew || skillsOpen || godmode || mode === 'waves') return;
  if (invOpen || book || radial || memOpen || prayerBook || orderMenu || healRad || buildOn || dialogue || aiming)
    return;
  if (mouse.l || mouse.r || m.atk || m.hp <= 0) return;
  if (ents.some(e => e.hp > 0 && dist(e, m) < (TREE().quietRange || 9))) return;
  if (!canChoose(m)) return void (m.treeNew = false);
  openTree();
}
