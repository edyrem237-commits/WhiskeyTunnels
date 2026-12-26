// Menu art keeps its own shape at every window size. Browser zoom at 75% is a window 4/3 as large to the page.
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 945 } });
  watch(page, 'menu sizes');
  const screens = {
    home: [],
    party: ['#play', '[data-mode=dungeon]'],
    story: ['#play', '[data-mode=story]'],
    multiplayer: ['#openMultiplayer'],
    settings: ['#openSet'],
  };
  const sizes = [[1920, 945], [2560, 1260], [3840, 1900], [3440, 1300], [1280, 600], [1024, 768], [800, 1100]]; // prettier-ignore
  /** Every arch and window on show, as [what, width / height, share of the window's width]. */
  const art = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.arch, .menu-nav, .menu-shell, .portrait, .slot-fields, .looks')]
        .filter(e => e.getClientRects().length)
        .map(e => ({ e, s: getComputedStyle(e, ':before') }))
        .filter(({ s }) => s.display !== 'none' && /(arch|window)\.webp/.test(s.backgroundImage) && parseFloat(s.width))
        .map(({ e, s }) => ({
          art: /arch\.webp/.test(s.backgroundImage) ? 'arch' : 'window',
          ratio: parseFloat(s.width) / parseFloat(s.height),
          share: e.getBoundingClientRect().width / innerWidth,
          wide: document.getElementById('menu').scrollWidth > innerWidth + 1,
        }))
    );
  for (const [name, clicks] of Object.entries(screens)) {
    await page.setViewportSize({ width: 1920, height: 945 });
    await page.goto(base);
    // the bug recorder reads the scripts again after the start; leaving the page before that is done cuts it off
    await page.waitForFunction(
      () => window.__game && (window.__game.state === 'menu' || window.__game.state === 'attract') && recRun.names,
      null,
      { timeout: 90000 }
    );
    for (const c of clicks) await page.click(c);
    const attractHome = name === 'home' && (await page.evaluate(() => window.__game?.attract));
    const seen = {};
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(w => VW === w, width);
      const all = (seen[width] = await art());
      const bad = all.filter(a => Math.abs(a.ratio / (a.art === 'arch' ? 490 / 197 : 608 / 843) - 1) > 0.01 || a.wide);
      check((all.length > 0 || width < 881) && !bad.length, `${name} art keeps its shape at ${width}x${height} ${JSON.stringify(bad)}`); // prettier-ignore
      if (name === 'home')
        check(
          attractHome ? !all.some(a => a.art === 'window') : all.some(a => a.art === 'window') === width > 880,
          `the home window shows when there is room (live combat replaces it on attract), ${width}`
        );
    }
    check(
      seen[1920].length === seen[2560].length &&
        seen[1920].every((a, i) => Math.abs(a.share - seen[2560][i].share) < 0.005),
      `${name} looks the same at 75% zoom as at 100%`
    );
  }
  // the canvas panels
  await page.goto(base + '?dev=arena');
  await page.waitForFunction(
    () => window.__game && window.__game.state !== 'menu' && gameArt.arch.naturalWidth && recRun.names
  );
  for (const [width, height] of [
    [2560, 1260],
    [1000, 700],
  ]) {
    // prettier-ignore
    await page.setViewportSize({ width, height });
    await page.waitForFunction(w => VW === w, width);
    const off = await page.evaluate(() => {
      const real = ctx.drawImage,
        bad = [];
      let n = 0;
      ctx.drawImage = (img, x, y, w, h) => {
        n++;
        if (Math.abs(w / h / (img.naturalWidth / img.naturalHeight) - 1) > 0.01) bad.push([w, h]);
      };
      woodBackdrop();
      for (const w of [300, 660, 900]) drawArchPanel(20, 118, w, 300);
      ctx.drawImage = real;
      return { n, bad };
    });
    check(off.n === 4 && !off.bad.length, `canvas arches and wood keep their shape at ${width} ${JSON.stringify(off)}`);
  }
  await page.close();
};
