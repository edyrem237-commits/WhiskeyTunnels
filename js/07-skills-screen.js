// Unified levels screen (U): class perks, general perks, and skill tree in one layout.
let skillsTreePaneMode = 'paths'; // 'paths' | 'dots' when both class tree and dot tree exist
let skillsNavIdx = 0;
let skillsHoverIdx = -1;
/** @type {{ kind: string, ref: any, cost: number, label: string } | null} */
let skillsConfirm = null;

const SKILLS_KNIGHT_PATHS = [
  { id: 'warden', label: 'Warden', cx: 0.5 },
  { id: 'vanguard', label: 'Vanguard', cx: 0.12 },
  { id: 'duelist', label: 'Duelist', cx: 0.88 },
];
const SKILLS_RANGER_PATHS = [
  { id: 'volley', label: 'Volley', cx: 0.12 },
  { id: 'warden', label: 'Warden', cx: 0.5 },
  { id: 'deadeye', label: 'Deadeye', cx: 0.88 },
];
const knightPathOf = id => (id >= 30 ? 'duelist' : id >= 20 ? 'vanguard' : id >= 10 ? 'warden' : 'core');
const rangerPathOf = id => (id >= 30 ? 'volley' : id >= 20 ? 'warden' : id >= 10 ? 'deadeye' : 'core');

function skillsHasAuthoredTree(cid) {
  return !!classSkillTree(cid);
}
function skillsHasDotTree() {
  return usesTree();
}
function skillsHasTreeTab(cid) {
  return skillsHasAuthoredTree(cid) || skillsHasDotTree();
}
function skillsTreePaneModeOptions(cid) {
  const o = [];
  if (skillsHasAuthoredTree(cid)) o.push('paths');
  if (skillsHasDotTree()) o.push('dots');
  return o;
}
function skillsTreePane() {
  const opts = skillsTreePaneModeOptions(ctrl && ctrl.cid);
  if (!opts.length) return null;
  if (opts.includes(skillsTreePaneMode)) return skillsTreePaneMode;
  return opts[0];
}
function skillsSetTreePane(pane) {
  skillsTreePaneMode = pane;
}
function resetSkillsNav() {
  skillsNavIdx = 0;
  skillsHoverIdx = -1;
  skillsConfirm = null;
}
function skillsChromeH() {
  return skillsOpen && skillTab === 'tree' && skillsTreePane() === 'dots' ? 132 : 0;
}

function skillTabIds(cid) {
  const ids = ['class', 'general'];
  if (skillsHasTreeTab(cid || (ctrl && ctrl.cid))) ids.push('tree');
  return ids;
}
function normalizeSkillTab() {
  if (!ctrl) return;
  if (skillTab === 'paths') skillTab = 'tree';
  if (skillTab === 'tree' && !skillsHasTreeTab(ctrl.cid)) skillTab = 'class';
  const opts = skillsTreePaneModeOptions(ctrl.cid);
  if (opts.length && !opts.includes(skillsTreePaneMode)) skillsTreePaneMode = opts[0];
}
function perkSectionTab(id) {
  if (id === 'tree') {
    const pane = skillsTreePane();
    if (pane === 'paths') id = 'paths';
  }
  return perkSection(id);
}

function skillsCurrencyLine(m) {
  if (skillTab === 'tree' && skillsTreePane() === 'dots')
    return { label: 'Tree points', n: m.treePts || 0, hint: 'Spells and techniques in this mode' };
  return { label: 'Skill points', n: m.points || 0, hint: 'Class perks, general perks, and path nodes' };
}

function skillLayout() {
  const mobile = VW < 720,
    compact = VH < 560;
  if (skillTab === 'tree' && skillsTreePane() === 'paths' && classSkillTree(ctrl.cid)) {
    const w = Math.min(mobile ? VW - 12 : 940, VW - 12);
    const h = Math.min(mobile ? VH - 16 : compact ? VH - 40 : 640, VH - 16);
    const x = Math.round((VW - w) / 2),
      y = Math.max(8, Math.round((VH - h) / 2));
    const header = mobile ? 148 : 156;
    const board = { x: x + 12, y: y + header, w: w - 24, h: h - header - (mobile ? 132 : 148) };
    return { x, y, w, h, tree: classSkillTree(ctrl.cid), board, sk: [], mobile, detailH: mobile ? 120 : 136 };
  }
  if (skillTab === 'tree' && skillsTreePane() === 'dots') {
    return { x: 0, y: 0, w: VW, h: VH, dots: true, sk: [], mobile };
  }
  const general = skillTab === 'general',
    sk = general ? generalSkills(ctrl) : classPerks(ctrl),
    cols = !mobile && sk.length > 4 && VW >= 900 ? 2 : 1,
    w = cols === 2 ? Math.min(920, VW - 16) : Math.min(mobile ? VW - 12 : 600, VW - 12),
    rowH = mobile ? 78 : 68,
    header = mobile ? 152 : 160,
    h = header + Math.ceil(sk.length / cols) * rowH + (mobile ? 128 : 140);
  return {
    x: Math.round((VW - w) / 2),
    y: Math.max(8, Math.min(VH - h - 8, Math.round((VH - h) / 2))),
    w,
    h,
    tree: null,
    board: null,
    sk,
    cols,
    rowH,
    mobile,
    detailH: mobile ? 118 : 128,
  };
}

function skillsEntryState(m, sk, perk) {
  const r = m.ranks[sk.id] || 0;
  const need = perk ? perk.level || 1 : sk.level || 1;
  if (r >= sk.max) return { state: 'maxed', why: 'Fully ranked' };
  if (m.level < need) return { state: 'locked', why: 'Requires level ' + need };
  if (m.points <= 0) return { state: 'locked', why: 'Spend level-ups to earn skill points' };
  return { state: 'available', why: 'Costs 1 skill point' };
}
function skillsNodeState(m, tree, node) {
  if (treeNodeSoon(node)) return { state: 'locked', why: 'Coming in a future update' };
  if (treeNodeIsPlaceholder(node)) return { state: 'locked', why: 'Not ready yet' };
  if (m.ranks[treeRankKey(node.id)]) return { state: 'owned', why: 'Learned' };
  if (m.level < (node.level || 1)) return { state: 'locked', why: 'Requires level ' + (node.level || 1) };
  if (!treeNodeUnlocked(m, tree, node)) return { state: 'locked', why: 'Unlock the previous node on this path' };
  if (m.points <= 0) return { state: 'locked', why: 'No skill points left' };
  return { state: 'available', why: 'Costs 1 skill point to learn' };
}

function skillNodes() {
  const L = skillLayout();
  if (L.tree && L.board) {
    const bw = L.mobile ? 76 : 88,
      bh = L.mobile ? 40 : 44;
    return L.tree.nodes.map(node => {
      const cx = L.board.x + (node.x / 100) * L.board.w,
        cy = L.board.y + (node.y / 100) * L.board.h;
      return {
        node,
        cx,
        cy,
        x: Math.round(clamp(cx - bw / 2, L.board.x + 2, L.board.x + L.board.w - bw - 2)),
        y: Math.round(clamp(cy - bh / 2, L.board.y + 2, L.board.y + L.board.h - bh - 2)),
        w: bw,
        h: bh,
      };
    });
  }
  const cols = L.cols || 1,
    rows = Math.ceil(L.sk.length / cols),
    cw = (L.w - 24) / cols,
    general = skillTab === 'general',
    rowH = L.rowH || 68,
    startY = L.mobile ? 150 : 158;
  return L.sk.map((entry, i) => {
    const col = Math.floor(i / rows),
      row = i % rows;
    const base = { col, idx: i, x: L.x + 12 + col * cw, y: L.y + startY + row * rowH, w: cw - 8, h: rowH - 8 };
    return general
      ? { ...base, sk: entry }
      : { ...base, perk: entry, sk: { id: traitRankKey(entry.id), max: entry.max, level: entry.level || 1 } };
  });
}

function skillCloseBtn(L) {
  return { x: L.x + L.w - (L.mobile ? 88 : 100), y: L.y + 10, w: L.mobile ? 80 : 92, h: 28 };
}
/** @deprecated use skillsTabsLayout */
function skillTabs(L) {
  return skillsTabsLayout(L || skillLayout());
}
function skillsTabsLayout(L) {
  const ids = skillTabIds();
  const gap = 6,
    w = Math.min(148, (L.w - 24 - gap * (ids.length - 1)) / ids.length),
    y = L.y + 44,
    total = ids.length * w + gap * (ids.length - 1),
    x0 = L.x + (L.w - total) / 2;
  return ids.map((id, i) => ({ id, x: x0 + i * (w + gap), y, w, h: 30 }));
}
function skillsPaneToggleLayout(L) {
  const opts = skillsTreePaneModeOptions(ctrl.cid);
  if (skillTab !== 'tree' || opts.length < 2) return [];
  const labels = { paths: 'Class paths', dots: 'Spell tree' };
  // over the dot tree the switch sits below the taller bar, inside the tree's empty top edge
  const y = L.y + (skillsTreePane() === 'dots' ? 170 : 118),
    w = 120,
    gap = 8,
    total = opts.length * w + gap * (opts.length - 1),
    x0 = L.x + (L.w - total) / 2;
  return opts.map((id, i) => ({ id, label: labels[id], x: x0 + i * (w + gap), y, w, h: 26 }));
}

function skillsFocusList() {
  const nodes = skillNodes();
  if (skillTab === 'tree' && skillsTreePane() === 'paths') return nodes;
  if (skillTab === 'tree') return [];
  return nodes;
}
function skillsDetailTarget(m, L) {
  const list = skillsFocusList();
  if (skillsHoverIdx >= 0 && list[skillsHoverIdx]) return list[skillsHoverIdx];
  if (skillsNavIdx >= 0 && list[skillsNavIdx]) return list[skillsNavIdx];
  return list.find(n => {
    if (n.node) return skillsNodeState(m, L.tree, n.node).state === 'available';
    return skillsEntryState(m, n.sk, n.perk).state === 'available';
  });
}

function skillsCleanEntry(text) {
  return String(text || '')
    .replace(/\s*\(\s*(add\b|press v\b)[^)]*\)\s*/gi, ' ')
    .trim();
}
function skillsNodeTitle(n) {
  if (n.name) return n.name;
  const line = skillsCleanEntry((n.entry || '').split('\n')[0]);
  return line || 'Node ' + n.id;
}
function skillsNodeBlurb(n) {
  const entry = skillsCleanEntry(n.entry || '');
  const passive = entry.replace(/^[^:]+:\s*/i, '').split('\n')[0];
  return passive.length > 90 ? passive.slice(0, 88) + '…' : passive;
}

function drawSkillsConfirm(m, L) {
  if (!skillsConfirm) return;
  const w = Math.min(380, L.w - 24),
    h = 110,
    x = L.x + (L.w - w) / 2,
    y = L.y + L.h - h - 10;
  drawArchPanel(x, y, w, h);
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 13px system-ui';
  ctx.fillText('Confirm purchase', x + 16, y + 24);
  ctx.fillStyle = '#d8d4c8';
  ctx.font = '12px system-ui';
  ctx.fillText(skillsConfirm.label, x + 16, y + 46, w - 32);
  const yes = { x: x + w - 168, y: y + h - 36, w: 72, h: 26 },
    no = { x: x + w - 88, y: y + h - 36, w: 72, h: 26 };
  const hy = mouse.sy >= yes.y && mouse.sy < yes.y + yes.h && mouse.sx >= yes.x && mouse.sx < yes.x + yes.w;
  const hn = mouse.sy >= no.y && mouse.sy < no.y + no.h && mouse.sx >= no.x && mouse.sx < no.x + no.w;
  drawUiTile(yes.x, yes.y, yes.w, yes.h, { on: hy });
  drawUiTile(no.x, no.y, no.w, no.h, { on: hn });
  ctx.textAlign = 'center';
  ctx.fillStyle = uiTileInk({ on: hy });
  ctx.font = 'bold 11px system-ui';
  ctx.fillText('BUY', yes.x + yes.w / 2, yes.y + 17);
  ctx.fillStyle = uiTileInk({ on: hn });
  ctx.fillText('CANCEL', no.x + no.w / 2, no.y + 17);
  ctx.textAlign = 'left';
  skillsConfirm._yes = yes;
  skillsConfirm._no = no;
}

function drawSkillsDetail(m, L) {
  const dy = L.y + L.h - L.detailH,
    dx = L.x + 12,
    dw = L.w - 24,
    dh = L.detailH - 8;
  drawSlate(dx, dy, dw, dh);
  const target = skillsDetailTarget(m, L);
  const cur = skillsCurrencyLine(m);
  ctx.fillStyle = '#8c8578';
  ctx.font = '10px system-ui';
  ctx.fillText(cur.label.toUpperCase() + ': ' + cur.n + '   ·   ' + cur.hint, dx + 12, dy + 16, dw - 24);
  if (!target) {
    ctx.fillStyle = '#bfbcb6';
    ctx.font = '12px system-ui';
    ctx.fillText('Select a perk or node to see details.', dx + 12, dy + 38, dw - 24);
    return;
  }
  let title = '',
    body = '',
    state = { state: '', why: '' },
    canBuy = false;
  if (target.node) {
    title = skillsNodeTitle(target.node);
    body = skillsNodeBlurb(target.node);
    state = skillsNodeState(m, L.tree, target.node);
    canBuy = state.state === 'available';
  } else {
    title = target.perk ? target.perk.name : skillLabel(target.sk);
    body = target.perk ? target.perk.desc || '' : skillDesc(target.sk);
    state = skillsEntryState(m, target.sk, target.perk);
    canBuy = state.state === 'available';
    const r = m.ranks[target.sk.id] || 0;
    title += '  (' + r + '/' + target.sk.max + ')';
  }
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 13px system-ui';
  ctx.fillText(title, dx + 12, dy + 36, dw - 24);
  ctx.fillStyle =
    state.state === 'maxed' || state.state === 'owned' ? UI.on : state.state === 'available' ? '#e9e4d4' : '#8c8578';
  ctx.font = '11px system-ui';
  ctx.fillText(state.why, dx + 12, dy + 54, dw - 24);
  ctx.fillStyle = '#c9c4b8';
  ctx.font = '11px system-ui';
  ctx.fillText(body, dx + 12, dy + 72, dw - 140);
  if (canBuy && !skillsConfirm) {
    const buy = { x: dx + dw - 116, y: dy + dh - 34, w: 100, h: 28 },
      hot = mouse.sx >= buy.x && mouse.sx < buy.x + buy.w && mouse.sy >= buy.y && mouse.sy < buy.y + buy.h;
    drawUiTile(buy.x, buy.y, buy.w, buy.h, { on: hot });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: hot });
    ctx.font = 'bold 11px system-ui';
    ctx.fillText(target.node ? 'LEARN' : 'RANK UP', buy.x + buy.w / 2, buy.y + 18);
    ctx.textAlign = 'left';
    L._buyBtn = buy;
    L._buyTarget = target;
  }
}

function drawSkillsDotsBar(m) {
  const L = { x: 8, y: 8, w: VW - 16, h: skillsChromeH(), mobile: VW < 720 };
  drawArchPanel(L.x, L.y, L.w, L.h - 8);
  ctx.fillStyle = '#f0ede4';
  ctx.font = uiDisplay(L.mobile ? 18 : 22);
  ctx.fillText('LEVELS · ' + m.c.name.toUpperCase(), L.x + 14, L.y + 26);
  ctx.fillStyle = '#bfbcb6';
  ctx.font = '11px system-ui';
  ctx.fillText('Tree points: ' + (m.treePts || 0), L.x + 14, L.y + 44);
  const close = { x: L.x + L.w - 92, y: L.y + 10, w: 80, h: 26 };
  const closeHot =
    mouse.sx >= close.x && mouse.sx < close.x + close.w && mouse.sy >= close.y && mouse.sy < close.y + close.h;
  if (!touchOn) {
    drawUiTile(close.x, close.y, close.w, close.h, { on: closeHot });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: closeHot });
    ctx.font = 'bold 11px system-ui';
    ctx.fillText('CLOSE', close.x + close.w / 2, close.y + 17);
    ctx.textAlign = 'left';
  }
  L._close = close;
  for (const t of skillsTabsLayout(L)) {
    const on = skillTab === t.id,
      sect = perkSectionTab(t.id);
    drawUiTile(t.x, t.y + 52, t.w, t.h, { on, accent: on ? UI.on : UI.edge });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(sect.title.toUpperCase(), t.x + t.w / 2, t.y + 52 + 12);
    ctx.textAlign = 'left';
  }
  for (const p of skillsPaneToggleLayout(L)) {
    const py = p.y,
      on = skillsTreePane() === p.id,
      hot = mouse.sx >= p.x && mouse.sx < p.x + p.w && mouse.sy >= py && mouse.sy < py + p.h;
    drawUiTile(p.x, py, p.w, p.h, { on: on || hot, accent: on ? UI.on : UI.edge });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: on || hot });
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(p.label.toUpperCase(), p.x + p.w / 2, py + 17);
    ctx.textAlign = 'left';
  }
  return L;
}

function skillsHandleChromeClick(button, L) {
  if (skillsConfirm) return false;
  if (
    L._close &&
    button === 0 &&
    mouse.sx >= L._close.x &&
    mouse.sx < L._close.x + L._close.w &&
    mouse.sy >= L._close.y &&
    mouse.sy < L._close.y + L._close.h
  ) {
    skillsOpen = false;
    resetSkillsNav();
    sfx('ui_click');
    return true;
  }
  const tabs = skillsTabsLayout(L);
  const tab = tabs.find(
    t => mouse.sx >= t.x && mouse.sx < t.x + t.w && mouse.sy >= t.y + 52 && mouse.sy < t.y + 52 + t.h
  );
  if (tab) {
    skillTab = tab.id;
    skillsNavIdx = 0;
    sfx('ui_click');
    return true;
  }
  const pane = skillsPaneToggleLayout(L).find(
    p => mouse.sx >= p.x && mouse.sx < p.x + p.w && mouse.sy >= p.y && mouse.sy < p.y + p.h
  );
  if (pane) {
    skillsSetTreePane(pane.id);
    skillsNavIdx = 0;
    sfx('ui_click');
    return true;
  }
  return false;
}

function drawSkillsChrome(m) {
  const L = skillLayout();
  if (L.dots) return L;
  ctx.save();
  ctx.globalAlpha = 0.82;
  woodBackdrop();
  ctx.restore();
  drawArchPanel(L.x, L.y, L.w, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0ede4';
  ctx.font = uiDisplay(L.mobile ? 20 : 24);
  ctx.fillText('LEVELS · ' + m.c.name.toUpperCase(), L.x + 16, L.y + 28);
  ctx.fillStyle = '#bfbcb6';
  ctx.font = '11px system-ui';
  ctx.fillText('Level ' + m.level + (m === ctrl ? '' : ''), L.x + 16, L.y + 44);
  const close = skillCloseBtn(L),
    closeHot =
      mouse.sx >= close.x && mouse.sx < close.x + close.w && mouse.sy >= close.y && mouse.sy < close.y + close.h;
  if (!touchOn) {
    drawUiTile(close.x, close.y, close.w, close.h, { on: closeHot });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: closeHot });
    ctx.font = 'bold 11px system-ui';
    ctx.fillText('CLOSE', close.x + close.w / 2, close.y + 18);
    ctx.textAlign = 'left';
  }
  for (const t of skillsTabsLayout(L)) {
    const on = skillTab === t.id,
      sect = perkSectionTab(t.id);
    drawUiTile(t.x, t.y, t.w, t.h, { on, accent: on ? m.c.color || UI.on : UI.edge });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(sect.title.toUpperCase(), t.x + t.w / 2, t.y + 12);
    ctx.font = '9px system-ui';
    const cur =
      t.id === 'tree' && skillsTreePane() === 'dots'
        ? (m.treePts || 0) + ' tree pts'
        : t.id === 'tree'
          ? (m.points || 0) + ' skill pts'
          : t.id === 'general'
            ? (m.points || 0) + ' skill pts'
            : (m.points || 0) + ' skill pts';
    ctx.fillText(cur, t.x + t.w / 2, t.y + 24);
    ctx.textAlign = 'left';
  }
  const sect = perkSectionTab(skillTab);
  ctx.fillStyle = '#d8d4c8';
  ctx.font = '12px system-ui';
  ctx.fillText(sect.desc || '', L.x + 16, L.y + 88, L.w - 32);
  for (const p of skillsPaneToggleLayout(L)) {
    const on = skillsTreePane() === p.id,
      hot = mouse.sx >= p.x && mouse.sx < p.x + p.w && mouse.sy >= p.y && mouse.sy < p.y + p.h;
    drawUiTile(p.x, p.y, p.w, p.h, { on: on || hot, accent: on ? UI.on : UI.edge });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: on || hot });
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(p.label.toUpperCase(), p.x + p.w / 2, p.y + 17);
    ctx.textAlign = 'left';
  }
  if (unlockedAbilities(m).length > 1 && skillTab !== 'tree') drawAbilitySwitch(L.x + L.w - 280, L.y + 8);
  return L;
}

function drawSkillsAuthoredTree(m, L) {
  const nodes = skillNodes(),
    B = L.board;
  ctx.fillStyle = UI.face;
  ctx.fillRect(B.x, B.y, B.w, B.h);
  ctx.strokeStyle = UI.edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(B.x, B.y, B.w, B.h);
  const pathCols = ctrl.cid === 'knight' ? SKILLS_KNIGHT_PATHS : ctrl.cid === 'ranger' ? SKILLS_RANGER_PATHS : null;
  if (pathCols) {
    ctx.fillStyle = '#8c8578';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    for (const col of pathCols) {
      const cx = B.x + col.cx * B.w;
      ctx.fillText(col.label.toUpperCase(), cx, B.y - 6);
    }
    ctx.textAlign = 'left';
  }
  const byId = new Map(nodes.map(n => [n.node.id, n]));
  for (const edge of L.tree.links) {
    const a = byId.get(edge.from),
      b = byId.get(edge.to);
    if (!a || !b) continue;
    const owned = !!m.ranks[treeRankKey(edge.from)];
    ctx.strokeStyle = owned ? UI.paper : UI.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x + a.w / 2, a.y + a.h / 2);
    ctx.lineTo(b.x + b.w / 2, b.y + b.h / 2);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  skillsHoverIdx = -1;
  nodes.forEach((n, i) => {
    const nd = n.node,
      st = skillsNodeState(m, L.tree, nd),
      focus = skillsNavIdx === i,
      hov = mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h;
    if (hov || focus) skillsHoverIdx = i;
    const on = st.state === 'available' || st.state === 'owned';
    drawUiTile(n.x, n.y, n.w, n.h, {
      on: hov && st.state === 'available',
      accent: st.state === 'owned' ? UI.on : st.state === 'available' ? '#e9e4d4' : UI.edge,
    });
    ctx.fillStyle = hov && st.state === 'available' ? '#000' : '#f0ede4';
    ctx.font = 'bold 10px system-ui';
    const title = skillsNodeTitle(nd);
    ctx.fillText(title.length > 12 ? title.slice(0, 11) + '…' : title, n.x + 6, n.y + 14, n.w - 10);
    ctx.font = '9px system-ui';
    ctx.fillStyle = hov && st.state === 'available' ? '#1a1816' : '#9a9488';
  });
}

function drawSkillsPerkList(m, L) {
  const nodes = skillNodes();
  skillsHoverIdx = -1;
  nodes.forEach((n, i) => {
    const st = skillsEntryState(m, n.sk, n.perk),
      focus = skillsNavIdx === i,
      hov = mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h;
    if (hov || focus) skillsHoverIdx = i;
    const r = m.ranks[n.sk.id] || 0;
    drawUiTile(n.x, n.y, n.w, n.h, {
      on: hov && st.state === 'available',
      accent: st.state === 'maxed' ? UI.on : st.state === 'available' ? '#e9e4d4' : UI.edge,
    });
    ctx.fillStyle = hov && st.state === 'available' ? '#000' : '#f0ede4';
    ctx.font = 'bold 12px system-ui';
    const title = n.perk ? n.perk.name : skillLabel(n.sk);
    ctx.fillText(title, n.x + 10, n.y + 20, n.w - 100);
    ctx.font = '10px system-ui';
    ctx.fillStyle = hov && st.state === 'available' ? '#1a1816' : '#9a9488';
    const blurb = n.perk ? n.perk.desc : skillDesc(n.sk);
    ctx.fillText(blurb, n.x + 10, n.y + 36, n.w - 20);
    ctx.textAlign = 'right';
    ctx.font = 'bold 11px system-ui';
    ctx.fillStyle = hov && st.state === 'available' ? '#000' : st.state === 'maxed' ? UI.on : '#bfbcb6';
    ctx.fillText(
      st.state === 'maxed' ? 'MAXED' : st.state === 'locked' ? 'LOCKED' : r + '/' + n.sk.max,
      n.x + n.w - 10,
      n.y + 22
    );
    ctx.textAlign = 'left';
  });
}

function drawSkills() {
  if (!skillsOpen || !ctrl) return;
  const m = ctrl;
  if (skillTab === 'tree' && skillsTreePane() === 'dots' && usesTree()) {
    ctx.save();
    ctx.globalAlpha = 0.82;
    woodBackdrop();
    ctx.restore();
    drawTree(true);
    return;
  }
  const L = drawSkillsChrome(m);
  if (L.tree && L.board) drawSkillsAuthoredTree(m, L);
  else if (L.sk.length) drawSkillsPerkList(m, L);
  drawSkillsDetail(m, L);
  drawSkillsConfirm(m, L);
  ctx.fillStyle = '#6e6a62';
  ctx.font = '10px system-ui';
  ctx.fillText(
    touchWords(keyName(KB.skills) + ' / Esc: close   ' + keyName(KB.switchChar) + ': next character'),
    L.x + 12,
    L.y + L.h - 6
  );
}

function skillsTryBuy(target) {
  if (!target || !ctrl) return;
  if (target.node) {
    const L = skillLayout(),
      st = skillsNodeState(ctrl, L.tree, target.node);
    if (st.state !== 'available') return;
    skillsConfirm = {
      kind: 'node',
      ref: target.node,
      cost: 1,
      label: 'Learn ' + skillsNodeTitle(target.node) + ' for 1 skill point?',
    };
    return;
  }
  const st = skillsEntryState(ctrl, target.sk, target.perk);
  if (st.state !== 'available') return;
  const name = target.perk ? target.perk.name : skillLabel(target.sk);
  skillsConfirm = {
    kind: target.perk ? 'perk' : 'skill',
    ref: target.perk || target.sk,
    cost: 1,
    label: 'Raise ' + name + ' for 1 skill point?',
  };
}
function skillsApplyConfirm() {
  if (!skillsConfirm || !ctrl) return false;
  let ok = false;
  if (skillsConfirm.kind === 'node') {
    const L = skillLayout();
    ok = buyTreeNode(ctrl, L.tree, skillsConfirm.ref);
  } else if (skillsConfirm.kind === 'perk') ok = buyClassPerk(ctrl, skillsConfirm.ref);
  else ok = buySkill(ctrl, skillsConfirm.ref);
  skillsConfirm = null;
  if (ok) sfx('ui_click');
  else sfx('ui_denied');
  return ok;
}

function skillClick(button) {
  if (skillTab === 'tree' && skillsTreePane() === 'dots' && usesTree()) {
    const bar = {
      x: 8,
      y: 8,
      w: VW - 16,
      h: skillsChromeH(),
      mobile: VW < 720,
      _close: { x: VW - 100, y: 18, w: 80, h: 26 },
    };
    bar._close = { x: bar.x + bar.w - 92, y: bar.y + 10, w: 80, h: 26 };
    if (skillsHandleChromeClick(button, bar)) return;
    treeClick(button);
    return;
  }
  const L = skillLayout(),
    m = ctrl;
  if (skillsConfirm) {
    if (button !== 0) return;
    const c = skillsConfirm;
    if (
      c._yes &&
      mouse.sx >= c._yes.x &&
      mouse.sx < c._yes.x + c._yes.w &&
      mouse.sy >= c._yes.y &&
      mouse.sy < c._yes.y + c._yes.h
    ) {
      skillsApplyConfirm();
      return;
    }
    if (
      c._no &&
      mouse.sx >= c._no.x &&
      mouse.sx < c._no.x + c._no.w &&
      mouse.sy >= c._no.y &&
      mouse.sy < c._no.y + c._no.h
    ) {
      skillsConfirm = null;
      sfx('ui_click');
      return;
    }
    return;
  }
  const close = skillCloseBtn(L);
  if (
    button === 0 &&
    mouse.sx >= close.x &&
    mouse.sx < close.x + close.w &&
    mouse.sy >= close.y &&
    mouse.sy < close.y + close.h
  ) {
    skillsOpen = false;
    resetSkillsNav();
    sfx('ui_click');
    return;
  }
  if (button === 2 || mouse.sx < L.x || mouse.sx > L.x + L.w || mouse.sy < L.y || mouse.sy > L.y + L.h) {
    skillsOpen = false;
    resetSkillsNav();
    return;
  }
  const tab = skillsTabsLayout(L).find(
    t => mouse.sx >= t.x && mouse.sx < t.x + t.w && mouse.sy >= t.y && mouse.sy < t.y + t.h
  );
  if (tab) {
    if (tab.id !== skillTab) skillsNavIdx = 0;
    skillTab = tab.id;
    sfx('ui_click');
    return;
  }
  const pane = skillsPaneToggleLayout(L).find(
    p => mouse.sx >= p.x && mouse.sx < p.x + p.w && mouse.sy >= p.y && mouse.sy < p.y + p.h
  );
  if (pane) {
    skillsSetTreePane(pane.id);
    skillsNavIdx = 0;
    sfx('ui_click');
    return;
  }
  if (
    L._buyBtn &&
    mouse.sx >= L._buyBtn.x &&
    mouse.sx < L._buyBtn.x + L._buyBtn.w &&
    mouse.sy >= L._buyBtn.y &&
    mouse.sy < L._buyBtn.y + L._buyBtn.h
  ) {
    skillsTryBuy(L._buyTarget);
    return;
  }
  const n = skillNodes()
    .reverse()
    .find(n => mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h);
  if (!n) return;
  skillsNavIdx = n.idx != null ? n.idx : skillsFocusList().indexOf(n);
  if (n.node && m.ranks[treeRankKey(n.node.id)]) {
    const ab = treeNodeAbility(n.node);
    if (ab && unlockedAbilities(m).length > 1) {
      equipAbility(m, ab);
      say(
        m,
        ABILITY_NAME[ab] + ' on ' + keyName(classAbilities(m).length ? KB.pathAbility : KB.ability),
        '#f0ede4',
        0.9
      );
      sfx('ui_click');
    }
    return;
  }
  if (button === 0) skillsTryBuy(n);
}

function skillDesc(sk) {
  const stat = sk.stat || '';
  const amt = sk.amt;
  if (sk.pct) return '+' + Math.round(amt * 100) + '% ' + stat;
  return '+' + amt + ' ' + stat;
}

function skillsNavKey(k, e) {
  if (!skillsOpen || skillsConfirm) {
    if (skillsConfirm && k === 'Escape') {
      skillsConfirm = null;
      return true;
    }
    return false;
  }
  if (skillTab === 'tree' && skillsTreePane() === 'dots') return false;
  const tabs = skillTabIds();
  const list = skillsFocusList();
  if (k === 'tab' || k === 'Tab') {
    e.preventDefault();
    const i = tabs.indexOf(skillTab);
    skillTab = tabs[(i + 1) % tabs.length];
    skillsNavIdx = 0;
    sfx('ui_click');
    return true;
  }
  if (k === 'arrowleft' || k === 'ArrowLeft' || k === 'arrowright' || k === 'ArrowRight') {
    const i = tabs.indexOf(skillTab);
    const right = k === 'arrowright' || k === 'ArrowRight';
    skillTab = tabs[(i + (right ? 1 : tabs.length - 1)) % tabs.length];
    skillsNavIdx = 0;
    sfx('ui_click');
    return true;
  }
  if (!list.length) return false;
  if (k === 'arrowdown' || k === 'ArrowDown') {
    skillsNavIdx = (skillsNavIdx + 1) % list.length;
    return true;
  }
  if (k === 'arrowup' || k === 'ArrowUp') {
    skillsNavIdx = (skillsNavIdx + list.length - 1) % list.length;
    return true;
  }
  if (k === 'enter' || k === 'Enter') {
    const t = list[skillsNavIdx];
    if (t) skillsTryBuy(t);
    return true;
  }
  return false;
}
