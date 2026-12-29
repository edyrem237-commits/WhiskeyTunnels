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
    const press = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'n', code: 'KeyN', bubbles: true }));
    };
    const reset = () => {
      ents.length = 0;
      waveCarryBatches = [];
      wphase = 'fight';
      wave = 1;
      spawnAcc = 0;
      waveSurge = null;
      pickWaveMix();
    };
    const prep = (spawnLeft, onField) => {
      reset();
      waveTotal = 100;
      toSpawn = spawnLeft;
      for (const [x, y] of onField) spawnEnemy('zombie', x, y, waveHp(wave));
      for (const e of ents) if (e.zombie) e.aggro = true;
    };
    const carryQueued = () => waveCarryBatches.reduce((n, b) => n + b.n, 0);
    let wood = res.wood;
    prep(99, [[a.x + 9, a.y]]);
    const alive = ents.filter(e => e.zombie && e.hp > 0)[0];
    const hpBefore = alive.hp;
    press();
    out.early = [
      wphase,
      wave,
      alive.waveCarry && alive.hp === hpBefore && alive.waveCarryWave === 1 ? 1 : 0,
      ents.filter(e => e.zombie && e.waveCarry && e.hp > 0).length,
      toSpawn,
      waveTotal,
      res.wood - wood,
    ];
    wood = res.wood;
    const carryLiving = ents.filter(e => e.zombie && e.hp > 0 && e.waveCarry).length;
    press();
    out.twice = [wave, carryQueued() + carryLiving >= 99 ? 1 : 0];
    reset();
    const hpW1 = waveHp(1);
    wave = 1;
    waveTotal = 60;
    toSpawn = 60;
    pickWaveMix();
    press();
    const fromW1 = ents.find(e => e.zombie && e.waveCarry && e.waveCarryWave === 1);
    out.hpMix = fromW1 ? [Math.abs(fromW1.maxhp / EN.zombie.hp - hpW1) < 0.02 ? 1 : 0, wave > 1 ? 1 : 0] : [0, 0];
    reset();
    wavePointsEarned = 0;
    const m1 = waveHp(1);
    spawnEnemy('zombie', a.x + 5, a.y, m1);
    const cz = ents[ents.length - 1];
    cz.waveCarry = true;
    cz.waveCarryWave = 1;
    cz.waveCarryTotal = 100;
    cz.hp = 1;
    cz.aggro = true;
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
    prep(9, [[a.x + 9, a.y]]);
    wood = res.wood;
    press();
    out.paid = [res.wood - wood > 0 ? 1 : 0, bestWave, wave];
    wphase = 'build';
    wT = 18;
    press();
    out.breakSkip = wT === 0 ? 1 : 0;
    return out;
  });

  check(
    s.early[0] === 'fight' &&
      s.early[1] === 2 &&
      s.early[2] === 1 &&
      s.early[3] >= 90 &&
      s.early[4] > 0 &&
      s.early[5] > 0,
    'early skip jumps to the next wave and keeps the living zombie as carry ' + JSON.stringify(s.early)
  );
  check(s.twice[0] === 3, 'a second skip stacks into the next wave again ' + JSON.stringify(s.twice));
  check(s.hpMix[0] === 1 && s.hpMix[1] === 1, 'carried spawns use the source wave health ' + JSON.stringify(s.hpMix));
  check(s.rewards[0] === 1 && s.rewards[1] === 1, 'carried kills still pay points and xp ' + JSON.stringify(s.rewards));
  check(s.bomber === 1, 'carried bombers still arm a death fuse ' + JSON.stringify(s));
  check(
    s.paid[0] === 1 && s.paid[1] === 1 && s.paid[2] === 2,
    'nine-in-ten payout still applies to the wave skipped ' + JSON.stringify(s.paid)
  );
  check(s.breakSkip === 1, 'N during the break still cuts intermission ' + JSON.stringify(s));

  await page.screenshot({ path: path.join(shots, 'wave-carry-early-skip.png') });
};
