const path = require('path');

module.exports = async ({ browser, base, check, sim, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + '?stage=devtest');
  await page.waitForFunction(() => window.__game && window.__game.state === 'play');

  const s = await page.evaluate(() => {
    const g = window.__game,
      a = g.ctrl,
      out = {};
    mode = 'waves';
    sandbox = false;
    const hold = () => {
      resetWaveSkip();
      keys[KB.nextWave] = true;
      const sec = WV.skip.holdSeconds || 0.55;
      for (let t = 0; t < sec + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
      keys[KB.nextWave] = false;
    };
    const reset = () => {
      ents.length = 0;
      waveCarryBatches = [];
      waveLedgerPaid.clear();
      waveSkipped.clear();
      waveSkipLock = false;
      wphase = 'fight';
      wave = 1;
      spawnAcc = 0;
      waveSurge = null;
      waveSkipLock = false;
      res.wood = 0;
      pickWaveMix();
    };
    const prep = (onField, left) => {
      reset();
      waveTotal = 100;
      toSpawn = 0;
      for (const [x, y] of onField) spawnEnemy('zombie', x, y, waveHp(wave));
      for (const e of ents) if (e.zombie) e.aggro = true;
      if (left > 0) waveCarryBatches.push({ w: wave, total: waveTotal, n: left, feature: waveFeature });
    };
    let wood = 0;
    prep([[a.x + 9, a.y]], 99);
    wood = res.wood;
    const alive = ents.filter(e => e.zombie && e.hp > 0)[0];
    const hpBefore = alive.hp;
    hold();
    out.early = [
      wphase,
      wave,
      alive.waveCarry && alive.hp === hpBefore && alive.waveCarryWave === 1 ? 1 : 0,
      ents.filter(e => e.zombie && e.waveCarry && e.hp > 0).length + waveCarryQueued(),
      toSpawn,
      waveTotal,
      res.wood - wood,
    ];
    wood = res.wood;
    waveSkipLock = false;
    toSpawn = 0;
    while (ents.filter(e => e.zombie && e.hp > 0).length > 1) {
      const e = ents.find(x => x.zombie && x.hp > 0);
      damage(e, e.hp, a, { by: a });
    }
    hold();
    out.twice = [wave, wave >= 3 ? 1 : 0];
    reset();
    const hpW1 = waveHp(1);
    wave = 1;
    waveTotal = 1;
    toSpawn = 0;
    spawnEnemy('zombie', a.x + 5, a.y, waveHp(1));
    ents[ents.length - 1].aggro = true;
    hold();
    const fromW1 = ents.find(e => e.zombie && e.waveCarry && e.waveCarryWave === 1);
    out.hpMix = fromW1 ? [Math.abs(fromW1.maxhp / EN.zombie.hp - hpW1) < 0.02 ? 1 : 0, wave > 1 ? 1 : 0] : [0, 0];
    reset();
    wavePointsEarned = 0;
    wphase = 'fight';
    wave = 2;
    waveTotal = 10;
    resetWaveShare();
    tickWaveShare(20);
    const m1 = waveHp(1);
    spawnEnemy('zombie', a.x + 5, a.y, m1);
    const cz = ents[ents.length - 1];
    cz.waveCarry = true;
    cz.waveCarryWave = 1;
    cz.waveCarryTotal = 100;
    cz.hp = 1;
    cz.aggro = true;
    a.waveDmg = waveShareDmgNeed();
    waveShareTryPay(a);
    const pts0 = wavePointsEarned;
    const xp0 = a.xp;
    damage(cz, cz.hp, a, { by: a });
    out.rewards = [wavePointsEarned > pts0 ? 1 : 0, a.xp > xp0 ? 1 : 0];
    reset();
    waveFuses.length = 0;
    spawnEnemy('zombie_bomber', a.x + 3, a.y, waveHp(1));
    const b = ents[ents.length - 1];
    b.waveCarry = true;
    b.waveCarryWave = 1;
    b.waveCarryTotal = 50;
    b.hp = 1;
    b.aggro = true;
    damage(b, b.hp, a, { by: a });
    out.bomber = waveFuses.length > 0 ? 1 : 0;
    reset();
    bestWave = 0;
    prep([[a.x + 9, a.y]], 0);
    waveTotal = 4;
    wood = res.wood;
    hold();
    out.noInstantPay = res.wood - wood === 0 ? 1 : 0;
    waveLedgerPaid.clear();
    wood = res.wood;
    for (const e of ents.slice()) if (e.zombie) damage(e, e.hp, a, { by: a });
    tickWaveLedger();
    out.paid = [res.wood - wood > 0 ? 1 : 0, bestWave, waveLedgerPaid.has(1) ? 1 : 0, waveSkipped.has(1) ? 1 : 0];
    reset();
    wphase = 'build';
    wT = 18;
    wave = 1;
    toSpawn = 0;
    hold();
    out.breakSkip = wT === 0 ? 1 : 0;
    return out;
  });

  check(
    s.early[0] === 'fight' &&
      s.early[1] === 2 &&
      s.early[2] === 1 &&
      s.early[3] >= 99 &&
      s.early[4] > 0 &&
      s.early[5] > 0 &&
      s.early[6] === 0,
    'early skip jumps to the next wave, keeps carry, no instant wood ' + JSON.stringify(s.early)
  );
  check(s.twice[0] === 3, 'a second skip stacks into the next wave again ' + JSON.stringify(s.twice));
  check(s.hpMix[0] === 1 && s.hpMix[1] === 1, 'carried spawns use the source wave health ' + JSON.stringify(s.hpMix));
  check(s.rewards[0] === 1 && s.rewards[1] === 1, 'carried kills still pay points and xp ' + JSON.stringify(s.rewards));
  check(s.bomber === 1, 'carried bombers still arm a death fuse ' + JSON.stringify(s));
  check(s.noInstantPay === 1, 'skip does not pay wood immediately ' + JSON.stringify(s));
  check(
    s.paid[0] === 1 && s.paid[1] === 0 && s.paid[3] === 1 && s.paid[2] === 1,
    'ledger pays wood after a skipped wave is fully dead but no best-wave credit ' + JSON.stringify(s.paid)
  );
  check(s.breakSkip === 1, 'N during the break still cuts intermission ' + JSON.stringify(s));

  await page.screenshot({ path: path.join(shots, 'wave-carry-early-skip.png') });
};
