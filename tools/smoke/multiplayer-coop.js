/** Two-player loopback regression: remote walk/attack animation, camera ownership, party slot picks. */

module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + '?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_MP && window.__game);

  const result = await page.evaluate(async () => {
    const out = [];
    const ok = (name, cond) => out.push(name, !!cond);

    mpLeaveLobby();
    MP.role = 'host';
    MP.mode = 'waves';
    partySize = 3;
    party = [
      makeMember({ cid: 'knight', subclass: 'knight', gender: 'm' }, false),
      makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, true),
      makeMember({ cid: 'mage', subclass: 'mage', gender: 'f' }, true),
    ];
    ctrl = party[0];
    window.__game.paused = true;
    await mpConnectTransport('loopback', { hubId: 'coop-' + Date.now() });
    onTransportMessage('guest-a', { t: 'hello', slot: 1, look: { gender: 'm' } });
    onTransportMessage('guest-b', { t: 'hello', slot: 1, look: { gender: 'f' } });
    ok('pickRace', MP.slotOfPeer.get('guest-a') === 1 && MP.slotOfPeer.get('guest-b') !== 1);
    ok('distinctSlots', MP.slotOfPeer.get('guest-a') !== MP.slotOfPeer.get('guest-b'));

    MP.running = true;
    state = 'play';

    const remote = party[MP.slotOfPeer.get('guest-a')];
    remote.ai = false;
    remote.netRemote = true;
    remote.netIn = { mx: 1, my: 0, ax: remote.x + 2, ay: remote.y, az: 0, flags: 1, edge: 0 };
    applyNetInToMember(remote, 1 / 30);
    remote.x += 0.12;
    remote.y += 0.03;
    updateWalkBob(remote, 1 / 30, 0.15, remote.stride);
    ok('remoteWalkBob', (remote.bob || 0) > 0 || remote.bobWalk);

    camX = ctrl.x;
    takeControl(party[1]);
    ok('hostNoSteal', ctrl === party[0]);
    switchControl(party[2]);
    ok('hostSwitchBlocked', ctrl === party[0]);

    remote.atk = mpCosmeticAtk(remote);
    remote.atk.t = 0.05;
    const snap = buildHostSnap();
    ok('snapAtkTime', snap.party[1][16] > 0);

    MP.role = 'guest';
    MP.guestSlot = 2;
    startMpGuestRun({
      seed: 9,
      mode: 'waves',
      partySize: 3,
      slot: 2,
      slots: partySlots.slice(0, 3),
      wavesMapId: '',
    });
    const guestChar = party[2];
    guestChar.x = 3;
    guestChar.y = 4;
    const bx = guestChar.x;
    applyGuestSnap(snap);
    mpGuestAnimTick(1 / 20);
    guestChar.x = bx + 0.12;
    mpGuestAnimTick(1 / 20);
    ok('guestAnimTick', (guestChar.bob || 0) > 0 || guestChar.atk != null || (party[1].atk && party[1].atk.t > 0));
    mpBindGuestCtrl();
    ok('guestCam', Math.abs(camX - guestChar.x) < 0.02);

    mpLeaveLobby();
    return out;
  });

  for (let i = 0; i < result.length; i += 2) check(result[i + 1], 'mp coop: ' + result[i]);
  await page.close();
};
