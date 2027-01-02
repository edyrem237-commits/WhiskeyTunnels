/** Late waves help the classes that take the fewest at once, and bigger parties meet tougher zombies for more points. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'wave-late-help');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    window.__game.paused = true;
    devStartRun('waves', 5, { party: 'knight,mage,cleric,barbarian' });
    const swing = w => {
      wave = w;
      const a = { maxTargets: 3, fullCleave: 1, dmg: 10 };
      waveLateSwing(ctrl, a);
      return [a.maxTargets, a.fullCleave, a.dmg];
    };
    const early = swing(17),
      late = swing(18),
      pierce = [10, 11, 18].map(w => ((wave = w), wavePierce()));
    const hp = [1, 4].map(w => {
      waveXpLockN = 4;
      return +wavePartyHp(w).toFixed(2);
    });
    return { early, late, pierce, hp };
  });
  const show = ' ' + JSON.stringify(r);
  check(r.early.join() === '3,1,10' && r.late.join() === '5,3,20', 'the sword takes more from wave 18' + show);
  check(r.pierce.join() === '0,2,4', 'shots go through more as waves rise' + show);
  check(r.hp.join() === '1,1.45', 'a party of four meets tougher zombies after the warmup' + show);
  await page.close();
};
