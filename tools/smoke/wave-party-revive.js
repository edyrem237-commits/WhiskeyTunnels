/** Zombie Waves: optional points revival when the whole party is down. */
module.exports = async ({ browser, base, check, watch, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'wave party revive');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });

  await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 7, party: 'knight,mage' });
    wave = 2;
    wphase = 'fight';
    coins = 500;
    waveReviveCount = 0;
    const wipe = () => {
      const living = () => party.filter(m => m.hp > 0);
      while (living().length > 1) damage(living()[living().length - 1], living()[0].maxhp * 10, living()[0], { kb: 0 });
      const last = living()[0];
      if (last) damage(last, last.maxhp * 10, last, { kb: 0 });
      while (downed.length && state === 'play') updateDowned(downed[0].t + 1);
    };
    wipe();
  });

  check((await page.evaluate(() => tallied.length)) >= 2, 'two members in the run');

  const offered = await page.evaluate(() => ({
    state: state,
    price: wavePartyRevivePrice(),
    waveEnd: !!waveEnd,
    dead: party.every(m => m.hp <= 0),
    count: tallied.length,
  }));
  check(offered.state === 'wave_revive', 'party wipe opens revive offer ' + JSON.stringify(offered));
  check(offered.price === 300 && !offered.waveEnd, 'first revival costs 300 and run is not over yet');

  if (shot) await shot(page, 'wave-revive-prompt');

  await page.evaluate(() => wavePartyReviveAll());
  const revived = await page.evaluate(() => ({
    state,
    wave,
    wphase,
    coins: Math.floor(coins),
    hp: party.map(m => m.hp),
    grace: waveReviveGraceT > 0,
    count: waveReviveCount,
  }));
  check(revived.state === 'play' && revived.wave === 2, 'revive continues the same wave ' + JSON.stringify(revived));
  check(revived.coins === 200 && revived.count === 1, 'revive spends 300 points once');
  check(revived.hp.every(h => h > 0) && revived.hp.length === 2, 'everyone returns at partial health');
  check(revived.grace, 'revive grants a short grace period');

  await page.evaluate(() => {
    coins = 250;
    waveReviveGraceT = 0;
    const living = () => party.filter(m => m.hp > 0);
    while (living().length > 1) damage(living()[living().length - 1], living()[0].maxhp * 10, living()[0], { kb: 0 });
    const last = living()[0];
    if (last) damage(last, last.maxhp * 10, last, { kb: 0 });
    while (downed.length && state === 'play') updateDowned(downed[0].t + 1);
  });
  const second = await page.evaluate(() => ({
    state,
    price: wavePartyRevivePrice(),
    afford: coins >= wavePartyRevivePrice(),
  }));
  check(second.state === 'wave_revive' && second.price === 600 && !second.afford, 'second revival doubles cost');

  await page.evaluate(() => wavePartyReviveDecline());
  const end = await page.evaluate(() => ({ state, waveEnd: !!waveEnd }));
  check(end.state === 'dead' && end.waveEnd, 'declining ends the run with the usual screen');
};
