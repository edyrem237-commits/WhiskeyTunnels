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
    window.xbPullDown = (m, ld, n = 24, dy = 14) => {
      if (!ld) return;
      for (let i = 0; i < n; i++) tickCrossbowGesture(m, ld, 0, dy);
    };
    window.xbSeatBolt = (m, ld) => {
      const L = crossbowWidgetLayout();
      ld.boltHeld = true;
      ld.boltIdx = 2;
      ld.boltX = L.bolts[2][0];
      ld.boltY = L.bolts[2][1];
      for (let i = 0; i < 8; i++) {
        ld.boltX = L.railX + L.railW / 2;
        ld.boltY = L.railY + 6 + i * 6;
        tickCrossbowGesture(m, ld, 0, 6);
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
    window.xbPullDown(m, ld, 6, 10);
    const pPartial = ld.progress;
    window.xbPullDown(m, ld, 4, 10);
    out.pullMoved = ld.progress > pPartial;
    m.crouch = true;
    const pCrouch = ld.progress;
    window.xbPullDown(m, ld, 6, 12);
    out.crouchFaster = ld.progress - pCrouch > 0.04;
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    out.snapped = ld && ld.progress === 0 && !ld.latched && ld.pullVel === 0;
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    window.xbPullDown(m, ld, 40, 16);
    if (!ld.latched) latchCrossbowString(m, ld);
    out.latched = ld.latched && ld.stage === 'bolt';
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    out.stillLatched = ld && ld.latched && ld.stage === 'bolt' && ld.progress === 1;
    crossbowKey(KB.reloadA);
    ld = m.loads[wid];
    window.xbSeatBolt(m, ld);
    out.loaded = crossbowReady(m);
    m.loads[wid] = newCrossbowLoad(true);
    m.loads[wid].active = true;
    window.xbSeatBolt(m, m.loads[wid]);
    out.boltOnly = crossbowReady(m);
    return out;
  });
  check(
    manual.hasLoad && !manual.readyAfterShot && manual.active && manual.latched && manual.pullMoved,
    'fire opens reload, weighted pull, latch ' + JSON.stringify(manual)
  );
  check(
    manual.snapped && manual.stillLatched && manual.loaded && manual.boltOnly && manual.crouchFaster,
    'interrupt rules, crouch boost, bolt seating'
  );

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
