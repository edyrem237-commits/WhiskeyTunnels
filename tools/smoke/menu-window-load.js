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
      const scene = attractPane.closest('.menu-live-scene'),
        mask = getComputedStyle(scene).maskImage || getComputedStyle(scene).webkitMaskImage || '';
      return scene && /window-glass\.webp/.test(mask);
    }),
    'the live scene wrapper is masked to the glass opening'
  );
  check(
    await page.evaluate(() => {
      const frame = getComputedStyle(attractPane.closest('.menu-live'), ':after').maskImage || '';
      return !frame || frame === 'none';
    }),
    'the frame overlay on the menu window is not masked'
  );
  check(
    await page.evaluate(() => getComputedStyle(document.getElementById('c')).visibility === 'hidden'),
    'the full-screen game canvas is hidden while the fight shows in the menu window'
  );
  check(
    await page.evaluate(() => {
      const before = getComputedStyle(document.querySelector('.menu-shell'), '::before');
      return /window-glass\.webp/.test(before.maskImage || before.webkitMaskImage || '');
    }),
    'the loading plate uses the same glass mask as the live scene'
  );
  check(
    await page.evaluate(() => {
      const after = getComputedStyle(document.querySelector('.menu-live'), ':after');
      return /frame-overlay|gothic-frame|brass-frame|runes-frame|embers-frame/.test(after.backgroundImage || '');
    }),
    'the live menu uses the iron-only frame overlay, not the still window frame picture'
  );
  check(
    await page.evaluate(() => {
      attractPane.style.display = 'none';
      const live = document.querySelector('.menu-live').getBoundingClientRect();
      const clean = (x, y) => {
        let el = document.elementFromPoint(x, y);
        for (let n = 0; el && n < 12; n++, el = el.parentElement) {
          if (/window\.webp/.test(getComputedStyle(el).backgroundImage || '')) return false;
        }
        return true;
      };
      return clean(live.x + 18, live.y + 42) && clean(live.x + live.width - 18, live.y + 42);
    }),
    'with the canvas hidden, no layer paints the still window picture in the corners'
  );
  check(
    await page.evaluate(async () => {
      const i = new Image();
      i.src = 'ui/window-frame-overlay.webp';
      await i.decode();
      const g = Object.assign(document.createElement('canvas'), { width: 608, height: 843 }).getContext('2d');
      g.drawImage(i, 0, 0);
      const clear = x => g.getImageData(x, 260, 1, 583).data.every((v, n) => n % 4 !== 3 || v < 16);
      return [7, 8, 600, 601].every(clear);
    }),
    'the classic live frame carries no painting outside its iron'
  );
  check(
    await page.evaluate(async () => {
      const read = async src => {
        const i = new Image();
        i.src = src;
        await i.decode();
        const g = Object.assign(document.createElement('canvas'), { width: 608, height: 843 }).getContext('2d');
        g.drawImage(i, 0, 0);
        return g.getImageData(0, 0, 608, 843).data;
      };
      for (const t of ['gothic', 'brass', 'runes', 'embers']) {
        const frame = await read('ui/themes/' + t + '-frame.webp'),
          live = await read('ui/themes/' + t + '-frame-overlay.webp');
        if (frame.some((a, n) => n % 4 === 3 && a > 245 && live[n] < 200)) return false;
      }
      return true;
    }),
    'the themed live frames keep every solid pixel of their frame, so the fight cannot show through'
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
