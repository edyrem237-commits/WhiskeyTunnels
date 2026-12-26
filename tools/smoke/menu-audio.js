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
  await cold.goto(base + '?noattract=1', { waitUntil: 'domcontentloaded' });
  await cold.waitForFunction(
    () => window.__game && (window.__game.state === 'menu' || window.__game.state === 'attract')
  );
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
  // every sound but the music slots is a recording
  const loaded = await cold.evaluate(() => {
    const S = WT_SND.defs.sounds,
      ids = Object.keys(S).filter(id => S[id].bus !== 'music');
    return {
      total: ids.length,
      synth: ids.filter(id => WT_SND.source[id] !== 'repo' && WT_SND.defs.sounds[id].synth !== null),
      short: ids.filter(id => (WT_SND.buffers[id] || []).length !== S[id].files.length),
      silent: ids.filter(id => WT_SND.buffers[id].some(b => !b.getChannelData(0).some(v => Math.abs(v) > 0.02))),
    };
  });
  check(
    loaded.total > 90 && !loaded.synth.length && !loaded.short.length && !loaded.silent.length,
    'every sound plays recorded files with all their variations ' + JSON.stringify(loaded)
  );
  // a round of a loop ends where it starts: the jump there is no bigger than the ones inside the recording
  const seams = await cold.evaluate(() =>
    Object.keys(WT_SND.defs.sounds)
      .filter(id => WT_SND.defs.sounds[id].loopSeconds)
      .map(id => {
        const src = WT_SND.loopSource(id),
          data = src.buffer.getChannelData(0),
          rate = src.buffer.sampleRate,
          a = Math.round(src.loopStart * rate),
          b = Math.round(src.loopEnd * rate);
        src.stop();
        let off = 0,
          power = 0;
        for (let i = -1000; i < 1000; i++) {
          off += (data[a + i] - data[b + i]) ** 2;
          power += data[a + i] ** 2;
        }
        return { id, off: +Math.sqrt(off / power).toFixed(3) };
      })
  );
  check(seams.length === 7 && seams.every(s => s.off < 0.35), 'loops repeat without a seam ' + JSON.stringify(seams));
  const weatherOn = await cold.evaluate(() => {
    const nodes = ensureWeatherNodes(),
      before = WT_SND.stats.played;
    playWeatherThunder(false);
    playPageTurnSfx();
    return !!(nodes && nodes.rain && nodes.wind) && WT_SND.stats.played === before + 2;
  });
  check(weatherOn, 'rain, wind, thunder and page turns play from recordings');
  await cold.evaluate(() => WT_SND.synthOne('swing', WT_SND.assetCtx));
  check(
    await cold.evaluate(() => WT_SND.buffers.swing.length === 3),
    'a missing file falls back to three placeholders'
  );
  check(
    await cold.evaluate(() => !!WT_SND.synthWorker && !WT_SND.synthWorkerFailed),
    'placeholder synthesis uses the worker'
  );
  await cold.close();
};
