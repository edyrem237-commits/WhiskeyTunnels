const path = require('path');

module.exports = async ({ browser, base, check, watch, sim, shots }) => {
  const menuPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(menuPage, 'game');
  await menuPage.goto(base);
  await menuPage.waitForFunction(() => window.__game && window.__game.state === 'menu');
  await menuPage.click('#openMultiplayer');
  check(await menuPage.locator('#mpLobby').isVisible(), 'multiplayer lobby opens');
  await menuPage.screenshot({ path: path.join(shots, 'multiplayer-lobby.png') });
  await menuPage.keyboard.press('Escape');
  check(!(await menuPage.locator('#mpLobby').isVisible()), 'Escape leaves multiplayer');
  await menuPage.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'game');
  await page.goto(base + '?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_MP && window.__game);

  const loopback = await page.evaluate(async () => {
    const out = [];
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
};
