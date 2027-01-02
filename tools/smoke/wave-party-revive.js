/** Zombie Waves: points bring back a dead member while the party still stands; they never undo a wipe. */
module.exports = async ({ browser, base, check, watch, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'wave revive');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });

  const before = await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 7, party: 'knight,mage' });
    wave = 2;
    wphase = 'fight';
    coins = 500;
    const alive = waveShelf().length;
    const mate = party.find(m => m !== ctrl);
    damage(mate, mate.maxhp * 10, ctrl, { kb: 0 });
    const whileDown = waveShelf().length;
    while (downed.length) updateDowned(downed[0].t + 1);
    const post = map && props.find(p => p.type === 'supply_post');
    Object.assign(ctrl, { x: post.x + 0.5, y: post.y + 1.5 });
    useWaveProp(post);
    window.__game.render();
    return { alive, whileDown, tile: waveShelf()[5], state };
  });
  check(before.alive === 5 && before.whileDown === 5, 'no revive for the living or the merely downed');
  check(
    before.state === 'play' && before.tile?.[2] === 100,
    'the dead are offered at the post ' + JSON.stringify(before)
  );

  if (shot) await shot(page, 'wave-revive-tile');

  await page.keyboard.press('6');
  const after = await page.evaluate(() => ({
    coins: Math.floor(coins),
    hp: party.map(m => m.hp / m.maxhp),
    tiles: waveShelf().length,
    price: waveRevivePrice(),
  }));
  check(after.coins === 400 && after.hp.length === 2 && after.hp[1] > 0, 'bought back ' + JSON.stringify(after));
  check(after.tiles === 5 && after.price === 300, 'the tile goes and the price goes up');

  const wiped = await page.evaluate(() => {
    coins = 5000;
    for (const m of party) m.graceT = 0;
    while (party.length) damage(party[party.length - 1], 1e9, party[0], { kb: 0 });
    while (downed.length && state === 'play') updateDowned(downed[0].t + 1);
    return { state, end: !!waveEnd, coins };
  });
  check(wiped.state === 'dead' && wiped.end && wiped.coins === 5000, 'a wipe ends the run ' + JSON.stringify(wiped));
};
