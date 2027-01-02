// Session text chat for multiplayer (lobby + in-game). Uses existing P2P transport; host relays guest messages.

const MP_CHAT_MAX_LEN = 120;
const MP_CHAT_MAX_LOG = 48;
const MP_CHAT_COOLDOWN_MS = 900;
const MP_CHAT_PEEK_MS = 4200;
const MP_CHAT_FADE_MS = 700;

const mpChat = {
  open: false,
  lines: [],
  lastSend: 0,
  hostPeerLast: new Map(),
  layoutKey: '',
  peekUntil: 0,
  peekTimer: 0,
  unread: 0,
};

const mpChatRoot = document.getElementById('mpChat');
const mpChatLog = document.getElementById('mpChatLog');
const mpChatCompose = document.getElementById('mpChatCompose');
const mpChatInput = /** @type {HTMLInputElement | null} */ (document.getElementById('mpChatInput'));
const mpChatSendBtn = document.getElementById('mpChatSend');
const mpChatToggle = document.getElementById('mpChatToggle');
const mpChatBadge = document.getElementById('mpChatBadge');
const mpChatCloseBtn = document.getElementById('mpChatCloseBtn');
const mpChatDock = document.getElementById('mpChatDock');
const mpChatHome = document.getElementById('godPanel');

function mpChatRotateCovering() {
  const el = document.getElementById('touchTurn');
  if (!el) return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 8 && el.offsetHeight > 8;
}

function mpChatSessionActive() {
  if (typeof MP === 'undefined' || !MP.role) return false;
  if (mpChatRotateCovering()) return false;
  if (state === 'play' && MP.running) return true;
  return state === 'menu' && typeof mpUi !== 'undefined' && mpUi.linked;
}

function mpChatBlockedUi() {
  return (
    !!dialogue ||
    settingsOpen() ||
    editOn ||
    rebinding ||
    (state === 'menu' && (!mpChatSessionActive() || (mpSection && !mpSection.hidden && !mpUi.linked)))
  );
}

function mpChatCapturing() {
  return mpChat.open || (mpChatInput && document.activeElement === mpChatInput);
}

function mpChatFlushKeys() {
  for (const k in keys) keys[k] = false;
  for (const c in downAs) delete downAs[c];
  mouse.l = false;
  keys.mouse2 = false;
}

function mpChatDisplayName() {
  let slot = 0;
  if (MP.role === 'guest')
    slot = MP.guestSlot >= 0 ? MP.guestSlot : typeof mpGuestSlotPick === 'function' ? mpGuestSlotPick() : 1;
  if (party && party[slot] && party[slot].c && party[slot].c.name) return String(party[slot].c.name);
  const sl = partySlots && partySlots[slot];
  if (sl && typeof mpClassLabel === 'function') return mpClassLabel(sl.cid, sl.subclass);
  const peer = MP.role === 'host' ? null : MP.peers && [...MP.peers.values()].find(Boolean);
  if (peer && peer.name && peer.name !== 'guest') return String(peer.name);
  return MP.role === 'host' ? 'Host' : 'Guest';
}

function mpChatSanitize(text) {
  let s = String(text || '')
    .split('')
    .filter(ch => {
      const c = ch.charCodeAt(0);
      return c >= 32 && c !== 127;
    })
    .join('')
    .replace(/[<>]/g, '')
    .trim();
  if (s.length > MP_CHAT_MAX_LEN) s = s.slice(0, MP_CHAT_MAX_LEN);
  return s;
}

function mpChatPeeking() {
  if (mpChat.open) return true;
  if (state === 'menu') return true;
  return performance.now() < (mpChat.peekUntil || 0);
}

function mpChatLogIdle() {
  if (mpChat.open || state === 'menu') return false;
  return performance.now() >= (mpChat.peekUntil || 0) + MP_CHAT_FADE_MS;
}

function mpChatSyncPeek() {
  if (!mpChatRoot) return;
  mpChatRoot.dataset.peek = mpChatPeeking() ? '1' : '0';
  mpChatRoot.dataset.idle = mpChatLogIdle() ? '1' : '0';
}

function mpChatArmPeek() {
  if (mpChat.open || state === 'menu') return;
  mpChat.peekUntil = performance.now() + MP_CHAT_PEEK_MS;
  mpChatSyncPeek();
  clearTimeout(mpChat.peekTimer);
  mpChat.peekTimer = setTimeout(() => {
    mpChatSyncPeek();
    mpChat.layoutKey = '';
    mpChatApplyLayout();
    mpChat.peekTimer = setTimeout(() => {
      mpChatSyncPeek();
      mpChat.layoutKey = '';
      mpChatApplyLayout();
    }, MP_CHAT_FADE_MS);
  }, MP_CHAT_PEEK_MS);
}

function mpChatPushLine(from, text, local) {
  const line = { from: String(from || ''), text: String(text || ''), t: time || 0, local: !!local };
  mpChat.lines.push(line);
  while (mpChat.lines.length > MP_CHAT_MAX_LOG) mpChat.lines.shift();
  if (!mpChat.open && !local) mpChat.unread++;
  mpChatArmPeek();
  mpChatRenderLog();
}

function mpChatSyncBadge() {
  if (!mpChatBadge) return;
  const n = mpChat.unread;
  mpChatBadge.hidden = !n || mpChat.open;
  mpChatBadge.textContent = n > 9 ? '9+' : String(n);
}

function mpChatPlayPeek() {
  return !!(touchOn && state === 'play' && !mpChat.open);
}

function mpChatTwentyChWidth() {
  const cs = mpChatInput ? getComputedStyle(mpChatInput) : null;
  const probe = document.createElement('span');
  probe.style.cssText =
    'position:absolute;left:-9999px;top:0;white-space:pre;visibility:hidden;pointer-events:none;font:' +
    (cs && cs.font ? cs.font : '14px system-ui, sans-serif');
  probe.textContent = '0'.repeat(20);
  document.body.append(probe);
  const w = probe.getBoundingClientRect().width / mpChatPageScale();
  probe.remove();
  return w;
}

function mpChatLineBoxes(root) {
  const rects = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !String(node.nodeValue).trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.height >= 4 && r.width >= 2) rects.push(r);
    }
  }
  rects.sort((a, b) => a.top - b.top || a.left - b.left);
  return rects;
}

function mpChatLogClipBox() {
  const r = mpChatLog.getBoundingClientRect();
  const cs = getComputedStyle(mpChatLog);
  const scale = r.height && mpChatLog.offsetHeight ? r.height / mpChatLog.offsetHeight : mpChatPageScale();
  const padT = (parseFloat(cs.paddingTop) || 0) * scale;
  const padB = (parseFloat(cs.paddingBottom) || 0) * scale;
  return { top: r.top + padT, bottom: r.bottom - padB, left: r.left, right: r.right, scale };
}

function mpChatSnapLogToWholeLines() {
  if (!mpChatLog || !mpChat.open || !touchOn || state !== 'play') return;
  const cs = getComputedStyle(mpChatLog);
  if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll' && cs.overflowY !== 'hidden') return;
  for (let pass = 0; pass < 8; pass++) {
    const clip = mpChatLogClipBox();
    if (clip.bottom - clip.top < 8) return;
    const rects = mpChatLineBoxes(mpChatLog);
    const topCut = rects.find(r => r.top < clip.top - 0.5 && r.bottom > clip.top + 1);
    if (topCut) {
      mpChatLog.scrollTop += Math.max(1, Math.ceil((clip.top - topCut.top) / clip.scale + 0.25));
      continue;
    }
    const paras = [...mpChatLog.querySelectorAll('.mp-chat-line')];
    const older = paras.slice(0, Math.max(0, paras.length - 1));
    let skipped = false;
    for (const p of older) {
      const boxes = mpChatLineBoxes(p);
      if (!boxes.length) continue;
      const vis = boxes.filter(r => r.bottom > clip.top + 1 && r.top < clip.bottom - 1);
      if (vis.length && boxes[0].top < clip.top - 0.5) {
        const last = boxes[boxes.length - 1];
        mpChatLog.scrollTop += Math.max(1, Math.ceil((last.bottom - clip.top) / clip.scale + 0.25));
        skipped = true;
        break;
      }
    }
    if (skipped) continue;
    const botCut = rects.find(r => r.bottom > clip.bottom + 0.5 && r.top < clip.bottom - 1);
    if (botCut) {
      const keep = botCut.top - clip.top;
      if (keep >= 12) {
        const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
        mpChatLog.style.maxHeight = keep / clip.scale + pad + 'px';
        continue;
      }
    }
    return;
  }
}

function mpChatRenderLog() {
  if (!mpChatLog) return;
  mpChatLog.replaceChildren();
  const peekOnly = mpChatPlayPeek();
  const keep = state === 'menu' ? (mpChat.open ? 5 : 2) : peekOnly ? 1 : mpChat.open ? (touchOn ? 4 : 5) : 1;
  const recent = mpChat.lines.slice(-keep);
  for (const row of recent) {
    const p = document.createElement('p');
    p.className = 'mp-chat-line' + (row.local ? ' mp-chat-local' : '');
    const strong = document.createElement('strong');
    strong.textContent = row.from ? row.from + ': ' : '';
    p.append(strong, document.createTextNode(row.text));
    mpChatLog.append(p);
  }
  mpChatLog.scrollTop = peekOnly ? 0 : mpChatLog.scrollHeight;
  mpChatSyncBadge();
  mpChatApplyLayout();
}

function mpChatPageScale() {
  return typeof pageShrink === 'number' && pageShrink > 0 ? pageShrink : 1;
}

function mpChatDomRect(el) {
  if (!el) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  const s = mpChatPageScale();
  const r = el.getBoundingClientRect();
  if (r.width < 0.5 && r.height < 0.5) return null;
  return { x: r.x / s, y: r.y / s, w: r.width / s, h: r.height / s };
}

/** @returns {{ x: number, y: number, w: number, h: number, id?: string, soft?: boolean }[]} */
function mpChatForbiddenRects() {
  const pad = 6;
  /** @type {{ x: number, y: number, w: number, h: number, id?: string, soft?: boolean }[]} */
  const rects = [];
  if (state === 'play' && party && party.length) {
    const rx = 12 + (touchOn ? touchSafe.l : 0);
    const rw = touchOn ? 178 : 196;
    const top = touchOn ? 10 : 12;
    let x0 = rx,
      y0 = top,
      x1 = rx + rw,
      y1 = top;
    if (typeof rosterCards !== 'undefined' && rosterCards && rosterCards.length) {
      x0 = Infinity;
      y0 = Infinity;
      x1 = 0;
      y1 = 0;
      for (const c of rosterCards) {
        x0 = Math.min(x0, c.x);
        y0 = Math.min(y0, c.y);
        x1 = Math.max(x1, c.x + c.w);
        y1 = Math.max(y1, c.y + c.h);
      }
    } else if (touchOn) y1 = top + party.length * 34;
    else {
      for (const m of party) {
        const me = m === ctrl;
        const own = me && !buildOn && !book && state === 'play';
        const h = own ? (m.c.ink ? 39 : 33) : 45;
        y1 += h + 5;
      }
      y1 += downed.filter(d => d.m !== ctrl).length * 35;
    }
    rects.push({
      id: 'roster',
      x: x0 - pad,
      y: y0 - pad,
      w: x1 - x0 + pad * 2,
      h: y1 - y0 + pad * 2,
    });
    if (typeof beltWidth === 'function' && typeof beltLeft === 'function' && typeof beltTop === 'function') {
      const w = beltWidth(),
        left = beltLeft(),
        topB = beltTop(),
        tall = beltPanelHeight();
      rects.push({ id: 'belt', x: left - pad, y: topB - pad, w: w + pad * 2, h: tall + pad * 2 });
    }
    const right = VW - touchSafe.r;
    const waveH = touchOn && typeof wavesMode === 'function' && wavesMode() ? 118 : 80;
    rects.push({ id: 'wave', x: right - 292 - pad, y: 10 - pad, w: 280 + pad * 2, h: waveH + pad * 2 });
    if (!touchOn) {
      const hw = Math.max(60, (VW - beltWidth()) / 2 - 24);
      rects.push({ id: 'hint', x: 0, y: VH - 28 - pad, w: 16 + hw + pad, h: 28 + pad * 2 });
    }
    if (bannerT > 0 && typeof bannerBox === 'function') {
      const bb = bannerBox();
      rects.push({
        id: 'banner',
        x: VW / 2 - bb.w / 2 - pad,
        y: bb.by - pad,
        w: bb.w + pad * 2,
        h: 52 + pad * 2,
      });
    }
    rects.push({
      id: 'player',
      x: VW * 0.36,
      y: VH * 0.28,
      w: VW * 0.28,
      h: VH * 0.44,
    });
    rects.push({ id: 'center', x: VW * 0.26, y: VH * 0.22, w: VW * 0.48, h: VH * 0.46, soft: true });
  }
  if (state === 'menu' && mpSection && !mpSection.hidden) {
    const addEl = (id, el) => {
      const box = mpChatDomRect(el);
      if (box && box.w > 8 && box.h > 8) rects.push({ id, ...box });
    };
    addEl('title', document.getElementById('mpTitle'));
    addEl('intro', mpSection.querySelector('.mp-intro'));
    mpSection.querySelectorAll('.arch').forEach((el, i) => {
      const box = mpChatDomRect(el);
      if (!box || box.w < 8) return;
      const peak = box.w * 1.08 * (197 / 490);
      rects.push({
        id: 'lobby-' + i,
        x: box.x - box.w * 0.04,
        y: box.y - peak,
        w: box.w * 1.08,
        h: box.h + peak,
      });
    });
    addEl('back', document.getElementById('menuBack'));
  }
  if (touchOn && state === 'play') {
    const layer = document.getElementById('touch');
    if (layer && !layer.hidden && getComputedStyle(layer).display !== 'none') {
      const add = (id, name) => {
        const box = mpChatDomRect(document.getElementById(id));
        if (box) rects.push({ id: name, ...box });
      };
      add('touchStick', 'stick');
      document.querySelectorAll('#touchPads .tb').forEach((el, i) => {
        const box = mpChatDomRect(el);
        if (box && box.w > 8) rects.push({ id: 'pad-' + i, ...box });
      });
      document.querySelectorAll('#touchBar .tb').forEach((el, i) => {
        const box = mpChatDomRect(el);
        if (box && box.w > 8) rects.push({ id: 'bar-' + i, ...box });
      });
    }
  }
  return rects;
}

function mpChatRectsOverlap(a, b, gap = 0) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

function mpChatOverlapArea(a, b) {
  const x1 = Math.max(a.x, b.x),
    y1 = Math.max(a.y, b.y),
    x2 = Math.min(a.x + a.w, b.x + b.w),
    y2 = Math.min(a.y + a.h, b.y + b.h);
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}

function mpChatViewRect() {
  const s = mpChatPageScale();
  const vv = window.visualViewport;
  if (touchOn && vv && mpChat.open) {
    return { x: vv.offsetLeft / s, y: vv.offsetTop / s, w: vv.width / s, h: vv.height / s };
  }
  return { x: 0, y: 0, w: VW, h: VH };
}

function mpChatPanelWidth() {
  const view = mpChatViewRect();
  if (state === 'menu') return Math.min(280, Math.max(156, view.w * 0.28));
  if (touchOn) {
    const leftX = 10 + (typeof touchSafe === 'object' ? touchSafe.l : 0);
    const forbidden = mpChatForbiddenRects();
    const roster = forbidden.find(r => r.id === 'roster');
    if (!mpChat.open) {
      const col = roster ? Math.max(148, roster.w) : 178;
      return Math.min(196, col);
    }
    const player = forbidden.find(r => r.id === 'player');
    const banner = forbidden.find(r => r.id === 'banner');
    let right = player ? player.x - 12 : view.x + view.w * 0.36;
    const stripY = roster ? roster.y + roster.h + 10 : view.y + 8;
    if (banner && banner.y + banner.h + 8 > stripY) right = Math.min(right, banner.x - 12);
    const ch20 = mpChatTwentyChWidth();
    const sendBox = mpChatSendBtn && mpChatCompose && !mpChatCompose.hidden ? mpChatDomRect(mpChatSendBtn) : null;
    const sendW = sendBox ? sendBox.w : 72;
    const cap = Math.max(ch20 + 16, right - leftX);
    const row = ch20 + sendW + 18;
    return Math.max(ch20 + 16, Math.min(row, cap, 420));
  }
  const minX = 12;
  const cap = Math.max(148, view.w - minX - touchSafe.r - 16);
  const want = Math.min(280, Math.max(168, VW * 0.24));
  return Math.min(want, cap);
}

function mpChatPickOrigin(size) {
  const w = size.w,
    h = Math.max(8, size.h);
  const view = mpChatViewRect();
  const forbidden = mpChatForbiddenRects();
  const hard = forbidden.filter(r => !r.soft);
  const center = forbidden.find(r => r.id === 'center');
  const roster = forbidden.find(r => r.id === 'roster');
  const wave = forbidden.find(r => r.id === 'wave');
  const belt = forbidden.find(r => r.id === 'belt');
  const banner = forbidden.find(r => r.id === 'banner');
  const fits = box => {
    if (box.x < view.x + 4 || box.y < view.y + 4) return false;
    if (box.x + box.w > view.x + view.w - 4 || box.y + box.h > view.y + view.h - 4) return false;
    for (const f of hard) {
      const gap = f.id === 'roster' || f.id === 'banner' || f.id === 'player' || f.id === 'stick' ? 12 : 6;
      if (mpChatRectsOverlap(box, f, gap)) return false;
    }
    if (center && !touchOn) {
      const area = box.w * box.h;
      if (area > 0 && mpChatOverlapArea(box, center) > area * 0.12) return false;
    }
    return true;
  };
  const at = (x, y) => {
    const px = Math.min(Math.max(view.x + 6, x), Math.max(view.x + 6, view.x + view.w - w - 6));
    let py = Math.min(Math.max(view.y + 6, y), Math.max(view.y + 6, view.y + view.h - h - 6));
    if (touchOn && roster && state === 'play') py = Math.max(py, roster.y + roster.h + 10);
    return { x: px, y: py, w, h };
  };
  /** @type {{ x: number, y: number, score: number }[]} */
  const tries = [];
  const add = (x, y, score) => tries.push({ x, y, score });
  if (state === 'menu') {
    const back = forbidden.find(r => r.id === 'back');
    const nav = mpChatDomRect(document.querySelector('#menu .menu-nav'));
    const yNav = nav ? nav.y + nav.h + 4 : view.y + 8;
    if (back) {
      add(back.x - w - 10, back.y, 0);
      add(back.x - w - 10, back.y + back.h + 6, 0);
    }
    add(view.x + view.w - w - 16 - touchSafe.r, yNav, 1);
    add(view.x + 12 + touchSafe.l, yNav, 2);
    add(view.x + view.w - w - 16 - touchSafe.r, view.y + view.h - h - 12, 3);
  } else if (touchOn) {
    const leftX = 10 + (typeof touchSafe === 'object' ? touchSafe.l : 0);
    const stick = forbidden.find(r => r.id === 'stick');
    let stripY = roster ? roster.y + roster.h + 10 : view.y + 8;
    if (banner && banner.x < leftX + w) stripY = Math.max(stripY, banner.y + banner.h + 10);
    add(leftX, stripY, 0);
    if (stick) add(leftX, Math.max(stripY, stick.y - h - 12), 1);
    if (belt) add(leftX, Math.max(stripY, belt.y - h - 12), 2);
  } else {
    const belowRoster = roster ? roster.y + roster.h + 10 : 14;
    add(12, belowRoster, 0);
    add(VW - w - 12 - touchSafe.r, wave ? wave.y + wave.h + 8 : 92, 1);
    add(VW - w - 12 - touchSafe.r, banner ? banner.y + banner.h + 10 : 12, 2);
    const beltH = typeof beltPanelHeight === 'function' ? beltPanelHeight() : 70;
    add(12, Math.max(12, VH - h - beltH - 24), 3);
  }
  tries.sort((a, b) => a.score - b.score);
  for (const t of tries) {
    const box = at(t.x, t.y);
    if (fits(box)) return box;
  }
  const stepX = 28,
    stepY = 22;
  for (let y = view.y + 8; y <= view.y + view.h - h - 8; y += stepY) {
    for (let x = view.x + 8; x <= view.x + view.w - w - 8; x += stepX) {
      const box = at(x, y);
      if (fits(box)) return box;
    }
  }
  const fallbackX = 10 + (touchOn && typeof touchSafe === 'object' ? touchSafe.l : 0);
  const fallbackY = Math.max(
    view.y + 8,
    roster ? roster.y + roster.h + 10 : 8,
    banner && touchOn ? banner.y + banner.h + 10 : 0
  );
  return at(fallbackX, fallbackY);
}

function mpChatLobbyDocked() {
  return !!(mpChatDock && mpChatRoot && state === 'menu' && mpChatSessionActive());
}

function mpChatMount() {
  if (!mpChatRoot) return;
  const docked = mpChatLobbyDocked();
  if (mpChatDock) mpChatDock.hidden = !docked;
  if (docked) {
    if (mpChatRoot.parentNode !== mpChatDock) mpChatDock.append(mpChatRoot);
    mpChatClearBox(mpChatRoot);
    mpChatRoot.style.width = '';
    mpChatRoot.style.height = '';
    mpChatRoot.style.maxHeight = '';
    mpChatRoot.style.overflow = '';
    return;
  }
  if (mpChatHome && mpChatRoot.nextElementSibling !== mpChatHome) document.body.insertBefore(mpChatRoot, mpChatHome);
  else if (mpChatRoot.parentNode !== document.body) document.body.append(mpChatRoot);
}

function mpChatClearBox(el) {
  if (!el) return;
  el.style.left = '';
  el.style.top = '';
  el.style.right = '';
  el.style.bottom = '';
  el.style.width = '';
}

function mpChatApplyLayout() {
  if (!mpChatRoot || !mpChatSessionActive()) return;
  mpChatMount();
  if (mpChatLobbyDocked()) {
    mpChatClearBox(mpChatRoot);
    if (mpChatToggle) mpChatClearBox(mpChatToggle);
    if (mpChatLog) {
      mpChatLog.style.maxHeight = '';
      mpChatLog.style.overflowY = '';
    }
    mpChatRoot.style.height = 'auto';
    mpChatRoot.style.maxHeight = 'none';
    mpChatRoot.style.overflow = 'visible';
    mpChat.layoutKey = 'dock';
    return;
  }
  mpChatSyncPeek();
  const open = mpChat.open;
  const peek = mpChatPeeking();
  const idle = mpChatLogIdle();
  const s = mpChatPageScale();
  const logW = mpChatPanelWidth();
  const w = touchOn && !open && idle ? 88 : logW;
  const vv = window.visualViewport;
  const openTouchPlay = touchOn && state === 'play' && open;
  mpChatRoot.style.width = (openTouchPlay ? w : w * s) + 'px';
  mpChatRoot.style.height = 'auto';
  mpChatRoot.style.maxHeight = 'none';
  mpChatRoot.style.overflow = 'visible';
  mpChatRoot.classList.remove('mp-chat-compose-top');
  if (mpChatToggle) mpChatClearBox(mpChatToggle);
  if (mpChatLog) {
    mpChatLog.style.maxHeight = '';
    mpChatLog.style.overflowY = '';
  }
  const view = mpChatViewRect();
  if (touchOn && state === 'play' && mpChatLog && (open || peek)) {
    const forbidden = mpChatForbiddenRects();
    const roster = forbidden.find(r => r.id === 'roster');
    const belt = forbidden.find(r => r.id === 'belt');
    const stick = forbidden.find(r => r.id === 'stick');
    const banner = forbidden.find(r => r.id === 'banner');
    let top = roster ? roster.y + roster.h + 10 : view.y + 8;
    if (banner && banner.x < 10 + touchSafe.l + logW) top = Math.max(top, banner.y + banner.h + 10);
    let bot = view.y + view.h - 8;
    if (belt) bot = Math.min(bot, belt.y - 12);
    if (stick) bot = Math.min(bot, stick.y - 12);
    const composeBox = open && mpChatCompose && !mpChatCompose.hidden ? mpChatDomRect(mpChatCompose) : null;
    const composeH = composeBox ? composeBox.h : open ? 88 : 0;
    const toggleH = !open && mpChatToggle && !mpChatToggle.hidden ? 52 : 0;
    const logCs = getComputedStyle(mpChatLog);
    const lineH = parseFloat(logCs.lineHeight) || 16;
    const logPad = (parseFloat(logCs.paddingTop) || 0) + (parseFloat(logCs.paddingBottom) || 0);
    if (!open) {
      mpChatLog.style.maxHeight = lineH + logPad + 'px';
      mpChatLog.style.overflowY = 'hidden';
      mpChatLog.scrollTop = 0;
    } else {
      const maxLog = Math.max(lineH, bot - top - composeH - toggleH - 16);
      const inner = Math.max(lineH, Math.floor((maxLog - logPad) / lineH) * lineH);
      mpChatLog.style.maxHeight = inner + logPad + 'px';
      mpChatLog.style.overflowY = 'auto';
    }
  }
  const measured = mpChatDomRect(mpChatRoot);
  const h = measured ? measured.h : open ? 96 : 48;
  const boxW = touchOn && state === 'play' && !open ? w : measured && measured.w > 8 ? measured.w : w;
  const key = [
    VW,
    VH,
    touchOn,
    open,
    peek ? 1 : 0,
    idle ? 1 : 0,
    mpChat.lines.length,
    SET.touchSize,
    state,
    Math.round(h),
    Math.round(boxW),
    vv ? Math.round(vv.height) : 0,
    bannerT > 0 ? 1 : 0,
    party ? party.length : 0,
  ].join('|');
  if (mpChat.layoutKey === key && mpChatRoot.style.left) {
    if (touchOn && state === 'play' && open) mpChatSnapLogToWholeLines();
    return;
  }
  const box = mpChatPickOrigin({ w: boxW, h });
  mpChatRoot.style.left = (openTouchPlay ? box.x : box.x * s) + 'px';
  mpChatRoot.style.top = (openTouchPlay ? box.y : box.y * s) + 'px';
  mpChatRoot.style.right = 'auto';
  mpChatRoot.style.bottom = 'auto';
  mpChatRoot.style.width = (openTouchPlay ? box.w : box.w * s) + 'px';
  mpChat.layoutKey = key;
  if (openTouchPlay) mpChatSnapLogToWholeLines();
}

function mpChatSyncChrome() {
  const on = mpChatSessionActive();
  document.body.classList.toggle('mp-chat-on', on);
  document.body.classList.toggle('mp-chat-open', on && mpChat.open);
  document.body.classList.toggle('mp-chat-touch', on && touchOn);
  document.body.classList.toggle('mp-chat-lobby', on && state === 'menu');
  mpChatMount();
  mpChatSyncPeek();
  if (mpChatRoot) {
    mpChatRoot.hidden = !on;
    mpChatRoot.dataset.open = mpChat.open ? '1' : '0';
    mpChatRoot.dataset.touch = touchOn ? '1' : '0';
    mpChatRoot.style.height = '';
  }
  if (mpChatToggle) {
    mpChatToggle.hidden = !on || !touchOn || mpChat.open;
    mpChatToggle.setAttribute('aria-label', 'Open session chat');
  }
  if (mpChatCloseBtn) mpChatCloseBtn.hidden = !on || !mpChat.open;
  mpChatSyncBadge();
  if (!on) {
    mpChat.open = false;
    if (mpChatInput && document.activeElement === mpChatInput) mpChatInput.blur();
    mpChatMount();
    mpChatClearBox(mpChatRoot);
    mpChatClearBox(mpChatToggle);
  }
  if (mpChatCompose) mpChatCompose.hidden = !on || !mpChat.open;
  if (mpChatLog) mpChatLog.dataset.empty = mpChat.lines.length ? '0' : '1';
  mpChat.layoutKey = '';
  if (on) mpChatRenderLog();
}

function mpChatOpen(focus = true) {
  if (!mpChatSessionActive() || mpChatBlockedUi()) return false;
  mpChatFlushKeys();
  mpChat.unread = 0;
  mpChat.open = true;
  mpChatSyncChrome();
  if (focus && mpChatInput) {
    mpChatInput.value = '';
    try {
      mpChatInput.focus({ preventScroll: true });
    } catch {
      mpChatInput.focus();
    }
  }
  return true;
}

function mpChatClose(flush = true) {
  mpChat.open = false;
  if (mpChatInput && document.activeElement === mpChatInput) mpChatInput.blur();
  if (flush) mpChatFlushKeys();
  mpChatSyncChrome();
}

function mpChatTryToggle() {
  if (mpChat.open) {
    mpChatClose(true);
    return true;
  }
  return mpChatOpen(true);
}

function mpChatCanSend() {
  if (!mpChatSessionActive() || !MP.transport) return false;
  return performance.now() - mpChat.lastSend >= MP_CHAT_COOLDOWN_MS;
}

function mpChatEmit(pkt) {
  if (!pkt || !pkt.text) return;
  if (MP.role === 'host') {
    MP.transport.broadcast(pkt);
    mpChatPushLine(pkt.from, pkt.text, true);
  } else MP.transport.send('host', pkt);
}

function mpChatSendDraft() {
  if (!mpChatInput) return;
  const text = mpChatSanitize(mpChatInput.value);
  if (!text) return;
  if (!mpChatCanSend()) {
    if (ctrl && state === 'play') say(ctrl, 'Chat: slow down', '#8c8578', 0.8);
    return;
  }
  mpChat.lastSend = performance.now();
  const pkt = { t: 'chat', text, from: mpChatDisplayName(), slot: MP.role === 'host' ? 0 : MP.guestSlot };
  mpChatEmit(pkt);
  mpChatInput.value = '';
  mpChatClose(true);
}

function mpChatOnWire(peerId, msg) {
  if (!msg || msg.t !== 'chat') return;
  const text = mpChatSanitize(msg.text);
  if (!text) return;
  let from = mpChatSanitize(msg.from) || 'Player';
  if (MP.role === 'host') {
    const now = performance.now();
    const prev = mpChat.hostPeerLast.get(peerId) || 0;
    if (now - prev < MP_CHAT_COOLDOWN_MS) return;
    mpChat.hostPeerLast.set(peerId, now);
    const slot = MP.slotOfPeer.get(peerId);
    if (slot !== undefined && party && party[slot] && party[slot].c && party[slot].c.name) from = party[slot].c.name;
    const pkt = { t: 'chat', text, from, slot: slot ?? -1 };
    MP.transport.broadcast(pkt);
    mpChatPushLine(from, text, false);
    return;
  }
  mpChatPushLine(from, text, false);
}

/** Enter opens/sends; Escape closes. Called from js/10-input.js before gameplay keys. Returns true if handled. */
function mpChatKeydown(e, k) {
  if (!mpChatSessionActive()) return false;
  if (mpChatCapturing()) {
    if (k === 'escape') {
      e.preventDefault();
      mpChatClose(true);
      return true;
    }
    if (k === 'enter' && mpChatInput && document.activeElement === mpChatInput) {
      e.preventDefault();
      mpChatSendDraft();
      return true;
    }
    return true;
  }
  if (mpChatBlockedUi()) return false;
  const chatKey =
    (k === 'enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) ||
    (k === 't' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      state === 'play' &&
      !story &&
      !buildOn &&
      !(typeof command !== 'undefined' && command));
  if (chatKey) {
    e.preventDefault();
    mpChatOpen(true);
    return true;
  }
  return false;
}

/** Layout audit for automated tests: DOM rects in game coordinates plus forbidden zones. */
function mpChatLayoutAudit() {
  const chat = mpChatDomRect(mpChatRoot);
  const toggle = mpChatDomRect(mpChatToggle);
  const forbidden = mpChatForbiddenRects();
  return { chat, toggle, forbidden, open: mpChat.open, touchOn: !!touchOn };
}

function drawMpChatHud() {
  if (!mpChatSessionActive()) return;
  mpChatSyncPeek();
  mpChatApplyLayout();
}

function mpChatOnViewport() {
  if (!mpChatSessionActive()) return;
  mpChat.layoutKey = '';
  mpChatApplyLayout();
}

function mpChatLogWheel(e) {
  if (!mpChatLog || !mpChatSessionActive() || !mpChat.open) return;
  if (mpChatLog.scrollHeight <= mpChatLog.clientHeight + 1) return;
  e.stopPropagation();
}

function mpChatLogPointer(e) {
  if (!mpChatLog || !mpChatSessionActive() || !mpChat.open) return;
  e.stopPropagation();
}

mpChatInput?.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') {
    e.preventDefault();
    mpChatClose(true);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    mpChatSendDraft();
  }
});
mpChatInput?.addEventListener('keyup', e => e.stopPropagation());
mpChatSendBtn?.addEventListener('click', () => mpChatSendDraft());
mpChatToggle?.addEventListener('click', () => mpChatTryToggle());
mpChatCloseBtn?.addEventListener('click', () => mpChatClose(true));
mpChatLog?.addEventListener('wheel', mpChatLogWheel, { passive: true });
mpChatLog?.addEventListener('pointerdown', mpChatLogPointer);
window.visualViewport?.addEventListener('resize', mpChatOnViewport);
window.visualViewport?.addEventListener('scroll', mpChatOnViewport);
addEventListener('resize', () => mpChatApplyLayout());
mpChatSyncChrome();

window.WT_MP_CHAT = {
  mpChat,
  mpChatSessionActive,
  mpChatCapturing,
  mpChatKeydown,
  mpChatOnWire,
  mpChatClose,
  mpChatSyncChrome,
  mpChatApplyLayout,
  mpChatForbiddenRects,
  mpChatRectsOverlap,
  mpChatLayoutAudit,
  mpChatTwentyChWidth,
  mpChatOpen,
  mpChatPeeking,
  mpChatSyncPeek,
  drawMpChatHud,
  MP_CHAT_MAX_LEN,
};
