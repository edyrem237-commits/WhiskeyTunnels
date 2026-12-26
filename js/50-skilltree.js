// The magic (and perk) dot tree of Dungeons, Zombie Waves and the dev test (the campaign learns from
// scrolls instead). Every level gives `levels.tree.pointsPerLevel` points and every dot costs one. From the class
// dot, each technique sits behind two property dots: a small stat bump, then a bigger one, then the spell or perk.
// Numbers and caps: defaults.json `levels.tree`. m.treePts unspent points, m.tree owned dots, m.treeStats what the
// property dots have added (for the caps). This is separate from the skill screen's perk points (m.points).

/** @returns {any} */
const TREE = () => /** @type {any} */ (LV).tree || {};
const usesTree = () => !story;

const TREE_STAT_NAME = {
  hp: 'Health',
  stamina: 'Stamina',
  mana: 'Mana',
  manaRegen: 'Mana regen',
  manaCost: 'Spell cost reduction',
  damage: 'Weapon damage',
  armor: 'Armour',
  speed: 'Move speed',
  blockCost: 'Block cost reduction',
};
const TREE_PCT = new Set(['manaRegen', 'manaCost', 'damage', 'armor', 'blockCost']);
// Each technique along a branch takes the next stat of its branch's theme.
const TREE_THEMES = {
  fire: ['mana', 'manaCost', 'hp', 'manaRegen'],
  water: ['manaRegen', 'mana', 'hp', 'stamina'],
  air: ['stamina', 'speed', 'mana', 'manaCost'],
  earth: ['hp', 'armor', 'mana', 'stamina'],
  clerical: ['mana', 'hp', 'manaRegen', 'manaCost'],
  tank: ['hp', 'armor', 'blockCost'],
  edge: ['damage', 'stamina', 'hp'],
  endure: ['stamina', 'hp', 'armor'],
  stride: ['speed', 'stamina', 'hp'],
};
// Perks for the classes without magic. `add`/`mul` name the member bonus they raise; numbers in levels.tree.perks.
const TREE_PERKS = {
  braced: { name: 'Braced', add: 'crouchArmor', text: v => 'Crouching gives you +' + pct(v) + ' armour.' },
  anvil: { name: 'Anvil', add: 'parryStun', text: v => 'Parry stun +' + v + 's.' },
  watchful: { name: 'Watchful', add: 'parryWindow', text: v => 'Parry window +' + v + 's.' },
  quick: { name: 'Quick Hands', mul: 'windup', text: v => 'Wind-up time -' + pct(v) + '.' },
  flowing: { name: 'Flowing', mul: 'attackSpeed', text: v => 'Attack speed +' + pct(v) + '.' },
  execute: { name: 'Executioner', add: 'execute', text: v => '+' + pct(v) + ' damage to foes below 30% health.' },
  breath: { name: 'Deep Breath', add: 'staminaRegen', text: v => 'Stamina regen +' + v + '/s.' },
  blood: { name: 'Bloodrush', add: 'hpOnKill', text: v => 'Your kills restore ' + v + ' health.' },
  rally: { name: 'Rally', add: 'staOnKill', text: v => 'Your kills restore ' + v + ' stamina.' },
  sneak: { name: 'Sneak', add: 'crouchSpeed', text: v => 'Move ' + pct(v) + ' faster while crouched.' },
  wind: { name: 'Long Wind', add: 'sprintSave', text: v => 'Sprinting costs ' + pct(v) + ' less stamina.' },
  light: { name: 'Light Step', stat: 'speed', text: v => 'Move speed +' + v + '.' },
};
const TREE_PERK_BRANCHES = [
  { id: 'tank', name: 'Tank', color: '#9fb0c8', perks: ['braced', 'watchful', 'anvil'] },
  { id: 'edge', name: 'Edge', color: '#e1685b', perks: ['quick', 'flowing', 'execute'] },
  { id: 'endure', name: 'Endurance', color: '#7ee07e', perks: ['breath', 'blood', 'rally'] },
  { id: 'stride', name: 'Stride', color: '#cfd6de', perks: ['light', 'sneak', 'wind'] },
];
const PERK_LEVELS = [1, 5, 13]; // the level each perk along a branch opens at
const pct = v => Math.round(v * 100) + '%';

const treeCache = new Map();
/** The tree of a class: { nodes, byId, radius }. Node kinds: root, prop, tech (spell or perk). */
function skillTreeFor(cid) {
  if (treeCache.has(cid)) return treeCache.get(cid);
  const c = CL[cid],
    root = { id: 'root', kind: 'root', parent: null, kids: [], name: c.name, color: '#f0ede4', tier: 1 };
  const nodes = [root];
  const add = (parent, node) => {
    node.parent = parent;
    node.kids = [];
    parent.kids.push(node);
    nodes.push(node);
    return node;
  };
  /** Two property dots, then the technique. `n` counts the techniques of the branch, for the stat theme. */
  const chain = (parent, branch, n, tech) => {
    const theme = TREE_THEMES[branch.id] || ['hp'],
      stat = theme[n % theme.length],
      vals = (TREE().props || {})[stat] || [0, 0];
    let at = parent;
    for (let i = 0; i < 2; i++)
      at = add(at, {
        id: tech.id + ':' + i,
        kind: 'prop',
        stat,
        amt: vals[i] ?? vals[0],
        color: branch.color,
        branch: branch.id,
        tier: tech.tier,
      });
    return add(at, { ...tech, kind: 'tech', color: branch.color, branch: branch.id });
  };
  const casts = c.spells || c.clerical;
  if (casts) {
    const starters = new Set(startingSpells(c));
    for (const cat of MAGIC_CATEGORIES) {
      if (!cat.integrated || !(cat.clericOnly ? c.clerical : c.spells)) continue;
      const branch = { id: cat.id, color: cat.color };
      const ids = cat.spells.filter(id => SP[id]).sort((a, b) => spellTier(a) - spellTier(b) || (a < b ? -1 : 1));
      // starter spells are known from the start: free dots next to the class dot
      const byTier = [[]];
      for (const id of ids)
        if (starters.has(id))
          byTier[0].push(
            add(root, { id, kind: 'tech', spell: id, free: true, color: cat.color, branch: cat.id, tier: 1 })
          );
      // tier 1 hangs off the class dot; every later tier off the spells of the tier before it, spread evenly
      let parents = byTier[0].length ? byTier[0] : [root],
        n = 0;
      for (let t = 1; t <= 4; t++) {
        const tier = ids.filter(id => !starters.has(id) && spellTier(id) === t);
        if (!tier.length) continue;
        const dots = tier.map((id, i) =>
          chain(t > 1 ? parents[i % parents.length] : root, branch, n++, { id, spell: id, tier: t })
        );
        parents = t > 1 ? dots : [...byTier[0], ...dots];
      }
    }
  } else {
    for (const branch of TREE_PERK_BRANCHES) {
      let at = root;
      branch.perks.forEach((p, i) => {
        at = chain(at, branch, i, { id: 'perk_' + p, perk: p, tier: i * 2 + 1, level: PERK_LEVELS[i] });
      });
    }
  }
  const tree = { nodes, byId: new Map(nodes.map(n => [n.id, n])), radius: 0 };
  layoutTree(tree);
  treeCache.set(cid, tree);
  return tree;
}
/** Radial layout: every leaf gets an equal slice of the circle, every step out is one ring. */
function layoutTree(tree) {
  const STEP = 50;
  const leaves = n => (n.kids.length ? n.kids.reduce((s, k) => s + leaves(k), 0) : 1);
  const root = tree.nodes[0];
  const place = (n, a0, a1, depth) => {
    const a = (a0 + a1) / 2,
      r = depth ? 34 + depth * STEP : 0;
    n.x = Math.cos(a) * r;
    n.y = Math.sin(a) * r;
    tree.radius = Math.max(tree.radius, r);
    const total = leaves(n);
    let at = a0;
    for (const k of n.kids) {
      const w = ((a1 - a0) * leaves(k)) / total;
      place(k, at, at + w, depth + 1);
      at += w;
    }
  };
  place(root, -Math.PI / 2, Math.PI * 1.5, 0);
}

// ---------- owning dots ----------
const treeOwned = (m, n) =>
  n.kind === 'root' ||
  !!n.free ||
  !!(m.tree && m.tree[n.id]) ||
  // a subclass's extra starting spell counts as taken, so it never costs a point
  !!(n.spell && m.c && bonusSpell(m, n.spell));
/** The level a spell or perk dot opens at. */
const dotLevel = n => (n.spell ? spellLevel(n.spell) : n.level || 1);
/** Why `n` can't be bought now, or '' when it can. */
function treeBlocked(m, n) {
  if (treeOwned(m, n)) return 'Owned';
  if (!treeOwned(m, n.parent)) return 'Take the dot before it first';
  if (n.kind === 'tech' && m.level < dotLevel(n)) return 'Requires level ' + dotLevel(n);
  if ((m.treePts || 0) <= 0) return 'No tree points';
  return '';
}
/** What a property dot would still add to this member (0 once the stat's cap is reached). */
function treeGain(m, n) {
  const cap = (TREE().caps || {})[n.stat],
    have = (m.treeStats && m.treeStats[n.stat]) || 0;
  return cap === undefined ? n.amt : Math.max(0, Math.min(n.amt, +(cap - have).toFixed(4)));
}
function applyTreeStat(m, stat, v) {
  if (!v) return;
  if (stat === 'hp') {
    m.c.hp += v;
    m.maxhp += v;
    m.hp += v;
  } else if (stat === 'stamina') {
    m.c.stamina += v;
    m.sta += v;
  } else if (stat === 'mana') {
    m.c.mana += v;
    m.mana += v;
  } else if (stat === 'speed') m.c.speed += v;
  else m.mul[stat] += v;
}
function applyPerk(m, id) {
  const p = TREE_PERKS[id],
    v = (TREE().perks || {})[id] || 0;
  if (p.add) m.add[p.add] = (m.add[p.add] || 0) + v;
  else if (p.mul) m.mul[p.mul] = (m.mul[p.mul] || 0) + v;
  else applyTreeStat(m, p.stat, v);
}
function buyDot(m, n) {
  if (treeBlocked(m, n)) return false;
  m.treePts--;
  m.tree[n.id] = 1;
  if (n.kind === 'prop') {
    const v = treeGain(m, n);
    applyTreeStat(m, n.stat, v);
    m.treeStats[n.stat] = (m.treeStats[n.stat] || 0) + v;
  } else if (n.spell) {
    m.known[n.spell] = true;
    slotSpell(m, n.spell);
    if (m === ctrl) say(m, 'Learned ' + SP[n.spell].name, '#7fe3ff', 1.1);
  } else applyPerk(m, n.perk);
  return true;
}
/** Level-up: points for the tree. Companions spend them at once; you get the tree once things are quiet. */
function treeLevelUp(m, levels) {
  if (!usesTree() || m.classless || !(levels > 0)) return;
  m.treePts = (m.treePts || 0) + levels * (TREE().pointsPerLevel || 3);
  if (m.ai) autoSpendTree(m);
}
/** Companions walk toward the best technique they can still reach, one dot at a time. */
function autoSpendTree(m) {
  const tree = skillTreeFor(m.cid);
  for (let guard = 0; (m.treePts || 0) > 0 && guard < 80; guard++) {
    let best = null,
      score = -Infinity;
    for (const n of tree.nodes) {
      if (treeBlocked(m, n)) continue;
      // the technique this dot leads to; damage and healing first, then the lowest tier (cheapest to reach)
      let t = n;
      while (t.kind !== 'tech') t = t.kids[0];
      if (m.level < dotLevel(t)) continue;
      const s = t.spell ? SP[t.spell] : null;
      const v = t.tier * 100 + (s ? s.damage || s.heal || 0 : 0) + (n.kind === 'tech' ? 1000 : n.id.endsWith(':1'));
      if (v > score) {
        score = v;
        best = n;
      }
    }
    if (!best || !buyDot(m, best)) break;
  }
}

// ---------- the tree screen ----------
const treeView = { x: 0, y: 0, k: 1, cid: '', drag: null, hover: null };
/** The tree is on screen: the run stands still and clicks go to it. */
const treeOpen = () => skillsOpen && skillTab === 'tree' && usesTree() && !!ctrl;
function openTree() {
  skillsOpen = true;
  skillTab = 'tree';
  radial = null;
  orderMenu = null;
  memOpen = false;
  aiming = false;
  if (ctrl) ctrl.treeNew = false;
}
/** After a level-up, show the tree as soon as nothing is close and your hands are free. */
function updateTreePopup() {
  const m = ctrl;
  if (!usesTree() || !m || !m.treeNew || skillsOpen || godmode) return;
  if (invOpen || book || radial || memOpen || orderMenu || healRad || buildOn || dialogue || aiming) return;
  if (mouse.l || mouse.r || m.atk || m.hp <= 0) return;
  if (ents.some(e => e.hp > 0 && dist(e, m) < (TREE().quietRange || 9))) return;
  openTree();
}
function treeLayout() {
  const x = 16,
    y = 16,
    w = VW - 32,
    h = VH - 32;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 + 20 };
}
const treeAt = (L, n) => [L.cx + (n.x + treeView.x) * treeView.k, L.cy + (n.y + treeView.y) * treeView.k];
function treeNodeUnder(sx, sy) {
  const L = treeLayout();
  let best = null,
    bd = touchOn ? 26 : 14 * Math.max(1, treeView.k); // a finger is less exact
  for (const n of skillTreeFor(ctrl.cid).nodes) {
    const [x, y] = treeAt(L, n),
      d = Math.hypot(sx - x, sy - y);
    if (d < bd) {
      best = n;
      bd = d;
    }
  }
  return best;
}
const treeClose = L => ({ x: L.x + L.w - 112, y: L.y + 16, w: 96, h: 28 });
function treeClick(button) {
  const L = treeLayout(),
    b = treeClose(L),
    { sx, sy } = mouse;
  if (button === 2 || (sx >= b.x && sx < b.x + b.w && sy >= b.y && sy < b.y + b.h)) {
    skillsOpen = false;
    return;
  }
  if (abilitySwitchClick(b.x - 312, b.y)) return;
  const n = treeNodeUnder(sx, sy);
  if (!n) {
    mouse.l = true; // cleared by the mouseup handler, which ends the drag
    treeView.drag = { sx, sy };
    return;
  }
  const why = treeBlocked(ctrl, n);
  if (!why && buyDot(ctrl, n)) sfx('ui_click');
  else if (why !== 'Owned') {
    say(ctrl, why, '#8c8578', 0.7);
    sfx('ui_denied');
  }
}
function treeWheel(dy) {
  treeView.k = clamp(treeView.k * (dy > 0 ? 1 / 1.15 : 1.15), 0.4, 1.8);
}
/** Name and effect of a dot, for its label and tooltip. */
function treeInfo(m, n) {
  if (n.kind === 'root') return [n.name, ['Your tree starts here.']];
  if (n.spell) {
    const s = SP[n.spell],
      cost = s.manaPerTile
        ? s.manaPerTile + ' mana per tile'
        : s.manaPerSecond
          ? s.manaPerSecond + ' mana per second'
          : (s.mana || 0) + ' mana';
    return [
      s.name,
      [
        'Tier ' + n.tier + ' spell, from level ' + dotLevel(n),
        cost + (s.cooldown ? ', ' + s.cooldown + 's cooldown' : ''),
      ],
    ];
  }
  if (n.perk) return [TREE_PERKS[n.perk].name, [TREE_PERKS[n.perk].text((TREE().perks || {})[n.perk] || 0)]];
  const fmt = v =>
      '+' + (TREE_PCT.has(n.stat) ? +(v * 100).toFixed(1) + '%' : n.stat === 'hp' ? fmtNum(shown(v, m)) : v),
    cap = (TREE().caps || {})[n.stat],
    gain = treeOwned(m, n) ? n.amt : treeGain(m, n);
  return [
    TREE_STAT_NAME[n.stat] + ' ' + fmt(n.amt),
    [
      !gain ? 'Cap reached: adds nothing' : gain < n.amt ? 'Only ' + fmt(gain) + ' left under the cap' : 'Property dot',
      cap === undefined ? '' : 'The tree gives at most ' + fmt(cap),
    ],
  ];
}
function drawTree() {
  const m = ctrl,
    L = treeLayout(),
    tree = skillTreeFor(m.cid);
  if (treeView.cid !== m.cid) {
    // far enough out to see the whole tree, but never so far that the names go
    const fit = clamp((L.h / 2 - 110) / tree.radius, 0.75, 1);
    Object.assign(treeView, { x: 0, y: 0, k: fit, cid: m.cid, drag: null });
  }
  const k = treeView.k;
  if (treeView.drag) {
    if (!mouse.l) treeView.drag = null;
    else {
      const lim = tree.radius;
      treeView.x = clamp(treeView.x + (mouse.sx - treeView.drag.sx) / k, -lim, lim);
      treeView.y = clamp(treeView.y + (mouse.sy - treeView.drag.sy) / k, -lim, lim);
      treeView.drag = { sx: mouse.sx, sy: mouse.sy };
    }
  }
  const hover = treeView.drag ? null : treeNodeUnder(mouse.sx, mouse.sy);
  ctx.save();
  ctx.globalAlpha = 0.82;
  woodBackdrop();
  ctx.restore();
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.x + 2, L.y + 76, L.w - 4, L.h - 106);
  ctx.clip();
  for (const n of tree.nodes) {
    if (!n.parent) continue;
    const [ax, ay] = treeAt(L, n.parent),
      [bx, by] = treeAt(L, n),
      on = treeOwned(m, n);
    ctx.strokeStyle = on ? n.color : '#4b4843';
    ctx.lineWidth = (on ? 3 : 2) * Math.min(1, k);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  for (const n of tree.nodes) {
    const [x, y] = treeAt(L, n),
      own = treeOwned(m, n),
      can = !own && !treeBlocked(m, n);
    if (x < L.x - 60 || x > L.x + L.w + 60 || y < L.y || y > L.y + L.h) continue;
    ctx.fillStyle = own ? n.color : can ? '#f0ede4' : '#1b1916';
    ctx.strokeStyle = own || can ? '#f0ede4' : n.color;
    ctx.lineWidth = n === hover ? 3 : 1.5;
    ctx.beginPath();
    if (n.kind === 'prop') ctx.arc(x, y, (n === hover ? 8 : 6) * k, 0, Math.PI * 2);
    else {
      // techniques are diamonds, the class dot a bigger one
      const r = (n.kind === 'root' ? 17 : n === hover ? 13 : 11) * k;
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    if (n.kind !== 'prop' && k >= 0.75) {
      ctx.font = (n.kind === 'root' ? 'bold ' : '') + Math.round(11 * Math.min(1.3, k)) + 'px system-ui';
      const label = treeInfo(m, n)[0],
        ly = y + (n.kind === 'root' ? 30 : 23) * k;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#141311';
      ctx.strokeText(label, x, ly);
      ctx.fillStyle = own || can ? '#f0ede4' : '#8c8578';
      ctx.fillText(label, x, ly);
      // what a spell still above you is waiting for
      if (n.spell && !own && m.level < dotLevel(n)) {
        const wait = 'TIER ' + n.tier + ' · LV ' + dotLevel(n);
        ctx.font = Math.round(9 * Math.min(1.3, k * 1.2)) + 'px system-ui';
        ctx.strokeText(wait, x, ly + 13 * k);
        ctx.fillText(wait, x, ly + 13 * k);
      }
    }
  }
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0ede4';
  ctx.font = uiDisplay(26);
  ctx.fillText('SKILL TREE: ' + m.c.name.toUpperCase(), L.x + 20, L.y + 34);
  ctx.font = 'bold 13px system-ui';
  ctx.fillText('LEVEL ' + m.level + '   TREE POINTS ' + (m.treePts || 0), L.x + 20, L.y + 58);
  const b = treeClose(L),
    bon = mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
  drawAbilitySwitch(b.x - 312, b.y);
  ctx.textAlign = 'center';
  if (!touchOn) {
    drawUiTile(b.x, b.y, b.w, b.h, { on: bon });
    ctx.fillStyle = uiTileInk({ on: bon });
    ctx.font = 'bold 12px system-ui';
    ctx.fillText('CLOSE', b.x + b.w / 2, b.y + 18);
  }
  ctx.fillStyle = '#bfbcb6';
  ctx.font = '12px system-ui';
  ctx.fillText(
    touchWords(
      'Click a lit dot to take it (1 point)   drag: move   wheel: zoom   ' +
        keyName(KB.skills) +
        ' or right click: close' +
        (party.length > 1 ? '   ' + keyName(KB.switchChar) + ': next member' : '')
    ),
    L.x + L.w / 2,
    L.y + L.h - 12
  );
  if (hover) {
    const [title, lines] = treeInfo(m, hover),
      why = treeBlocked(m, hover),
      text = lines.filter(Boolean).concat(why === 'Owned' ? 'Taken' : why || touchWords('Click to take (1 point)'));
    ctx.font = '12px system-ui';
    const w = Math.max(190, ...text.map(t => ctx.measureText(t).width + 24)),
      h = 36 + text.length * 17,
      x = mouse.sx + 18 + w > VW ? mouse.sx - w - 18 : mouse.sx + 18,
      y = Math.min(VH - h - 8, mouse.sy + 12);
    drawSlate(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = hover.color;
    ctx.fillRect(x, y, 4, h);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 13px system-ui';
    ctx.fillText(title, x + 14, y + 20);
    ctx.font = '12px system-ui';
    ctx.fillStyle = '#d8d4c8';
    text.forEach((t, i) => ctx.fillText(t, x + 14, y + 40 + i * 17));
  }
  ctx.textAlign = 'left';
}
