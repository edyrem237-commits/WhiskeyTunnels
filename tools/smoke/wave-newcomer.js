/** The opening of Zombie Waves for someone new: a small first round, tips they can skip, no screen that jumps up. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'wave-newcomer');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    localStorage.removeItem('wt-waves-tips');
    window.__game.paused = true;
    devStartRun('waves', 5, { party: 'knight,mage,cleric,barbarian' });
    enterFloor();
    const first = waveSize(1, party.length),
      shown = waveTipsShown();
    wave = 1;
    const m = ctrl;
    infect(m, { type: 'zombie' });
    const infected = m.infection || 0,
      price = waveRevivePrice();
    ctrl.treeNew = true;
    updateTreePopup();
    const popped = skillsOpen;
    memberDown(m);
    const told = bannerS;
    skipWaveTips();
    return { first, shown, infected, price, popped, told, after: waveTipsShown() };
  });
  const show = ' ' + JSON.stringify(r);
  check(r.first === 60, 'the first round is sixty zombies' + show);
  check(r.infected === 0, 'no infection in the warmup' + show);
  check(r.price === 100, 'the first revive is cheap' + show);
  check(!r.popped, 'the levels screen does not open by itself' + show);
  check(r.told.startsWith('YOU ARE NOW THE '), 'it says who you became' + show);
  check(r.shown && !r.after, 'tips show, and can be skipped for good' + show);
  await page.close();
};
