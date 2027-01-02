// The levels screen (U): Perks, and Paths with a caster's spells below them. Rows on the left, the selected one
// explained in one panel, where it is also bought. What a point buys: js/50-skilltree.js. Looks and words of the
// paths: `levels.paths` in data/defaults.json, their skills in data/skills.json.
let skillsSel = ''; // id of the selected row
let skillsScroll = 0;

/** Icon and words of the upgrades every class shares, by stat. `v` is one rank, ready to read. */
const GENERAL_PERKS = {
  hp: ['heart', v => '+' + v + ' health.'],
  stamina: ['bolt', v => '+' + v + ' stamina.'],
  armor: ['shield', v => 'You take ' + v + ' less damage.'],
  speed: ['boot', v => '+' + v + ' tiles per second.'],
  damage: ['sword', v => '+' + v + ' weapon damage.'],
  mana: ['drop', v => '+' + v + ' mana.'],
  manaRegen: ['cycle', v => 'Mana comes back ' + v + ' faster.'],
  manaCost: ['star', v => 'Spells cost ' + v + ' less mana.'],
  manaIdle: ['moon', v => 'Mana comes back ' + v + ' faster once you have not cast for 3 seconds.'],
  manaOnKill: ['skull', v => 'Your kills return ' + v + ' mana.'],
  ink: ['quill', v => '+' + v + ' ink.'],
  overchannel: [
    'burst',
    () => 'Out of mana, spells cost ' + (LV.overchannelHpPerMana || 2) + ' health per missing mana.',
  ],
  execute: ['axe', v => '+' + v + ' damage to foes below 30% health.'],
  sprintSave: ['wind', v => 'Sprinting costs ' + v + ' less stamina.'],
  crouchSpeed: ['boot', v => 'You move ' + v + ' faster while crouched.'],
  crouchArmor: ['wall', v => 'Crouching gives ' + v + ' more armour.'],
  staminaRegen: ['cycle', v => '+' + v + ' stamina per second.'],
};
const GENERAL_SHARES = ['sprintSave', 'crouchSpeed', 'crouchArmor']; // written as fractions in the data
const SCHOOL_ICON = { fire: 'flame', water: 'drop', air: 'wind', earth: 'stone', clerical: 'cross' };

function perkSectionTab(id) {
  return perkSection(id === 'paths' && castsSpells(ctrl) ? (hasPaths(ctrl) ? 'spells' : 'spellsOnly') : id);
}
function skillTabIds() {
  return ctrl && (hasPaths(ctrl) || castsSpells(ctrl)) ? ['perks', 'paths'] : ['perks'];
}
function normalizeSkillTab() {
  if (!skillTabIds().includes(skillTab)) skillTab = 'perks';
}
function resetSkillsNav() {
  skillsSel = '';
  skillsScroll = 0;
}
const skillsHot = r => mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h;
const count = (n, what) => n + ' ' + what + (n === 1 ? '' : 's');

// ---------- what can be bought ----------
/** @returns {{ state: 'owned' | 'available' | 'locked', why: string }} */
function skillsEntryState(m, id, max, level) {
  if ((m.ranks[id] || 0) >= max) return { state: 'owned', why: 'Every rank taken' };
  if (m.level < level) return { state: 'locked', why: 'Opens at level ' + level };
  if (m.points <= 0) return { state: 'locked', why: 'No perk points left' };
  return { state: 'available', why: 'Ready to take' };
}
/** @returns {{ state: 'owned' | 'available' | 'locked', why: string }} */
function skillsNodeState(m, tree, n) {
  if (treeNodeOwned(m, n)) return { state: 'owned', why: 'Learned' };
  if (treeNodeSoon(n) || treeNodeIsPlaceholder(n)) return { state: 'locked', why: 'Not ready yet' };
  if (m.level < (n.level || 1)) return { state: 'locked', why: 'Opens at level ' + (n.level || 1) };
  const before = treeParents(tree, n).find(p => !treeNodeOwned(m, p));
  if (before) return { state: 'locked', why: 'Learn ' + skillsNodeTitle(before) + ' first' };
  if (!(m.pathPts > 0)) return { state: 'locked', why: 'No path points left' };
  return { state: 'available', why: 'Ready to learn' };
}
function skillsSpellState(m, n) {
  if (usesTree()) {
    const why = treeBlocked(m, n);
    return { state: treeOwned(m, n) ? 'owned' : why ? 'locked' : 'available', why: why || 'Ready to learn' };
  }
  if (m.known[n.spell]) return { state: 'owned', why: 'Learned' };
  const level = dotLevel(n);
  return { state: 'locked', why: 'Learned from scrolls' + (level > 1 ? ', from level ' + level : '') };
}
const skillsNodeTitle = n => n.name || String(n.entry || '').split('\n')[0] || 'Skill ' + n.id;
/** A node's entry split up: is it an ability, on which key, and what it does. */
function skillsNodeText(n) {
  const hit = String(n.entry || '').match(/^(Passive|Ability)\s*(?:\[(\w)\])?:\s*(?:[^—]*—\s*)?([\s\S]*)$/i);
  if (!hit) return { active: false, key: '', text: n.entry || '' };
  const key = { Y: KB.pathAbility, Q: KB.ultimate, E: KB.ability }[(hit[2] || '').toUpperCase()] || KB.execution;
  return { active: /ability/i.test(hit[1]), key: keyName(key), text: hit[3] };
}

// ---------- rows ----------
function perkEntries(m) {
  const own = classPerks(m).map(pk => ({
    id: traitRankKey(pk.id),
    kind: 'perk',
    ref: pk,
    name: pk.name,
    icon: pk.icon,
    text: pk.desc || '',
    max: pk.max,
    level: pk.level || 1,
  }));
  const shared = generalSkills(m).map(sk => {
    const [icon, words] = GENERAL_PERKS[sk.stat] || ['star', v => '+' + v + '.'],
      v = sk.pct
        ? sk.amt + '%'
        : GENERAL_SHARES.includes(sk.stat)
          ? Math.round(sk.amt * 100) + '%'
          : sk.stat === 'hp'
            ? fmtNum(shown(sk.amt, m))
            : sk.amt;
    return {
      id: sk.id,
      kind: 'general',
      ref: sk,
      name: SKILL_NAME[sk.stat] || sk.stat,
      icon,
      text: words(v) + (sk.max > 1 ? ' Every rank adds this much.' : ''),
      max: sk.max,
      level: sk.level,
    };
  });
  for (const e of [...own, ...shared])
    Object.assign(e, skillsEntryState(m, e.id, e.max, e.level), { rank: m.ranks[e.id] || 0 });
  return [own, shared];
}
/**
 * Put a column's entries in order and in lanes: `from` is the entry one comes after. The longest line runs straight
 * down lane 0; a side branch gets lane 1.
 */
function laneRows(entries) {
  const kids = e => entries.filter(o => o.from === e.id),
    depth = e => 1 + Math.max(0, ...kids(e).map(depth)),
    out = [];
  const visit = (e, lane, into) => {
    e.lane = lane;
    into.push(e);
    kids(e)
      .sort((a, b) => depth(b) - depth(a) || a.level - b.level)
      .forEach((k, i) => visit(k, i ? 1 : lane, into));
  };
  for (const e of entries.filter(o => !entries.some(p => p.id === o.from))) {
    const line = [];
    visit(e, 0, line);
    out.push(...line.sort((a, b) => a.level - b.level));
  }
  return out;
}
/** The class's paths: a column each, with its skills. */
function pathColumns(m) {
  const tree = hasPaths(m) && classSkillTree(treeClass(m));
  if (!tree) return [];
  return classPaths(m).map(path => ({
    ...path,
    entries: laneRows(
      tree.nodes
        .filter(n => String(n.key || '').startsWith(path.id + '.'))
        .map(n => {
          const from = treeParents(tree, n)[0],
            { active, key, text } = skillsNodeText(n);
          return {
            id: treeRankKey(n.id),
            from: from && treeRankKey(from.id),
            kind: 'skill',
            ref: n,
            name: skillsNodeTitle(n),
            icon: n.icon,
            color: path.color,
            level: n.level || 1,
            active,
            key,
            text,
            of: path.name + ' path',
            ...skillsNodeState(m, tree, n),
          };
        })
    ),
  }));
}
/** A caster's spells: a column for each school. */
function spellColumns(m) {
  if (!castsSpells(m)) return [];
  const { nodes } = skillTreeFor(m.cid, m.subclass);
  return MAGIC_CATEGORIES.filter(cat => nodes.some(n => n.branch === cat.id)).map(cat => {
    const list = catSpells(m, cat);
    return {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      icon: SCHOOL_ICON[cat.id],
      purpose: '',
      entries: laneRows(
        nodes
          .filter(n => n.branch === cat.id && list.includes(n.spell))
          .map(n => {
            const s = SP[n.spell],
              seen = spellDiscovered(m, n.spell),
              cost = s.manaPerTile
                ? s.manaPerTile + ' mana per tile'
                : s.manaPerSecond
                  ? s.manaPerSecond + ' mana per second'
                  : (s.mana || 0) + ' mana';
            return {
              id: 'spell:' + n.id,
              from: n.parent.spell && 'spell:' + n.parent.id,
              kind: 'spell',
              ref: n,
              name: seen ? s.name : 'Undiscovered',
              icon: SCHOOL_ICON[cat.id],
              color: cat.color,
              level: dotLevel(n),
              text: seen
                ? [
                    s.desc || '',
                    !s.mana && !s.manaPerSecond && !s.manaPerTile
                      ? 'Free fallback' + (s.cooldown ? ', ' + s.cooldown + ' s cooldown.' : '.')
                      : 'Costs ' + cost + (s.cooldown ? ', ' + s.cooldown + ' s cooldown.' : '.'),
                    s.maxBurst ? 'Up to ' + s.maxBurst + ' s burst.' : '',
                    s.maxTiles ? 'Up to ' + s.maxTiles + ' tiles.' : '',
                    s.damage ? fmtNum(shown(s.damage, m)) + ' damage.' : '',
                    s.killPierce ? 'Flies on through anything its hit kills.' : '',
                    s.piercePerTier
                      ? 'Passes through enemies as your power grows: 2 hit from level 8, 4 from level 15, each for 25% less than the one before.'
                      : '',
                    s.heal ? 'Heals ' + fmtNum(shown(s.heal, m)) + '.' : '',
                    s.healPerSecond && s.healPerLevel
                      ? 'Heals ' + s.healPerSecond + ' + ' + s.healPerLevel + '/lv per s.'
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                : 'A spell you have not come across yet.',
              of: cat.name + (s.special ? ' special' : ' spell') + ', tier ' + n.tier,
              ...skillsSpellState(m, n),
            };
          })
      ),
    };
  });
}

// ---------- layout ----------
/** Where the touch buttons in the corner end, on the canvas. */
function skillsButtonsEnd() {
  const r = touchButtons.close.node.getBoundingClientRect();
  return r.height ? (r.bottom * VH) / innerHeight + 6 : 78;
}
function skillLayout() {
  const m = ctrl,
    phone = VW < 720,
    low = VH < 560,
    w = Math.min(1120, VW - 12),
    h = Math.min(castsSpells(m) ? 700 : 600, VH - 12),
    x = Math.round((VW - w) / 2),
    y = Math.round((VH - h) / 2),
    side = w >= 700,
    pad = phone ? 12 : 18,
    head = low ? 52 : phone ? 122 : 92,
    foot = 30,
    // on a phone the round buttons for Close and Next member lie over the corner
    under = touchOn ? Math.max(0, skillsButtonsEnd() - y - head) : 0,
    detailW = side ? Math.min(290, Math.round(w * 0.33)) : w - pad * 2,
    detailH = side ? h - head - foot - under : 176;
  const body = {
    x: x + pad,
    y: y + head,
    w: side ? w - detailW - pad * 3 : w - pad * 2,
    h: side ? h - head - foot : h - head - foot - detailH - 8,
  };
  const L = {
    x,
    y,
    w,
    h,
    phone,
    low,
    side,
    pad,
    body,
    foot,
    detail: {
      x: side ? x + w - detailW - pad : x + pad,
      y: side ? body.y + under : body.y + body.h + 8,
      w: detailW,
      h: detailH,
    },
    rows: /** @type {any[]} */ ([]),
    heads: /** @type {any[]} */ ([]),
    lines: /** @type {any[]} */ ([]),
    tall: 0,
  };
  const top = body.y - skillsScroll;
  let at = 0;
  // room to breathe where there is any
  const skillH = VH > 700 ? 50 : 44;
  if (skillTab === 'paths') {
    const paths = pathColumns(m),
      spells = spellColumns(m),
      root = paths.length && classSkillTree(treeClass(m)).nodes.find(n => n.free);
    const block = (cols, most) => {
      // as many columns side by side as keep every name whole
      const gap = 14,
        width = n => (body.w - gap * (n - 1)) / n;
      ctx.font = uiText(13, true);
      const need = Math.max(
        ...cols.map(c => {
          const lanes = c.entries.some(e => e.lane) ? 2 : 1;
          return 36 + (lanes - 1) * 28 + Math.max(0, ...c.entries.map(e => ctx.measureText(e.name).width));
        })
      );
      let n = Math.max(1, Math.min(cols.length, most, Math.floor(body.w / 168)));
      while (n > 1 && width(n) < need) n--;
      const cw = width(n);
      for (let i = 0; i < cols.length; i += n) {
        let deep = 0;
        cols.slice(i, i + n).forEach((c, k) => {
          const cx = body.x + k * (cw + gap),
            headH = c.purpose ? 48 : 30;
          L.heads.push({ ...c, x: cx, y: top + at, w: cw, h: headH });
          const lanes = c.entries.some(e => e.lane) ? 2 : 1;
          c.entries.forEach((e, j) => {
            L.rows.push({ ...e, lanes, x: cx, y: top + at + headH + 6 + j * skillH, w: cw, h: skillH });
          });
          deep = Math.max(deep, headH + 6 + c.entries.length * skillH);
        });
        at += deep + 14;
      }
    };
    if (root) {
      L.lines.push({ kind: 'root', y: top + at, name: skillsNodeTitle(root), text: root.entry || '' });
      at += 40;
    }
    if (paths.length) block(paths, 3);
    if (spells.length) {
      if (paths.length) {
        L.lines.push({ kind: 'title', y: top + at, name: 'Spells' });
        at += 34;
      }
      block(spells, 5);
    }
  } else {
    const n = body.w >= 520 ? 2 : 1,
      gap = 20,
      cw = (body.w - gap * (n - 1)) / n,
      rowH = touchOn || phone || VH > 700 ? 44 : 38;
    perkEntries(m).forEach((list, part) => {
      if (part && L.rows.length) {
        L.lines.push({ kind: 'rule', y: top + at + 7 });
        at += 15;
      }
      list.forEach((e, i) =>
        L.rows.push({
          ...e,
          x: body.x + (i % n) * (cw + gap),
          y: top + at + Math.floor(i / n) * rowH,
          w: cw,
          h: rowH,
        })
      );
      at += Math.ceil(list.length / n) * rowH;
    });
  }
  L.tall = at;
  return L;
}
/** The rows on the screen now (also what a finger can touch). */
const skillNodes = () => skillLayout().rows;
function skillsScrollBy(dy) {
  const L = skillLayout();
  skillsScroll = clamp(skillsScroll + dy, 0, Math.max(0, L.tall - L.body.h));
}
function skillCloseBtn(L) {
  return { x: L.x + L.w - L.pad - 80, y: L.y + 12, w: 80, h: 28 };
}
function skillsTabsLayout(L) {
  const ids = skillTabIds(),
    w = L.phone ? (L.w - L.pad * 2 - 8) / 2 : 170,
    x = L.low ? L.x + 250 : L.x + L.pad,
    y = L.y + (L.low ? 12 : L.phone ? 78 : 52);
  return ids.map((id, i) => ({ id, x: x + i * (w + 8), y, w, h: 30 }));
}
/** The row the panel explains: the one picked, else the first that can be bought. */
function skillsTarget(L) {
  return L.rows.find(r => r.id === skillsSel) || L.rows.find(r => r.state === 'available') || L.rows[0] || null;
}
/** The button under the explanation: what it says and does, or null. */
function skillsAction(m, r) {
  if (!r) return null;
  if (r.state === 'available')
    return r.kind === 'skill'
      ? { text: 'LEARN · 1 PATH POINT', run: () => spendPoint(m, 'skill', r.ref.id) }
      : r.kind === 'spell'
        ? { text: 'LEARN · 1 SPELL POINT', run: () => spendPoint(m, 'spell', r.ref.id) }
        : { text: 'TAKE · 1 PERK POINT', run: () => spendPoint(m, r.kind, r.ref.id) };
  const ability = r.kind === 'skill' && r.state === 'owned' && treeNodeAbility(r.ref);
  const late = ability && !!PATH_ABILITIES[ability];
  if (ability && (late ? pathCapstone(m) : pathAbilityOf(m)) !== ability)
    return {
      text: 'PUT ON ' + keyName(KB.pathAbility),
      run: () => spendPoint(m, 'equip', ability),
    };
  return null;
}
function skillsActionRect(L) {
  const D = L.detail;
  return { x: D.x + 14, y: D.y + D.h - 44, w: D.w - 28, h: 32 };
}
function skillsAct() {
  const action = skillsAction(ctrl, skillsTarget(skillLayout()));
  sfx(action && action.run() ? 'ui_click' : 'ui_denied');
}

// ---------- drawing ----------
function drawSkills() {
  if (!skillsOpen || !ctrl) return;
  normalizeSkillTab();
  skillsScrollBy(0); // the window may have changed
  const m = ctrl,
    L = skillLayout(),
    B = L.body,
    picked = skillsTarget(L);
  ctx.save();
  ctx.globalAlpha = 0.82;
  woodBackdrop();
  ctx.restore();
  drawArchPanel(L.x, L.y, L.w, L.h);
  drawSkillsHead(m, L);
  ctx.save();
  ctx.beginPath();
  ctx.rect(B.x - 6, B.y, B.w + 12, B.h);
  ctx.clip();
  for (const r of L.rows)
    if (r === picked || (skillsHot(r) && skillsHot(B))) {
      ctx.fillStyle = r === picked ? UI.lift : UI.raised;
      ctx.fillRect(r.x - 4, r.y + 1, r.w + 8, r.h - 2);
    }
  for (const line of L.lines) drawSkillsLine(L, line);
  for (const h of L.heads) drawPathHead(h);
  for (const r of L.rows) if (r.lanes) drawSkillLink(L, r);
  for (const r of L.rows) {
    if (r.y > B.y + B.h || r.y + r.h < B.y) continue;
    if (r.lanes) drawSkillRow(r);
    else drawPerkRow(r);
  }
  ctx.restore();
  if (L.tall > B.h) {
    const bar = (B.h * B.h) / L.tall;
    ctx.fillStyle = UI.line;
    ctx.fillRect(B.x + B.w + 5, B.y, 3, B.h);
    ctx.fillStyle = UI.bright;
    ctx.fillRect(B.x + B.w + 5, B.y + ((B.h - bar) * skillsScroll) / (L.tall - B.h), 3, bar);
  }
  drawSkillsDetail(m, L, picked);
  const y = L.y + L.h - 11;
  if (classAbilities(m).length > 1) drawAbilitySwitch(L.x + L.w - L.pad - SWITCH_W, y - 16);
  if (!touchOn && !L.low) {
    ctx.fillStyle = UI.dim;
    ctx.font = uiText(11);
    ctx.textAlign = 'left';
    ctx.fillText(
      'Arrows: choose   Enter: take   ' +
        (skillTabIds().length > 1 ? 'Tab: other page   ' : '') +
        keyName(KB.skills) +
        ': close' +
        (party.length > 1 ? '   ' + keyName(KB.switchChar) + ': next member' : ''),
      L.x + L.pad,
      y,
      L.w - L.pad * 2 - (classAbilities(m).length > 1 ? SWITCH_W + 20 : 0)
    );
  }
  ctx.textAlign = 'left';
}
function drawSkillsHead(m, L) {
  const left = L.x + L.pad;
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(L.low ? 20 : 26);
  const name = m.c.name + ', level ' + m.level;
  ctx.fillText(name, left, L.y + 34, L.low ? 220 : L.w - 200);
  const kinds = [];
  if (hasPaths(m)) kinds.push([m.pathPts || 0, 'path point']);
  kinds.push([m.points || 0, 'perk point']);
  if (castsSpells(m) && usesTree()) kinds.push([m.treePts || 0, 'spell point']);
  // the points: right of the pages, or on a line of their own where there is no room
  const inline = !L.phone && !touchOn;
  let x = inline ? L.x + L.w - L.pad - (L.low ? 92 : 0) : left;
  const y = inline ? L.y + (L.low ? 32 : 72) : L.phone ? L.y + 60 : L.y + L.h - 10;
  ctx.textAlign = inline ? 'right' : 'left';
  for (const [n, what] of inline ? kinds.reverse() : kinds) {
    const text = count(n, what);
    ctx.font = uiText(L.low ? 12 : 14, n > 0);
    ctx.fillStyle = n > 0 ? UI.paper : UI.dim;
    ctx.fillText(text, x, y);
    x += (inline ? -1 : 1) * (ctx.measureText(text).width + (L.low ? 12 : 20));
  }
  if (!touchOn) {
    const close = skillCloseBtn(L),
      on = skillsHot(close);
    drawUiTile(close.x, close.y, close.w, close.h, { on });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = uiText(12, true);
    ctx.fillText('CLOSE', close.x + close.w / 2, close.y + 18);
  }
  ctx.textAlign = 'center';
  for (const t of skillsTabsLayout(L)) {
    const on = skillTab === t.id;
    if (on || skillsHot(t)) {
      ctx.fillStyle = on ? UI.paper : UI.edge;
      ctx.fillRect(t.x, t.y + t.h - 3, t.w, 2);
    }
    ctx.fillStyle = on ? UI.paper : UI.muted;
    ctx.font = uiText(14, true);
    ctx.fillText(perkSectionTab(t.id).title, t.x + t.w / 2, t.y + 19, t.w);
  }
  ctx.textAlign = 'left';
}
function drawSkillsLine(L, line) {
  const B = L.body;
  ctx.textAlign = 'left';
  if (line.kind === 'root') {
    drawSkillIcon('star', B.x + 11, line.y + 14, 17, UI.paper);
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(13, true);
    ctx.fillText(line.name, B.x + 28, line.y + 19);
    const x = B.x + 40 + ctx.measureText(line.name).width;
    ctx.fillStyle = UI.muted;
    ctx.font = uiText(12);
    ctx.fillText(L.phone ? 'Yours from the start.' : line.text, x, line.y + 19, B.x + B.w - x);
    return;
  }
  if (line.kind === 'title') {
    ctx.fillStyle = UI.paper;
    ctx.font = uiDisplay(20);
    ctx.fillText(line.name, B.x, line.y + 20);
    if (!usesTree()) {
      const x = B.x + 12 + ctx.measureText(line.name).width;
      ctx.fillStyle = UI.muted;
      ctx.font = uiText(12);
      ctx.fillText('Learned from scrolls.', x, line.y + 19);
    }
  }
  ctx.fillStyle = UI.line;
  ctx.fillRect(B.x, line.y + (line.kind === 'title' ? 27 : 0), B.w, 1);
}
function drawPathHead(h) {
  drawSkillIcon(h.icon, h.x + 11, h.y + 12, 20, h.color);
  ctx.textAlign = 'left';
  ctx.fillStyle = h.color;
  ctx.font = uiText(15, true);
  ctx.fillText(h.name, h.x + 28, h.y + 17, h.w - 28);
  if (h.purpose) {
    ctx.fillStyle = UI.muted;
    ctx.font = uiText(12);
    ctx.fillText(h.purpose, h.x, h.y + 37, h.w);
  }
  ctx.fillStyle = h.color;
  ctx.fillRect(h.x, h.y + h.h - 2, h.w, 2);
}
const laneX = r => r.x + 15 + (r.lane || 0) * 28;
/** The line from the skill this one comes after. */
function drawSkillLink(L, r) {
  const from = r.from && L.rows.find(o => o.id === r.from);
  if (!from) return;
  const x = laneX(r),
    x0 = laneX(from),
    y0 = from.y + from.h / 2;
  ctx.strokeStyle = from.state === 'owned' ? r.color : UI.edge;
  ctx.lineWidth = from.state === 'owned' ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x, y0);
  ctx.lineTo(x, r.y + r.h / 2);
  ctx.stroke();
}
/** The spell a row of the tree teaches, once it has been come across; else ''. */
const rowSpell = r => (r.kind === 'spell' && r.name !== 'Undiscovered' ? r.ref.spell : '');
function drawSkillRow(r) {
  const x = laneX(r),
    y = r.y + r.h / 2,
    own = r.state === 'owned',
    can = r.state === 'available',
    text = r.x + 36 + (r.lanes - 1) * 28;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  const spell = rowSpell(r);
  ctx.fillStyle = own && !spell ? r.color : UI.face;
  ctx.fill();
  ctx.strokeStyle = own && spell ? r.color : own || can ? UI.paper : UI.edge;
  ctx.lineWidth = can || (own && spell) ? 2 : 1;
  ctx.stroke();
  if (spell) drawSpellIcon(spell, x, y, 20, !own && !can);
  else drawSkillIcon(r.icon, x, y, 16, own ? UI.ink : can ? UI.paper : UI.muted);
  ctx.textAlign = 'left';
  ctx.fillStyle = own || can ? UI.paper : UI.muted;
  ctx.font = uiText(13, own || can);
  ctx.fillText(r.name, text, y - 1, r.x + r.w - text);
  ctx.fillStyle = can ? UI.paper : UI.muted;
  ctx.font = uiText(11);
  ctx.fillText('Level ' + r.level + (r.active ? ' · ability' : ''), text, y + 14, r.x + r.w - text);
}
function drawPerkRow(r) {
  const y = r.y + r.h / 2,
    on = r.rank > 0 || r.state === 'available',
    ink = on ? UI.paper : UI.muted;
  drawSkillIcon(r.icon, r.x + 12, y, 19, ink);
  ctx.textAlign = 'left';
  ctx.font = uiText(14, r.rank > 0);
  ctx.fillStyle = ink;
  const dots = r.x + r.w - 6 - (r.max - 1) * 13;
  ctx.fillText(r.name, r.x + 32, y + 5, dots - r.x - 44);
  for (let i = 0; i < r.max; i++) {
    ctx.beginPath();
    ctx.arc(dots + i * 13, y, 4, 0, Math.PI * 2);
    if (i < r.rank) {
      ctx.fillStyle = UI.on;
      ctx.fill();
    } else {
      ctx.strokeStyle = on ? UI.bright : UI.edge;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
}
function drawSkillsDetail(m, L, r) {
  const D = L.detail,
    x = D.x + 14,
    w = D.w - 28;
  ctx.fillStyle = UI.face;
  ctx.fillRect(D.x, D.y, D.w, D.h);
  ctx.fillStyle = (r && r.color) || UI.edge;
  ctx.fillRect(D.x, D.y, D.w, 2);
  if (!r) return;
  const tight = !L.side || L.low;
  let y = D.y + (tight ? 28 : 36);
  if (rowSpell(r)) drawSpellIcon(rowSpell(r), x + 12, y - 6, 28);
  else drawSkillIcon(r.icon, x + 12, y - 6, 26, r.color || UI.paper);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(tight ? 19 : 22);
  ctx.fillText(r.name, x + 34, y, w - 34);
  y += tight ? 20 : 28;
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(12);
  ctx.fillText(
    r.of
      ? r.of + ', level ' + r.level + (r.active ? '. Ability on ' + r.key : r.kind === 'skill' ? '. Always on' : '')
      : 'Rank ' + r.rank + ' of ' + r.max + (r.level > 1 ? ', from level ' + r.level : ''),
    x,
    y,
    w
  );
  y += tight ? 19 : 26;
  ctx.fillStyle = UI.text;
  ctx.font = uiText(tight ? 13 : 14);
  for (const line of wrapText(r.text, w)) {
    ctx.fillText(line, x, y);
    y += tight ? 17 : 20;
  }
  const action = skillsAction(m, r),
    b = skillsActionRect(L);
  if (typeof drawCodexSkillCard === 'function' && r) {
    const cardH = 92;
    const box = { x, y: b.y - cardH - 8, w, h: cardH };
    if (box.y > y + 8) drawCodexSkillCard(m, box, r);
  }
  ctx.font = uiText(12, true);
  if (action) {
    const on = skillsHot(b);
    drawUiTile(b.x, b.y, b.w, b.h, { on, cur: true });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on });
    ctx.fillText(action.text, b.x + b.w / 2, b.y + 21, b.w - 8);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = r.state === 'owned' ? UI.paper : UI.muted;
    ctx.fillText(r.why, x, b.y + 21, w);
  }
}

// ---------- input ----------
function skillClick(button) {
  const L = skillLayout();
  if (button === 2 || !skillsHot(L) || (!touchOn && skillsHot(skillCloseBtn(L)))) {
    skillsOpen = false;
    sfx('ui_click');
    return;
  }
  if (button !== 0) return;
  const tab = skillsTabsLayout(L).find(skillsHot);
  if (tab) {
    if (tab.id !== skillTab) resetSkillsNav();
    skillTab = tab.id;
    sfx('ui_click');
    return;
  }
  if (abilitySwitchClick(L.x + L.w - L.pad - SWITCH_W, L.y + L.h - 27)) return;
  if (skillsHot(L.detail)) {
    if (skillsHot(skillsActionRect(L)) && skillsAction(ctrl, skillsTarget(L))) {
      skillsSel = skillsTarget(L).id; // stay on it once it is bought
      skillsAct();
      return;
    }
    if (skillCardBeginHold()) return;
    return;
  }
  const r = skillsHot(L.body) && L.rows.find(skillsHot);
  if (!r) return;
  skillsSel = r.id;
  sfx('ui_click');
}
let skillCardHoldT = 0;
function skillCardBeginHold() {
  if (skillCardHoldT) {
    clearTimeout(skillCardHoldT);
    skillCardHoldT = 0;
  }
  const L = skillLayout();
  if (!skillsHot(L.detail) || skillsHot(skillsActionRect(L))) return false;
  const r = skillsTarget(L);
  const a = typeof attackForSkill === 'function' && attackForSkill(r);
  if (!a) return false;
  skillCardHoldT = setTimeout(() => {
    skillCardHoldT = 0;
    if (typeof codexPreviewOpen === 'function') {
      skillsOpen = false;
      codexPreviewOpen(a);
    }
  }, 400);
  return true;
}
function skillCardEndHold() {
  if (!skillCardHoldT) return false;
  clearTimeout(skillCardHoldT);
  skillCardHoldT = 0;
  if (typeof cycleCodexPreset === 'function') {
    cycleCodexPreset(1);
    sfx('ui_click');
  }
  return true;
}

/** Arrows choose, Enter takes, Tab turns the page. True when the key was for this screen. */
function skillsNavKey(k, e) {
  k = k.toLowerCase();
  if (k === 'tab') {
    e.preventDefault();
    const tabs = skillTabIds();
    skillTab = tabs[(tabs.indexOf(skillTab) + 1) % tabs.length];
    resetSkillsNav();
    sfx('ui_click');
    return true;
  }
  if (k === 'enter') {
    const r = skillsTarget(skillLayout());
    if (r) skillsSel = r.id;
    if (!e.repeat) skillsAct();
    return true;
  }
  if ((k === '[' || k === ']') && typeof cycleCodexPreset === 'function') {
    cycleCodexPreset(k === ']' ? 1 : -1);
    sfx('ui_click');
    return true;
  }
  if (k === 'p' && typeof attackForSkill === 'function' && typeof codexPreviewOpen === 'function') {
    const a = attackForSkill(skillsTarget(skillLayout()));
    if (a) {
      skillsOpen = false;
      codexPreviewOpen(a);
    }
    return true;
  }
  const way = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
  if (!way) return false;
  e.preventDefault();
  const L = skillLayout(),
    from = skillsTarget(L);
  if (!from) return true;
  // the nearest row that way; straying sideways counts for more
  let best = null,
    least = 1e9;
  for (const r of L.rows) {
    const dx = r.x - from.x,
      dy = r.y - from.y,
      along = dx * way[0] + dy * way[1],
      off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
    if (along > 4 && along + off * 3 < least) {
      least = along + off * 3;
      best = r;
    }
  }
  if (best) {
    skillsSel = best.id;
    const B = L.body;
    if (best.y < B.y + 50) skillsScrollBy(best.y - B.y - 50);
    else if (best.y + best.h > B.y + B.h) skillsScrollBy(best.y + best.h - B.y - B.h);
  }
  return true;
}
