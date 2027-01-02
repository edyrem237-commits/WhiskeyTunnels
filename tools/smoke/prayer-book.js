/** The Nun's prayer book, with real keys and clicks: opening, choosing, praying, closing, old saves. */
const path = require('path');
const os = require('os');
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'prayer book');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.WT_DEV.freeze(true);
    const m = makeMember({ cid: 'cleric', subclass: 'nun', gender: 'Female' }, false),
      mate = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
    Object.assign(m, { x: ctrl.x, y: ctrl.y, z: ctrl.z });
    Object.assign(mate, { x: ctrl.x + 1.5, y: ctrl.y, z: ctrl.z });
    party = [m, mate];
    ctrl = m;
    ents = [];
    m.mana = m.c.mana = 70;
    window.__game.paused = false;
  });
  const key = k => page.keyboard.press(k);
  const until = (f, a) =>
    page.waitForFunction(f, a, { timeout: 5000 }).then(
      () => true,
      () => false
    );
  const is = (f, a) => page.evaluate(f, a);
  const click = async (what, id, button = 'left') => {
    const at = await is(
      ([w, i]) => {
        const c = prayerBookLayout().cells.find(o => o.what === w && (!i || o.id === i));
        return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
      },
      [what, id]
    );
    await page.mouse.click(at.x, at.y, { button });
  };

  const wheel = await is(() => ({
    known: Object.keys(ctrl.known).filter(isPrayer).length,
    off: !ctrl.slots.concat(ctrl.mem).some(id => id && isPrayer(id)) && ctrl.slots.includes('heal'),
    list: !spellListRows(ctrl).some(r => r.items.some(i => isPrayer(i.id))),
  }));
  check(wheel.known === 8 && wheel.off && wheel.list, 'prayers are off the wheel and the spell list; Heal stays on');

  await key('q');
  check(await until(() => prayerBookOpen()), 'her own key opens the book');
  await key('q');
  check(await is(() => !prayerBook && !ctrl.pray), 'with nothing chosen the key just closes it');
  await key('q');
  for (const id of ['restore_health', 'restore_stamina', 'divine_shield', 'bless_health']) await click('prayer', id);
  const chosen = await is(() => ({
    list: ctrl.prayers.join(),
    why: prayerBook.why,
    casting: !!mouse.l || !!ctrl.atk,
    pages: prayerBookLayout().cells.filter(c => c.what === 'prayer').length,
  }));
  check(
    chosen.list === 'restore_health,restore_stamina,divine_shield' && /most/.test(chosen.why) && !chosen.casting && chosen.pages === 8, // prettier-ignore
    'clicks choose three and say why not a fourth, and never attack ' + JSON.stringify(chosen)
  );
  await page.screenshot({ path: path.join(os.tmpdir(), 'wt-prayer-book.png') });
  await click('ribbon', 'restore_stamina');
  await key('Escape');
  check(
    await is(() => !prayerBook && !ctrl.pray && ctrl.prayers.join() === 'restore_health,divine_shield'),
    'a ribbon takes one off; Esc closes without praying and keeps the choices'
  );
  await key('q');
  await page.mouse.click(40, 40, { button: 'right' });
  check(await is(() => !prayerBook && !ctrl.pray && ctrl.prayers.length === 2), 'right click closes it too');
  await key('q');
  const moved = await is(() => ctrl.x);
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  check(await is(x => !!prayerBook && ctrl.x !== x, moved), 'the game keeps running under the book');
  await is(() => Object.assign(party[1], { x: ctrl.x + 1, y: ctrl.y }));
  await key('q');
  check(await until(() => !prayerBook && !!ctrl.pray), 'the key again closes the book and begins praying');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(os.tmpdir(), 'wt-prayer-progress.png') });
  await page.mouse.click(900, 300, { button: 'right' });
  check(await is(() => !ctrl.pray && ctrl.prayers.length === 2), 'right click stops the prayer');
  await key('q');
  await key('q');
  await key('q');
  check(await is(() => !ctrl.pray && !prayerBook), 'the key stops a prayer as before');
  await is(() => (ctrl.mana = 5));
  await key('q');
  await key('q');
  check(
    await is(() => !ctrl.pray && ctrl.prayers.length === 2),
    'too little mana begins nothing and keeps the choices'
  );

  // rebound key
  await is(() => {
    ctrl.mana = 70;
    KB.ultimate = 'h';
  });
  await key('q');
  const stays = await is(() => !prayerBook);
  await key('h');
  check(stays && (await is(() => !!prayerBook)), 'the book follows the rebound key');
  await is(() => {
    KB.ultimate = 'q';
    prayerBook = null;
  });

  const old = await is(() => {
    const d = JSON.parse(JSON.stringify(pickKeys(ctrl, MEMBER_SAVED)));
    Object.assign(d, {
      slots: ['restore_health', 'heal', 'bless_health', null, null, null, null, null],
      mem: ['divine_shield'],
      spell: 'restore_health',
      hand: 'spell',
      storyId: 'player',
    });
    const r = restoreMember(d);
    return { slots: r.slots.join(), mem: r.mem.join(), spell: r.spell, known: Object.keys(r.known).filter(isPrayer).length }; // prettier-ignore
  });
  check(
    old.slots === ',heal,,,,,,' && !old.mem && old.spell === 'heal' && old.known === 8,
    'an old save frees the prayers’ places on the wheel and loses nothing ' + JSON.stringify(old)
  );
  await page.close();
};
