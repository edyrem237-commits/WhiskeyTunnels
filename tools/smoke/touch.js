const path = require('path');

/** A phone held sideways: real fingers on the screen, from the menu to a fight and through every panel. */
module.exports = async ({ browser, base, check, watch, shots }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  watch(page, 'touch');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof touchFrame === 'function', null, { timeout: 30000 });
  const cdp = await context.newCDPSession(page),
    wait = ms => page.waitForTimeout(ms),
    fingers = new Map();
  let shrink = 1;
  /** Put a finger down or move it (at: [x, y] in page pixels), or lift it (null). */
  const finger = async (id, at) => {
    const type = !at ? 'touchEnd' : fingers.has(id) ? 'touchMove' : 'touchStart';
    if (at) fingers.set(id, at);
    else fingers.delete(id);
    // asked before the finger lands: a slow machine takes long to answer, and the tap would become a hold
    if (type === 'touchStart') shrink = await page.evaluate(() => pageShrink);
    const touchPoints = [...fingers].map(([id, [x, y]]) => ({ x: x * shrink, y: y * shrink, id }));
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  const spot = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return [(r.x + r.width / 2) / pageShrink, (r.y + r.height / 2) / pageShrink]; }, id); // prettier-ignore
  const tapAt = async (x, y, ms = 60) => {
    await finger(9, [x, y]);
    await wait(ms);
    await finger(9, null);
    await wait(150);
  };
  const tap = async (id, ms) => {
    const at = await spot('t-' + id);
    await tapAt(at[0], at[1], ms);
  };
  const shows = id => page.evaluate(id => { const n = document.getElementById('t-' + id); return !!n && n.offsetWidth > 0; }, id); // prettier-ignore
  const is = (f, arg) => page.evaluate(f, arg);
  const load = async (scene, opts) => {
    await page.evaluate(([s, o]) => void window.WT_DEV.load(s, o), [scene, opts]);
    await wait(400);
  };
  const shot = name => page.screenshot({ path: path.join(shots, 'touch-' + name + '.png') });
  const until = (f, arg) => page.waitForFunction(f, arg, { timeout: 6000 }).then(() => true, () => false); // prettier-ignore

  // the page
  check(await is(() => touchOn && VH === 540 && VW > 1100 && innerWidth === 844), 'the page is laid out for a phone held sideways'); // prettier-ignore
  await shot('menu');
  check(await is(() => [...document.querySelectorAll('a.menu-editor')].filter(a => a.offsetWidth > 0).length === 2), 'the editor and character creator buttons show on a phone'); // prettier-ignore

  // walking, sprinting, and doing two things at once
  await load('arena', { cls: 'knight' });
  const hotbar = () => uiCtx.getImageData((beltLeft() + beltWidth() / 2) * uiRes, (beltTop() + 10) * uiRes, 1, 1).data[3] > 0; // prettier-ignore
  check(await until(hotbar), 'health and the hotbar are drawn at the bottom');
  const from = await is(() => [ctrl.x, ctrl.y]);
  await finger(1, [130, 420]);
  await finger(1, [180, 420]);
  await wait(300);
  const at = await is(() => ({ dx: ctrl.x - ctrl.y, sprint: ctrl.sprint, face: mouse.sx > VW / 2 }));
  check(at.dx > from[0] - from[1] + 0.3 && !at.sprint && at.face, 'the stick walks right on the screen, facing that way'); // prettier-ignore
  await finger(1, [260, 420]);
  await wait(150);
  check(
    await is(() => !ctrl.sprint && ctrl.sta === maxSta(ctrl)),
    'pushing the stick right out still walks and costs no stamina'
  );
  // straight to the button: Chromium's fake fingers can't lift the second one and leave the first down
  const tapRun = () => is(() => { for (const type of ['pointerdown', 'pointerup']) document.getElementById('t-sprint').dispatchEvent(new PointerEvent(type, { pointerId: 77, bubbles: true })); }); // prettier-ignore
  await tapRun();
  check(await until(() => ctrl.sprint), 'the Sprint button makes the stick run');
  await shot('sprint');
  await tapRun();
  check(await until(() => !ctrl.sprint), 'and pressed again it walks');
  await tapRun();
  check(await until(() => ctrl.sprint), 'and once more it runs');
  await is(() => void (ctrl.sta = 0.5));
  check(await until(() => !touchRun && !ctrl.sprint), 'out of stamina it goes back to walking by itself');
  await is(() => void (ctrl.sta = maxSta(ctrl)));
  await finger(2, await spot('t-jump'));
  check(await until(() => ctrl.z > groundZ(ctrl) + 0.05), 'the other thumb jumps while walking');
  await finger(2, null);
  await finger(1, null);
  await wait(100);
  check(await is(() => !moveStick.x && !moveStick.y && !keys[KB.sprint]), 'letting go stops');

  // a finger resting on a companion lists their orders
  await load('arena', { party: 'knight,cleric' });
  const mate = await is(() => { ents = []; const s = bodyScreen(party[1]); return [s.x, s.y]; }); // prettier-ignore
  await tapAt(mate[0], mate[1], 650);
  check(await is(() => !!orderMenu && orderMenu.m === party[1]), 'holding a finger on a companion opens their orders');
  await shot('orders');
  const post = await is(() => { const o = orderLayout().out.find(q => q.row && q.row.id === 'point'); return [o.x + 60, o.y + 12]; }); // prettier-ignore
  await tapAt(post[0], post[1]);
  check(await until(() => !orderMenu && party[1].rts.post === 'point'), 'a tap gives the order');

  // fighting: a tap turns you to the nearest enemy and strikes, also one behind you
  /** One strong, still enemy at this many tiles, dx and dy in world directions. */
  const foe = (dx, dy) =>
    is(
      ([dx, dy]) => {
        window.WT_DEV.clear();
        window.WT_DEV.freeze(true);
        window.WT_DEV.spawn('grunt', 1);
        Object.assign(ents[0], { x: ctrl.x + dx, y: ctrl.y + dy, hp: 9e5, maxhp: 9e5 });
        ctrl.sta = maxSta(ctrl);
      },
      [dx, dy]
    );
  const wounded = () => until(() => ents[0] && ents[0].hp < ents[0].maxhp);
  await foe(-1.1, 0);
  await tap('attack');
  await tap('attack');
  check(await wounded(), 'tapping Attack hits the enemy behind you');
  await finger(1, await spot('t-guard'));
  // pressed during a swing, the guard comes up when the swing ends
  check(await until(() => ctrl.blocking), 'holding Guard blocks');
  await finger(1, null);
  await wait(120);
  check(await is(() => !ctrl.blocking), 'letting go of Guard stops blocking');
  await load('arena', { cls: 'ranger' });
  await foe(2.5, -1);
  await tap('attack');
  check(await wounded(), 'one tap draws the bow, aims and hits');
  await foe(4, 4);
  await finger(1, await spot('t-attack'));
  const pad = await spot('t-attack');
  await finger(1, [pad[0], pad[1] - 60]);
  await wait(300);
  check(await is(() => ctrl.bowDrawing && mouse.sy < VH / 2 - 60), 'dragging the pad aims that way with the bow drawn');
  await shot('bow');
  await finger(2, await spot('t-cancel'));
  await finger(2, null);
  await finger(1, null);
  await wait(200);
  check(await is(() => !ctrl.bowDrawing && !projs.length), 'Cancel puts the arrow back');

  // magic
  await load('arena', { cls: 'mage', level: 9 });
  await is(() => window.WT_DEV.allSpells());
  await tap('ability');
  check(await until(() => !!radial && VW / 2 === radial.cx), 'Spells opens the spell wheel in the middle');
  await shot('spells');
  const fits = await is(() => radialLayout().every(o => o.x > 50 && o.x < VW - 50 && o.y > 20 && o.y < VH - 20));
  const apart = await is(() => radialLayout().every((a, i, all) => all.every((b, k) => k <= i || Math.abs(a.x - b.x) > 96 || Math.abs(a.y - b.y) > 38))); // prettier-ignore
  check(apart, 'and none lies over another');
  check(fits, 'every spell of the wheel is on the screen');
  await tapAt(...(await is(() => [radial.cx, radial.cy])));
  check(await until(() => memOpen && !radial), 'a tap on its middle opens the spell list');
  await shot('spell-list');
  const spellCell = (slot, id) => is(([slot, id]) => { const c = spellListLayout().cells.find(c => c.slot === slot && (slot >= 0 || c.id === id)); return [c.x + c.w / 2, c.y + c.h / 2]; }, [slot, id]); // prettier-ignore
  check(await is(() => { const L = spellListLayout(); return L.x >= 0 && L.y >= 0 && L.x + L.w <= VW && L.y + L.h <= VH; }), 'the list fits on the phone'); // prettier-ignore
  const spare = await is(() => ctrl.mem[0]);
  const targetSlot = await is(id => (isSpecialSpell(id) ? ctrl.slots.findIndex(isSpecialSpell) : 2), spare);
  await tapAt(...(await spellCell(-1, spare)));
  await tapAt(...(await spellCell(targetSlot)));
  check(await is(([i, id]) => ctrl.slots[i] === id, [targetSlot, spare]), 'two taps put a spell on the wheel');
  await is(() => closeSpellList());
  await is(() => {
    ctrl.spell = 'fireball';
    ctrl.hand = 'spell';
  });
  await foe(4, 1);
  await wait(100);
  await tap('attack', 200);
  check(await wounded(), 'the pad casts the readied spell at the enemy');
  await is(() => (ctrl.hand = 'weapon'));
  await tap('ultimate');
  check(await until(() => !!book), 'Glyph opens the page and it stays open');
  const paper = await is(() => bookLayout());
  await finger(1, [paper.x + 60, paper.y + 60]);
  for (let i = 1; i < 8; i++) await finger(1, [paper.x + 60 + i * 15, paper.y + 60 + i * 12]);
  await finger(1, null);
  check(await is(() => book && book.strokes.length === 1 && book.strokes[0].length > 4), 'a finger draws on the page');
  await shot('glyph');
  await tap('cast');
  check(await until(() => !book && !keys[KB.ultimate]), 'Cast lets the glyph go');

  // the satchel: look, use, move
  await is(() => {
    ctrl.inv = [{ id: 'bandage', x: 0, y: 0, rot: 0 }];
    ctrl.hp = ctrl.maxhp / 2;
  });
  await tap('pack');
  await wait(100);
  const cell = (x, y) => is(([x, y]) => { const L = invLayout(); return [L.gx + (x + 0.5) * CELL, L.gy + (y + 0.5) * CELL]; }, [x, y]); // prettier-ignore
  const a = await cell(0, 0),
    b = await cell(4, 3);
  await finger(1, a);
  await finger(1, [a[0] + 30, a[1] + 20]);
  await finger(1, b);
  await wait(100);
  await finger(1, null);
  await wait(200);
  check(await is(() => !held && ctrl.inv[0].x === 4 && ctrl.inv[0].y === 3), 'dragging moves an item in the satchel');
  await tapAt(...b);
  check((await is(() => ctrl.inv.length === 1 && !held)) && (await shows('take')), 'a tap only shows the item and offers to use it'); // prettier-ignore
  await shot('pack');
  await tap('take');
  check(await until(() => !ctrl.inv.length), 'the button uses it');
  await tap('close');
  check(await until(() => !invOpen), 'Close shuts the satchel');

  // the hotbar: tap to ready, hold healing to choose
  const slot = i => is(i => [beltLeft() + ((i + 0.5) * beltWidth()) / 4, beltSlotRowY(beltTop()) + 30], i);
  await tapAt(...(await slot(1)));
  check(await until(() => ctrl.hand === 'secondary'), 'tapping a hotbar slot readies it');
  await finger(1, await slot(3));
  check(await until(() => !!healRad), 'holding the healing slot opens its choices');
  await finger(1, null);
  await wait(100);

  // building
  await is(() => {
    window.WT_DEV.clear();
    window.WT_DEV.rich();
  });
  await tap('menu');
  await tap('menu-scores');
  check(await is(() => scoresOpen), 'the menu opens the leaderboard');
  await shot('leaderboard');
  await tap('menu');
  await tap('menu-scores');
  check(await is(() => !scoresOpen), 'and closes it');
  await tap('menu');
  await tap('menu-build');
  check(await is(() => buildOn), 'the menu turns build mode on');
  await tapAt(660, 200);
  const count = await is(() => forts.length);
  const piece = await is(() => { const P = buildPanel(); return [P.bx + (P.bw + 8) * 1.5, P.by + 30]; }); // prettier-ignore
  await tapAt(...piece);
  check(await is(() => buildKind === 1), 'tapping a piece picks it');
  await tapAt(660, 250);
  await tap('place');
  check(await is(n => forts.length === n + 1, count), 'Place puts it where the finger pointed');
  await tapAt(...(await is(() => { const P = buildPanel(); return [P.bx + P.bw / 2, P.by + 30]; }))); // prettier-ignore
  const placed = await is(() => forts.length);
  await finger(1, [760, 230]);
  for (const x of [800, 860, 936]) {
    await finger(1, [x, 230 + (x - 760) / 2]);
    await wait(40);
  }
  await finger(1, null);
  await wait(100);
  check(await is(n => forts.length === n && buildLine && buildLine.held && plannedTiles().length === 5, placed), 'a finger draws a line that waits for Place'); // prettier-ignore
  await shot('build');
  await tap('place');
  check(await is(n => forts.length === n + 5 && !buildLine, placed), 'Place builds the whole line');
  await tap('close');

  // the levels screen: drag to look around, tap a row, then its button
  await is(() => {
    skillsOpen = true;
    skillTab = 'perks';
    resetSkillsNav();
    ctrl.points = 2;
  });
  await wait(100);
  await finger(1, [300, 250]);
  await finger(1, [300, 230]);
  await wait(60);
  await finger(1, [300, 150]);
  await wait(100);
  await finger(1, null);
  check(await is(() => skillsOpen && (skillsScroll > 20 || skillLayout().tall <= skillLayout().body.h)), 'a finger scrolls the levels screen'); // prettier-ignore
  const place = pick =>
    is(pick => {
      const L = skillLayout(),
        r = pick ? skillsActionRect(L) : L.rows[0];
      return [r.x + 30, r.y + 15];
    }, pick);
  await is(() => skillsScrollBy(-999));
  await tapAt(...(await place(false)));
  await tapAt(...(await place(true)));
  check(await is(() => ctrl.points === 1), 'a tap picks a perk and a tap on the button takes it');
  await shot('tree');
  await tap('close');

  // the campaign: talking, the world map, the village from above, giving orders
  await load('village-burned', { talk: false });
  await is(() => openDialogue([{ speaker: 'venor', text: 'One.' }, { speaker: 'venor', text: 'Two.' }])); // prettier-ignore
  await tapAt(600, 200);
  check(await until(() => dialogue && dialogue.i === 1), 'a tap goes on to the next line');
  await tapAt(600, 200);
  check(await until(() => !dialogue), 'and closes the last one');
  await is(() => openWorldMap());
  await wait(200);
  await shot('map');
  const stay = await is(() => { const r = worldMapLayout().back; return [r.x + 20, r.y + 20]; }); // prettier-ignore
  await tapAt(...stay);
  check(await until(() => !dialogue), 'the world map closes by its own button');
  await is(() => openManage());
  await wait(1800);
  await finger(1, [500, 250]);
  await finger(2, [600, 250]);
  for (let i = 1; i < 6; i++) await finger(2, [600 + i * 30, 250]);
  await finger(1, null);
  await finger(2, null);
  check(await is(() => dialogue && dialogue.zoom > fitZoom() * 1.05), 'two fingers zoom the village map');
  await shot('village');
  await tap('close');
  await until(() => !dialogue);
  const orders = await is(() => commandHere() && (toggleCommand(), true));
  if (orders) {
    await until(() => document.getElementById('t-all').offsetWidth > 0); // a slow machine draws the buttons later
    await tap('all');
    await until(() => command.sel.size > 0);
    check(await is(() => command.sel.size > 0), 'Select all picks the party');
    const to = await is(() => { const p = toScreen(ctrl.x + 1, ctrl.y - 2); return [p.x, p.y]; }); // prettier-ignore
    await tapAt(...to);
    check(await is(() => party.some(m => m.order)), 'tapping the ground gives the order');
    await tap('close');
    check(await is(() => !command), 'Done leaves command mode');
  }
  check(orders, 'command mode could be tried');

  // held upright the game waits; the other way round and with sides swapped it still fits
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  check(await is(() => touchTurned() && touchTurn.offsetWidth > 0), 'held upright it asks to be turned');
  await page.setViewportSize({ width: 667, height: 375 });
  await wait(400);
  const size = await is(() => [VW, VH]);
  check(size[1] > 520 && size[1] < 560, 'turned again, a smaller phone gets the same height: ' + size);
  await is(() => {
    SET.touchSize = 1.2;
    touchSetup();
  });
  await load('waves-1', { cls: 'mage' });
  await wait(200);
  const over = await is(() => {
    const L = beltLeft(),
      R = L + beltWidth();
    return [...document.querySelectorAll('#touchPads .tb, #touchStick')].filter(n => { const r = n.getBoundingClientRect(); return r.width && r.right / pageShrink > L && r.left / pageShrink < R && r.bottom / pageShrink > beltTop(); }).map(n => n.id); // prettier-ignore
  });
  check(!over.length, 'the largest buttons stay clear of the hotbar ' + over);
  await shot('small');

  // the Mage Musketeer: runes, crouch and bayonet all by thumb, on this small screen with the largest buttons
  await load('arena', { cls: 'ranger' });
  await page.evaluate(() => {
    const { x, y, z } = ctrl;
    RUNES.time = 1.5; // the buttons are what is tested here, not the wait
    party[0] = ctrl = Object.assign(makeMember({ cid: 'ranger', subclass: 'mage_musketeer', gender: 'Female' }, false), { x, y, z }); // prettier-ignore
  });
  await page.waitForTimeout(250);
  await page.evaluate(() =>
    document.querySelectorAll('[id^=dev]').forEach(n => /** @type {HTMLElement} */ (n.style.display = 'none'))
  ); // the dev lab covers the thumb's side
  check((await shows('rune-explode')) && (await shows('rune-pierce')) && (await shows('rune-volley')) && (await shows('bayonet')), 'every rune and the bayonet have a button'); // prettier-ignore
  const clash = await page.evaluate(() => {
    const seen = [...document.querySelectorAll('#touchPads .tb, #touchBar .tb')].filter(n => n.getBoundingClientRect().width);
    const hit = (n, o) => { const a = n.getBoundingClientRect(), b = o.getBoundingClientRect(); return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; };
    return seen.flatMap((n, i) => seen.slice(i + 1).filter(o => hit(n, o)).map(o => n.id + '/' + o.id));
  }); // prettier-ignore
  check(!clash.length, 'no button lies on another ' + clash);
  await tap('crouch');
  check(await until(() => ctrl.crouch), 'a tap on Crouch keeps a Mage Musketeer down');
  await tap('rune-explode');
  check(await until(() => ctrl.runes && ctrl.runes.list.join() === 'explode'), 'tapping a rune inscribes it');
  await tap('rune-volley');
  await page.waitForTimeout(500);
  await shot('mage-musketeer');
  check(await until(() => ctrl.runes.list.join() === 'explode,volley'), 'and another');
  await tap('attack');
  check(await until(() => !!musketLoad(ctrl) && !volleyLeft(ctrl)), 'one tap on Shoot fires the whole volley');
  check(await page.evaluate(() => ctrl.crouch), 'still crouched after the shot');
  await page.waitForTimeout(200);
  check((await shows('load')) && !(await shows('rune-explode')), 'then the reload button is back');
  await tap('crouch');
  check(await until(() => !ctrl.crouch), 'a second tap stands up');
  await context.close();

  // an iPhone: Safari's bars, and sizes that arrive late with no event
  const iphone = await browser.newContext({
    viewport: { width: 750, height: 342 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  });
  const p = await iphone.newPage();
  watch(p, 'touch iphone');
  await p.goto(base + 'index.html?noaudio=1');
  await p.waitForFunction(() => window.WT_DEV && typeof touchFrame === 'function', null, { timeout: 30000 });
  const settled = () => p.waitForFunction(() => { const c = cv.getBoundingClientRect(), b = document.body.getBoundingClientRect(), a = document.getElementById('touchBar').parentElement; return VH === 540 && Math.abs(b.width - innerWidth) < 1 && Math.abs(b.height - innerHeight) < 1 && c.width >= innerWidth - 1 && c.width < innerWidth + 3 && Math.abs(a.offsetWidth - (a.hidden ? 0 : VW)) < 2; }, null, { timeout: 4000 }).then(() => true, () => false); // prettier-ignore
  check(await settled(), 'an iPhone page fills the window');
  await p.click('#play');
  const back = await p.evaluate(() => document.getElementById('menuBack').getBoundingClientRect().bottom / pageShrink);
  check(back <= 540, 'every mode and Back are on the screen: ' + back);
  await p.screenshot({ path: path.join(shots, 'touch-iphone-modes.png') });
  await p.evaluate(() => {
    // what the page last measured is out of date, and nothing says so
    pageFor = '844x390';
    VW = 700;
    cv.style.width = '844px';
  });
  check(await settled(), 'a size that changes without an event is noticed');
  // turned back and forth in play, also faster than the game looks: every button stays where a thumb finds it
  await p.evaluate(() => void window.WT_DEV.load('arena', { cls: 'mage' }));
  for (const [i, ms] of [30, 400, 120, 700, 10].entries()) {
    await p.setViewportSize({ width: 342, height: 660 });
    await p.waitForTimeout(ms);
    await p.setViewportSize({ width: 750, height: i % 2 ? 342 : 390 });
    await p.waitForTimeout(350);
    const lost = await p.evaluate(() =>
      ['attack', 'guard', 'jump', 'sprint', 'use', 'pack', 'menu']
        .map(id => ({ id, r: touchButtons[id].node.getBoundingClientRect() }))
        .filter(({ r }) => !r.width || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)
        .map(o => o.id)
    );
    check((await settled()) && !lost.length, `turned back after ${ms} ms every button is on the screen ${lost}`);
  }
  const typing = await p.evaluate(() => {
    openSettings();
    const field = /** @type {HTMLElement} */ (document.querySelector('#settings input[type=search], #settings input:not([type])'));
    field.focus();
    return touchTyping();
  }); // prettier-ignore
  const before = await p.evaluate(() => VW + 'x' + VH);
  await p.setViewportSize({ width: 750, height: 190 });
  await p.waitForTimeout(400);
  check(typing && before === (await p.evaluate(() => VW + 'x' + VH)), 'the keyboard does not shrink the page');
  await p.setViewportSize({ width: 750, height: 390 });
  await p.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
  check(await settled(), 'and it is right after the keyboard closes');
  await iphone.close();
};
