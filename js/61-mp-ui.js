// Multiplayer lobby UI (main menu) — host / join with three transport modes.

const mpUi = {
  screen: 'home',
  action: 'host',
  transport: 'room',
  mpMode: 'waves',
  linked: false,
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
  mpUi.linked = false;
  MP.role = null;
  MP.onStatus = null;
  MP.onPeersChanged = null;
  if (typeof menuScreenMp === 'function') menuScreenMp('home');
  else {
    if (mpSection) mpSection.hidden = true;
    menuScreen('home');
  }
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
const mpSteps = document.getElementById('mpSteps');
const mpConnectBtn = document.getElementById('mpConnect');
const mpActionHint = document.getElementById('mpActionHint');
const mpPartyHint = document.getElementById('mpPartyHint');
const mpRoomCodeHint = document.getElementById('mpRoomCodeHint');
const mpRoomCodeLabel = document.getElementById('mpRoomCodeLabel');

/** Turn transport/engine status into short player language. */
function mpFriendlyMessage(raw) {
  const s = String(raw || '').trim();
  if (!s) return { text: '', kind: '' };
  const low = s.toLowerCase();
  if (low.startsWith('loopback')) return { text: s, kind: 'ok' };
  if (/connecting|loading|joining|waiting/.test(low))
    return { text: 'Connecting… this can take up to 30 seconds.', kind: 'wait' };
  if (low.includes('data channel open')) return { text: 'Friend linked successfully.', kind: 'ok' };
  if (low.startsWith('room ')) return { text: 'Room ready! Code: ' + s.slice(5) + ' — copy and share it.', kind: 'ok' };
  if (low.startsWith('joined room'))
    return { text: 'Joined the room. Wait for the host to start the game.', kind: 'ok' };
  if (low.startsWith('peer id'))
    return { text: 'Your join link is ready — copy the ID and send it to friends.', kind: 'ok' };
  if (low.includes('peerjs') || low.includes('trystero')) return { text: 'Loading connection tools…', kind: 'wait' };
  if (low.includes('sdp host'))
    return { text: 'Ready for copy-paste linking. Create an invite code for each friend.', kind: 'ok' };
  if (low.includes('sdp guest')) return { text: 'Paste the host’s invite code, then create your reply.', kind: 'ok' };
  if (low.includes('disconnected')) return { text: 'Disconnected from the lobby.', kind: 'error' };
  if (low.includes('no loopback host'))
    return { text: 'Could not find a host to join. Ask them to open the room first.', kind: 'error' };
  if (low.includes('timeout') || low.includes('timed out'))
    return { text: 'Timed out. Check your network or try copy-paste codes instead.', kind: 'error' };
  if (low.includes('not found') || low.includes('invalid'))
    return { text: 'That code or ID was not recognized. Double-check what the host sent.', kind: 'error' };
  if (low.includes('permission') || low.includes('denied'))
    return { text: 'The browser blocked the connection. Try another browser or copy-paste mode.', kind: 'error' };
  if (/^error|failed|unable/.test(low))
    return { text: 'Could not connect. Try Quick room code, or copy-paste codes as a backup.', kind: 'error' };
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
  mpStatus.classList.remove('mp-status-error', 'mp-status-ok', 'mp-status-wait');
  if (!s) return;
  if (k === 'error' || /fail|error|not found|denied|timeout|could not|blocked/i.test(s))
    mpStatus.classList.add('mp-status-error');
  else if (k === 'wait' || s.includes('…') || /connecting|loading|wait for/i.test(s))
    mpStatus.classList.add('mp-status-wait');
  else if (k === 'ok' || /ready|linked|joined|room ready|success|copied/i.test(s))
    mpStatus.classList.add('mp-status-ok');
}

async function mpCopyText(text, btn) {
  const t = String(text || '').trim();
  if (!t) {
    mpSetStatus('Nothing to copy yet — complete the previous step first.', 'error');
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
  if (ok) mpSetStatus('Copied! Paste it in chat or text for your friend.', 'ok');
  else mpSetStatus('Could not copy automatically — use Select all and copy manually.', 'error');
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

function mpRefreshPlayers() {
  if (!mpPlayerList) return;
  mpPlayerList.replaceChildren();
  const roster = MP.role === 'host' ? lobbyRoster() : MP.lobby;
  const rows = roster || [];
  const connected = rows.filter(r => r.taken).length;
  if (mpPartyHint) {
    if (!MP.role || !mpUi.linked) mpPartyHint.textContent = 'Connect first — players appear here when linked.';
    else if (MP.role === 'host')
      mpPartyHint.textContent =
        connected <= 1
          ? 'You are hosting. Friends show up here after they join.'
          : connected + ' players in the lobby. Start when everyone is ready.';
    else mpPartyHint.textContent = 'You are in the party. The host starts the game for everyone.';
  }
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'mp-roster-empty';
    p.textContent = 'Press the connect button on the left, then your party list fills in here.';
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
    else if (r.taken) li.textContent = 'Player ' + n + ' — ' + who + ' (connected)';
    else li.textContent = 'Player ' + n + ' — Open (waiting for friend)';
    ul.append(li);
  }
  mpPlayerList.append(ul);
}

function mpGuideSteps() {
  const host = mpUi.action === 'host';
  const guest = !host;
  const t = mpUi.transport;
  const linked = mpUi.linked || !!MP.transport;
  if (t === 'room' && host) {
    if (!linked)
      return [
        'Pick Zombie Waves or Dungeons.',
        'Optional: type a room name, or leave blank for a random code.',
        'Press Create room — your code appears above.',
        'Copy the code and send it to friends (chat, text, voice).',
        'When friends show as connected on the right, press Start game for everyone.',
      ];
    return [
      'Share the room code with anyone who has not joined yet.',
      'Friends join with Join a game and the same code.',
      'Press Start game for everyone when you are ready.',
    ];
  }
  if (t === 'room' && guest)
    return [
      'Enter the room code the host sent you.',
      'Pick which party member you will play.',
      'Press Join room and wait for the host to start.',
    ];
  if (t === 'peer' && host)
    return linked
      ? ['Copy your join link ID and send it to friends.', 'Start the game when they appear in the party list.']
      : [
          'Press Get my join link below.',
          'Copy the ID that appears and send it to friends.',
          'They choose Direct join link, paste your ID, and press Join.',
        ];
  if (t === 'peer' && guest) return ['Paste the host’s join link ID.', 'Pick your party member and press Join room.'];
  if (t === 'sdp' && host)
    return linked
      ? [
          'Press Create invite code and copy it to your friend.',
          'When they send back a reply code, paste it and press Link friend.',
          'Repeat for each friend, then start the game.',
        ]
      : [
          'Press Prepare copy-paste link first.',
          'Create invite code → copy to friend.',
          'Friend sends reply code back → you paste it and press Link friend.',
        ];
  if (t === 'sdp' && guest)
    return [
      'Paste the host’s invite code.',
      'Press Create your reply code and copy it back to the host.',
      'Wait for the host to link you, then wait for them to start the game.',
    ];
  return [];
}

function mpRenderGuide() {
  if (!mpSteps) return;
  mpSteps.replaceChildren();
  for (const line of mpGuideSteps()) {
    const li = document.createElement('li');
    li.textContent = line;
    mpSteps.append(li);
  }
}

function mpConnectLabel() {
  const host = mpUi.action === 'host';
  if (mpUi.transport === 'room') return host ? 'Create room' : 'Join room';
  if (mpUi.transport === 'peer') return host ? 'Get my join link' : 'Join with link ID';
  return host ? 'Prepare copy-paste link' : 'Join with codes';
}

function mpUpdateHints() {
  const host = mpUi.action === 'host';
  if (mpActionHint)
    mpActionHint.textContent = host
      ? 'You run the world; friends play as extra party members. No separate server needed.'
      : 'You play one party member in the host’s game. Ask them for a room code or join link.';
  if (mpRoomCodeHint)
    mpRoomCodeHint.textContent = host
      ? 'Leave blank for a random code, or type a short name friends will type in.'
      : 'Type exactly what the host sent — capitals usually do not matter.';
  if (mpRoomCodeLabel) mpRoomCodeLabel.textContent = host ? 'Room name or code' : 'Room code from host';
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
  mpUpdateHints();
  if (mpConnectBtn) mpConnectBtn.textContent = mpConnectLabel();
  mpRenderGuide();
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
  mpUi.linked = false;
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
      x.setAttribute('aria-pressed', String(x === b));
    }
    mpShowTransportPanels();
  });
}

document.getElementById('mpModePick')?.addEventListener('change', e => {
  mpUi.mpMode = /** @type {HTMLSelectElement} */ (e.target).value;
  MP.mode = mpUi.mpMode;
  mpRenderGuide();
});

document.getElementById('mpConnect')?.addEventListener('click', async () => {
  const kind = mpUi.transport;
  MP.role = mpUi.action === 'host' ? 'host' : 'guest';
  MP.mode = mpUi.mpMode;
  MP.onStatus = s => mpSetStatus(s, 'raw');
  MP.onPeersChanged = () => {
    mpUi.linked = true;
    mpRefreshPlayers();
    mpRenderGuide();
  };
  mpSetStatus('Connecting… give it a few seconds.', 'wait');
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
    if (MP.role === 'guest') {
      if (kind === 'sdp') mpQueueGuestHello();
      else mpBeginGuestHello();
    }
    mpUi.linked = true;
    mpRefreshPlayers();
    mpRenderGuide();
    if (MP.role === 'host' && kind === 'room')
      mpSetStatus('Room is live! Copy the code and share it, then start when friends join.', 'ok');
    else if (MP.role === 'guest') mpSetStatus('You are in the party. Wait for the host to start the game.', 'ok');
    else mpSetStatus('Connected! Follow the steps on the left.', 'ok');
  } catch (err) {
    mpSetStatus(mpFriendlyMessage(err.message || err).text || 'Could not connect.', 'error');
    MP.role = null;
    mpUi.linked = false;
  }
});

document.getElementById('mpGenOffer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || t.kind !== 'sdp' || !t.createOfferCode) return;
  try {
    const { code } = await t.createOfferCode('guest');
    if (mpOfferOut) mpOfferOut.value = code;
    mpSetStatus('Invite code ready — press Copy invite code and send it to your friend.', 'ok');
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
    mpSetStatus('Friend linked! They should appear in the party list.', 'ok');
    mpRefreshPlayers();
  } catch (e) {
    mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
  }
});

document.getElementById('mpFinishOffer')?.addEventListener('click', async () => {
  const t = MP.transport;
  if (!t || !mpOfferIn?.value?.trim()) {
    mpSetStatus('Paste the host’s invite code first.', 'error');
    return;
  }
  try {
    const ans = await t.finishGuestOffer(mpOfferIn.value.trim());
    if (mpAnswerOut) mpAnswerOut.value = ans;
    mpBeginGuestHello();
    mpSetStatus('Copy your reply code and send it back to the host.', 'ok');
  } catch (e) {
    mpSetStatus(mpFriendlyMessage(e.message || e).text, 'error');
  }
});

document.getElementById('mpCopyRoom')?.addEventListener('click', () => {
  const v = document.getElementById('mpRoomCode')?.value;
  mpCopyText(v, document.getElementById('mpCopyRoom'));
});
document.getElementById('mpCopyPeer')?.addEventListener('click', () => {
  mpCopyText(document.getElementById('mpPeerShare')?.value, document.getElementById('mpCopyPeer'));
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
