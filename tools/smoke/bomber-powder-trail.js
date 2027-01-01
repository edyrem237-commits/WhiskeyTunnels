/** Bomber powder trail, trail ignition, and BREACH-only wall alerts. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'bomber powder trail');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 11 });
    window.__game.paused = true;
    window.step = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (each) each();
        update(1 / 60);
      }
    };
    window.fresh = () => {
      ents = [];
      waveFuses = [];
      resetPowderTrail();
      resetIntensity();
      for (const f of forts.slice()) removeFort(f);
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      wave = 6;
      wphase = 'fight';
      toSpawn = 0;
    };
    window.foe = (type, dx, dy) => {
      spawnEnemy(type, ctrl.x + dx, ctrl.y + dy, waveHp(1));
      const e = ents[ents.length - 1];
      e.aggro = true;
      return e;
    };
    window.wallAt = (dx, dy) => {
      const f = makeFort('wall', 'wood', ctrl.x + dx, ctrl.y + dy, 0);
      addFort(f);
      return f;
    };
  });

  let s = await page.evaluate(() => {
    fresh();
    const b = foe('zombie_bomber', 8, 0);
    b.st = 'chase';
    const ox = b.x;
    for (let i = 0; i < 40; i++) {
      b.x += 0.12;
      update(1 / 60);
    }
    return { moved: b.x > ox + 0.8, trail: powderPieces.length, bid: b.powderBid };
  });
  check(s.moved && s.trail >= 3, 'walking bomber leaks powder ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const b = foe('zombie_bomber', 6, 0);
    ensureBomberBid(b);
    for (let i = 0; i < 12; i++) {
      dropPowderPiece(b);
      b.x += 0.4;
      b.powderLast = { x: b.x - 0.4, y: b.y };
    }
    ignitePowderAt(powderPieces[0].x, powderPieces[0].y, ctrl);
    step(120);
    return { hp: b.hp, keg: b.kegBlown, pieces: powderPieces.filter(p => p.burn > 0).length };
  });
  check(s.keg && s.hp <= 0, 'fire on the trail detonates the bomber ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const b = foe('zombie_bomber', 5, 0);
    ensureBomberBid(b);
    for (let i = 0; i < 8; i++) {
      dropPowderPiece(b);
      b.x += 0.35;
      b.powderLast = { x: b.x - 0.35, y: b.y };
    }
    powderTrailRaceBack(b, ctrl);
    step(90);
    return { keg: b.kegBlown, burning: powderPieces.some(p => p.burn > 0) };
  });
  check(s.keg && s.burning, 'bomber death lights the trail back ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    waveBreaches = [];
    fx.length = 0;
    const open = foe('zombie_bomber', 6, 0);
    const bx = open.x,
      by = open.y;
    waveBlast(bx, by, 0, open, null);
    const ringFx = fx.filter(f => ['ring', 'ring2', 'concussion_ring', 'pw_crack', 'pw_ring'].includes(f.kind)).length;
    const openBreach = waveBreaches.length;
    const blastScorch = fx.some(f => f.kind === 'scorch');
    fresh();
    const wall = wallAt(6, 0);
    wall.hp = wall.maxhp * 0.12;
    const b2 = foe('zombie_bomber', 6, 0);
    waveBlast(b2.x, b2.y, 0, b2, null);
    return {
      openBreach,
      wallBreach: waveBreaches.length,
      wallGone: !forts.includes(wall),
      ringFx,
      blastScorch,
    };
  });
  check(s.ringFx === 0 && s.blastScorch, 'bomber blast leaves scorch only, no ground rings ' + JSON.stringify(s));
  check(
    s.openBreach === 0 && s.wallBreach === 1 && s.wallGone,
    'BREACH only when a wall piece is destroyed ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fx.length = 0;
    gunpowderBlastFx(20, 20, 0, WV.bomber.blastRadius);
    update(1 / 60);
    const blaze = fx.filter(f => f.kind === 'blaze').length;
    const dark = fx.filter(f => f.kind === 'dark_smoke').length;
    const nanT = fx.some(f => (f.kind === 'blaze' || f.kind === 'dark_smoke') && !Number.isFinite(f.t));
    return { blaze, dark, nanT };
  });
  check(s.blaze >= 20 && s.dark >= 20 && !s.nanT, 'gunpowder blast blaze and smoke linger ' + JSON.stringify(s));

  await page.close();
};
