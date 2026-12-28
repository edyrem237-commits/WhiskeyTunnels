// Session text chat for multiplayer (lobby + in-game). Uses existing P2P transport; host relays guest messages.

const MP_CHAT_MAX_LEN = 120;
const MP_CHAT_MAX_LOG = 48;
const MP_CHAT_COOLDOWN_MS = 900;
const MP_CHAT_FADE_S = 28;

const mpChat = {
  open: false,
  lines: [],
  lastSend: 0,
  hostPeerLast: new Map(),
};

const mpChatRoot = document.getElementById('mpChat');
const mpChatLog = document.getElementById('mpChatLog');
const mpChatCompose = document.getElementById('mpChatCompose');
const mpChatInput = /** @type {HTMLInputElement | null} */ (document.getElementById('mpChatInput'));
const mpChatSendBtn = document.getElementById('mpChatSend');
const mpChatToggle = document.getElementById('mpChatToggle');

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
  mpChatRenderLog();
}

function mpChatRenderLog() {
  if (!mpChatLog) return;
  mpChatLog.replaceChildren();
  const recent = mpChat.lines.slice(-6);
  for (const row of recent) {
    const p = document.createElement('p');
    p.className = 'mp-chat-line' + (row.local ? ' mp-chat-local' : '');
    const strong = document.createElement('strong');
    strong.textContent = row.from ? row.from + ': ' : '';
    p.append(strong, document.createTextNode(row.text));
    mpChatLog.append(p);
  }
}

function mpChatSyncChrome() {
  const on = mpChatSessionActive();
  if (mpChatRoot) mpChatRoot.hidden = !on;
  if (mpChatToggle) mpChatToggle.hidden = !on;
  if (!on) {
    mpChat.open = false;
    if (mpChatInput && document.activeElement === mpChatInput) mpChatInput.blur();
  }
  if (mpChatCompose) mpChatCompose.hidden = !mpChat.open;
  if (mpChatRoot) mpChatRoot.dataset.open = mpChat.open ? '1' : '0';
}

function mpChatOpen(focus = true) {
  if (!mpChatSessionActive() || mpChatBlockedUi()) return false;
  mpChatFlushKeys();
  mpChat.open = true;
  mpChatSyncChrome();
  if (focus && mpChatInput) {
    mpChatInput.value = '';
    mpChatInput.focus();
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

function drawMpChatHud() {
  if (!mpChatSessionActive() || mpChat.open) return;
  const live = mpChat.lines.filter(l => !time || time - l.t < MP_CHAT_FADE_S);
  if (!live.length) return;
  const pad = touchOn ? Math.max(touchSafe.l, 16) : 14;
  const baseY = VH - (touchOn ? 118 + touchSafe.b : 24);
  const maxW = Math.min(360, VW * 0.42);
  ctx.save();
  ctx.font = uiText(12, true);
  ctx.textAlign = 'left';
  let y = baseY - live.slice(-4).length * 16;
  for (const row of live.slice(-4)) {
    const label = row.from + ': ' + row.text;
    const w = Math.min(maxW, ctx.measureText(label).width + 20);
    drawSlate(pad - 6, y - 12, w, 18, { fill: UI.slate, edge: UI.edge, alpha: 0.82 });
    ctx.fillStyle = row.local ? UI.paper : '#d8d2c4';
    ctx.fillText(label, pad, y, maxW - 8);
    y += 16;
  }
  ctx.restore();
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

window.WT_MP_CHAT = {
  mpChat,
  mpChatSessionActive,
  mpChatCapturing,
  mpChatKeydown,
  mpChatOnWire,
  mpChatClose,
  mpChatSyncChrome,
  drawMpChatHud,
  MP_CHAT_MAX_LEN,
};
