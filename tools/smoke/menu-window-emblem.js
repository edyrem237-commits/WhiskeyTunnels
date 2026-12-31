// The round shield emblem on the main menu window stays on the arch apex at every viewport size.
const ARCH_APEX_X = 304; // centre of the 608×843 glass path (tools/theme-art.js)

module.exports = async ({ liveMenu, base, check, watch }) => {
  const sizes = [
    [900, 1400],
    [1280, 720],
    [1920, 945],
  ];
  const measure = async page => {
    await page.waitForFunction(() => menu && menu.dataset.screen === 'home', null, { timeout: 30000 });
    await page.waitForFunction(
      () => menu.classList.contains('fight-ready') || menu.classList.contains('menu-still-window'),
      null,
      { timeout: 45000 }
    );
    return page.evaluate(async archApexX => {
      const still = menu.classList.contains('menu-still-window');
      const live = document.querySelector('.menu-live');
      if (!live) return { skip: true };
      const rect = live.getBoundingClientRect();
      if (!rect.width) return { skip: true };
      const pickUrl = raw => (String(raw).match(/url\(["']?([^"')]+)/) || [])[1];
      const overlaySrc =
        pickUrl(getComputedStyle(live, ':after').backgroundImage) ||
        pickUrl(getComputedStyle(document.documentElement).getPropertyValue('--art-frame-live')) ||
        pickUrl(getComputedStyle(document.documentElement).getPropertyValue('--art-frame'));
      const windowSrc = still
        ? pickUrl(getComputedStyle(document.querySelector('.menu-shell'), ':before').backgroundImage)
        : '';
      if (!overlaySrc && !windowSrc) return { err: 'no frame art' };
      const load = async src => {
        const i = new Image();
        i.src = src;
        await i.decode();
        const c = document.createElement('canvas');
        c.width = 608;
        c.height = 843;
        c.getContext('2d').drawImage(i, 0, 0);
        return c.getContext('2d').getImageData(0, 0, 608, 843).data;
      };
      const emblemFd = await load(still && /window\.webp/.test(windowSrc || '') ? windowSrc : overlaySrc);
      let emblemX = 0,
        n = 0;
      for (let y = 50; y < 190; y++)
        for (let x = 200; x < 408; x++) {
          const i = (y * 608 + x) * 4;
          const dx = x - archApexX,
            dy = y - 118;
          if (
            emblemFd[i + 3] > 200 &&
            emblemFd[i] < 80 &&
            emblemFd[i + 1] < 80 &&
            emblemFd[i + 2] < 80 &&
            dx * dx + dy * dy < 55 * 55
          ) {
            emblemX += x;
            n++;
          }
        }
      if (!n) return { err: 'no emblem pixels' };
      emblemX /= n;
      const scale = rect.width / 608;
      const screenDx = (emblemX - archApexX) * scale;
      return { still, screenDx, imgDx: emblemX - archApexX, rectW: rect.width };
    }, ARCH_APEX_X);
  };

  for (const [width, height] of sizes) {
    const page = await liveMenu({ viewport: { width, height } });
    watch(page, 'menu-window-emblem-live-' + width);
    await page.goto(base);
    const r = await measure(page);
    check(
      !r.err && !r.skip && Math.abs(r.screenDx) <= 2,
      `live menu window emblem on the arch apex at ${width}x${height} (Δ${r.screenDx?.toFixed?.(2) ?? r.err}px)`
    );
    await page.close();
  }

  const still = await liveMenu({ viewport: { width: 1280, height: 720 } });
  watch(still, 'menu-window-emblem-still');
  await still.goto(base + 'index.html?noattract=1');
  const rs = await measure(still);
  check(
    !rs.err && !rs.skip && Math.abs(rs.screenDx) <= 2,
    `still menu window emblem on the arch apex (Δ${rs.screenDx?.toFixed?.(2) ?? rs.err}px)`
  );
  await still.close();
};
