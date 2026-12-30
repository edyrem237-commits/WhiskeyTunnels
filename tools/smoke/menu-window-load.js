// The home menu must not show the baked window.webp plate before the live fight has drawn.
module.exports = async ({ liveMenu, base, check, watch }) => {
  const page = await liveMenu({ viewport: { width: 1280, height: 720 } });
  watch(page, 'menu-window-load');
  await page.goto(base);
  await page.waitForFunction(() => menu && menu.dataset.screen === 'home');
  check(
    await page.evaluate(() => {
      const before = getComputedStyle(document.querySelector('.menu-shell'), '::before');
      return !menu.classList.contains('menu-still-window') && !/window\.webp/.test(before.backgroundImage || '');
    }),
    'the home menu does not use the still window picture before attract is ready'
  );
  await page.waitForFunction(() => menu.classList.contains('fight-ready'), null, { timeout: 30000 });
  check(
    await page.evaluate(() => menu.classList.contains('fight-window')),
    'the live fight takes over the window once its first frame is drawn'
  );
  check(
    await page.evaluate(() => {
      const mask = getComputedStyle(attractPane).maskImage || getComputedStyle(attractPane).webkitMaskImage || '';
      return /window-glass\.webp/.test(mask);
    }),
    'the attract canvas is masked to the glass opening, not the full window rectangle'
  );
  check(
    await page.evaluate(() => {
      const live = attractPane.parentElement,
        frame = getComputedStyle(live, ':after').maskImage || getComputedStyle(live, ':after').webkitMaskImage;
      return !frame || frame === 'none';
    }),
    'the frame overlay on the menu window is not masked'
  );
  check(
    await page.evaluate(() => getComputedStyle(document.getElementById('c')).visibility === 'hidden'),
    'the full-screen game canvas is hidden while the fight shows in the menu window'
  );
  const still = await liveMenu({ viewport: { width: 1280, height: 720 } });
  watch(still, 'menu-window-still');
  await still.goto(base + 'index.html?noattract=1');
  await still.waitForFunction(() => menu && menu.dataset.screen === 'home');
  check(
    await still.evaluate(() => menu.classList.contains('menu-still-window')),
    'noattract uses the still window fallback'
  );
  await still.close();
  await page.close();
};
