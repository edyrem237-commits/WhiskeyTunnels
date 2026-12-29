// The fight on the main menu: where it shows, that it stays out of sight, sound and the way, and that runs start clean.
module.exports = async ({ liveMenu, base, check, watch }) => {
  const open = async (o = {}) => {
    const page = await liveMenu({ viewport: { width: 1280, height: 720 }, ...o });
    watch(page, 'attract');
    await page.goto(base);
    await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
    return page;
  };
  const on = (page, place) =>
    page.waitForFunction(p => attractOn && menu.classList.contains('fight-' + p), place, { timeout: 30000 });
  const page = await open();
  await on(page, 'window');
  const s = await page.evaluate(() => {
    window.__game.paused = true;
    const store = JSON.stringify(localStorage),
      play = WT_SND.play,
      fill = CanvasRenderingContext2D.prototype.fillText;
    let sounds = 0,
      words = 0,
      near = 0;
    WT_SND.play = () => void sounds++;
    CanvasRenderingContext2D.prototype.fillText = function (...a) {
      if (this === worldCtx || (uiCtx && this === uiCtx)) words++;
      return fill.apply(this, a);
    };
    for (let i = 0; i < 600; i++) {
      attractStep(1 / 30, 'window');
      if (ents.some(e => e.hp > 0 && Math.hypot(e.x - ctrl.x, e.y - ctrl.y) < 8)) near++;
    }
    WT_SND.play = play;
    CanvasRenderingContext2D.prototype.fillText = fill;
    const pic = attractPane.getContext('2d').getImageData(0, 0, attractPane.width, attractPane.height).data,
      colours = new Set();
    for (let i = 0; i < pic.length; i += 4004) colours.add((pic[i] << 16) | (pic[i + 1] << 8) | pic[i + 2]);
    return { state, mode, map: wavesMapId, store: store === JSON.stringify(localStorage), sounds, words, near, party: party.length, colours: colours.size, time: time > 15, width: VW }; // prettier-ignore
  });
  check(s.party === 4 && s.near > 400 && s.colours > 40, 'four companions fight in the window ' + JSON.stringify(s));
  check(!s.sounds && !s.words && s.store && s.time, 'without a sound, a word or anything saved');
  check(s.state === 'menu' && s.mode !== 'waves' && !s.map && s.width === 1280, 'the page keeps its own state');

  // the choice in Settings
  await page.evaluate(() => (window.__game.paused = false));
  await page.click('#openSet');
  await page.selectOption('#sMenuFight', 'behind');
  await page.click('#sClose');
  await on(page, 'behind');
  check(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('wt-settings-v1')).menuFight === 'behind' &&
        getComputedStyle(document.querySelector('.menu-shell'), '::before').display === 'none'
    ),
    'behind the menu, without the window'
  );
  await page.click('#openSet');
  await page.selectOption('#sMenuFight', 'off');
  await page.click('#sClose');
  await page.waitForFunction(() => !/fight-/.test(menu.className));
  check(
    await page.evaluate(() => {
      const before = getComputedStyle(document.querySelector('.menu-shell'), '::before');
      return (
        menu.classList.contains('menu-still-window') &&
        before.display !== 'none' &&
        before.backgroundImage !== 'none' &&
        /window\.webp/.test(before.backgroundImage)
      );
    }),
    'off shows the still window picture'
  );
  await page.evaluate(() => (SET.menuFight = 'window'));
  await on(page, 'window');

  // nothing goes on behind the other screens, and a run starts clean with the map that was picked
  await page.click('#play');
  const still = await page.evaluate(async () => {
    const age = attractAge;
    let draws = 0;
    const plain = worldCtx.fillRect;
    worldCtx.fillRect = function (...a) {
      draws++;
      return plain.apply(this, a);
    };
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
    delete worldCtx.fillRect;
    return attractAge === age && !draws;
  });
  check(still, 'it rests behind the other screens');
  await page.click('#modes button[data-mode="waves"]');
  await page.click('#go');
  await page.waitForFunction(() => window.__game.state === 'play');
  await page.waitForTimeout(200);
  check(
    await page.evaluate(
      () => !attractOn && !attractBusy && mode === 'waves' && wavesMapId !== 'islands' && wave === 0 && !ctrl.ai
    ),
    'a run starts clean'
  );
  await page.evaluate(() => {
    document.getElementById('sMenu').click();
  });
  await on(page, 'window');
  check(true, 'the fight is back after a run');
  await page.close();

  const calm = await open({ reducedMotion: 'reduce' });
  await calm.waitForTimeout(500);
  check(
    await calm.evaluate(() => !attractOn && !/fight-/.test(menu.className)),
    'reduced motion shows the still window'
  );
  await calm.close();
  const phone = await open({ viewport: { width: 390, height: 844 } });
  await phone.waitForTimeout(500);
  check(await phone.evaluate(() => !attractOn), 'a screen without room for the window spends nothing on it');
  await phone.close();
};
