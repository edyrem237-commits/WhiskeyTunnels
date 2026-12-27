// Small pictures are stamped from shared sheets when there is a graphics chip (js/12-actors.js). The test browser has
// none, so they are switched on here: the picture must come out the same either way.
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => failures.push('sheets pageerror: ' + e.message));
  await page.goto(base + 'index.html?dev=waves-1&seed=5&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    SET.renderScale = 22;
    applyRenderScale();
    for (let i = 0; i < 40; i++) {
      g.update(0.05);
      g.render();
    }
    const picture = on => {
      sheetsOn = on;
      for (let i = 0; i < 4; i++) g.render();
      return worldCtx.getImageData(0, 0, VW, VH).data;
    };
    const apart = picture(false),
      together = picture(true);
    let off = 0;
    for (let i = 0; i < apart.length; i += 4)
      if (Math.abs(apart[i] - together[i]) + Math.abs(apart[i + 1] - together[i + 1]) > 40) off++;
    return { sheets: sheets.length, off: +((off / (apart.length / 4)) * 100).toFixed(2) };
  });
  check(r.sheets > 0 && r.off < 0.5, 'stamping from shared sheets looks the same ' + JSON.stringify(r));
  await page.close();
};
