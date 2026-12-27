// Every theme loads its colours, font and pictures, on the page and on the canvas, and the choice is kept.
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  watch(page, 'themes');
  const loading = new Set();
  page.on('request', r => loading.add(r));
  for (const done of ['requestfinished', 'requestfailed']) page.on(done, r => loading.delete(r));
  const ready = () =>
    page.waitForFunction(() => window.__game && window.__game.state === 'menu' && gameArt.arch && recRun.names);
  await page.goto(base + (base.includes('?') ? '&' : '?') + 'noattract=1');
  await ready();
  check((await page.evaluate(() => themeOf())) === 'classic', 'the usual look is the default');
  check(
    await page.evaluate(() => UI.slate === '#252527' && UI.display.startsWith('Cormorant')),
    'the canvas has the usual colours'
  );
  await page.click('#openSet');
  const seen = new Set();
  for (const id of await page.evaluate(() => Object.keys(THEMES))) {
    await page.click(`#sTheme [data-theme=${id}]`);
    const s = await page.evaluate(async () => {
      const bare = themeOf() === 'plain';
      if (!bare) await Promise.all([gameArt.arch.decode(), gameArt.wood.decode()]);
      await new Promise(requestAnimationFrame);
      const root = getComputedStyle(document.documentElement),
        family = UI.display.split(',')[0].replace(/['"]/g, ''),
        urls = (bare ? [] : ['arch', 'back', 'window']).map(
          k => root.getPropertyValue('--art-' + k).match(/url\(["']?([^"')]+)/)[1]
        ),
        files = await Promise.all(urls.map(u => fetch(u).then(r => r.ok)));
      await document.fonts.load(uiDisplay(20));
      const light = c => [1, 3, 5].reduce((n, i) => n + parseInt(c.slice(i, i + 2), 16), 0) / 3;
      return {
        plain: Object.entries(UI).every(([k, v]) => k === 'display' || /^#[0-9a-f]{6}$/.test(v)),
        same: Object.keys(UI).every(k => ['muted', 'dim'].includes(k) || UI[k] === root.getPropertyValue('--' + k).trim()), // prettier-ignore
        dark: ['face', 'slate', 'raised', 'ink'].every(k => light(UI[k]) < 70),
        light: ['paper', 'text', 'on'].every(k => light(UI[k]) > 150),
        font: bare || [...document.fonts].some(f => f.family.replace(/['"]/g, '') === family && f.status === 'loaded'),
        files: files.every(Boolean),
        shape: bare
          ? !gameArt.arch.naturalWidth && root.getPropertyValue('--art-arch').trim() === 'none'
          : Math.abs(gameArt.arch.naturalWidth / gameArt.arch.naturalHeight - 490 / 197) < 0.01,
        checked: document.querySelectorAll('#sTheme [aria-checked=true]').length,
        saved: JSON.parse(localStorage.getItem('wt-settings-v1')).theme,
        look: UI.slate + UI.display,
      };
    });
    const { look, checked, saved, ...good } = s;
    seen.add(look);
    check(
      Object.values(good).every(Boolean) && checked === 1 && saved === id,
      `${id} is complete ${JSON.stringify(s)}`
    );
  }
  check(seen.size === 6, 'every theme looks different');
  while (loading.size) await page.waitForTimeout(50); // leaving the page cuts off pictures still on their way
  await page.reload();
  await ready();
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'plain', 'the choice is kept');
  // a run draws in each theme; a change in the middle of it changes nothing else
  while (loading.size) await page.waitForTimeout(50);
  await page.goto(base + (base.includes('?') ? '&' : '?') + 'noattract=1&dev=waves-1');
  await page.waitForFunction(() => window.__game && window.__game.state === 'play' && recRun.names);
  check(
    await page.evaluate(() => {
      window.__game.paused = true;
      const before = JSON.stringify(window.WT_DEV.state());
      for (const id of Object.keys(THEMES)) {
        applyTheme(id);
        for (const open of [false, true]) {
          invOpen = open;
          render();
        }
        invOpen = false;
      }
      return before === JSON.stringify(window.WT_DEV.state());
    }),
    'themes change in a run without touching it'
  );
  // a long banner stays clear of the panel at the top right, in every lettering
  const box = await page.evaluate(() => {
    banner('LEVEL 5 POWER SPIKE · PRESS L FOR LEVELS', '#f0ede4');
    return Object.keys(THEMES).map(id => {
      applyTheme(id);
      const { w, by } = bannerBox();
      return w <= VW - 464 && (by >= 86 || VW / 2 + w / 2 <= VW - 300);
    });
  });
  check(box.every(Boolean), 'the banner fits ' + JSON.stringify(box));
  await page.close();
};
