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
  // the arch keeps its own shape: as wide as the panel, or a smaller one in the middle when there is little room above
  const art = gameArt.arch,
    shape = art.naturalWidth ? art.naturalHeight / art.naturalWidth : 0,
    cap = Math.min(y - 4, w * 1.042 * shape),
    aw = shape ? cap / shape : 0;
  drawSlate(x, y, w, h);
  ctx.fillStyle = '#343437';
  for (const left of [x, x + w - 7]) ctx.fillRect(left, y, 7, h);
  if (cap > 20) ctx.drawImage(art, x + (w - aw) / 2, y - cap + 3, aw, cap);
}
function woodBackdrop() {
  ctx.fillStyle = '#321b16';
  ctx.fillRect(0, 0, VW, VH);
  const { wood } = gameArt;
  if (!wood.naturalWidth) return;
  // fills the screen at its own shape; what doesn't fit is cut off
  const k = Math.max(VW / wood.naturalWidth, VH / wood.naturalHeight),
    w = wood.naturalWidth * k,
    h = wood.naturalHeight * k;
  ctx.drawImage(wood, (VW - w) / 2, (VH - h) / 2, w, h);
}
// ---------- shared Gothic UI kit for canvas panels (matches the menus, Settings and the keyboard map) ----------
const UI = {
  paper: '#f0ede4',
  ink: '#19191a',
  face: '#1e1e20',
  edge: '#565658',
  muted: '#b8b6b0',
  dim: '#6b6964',
};
const uiDisplay = px => px + 'px Cormorant, Georgia';
const uiText = (px, bold = false) => (bold ? '600 ' : '') + px + 'px system-ui';
/** Button-like tile: charcoal face and a thin edge; hovered it turns ivory with dark type, like the menu buttons. */
function drawUiTile(x, y, w, h, { on = false, cur = false, locked = false, accent = '' } = {}) {
  ctx.fillStyle = locked ? '#1a1a1c' : on ? UI.paper : UI.face;
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = cur && !on ? 2 : 1;
  const i = ctx.lineWidth / 2;
  ctx.strokeStyle = on || cur ? UI.paper : locked ? '#353537' : UI.edge;
  ctx.strokeRect(x + i, y + i, w - i * 2, h - i * 2);
  ctx.lineWidth = 1;
  if (accent) {
    ctx.fillStyle = locked ? '#3a3a3d' : accent;
    ctx.fillRect(x, y, 4, h);
  }
}
/** Type colour for a tile drawn with the same options. */
const uiTileInk = ({ on = false, locked = false } = {}) => (locked ? UI.dim : on ? UI.ink : UI.paper);
/** Small charcoal label box centred on (cx, cy): world prompts, cursor tags, status lines. Returns its rect. */
function drawUiTag(
  cx,
  cy,
  text,
  { font = uiText(12, true), color = UI.paper, accent = '', edge = UI.edge, h = 20 } = {}
) {
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 16 + (accent ? 4 : 0),
    x = Math.round(cx - w / 2),
    y = Math.round(cy - h / 2);
  ctx.fillStyle = '#242426f2';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (accent) {
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 4, h);
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx + (accent ? 2 : 0), y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return { x, y, w, h };
}
/** Hint line under a radial or panel, on a charcoal strip so it reads over the world. */
function drawUiHint(cx, cy, text) {
  drawUiTag(cx, cy, touchWords(text), { font: uiText(12), color: '#dedbd3', edge: '#3c3c3e', h: 22 });
}
// Inventory side panel, magic radial, spell memory, heal radial.
// ---------- inventory: one arch panel on the left side; the game stays visible on the right ----------
let invOpen = false,
  held = null,
  invRects = null,
  openProp = null;
const CELL = 34;
const INV_SLOTS = ['weapon', 'secondary', 'offhand', 'body'];
function invLayout() {
  const gw = INV.width * CELL,
    gh = INV.height * CELL,
    pw = Math.max(300, gw + 48),
    // a phone is too low for the details under the grid: they go beside the satchel
    ph = 44 + 140 + 22 + gh + (touchOn ? 14 : 44 + 92),
    x = 16 + touchSafe.l,
    y = Math.max(16, Math.min(118, VH - ph - 16));
  const sw = Math.floor((pw - 56) / 2),
    gy = y + 44 + 140 + 22;
  /** @type {Record<string, {x: number, y: number, w: number, h: number}>} */
  const slots = {};
  INV_SLOTS.forEach((k, i) => {
    slots[k] = { x: x + 24 + (i % 2) * (sw + 8), y: y + 62 + Math.floor(i / 2) * 70, w: sw, h: 44 };
  });
  return {
    x,
    y,
    pw,
    ph,
    gx: x + Math.floor((pw - gw) / 2),
    gy,
    slots,
    detailX: touchOn ? x + pw + 40 : x + 24,
    detailY: touchOn ? VH - 100 : gy + gh + 48,
  };
}
/** Hovered or held item details at the bottom of the satchel panel. */
function drawInvDetails(L) {
  const hit = invHit(L, mouse.sx, mouse.sy),
    shopEntry = !held && !hit ? shopHover(L) : null;
  const id = held?.id || shopEntry?.id || (hit?.slot ? ctrl.eq[hit.slot] : hit?.entry?.id);
  const it = IT[id],
    x = L.detailX,
    y = L.detailY;
  if (touchOn) drawSlate(x - 16, y - 12, L.pw - 16, 104);
  ctx.fillStyle = '#49494b';
  ctx.fillRect(x, y - 4, L.pw - 48, 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(21);
  ctx.fillText(it ? it.name : touchOn ? 'Tap an item' : 'Hover over an item', x, y + 20, L.pw - 48);
  if (!it) return;
  const [w, h] = dims(id, held?.rot || hit?.entry?.rot || 0);
  ctx.font = uiText(13);
  ctx.fillStyle = '#dedbd3';
  const lines = [
    it.type + '   ' + w + ' × ' + h,
    [
      it.heal ? 'Heals +' + fmtNum(shown(it.heal, ctrl)) : '',
      it.damage ? 'Damage ' + fmtNum(shown(it.damage * (it.range ? 1 : ctrl.c.meleeDamage || 1), ctrl)) : '',
      it.range ? 'Range ' + it.range : '',
      it.shape === 'musket' ? 'Reload ' + musketLoadTime(it).toFixed(1) + ' s' : '',
      it.shape === 'crossbow' ? 'Reload ' + it.reload.toFixed(1) + ' s' : '',
      ...(it.type === 'weapon' ? focusText(it, ctrl) : []),
    ]
      .filter(Boolean)
      .join('   '),
    [
      it.tier ? 'Tier ' + it.tier + (it.weaponClass && CL[it.weaponClass] ? ' · ' + CL[it.weaponClass].name : '') : '',
      shopEntry
        ? 'Price ' + buyPrice(id) + ' ' + currency()
        : openProp && openProp.d.shop
          ? 'Sells for ' + sellPrice(id) + ' ' + currency()
          : itemValue(id)
            ? 'Worth ' + itemValue(id) + ' ' + currency()
            : '',
    ]
      .filter(Boolean)
      .join('   '),
  ].filter(Boolean);
  lines.forEach((text, i) => ctx.fillText(text, x, y + 42 + i * 19, L.pw - 48));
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
  const wi = !ic && it.type === 'weapon' ? Weapons2D.icon(id) : null;
  if (wi) {
    // the layered 2D weapon, standing in the box (point up in tall boxes)
    const tall = h >= w && !wi.vertical;
    const long = wi.vertical ? h : Math.max(w, h);
    const k = Math.min((long - 10) / wi.span, ((tall ? w : h) - 6) / Math.max(wi.half, 20));
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (tall) ctx.rotate(-Math.PI / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(wi, -128 * k, -64 * k, 256 * k, 128 * k);
    ctx.restore();
  }
  ctx.fillStyle = '#f0ead8';
  ctx.font = uiText(9, true);
  ctx.textAlign = 'left';
  if (w >= 120) {
    ctx.font = uiDisplay(18);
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
  const pw = Math.max(220, p.gw * CELL + 48),
    ph = p.gh * CELL + 104,
    x = L.x + L.pw + 16;
  return { x, y: L.y, pw, ph, gx: x + Math.floor((pw - p.gw * CELL) / 2), gy: L.y + 52 };
}
/** The trader's item under the mouse, when a trader is open. */
function shopHover(L) {
  if (!openProp || !openProp.d.shop) return null;
  const P = propLayout(L),
    h = gridHit(openProp, P.gx, P.gy, mouse.sx, mouse.sy);
  return h && h !== 'empty' ? h : null;
}
/** Price tags on a trader's shelf: dimmed when you can't afford them. */
function drawPriceTags(p, gx, gy) {
  ctx.font = uiText(11, true);
  ctx.textAlign = 'right';
  for (const e of p.inv) {
    const [w, h] = dims(e.id, e.rot),
      t = String(buyPrice(e.id)),
      tw = ctx.measureText(t).width + 8,
      x = gx + (e.x + w) * CELL - 3,
      y = gy + (e.y + h) * CELL - 3;
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(x - tw, y - 15, tw, 15);
    ctx.fillStyle = coins >= buyPrice(e.id) ? '#e3c26a' : UI.dim;
    ctx.fillText(t, x - 4, y - 4);
  }
  ctx.textAlign = 'left';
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
  const L = invLayout(),
    m = ctrl;
  invRects = L;
  if (openProp) {
    const P = propLayout(L),
      p = openProp;
    drawArchPanel(P.x, P.y, P.pw, P.ph);
    ctx.fillStyle = p.d.color;
    ctx.fillRect(P.x + 7, P.y, P.pw - 14, 3);
    ctx.fillStyle = UI.paper;
    ctx.font = uiDisplay(23);
    ctx.textAlign = 'left';
    ctx.fillText(p.d.name.toUpperCase(), P.x + 24, P.y + 32, P.pw - 90);
    ctx.font = uiText(12);
    ctx.fillStyle = UI.muted;
    ctx.textAlign = 'right';
    if (p.d.shop) {
      ctx.font = uiText(14, true);
      ctx.fillStyle = '#e3c26a';
      ctx.fillText(coins + ' ' + currency().toUpperCase(), P.x + P.pw - 24, P.y + 32);
    } else ctx.fillText(p.gw + ' × ' + p.gh, P.x + P.pw - 24, P.y + 32);
    ctx.textAlign = 'left';
    ctx.font = uiText(12);
    drawGrid(p, P.gx, P.gy);
    ctx.fillStyle = UI.muted;
    if (p.d.shop) {
      drawPriceTags(p, P.gx, P.gy);
      ctx.fillStyle = UI.muted;
      ctx.font = uiText(12);
      ctx.fillText(
        touchWords('Click an item: buy') +
          '   Drop an item here: sell (' +
          Math.round((TR.sellRate ?? 0.4) * 100) +
          '%)',
        P.gx,
        P.gy + p.gh * CELL + 20,
        P.pw - 48
      );
    } else ctx.fillText(p.inv.length ? 'Drag items to your satchel' : 'Empty', P.gx, P.gy + p.gh * CELL + 20);
    if (!touchOn) ctx.fillText(keyName(KB.interact) + ': close', P.gx, P.gy + p.gh * CELL + 37);
    if (held) drawHeldTarget(p, P.gx, P.gy);
  }
  drawArchPanel(L.x, L.y, L.pw, L.ph);
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(25);
  ctx.textAlign = 'left';
  ctx.fillText('SATCHEL', L.x + 24, L.y + 33, m.c.spells ? L.pw - 190 : L.pw - 48);
  for (const [k, r] of Object.entries(L.slots)) {
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = UI.edge;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    ctx.fillStyle = UI.muted;
    ctx.font = uiText(11);
    ctx.fillText(k === 'offhand' ? 'TORCH' : k === 'weapon' ? 'PRIMARY' : k.toUpperCase(), r.x + 1, r.y - 5);
    if (m.eq[k]) itemBox(r.x, r.y, r.w, r.h, m.eq[k], 1);
  }
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(11);
  ctx.fillText('GRID ' + INV.width + ' × ' + INV.height, L.gx, L.gy - 7);
  ctx.textAlign = 'right';
  ctx.fillText('ITEMS ' + m.inv.length, L.gx + INV.width * CELL, L.gy - 7);
  ctx.textAlign = 'left';
  drawGrid(m, L.gx, L.gy);
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(12);
  if (!touchOn) {
    ctx.fillText(
      held ? 'Click outside: drop on the floor' : 'Click: pick up / place   ' + keyName(KB.rotate) + ': rotate',
      L.gx,
      L.gy + INV.height * CELL + 18
    );
    ctx.fillText(
      'Right click: use or equip   ' + keyName(KB.inventory) + ': close',
      L.gx,
      L.gy + INV.height * CELL + 35
    );
  }
  drawInvDetails(L);
  if (m.c.spells) {
    const b = invMemBtn(L),
      on = !held && mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
    drawUiTile(b.x, b.y, b.w, b.h, { on });
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = uiDisplay(16);
    ctx.textAlign = 'center';
    ctx.fillText('Spell memory (' + m.mem.length + ')', b.x + b.w / 2, b.y + 17, b.w - 8);
    ctx.textAlign = 'left';
  }
  if (held) {
    drawHeldTarget(m, L.gx, L.gy);
    const [w, h] = dims(held.id, held.rot);
    itemBox(mouse.sx - (w * CELL) / 2, mouse.sy - (h * CELL) / 2, w * CELL, h * CELL, held.id, 0.85);
  }
}
const invMemBtn = L => ({ x: L.x + L.pw - 164, y: L.y + 14, w: 140, h: 26 });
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
      if (p.d.shop) {
        // traders: a click on an item buys it, dropping a held item anywhere on the panel sells it
        if (held) {
          sellToTrader(p, held.id);
          held = null;
        } else if (h && h !== 'empty') buyFromTrader(p, h);
        return true;
      }
      if (button === 2) {
        if (!held && h && h !== 'empty' && p.inv.includes(h)) {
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
  // the arch cap above the panel counts as the panel; clicks on the visible game to the right fall through
  const inside = !!hit || (mouse.sx >= L.x && mouse.sx < L.x + L.pw && mouse.sy >= L.y - 100 && mouse.sy < L.y + L.ph);
  if (!inside) {
    if (button !== 0) return false;
    if (held) return dropHeld();
    const lying = floorItemAtMouse();
    if (lying) grabFloorItem(lying, false);
    return !!lying;
  }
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
    if (!autoPlace(ctrl, held.id) && !(openProp && !openProp.d.shop && autoPlace(openProp, held.id))) {
      const s = slotFor(IT[held.id]);
      if (s && !ctrl.eq[s]) ctrl.eq[s] = held.id;
      else if (s === 'weapon' && !ctrl.eq.secondary) ctrl.eq.secondary = held.id;
      else {
        // full pack: drop it on the floor behind you instead of destroying it (pick it up again with room)
        const a = ctrl.face + Math.PI;
        addFloorItem(held.id, ctrl.x, ctrl.y, (ctrl.z || 0) + 0.4, Math.cos(a) * 2, Math.sin(a) * 2, 2).full = true;
        say(ctrl, 'No room: ' + IT[held.id].name + ' dropped', '#e14b4b', 1.5);
      }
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
    cx: touchOn ? VW / 2 : clamp(mouse.sx, 210, VW - 280),
    cy: touchOn ? VH / 2 : clamp(mouse.sy, 195, VH - 195),
    hover: -1,
    moved: false,
  };
}
function radialItems() {
  if (!radial) return [];
  if (radial.stage === 'category') {
    // Spell knowledge: a category with no known spell is a bare "?" tile (js/23-progress.js)
    return MAGIC_CATEGORIES.map(c =>
      !catDiscovered(ctrl, c)
        ? { kind: 'unknown', id: c.id, name: '?', color: '#4a453e', unlocked: false, sub: '' }
        : {
            kind: 'cat',
            id: c.id,
            cat: c,
            name: c.name,
            color: c.color,
            unlocked: magicCatUnlocked(ctrl, c),
            sub: !c.integrated
              ? 'LOCKED'
              : c.clericOnly && !ctrl.c.clerical
                ? 'CLERIC ONLY'
                : ctrl.discovered
                  ? catSpells(ctrl, c).filter(id => spellDiscovered(ctrl, id)).length + ' KNOWN'
                  : c.spells.length + ' SPELLS',
          }
    );
  }
  const cat = radial.cat;
  // Only known spells are listed; one "?" tile stands for everything not found out yet.
  const all = cat ? catSpells(ctrl, cat) : [],
    shown = all.filter(id => spellDiscovered(ctrl, id));
  const unknownTile =
    shown.length < all.length
      ? [{ kind: 'unknown', id: '?', name: '?', color: '#4a453e', unlocked: false, sub: '' }]
      : [];
  return shown
    .map(id => {
      const sp = SP[id];
      const unlocked = magicSpellUnlocked(ctrl, id);
      let sub = 'LOCKED';
      // spells still to take in the skill tree (or, in the campaign, to read from a scroll)
      if (!unlocked && sp && magicCatUnlocked(ctrl, cat))
        sub =
          ctrl.level < spellLevel(id)
            ? 'TIER ' + spellTier(id) + ' · LV ' + spellLevel(id)
            : usesTree()
              ? 'IN TREE'
              : 'NOT LEARNED';
      if (unlocked && sp) {
        if (id === 'simple_heal' || id === 'fatigue_sapping') sub = (sp.manaPerSecond || 3) + ' MP/S';
        else if (id === 'healing_prayer') sub = (sp.mana || 55) + ' MP · ' + (sp.holdTime || 3.5) + 'S';
        else if (isHeldSpell(id)) sub = heldCost(sp);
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
        sub,
      };
    })
    .concat(unknownTile);
}
// More than RADIAL_RING spells: the first 8 sit on an inner ring, the rest on an outer ring.
const RADIAL_RING = 8;
const RADIAL_R1 = touchOn ? 112 : 150,
  RADIAL_R2 = touchOn ? 205 : 265,
  RADIAL_WIDE = touchOn ? 1.75 : 1; // a phone is low and wide, so the rings are too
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
      return Object.assign({}, item, {
        i,
        x: radial.cx + Math.cos(a) * R * RADIAL_WIDE,
        y: radial.cy + Math.sin(a) * R,
        a,
      });
    });
  }
  const R = 132;
  return items.map((item, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return Object.assign({}, item, { i, x: radial.cx + Math.cos(a) * R, y: radial.cy + Math.sin(a) * R, a });
  });
}
const memBtn = () => ({
  x: radial.cx + (radialDense() ? (touchOn ? 440 : 330) : 190),
  y: radial.cy - 20,
  w: 96,
  h: 40,
});
function updateRadialHover() {
  if (!radial) return;
  const dx = (mouse.sx - radial.cx) / (radialDense() ? RADIAL_WIDE : 1),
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
      if (it.kind === 'unknown') {
        say(ctrl, 'Not known yet', '#b8b6b0', 0.8);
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
        say(ctrl, touchWords(it.name + ': hold left click to cast'), it.color, 0.9);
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
/** Radial centre: a small Gothic arch-topped slate with the hovered name in the display face. */
function drawHub(cx, cy, w, h, text, sub = '') {
  const x = cx - w / 2,
    y = cy - h / 2;
  ctx.fillStyle = '#242426';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y);
  ctx.lineTo(cx, y - 12);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = UI.paper;
  ctx.stroke();
  ctx.fillStyle = '#343437';
  ctx.fillRect(x + 1, y + 1, 4, h - 2);
  ctx.fillRect(x + w - 5, y + 1, 4, h - 2);
  ctx.fillStyle = UI.paper;
  ctx.textAlign = 'center';
  ctx.font = uiDisplay(17);
  ctx.fillText(text, cx, cy + (sub ? 1 : 6), w - 14);
  if (sub) {
    ctx.font = uiText(10);
    ctx.fillStyle = UI.muted;
    ctx.fillText(sub, cx, cy + 15, w - 14);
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
    const o = { on: on && !locked, cur: cur || learn, locked: locked && !learn, accent: learn ? '#7fe3ff' : s.color };
    drawUiTile(s.x - w / 2, s.y - h / 2, w, h, o);
    ctx.fillStyle = learn && !o.on ? '#bfeefa' : uiTileInk(o);
    ctx.font = uiDisplay(dense ? 15 : 18);
    ctx.fillText(s.name, s.x + 2, s.y + (dense ? 0 : 1), w - 12);
    ctx.font = uiText(10);
    ctx.fillStyle = learn ? (o.on ? '#245f8f' : '#7fe3ff') : o.locked ? '#55534f' : o.on ? '#3a3a3c' : UI.muted;
    ctx.fillText(s.sub, s.x + 2, s.y + (dense ? 14 : 18), w - 12);
  }
  // Center hub
  const hv = radial.hover >= 0 ? layout[radial.hover] : null;
  drawHub(radial.cx, radial.cy, 104, 40, radial.stage === 'spell' ? (hv ? hv.name : 'Back') : hv ? hv.name : 'Magic');
  if (ctrl.c.spells) {
    const b = memBtn(),
      bon = mouse.sx >= b.x && mouse.sx < b.x + b.w && mouse.sy >= b.y && mouse.sy < b.y + b.h;
    drawUiTile(b.x, b.y, b.w, b.h, { on: bon });
    ctx.fillStyle = uiTileInk({ on: bon });
    ctx.font = uiDisplay(18);
    ctx.fillText('Memory', b.x + b.w / 2, b.y + 18);
    ctx.font = uiText(10);
    ctx.fillText(ctrl.mem.length + ' stored', b.x + b.w / 2, b.y + 32);
  }
  if (touchOn && radialDense()) return; // the lowest spell is there
  drawUiHint(
    radial.cx,
    radialDense() ? Math.min(VH - 14, radial.cy + RADIAL_R2 + 40) : radial.cy + 191,
    radial.stage === 'category'
      ? 'Click a magic category   greyed out = locked   right click / ' + keyName(KB.ability) + ': close'
      : (ctrl.treePts > 0
          ? ctrl.treePts + ' tree points: ' + keyName(KB.skills) + '   '
          : 'Click a spell to equip   ') +
          'center / right click: back   ' +
          keyName(KB.ability) +
          ': close'
  );
}
// spell memory: every known spell that is not on the radial. Click one, then a slot, to swap them
// The memory side grows extra columns when many spells are known.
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
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.fillStyle = '#343437';
  for (const left of [L.x, L.x + L.w - 7]) ctx.fillRect(left, L.y, 7, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(24);
  ctx.fillText('SPELL MEMORY', L.x + 20, L.y + 32);
  ctx.font = uiText(13);
  ctx.fillStyle = UI.muted;
  ctx.textAlign = 'right';
  ctx.fillText(ctrl.c.name, L.x + L.w - 20, L.y + 32);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#49494b';
  ctx.fillRect(L.x + 20, L.y + 42, L.w - 40, 1);
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(11);
  ctx.fillText('RADIAL SLOTS', L.x + 20, L.y + 62);
  ctx.fillText('MEMORY', L.x + 274, L.y + 62);
  ctx.font = uiText(12);
  ctx.fillText(touchWords('Click one, then another, to swap   right click: close'), L.x + 20, L.y + L.h - 14);
  for (const c of memCells()) {
    const sel = memSel && memSel.where === c.where && memSel.i === c.i,
      hov = mouse.sx >= c.x && mouse.sx < c.x + c.w && mouse.sy >= c.y && mouse.sy < c.y + c.h,
      sp = c.id && SP[c.id];
    const o = { on: sel, cur: hov && !sel, locked: !sp, accent: sp ? ELCOL[spellEl(c.id)] : '' };
    drawUiTile(c.x, c.y, c.w, c.h, o);
    ctx.fillStyle = uiTileInk(o);
    ctx.font = uiDisplay(16);
    ctx.fillText((c.where === 'slot' ? c.i + 1 + '  ' : '') + (sp ? sp.name : 'Empty'), c.x + 9, c.y + 16, c.w - 14);
    if (sp) {
      ctx.font = uiText(10);
      ctx.fillStyle = sel ? '#3a3a3c' : UI.muted;
      ctx.fillText(
        sp.manaPerTile ? sp.manaPerTile + ' MP/TILE' : isHeldSpell(c.id) ? heldCost(sp) : sp.mana + ' MP',
        c.x + 9,
        c.y + 31
      );
    }
  }
  if (!ctrl.mem.length) {
    ctx.fillStyle = UI.dim;
    ctx.font = uiText(12);
    ctx.fillText('Nothing stored yet', L.x + 274, L.y + 88);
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
    const o = { on, cur: s.id === ctrl.healPick, locked: !n && !on, accent: it.color };
    drawUiTile(s.x - w / 2, s.y - h / 2, w, h, o);
    ctx.fillStyle = uiTileInk(o);
    ctx.font = uiDisplay(17);
    ctx.fillText(it.name, s.x + 2, s.y + 1, w - 12);
    ctx.font = uiText(11);
    ctx.fillText('x' + n + '   +' + it.heal + ' HP', s.x + 2, s.y + 17);
  }
  drawHub(healRad.cx, healRad.cy, 64, 28, 'Heal');
}
function weaponLabel(m, id) {
  const remaining = m.reloads[id];
  return IT[id].name + (remaining > 0 ? ' · ' + remaining.toFixed(1) + 's' : musketLoadLabel(m, id));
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
  if (a.music) tags.push('MUS');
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
    ...(isBard(t)
      ? [
          {
            kind: 'flag',
            key: 'music',
            label: 'MUSIC',
            sub: t.rts.allowed.music ? 'ALLOWED' : 'OFF',
            color: t.rts.allowed.music ? '#7ee07e' : '#c63d3d',
            active: t.rts.allowed.music,
          },
        ]
      : []),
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
    const o = { on, cur: s.active, accent: s.color };
    drawUiTile(s.x - w / 2, s.y - h / 2, w, h, o);
    ctx.fillStyle = uiTileInk(o);
    ctx.font = uiText(11, true);
    ctx.fillText(s.label, s.x + 2, s.y + 1, w - 12);
    ctx.font = uiText(10);
    ctx.fillStyle = on ? '#3a3a3c' : UI.muted;
    ctx.fillText(s.sub, s.x + 2, s.y + 17, w - 12);
  }
  drawHub(
    rtsRad.cx,
    rtsRad.cy,
    116,
    44,
    rtsRad.stage === 'member' ? 'Team orders' : rtsRad.target ? rtsRad.target.c.name : 'Back',
    rtsRad.stage === 'member' ? 'SELECT ALLY' : touchWords('CLICK: BACK')
  );
  drawUiHint(
    rtsRad.cx,
    rtsRad.cy + 201,
    rtsRad.stage === 'member'
      ? 'Click a teammate to set distance and combat rules   ' + keyName(KB.rts) + ' / right click: close'
      : 'Click distance or toggle combat types   center / right click: back   ' + keyName(KB.rts) + ': close'
  );
}
