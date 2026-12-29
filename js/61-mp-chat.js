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
};

const mpChatRoot = document.getElementById('mpChat');
const mpChatLog = document.getElementById('mpChatLog');
const mpChatCompose = document.getElementById('mpChatCompose');
const mpChatInput = /** @type {HTMLInputElement | null} */ (document.getElementById('mpChatInput'));
const mpChatSendBtn = document.getElementById('mpChatSend');
const mpChatToggle = document.getElementById('mpChatToggle');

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

function mpChatPushLine(from, text, local) {
  const line = { from: String(from || ''), text: String(text || ''), t: time || 0, local: !!local };
  mpChat.lines.push(line);
  while (mpChat.lines.length > MP_CHAT_MAX_LOG) mpChat.lines.shift();
  mpChatRenderLog();
}

function mpChatRenderLog() {
  if (!mpChatLog) return;
  mpChatLog.replaceChildren();
  const keep = state === 'menu' ? (mpChat.open ? 1 : 1) : mpChat.open ? (touchOn ? 3 : 5) : 2;
  const recent = mpChat.lines.slice(-keep);
  for (const row of recent) {
    const p = document.createElement('p');
    p.className = 'mp-chat-line' + (row.local ? ' mp-chat-local' : '');
    const strong = document.createElement('strong');
    strong.textContent = row.from ? row.from + ': ' : '';
    p.append(strong, document.createTextNode(row.text));
    mpChatLog.append(p);
  }
  mpChatLog.scrollTop = mpChatLog.scrollHeight;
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
    const rw = touchOn ? 220 : 196;
    const top = touchOn ? 10 : 12;
    let rb = top;
    if (touchOn) rb = top + party.length * 34 + 8;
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
    rects.push({ id: 'center', x: VW * 0.26, y: VH * 0.22, w: VW * 0.48, h: VH * 0.46, soft: true });
  }
  if (state === 'menu' && mpSection && !mpSection.hidden) {
    const addEl = (id, el) => {
      const box = mpChatDomRect(el);
      if (box && box.w > 8 && box.h > 8) rects.push({ id, ...box });
    };
    mpSection.querySelectorAll('.arch').forEach((el, i) => addEl('lobby-' + i, el));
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
  if (state === 'menu') return Math.min(220, Math.max(156, view.w * 0.22));
  const roster = mpChatForbiddenRects().find(r => r.id === 'roster');
  const minX = roster && touchOn ? roster.x + roster.w + 10 : 10 + touchSafe.l;
  const cap = Math.max(148, view.w - minX - touchSafe.r - 12);
  return Math.min(280, Math.max(168, VW * (touchOn ? 0.36 : 0.24)), cap);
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
  const fits = box => {
    if (box.x < view.x + 4 || box.y < view.y + 4) return false;
    if (box.x + box.w > view.x + view.w - 4 || box.y + box.h > view.y + view.h - 4) return false;
    for (const f of hard) if (mpChatRectsOverlap(box, f, 4)) return false;
    if (center && !touchOn) {
      const area = box.w * box.h;
      if (area > 0 && mpChatOverlapArea(box, center) > area * 0.12) return false;
    }
    return true;
  };
  const at = (x, y) => ({
    x: Math.min(Math.max(view.x + 6, x), view.x + view.w - w - 6),
    y: Math.min(Math.max(view.y + 6, y), view.y + view.h - h - 6),
    w,
    h,
  });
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
    const touchX = roster ? roster.x + roster.w + 14 : 10 + touchSafe.l;
    const minY = Math.max(roster ? roster.y + roster.h + 10 : 10, wave ? wave.y + wave.h + 6 : 0, view.y + 8);
    add(touchX, minY, 0);
    if (belt) add(Math.round(belt.x + belt.w / 2 - w / 2), belt.y - h - 12, 1);
    add(view.x + view.w - w - 12 - touchSafe.r, minY, 2);
  } else {
    const belowRoster = roster ? roster.y + roster.h + 8 : 14;
    add(12, belowRoster, 0);
    add(VW - w - 12 - touchSafe.r, wave ? wave.y + wave.h + 8 : 92, 1);
    add(VW - w - 12 - touchSafe.r, 12, 2);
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
  const fallbackX = touchOn && roster ? roster.x + roster.w + 10 : 12 + touchSafe.l;
  const fallbackY = Math.max(view.y + 8, roster ? roster.y + roster.h + 8 : 8);
  return at(fallbackX, fallbackY);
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
  const open = mpChat.open;
  const s = mpChatPageScale();
  const logW = mpChatPanelWidth();
  const w = touchOn && !open ? Math.min(logW + 84, mpChatViewRect().w - 20) : logW;
  const vv = window.visualViewport;
  mpChatRoot.style.width = w * s + 'px';
  mpChatRoot.style.height = 'auto';
  mpChatRoot.style.maxHeight = 'none';
  mpChatRoot.style.overflow = 'visible';
  mpChatRoot.classList.remove('mp-chat-compose-top');
  if (mpChatToggle) mpChatClearBox(mpChatToggle);
  const measured = mpChatDomRect(mpChatRoot);
  const h = measured ? measured.h : open ? 96 : 48;
  const boxW = measured && measured.w > 8 ? measured.w : w;
  const key = [
    VW,
    VH,
    touchOn,
    open,
    mpChat.lines.length,
    SET.touchSize,
    state,
    Math.round(h),
    Math.round(boxW),
    vv ? Math.round(vv.height) : 0,
  ].join('|');
  if (mpChat.layoutKey === key && mpChatRoot.style.left) return;
  const box = mpChatPickOrigin({ w: boxW, h });
  mpChatRoot.style.left = box.x * s + 'px';
  mpChatRoot.style.top = box.y * s + 'px';
  mpChatRoot.style.right = 'auto';
  mpChatRoot.style.bottom = 'auto';
  mpChatRoot.style.width = box.w * s + 'px';
  mpChat.layoutKey = key;
}

function mpChatSyncChrome() {
  const on = mpChatSessionActive();
  document.body.classList.toggle('mp-chat-on', on);
  document.body.classList.toggle('mp-chat-open', on && mpChat.open);
  document.body.classList.toggle('mp-chat-touch', on && touchOn);
  document.body.classList.toggle('mp-chat-lobby', on && state === 'menu');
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
  if (!on) {
    mpChat.open = false;
    if (mpChatInput && document.activeElement === mpChatInput) mpChatInput.blur();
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
  if (k === 'enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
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
  if (!mpChatSessionActive()) return;
  mpChat.layoutKey = '';
  mpChatApplyLayout();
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
  mpChatOpen,
  drawMpChatHud,
  MP_CHAT_MAX_LEN,
};
