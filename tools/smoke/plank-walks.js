// The plank walks of The Islands: a plain walk tile belongs to the ground (js/37-ground.js) and is not sorted among the
// things that stand on it, one at an edge still is, and both are there in the picture.
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => failures.push('plank walks pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=islands&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const g = window.__game,
      walks = [];
    g.paused = true;
    SET.renderScale = 22;
    applyRenderScale();
    seen.fill(1);
    for (let i = 0; i < 40; i++) g.update(0.05);
    g.render();
    const sorted = new Set(draws.filter(o => o.cliff).map(o => o.y * MW + o.x));
    let flat = 0,
      twice = 0,
      dark = 0,
      edges = 0;
    for (let y = 1; y < MH - 1; y++)
      for (let x = 1; x < MW - 1; x++) {
        const i = y * MW + x,
          at = toScreenZ(x + 0.5, y + 0.5, elev[i]);
        if (map[i] !== 9 || at.x < 300 || at.x > VW - 300 || at.y < 120 || at.y > VH - 160) continue;
        if (!flatWalk(x, y)) {
          if (sorted.has(i)) edges++;
          continue;
        }
        flat++;
        if (sorted.has(i)) twice++;
        walks.push(at);
      }
    for (const p of walks) {
      const c = worldCtx.getImageData(p.x, p.y, 1, 1).data;
      if (c[0] + c[1] + c[2] < 20) dark++;
    }
    return { flat, twice, dark, edges };
  });
  check(r.flat > 20 && !r.twice && r.edges > 0, 'plain walk tiles are drawn with the ground ' + JSON.stringify(r));
  check(r.dark < r.flat * 0.1, 'no walk tile is missing from the picture ' + JSON.stringify(r));
  await page.close();
};
