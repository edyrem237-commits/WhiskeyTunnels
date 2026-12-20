// Shared panel artwork. Keep the live game visible around the satchel.
const gameArt = Object.fromEntries(
  ['arch', 'wood', ...CLASS_IDS].map(id => {
    const image = new Image();
    image.src = 'ui/' + id + '.webp?v=' + WT_V;
    return [id, image];
  })
);
function drawSlate(x, y, w, h, edge = '#565659') {
  ctx.fillStyle = '#242426f7';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
function drawArchPanel(x, y, w, h) {
  const cap = Math.min(y - 4, 116);
  drawSlate(x, y, w, h);
  ctx.fillStyle = '#343437';
  for (const left of [x, x + w - 7]) ctx.fillRect(left, y, 7, h);
  if (cap > 20 && gameArt.arch.naturalWidth) ctx.drawImage(gameArt.arch, x - w * 0.021, y - cap, w * 1.042, cap + 3);
}
function woodBackdrop() {
  ctx.fillStyle = '#321b16';
  ctx.fillRect(0, 0, VW, VH);
  if (gameArt.wood.naturalWidth) ctx.drawImage(gameArt.wood, 0, 0, VW, VH);
}
// Inventory screen, magic radial, spell memory, heal radial.
// ---------- inventory screen ----------
let invOpen = false,
  held = null,
  invRects = null,
  openProp = null;
const CELL = 34;
function invLayout() {
  const gw = INV.width * CELL,
    gh = INV.height * CELL,
    pw = Math.max(334, gw + 40),
    ph = gh + 210;
  const wide = !openProp && VW >= pw + 650 && VH >= ph + 128;
  const x = wide ? Math.floor((VW - pw) / 2) : VW - pw - 16,
    y = Math.max(16, (VH - ph) / 2);
  const layout = {
    x,
    y,
    pw,
    ph,
    wide,
    gx: x + 20,
    gy: y + 170,
    slots: {
      weapon: { x: x + 20, y: y + 50, w: 70, h: 96 },
      secondary: { x: x + 96, y: y + 50, w: 70, h: 96 },
      offhand: { x: x + 172, y: y + 50, w: 64, h: 96 },
      body: { x: x + 242, y: y + 50, w: pw - 262, h: 96 },
    },
  };
  if (wide) {
    Object.values(layout.slots).forEach((r, i) => {
      r.x = x - 248;
      r.y = y + 89 + i * 86;
      r.w = 200;
      r.h = 54;
    });
    layout.gy = y + 88;
    layout.gx = x + Math.floor((pw - gw) / 2);
  }
  return layout;
}
function drawSatchelSides(L) {
  const left = L.x - 280,
    right = L.x + L.pw + 16;
  // Preserve situational awareness while inventory is open.
  ctx.save();
  ctx.globalAlpha = 0.65;
  woodBackdrop();
  ctx.restore();
  ctx.textAlign = 'center';
  for (const [x, title] of [
    [left, 'EQUIPMENT'],
    [right, 'ITEM DETAILS'],
  ]) {
    drawArchPanel(x, L.y + 14, 264, L.ph - 14);
    ctx.font = '26px Cormorant, Georgia';
    ctx.fillStyle = '#f0ede4';
    ctx.fillText(title, x + 132, L.y + 48);
  }
  const hit = invHit(L, mouse.sx, mouse.sy);
  const id = held?.id || (hit?.slot ? ctrl.eq[hit.slot] : hit?.entry?.id);
  const it = IT[id];
  const cx = right + 132;
  ctx.fillStyle = '#f0ede4';
  ctx.font = '23px Cormorant, Georgia';
  ctx.fillText(it ? it.name : 'Hover over an item', cx, L.y + 124, 220);
  if (it) {
    const [w, h] = dims(id, held?.rot || hit?.entry?.rot || 0);
    ctx.font = '15px system-ui';
    const lines = [
      it.type,
      w + ' × ' + h,
      it.heal ? 'Health restored   +' + it.heal : '',
      it.damage ? 'Damage   ' + it.damage : '',
      it.range ? 'Range   ' + it.range : '',
    ].filter(Boolean);
    lines.forEach((text, i) => ctx.fillText(text, cx, L.y + 160 + i * 29, 216));
  }
  ctx.font = '14px system-ui';
  ctx.fillText('Items   ' + ctrl.inv.length, L.x + L.pw / 2, L.y + L.ph - 25);
}
function itemBox(x, y, w, h, id, a) {
  const it = IT[id];
  ctx.globalAlpha = a;
  ctx.fillStyle = '#303033';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = '#aaa9a4';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.lineWidth = 1;
  // the designer's 3D weapon model, standing in the box (turned a quarter when the box is wider than tall)
  const mA = AN['weapon.' + id],
    ic = mA && mA.file ? WT_MODELS.icon(mA) : null;
  if (ic) {
    const k = (Math.max(w, h) - 8) / (ic.height * 0.8);
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (w > h) ctx.rotate(Math.PI / 2);
    ctx.drawImage(ic, (-ic.width * k) / 2, (-ic.height * k) / 2, ic.width * k, ic.height * k);
    ctx.restore();
  }
  ctx.fillStyle = '#f0ead8';
  ctx.font = 'bold 10px "Courier New",monospace';
  ctx.textAlign = 'left';
  if (w >= 160) {
    ctx.font = '19px Cormorant, Georgia';
    ctx.fillText(it.name, x + 10, y + h / 2 + 6, w - 20);
    ctx.globalAlpha = 1;
    return;
  }
  if (!ic && it.heal) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (id === 'bandage') {
      ctx.rotate(-0.65);
      ctx.fillRect(-12, -5, 24, 10);
      ctx.fillStyle = '#a6a59f';
      ctx.fillRect(-5, -5, 10, 10);
    } else {
      ctx.fillRect(-4, -13, 8, 9);
      ctx.beginPath();
      ctx.arc(0, 3, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  const words = it.name.toUpperCase().split(' ');
  let ly = y + 13;
  for (const wd of words) {
    if (ly > y + h - 4) break;
    ctx.fillText(wd.slice(0, Math.floor((w - 6) / 6)), x + 4, ly);
    ly += 11;
  }
  ctx.globalAlpha = 1;
}
function propLayout(L) {
  const p = openProp;
  if (!p) return null;
  const pw = p.gw * CELL + 40,
    ph = p.gh * CELL + 100;
  return { x: L.x - pw - 20, y: L.y, pw, ph, gx: L.x - pw, gy: L.y + 50 };
}
function drawGrid(c, gx, gy) {
  for (let y = 0; y < c.gh; y++)
    for (let x = 0; x < c.gw; x++) {
      ctx.fillStyle = '#4b4b4e';
      ctx.fillRect(gx + x * CELL, gy + y * CELL, CELL, CELL);
      ctx.fillStyle = '#1c1c1e';
      ctx.fillRect(gx + x * CELL + 1, gy + y * CELL + 1, CELL - 2, CELL - 2);
    }
  for (const e of c.inv) {
    const [w, h] = dims(e.id, e.rot);
    itemBox(gx + e.x * CELL, gy + e.y * CELL, w * CELL, h * CELL, e.id, 1);
  }
}
function drawHeldTarget(c, gx, gy) {
  const [w, h] = dims(held.id, held.rot),
    cx = Math.floor((mouse.sx - gx) / CELL - (w - 1) / 2),
    cy = Math.floor((mouse.sy - gy) / CELL - (h - 1) / 2);
  if (cx > -w && cy > -h && cx < c.gw && cy < c.gh) {
    ctx.fillStyle = fits(c, held.id, held.rot, cx, cy) ? 'rgba(126,224,126,.3)' : 'rgba(225,75,75,.3)';
    ctx.fillRect(gx + cx * CELL, gy + cy * CELL, w * CELL, h * CELL);
  }
}
function drawInventory() {
  if (!invOpen || !ctrl) return;
  if (openProp) {
    const P = propLayout(invLayout()),
      p = openProp;
    ctx.fillStyle = '#000';
    ctx.fillRect(P.x + 8, P.y + 8, P.pw, P.ph);
    ctx.fillStyle = '#242426';
    ctx.fillRect(P.x, P.y, P.pw, P.ph);
    ctx.strokeStyle = p.d.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(P.x, P.y, P.pw, P.ph);
    ctx.lineWidth = 1;
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 15px "Courier New",monospace';
    ctx.textAlign = 'left';
    ctx.fillText(p.d.name.toUpperCase() + ' ' + p.gw + 'x' + p.gh, P.x + 20, P.y + 28);
    drawGrid(p, P.gx, P.gy);
    ctx.fillStyle = '#b8b6b0';
    ctx.font = '11px "Courier New",monospace';
    ctx.fillText(p.inv.length ? 'drag items to your pack' : 'empty', P.gx, P.gy + p.gh * CELL + 18);
    ctx.fillText('E: close', P.gx, P.gy + p.gh * CELL + 32);
    if (held) drawHeldTarget(p, P.gx, P.gy);
  }
  const L = invLayout(),
    m = ctrl;
  invRects = L;
  if (L.wide) drawSatchelSides(L);
  drawArchPanel(L.x, L.y, L.pw, L.ph);
  ctx.fillStyle = '#f0ede4';
  ctx.font = '23px Cormorant, Georgia';
  ctx.textAlign = 'left';
  ctx.fillText('SATCHEL', L.x + 20, L.y + 28, m.c.spells ? L.pw - 180 : L.pw - 40);
  for (const [k, r] of Object.entries(L.slots)) {
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#555558';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#b8b6b0';
    ctx.font = L.wide ? '12px system-ui' : 'bold 10px monospace';
    ctx.fillText(k === 'offhand' ? 'TORCH' : k === 'weapon' ? 'PRIMARY' : k.toUpperCase(), r.x + 3, r.y - 4);
    if (m.eq[k]) itemBox(r.x, r.y, r.w, r.h, m.eq[k], 1);
  }
  ctx.fillStyle = '#b8b6b0';
  ctx.fillText('GRID ' + INV.width + 'x' + INV.height, L.gx, L.gy - 6);
  drawGrid(m, L.gx, L.gy);
  ctx.fillStyle = '#b8b6b0';
  ctx.font = '11px "Courier New",monospace';
  ctx.fillText('click: pick up / place   R: rotate', L.gx, L.gy + INV.height * CELL + 16);
  ctx.fillText('right click: use or equip   ' + keyName(KB.inventory) + ': close', L.gx, L.gy + INV.height * CELL + 30);
  if (m.c.spells) {
    const b = invMemBtn(L);
    ctx.fillStyle = '#000';
    ctx.fillRect(b.x + 3, b.y + 3, b.w, b.h);
    ctx.fillStyle = '#e9e4d4';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 11px "Courier New",monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SPELL MEMORY (' + m.mem.length + ')', b.x + b.w / 2, b.y + 15);
    ctx.textAlign = 'left';
  }
  if (held) {
    drawHeldTarget(m, L.gx, L.gy);
    const [w, h] = dims(held.id, held.rot);
    itemBox(mouse.sx - (w * CELL) / 2, mouse.sy - (h * CELL) / 2, w * CELL, h * CELL, held.id, 0.85);
  }
}
const invMemBtn = L => ({ x: L.x + L.pw - 150, y: L.y + 12, w: 134, h: 22 });
function invHit(L, mx, my) {
  for (const [k, r] of Object.entries(L.slots))
    if (mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) return { slot: k };
  const cx = Math.floor((mx - L.gx) / CELL),
    cy = Math.floor((my - L.gy) / CELL);
  if (cx >= 0 && cy >= 0 && cx < INV.width && cy < INV.height)
    return {
      cell: [cx, cy],
      entry: ctrl.inv.find(e => {
        const [w, h] = dims(e.id, e.rot);
        return cx >= e.x && cx < e.x + w && cy >= e.y && cy < e.y + h;
      }),
    };
  return null;
}
function gridHit(c, gx, gy, mx, my) {
  const cx = Math.floor((mx - gx) / CELL),
    cy = Math.floor((my - gy) / CELL);
  if (cx < 0 || cy < 0 || cx >= c.gw || cy >= c.gh) return null;
  return (
    c.inv.find(e => {
      const [w, h] = dims(e.id, e.rot);
      return cx >= e.x && cx < e.x + w && cy >= e.y && cy < e.y + h;
    }) || 'empty'
  );
}
function invClick(button) {
  const L = invLayout(),
    m = ctrl;
  if (openProp) {
    const P = propLayout(L),
      p = openProp;
    if (mouse.sx >= P.x && mouse.sx < P.x + P.pw && mouse.sy >= P.y && mouse.sy < P.y + P.ph) {
      const h = gridHit(p, P.gx, P.gy, mouse.sx, mouse.sy);
      if (button === 2) {
        if (!held && h && h !== 'empty') {
          p.inv.splice(p.inv.indexOf(h), 1);
          if (!autoPlace(m, h.id)) {
            p.inv.push(h);
            say(m, 'No room in the pack', '#b8b6b0');
          }
        }
        return true;
      }
      if (held) {
        const [w, hh] = dims(held.id, held.rot),
          cx = Math.floor((mouse.sx - P.gx) / CELL - (w - 1) / 2),
          cy = Math.floor((mouse.sy - P.gy) / CELL - (hh - 1) / 2);
        if (fits(p, held.id, held.rot, cx, cy)) {
          p.inv.push({ id: held.id, x: cx, y: cy, rot: held.rot });
          held = null;
        }
      } else if (h && h !== 'empty') {
        held = { id: h.id, rot: h.rot };
        p.inv.splice(p.inv.indexOf(h), 1);
      }
      return true;
    }
  }
  if (m.c.spells && !held) {
    const b = invMemBtn(L);
    if (mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h) {
      memOpen = true;
      memSel = null;
      return true;
    }
  }
  const hit = invHit(L, mouse.sx, mouse.sy);
  const inside =
    (L.wide &&
      mouse.sx >= L.x - 280 &&
      mouse.sx < L.x + L.pw + 280 &&
      mouse.sy >= L.y - 116 &&
      mouse.sy < L.y + L.ph + 14) ||
    !!hit ||
    (mouse.sx >= L.x && mouse.sx < L.x + L.pw && mouse.sy >= L.y && mouse.sy < L.y + L.ph);
  if (!inside) return false;
  if (!hit) return true;
  if (button === 2) {
    if (!held && hit.entry) useItem(m, hit.entry);
    return true;
  }
  if (held) {
    if (hit.slot) {
      const it = IT[held.id];
      if (slotFor(it) !== hit.slot && !(hit.slot === 'secondary' && it.type === 'weapon')) {
        say(m, 'That does not go there', '#b8b6b0');
        return true;
      }
      const old = m.eq[hit.slot];
      m.eq[hit.slot] = held.id;
      held = old ? { id: old, rot: 0 } : null;
      return true;
    }
    const [w, h] = dims(held.id, held.rot),
      cx = Math.floor((mouse.sx - L.gx) / CELL - (w - 1) / 2),
      cy = Math.floor((mouse.sy - L.gy) / CELL - (h - 1) / 2);
    if (fits(m, held.id, held.rot, cx, cy)) {
      m.inv.push({ id: held.id, x: cx, y: cy, rot: held.rot });
      held = null;
    }
    return true;
  }
  if (hit.slot && m.eq[hit.slot]) {
    held = { id: m.eq[hit.slot], rot: 0 };
    m.eq[hit.slot] = null;
  } else if (hit.entry) {
    held = { id: hit.entry.id, rot: hit.entry.rot };
    m.inv.splice(m.inv.indexOf(hit.entry), 1);
  }
  return true;
}
function closeInv() {
  if (held && ctrl) {
    if (!autoPlace(ctrl, held.id) && !(openProp && autoPlace(openProp, held.id))) {
      const s = slotFor(IT[held.id]);
      if (s && !ctrl.eq[s]) ctrl.eq[s] = held.id;
      else if (s === 'weapon' && !ctrl.eq.secondary) ctrl.eq.secondary = held.id;
      else say(ctrl, 'No room: ' + IT[held.id].name + ' left behind', '#e14b4b', 1.5);
    }
  }
  held = null;
  invOpen = false;
  openProp = null;
}

// ---------- 2-tier modular magic radial (Q) and spell memory ----------
let radial = null,
  memOpen = false,
  memSel = null;
function openRadial() {
  if (!canOpenMagicRadial(ctrl)) return;
  aiming = false;
  rtsRad = null;
  radial = {
    stage: 'category', // 'category' -> 'spell'
    cat: null,
    cx: clamp(mouse.sx, 210, VW - 280),
    cy: clamp(mouse.sy, 195, VH - 195),
    hover: -1,
    moved: false,
  };
}
function radialItems() {
  if (!radial) return [];
  if (radial.stage === 'category') {
    return MAGIC_CATEGORIES.map(c => ({
      kind: 'cat',
      id: c.id,
      cat: c,
      name: c.name,
      color: c.color,
      unlocked: magicCatUnlocked(ctrl, c),
      sub: !c.integrated ? 'LOCKED' : c.clericOnly && !ctrl.c.clerical ? 'CLERIC ONLY' : c.spells.length + ' SPELLS',
    }));
  }
  const cat = radial.cat;
  return (cat ? cat.spells : []).map(id => {
    const sp = SP[id];
    const unlocked = magicSpellUnlocked(ctrl, id);
    const learnable = !unlocked && canLearnSpell(ctrl, id);
    let sub = 'LOCKED';
    // Spell tiers: unknown spells show when they open, and LEARN while you have spells to learn.
    if (!unlocked && sp && magicCatUnlocked(ctrl, cat))
      sub = learnable
        ? 'LEARN · T' + spellTier(id)
        : spellTier(id) > maxSpellTier(ctrl)
          ? 'LV ' + tierLevel(spellTier(id))
          : 'T' + spellTier(id) + ' · NOT LEARNED';
    if (unlocked && sp) {
      if (id === 'simple_heal' || id === 'fatigue_sapping') sub = (sp.manaPerSecond || 3) + ' MP/S';
      else if (id === 'healing_prayer') sub = (sp.mana || 55) + ' MP · ' + (sp.holdTime || 3.5) + 'S';
      else if (sp.manaPerTile) sub = sp.manaPerTile + ' MP/TILE';
      else if (spellCdLeft(ctrl, id) > 0) sub = 'CD ' + Math.ceil(spellCdLeft(ctrl, id)) + 'S';
      else sub = (sp.mana || 0) + ' MP' + (sp.cooldown ? ' / ' + sp.cooldown + 'S' : '');
    }
    return {
      kind: 'spell',
      id,
      name: sp ? sp.name : id,
      color: cat ? cat.color : '#b8b6b0',
      unlocked,
      learnable,
      sub,
    };
  });
}
// More than RADIAL_RING spells: the first 8 sit on an inner ring, the rest on an outer ring (up to 20 per category).
const RADIAL_RING = 8,
  RADIAL_R1 = 150,
  RADIAL_R2 = 265;
const radialDense = () => !!radial && radial.stage === 'spell' && radialItems().length > RADIAL_RING;
function radialLayout() {
  const items = radialItems(),
    n = Math.max(1, items.length);
  if (radialDense()) {
    const nOut = n - RADIAL_RING;
    return items.map((item, i) => {
      const inner = i < RADIAL_RING,
        k = inner ? i : i - RADIAL_RING,
        m = inner ? RADIAL_RING : nOut,
        R = inner ? RADIAL_R1 : RADIAL_R2,
        a = -Math.PI / 2 + (k / m) * Math.PI * 2;
      return Object.assign({}, item, { i, x: radial.cx + Math.cos(a) * R, y: radial.cy + Math.sin(a) * R, a });
    });
  }
  const R = 132;
  return items.map((item, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return Object.assign({}, item, { i, x: radial.cx + Math.cos(a) * R, y: radial.cy + Math.sin(a) * R, a });
  });
}
const memBtn = () => ({ x: radial.cx + (radialDense() ? 330 : 190), y: radial.cy - 20, w: 96, h: 40 });
function updateRadialHover() {
  if (!radial) return;
  const dx = mouse.sx - radial.cx,
    dy = mouse.sy - radial.cy;
  if (Math.hypot(dx, dy) < 42) {
    radial.hover = -1;
    return;
  }
  radial.moved = true;
  const n = radialItems().length;
  if (!n) {
    radial.hover = -1;
    return;
  }
  const turn = (Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2),
    slot = m => ((Math.round(turn * m) % m) + m) % m;
  if (radialDense()) {
    // inner or outer ring by distance from the hub, then the slot by angle
    const outer = Math.hypot(dx, dy) > (RADIAL_R1 + RADIAL_R2) / 2;
    radial.hover = outer ? RADIAL_RING + slot(n - RADIAL_RING) : slot(RADIAL_RING);
    return;
  }
  radial.hover = slot(n);
}
function closeRadial(pick) {
  if (pick && radial && radial.hover >= 0) {
    const items = radialItems(),
      it = items[radial.hover];
    if (it) {
      if (!it.unlocked && it.learnable) {
        learnSpell(ctrl, it.id);
        return;
      }
      if (!it.unlocked) {
        say(ctrl, it.sub === 'CLERIC ONLY' ? 'Cleric only' : it.name + ' not unlocked', '#b8b6b0', 0.8);
        return;
      }
      if (it.kind === 'cat') {
        radial.stage = 'spell';
        radial.cat = it.cat;
        radial.hover = -1;
        radial.moved = false;
        if (radialDense()) {
          // keep both rings and the MEMORY button on screen
          radial.cx = clamp(radial.cx, 330, Math.max(330, VW - 440));
          radial.cy = clamp(radial.cy, 300, Math.max(300, VH - 300));
        }
        sfx('ui_click');
        return;
      }
      if (it.kind === 'spell') {
        ctrl.spell = it.id;
        readyHand(ctrl, 'spell');
        say(ctrl, it.name + ': hold left click to cast', it.color, 0.9);
      }
    }
  }
  radial = null;
}
function radialClick(button) {
  if (!radial) return;
  const b = memBtn();
  if (ctrl.c.spells && mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h) {
    radial = null;
    memOpen = true;
    memSel = null;
    return;
  }
  // Clicking the center box in spell stage returns to categories
  if (
    button === 0 &&
    radial.stage === 'spell' &&
    Math.abs(mouse.sx - radial.cx) <= 50 &&
    Math.abs(mouse.sy - radial.cy) <= 20
  ) {
    radial.stage = 'category';
    radial.cat = null;
    radial.hover = -1;
    sfx('ui_click');
    return;
  }
  updateRadialHover();
  if (button === 0 && radial.hover >= 0) closeRadial(true);
  else if (button === 2) {
    if (radial.stage === 'spell') {
      radial.stage = 'category';
      radial.cat = null;
      radial.hover = -1;
    } else radial = null;
  }
}
function drawRadial() {
  if (!radial || !ctrl) return;
  updateRadialHover();
  ctx.fillStyle = 'rgba(0,0,0,.48)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  const layout = radialLayout();
  for (const s of layout) {
    const on = s.i === radial.hover,
      cur = s.kind === 'spell' && s.id === ctrl.spell,
      locked = !s.unlocked,
      learn = !!s.learnable,
      dense = radialDense(),
      w = dense ? 104 : 112,
      h = dense ? 44 : 56;
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - w / 2 + 5, s.y - h / 2 + 5, w, h);
    ctx.fillStyle = locked ? '#1f1d1b' : on ? '#e9e4d4' : '#242426';
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.fillStyle = locked ? '#555558' : s.color;
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, 6);
    ctx.strokeStyle = learn ? '#7fe3ff' : cur ? '#f0ede4' : locked ? '#3a3631' : on ? '#f0ede4' : '#5e5850';
    ctx.lineWidth = cur || learn || (on && !locked) ? 3 : 2;
    ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.lineWidth = 1;
    ctx.fillStyle = learn ? (on ? '#f0ede4' : '#bfeefa') : locked ? '#5e5850' : on ? '#000' : '#e9e4d4';
    ctx.font = (dense ? 'bold 10px' : 'bold 12px') + ' "Courier New",monospace';
    ctx.fillText(s.name.toUpperCase(), s.x, s.y + (dense ? 1 : 3), w - 6);
    ctx.font = '10px "Courier New",monospace';
    ctx.fillStyle = learn ? '#7fe3ff' : locked ? '#555558' : on ? '#3a3631' : s.color;
    ctx.fillText(s.sub, s.x, s.y + (dense ? 15 : 19), w - 6);
  }
  // Center hub
  const hv = radial.hover >= 0 ? layout[radial.hover] : null;
  ctx.fillStyle = '#000';
  ctx.fillRect(radial.cx - 52, radial.cy - 20, 104, 40);
  ctx.strokeStyle = '#f0ede4';
  ctx.lineWidth = 2;
  ctx.strokeRect(radial.cx - 52, radial.cy - 20, 104, 40);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 11px "Courier New",monospace';
  const centerLabel =
    radial.stage === 'spell' ? (hv ? hv.name.toUpperCase() : 'BACK') : hv ? hv.name.toUpperCase() : 'CATEGORIES';
  ctx.fillText(centerLabel, radial.cx, radial.cy + 4);
  if (ctrl.c.spells) {
    const b = memBtn(),
      bon = mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
    ctx.fillStyle = '#000';
    ctx.fillRect(b.x + 4, b.y + 4, b.w, b.h);
    ctx.fillStyle = bon ? '#f0ede4' : '#e9e4d4';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.fillText('MEMORY', b.x + b.w / 2, b.y + 17);
    ctx.font = '10px "Courier New",monospace';
    ctx.fillText(ctrl.mem.length + ' stored', b.x + b.w / 2, b.y + 31);
  }
  ctx.fillStyle = '#e9e4d4';
  ctx.font = '12px "Courier New",monospace';
  ctx.fillText(
    radial.stage === 'category'
      ? 'click a magic category   greyed out = locked   right click / ' + keyName(KB.ability) + ': close'
      : (ctrl.spellPicks > 0 ? ctrl.spellPicks + ' to learn: click a LEARN spell   ' : 'click a spell to equip   ') +
          'click center / right click: back   ' +
          keyName(KB.ability) +
          ': close',
    radial.cx,
    radialDense() ? Math.min(VH - 10, radial.cy + RADIAL_R2 + 44) : radial.cy + 195
  );
}
// spell memory: every known spell that is not on the radial. Click one, then a slot, to swap them
// The memory side grows extra columns so a long spell list (up to 100 spells) still fits on screen.
function memLayout() {
  const n = ctrl.slots.length,
    m = Math.max(1, ctrl.mem.length),
    cols = clamp(Math.ceil(m / 8), 2, 8),
    w = 274 + cols * 118,
    rows = Math.max(Math.ceil(n / 2), Math.ceil(m / cols)),
    h = 110 + rows * 44;
  return { x: Math.max(4, (VW - w) / 2), y: Math.max(4, (VH - h) / 2), w, h, rows, cols };
}
function memCells() {
  const L = memLayout(),
    out = [];
  ctrl.slots.forEach((id, i) =>
    out.push({ where: 'slot', i, id, x: L.x + 20 + (i % 2) * 118, y: L.y + 70 + Math.floor(i / 2) * 44, w: 110, h: 38 })
  );
  ctrl.mem.forEach((id, i) =>
    out.push({
      where: 'mem',
      i,
      id,
      x: L.x + 274 + (i % L.cols) * 118,
      y: L.y + 70 + Math.floor(i / L.cols) * 44,
      w: 110,
      h: 38,
    })
  );
  return out;
}
function memClick(button) {
  const L = memLayout();
  if (button === 2 || mouse.sx < L.x || mouse.sx > L.x + L.w || mouse.sy < L.y || mouse.sy > L.y + L.h) {
    memOpen = false;
    memSel = null;
    return;
  }
  const c = memCells().find(c => mouse.sx >= c.x && mouse.sx < c.x + c.w && mouse.sy >= c.y && mouse.sy < c.y + c.h);
  if (!c) return;
  if (!memSel) {
    memSel = { where: c.where, i: c.i };
    return;
  }
  const arr = w => (w === 'slot' ? ctrl.slots : ctrl.mem),
    A = arr(memSel.where),
    B = arr(c.where);
  const a = A[memSel.i],
    b = B[c.i];
  A[memSel.i] = b;
  B[c.i] = a;
  ctrl.mem = ctrl.mem.filter(Boolean); // memory has no gaps; empty radial slots stay empty
  if (!ctrl.slots.includes(ctrl.spell)) ctrl.spell = ctrl.slots.find(Boolean) || null;
  memSel = null;
}
function drawMemory() {
  if (!memOpen || !ctrl) return;
  const L = memLayout();
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  ctx.fillStyle = '#242426';
  ctx.fillRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = '#e9e4d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 15px "Courier New",monospace';
  ctx.fillText('SPELL MEMORY: ' + ctrl.c.name.toUpperCase(), L.x + 20, L.y + 28);
  ctx.fillStyle = '#b8b6b0';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText('RADIAL SLOTS', L.x + 20, L.y + 60);
  ctx.fillText('MEMORY', L.x + 274, L.y + 60);
  ctx.font = '11px "Courier New",monospace';
  ctx.fillText('click one, then another, to swap   right click: close', L.x + 20, L.y + L.h - 14);
  for (const c of memCells()) {
    const sel = memSel && memSel.where === c.where && memSel.i === c.i,
      hov = mouse.sx >= c.x && mouse.sx < c.x + c.w && mouse.sy >= c.y && mouse.sy < c.y + c.h,
      sp = c.id && SP[c.id];
    ctx.fillStyle = sel ? '#f0ede4' : hov ? '#2a2724' : '#0a0908';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = sp ? ELCOL[spellEl(c.id)] : '#3a3631';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.lineWidth = 1;
    ctx.fillStyle = sel ? '#000' : sp ? '#e9e4d4' : '#555558';
    ctx.font = 'bold 11px "Courier New",monospace';
    ctx.fillText(
      (c.where === 'slot' ? c.i + 1 + ' ' : '') + (sp ? sp.name.toUpperCase() : 'EMPTY'),
      c.x + 6,
      c.y + 16,
      c.w - 10
    );
    if (sp) {
      ctx.font = '10px "Courier New",monospace';
      ctx.fillText(sp.manaPerTile ? sp.manaPerTile + ' MP/TILE' : sp.mana + ' MP', c.x + 6, c.y + 30);
    }
  }
  if (!ctrl.mem.length) {
    ctx.fillStyle = '#555558';
    ctx.font = '11px "Courier New",monospace';
    ctx.fillText('nothing stored yet', L.x + 274, L.y + 88);
  }
}

// heal radial: hold the healing key, point at an item, let go
let healRad = null,
  healDown = null;
function healSlots() {
  const n = HEALS.length;
  return HEALS.map((id, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { id, i, x: healRad.cx + Math.cos(a) * 80, y: healRad.cy + Math.sin(a) * 80 };
  });
}
function updateHealHover() {
  if (!healRad) return;
  const dx = mouse.sx - healRad.cx,
    dy = mouse.sy - healRad.cy;
  if (Math.hypot(dx, dy) < 28) {
    healRad.hover = -1;
    return;
  }
  let best = -1,
    bd = 1e9;
  for (const s of healSlots()) {
    const d = Math.hypot(mouse.sx - s.x, mouse.sy - s.y);
    if (d < bd) {
      bd = d;
      best = s.i;
    }
  }
  healRad.hover = best;
}
function drawHealRadial() {
  if (!healRad || !ctrl) return;
  updateHealHover();
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  for (const s of healSlots()) {
    const on = s.i === healRad.hover,
      it = IT[s.id],
      n = ctrl.inv.filter(e => e.id === s.id).length,
      w = 104,
      h = 50;
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - w / 2 + 5, s.y - h / 2 + 5, w, h);
    ctx.fillStyle = on ? '#e9e4d4' : '#242426';
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.fillStyle = it.color;
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, 6);
    ctx.strokeStyle = s.id === ctrl.healPick ? '#f0ede4' : '#555558';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.lineWidth = 1;
    ctx.fillStyle = on ? '#000' : n ? '#e9e4d4' : '#555558';
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.fillText(it.name.toUpperCase(), s.x, s.y + 2);
    ctx.font = '11px "Courier New",monospace';
    ctx.fillText('x' + n + '  +' + it.heal + ' HP', s.x, s.y + 17);
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(healRad.cx - 30, healRad.cy - 12, 60, 24);
  ctx.fillStyle = '#c63d3d';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText('HEAL', healRad.cx, healRad.cy + 4);
}
function weaponLabel(m, id) {
  const remaining = m.reloads[id];
  return IT[id].name + (remaining > 0 ? ' · ' + remaining.toFixed(1) + 's' : '');
}
function drawHotbar() {
  if (!ctrl || state !== 'play' || invOpen || skillsOpen) return;
  const items = [
    [keyName(KB.mainWeapon), ctrl.eq.weapon ? weaponLabel(ctrl, ctrl.eq.weapon) : 'Unarmed', ctrl.hand === 'weapon'],
    [
      keyName(KB.secondaryWeapon),
      ctrl.eq.secondary ? weaponLabel(ctrl, ctrl.eq.secondary) : 'No secondary',
      ctrl.hand === 'secondary',
    ],
    [
      keyName(KB.torch),
      ctrl.eq.offhand || ctrl.inv.some(e => IT[e.id].type === 'light') ? 'Torch' : 'No torch',
      ctrl.hand === 'offhand',
    ],
    [
      keyName(KB.healing),
      ctrl.healPick
        ? IT[ctrl.healPick].name + ' x' + ctrl.inv.filter(e => e.id === ctrl.healPick).length
        : 'No healing',
      ctrl.hand === 'heal',
    ],
  ];
  // magic users: the spell picked from the E radial is its own hand (left click casts it)
  if (canOpenMagicRadial(ctrl))
    items.push([
      keyName(KB.ability),
      ctrl.spell && SP[ctrl.spell] ? SP[ctrl.spell].name : 'No spell',
      ctrl.hand === 'spell',
    ]);

  const w = Math.min(170, Math.floor(VW / items.length) - 10),
    x0 = (VW - (w + 8) * items.length + 8) / 2,
    y = VH - 85;
  items.forEach(([k, t, on], i) => {
    const x = x0 + i * (w + 8);
    drawSlate(x, y, w, 32, on ? '#f0ede4' : '#555558');
    ctx.fillStyle = on ? '#f0ede4' : '#bcb9b3';
    ctx.textAlign = 'center';
    ctx.font = '16px Cormorant, Georgia';
    ctx.fillText(k + '   ' + t, x + w / 2, y + 21, w - 12);
    ctx.fillText('◆', x + w / 2, y + 4, 9);
  });
}

// ---------- F1 RTS 2-step teammate radial ----------
let rtsRad = null;
function rtsTeammates() {
  return (party || []).filter(m => m !== ctrl && m.hp > 0);
}
function openRtsRadial() {
  const mates = rtsTeammates();
  if (!mates.length) {
    if (ctrl) say(ctrl, 'No AI teammates', '#b8b6b0', 0.8);
    return;
  }
  aiming = false;
  radial = null;
  rtsRad = {
    stage: 'member', // 'member' -> 'command'
    target: null,
    cx: clamp(mouse.sx || VW / 2, 220, VW - 220),
    cy: clamp(mouse.sy || VH / 2, 200, VH - 200),
    hover: -1,
  };
}
function closeRtsRadial() {
  rtsRad = null;
}
function rtsFlagSummary(m) {
  const a = m.rts.allowed;
  const tags = [];
  if (a.melee) tags.push('MEL');
  if (a.ranged) tags.push('RNG');
  if (a.clerical) tags.push('CLR');
  if (a.magic) tags.push('MAG');
  return (AI_DIST[m.rts.dist] ? AI_DIST[m.rts.dist].label : 'MID') + ' · ' + (tags.length ? tags.join(' ') : 'HOLD');
}
function rtsItems() {
  if (!rtsRad) return [];
  if (rtsRad.stage === 'member') {
    return rtsTeammates().map(m => ({
      kind: 'member',
      member: m,
      label: m.c.name.toUpperCase(),
      sub: rtsFlagSummary(m),
      color: m.c.color,
      active: false,
    }));
  }
  const t = rtsRad.target;
  if (!t) return [];
  return [
    {
      kind: 'dist',
      key: 'close',
      label: 'DIST: CLOSE',
      sub: 'FRONT RANK',
      color: '#e14b4b',
      active: t.rts.dist === 'close',
    },
    { kind: 'dist', key: 'mid', label: 'DIST: MID', sub: '2ND RANK', color: '#f0ede4', active: t.rts.dist === 'mid' },
    { kind: 'dist', key: 'far', label: 'DIST: FAR', sub: 'BACK RANK', color: '#4ba8e1', active: t.rts.dist === 'far' },
    {
      kind: 'flag',
      key: 'melee',
      label: 'MELEE',
      sub: t.rts.allowed.melee ? 'ALLOWED' : 'OFF',
      color: t.rts.allowed.melee ? '#7ee07e' : '#c63d3d',
      active: t.rts.allowed.melee,
    },
    {
      kind: 'flag',
      key: 'ranged',
      label: 'RANGED',
      sub: t.rts.allowed.ranged ? 'ALLOWED' : 'OFF',
      color: t.rts.allowed.ranged ? '#7ee07e' : '#c63d3d',
      active: t.rts.allowed.ranged,
    },
    {
      kind: 'flag',
      key: 'clerical',
      label: 'CLERICAL',
      sub: t.rts.allowed.clerical ? 'ALLOWED' : 'OFF',
      color: t.rts.allowed.clerical ? '#7ee07e' : '#c63d3d',
      active: t.rts.allowed.clerical,
    },
    {
      kind: 'flag',
      key: 'magic',
      label: 'MAGIC',
      sub: t.rts.allowed.magic ? 'ALLOWED' : 'OFF',
      color: t.rts.allowed.magic ? '#7ee07e' : '#c63d3d',
      active: t.rts.allowed.magic,
    },
  ];
}
function rtsLayout() {
  const items = rtsItems(),
    n = Math.max(1, items.length),
    R = rtsRad.stage === 'member' ? 124 : 146;
  return items.map((it, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return Object.assign({}, it, { i, x: rtsRad.cx + Math.cos(a) * R, y: rtsRad.cy + Math.sin(a) * R, a });
  });
}
function updateRtsHover() {
  if (!rtsRad) return;
  const dx = mouse.sx - rtsRad.cx,
    dy = mouse.sy - rtsRad.cy;
  if (Math.hypot(dx, dy) < 44) {
    rtsRad.hover = -1;
    return;
  }
  const n = rtsItems().length;
  if (!n) {
    rtsRad.hover = -1;
    return;
  }
  rtsRad.hover = ((Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n;
}
function rtsClick(button) {
  if (!rtsRad) return;
  if (button === 2) {
    if (rtsRad.stage === 'command') {
      rtsRad.stage = 'member';
      rtsRad.target = null;
      rtsRad.hover = -1;
    } else closeRtsRadial();
    return;
  }
  if (button !== 0) return;
  if (rtsRad.stage === 'command' && Math.abs(mouse.sx - rtsRad.cx) <= 56 && Math.abs(mouse.sy - rtsRad.cy) <= 22) {
    rtsRad.stage = 'member';
    rtsRad.target = null;
    rtsRad.hover = -1;
    sfx('ui_click');
    return;
  }
  updateRtsHover();
  const items = rtsItems(),
    it = rtsRad.hover >= 0 ? items[rtsRad.hover] : null;
  if (!it) return;
  sfx('ui_click');
  if (it.kind === 'member') {
    rtsRad.stage = 'command';
    rtsRad.target = it.member;
    rtsRad.hover = -1;
    return;
  }
  if (it.kind === 'dist' && rtsRad.target) {
    rtsRad.target.rts.dist = it.key;
    say(rtsRad.target, 'Range: ' + it.key.toUpperCase(), '#f0ede4', 0.8);
    return;
  }
  if (it.kind === 'flag' && rtsRad.target) {
    rtsRad.target.rts.allowed[it.key] = !rtsRad.target.rts.allowed[it.key];
    say(
      rtsRad.target,
      it.key.toUpperCase() + (rtsRad.target.rts.allowed[it.key] ? ' ON' : ' OFF'),
      rtsRad.target.rts.allowed[it.key] ? '#7ee07e' : '#c63d3d',
      0.8
    );
  }
}
function drawRtsRadial() {
  if (!rtsRad || !ctrl) return;
  updateRtsHover();
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  const layout = rtsLayout();
  for (const s of layout) {
    const on = s.i === rtsRad.hover,
      w = rtsRad.stage === 'member' ? 136 : 112,
      h = 54;
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - w / 2 + 5, s.y - h / 2 + 5, w, h);
    ctx.fillStyle = on ? '#e9e4d4' : '#242426';
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, 6);
    ctx.strokeStyle = s.active ? '#f0ede4' : on ? '#f0ede4' : '#5e5850';
    ctx.lineWidth = s.active || on ? 3 : 2;
    ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.lineWidth = 1;
    ctx.fillStyle = on ? '#000' : '#e9e4d4';
    ctx.font = 'bold 11px "Courier New",monospace';
    ctx.fillText(s.label, s.x, s.y + 3);
    ctx.font = '10px "Courier New",monospace';
    ctx.fillStyle = on ? '#3a3631' : s.color;
    ctx.fillText(s.sub, s.x, s.y + 18);
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(rtsRad.cx - 58, rtsRad.cy - 22, 116, 44);
  ctx.strokeStyle = '#f0ede4';
  ctx.lineWidth = 2;
  ctx.strokeRect(rtsRad.cx - 58, rtsRad.cy - 22, 116, 44);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText(
    rtsRad.stage === 'member' ? 'RTS TEAM' : rtsRad.target ? rtsRad.target.c.name.toUpperCase().slice(0, 14) : 'BACK',
    rtsRad.cx,
    rtsRad.cy - 2
  );
  ctx.fillStyle = '#b8b0a0';
  ctx.font = '10px "Courier New",monospace';
  ctx.fillText(rtsRad.stage === 'member' ? 'SELECT ALLY' : 'CLICK: BACK', rtsRad.cx, rtsRad.cy + 14);
  ctx.fillStyle = '#e9e4d4';
  ctx.font = '12px "Courier New",monospace';
  ctx.fillText(
    rtsRad.stage === 'member'
      ? 'click a teammate to set distance and combat rules   F1 / right click: close'
      : 'click distance or toggle combat types   center / right click: back   F1: close',
    rtsRad.cx,
    rtsRad.cy + 205
  );
}
