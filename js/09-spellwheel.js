// The spell wheel (E): the eight spells a caster chose, one step from key to spell. And the spell list: every
// spell under its category, from which they are put on the wheel. What is on it is m.slots (js/23-progress.js).
let radial = null, // the open wheel: { cx, cy, hover, moved, sx, sy }
  memOpen = false, // the spell list is open
  memSel = null, // what is picked up in the list: { slot } or { id }, with `from` the cell it was pressed on
  memSlot = -1; // the place on the wheel that asked for a spell
const WHEEL_RX = touchOn ? 196 : 190,
  WHEEL_RY = touchOn ? 112 : 158; // a phone is low and wide, so the wheel is too
const wheelAngle = (i, n) => -Math.PI / 2 + (i / n) * Math.PI * 2;

const spellCooldownLeft = (m, id) => (!m || !id ? 0 : id === 'healing_prayer' ? m.prayerCd || 0 : spellCdLeft(m, id));
const spellCooldownMax = id => (SP[id] && SP[id].cooldown) || 0;
let memKey = -1; // keyboard cursor index into spellListLayout().cells

function openRadial() {
  if (!canOpenMagicRadial(ctrl)) return;
  aiming = false;
  orderMenu = null;
  radial = {
    cx: touchOn ? VW / 2 : clamp(mouse.sx, 256, Math.max(256, VW - 256)),
    cy: touchOn ? VH / 2 : clamp(mouse.sy, 195, Math.max(195, VH - 235)),
    hover: -1,
    moved: false, // the cursor went somewhere since it opened, so letting go of the key picks
    keyHover: false,
    sx: mouse.sx,
    sy: mouse.sy,
    mx: mouse.sx,
    my: mouse.sy,
  };
}
/** What a spell costs, or what it still waits for, in a few words. */
function spellSub(m, id) {
  const sp = SP[id];
  if (!magicSpellUnlocked(m, id)) {
    const cat = MAGIC_CATEGORIES.find(c => c.spells.includes(id));
    if (!magicCatUnlocked(m, cat)) return cat && cat.clericOnly ? 'CLERIC ONLY' : 'LOCKED';
    if (m.level < spellLevel(id)) return 'TIER ' + spellTier(id) + ' · LV ' + spellLevel(id);
    return usesTree() ? 'IN TREE' : 'NOT LEARNED';
  }
  if (sp.prayer && m.prayers && m.prayers.includes(id)) return 'PRAYER ' + (m.prayers.indexOf(id) + 1) + ' OF ' + m.prayers.length; // prettier-ignore
  if (sp.toggle) return (m.divinity ? 'ON · ' : '') + sp.manaPerSecond + ' MP/S';
  const cd = spellCooldownLeft(m, id);
  if (cd > 0) return 'CD ' + Math.ceil(cd) + 'S';
  if (sp.segments) return sp.mana + ' MP EACH';
  if (id === 'heal') return sp.manaPerSecond + ' MP/S';
  if (sp.manaPerTile) return sp.manaPerTile + ' MP/TILE' + (sp.cooldown ? ' · ' + sp.cooldown + 'S' : '');
  if (isHeldSpell(id)) return heldCost(sp) + (sp.cooldown ? ' · ' + sp.cooldown + 'S' : '');
  if (!sp.mana && sp.cooldown) return 'FREE · ' + sp.cooldown + 'S';
  return (sp.mana || 0) + ' MP' + (sp.cooldown ? ' / ' + sp.cooldown + 'S' : '');
}
const spellTile = (m, id) => {
  const cd = spellCooldownLeft(m, id);
  return {
    kind: 'spell',
    id,
    name: SP[id].name,
    color: ELCOL[spellEl(id)] || '#b8b6b0',
    unlocked: magicSpellUnlocked(m, id),
    special: isSpecialSpell(id),
    cd,
    cdMax: spellCooldownMax(id),
    sub: spellSub(m, id),
  };
};
/** The places of the wheel in order, from the top clockwise. */
function radialItems() {
  if (!radial) return [];
  return ctrl.slots.map(id =>
    id && SP[id]
      ? spellTile(ctrl, id)
      : {
          kind: 'empty',
          id: '',
          name: 'Empty',
          color: '',
          unlocked: false,
          special: false,
          cd: 0,
          cdMax: 0,
          sub: 'CHOOSE A SPELL',
        }
  );
}
function radialLayout() {
  return radialItems().map((item, i, all) => {
    const a = wheelAngle(i, all.length);
    return Object.assign(item, {
      i,
      x: radial.cx + Math.cos(a) * WHEEL_RX,
      y: radial.cy + Math.sin(a) * WHEEL_RY,
    });
  });
}
function updateRadialHover() {
  if (!radial) return;
  if (Math.hypot(mouse.sx - radial.mx, mouse.sy - radial.my) > 2) {
    radial.mx = mouse.sx;
    radial.my = mouse.sy;
    radial.keyHover = false;
  }
  if (radial.keyHover) return;
  if (Math.hypot(mouse.sx - radial.sx, mouse.sy - radial.sy) > 14) radial.moved = true;
  const dx = (mouse.sx - radial.cx) / (WHEEL_RX / WHEEL_RY),
    dy = mouse.sy - radial.cy,
    n = ctrl.slots.length;
  radial.hover =
    Math.hypot(dx, dy) < 46 || !n
      ? -1
      : ((Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n;
}
/** stay: the wheel was clicked, so it may wait for more prayers. */
function closeRadial(pick, stay = false) {
  const it = pick && radial && radialItems()[radial.hover];
  if (it) {
    if (it.kind === 'empty') return openSpellList(radial.hover);
    if (!it.unlocked) return say(ctrl, it.name + ' not unlocked', '#b8b6b0', 0.8);
    if (SP[it.id].toggle) {
      radial = null;
      if (divineKey(ctrl) && ctrl.divinity) readyHand(ctrl, 'weapon');
      return;
    }
    if (isPrayer(it.id)) {
      // each click puts a prayer in the queue or takes it out, and the wheel waits for the next (js/63-divine.js)
      if (queuePrayer(ctrl, it.id)) sfx('ui_click');
      if (ctrl.pray || !prayersOf(ctrl).length) return stay || (radial = null);
      ctrl.spell = it.id;
      readyHand(ctrl, 'spell');
      if (!stay) radial = null;
      return;
    }
    ctrl.spell = it.id;
    readyHand(ctrl, 'spell');
    const tail = it.cd > 0 ? ' (CD ' + Math.ceil(it.cd) + 's)' : ': hold left click to cast';
    say(ctrl, touchWords(it.name + tail), it.color, 0.9);
  }
  radial = null;
}
/** The key came up: take the spell pointed at. A quick tap leaves the wheel open for a click. */
function radialRelease() {
  updateRadialHover();
  const it = radialItems()[radial.hover];
  if (radial.moved && it && it.unlocked) closeRadial(true);
}
function radialClick(button) {
  if (!radial) return;
  updateRadialHover();
  if (button === 0) {
    if (radial.hover < 0 && ctrl.prayers && ctrl.prayers.length) {
      radial = null;
      divineKey(ctrl); // the middle of a Nun's wheel begins what she queued
    } else if (radial.hover < 0) openSpellList();
    else closeRadial(true, true);
  } else if (button === 2) {
    if (radial.hover < 0) radial = null;
    else openSpellList(radial.hover);
  }
}
/** Keyboard / gamepad navigation on the open spell wheel. Returns true when handled. */
function radialKey(k) {
  if (!radial || !ctrl) return false;
  const n = ctrl.slots.length;
  if (k >= '1' && k <= '8') {
    const idx = +k - 1;
    if (idx < n) {
      radial.hover = idx;
      radial.keyHover = true;
      closeRadial(true);
      return true;
    }
  }
  if (k === 'arrowright' || k === 'arrowdown' || k === 'tab') {
    radial.hover = radial.hover < 0 ? 0 : (radial.hover + 1) % n;
    radial.keyHover = true;
    return true;
  }
  if (k === 'arrowleft' || k === 'arrowup') {
    radial.hover = radial.hover < 0 ? n - 1 : (radial.hover - 1 + n) % n;
    radial.keyHover = true;
    return true;
  }
  if (k === 'enter' || k === ' ') {
    if (radial.hover < 0) openSpellList();
    else closeRadial(true);
    return true;
  }
  if (k === 'escape') {
    radial = null;
    return true;
  }
  return false;
}
function drawSpellTile(s, x, y, w, h, o) {
  drawUiTile(x, y, w, h, Object.assign({ accent: s.color }, o));
  if (s.cd > 0 && s.cdMax > 0) {
    const frac = clamp(s.cd / s.cdMax, 0, 1);
    ctx.fillStyle = UI.lift;
    ctx.fillRect(x + 4, y + h - 4, Math.round((w - 6) * frac), 3);
  }
  if (s.special) {
    ctx.fillStyle = s.unlocked ? s.color || UI.accent : UI.dim;
    ctx.fillRect(x + w - 20, y + 2, 18, 11);
    ctx.textAlign = 'center';
    ctx.font = uiText(8, true);
    ctx.fillStyle = UI.ink;
    ctx.fillText('SP', x + w - 11, y + 10);
  }
  // a spell has its picture on the left and its words beside it
  const pic = s.id && SP[s.id] ? (w < 120 ? 27 : 30) : 0,
    tx = x + pic + (w - pic) / 2 + 1,
    room = w - pic - 8;
  if (pic) drawSpellIcon(s.id, x + pic / 2 + 4, y + h / 2 + (s.special ? 3 : 0), pic - 4, !s.unlocked);
  ctx.textAlign = 'center';
  ctx.fillStyle = s.cd > 0 && !o.on ? UI.muted : uiTileInk(o);
  let size = 16;
  ctx.font = uiDisplay(size);
  while (size > 11 && ctx.measureText(s.name).width > room) ctx.font = uiDisplay(--size);
  ctx.fillText(s.name, tx, y + h / 2 + (s.sub ? (s.special ? 3 : 0) : 5), room);
  if (!s.sub) return;
  ctx.font = uiText(10);
  ctx.fillStyle = o.locked ? UI.dim : o.on ? UI.ink : s.cd > 0 ? UI.bright : UI.muted;
  ctx.fillText(s.sub, tx, y + h / 2 + 15, room);
}
function drawRadial() {
  if (!radial || !ctrl) return;
  updateRadialHover();
  ctx.fillStyle = 'rgba(0,0,0,.48)';
  ctx.fillRect(0, 0, VW, VH);
  const layout = radialLayout(),
    queued = ctrl.prayers && ctrl.prayers.length,
    hv = layout[radial.hover],
    spLim = maxWheelSpecials(ctrl),
    spNow = wheelSpecialCount(ctrl);
  for (const s of layout) {
    const on = s === hv && s.unlocked,
      cur = s === hv || (s.kind === 'spell' && (isPrayer(s.id) ? prayersOf(ctrl).includes(s.id) : SP[s.id].toggle ? !!ctrl.divinity : s.id === ctrl.spell)); // prettier-ignore
    drawSpellTile(s, s.x - 64, s.y - 23, 128, 46, { on, cur, locked: !s.unlocked });
  }
  if (hv && hv.kind === 'spell') {
    const sub = hv.cd > 0 ? 'CD ' + Math.ceil(hv.cd) + 'S' : hv.special ? 'SPECIAL · READY' : '';
    drawHub(radial.cx, radial.cy, 128, 42, hv.name, sub);
  } else if (queued) drawHub(radial.cx, radial.cy, 128, 42, 'Pray', prayerCost(ctrl));
  else {
    const spLabel = spLim
      ? 'SPECIALS ' + spNow + '/' + spLim
      : !ctrl.c.rite
        ? 'SPECIALS AT LV 5'
        : 'CHOOSE THE ' + layout.length;
    drawHub(radial.cx, radial.cy, 128, 42, 'Spell list', spLabel);
  }
  const hint = queued
    ? touchWords('Click: add or take out a prayer   centre: pray')
    : touchOn
      ? 'Tap a spell to ready it   centre: all spells'
      : 'Click / 1-8: ready   arrows+Enter   right click: change   centre: all spells   ' +
        keyName(KB.ability) +
        ': close';
  ctx.font = uiText(12);
  const half = Math.ceil(ctx.measureText(hint).width / 2) + 14;
  drawUiHint(clamp(radial.cx, half, VW - half), clamp(radial.cy + WHEEL_RY + 48, 24, VH - 28), hint);
}

// ---------- the spell list ----------
const LIST_H = 38;
/** The list's sizes: tiles `w` wide from `x` on, right of the wheel (centred `cx` in, `r` across, places `cw` wide). */
const LIST_WIDE = { w: 132, x: 428, cx: 210, r: 138, cw: 124 },
  LIST_NARROW = { w: 112, x: 408, cx: 200, r: 132, cw: 108 }; // when the wide one would not fit, as on a phone
/** place: the place on the wheel the next spell clicked goes to. */
function openSpellList(place = -1) {
  radial = null;
  memOpen = true;
  memSel = null;
  memSlot = place;
  memKey = -1;
}
function closeSpellList() {
  memOpen = false;
  memSel = null;
  memSlot = -1;
  memKey = -1;
}
/** Every category with its spells, the ones this member can use first. One "?" stands for all not found out yet. */
function spellListRows(m = ctrl) {
  return MAGIC_CATEGORIES.map(cat => {
    const all = catSpells(m, cat).filter(id => SP[id]),
      shown = all.filter(id => spellDiscovered(m, id)),
      items = shown.map(id => spellTile(m, id));
    if (shown.length < all.length)
      items.push({ kind: 'unknown', id: '', name: '?', color: '', unlocked: false, sub: '' });
    return { cat, name: shown.length ? cat.name : '?', open: magicCatUnlocked(m, cat), items };
  }).sort((a, b) => Number(b.open) - Number(a.open));
}
/** Where everything in the list screen is: the wheel on the left, the categories on the right. */
function spellListLayout() {
  const rows = spellListRows(),
    tall = cols => rows.reduce((h, r) => h + 28 + Math.ceil(r.items.length / cols) * (LIST_H + 6), 0),
    columns = g => {
      const fit = Math.max(1, Math.floor((VW - 8 - g.x - 14) / (g.w + 6)));
      let cols = Math.min(4, fit);
      while (cols < fit && 100 + tall(cols) > VH - 8) cols++;
      return cols;
    };
  let g = LIST_WIDE,
    cols = columns(g);
  if (100 + tall(cols) > VH - 8 || g.x + cols * (g.w + 6) + 14 > VW - 8) cols = columns((g = LIST_NARROW));
  // still too tall (a phone): a category this class can't open keeps its name and gives up its places
  if (100 + tall(cols) > VH - 8) for (const r of rows) if (!r.open) r.items = [];
  const w = g.x + cols * (g.w + 6) + 14,
    h = Math.max(430, 100 + tall(cols)),
    x = Math.round(Math.max(4, (VW - w) / 2)),
    y = Math.round(Math.max(4, (VH - h) / 2)),
    cells = [],
    heads = [];
  ctrl.slots.forEach((id, i) => {
    const a = wheelAngle(i, ctrl.slots.length),
      cx = x + g.cx + Math.cos(a) * g.r,
      cy = y + h / 2 + 8 + Math.sin(a) * 146;
    cells.push({ slot: i, id, x: cx - g.cw / 2, y: cy - 21, w: g.cw, h: 42 });
  });
  let ry = y + 58;
  for (const r of rows) {
    heads.push({ name: r.name, open: r.open, color: r.cat.color, x: x + g.x, y: ry });
    r.items.forEach((item, k) =>
      cells.push({
        slot: -1,
        id: item.id,
        item,
        x: x + g.x + (k % cols) * (g.w + 6),
        y: ry + 22 + Math.floor(k / cols) * (LIST_H + 6),
        w: g.w,
        h: LIST_H,
      })
    );
    ry += 28 + Math.ceil(r.items.length / cols) * (LIST_H + 6);
  }
  return { x, y, w, h, cells, heads, listX: g.x, wheelX: g.cx, placeW: g.cw };
}
const overCell = b => mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
const sameCell = (a, b) => !!a && !!b && a.slot === b.slot && a.id === b.id;
/** Finish a move onto a place of the wheel, from the list or from another place. */
function dropSpell(sel, place) {
  if (sel.slot >= 0 && !ctrl.slots[sel.slot]) {
    // an empty place was picked first: what is on the other one comes to it
    [sel, place] = [{ slot: place, id: ctrl.slots[place] }, sel.slot];
  }
  if (sel.id && placeSpell(ctrl, sel.id, place)) sfx('ui_click');
  memSel = null;
  memSlot = -1;
}
function spellListPress(button) {
  const L = spellListLayout(),
    c = L.cells.find(overCell);
  if (button === 2 && c && c.slot >= 0 && c.id) {
    if (takeOffSpell(ctrl, c.slot)) sfx('ui_click');
    else say(ctrl, 'The wheel needs one spell', '#b8b6b0', 0.8);
    memSel = null;
    return;
  }
  if (button === 2 || !overCell(L)) return closeSpellList();
  if (button !== 0 || !c) return;
  if (c.slot >= 0) {
    if (memSel && sameCell(memSel, c)) memSel = null;
    else if (memSel) dropSpell(memSel, c.slot);
    else {
      memSel = { slot: c.slot, id: c.id, down: true };
      memSlot = -1;
    }
    return;
  }
  if (!c.item.unlocked) {
    say(ctrl, c.id ? c.item.name + ': ' + c.item.sub.toLowerCase() : 'Not known yet', '#b8b6b0', 0.8);
    return;
  }
  const place = memSel && memSel.slot >= 0 ? memSel.slot : memSlot;
  if (place >= 0) dropSpell(c, place);
  else memSel = sameCell(memSel, c) ? null : { slot: -1, id: c.id, down: true };
}
/** The button came up: something dragged lands on the place under the cursor, or comes off the wheel over the list. */
function spellListRelease() {
  if (!memSel || !memSel.down) return;
  memSel.down = false;
  const L = spellListLayout(),
    c = L.cells.find(overCell);
  if (sameCell(memSel, c)) return; // a click: it stays picked up
  if (c && c.slot >= 0) dropSpell(memSel, c.slot);
  else if (memSel.slot >= 0 && memSel.id && overCell(L) && mouse.sx > L.x + L.listX) {
    takeOffSpell(ctrl, memSel.slot);
    memSel = null;
  }
}
/** Keyboard / gamepad navigation on the open spell list. Returns true when handled. */
function spellListKey(k) {
  if (!memOpen || !ctrl) return false;
  const L = spellListLayout(),
    cells = L.cells;
  if (!cells.length) return false;
  if (k === 'escape') {
    closeSpellList();
    return true;
  }
  if (k === 'arrowright' || k === 'arrowdown' || k === 'tab') {
    memKey = (memKey + 1) % cells.length;
    return true;
  }
  if (k === 'arrowleft' || k === 'arrowup') {
    memKey = memKey <= 0 ? cells.length - 1 : memKey - 1;
    return true;
  }
  if (k === 'backspace' || k === 'delete') {
    const c = cells[memKey];
    if (c && c.slot >= 0 && c.id) {
      if (takeOffSpell(ctrl, c.slot)) sfx('ui_click');
      else say(ctrl, 'The wheel needs one spell', '#b8b6b0', 0.8);
      memSel = null;
    }
    return true;
  }
  if (k === 'enter' || k === ' ') {
    const c = cells[memKey];
    if (!c) return true;
    if (c.slot >= 0) {
      if (memSel && sameCell(memSel, c)) memSel = null;
      else if (memSel) dropSpell(memSel, c.slot);
      else {
        memSel = { slot: c.slot, id: c.id, down: false };
        memSlot = -1;
      }
      return true;
    }
    if (!c.item.unlocked) {
      say(ctrl, c.id ? c.item.name + ': ' + c.item.sub.toLowerCase() : 'Not known yet', '#b8b6b0', 0.8);
      return true;
    }
    const place = memSel && memSel.slot >= 0 ? memSel.slot : memSlot;
    if (place >= 0) dropSpell(c, place);
    else memSel = sameCell(memSel, c) ? null : { slot: -1, id: c.id, down: false };
    return true;
  }
  return false;
}
function drawSpellList() {
  if (!memOpen || !ctrl) return;
  const L = spellListLayout(),
    hov = L.cells.find(overCell),
    kbCell = memKey >= 0 ? L.cells[memKey] : null,
    spLim = maxWheelSpecials(ctrl),
    spNow = wheelSpecialCount(ctrl),
    lockedNear = enemyNearForSwap(ctrl);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(0, 0, VW, VH);
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.fillStyle = UI.frame;
  for (const left of [L.x, L.x + L.w - 7]) ctx.fillRect(left, L.y, 7, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(24);
  ctx.fillText('Spell list', L.x + 20, L.y + 32);
  ctx.textAlign = 'right';
  ctx.font = uiText(13);
  ctx.fillStyle = lockedNear ? UI.bright : UI.muted;
  ctx.fillText(
    ctrl.c.name +
      '  ·  ' +
      (spLim ? 'Specials ' + spNow + '/' + spLim : 'Specials at lv 5') +
      (lockedNear ? '  ·  Enemies near' : ''),
    L.x + L.w - 20,
    L.y + 32
  );
  ctx.fillStyle = UI.line;
  ctx.fillRect(L.x + 20, L.y + 44, L.w - 40, 1);
  ctx.fillRect(L.x + L.listX - 14, L.y + 56, 1, L.h - 96);
  for (const r of L.heads) {
    ctx.textAlign = 'left';
    ctx.font = uiDisplay(17);
    ctx.fillStyle = r.open ? UI.paper : UI.dim;
    ctx.fillText(r.name, r.x + 12, r.y + 15);
    const tw = ctx.measureText(r.name).width;
    ctx.fillStyle = r.open ? r.color : UI.lift;
    ctx.fillRect(r.x, r.y + 3, 4, 13);
    ctx.fillStyle = UI.line;
    ctx.fillRect(r.x + 22 + tw, r.y + 10, Math.max(0, L.x + L.w - 20 - r.x - 22 - tw), 1);
  }
  for (const c of L.cells) {
    const wheel = c.slot >= 0,
      s =
        c.item ||
        (c.id
          ? spellTile(ctrl, c.id)
          : { name: 'Empty', color: '', sub: '', unlocked: false, special: false, cd: 0, cdMax: 0 }),
      at = wheel || !c.id ? -1 : ctrl.slots.indexOf(c.id),
      on = sameCell(memSel, c) || (wheel && c.slot === memSlot),
      o = { on, cur: (c === hov || c === kbCell) && (wheel || s.unlocked), locked: !s.unlocked && !on };
    drawSpellTile(s, c.x, c.y, c.w, c.h, o);
    if (at < 0) continue;
    // a small stud: this one is on the wheel
    ctx.fillStyle = on ? UI.ink : UI.paper;
    ctx.beginPath();
    ctx.arc(c.x + c.w - 6, c.y + c.h - 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const count = ctrl.slots.filter(Boolean).length,
    waiting = memSlot >= 0 || (memSel && memSel.slot >= 0);
  drawHub(L.x + L.wheelX, L.y + L.h / 2 + 8, 124, 42, 'Your wheel', count + ' OF ' + ctrl.slots.length);
  ctx.textAlign = 'left';
  ctx.font = uiText(12);
  ctx.fillStyle = lockedNear ? UI.bright : UI.text;
  ctx.fillText(
    touchWords(
      lockedNear
        ? 'Enemies near: special spells (SP) cannot be swapped right now'
        : waiting
          ? 'Now click the spell to put there'
          : memSel
            ? 'Now click its place on the wheel'
            : 'Click or drag a spell onto the wheel' +
              (touchOn ? '   tap outside: close' : '   arrows+Enter   right click/Del: clear   dot: on wheel')
    ),
    L.x + 20,
    L.y + L.h - 14,
    L.w - 40
  );
  if (memSel && memSel.down && memSel.id && !sameCell(memSel, hov))
    drawSpellTile(spellTile(ctrl, memSel.id), mouse.sx - L.placeW / 2, mouse.sy - 21, L.placeW, 42, { cur: true });
}
