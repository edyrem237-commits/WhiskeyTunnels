// Lock-and-draw glyph casting: hold Q to lock the tile under the cursor and open a see-through page there, draw, and
// let go to slam the glyph down (at once, or left as a floor trap). Light then Dark chains into Eclipse.
// The page's state is `book`; `traps` lives in 02-core.js. The $Q recognizer is in 08-magic.js.

let book = null;
let glyphTrapMode = false; // false: cast on release; true: leave a floor trap (mouse wheel or the tab under the page)

const GLYPH_NAMES = { light: 'Light Ward', dark: 'Dark Burst', cross_eight: 'Crossed Eight' };
const GLYPH_PAGE = 240;

// ---------- learning and mastery ----------
const glyphCasts = (m, el) => (m.glyphCasts && m.glyphCasts[el]) || 0;
const glyphMastered = (m, el) => glyphCasts(m, el) >= GL.mastery.masterAt;
/** Eclipse Chain is learned by practising both halves (the dev-test stage starts with it). */
const chainLearned = m =>
  mode === 'devtest' || (glyphCasts(m, 'light') >= GL.mastery.chainAt && glyphCasts(m, 'dark') >= GL.mastery.chainAt);
function practiceGlyph(m, el) {
  if (m.ai) return;
  const had = chainLearned(m);
  m.glyphCasts = Object.assign({}, m.glyphCasts, { [el]: glyphCasts(m, el) + 1 });
  if (!had && chainLearned(m))
    banner(touchWords('ECLIPSE CHAIN LEARNED · DRAW LIGHT, RIGHT CLICK, DRAW DARK'), '#f0ede4');
  else if (glyphCasts(m, el) === GL.mastery.masterAt) banner(GLYPH_NAMES[el].toUpperCase() + ' MASTERED', '#f0ede4');
}

// ---------- effects ----------
/** How far a glyph reaches. Generous on purpose: enemies keep walking while you draw. */
function glyphRadius(el, chain) {
  if (chain) return Math.max(GL.light.radius, GL.dark.radius) * GL.chain.radiusMult;
  return (GL[el] || GL.light).radius;
}
function glyphCost(m, el, chain) {
  const list = chain ? [GL.light, GL.dark] : [GL[el] || GL.light];
  return {
    mana: list.reduce((a, g) => a + g.mana, 0),
    ink: inkCostOf(
      m,
      list.reduce((a, g) => a + g.ink, 0)
    ),
  };
}
function glyphHits(x, y, R) {
  return ents.filter(e => e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r);
}
function stunBy(e, secs) {
  e.stunT = Math.max(e.stunT, secs);
  e.st = 'stun';
  e.t = secs;
}
function castLight(m, x, y, scale, R, echo = false) {
  const g = GL.light;
  fx.push({ kind: 'ring', x, y, r: R, t: 0.45, c: ELCOL.light });
  for (const e of glyphHits(x, y, R)) {
    damage(
      e,
      g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1),
      { x, y },
      { col: ELCOL.light, kb: echo ? 0 : 3, by: m, noZombieHit: echo, die: 'holy' }
    );
    if (!echo) stunBy(e, g.stun);
  }
}
/**
 * Dark Burst: damage on the spot; the caster drains life from up to `drainHits` of the enemies caught. `drain` is the
 * scale of that life, which a tome raises less than the damage; an echo drains none.
 */
function castDark(m, x, y, scale, R, drain = scale, echo = false) {
  const g = GL.dark,
    hit = glyphHits(x, y, R);
  fx.push({ kind: 'ring', x, y, r: R, t: 0.45, c: ELCOL.dark });
  fx.push({ kind: 'puff', x, y, t: 0.45, c: ELCOL.dark });
  for (const e of hit)
    damage(
      e,
      g.damage * scale,
      { x, y },
      { col: ELCOL.dark, kb: echo ? 0 : 1.5, by: m, noZombieHit: echo, die: 'dark' }
    );
  if (!echo) pathDarkHit(m, hit);
  if (drain && hit.length && m.hp > 0) {
    // Dark Priest level 5 spike: dark glyphs heal for double.
    let each = g.damage * drain * g.drain * (spikeIs(m, 'darkpriest') ? SPK().darkDrain || 2 : 1);
    if (
      typeof traitAdd === 'function' &&
      traitAdd(m, 'voidGlyphHeal') &&
      m.maxhp > 0 &&
      m.hp / m.maxhp <= (LV.traitVoidHealHp || 0.5)
    )
      each *= 1 + traitAdd(m, 'voidGlyphHeal');
    drainHeal(m, Math.round(each * Math.min(hit.length, g.drainHits)));
  }
}
function castCrossEight(m, x, y, scale, R, echo = false) {
  const g = GL.cross_eight;
  fx.push({ kind: 'ring', x, y, r: R, t: 0.55, c: ELCOL.cross_eight });
  fx.push({ kind: 'ring', x, y, r: R * 0.55, t: 0.42, c: '#f3c76a' });
  fx.push({ kind: 'puff', x, y, t: 0.45, c: ELCOL.cross_eight });
  for (const e of glyphHits(x, y, R)) {
    damage(
      e,
      g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1),
      { x, y },
      { col: ELCOL.cross_eight, kb: echo ? 0 : 4.2, by: m, noZombieHit: echo, die: 'arcane' }
    );
    if (!echo) stunBy(e, g.stun);
  }
}
/**
 * Land a paid-for glyph on a spot. `s`: { el, chain, x, y, scale, scale2, drain, echoes, echo } (scale2 is the Dark half
 * of a chain, drain the scale of the life it drains, echoes an echo still to come, echo the echo itself).
 */
function slamGlyph(m, s) {
  const R = glyphRadius(s.el, s.chain),
    z = targetFloorZAt(s.x, s.y);
  fx.push({ kind: 'glyphstamp', x: s.x, y: s.y, z, el: s.el, chain: s.chain, t: 0.6 });
  sfx(s.el === 'dark' ? 'glyph_dark' : 'glyph_light', s);
  if (s.chain) {
    castLight(m, s.x, s.y, s.scale, R, s.echo);
    castDark(m, s.x, s.y, s.scale2, R, s.drain, s.echo);
  } else if (s.el === 'light') castLight(m, s.x, s.y, s.scale, R, s.echo);
  else if (s.el === 'dark') castDark(m, s.x, s.y, s.scale, R, s.drain, s.echo);
  else castCrossEight(m, s.x, s.y, s.scale, R, s.echo);
  if (!s.echoes) return;
  // the staff it was drawn with decides, also for a trap that goes off much later
  const k = FOCUS.echo.damage,
    glyph = { ...s, scale: s.scale * k, scale2: s.scale2 * k, drain: 0, echoes: false, echo: true };
  echoes.push({ t: FOCUS.echo.delay, m, kind: 'glyph', glyph });
}
/**
 * Pay for a recognized glyph and either slam it at (cx, cy) or, with `shape.trap`, leave it there to wait. A chain
 * (`shape.chain`) is a Light shape carrying the Dark one in `shape.second`.
 */
function castGlyph(m, shape) {
  if (!shape) return false;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return false;
  }
  const accPct = shape.accPct != null ? shape.accPct : Math.round((shape.accuracy ?? 1) * 100);
  if (shape.fizzle) {
    say(m, 'Glyph fizzled (' + accPct + '% ACC)', '#8c8578', 1.1);
    if (m === ctrl) sfx('burst_miss');
    return false;
  }
  const chain = !!shape.chain && !!shape.second,
    cost = glyphCost(m, shape.el, chain);
  if (m.ink < cost.ink || !canPayMana(m, cost.mana)) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return false;
  }
  payMana(m, cost.mana);
  m.ink -= cost.ink;
  const power = el => (glyphMastered(m, el) ? 1 + GL.mastery.power : 1);
  const book = focusDamage(focusItem(m)),
    first = (shape.scale ?? 1) * power(shape.el),
    second = chain ? shape.second.scale * power('dark') : 0;
  const s = {
    el: shape.el,
    chain,
    x: shape.cx,
    y: shape.cy,
    scale: first * book,
    scale2: second * book,
    drain: (chain ? second : first) * focusHeal(focusItem(m)),
    echoes: hasEcho(m),
    echo: false,
  };
  const label = chain ? 'Eclipse Chain' : GLYPH_NAMES[s.el] || GLYPH_NAMES.light;
  const acc = chain ? Math.round((accPct + shape.second.accPct) / 2) : accPct;
  say(m, label + (shape.trap ? ' set' : '') + ' ' + acc + '% ACC', ELCOL[s.el] || '#f0ede4', 1.1);
  if (shape.trap) setTrap(m, s);
  else slamGlyph(m, s);
  if (!chain && (s.el === 'light' || s.el === 'dark')) m.lastGlyph = s.el;
  practiceGlyph(m, s.el);
  if (chain) practiceGlyph(m, 'dark');
  return true;
}

// ---------- floor traps ----------
function setTrap(m, s) {
  const mine = traps.filter(t => t.by === m);
  // one too many: the oldest goes (its cost is not given back)
  if (mine.length >= trapsAllowed(m)) traps.splice(traps.indexOf(mine[0]), 1);
  traps.push(Object.assign(s, { by: m, z: targetFloorZAt(s.x, s.y), armT: GL.trap.armTime }));
  sfx('glyph_draw', s);
}
function updateTraps(dt) {
  for (let i = traps.length - 1; i >= 0; i--) {
    const t = traps[i];
    if (t.armT > 0) t.armT -= dt;
    else if (glyphHits(t.x, t.y, GL.trap.trigger).length) {
      traps.splice(i, 1);
      slamGlyph(t.by, t);
    }
  }
}

// ---------- the page ----------
function bookLayout() {
  const s = Math.min(GLYPH_PAGE, VW - 24, VH - 120),
    at = book || { cx: VW / 2, cy: VH / 2 },
    x = Math.round(clamp(at.cx - s / 2, 8, VW - s - 8)),
    y = Math.round(clamp(at.cy - s / 2, 8, VH - s - 40));
  return { x, y, w: s, h: s, px: x, py: y, pw: s, ph: s, tab: { x, y: y + s + 4, w: s, h: 22 } };
}
const inBox = (b, x, y) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
/** Lock the tile under the cursor and open the page there. */
function openBook() {
  if (book) return;
  if (!ctrl || !ctrl.c.glyphs) {
    if (ctrl) say(ctrl, 'This class has no glyphs', '#8c8578');
    return;
  }
  if (ctrl.stunT > 0 || burst) return;
  const w = pickWorld(mouse.sx, mouse.sy),
    x = clamp(Math.floor(w.x), 0, MW - 1) + 0.5,
    y = clamp(Math.floor(w.y), 0, MH - 1) + 0.5;
  book = {
    x,
    y,
    z: targetFloorZAt(x, y),
    cx: mouse.sx,
    cy: mouse.sy,
    strokes: [],
    cur: null,
    banked: null,
    read: null,
  };
  aiming = false;
  ctrl.blocking = false;
}
const pageStrokes = () => book.strokes.concat(book.cur ? [book.cur] : []);
function readPage() {
  const L = bookLayout();
  return classifyGlyphQ(pageStrokes(), Math.hypot(L.pw, L.ph));
}
/** Pen up: snap what's on the page to the glyph it reads as. */
function endStroke() {
  if (!book || !book.cur) return;
  if (book.cur.length > 1) book.strokes.push(book.cur);
  book.cur = null;
  book.read = readPage();
}
/** What releasing the key would cast right now, or null for an empty page. */
function pageShape() {
  const read = book.strokes.length || book.cur ? readPage() : null,
    spot = { cx: book.x, cy: book.y, trap: glyphTrapMode };
  if (book.banked) {
    const paired = read && !read.fizzle && read.el === 'dark';
    return Object.assign({}, book.banked, spot, paired ? { chain: true, second: read } : {});
  }
  return read && Object.assign(read, spot);
}
/** Release: cast what's on the page (`cast` false: put the page away and pay nothing). */
function closeBook(cast) {
  if (!book) return false;
  endStroke();
  const shape = cast && ctrl ? pageShape() || quickGlyph(ctrl, book) : null;
  book = null;
  return !!shape && castGlyph(ctrl, shape);
}
/**
 * Right click on the page. An empty page starts the burst glyph on the locked tile; a Light Ward is held back so a
 * Dark Burst can be drawn after it (Eclipse Chain).
 */
function turnBookPage() {
  if (!book || !ctrl) return;
  endStroke();
  if (!book.strokes.length && !book.banked) {
    const { x, y } = book;
    book = null;
    startBurst(x, y);
    return;
  }
  const read = readPage();
  if (book.banked || !read || read.fizzle || read.el !== 'light') {
    // a fresh page: scrap a bad drawing and try again
    book.strokes = [];
  } else if (!chainLearned(ctrl)) {
    say(ctrl, 'Chain not learned: cast Light and Dark ' + GL.mastery.chainAt + ' times each', '#8c8578', 1.6);
    return;
  } else {
    book.banked = read;
    book.strokes = [];
  }
  book.read = null;
  playPageTurnSfx();
}
function updateBook() {
  if (book && (!ctrl || ctrl.hp <= 0 || ctrl.stunT > 0 || dialogue || invOpen || skillsOpen || radial)) book = null;
}
function setGlyphTrapMode(on) {
  glyphTrapMode = on;
  sfx('glyph_draw');
}
/** Left button down while the page is open. */
function bookPress(x, y) {
  const L = bookLayout();
  if (inBox(L.tab, x, y)) setGlyphTrapMode(x > L.tab.x + L.tab.w / 2);
  else if (inBox(L, x, y)) book.cur = [{ x, y }];
}
function bookDrag(x, y) {
  if (!book || !book.cur) return;
  const L = bookLayout(),
    px = clamp(x, L.px, L.px + L.pw),
    py = clamp(y, L.py, L.py + L.ph),
    l = book.cur[book.cur.length - 1];
  if (Math.hypot(px - l.x, py - l.y) > 3) {
    book.cur.push({ x: px, y: py });
    sfx('glyph_draw');
  }
}

// ---------- drawing ----------
/** The recognizer's template for a glyph, as strokes in a 0..1 square. */
const glyphTemplate = el => (GL.templates.find(t => t.el === el) || GL.templates[0]).strokes;
function strokePath(pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}
/** A line that reads on any ground: dark underneath, colour on top. */
function inkLine(pts, col, width) {
  ctx.strokeStyle = '#000';
  ctx.lineWidth = width + 3;
  strokePath(pts);
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  strokePath(pts);
}
/** A glyph lying on the floor, `size` tiles across. */
function drawFloorGlyph(el, x, y, z, size, col, width) {
  for (const st of glyphTemplate(el))
    inkLine(
      st.map(p => toScreenZ(x + (p[0] - 0.5) * size, y + (p[1] - 0.5) * size, z)),
      col,
      width
    );
}
function floorCircle(x, y, z, r) {
  const pts = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    pts.push(toScreenZ(x + Math.cos(a) * r, y + Math.sin(a) * r, z));
  }
  return pts;
}
/** World pass: waiting traps, fresh slams and the locked tile with the area the glyph will cover. */
function drawGlyphGround() {
  ctx.save();
  ctx.lineJoin = 'round';
  for (const t of traps) {
    if (!vis[Math.floor(t.y) * MW + Math.floor(t.x)]) continue;
    ctx.globalAlpha = t.armT > 0 ? 0.4 : 0.85;
    inkLine(floorCircle(t.x, t.y, t.z, GL.trap.trigger), ELCOL[t.el], 1.5);
    drawFloorGlyph(t.el, t.x, t.y, t.z, 0.9, ELCOL[t.el], 2);
    if (t.chain) drawFloorGlyph('dark', t.x, t.y, t.z, 0.5, ELCOL.dark, 2);
  }
  for (const f of fx)
    if (f.kind === 'glyphstamp') {
      ctx.globalAlpha = Math.min(1, f.t * 2.5);
      drawFloorGlyph(f.el, f.x, f.y, f.z, 2.2, ELCOL[f.el], 3);
      if (f.chain) drawFloorGlyph('dark', f.x, f.y, f.z, 1.2, ELCOL.dark, 3);
    }
  if (book) {
    const read = book.read && !book.read.fizzle ? book.read : book.banked,
      chain = !!book.banked && !!book.read && !book.read.fizzle && book.read.el === 'dark',
      el = read ? read.el : 'light',
      col = read ? ELCOL[el] : UI.paper,
      { x, y, z } = book;
    ctx.globalAlpha = 1;
    const corner = (dx, dy) => toScreenZ(x + dx, y + dy, z);
    inkLine([corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5), corner(-0.5, -0.5)], col, 2);
    ctx.setLineDash([6, 5]);
    inkLine(floorCircle(x, y, z, glyphRadius(el, chain)), col, 1.5);
  }
  ctx.restore();
}
function glyphStatus(shape) {
  if (book.banked && !(shape && shape.chain)) return ['LIGHT HELD · DRAW DARK', UI.paper];
  if (!shape) return [touchWords('DRAW · RIGHT CLICK: BURST GLYPH'), UI.paper];
  if (shape.fizzle) return [touchWords(shape.accPct + '% · TOO ROUGH, RIGHT CLICK TO REDO'), '#e14b4b'];
  const name = shape.chain ? 'ECLIPSE CHAIN' : GLYPH_NAMES[shape.el].toUpperCase(),
    acc = shape.chain ? Math.round((shape.accPct + shape.second.accPct) / 2) : shape.accPct,
    scale = shape.chain ? (shape.scale + shape.second.scale) / 2 : shape.scale;
  return [name + '  ' + acc + '%  x' + scale.toFixed(2), ELCOL[shape.el]];
}
/** UI pass: the see-through page. */
function drawBook() {
  if (!book) return;
  const L = bookLayout(),
    m = ctrl,
    shape = pageShape();
  ctx.save();
  ctx.fillStyle = 'rgba(233,228,212,0.13)';
  ctx.fillRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = UI.paper;
  ctx.lineWidth = 1;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Once it reads, the crisp glyph replaces the rough stroke (which stays, faintly)
  const snap = !book.cur && book.read && !book.read.fizzle ? book.read : null;
  ctx.globalAlpha = snap ? 0.25 : 1;
  for (const st of pageStrokes()) if (st.length > 1) inkLine(st, UI.paper, 3);
  ctx.globalAlpha = 1;
  const crisp = (el, cx, cy, size, width) => {
    for (const st of glyphTemplate(el))
      inkLine(
        st.map(p => ({ x: cx + (p[0] - 0.5) * size, y: cy + (p[1] - 0.5) * size })),
        ELCOL[el],
        width
      );
  };
  if (snap) crisp(snap.el, L.x + L.w / 2, L.y + L.h / 2, L.w * 0.6, 4);
  if (book.banked) {
    crisp('light', L.x + 30, L.y + 30, 36, 2);
    ctx.setLineDash([4, 4]);
    inkLine(
      [
        { x: L.x + 48, y: L.y + 48 },
        { x: L.x + L.w / 2, y: L.y + L.h / 2 },
      ],
      UI.paper,
      1
    );
    ctx.setLineDash([]);
  }
  const [text, col] = glyphStatus(shape);
  drawUiTag(L.x + L.w / 2, L.y + L.h - 13, text, { font: uiText(10, true), color: col, h: 17 });
  const cost = glyphCost(m, shape ? shape.el : 'light', !!(shape && shape.chain)),
    short = m.ink < cost.ink || !canPayMana(m, cost.mana);
  drawUiTag(L.x + L.w / 2, L.y + 13, cost.mana + ' MP · ' + cost.ink + ' INK  (' + Math.floor(m.ink) + ')', {
    font: uiText(10, true),
    color: short ? '#e14b4b' : UI.paper,
    h: 17,
  });
  const half = L.tab.w / 2,
    set = traps.filter(t => t.by === m).length;
  [
    ['INSTANT', !glyphTrapMode],
    ['FLOOR TRAP ' + set + '/' + trapsAllowed(ctrl), glyphTrapMode],
  ].forEach(([label, on], i) => {
    const bx = L.tab.x + i * half;
    drawUiTile(bx, L.tab.y, half - 2, L.tab.h, { on: !!on });
    ctx.fillStyle = uiTileInk({ on: !!on });
    ctx.font = uiText(11, true);
    ctx.textAlign = 'center';
    ctx.fillText(String(label), bx + half / 2 - 1, L.tab.y + 15);
  });
  ctx.restore();
}
