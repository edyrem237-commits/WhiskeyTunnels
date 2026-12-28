// Multiplayer lobby UI — Host game / Join game with room code + invite link (PeerJS room ids).

const mpUi = {
  screen: 'home',
  action: 'host',
  transport: 'room',
  mpMode: 'waves',
  linked: false,
  manual: false,
  publicLobby: true,
};

function mpUiGuestLook() {
  const i = mpGuestSlotPick();
  return partySlots[i] ? { ...partySlots[i] } : null;
}

function mpGuestSlotPick() {
  const el = document.getElementById('mpGuestSlot');
  return el ? el.value | 0 : 1;
}

function mpGuestSlotUiSync(slot) {
  const el = document.getElementById('mpGuestSlot');
  if (!el || slot == null || slot < 1) return;
  el.value = String(slot);
}

function mpGuestRequestSlot(slot) {
  if (MP.role !== 'guest' || !MP.transport || slot < 1) return;
  const look = mpUiGuestLook();
  try {
    MP.transport.send('host', { t: 'pick', slot, look });
  } catch {}
  mpQueueGuestHello();
}

function mpUiReset() {
  mpUi.screen = 'home';
  mpUi.linked = false;
  mpUi.manual = false;
  mpUi.transport = 'room';
  mpUi.publicLobby = true;
  MP.role = null;
  MP.onStatus = null;
  MP.onPeersChanged = null;
  mpCloseLobbyBoard();
  mpSetVisibility(true);
  if (typeof menuScreenMp === 'function') menuScreenMp('home');
  else {
    if (mpSection) mpSection.hidden = true;
    menuScreen('home');
  }
}

const mpSection = document.getElementById('mpLobby');
const mpStatus = document.getElementById('mpStatus');
const mpPlayerList = document.getElementById('mpPlayers');
const mpHostPanel = document.getElementById('mpHostPanel');
const mpJoinPanel = document.getElementById('mpJoinPanel');
const mpRoomLive = document.getElementById('mpRoomLive');
const mpHostBefore = document.getElementById('mpHostBefore');
const mpHostCreate = document.getElementById('mpHostCreate');
const mpRoomCodeDisplay = document.getElementById('mpRoomCodeDisplay');
const mpSdpHost = document.getElementById('mpSdpHost');
const mpSdpGuest = document.getElementById('mpSdpGuest');
const mpOfferOut = document.getElementById('mpOfferCode');
const mpAnswerIn = document.getElementById('mpAnswerCode');
const mpOfferIn = document.getElementById('mpGuestOffer');
const mpAnswerOut = document.getElementById('mpGuestAnswer');
const mpConnectBtn = document.getElementById('mpConnect');
const mpActionHint = document.getElementById('mpActionHint');
const mpPartyHint = document.getElementById('mpPartyHint');
const mpRoomCodeHint = document.getElementById('mpRoomCodeHint');
const mpRoomCodeLabel = document.getElementById('mpRoomCodeLabel');
const mpGuestSlotRow = document.getElementById('mpGuestSlotRow');
const mpStartBtn = document.getElementById('mpStart');
const mpPublicWrap = document.getElementById('mpPublicWrap');
const mpPublicList = document.getElementById('mpPublicList');
const mpPublicHint = document.getElementById('mpPublicHint');

/** @type {ReturnType<typeof WT_MP_TRANSPORT.createLobbyBoard>|null} */
let mpLobbyBoard = null;
let mpLobbyBoardError = '';

/** Turn transport/engine status into short player language. */
function mpFriendlyMessage(raw) {
  const s = String(raw || '').trim();
  if (!s) return { text: '', kind: '' };
  const low = s.toLowerCase();
  if (low.startsWith('loopback')) return { text: s, kind: 'ok' };
  if (/connecting|loading|joining|waiting/.test(low)) return { text: 'Connecting…', kind: 'wait' };
  if (low.includes('data channel open')) return { text: 'Friend connected.', kind: 'ok' };
  if (low.startsWith('room '))
    return { text: s.slice(5).trim() ? 'Room ready — share your code.' : 'Room ready.', kind: 'ok' };
  if (low.startsWith('joined room')) return { text: 'Joined — waiting for the host to start.', kind: 'ok' };
  if (low.includes('sdp host')) return { text: 'Ready for copy-paste linking.', kind: 'ok' };
  if (low.includes('sdp guest')) return { text: 'Paste the host’s invite code.', kind: 'ok' };
  if (low.includes('disconnected')) return { text: 'Disconnected.', kind: 'error' };
  if (low.includes('no loopback host'))
    return { text: 'No host found. Ask them to create the room first.', kind: 'error' };
  if (low.includes('timeout') || low.includes('timed out'))
    return { text: 'Timed out — check the code or try copy-paste linking below.', kind: 'error' };
  if (low.includes('not found') || low.includes('invalid') || low.includes('required'))
    return { text: 'Check the room code and try again.', kind: 'error' };
  if (low.includes('permission') || low.includes('denied'))
    return { text: 'The browser blocked the connection. Try copy-paste linking.', kind: 'error' };
  if (/^error|failed|unable|could not/.test(low))
    return { text: 'Could not connect. Double-check the code or use copy-paste linking.', kind: 'error' };
  return { text: s, kind: '' };
}

function mpSetStatus(t, kind) {
  if (!mpStatus) return;
  let text = t;
  let k = kind || '';
  if (k === 'raw') {
    const friendly = mpFriendlyMessage(t);
    text = friendly.text;
    k = friendly.kind || '';
  }
  const s = text || '';
  mpStatus.textContent = s;
  mpStatus.hidden = !s;
  mpStatus.classList.remove('mp-status-error', 'mp-status-ok', 'mp-status-wait');
  if (!s) return;
  if (k === 'error' || /fail|error|not found|denied|timeout|could not|blocked/i.test(s))
    mpStatus.classList.add('mp-status-error');
  else if (k === 'wait' || s.includes('…') || /connecting|loading|wait/i.test(s))
    mpStatus.classList.add('mp-status-wait');
  else if (k === 'ok' || /ready|linked|joined|connected|copied|waiting for friends/i.test(s))
    mpStatus.classList.add('mp-status-ok');
}

async function mpCopyText(text, btn) {
  const t = String(text || '').trim();
  if (!t) {
    mpSetStatus('Nothing to copy yet.', 'error');
    return;
  }
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(t);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    const tmp = document.createElement('textarea');
    tmp.value = t;
    tmp.setAttribute('readonly', '');
    tmp.style.position = 'fixed';
    tmp.style.left = '-9999px';
    document.body.append(tmp);
    tmp.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    tmp.remove();
  }
  if (btn) {
    const prev = btn.dataset.mpLabel || btn.textContent;
    btn.dataset.mpLabel = prev;
    btn.textContent = ok ? 'Copied!' : 'Select all';
    btn.classList.toggle('mp-copied', ok);
    setTimeout(() => {
      btn.textContent = prev;
      btn.classList.remove('mp-copied');
    }, 2200);
  }
  if (ok) mpSetStatus('Copied!', 'ok');
}

function mpInviteUrl(code) {
  const raw = WT_MP_TRANSPORT.normalizeRoomCode(code) || String(code || '').trim();
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  if (raw) u.searchParams.set('join', raw);
  return u.toString();
}

function mpDisplayRoomCode(code) {
  const show = WT_MP_TRANSPORT.formatRoomDisplay(code) || String(code || '').trim();
  if (mpRoomCodeDisplay) mpRoomCodeDisplay.textContent = show;
  return show;
}

function mpModeLabel(mode) {
  return mode === 'dungeon' ? 'Dungeons' : 'Zombie Waves';
}

function mpHostDisplayName() {
  const sl = partySlots && partySlots[0];
  return (sl && mpClassLabel(sl.cid, sl.subclass)) || 'Host';
}

function mpHostListing() {
  const raw = MP.transport && MP.transport.getRoomCode ? MP.transport.getRoomCode() : '';
  const room = WT_MP_TRANSPORT.normalizeRoomCode(raw);
  if (!room) return null;
  const max = partySize || 4;
  const players = Math.min(max, 1 + (MP.slotOfPeer ? MP.slotOfPeer.size : 0));
  return {
    room,
    host: mpHostDisplayName(),
    mode: mpUi.mpMode || MP.mode || 'waves',
    players,
    max,
  };
}

function mpShouldAdvertise() {
  if (!mpUi.publicLobby || mpUi.action !== 'host') return null;
  if (MP.role !== 'host' || !mpUi.linked || MP.running) return null;
  const listing = mpHostListing();
  if (!listing || listing.players >= listing.max) return null;
  return listing;
}

function mpStopAdvertising() {
  if (mpLobbyBoard) mpLobbyBoard.unadvertise();
}

function mpSyncAdvertise() {
  if (!mpLobbyBoard) return;
  const listing = mpShouldAdvertise();
  if (listing) mpLobbyBoard.advertise(listing);
  else mpLobbyBoard.unadvertise();
}

function mpCloseLobbyBoard() {
  if (!mpLobbyBoard) return;
  try {
    mpLobbyBoard.close();
  } catch {}
  mpLobbyBoard = null;
  mpLobbyBoardError = '';
}

function mpRenderPublicList() {
  if (!mpPublicList) return;
  if (mpPublicWrap) mpPublicWrap.hidden = !!(mpUi.linked && MP.role);
  const ads = mpLobbyBoard ? mpLobbyBoard.list() : [];
  mpPublicList.replaceChildren();
  if (mpLobbyBoardError) {
    if (mpPublicHint) mpPublicHint.textContent = 'Could not load the public list. Join with a room code instead.';
    const fail = document.createElement('p');
    fail.className = 'mp-roster-empty';
    fail.textContent = 'Public list unavailable.';
    mpPublicList.append(fail);
    return;
  }
  if (!ads.length) {
    const looking = !mpLobbyBoard || !mpLobbyBoard._readyOk;
    if (mpPublicHint)
      mpPublicHint.textContent = looking
        ? 'Looking for public games…'
        : 'No public games right now. Host one, or join with a room code.';
    const p = document.createElement('p');
    p.className = 'mp-roster-empty';
    p.textContent = looking ? 'Looking for public games…' : 'No open public games.';
    mpPublicList.append(p);
    return;
  }
  if (mpPublicHint)
    mpPublicHint.textContent =
      ads.length === 1 ? 'One public game is waiting.' : ads.length + ' public games are waiting.';
  const ul = document.createElement('ul');
  ul.className = 'mp-public-list';
  for (const ad of ads) {
    const li = document.createElement('li');
    li.className = 'mp-public-row';
    const info = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'mp-public-host';
    name.textContent = ad.host;
    const meta = document.createElement('div');
    meta.className = 'mp-public-meta';
    meta.textContent = mpModeLabel(ad.mode) + ' · ' + ad.players + '/' + ad.max;
    info.append(name, meta);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'on';
    btn.dataset.mpJoinRoom = ad.room;
    btn.textContent = 'Join';
    li.append(info, btn);
    ul.append(li);
  }
  mpPublicList.append(ul);
}

async function mpEnsureLobbyBoard() {
  if (mpLobbyBoard) {
    try {
      await mpLobbyBoard.ready;
      mpLobbyBoard._readyOk = true;
      mpSyncAdvertise();
    } catch {
      mpLobbyBoardError = 'failed';
    }
    mpRenderPublicList();
    return mpLobbyBoard;
  }
  mpLobbyBoardError = '';
  mpLobbyBoard = WT_MP_TRANSPORT.createLobbyBoard();
  mpLobbyBoard.onChange = () => mpRenderPublicList();
  mpLobbyBoard.onStatus = () => {};
  mpRenderPublicList();
  try {
    await mpLobbyBoard.ready;
    mpLobbyBoard._readyOk = true;
    mpSyncAdvertise();
  } catch {
    mpLobbyBoardError = 'failed';
  }
  mpRenderPublicList();
  return mpLobbyBoard;
}

function mpSetVisibility(isPublic) {
  mpUi.publicLobby = !!isPublic;
  for (const b of document.querySelectorAll('#mpVisibility button')) {
    const on = b.dataset.mpVis === (mpUi.publicLobby ? 'public' : 'private');
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  mpSyncAdvertise();
}

async function mpJoinPublicListing(room) {
  const code = WT_MP_TRANSPORT.normalizeRoomCode(room);
  if (!code) {
    mpSetStatus('That public game is no longer available.', 'error');
    return;
  }
  mpUi.action = 'guest';
  const inp = document.getElementById('mpRoomCode');
  if (inp) inp.value = WT_MP_TRANSPORT.formatRoomDisplay(code);
  mpShowPanels();
  const kind = WT_MP_TRANSPORT.lobbyBoardKind === 'loopback' ? 'loopback' : 'room';
  if (kind === 'loopback') mpUi.transport = 'loopback';
  else mpUi.transport = 'room';
  try {
    await mpRunConnect(kind, 'guest');
  } catch (err) {
    mpSetStatus(mpFriendlyMessage((err && err.message) || err).text || 'Could not connect.', 'error');
    MP.role = null;
    mpUi.linked = false;
    mpShowPanels();
  }
}

function mpClassDefs() {
  return window.WT_SKILLS_DEFAULT && WT_SKILLS_DEFAULT.classes;
}

function mpClassLabel(cid, subclass) {
  if (!cid) return 'Open slot';
  const defs = mpClassDefs();
  const pick = subclass && defs && defs[subclass] ? subclass : cid;
  const c = defs && defs[pick];
  return (c && c.name) || pick || cid;
}

function mpLobbyStatusText() {
  if (!MP.role || !mpUi.linked) return '';
  const roster = MP.role === 'host' ? lobbyRoster() : MP.lobby;
  const rows = roster || [];
  const connected = rows.filter(r => r.taken).length;
  if (MP.role === 'host') {
    if (connected <= 1) return 'Waiting for friends…';
    return connected + ' players connected';
  }
  if (MP.guestSlot >= 0) return 'Joined as Player ' + (MP.guestSlot + 1) + ' — waiting for host';
  return 'Connecting…';
}

function mpRefreshPlayers() {
  if (!mpPlayerList) return;
  mpPlayerList.replaceChildren();
  const roster = MP.role === 'host' ? lobbyRoster() : MP.lobby;
  const rows = roster || [];
  const connected = rows.filter(r => r.taken).length;
  if (mpPartyHint) {
    if (!MP.role || !mpUi.linked)
      mpPartyHint.textContent = 'Create or join a room — players appear here when connected.';
    else if (MP.role === 'host')
      mpPartyHint.textContent =
        connected <= 1 ? 'You are hosting. Friends appear here when they join.' : connected + ' in the party.';
    else mpPartyHint.textContent = 'You are in the party. The host starts the game.';
  }
  const pill = mpLobbyStatusText();
  if (pill && mpUi.linked) mpSetStatus(pill, MP.role === 'host' && connected <= 1 ? 'wait' : 'ok');
  if (MP.role === 'host' && mpUi.linked) mpSyncAdvertise();
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'mp-roster-empty';
    p.textContent = 'No one here yet.';
    mpPlayerList.append(p);
    return;
  }
  const ul = document.createElement('ul');
  ul.className = 'mp-roster';
  for (const r of rows) {
    const li = document.createElement('li');
    const who = mpClassLabel(r.cid, r.subclass);
    const n = r.slot + 1;
    if (MP.role === 'host' && r.slot === 0) li.textContent = 'Player 1 (host) — You';
    else if (MP.role === 'guest' && r.slot === MP.guestSlot) li.textContent = 'Player ' + n + ' — You (' + who + ')';
    else if (r.taken) li.textContent = 'Player ' + n + ' — ' + who;
    else li.textContent = 'Player ' + n + ' — Open';
    ul.append(li);
  }
  mpPlayerList.append(ul);
  if (typeof mpChatSyncChrome === 'function') mpChatSyncChrome();
}

function mpUpdateHints() {
  const host = mpUi.action === 'host';
  if (mpActionHint)
    mpActionHint.textContent = host
      ? 'You run the world; friends play as extra party members.'
      : 'Enter the host’s room code or paste their invite link.';
  if (mpRoomCodeHint) mpRoomCodeHint.textContent = 'Leave blank for a random code.';
  if (mpRoomCodeLabel) mpRoomCodeLabel.textContent = 'Room code or invite link';
}

function mpTransportOpts() {
  const ice = document.getElementById('mpIce')?.value || '';
  if (mpUi.transport === 'loopback') {
    const room = document.getElementById('mpRoomCode')?.value?.trim();
    const hub = WT_MP_TRANSPORT.normalizeRoomCode(room) || room || 'test';
    return { hubId: hub };
  }
  if (mpUi.transport === 'sdp') return { iceServers: ice };
  if (MP.role === 'host') {
    const custom = document.getElementById('mpHostCodeOpt')?.value?.trim();
    return { room: custom || undefined };
  }
  const joinRaw = document.getElementById('mpRoomCode')?.value || '';
  const room = WT_MP_TRANSPORT.parseJoinFromInput(joinRaw);
  return { room };
}

function mpShowPanels() {
  const guest = mpUi.action === 'guest';
  const host = mpUi.action === 'host';
  if (mpHostPanel) mpHostPanel.hidden = guest;
  if (mpJoinPanel) mpJoinPanel.hidden = !guest;
  if (mpGuestSlotRow) mpGuestSlotRow.hidden = !guest;
  if (mpStartBtn) mpStartBtn.hidden = guest;
  if (mpSdpHost) mpSdpHost.hidden = mpUi.transport !== 'sdp' || !host;
  if (mpSdpGuest) mpSdpGuest.hidden = mpUi.transport !== 'sdp' || host;
  if (mpHostCreate) mpHostCreate.hidden = host && mpUi.linked && mpUi.transport === 'room';
  if (mpRoomLive) mpRoomLive.hidden = !(host && mpUi.linked && mpUi.transport === 'room');
  if (mpHostBefore) mpHostBefore.hidden = host && mpUi.linked && mpUi.transport === 'room';
  if (mpPublicWrap) mpPublicWrap.hidden = !!(mpUi.linked && MP.role);
  if (mpSection) {
    mpSection.dataset.mpAction = mpUi.action;
    mpSection.dataset.mpTransport = mpUi.transport;
  }
  for (const b of document.querySelectorAll('#mpAction button')) {
    const on = b.dataset.mpAction === mpUi.action;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  }
  mpUpdateHints();
}

function menuScreenMp(screen) {
  menu.dataset.screen = screen;
  menu.scrollTop = 0;
  menu.querySelector('.screen-label').textContent =
    screen === 'multiplayer' ? 'Multiplayer' : screen === 'home' ? 'Main menu' : 'Game mode';
  playButton.hidden = versionButton.hidden = creditsButton.hidden = screen !== 'home';
  diffButton.hidden = screen !== 'home' || !diffKnown;
  menuModes.hidden = screen !== 'modes';
  menuBack.hidden = screen === 'home';
  partySetup.hidden = screen !== 'party';
  if (mpSection) mpSection.hidden = screen !== 'multiplayer';
  if (screen === 'multiplayer') {
    mpShowPanels();
    mpRefreshPlayers();
    mpEnsureLobbyBoard();
  }
}

function mpOpenFromMenu(prefillJoin) {
  menuScreenMp('multiplayer');
  mpUi.linked = false;
  mpSetStatus('');
  if (prefillJoin) {
    mpUi.action = 'guest';
    const inp = document.getElementById('mpRoomCode');
    if (inp) inp.value = prefillJoin;
  }
  mpShowPanels();
  mpRefreshPlayers();
  mpEnsureLobbyBoard();
}

document.getElementById('openMultiplayer')?.addEventListener('click', () => {
  const join = new URLSearchParams(location.search).get('join');
  mpOpenFromMenu(join || '');
});

document.getElementById('mpGuestSlot')?.addEventListener('change', () => {
  if (MP.role !== 'guest' || !MP.transport || MP.running) return;
  mpGuestRequestSlot(mpGuestSlotPick());
});

for (const b of document.querySelectorAll('#mpAction button')) {
  b.addEventListener('click', () => {
    if (mpUi.linked && MP.transport) return;
    mpUi.action = b.dataset.mpAction;
    mpShowPanels();
  });
}

document.getElementById('mpModePick')?.addEventListener('change', e => {
  mpUi.mpMode = /** @type {HTMLSelectElement} */ (e.target).value;
  MP.mode = mpUi.mpMode;
  mpSyncAdvertise();
});

for (const b of document.querySelectorAll('#mpVisibility button')) {
  b.addEventListener('click', () => {
    mpSetVisibility(b.dataset.mpVis !== 'private');
  });
}

mpPublicList?.addEventListener('click', e => {
  const t = e.target;
  const el = t instanceof Element ? t : t && t.parentElement;
  const btn = el && el.closest ? el.closest('[data-mp-join-room]') : null;
  if (!btn || mpUi.linked) return;
  mpJoinPublicListing(btn.dataset.mpJoinRoom);
});

document.getElementById('mpUseManual')?.addEventListener('click', () => {
  mpUi.manual = true;
  mpUi.transport = 'sdp';
  mpShowPanels();
  const fb = document.getElementById('mpFallback');
  if (fb) fb.open = true;
  mpSetStatus('Copy-paste linking — follow the steps below.', 'ok');
});

async function mpRunConnect(kind, role) {
  MP.role = role;
  MP.mode = mpUi.mpMode;
  MP.onStatus = s => {
    mpSetStatus(s, 'raw');
    if (MP.role === 'host' && mpUi.transport === 'room' && /room /i.test(s)) mpRefreshPlayers();
  };
  MP.onPeersChanged = () => {
    mpUi.linked = true;
    mpRefreshPlayers();
    mpSyncAdvertise();
  };
  mpSetStatus('Connecting…', 'wait');
  const opts = mpTransportOpts();
  if (kind === 'room' && MP.role === 'host' && !opts.room) opts.room = undefined;
  const extra = await mpConnectTransport(kind, opts);
  if (kind === 'room' && MP.role === 'host' && MP.transport?.getRoomCode) {
    const code = MP.transport.getRoomCode() || extra;
    mpDisplayRoomCode(code);
  }
  if (MP.role === 'guest') {
    if (kind === 'sdp') mpQueueGuestHello();
    else mpBeginGuestHello();
  }
  mpUi.linked = true;
  mpShowPanels();
  mpRefreshPlayers();
  mpSyncAdvertise();
  if (typeof mpChatSyncChrome === 'function') mpChatSyncChrome();
  if (MP.role === 'host' && (kind === 'room' || kind === 'loopback')) mpSetStatus('Waiting for friends…', 'wait');
  else if (MP.role === 'guest') mpSetStatus('Joined — waiting for the host to start.', 'ok');
}

document.getElementById('mpHostCreate')?.addEventListener('click', async () => {
  if (mpUi.transport === 'sdp') return;
  mpUi.transport = 'room';
  try {
    await mpRunConnect('room', 'host');
  } catch (err) {
    mpSetStatus(mpFriendlyMessage(err.message || err).text || 'Could not connect.', 'error');
    MP.role = null;
    mpUi.linked = false;
    mpShowPanels();
  }
});

document.getElementById('mpConnect')?.addEventListener('click', async () => {
  const kind = mpUi.transport === 'sdp' ? 'sdp' : 'room';
  if (kind === 'room') {
    const code = WT_MP_TRANSPORT.parseJoinFromInput(document.getElementById('mpRoomCode')?.value);
    if (!code) {
      mpSetStatus('Enter a room code or invite link.', 'error');
      return;
    }
  }
  try {
    await mpRunConnect(kind, 'guest');
    if (kind === 'sdp') {
      mpSetStatus('Paste the host’s invite code below.', 'ok');
    }
  } catch (err) {
    mpSetStatus(mpFriendlyMessage(err.message || err).text || 'Could not connect.', 'error');
    MP.role = null;
    mpUi.linked = false;
  }
});

document.getElementById('mpGenOffer')?.addEventListener('click', async () => {
  if (!MP.transport || MP.transport.kind !== 'sdp') {
    try {
      await mpRunConnect('sdp', 'host');
    } catch (e) {
      mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
      return;
    }
  }
  const t = MP.transport;
  if (!t?.createOfferCode) return;
  try {
    const { code } = await t.createOfferCode('guest');
    if (mpOfferOut) mpOfferOut.value = code;
    mpSetStatus('Invite code ready — copy and send it.', 'ok');
  } catch (e) {
    mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
  }
});

document.getElementById('mpApplyAnswer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || !mpAnswerIn?.value?.trim()) {
    mpSetStatus('Paste your friend’s reply code first.', 'error');
    return;
  }
  try {
    const peers = [...MP.peers.keys()].filter(k => k.startsWith('guest'));
    const id = peers[peers.length - 1] || 'guest-0';
    await t.applyGuestAnswer(id, mpAnswerIn.value.trim());
    mpSetStatus('Friend linked.', 'ok');
    mpRefreshPlayers();
  } catch (e) {
    mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
  }
});

document.getElementById('mpFinishOffer')?.addEventListener('click', async () => {
  if (!MP.transport || MP.transport.kind !== 'sdp') {
    try {
      await mpRunConnect('sdp', 'guest');
    } catch (e) {
      mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
      return;
    }
  }
  const t = MP.transport;
  if (!t || !mpOfferIn?.value?.trim()) {
    mpSetStatus('Paste the host’s invite code first.', 'error');
    return;
  }
  try {
    const ans = await t.finishGuestOffer(mpOfferIn.value.trim());
    if (mpAnswerOut) mpAnswerOut.value = ans;
    mpBeginGuestHello();
    mpSetStatus('Copy your reply and send it to the host.', 'ok');
  } catch (e) {
    mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
  }
});

document.getElementById('mpCopyRoom')?.addEventListener('click', () => {
  const v = mpRoomCodeDisplay?.textContent || MP.transport?.getRoomCode?.();
  mpCopyText(v, document.getElementById('mpCopyRoom'));
});
document.getElementById('mpCopyInvite')?.addEventListener('click', () => {
  const code = mpRoomCodeDisplay?.textContent || MP.transport?.getRoomCode?.();
  mpCopyText(mpInviteUrl(code), document.getElementById('mpCopyInvite'));
});
document.getElementById('mpCopyOffer')?.addEventListener('click', () => {
  mpCopyText(mpOfferOut?.value, document.getElementById('mpCopyOffer'));
});
document.getElementById('mpCopyAnswer')?.addEventListener('click', () => {
  mpCopyText(mpAnswerOut?.value, document.getElementById('mpCopyAnswer'));
});

document.getElementById('mpStart')?.addEventListener('click', () => {
  if (MP.role === 'host') startMpHostGame();
});

document.getElementById('mpLeave')?.addEventListener('click', () => {
  mpLeaveLobby();
  playButton.focus();
});

const mpBack = document.getElementById('mpBack');
mpBack?.addEventListener('click', () => {
  menuBack.click();
});

function drawMpConnHud() {
  if (typeof MP === 'undefined' || !MP.role || state !== 'play') return;
  ctx.textAlign = 'center';
  ctx.font = uiText(13, true);
  ctx.fillStyle = MP.hostDropped ? '#e3b3ad' : UI.paper;
  const lab = MP.hostDropped ? 'Disconnected from host' : mpHudLabel();
  ctx.fillText(lab, VW / 2, 20);
  ctx.textAlign = 'left';
}

if (window.WT_MP) {
  Object.assign(window.WT_MP, {
    mpEnsureLobbyBoard,
    mpSyncAdvertise,
    mpStopAdvertising,
    mpJoinPublicListing,
    mpRenderPublicList,
    mpHostListing,
    mpShouldAdvertise,
    mpSetVisibility,
    mpModeLabel,
  });
}
