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
      const glass = attractPane.closest('.menu-live-glass'),
        mask = getComputedStyle(glass).maskImage || getComputedStyle(glass).webkitMaskImage || '';
      return glass && /window-glass\.webp/.test(mask);
    }),
    'the live scene wrapper is masked to the glass opening, not the full window rectangle'
  );
  check(
    await page.evaluate(() => {
      const frame = document.querySelector('.menu-live-frame'),
        mask = getComputedStyle(frame).maskImage || getComputedStyle(frame).webkitMaskImage;
      return frame && (!mask || mask === 'none');
    }),
    'the frame overlay on the menu window is not masked'
  );
  check(
    await page.evaluate(() => attractPane.parentElement.classList.contains('menu-live-glass')),
    'the attract canvas sits inside the masked glass wrapper'
  );
  check(
    await page.evaluate(() => getComputedStyle(document.getElementById('c')).visibility === 'hidden'),
    'the full-screen game canvas is hidden while the fight shows in the menu window'
  );
  check(
    await page.evaluate(() => {
      const a = attractPane.getContext('2d').getImageData(6, 6, 1, 1).data[3];
      const b = attractPane.getContext('2d').getImageData(attractPane.width - 7, 6, 1, 1).data[3];
      const c = attractPane.getContext('2d').getImageData(attractPane.width >> 1, (attractPane.height * 0.55) | 0, 1, 1).data[3];
      return a < 16 && b < 16 && c > 128;
    }),
    'the attract pane is transparent outside the glass and opaque inside the opening'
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
