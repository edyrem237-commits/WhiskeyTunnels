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
  const x = VW - pw - 16,
    y = Math.max(16, (VH - ph) / 2);
  return {
    x,
    y,
    pw,
    ph,
    gx: x + 20,
    gy: y + 170,
    slots: {
      weapon: { x: x + 20, y: y + 50, w: 70, h: 96 },
      secondary: { x: x + 96, y: y + 50, w: 70, h: 96 },
      offhand: { x: x + 172, y: y + 50, w: 64, h: 96 },
      body: { x: x + 242, y: y + 50, w: pw - 262, h: 96 },
    },
  };
}
function itemBox(x, y, w, h, id, a) {
  const it = IT[id];
  ctx.globalAlpha = a;
  ctx.fillStyle = shade(it.color, 0.45);
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = it.color;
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
      ctx.fillStyle = (x + y) & 1 ? '#1b1a17' : '#211f1c';
      ctx.fillRect(gx + x * CELL, gy + y * CELL, CELL, CELL);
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
    ctx.fillStyle = '#141311';
    ctx.fillRect(P.x, P.y, P.pw, P.ph);
    ctx.strokeStyle = p.d.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(P.x, P.y, P.pw, P.ph);
    ctx.lineWidth = 1;
    ctx.fillStyle = '#f3c76a';
    ctx.font = 'bold 15px "Courier New",monospace';
    ctx.textAlign = 'left';
    ctx.fillText(p.d.name.toUpperCase() + ' ' + p.gw + 'x' + p.gh, P.x + 20, P.y + 28);
    drawGrid(p, P.gx, P.gy);
    ctx.fillStyle = '#8c8578';
    ctx.font = '11px "Courier New",monospace';
    ctx.fillText(p.inv.length ? 'drag items to your pack' : 'empty', P.gx, P.gy + p.gh * CELL + 18);
    ctx.fillText('E: close', P.gx, P.gy + p.gh * CELL + 32);
    if (held) drawHeldTarget(p, P.gx, P.gy);
  }
  const L = invLayout(),
    m = ctrl;
  invRects = L;
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.pw, L.ph);
  ctx.fillStyle = '#141311';
  ctx.fillRect(L.x, L.y, L.pw, L.ph);
  ctx.strokeStyle = '#e9e4d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(L.x, L.y, L.pw, L.ph);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#f3c76a';
  ctx.font = 'bold 15px "Courier New",monospace';
  ctx.textAlign = 'left';
  ctx.fillText('PACK: ' + m.c.name.toUpperCase(), L.x + 20, L.y + 28, m.c.spells ? L.pw - 180 : L.pw - 40);
  for (const [k, r] of Object.entries(L.slots)) {
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#4a453e';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#8c8578';
    ctx.font = 'bold 10px "Courier New",monospace';
    ctx.fillText(k === 'offhand' ? 'TORCH' : k === 'weapon' ? 'PRIMARY' : k.toUpperCase(), r.x + 3, r.y - 4);
    if (m.eq[k]) itemBox(r.x, r.y, r.w, r.h, m.eq[k], 1);
  }
  ctx.fillStyle = '#8c8578';
  ctx.fillText('GRID ' + INV.width + 'x' + INV.height, L.gx, L.gy - 6);
  drawGrid(m, L.gx, L.gy);
  ctx.fillStyle = '#8c8578';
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
            say(m, 'No room in the pack', '#8c8578');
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
  const inside = mouse.sx >= L.x && mouse.sx < L.x + L.pw && mouse.sy >= L.y && mouse.sy < L.y + L.ph;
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
        say(m, 'That does not go there', '#8c8578');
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

// ---------- magic radial (Q) and spell memory ----------
let radial = null,
  memOpen = false,
  memSel = null;
function openRadial() {
  aiming = false;
  radial = { cx: clamp(mouse.sx, 200, VW - 280), cy: clamp(mouse.sy, 190, VH - 190), hover: -1, moved: false };
}
function radialLayout() {
  const n = ctrl.slots.length,
    R = 128;
  return ctrl.slots.map((id, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { id, i, x: radial.cx + Math.cos(a) * R, y: radial.cy + Math.sin(a) * R, a };
  });
}
const memBtn = () => ({ x: radial.cx + 186, y: radial.cy - 20, w: 96, h: 40 });
function updateRadialHover() {
  if (!radial) return;
  const dx = mouse.sx - radial.cx,
    dy = mouse.sy - radial.cy;
  if (Math.hypot(dx, dy) < 40) {
    radial.hover = -1;
    return;
  }
  radial.moved = true;
  const n = ctrl.slots.length;
  radial.hover = ((Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n;
}
function closeRadial(pick) {
  if (pick && radial && radial.hover >= 0 && ctrl.slots[radial.hover]) {
    ctrl.spell = ctrl.slots[radial.hover];
    say(ctrl, SP[ctrl.spell].name, ELCOL[spellEl(ctrl.spell)], 0.6);
  }
  radial = null;
}
function radialClick(button) {
  const b = memBtn();
  if (mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h) {
    radial = null;
    memOpen = true;
    memSel = null;
    return;
  }
  updateRadialHover();
  if (button === 0 && radial.hover >= 0) closeRadial(true);
  else if (button === 2) radial = null;
}
function drawRadial() {
  if (!radial || !ctrl) return;
  updateRadialHover();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  for (const s of radialLayout()) {
    const on = s.i === radial.hover,
      cur = s.id && s.id === ctrl.spell,
      sp = s.id && SP[s.id],
      col = sp ? ELCOL[spellEl(s.id)] : '#3a3631';
    const w = 92,
      h = 56;
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - w / 2 + 5, s.y - h / 2 + 5, w, h);
    ctx.fillStyle = on ? '#e9e4d4' : '#141311';
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.fillStyle = col;
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, 6);
    ctx.strokeStyle = cur ? '#f3c76a' : '#4a453e';
    ctx.lineWidth = cur ? 3 : 2;
    ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.lineWidth = 1;
    ctx.fillStyle = on ? '#000' : '#8c8578';
    ctx.font = 'bold 10px "Courier New",monospace';
    ctx.fillText(String(s.i + 1), s.x - w / 2 + 8, s.y - h / 2 + 18);
    if (sp) {
      ctx.fillStyle = on ? '#000' : '#e9e4d4';
      ctx.font = 'bold 12px "Courier New",monospace';
      ctx.fillText(sp.name.toUpperCase(), s.x, s.y + 4);
      ctx.font = '11px "Courier New",monospace';
      ctx.fillStyle = on ? '#3a3631' : col;
      ctx.fillText(sp.manaPerTile ? sp.manaPerTile + ' MP/TILE' : sp.mana + ' MP', s.x, s.y + 19);
    } else {
      ctx.fillStyle = '#4a453e';
      ctx.font = '11px "Courier New",monospace';
      ctx.fillText('EMPTY', s.x, s.y + 6);
    }
  }
  // centre: what is under the cursor
  const hv = radial.hover >= 0 && ctrl.slots[radial.hover];
  ctx.fillStyle = '#000';
  ctx.fillRect(radial.cx - 46, radial.cy - 18, 92, 36);
  ctx.strokeStyle = '#f3c76a';
  ctx.strokeRect(radial.cx - 46, radial.cy - 18, 92, 36);
  ctx.fillStyle = '#f3c76a';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText(hv ? SP[hv].name.toUpperCase() : 'MAGIC', radial.cx, radial.cy + 4);
  const b = memBtn(),
    bon = mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
  ctx.fillStyle = '#000';
  ctx.fillRect(b.x + 4, b.y + 4, b.w, b.h);
  ctx.fillStyle = bon ? '#f3c76a' : '#e9e4d4';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#000';
  ctx.font = 'bold 12px "Courier New",monospace';
  ctx.fillText('MEMORY', b.x + b.w / 2, b.y + 17);
  ctx.font = '10px "Courier New",monospace';
  ctx.fillText(ctrl.mem.length + ' stored', b.x + b.w / 2, b.y + 31);
  ctx.fillStyle = '#e9e4d4';
  ctx.font = '12px "Courier New",monospace';
  ctx.fillText(
    'point and click (or let go of ' +
      keyName(KB.spellCycle) +
      ') to pick   right click / ' +
      keyName(KB.spellCycle) +
      ': close',
    radial.cx,
    radial.cy + 190
  );
}
// spell memory: every known spell that is not on the radial. Click one, then a slot, to swap them
function memLayout() {
  const n = ctrl.slots.length,
    w = 520,
    rows = Math.max(Math.ceil(n / 2), Math.ceil(Math.max(1, ctrl.mem.length) / 2)),
    h = 110 + rows * 44;
  return { x: (VW - w) / 2, y: (VH - h) / 2, w, h, rows };
}
function memCells() {
  const L = memLayout(),
    out = [];
  ctrl.slots.forEach((id, i) =>
    out.push({ where: 'slot', i, id, x: L.x + 20 + (i % 2) * 118, y: L.y + 70 + Math.floor(i / 2) * 44, w: 110, h: 38 })
  );
  ctrl.mem.forEach((id, i) =>
    out.push({ where: 'mem', i, id, x: L.x + 274 + (i % 2) * 118, y: L.y + 70 + Math.floor(i / 2) * 44, w: 110, h: 38 })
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
  ctx.fillStyle = '#141311';
  ctx.fillRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = '#e9e4d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3c76a';
  ctx.font = 'bold 15px "Courier New",monospace';
  ctx.fillText('SPELL MEMORY: ' + ctrl.c.name.toUpperCase(), L.x + 20, L.y + 28);
  ctx.fillStyle = '#8c8578';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText('RADIAL SLOTS', L.x + 20, L.y + 60);
  ctx.fillText('MEMORY', L.x + 274, L.y + 60);
  ctx.font = '11px "Courier New",monospace';
  ctx.fillText('click one, then another, to swap   right click: close', L.x + 20, L.y + L.h - 14);
  for (const c of memCells()) {
    const sel = memSel && memSel.where === c.where && memSel.i === c.i,
      hov = mouse.sx >= c.x && mouse.sx < c.x + c.w && mouse.sy >= c.y && mouse.sy < c.y + c.h,
      sp = c.id && SP[c.id];
    ctx.fillStyle = sel ? '#f3c76a' : hov ? '#2a2724' : '#0a0908';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = sp ? ELCOL[spellEl(c.id)] : '#3a3631';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.lineWidth = 1;
    ctx.fillStyle = sel ? '#000' : sp ? '#e9e4d4' : '#4a453e';
    ctx.font = 'bold 11px "Courier New",monospace';
    ctx.fillText((c.where === 'slot' ? c.i + 1 + ' ' : '') + (sp ? sp.name.toUpperCase() : 'EMPTY'), c.x + 6, c.y + 16);
    if (sp) {
      ctx.font = '10px "Courier New",monospace';
      ctx.fillText(sp.manaPerTile ? sp.manaPerTile + ' MP/TILE' : sp.mana + ' MP', c.x + 6, c.y + 30);
    }
  }
  if (!ctrl.mem.length) {
    ctx.fillStyle = '#4a453e';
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
    ctx.fillStyle = on ? '#e9e4d4' : '#141311';
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.fillStyle = it.color;
    ctx.fillRect(s.x - w / 2, s.y - h / 2, w, 6);
    ctx.strokeStyle = s.id === ctrl.healPick ? '#f3c76a' : '#4a453e';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    ctx.lineWidth = 1;
    ctx.fillStyle = on ? '#000' : n ? '#e9e4d4' : '#4a453e';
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
  if (!ctrl || state !== 'play') return;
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

  const w = Math.min(170, Math.floor(VW / items.length) - 10),
    x0 = (VW - (w + 8) * items.length + 8) / 2,
    y = VH - 78;
  items.forEach(([k, t, on], i) => {
    const x = x0 + i * (w + 8);
    ctx.fillStyle = '#000';
    ctx.fillRect(x + 3, y + 3, w, 24);
    ctx.fillStyle = on ? '#f3c76a' : '#141311';
    ctx.fillRect(x, y, w, 24);
    ctx.strokeStyle = '#4a453e';
    ctx.strokeRect(x, y, w, 24);
    ctx.fillStyle = on ? '#000' : '#b8b0a0';
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.textAlign = 'left';
    ctx.fillText(k + '  ' + t.toUpperCase(), x + 8, y + 16, w - 16);
  });
}
