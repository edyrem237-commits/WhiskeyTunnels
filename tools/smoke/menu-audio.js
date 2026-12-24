module.exports = async ({ browser, base, check, watch }) => {
  // Cold audio startup: hold back the real UI click file until after the first Play press.
  // The menu must react without waiting, then play that click once its buffer and the output are ready.
  const cold = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(cold, 'cold menu audio');
  let clickRequested = false,
    releaseClick;
  const clickGate = new Promise(resolve => (releaseClick = resolve));
  await cold.route('**/sounds/ui_click-1.mp3*', async route => {
    clickRequested = true;
    await clickGate;
    await route.continue();
  });
  await cold.goto(base, { waitUntil: 'domcontentloaded' });
  await cold.waitForFunction(() => window.__game && window.__game.state === 'menu');
  for (let i = 0; i < 50 && !clickRequested; i++) await cold.waitForTimeout(20);
  check(clickRequested, 'UI click sound starts preloading before any user input');
  check(await cold.evaluate(() => !WT_SND.ctx), 'audio preloading does not open the output device');
  await cold.click('#play');
  check(await cold.locator('#modes').isVisible(), 'first Play reveals modes while its audio file is still loading');
  check(await cold.evaluate(() => !WT_SND.buffers.ui_click), 'first Play does not wait for sound decoding');
  releaseClick();
  await cold.waitForFunction(() => WT_SND.source.ui_click === 'repo' && WT_SND.last.ui_click !== undefined);
  check(await cold.evaluate(() => WT_SND.stats.played === 1), 'the first Play click plays the actual UI sound once');
  await cold.waitForFunction(() => WT_SND.ready);
  check(await cold.evaluate(() => WT_SND.buffers.swing.length === 3), 'background synth preserves sound variations');
  check(
    await cold.evaluate(() => !!WT_SND.synthWorker && !WT_SND.synthWorkerFailed),
    'placeholder synthesis uses the worker'
  );
  await cold.close();
};
