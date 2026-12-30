const path = require('path');

module.exports = async ({ browser, base, check, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + '?stage=devtest');
  await page.waitForFunction(() => window.__game && window.__game.state === 'play');

  const prep = () =>
    page.evaluate(() => {
      mode = 'waves';
      sandbox = false;
      resetWaveSkip();
      resetWaveKit();
      ents.length = 0;
      waveCarryBatches = [];
      wphase = 'fight';
      wave = 1;
      waveTotal = 20;
      toSpawn = 0;
      spawnAcc = 0;
      waveSurge = null;
      waveSkipLock = false;
      waveLedgerPaid.clear();
      waveSkipped.clear();
      res.wood = 0;
      res.iron = 0;
      bestWave = 0;
      pickWaveMix();
      const a = ctrl;
      for (const m of party) {
        if (m.knightSk) {
          m.knightSk.lastStand = 0;
          m.knightSk.lastStandT = 999;
        }
      }
      return a;
    });

  const holdInPage = () =>
    page.evaluate(() => {
      keys[KB.nextWave] = true;
      const hold = WV.skip.holdSeconds || 0.55;
      for (let t = 0; t < hold + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
      keys[KB.nextWave] = false;
    });

  await prep();
  let s = await page.evaluate(() => {
    wphase = 'fight';
    spawnEnemy('zombie', ctrl.x + 8, ctrl.y, waveHp(1));
    toSpawn = 50;
    return waveSkipGate();
  });
  check(!s.ok && s.reason.includes('arriving'), 'blocked while zombies still arriving ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    wphase = 'fight';
    for (let i = 0; i < 8; i++) spawnEnemy('zombie', ctrl.x + 4 + i, ctrl.y, waveHp(1));
    toSpawn = 0;
    return waveSkipGate();
  });
  check(!s.ok && s.reason.includes('left'), 'blocked when too many alive ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    waveShop = { x: 0, y: 0 };
    return waveSkipGate();
  });
  check(!s.ok && s.reason.includes('Supply'), 'blocked at supply post ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    wphase = 'fight';
    wave = 11;
    waveTotal = 5;
    toSpawn = 0;
    pickWaveMix();
    return waveSkipGate();
  });
  check(!s.ok && s.reason.includes('Boss'), 'blocked on boss wave ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    wphase = 'fight';
    waveTotal = 10;
    toSpawn = 0;
    spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
    const z = ents[ents.length - 1];
    z.aggro = true;
    const wood = res.wood;
    keys[KB.nextWave] = true;
    const hold = WV.skip.holdSeconds || 0.55;
    for (let t = 0; t < hold + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
    keys[KB.nextWave] = false;
    return [wave, waveSkipLock, res.wood - wood, z.waveCarry];
  });
  check(s[0] === 2 && s[1] && s[2] === 0 && s[3], 'fight skip carries without immediate payout ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    waveTotal = 8;
    toSpawn = 0;
    for (let i = 0; i < 3; i++) spawnEnemy('zombie', ctrl.x + 3 + i, ctrl.y, waveHp(1));
    waveSkipped.delete(1);
    keys[KB.nextWave] = true;
    const hold = WV.skip.holdSeconds || 0.55;
    for (let t = 0; t < hold + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
    keys[KB.nextWave] = false;
    return [waveSkipGate().ok, wave];
  });
  check(s[0] && s[1] === 1, 'allowed with three or fewer up ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    waveTotal = 5;
    toSpawn = 0;
    spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
    commitSkipWave();
    toSpawn = 0;
    waveSkipAfterSpawnTick();
    return waveSkipLock;
  });
  check(!s, 'lock clears once the wave has spawned ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    waveTotal = 4;
    toSpawn = 0;
    const z = spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
    z.waveCarry = true;
    z.waveCarryWave = 1;
    z.aggro = true;
    const w0 = res.wood;
    damage(z, z.hp, ctrl, { by: ctrl });
    tickWaveLedger();
    return [res.wood > w0, waveLedgerPaid.has(1), bestWave];
  });
  check(s[0] && s[1] && s[2] === 1, 'ledger pays when the wave is fully dead ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    waveTotal = 4;
    toSpawn = 0;
    spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
    keys[KB.nextWave] = true;
    const hold = WV.skip.holdSeconds || 0.55;
    for (let t = 0; t < hold + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
    keys[KB.nextWave] = false;
    for (const e of ents) if (e.zombie) damage(e, e.hp, ctrl, { by: ctrl });
    tickWaveLedger();
    return bestWave;
  });
  check(s === 0, 'skipped waves do not advance best wave ' + JSON.stringify(s));

  await prep();
  s = await page.evaluate(() => {
    const m = party.find(p => p.knightSk);
    if (!m) return [0, 0, 0];
    m.knightSk.lastStand = 0;
    m.knightSk.lastStandT = 999;
    waveTotal = 2;
    toSpawn = 0;
    spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
    keys[KB.nextWave] = true;
    const hold = WV.skip.holdSeconds || 0.55;
    for (let t = 0; t < hold + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
    keys[KB.nextWave] = false;
    const afterSkip = m.knightSk.lastStand;
    for (const e of ents) if (e.zombie) damage(e, e.hp, ctrl, { by: ctrl });
    tickWaveLedger();
    return [afterSkip, m.knightSk.lastStand, 1];
  });
  check(s[2] === 0 || (s[0] === 0 && s[1] === 1), 'Last Stand recharges on ledger clear only ' + JSON.stringify(s));

  await page.evaluate(() => {
    wphase = 'fight';
    toSpawn = 99;
    waveSkipLock = false;
    keys[KB.nextWave] = false;
  });
  await page.screenshot({ path: path.join(shots, 'wave-skip-blocked-arriving.png') });

  await prep();
  await page.evaluate(() => {
    toSpawn = 40;
    spawnEnemy('zombie', ctrl.x + 6, ctrl.y, waveHp(1));
  });
  await page.screenshot({ path: path.join(shots, 'wave-skip-grey-hint.png') });

  await prep();
  await page.evaluate(() => {
    waveTotal = 3;
    toSpawn = 0;
    spawnEnemy('zombie', ctrl.x + 5, ctrl.y, waveHp(1));
  });
  await page.evaluate(() => {
    keys[KB.nextWave] = true;
    for (let t = 0; t < 0.3; t += 1 / 60) waveSkipHoldTick(1 / 60);
  });
  await page.screenshot({ path: path.join(shots, 'wave-skip-hold-bar.png') });
  await page.evaluate(() => {
    keys[KB.nextWave] = false;
  });
};
