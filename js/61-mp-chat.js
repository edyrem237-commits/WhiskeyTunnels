// Session text chat for multiplayer (lobby + in-game). Uses existing P2P transport; host relays guest messages.

const MP_CHAT_MAX_LEN = 120;
const MP_CHAT_MAX_LOG = 48;
const MP_CHAT_COOLDOWN_MS = 900;

const mpChat = {
  open: false,
  lines: [],
  lastSend: 0,
  hostPeerLast: new Map(),
  layoutKey: '',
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

function mpChatSessionActive() {
  if (typeof MP === 'undefined' || !MP.role) return false;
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

function mpChatPushLine(from, text, local) {
  const line = { from: String(from || ''), text: String(text || ''), t: time || 0, local: !!local };
  mpChat.lines.push(line);
  while (mpChat.lines.length > MP_CHAT_MAX_LOG) mpChat.lines.shift();
  if (!mpChat.open && !local) mpChat.unread++;
  mpChatRenderLog();
}

function mpChatRenderLog() {
  if (!mpChatLog) return;
  mpChatLog.replaceChildren();
  const recent = mpChat.lines.slice(mpChat.open ? -MP_CHAT_MAX_LOG : -4);
  for (const row of recent) {
    const p = document.createElement('p');
    p.className = 'mp-chat-line' + (row.local ? ' mp-chat-local' : '');
    const strong = document.createElement('strong');
    strong.textContent = row.from ? row.from + ': ' : '';
    p.append(strong, document.createTextNode(row.text));
    mpChatLog.append(p);
  }
  if (mpChat.open) mpChatLog.scrollTop = mpChatLog.scrollHeight;
  mpChatSyncBadge();
  mpChatApplyLayout();
}

function mpChatSyncBadge() {
  if (!mpChatBadge) return;
  const n = mpChat.unread;
  mpChatBadge.hidden = !n || mpChat.open;
  mpChatBadge.textContent = n > 9 ? '9+' : String(n);
}

function mpChatPageScale() {
  return typeof pageShrink === 'number' && pageShrink > 0 ? pageShrink : 1;
}

function mpChatDomRect(el) {
  if (!el || el.hidden) return null;
  const s = mpChatPageScale();
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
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
    let rb = top;
    if (touchOn) rb = top + party.length * 34;
    else {
      for (const m of party) {
        const me = m === ctrl;
        const own = me && !buildOn && !book && state === 'play';
        const h = own ? (m.c.ink ? 39 : 33) : 45;
        rb += h + 5;
      }
      rb += downed.filter(d => d.m !== ctrl).length * 35;
    }
    rects.push({ id: 'roster', x: rx - pad, y: top - pad, w: rw + pad * 2, h: rb - top + pad * 2 });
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
      rects.push({ id: 'hint', x: 0, y: VH - 54 - pad, w: 16 + hw + pad, h: 54 + pad * 2 });
    }
    const centerPad = touchOn ? 0.18 : 0.26;
    rects.push({
      id: 'center',
      x: VW * centerPad,
      y: VH * (touchOn ? 0.14 : 0.22),
      w: VW * (touchOn ? 0.64 : 0.48),
      h: VH * (touchOn ? 0.52 : 0.46),
      soft: true,
    });
  }
  if (state === 'menu' && mpSection && !mpSection.hidden) {
    const grid = mpSection.querySelector('.mp-grid');
    const s = mpChatPageScale();
    const el = grid || mpSection;
    const r = el.getBoundingClientRect();
    if (r.width) rects.push({ id: 'lobby', x: r.x / s, y: r.y / s, w: r.width / s, h: r.height / s });
  }
  if (touchOn) {
    const pad = (id, name, extra = 10) => {
      const box = mpChatDomRect(document.getElementById(id));
      if (box) rects.push({ id: name, x: box.x - extra, y: box.y - extra, w: box.w + extra * 2, h: box.h + extra * 2 });
    };
    pad('touchStick', 'stick', 12);
    document.querySelectorAll('#touchPads .tb').forEach((el, i) => {
      const box = mpChatDomRect(el);
      if (box && box.w > 8) rects.push({ id: 'pad-' + i, x: box.x - 12, y: box.y - 12, w: box.w + 24, h: box.h + 24 });
    });
    document.querySelectorAll('#touchBar .tb').forEach((el, i) => {
      const box = mpChatDomRect(el);
      if (box && box.w > 8) rects.push({ id: 'bar-' + i, x: box.x - 12, y: box.y - 12, w: box.w + 24, h: box.h + 24 });
    });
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

function mpChatMeasureBox(open) {
  const roster = mpChatForbiddenRects().find(r => r.id === 'roster');
  const minX = roster && touchOn ? roster.x + roster.w + 10 : 10 + touchSafe.l;
  const maxW = Math.min(
    touchOn ? 260 : 320,
    Math.max(184, VW * (touchOn ? 0.36 : 0.28)),
    Math.max(160, VW - minX - touchSafe.r - 12)
  );
  const lines = mpChat.open ? 8 : touchOn ? 3 : 4;
  const baseH = open ? 118 + lines * 2 : touchOn ? 56 : 68;
  const toggleH = 44;
  return { w: maxW, h: baseH, toggleH, totalH: baseH + (touchOn && !open ? 0 : 0) };
}

function mpChatPickOrigin(open) {
  const { w, h, totalH } = mpChatMeasureBox(open);
  const tall = totalH || h;
  const forbidden = mpChatForbiddenRects();
  const hard = forbidden.filter(r => !r.soft);
  const center = forbidden.find(r => r.id === 'center');
  const maxY = VH - tall - 8;
  /** @type {{ x: number, y: number, score: number }[]} */
  const tries = [];
  const roster = forbidden.find(r => r.id === 'roster');
  const wave = forbidden.find(r => r.id === 'wave');
  const belowRoster = roster ? roster.y + roster.h + (touchOn ? 14 : 8) : 14;
  const minY = Math.max(belowRoster, wave ? wave.y + wave.h + 6 : 0);
  const touchX = roster && touchOn ? roster.x + roster.w + 10 : 10 + touchSafe.l;
  if (state === 'menu') {
    tries.push({ x: VW - w - 10 - touchSafe.r, y: 10, score: 1 });
    tries.push({ x: 10 + touchSafe.l, y: 10, score: 2 });
  } else if (touchOn) {
    tries.push({ x: touchX, y: minY, score: 0 });
    tries.push({ x: VW - w - 10 - touchSafe.r, y: 10, score: 2 });
  } else {
    tries.push({ x: 12, y: belowRoster, score: 0 });
    tries.push({ x: VW - w - 12 - touchSafe.r, y: 92, score: 2 });
    tries.push({ x: VW - w - 12 - touchSafe.r, y: 12, score: 3 });
    tries.push({ x: 12, y: Math.max(12, VH - h - beltPanelHeight() - 20), score: 4 });
  }
  const fits = box => {
    if (box.x < 4 || box.y < 4 || box.x + box.w > VW - 4 || box.y + box.h > VH - 4) return false;
    const gap = touchOn ? 8 : 4;
    for (const f of hard) if (mpChatRectsOverlap(box, f, gap)) return false;
    if (center) {
      const area = box.w * box.h;
      const cap = touchOn ? 0.08 : 0.12;
      if (area > 0 && mpChatOverlapArea(box, center) > area * cap) return false;
    }
    return true;
  };
  tries.sort((a, b) => a.score - b.score);
  for (const t of tries) {
    const y = Math.min(Math.max(minY, Math.max(8, t.y)), maxY);
    const box = { x: t.x, y, w, h: tall };
    const panel = { x: t.x, y, w, h };
    if (fits(box)) {
      return {
        box: panel,
        toggle: mpChatToggleBox(t.x, t.y, h, tall, open),
      };
    }
  }
  const fallbacks = [
    { x: touchX, y: Math.max(10, minY) },
    { x: 10 + touchSafe.l, y: Math.max(10, belowRoster) },
    { x: VW - w - 10 - touchSafe.r, y: 10 },
    { x: touchX, y: Math.max(10, VH - tall - (touchOn ? 100 : 80)) },
  ];
  for (const c of fallbacks) {
    const box = { x: c.x, y: Math.min(Math.max(8, c.y), maxY), w, h: tall };
    if (fits(box)) {
      return {
        box: { x: box.x, y: box.y, w, h },
        toggle: mpChatToggleBox(box.x, box.y, h, tall, open),
      };
    }
  }
  const y = Math.min(minY, maxY);
  const px = touchOn ? touchX : 10 + touchSafe.l;
  const panel = { x: px, y, w, h };
  return {
    box: panel,
    toggle: mpChatToggleBox(px, y, h, tall, open),
  };
}

function mpChatToggleBox(panelX, panelY, panelH, tall, open) {
  if (open) return null;
  const tw = 88,
    th = 44;
  let tx = touchOn ? VW - tw - 10 - touchSafe.r : panelX;
  let ty = panelY + (tall || panelH) + 6;
  if (touchOn) ty = Math.max(10, Math.min(VH - th - 64, Math.min(VH - th - 12, ty)));
  return { x: tx, y: ty, w: tw, h: th };
}

function mpChatApplyLayout() {
  if (!mpChatRoot || !mpChatSessionActive()) return;
  const open = mpChat.open;
  const { box, toggle } = mpChatPickOrigin(open);
  const s = mpChatPageScale();
  const setBox = (el, r) => {
    if (!el || !r) return;
    el.style.left = r.x * s + 'px';
    el.style.top = r.y * s + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.width = r.w * s + 'px';
  };
  mpChatRoot.classList.toggle('mp-chat-compose-top', open && touchOn);
  const vv = window.visualViewport;
  const vvOffY = vv && touchOn && mpChat.open ? Math.max(0, vv.offsetTop || 0) : 0;
  if (box) box.y = Math.max(8, Math.min(box.y, VH - box.h - 8 - (touchOn ? 0 : 0)));
  if (box && vvOffY) box.y = Math.max(8, box.y - vvOffY * 0.35);
  setBox(mpChatRoot, box);
  if (mpChatToggle && toggle) setBox(mpChatToggle, toggle);
  mpChat.layoutKey = [VW, VH, touchOn, open, mpChat.lines.length, SET.touchSize, vvOffY].join('|');
}

function mpChatSyncChrome() {
  const on = mpChatSessionActive();
  if (mpChatRoot) {
    const collapsed = on && touchOn && !mpChat.open;
    mpChatRoot.hidden = !on || collapsed;
    mpChatRoot.dataset.open = mpChat.open ? '1' : '0';
    mpChatRoot.dataset.touch = touchOn ? '1' : '0';
    mpChatRoot.dataset.collapsed = collapsed ? '1' : '0';
    mpChatRoot.style.height = '';
  }
  if (mpChatToggle) {
    mpChatToggle.hidden = !on || mpChat.open;
    mpChatToggle.setAttribute('aria-label', 'Open session chat');
  }
  mpChatSyncBadge();
  if (!on) {
    mpChat.open = false;
    if (mpChatInput && document.activeElement === mpChatInput) mpChatInput.blur();
  }
  if (mpChatCompose) mpChatCompose.hidden = !mpChat.open;
  document.body.classList.toggle('mp-chat-open', on && mpChat.open);
  document.body.classList.toggle('mp-chat-touch', on && touchOn);
  if (mpChatLog) mpChatLog.dataset.empty = mpChat.lines.length ? '0' : '1';
  if (on) mpChatApplyLayout();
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
    mpChatPushLine(from, text, false);
    try {
      MP.transport.broadcast(pkt);
    } catch {}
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
  if (mpChatSessionActive()) mpChatApplyLayout();
}

function mpChatOnViewport() {
  if (!touchOn || !mpChatSessionActive()) return;
  mpChatApplyLayout();
}

function mpChatLogWheel(e) {
  if (!mpChatLog || !mpChatSessionActive()) return;
  if (mpChatLog.scrollHeight <= mpChatLog.clientHeight + 1) return;
  e.stopPropagation();
}

function mpChatLogPointer(e) {
  if (!mpChatLog || !mpChatSessionActive()) return;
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
  mpChatOpen,
  drawMpChatHud,
  MP_CHAT_MAX_LEN,
};
