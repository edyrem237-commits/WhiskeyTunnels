const path = require('path');

/** The spell wheel holds eight chosen spells; the spell list, by category, is where they are chosen. Real keys and mouse. */
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'spell-wheel');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof openSpellList === 'function', null, { timeout: 12000 });
  const is = (f, arg) => page.evaluate(f, arg),
    until = (f, arg) => page.waitForFunction(f, arg, { timeout: 6000 }).then(() => true, () => false), // prettier-ignore
    shot = name => page.screenshot({ path: path.join(shots, 'spell-wheel-' + name + '.png') });
  await is(() => void window.WT_DEV.load('arena', { cls: 'mage', level: 9 }));
  await until(() => state === 'play' && !!ctrl);
  check(await is(() => ctrl.slots.length === 8 && ctrl.slots.filter(Boolean).length === ctrl.slots.indexOf(null)), 'a new mage starts with their first spells on an eight-place wheel'); // prettier-ignore
  await is(() => window.WT_DEV.allSpells());
  const start = await is(() => [ctrl.slots.slice(), ctrl.mem.slice()]);
  check(
    start[0].every(Boolean) && start[1].length === (await is(() => ownSpells(ctrl.c).length)) - 8,
    'the wheel fills up and the rest waits in the list'
  );

  const place = i => is(i => { const o = radialLayout()[i]; return [o.x, o.y]; }, i), // prettier-ignore
    cell = (slot, id) => is(([slot, id]) => { const c = spellListLayout().cells.find(c => c.slot === slot && (slot >= 0 || c.id === id)); return [c.x + c.w / 2, c.y + c.h / 2]; }, [slot, id]), // prettier-ignore
    slots = () => is(() => ctrl.slots.slice());

  // hold the key, point, let go
  await page.mouse.move(640, 400);
  await page.keyboard.down('e');
  await until(() => !!radial);
  await page.mouse.move(...(await place(3)), { steps: 4 });
  await shot('wheel');
  await page.keyboard.up('e');
  check(await until(id => !radial && ctrl.spell === id && ctrl.hand === 'spell', start[0][3]), 'hold, point and let go readies that spell'); // prettier-ignore
  // near the edge the wheel moves in, and a tap must not pick what that puts under the cursor
  await page.mouse.move(20, 400);
  await page.keyboard.press('e');
  check(await until(id => !!radial && ctrl.spell === id, start[0][3]), 'a tap of the key leaves the wheel open');
  await page.mouse.click(...(await place(1)));
  check(await until(id => !radial && ctrl.spell === id, start[0][1]), 'a click readies a spell');

  // the list, from the middle of the wheel
  await page.keyboard.press('e');
  await page.mouse.click(...(await is(() => [radial.cx, radial.cy])));
  check(await until(() => memOpen && !radial), 'the middle opens the spell list');
  const heads = await is(() =>
    spellListLayout()
      .heads.map(h => h.name)
      .join()
  );
  check(heads === 'Fire,Water,Air,Earth,Clerical', 'the list is by category, what a mage can use first: ' + heads);
  await page.mouse.click(...(await cell(-1, start[1][0])));
  await page.mouse.move(...(await cell(1)));
  await shot('list');
  await page.mouse.click(...(await cell(1)));
  let now = await slots();
  check(now[1] === start[1][0] && (await is(id => ctrl.mem.includes(id) && ctrl.spell !== id, start[0][1])), 'click a spell, then a place: it goes there and the old one waits in the list'); // prettier-ignore
  await page.mouse.move(...(await cell(-1, start[0][1])));
  await page.mouse.down();
  await page.mouse.move(...(await cell(2)), { steps: 5 });
  await shot('drag');
  await page.mouse.up();
  check((await slots())[2] === start[0][1], 'a spell can be dragged onto a place');
  now = await slots();
  await page.mouse.click(...(await cell(-1, now[0])));
  await page.mouse.click(...(await cell(7)));
  const traded = await slots();
  check(traded[7] === now[0] && traded[0] === now[7], 'a spell already on the wheel trades places');
  await page.mouse.click(...(await cell(-1, 'heal')));
  await page.mouse.click(...(await cell(2)));
  check((await slots()).indexOf('heal') < 0, 'a mage cannot take a clerical spell');
  await is(() => closeSpellList());
  await is(() => openSpellList());
  await page.mouse.click(...(await cell(4)), { button: 'right' });
  check((await slots())[4] === null, 'a right click clears a place');
  await page.keyboard.press('e');
  check(await until(() => !memOpen && !radial), 'the key closes the list');

  // an empty place asks for its spell at once
  await page.keyboard.press('e');
  await page.mouse.click(...(await place(4)));
  await until(() => memOpen);
  await page.mouse.click(...(await cell(-1, traded[4])));
  check((await slots())[4] === traded[4], 'click an empty place, then one spell, fills it');
  const sound = await is(() => {
    for (let i = 0; i < 8; i++) takeOffSpell(ctrl, i);
    const left = ctrl.slots.filter(Boolean),
      all = left.concat(ctrl.mem).sort().join();
    return { left: left.length, spell: ctrl.spell === left[0], all, known: ownSpells(ctrl.c).sort().join() };
  });
  check(sound.left === 1 && sound.spell && sound.all === sound.known, 'the last spell stays, and none is ever lost');
  await page.close();
};
