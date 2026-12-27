/** Crossbow: RMB aim, manual R reload, AI timer reload, interrupts. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'crossbow');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
    window.xbMember = () => {
      const m = makeMember({ cid: 'knight', subclass: 'bowman', gender: 'Female' }, false);
      Object.assign(m, at);
      party = [m];
      ctrl = m;
      ents = [];
      projs.length = 0;
      for (const k in keys) keys[k] = false;
      m.reloads = {};
      m.loads = {};
      m.aimTime = null;
      m.sta = maxSta(m);
      return m;
    };
    window.xbFoe = (dx = 4) => {
      spawnEnemy('troll', at.x + dx, at.y, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y, z: at.z, aggro: true, blocking: false });
    };
    window.xbStep = (s, each) => {
      for (let t = 0; t < s; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (each) each(t);
      }
    };
    window.xbPullZig = (m, ld, n = 4) => {
      if (!ld) return;
      for (let i = 0; i < n; i++) {
        tickCrossbowGesture(m, ld, i % 2 ? 12 : -12, 18);
        tickCrossbowGesture(m, ld, i % 2 ? 8 : -8, 10);
      }
    };
  });

  const basics = await page.evaluate(() => {
    const m = window.xbMember(),
      out = {};
    out.block = canBlock(m);
    m.loads = {};
    m.reloads = {};
    ctrl.aimTime = 0;
    window.xbStep(0.4);
    out.aimT = m.aimTime;
    const spreadAim = crossbowSpread(m);
    m.aimTime = null;
    out.spreadHip = crossbowSpread(m);
    out.spreadTight = spreadAim < out.spreadHip;
    m.crouch = true;
    m.aimTime = 0;
    window.xbStep(0.6);
    out.crouchAim = m.aimTime;
    return out;
  });
  check(!basics.block, 'crossbow no longer guards on right-click ' + JSON.stringify(basics));
  check(
    basics.aimT > 0 && basics.spreadTight && basics.crouchAim > basics.aimT,
    'RMB aims and crouch speeds convergence'
  );

  const manual = await page.evaluate(() => {
    const m = window.xbMember(),
      out = {};
    rnd = () => 0.5;
    startSwing(m, 'thrust');
    window.xbStep(0.05);
    const wid = weaponId(m);
    out.hasLoad = !!m.loads[wid];
    out.readyAfterShot = crossbowReady(m);
    if (!out.hasLoad) return out;
    crossbowKey(KB.reloadA);
    let ld = m.loads[wid];
    out.active = !!ld?.active;
    window.xbPullZig(m, ld, 2);
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    out.snapped = ld && ld.progress === 0 && !ld.latched;
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    window.xbPullZig(m, ld, 5);
    latchCrossbowString(m, ld);
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    out.stillLatched = ld && ld.latched && ld.stage === 'bolt';
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    for (let i = 0; i < 6; i++) tickCrossbowGesture(m, ld, 0, 16);
    out.loaded = crossbowReady(m);
    m.loads[wid] = newCrossbowLoad(true);
    m.loads[wid].active = true;
    for (let i = 0; i < 5; i++) tickCrossbowGesture(m, m.loads[wid], 0, 16);
    out.boltOnly = crossbowReady(m);
    out.latched = out.stillLatched;
    return out;
  });
  check(
    manual.hasLoad && !manual.readyAfterShot && manual.active && manual.latched,
    'fire opens manual reload and zig-zag latches ' + JSON.stringify(manual)
  );
  check(manual.snapped && manual.stillLatched && manual.loaded && manual.boltOnly, 'interrupt rules and bolt seating');

  const aimFire = await page.evaluate(() => {
    const m = window.xbMember();
    m.loads = {};
    m.reloads = {};
    const e = window.xbFoe(3);
    const hp = e.hp;
    m.aimTime = null;
    m.face = 0;
    Object.assign(e, { x: m.x + 3, y: m.y });
    startSwing(m, 'thrust');
    window.xbStep(2);
    const hip = hp - e.hp;
    e.hp = hp;
    projs.length = 0;
    m.loads = {};
    m.reloads = {};
    m.aimTime = 0;
    window.xbStep(1);
    Object.assign(e, { x: m.x + 3, y: m.y });
    m.face = 0;
    startSwing(m, 'thrust');
    window.xbStep(2);
    return { hip, aimed: hp - e.hp };
  });
  check(aimFire.hip > 0 && aimFire.aimed > 0, 'hip and aimed shots both fire when loaded');

  const ai = await page.evaluate(() => {
    const m = window.xbMember();
    m.ai = true;
    m.loads = {};
    const left = () => m.reloads.crossbow || 0;
    startSwing(m, 'thrust');
    window.xbStep(0.05);
    const after = left();
    window.xbStep(0.2);
    const spent = after - left();
    return { after, spent, playerLoads: !m.ai && !!m.loads.crossbow };
  });
  check(ai.after > 1.5 && ai.spent > 0.15, 'AI companions still auto-span on a timer ' + JSON.stringify(ai));

  await page.close();
};
