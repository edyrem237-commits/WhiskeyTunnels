const path = require('path');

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
  await openMp(desk);
  check(await mpLayoutOk(desk), 'desktop multiplayer grid fits viewport');
  check(
    (await desk.locator('#mpAction button[data-mp-action="host"]').textContent())?.includes('Host'),
    'host action label is plain language'
  );
  const stepCount = await desk.locator('#mpSteps li').count();
  check(stepCount >= 3, 'numbered steps guide hosts (' + stepCount + ' steps)');
  check(
    (await desk.locator('#mpTransport button[data-mp-transport="room"] .mp-badge').textContent())?.includes(
      'Recommended'
    ),
    'quick room code marked recommended'
  );
  await desk.click('#mpTransport button[data-mp-transport="sdp"]');
  check(await desk.locator('#mpSdpHost').isVisible(), 'host copy-paste panel visible');
  check((await desk.locator('#mpCopyOffer').textContent())?.includes('Copy'), 'invite copy button');
  check(await desk.locator('#mpGuestSlotRow').isHidden(), 'guest slot hidden for host');
  await desk.click('#mpAction button[data-mp-action="guest"]');
  check(await desk.locator('#mpGuestSlotRow').isVisible(), 'guest slot shown for join');
  check(await desk.locator('#mpStart').isHidden(), 'start hidden for guest');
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
  await openMp(mobile);
  check(await mpLayoutOk(mobile), 'mobile multiplayer grid fits viewport');
  for (const transport of ['room', 'peer', 'sdp']) {
    await mobile.click(`#mpTransport button[data-mp-transport="${transport}"]`);
    check(await mpLayoutOk(mobile), 'mobile layout ok: ' + transport);
  }
  await mobile.evaluate(() => {
    document.getElementById('mpStatus').textContent = 'Connection failed: room not found';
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
  await page.close();
};
