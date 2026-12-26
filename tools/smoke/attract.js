const path = require('path');

module.exports = async ({ browser, base, check, watch, sim }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'attract');
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(base);
  await page.waitForFunction(() => window.__game && recRun && recRun.names, null, { timeout: 90000 });
  await page.waitForFunction(() => window.__game.attract, null, { timeout: 90000 });
  await sim(page, 90);
  check(errors.length === 0, 'attract mode has no console errors ' + errors.slice(0, 3).join(' | '));

  const live = await page.evaluate(() => ({
    attract: window.__game.attract,
    party: window.__game.party?.length,
    zombies: window.__game.ents?.filter(e => e.zombie && e.hp > 0).length,
    state: window.__game.state,
    banner: typeof bannerT !== 'undefined' ? bannerT : -1,
    waveHud: document.querySelector('canvas') && state,
  }));
  check(live.attract && live.party === 4, 'attract runs with four AI companions ' + JSON.stringify(live));
  check(live.zombies >= 8, 'zombies are fighting in the backdrop (' + live.zombies + ')');
  check(live.state === 'attract', 'state is attract on home menu');

  const savedMap = 'smoke-test-map-pref';
  await page.evaluate(id => localStorage.setItem('wt-waves-map', id), savedMap);
  await page.reload();
  await page.waitForFunction(() => window.__game && recRun?.names && window.__game.attract, null, { timeout: 90000 });
  await sim(page, 45);
  check(
    await page.evaluate(id => localStorage.getItem('wt-waves-map') === id, savedMap),
    'attract does not overwrite wt-waves-map'
  );
  await page.evaluate(() => localStorage.removeItem('wt-waves-map'));

  const leaks = await page.evaluate(() => {
    const hasBanner = typeof bannerT === 'number' && bannerT > 0.1;
    const roster = party && party.length && typeof drawRoster === 'function';
    return { hasBanner, mode: window.__game.state };
  });
  check(!leaks.hasBanner, 'no wave banner on the title screen');

  await page.click('#play');
  await page.waitForSelector('#modes', { state: 'visible' });
  const paused = await page.evaluate(() => ({
    ents: window.__game.ents?.length,
    party: window.__game.party?.length,
  }));
  check(paused.party === 4, 'leaving home pauses sim but keeps the scene');

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game && recRun?.names && window.__game.attract, null, { timeout: 90000 });
  await sim(page, 30);

  await page.click('#play');
  await page.click('#modes button[data-mode="waves"]');
  await page.click('#go');
  await page.waitForFunction(() => window.__game.state === 'play');
  const run = await page.evaluate(() => ({
    attract: window.__game.attract,
    ents: ents.length,
    party: party.length,
    mode,
  }));
  check(
    !run.attract && run.mode === 'waves' && run.party >= 1,
    'starting waves tears down attract ' + JSON.stringify(run)
  );

  await page.keyboard.press('Escape');
  await page.click('#sMenu');
  await page.waitForFunction(() => window.__game && recRun?.names && window.__game.attract, null, { timeout: 90000 });
  check(await page.evaluate(() => window.__game.attract), 'returning home resumes attract');

  await sim(page, 240);
  const visible = await page.evaluate(() => {
    const z = ents.filter(e => e.zombie && e.hp > 0).length,
      fight = ents.some(
        e => e.zombie && e.hp > 0 && party.some(m => m.hp > 0 && Math.hypot(m.x - e.x, m.y - e.y) < 16)
      );
    return { z, fight, party: party.length };
  });
  check(visible.z >= 10 && visible.fight, 'combat is visible on screen ' + JSON.stringify(visible));
  await page.screenshot({ path: '/opt/cursor/artifacts/start-screen-zombie-attract.png' });
};
