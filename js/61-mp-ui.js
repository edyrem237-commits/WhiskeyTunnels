// Multiplayer lobby UI (main menu) — host / join with three transport modes.

const mpUi = {
  screen: 'home',
  action: 'host',
  transport: 'room',
  mpMode: 'waves',
};

function mpUiGuestLook() {
  const i = mpGuestSlotPick();
  return partySlots[i] ? { ...partySlots[i] } : null;
}

function mpGuestSlotPick() {
  const el = document.getElementById('mpGuestSlot');
  return el ? el.value | 0 : 1;
}

function mpUiReset() {
  mpUi.screen = 'home';
  MP.role = null;
  MP.onStatus = null;
  MP.onPeersChanged = null;
  if (mpSection) mpSection.hidden = true;
  menuScreen(menu.dataset.screen === 'multiplayer' ? 'home' : menu.dataset.screen || 'home');
}

const mpSection = document.getElementById('mpLobby');
const mpStatus = document.getElementById('mpStatus');
const mpPlayerList = document.getElementById('mpPlayers');
const mpRoomRow = document.getElementById('mpRoomRow');
const mpPeerGuestRow = document.getElementById('mpPeerGuestRow');
const mpPeerHostRow = document.getElementById('mpPeerHostRow');
const mpGuestSlotRow = document.getElementById('mpGuestSlotRow');
const mpStartBtn = document.getElementById('mpStart');
const mpSdpHost = document.getElementById('mpSdpHost');
const mpSdpGuest = document.getElementById('mpSdpGuest');
const mpOfferOut = document.getElementById('mpOfferCode');
const mpAnswerIn = document.getElementById('mpAnswerCode');
const mpOfferIn = document.getElementById('mpGuestOffer');
const mpAnswerOut = document.getElementById('mpGuestAnswer');

function mpSetStatus(t, kind) {
  if (!mpStatus) return;
  const s = t || '';
  mpStatus.textContent = s;
  mpStatus.classList.remove('mp-status-error', 'mp-status-ok');
  if (!s) return;
  if (kind === 'error' || /fail|error|not found|denied|timeout/i.test(s)) mpStatus.classList.add('mp-status-error');
  else if (kind === 'ok' || /^connected|linked|ready/i.test(s)) mpStatus.classList.add('mp-status-ok');
}

function mpRefreshPlayers() {
  if (!mpPlayerList) return;
  mpPlayerList.replaceChildren();
  const roster = MP.role === 'host' ? lobbyRoster() : MP.lobby;
  const rows = roster || [];
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'mp-roster-empty';
    p.textContent = 'Connect to see party slots. Guests appear here once linked.';
    mpPlayerList.append(p);
    return;
  }
  const ul = document.createElement('ul');
  ul.className = 'mp-roster';
  for (const r of rows) {
    const li = document.createElement('li');
    const who = r.cid || 'open';
    const state = r.taken ? 'connected' : 'waiting';
    li.textContent = 'Slot ' + (r.slot + 1) + ' · ' + who + ' · ' + state;
    ul.append(li);
  }
  mpPlayerList.append(ul);
}

function mpTransportOpts() {
  const ice = document.getElementById('mpIce')?.value || '';
  const room = document.getElementById('mpRoomCode')?.value?.trim();
  const pass = document.getElementById('mpRoomPass')?.value || '';
  const peerId = document.getElementById('mpPeerId')?.value?.trim();
  if (mpUi.transport === 'loopback') return { hubId: room || 'test' };
  if (mpUi.transport === 'sdp') return { iceServers: ice };
  if (mpUi.transport === 'peer') return { peerId };
  return { room, password: pass };
}

function mpShowTransportPanels() {
  const t = mpUi.transport;
  const guest = mpUi.action === 'guest';
  const host = mpUi.action === 'host';
  if (mpRoomRow) mpRoomRow.hidden = t !== 'room';
  if (mpPeerGuestRow) mpPeerGuestRow.hidden = t !== 'peer' || !guest;
  if (mpPeerHostRow) mpPeerHostRow.hidden = t !== 'peer' || !host;
  if (mpSdpHost) mpSdpHost.hidden = t !== 'sdp' || !host;
  if (mpSdpGuest) mpSdpGuest.hidden = t !== 'sdp' || !guest;
  if (mpGuestSlotRow) mpGuestSlotRow.hidden = !guest;
  if (mpStartBtn) mpStartBtn.hidden = guest;
  if (mpSection) {
    mpSection.dataset.mpAction = mpUi.action;
    mpSection.dataset.mpTransport = t;
  }
}

function menuScreenMp(screen) {
  menu.dataset.screen = screen;
  menu.scrollTop = 0;
  menu.querySelector('.screen-label').textContent =
    screen === 'multiplayer' ? 'Multiplayer' : screen === 'home' ? 'Main menu' : 'Game mode';
  playButton.hidden = versionButton.hidden = screen !== 'home';
  menuModes.hidden = screen !== 'modes';
  menuBack.hidden = screen === 'home';
  partySetup.hidden = screen !== 'party';
  if (mpSection) mpSection.hidden = screen !== 'multiplayer';
  if (screen === 'multiplayer') {
    mpShowTransportPanels();
    mpRefreshPlayers();
  }
}

document.getElementById('openMultiplayer')?.addEventListener('click', () => {
  menuScreenMp('multiplayer');
  mpSetStatus('');
  mpRefreshPlayers();
});

for (const b of document.querySelectorAll('#mpTransport button')) {
  b.addEventListener('click', () => {
    mpUi.transport = b.dataset.mpTransport;
    for (const x of document.querySelectorAll('#mpTransport button')) {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    }
    mpShowTransportPanels();
  });
}

for (const b of document.querySelectorAll('#mpAction button')) {
  b.addEventListener('click', () => {
    mpUi.action = b.dataset.mpAction;
    for (const x of document.querySelectorAll('#mpAction button')) {
      x.classList.toggle('on', x === b);
    }
    mpShowTransportPanels();
  });
}

document.getElementById('mpModePick')?.addEventListener('change', e => {
  mpUi.mpMode = /** @type {HTMLSelectElement} */ (e.target).value;
  MP.mode = mpUi.mpMode;
});

document.getElementById('mpConnect')?.addEventListener('click', async () => {
  const kind = mpUi.transport;
  MP.role = mpUi.action === 'host' ? 'host' : 'guest';
  MP.mode = mpUi.mpMode;
  MP.onStatus = mpSetStatus;
  MP.onPeersChanged = mpRefreshPlayers;
  mpSetStatus('Connecting…');
  try {
    const opts = mpTransportOpts();
    if (kind === 'room' && MP.role === 'host' && !opts.room) opts.room = undefined;
    const extra = await mpConnectTransport(kind, opts);
    if (kind === 'room' && MP.role === 'host' && MP.transport?.getRoomCode) {
      const code = MP.transport.getRoomCode() || extra;
      const inp = document.getElementById('mpRoomCode');
      if (inp && code) inp.value = code;
    }
    if (kind === 'peer' && MP.role === 'host' && MP.transport?.getPeerId) {
      const pid = MP.transport.getPeerId() || extra;
      const inp = document.getElementById('mpPeerShare');
      if (inp) inp.value = pid || '';
    }
    if (MP.role === 'guest')
      MP.transport.send('host', { t: 'hello', name: 'guest', look: mpUiGuestLook(), slot: mpGuestSlotPick() });
    mpRefreshPlayers();
    mpSetStatus('Connected', 'ok');
  } catch (err) {
    mpSetStatus(String(err.message || err), 'error');
    MP.role = null;
  }
});

document.getElementById('mpGenOffer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || t.kind !== 'sdp' || !t.createOfferCode) return;
  try {
    const { code } = await t.createOfferCode('guest');
    if (mpOfferOut) mpOfferOut.value = code;
    mpSetStatus('Offer code ready — share with guest');
  } catch (e) {
    mpSetStatus(String(e.message || e));
  }
});

document.getElementById('mpApplyAnswer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || !mpAnswerIn?.value?.trim()) return;
  try {
    const peers = [...MP.peers.keys()].filter(k => k.startsWith('guest'));
    const id = peers[peers.length - 1] || 'guest-0';
    await t.applyGuestAnswer(id, mpAnswerIn.value.trim());
    mpSetStatus('Guest linked');
    mpRefreshPlayers();
  } catch (e) {
    mpSetStatus(String(e.message || e));
  }
});

document.getElementById('mpFinishOffer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || !mpOfferIn?.value?.trim()) return;
  try {
    const ans = await t.finishGuestOffer(mpOfferIn.value.trim());
    if (mpAnswerOut) mpAnswerOut.value = ans;
    mpSetStatus('Send answer code to host');
  } catch (e) {
    mpSetStatus(String(e.message || e));
  }
});

document.getElementById('mpCopyOffer')?.addEventListener('click', () => mpOfferOut?.select());
document.getElementById('mpCopyAnswer')?.addEventListener('click', () => mpAnswerOut?.select());

document.getElementById('mpStart')?.addEventListener('click', () => {
  if (MP.role === 'host') startMpHostGame();
});

document.getElementById('mpLeave')?.addEventListener('click', () => {
  mpLeaveLobby();
  menuScreenMp('home');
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
  const lab = MP.hostDropped ? 'HOST DISCONNECTED' : mpHudLabel();
  ctx.fillText(lab, VW / 2, 20);
  ctx.textAlign = 'left';
}
