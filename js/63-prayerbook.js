// The Nun's prayer book: an open book of her prayers, restoring on the left page and blessings on the right, with the
// three she chose as ribbons at the bottom. Her own key (the ultimate key) opens it, and again closes it and begins.
// It only chooses: the prayers themselves are in js/63-divine.js. The game keeps running while it is open.
let prayerBook = /** @type {{ m: any, key: number, why: string } | null} */ (null); // key: the keyboard's place
const BOOK_W = 660;

/** The book is open, and still in the hands it was opened in. */
function prayerBookOpen() {
  const B = prayerBook;
  if (B && (B.m !== ctrl || ctrl.hp <= 0 || ctrl.pray || state !== 'play' || dialogue || cutscene)) prayerBook = null;
  return !!prayerBook;
}
const bookPrayers = m => Object.keys(SP).filter(id => isPrayer(id) && riteOpen(m.c, id) && spellKnown(m, id));
function openPrayerBook() {
  if (!ctrl || ctrl.hp <= 0 || ctrl.stunT > 0) return;
  radial = orderMenu = healRad = healDown = null;
  closeSpellList();
  aiming = false;
  mouse.l = false;
  prayerBook = { m: ctrl, key: -1, why: '' };
  sfx('ui_click');
}
/** pray: begin what she chose. Without it the choices simply stay. */
function closePrayerBook(pray) {
  prayerBook = null;
  if (!pray || !prayersOf(ctrl).length) return;
  if (!divineGuest()) {
    const why = startPrayer(ctrl);
    if (why) denyBarrier(ctrl, why);
    return;
  }
  // a guest's host does it; what is plainly in the way is said here
  if (ctrl.mana < prayerMana(ctrl, prayersOf(ctrl))) denyBarrier(ctrl, 'Not enough mana');
  else mpLatchInputEdge(512);
}
/** The Nun's own key. True when the book took it; false while she prays, so the key stops that as before. */
function prayerBookKey() {
  if (!ctrl || ctrl.c.rite !== 'nun' || ctrl.pray) return false;
  if (prayerBookOpen()) closePrayerBook(true);
  else openPrayerBook();
  return true;
}
/** Put a prayer on a ribbon or take it off, and say why when it can't be. */
function bookToggle(id) {
  const full = prayersOf(ctrl).length >= PRAY.max && !prayersOf(ctrl).includes(id);
  prayerBook.why = full ? 'Three prayers at most: take one out first' : '';
  if (full) return sfx('ui_denied');
  if (queuePrayer(ctrl, id)) sfx('ui_click');
}
/** What a prayer does, in a few words, with her own numbers. */
function prayerEffect(m, id) {
  const s = spellAs(m, id),
    P = PSK(),
    pct = v => Math.round(v * 100) + '%',
    more = pathHas(m, 'fullerRestoration') ? P.fullerRestoration.share : 0,
    time = ' for ' + (s.duration + (pathHas(m, 'lastingGrace') ? P.lastingGrace.seconds : 0)) + ' s';
  if (s.restores === 'mana') return 'Gives back ' + pct(s.share + more) + ' mana, not hers';
  if (s.restores) return 'Gives back ' + pct(s.share + more) + ' ' + s.restores;
  if (s.buff === 'divineShield') {
    const n = shieldHits(m);
    return 'Blocks ' + n + (n > 1 ? ' hits' : ' hit') + time;
  }
  const what = { maxStamina: 'max stamina', staminaGain: 'stamina gain', maxHealth: 'max health', maxMana: 'max mana' };
  return '+' + pct(s.bonus) + ' ' + what[s.buff] + time;
}
/** Where everything in the book is. Each cell: { what: 'prayer' | 'ribbon' | 'pray' | 'close', id, x, y, w, h }. */
function prayerBookLayout() {
  const m = ctrl,
    all = bookPrayers(m),
    pages = [all.filter(id => SP[id].restores), all.filter(id => SP[id].buff)],
    rows = Math.max(3, ...pages.map(p => p.length)),
    w = Math.min(BOOK_W, VW - 12),
    rowH = Math.round(clamp((VH - 196) / rows, 34, 54)),
    h = 40 + rows * rowH + 140,
    x = Math.round((VW - w) / 2),
    y = Math.round(Math.max(4, (VH - h) / 2 - 20)),
    half = w / 2,
    cells = [];
  pages.forEach((page, side) =>
    page.forEach((id, i) =>
      cells.push({ what: 'prayer', id, x: x + side * half + 14, y: y + 40 + i * rowH, w: half - 28, h: rowH - 4 })
    )
  );
  const ry = y + 46 + rows * rowH,
    rw = Math.min(170, (w - 40) / PRAY.max);
  for (let i = 0; i < PRAY.max; i++)
    cells.push({ what: 'ribbon', id: prayersOf(m)[i] || '', x: x + (w - rw * PRAY.max) / 2 + i * rw + 3, y: ry, w: rw - 6, h: 46 }); // prettier-ignore
  cells.push({ what: 'pray', id: '', x: x + w - 152, y: y + h - 34, w: 138, h: 26 });
  cells.push({ what: 'close', id: '', x: x + 14, y: y + h - 34, w: 92, h: 26 });
  return { x, y, w, h, rows, rowH, ry, cells };
}
function bookUse(c) {
  if (c.what === 'close') return closePrayerBook(false);
  if (c.what === 'pray') return closePrayerBook(true);
  if (c.id) bookToggle(c.id);
}
/** Every click is the book's while it is open, so none of them attacks or casts. Right click closes it. */
function prayerBookPress(button) {
  if (button === 2) return closePrayerBook(false);
  const c = button === 0 && prayerBookLayout().cells.find(overCell);
  if (c) bookUse(c);
}
/** Keyboard and controller: arrows move, Enter takes. */
function prayerBookInput(k) {
  const cells = prayerBookLayout().cells,
    n = cells.length;
  if (k === 'arrowdown' || k === 'arrowright' || k === 'tab') prayerBook.key = (prayerBook.key + 1) % n;
  else if (k === 'arrowup' || k === 'arrowleft') prayerBook.key = prayerBook.key <= 0 ? n - 1 : prayerBook.key - 1;
  else if (k === 'enter') {
    if (cells[prayerBook.key]) bookUse(cells[prayerBook.key]);
  } else if (k === 'escape') closePrayerBook(false);
  else return false;
  return true;
}
function drawPrayerBook() {
  if (!prayerBookOpen()) return;
  const m = ctrl,
    L = prayerBookLayout(),
    list = prayersOf(m),
    mana = Math.round(prayerMana(m, list)),
    short = mana > m.mana,
    at = L.cells[prayerBook.key],
    lit = c => c === at || overCell(c);
  ctx.save();
  // the cover, then the two pages with their gutter
  drawSlate(L.x, L.y, L.w, L.h);
  const pageH = 34 + L.rows * L.rowH;
  ctx.fillStyle = UI.paper;
  ctx.fillRect(L.x + 8, L.y + 6, L.w - 16, pageH);
  ctx.fillStyle = UI.frame;
  ctx.fillRect(L.x + L.w / 2 - 3, L.y + 6, 6, pageH);
  ctx.textAlign = 'center';
  ctx.fillStyle = UI.ink;
  ctx.font = uiDisplay(19);
  ctx.fillText('Restoring', L.x + L.w / 4, L.y + 28);
  ctx.fillText('Blessings', L.x + (L.w * 3) / 4, L.y + 28);
  for (const c of L.cells) {
    if (c.what === 'prayer') {
      const n = list.indexOf(c.id),
        on = n >= 0,
        cost = Math.round(prayerMana(m, [c.id]));
      if (on) {
        ctx.fillStyle = UI.ink;
        ctx.fillRect(c.x, c.y, c.w, c.h);
      }
      ctx.strokeStyle = UI.ink;
      ctx.lineWidth = lit(c) ? 2.5 : 0.75;
      ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
      const size = Math.min(30, c.h - 6);
      drawSpellIcon(c.id, c.x + size / 2 + 5, c.y + c.h / 2, size);
      const tx = c.x + size + 12,
        room = c.w - size - 18;
      ctx.fillStyle = on ? UI.paper : UI.ink;
      ctx.textAlign = 'right';
      ctx.font = uiText(11, true);
      const right = (on ? n + 1 + ' · ' : '') + cost + ' MP';
      ctx.fillText(right, c.x + c.w - 6, c.y + c.h / 2 - 3);
      ctx.textAlign = 'left';
      ctx.font = uiDisplay(c.h < 40 ? 13 : 15);
      ctx.fillText(SP[c.id].name, tx, c.y + c.h / 2 - 3, room - 48);
      ctx.font = uiText(c.h < 40 ? 10 : 11);
      ctx.fillText(prayerEffect(m, c.id), tx, c.y + c.h / 2 + 12, room);
    } else if (c.what === 'ribbon') {
      // a bookmark with a pointed end
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.w, c.y);
      ctx.lineTo(c.x + c.w, c.y + c.h - 10);
      ctx.lineTo(c.x + c.w / 2, c.y + c.h);
      ctx.lineTo(c.x, c.y + c.h - 10);
      ctx.closePath();
      ctx.fillStyle = c.id ? UI.on : UI.face;
      ctx.fill();
      ctx.strokeStyle = lit(c) ? UI.paper : UI.edge;
      ctx.lineWidth = lit(c) ? 2.5 : 1;
      ctx.stroke();
      const i = L.cells.filter(o => o.what === 'ribbon').indexOf(c);
      if (c.id) drawSpellIcon(c.id, c.x + 17, c.y + 18, 24);
      ctx.fillStyle = c.id ? UI.ink : UI.dim;
      ctx.textAlign = 'center';
      ctx.font = uiText(11, true);
      const pic = c.id ? 28 : 0;
      ctx.fillText(c.id ? i + 1 + '. ' + SP[c.id].name : i + 1 + '', c.x + pic + (c.w - pic) / 2, c.y + 22, c.w - pic - 6); // prettier-ignore
    } else {
      const off = c.what === 'pray' && (!list.length || short);
      drawUiTile(c.x, c.y, c.w, c.h, { cur: lit(c), locked: off });
      ctx.fillStyle = off ? UI.dim : UI.paper;
      ctx.textAlign = 'center';
      ctx.font = uiDisplay(15);
      ctx.fillText(c.what === 'pray' ? 'Begin praying' : 'Close', c.x + c.w / 2, c.y + 18, c.w - 8);
    }
  }
  const why = prayerBook.why || (short ? 'Not enough mana: ' + mana + ' needed, ' + Math.floor(m.mana) + ' left' : '');
  ctx.textAlign = 'center';
  ctx.font = uiText(13, true);
  ctx.fillStyle = UI.paper;
  ctx.fillText(
    list.length ? 'Prayer time ' + +prayerTime(m, list).toFixed(1) + ' s   ·   ' + mana + ' mana' : 'No prayer chosen',
    L.x + L.w / 2,
    L.ry + 64
  );
  ctx.font = uiText(12);
  ctx.fillStyle = why ? UI.bright : UI.muted;
  ctx.fillText(
    why ||
      touchWords(
        touchOn
          ? 'Tap a prayer to add or take it out'
          : 'Click: add or take out   ' + keyName(KB.ultimate) + ': pray   Esc / right click: close'
      ),
    L.x + L.w / 2,
    L.ry + 82,
    L.w - 24
  );
  ctx.restore();
}
