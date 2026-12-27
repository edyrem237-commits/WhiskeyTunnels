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
      waveCarrySpawn = 0;
      wphase = 'fight';
      wave = 1;
      spawnAcc = 0;
      waveSurge = null;
    };
    const prep = (spawnLeft, onField) => {
      reset();
      waveTotal = 100;
      toSpawn = spawnLeft;
      for (const [x, y] of onField) spawnEnemy('zombie', x, y, waveHp(wave));
      for (const e of ents) if (e.zombie) e.aggro = true;
    };
    let wood = res.wood;
    prep(99, [[a.x + 9, a.y]]);
    const alive = ents.filter(e => e.zombie && e.hp > 0)[0];
    const hpBefore = alive.hp;
    press();
    out.early = [
      wphase,
      wave,
      alive.waveCarry && alive.hp === hpBefore ? 1 : 0,
      ents.filter(e => e.zombie && e.waveCarry && e.hp > 0).length,
      toSpawn,
      waveTotal,
      res.wood - wood,
    ];
    wood = res.wood;
    const carryLiving = ents.filter(e => e.zombie && e.hp > 0 && e.waveCarry).length;
    press();
    out.twice = [wave, waveCarrySpawn + carryLiving >= 99 ? 1 : 0];
    reset();
    prep(60, []);
    press();
    const spawnedCarry = ents.filter(e => e.zombie && e.waveCarry).length;
    out.unspawned = [waveCarrySpawn + spawnedCarry >= 60 ? 1 : 0, wave, spawnedCarry];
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
  check(
    s.unspawned[0] === 1 && s.unspawned[2] >= 1,
    'unspawned remainder becomes carry and spawns in ' + JSON.stringify(s.unspawned)
  );
  check(
    s.paid[0] === 1 && s.paid[1] === 1 && s.paid[2] === 2,
    'nine-in-ten payout still applies to the wave skipped ' + JSON.stringify(s.paid)
  );
  check(s.breakSkip === 1, 'N during the break still cuts intermission ' + JSON.stringify(s));

  await page.screenshot({ path: path.join(shots, 'wave-carry-early-skip.png') });
};
