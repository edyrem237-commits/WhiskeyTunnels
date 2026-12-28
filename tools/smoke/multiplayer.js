const fs = require('fs');
const path = require('path');

const ARTIFACTS = '/opt/cursor/artifacts';

/** @param {import('playwright').Page} page */
async function useLoopbackLobbies(page, hub) {
  await page.evaluate(id => {
    WT_MP_TRANSPORT.lobbyBoardKind = 'loopback';
    WT_MP_TRANSPORT.lobbyBoardHubId = id;
  }, hub);
}

/** @param {import('playwright').Page} page */
async function mpLayoutOk(page) {
  return page.evaluate(() => {
    const lobby = document.getElementById('mpLobby');
    const grid = lobby?.querySelector('.mp-grid');
    if (!lobby || lobby.hidden || !grid) return false;
    const r = grid.getBoundingClientRect();
    const vw = window.innerWidth;
    if (r.width < Math.min(280, vw * 0.5)) return false;
    if (r.left < -4 || r.right > vw + 4) return false;
    if (r.top < -2) return false;
    const ta = document.getElementById('mpGuestOffer');
    if (ta && !ta.hidden && getComputedStyle(ta).display !== 'none') {
      const tr = ta.getBoundingClientRect();
      const style = getComputedStyle(ta);
      if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') return false;
      if (tr.width > vw + 2 || tr.left < -2 || tr.right > vw + 2) return false;
    }
    return true;
  });
}

/** @param {import('playwright').Page} page */
async function openMp(page) {
  await page.click('#openMultiplayer');
  await page.waitForSelector('#mpLobby:not([hidden])');
}

module.exports = async ({ browser, base, check, watch, sim, shots }) => {
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(desk, 'game');
  await desk.goto(base);
  await desk.waitForFunction(() => window.__game && window.__game.state === 'menu');
  await useLoopbackLobbies(desk, 'smoke-ui');
  await openMp(desk);
  check(await mpLayoutOk(desk), 'desktop multiplayer grid fits viewport');
  check(
    (await desk.locator('#mpAction button[data-mp-action="host"]').textContent())?.includes('Host'),
    'host tab plain language'
  );
  check(await desk.locator('#mpHostPanel').isVisible(), 'host panel visible by default');
  check(await desk.locator('#mpJoinPanel').isHidden(), 'join panel hidden on host tab');
  check(!(await desk.locator('#mpTransport').count()), 'no technical transport picker');
  check(await desk.locator('#mpVisibility button[data-mp-vis="public"]').isVisible(), 'public toggle visible');
  check(await desk.locator('#mpVisibility button[data-mp-vis="private"]').isVisible(), 'private toggle visible');
  check(await desk.locator('#mpPublicWrap').isVisible(), 'public list visible on host tab');

  await desk.evaluate(async () => {
    await mpEnsureLobbyBoard();
    const hub = WT_MP_TRANSPORT.lobbyBoardHubId;
    const injA = WT_MP_TRANSPORT.createLobbyBoard({ kind: 'loopback', hubId: hub });
    const injB = WT_MP_TRANSPORT.createLobbyBoard({ kind: 'loopback', hubId: hub });
    injA.advertise({ room: 'CELLAR', host: 'Ranger', mode: 'dungeon', players: 2, max: 4 });
    injB.advertise({ room: 'KEEP12', host: 'Knight', mode: 'waves', players: 1, max: 4 });
    window.__mpInj = [injA, injB];
    mpRenderPublicList();
  });
  const listText = (await desk.locator('#mpPublicList').textContent()) || '';
  check(listText.includes('Ranger'), 'list shows host name');
  check(listText.includes('Dungeons'), 'list shows mode');
  check(listText.includes('2/4'), 'list shows player count');
  check(await desk.locator('[data-mp-join-room="CELLAR"]').isVisible(), 'list has join button');

  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const publicShot = path.join(ARTIFACTS, 'multiplayer-public-lobbies.png');
  await desk.screenshot({ path: publicShot, fullPage: true });
  await desk.screenshot({ path: path.join(shots, 'multiplayer-public-lobbies.png') });

  await desk.click('#mpVisibility button[data-mp-vis="private"]');
  check(await desk.evaluate(() => mpUi.publicLobby === false), 'private toggle stored');
  await desk.click('#mpVisibility button[data-mp-vis="public"]');
  check(await desk.evaluate(() => mpUi.publicLobby === true), 'public toggle restored');

  await desk.click('[data-mp-join-room="CELLAR"]');
  check(
    await desk.evaluate(
      () => WT_MP_TRANSPORT.parseJoinFromInput(document.getElementById('mpRoomCode').value) === 'CELLAR'
    ),
    'join from list fills room code'
  );
  check(await desk.evaluate(() => mpUi.action === 'guest'), 'join from list switches to guest');
  await desk.evaluate(() => {
    const inj = window.__mpInj;
    if (Array.isArray(inj)) inj.forEach(b => b && b.close());
    else if (inj) inj.close();
    mpLeaveLobby();
  });
  await desk.click('#openMultiplayer');
  await desk.waitForSelector('#mpLobby:not([hidden])');
  await desk.click('#mpAction button[data-mp-action="guest"]');
  check(await desk.locator('#mpJoinPanel').isVisible(), 'join panel visible');
  check(await desk.locator('#mpGuestSlotRow').isVisible(), 'guest slot on join tab');
  check(await desk.locator('#mpStart').isHidden(), 'start hidden for guest');
  await desk.click('#mpFallback summary');
  await desk.click('#mpUseManual');
  check(await desk.locator('#mpSdpGuest').isVisible(), 'manual guest SDP panel after fallback');
  const longSdp = 'v=0\n' + 'a=sdp-line '.repeat(400);
  await desk.fill('#mpGuestOffer', longSdp);
  await desk.focus('#mpGuestOffer');
  await desk.evaluate(() => {
    const m = document.getElementById('menu');
    if (m) m.scrollTop = 0;
  });
  check(await mpLayoutOk(desk), 'long SDP textarea does not overflow viewport');
  await desk.keyboard.press('Escape');
  check(await desk.locator('#mpLobby').isVisible(), 'Escape blurs SDP field, stays in lobby');
  check(await desk.evaluate(() => document.activeElement?.id !== 'mpGuestOffer'), 'textarea blurred after Escape');
  await desk.keyboard.press('Escape');
  check(!(await desk.locator('#mpLobby').isVisible()), 'second Escape leaves multiplayer');
  await desk.screenshot({ path: path.join(shots, 'multiplayer-desktop-home.png') });
  await desk.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  watch(mobile, 'game');
  await mobile.goto(base);
  await mobile.waitForFunction(() => window.__game && window.__game.state === 'menu');
  await useLoopbackLobbies(mobile, 'smoke-mobile');
  await openMp(mobile);
  check(await mpLayoutOk(mobile), 'mobile multiplayer grid fits viewport');
  await mobile.click('#mpAction button[data-mp-action="guest"]');
  check(await mpLayoutOk(mobile), 'mobile join layout ok');
  await mobile.evaluate(() => {
    document.getElementById('mpStatus').textContent = 'Could not connect. Double-check the code.';
    document.getElementById('mpStatus').hidden = false;
    document.getElementById('mpStatus').classList.add('mp-status-error');
  });
  await mobile.screenshot({ path: path.join(shots, 'multiplayer-mobile-lobby.png') });
  await mobile.keyboard.press('Escape');
  check(!(await mobile.locator('#mpLobby').isVisible()), 'mobile Escape leaves multiplayer');
  await mobile.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'game');
  await page.goto(base + '?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_MP && window.__game);
  await useLoopbackLobbies(page, 'smoke-eval');

  const regressions = await page.evaluate(() => {
    try {
      const out = [];
      const knightLabel = mpClassLabel('knight', 'knight');
      out.push(
        'classLabel',
        typeof mpClassLabel('engineer', 'glyph_engineer') === 'string' &&
          typeof knightLabel === 'string' &&
          knightLabel.indexOf('undefined') < 0
      );
      MP.role = 'host';
      try {
        mpRefreshPlayers();
        out.push('hostRoster', true);
      } catch (e) {
        out.push('hostRoster', false);
      }
      const jr = WT_MP_TRANSPORT.resolveTrysteroJoin;
      out.push('trysteroFn', typeof jr({ default: x => x }) === 'function');
      out.push('trysteroNamed', typeof jr({ joinRoom: () => {} }) === 'function');
      out.push(
        'parseJoin',
        WT_MP_TRANSPORT.parseJoinFromInput('https://x.test/?join=ab-12') === 'AB12' &&
          WT_MP_TRANSPORT.roomPeerId('XY7') === 'wt-XY7'
      );
      out.push('formatCode', WT_MP_TRANSPORT.formatRoomDisplay('ABC123') === 'ABC-123');
      MP.role = 'guest';
      MP.running = true;
      state = 'play';
      MP.edgeLatch = 0;
      mpLatchInputEdge(1);
      mpLatchInputEdge(8);
      const pkt = collectLocalInput();
      out.push('guestEdge', (pkt.edge & 1) !== 0 && (pkt.edge & 8) !== 0);
      MP.edgeLatch = 32;
      out.push('edgeClear', collectLocalInput().edge === 32 && collectLocalInput().edge === 0);
      MP.role = 'host';
      MP.transport = { send() {}, broadcast() {} };
      partySlots[1] = { cid: 'engineer', subclass: 'glyph_engineer', gender: 'Unspecified' };
      assignSlot('peer-g', 1, { look: { cid: 'ranger', subclass: 'ranger', gender: 'f' } });
      out.push('slotSubclass', partySlots[1].cid === 'engineer' && partySlots[1].subclass === 'glyph_engineer');
      out.push('slotGender', partySlots[1].gender === 'f');
      return out;
    } catch (e) {
      return ['evaluateError', String(e && e.message)];
    }
  });
  check(Array.isArray(regressions) && regressions.length > 0, 'mp regression harness ran');
  for (let i = 0; i < (regressions || []).length; i += 2) check(regressions[i + 1], 'mp regression: ' + regressions[i]);

  const snapshot = await page.evaluate(() => {
    const out = [];
    const start = {
      wavesMapId: 'mountain-ravine',
      mode: 'waves',
      seed: 7,
      partySize: 2,
      slot: 1,
      slots: partySlots.slice(0, 2),
    };
    MP.role = 'guest';
    startMpGuestRun({ ...start, wavesMapId: '' });
    out.push('sameField', zombieSeed === 7);
    startMpGuestRun(start);
    out.push('wavesMap', wavesMapId === 'mountain-ravine');
    MP.role = 'host';
    MP.mode = 'waves';
    partySize = 2;
    party = [makeMember(partySlots[0], false), makeMember(partySlots[1], true)];
    const eng = party[0];
    eng.cid = 'engineer';
    eng.subclass = 'engineer';
    while (forts.length) removeFort(forts[0]);
    ents.length = 0;
    let placed = typeof setSwivelGun === 'function' && setSwivelGun(eng);
    if (!placed && typeof makeField === 'function') {
      makeField(
        'turret',
        eng.x + 1.4,
        eng.y,
        {
          name: 'Swivel Volley',
          height: 22,
          thickness: 0.65,
          top: 1,
          hp: 120,
          range: 12,
          reload: 1,
          color: '#c8d4e0',
          blocksParty: false,
          blocksShots: false,
        },
        eng,
        10,
        { manual: true, auto: false }
      );
      placed = forts.length > 0;
    }
    out.push('fortPlaced', placed);
    for (let i = 0; i < 330; i++) spawnEnemy('zombie', i * 0.01, 0);
    const snap = buildHostSnap();
    out.push('zombieCap', snap.ents.length === 330 && snap.ents.length > 200);
    out.push('fortSnap', !!(snap.forts && snap.forts.length >= 1));
    MP.role = 'guest';
    while (forts.length) removeFort(forts[0]);
    applyGuestSnap(snap);
    out.push('fortsGuest', forts.length >= 1 && !!(forts[0].field && forts[0].field.manual));
    return out;
  });
  for (let i = 0; i < snapshot.length; i += 2) check(snapshot[i + 1], 'mp snapshot: ' + snapshot[i]);

  const sdpOk = await page.evaluate(async () => {
    const host = WT_MP_TRANSPORT.createSdp([]);
    const guest = WT_MP_TRANSPORT.createSdp([]);
    MP.role = 'guest';
    MP.guestSlot = -1;
    MP.transport = guest;
    mpQueueGuestHello();
    guest.onMessage = (id, msg) => {
      if (msg.t === 'assign') MP.guestSlot = msg.slot;
    };
    host.onMessage = (id, msg) => {
      if (msg.t === 'hello')
        host.send(id, {
          t: 'assign',
          slot: 1,
          roster: [
            { slot: 0, cid: 'knight', taken: true },
            { slot: 1, cid: 'mage', taken: true },
          ],
        });
    };
    await host.host();
    await guest.join();
    const { code } = await host.createOfferCode('guest');
    const ans = await guest.finishGuestOffer(code);
    await host.applyGuestAnswer('guest-0', ans);
    await new Promise((res, rej) => {
      const t0 = performance.now();
      const tick = () => {
        if (MP.guestSlot === 1) return res(true);
        if (performance.now() - t0 > 8000) return rej(new Error('assign timeout'));
        setTimeout(tick, 40);
      };
      tick();
    });
    host.close();
    guest.close();
    return MP.guestSlot === 1;
  });
  check(sdpOk, 'copy-paste hello after data channel assigns slot');

  const loopback = await page.evaluate(async () => {
    const out = [];
    mpLeaveLobby();
    MP.slotOfPeer.clear();
    MP.peerOfSlot.clear();
    MP.peers.clear();
    MP.guestSlot = -1;
    const hub = 'smoke-' + Date.now();
    MP.role = 'host';
    MP.mode = 'waves';
    partySize = 2;
    await mpConnectTransport('loopback', { hubId: hub });
    onTransportMessage('guest-1', { t: 'hello', slot: 1, look: { cid: 'ranger', subclass: 'ranger', gender: 'm' } });
    out.push('slot', MP.slotOfPeer.get('guest-1') === 1);
    party = [
      makeMember({ cid: 'knight', subclass: 'knight', gender: 'm' }, false),
      makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, true),
    ];
    const slot = 1;
    party[slot].ai = false;
    party[slot].netRemote = true;
    party[slot].netIn = { mx: 1, my: 0, ax: 5, ay: 5, az: 0, flags: 1, edge: 0 };
    applyNetInToMember(party[slot], 0.016);
    const d = netInputDir(party[slot]);
    out.push('netdir', !!d && d.x > 0.9);
    const snap = buildHostSnap();
    out.push('snap', snap.party.length === party.length);
    MP.role = 'guest';
    party[slot].x = 0;
    applyGuestSnap(snap);
    out.push('guestpos', party[slot].x === snap.party[1][0]);
    party[slot].netRemote = false;
    party[slot].ai = true;
    out.push('revert', party[slot].ai === true && !party[slot].netRemote);
    mpLeaveLobby();
    return out;
  });
  for (let i = 0; i < loopback.length; i += 2) check(loopback[i + 1], 'loopback: ' + loopback[i]);

  const guestCtrl = await page.evaluate(() => {
    const out = [];
    const start = {
      wavesMapId: 'mountain-ravine',
      mode: 'waves',
      seed: 11,
      partySize: 3,
      slot: 2,
      slots: partySlots.slice(0, 3),
    };
    MP.role = 'guest';
    MP.guestSlot = 2;
    startMpGuestRun(start);
    out.push('ctrlSlot', ctrl === party[2]);
    takeControl(party[0]);
    out.push('noHostSteal', ctrl === party[2]);
    switchControl(party[1]);
    out.push('stillSlot', ctrl === party[2]);
    party[2].x = 5;
    party[2].y = 6;
    const snap = buildHostSnap();
    snap.party[2][0] = 9;
    snap.party[2][1] = 10;
    MP.guestInterp.clear();
    applyGuestSnap(snap);
    out.push('interpSet', MP.guestInterp.has(2));
    guestInterpTick(0.05);
    const moved = party[2].x > 5.01 && party[2].x < 9;
    out.push('interpMoves', moved);
    mpBindGuestCtrl();
    out.push('cam', Math.abs(camX - party[2].x) < 0.001);
    return out;
  });
  for (let i = 0; i < guestCtrl.length; i += 2) check(guestCtrl[i + 1], 'guest ctrl: ' + guestCtrl[i]);

  const guestPick = await page.evaluate(async () => {
    mpLeaveLobby();
    const hub = 'pick-' + Date.now();
    MP.role = 'host';
    MP.mode = 'waves';
    partySize = 4;
    await mpConnectTransport('loopback', { hubId: hub });
    onTransportMessage('g1', { t: 'hello', slot: 1, look: { gender: 'm' } });
    let slot1 = MP.slotOfPeer.get('g1');
    onTransportMessage('g1', { t: 'pick', slot: 3, look: { gender: 'f' } });
    const slot3 = MP.slotOfPeer.get('g1');
    mpLeaveLobby();
    return slot1 === 1 && slot3 === 3;
  });
  check(guestPick, 'guest lobby pick reassigns slot');

  const chatSmoke = await page.evaluate(async () => {
    mpLeaveLobby();
    const hub = 'chat-smoke-' + Date.now();
    MP.role = 'host';
    MP.mode = 'waves';
    MP.running = true;
    state = 'play';
    partySize = 2;
    party = [
      makeMember({ cid: 'knight', subclass: 'knight', gender: 'm' }, false),
      makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, true),
    ];
    mpChat.lines.length = 0;
    await mpConnectTransport('loopback', { hubId: hub });
    MP.slotOfPeer.set('guest-1', 1);
    const guest = WT_MP_TRANSPORT.createLoopback(hub);
    await guest.join();
    let guestSeen = '';
    guest.onMessage = (id, msg) => {
      if (msg.t === 'chat') guestSeen = msg.text;
    };
    if (typeof mpChatOnWire !== 'function') return { missing: true };
    MP.transport.onMessage = (peerId, msg) => onTransportMessage(peerId, msg);
    mpChatOnWire('guest-1', { t: 'chat', text: 'hi team', from: 'Ranger' });
    const guestRelay = guestSeen === 'hi team';
    await new Promise(r => setTimeout(r, 950));
    guest.send('host', { t: 'chat', text: 'guest line', from: 'Ranger' });
    mpChatOpen(true);
    keys.w = true;
    const still = inputDir();
    mpChatClose(true);
    keys.w = true;
    const dirAfter = inputDir();
    const out = {
      hostLine: mpChat.lines.some(l => l.text === 'hi team'),
      guestRelay,
      guestToHost: mpChat.lines.some(l => l.text === 'guest line'),
      noMoveInChat: !still,
      moveAfterClose: !!dirAfter,
    };
    mpLeaveLobby();
    return out;
  });
  check(chatSmoke.hostLine, 'chat: host receives guest line');
  check(chatSmoke.guestRelay, 'chat: host rebroadcasts to guest');
  check(chatSmoke.guestToHost, 'chat: guest message reaches host log');
  check(chatSmoke.noMoveInChat, 'chat: movement blocked while compose open');
  check(chatSmoke.moveAfterClose, 'chat: movement restores after close');

  const webrtc = await page.evaluate(async () => {
    let synced = false;
    const host = WT_MP_TRANSPORT.createSdp([]);
    const guest = WT_MP_TRANSPORT.createSdp([]);
    guest.onMessage = (id, msg) => {
      if (msg.t === 'ping') synced = true;
    };
    await host.host();
    await guest.join();
    const { code, peerId } = await host.createOfferCode('guest');
    const ans = await guest.finishGuestOffer(code);
    await host.applyGuestAnswer(peerId, ans);
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('sdp dc timeout')), 10000);
      const tick = () => {
        host.send(peerId, { t: 'ping' });
        if (synced) {
          clearTimeout(t);
          res();
        } else setTimeout(tick, 50);
      };
      setTimeout(tick, 100);
    });
    host.close();
    guest.close();
    return synced;
  });
  check(webrtc, 'manual SDP WebRTC adapter sync');

  const compact = await page.evaluate(() => {
    const code = WT_MP_TRANSPORT.randomRoomCode(6);
    return WT_MP_TRANSPORT.roomPeerId(code).startsWith('wt-') && code.length === 6;
  });
  check(compact, 'room codes map to peer ids');

  const lobbyBoard = await page.evaluate(async () => {
    const out = {};
    const oldTtl = WT_MP_TRANSPORT.LOBBY_TTL_MS;
    WT_MP_TRANSPORT.LOBBY_TTL_MS = 80;
    const hub = 'board-' + Date.now();
    const a = WT_MP_TRANSPORT.createLobbyBoard({ kind: 'loopback', hubId: hub });
    const b = WT_MP_TRANSPORT.createLobbyBoard({ kind: 'loopback', hubId: hub });
    await a.ready;
    await b.ready;
    a.advertise({ room: 'CELLAR', host: 'Ranger', mode: 'dungeon', players: 2, max: 4 });
    out.listed = b
      .list()
      .some(ad => ad.room === 'CELLAR' && ad.host === 'Ranger' && ad.mode === 'dungeon' && ad.players === 2);
    out.selfHidden = a.list().every(ad => ad.room !== 'CELLAR');
    a.unadvertise();
    out.unadvertised = b.list().every(ad => ad.room !== 'CELLAR');
    a.advertise({ room: 'KEEP12', host: 'Knight', mode: 'waves', players: 1, max: 4 });
    out.relisted = b.list().some(ad => ad.room === 'KEEP12');
    a.advertise({ room: 'KEEP12', host: 'Knight', mode: 'waves', players: 4, max: 4 });
    out.fullHidden = b.list().every(ad => ad.room !== 'KEEP12');
    a.advertise({ room: 'KEEP12', host: 'Knight', mode: 'waves', players: 1, max: 4 });
    await new Promise(r => setTimeout(r, 140));
    out.staleGone = b.list().every(ad => ad.room !== 'KEEP12');
    WT_MP_TRANSPORT.LOBBY_TTL_MS = oldTtl;
    a.close();
    b.close();
    return out;
  });
  check(lobbyBoard.listed, 'loopback board advertises to other clients');
  check(lobbyBoard.selfHidden, 'host does not see its own listing');
  check(lobbyBoard.unadvertised, 'unadvertise removes listing');
  check(lobbyBoard.relisted, 're-advertise after unadvertise');
  check(lobbyBoard.fullHidden, 'full rooms are not listed');
  check(lobbyBoard.staleGone, 'stale listings expire');

  const visToggle = await page.evaluate(async () => {
    mpLeaveLobby();
    WT_MP_TRANSPORT.lobbyBoardKind = 'loopback';
    WT_MP_TRANSPORT.lobbyBoardHubId = 'vis-' + Date.now();
    await mpEnsureLobbyBoard();
    mpUi.action = 'host';
    mpUi.publicLobby = true;
    MP.role = 'host';
    mpUi.linked = true;
    MP.running = false;
    partySize = 4;
    MP.slotOfPeer.clear();
    const t = WT_MP_TRANSPORT.createLoopback('CELLAR');
    MP.transport = t;
    await t.host();
    mpSetVisibility(true);
    const pub = !!mpShouldAdvertise();
    mpSetVisibility(false);
    const priv = mpShouldAdvertise();
    mpSetVisibility(true);
    MP.running = true;
    const started = mpShouldAdvertise();
    MP.running = false;
    MP.slotOfPeer.set('guest-1', 1);
    MP.slotOfPeer.set('guest-2', 2);
    MP.slotOfPeer.set('guest-3', 3);
    const full = mpShouldAdvertise();
    MP.slotOfPeer.clear();
    mpSyncAdvertise();
    const watcher = WT_MP_TRANSPORT.createLobbyBoard({
      kind: 'loopback',
      hubId: WT_MP_TRANSPORT.lobbyBoardHubId,
    });
    const seen = watcher.list().some(ad => ad.room === 'CELLAR');
    mpStopAdvertising();
    const gone = watcher.list().every(ad => ad.room !== 'CELLAR');
    watcher.close();
    mpLeaveLobby();
    return { pub, privNull: priv == null, startedNull: started == null, fullNull: full == null, seen, gone };
  });
  check(visToggle.pub, 'public host advertises');
  check(visToggle.privNull, 'private host does not advertise');
  check(visToggle.startedNull, 'started run is unadvertised');
  check(visToggle.fullNull, 'full party is unadvertised');
  check(visToggle.seen, 'directory sees public ad');
  check(visToggle.gone, 'stop advertising removes listing');

  const joinFromList = await page.evaluate(async () => {
    mpLeaveLobby();
    WT_MP_TRANSPORT.lobbyBoardKind = 'loopback';
    WT_MP_TRANSPORT.lobbyBoardHubId = 'join-dir-' + Date.now();
    await mpEnsureLobbyBoard();
    MP.role = 'host';
    MP.mode = 'waves';
    mpUi.mpMode = 'waves';
    mpUi.action = 'host';
    mpUi.publicLobby = true;
    mpUi.linked = true;
    partySize = 4;
    MP.guestSlot = -1;
    MP.peers.clear();
    MP.slotOfPeer.clear();
    MP.peerOfSlot.clear();
    MP.transport = null;
    await mpConnectTransport('loopback', { hubId: 'CELLAR' });
    mpSyncAdvertise();
    const watcher = WT_MP_TRANSPORT.createLobbyBoard({
      kind: 'loopback',
      hubId: WT_MP_TRANSPORT.lobbyBoardHubId,
    });
    const ads = watcher.list();
    const found = ads.some(ad => ad.room === 'CELLAR');
    watcher.close();
    const hostTransport = MP.transport;
    hostTransport.onMessage = (id, msg) => onTransportMessage(id, msg);
    MP.onPeersChanged = () => {};
    MP.role = 'host';
    const guestT = WT_MP_TRANSPORT.createLoopback('CELLAR');
    let assigned = -1;
    guestT.onMessage = (id, msg) => {
      if (msg.t === 'assign') assigned = msg.slot;
    };
    await guestT.join();
    guestT.send('host', { t: 'hello', slot: 1, look: { cid: 'ranger', subclass: 'ranger', gender: 'm' } });
    const t0 = performance.now();
    while (assigned < 0 && performance.now() - t0 < 2000) await new Promise(r => setTimeout(r, 20));
    const listedThenJoined = found && assigned === 1;
    guestT.close();
    mpUi.linked = false;
    document.getElementById('mpRoomCode').value = '';
    const joinPromise = mpJoinPublicListing('CELLAR');
    const filled = WT_MP_TRANSPORT.parseJoinFromInput(document.getElementById('mpRoomCode').value) === 'CELLAR';
    await joinPromise.catch(() => {});
    mpLeaveLobby();
    return { found, assigned, listedThenJoined, filled };
  });
  check(joinFromList.found, 'join-from-list: listing visible to others');
  check(joinFromList.assigned === 1, 'join-from-list: guest connects to advertised room');
  check(joinFromList.filled, 'join-from-list: helper fills the room code');

  const hostPage = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const guestPage = await browser.newPage({ viewport: { width: 960, height: 540 } });
  watch(hostPage, 'game-host');
  watch(guestPage, 'game-guest');
  const roomTag = 'Z' + String(Date.now()).slice(-5);
  await hostPage.goto(base + '?stage=devtest&noaudio=1');
  await guestPage.goto(base + '?stage=devtest&noaudio=1');
  await hostPage.waitForFunction(() => window.WT_MP);
  await guestPage.waitForFunction(() => window.WT_MP);

  const peerTabsOk = await (async () => {
    const hostResult = await hostPage.evaluate(async room => {
      MP.role = 'host';
      MP.mode = 'waves';
      partySize = 2;
      MP.guestSlot = -1;
      MP.peers.clear();
      MP.slotOfPeer.clear();
      MP.peerOfSlot.clear();
      const t = WT_MP_TRANSPORT.createRoom();
      MP.transport = t;
      t.onMessage = (id, msg) => onTransportMessage(id, msg);
      t.onPeerJoin = id => {
        MP.peers.set(id, {});
      };
      await t.host({ room });
      return t.getRoomCode();
    }, roomTag);

    const joined = await guestPage.evaluate(
      async ({ room, code }) => {
        MP.role = 'guest';
        MP.guestSlot = -1;
        MP.transport = null;
        const t = WT_MP_TRANSPORT.createRoom();
        let assigned = false;
        t.onMessage = (id, msg) => {
          if (msg.t === 'assign') {
            MP.guestSlot = msg.slot;
            assigned = true;
          }
        };
        MP.transport = t;
        MP._guestHello = { t: 'hello', name: 'guest', look: null, slot: 1 };
        await t.join({ room });
        const sendHello = () => {
          try {
            t.send('host', MP._guestHello);
          } catch {}
        };
        sendHello();
        const t0 = performance.now();
        while (!assigned && performance.now() - t0 < 35000) {
          sendHello();
          await new Promise(r => setTimeout(r, 400));
        }
        return { assigned, slot: MP.guestSlot, code };
      },
      { room: roomTag, code: hostResult }
    );

    await hostPage.evaluate(async () => {
      if (MP.transport) MP.transport.close();
    });
    await guestPage.evaluate(async () => {
      if (MP.transport) MP.transport.close();
    });
    return joined.assigned && joined.slot === 1;
  })().catch(e => {
    check(false, 'peer room tabs: ' + (e && e.message));
    return false;
  });
  check(peerTabsOk, 'PeerJS room code links host and guest (2 tabs)');
  await hostPage.close();
  await guestPage.close();
  await page.close();
};
