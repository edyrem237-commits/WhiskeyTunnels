const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check, watch, sim, shots, root }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'game');

  // ---- main menu: home, mode selection, party setup, settings, and return to home ----
  const gated = await page.context().newPage();
  await gated.addInitScript(() => (window.WT_LOAD_GATE = true));
  await gated.goto(base);
  await gated.waitForSelector('#loadButton:enabled');
  check(
    await gated.evaluate(() => /** @type {any} */ (document.querySelector('#menu .menu-shell')).inert),
    'the Load screen holds the menu until Load is pressed'
  );
  await gated.click('#loadButton');
  await gated.waitForSelector('#loadGate', { state: 'detached' });
  check(
    await gated.evaluate(() => !document.querySelector('#menu .menu-shell').inert && WT_SND.music.id === 'music_menu'),
    'Load opens the main menu with its music'
  );
  // Enter Dungeons, then return via Escape -> Exit to main menu: menu music must resume
  await gated.click('#play');
  await gated.locator('#modes button', { hasText: 'Dungeons' }).click();
  await gated.click('#go');
  await gated.waitForFunction(() => window.__game && window.__game.state === 'play' && WT_SND.music.cur === null);
  await gated.keyboard.press('Escape');
  await gated.waitForSelector('#sMenu', { state: 'visible' });
  await gated.click('#sMenu');
  await gated.waitForFunction(
    () =>
      window.__game &&
      window.__game.state === 'menu' &&
      WT_SND.music.id === 'music_menu' &&
      WT_SND.music.cur?.id === 'music_menu' &&
      !WT_SND.music.cur.el.paused
  );
  // Simulate a paused/blocked play attempt and verify unlock recovers it
  await gated.evaluate(() => {
    WT_SND.music.cur.el.pause();
    WT_SND.music.cur.blocked = true;
  });
  await gated.evaluate(() => WT_SND.unlock());
  await gated.waitForFunction(() => WT_SND.music.cur?.id === 'music_menu' && !WT_SND.music.cur.el.paused);
  check(
    await gated.evaluate(() => WT_SND.music.cur?.id === 'music_menu' && !WT_SND.music.cur.el.paused),
    'main menu music resumes on return from a run and after a blocked play'
  );
  await gated.close();
  await page.goto(base);
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu');
  check(await page.locator('#play').isVisible(), 'home shows Play');
  check(await page.locator('#openSet').isVisible(), 'home shows Settings');
  check(!(await page.locator('#modes').isVisible()), 'home hides the mode buttons');
  check(!(await page.locator('#partySetup').isVisible()), 'home hides party setup');
  await page.screenshot({ path: path.join(shots, '0-main-menu.png') });
  const historyButton = page.locator('#versionButton');
  const historyPanel = page.locator('#versionHistory');
  await historyButton.click();
  const updates = historyPanel.locator('li');
  const latest = 'Beta ' + (await updates.count());
  check(
    (await historyPanel.isVisible()) &&
      (await historyButton.textContent()).startsWith(latest) &&
      (await updates.first().locator('span').textContent()) === latest,
    'Menu version matches newest history entry'
  );
  const newestNote = () => updates.first().locator('p').textContent();
  const newest = await page.evaluate(() => {
    const [, note, general] = versionNotes[versionNotes.length - 1];
    return { note, general: general && general[1] };
  });
  check(
    await page.evaluate(() => versionNotes.every(n => n[2] && n[2][0] && n[2][1])),
    'every version note has a spoiler-free version'
  );
  check((await newestNote()) === newest.general, 'version history opens spoiler-free');
  await page.evaluate(async () => void (WT_WORD = await WT_fingerprint('sesame'))); // the real word isn't written down
  await page.fill('#versionPhrase', 'sesam');
  await page.waitForTimeout(100);
  check((await newestNote()) === newest.general, 'a wrong phrase keeps version history spoiler-free');
  await page.fill('#versionPhrase', '');
  await page.locator('#versionPhrase').pressSequentially('Sesame');
  await page.waitForFunction(() => versionHistory.classList.contains('specific'));
  check((await newestNote()) === newest.note, 'the phrase shows the full version notes');
  await page.keyboard.press('Escape');
  await historyButton.click();
  check((await newestNote()) === newest.general, 'reopening version history hides the full notes again');
  await page.keyboard.press('Escape');
  check(
    !(await historyPanel.isVisible()) && (await historyButton.evaluate(el => el === document.activeElement)),
    'Escape closes version history and restores focus'
  );
  await page.click('#creditsButton');
  const credits = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('#credits li')].map(li => li.textContent),
    links: [...document.querySelectorAll('#credits a')].map(l => l.getAttribute('href')),
  }));
  check(
    ['Kenney', 'Cormorant', 'three.js', 'PeerJS'].every(n => credits.rows.some(r => r.includes(n))) &&
      credits.links.every(h => h.startsWith('https://') || fs.existsSync(path.join(root, h))),
    'Credits names every outside source and its links lead somewhere'
  );
  await page.keyboard.press('Escape');
  check(!(await page.locator('#credits').isVisible()), 'Escape closes Credits');
  await historyButton.click();
  await historyPanel.locator('button').click();
  check(!(await historyPanel.isVisible()), 'Close returns to the home menu');
  await page.click('#openSet');
  check(await page.locator('#settings').isVisible(), 'home Settings opens');
  const search = page.locator('#sSearch');
  await search.fill('MUSIC');
  check(
    (await page.locator('#sVol tr:visible').count()) === 1 && (await page.locator('#sKeys tr:visible').count()) === 0,
    'settings filters sound rows'
  );
  await search.fill('secondary weapon');
  check(
    (await page.locator('#sKeys tr:visible').count()) === 1 && (await page.locator('#ctl tr:visible').count()) === 1,
    'settings searches bindings and controls guide'
  );
  await search.fill('nothing-matches-this');
  check(await page.locator('#sEmpty').isVisible(), 'settings reports no matches');
  await search.press('Escape');
  check(
    (await search.inputValue()) === '' && (await page.locator('#sSmooth').isVisible()),
    'Escape clears settings search before closing'
  );
  // ---- keyboard map: open from Settings, rebind on the map, undo/redo, discard, presets ----
  await page.click('#sKeyMap');
  check(await page.locator('#keymap').isVisible(), 'Settings opens the keyboard map');
  check((await page.locator('#keymap .km-key[data-key="w"] .km-chip').textContent()) === 'Up', 'map shows W as Up');
  await page.click('#keymap .km-act[data-action="bandage"]');
  await page.click('#keymap .km-key[data-key="p"]');
  check(
    (await page.evaluate(() => [km.draft.bandage, km.draft.plant, KB.bandage].join())) === 'p,z,z',
    'map rebinds on click and swaps the displaced action, unsaved'
  );
  await page.keyboard.press('Control+z');
  check((await page.evaluate(() => km.draft.bandage)) === 'z', 'Ctrl+Z undoes a map rebind');
  await page.keyboard.press('Control+y');
  check((await page.evaluate(() => km.draft.bandage)) === 'p', 'Ctrl+Y redoes it');
  await page.fill('#keymap .km-search', 'bayonet');
  check(
    (await page.locator('#keymap .km-key.hit').count()) === 1 &&
      (await page.locator('#keymap .km-key.hit').getAttribute('data-key')) === 'v',
    'map search highlights the bound key'
  );
  await page.fill('#keymap .km-search', '');
  await page.click('#keymap .km-act[data-action="bandage"]');
  await page.click('#keymap .km-key[data-key="h"]');
  await page.click('#keymap .km-act[data-action="bandage"]');
  await page.click('#keymap .km-key[data-key="control"] >> nth=0');
  check(
    (await page.evaluate(() => km.draft.bandage)) === 'p' &&
      (await page.evaluate(() => !Object.values(KB).some(k => k === 'h' || k === 'control'))) &&
      (await page.locator('#keymap .km-key.reserved[data-key="h"]').count()) === 1,
    'H and Ctrl are turned off: unbound by default and refused by the keyboard map'
  );
  await page.click('#keymap .km-discard');
  check((await page.evaluate(() => km.draft.bandage)) === 'z', 'Discard restores the saved keys');
  await page.click('#keymap .km-preset button >> nth=1');
  check((await page.evaluate(() => km.draft.up + KB.up)) === 'ew', 'ESDF preset loads into the draft only');
  await page.click('#keymap .km-discard');
  await page.click('#keymap .km-close');
  check(
    !(await page.locator('#keymap').isVisible()) && (await page.locator('#sSmooth').isVisible()),
    'map closes back to Settings'
  );
  await page.click('#sClose');
  check(!(await page.locator('#settings').isVisible()), 'Close hides settings');
  await page.click('#openSet');
  await page.keyboard.press('Escape');
  check(!(await page.locator('#settings').isVisible()), 'Escape closes settings from the home menu');
  await page.locator('#play').focus();
  await page.keyboard.press('Space');
  await page.waitForSelector('#modes', { state: 'visible' });
  await page.keyboard.press('Escape');
  check(await page.locator('#play').isVisible(), 'Escape from mode selection returns to home');
  await page.keyboard.press('Space');
  await page.click('#modes button[data-mode="dungeon"]');
  check(await page.locator('#partySetup').isVisible(), 'mode opens party setup');
  await page.keyboard.press('Escape');
  check(
    !(await page.locator('#partySetup').isVisible()) && (await page.locator('#modes').isVisible()),
    'Escape from party setup returns to mode selection'
  );
  await page.keyboard.press('Escape');
  check(await page.locator('#play').isVisible(), 'Escape from modes returns to home again');
  await page.keyboard.press('Space');
  check(!(await historyButton.isVisible()), 'Version history only appears on the home screen');
  check(!(await page.locator('#play').isVisible()), 'Play is replaced by the mode buttons');
  check((await page.locator('#modes button').count()) === 4, 'Play reveals exactly four modes');
  check(await page.locator('#openSet').isVisible(), 'Settings remains available below the modes');
  await page.screenshot({ path: path.join(shots, '0-mode-menu.png') });
  await page.click('#menuBack');
  check(await page.locator('#play').isVisible(), 'Back restores Play');
  for (const [id, label] of [
    ['dungeon', 'Dungeons'],
    ['waves', 'Zombie Waves'],
    ['devtest', 'Dev Test'],
  ]) {
    await page.click('#play');
    await page.click('#modes button[data-mode="' + id + '"]');
    check(await page.locator('#partySetup').isVisible(), label + ' reveals party setup');
    check((await page.locator('#setupTitle').textContent()) === label, label + ' is the selected mode');
    if (id === 'dungeon') {
      for (const cid of await page.evaluate(() => OPEN_CLASS_IDS)) {
        await page.click('#classList [data-cid="' + cid + '"]');
        check(
          await page.evaluate(
            id =>
              partySlots[0].cid === id &&
              document.querySelector('#classList [aria-pressed=true]').dataset.cid === id &&
              document.querySelector('#slots .portrait strong').textContent === CL[id].name &&
              document.querySelector('#roster [data-member="0"] small').textContent === CL[id].name &&
              document.querySelectorAll('#slots .stats progress').length >= 2,
            cid
          ),
          'Class picker updates the selection, emblem and attributes for ' + cid
        );
      }
    }
    const members = page.locator('#roster [data-member]');
    while ((await members.count()) > 2) {
      await members.last().click();
      await page.click('#slots [name=remove]');
    }
    await page.click('#partyAdd');
    check((await members.count()) === 3, label + ' a companion can be added');
    await page.click('#slots [name=remove]');
    check((await members.count()) === 2, label + ' and taken out again');
    // × on a tile takes that one out and leaves whoever is being edited open
    await page.click('#partyAdd');
    await members.first().click();
    const last = await page.evaluate(() => partySlots[2].cid);
    await page.click('#roster .member:nth-child(2) .take-out');
    check(
      await page.evaluate(c => partySize === 2 && partyEdit === 0 && partySlots[1].cid === c, last),
      label + ': × on a tile takes out that companion'
    );
    check((await page.locator('#roster .take-out').count()) === 1, label + ': no × on your own tile');
    if (id === 'waves') {
      await page.click('#wavesMapOpen');
      const maps = await page.evaluate(() =>
        [...document.querySelectorAll('#wavesMapList button')].map(b => b.getAttribute('data-map'))
      );
      check(
        maps.join() ===
          (await page.evaluate(() =>
            waveMapsAvailable()
              .map(o => o.id)
              .join()
          )),
        'the map page lists the maps on the menu ' + maps
      );
      const picture = () => page.evaluate(() => mapBig.toDataURL());
      const field = await picture();
      await page.click('#wavesMapList [data-map=islands]');
      check(
        (await picture()) !== field &&
          (await page.evaluate(() => wavesMapId)) === 'islands' &&
          !(await page.locator('#mapSeedRow').isVisible()),
        'The Islands has its own picture and no seed'
      );
      await page.click('#wavesMapList [data-map=""]');
      check((await picture()) === field, 'the same seed draws the same field');
      await page.click('#mapRoll');
      check((await picture()) !== field, 'New random map draws another field');
      await page.fill('#mapSeed', '481516');
      await page.keyboard.press('Enter');
      check(await page.evaluate(() => mapPage.open && waveSeed === 481516), 'a typed seed is taken');
      await page.screenshot({ path: path.join(shots, '0-map-page.png') });
      await page.keyboard.press('Escape');
      check(
        await page.evaluate(() => !mapPage.open && !partySetup.hidden && mapOpen.textContent.includes('Seed 481516')),
        'Escape closes only the map page, and the bar shows the seed'
      );
    }
    await members.last().click();
    const main = id === 'dungeon' ? 'knight' : 'ranger';
    await page.click('#classList [data-cid="' + main + '"]');
    // the dev test comes after the waves with the same ranger, who is still a musketeer
    if (id !== 'devtest')
      check(await page.evaluate(c => partySlots[1].subclass === c, main), label + ' default subclass');
    await page.click('#slots [data-sub=' + { dungeon: 'bowman', waves: 'musketeer', devtest: 'ranger' }[id] + ']');
    check(
      (await page.locator('#partySetup [name=school], #schoolName').count()) === 0,
      label + ' has no school choice'
    );
    await page.click('#slots [role=tab][data-half=looks]');
    await page.locator('#slots select[name=gender]').selectOption('Female');
    await page.click('#slots [role=tab][data-half=class]');
    await members.first().click();
    check((await page.locator('#slots [name=remove]').count()) === 0, 'you cannot take yourself out of the party');
    await page.click('#classList [data-cid=mage]');
    check(
      (await page.locator('#roster canvas').count()) === 2 &&
        (await page.locator('#slots .kit').textContent()).includes(await page.evaluate(() => IT.tome.name)),
      'each member has a picture and the mage kit updates'
    );
    if (id === 'dungeon') {
      const start = await page.locator('#go').boundingBox();
      check(
        start.y + start.height <= page.viewportSize().height &&
          (await page.evaluate(() => menu.scrollHeight <= menu.clientHeight + 1)),
        'the whole party setup is on one screen, Start included ' + JSON.stringify(start)
      );
      await page.screenshot({ path: path.join(shots, '0-party-setup.png') });
      await page.click('#menuBack');
      check(!(await page.locator('#partySetup').isVisible()), 'Back from party setup returns to mode selection');
      await page.click('#modes button[data-mode="' + id + '"]');
    }
    await page.click('#go');
    await page.waitForFunction(() => window.__game.state === 'play');
    check(
      await page.evaluate(
        id =>
          mode === id &&
          party.length === 2 &&
          ctrl.cid === 'mage' &&
          ctrl.eq.weapon === 'tome' &&
          party[1].eq.weapon === (id === 'waves' ? 'musket' : id === 'dungeon' ? 'crossbow' : 'shortbow') &&
          party[1].gender === 'Female',
        id
      ),
      label + ' starts with the chosen party'
    );
    check(!(await page.locator('#menu').isVisible()), label + ' hides the menu during play');
    if (id === 'waves')
      check(
        await page.evaluate(() => {
          const land = waveLand(481516);
          return zombieSeed === 481516 && elev.every((z, i) => z === land.elev[i]);
        }),
        'the run is on the field that was shown'
      );
    if (id === 'devtest') {
      const lv = await page.evaluate(() => {
        window.__game.paused = true;
        const read = () => party.map(m => [m.level, m.points + m.pathPts, m.maxhp, m.c.stamina]);
        const tap = id => {
          drawDevBar();
          const r = devBarRects.find(r => r.kind === 'level' && r.id === id);
          return devBarClick(r.x + 2, r.y + 2);
        };
        const start = read();
        tap('lv' + LV.maxLevel);
        const top = read();
        tap('up');
        const capped = ctrl.level;
        tap('lv1');
        const back = read();
        gainXp(xpNeed(1), ctrl);
        const organic = ctrl.level;
        tap('down');
        return { start, top, capped, back, organic, max: LV.maxLevel, end: read() };
      });
      check(
        // your points wait for you; a companion has spent theirs
        lv.top.every((m, i) => m[0] === lv.max && m[1] === (i ? 0 : lv.max - 1) && m[2] > lv.start[i][2]) &&
          lv.capped === lv.max &&
          JSON.stringify(lv.back) === JSON.stringify(lv.start) &&
          lv.organic === 2 &&
          JSON.stringify(lv.end) === JSON.stringify(lv.start),
        'Dev Test level tiles jump the party up and back down, and kills still level it ' + JSON.stringify(lv)
      );
      await page.evaluate(() => {
        // Isolate a straight firing lane on the dev stage before leaving this run.
        party = [ctrl];
        ents = [];
        projs = [];
        ctrl.x = 4.5;
        ctrl.y = 7.5;
        ctrl.face = 0;
        for (let i = 0; i < 6; i++) {
          spawnEnemy('grunt', 6.5 + i, 7.5, 10);
          Object.assign(ents[i], { st: 'stun', t: 5 });
        }
        held = { id: 'musket', rot: 0 };
        const r = invLayout().slots.secondary;
        mouse.sx = r.x + 5;
        mouse.sy = r.y + 5;
        invClick(0);
        ctrl.eq.offhand = 'torch';
      });
      await page.keyboard.press('2');
      check(
        await page.evaluate(() => weaponId(ctrl) === 'musket' && ctrl.eq.weapon === 'tome'),
        'secondary is selected without swapping slots'
      );
      const side = await page.evaluate(() => {
        invOpen = true;
        held = null; // with an item in hand, a click out there drops it (floor-items.js)
        const L = invLayout();
        mouse.sx = VW - 40;
        mouse.sy = VH / 2;
        const rightFree = !invClick(0);
        mouse.sx = L.gx + 5;
        mouse.sy = L.gy + 5;
        const gridHit = !!invHit(L, mouse.sx, mouse.sy);
        render();
        invOpen = false;
        return { left: L.x < 40 && L.x + L.pw < VW / 2, rightFree, gridHit };
      });
      check(side.left && side.rightFree && side.gridHit, 'Tab inventory is a left-side panel ' + JSON.stringify(side));
      await page.mouse.move(904, 474);
      await page.mouse.down({ button: 'right' });
      const aim = await page.evaluate(() => {
        const wide = musketSpread(ctrl);
        for (let i = 0; i < 75; i++) update(1 / 60);
        render();
        const cwAim = cursorWorld();
        const wantFace = Math.atan2(cwAim.y - ctrl.y, cwAim.x - ctrl.x);
        return (
          !ctrl.blocking &&
          // Musket faces the height-aware cursor point (the tile under the crosshair), not a screen-centre bearing.
          Math.abs(Math.atan2(Math.sin(ctrl.face - wantFace), Math.cos(ctrl.face - wantFace))) < 1e-6 &&
          wide > musketSpread(ctrl) &&
          Math.abs((musketSpread(ctrl) * 360) / Math.PI - 10) < 0.01
        );
      });
      check(aim, 'right click aligns the musket and narrows spread to ten degrees');
      const result = await page.evaluate(() => {
        // Center the shot so the penetration test is independent of spread.
        const random = rnd;
        rnd = () => 0.5;
        startSwing(ctrl, 'right');
        rnd = random;
        for (let i = 0; i < 48; i++) update(1 / 60);
        return ents.map(e => e.maxhp - e.hp);
      });
      check(result.join(',') === '175,100,100,100,100,0', 'musket damage through six targets: ' + result);
      await page.mouse.up({ button: 'right' });
      await page.keyboard.press('r');
      for (const [key, hand] of [
        ['1', 'weapon'],
        ['3', 'offhand'],
        ['4', 'heal'],
      ]) {
        await page.keyboard.press(key);
        check(
          await page.evaluate(hand => {
            updateWeapons(ctrl, 10);
            return ctrl.hand === hand && ctrl.loads.musket.act === 'cock' && ctrl.aimTime === null;
          }, hand),
          'slot ' + key + ' selects ' + hand + ' and pauses reloading'
        );
      }
      await page.keyboard.press('2');
      check(
        await page.evaluate(() => {
          updateWeapons(ctrl, 0.25);
          startSwing(ctrl, 'right');
          return projs.length === 0 && ctrl.loads.musket.step === 1;
        }),
        'musket cannot fire while it is only cocked'
      );
      await page.evaluate(() => delete ctrl.loads.musket);
      await page.mouse.click(904, 474);
      check(
        await page.evaluate(() => projs.length === 1 && ctrl.loads.musket.step === 0),
        'left click fires a loaded musket and empties it'
      );
      await page.evaluate(() => {
        window.__game.paused = false;
      });
    }
    await page.keyboard.press('Escape');
    await page.click('#sMenu');
    check(await page.locator('#play').isVisible(), label + ' exits to the home menu');
  }

  // ---- dev-test stage ----
  await page.goto(base + 'index.html?stage=devtest');
  await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 15000 });
  let s = await page.evaluate(() => {
    const g = window.__game;
    return {
      problems: g.dataProblems.filter(p => p.level === 'error'),
      party: g.party.length,
      enemies: g.ents.map(e => e.type).sort(),
      props: g.props.length,
      wave: g.wave,
      wphase: g.wphase,
    };
  });
  check(s.problems.length === 0, 'data check has no errors ' + JSON.stringify(s.problems.slice(0, 3)));
  check(s.party >= 1, 'party is placed (' + s.party + ')');
  // The original dev-test area (top-left 36x22) keeps one of each enemy and its chest, crate and barrel;
  // the gym bays to the right add their own targets and props.
  const orig = await page.evaluate(() => {
    const g = window.__game;
    const inOrig = o => o.x < 36 && o.y < 22;
    return {
      enemies: g.ents
        .filter(inOrig)
        .map(e => e.type)
        .sort(),
      props: g.props
        .filter(inOrig)
        .map(p => p.type)
        .sort(),
      bays: window.WT_DEV.bays.map(b => b.id),
      bayForts: g.forts.length,
    };
  });
  check(
    orig.enemies.length === 8 && new Set(orig.enemies).size === 8,
    'dev-test stage has one of each enemy: ' + orig.enemies.join(', ')
  );
  check(
    orig.props.join(',') === 'barrel,chest,crate,trader',
    'dev-test stage has a chest, a crate, a barrel and a trader (' + orig.props.join(',') + ')'
  );
  check(
    orig.bays.join(',') === 'combat,night,biomes,elevation,building,plants,structures' && orig.bayForts === 29,
    'dev-test gym has seven bays and the building bay forts ' + JSON.stringify(orig)
  );
  check(s.wave === 0 && s.wphase === 'build', 'starts in the build phase before wave 1');

  // tree chopping by weapon (data: chopHits, chopOneHitChance, chopRadius), on a copy of the map that is put back
  s = await page.evaluate(() => {
    const keep = map.slice(),
      wood = res.wood,
      seeds = res.seeds,
      out = {};
    const firstTree = () => map.indexOf(2);
    for (const id of ['two_handed_axe', 'one_handed_axe', 'morning_star', 'iron_sword']) {
      map.set(keep);
      treeHp.clear();
      const i = firstTree(),
        n0 = map.filter(t => t === 2).length;
      let hits = 0;
      while (map[i] === 2 && hits < 9) {
        chopSwing(ctrl, IT[id], IT[id].damage, i % MW, Math.floor(i / MW));
        hits++;
      }
      out[id] = { hits, felled: n0 - map.filter(t => t === 2).length };
    }
    map.set(keep);
    treeHp.clear();
    res.wood = wood;
    res.seeds = seeds;
    return out;
  });
  check(s.two_handed_axe.hits === 1, 'two handed axe fells a tree in one hit ' + JSON.stringify(s.two_handed_axe));
  check(
    s.one_handed_axe.hits <= 2,
    'one handed axe fells a tree in one or two hits ' + JSON.stringify(s.one_handed_axe)
  );
  check(s.morning_star.felled > 1, 'morning star cuts several trees at once ' + JSON.stringify(s.morning_star));
  check(s.iron_sword.felled === 1, 'a sword cuts one tree at a time ' + JSON.stringify(s.iron_sword));

  // tree species and plants (js/29-flora.js), on tiles that are put back
  s = await page.evaluate(() => {
    const keep = map.slice(),
      keepF = flora.slice(),
      wood = res.wood,
      seeds = res.seeds,
      out = { trees: {}, bay: {} };
    for (const f of new Set(flora)) if (f) out.bay[f] = 1;
    out.bay = Object.keys(out.bay).length;
    const x = 20,
      y = 60,
      i = y * MW + x;
    for (const id of TREE_IDS) {
      setTree(x, y, id);
      const top = solidTopZ(x, y),
        blocked = solid(x, y);
      treeHp.clear();
      res.wood = 0;
      chopSwing(ctrl, IT.two_handed_axe, 1, x, y);
      out.trees[id] = { top, blocked, wood: res.wood, stump: map[i] === 12, kind: treeKindAt(i) === TREES[id] };
    }
    out.plants = PLANT_IDS.every(id => {
      setPlant(x, y, id);
      return !solid(x, y) && plantKindAt(i) === PLANTS[id] && !treeKindAt(i);
    });
    map.set(keep);
    flora.set(keepF);
    treeHp.clear();
    res.wood = wood;
    res.seeds = seeds;
    out.want = Object.fromEntries(TREE_IDS.map(id => [id, { top: TREES[id].height, wood: TREES[id].wood }]));
    return out;
  });
  check(
    Object.keys(s.trees).length === 5 &&
      Object.entries(s.trees).every(
        ([id, t]) => t.blocked && t.stump && t.kind && t.top === s.want[id].top && t.wood === s.want[id].wood
      ),
    'five tree species block, fall in one two-handed axe hit and give their own wood ' + JSON.stringify(s.trees)
  );
  check(
    s.plants && s.bay === 11,
    'grasses and flowers never block, and the plants bay shows every kind (' + s.bay + ')'
  );

  // every plant leans with the wind, and a gust never makes the wave jump
  s = await page.evaluate(() => {
    const keep = { wind: weather.wind, wave: floraWave, t: floraWaveT, time };
    const mean = w => {
      weather.wind = w;
      let sum = 0;
      for (let k = 0; k < 400; k++) sum += floraSway(k % 20, (k / 20) | 0);
      return sum / 400;
    };
    const out = { left: mean(-0.8), calm: mean(0), right: mean(0.8) };
    time = floraWaveT = 5000;
    const a = floraWave;
    weather.wind = 1;
    time += 1 / 60;
    tickFloraWind();
    out.step = Math.abs(floraWave - a);
    weather.wind = keep.wind;
    floraWave = keep.wave;
    floraWaveT = keep.t;
    time = keep.time;
    return out;
  });
  check(
    s.left < -0.5 && Math.abs(s.calm) < 0.3 && s.right > 0.5 && s.step > 0 && s.step < 0.2,
    'grass and flowers lean with the wind without jumping ' + JSON.stringify(s)
  );

  // a 3D weapon model (tools/fixtures/test-weapon.glb) loads and draws, or is skipped cleanly where WebGL is off
  s = await page.evaluate(async () => {
    const A = Object.assign({}, AN['weapon.iron_sword'], { file: 'tools/fixtures/test-weapon.glb' });
    let info = WT_MODELS.info(A);
    for (let k = 0; k < 100 && (info.state === 'loading' || info.state === 'none'); k++) {
      await new Promise(r => setTimeout(r, 50));
      info = WT_MODELS.info(A);
    }
    const drew = info.state === 'ready' && WT_MODELS.draw(ctx, A, 100, 100, 1, 0, 10);
    return { state: info.state, msg: info.msg, drew };
  });
  check(
    s.state === 'ready' ? s.drew : s.state === 'error' && /WebGL/.test(s.msg),
    '3D weapon model loads and draws: ' + s.state + ', ' + s.msg
  );

  // real input: move, look around, swing, block, open and close panels, perf overlay
  await page.mouse.move(900, 300);
  await page.keyboard.down('d');
  await sim(page, 30);
  await page.keyboard.up('d');
  // sprint (hold Shift while moving) uses stamina
  s = await page.evaluate(() => window.__game.ctrl.sta);
  await page.keyboard.down('Shift');
  await page.keyboard.down('a');
  await sim(page, 20);
  await page.keyboard.up('a');
  await page.keyboard.up('Shift');
  const staAfterSprint = await page.evaluate(() => window.__game.ctrl.sta);
  check(staAfterSprint < s, 'sprinting uses stamina (' + Math.round(s) + ' -> ' + Math.round(staAfterSprint) + ')');
  await page.mouse.down();
  await sim(page, 20);
  await page.mouse.up();
  await sim(page, 30);
  await page.mouse.down({ button: 'right' });
  await sim(page, 1);
  // a swing still under way finishes first
  for (let i = 0; i < 60 && (await page.evaluate(() => !ctrl.blocking)); i++) await sim(page, 1);
  check(
    await page.evaluate(() => ctrl.blocking && ctrl.parryT > 0),
    'melee right click blocks and opens the parry window'
  );
  await page.mouse.up({ button: 'right' });
  await sim(page, 1);
  check(await page.evaluate(() => !ctrl.blocking), 'releasing right click stops blocking');
  for (const k of ['Tab', 'Tab', 'k', 'k', 'q', 'q']) {
    await page.keyboard.press(k);
    await sim(page, 5);
  }
  await page.keyboard.press('Escape'); // closes whatever is open, or opens settings
  await page.keyboard.press('Escape');
  check(
    await page.evaluate(
      () => !invOpen && !book && !radial && document.getElementById('settings').style.display !== 'flex'
    ),
    'Escape dismisses stacked panels without leaving settings open'
  );
  await page.keyboard.press('F3');
  await sim(page, 30);
  s = await page.evaluate(() => window.__game.perf);
  check(s.fps > 0 && s.zombies === 2 && s.enemies === 12, 'perf overlay reports numbers ' + JSON.stringify(s));
  const chip = await page.evaluate(() => perfGpu());
  check(/^(graphics: |GRAPHICS CARD NOT USED)/.test(chip), 'perf overlay names the graphics chip: ' + chip);
  await page.screenshot({ path: path.join(shots, '1-devtest.png') });

  // build a wall, cast spells and the cleric heal through the hooks
  s = await page.evaluate(() => {
    const g = window.__game,
      m = g.ctrl;
    const f = g.addFort('wall', 'wood', 13.5, 11.5, 0);
    g.castSpell(m, 'firebolt', m.x + 3, m.y);
    g.castSpell(m, 'fireball', m.x + 4, m.y + 1);
    render();
    return { forts: g.forts.length, placed: draws.some(o => o.fort === f && o.ghost === undefined) };
  });
  check(s.placed, 'placed wall renders without the preview title and cost');
  check(s.forts >= 1, 'a wall can be built (' + s.forts + ' forts)');

  // the scripted first wave: start it now (N) and let it play out
  await page.keyboard.press('n');
  await sim(page, 60 * 8);
  s = await page.evaluate(() => {
    const g = window.__game;
    return { wave: g.wave, zombies: g.ents.filter(e => e.zombie).length, state: g.state, perf: g.perf };
  });
  check(s.wave === 1, 'wave 1 started (wave ' + s.wave + ')');
  check(s.zombies > 0 || s.state === 'dead', 'zombies spawned (' + s.zombies + ')');
  console.log('     dev-test frame times: ' + JSON.stringify(s.perf));
  s = await page.evaluate(() => window.__game.sound);
  check(s.running && s.ready && s.played > 0, 'sound is running and sounds played ' + JSON.stringify(s));
  check(s.voices <= 32, 'sound stays within its voice limit (' + s.voices + ')');
  check(
    s.musicSlot === 'music_waves' && s.music === null,
    'music picks the waves slot, which is empty (' + s.musicSlot + ')'
  );
  await page.screenshot({ path: path.join(shots, '2-devtest-wave.png') });

  // the same seed gives the same game: pause the real loop, play 20 seconds twice, compare where everything is
  const replay = () =>
    page.evaluate(() => {
      const g = window.__game;
      g.paused = true;
      g.startRun();
      g.setWave(1);
      for (let i = 0; i < 60 * 20; i++) g.update(1 / 60);
      const out = g.ents.map(e => e.type + '@' + e.x.toFixed(3) + ',' + e.y.toFixed(3)).join(' ');
      g.paused = false;
      return out + ' | party ' + g.party.map(m => m.hp.toFixed(1)).join(',');
    });
  const run1 = await replay(),
    run2 = await replay();
  check(run1 === run2, 'the dev-test stage plays out the same way every time');

  // ---- the other modes start and draw ----
  for (const [m, label] of [
    ['dungeon', 'forest'],
    ['waves', 'zombie waves'],
  ]) {
    await page.evaluate(m => {
      const g = window.__game;
      g.setMode(m);
      g.startRun();
    }, m);
    await sim(page, 60);
    check((await page.evaluate(() => window.__game.state)) !== 'menu', label + ' starts and runs');
  }
  // wave size follows the power tiers (all of it: wave-tiers.js), grows with the party up to the cap; the floating numbers stay capped
  s = await page.evaluate(() => {
    const g = window.__game;
    g.setWave(1);
    const sizes = [waveSize(1, 1), waveSize(3, 1), waveSize(4, 1), waveSize(1, 2), waveSize(3, 2), waveSize(12, 2)];
    const old = localStorage.getItem(WT_KEY);
    localStorage.setItem(WT_KEY, JSON.stringify({ waves: { firstWave: 10, maxAlive: 3000, hpPerWave: 0.04 } }));
    const kept = WT_load().waves;
    localStorage.setItem(WT_KEY, JSON.stringify({ waves: { maxAlive: 800, hpPerWave: 0.2 } }));
    const edited = WT_load().waves;
    if (old === null) localStorage.removeItem(WT_KEY);
    else localStorage.setItem(WT_KEY, old);
    for (let i = 0; i < 400; i++) {
      say(g.ctrl, i % 40 ? '3' : 'Winded', '#fff', 5);
      if (i % 40) texts[texts.length - 1].num = true;
    }
    g.update(1 / 60);
    const words = texts.filter(t => t.s === 'Winded').length,
      n = texts.length;
    texts.length = 0;
    return {
      sizes,
      total: waveTotal,
      party: g.party.length,
      late: waveSize(101, 1),
      seconds: [1, 23].map(w => waveRamp(w, WV.roundSeconds)),
      hp: [1, 2, 4].map(w => +waveHp(w).toFixed(2)),
      prelim: WV.prelim.counts.slice(),
      saves: [kept.maxAlive, edited.maxAlive],
      words,
      n,
    };
  });
  check(
    s.sizes.join() === '100,200,150,130,260,975' &&
      s.prelim.join() === '100,150,200' &&
      s.total === Math.round(100 * (1 + 0.3 * (s.party - 1))) &&
      s.late === 3000 &&
      s.seconds.join() === '60,240' &&
      s.hp.join() === '0.21,0.21,0.48',
    'zombie rounds: three prelims then the power tiers, party growth and 3,000 cap ' + JSON.stringify(s)
  );
  check(s.saves.join() === '250,800', 'old editor saves pick up the new wave numbers, edited ones stay');
  check(s.n <= 151 && s.words >= 10, 'floating numbers are capped, words stay');
  // XP (other modes): the killer gets it all, teammates a tenth; burns and fire credit the caster, ballistas the builder; clerics earn from healing. Zombie Waves equal-share is smoke/wave-share-xp.js.
  s = await page.evaluate(() => {
    const g = window.__game;
    g.setMode('devtest');
    g.startRun();
    g.paused = true;
    const [a, mage, cleric] = [party[0], party[1], party.find(m => m.cid === 'cleric')];
    const xp = () => party.map(m => +m.xp.toFixed(2));
    const kill = hurt => {
      for (const m of party) m.xp = 0;
      ents.length = 0;
      spawnEnemy('zombie', a.x + 6, a.y, 1);
      const e = ents[0];
      hurt(e);
      return [e.hp <= 0, ...xp()];
    };
    const out = {
      melee: kill(e => damage(e, 999, a)),
      burn: kill(e => {
        damage(e, 1, { x: 0, y: 0, src: mage });
        damage(e, 999, e);
      }),
      nobody: kill(e => damage(e, 999, { x: 0, y: 0 })),
      tile: kill(e => {
        fireTiles.clear();
        fireTiles.set(Math.floor(e.y) * MW + Math.floor(e.x), { x: 0, y: 0, life: 9, spreadT: 9, by: mage });
        e.hp = 1;
        fireDmgTick = 0;
        updateFireTiles(0.01);
        fireTiles.clear();
      }),
      ballista: kill(e => {
        projs.length = 0;
        const f = makeFort('ballista', 'iron', e.x - 1, e.y, 0, true);
        f.by = a;
        e.hp = 1;
        updateBallista(f, 0.01);
        for (let i = 0; i < 30 && e.hp > 0; i++) g.update(1 / 60);
      }),
    };
    ents.length = 0;
    for (const m of party) m.xp = 0;
    a.hp = a.maxhp - 20;
    supportAllies([a], { heal: 100, name: 'x' }, cleric);
    out.heal = [xp()[party.indexOf(cleric)], a.xp];
    a.hp = a.maxhp - 20;
    supportAllies([a], { heal: 100, name: 'x' }, mage);
    out.mageHeal = mage.xp;
    for (const m of party) m.xp = 0;
    g.paused = false;
    return out;
  });
  check(
    s.melee.join() === 'true,3,0.3,0.3,0.3' &&
      s.burn.join() === 'true,0.3,3,0.3,0.3' &&
      s.nobody.join() === 'true,0.3,0.3,0.3,0.3' &&
      s.tile.join() === 'true,0.3,3,0.3,0.3' &&
      s.ballista.join() === 'true,3,0.3,0.3,0.3',
    'the killer gets full XP and teammates a tenth ' + JSON.stringify(s)
  );
  check(s.heal.join() === '5,0' && s.mageHeal === 0, 'clerics earn XP for health restored, without overhealing');
  // the number curve: equal levels fight the same with bigger numbers, level gaps multiply damage and blocking
  s = await page.evaluate(() => {
    const g = window.__game;
    g.setMode('waves');
    g.startRun();
    g.paused = true;
    const a = party[0],
      set = n => party.forEach(m => (m.level = n));
    const hit = (lv, enemyLv) => {
      set(lv);
      ents.length = 0;
      texts.length = 0;
      spawnEnemy('goblin', a.x + 6, a.y, 1);
      const e = ents[0];
      e.lvl = enemyLv;
      damage(e, 20, a);
      return [+(e.maxhp - e.hp).toFixed(0), texts[0].s];
    };
    const out = { low: hit(1, 1), high: hit(20, 20), over: hit(4, 1) };
    // one swing into a crowd makes one number
    set(1);
    ents.length = 0;
    texts.length = 0;
    for (let i = 0; i < 12; i++) spawnEnemy('zombie', a.x + 6, a.y, 1);
    for (const e of ents) damage(e, 20, a);
    out.merged = texts.map(t => t.s);
    // a strong attacker drains a weak guard far more
    const drain = enemyLv => {
      ents.length = 0;
      spawnEnemy('brute', a.x + 1, a.y, 1);
      const e = ents[0];
      e.lvl = enemyLv;
      a.blocking = true;
      a.blockDir = 'left';
      a.parryT = 0;
      a.sta = maxSta(a);
      meleeHit(e, a, 10, 'left');
      return +(maxSta(a) - a.sta).toFixed(1);
    };
    out.drain = [drain(1), drain(4)];
    a.blocking = false;
    out.cost = +(actionCost(a, 10) / maxSta(a)).toFixed(3);
    out.weapons = waveWeapons('knight', 'knight').map(w => w.round);
    ents.length = 0;
    texts.length = 0;
    g.paused = false;
    return out;
  });
  check(
    s.low[0] === 20 &&
      s.high[0] === 20 &&
      s.low[1] === '5' &&
      s.high[1] === '70,000' &&
      s.over[0] === 45 &&
      s.merged.length === 1 &&
      s.merged[0] === 'x12 · 60' &&
      s.drain[1] > s.drain[0] * 2 &&
      s.cost === 0.07 &&
      s.weapons.join() === '8,13,18,23',
    'the number curve: 5 at level 1, five digits at 20, one number per swing ' + JSON.stringify(s)
  );
  // strays rot away, queueing and walking zombies don't, and N skips a round for the share that died
  s = await page.evaluate(() => {
    const g = window.__game,
      out = {},
      a = g.ctrl;
    const fresh = (left, places) => {
      ents.length = 0;
      wphase = 'fight';
      wave = 1;
      waveTotal = 100;
      toSpawn = left;
      strayFights.clear();
      for (const [x, y] of places) spawnEnemy('zombie', x, y, 1);
      return ents.slice();
    };
    // only the stray clock runs here, so places and walks are exact
    const run = (secs, each) => {
      for (let t = 0; t < secs; t += 0.5) {
        time += 0.5;
        if (each) each();
        tickStrays(0.5);
      }
    };
    const xp = party.map(m => m.xp).join();
    let z = fresh(5, [[a.x + 30, a.y]]);
    run(11);
    out.waits = z[0].hp === z[0].maxhp;
    run(6);
    out.stuckDies = z[0].hp <= 0;
    z = fresh(5, [
      [a.x + 2, a.y],
      [a.x + 5, a.y],
    ]);
    run(40, () => (z[0].st = 'wind'));
    out.queueLives = z.every(e => e.hp === e.maxhp);
    const pace = e => (e.x += Math.floor(time * 2) % 8 < 4 ? 1 : -1);
    z = fresh(5, [[a.x + 40, a.y]]);
    run(120, () => pace(z[0]));
    out.arrivingLives = z[0].hp === z[0].maxhp;
    z = fresh(0, [[a.x + 40, a.y]]);
    run(80, () => pace(z[0]));
    out.lonelyWaits = z[0].hp === z[0].maxhp;
    run(16, () => pace(z[0]));
    out.lonelyDies = z[0].hp <= 0;
    out.noXp = party.map(m => m.xp).join() === xp;
    // N during a fight carries leftovers forward (see smoke/wave-carry.js); crumbling skip is gone
    const press = () => {
      resetWaveSkip();
      keys[KB.nextWave] = true;
      const sec = WV.skip?.holdSeconds || 0.55;
      for (let t = 0; t < sec + 0.05; t += 1 / 60) waveSkipHoldTick(1 / 60);
      keys[KB.nextWave] = false;
    };
    fresh(99, [[a.x + 9, a.y]]);
    waveCarryBatches = [];
    toSpawn = 0;
    press();
    out.carry = [wphase, wave, ents.some(e => e.zombie && e.waveCarry)];
    ents.length = 0;
    return out;
  });
  check(
    s.waits && s.stuckDies && s.queueLives && s.arrivingLives && s.lonelyWaits && s.lonelyDies && s.noXp,
    'stuck and lost zombies rot away, the rest stay ' + JSON.stringify(s)
  );
  check(
    s.carry[0] === 'fight' && s.carry[1] === 2 && s.carry[2],
    'N skip carries zombies into the next wave ' + JSON.stringify(s.carry)
  );
  // a big wave: the horde beds come in and the voice limit holds
  await page.evaluate(() => window.__game.setWave(8));
  await sim(page, 60 * 6);
  s = await page.evaluate(() => window.__game.sound);
  check(
    s.loopIds.includes('horde_far') || s.loopIds.includes('horde_near'),
    'horde beds play in a big wave ' + JSON.stringify(s.loopIds)
  );
  check(s.voices <= 32, 'voice limit holds in a big wave (' + s.voices + ' voices)');
  // nobody stays stuck at the spawn points on the map edges (bodies used to spawn overlapping the edge or a tree)
  await page.evaluate(() => {
    window.__snap = new Map(window.__game.ents.filter(e => e.zombie).map(e => [e, [e.x, e.y]]));
  });
  await sim(page, 60 * 2);
  s = await page.evaluate(() => {
    const g = window.__game,
      W = g.MW,
      H = g.map.length / W;
    let n = 0;
    for (const [e, [x, y]] of window.__snap) {
      const edge = x < 1.5 || y < 1.5 || x > W - 1.5 || y > H - 1.5;
      if (edge && e.hp > 0 && g.ents.includes(e) && Math.hypot(e.x - x, e.y - y) < 0.1) n++;
    }
    return n;
  });
  check(s === 0, 'zombies leave the edge spawn points (' + s + ' stuck)');
  await page.evaluate(() => {
    const g = window.__game;
    g.setMode('dungeon');
    g.startRun();
    g.setDepth(1);
  });
  await sim(page, 60);
  check((await page.evaluate(() => window.__game.depth)) === 1, 'dungeon floor 1 builds and runs');
  await page.screenshot({ path: path.join(shots, '3-floor1.png') });
};
