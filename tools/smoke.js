// Headless smoke test: npm run smoke
// Serves the repo, opens the game on the dev-test stage (index.html?stage=devtest) and plays it for a while with
// real keyboard and mouse input plus the window.__game hooks, then starts the other modes and opens the editor.
// It fails on any page error, console error, failed request, data-check error or broken expectation.
// Screenshots go to smoke-shots/ (CI keeps them as an artifact of the run).
// Needs Playwright with Chromium. CI installs it; locally use the one you have (npm i --no-save playwright).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const shots = path.join(root, 'smoke-shots');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url === '/' ? 'index.html' : url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

const failures = [];
const check = (ok, what) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failures.push(what);
};

function watch(page, label) {
  page.on(
    'pageerror',
    e => failures.push(label + ' page error: ' + e.message) && console.log('FAIL page error', e.message)
  );
  page.on('console', m => {
    if (m.type() === 'error') {
      failures.push(label + ' console error: ' + m.text());
      console.log('FAIL console error', m.text());
    }
  });
  page.on('requestfailed', r => failures.push(label + ' request failed: ' + r.url()));
  page.on('response', r => {
    if (r.status() >= 400) failures.push(label + ' HTTP ' + r.status() + ': ' + r.url());
  });
}

// run n simulation frames inside the page (fast and repeatable; the real loop keeps running too)
const sim = (page, n) =>
  page.evaluate(n => {
    const g = window.__game;
    for (let i = 0; i < n; i++) {
      g.update(1 / 60);
      g.render();
    }
  }, n);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  // Cold audio startup: hold back the real UI click file until after the first Play press.
  // The menu must react without waiting, then play that click once its buffer and the output are ready.
  const cold = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(cold, 'cold menu audio');
  let clickRequested = false,
    releaseClick;
  const clickGate = new Promise(resolve => (releaseClick = resolve));
  await cold.route('**/sounds/ui_click-1.mp3*', async route => {
    clickRequested = true;
    await clickGate;
    await route.continue();
  });
  await cold.goto(base, { waitUntil: 'domcontentloaded' });
  await cold.waitForFunction(() => window.__game && window.__game.state === 'menu');
  for (let i = 0; i < 50 && !clickRequested; i++) await cold.waitForTimeout(20);
  check(clickRequested, 'UI click sound starts preloading before any user input');
  check(await cold.evaluate(() => !WT_SND.ctx), 'audio preloading does not open the output device');
  await cold.click('#play');
  check(await cold.locator('#modes').isVisible(), 'first Play reveals modes while its audio file is still loading');
  check(await cold.evaluate(() => !WT_SND.buffers.ui_click), 'first Play does not wait for sound decoding');
  releaseClick();
  await cold.waitForFunction(() => WT_SND.source.ui_click === 'repo' && WT_SND.last.ui_click !== undefined);
  check(await cold.evaluate(() => WT_SND.stats.played === 1), 'the first Play click plays the actual UI sound once');
  await cold.waitForFunction(() => WT_SND.ready);
  check(await cold.evaluate(() => WT_SND.buffers.swing.length === 3), 'background synth preserves sound variations');
  check(
    await cold.evaluate(() => !!WT_SND.synthWorker && !WT_SND.synthWorkerFailed),
    'placeholder synthesis uses the worker'
  );
  await cold.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'game');

  // ---- main menu: home, mode selection, party setup, settings, and return to home ----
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
  await page.fill('#versionPhrase', 'walnut');
  check((await newestNote()) === newest.general, 'a wrong phrase keeps version history spoiler-free');
  await page.fill('#versionPhrase', '');
  await page.locator('#versionPhrase').pressSequentially('Walmart');
  check((await newestNote()) === newest.note, 'the phrase shows the full version notes');
  await page.keyboard.press('Escape');
  await historyButton.click();
  check((await newestNote()) === newest.general, 'reopening version history hides the full notes again');
  await page.keyboard.press('Escape');
  check(
    !(await historyPanel.isVisible()) && (await historyButton.evaluate(el => el === document.activeElement)),
    'Escape closes version history and restores focus'
  );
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
  await page.locator('#play').focus();
  await page.keyboard.press('Space');
  await page.waitForSelector('#modes', { state: 'visible' });
  check(!(await historyButton.isVisible()), 'Version history only appears on the home screen');
  check(!(await page.locator('#play').isVisible()), 'Play is replaced by the mode buttons');
  check((await page.locator('#modes button').count()) === 4, 'Play reveals exactly four modes');
  check(await page.locator('#openSet').isVisible(), 'Settings remains available below the modes');
  await page.screenshot({ path: path.join(shots, '0-mode-menu.png') });
  await page.click('#menuBack');
  check(await page.locator('#play').isVisible(), 'Back restores Play');
  for (const [id, label] of [
    ['dungeon', 'Dungeons Freeplay'],
    ['waves', 'Zombie Waves'],
    ['devtest', 'Dev Test'],
  ]) {
    await page.click('#play');
    await page.click('#modes button[data-mode="' + id + '"]');
    check(await page.locator('#partySetup').isVisible(), label + ' reveals party setup');
    check((await page.locator('#setupTitle').textContent()) === label, label + ' is the selected mode');
    if (id === 'dungeon') {
      for (const cid of await page.evaluate(() => CLASS_IDS)) {
        await page.click('#classList [data-cid="' + cid + '"]');
        check(
          await page.evaluate(async id => {
            const sigil = document.getElementById('sigil');
            await sigil.decode();
            return (
              document.querySelector('#slots [name=class]').value === id &&
              document.getElementById('className').textContent === CL[id].name &&
              sigil.src.includes('/' + id + '.webp') &&
              document.querySelectorAll('#stats progress').length === 4
            );
          }, cid),
          'Class picker updates the selection, emblem and attributes for ' + cid
        );
      }
    }
    await page.click('#sizes button:nth-child(2)');
    check((await page.locator('#slots select[name=class]').count()) === 2, label + ' party size can be changed');
    const companion = page.locator('#slots .slot').last();
    await companion.locator('[name=class]').selectOption(id === 'dungeon' ? 'knight' : 'ranger');
    const sub = companion.locator('[name=subclass]');
    if (id !== 'devtest') {
      check((await sub.inputValue()) === (id === 'dungeon' ? 'knight' : 'ranger'), label + ' default subclass');
      await sub.selectOption(id === 'dungeon' ? 'bowman' : 'musketeer');
    }
    check(
      (await page.locator('#partySetup [name=school], #schoolName').count()) === 0,
      label + ' has no school choice'
    );
    await page.locator('#slots select[name=class]').first().selectOption('mage');
    await page.locator('#slots select[name=gender]').last().selectOption('Female');
    check(
      (await page.locator('#slots .portrait canvas').count()) === 2 &&
        (await page.locator('#slots ul').first().textContent()).includes(await page.evaluate(() => IT.tome.name)),
      'each slot has a portrait and the mage kit updates'
    );
    if (id === 'dungeon') {
      const cols = await page.evaluate(() => {
        const slots = document.getElementById('slots');
        const cards = [...slots.querySelectorAll('.slot')].map(c => c.getBoundingClientRect());
        return {
          tracks: getComputedStyle(slots).gridTemplateColumns.trim().split(/\s+/).length,
          n: cards.length,
          tops: cards.map(c => Math.round(c.top)),
          lefts: cards.map(c => Math.round(c.left)),
        };
      });
      check(
        cols.tracks === 2 && cols.n >= 2 && cols.tops[0] === cols.tops[1] && cols.lefts[1] > cols.lefts[0],
        'party select shows member cards in 2 columns side by side ' + JSON.stringify(cols)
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
          party[1].eq.weapon === (id === 'waves' ? 'musket' : 'shortbow') &&
          party[1].gender === 'Female',
        id
      ),
      label + ' starts with the chosen party'
    );
    check(!(await page.locator('#menu').isVisible()), label + ' hides the menu during play');
    if (id === 'devtest') {
      const lv = await page.evaluate(() => {
        window.__game.paused = true;
        const read = () => party.map(m => [m.level, m.points, m.maxhp, m.c.stamina]);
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
        lv.top.every((m, i) => m[0] === lv.max && m[1] === lv.max - 1 && m[2] > lv.start[i][2]) &&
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
      check(result.join(',') === '100,100,100,100,100,0', 'musket damage through six targets: ' + result);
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
    orig.bays.join(',') === 'combat,night,biomes,elevation,building,plants,structures' && orig.bayForts === 20,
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
  await page.keyboard.press('F3');
  await sim(page, 30);
  s = await page.evaluate(() => window.__game.perf);
  check(s.fps > 0 && s.zombies === 2 && s.enemies === 12, 'perf overlay reports numbers ' + JSON.stringify(s));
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
  // wave size follows the 20 round table, grows with the party and has no cap; the floating numbers stay capped
  s = await page.evaluate(() => {
    const g = window.__game;
    g.setWave(1);
    const sizes = [waveSize(1, 1), waveSize(3, 1), waveSize(1, 2), waveSize(3, 2), waveSize(10, 6)];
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
      late: waveSize(99, 1),
      seconds: [1, 20].map(w => waveRamp(w, WV.roundSeconds)),
      hp: [1, 2, 11].map(w => +waveHp(w).toFixed(2)),
      saves: [kept.maxAlive, edited.maxAlive],
      words,
      n,
    };
  });
  check(
    s.sizes.join() === '100,225,130,293,2250' &&
      s.total === Math.round(100 * (1 + 0.3 * (s.party - 1))) &&
      s.late === 15040 &&
      s.seconds.join() === '60,240' &&
      s.hp.join() === '0.42,0.47,0.86',
    'zombie rounds follow the 20 round table, grow with the party and have no cap ' + JSON.stringify(s)
  );
  check(s.saves.join() === '500,800', 'old editor saves pick up the new wave numbers, edited ones stay');
  check(s.n <= 151 && s.words >= 10, 'floating numbers are capped, words stay');
  // XP: the killer gets it all, teammates a tenth; burns and fire credit the caster, ballistas the builder; clerics earn from healing
  s = await page.evaluate(() => {
    const g = window.__game;
    g.setMode('waves');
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
      s.high[1] === '5,103' &&
      s.over[0] === 60 &&
      s.merged.length === 1 &&
      s.merged[0] === 'x12 · 60' &&
      s.drain[1] > s.drain[0] * 2 &&
      s.cost === 0.07 &&
      s.weapons.join() === '5,10,15,20',
    'the number curve: 5 at level 1, thousands at 20, one number per swing ' + JSON.stringify(s)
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

  // ---- editor ----
  const ed = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(ed, 'editor');
  await ed.goto(base + 'editor.html');
  await ed.waitForSelector('#forms *', { timeout: 15000 });
  for (const tab of ['assets', 'maps', 'anims', 'sounds', 'json', 'stats']) {
    await ed.click('nav button[data-tab="' + tab + '"]');
    await ed.waitForTimeout(150);
  }
  await ed.click('[data-tab="characters"]');
  await ed.waitForSelector('#charprimary');
  const character = await ed.evaluate(() => {
    const { dolls, draw } = characterFrame.contentWindow.characterStudio;
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 760;
    const settings = {
      dir: 2,
      cid: 'knight',
      action: 'idle',
      expression: 'auto',
      primary: 'iron_sword',
      secondary: 'dagger',
    };
    const all = dolls.directions.every((_, i) => dolls.facing(((i - 1) * Math.PI) / 4, null) === i);
    const first = draw(canvas, settings, 1);
    const design = dolls.empty();
    design.views[2].primary = [9, -6];
    dolls.load(JSON.parse(JSON.stringify(design)));
    const next = draw(canvas, settings, 1);
    const moved =
      Math.abs(next.points.primary[0] - first.points.primary[0] - first.scale * 9) < 0.01 &&
      Math.abs(next.points.primary[1] - first.points.primary[1] + first.scale * 6) < 0.01;
    for (const action of ['aim', 'reload', 'bayonet', 'fire', 'block', 'thrust', 'dual wield', 'holster'])
      draw(
        canvas,
        {
          ...settings,
          action,
          primary: ['aim', 'reload', 'bayonet', 'fire'].includes(action) ? 'musket' : 'iron_sword',
        },
        1.2
      );
    dolls.load(dolls.empty());
    const turntableViews = new Set();
    for (let frame = 0; frame < 48; frame++) {
      const result = draw(canvas, { ...settings, action: '360° turntable' }, frame / 16);
      turntableViews.add(result.caption);
    }
    const sixViews = [...turntableViews].sort().join() === 'N,NE,NW,S,SE,SW';
    const noSideView = [0, 4].every(index => {
      const angle = ((index - 1) * Math.PI) / 4;
      return ![0, 4].includes(dolls.spriteFacing(angle, index));
    });
    return (
      all &&
      moved &&
      sixViews &&
      noSideView &&
      dolls.facing(Math.PI * 0.14, 1) === 1 &&
      dolls.facing(Math.PI * 0.16, 1) === 2
    );
  });
  check(
    character,
    'Character Designer renders combat, eight authoring slots, a six-view turntable and JSON grip offsets'
  );
  const png = await ed.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 192;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#346332';
    pen.fillRect(42, 95, 44, 60);
    return canvas.toDataURL();
  });
  await ed.setInputFiles('#charPNG', {
    name: 'coat.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png.split(',')[1], 'base64'),
  });
  await ed.waitForFunction(() => document.getElementById('charInfo').textContent.includes('custom PNG'));
  await ed.click('#charSave');
  check(
    await ed.evaluate(src => {
      const { dolls } = characterFrame.contentWindow.characterStudio;
      const stored = JSON.parse(localStorage.getItem(dolls.key));
      localStorage.removeItem(dolls.key);
      return stored.views[2].art.clothing === src && !stored.views[1].art.clothing;
    }, png),
    'Character Designer saves a PNG only for the selected layer and direction'
  );
  await ed.click('#charSheet summary');
  await ed.waitForFunction(() => document.getElementById('charSheetStatus').textContent); // the toggle event comes later
  const lineup = await ed.locator('#charSheetStatus').textContent();
  await ed.selectOption('#charSheetMode', 'hair');
  const hairCount = await ed.locator('#charSheetStatus').textContent();
  await ed.selectOption('#charSheetMode', 'turnaround');
  const turnCount = await ed.locator('#charSheetStatus').textContent();
  const reference = () => ed.locator('#charSheetCanvas').evaluate(canvas => canvas.toDataURL());
  const beforeRefresh = await reference();
  await ed.selectOption('#charcid', 'ranger');
  await ed.click('#charSheetRefresh');
  const afterRefresh = await reference();
  const [sheetPNG] = await Promise.all([ed.waitForEvent('download'), ed.click('#charSheetPNG')]);
  check(
    lineup === '14 views' &&
      hairCount === '150 views' &&
      turnCount === '6 views' &&
      beforeRefresh !== afterRefresh &&
      sheetPNG.suggestedFilename() === 'whiskeytunnels-character-turnaround.png' &&
      (await sheetPNG.failure()) === null,
    'Character creation sheet shows the lineup, hairstyles and current turnaround, refreshes and downloads PNG'
  );
  await ed.screenshot({ path: path.join(shots, 'character-designer.png') });
  await ed.click('[data-tab="sounds"]');
  await ed.click('#sndList .snd button.go'); // preview the first sound
  await ed.waitForTimeout(400);
  check((await ed.$$('#sndList .snd')).length > 40, 'editor Sounds tab lists the sounds');
  await ed.screenshot({ path: path.join(shots, '5-editor-sounds.png') });
  await ed.click('nav button[data-tab="stats"]');
  await ed.click('#check');
  const report = await ed.textContent('#problems');
  check(/No problems found/.test(report), 'editor Check finds no problems: ' + report.slice(0, 120));
  await ed.screenshot({ path: path.join(shots, '4-editor.png') });

  // Author two class-specific boards, then test cross-tab notes and a real JSON download.
  await ed.click('[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'ranger');
  const board = ed.locator('#draftCanvas');
  await board.click({ position: { x: 100, y: 110 } });
  await ed.fill('#draftName', 'Scout');
  await ed.fill('#draftEntry', 'Spot hidden paths');
  await board.click({ position: { x: 260, y: 220 } });
  await ed.fill('#draftName', 'Tracker');
  await ed.fill('#draftLevel', '3');
  await board.locator('button').first().click();
  await ed.click('#draftConnect');
  await board.locator('button').last().click();
  check((await ed.locator('#draftLines line').count()) === 1, 'tree dots can be connected');
  await ed.selectOption('#draftBoard', 'skills');
  await board.click({ position: { x: 140, y: 140 } });
  await ed.fill('#draftEntry', 'Active tracking skill');
  await ed.selectOption('#draftClass', 'knight');
  check((await board.locator('button').count()) === 0, 'drafts are isolated by class');
  await ed.selectOption('#draftClass', 'ranger');
  const [god] = await Promise.all([ed.context().waitForEvent('page'), ed.click('#draftRun')]);
  watch(god, 'godmode');
  await god.waitForSelector('#godClass:not(:empty)');
  await god.click('#levelNext');
  await god.fill('#levelNote', 'Level two');
  await god.click('#floorNext');
  await god.fill('#floorNote', 'First floor');
  await god.click('#floorNext');
  await god.click('#floorBack');
  await god.click('#levelBack');
  await god.click('#levelNext');
  check(
    (await god.inputValue('#levelNote')) === 'Level two' && (await god.inputValue('#floorNote')) === 'First floor',
    'level and floor notes survive navigation'
  );
  await god.keyboard.press('l');
  check(
    await god.evaluate(() => {
      const hp = ctrl.hp;
      damage(ctrl, 9999, ctrl);
      return (
        skillsOpen &&
        godmode &&
        ctrl.cid === 'ranger' &&
        ctrl.level === 2 &&
        ctrl.points === 1 &&
        depth === 1 &&
        ctrl.hp === hp
      );
    }),
    'L opens skills on an invulnerable Ranger at the selected level and floor'
  );
  const [file] = await Promise.all([ed.waitForEvent('download'), ed.click('#draftExport')]);
  const draft = JSON.parse(fs.readFileSync(await file.path(), 'utf8')).classes.ranger;
  check(
    draft.tree.nodes[1].level === 3 &&
      draft.tree.links[0].from === 1 &&
      draft.tree.links[0].to === 2 &&
      draft.skills.nodes[0].entry === 'Active tracking skill' &&
      draft.notes.levels[2] === 'Level two' &&
      draft.notes.floors[1] === 'First floor',
    'skill export includes nodes, links, class skills and Godmode notes'
  );
  await god.close();

  // --- New feature checks: Galvanian Knight skill tree + Sword Flurry, musket smoke/recoil/audio, universal Ctrl+Z ---
  // 1. Editor universal Ctrl+Z / Ctrl+Y across Stats, Sounds, and Skills (plus preloaded Knight tree)
  await ed.click('nav button[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'knight');
  await ed.selectOption('#draftBoard', 'tree');
  check((await board.locator('button').count()) === 25, 'Galvanian Knight tree loads 25 nodes from data/skills.json');
  check((await ed.locator('#draftLines line').count()) === 24, 'Galvanian Knight tree loads 24 unlock links');
  await board.click({ position: { x: 180, y: 120 } });
  check((await board.locator('button').count()) === 26, 'placing a skill dot adds a node');
  await ed.keyboard.press('Control+z');
  check(
    (await board.locator('button').count()) === 25,
    'Ctrl+Z undoes placing a skill dot even when Name auto-focused'
  );
  await ed.keyboard.press('Control+y');
  check((await board.locator('button').count()) === 26, 'Ctrl+Y redoes placing the skill dot');
  await ed.keyboard.press('Control+z');

  // Stats tab Ctrl+Z / Ctrl+Y
  await ed.click('nav button[data-tab="stats"]');
  const firstNum = ed.locator('#forms input[type="number"]').first();
  const origStat = await firstNum.inputValue();
  const changedStat = String(Number(origStat) + 1);
  await firstNum.fill(changedStat);
  await firstNum.blur();
  await ed.waitForTimeout(420);
  await ed.keyboard.press('Control+z');
  check((await firstNum.inputValue()) === origStat, 'Ctrl+Z undoes a Stats tab edit');
  await ed.keyboard.press('Control+y');
  check((await firstNum.inputValue()) === changedStat, 'Ctrl+Y redoes a Stats tab edit');
  await ed.keyboard.press('Control+z');

  // Sounds tab Ctrl+Z / Ctrl+Y + musket_shot presence
  await ed.click('nav button[data-tab="sounds"]');
  check(
    await ed.evaluate(() =>
      Boolean(
        WT_SOUNDS_DEFAULT.sounds.musket_shot &&
        WT_synth(WT_SOUNDS_DEFAULT.sounds.musket_shot.synth, 22050, 1, false).length > 0
      )
    ),
    'musket_shot sound exists and synthesizes cleanly'
  );
  const sndNum = ed.locator('#sndList input[type="number"]').first();
  const origSnd = await sndNum.inputValue();
  const changedSnd = String(Math.round((Number(origSnd) + 0.1) * 100) / 100);
  await sndNum.fill(changedSnd);
  await sndNum.blur();
  await ed.waitForTimeout(420);
  await ed.keyboard.press('Control+z');
  check((await sndNum.inputValue()) === origSnd, 'Ctrl+Z undoes a Sounds tab edit');
  await ed.keyboard.press('Control+y');
  check((await sndNum.inputValue()) === changedSnd, 'Ctrl+Y redoes a Sounds tab edit');
  await ed.keyboard.press('Control+z');

  // 2. Galvanian Knight skill tree, Sword Flurry (V), Godmode notes Ctrl+Z, and Musket smoke + recoil
  await ed.click('nav button[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'knight');
  const [godKnight] = await Promise.all([ed.context().waitForEvent('page'), ed.click('#draftRun')]);
  watch(godKnight, 'godmode-knight');
  await godKnight.waitForSelector('#godClass:not(:empty)');
  // Test Godmode notes Ctrl+Z / Ctrl+Y
  await godKnight.fill('#levelNote', 'Knight note undo test');
  await godKnight.locator('#levelNote').blur();
  await godKnight.waitForTimeout(420);
  await godKnight.keyboard.press('Control+z');
  check((await godKnight.inputValue('#levelNote')) === '', 'Ctrl+Z undoes a Godmode note edit');
  await godKnight.keyboard.press('Control+y');
  check((await godKnight.inputValue('#levelNote')) === 'Knight note undo test', 'Ctrl+Y redoes a Godmode note edit');

  // Polished data/skills.json: the 25-node Knight tree to level 20, keeps the designer's nodes, no dev-note parentheticals
  const skillsFile = JSON.parse(fs.readFileSync(path.join(root, 'data/skills.json'), 'utf8')).classes.knight.tree;
  check(
    skillsFile.nodes.length === 25 &&
      skillsFile.nodes.some(n => n.id === 20) &&
      skillsFile.links.some(e => e.from === 11 && e.to === 20) &&
      skillsFile.nextId === 41 &&
      skillsFile.nodes.every(n => n.entry && !/\(\s*(add\b|press v\b)/i.test(n.entry)) &&
      skillsFile.nodes.every(n => n.level >= 1 && n.level <= 20) &&
      skillsFile.nodes.some(n => n.level === 20) &&
      skillsFile.nodes.find(n => n.id === 1).name === 'Knightly Training' &&
      skillsFile.nodes.find(n => n.id === 2).level === 2 &&
      skillsFile.nodes.find(n => n.id === 14).level === 3 &&
      skillsFile.nodes.find(n => n.id === 11).entry === '+5% Damage',
    'data/skills.json has the 25-node Knight tree to level 20 incl. Node 20 and link 11 -> 20, with no dev-note parentheticals'
  );

  // Level up Knight to level 4 (3 skill points) and check level gates on Node 2 (LV 2) and Node 14 (LV 3)
  await godKnight.keyboard.press('l');
  const levelGate = await godKnight.evaluate(() => {
    const tree = classSkillTree('knight');
    const n1 = tree.nodes.find(n => n.id === 1);
    const n2 = tree.nodes.find(n => n.id === 2);
    ctrl.points = 5;
    const buy1 = buyTreeNode(ctrl, tree, n1);
    const early2 = buyTreeNode(ctrl, tree, n2); // level 1 < 2
    return { buy1, early2, level: ctrl.level };
  });
  await godKnight.click('#levelNext');
  await godKnight.click('#levelNext');
  await godKnight.click('#levelNext');
  const knightTreeResult = await godKnight.evaluate(() => {
    const tree = classSkillTree('knight');
    const n2 = tree.nodes.find(n => n.id === 2);
    const n11 = tree.nodes.find(n => n.id === 11);
    const n12 = tree.nodes.find(n => n.id === 12);
    const n14 = tree.nodes.find(n => n.id === 14);
    const n20 = tree.nodes.find(n => n.id === 20);
    ctrl.points = 5;
    const staBefore = maxSta(ctrl);
    const earlyBuy14 = buyTreeNode(ctrl, tree, n14);
    const buy2 = buyTreeNode(ctrl, tree, n2);
    const early20 = buyTreeNode(ctrl, tree, n20); // needs Node 11
    const parryBefore = ctrl.add.parryWindow;
    const buyGuard = buyTreeNode(ctrl, tree, n12);
    const parryGain = ctrl.add.parryWindow - parryBefore;
    const dmgBefore = ctrl.mul.damage;
    const buy11 = buyTreeNode(ctrl, tree, n11);
    const dmgGain = ctrl.mul.damage - dmgBefore;
    ctrl.level = 2;
    const lowLevel14 = buyTreeNode(ctrl, tree, n14); // level 2 < 3
    ctrl.level = 4;
    const buy14 = buyTreeNode(ctrl, tree, n14);
    const activeAfter14 = activeAbility(ctrl);
    const buy20 = buyTreeNode(ctrl, tree, n20);
    const staAfter = maxSta(ctrl);
    return {
      earlyBuy14,
      buy2,
      early20,
      buyGuard,
      parryGain,
      buy11,
      dmgGain,
      lowLevel14,
      buy14,
      activeAfter14,
      buy20,
      staRegenBonus: ctrl.add.staminaRegen,
      swordDmgBonus: ctrl.mul.swordDamage,
      atkSpeedBonus: ctrl.mul.attackSpeed,
      staMul: ctrl.mul.stamina,
      staIncreased: staAfter > staBefore,
      unlockedFlurry: ctrl.abilities.swordFlurry,
      unlockedDual: ctrl.abilities.dualWield,
      activeBoth: activeAbility(ctrl),
      dbg: [lowLevel14, ctrl.level, ctrl.points],
    };
  });
  check(
    levelGate.buy1 && !levelGate.early2 && levelGate.level === 1,
    'Node 2 (level 2) cannot be learned at character level 1'
  );
  check(
    !knightTreeResult.earlyBuy14 &&
      knightTreeResult.buy2 &&
      !knightTreeResult.early20 &&
      knightTreeResult.buyGuard &&
      Math.abs(knightTreeResult.parryGain - 0.05) < 1e-6 &&
      knightTreeResult.buy11 &&
      Math.abs(knightTreeResult.dmgGain - 0.05) < 1e-6 &&
      !knightTreeResult.lowLevel14 &&
      knightTreeResult.buy14 &&
      knightTreeResult.buy20 &&
      knightTreeResult.staRegenBonus === 5 &&
      Math.abs(knightTreeResult.swordDmgBonus - 0.25) < 1e-6 &&
      Math.abs(knightTreeResult.atkSpeedBonus - 0.25) < 1e-6 &&
      Math.abs(knightTreeResult.staMul - 0.15) < 1e-6 &&
      knightTreeResult.staIncreased &&
      knightTreeResult.unlockedFlurry &&
      knightTreeResult.unlockedDual &&
      knightTreeResult.activeAfter14 === 'swordFlurry' &&
      knightTreeResult.activeBoth === 'swordFlurry',
    'Galvanian Knight skill tree enforces unlock order and level gates, applies stats (Guard +0.05s parry window, Node 11 +5% damage), and unlocks Sword Flurry + Dual Wield ' +
      JSON.stringify(knightTreeResult)
  );
  await godKnight.keyboard.press('l');

  // Trigger Sword Flurry on V with sword equipped, verify 15 thrusts within 1s, 35% damage, 17s cooldown, and sword-only rule
  const flurryResult = await godKnight.evaluate(() => {
    ctrl.face = 0;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    const normalDmg = ctrl.atk ? ctrl.atk.dmg : 0;
    ctrl.atk = null;
    const triggered = triggerAbility(ctrl);
    const firstDmg = ctrl.atk ? ctrl.atk.dmg : 0;
    const firstDir = ctrl.atk ? ctrl.atk.dir : null;
    const cdStart = ctrl.abilityCd.swordFlurry;
    let thrusts = triggered ? 1 : 0;
    let lastAtk = ctrl.atk;
    for (let i = 0; i < 60; i++) {
      updateMember(ctrl, 1 / 60);
      if (ctrl.atk && ctrl.atk !== lastAtk && ctrl.atk.flurry) {
        thrusts++;
        lastAtk = ctrl.atk;
      }
    }
    const cdBlocked = triggerAbility(ctrl);
    // Test sword-only restriction by switching to musket
    ctrl.abilityCd.swordFlurry = 0;
    ctrl.eq.secondary = 'musket';
    readyHand(ctrl, 'secondary');
    const musketFlurry = triggerAbility(ctrl);
    readyHand(ctrl, 'weapon');
    return { triggered, firstDmg, normalDmg, firstDir, cdStart, thrusts, cdBlocked, musketFlurry };
  });
  check(
    flurryResult.triggered &&
      flurryResult.firstDir === 'thrust' &&
      flurryResult.firstDmg > 0 &&
      Math.abs(flurryResult.firstDmg / flurryResult.normalDmg - 0.35) < 0.02 &&
      flurryResult.cdStart === 17 &&
      flurryResult.thrusts === 15 &&
      !flurryResult.cdBlocked &&
      !flurryResult.musketFlurry,
    'Sword Flurry executes 15 sword-only thrusts at 35% damage in 1s with 17s cooldown ' + JSON.stringify(flurryResult)
  );

  // Dual Wield on V: switch the equipped V ability, toggle on/off, +35% attack speed, -25% damage, both hands
  const dualResult = await godKnight.evaluate(() => {
    ctrl.eq.secondary = 'one_handed_axe';
    readyHand(ctrl, 'weapon');
    ctrl.sta = maxSta(ctrl);
    delete ctrl.reloads.one_handed_axe;
    const tree = classSkillTree('knight');
    const n20 = tree.nodes.find(n => n.id === 20);
    // click the learned Dual Wield node in the L panel to equip it
    skillsOpen = true;
    const node = skillNodes().find(n => n.node.id === 20);
    mouse.sx = node.x + 5;
    mouse.sy = node.y + 5;
    skillClick(0);
    skillsOpen = false;
    const equipped = activeAbility(ctrl);
    ctrl.flurry = null;
    ctrl.atk = null;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    const baseDur = ctrl.atk.wind + ctrl.atk.strike + ctrl.atk.rec;
    const baseDmg = ctrl.atk.dmg;
    ctrl.atk = null;
    const onToggle = triggerAbility(ctrl);
    const on = ctrl.dualWieldOn;
    ctrl.sta = maxSta(ctrl);
    const offId = dualOffId(ctrl);
    startSwing(ctrl, 'thrust');
    const dualDur = ctrl.atk.wind + ctrl.atk.strike + ctrl.atk.rec;
    const dualDmg = ctrl.atk.dmg;
    const firstWid = ctrl.atk.wid;
    ctrl.atk = null;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    const secondWid = ctrl.atk.wid;
    ctrl.atk = null;
    // Speed stacks additively with Node 14 (+25%): 1 + 0.25 + 0.35
    const speedMul = attackSpeedOf(ctrl);
    const offToggle = triggerAbility(ctrl);
    const off = ctrl.dualWieldOn;
    const offAfter = dualOffId(ctrl);
    // switch back to Sword Flurry via its node; Dual Wield stays off
    triggerAbility(ctrl);
    equipAbility(ctrl, 'swordFlurry');
    const backToFlurry = activeAbility(ctrl);
    const dualOffAfterSwitch = ctrl.dualWieldOn;
    // missing secondary is handled gracefully
    equipAbility(ctrl, 'dualWield');
    ctrl.eq.secondary = null;
    triggerAbility(ctrl);
    const missingOff = dualOffId(ctrl);
    startSwing(ctrl, 'thrust');
    const missingSwing = !!ctrl.atk;
    ctrl.atk = null;
    triggerAbility(ctrl);
    return {
      equipped,
      onToggle,
      on,
      offId,
      baseDur,
      dualDur,
      baseDmg,
      dualDmg,
      firstWid,
      secondWid,
      speedMul,
      offToggle,
      off,
      offAfter,
      backToFlurry,
      dualOffAfterSwitch,
      missingOff,
      missingSwing,
      endOff: ctrl.dualWieldOn,
      n20: n20.id,
    };
  });
  check(
    dualResult.equipped === 'dualWield' &&
      dualResult.onToggle &&
      dualResult.on &&
      dualResult.offId === 'one_handed_axe' &&
      dualResult.dualDur < dualResult.baseDur &&
      Math.abs(dualResult.dualDmg / dualResult.baseDmg - 0.75) < 0.02 &&
      dualResult.firstWid === 'iron_sword' &&
      dualResult.secondWid === 'one_handed_axe' &&
      Math.abs(dualResult.speedMul - 1.6) < 1e-6 &&
      dualResult.offToggle &&
      !dualResult.off &&
      dualResult.offAfter === null &&
      dualResult.backToFlurry === 'swordFlurry' &&
      !dualResult.dualOffAfterSwitch &&
      dualResult.missingOff === null &&
      dualResult.missingSwing &&
      !dualResult.endOff,
    'Dual Wield toggles on V, swings 35% quicker for 25% less damage, alternates hands, and switches with Sword Flurry ' +
      JSON.stringify(dualResult)
  );

  // Test musket firing smoke FX and collision-safe recoil pushback
  const musketResult = await godKnight.evaluate(() => {
    ctrl.eq.secondary = 'musket';
    readyHand(ctrl, 'secondary');
    delete ctrl.loads.musket;
    ctrl.sta = maxSta(ctrl);
    ctrl.face = 0;
    ctrl.aimTime = 0.5;
    fx.length = 0;
    const x0 = ctrl.x,
      y0 = ctrl.y;
    startSwing(ctrl, 'thrust');
    const hasMuzzle = fx.some(f => f.kind === 'muzzle');
    const smokeCount = fx.filter(f => f.kind === 'smoke').length;
    const sparkCount = fx.filter(f => f.kind === 'spark_streak').length;
    const sootCount = fx.filter(f => f.kind === 'bp_smoke').length;
    for (let i = 0; i < 20; i++) updateMember(ctrl, 1 / 60);
    const dx = ctrl.x - x0,
      dy = ctrl.y - y0;
    const pushedBack = dx * Math.cos(0) + dy * Math.sin(0) < -0.1;
    const safePos = !collides(ctrl.x, ctrl.y, ctrl.r);
    return { hasMuzzle, smokeCount, sparkCount, sootCount, pushedBack, safePos };
  });
  check(
    musketResult.hasMuzzle &&
      musketResult.smokeCount >= 6 &&
      musketResult.sparkCount >= 60 &&
      musketResult.sootCount >= 20 &&
      musketResult.pushedBack &&
      musketResult.safePos,
    'Musket shot spawns muzzle flash + smoke FX and applies collision-safe recoil pushback'
  );
  // 3. Designer's sounds export: musket_shot has the designer's audio file; global musket muffle (lowpass)
  const soundsFile = JSON.parse(fs.readFileSync(path.join(root, 'data/sounds.json'), 'utf8')).sounds;
  check(
    Array.isArray(soundsFile.musket_shot.files) &&
      soundsFile.musket_shot.files.includes('sounds/musket_shot-1.mp3') &&
      fs.existsSync(path.join(root, 'sounds/musket_shot-1.mp3')) &&
      soundsFile.tree_fall.files.includes('sounds/tree_fall-1.mp3') &&
      soundsFile.ui_click.files.includes('sounds/ui_click-1.mp3'),
    "musket_shot plays the designer's imported audio file (sounds/musket_shot-1.mp3)"
  );
  await page.mouse.click(640, 400);
  const muffleGraph = await page.evaluate(async () => {
    await WT_SND.unlock();
    const f = WT_SND.globalLowpass;
    return {
      has: !!f,
      type: f && f.type,
      idle: f && f.frequency.value,
      q: f && f.Q.value,
      source: WT_SND.source.musket_shot,
    };
  });
  check(
    muffleGraph.has &&
      muffleGraph.type === 'lowpass' &&
      muffleGraph.idle >= 19000 &&
      Math.abs(muffleGraph.q - 0.7) < 0.01,
    'global lowpass filter sits on the master output, open (20000 Hz, Q 0.7) when idle ' + JSON.stringify(muffleGraph)
  );
  check(muffleGraph.source === 'repo', 'musket_shot sound loads from the repo file (' + muffleGraph.source + ')');
  // fire the musket through startSwing and watch the cutoff dip and recover
  const muffleShot = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const before = WT_SND.muffles;
    party = [ctrl];
    ents = [];
    held = null;
    ctrl.eq.weapon = 'musket';
    ctrl.hand = 'weapon';
    delete ctrl.loads.musket;
    ctrl.sta = maxSta(ctrl);
    ctrl.atk = null;
    startSwing(ctrl, 'thrust');
    const fired = !!ctrl.loads.musket;
    const triggered = WT_SND.muffles - before;
    await wait(150);
    const during = WT_SND.muffleCutoff();
    await wait(1500);
    const after = WT_SND.muffleCutoff();
    return { fired, triggered, during, after };
  });
  check(
    muffleShot.fired &&
      muffleShot.triggered === 1 &&
      muffleShot.during !== null &&
      muffleShot.during < 3000 &&
      muffleShot.after > 18000,
    'firing the musket dips the global lowpass and it recovers to open ' + JSON.stringify(muffleShot)
  );
  // retrigger mid-recovery, and calls without a live filter must not throw
  const muffleAgain = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    WT_SND.muffle();
    await wait(500);
    const mid = WT_SND.muffleCutoff();
    const ok = WT_SND.muffle();
    await wait(120);
    const redip = WT_SND.muffleCutoff();
    await wait(1500);
    const end = WT_SND.muffleCutoff();
    const saved = WT_SND.globalLowpass;
    WT_SND.globalLowpass = null;
    const none = WT_SND.muffle();
    WT_SND.globalLowpass = saved;
    return { mid, ok, redip, end, none };
  });
  check(
    muffleAgain.ok && muffleAgain.redip < 3000 && muffleAgain.end > 18000 && muffleAgain.none === false,
    'a second musket muffle mid-recovery retriggers cleanly and a missing filter is a no-op ' +
      JSON.stringify(muffleAgain)
  );

  // 4. Walk bobbing synced to footsteps, and the 10 placeholder anime hairstyles
  const bobIdle = await godKnight.evaluate(() => {
    window.__game.paused = true;
    ents = [];
    party = [ctrl];
    for (const k in keys) keys[k] = false;
    ctrl.bob = 0;
    for (let i = 0; i < 30; i++) updateMember(ctrl, 1 / 60);
    return { bob: ctrl.bob || 0, stride: ctrl.stride };
  });
  check(bobIdle.bob === 0, 'walk bob is 0 while standing still ' + JSON.stringify(bobIdle));
  const bobWalk = await godKnight.evaluate(() => {
    const samples = [];
    const stepBobs = [];
    const orig = WT_SND.play.bind(WT_SND);
    WT_SND.play = (id, ...a) => {
      if (String(id).startsWith('step_')) stepBobs.push(ctrl.bob || 0);
      return orig(id, ...a);
    };
    keys.d = true;
    for (let i = 0; i < 150; i++) {
      updateMember(ctrl, 1 / 60);
      samples.push({ stride: ctrl.stride, bob: ctrl.bob || 0 });
    }
    keys.d = false;
    WT_SND.play = orig;
    const peak = Math.max(...samples.map(s => s.bob));
    // the bob follows sin(pi * stride / stepDistance): 0 at a footstep, highest half-way between steps
    const worst = Math.max(
      ...samples.map(s => Math.abs(s.bob - BOB.height * ZS * Math.sin((Math.PI * s.stride) / AUD.stepDistance)))
    );
    const mid = samples.filter(s => Math.abs(s.stride / AUD.stepDistance - 0.5) < 0.06).map(s => s.bob);
    const settle = [];
    for (let i = 0; i < 40; i++) {
      updateMember(ctrl, 1 / 60);
      settle.push(ctrl.bob || 0);
    }
    const monotone = settle.every((v, i) => i === 0 || v <= settle[i - 1] + 1e-9);
    return { peak, worst, stepBobs, midMin: Math.min(...mid), settleEnd: settle[settle.length - 1], monotone };
  });
  check(
    bobWalk.peak > 5 && bobWalk.worst < 0.01 && bobWalk.midMin > bobWalk.peak * 0.95,
    'walk bob rises while walking and follows the footstep stride phase (peak mid-stride) ' + JSON.stringify(bobWalk)
  );
  check(
    bobWalk.stepBobs.length >= 3 && bobWalk.stepBobs.every(b => b < bobWalk.peak * 0.2),
    'each footstep sound lands at the bottom of a bob ' + JSON.stringify(bobWalk.stepBobs)
  );
  check(
    bobWalk.settleEnd === 0 && bobWalk.monotone,
    'walk bob eases smoothly back to 0 after stopping ' + JSON.stringify([bobWalk.monotone, bobWalk.settleEnd])
  );
  // footsteps follow the ground, and greenery at the feet or head adds a rustle
  const steps = await godKnight.evaluate(() => {
    const x = Math.floor(ctrl.x),
      y = Math.floor(ctrl.y),
      keep = [];
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const i = (y + dy) * MW + x + dx;
        keep.push([i, map[i], flora[i]]);
        map[i] = 0;
        flora[i] = 0;
      }
    const sounds = () => rustleSounds(ctrl).join(),
      at = [ctrl.x, ctrl.y];
    ctrl.x = x + 0.7; // near the east edge, beside the tree planted there
    ctrl.y = y + 0.5;
    ctrl.crouch = false;
    const bare = sounds();
    setPlant(x, y, 'tall_grass');
    const tall = sounds();
    ctrl.crouch = true;
    const low = sounds();
    setPlant(x, y, 'wheat');
    const wheat = sounds();
    flora[y * MW + x] = 0;
    setTree(x + 1, y, 'birch');
    const overHead = sounds();
    ctrl.crouch = false;
    const birch = sounds();
    setTree(x + 1, y, 'spruce');
    const spruce = sounds();
    map[y * MW + x] = 14;
    const ash = groundStepSound(ctrl);
    for (const [i, t, f] of keep) {
      map[i] = t;
      flora[i] = f;
    }
    [ctrl.x, ctrl.y] = at;
    const missing = ['step_dirt', 'step_ash', 'step_rubble']
      .concat(
        ['grass', 'tall', 'wheat', 'flowers', 'leaves', 'needles'].flatMap(k => [
          'rustle_' + k,
          'rustle_' + k + '_crouch',
        ])
      )
      .filter(id => !WT_SND.defs.sounds[id]);
    return { bare, tall, low, wheat, overHead, birch, spruce, ash, missing };
  });
  check(
    steps.bare === '' &&
      steps.tall === 'rustle_tall' &&
      steps.low === 'rustle_tall_crouch' &&
      steps.wheat === 'rustle_wheat_crouch' &&
      steps.overHead === '' &&
      steps.birch === 'rustle_leaves' &&
      steps.spruce === 'rustle_needles' &&
      steps.ash === 'step_ash' &&
      !steps.missing.length,
    'footsteps and rustles follow the ground, plants and low leaves ' + JSON.stringify(steps)
  );
  const bobAI = await godKnight.evaluate(() => {
    const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    m.stride = 0;
    m.bob = 0;
    updateWalkBob(m, 1 / 60, AUD.stepDistance / 2, 0);
    const mid = m.bob;
    updateWalkBob(m, 1 / 60, AUD.stepDistance / 2, 0);
    const land = m.bob;
    return { mid, land };
  });
  check(
    bobAI.mid > 5 && bobAI.land < 0.01,
    'AI party members bob on their own stride at the same cadence ' + JSON.stringify(bobAI)
  );

  const hairReg = await godKnight.evaluate(() => {
    const male = hairIdsFor('male'),
      female = hairIdsFor('female');
    const errors = [];
    const faces = [
      0,
      Math.PI / 4,
      Math.PI / 2,
      (3 * Math.PI) / 4,
      Math.PI,
      -Math.PI / 4,
      -Math.PI / 2,
      (-3 * Math.PI) / 4,
    ];
    const views = new Set();
    for (const f of faces) views.add(hairView(f));
    // render every style in every direction, bobbed and flashing, on the real canvas
    for (const id of HAIR_IDS) {
      for (const f of faces) {
        const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified', hair: id }, true);
        m.x = ctrl.x;
        m.y = ctrl.y;
        m.face = f;
        m.bob = 5;
        try {
          drawEnt(m);
          m.hurtT = 1;
          drawEnt(m);
        } catch (e) {
          errors.push(id + ' ' + f.toFixed(2) + ': ' + e.message);
        }
      }
    }
    render();
    // cycling visits every style of the gender group and wraps
    const c = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Female' }, true);
    const seenF = new Set();
    for (let i = 0; i < female.length; i++) seenF.add(cycleHair(c, 1));
    const wrapped = cycleHair(c, 1) === [...seenF][0];
    const all = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    const seenAll = new Set();
    for (let i = 0; i < HAIR_IDS.length; i++) seenAll.add(cycleHair(all, 1));
    // defaults are deterministic and follow gender
    const defaults = partySlots.map((s, i) => defaultHair(s.gender, i));
    const helmet = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
    helmet.eq.head = 'x';
    let helmetOk = true;
    try {
      drawEnt(helmet);
    } catch {
      helmetOk = false;
    }
    return {
      male,
      female,
      total: HAIR_IDS.length,
      errors,
      views: [...views].sort(),
      femaleCycle: [...seenF],
      wrapped,
      allCycle: seenAll.size,
      defaults,
      colors: HAIR_COLOR_IDS.length,
      purple: Object.values(HAIR_COLORS).some(h => {
        const n = parseInt(h.slice(1), 16),
          r = n >> 16,
          g = (n >> 8) & 255,
          b = n & 255;
        return b > g + 40 && r > g + 40;
      }),
      helmetOk,
      godOptions: document.querySelectorAll('#godHair option').length,
    };
  });
  check(
    hairReg.male.length === 75 &&
      hairReg.female.length === 75 &&
      hairReg.total === 150 &&
      ['m_spiky', 'm_swept', 'm_slick', 'm_curtain', 'm_ponytail'].every(id => hairReg.male.includes(id)) &&
      ['f_twintails', 'f_long', 'f_ponytail', 'f_bob', 'f_braid'].every(id => hairReg.female.includes(id)),
    'hairstyle registry has 75 male and 75 female styles'
  );
  check(
    hairReg.errors.length === 0 && hairReg.views.join() === 'ne,nw,se,sw' && hairReg.helmetOk,
    'every hairstyle renders in all 4 intercardinal views (se, sw, ne, nw; bobbed and flashing) ' +
      JSON.stringify([hairReg.errors, hairReg.views])
  );
  check(
    hairReg.femaleCycle.length === 75 &&
      hairReg.femaleCycle.every(id => hairReg.female.includes(id)) &&
      hairReg.wrapped &&
      hairReg.allCycle === 150 &&
      hairReg.godOptions === 150,
    'hairstyles can be assigned and cycled (gender group or all styles) ' +
      JSON.stringify([hairReg.femaleCycle, hairReg.allCycle, hairReg.godOptions])
  );
  check(
    hairReg.defaults.every(id => hairReg.male.includes(id) || hairReg.female.includes(id)) &&
      hairReg.colors === 30 &&
      hairReg.purple,
    'party defaults pick valid hairstyles and the expanded palette includes purple ' + JSON.stringify(hairReg.defaults)
  );

  await godKnight.close();

  // ---- Reworks 1-4: AI formations, F1 RTS radial, Fog of War, 70 weapons in devkit, 2-tier Q magic & Clerical, intercardinal hair ----
  const rwPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  rwPage.on('pageerror', e => fail('rework pageerror: ' + e.message));
  await rwPage.goto(base + '/index.html?noaudio=1', { waitUntil: 'networkidle' });
  await rwPage.waitForFunction(() => !!window.__game);
  await rwPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.setMode('devtest');
    g.startRun();
  });

  // 1. Class AI formation defaults + F1 RTS radial + Fog of War
  const aiFow = await rwPage.evaluate(() => {
    const g = window.__game;
    const byCid = Object.fromEntries(g.party.map(m => [m.cid, m]));
    const defaultsOk =
      byCid.barbarian.rts.dist === 'close' &&
      byCid.barbarian.rts.rank === 0 &&
      byCid.cleric.rts.dist === 'mid' &&
      byCid.cleric.rts.rank === 1 &&
      byCid.cleric.rts.allowed.clerical === true &&
      byCid.mage.rts.dist === 'far' &&
      byCid.mage.rts.rank === 2 &&
      byCid.mage.rts.allowed.magic === true;

    // F1 RTS radial: Step 1 -> select Cleric -> Step 2 toggle melee OFF, dist FAR
    g.openRtsRadial();
    const step1Stage = g.rtsRad && g.rtsRad.stage;
    const step1Count = g.rtsItems().length;
    const clericItem = g.rtsItems().find(it => it.member && it.member.cid === 'cleric');
    g.rtsRad.stage = 'command';
    g.rtsRad.target = clericItem.member;
    const step2Keys = g.rtsItems().map(it => it.key);
    clericItem.member.rts.allowed.melee = false;
    clericItem.member.rts.dist = 'far';
    g.closeRtsRadial();

    // Fog of War: 3 states (unexplored -> visible -> explored-but-hidden after moving)
    const countStates = () => {
      let unexp = 0,
        visNow = 0,
        expDim = 0;
      for (let i = 0; i < g.seen.length; i++) {
        if (!g.seen[i]) unexp++;
        else if (g.vis[i]) visNow++;
        else expDim++;
      }
      return { unexp, visNow, expDim };
    };
    const s0 = countStates();
    // Move all party members 10 tiles away to leave previously seen tiles dimmed
    for (const m of g.party) {
      m.x = Math.min(g.MW - 3, m.x + 10);
    }
    g.computeVis();
    const s1 = countStates();
    return { defaultsOk, step1Stage, step1Count, step2Keys, clericRts: clericItem.member.rts, s0, s1 };
  });
  check(
    aiFow.defaultsOk &&
      aiFow.step1Stage === 'member' &&
      aiFow.step1Count === 3 &&
      aiFow.step2Keys.includes('close') &&
      aiFow.step2Keys.includes('clerical') &&
      aiFow.clericRts.allowed.melee === false &&
      aiFow.clericRts.allowed.clerical === true &&
      aiFow.clericRts.dist === 'far',
    'AI class defaults (Barbarian front, Cleric 2nd, Mage back) and F1 2-step RTS radial work ' +
      JSON.stringify(aiFow.clericRts)
  );
  check(
    aiFow.s0.unexp > 0 && aiFow.s0.visNow > 0 && aiFow.s1.expDim > 0,
    'Fog of War tracks unexplored, visible, and explored-dimmed states ' + JSON.stringify([aiFow.s0, aiFow.s1])
  );

  // 2. 70 class weapons (10 per class) in data & devkit editor
  const wData = await rwPage.evaluate(() => {
    const items = window.WT_DEFAULTS.items;
    const byClass = {};
    for (const it of Object.values(items)) {
      if (it.type === 'weapon' && it.weaponClass !== 'sidearm' && it.weaponClass !== 'relic') {
        byClass[it.weaponClass] = (byClass[it.weaponClass] || 0) + 1;
      }
    }
    return {
      byClass,
      hasZwei: !!items.knight_mythril_zweihander,
      total: Object.values(byClass).reduce((a, b) => a + b, 0),
    };
  });
  check(
    wData.total === 70 &&
      wData.hasZwei &&
      ['knight', 'barbarian', 'cleric', 'mage', 'darkpriest', 'carpenter', 'ranger'].every(
        c => wData.byClass[c] === 10
      ),
    '70 upgrade weapons (10 per class) exist in data/defaults.json ' + JSON.stringify(wData.byClass)
  );

  // 3. 2-tier Q magic radial + Clerical Simple Heal & Healing Prayer
  const magRes = await rwPage.evaluate(() => {
    const g = window.__game;
    g.startRun();
    // Switch to Mage (index 1): Fire unlocked, Clerical/Water/Air/Earth locked & visible
    g.setCtrl(1);
    g.openRadial();
    const mageCats = g.radialItems().map(c => ({ id: c.id, unlocked: c.unlocked }));
    g.closeRadial(false);

    // Switch to Cleric (index 2): Clerical unlocked, Fire/Water/Air/Earth locked & visible
    g.setCtrl(2);
    g.openRadial();
    const clericCats = g.radialItems().map(c => ({ id: c.id, unlocked: c.unlocked }));
    const clrCat = g.radialItems().find(c => c.id === 'clerical');
    g.radial.stage = 'spell';
    g.radial.cat = clrCat.cat;
    const clericSpells = g.radialItems().map(s => ({ id: s.id, unlocked: s.unlocked }));
    g.closeRadial(false);

    // Test Simple Heal: max 2 tiles, 2 HP/s, 3 mana/s
    const cleric = g.ctrl;
    const ally = g.party[0];
    cleric.spell = 'simple_heal';
    cleric.hand = 'spell';
    cleric.mana = 100;
    ally.hp = 50;
    // Place ally 3 tiles away (out of 2-tile range) -> must NOT heal
    ally.x = cleric.x + 3;
    ally.y = cleric.y;
    g.render();
    let s = g.toScreen(ally.x, ally.y);
    g.setMouse(s.x, s.y - 16, true);
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    const hpOutOfRange = ally.hp;

    // Place ally 1.5 tiles away (within 2-tile range) -> hold LMB 1s -> +2 HP, -3 mana (plus mana regen)
    ally.x = cleric.x + 1.5;
    ally.y = cleric.y;
    g.render();
    s = g.toScreen(ally.x, ally.y);
    g.setMouse(s.x, s.y - 16, true);
    const manaBefore = cleric.mana;
    const hpBefore = ally.hp;
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    g.setMouse(s.x, s.y - 16, false);
    const healGain = ally.hp - hpBefore;
    const hovered = g.healHoverTarget === ally;

    // Test Healing Prayer: hold left click (spell hand) -> release early resets progress to 0 -> hold full 3.5s heals within 2.5 tiles for +50 HP, costs 55 mana, 45s cd
    cleric.spell = 'healing_prayer';
    cleric.hand = 'spell';
    cleric.known.healing_prayer = true; // tier 3: learned at level 5, granted here for the prayer check
    cleric.mana = 100;
    cleric.prayerCd = 0;
    ally.hp = 65; // above 40% AI self-bandage threshold
    ally.x = cleric.x + 1.2;
    ally.y = cleric.y;
    const farAlly = g.party[3];
    farAlly.hp = 80;
    farAlly.x = cleric.x + 9; // far beyond 2.5-tile prayer radius even after moving
    farAlly.y = cleric.y;
    g.setMouse(400, 300, true);
    for (let i = 0; i < 60; i++) g.update(1 / 60); // 1s held
    const midPrayerT = cleric.prayerT;
    g.setMouse(400, 300, false);
    g.update(1 / 60); // release spills to 0
    const resetPrayerT = cleric.prayerT;

    // Now hold left click (spell hand) for 3.6s to complete
    const manaPrePrayer = cleric.mana;
    g.setMouse(400, 300, true);
    for (let i = 0; i < 216; i++) {
      farAlly.x = cleric.x + 4;
      farAlly.y = cleric.y;
      g.update(1 / 60);
    }
    g.setMouse(400, 300, false);
    return {
      mageCats,
      clericCats,
      clericSpells,
      hpOutOfRange,
      healGain,
      hovered,
      manaBefore,
      midPrayerT,
      resetPrayerT,
      allyHpAfterPrayer: ally.hp,
      farAllyHpAfterPrayer: farAlly.hp,
      prayerCd: cleric.prayerCd,
      manaSpent: manaPrePrayer - cleric.mana,
    };
  });
  check(
    magRes.mageCats.length === 5 &&
      magRes.mageCats.find(c => c.id === 'fire').unlocked === true &&
      magRes.mageCats.find(c => c.id === 'clerical').unlocked === false &&
      magRes.mageCats.find(c => c.id === 'water').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'clerical').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'fire').unlocked === false &&
      magRes.clericSpells.length === 20 &&
      magRes.clericSpells
        .slice(0, 3)
        .map(s => s.id)
        .join() === 'simple_heal,fatigue_sapping,healing_prayer',
    '2-tier modular Q radial separates categories -> spells and keeps locked types visible & greyed out'
  );
  check(
    magRes.hpOutOfRange === 50 && magRes.hovered && Math.abs(magRes.healGain - 2) < 0.2,
    'Simple Heal highlights hovered ally, enforces 2-tile max range, and heals 2 HP/s ' +
      JSON.stringify({ out: magRes.hpOutOfRange, gain: magRes.healGain, hovered: magRes.hovered })
  );
  check(
    magRes.midPrayerT > 0.9 &&
      magRes.resetPrayerT === 0 &&
      Math.abs(magRes.allyHpAfterPrayer - 115) < 0.5 &&
      magRes.farAllyHpAfterPrayer === 80 &&
      magRes.prayerCd > 44 &&
      magRes.manaSpent > 35,
    'Healing Prayer resets on early release and at 3.5s heals within 2.5 tiles for +50 HP (55 mana, 45s CD) ' +
      JSON.stringify({
        mid: magRes.midPrayerT,
        rst: magRes.resetPrayerT,
        nearHp: magRes.allyHpAfterPrayer,
        farHp: magRes.farAllyHpAfterPrayer,
        cd: magRes.prayerCd,
      })
  );

  // 3b. Rigid-body 3D weapon models (constant 3D length across all swing phases for party & enemies)
  const rigidRes = await rwPage.evaluate(() => {
    const g = window.__game;
    g.startRun();
    const knight = g.party[0];
    const look = g.weaponLook(knight);
    const dirs = ['left', 'right', 'over', 'thrust'];
    let maxDrift = 0;
    const baseLen = Math.max(0.35, look.len * 0.9) * 0.68;
    for (const dir of dirs) {
      const an = { dir, face: 0.4, wind: 0.14, strike: 0.16, rec: 0.18, set: 'player', t: 0 };
      const total = an.wind + an.strike + an.rec;
      for (let step = 0; step <= 20; step++) {
        const pose = g.poseAt(an, (step / 20) * total);
        const rig = g.weaponRigidPose(knight, look, pose, an.face, 24, 1);
        const len3 = Math.hypot(rig.tip.x - rig.hand.x, rig.tip.y - rig.hand.y, rig.tip.z - rig.hand.z);
        maxDrift = Math.max(maxDrift, Math.abs(len3 - baseLen));
      }
    }
    // Verify enemy 3D weapon archetypes render cleanly too
    const enemyShapes = {};
    for (const e of g.ents) {
      const el = g.weaponLook(e);
      if (el) enemyShapes[e.type] = el.shape;
    }
    g.render();
    return { baseLen, maxDrift, enemyShapes, enemyCount: Object.keys(enemyShapes).length };
  });
  check(
    rigidRes.maxDrift < 1e-9 &&
      rigidRes.enemyCount >= 6 &&
      rigidRes.enemyShapes.archer === 'bow' &&
      rigidRes.enemyShapes.brute === 'mace',
    '3D weapon models maintain exact rigid-body length (zero elongation) across swings for party and enemies ' +
      JSON.stringify({ maxDrift: rigidRes.maxDrift, enemies: rigidRes.enemyShapes })
  );

  // 4. Intercardinal hair view alignment
  const hairDiag = await rwPage.evaluate(() => ({
    se: hairView(0),
    sw: hairView(Math.PI / 2),
    nw: hairView(Math.PI),
    ne: hairView(-Math.PI / 2),
  }));
  check(
    hairDiag.se === 'se' && hairDiag.sw === 'sw' && hairDiag.nw === 'nw' && hairDiag.ne === 'ne',
    'hairView maps body facing to intercardinal isometric quadrants (se, sw, nw, ne) ' + JSON.stringify(hairDiag)
  );
  await rwPage.close();

  // 5. Devkit editor weapon filter & editability
  const edWPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await edWPage.goto(base + '/editor.html', { waitUntil: 'networkidle' });
  await edWPage.waitForSelector('#forms .mbar button');
  const edWInfo = await edWPage.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#forms .mbar button'));
    const knightBtn = btns.find(b => b.textContent.includes('Knight weapons'));
    if (knightBtn) knightBtn.click();
    const heads = Array.from(document.querySelectorAll('#forms section h2')).map(h => h.textContent);
    return { count: heads.length, first: heads[0], last: heads[heads.length - 1] };
  });
  check(
    edWInfo.count === 10 && edWInfo.first.includes('Iron sword') && edWInfo.last.includes('Mythril zweihander'),
    'editor.html devkit exposes all 10 class weapons per class for editing ' + JSON.stringify(edWInfo)
  );
  await edWPage.close();

  // ---- New feature checks: Ctrl+W guard, menu appearance picker, fire spread + water extinguish, Fatigue Sapping + no C clerical, Movement overhaul (slide/jump/bhop/5x cap) ----
  const fPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await fPage.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await fPage.waitForSelector('#play');
  await fPage.click('#play');
  await fPage.click('#modes button[data-mode="dungeon"]');
  await fPage.waitForSelector('#slots .slot .look-grid');

  // 1. Appearance picker: every choice is visible on the card, hover previews, leave reverts, click picks
  await fPage.locator('#slots .slot .look-tile canvas').first().waitFor();
  const menuUi = await fPage.evaluate(() => {
    const slot = document.querySelector('#slots .slot');
    const portrait = slot.querySelector('.portrait');
    const canvas = portrait.querySelector('canvas');
    const grid = slot.querySelector('.look-grid');
    const portRect = portrait.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    const hover = el => el.dispatchEvent(new MouseEvent('mouseenter'));
    const leave = el => el.dispatchEvent(new MouseEvent('mouseleave'));
    const me = partySlots[0];
    const orig = me.hair;
    const alt = [...grid.children].find(b => b.dataset.id !== orig);
    hover(alt);
    const hoverRendered = canvas.dataset.hairRendered;
    const hoverCommitted = me.hair;
    leave(grid);
    const leaveRendered = canvas.dataset.hairRendered;
    alt.click();
    const picked = me.hair === alt.dataset.id && alt.getAttribute('aria-pressed') === 'true';
    const colors = [...slot.querySelectorAll('.look-color')];
    colors.find(b => b.dataset.id === 'violet').click();
    const colorPicked = me.hairColor === 'violet';
    const tab = id => slot.querySelector('.look-tabs [data-tab="' + id + '"]').click();
    const tile = id => grid.querySelector('[data-id="' + id + '"]');
    tab('eyes');
    tile('m_sharp').click();
    const eyesPicked = me.eyes === 'm_sharp';
    tab('acc');
    for (const id of ['monocle', 'nose_ring', 'ear_cuff', 'lip_ring']) tile(id).click();
    const capped = me.faceAcc.join();
    tile('nose_ring').click();
    const removed = me.faceAcc.join();
    tile('none').click();
    return {
      guardOnMenu: window.__game.shouldGuardUnload(),
      canvasW: canvas.width,
      overlaps: gridRect.left < portRect.right && gridRect.right > portRect.left,
      orig,
      altHair: alt.dataset.id,
      hoverRendered,
      hoverCommitted,
      leaveRendered,
      picked,
      allColors: colors.length === HAIR_COLOR_IDS.length,
      colorPicked,
      eyesPicked,
      capped,
      removed,
      cleared: me.faceAcc.length === 0,
    };
  });
  check(
    menuUi.guardOnMenu === false &&
      menuUi.canvasW >= 200 &&
      menuUi.overlaps === false &&
      menuUi.hoverRendered === menuUi.altHair &&
      menuUi.hoverCommitted === menuUi.orig &&
      menuUi.leaveRendered === menuUi.orig &&
      menuUi.picked &&
      menuUi.allColors &&
      menuUi.colorPicked &&
      menuUi.eyesPicked &&
      menuUi.capped === 'monocle,nose_ring,ear_cuff' &&
      menuUi.removed === 'monocle,ear_cuff' &&
      menuUi.cleared,
    'appearance picker shows every choice beside the portrait, hover previews & reverts, click picks, extras cap at 3 ' +
      JSON.stringify(menuUi)
  );

  // Randomize stays inside the selected gender's sets
  const rolls = await fPage.evaluate(() => {
    const bad = [];
    const me = { ...partySlots[0] };
    for (const gender of ['Female', 'Male'])
      for (let i = 0; i < 200; i++) {
        me.gender = gender;
        randomizeLook(me);
        const g = gender.toLowerCase();
        const ok =
          hairIdsFor(g).includes(me.hair) &&
          EYE_STYLES[me.eyes].group === g &&
          MOUTH_STYLES[me.mouth].group === g &&
          (g === 'male' || (me.beard === 'none' && me.mustache === 'none'));
        if (!ok) bad.push(gender + ' ' + me.hair + ' ' + me.eyes + ' ' + me.mouth);
      }
    const before = JSON.stringify(partySlots[0]);
    document.querySelector('#slots .slot [name=randomize]').click();
    const changed = JSON.stringify(partySlots[0]) !== before;
    const card = document.querySelector('#slots .slot');
    card.querySelector('[data-tab=hair]').click();
    card.querySelector('[data-lock=hairColor]').click();
    const color = partySlots[0].hairColor;
    let held = true;
    for (let i = 0; i < 40; i++) {
      card.querySelector('[name=randomize]').click();
      held = held && partySlots[0].hairColor === color;
    }
    return { bad: bad.slice(0, 3), changed, held };
  });
  check(
    rolls.bad.length === 0 && rolls.changed && rolls.held,
    'Randomize changes the look, keeps locked parts and stays within the selected gender ' + JSON.stringify(rolls)
  );

  // Start a Dungeon forest run (4 party members: Knight, Mage, Cleric, Barbarian)
  await fPage.click('#go');
  await fPage.waitForFunction(() => window.__game.state === 'play');
  await fPage.evaluate(() => {
    window.__game.paused = true;
  });

  // 2. Ctrl+W guard (keydown preventDefault + active-play beforeunload guard)
  const ctrlWRes = await fPage.evaluate(() => {
    const g = window.__game;
    const guardPlay = g.shouldGuardUnload();
    const ev = new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', ctrlKey: true, cancelable: true });
    window.dispatchEvent(ev);
    const upActive = !!keys[KB.up];
    const slideActive = crouchHeld();
    keys[KB.up] = false;
    keys.control = false;
    return { guardPlay, prevented: ev.defaultPrevented, upActive, slideActive };
  });
  check(
    ctrlWRes.guardPlay && ctrlWRes.prevented && ctrlWRes.upActive && !ctrlWRes.slideActive,
    'Ctrl+W is guarded in active play (beforeunload + keydown preventDefault, W stays active, Ctrl does not crouch) ' +
      JSON.stringify(ctrlWRes)
  );

  // 3. Spreadable forest fire + charred stumps + Water magic negation
  const fireWaterRes = await fPage.evaluate(() => {
    const g = window.__game;
    // Build a dense 7x7 tree patch in the forest so spread is deterministic and clear
    const bx = 6,
      by = 16;
    for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) g.map[y * g.MW + x] = 2;
    g.setWeather('sunny');
    g.weather.wet = 0;
    g.fireTiles.clear();
    g.wetTiles.clear();
    // every spread roll succeeds here: left to chance, about 1 run in 60 never spread at all
    const dice = rnd;
    rnd = () => 0.05;
    g.igniteTile(bx + 3, by + 3);
    const initialFires = g.fireTiles.size;
    // Simulate 14 seconds so slower fire spreads across adjacent trees and burns the first tree to a charred stump (13)
    for (let i = 0; i < 280; i++) g.update(0.05);
    const spreadFires = g.fireTiles.size;
    let charredStumps = 0;
    for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) if (g.map[y * g.MW + x] === 13) charredStumps++;
    // Now douse with Water magic and verify fires are extinguished & wet tiles refuse immediate re-ignition
    const putOut = g.douseFire(bx + 3.5, by + 3.5, 4.5, 14);
    const afterDouse = g.fireTiles.size;
    const wetCount = g.wetTiles.size;
    // Try to ignite a wet tree tile right after dousing
    g.map[by * g.MW + bx] = 2;
    const reignited = g.igniteTile(bx, by);
    rnd = dice;
    return { initialFires, spreadFires, charredStumps, putOut, afterDouse, wetCount, reignited };
  });
  check(
    fireWaterRes.initialFires === 1 &&
      fireWaterRes.spreadFires > 3 &&
      fireWaterRes.charredStumps >= 1 &&
      fireWaterRes.putOut > 0 &&
      fireWaterRes.afterDouse < fireWaterRes.spreadFires &&
      fireWaterRes.wetCount > 10 &&
      fireWaterRes.reignited === false,
    'forest fire spreads across trees, burns them to charred stumps, and Water magic extinguishes & wets tiles ' +
      JSON.stringify(fireWaterRes)
  );

  // 3b. Fire intensity tiers (low, med, high, xhigh), rain spread suppression, and river blocking
  const fireOverhaulRes = await fPage.evaluate(() => {
    const g = window.__game;
    const savedMap = g.map.slice();
    const tiers = Object.keys(g.FIRE_LEVELS || {});
    const hasTiers = ['low', 'med', 'high', 'xhigh'].every(t => tiers.includes(t));

    // Verify all 4 intensity tiers render cleanly
    g.fireTiles.clear();
    g.wetTiles.clear();
    const ox = 8,
      oy = 18;
    ['low', 'med', 'high', 'xhigh'].forEach((tier, k) => {
      const tx = ox + k,
        ty = oy;
      g.map[ty * g.MW + tx] = 2;
      g.seen[ty * g.MW + tx] = 1;
      g.vis[ty * g.MW + tx] = 1;
      g.fireTiles.set(ty * g.MW + tx, {
        x: tx,
        y: ty,
        life: 6,
        maxLife: 6,
        spreadT: 99,
        isTree: true,
        intensity: tier,
      });
    });
    g.render();

    // Helper: run an 8s tree-patch spread test under given weather
    const runSpread = wt => {
      const bx = 6,
        by = 16;
      for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) g.map[y * g.MW + x] = 2;
      g.fireTiles.clear();
      g.wetTiles.clear();
      g.setWeather(wt);
      if (wt === 'sunny') g.weather.wet = 0;
      g.igniteTile(bx + 3, by + 3, true);
      for (let i = 0; i < 280; i++) g.update(0.05);
      return g.fireTiles.size;
    };
    const dryFires = runSpread('sunny');
    const rainFires = runSpread('thunder');

    // River blocking: vertical river + diagonal bend separating burning trees from dry bank
    g.setWeather('sunny');
    g.weather.wet = 0;
    g.fireTiles.clear();
    g.wetTiles.clear();
    const rx = 20,
      ry = 16;
    for (let y = ry; y < ry + 7; y++) {
      for (let x = rx; x < rx + 7; x++) g.map[y * g.MW + x] = 2;
      g.map[y * g.MW + rx + 3] = 11; // 1-tile vertical river
    }
    // Add diagonal river step near bottom to test diagonal corner blocking
    g.map[(ry + 5) * g.MW + rx + 2] = 11;
    g.map[(ry + 6) * g.MW + rx + 4] = 11;
    // Ignite west bank (including AoE radius overlapping east bank)
    g.igniteArea(rx + 1.5, ry + 3.5, 2.8, null, 1.2);
    for (let i = 0; i < 200; i++) g.update(0.05);
    let eastBankLit = 0;
    for (let y = ry; y < ry + 7; y++) {
      for (let x = rx + 4; x < rx + 7; x++) {
        const idx = y * g.MW + x;
        if (g.map[idx] === 11) continue;
        if (g.fireTiles.has(idx) || g.map[idx] === 13 || g.map[idx] === 14) eastBankLit++;
      }
    }
    g.map.set(savedMap);
    g.fireTiles.clear();
    g.wetTiles.clear();
    g.setWeather('sunny');
    g.weather.wet = 0;
    return { hasTiers, dryFires, rainFires, eastBankLit };
  });
  check(
    fireOverhaulRes.hasTiers &&
      fireOverhaulRes.rainFires < fireOverhaulRes.dryFires &&
      fireOverhaulRes.rainFires <= Math.max(2, Math.floor(fireOverhaulRes.dryFires * 0.5)) &&
      fireOverhaulRes.eastBankLit === 0,
    'fire supports low/med/high/xhigh tiers, spreads far less in rain, and never crosses rivers ' +
      JSON.stringify(fireOverhaulRes)
  );

  // 4. Cleric Fatigue Sapping (5-tile range, +5 sta/s, -7 mana/s) + removal of C clerical button/ability
  const clericRes = await fPage.evaluate(() => {
    const g = window.__game;
    const noClericalFn = typeof g.clerical === 'undefined' && typeof window.clerical === 'undefined';
    const noClericalKey = !('clerical' in KB);
    g.setCtrl(2); // Cleric
    const cleric = g.ctrl;
    const ally = g.party[0];
    cleric.mana = 100;
    // Pressing 'c' does nothing (no mana spent, no clerical ability)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC' }));
    const manaAfterC = cleric.mana;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'c', code: 'KeyC' }));

    // Test Fatigue Sapping within 5 tiles (place ally 4.2 tiles away: > 2 tiles Simple Heal, <= 5 tiles Fatigue Sapping)
    g.ents.length = 0; // isolate stamina measurement from AI melee swings
    cleric.spell = 'fatigue_sapping';
    cleric.hand = 'spell';
    cleric.x = 20;
    cleric.y = 20;
    ally.x = 24.2;
    ally.y = 20;
    ally.sta = 10;
    ally.staT = 5; // pause passive stamina regen so we measure pure Fatigue Sapping (+5/s)
    cleric.mana = cleric.c.mana; // start at full mana so net drain (-7/s + 4/s regen = -3/s) is exact
    const manaBeforeSap = cleric.mana;
    // Overhauled Fatigue Sapping uses the secondary world cursor (auxCursor) for AoE stamina assist
    g.setAuxCursor(ally.x, ally.y);
    g.setMouse(400, 300, true);
    for (let i = 0; i < 40; i++) {
      ally.x = 24.2;
      ally.y = 20;
      g.update(0.05);
    }
    const staAfter = ally.sta;
    const manaAfter = cleric.mana;
    // Move auxCursor out of 5-tile range (6.2 tiles away) and verify out-of-range gating
    g.setAuxCursor(cleric.x + 6.2, cleric.y);
    g.update(0.05);
    const farOutOfRange = !!(g.fatigueZone && !g.fatigueZone.inRange);
    g.setMouse(0, 0, false);
    return { noClericalFn, noClericalKey, manaAfterC, manaBeforeSap, staAfter, manaAfter, farOutOfRange };
  });
  check(
    clericRes.noClericalFn &&
      clericRes.noClericalKey &&
      clericRes.manaAfterC === 100 &&
      clericRes.staAfter >= 19.5 &&
      clericRes.manaAfter < clericRes.manaBeforeSap - 4 &&
      clericRes.farOutOfRange,
    'C clerical button/ability is completely removed and Fatigue Sapping AoE restores +5 sta/s for -7 mana/s up to 5 tiles ' +
      JSON.stringify(clericRes)
  );

  // 5. Movement: sprint + Ctrl slides, Space jump reaches >= 1.0 block up & traverses 1-block obstacle, a slide jump is only a little faster than sprinting, capped at 5x base speed
  const moveRes = await fPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0); // Knight
    const m = g.ctrl;
    const baseSp = m.c.speed;
    // Clear an open horizontal strip & place a 1-block wall at (24, 24) to test 1-block traversal
    for (let y = 21; y <= 27; y++) for (let x = 15; x <= 32; x++) g.map[y * g.MW + x] = 0;
    g.map[24 * g.MW + 24] = 1; // 1-block obstacle
    m.x = 18;
    m.y = 24.5;
    m.vx = 0;
    m.vy = 0;
    m.z = 0;
    m.vz = 0;
    m.sta = 100;
    m.face = 0;
    // Sprint right, then hold Ctrl for 0.20s (inside the 0.25s peak window) -> should gain momentum above sprint speed
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    const sprintSpeed = Math.hypot(m.vx, m.vy);
    g.setKey(KB.slide, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    const slideSpeed = Math.hypot(m.vx, m.vy);
    const wasSliding = m.sliding;
    // Jump out of the slide -> vertical apex >= 1.0, and the speed settles just above sprint speed in the air
    m.jumpBufT = g.MOVE.jumpBuf;
    let maxZ = 0;
    let hopSpeed = 0;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      if (m.z > maxZ) maxZ = m.z;
      if (i === 15) hopSpeed = Math.hypot(m.vx, m.vy);
    }
    g.setKey(KB.sprint, false);
    const bhopChain = m.bhopChain;
    // Test 1-block obstacle traversal: jump right onto/over tile (24, 24)
    g.setKey(KB.slide, false);
    g.setKey(KB.right, true);
    m.x = 23.0;
    m.y = 24.5;
    m.z = 0;
    m.vz = 0;
    m.vx = baseSp * 1.5;
    m.vy = 0;
    m.jumpBufT = g.MOVE.jumpBuf;
    let landedOnBlock = false;
    for (let i = 0; i < 30; i++) {
      g.update(0.025);
      if (Math.floor(m.x) === 24 && Math.floor(m.y) === 24 && m.z >= 0.85) landedOnBlock = true;
    }
    // Test strict 5x max velocity cap even after repeated massive velocity injection
    m.vx = baseSp * 20;
    m.vy = baseSp * 20;
    g.update(0.025);
    const cappedSpeed = Math.hypot(m.vx, m.vy);
    g.setKey(KB.right, false);
    g.setKey(KB.slide, false);
    return {
      baseSp,
      sprintSpeed,
      slideSpeed,
      wasSliding,
      maxZ,
      hopSpeed,
      bhopChain,
      landedOnBlock,
      cappedSpeed,
      maxAllowed: baseSp * 5,
    };
  });
  check(
    moveRes.wasSliding &&
      moveRes.slideSpeed > moveRes.sprintSpeed * 1.25 &&
      moveRes.maxZ >= 1.0 &&
      moveRes.hopSpeed > moveRes.sprintSpeed * 1.05 &&
      moveRes.hopSpeed < moveRes.sprintSpeed * 1.4 &&
      moveRes.bhopChain >= 1 &&
      moveRes.landedOnBlock &&
      moveRes.cappedSpeed <= moveRes.maxAllowed + 1e-6,
    'movement: sprint + Ctrl slides, Space jumps >=1 block & traverses 1-block obstacle, slide jump is a little faster than sprinting, capped at 5x speed ' +
      JSON.stringify(moveRes)
  );

  await fPage.close();

  // Open a fresh Dev test stage page for Multi-Biome, Hybrid Z-levels, Bridges, Voxel Prefabs, Translucency, and Apex Slide tests
  const dtPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  dtPage.on('pageerror', e => failures.push('devtest pageerror: ' + e.message));
  await dtPage.goto(base + 'index.html?stage=devtest', { waitUntil: 'networkidle' });
  await dtPage.evaluate(() => {
    window.__game.paused = true;
  });

  // 6. Multi-biome regions (Forest, Snow, Desert) & Snow fire-spread resistance vs Forest/Desert
  const biomeFireRes = await dtPage.evaluate(() => {
    const g = window.__game;
    const bForest = g.biomeNameAt(5, 10);
    const bSnow = g.biomeNameAt(22, 4);
    const bDesert = g.biomeNameAt(18, 17);
    // Test fire spread on Snow vs Desert over identical open grass patches
    g.setWeather('sunny');
    g.weather.wet = 0;
    const countPatchSpread = (x0, y0) => {
      let total = 0;
      for (let y = y0; y <= y0 + 4; y++)
        for (let x = x0; x <= x0 + 4; x++) {
          const idx = y * g.MW + x;
          if (g.fireTiles.has(idx) || g.map[idx] === 14) total++;
        }
      return Math.max(0, total - 4);
    };
    g.fireTiles.clear();
    g.wetTiles.clear();
    for (let y = 5; y <= 9; y++)
      for (let x = 20; x <= 24; x++) {
        g.map[y * g.MW + x] = 0;
        g.biome[y * g.MW + x] = 1;
      }
    for (const [tx, ty] of [
      [21, 6],
      [22, 6],
      [21, 7],
      [22, 7],
    ])
      g.igniteTile(tx, ty, true, null, 1.0);
    for (let i = 0; i < 70; i++) g.update(0.1);
    const snowSpread = countPatchSpread(20, 5);

    g.fireTiles.clear();
    g.wetTiles.clear();
    for (let y = 15; y <= 19; y++)
      for (let x = 20; x <= 24; x++) {
        g.map[y * g.MW + x] = 0;
        g.biome[y * g.MW + x] = 2;
      }
    for (const [tx, ty] of [
      [21, 16],
      [22, 16],
      [21, 17],
      [22, 17],
    ])
      g.igniteTile(tx, ty, true, null, 1.0);
    for (let i = 0; i < 70; i++) g.update(0.1);
    const desertSpread = countPatchSpread(20, 15);
    g.fireTiles.clear();
    return { bForest, bSnow, bDesert, snowSpread, desertSpread };
  });
  check(
    biomeFireRes.bForest === 'forest' &&
      biomeFireRes.bSnow === 'snow' &&
      biomeFireRes.bDesert === 'desert' &&
      biomeFireRes.desertSpread > biomeFireRes.snowSpread,
    'multi-biome devtest (forest/snow/desert) with Snow resisting fire spread vs Desert ' + JSON.stringify(biomeFireRes)
  );

  // 7. Hybrid Z-levels: 0.5-step walkable ramp, 1.5 cliff wall blocked, walking UNDER and OVER bridge, height-aware pickWorld & high-ground FoW
  const zLevelRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    // Start at foot of west ramp (13.5, 3.5, z=0), walk east up 0.5 -> 1.0 -> 1.5 terrace & OVER bridge (18..20, 2..3)
    m.x = 13.5;
    m.y = 3.2;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    const stepsUp = [];
    for (let tx = 14; tx <= 19; tx++) {
      // step smoothly across each 0.5 tile
      for (let k = 0; k < 10; k++) {
        m.x += 0.1;
        m.z = g.groundZ(m);
      }
      stepsUp.push(Number(m.z.toFixed(2)));
    }
    const overBridgeZ = m.z; // should be 1.5 on deck at x=19, y=3
    // Walk UNDER the same bridge at (19.5, 1.5, z=0) moving south through y=2..3
    m.x = 19.5;
    m.y = 1.5;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    for (let k = 0; k < 20; k++) {
      m.y += 0.1;
      m.z = g.groundZ(m);
    }
    const underBridgeZ = m.z; // should remain 0.0 underneath deckZ=1.5
    // High cliff (>= 1.5) from z=0 at (17, 5) trying to enter (17, 4) which has elev=1.5 must be blocked
    m.x = 17.5;
    m.y = 5.4;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = -m.c.speed * 5;
    for (let i = 0; i < 10; i++) g.update(0.025);
    const blockedByCliff = m.y >= 4.95;

    // Height-aware mouse picking on elevated 1.5 terrace at (16.5, 3.5)
    m.x = 16.5;
    m.y = 3.5;
    m.z = 1.5;
    m.vz = 0;
    g.render();
    const sTop = g.toScreenZ(16.5, 3.5, 1.5);
    const picked = g.pickWorld(sTop.x, sTop.y);

    // High-ground FoW advantage: compare visible tile count at z=1.5 vs z=0.0 at same (x,y)
    for (const p of g.party) {
      p.x = 16.5;
      p.y = 3.5;
      p.z = 0;
    }
    g.computeVis();
    let visLow = 0;
    for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) visLow++;
    for (const p of g.party) {
      p.x = 16.5;
      p.y = 3.5;
      p.z = 1.5;
    }
    g.computeVis();
    let visHigh = 0;
    for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) visHigh++;

    return { stepsUp, overBridgeZ, underBridgeZ, blockedByCliff, pickedZ: picked.z, visLow, visHigh };
  });
  check(
    zLevelRes.overBridgeZ === 1.5 &&
      zLevelRes.underBridgeZ === 0 &&
      zLevelRes.blockedByCliff &&
      zLevelRes.pickedZ === 1.5 &&
      zLevelRes.visHigh > zLevelRes.visLow,
    'hybrid Z-levels: 0.5-step ramp, walk over & under bridge, 1.5 cliff blocks 5x bhop, height-aware pickWorld, high-ground FoW ' +
      JSON.stringify(zLevelRes)
  );

  // 8. Unified partial translucency (party inside enterable building + FoW-gated cursor hover!)
  const occRes = await dtPage.evaluate(() => {
    const g = window.__game;
    const cabin = g.worldPrefabs.find(p => p.id === 'timber_cabin');
    const key = cabin.id + '@' + cabin.x + ',' + cabin.y;
    // Move party inside timber_cabin (x: 8..13, y: 1..6)
    for (const p of g.party) {
      p.x = 10.5;
      p.y = 3.5;
      p.z = 0;
    }
    g.computeVis();
    g.setMouse(0, 0, false);
    g.render();
    const partyInsideFade = !!g.lastOcclusion.prefabs.get(key);

    // Move party away so cabin interior is NOT visible in FoW (vis = 0), hover cursor over cabin -> MUST NOT fade!
    for (const p of g.party) {
      p.x = 28.5;
      p.y = 18.5;
      p.z = 0;
    }
    g.computeVis();
    for (let ty = cabin.y; ty < cabin.y + cabin.d; ty++)
      for (let tx = cabin.x; tx < cabin.x + cabin.w; tx++) {
        g.seen[ty * g.MW + tx] = 1;
        g.vis[ty * g.MW + tx] = 0;
      }
    g.render();
    const cs = g.toScreenZ(cabin.x + 2.5, cabin.y + 2.5, 1.5);
    g.setMouse(cs.x, cs.y, false);
    g.render();
    const hoverUnseenFade = !!g.lastOcclusion.prefabs.get(key);

    // Now mark one interior tile visible in FoW (vis = 1), hover cursor over cabin -> MUST fade!
    g.vis[(cabin.y + 2) * g.MW + (cabin.x + 2)] = 1;
    g.render();
    const hoverSeenFade = !!g.lastOcclusion.prefabs.get(key);
    g.setMouse(0, 0, false);
    return { partyInsideFade, hoverUnseenFade, hoverSeenFade };
  });
  check(
    occRes.partyInsideFade && !occRes.hoverUnseenFade && occRes.hoverSeenFade,
    'unified partial translucency: fades when party inside & on cursor hover ONLY when interior is FoW-visible ' +
      JSON.stringify(occRes)
  );

  // 9. Requirement A (C slide key + Ctrl+S/D/F/R/W blocked in gameplay) & Requirement B (0.25s slide peak -> decay into a crouch; a late jump leaves at sprint speed)
  const apexCtrlRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    const baseSp = m.c.speed;
    // Clear flat strip for Apex slide test
    for (let y = 10; y <= 14; y++)
      for (let x = 2; x <= 20; x++) {
        g.map[y * g.MW + x] = 0;
        g.elev[y * g.MW + x] = 0;
      }
    // Test Ctrl+S/D/F/R/W defaultPrevented in gameplay
    const prevented = {};
    for (const k of ['s', 'd', 'f', 'r', 'w']) {
      const ev = new KeyboardEvent('keydown', {
        key: k,
        code: 'Key' + k.toUpperCase(),
        ctrlKey: true,
        cancelable: true,
      });
      window.dispatchEvent(ev);
      prevented[k] = ev.defaultPrevented;
      g.setKey(k, false);
    }
    g.setKey('control', false); // held by the Ctrl+W guard
    g.setKey(KB.up, false);

    // Built-in 'c' key: sprint, slide, decay, then a jump at the end of the slide
    m.x = 4;
    m.y = 12;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideCdT = 0;
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    g.setKey('c', true);
    // Run 0.20s inside the 0.25s Apex peak window
    for (let i = 0; i < 4; i++) g.update(0.05);
    const peakSp = Math.hypot(m.vx, m.vy);
    const cSlideActive = m.sliding;
    // Keep sliding past 0.25s (another 0.35s) -> speed should decay noticeably
    for (let i = 0; i < 7; i++) g.update(0.05);
    const decayedSp = Math.hypot(m.vx, m.vy);
    // Jump out of the decayed slide: back to sprint speed, not to the slide's peak
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const lateJumpSp = Math.hypot(m.vx, m.vy);
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    g.setKey('c', false);
    return { prevented, baseSp, cSlideActive, peakSp, decayedSp, lateJumpSp, maxAllowed: baseSp * 5 };
  });
  check(
    Object.values(apexCtrlRes.prevented).every(Boolean) &&
      apexCtrlRes.cSlideActive &&
      apexCtrlRes.peakSp > apexCtrlRes.baseSp * 1.4 &&
      apexCtrlRes.decayedSp < apexCtrlRes.peakSp * 0.85 &&
      apexCtrlRes.lateJumpSp >= apexCtrlRes.baseSp * 1.5 &&
      apexCtrlRes.lateJumpSp < apexCtrlRes.peakSp * 0.75,
    'Firefox/Chrome Ctrl+S/D/F/R/W guard + C key slide -> decay -> late jump at sprint speed ' +
      JSON.stringify(apexCtrlRes)
  );

  // 9b. Stamina costs for sliding and jumping (and blocking when stamina is insufficient)
  const stamMoveRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    m.x = 6;
    m.y = 12;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.sta = 100;
    m.staT = 0;
    // Slide deducts SLIDE_STAM_COST (14)
    m.vx = m.c.speed * 1.6;
    g.setKey(KB.sprint, true);
    g.setKey(KB.right, true);
    g.setKey('c', true);
    g.update(0.025);
    const staAfterSlide = m.sta;
    const slidWithSta = m.sliding;
    g.setKey('c', false);
    g.setKey(KB.right, false);
    // Reset to grounded non-sliding and test standalone jump deducts JUMP_STAM_COST (12)
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.z = 0;
    m.vz = 0;
    m.sta = 100;
    m.staT = 0;
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const staAfterJump = m.sta;
    const jumpedWithSta = m.vz > 0;
    // Insufficient stamina (< cost) blocks both initiating a slide and jumping
    m.z = 0;
    m.vz = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.sta = 5;
    m.staT = 1;
    m.vx = m.c.speed * 1.6;
    g.setKey(KB.right, true);
    g.setKey('c', true);
    g.update(0.025);
    const slidLowSta = m.sliding;
    g.setKey('c', false);
    g.setKey(KB.right, false);
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const jumpedLowSta = m.vz > 0;
    g.setKey(KB.sprint, false);
    return {
      slideCost: actionCost(m, g.SLIDE_STAM_COST),
      jumpCost: actionCost(m, g.JUMP_STAM_COST),
      staAfterSlide,
      slidWithSta,
      staAfterJump,
      jumpedWithSta,
      slidLowSta,
      jumpedLowSta,
    };
  });
  check(
    stamMoveRes.slidWithSta &&
      stamMoveRes.staAfterSlide <= 100 - stamMoveRes.slideCost + 0.4 &&
      stamMoveRes.jumpedWithSta &&
      stamMoveRes.staAfterJump <= 100 - stamMoveRes.jumpCost + 0.4 &&
      !stamMoveRes.slidLowSta &&
      !stamMoveRes.jumpedLowSta,
    'sliding and jumping deduct their share of stamina and are blocked when stamina is insufficient ' +
      JSON.stringify(stamMoveRes)
  );

  // 9c. Crouch: C or Ctrl without a sprint never slides, halves walking speed and returns stamina 1.4x as fast;
  // sprinting jumps gain no speed; and game keys still work while Ctrl is held to crouch
  const crouchRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    const reset = () =>
      Object.assign(m, {
        x: 4,
        y: 12,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        sta: 20,
        staT: 0,
        sliding: false,
        slideGraceT: 0,
        slideCdT: 0,
      });
    const regen = key => {
      reset();
      if (key) g.setKey(key, true);
      g.update(0.025);
      const from = m.sta;
      for (let i = 0; i < 20; i++) g.update(0.025);
      const out = { gain: m.sta - from, crouch: m.crouch, sliding: m.sliding };
      if (key) g.setKey(key, false);
      return out;
    };
    const stand = regen(null),
      c = regen('c'),
      ctrlKey = regen('control');
    reset();
    g.setKey(KB.right, true);
    g.setKey('c', true);
    let slid = false;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      slid ||= m.sliding;
    }
    const crouchSpeed = Math.hypot(m.vx, m.vy) / m.c.speed;
    g.setKey('c', false);
    // sprinting jump, no slide
    reset();
    m.sta = m.c.stamina;
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 12; i++) g.update(0.025);
    m.jumpBufT = g.MOVE.jumpBuf;
    let airSpeed = 0;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      if (m.z > 0) airSpeed = Math.max(airSpeed, Math.hypot(m.vx, m.vy) / m.c.speed);
    }
    g.setKey(KB.sprint, false);
    g.setKey(KB.right, false);
    for (let i = 0; i < 20; i++) g.update(0.025);
    // slide cooldown: letting go and pressing crouch again right away crouches; a second later it slides
    const trySlide = () => {
      Object.assign(m, { x: 4, z: 0, vz: 0, vx: m.c.speed * 1.6, vy: 0, sta: m.c.stamina });
      g.setKey('c', true);
      g.update(0.025);
      const started = m.sliding;
      g.setKey('c', false);
      g.update(0.025);
      return started;
    };
    reset();
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    const slides = [trySlide(), trySlide()];
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    for (let i = 0; i < 42; i++) g.update(0.025);
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    slides.push(trySlide());
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    // spread: crouching narrows musket (hip and aimed) and bow cones
    const cone = crouch => {
      const o = { crouch, aimTime: null };
      return [musketSpread(o), musketSpread({ ...o, aimTime: 2 }), bowDrawMetrics(1, steadiness(o)).spreadRad];
    };
    const wide = cone(false),
      spread = cone(true).map((v, i) => +(v / wide[i]).toFixed(3));
    // Ctrl held to crouch + the build key must still open build mode
    const press = type =>
      window.dispatchEvent(
        new KeyboardEvent(type, { key: KB.build, code: 'KeyB', ctrlKey: true, cancelable: true, bubbles: true })
      );
    const before = buildOn;
    const blocked = !press('keydown');
    press('keyup');
    const toggled = buildOn !== before;
    press('keydown');
    press('keyup');
    return { stand, c, ctrlKey, slid, crouchSpeed, airSpeed, blocked, toggled, slides, spread, key: KB_DEFAULT.slide };
  });
  check(
    !crouchRes.stand.crouch &&
      [crouchRes.c].every(x => x.crouch && !x.sliding && Math.abs(x.gain / crouchRes.stand.gain - 1.4) < 0.01) &&
      !crouchRes.ctrlKey.crouch &&
      !crouchRes.slid &&
      Math.abs(crouchRes.crouchSpeed - 0.5) < 0.02 &&
      crouchRes.airSpeed > 1.5 &&
      crouchRes.airSpeed <= 1.61 &&
      crouchRes.blocked &&
      crouchRes.toggled &&
      crouchRes.slides.join() === 'true,false,true' &&
      crouchRes.spread.every(v => v === 0.7) &&
      crouchRes.key === 'c',
    'crouch: no slide without sprint, half speed, 1.4x stamina regen, plain jumps gain no speed, Ctrl alone does not crouch, Ctrl + game keys work, 1 s slide cooldown, 30% tighter spread ' +
      JSON.stringify(crouchRes)
  );

  // 10. Editor Prefabs tab + Ctrl+Z undo/redo check
  const pfPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  pfPage.on('pageerror', e => failures.push('editor prefabs pageerror: ' + e.message));
  await pfPage.goto(base + 'editor.html', { waitUntil: 'networkidle' });
  await pfPage.click('nav button[data-tab="prefabs"]');
  const pfRes = await pfPage.evaluate(() => {
    const before = document.querySelectorAll('#pfBoxList button').length;
    document.getElementById('pfAddBox').click();
    const afterAdd = document.querySelectorAll('#pfBoxList button').length;
    return { before, afterAdd };
  });
  await pfPage.waitForTimeout(450); // allow debounced history commit
  await pfPage.keyboard.press('Control+z');
  const afterUndo = await pfPage.evaluate(() => document.querySelectorAll('#pfBoxList button').length);
  check(
    pfRes.before >= 5 && pfRes.afterAdd === pfRes.before + 1 && afterUndo === pfRes.before,
    'editor Prefabs tab loads voxel prefabs, adds box, and Ctrl+Z undoes cleanly ' +
      JSON.stringify({ ...pfRes, afterUndo })
  );
  await pfPage.close();

  // 10b. Campaign: character creation, village, world map, frozen dialogue, first venture, exit block, burned village,
  // a terrain venture, hex events, dying back to the save, continuing after a reload
  const sPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  sPage.on('pageerror', e => failures.push('story pageerror: ' + e.message));
  await sPage.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await sPage.click('#play');
  await sPage.click('#modes button[data-mode="story"]');
  check(
    (await sPage.locator('#slots .slot').count()) === 1 &&
      !(await sPage.locator('#sizes').isVisible()) &&
      !(await sPage.locator('#slots select[name=class]').isVisible()) &&
      !(await sPage.locator('#slots select[name=subclass]').isVisible()),
    'Campaign shows one character card with no party size, class or subclass'
  );
  await sPage.fill('#slots input[name=name]', 'Smoke');
  await sPage.click('#go');
  await sPage.waitForFunction(() => window.__game.state === 'play');
  const agreed = await sPage.evaluate(() => {
    const first = dialogue && dialogue.lines[0].speaker;
    while (dialogue) dialogueKey(' ');
    return first === 'player' && !!story.done.venor_agrees && hexNeighbors(HOME_HEX).every(h => h.t === 'f');
  });
  check(agreed, 'a new campaign opens with Venor agreeing to go, and every hex next to home is forest');
  const st1 = await sPage.evaluate(() => ({
    story: !!story,
    mode,
    names: party.map(m => m.name),
    venorLv: party[1] && party[1].level,
    venorGun: party[1] && party[1].eq.weapon,
    kit: [ctrl.eq.weapon, ctrl.eq.secondary, ctrl.eq.offhand, ctrl.eq.body, ctrl.inv.length],
    spells: ctrl.slots.filter(Boolean).concat(ctrl.mem),
    fountain: structures.filter(p => /fountain$/.test(p.id)).length,
    houses: structures.filter(s => PREFABS[s.id]).length,
    size: MW + 'x' + MH,
    walls: structures.filter(s => s.id === 'town_wall').length,
    snapped: JSON.stringify(
      tilePath([
        [0, 0],
        [5.2, 2],
        [5, 9],
      ])
    ),
    offGrid: VILLAGE.walls.runs.flatMap(r =>
      r.slice(1).filter(([x, y], k) => {
        const dx = Math.abs(x - r[k][0]),
          dy = Math.abs(y - r[k][1]);
        return dx && dy && dx !== dy;
      })
    ).length,
    // road tiles carry cobbles, baked once per variant and edge set
    cobbles: (() => {
      const i = map.indexOf(9),
        t = floorTex(9, i % MW, Math.floor(i / MW));
      return !!t && t === floorTex(9, i % MW, Math.floor(i / MW));
    })(),
    wheat: flora.filter(f => f === PLANT0 + PLANT_IDS.indexOf('wheat')).length,
    stalls: structures.filter(p => p.id === 'market_stall').length,
    gate: !!story.gate,
  }));
  check(
    st1.story &&
      st1.mode === 'dungeon' &&
      st1.names[0] === 'Smoke' &&
      st1.names[1] === 'Venor' &&
      st1.venorLv === 10 &&
      st1.venorGun === 'musket' &&
      st1.kit.join() === 'dagger,,,,0' &&
      st1.spells.join() === '' &&
      st1.fountain === 2 &&
      st1.size === '474x290' &&
      st1.houses > 100 &&
      st1.walls > 50 &&
      st1.offGrid === 0 &&
      st1.snapped === '[[0,0],[2,2],[5,2],[5,9]]' &&
      st1.cobbles &&
      st1.wheat > 10000 &&
      st1.stalls >= 3 &&
      st1.gate,
    'story start: classless level 1 (dagger only, no spells), level 10 Venor, river village with houses/walls (on the tile axes or 45 degrees)/wheat/market/gate ' +
      JSON.stringify(st1)
  );
  // Depth sorting: a character at the back of a house floor draws after the floor (not under it),
  // and one standing behind the house draws before its back wall.
  const depthRes = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const h = addPrefabInstance('timber_cabin', 240, 262);
    const [a, v] = party;
    const keep = [a.x, a.y, v.x, v.y];
    a.x = h.x + 1.2;
    a.y = h.y + 1.0;
    v.x = h.x + 2.5;
    v.y = h.y - 0.6;
    g.render();
    const idx = f => draws.findIndex(f);
    const base = h.boxes.find(b => b.part === 'base');
    const back = h.boxes.find(b => b.part === 'wall' && b.y0 === h.y);
    const r = {
      inside: idx(o => o.ent === a) > idx(o => o.pbox === base),
      behind: idx(o => o.ent === v) < idx(o => o.pbox === back),
    };
    // On a bridge: standing on the back corner of a deck tile still draws over that deck.
    const br = VILLAGE.bridges[0];
    const bx = Math.floor((br.from[0] + br.to[0]) / 2),
      by = Math.floor((br.from[1] + br.to[1]) / 2);
    const keepZ = a.z;
    a.x = bx + 0.2;
    a.y = by + 0.2;
    a.z = deckAt(bx, by) ? deckAt(bx, by).z : 0;
    seen[by * MW + bx] = 1;
    g.render();
    r.bridge =
      idx(o => o.bridge === deckAt(bx, by)) >= 0 &&
      idx(o => o.ent === a) > idx(o => o.bridge === deckAt(bx, by) && !o.brail);
    a.z = keepZ;
    [a.x, a.y, v.x, v.y] = keep;
    g.paused = false;
    return r;
  });
  check(
    depthRes.inside && depthRes.behind && depthRes.bridge,
    'depth sort: inside a house over its floor, behind it under its back wall, on a bridge over its deck ' +
      JSON.stringify(depthRes)
  );
  // Structures: bodies stop at the walls, sort in front of and behind the image strips, and fade a building that hides
  // them; every place in the village can be walked to on dry ground, before and after the fire.
  const strRes = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const [a, v] = party,
      keep = [a.x, a.y, v.x, v.y],
      S = structures.find(s => s.id === 'townhouse_a' && !s.rot),
      out = {};
    out.solid = collides(S.x + 2.5, S.y + 3, a.r, 0) && solid(S.x + 2, S.y + 3);
    const order = (dx, dy) => {
      a.x = v.x = S.x + dx;
      a.y = v.y = S.y + dy;
      for (let k = 0; k < 40; k++) {
        time += 0.05;
        g.render();
      }
      const at = draws.findIndex(o => o.ent === a),
        strips = draws
          .map((o, i) =>
            o.struct && o.struct === STRUCT_BAKES.get(S.key) && Math.abs(o.x + HW / 2 - VW / 2) < 60 ? i : -1
          )
          .filter(i => i >= 0);
      return { over: strips.every(i => i < at), under: strips.every(i => i > at), fade: S.fade };
    };
    const front = order(2.5, S.d + 0.5),
      back = order(2.5, -0.6);
    out.front = front.over && front.fade === 0;
    out.back = back.under && back.fade === 1;
    // The church draws block by block: in the notch east of its nave, a body draws after the tower and nave blocks
    // behind it and before the aisle block in front of it.
    const C = structures.find(s => s.id === 'church' && !s.rot);
    a.x = v.x = C.x + 10.9;
    a.y = v.y = C.y + 5.8;
    for (let k = 0; k < 10; k++) {
      time += 0.05;
      g.render();
    }
    const at2 = draws.findIndex(o => o.ent === a),
      partStrips = (i, near) =>
        draws.map((o, j) => (o.struct === STRUCT_BAKES.get(C.parts[i].key) && near(o) ? j : -1)).filter(j => j >= 0),
      onMe = o => Math.abs(o.x + HW / 2 - VW / 2) < 50;
    out.church =
      !!C.parts &&
      C.parts.length === C.solids.length + 1 &&
      partStrips(1, onMe).length > 0 &&
      partStrips(1, onMe).every(j => j < at2) &&
      partStrips(3, () => true).some(j => j > at2);
    [a.x, a.y, v.x, v.y] = keep;
    const walk = () => {
      const N = MW * MH,
        zz = new Float32Array(N).fill(-1),
        q = [VILLAGE.start[1] * MW + VILLAGE.start[0]];
      zz[q[0]] = 0;
      while (q.length) {
        const i = q.pop(),
          x = i % MW,
          y = (i / MW) | 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx,
            ny = y + dy,
            j = ny * MW + nx;
          if (nx < 1 || ny < 1 || nx > MW - 2 || ny > MH - 2 || zz[j] >= 0) continue;
          let z = zz[i],
            ok = true;
          for (let k = 1; k <= 4 && ok; k++) {
            const px = x + 0.5 + (dx * k) / 4,
              py = y + 0.5 + (dy * k) / 4;
            if (collides(px, py, a.r, z, true)) ok = false;
            else z = floorZAt(Math.floor(px), Math.floor(py), z);
          }
          if (!ok || (map[j] === 11 && z < 0.4)) continue;
          zz[j] = z;
          q.push(j);
        }
      }
      const near = (x, y) => {
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) if (zz[(y + dy) * MW + x + dx] >= 0) return true;
        return false;
      };
      return Object.entries({
        gate: [249, 75], north: [285, 50], church: [232, 134], market: [288, 155], manor: [270, 215],
        pocket: [312, 110], coast: [25, 95], south: [141, 230], pier: [9, 95],
      }).filter(([, [x, y]]) => !near(x, y)).map(([k]) => k); // prettier-ignore
    };
    out.cutOff = walk();
    story.burned = true;
    // the four stages of the cleanup: each has to stay walkable, and each leaves less lying about
    const was = story.completed;
    out.cutOffBurned = [];
    out.stages = [1, 2, 3, 4].map(n => {
      story.completed = n;
      buildVillage(true);
      out.cutOffBurned.push(...walk().map(k => n + ':' + k));
      return {
        wreck: dungeonDecor.length,
        fires: villageFires.length,
        smoke: villageSmoke.length,
        turret: dungeonDecor.filter(o => o.kind.startsWith('turret_')).length,
      };
    });
    story.completed = was;
    story.burned = false;
    enterFloor();
    g.paused = false;
    return out;
  });
  check(
    strRes.solid &&
      strRes.front &&
      strRes.back &&
      strRes.church &&
      !strRes.cutOff.length &&
      !strRes.cutOffBurned.length,
    'structures block, sort and fade around bodies; every village area is reachable on foot, burnt or not ' +
      JSON.stringify(strRes)
  );
  const [s1, s2, s3, s4] = strRes.stages;
  check(
    s1.fires > 20 &&
      !s2.fires &&
      s1.smoke > s2.smoke &&
      s2.smoke > 0 &&
      !s3.smoke &&
      s1.wreck > s2.wreck &&
      s2.wreck > s3.wreck &&
      s3.wreck > s4.wreck &&
      s4.turret > 0 &&
      s4.turret === s1.turret,
    'the burned village is cleaned up a stage per venture, and the fallen turrets stay ' + JSON.stringify(strRes.stages)
  );
  const st2 = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    for (const m of party) {
      m.x = story.gate.x;
      m.y = story.gate.y + 0.6;
    }
    g.update(1 / 60);
    const quiet = !dialogue; // walking through the gate opens nothing
    storyInteract();
    const prompt = quiet && dialogue && dialogue.kind;
    const t0 = time;
    g.update(1 / 60);
    const frozen = time === t0;
    const far = [...HEXES.values()].find(h => h.t === 'L').id;
    ventureTo(far); // out of reach: nothing happens
    const kept = dialogue && dialogue.kind === 'map' && story.visits === 0;
    g.render();
    delete story.opening; // exercise the original relic route for older campaigns
    // with only a dagger, the three weapon hexes are the only ones open
    const spots = relicHexes(),
      open = openHexes().map(h => spots[h.id]);
    closeWorldMap();
    const put = (x, y) => {
      for (const m of party) {
        m.x = x;
        m.y = y;
        m.z = elevAt(Math.floor(x), Math.floor(y));
        m.vx = m.vy = 0;
      }
    };
    const hexOf = id => Object.keys(spots).find(k => spots[k] === id);
    const skip = () => {
      while (dialogue) dialogueKey(' ');
    };
    ventureTo(hexOf('bow'));
    const talk = dialogue && dialogue.kind;
    skip();
    const visits = story.visits;
    const v = story.venture;
    const posted = ents.filter(e => e.post).length;
    const sleeping = ents.filter(e => e.asleep).length;
    floodHex(Math.floor(v.from.x), Math.floor(v.from.y));
    const trail = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([x, y]) => hexReach[(Math.floor(v.y) + y) * MW + Math.floor(v.x) + x]);
    g.render();
    // a gunshot from the trail head draws them without giving you away
    put(v.from.x, v.from.y);
    sfx('musket_shot', ctrl);
    const heard = ents.filter(e => e.watch === 'go').length;
    const unseen = stealthQuiet() && !v.ran;
    // step in front of one that is awake: it sees you, and Venor calls the run
    const bear = ents.find(e => !e.asleep);
    godmode = true;
    bear.face = 0;
    // open ground in front of it, whatever this campaign's map put there
    for (const dx of [0, 1, 2]) map[Math.floor(bear.y) * MW + Math.floor(bear.x) + dx] = 0;
    put(bear.x + 1.2, bear.y);
    for (let k = 0; k < 240 && !dialogue; k++) g.update(1 / 60);
    const spotted = v.ran && !!story.done.venor_spotted && !!story.exitBlock;
    skip();
    // out of their sight they go to where they last saw you, then look for you
    put(2.5, 2.5);
    for (let k = 0; k < 150; k++) {
      skip(); // Venor may start on you as soon as you are clear
      g.update(1 / 60);
    }
    const lost = stealthQuiet() && ents.some(e => e.watch === 'go' || e.watch === 'look');
    // take the bow on the way: the player becomes that class at the same level
    const p = story.pedestals[0];
    put(p.x, p.y + 0.6);
    const level = ctrl.level;
    storyInteract();
    const training = !!story.done.take_bow && !!dialogue && dialogue.lines.some(l => /special training/.test(l.text));
    skip();
    // the chastising on the way back
    put(v.from.x + 4, v.from.y);
    g.update(1 / 60);
    const scolded = !!story.done.venor_fleeing;
    skip();
    godmode = false;
    return {
      prompt,
      kept,
      frozen,
      talk,
      visits,
      depth,
      open,
      posted,
      sleeping,
      trail,
      heard,
      unseen,
      spotted,
      lost,
      training,
      scolded,
      cid: ctrl.cid,
      weapon: ctrl.eq.weapon,
      secondary: ctrl.eq.secondary,
      sameLevel: ctrl.level === level && party[0] === ctrl,
      taken: p.taken && !!story.relics.bow && v.got,
    };
  });
  check(
    st2.prompt === 'map' &&
      st2.kept &&
      st2.frozen &&
      st2.talk === 'talk' &&
      st2.visits === 1 &&
      st2.depth === 1 &&
      st2.open.slice().sort().join() === 'bow,sword,tome' &&
      st2.posted === 3 &&
      st2.sleeping === 2 &&
      st2.trail &&
      st2.heard >= 1 &&
      st2.unseen &&
      st2.spotted &&
      st2.lost &&
      st2.training &&
      st2.scolded &&
      st2.cid === 'ranger' &&
      st2.weapon === 'shortbow' &&
      st2.secondary === 'dagger' &&
      st2.sameLevel &&
      st2.taken,
    'venture 1 goes to one of three weapon hexes by home; enemies hear a shot, see you, search where they lost you; being seen starts the run, and the weapon sets the class ' +
      JSON.stringify(st2)
  );
  await sPage.evaluate(() => {
    // walk up to the survivors at the church and talk to the nun
    window.__survivors = g => {
      const near = (x, y) => {
        for (const m of party) {
          m.x = x;
          m.y = y;
        }
      };
      const clear = residents.every(
        (o, i) =>
          !collides(o.x, o.y, o.r) && residents.every((q, j) => i === j || Math.hypot(o.x - q.x, o.y - q.y) > o.r + q.r)
      );
      weather.type = 'sunny'; // in rain they would be inside the church
      let nun = residents.find(o => o.id === 'nun');
      const waiting = !!meetEvent('survivors') && !dialogue;
      near(nun.x + 0.2, nun.y + 1.1);
      g.update(1 / 60);
      const met = dialogue && dialogue.lines[0].speaker;
      g.render();
      while (dialogue) dialogueKey(' ');
      g.update(1 / 60);
      const once = !dialogue && !meetEvent('survivors');
      // they move to the manor once the talking is over
      nun = residents.find(o => o.id === 'nun');
      const smith = residents.find(o => o.id === 'blacksmith');
      near(smith.x, smith.y + 1.1);
      g.update(1 / 60);
      talkTo(smith);
      const first = dialogue && dialogue.lines[0];
      while (dialogue) dialogueKey(' ');
      talkTo(smith);
      const second = dialogue && dialogue.lines[0];
      while (dialogue) dialogueKey(' ');
      near(nun.x, nun.y + 1.1);
      g.update(1 / 60);
      talkTo(nun);
      while (dialogue) dialogueKey(' ');
      near(nun.x + 0.1, nun.y);
      g.update(1 / 60);
      return {
        people: residents.length,
        apart: clear,
        waiting,
        met,
        once,
        saved: !!campaignSave().story.done.survivors_meet,
        nun: nun.id,
        turns: !!second && second.text !== first.text,
        pushed: Math.hypot(ctrl.x - nun.x, ctrl.y - nun.y) > (ctrl.r + nun.r) * 0.95,
      };
    };
  });
  const st3 = await sPage.evaluate(() => {
    const g = window.__game;
    // a guarded chest beside you, to check how looting one opens the way home
    for (const e of ents) e.hp = 0;
    ents.length = 0;
    story.exitBlock = null;
    floodHex(Math.floor(ctrl.x), Math.floor(ctrl.y));
    const [tx, ty] = hexSpot(ctrl.x, ctrl.y, 3, 8);
    const c = addProp('chest', tx, ty);
    c.main = true;
    fillMainChest(c, 3);
    story.mainChest = c;
    ctrl.x = c.x + 0.5;
    ctrl.y = c.y + 1.4;
    openProp = c;
    invOpen = true;
    g.update(1 / 60);
    const beforeEmpty = !!story.exitBlock;
    // take one item and close the chest (a full pack must not lock you in): that counts as looted
    const first = c.inv[0];
    if (autoPlace(ctrl, first.id)) c.inv.splice(0, 1);
    const left = c.inv.length;
    invOpen = false;
    openProp = null;
    g.update(1 / 60);
    const block = !!story.exitBlock && left > 0;
    while (dialogue) dialogueKey(' '); // the word on a finished chest run
    // a companion who falls in the dungeon comes home at half health
    const friend = party.find(m => m !== ctrl);
    if (friend) damage(friend, 99999, { x: friend.x + 1, y: friend.y });
    const fellOut = friend ? !party.includes(friend) : true;
    ctrl.x = story.exitBlock.x;
    ctrl.y = story.exitBlock.y;
    g.update(1 / 60);
    const prompt = dialogue && dialogue.kind;
    dialogueKey(KB.interact); // Yes: finish exploring
    const talk = dialogue && dialogue.kind;
    while (dialogue) dialogueKey(' ');
    g.render();
    const res = {
      beforeEmpty,
      block,
      prompt,
      talk,
      depth,
      completed: story.completed,
      burned: structures.filter(s => s.state === 'ruin').length,
      lost: VILLAGE.bridges
        .filter(b => b.lost)
        .every(b => {
          const x = Math.floor((b.from[0] + b.to[0]) / 2),
            y = Math.floor((b.from[1] + b.to[1]) / 2);
          return map[y * MW + x] === 11 && !deckAt(x, y);
        }),
      coins,
      trader: props.filter(p => p.d.shop).length,
      ...window.__survivors(g),
      fellOut,
      friendBack: friend ? party.includes(friend) && friend.hp === Math.max(1, Math.round(friend.maxhp * 0.5)) : true,
    };
    g.paused = false;
    return res;
  });
  check(
    !st3.beforeEmpty &&
      st3.block &&
      st3.prompt === 'choice' &&
      st3.talk === 'talk' &&
      st3.depth === 0 &&
      st3.completed === 1 &&
      st3.burned > 10 &&
      st3.lost &&
      st3.coins > 0 &&
      st3.trader === 0 &&
      st3.people === 8 &&
      st3.apart &&
      st3.waiting &&
      st3.met === 'blacksmith' &&
      st3.once &&
      st3.saved &&
      st3.turns &&
      st3.pushed &&
      st3.fellOut &&
      st3.friendBack,
    'taking from the main chest and closing it spawns the exit block and pays coins; its prompt returns to a burned village (ruins, 3 bridges lost) with the Venor dialogue, no trader yet and the fallen companion back at half health; 8 survivors stand apart by the church, meeting them plays once and is saved, F talks to one, and nobody walks through them ' +
      JSON.stringify(st3)
  );
  // the search for the four still hidden, and the church meeting that ends it
  const hunt = await sPage.evaluate(() => {
    const g = window.__game,
      out = {},
      was = { res: { ...res }, at: party.map(m => [m, m.x, m.y]), done: { ...story.done } },
      run = seconds => {
        for (let i = 0; i < seconds * 30; i++) g.update(1 / 30);
      },
      put = (x, y) => {
        for (const m of party) Object.assign(m, { x, y, z: elevAt(Math.floor(x), Math.floor(y)) });
      },
      talk = () => {
        const all = [];
        while (dialogue && dialogue.kind === 'talk') {
          all.push(...dialogue.lines.map(l => l.text));
          dialogue.i = dialogue.lines.length - 1;
          dialogueKey(' ');
        }
        return all;
      };
    g.paused = true;
    weather.type = 'sunny';
    weather.timer = 999;
    openWorldMap();
    out.held = dialogue.view;
    dialogue = null;
    out.board = !boardEntries().some(r => r.id === 'venture' || r.id === 'manage');
    openManage(true);
    out.locked = !dialogue.run;
    dialogue = null;
    {
      // ruins offer nothing until the meeting
      const d = doorstep(siteOf('smithy'));
      put(d.x, d.y);
      out.noPrompt =
        !nearSite(ctrl) && !boardEntries().some(r => ['smithy', 'bakery', 'church', 'house'].includes(r.id));
    }
    out.hidden = Object.keys(searchSpots).length === 2;
    // the screams cut to the map with each area marked
    openDialogue(STORY.events.find(e => e.id === 'search_starts').lines, null);
    dialogue.i = dialogue.lines.findIndex(l => l.area);
    g.render();
    out.screams = dialogue.lines.filter(l => l.area && SEARCH.sites.some(q => q.id === l.area)).length === 2;
    dialogue = null;
    openManage();
    g.render();
    dialogue = null;
    {
      const id = 'market',
        s = searchSpots[id];
      put(s.x, s.y + 0.2);
      run(0.5);
      out.heard = s.heard;
      out.banged = s.bangAt > 0;
      g.render();
      storyInteract();
      keys[KB.interact] = true;
      run(1);
      out.slow = !isFound('mason');
      run(2);
      keys[KB.interact] = false;
      out.pair =
        isFound('mason') &&
        isFound('record_keeper') &&
        talk().length > 1 &&
        ['mason', 'record_keeper'].every(q => residents.some(o => o.id === q));
    }
    const nun = residents.find(o => o.id === 'nun');
    put(nun.x, nun.y + 1.1);
    run(0.2);
    searchTalk(nun);
    out.hint = talk().join() === SEARCH.sites.find(p => p.id === 'shore').hint;
    enterInterior('church');
    out.gathered = residents.filter(o => o.group === 'survivors' || o.group === 'found').length;
    put(...SEARCH.meetingSpot);
    out.stand = !collides(ctrl.x, ctrl.y, ctrl.r);
    residents = residents.filter(o => Math.hypot(o.x - ctrl.x, o.y - ctrl.y) > 2);
    storyInteract();
    out.warned = dialogue && dialogue.kind === 'choice' && dialogue.text.startsWith('2 people');
    dialogueKey(KB.interact);
    const said = talk();
    out.meeting = said.some(t => t.includes('Ask the kid')) && said.some(t => t.startsWith('Before we go'));
    run(0.2);
    out.pick = dialogue && dialogue.kind === 'board' && dialogue.locked;
    dialogueKey('escape');
    out.stays = !!dialogue;
    g.render();
    const iron = res.iron;
    dialogue.sel = 1;
    dialogueKey(KB.interact);
    out.paid = res.iron === iron + 16 && campaignSave().story.search.priority === 'forge';
    leaveInterior();
    run(0.2);
    openWorldMap();
    out.free = !dialogue.view;
    dialogue = null;
    openManage(true);
    out.managed = dialogue.run;
    dialogue.t0 -= 5000;
    g.render();
    out.prompts = dialogue.btns.filter(b => b.w > 30 && b.h === 17).length > 3;
    dialogue = null;
    out.workers = townPeople().filter(p => p.hand && p.id === 'mason').length === 1;
    out.lost = !residents.some(o => o.id === 'hunter') && !Object.keys(searchSpots).length;
    // the checks below were written for the eight from the church
    story.search = { found: [], over: true, priority: 'none' };
    story.done = was.done;
    Object.assign(res, was.res);
    for (const [m, x, y] of was.at) Object.assign(m, { x, y });
    placeResidents();
    saveCampaign();
    g.paused = false;
    return out;
  });
  check(
    Object.values(hunt).every(Boolean) && hunt.gathered === 10,
    'after the survivors are met: no setting out or managing until the meeting; hidden people knock, are dug out by holding the key and join the village; Beatrice hints at the rest; the church meeting warns, loses who is still missing, and ends in a first priority that unlocks management ' +
      JSON.stringify(hunt)
  );
  const talkers = await sPage.evaluate(async () => {
    const kept = dialogue,
      was = party.slice();
    // stand-ins that only have what a portrait needs
    for (const [storyId, outfit] of [
      ['venor', 'venor'],
      ['nun', 'beatrice'],
    ])
      if (!party.some(m => m.storyId === storyId)) party.push({ ...party[0], storyId, outfit });
    openDialogue(
      [
        { speaker: 'venor', text: 'a' },
        { speaker: 'nun', text: 'b' },
        { speaker: 'player', text: 'c' },
        { speaker: 'farmer', text: 'd' },
      ],
      null
    );
    const step = async () => {
      drawTalkPortraits(dialogueBox(), dialogue.lines[dialogue.i].speaker);
      await new Promise(ok => setTimeout(ok, 400));
      drawTalkPortraits(dialogueBox(), dialogue.lines[dialogue.i].speaker);
      return [talkPose.lit.get('venor'), talkPose.lit.get('nun')];
    };
    const first = await step();
    dialogue.i = 1;
    const second = await step();
    dialogue.i = 2;
    const third = await step();
    const noOutsider = !talkPose.lit.has('player') && !talkPose.lit.has('farmer');
    const art = ['venor', 'nun'].every(id => speakerPortrait(speakerMember(id)) instanceof HTMLImageElement);
    dialogue = kept;
    party.length = 0;
    party.push(...was);
    return { first, second, third, noOutsider, art };
  });
  check(
    talkers.art &&
      talkers.first[0] > 0.95 &&
      talkers.first[1] === 0 &&
      talkers.second[0] < 0.05 &&
      talkers.second[1] > 0.95 &&
      talkers.third.every(v => v < 0.05) &&
      talkers.noOutsider,
    'only party members other than the player have a portrait, and only the one speaking is lit ' +
      JSON.stringify(talkers)
  );
  // the caravan: it comes home with the third finished venture (and to older saves that are already past it)
  const cav = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const state0 = { visits: story.visits, completed: story.completed, done: { ...story.done } };
    const at = (n, done) => {
      story.visits = story.completed = n;
      story.done = { ...state0.done, ...done };
      enterFloor();
      arriveHome(['villageReturn']);
      const lines = dialogue ? dialogue.lines.map(l => l.speaker) : [];
      const faces = lines.every(id => !!speakerPortrait(speakerMember(id)));
      if (dialogue) g.render();
      while (dialogue) dialogueKey(' ');
      g.update(1 / 60);
      g.render();
      return {
        lines: [...new Set(lines)].sort().join(),
        faces,
        people: residents.length,
        wagons: structures.filter(s => s.id === 'wagon').length,
        shop: props.filter(p => p.d.shop && p.inv.some(e => IT[e.id].type === 'weapon')).length,
        clear: residents.every(o => !collides(o.x, o.y, o.r)) && party.every(m => !collides(m.x, m.y, m.r)),
      };
    };
    const two = at(2, {}),
      three = at(3, {}),
      again = at(4, story.done),
      old = at(6, {});
    // the trader's figure talks through the shop
    const shop = props.find(p => p.d.shop);
    ctrl.x = shop.x + 0.5;
    ctrl.y = shop.y + 1.5;
    const opens = !nearResident(ctrl) && nearProp(ctrl) === shop;
    Object.assign(story, state0);
    delete story.traderStock;
    enterFloor();
    saveCampaign();
    g.paused = false;
    return { two, three, again, old, opens };
  });
  check(
    cav.two.people === 8 &&
      cav.two.wagons === 0 &&
      cav.two.shop === 0 &&
      cav.three.lines === 'caravan_leader,player,trader,venor' &&
      cav.three.faces &&
      cav.three.people === 13 &&
      cav.three.wagons === 2 &&
      cav.three.shop === 1 &&
      cav.three.clear &&
      cav.again.lines === '' &&
      cav.again.people === 13 &&
      cav.old.lines === cav.three.lines &&
      cav.opens,
    'the caravan arrives with the third finished venture: 2 wagons, 6 people and a stocked trader by the gate (Beatrice leaves the church crowd to join the party), its dialogue plays once with a portrait for every speaker, and an older save further along still gets it ' +
      JSON.stringify(cav)
  );
  const routines = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const before = {
      completed: story.completed,
      time,
      dayTime,
      weather: weather.type,
      trader: story.traderStock,
      done: story.done,
    };
    story.done = { ...story.done, survivors_meet: true, caravan_meet: true };
    story.completed = 3;
    party = party.filter(m => m.storyId !== 'nun'); // back in the village crowd for the rest of these checks
    enterFloor();
    const nun = residents.find(o => o.id === 'nun');
    const trader = residents.find(o => o.id === 'trader');
    const active = residents.filter(o => o.routine);
    const tick = seconds => {
      for (let frame = 0; frame < seconds * 60; frame++) {
        time += 1 / 60;
        updateResidents(1 / 60);
      }
    };
    for (const m of party) {
      m.x = 231;
      m.y = 129;
    }
    weather.type = 'sunny';
    dayTime = 140;
    tick(8);
    const works = active.some(o => Math.hypot(o.x - o.routine.home.x, o.y - o.routine.home.y) > 1);
    const offsets = new Set(active.map(o => o.routine.offset)).size;
    dayTime = 250;
    let chats = false;
    for (let second = 0; second < 24; second++) {
      tick(1);
      chats ||= active.some(o => o.routine.chat?.routine.chat === o);
    }
    const gathers = active.every(o => o.routine.goal === o.routine.gather);
    weather.type = 'rainy';
    tick(11);
    const rain = active.every(o =>
      o.group === 'survivors' && !o.home
        ? o.indoors
        : o.routine.goal === o.routine.shelter &&
          Math.hypot(o.x - o.routine.shelter.x, o.y - o.routine.shelter.y) < 0.15
    );
    weather.type = 'sunny';
    tick(1);
    spawnEnemy('grunt', nun.x + 1, nun.y, 1);
    tick(2);
    const flee = nun.routine.threatUntil > time && nun.routine.goal === nun.routine.refuge;
    const shop = !trader.routine;
    story.completed = before.completed;
    story.traderStock = before.trader;
    story.done = before.done;
    enterFloor();
    time = before.time;
    dayTime = before.dayTime;
    weather.type = before.weather;
    g.paused = false;
    return { works, offsets, gathers, chats, rain, flee, shop };
  });
  check(
    routines.works &&
      routines.offsets === 13 &&
      routines.gathers &&
      routines.chats &&
      routines.rain &&
      routines.flee &&
      routines.shop,
    'residents walk staggered schedules, gather and chat, shelter from rain, and flee nearby enemies while the trader remains at the shop ' +
      JSON.stringify(routines)
  );
  // rain before you have met the survivors: they wait in the church, and meeting them there has its own lines
  const rain = await sPage.evaluate(() => {
    const g = window.__game,
      was = {
        done: { ...story.done },
        type: weather.type,
        venture: story.completed,
        party: party.map(m => [m, m.x, m.y]),
      };
    g.paused = true;
    while (dialogue) dialogueKey(' ');
    delete story.done.survivors_meet;
    const search = story.search;
    delete story.search; // unmet survivors have not started the search
    story.completed = 1;
    placeResidents();
    weather.type = 'rainy';
    weather.timer = 999;
    for (let i = 0; i < 700; i++) g.update(1 / 30);
    const inside = residents.filter(o => o.group === 'survivors').every(o => o.indoors) && !dialogue;
    enterInterior('church');
    g.update(1 / 30);
    const src = dialogue && dialogue.src.join('/');
    while (dialogue) dialogueKey(' ');
    leaveInterior();
    story.done = was.done;
    story.search = search;
    story.completed = was.venture;
    weather.type = was.type;
    for (const [m, x, y] of was.party) Object.assign(m, { x, y });
    placeResidents();
    g.paused = false;
    return { inside, src };
  });
  check(
    rain.inside && rain.src === 'story/events/survivors_meet/rainLines',
    'in rain the unmet survivors wait in the church and the meeting there uses the rain lines ' + JSON.stringify(rain)
  );
  // rebuilding with your own wood and iron, the faster stamina, the board and village management
  const reb = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const keep = JSON.stringify(campaignSave()),
      res0 = { ...res },
      back = { visits: story.visits, completed: story.completed, done: { ...story.done } };
    story.visits = story.completed = 3;
    story.done = { ...story.done, survivors_meet: true, caravan_arrives: true };
    delete story.traderStock;
    enterFloor();
    const tap = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })),
      out = {};
    // every ruin can be reached from its doorstep
    let bad = 0;
    for (const b of SITES.values()) {
      const d = doorstep(b);
      if (!teleportHome(d.x, d.y) || collides(ctrl.x, ctrl.y, ctrl.r) || !nearSite(ctrl)) bad++;
    }
    out.sites = SITES.size;
    out.bad = bad;
    // too poor, then paid for from your own pocket
    const smithy = siteOf('smithy'),
      K = siteKind(smithy),
      d = doorstep(smithy),
      ruins = () => structures.filter(s => s.state === 'ruin' || s.state === 'burnt').length,
      before = ruins();
    teleportHome(d.x, d.y);
    residents = residents.filter(o => Math.hypot(o.x - ctrl.x, o.y - ctrl.y) > 4);
    res.wood = K.wood - 1;
    res.iron = K.iron;
    storyInteract();
    out.poor = !dialogue && !isRebuilt(smithy) && res.iron === K.iron;
    res.wood = K.wood + 3;
    storyInteract();
    const asked = dialogue && dialogue.kind === 'choice';
    dialogueKey(KB.interact);
    out.paid = asked && res.wood === 3 && res.iron === 0 && isRebuilt(smithy) && ruins() === before - 1;
    out.solid = collides(smithy.x + 0.2, smithy.y + 0.2, 0.2);
    const smith = residents.find(o => o.id === 'blacksmith');
    out.moved = Math.hypot(smith.x - d.x, smith.y - d.y) < 5;
    // the smith: one tier up, once per venture
    const from = Object.keys(IT).find(k => betterWeapon(k)),
      hand = ctrl.hand,
      weapon = ctrl.eq.weapon;
    ctrl.hand = 'primary';
    ctrl.eq.weapon = from;
    res.iron = 50;
    residentService(smith);
    dialogueKey(KB.interact);
    out.smith =
      IT[ctrl.eq.weapon].tier === IT[from].tier + 1 && res.iron === 50 - REBUILD.smithIron && !residentService(smith);
    ctrl.eq.weapon = weapon;
    ctrl.hand = hand;
    // the bakery and a house: bread once per venture, beds, a full rest
    res.wood = res.iron = 500;
    // the N map's picture: a new building repaints its own spot at once, and matches a picture painted from scratch
    startOverview();
    while (!stepOverview(500));
    rebuildSite(siteOf('bakery'));
    startOverview();
    out.patched = !overview.job;
    const patched = overview.c.toDataURL();
    overview.key = '';
    overview.c = null;
    startOverview();
    while (!stepOverview(500));
    out.samePicture = overview.c.toDataURL() === patched;
    const inv = ctrl.inv;
    ctrl.inv = [];
    residentService(residents.find(o => o.id === 'baker'));
    residentService(residents.find(o => o.id === 'baker'));
    out.bread = ctrl.inv.filter(e => e.id === 'bread').length;
    ctrl.inv = inv;
    ctrl.hp = 1;
    restAtHome();
    out.noRest = ctrl.hp === 1;
    rebuildSite([...SITES.values()].find(isHouse));
    restAtHome();
    out.rest = ctrl.hp === ctrl.maxhp;
    out.apart = residents.every(
      (o, i) =>
        !collides(o.x, o.y, o.r) && residents.every((q, j) => i === j || Math.hypot(o.x - q.x, o.y - q.y) > o.r + q.r)
    );
    // stamina at home against the same second away, standing and crouched
    const gain = (dep, crouch) => {
      const real = depth;
      ctrl.sta = 1;
      ctrl.crouch = crouch;
      ctrl.staDelay = 0;
      depth = dep;
      const s0 = ctrl.sta,
        spd = homeRegen();
      depth = real;
      if (dep === 0) g.update(1 / 60);
      const got = ctrl.sta - s0;
      ctrl.crouch = false;
      return { spd, got };
    };
    out.regen = [gain(0, false), gain(0, true), gain(1, false)].map(o => [o.spd, +o.got.toFixed(3)]);
    // the board: a row per thing to do, each puts you on free ground
    const board = [];
    teleportHome(BOARD.x + 1, BOARD.y + 2);
    out.atBoard = atBoard(ctrl);
    storyInteract();
    out.board = dialogue && dialogue.kind;
    const n = dialogue.rows.length;
    g.render();
    for (let k = 0; k < n; k++) {
      dialogue = null;
      openBoard();
      const r = dialogue.rows[k];
      dialogue.sel = k;
      dialogueKey(KB.interact);
      board.push(r.id);
      if (r.act) out.boardManage = dialogue && dialogue.kind;
      else if (Math.hypot(ctrl.x - r.to[0], ctrl.y - r.to[1]) > 6 || party.some(m => collides(m.x, m.y, m.r))) bad++;
    }
    out.rows = board.join();
    out.badTeleport = bad;
    dialogue = null;
    // M and N
    tap(KB.worldMap);
    out.map = dialogue && dialogue.kind === 'map' && !dialogue.view && dialogue.sel !== null;
    tap(KB.worldMap);
    out.mapShut = !dialogue;
    tap(KB.manage);
    out.manage = dialogue && dialogue.kind;
    const frozen = ctrl.sta;
    g.render();
    while (!stepOverview(500));
    dialogue.t0 -= 5000;
    g.render();
    // N opens the map: the church door, the manor and eight bridges (three still broken), to travel by
    out.spots = dialogue.btns
      .filter((b, i) => i < dialogue.btns.length - 1 && i % 2 === 0)
      .map(b => !b.locked)
      .join();
    tap('tab');
    g.render();
    const btn = dialogue.btns.length;
    setJob('fields', 1);
    setJob('build', 1);
    g.render();
    out.buttons = btn;
    out.jobs = townJobs(story.town, townFacts()['hands']).idle;
    const cue = townStep(story.town, townFacts()).next;
    tickTown();
    out.forecast = ['wheat', 'bread', 'morale', 'treasury'].every(k => cue[k] === story.town[k]);
    // a bridge project: paid from the village's stores, not yours
    Object.assign(story.town, { wood: 90, stone: 90, metal: 90 });
    const mine = JSON.stringify(res);
    startProject(TOWN.projects.find(p => p.id === 'market'));
    for (let k = 0; k < 4; k++) tickTown();
    out.bridge = townBuilt('market') && JSON.stringify(res) === mine && story.town.wood < 90;
    tap('tab');
    g.render();
    const spot = travelSpots().find(q => q.id === 'market');
    out.spots += '|' + spot.open;
    travelTo(spot);
    dialogue.t0 -= 5000;
    g.render();
    out.travel = !dialogue && Math.hypot(ctrl.x - spot.x, ctrl.y - spot.y) < 12 && !collides(ctrl.x, ctrl.y, ctrl.r);
    openManage();
    dialogue.t0 -= 5000;
    g.render();
    tap(KB.manage);
    dialogue.t0 -= 5000;
    g.render();
    out.shut = !dialogue && frozen >= 0;
    // all of it survives a save, and the floor is built from it
    saveCampaign();
    loadCampaign();
    dialogue = null;
    const mb = VILLAGE.bridges.find(b => b.id === 'market'),
      mx = Math.floor((mb.from[0] + mb.to[0]) / 2),
      my = Math.floor((mb.from[1] + mb.to[1]) / 2);
    out.kept =
      hasBuilt('smithy') &&
      structures.find(s => s.site === siteId(siteOf('smithy'))).state === 'intact' &&
      !!deckAt(mx, my) &&
      townJobs(story.town, 9).J.fields === 1;
    // put the campaign back as it was
    Object.assign(story, back);
    for (const k of ['traderStock', 'rebuilt', 'town', 'smithed', 'baked']) delete story[k];
    Object.assign(res, res0);
    enterFloor();
    saveCampaign();
    out.clean = JSON.stringify(campaignSave()).length > 0 && keep.length > 0 && !hasBuilt('smithy');
    g.paused = false;
    return out;
  });
  check(
    reb.sites > 50 &&
      reb.bad === 0 &&
      reb.poor &&
      reb.paid &&
      reb.solid &&
      reb.moved &&
      reb.smith &&
      reb.bread === 3 &&
      reb.patched &&
      reb.samePicture &&
      reb.noRest &&
      reb.rest &&
      reb.apart,
    'ruined buildings: F needs enough of your own wood and iron, pays it and puts the building up; the blacksmith moves in and raises a weapon one tier per venture, the baker gives bread once per venture, a house rests the party ' +
      JSON.stringify(reb)
  );
  check(
    reb.regen[0][0] === 10 &&
      reb.regen[1][0] === 10 &&
      reb.regen[2][0] === 1 &&
      reb.regen[1][1] > reb.regen[0][1] * 1.2,
    'stamina comes back 10x faster in the village, crouched on top of that, and at the normal rate away from it'
  );
  check(
    reb.atBoard &&
      reb.board === 'board' &&
      reb.boardManage === 'manage' &&
      reb.badTeleport === 0 &&
      reb.rows === 'venture,church,house,smith,baker,trader,wood,manor,manage' &&
      reb.map &&
      reb.mapShut &&
      reb.manage === 'manage' &&
      reb.spots === 'true,true,true,true,true,false,true,false,true,false|true' &&
      reb.travel &&
      reb.buttons >= 14 &&
      reb.jobs === 4 &&
      reb.forecast &&
      reb.bridge &&
      reb.shut &&
      reb.kept &&
      reb.clean,
    'the notice board lists what there is to do and puts the party there on free ground; M opens the world map; N opens village management: jobs, a forecast that comes true, a bridge project paid from the village stores, all kept in the save'
  );
  // command mode: select party members (never villagers), send them, chop and rebuild on order, release
  const cmd = await sPage.evaluate(() => {
    const g = window.__game,
      keep = { res: { ...res }, rebuilt: story.rebuilt, seed: story.seed },
      out = {},
      run = n => {
        for (let i = 0; i < n; i++) g.update(1 / 30);
        g.render();
      };
    g.paused = true;
    enterFloor();
    res.wood = 80;
    res.iron = 40;
    weather.type = 'sunny';
    const site = [...SITES.values()].find(b => isHouse(b) && !isRebuilt(b)),
      d = doorstep(site);
    teleportHome(d.x, d.y + 2);
    run(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: KB.command }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: KB.command }));
    out.open = !!command;
    const o = party.find(m => m !== ctrl),
      at = freeNear(ctrl.x + 2, ctrl.y + 1, 6, party);
    out.partyOnly = commandable().every(m => party.includes(m));
    Object.assign(o, { x: at.x, y: at.y, z: elevAt(Math.floor(at.x), Math.floor(at.y)) });
    command.sel = new Set([o]);
    // move: they walk there and then wait
    const to = freeNear(o.x - 4, o.y + 1, 6, party);
    out.sent = giveOrder(o, { type: 'move', x: to.x, y: to.y, reach: 0.75 });
    run(150);
    out.moved = Math.hypot(o.x - to.x, o.y - to.y) < 1 && o.order.type === 'hold';
    // chop: a tree falls and its wood is yours
    const i = Math.floor(o.y) * MW + Math.floor(o.x) + 3,
      was = map[i],
      wood = res.wood;
    map[i] = 2;
    giveOrder(o, { type: 'chop', tx: i % MW, ty: Math.floor(i / MW), x: (i % MW) + 0.5, y: Math.floor(i / MW) + 0.5 });
    run(200);
    out.chopped = map[i] !== 2 && res.wood > wood;
    map[i] = was;
    // rebuild: only once someone has worked on it
    const S = structures.find(s => s.site === siteId(site));
    out.build = giveOrder(o, { type: 'build', site: S.site, S, x: (S.bx0 + S.bx1) / 2, y: S.by1 + 0.5 });
    out.notYet = !isRebuilt(site);
    run(600);
    out.rebuilt = isRebuilt(site);
    release(o);
    out.released = !o.order;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    out.shut = !command;
    // an order still standing when you set out must not hold them in place on the venture
    giveOrder(o, { type: 'move', x: o.x, y: o.y, reach: 0.75 });
    run(2);
    const visits = story.visits;
    enterStoryDungeon();
    while (dialogue) dialogueKey(' ');
    out.freed = party.every(m => !m.order);
    story.visits = visits;
    depth = 0;
    Object.assign(res, keep.res);
    story.rebuilt = keep.rebuilt;
    enterFloor();
    g.paused = false;
    return out;
  });
  check(
    Object.values(cmd).every(Boolean),
    'command mode orders party members only: move, chop a tree, rebuild a ruin, release ' + JSON.stringify(cmd)
  );
  // venture 2: a terrain map with a hex event; dying goes back to the save made on leaving the village
  const st4 = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const saved = campaignSave();
    const first = story.captured[1];
    // these checks are about the chest run; the other venture types have their own
    for (const v of Object.values(CAMPAIGN.ventures)) v.chance = 0;
    openWorldMap();
    const open = openHexes().filter(h => !relicAt(h.id) && !siteAt(h.id));
    const legal = open.length > 0 && open.every(h => hexNeighbors(h.id).some(n => story.captured.includes(n.id)));
    const target = open.find(h => !hexNeighbors(HOME_HEX).includes(h)) || open[0];
    STORY.events.push(
      { id: 't_terrain', on: 'ventureStart', terrain: target.t, lines: [] },
      { id: 't_hex', on: 'ventureStart', hex: target.id, lines: [{ speaker: 'venor', text: 'x' }] },
      { id: 't_lair', on: 'ventureStart', terrain: 'L', lines: [] },
      { id: 't_other', on: 'ventureStart', hex: HOME_HEX, lines: [{ speaker: 'venor', text: 'x' }] }
    );
    coins = 77;
    ventureTo(target.id);
    for (let i = 0; i < 9 && depth === 0 && dialogue; i++) closeDialogue(true);
    const hexEvent =
      !!story.done.t_hex &&
      !!story.done.t_terrain &&
      !story.done.t_other &&
      !story.done.t_lair &&
      dialogue &&
      dialogue.kind === 'talk';
    while (dialogue) dialogueKey(' ');
    const world = {
      over: story.overworld && !isDungeonUnderground(),
      size: MW,
      foes: ents.length,
      chest: !!story.mainChest,
      reach: [1, -1, MW, -MW].some(d => hexReach[story.mainChest.y * MW + story.mainChest.x + d]),
    };
    coins = 999;
    // the created character dies while you control a companion who still stands
    const hero = party.find(m => m.storyId === 'player');
    g.setCtrl(party.findIndex(m => m !== hero));
    damage(hero, 99999, { x: hero.x + 1, y: hero.y });
    updateDowned(DOWN.time + 1); // nobody lifts them in time
    const dead = party.length === 1 ? g.state : 'party gone';
    g.render();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR' }));
    dispatchEvent(new KeyboardEvent('keyup', { key: 'r', code: 'KeyR' }));
    const back = {
      state: g.state,
      depth,
      visits: story.visits,
      captured: story.captured.length,
      coins,
      party: party.length,
      cid: ctrl.cid,
      weapon: ctrl.eq.weapon,
      burned: structures.some(s => s.state === 'ruin'),
      done: !!story.done.t_hex,
    };
    // finish it this time: the hex is captured and saved
    openWorldMap();
    ventureTo(target.id);
    while (dialogue) dialogueKey(' ');
    story.mainChestOpened = true;
    story.mainChest.inv = [];
    for (const e of ents) e.hp = 0;
    g.update(1 / 60);
    const block = !!story.exitBlock;
    finishStoryDungeon();
    while (dialogue) dialogueKey(' ');
    const after = campaignSave();
    // every hex builds a map whose chest can be reached
    const bad = [],
      dry = [];
    const keep = story;
    story = Object.assign({}, story);
    depth = 1;
    for (const h of HEXES.values()) {
      if (h.t === '~' || h.t === 'H' || siteAt(h.id) || relicAt(h.id)) continue; // villages and weapon hexes
      story.hex = h.id;
      story.captured = [hexNeighbors(h.id)[0].id];
      buildHexWorld(h.id);
      const c = story.mainChest;
      if (!c || ![1, -1, MW, -MW].some(d => hexReach[c.y * MW + c.x + d])) bad.push(h.id);
      if (worldRivers().has(h.id) && map.filter(t => t === 11).length < 100) dry.push(h.id);
    }
    // a river leaves each hex by an edge its neighbour shares
    const flows = worldRivers(),
      torn = [...flows].filter(([id, edges]) =>
        edges.some(i => {
          const n = hexAcross(HEXES.get(id), i);
          return !n || (n.t !== '~' && !(flows.get(n.id) || []).includes((i + 3) % 6));
        })
      );
    const river = { hexes: flows.size, torn: torn.length, dry };
    // the cursor finds each hex where the tilted map draws it
    const L = worldMapLayout(),
      cursor = [mouse.sx, mouse.sy],
      missed = [...HEXES.values()].filter(h => {
        const p = hexCenter(h);
        mouse.sx = L.x + p.x * L.s;
        mouse.sy = L.y + p.y * L.s * HEX_TILT;
        return h.t !== '~' && hoveredHex(L) !== h;
      }).length;
    [mouse.sx, mouse.sy] = cursor;
    const lairWins = captureHex([...HEXES.values()].find(h => h.t === 'L').id) && story.won;
    story = keep;
    depth = 0;
    enterFloor();
    return {
      legal,
      savedVisits: saved && saved.story.completed,
      firstCaptured: first,
      hexEvent,
      world,
      dead,
      back,
      block,
      savedHexes: after && after.story.captured.length,
      pending: after && after.story.pending,
      bad,
      river,
      missed,
      lairWins,
    };
  });
  check(
    st4.legal && st4.savedVisits === 1 && st4.firstCaptured && st4.hexEvent && st4.world.over && st4.world.size > 60,
    "venture 2 goes to a hex next to a captured one, runs only that hex's event and builds an open terrain map " +
      JSON.stringify(st4)
  );
  check(
    st4.world.foes > 5 && st4.world.chest && st4.world.reach && !st4.bad.length && st4.lairWins,
    'every hex on the world map builds with a reachable main chest, and capturing the lair wins'
  );
  check(st4.missed === 0, 'the cursor picks every land hex on the tilted world map');
  check(
    st4.river.hexes > 3 && !st4.river.torn && !st4.river.dry.length,
    'rivers cross hex edges without a break, and river hexes have water on their own maps ' + JSON.stringify(st4.river)
  );
  check(
    st4.dead === 'dead' &&
      st4.back.state === 'play' &&
      st4.back.depth === 0 &&
      st4.back.visits === 1 &&
      st4.back.captured === 2 &&
      st4.back.coins === 77 &&
      st4.back.party === 2 &&
      st4.back.cid === 'ranger' &&
      st4.back.weapon === 'shortbow' &&
      st4.back.burned &&
      !st4.back.done,
    'your character dying on a venture, with a companion still standing, goes back to the last save: class, gear, coins, party and burned village'
  );
  check(st4.block && st4.savedHexes === 3 && st4.pending === null, 'finishing a venture captures the hex and saves');
  await sPage.reload({ waitUntil: 'networkidle' });
  await sPage.click('#play');
  await sPage.click('#modes button[data-mode="story"]');
  const resumeText = await sPage.locator('#resume').textContent();
  // export, refuse a bad file, then import over a changed save after asking
  const [saveFile] = await Promise.all([sPage.waitForEvent('download'), sPage.click('#saveExport')]);
  const savePath = path.join(os.tmpdir(), 'wt-smoke-save.json');
  await saveFile.saveAs(savePath);
  const input = sPage.locator('#saveInput');
  await input.setInputFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"v":1,"party":[]}'),
  });
  await sPage.waitForFunction(() => /not a campaign save/.test(document.getElementById('saveNote').textContent));
  await sPage.evaluate(() => {
    const s = campaignSave();
    s.coins = 1;
    s.story.captured.length = 1;
    storeCampaign(s);
  });
  const exported = JSON.parse(fs.readFileSync(savePath, 'utf8'));
  await input.setInputFiles(savePath);
  await sPage.waitForFunction(() => document.getElementById('saveImport').textContent === 'Replace save?');
  const before = await sPage.evaluate(() => campaignSave().coins);
  await sPage.click('#saveImport');
  const after = await sPage.evaluate(() => JSON.stringify(campaignSave()));
  check(
    /^whiskeytunnels-export-[\d-]+-venture-2\.json$/.test(saveFile.suggestedFilename()) &&
      exported.summary.length > 1 &&
      !!exported.browserStorage &&
      !exported.summary.couldNotRead &&
      before === 1 &&
      after === JSON.stringify(exported.campaignSave) &&
      /Continue · 3 hexes/.test(await sPage.locator('#resume').textContent()),
    'a save exports to a readable file, a wrong file is refused, and importing asks before replacing and restores it exactly'
  );
  const saveGuard = await sPage.evaluate(() => {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    const base = parseCampaign(raw);
    const clone = o => JSON.parse(JSON.stringify(o));
    const big = clone(base);
    while (big.party.length <= 6) {
      const extra = clone(big.party[0]);
      extra.storyId = 'extra' + big.party.length;
      big.party.push(extra);
    }
    const badCoins = clone(base);
    badCoins.coins = 'nope';
    const badRes = clone(base);
    badRes.res = { wood: 'lots', iron: 0, seeds: 3 };
    return {
      roundTrip: !!base && JSON.stringify(campaignSave().story.map) === JSON.stringify(base.story.map),
      big: parseCampaign(JSON.stringify(big)) === null,
      coins: parseCampaign(JSON.stringify(badCoins)) === null,
      res: parseCampaign(JSON.stringify(badRes)) === null,
    };
  });
  check(
    saveGuard.roundTrip && saveGuard.big && saveGuard.coins && saveGuard.res,
    'campaign saves still parse after export, and oversized parties or bad coins and resources are refused ' +
      JSON.stringify(saveGuard)
  );
  await sPage.click('#go'); // first click only asks
  const asks = (await sPage.evaluate(() => window.__game.state)) === 'menu';
  await sPage.click('#resume');
  await sPage.waitForFunction(() => window.__game.state === 'play');
  const maps = await sPage.evaluate(() => {
    const same =
      JSON.stringify(campaignSave().story.map) === JSON.stringify(story.map) && HOME_HEX === story.captured[0];
    const bad = [],
      seen = new Set();
    let near = Infinity;
    for (let seed = 1; seed <= 300; seed++) {
      const rows = generateWorldMap(seed * 9973);
      seen.add(rows.join('|'));
      const land = [...HEXES.values()].filter(h => h.t !== '~'),
        lair = land.find(h => h.t === 'L'),
        steps = { [HOME_HEX]: 0 },
        q = [HOME_HEX];
      for (const id of q)
        for (const h of hexNeighbors(id))
          if (steps[h.id] === undefined) {
            steps[h.id] = steps[id] + 1;
            q.push(h.id);
          }
      const home = HEXES.get(HOME_HEX);
      const shore = home.c === 0 || (HEXES.get(home.c - 1 + ',' + home.r) || {}).t === '~';
      const all = 'pfdm'.split('').every(t => land.some(h => h.t === t));
      const right = lair && land.every(h => h === lair || h.c < lair.c);
      if (!right || !shore || !all || q.length !== land.length || land.length < 85) bad.push(seed);
      else near = Math.min(near, steps[lair.id]);
    }
    setWorldMap(story.map);
    return { same, bad, different: seen.size, near };
  });
  check(
    maps.same && !maps.bad.length && maps.different === 300 && maps.near >= 14,
    'every campaign draws its own world map (300 tried): home on the shore, lair farthest right, all land reachable, all biomes present; a save keeps its map ' +
      JSON.stringify(maps)
  );
  const st5 = await sPage.evaluate(() => ({
    hexes: story.captured.length,
    done: story.completed,
    name: ctrl.name,
    cid: ctrl.cid,
    burned: story.burned,
    names: party.map(m => m.name).join(),
  }));
  check(
    /3 hexes/.test(resumeText) &&
      asks &&
      st5.hexes === 3 &&
      st5.done === 2 &&
      st5.name === 'Smoke' &&
      st5.cid === 'ranger' &&
      st5.burned &&
      st5.names === 'Smoke,Venor',
    'after a reload Continue restores the campaign, and New campaign asks before replacing the save ' +
      JSON.stringify(st5)
  );
  await sPage.close();

  // 10c. Edit mode: off by default, then dialogue and weapons changed in a frozen run, undone, copied and imported
  // campaign variety: archetypes, venture types, revive, the new abilities, scrolls and mastery
  const vPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  vPage.on('pageerror', e => failures.push('campaign variety pageerror: ' + e.message));
  await vPage.goto(base + 'index.html', { waitUntil: 'networkidle' });
  const camp = await vPage.evaluate(() => {
    window.__game.paused = true;
    const out = { types: {} };
    const step = n => {
      for (let i = 0; i < n * 30; i++) update(1 / 30);
    };
    // a campaign past its first venture, with the player as `cls`
    const campaign = (cls, level) => {
      startStory();
      dialogue = null;
      story.visits = story.completed = 2;
      for (const ev of STORY.events) story.done[ev.id] = 1;
      const m = makeMember({ cid: cls, subclass: cls }, false);
      Object.assign(m, { storyId: 'player', name: 'Smoke' });
      if (cls === 'mage') applyStoryStartKit(m);
      party[0] = ctrl = m;
      setMemberLevel(m, level);
    };
    const skip = () => {
      while (dialogue && dialogue.kind === 'talk') closeDialogue(true);
    };
    const go = (x, y) => {
      for (const m of party) Object.assign(m, { x, y, z: surfaceZAt(x, y) });
    };
    for (const type of ['hunt', 'rescue', 'hold', 'escort']) {
      campaign('knight', 6);
      godmode = true;
      let hex = null;
      for (let s = 1; s < 300 && !hex; s++) {
        story.seed = s;
        hex = openHexes().find(h => hexInfo(h.id).type === type);
      }
      ventureTo(hex.id);
      skip(); // why you are going
      const v = story.venture;
      if (type === 'hunt') v.prey.hp = 0;
      if (type === 'rescue') {
        ents = [];
        go(v.x, v.y + 0.5);
        ventureInteract();
        skip();
      }
      if (type === 'hold') {
        ents = [];
        go(v.x, v.y);
        for (let i = 0; i < 9 && !v.done; i++) {
          updateVenture(0.1);
          skip();
          for (const e of v.alive) e.hp = 0;
        }
      }
      for (let i = 0; type === 'escort' && !v.done && i < 20000; i++) {
        ents = [];
        go(v.cart.x, v.cart.y);
        updateVenture(0.1);
        skip();
      }
      updateVenture(0.1);
      out.types[type] = !!(v.done && !v.failed && story.exitBlock);
      godmode = false;
    }
    campaign('barbarian', 6);
    ventureTo(openHexes()[0].id);
    skip();
    ents = [];
    const me = ctrl,
      venor = party.find(m => m.storyId === 'venor');
    out.support = supporting(venor);
    damage(me, 9999, venor);
    out.down = downed.length === 1 && ctrl === me && spectating() && state === 'play';
    WT_DEV.setCtrl?.(0);
    out.noSwitch = !canControl(venor) && !takeControl(venor) && ctrl === me;
    Object.assign(venor, { x: me.x + 0.5, y: me.y, z: me.z });
    venor.reviving = downed[0];
    for (let i = 0; i < 60; i++) updateDowned(1 / 30);
    venor.reviving = null;
    for (let i = 0; i < 60; i++) updateDowned(1 / 30);
    out.drains = Math.abs(downed[0].p - 1) < 0.1;
    venor.reviving = downed[0];
    for (let i = 0; i < 130; i++) updateDowned(1 / 30);
    venor.reviving = null;
    out.up = !downed.length && ctrl === me && me.hp > 0 && !me.ai;
    spawnEnemy('brute', me.x + 1.5, me.y, 1);
    const foe = ents[0];
    Object.assign(foe, { z: me.z });
    me.face = 0;
    const hp = foe.hp;
    useClassAbility(me, 'shoulderCharge');
    for (let i = 0; i < 15; i++) updateClassAbility(me, 1 / 30);
    out.charge = foe.hp < hp && foe.st === 'stun';
    out.heavy = foe.b.ai;
    campaign('mage', 6);
    const mage = ctrl;
    out.eight = MAGIC_CATEGORIES.map(c => catSpells(mage, c).length).join();
    autoPlace(mage, 'spell_scroll');
    useItem(
      mage,
      mage.inv.find(e => e.id === 'spell_scroll')
    );
    out.scroll = Object.keys(mage.known).length;
    out.picks = mage.treePts || 0; // no tree in the campaign
    for (let i = 0; i < MASTERY_CASTS; i++) practice(mage, 'firebolt');
    updateMastery();
    out.asked = !!dialogue && dialogue.kind === 'choice';
    if (dialogue) closeDialogue(false);
    out.mastery = mage.mastery.firebolt;
    step(1);
    // every line in the venture talk has someone to say it
    const T = STORY.ventureTalk,
      lines = ['lead', 'mark', 'meet', 'done', 'failed'].flatMap(k => Object.values(T[k]).flat(2));
    const known = ['player', 'venor', 'nun', ...T.people.map(p => p.id)];
    out.voices = lines.length > 20 && lines.every(l => l.text && known.includes(l.speaker));
    // a teacher hex: talk first, and the lesson comes from them
    campaign('mage', 6);
    let hex = null;
    for (let s = 1; s < 500 && !hex; s++) {
      story.seed = s;
      hex = openHexes().find(h => hexInfo(h.id).mark === 'teacher' && hexInfo(h.id).type === 'chest');
    }
    ventureTo(hex.id);
    out.lead = !!dialogue && depth === 0;
    skip();
    const t = story.venture.teacher;
    go(t.x + 1, t.y);
    ventureInteract();
    out.teacher = !!dialogue && !story.venture.taught;
    skip();
    out.taught = story.venture.taught && (ctrl.ripe || []).length === 1;
    // Beatrice asks to join on the return that brings the caravan, and is there for the next venture
    startStory();
    skip();
    for (const ev of STORY.events) if (!/caravan|beatrice/.test(ev.id)) story.done[ev.id] = 1;
    story.visits = story.completed = 3;
    ctrl.classless = false;
    storyTrigger('villageReturn');
    skip();
    const nun = party.find(m => m.storyId === 'nun');
    out.nun = !!nun && nun.cid === 'cleric' && !residents.some(o => o.id === 'nun');
    saveCampaign();
    loadCampaign();
    skip();
    out.nunSaved = party.some(m => m.storyId === 'nun' && m.name === 'Beatrice');
    // recruiting and joining are two steps; the settlers who came with the caravan can do both
    const settler = residents.find(o => o.id === 'settler_1');
    talkTo(settler);
    skip();
    out.offered = !!dialogue && dialogue.kind === 'choice';
    closeDialogue(true);
    out.recruited = !!story.bench.settler_1 && !party.some(m => m.storyId === 'settler_1');
    talkTo(residents.find(o => o.id === 'settler_1'));
    skip();
    closeDialogue(true);
    const joined = party.find(m => m.storyId === 'settler_1');
    out.joined = !!joined && !story.bench.settler_1 && !residents.some(o => o.id === 'settler_1');
    // the tavern door calls party members, ruined or repaired
    const at = [ctrl.x, ctrl.y],
      door = tavernDoor(),
      wasBurned = story.burned;
    out.tavern = [false, true].every(built => {
      story.burned = true;
      story.rebuilt = built ? ['247,105'] : [];
      buildVillage(true);
      placeParty(Math.floor(door.x), Math.floor(door.y));
      const state = structures.find(s => s.id === 'tavern').state,
        open = !collides(door.x, door.y, ctrl.r);
      const ok = rebuildInteract() && !!dialogue && dialogue.title === 'Company';
      dialogue = null;
      return ok && open && state === (built ? 'intact' : 'ruin');
    });
    story.rebuilt = [];
    story.burned = wasBurned;
    enterFloor();
    skip();
    placeParty(Math.floor(at[0]), Math.floor(at[1]));
    openCompany();
    out.company = dialogue.rows.map(r => r.id).join() === 'nun,settler_1';
    dialogue.rows[1].act();
    dialogue = null;
    out.stayed = !!story.bench.settler_1 && residents.some(o => o.id === 'settler_1');
    loadCampaign();
    skip();
    out.benchSaved = !!story.bench.settler_1 && party.every(m => m.storyId !== 'settler_1');
    out.back = askToJoin('settler_1') && party.some(m => m.storyId === 'settler_1');
    out.venorStays = !askToStay('venor') && party.some(m => m.storyId === 'venor');
    // the switch key walks past Venor
    const seenCtrl = new Set();
    for (let i = 0; i < party.length + 1; i++) {
      dispatchEvent(new KeyboardEvent('keydown', { key: KB.switchChar }));
      dispatchEvent(new KeyboardEvent('keyup', { key: KB.switchChar }));
      seenCtrl.add(ctrl.storyId);
    }
    out.cycle = [...seenCtrl].sort().join() === 'nun,player,settler_1';
    takeControl(party.find(m => m.storyId === 'player'));
    // the upgrades every class shares
    const before = ctrl.maxhp;
    ctrl.points = 1;
    out.general = buySkill(ctrl, generalSkills(ctrl)[0]) && ctrl.maxhp === before + 10;
    skillsOpen = true;
    const tab = skillTabs(skillLayout())[1];
    Object.assign(mouse, { sx: tab.x + 5, sy: tab.y + 5 });
    skillClick(0);
    out.tab = skillNodes().length >= 4 && skillNodes().every(n => n.sk && n.sk.id.startsWith('gen_'));
    skillsOpen = false;
    return out;
  });
  check(
    camp.voices &&
      camp.lead &&
      camp.teacher &&
      camp.taught &&
      camp.nun &&
      camp.nunSaved &&
      camp.general &&
      camp.tab &&
      camp.offered &&
      camp.tavern &&
      camp.recruited &&
      camp.joined &&
      camp.company &&
      camp.stayed &&
      camp.benchSaved &&
      camp.back &&
      camp.venorStays &&
      camp.cycle &&
      camp.noSwitch,
    'venture talk has speakers, a teacher gives the lesson, Beatrice joins and is saved, general upgrades buy ' +
      JSON.stringify(camp)
  );
  check(
    Object.values(camp.types).every(Boolean) &&
      camp.support &&
      camp.down &&
      camp.drains &&
      camp.up &&
      camp.charge &&
      camp.heavy === 'heavy' &&
      camp.eight === '8,8,8,8,8' &&
      camp.scroll === 2 &&
      camp.picks === 0 &&
      camp.asked &&
      camp.mastery === 'cheap',
    'campaign variety: each venture type finishes, a downed player is revived, Shoulder Charge staggers, eight spells per category, scrolls teach and practice masters ' +
      JSON.stringify(camp)
  );
  // act 1: the other villages, what order they are asked in, their watch and raid, and the gathering ventures
  await vPage.reload({ waitUntil: 'networkidle' });
  const act = await vPage.evaluate(() => {
    window.__game.paused = true;
    const talk = () => {
      const seen = [];
      for (let n = 0; dialogue && n < 40; n++) {
        const d = dialogue;
        if (d.src) seen.push(d.src[2]);
        if (d.kind === 'choice') closeDialogue(true);
        else while (dialogue === d) advanceDialogue();
      }
      return seen;
    };
    window.WT_DEV.load('world-map', { level: 8, god: true });
    dialogue = null;
    const at = siteHexes(),
      out = { apart: !!at.dock && !!at.mountain && at.dock !== at.mountain, scenes: [], raids: 0 };
    for (const kind of ['mountain', 'dock']) {
      story.hex = at[kind];
      enterStoryDungeon();
      talk();
      learn(kind);
      out.scenes.push(...talk());
      res.wood = res.iron = 500;
      for (const s of villageState(kind).spots) repairSpot(s);
      act1State().manpower = 20;
      organize(kind);
      talk();
      finishStoryDungeon();
      talk();
      story.hex = at[kind];
      enterStoryDungeon();
      talk();
      out.raids += story.raid ? 1 : 0;
      for (let k = 0; k < 6 && story.raid; k++) {
        updateRaid(0.1);
        for (const e of ents) e.hp = 0;
      }
      talk();
      finishStoryDungeon();
      talk();
    }
    out.done = !!act1State().done;
    // a wave finds its way to a camp with nobody near it
    window.WT_DEV.load('venture-defend', { level: 8, god: true });
    const v = story.venture;
    v.met = true;
    updateVenture(0.05);
    out.marchers = v.alive.filter(e => e.march && e.march.field[Math.floor(e.y) * MW + Math.floor(e.x)] >= 0).length;
    return out;
  });
  check(
    act.apart &&
      act.scenes.join() === 'mountain_first,dock_second,act1_why' &&
      act.raids === 2 &&
      act.done &&
      act.marchers > 0,
    'act 1: the dock and mountain villages are on the map, the second one tells you something else, each is repaired, manned and defended, and raiders can reach a camp ' +
      JSON.stringify(act)
  );
  await vPage.close();

  const ePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(ePage, 'edit mode');
  await ePage.goto(base + 'index.html');
  await ePage.waitForFunction(() => window.__game && window.__game.state === 'menu' && typeof allPics === 'function');
  await ePage.click('#play');
  await ePage.click('#modes button[data-mode="story"]');
  await ePage.click('#go');
  await ePage.waitForFunction(() => dialogue && dialogue.kind === 'talk');
  await ePage.keyboard.press('F2');
  check(await ePage.evaluate(() => !editOn), 'edit mode stays shut until it is turned on in Settings');
  await ePage.evaluate(() => {
    openSettings();
    document.getElementById('sEditor').click();
    closeSettings();
  });
  await ePage.keyboard.press('Space');
  await ePage.keyboard.press('F2');
  const edScene = await ePage.evaluate(() => ({
    on: editOn,
    view: ed.view,
    sel: ed.sel,
    typed: document.getElementById('editBox').value === STORY.events[0].lines[1].text,
  }));
  check(
    edScene.on && edScene.view === 'scene' && edScene.sel === 1 && edScene.typed,
    'F2 during a scene opens that very line'
  );
  await ePage.click('#editBox');
  await ePage.keyboard.press('Control+A');
  await ePage.keyboard.type('Two words. 123 4 wasd');
  await ePage.keyboard.press('Enter');
  await ePage.keyboard.type('Added line');
  await ePage.screenshot({ path: path.join(shots, 'edit-dialogue.png') });
  const edTyped = await ePage.evaluate(() => ({
    lines: STORY.events[0].lines.map(l => l.speaker + ':' + l.text),
    live: dialogue.lines[2].text,
    list: EDITS.edits.length,
    saved: JSON.parse(localStorage.getItem(WT_EDITS_KEY)).edits.length,
    words: editWords(EDITS.edits[0]).text,
    n: EDIT_BASE.story.events[0].lines.length,
    back: !document.querySelector('#editPanel .back').hasAttribute('disabled'),
  }));
  check(
    edTyped.lines[1] === 'venor:Two words. 123 4 wasd' &&
      edTyped.lines[2] === 'player:Added line' &&
      edTyped.lines.length === edTyped.n + 1 &&
      edTyped.live === 'Added line' &&
      edTyped.list === 1 &&
      edTyped.saved === 1 &&
      edTyped.back,
    'typing in the dialogue box changes the line, Enter adds one, and it is saved: ' + edTyped.words
  );
  await ePage.click('#editPanel .line:nth-child(1) button[aria-label="Move down"]');
  await ePage.click('#editPanel .line:nth-child(3) button[aria-label="Delete line"]');
  await ePage.selectOption('#editPanel .line:nth-child(1) select', 'nun');
  const edMoved = await ePage.evaluate(() => STORY.events[0].lines.slice(0, 3).map(l => l.speaker + ':' + l.text));
  check(
    edMoved[0] === 'nun:Two words. 123 4 wasd' &&
      edMoved[1].startsWith('player:Venor.') &&
      !edMoved[2].includes('Added'),
    'lines can be moved, deleted and given to someone else'
  );
  await ePage.click('#editPanel .row .main'); // play from here
  const edPlay = await ePage.evaluate(() => {
    const live = !editOn && dialogue && !dialogue.preview;
    while (dialogue) dialogueKey(' ');
    return live && !!story.done.venor_agrees && story.pending === null;
  });
  check(edPlay, 'Play from here goes on with the changed scene and the campaign carries on after it');
  // a person in the world, a preview of a scene that isn't due, and back to the editor
  await ePage.evaluate(() => {
    openEdit();
    openScene(['story', 'events', 'survivors_meet', 'lines'], 1);
  });
  await ePage.waitForTimeout(100);
  await ePage.click('#editPanel .row .main');
  const edPreview = await ePage.evaluate(() => {
    const cast = speakerMember('nun'),
      ran = !editOn && dialogue.preview && dialogue.i === 1 && cast.name === 'Beatrice';
    while (dialogue && !editOn) dialogueKey(' ');
    const back = editOn && ed.view === 'scene' && !story.done.survivors_meet;
    closeEdit();
    return ran && back && !dialogue;
  });
  check(edPreview, 'a scene that has not happened yet can be previewed without touching the story');
  // weapons: click the hotbar, drag, undo, copy, delete
  await ePage.evaluate(() => {
    window.__game.paused = false;
    openEdit();
  });
  const belt = await ePage.evaluate(() => ({
    x: (VW - beltWidth()) / 2 + 30,
    y: VH - 60,
    id: ctrl.eq.weapon,
    t: time,
  }));
  await ePage.mouse.move(belt.x, belt.y);
  await ePage.mouse.click(belt.x, belt.y);
  await ePage.fill('#editPanel .field input[aria-label="Damage"]', '40');
  await ePage.waitForTimeout(150);
  const edWeapon = await ePage.evaluate(b => {
    const r = {
      view: ed.view,
      id: ed.id,
      dmg: IT[b.id].damage,
      hits: document.querySelector('#editPanel table').textContent,
      frozen: time === b.t,
      words: editWords(EDITS.edits[EDITS.edits.length - 1]).text,
      was: EDIT_BASE.stats.items[b.id].damage,
    };
    return r;
  }, belt);
  await ePage.screenshot({ path: path.join(shots, 'edit-weapon.png') });
  check(
    edWeapon.view === 'weapon' && edWeapon.id === belt.id && edWeapon.dmg === 40 && edWeapon.frozen,
    'clicking the hotbar opens that weapon, and its new damage counts at once: ' + edWeapon.words
  );
  await ePage.keyboard.press('Control+z');
  const edUndo = await ePage.evaluate(b => IT[b.id].damage, belt);
  await ePage.keyboard.press('Control+y');
  const edRedo = await ePage.evaluate(b => IT[b.id].damage, belt);
  check(edUndo === edWeapon.was && edRedo === 40, 'Ctrl+Z and Ctrl+Y undo and redo a change');
  const edCopy = await ePage.evaluate(b => {
    copyWeapon(b.id);
    const id = ed.id;
    setWeapon(id, 'damage', 55);
    autoPlace(ctrl, id);
    const src = IT[b.id].damage,
      made = findEdit(['stats', 'items', id]),
      had = ctrl.inv.some(e => e.id === id);
    render();
    const ok =
      had &&
      src === 40 &&
      IT[id].damage === 55 &&
      made.new.damage === 55 &&
      made.copyOf === b.id &&
      !!AN['weapon.' + id];
    dropEdit(['stats', 'items', id]);
    const gone = !IT[id] && !ctrl.inv.some(e => e.id === id);
    stepUndo(true);
    return { ok, gone, back: !!IT[id], id };
  }, belt);
  check(
    edCopy.ok && edCopy.gone && edCopy.back,
    'a weapon can be copied as a new one, and undoing it takes it out of every pack'
  );
  // notes: a click on the ground pins one there
  await ePage.evaluate(() => editGo('changes') || editGo('changes'));
  await ePage.mouse.click(640, 560);
  await ePage.keyboard.type('put a bench here');
  const edNote = await ePage.evaluate(() => EDITS.notes[0]);
  check(
    edNote && edNote.text === 'put a bench here' && edNote.spot.place === 'home village',
    'clicking the ground pins a note to that spot'
  );
  // looks: click a person in the world, change them, undo; your own character changes at once
  await ePage.evaluate(() => editGo('note'));
  const venorAt = await ePage.evaluate(() => {
    const m = party.find(o => o.storyId === 'venor'),
      s = toScreenZ(m.x, m.y, m.z || 0);
    ed.view = '';
    drawEdit();
    return { x: s.x, y: s.y - 30 };
  });
  await ePage.mouse.click(venorAt.x, venorAt.y);
  await ePage.getByRole('button', { name: 'Bob + ahoge', exact: true }).click();
  await ePage.click('#editPanel .swatch[aria-label="Ginger hair"]');
  const edLook = await ePage.evaluate(() => {
    const m = party.find(o => o.storyId === 'venor'),
      r = { who: ed.who, hair: m.hair, color: m.hairColor, words: editWords(EDITS.edits[EDITS.edits.length - 1]).text };
    stepUndo(true);
    r.undone = m.hairColor;
    stepUndo(false);
    r.again = m.hairColor;
    ctrl.hair = 'm_swept'; // chosen at character creation
    setLook('player', 'hair', 'm_slick');
    r.mine = ctrl.hair;
    dropEdit(['story', 'player', 'hair']);
    r.mineBack = ctrl.hair;
    setLook('nun', 'color', '#336699');
    setLook('nun', 'size', 0.8);
    setLook('arrival_2', 'hairColor', '#112233');
    const nun = residentById('nun');
    r.nun = nun.c.color + nun.size;
    openLook('nun');
    return r;
  });
  check(
    edLook.who === 'venor' &&
      edLook.hair === 'f_bob' &&
      edLook.color === 'ginger' &&
      edLook.undone === require(path.join(root, 'data/story.json')).companions.venor.hairColor &&
      edLook.again === 'ginger' &&
      edLook.mine === 'm_slick' &&
      edLook.mineBack === 'm_swept' &&
      edLook.nun === '#3366990.8',
    'clicking a person opens their look, and hair, colors and size change at once and can be undone: ' +
      JSON.stringify(edLook)
  );
  // pictures: pasted into the open note, kept in the browser, handed over as one numbered image
  await ePage.evaluate(async () => {
    const c = lookCanvas(2000, 1000);
    c.getContext('2d').fillRect(0, 0, 900, 900);
    const blob = /** @type {Blob} */ (await new Promise(ok => c.toBlob(ok))),
      d = new DataTransfer();
    d.items.add(new File([blob], 'a.png', { type: 'image/png' }));
    d.items.add(new File([blob], 'b.png', { type: 'image/png' }));
    dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await ePage.waitForFunction(() => document.querySelectorAll('#editPanel .pics img').length === 2);
  await ePage.fill('#editPanel .note', 'a hat like this');
  await ePage.screenshot({ path: path.join(shots, 'edit-look.png') });
  const edPics = await ePage.evaluate(async () => {
    const sheet = await createImageBitmap(await picSheet(0)),
      kept = await createImageBitmap(await picRequest('readonly', s => s.get(allPics()[0].id))),
      full = await picPayload();
    return {
      text: editText(),
      sheets: sheetCount(),
      sheet: sheet.width > 1000 && sheet.height > 300,
      kept: kept.width,
      file: JSON.stringify({ ...editPayload(), pictures: full }),
    };
  });
  check(
    edPics.sheets === 1 &&
      edPics.sheet &&
      edPics.kept === 1600 &&
      edPics.text.includes('- Character, Beatrice: a hat like this (pictures 1, 2)') &&
      JSON.parse(edPics.file).pictures.length === 2,
    'pictures pasted into a note are kept and handed over, numbered, with the changes'
  );
  // interiors: walked into by the front door, looked into from the editor, noted and drawn on
  const inside = await ePage.evaluate(async () => {
    const was = { burned: story.burned, map, n: structures.length, people: residents.length, x: ctrl.x, y: ctrl.y },
      back = () =>
        !interior && map === was.map && structures.length === was.n && residents.length === was.people && !!gate,
      notes = EDITS.notes.length,
      out = {};
    closeEdit();
    const B = VILLAGE.buildings.find(b => b.id === 'church'),
      door = INTERIORS.church.door;
    for (const burned of [false, true]) {
      story.burned = burned;
      const at = { x: B.x + door[0], y: B.y + door[1] + 0.3 };
      Object.assign(ctrl, at);
      out['door' + burned] = storyInteract() && !!interior && interior.version;
      const exit = INTERIORS.church.exit;
      Object.assign(ctrl, { x: exit[0] + 1.5, y: exit[1] - 0.5 });
      storyInteract();
      out['left' + burned] = back() && ctrl.x === at.x && ctrl.y === at.y;
    }
    // rain: survivors you have met and not housed walk to the church and are found inside
    const sky = weather.type,
      done = story.done.survivors_meet,
      finished = story.completed;
    story.completed = 1;
    story.burned = true;
    story.done.survivors_meet = true;
    placeResidents();
    const folk = () => residents.filter(o => o.group === 'survivors' && !o.home);
    weather.type = 'rainy';
    for (let t = 0; t < 30; t++) updateResidents(1);
    out.gone = folk().length > 0 && folk().every(o => o.indoors);
    const n0 = folk().length;
    Object.assign(ctrl, { x: B.x + door[0], y: B.y + door[1] + 0.3 });
    storyInteract();
    const stood = residents.map(o => [o.x, o.y].join()).join();
    for (let t = 0; t < 30; t++) updateResidents(1);
    out.within =
      residents.length === n0 &&
      residents.map(o => [o.x, o.y].join()).join() === stood &&
      !residents.some(o => collides(o.x, o.y, o.r));
    leaveInterior();
    weather.type = 'sunny';
    updateResidents(0.1);
    out.back = folk().every(o => !o.indoors);
    weather.type = sky;
    story.done.survivors_meet = done;
    story.completed = finished;
    story.burned = was.burned;
    placeResidents();
    was.people = residents.length;
    Object.assign(ctrl, { x: was.x, y: was.y });
    openEdit();
    lookInside('church', 'ruined');
    lookInside('church', 'repaired'); // straight from one to the other
    const s = toScreenZ(7.5, 3.5, 0);
    editNoteAt(spotAt(s.x, s.y));
    const field = (name, v) => {
      const t = /** @type {HTMLTextAreaElement} */ (editPanel.querySelector('textarea.' + name));
      t.value = v;
      t.dispatchEvent(new Event('input'));
    };
    field('note', 'taller altar');
    field('why', 'seen from the door');
    await openSketch();
    await saveSketch();
    const n = EDITS.notes[EDITS.notes.length - 1];
    out.note = [n.text, n.why, n.when, n.only, n.spot.interior, n.spot.version, (n.pics || []).length].join('|');
    out.said = editText().includes('  Why: seen from the door\n  When: repaired version (change only this)');
    closeEdit();
    out.closed = back();
    openEdit();
    setNote(n.id, n.about, { text: '', why: '' }, undefined, []);
    out.clean = EDITS.notes.length === notes;
    return out;
  });
  check(
    inside.gone &&
      inside.within &&
      inside.back &&
      inside.doorfalse === 'before' &&
      inside.doortrue === 'ruined' &&
      inside.leftfalse &&
      inside.lefttrue &&
      inside.note === 'taller altar|seen from the door|repaired version|true|church|repaired|1' &&
      inside.said &&
      inside.closed &&
      inside.clean,
    'the church can be walked into, untouched before the fire and ruined after; survivors go in out of the rain, and leaving puts the village back; edit mode looks into either version and a note there keeps where, when, what, why and a drawing ' +
      JSON.stringify(inside)
  );
  // the manor: open only after the fire, two floors joined by stairs, every bed and both stairs within reach
  const manor = await ePage.evaluate(() => {
    const was = { burned: story.burned, map, x: ctrl.x, y: ctrl.y },
      out = {},
      H = VILLAGE.buildings.find(b => b.id === 'manor'),
      I = INTERIORS.manor,
      at = { x: H.x + I.door[0], y: H.y + I.door[1] };
    closeEdit();
    story.burned = false;
    Object.assign(ctrl, at);
    out.shutBefore = doorAt(ctrl) === '' && !enterInterior('manor');
    story.burned = true;
    /** Tiles walked to from (sx, sy), and whether every bed and stair is next to one of them. */
    const reaches = () => {
      const start = INTERIORS[interior.id].start,
        got = new Set([start[1] * MW + start[0]]),
        q = [...got];
      while (q.length) {
        const i = q.pop();
        for (const j of [i - 1, i + 1, i - MW, i + MW])
          if (!got.has(j) && !collides((j % MW) + 0.5, Math.floor(j / MW) + 0.5, 0.3)) (got.add(j), q.push(j));
      }
      const near = (x, y, r) => [...got].some(i => Math.hypot((i % MW) + 0.5 - x, Math.floor(i / MW) + 0.5 - y) < r);
      const beds = INTERIORS[interior.id].versions.ruined.pieces.filter(
        p => p[0] === 'manor_bed' || p[0] === 'manor_fourposter'
      );
      return {
        beds: beds.length,
        cut: beds.filter(p => !near(p[1] + 1, p[2] + 1.5, 2.6)).length,
        stairs: INTERIORS[interior.id].stairs.every(t => near(t.at[0], t.at[1], t.reach)),
        rooms: near(5, 5, 2) && near(5, 18, 2) && near(24, 7, 2.5) && near(15, 14, 2),
      };
    };
    out.door = storyInteract() && !!interior && interior.id + ':' + interior.version;
    out.ground = reaches();
    // a jump lands on the hall table instead of ending inside it
    Object.assign(ctrl, { x: 13, y: 12, z: 1.1 });
    out.tableTop = +groundZ(ctrl).toFixed(2);
    ctrl.z = 0;
    // the rugs are drawn under everything standing on them
    const boxes = worldPrefabs.flatMap(i => i.boxes),
      rugs = boxes.filter(flatBox);
    out.covered = boxes.filter(
      b =>
        !flatBox(b) &&
        rugs.some(r => b.x1 > r.x0 && b.x0 < r.x1 && b.y1 > r.y0 && b.y0 < r.y1 && prefabBoxKey(b) <= prefabBoxKey(r))
    ).length;
    out.rugs = rugs.length;
    const climb = () => {
      const t = INTERIORS[interior.id].stairs[0];
      Object.assign(ctrl, { x: t.at[0], y: t.at[1] });
      storyInteract();
      return interior && interior.id;
    };
    out.up = climb();
    out.upper = reaches();
    out.down = climb();
    const E = I.exit;
    Object.assign(ctrl, { x: E[0] + 1.5, y: E[1] - 0.5 });
    storyInteract();
    out.left = !interior && map === was.map && Math.hypot(ctrl.x - at.x, ctrl.y - at.y) < 0.1;
    const spot = travelSpots().find(q => q.id === 'manor');
    out.travel = !!spot && spot.open && !collides(spot.x, spot.y, ctrl.r);
    story.burned = was.burned;
    Object.assign(ctrl, { x: was.x, y: was.y });
    openEdit();
    return out;
  });
  check(
    manor.shutBefore &&
      manor.door === 'manor:ruined' &&
      manor.up === 'manor_upper' &&
      manor.down === 'manor' &&
      manor.left &&
      manor.travel &&
      manor.upper.beds === 14 &&
      manor.upper.cut === 0 &&
      manor.ground.stairs &&
      manor.upper.stairs &&
      manor.ground.rooms &&
      manor.tableTop === 0.79 &&
      manor.rugs > 0 &&
      manor.covered === 0,
    'the manor opens after the fire, its stairs lead up and down, fourteen places to sleep can be walked to, and the courtyard has a travel point ' +
      JSON.stringify(manor)
  );
  await ePage.evaluate(() => editGo('changes'));
  await ePage.waitForTimeout(100);
  await ePage.screenshot({ path: path.join(shots, 'edit-changes.png') });
  const edText = await ePage.evaluate(() => editText());
  // after a reload the edits are still there; a value the game itself now has drops off the list
  await ePage.evaluate(b => {
    const s = JSON.parse(localStorage.getItem(WT_EDITS_KEY));
    s.edits.push({ path: ['stats', 'items', 'torch', 'name'], old: 'x', new: IT.torch.name });
    s.edits.push({ path: ['stats', 'classes', 'knight'], old: null, new: 1 }, { path: 5 }, null);
    s.edits.find(e => e.path[2] === b.id && e.path[3] === 'damage').old = 1; // as if an update had changed it
    localStorage.setItem(WT_EDITS_KEY, JSON.stringify(s));
    SET.guardCtrlW = false;
  }, belt);
  await ePage.reload();
  await ePage.waitForFunction(() => window.__game && window.__game.state === 'menu' && typeof allPics === 'function');
  const edKept = await ePage.evaluate(
    b => ({
      dmg: IT[b.id].damage,
      n: EDITS.edits.length,
      clash: EDITS.edits.filter(editClash).length,
      line: STORY.events[0].lines[0].text,
      weapon: !!Object.keys(IT).find(id => IT[id].damage === 55),
      venor: STORY.companions.venor.hair + allPics().length,
    }),
    belt
  );
  check(
    edKept.dmg === 40 &&
      edKept.n === 8 &&
      edKept.clash === 1 &&
      edKept.weapon &&
      edKept.venor === 'f_bob2' &&
      edKept.line.startsWith('Two words'),
    'edits survive a reload, finished and damaged ones drop off, and one an update also changed is flagged ' +
      JSON.stringify(edKept)
  );
  await ePage.close();
  // the copied text goes through npm run import, in a copy of the repo
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-import-'));
  for (const d of ['data', 'js', 'tools', 'sounds', 'models'])
    if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'edits.txt'), edText);
  fs.writeFileSync(path.join(tmp, 'edits.json'), edPics.file);
  const runImport = f =>
    require('child_process').spawnSync(process.execPath, ['tools/import.js', f], { cwd: tmp, encoding: 'utf8' });
  const imp = runImport('edits.txt'),
    again = runImport('edits.json'); // the saved file: same changes, plus the pictures
  const now = JSON.parse(fs.readFileSync(path.join(tmp, 'data/defaults.json'), 'utf8')),
    said = JSON.parse(fs.readFileSync(path.join(tmp, 'data/story.json'), 'utf8'));
  check(
    imp.status === 0 &&
      now.items[belt.id].damage === 40 &&
      now.items[edCopy.id].damage === 55 &&
      said.events[0].lines[0].speaker === 'nun' &&
      said.companions.venor.hair === 'f_bob' &&
      said.residents.survivors.people[0].size === 0.8 &&
      said.town.newcomerLooks[1].hairColor === '#112233' &&
      again.status === 0 &&
      fs.statSync(path.join(tmp, 'edit-picture-2.jpg')).size > 100 &&
      imp.stdout.includes('NOTE') &&
      imp.stdout.includes('0 errors'),
    'the copied changes import into the game files ' + [imp, again].map(r => r.stdout + r.stderr).join(' | ')
  );
  fs.rmSync(tmp, { recursive: true, force: true });

  // 11. 4x Procedural Noise-Generated Zombie Map, Weather/Day-Night, Magic/Weapon FX + Dagger, G-Book 2nd Cursor, Building Overhaul
  const shotDir = process.env.SMOKE_SHOTS_DIR || path.join(os.tmpdir(), 'whiskeytunnels-shots');
  fs.mkdirSync(shotDir, { recursive: true });
  const zPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  zPage.on('pageerror', e => failures.push('zombie overhaul pageerror: ' + e.message));
  await zPage.goto(base + '?stage=devtest', { waitUntil: 'networkidle' });
  await zPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.setMode('waves');
    g.startRun();
    g.buildWaves(133742);
  });

  // A. 4x Procedural Zombie Map (144x144 = 4x 72x72) + features + randomization across seeds
  const mapRes = await zPage.evaluate(() => {
    const g = window.__game;
    const W = g.MW,
      H = g.MH;
    let hills = 0,
      river = 0,
      snow = 0,
      cliffs = 0,
      mountains = 0,
      trees = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const z = g.elev[i];
        if (z >= 0.5 && z <= 1.5) hills++;
        if (z >= 2.5) mountains++;
        if (g.map[i] === 11) river++;
        if (g.biome[i] === 1) snow++;
        if (g.map[i] === 2) trees++;
        if (Math.abs(z - g.elev[i + 1]) >= 1.5 || Math.abs(z - g.elev[i + W]) >= 1.5) cliffs++;
      }
    }
    const wfCount = g.waterfalls.length;
    const sig1 = Array.from(g.elev.slice(0, 400)).join(',');
    g.buildWaves(998877);
    const sig2 = Array.from(g.elev.slice(0, 400)).join(',');
    g.buildWaves(133742);
    // Move camera near waterfall + river + snow/hills for crisp world screenshot
    if (g.waterfalls.length) {
      const wf = g.waterfalls[0];
      g.ctrl.x = wf.x + 2.5;
      g.ctrl.y = wf.y + 2.5;
      g.ctrl.z = g.elevAt(Math.floor(g.ctrl.x), Math.floor(g.ctrl.y));
    }
    g.setWeather('sunny');
    g.setDayTime(90);
    g.computeVis();
    g.render();
    return { W, H, hills, river, wfCount, snow, cliffs, mountains, trees, randomized: sig1 !== sig2 };
  });
  check(
    mapRes.W === 144 &&
      mapRes.H === 144 &&
      mapRes.hills > 200 &&
      mapRes.river > 80 &&
      mapRes.wfCount >= 1 &&
      mapRes.snow > 500 &&
      mapRes.cliffs > 20 &&
      mapRes.mountains > 5 &&
      mapRes.trees > 500 &&
      mapRes.randomized,
    '4x procedural Zombie map (144x144) generates hills, river, waterfall, snow biome, cliffs, mountain(s), varied trees & randomizes across seeds ' +
      JSON.stringify(mapRes)
  );
  await zPage.screenshot({ path: path.join(shotDir, '1-zombie-4x-world.png') });

  // Performance pass: far zombies are simulated less often but still advance at the same pace, the deck mask agrees
  // with the deck Map, and the rain draws from a small cache of slanted sheet tiles.
  const perfRes = await zPage.evaluate(() => {
    const g = window.__game;
    const m = g.ctrl;
    // the whole party beside the player, a far zombie and a near one, then 2 s of simulation
    for (const p of g.party) {
      p.x = m.x;
      p.y = m.y;
      p.z = m.z;
    }
    ents.length = 0;
    spawnZombieEdge();
    const far = ents[ents.length - 1];
    // put it on open ground at least 65 tiles away
    for (let i = 0; i < g.MW * g.MH; i++) {
      const tx = i % g.MW,
        ty = Math.floor(i / g.MW);
      if (Math.max(Math.abs(tx - m.x), Math.abs(ty - m.y)) < 65 || solid(tx, ty) || g.map[i] === 11) continue;
      far.x = tx + 0.5;
      far.y = ty + 0.5;
      far.z = g.elevAt(tx, ty);
      break;
    }
    spawnZombieEdge();
    const near = ents[ents.length - 1];
    near.x = m.x + 3;
    near.y = m.y;
    const farStep = zombieLodStep(far),
      nearStep = zombieLodStep(near);
    const d0 = Math.hypot(far.x - m.x, far.y - m.y);
    for (let i = 0; i < 120; i++) {
      g.update(1 / 60);
      for (const p of g.party) p.hp = p.maxhp;
    }
    const d1 = Math.hypot(far.x - m.x, far.y - m.y);
    let deckOk = true;
    for (const [k, dk] of g.decks) if (g.deckAt(k % g.MW, Math.floor(k / g.MW)) !== dk) deckOk = false;
    let nonDeck = 0;
    for (let i = 0; i < g.MW * g.MH; i += 97)
      if (!g.decks.has(i) && g.deckAt(i % g.MW, Math.floor(i / g.MW))) nonDeck++;
    g.setWeather('thunder');
    for (let i = 0; i < 90; i++) {
      weather.wind = Math.sin(i / 9) * 1.2;
      g.render();
    }
    const drops = rainN,
      cap = RAIN_MAX;
    g.setWeather('sunny');
    return {
      farStep,
      nearStep,
      d0: +d0.toFixed(1),
      d1: +d1.toFixed(1),
      deckOk,
      decks: g.decks.size,
      nonDeck,
      drops,
      cap,
    };
  });
  check(
    perfRes.farStep > 1 &&
      perfRes.nearStep === 1 &&
      perfRes.d1 < perfRes.d0 - 1 &&
      perfRes.deckOk &&
      perfRes.nonDeck === 0 &&
      perfRes.drops > 0 &&
      perfRes.drops <= perfRes.cap,
    'perf pass: far zombies run at a lower rate but still close in, deck mask matches the deck map, rain stays within its pool of drops ' +
      JSON.stringify(perfRes)
  );

  // Fullscreen pass: spread-out path searches agree with one done in a single go, a changed tile repaints its cached
  // ground cell, and a render scale below 100% shrinks the world canvas while the HUD keeps a full-size one.
  const fullRes = await zPage.evaluate(() => {
    const g = window.__game;
    const A = makeFlow(),
      B = makeFlow();
    flowStart(A, [ctrl], true, 60);
    flowStart(B, [ctrl], true, 60);
    const whole = flowRun(A, Infinity);
    let part = null,
      slices = 0;
    while (!part && slices < 1e4) {
      part = flowRun(B, 200);
      slices++;
    }
    let differ = 0,
      reached = 0;
    for (let i = 0; i < whole.length; i++) {
      if (whole[i] !== part[i]) differ++;
      if (whole[i] >= 0) reached++;
    }

    for (let i = 0; i < 8; i++) g.render();
    const tx = Math.floor(ctrl.x) + 1,
      ty = Math.floor(ctrl.y),
      t = ty * g.MW + tx,
      gx = Math.floor(((tx - ty) * HW) / GROUND_PX),
      gy = Math.floor(((tx + ty + 1) * HH) / GROUND_PX),
      cell = groundCells.get(gx * 65536 + gy),
      before = cell && cell.sign,
      kind = g.map[t];
    g.map[t] = kind === 11 ? 0 : 11;
    for (let i = 0; i < 40; i++) g.render();
    const repainted = !!cell && cell.sign !== before;
    g.map[t] = kind;
    for (let i = 0; i < 40; i++) g.render();
    const restored = !!cell && cell.sign === before;

    const was = SET.renderScale;
    SET.renderScale = '16';
    applyRenderScale();
    g.render();
    const ui = /** @type {HTMLCanvasElement} */ (document.getElementById('ui'));
    const small = cv.width === Math.ceil((innerWidth * 16) / 22) && ui.width === innerWidth && !ui.hidden;
    SET.renderScale = '22';
    applyRenderScale();
    g.render();
    const full = cv.width === innerWidth && ui.hidden;
    // Auto: slow frames step down; a step that does not help is taken back
    SET.renderScale = 'auto';
    applyRenderScale();
    const state0 = state;
    state = 'play';
    for (let i = 0; i < AUTO_WINDOW; i++) tickRenderScale(30);
    const down = renderScale < 1;
    for (let i = 0; i < AUTO_WINDOW; i++) tickRenderScale(30);
    const back = renderScale === 1;
    state = state0;
    SET.renderScale = was;
    applyRenderScale();
    return { differ, reached, slices, repainted, restored, small, full, down, back };
  });
  check(
    fullRes.differ === 0 &&
      fullRes.reached > 100 &&
      fullRes.slices > 1 &&
      fullRes.repainted &&
      fullRes.restored &&
      fullRes.small &&
      fullRes.full &&
      fullRes.down &&
      fullRes.back,
    'fullscreen pass: sliced path search matches a whole one, changed ground repaints, render scale keeps the HUD sharp and Auto takes back a step that does not help ' +
      JSON.stringify(fullRes)
  );

  // Performance pass: the world map covers the screen, so the world under it isn't drawn
  const coverRes = await zPage.evaluate(() => {
    const g = window.__game;
    const was = dialogue;
    g.render();
    const drawn = drawN;
    let queued = 0;
    const real2 = window.drawGround,
      map0 = window.drawWorldMap;
    window.drawGround = () => queued++;
    window.drawWorldMap = () => {};
    dialogue = /** @type {any} */ ({ kind: 'map' });
    g.render();
    dialogue = was;
    window.drawGround = real2;
    window.drawWorldMap = map0;
    return { drawn, queued };
  });
  check(coverRes.queued === 0, 'performance pass: nothing is drawn under the world map ' + JSON.stringify(coverRes));

  // B. Weather & 5m Day/Night Cycle + Harsh Night FoW without torch vs with torch + Muffled Dungeon Weather
  const wnRes = await zPage.evaluate(() => {
    const g = window.__game;
    const c = g.ctrl;
    c.x = 72.5;
    c.y = 72.5;
    c.z = 0;
    const countVis = () => {
      let n = 0;
      for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) n++;
      return n;
    };
    g.setDayTime(60); // Day
    const dayNight = g.isNight();
    const origOff = c.eq.offhand;
    c.eq.offhand = null;
    g.computeVis();
    const dayVisNoTorch = countVis();

    g.setDayTime(420); // Night (5m day = 300s, 5m night = 300..600s)
    const nightFlag = g.isNight();
    const nf = g.nightFactor();
    g.computeVis();
    const nightVisNoTorch = countVis();

    c.eq.offhand = 'torch';
    g.computeVis();
    const nightVisWithTorch = countVis();
    g.setWeather('thunder');
    g.update(0.05);
    const surfaceAudio = Object.assign({}, g.weatherAudioState);
    g.render();
    c.eq.offhand = origOff;
    return {
      dayNight,
      nightFlag,
      nf,
      dayVisNoTorch,
      nightVisNoTorch,
      nightVisWithTorch,
      surfaceMuffled: surfaceAudio.muffled,
      surfaceLp: surfaceAudio.lowpassHz,
    };
  });
  await zPage.screenshot({ path: path.join(shotDir, '2-night-torch-weather.png') });
  const dungeonWeather = await zPage.evaluate(() => {
    const g = window.__game;
    g.setMode('dungeon');
    g.setDepth(1);
    g.setDayTime(420); // should NOT make dungeon night
    g.setWeather('thunder');
    g.update(0.05);
    return {
      dungeonNightFactor: g.nightFactor(),
      muffled: g.weatherAudioState.muffled,
      active: g.weatherAudioState.active,
      lowpassHz: g.weatherAudioState.lowpassHz,
    };
  });
  check(
    !wnRes.dayNight &&
      wnRes.nightFlag &&
      wnRes.nf === 1 &&
      wnRes.nightVisNoTorch < wnRes.dayVisNoTorch * 0.35 &&
      wnRes.nightVisWithTorch > wnRes.nightVisNoTorch * 1.6 &&
      !wnRes.surfaceMuffled &&
      dungeonWeather.dungeonNightFactor === 0 &&
      dungeonWeather.active &&
      dungeonWeather.muffled &&
      dungeonWeather.lowpassHz <= 400,
    'weather & 5m day/night cycle: harsh night FoW without torch vs with torch, dungeon has no day/night & muffled thunder/rain ' +
      JSON.stringify({ ...wnRes, ...dungeonWeather })
  );

  // C. Magic FX (fire dark smoke+blaze, water splash+puddles, air gust), Weapon FX (slash/tracer), Caster secondary dagger
  const fxDaggerRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setMode('waves');
    g.startRun();
    g.buildWaves(133742);
    g.setDayTime(90);
    g.setWeather('sunny');
    g.setCtrl(1); // Mage
    const mage = g.ctrl;
    const magePrimary = mage.eq.weapon;
    const mageSecondary = mage.eq.secondary;
    const dagger = window.WT_DEFAULTS.items.dagger;
    const sword = window.WT_DEFAULTS.items.iron_sword;
    mage.mana = 200;
    mage.known.fireball = true; // tier 3: learned at level 5, granted here for the FX check
    g.castSpell(mage, 'fireball', mage.x + 4, mage.y);
    g.castSpell(mage, 'water', mage.x, mage.y + 4);
    // held spells take one at a time: let the whip lash before the wind gathers
    const early = new Set();
    for (let i = 0; i < 16; i++) {
      g.update(0.05);
      for (const f of g.fx) early.add(f.kind);
    }
    g.castSpell(mage, 'air', mage.x + 3, mage.y + 3);
    // Melee dagger slash + Knight/Bow tracer
    mage.hand = 'secondary';
    mage.sta = 100;
    g.startSwing(mage, 'right');
    let hasDarkSmoke = early.has('dark_smoke'),
      hasBlaze = early.has('blaze'),
      hasSplash = early.has('splash'),
      hasGust = false,
      hasSlash = false;
    for (let i = 0; i < 30; i++) {
      g.update(0.05); // long enough for the gust to charge
      if (g.fx.some(f => f.kind === 'dark_smoke')) hasDarkSmoke = true;
      if (g.fx.some(f => f.kind === 'blaze')) hasBlaze = true;
      if (g.fx.some(f => f.kind === 'splash')) hasSplash = true;
      if (g.fx.some(f => f.kind === 'gust')) hasGust = true;
      if (g.fx.some(f => f.kind === 'slash')) hasSlash = true;
    }
    const puddleCount = g.puddles.length;
    // Also test bow tracer
    mage.atk = null;
    mage.eq.secondary = 'shortbow';
    mage.hand = 'secondary';
    g.startSwing(mage, 'right');
    const hasTracer = g.fx.some(f => f.kind === 'tracer');
    mage.eq.secondary = 'dagger';
    // every element throws its own layered effects (fire: lots of sparks), and weapon sprites draw
    g.fx.length = 0;
    g.castSpell(mage, 'fireball', mage.x + 4, mage.y);
    const fireSparks = g.fx.filter(f => f.kind === 'spark_streak').length;
    const elKinds = {};
    for (const el of ['fire', 'water', 'air', 'earth', 'clerical']) {
      g.fx.length = 0;
      fxImpact(el, mage.x + 3, mage.y, 1.8);
      elKinds[el] = g.fx.length;
    }
    const icons = Weapons2D.shapes.every(s => {
      const id = Object.keys(IT).find(k => IT[k].type === 'weapon' && IT[k].shape === s);
      return !id || !!Weapons2D.icon(id);
    });
    g.render();
    return {
      magePrimary,
      mageSecondary,
      daggerDmg: dagger.damage,
      swordDmg: sword.damage,
      daggerSta: dagger.staminaCost,
      swordSta: sword.staminaCost,
      hasDarkSmoke,
      hasBlaze,
      hasSplash,
      hasGust,
      hasSlash,
      hasTracer,
      puddleCount,
      fireSparks,
      elKinds,
      icons,
    };
  });
  check(
    fxDaggerRes.magePrimary === 'tome' &&
      fxDaggerRes.mageSecondary === 'dagger' &&
      fxDaggerRes.daggerDmg < fxDaggerRes.swordDmg &&
      fxDaggerRes.daggerSta < fxDaggerRes.swordSta &&
      fxDaggerRes.hasDarkSmoke &&
      fxDaggerRes.hasBlaze &&
      fxDaggerRes.hasSplash &&
      fxDaggerRes.hasGust &&
      fxDaggerRes.hasSlash &&
      fxDaggerRes.hasTracer &&
      fxDaggerRes.fireSparks >= 20 &&
      Object.values(fxDaggerRes.elKinds).every(n => n > 5) &&
      fxDaggerRes.icons &&
      fxDaggerRes.puddleCount > 0,
    'magic FX (fire dark_smoke+blaze, water splash+puddles, air gust), weapon FX (slash+tracer), and caster secondary dagger ' +
      JSON.stringify(fxDaggerRes)
  );

  // D. Lock-and-draw page at the cursor + glyph cast on the locked tile + Fatigue Sapping AoE teammate assist
  const glyphRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(1); // Mage
    const mage = g.ctrl;
    mage.mana = 200;
    mage.ink = 50;
    g.openBook();
    const tx = g.book.x,
      ty = g.book.y;
    const L = g.bookLayout();
    const stroke = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      stroke.push({ x: L.px + L.pw * 0.5 + Math.cos(a) * 60, y: L.py + L.ph * 0.5 + Math.sin(a) * 60 });
    }
    g.book.strokes.push(stroke);
    g.render();
    const inkBefore = mage.ink;
    const casted = g.closeBook(true);
    const ringAtTile = g.fx.some(f => f.kind === 'ring' && Math.hypot(f.x - tx, f.y - ty) < 0.25);
    return { glyphKey: KB.ultimate, casted, inkSpent: inkBefore - mage.ink, ringAtTile };
  });
  await zPage.screenshot({ path: path.join(shotDir, '3-glyph-book-cursor-fx.png') });
  const aoeFatigueRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.closeBook(false);
    g.setCtrl(2); // Cleric
    const cleric = g.ctrl;
    cleric.spell = 'fatigue_sapping';
    cleric.hand = 'spell';
    cleric.mana = 150;
    const a1 = g.party[0],
      a2 = g.party[1];
    a1.x = cleric.x + 2.0;
    a1.y = cleric.y;
    a1.sta = 15;
    a2.x = cleric.x + 3.0;
    a2.y = cleric.y + 0.5;
    a2.sta = 15;
    g.setAuxCursor(cleric.x + 2.5, cleric.y + 0.2);
    g.setMouse(400, 300, true);
    for (let i = 0; i < 30; i++) g.update(0.05);
    g.setMouse(0, 0, false);
    return { a1Sta: a1.sta, a2Sta: a2.sta, activeCount: g.fatigueZone ? g.fatigueZone.count : 0 };
  });
  check(
    glyphRes.glyphKey === 'q' &&
      glyphRes.casted &&
      glyphRes.inkSpent > 0 &&
      glyphRes.ringAtTile &&
      aoeFatigueRes.a1Sta > 21 &&
      aoeFatigueRes.a2Sta > 21,
    'Q locks a tile and casts the drawn glyph on it, and Fatigue Sapping AoE assists multiple teammates ' +
      JSON.stringify({ ...glyphRes, ...aoeFatigueRes })
  );

  // E. Building Overhaul: 1x1 wooden plank (1 wood), 5s retained build effort, 1x2 palisades (grid/free + 1.1 auto-connect), 1x2 gate & door, iron variants
  const buildRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0); // Knight
    const c = g.ctrl;
    c.x = 72.5;
    c.y = 72.5;
    g.res.wood = 80;
    g.res.iron = 80;
    // Place 1x1 wooden plank via placeFort() -> costs 1 wood & starts as unbuilt blueprint (effort=0)
    g.setBuild({ on: true, kind: 0, mat: 'wood', grid: true, rot: 0 });
    const woodBefore = g.res.wood;
    const scPlank = g.toScreen(c.x + 2, c.y);
    g.setMouse(scPlank.x, scPlank.y, false);
    g.update(0.016);
    const placedPlank = g.placeFort();
    const woodSpentPlank = woodBefore - g.res.wood;
    const plankBp = g.forts[g.forts.length - 1];
    const bpStartsUnbuilt = !plankBp.built && plankBp.effort === 0 && plankBp.effortMax === 5;
    // Hold interact (F) for 2.0s -> effort ~ 2.0s
    g.setBuild({ on: false });
    g.setKey(KB.interact, true);
    for (let i = 0; i < 40; i++) g.update(0.05);
    const effortMid = plankBp.effort;
    // Interrupt (release F) for 0.5s -> effort is retained!
    g.setKey(KB.interact, false);
    for (let i = 0; i < 10; i++) g.update(0.05);
    const effortRetained = plankBp.effort;
    // Resume holding F for 3.2s -> completes blueprint!
    g.setKey(KB.interact, true);
    for (let i = 0; i < 64; i++) g.update(0.05);
    g.setKey(KB.interact, false);
    const plankCompleted = plankBp.built;

    // 1x2 palisades auto-connect within 1.1 tiles + gate connects to palisade + door connects to wall + iron variants
    const pal1 = g.addFort('palisade', 'wood', c.x - 2.0, c.y - 2.0, 0, true);
    const pal2 = g.addFort('palisade', 'iron', c.x + 0.6, c.y - 2.0, 0, true); // endpoint gap = 0.6 <= 1.1!
    const gateIron = g.addFort('gate', 'iron', c.x + 3.2, c.y - 2.0, 0, true); // endpoint gap = 0.6 <= 1.1!
    g.addFort('wall', 'wood', c.x - 2.0, c.y + 2.0, 0, true);
    const doorIron = g.addFort('door', 'iron', c.x - 0.1, c.y + 2.0, 0, true); // connects to wall!
    // Also place one active blueprint mid-progress (2.5/5.0s) for screenshot 4
    const bpShow = g.addFort('palisade', 'wood', c.x + 2.0, c.y + 2.0, 0, false);
    bpShow.effort = 2.5;
    g.render();
    return {
      placedPlank,
      woodSpentPlank,
      bpStartsUnbuilt,
      effortMid: Number(effortMid.toFixed(2)),
      effortRetained: Number(effortRetained.toFixed(2)),
      plankCompleted,
      pal1Len: pal1.len,
      pal1Links: pal1.links.length,
      gateLinks: gateIron.links.length,
      doorLinks: doorIron.links.length,
      ironStronger: pal2.maxhp > pal1.maxhp && gateIron.mat === 'iron' && doorIron.mat === 'iron',
    };
  });
  await zPage.screenshot({ path: path.join(shotDir, '4-building-overhaul.png') });
  check(
    buildRes.placedPlank &&
      buildRes.woodSpentPlank === 1 &&
      buildRes.bpStartsUnbuilt &&
      buildRes.effortMid >= 1.9 &&
      buildRes.effortRetained >= 1.9 &&
      buildRes.plankCompleted &&
      buildRes.pal1Len === 2 &&
      buildRes.pal1Links >= 1 &&
      buildRes.gateLinks >= 1 &&
      buildRes.doorLinks >= 1 &&
      buildRes.ironStronger,
    'building overhaul: 1x1 plank (1 wood), 5s retained effort, 1x2 palisades/gate/door auto-connect within 1.1 tiles & iron variants ' +
      JSON.stringify(buildRes)
  );

  // Progression: cap 20, per-enemy XP, spell tiers + learning, level 5 power spikes, mana skills
  const progRes = await zPage.evaluate(() => {
    const mk = cid => makeMember({ cid, subclass: cid, gender: 'Unspecified' }, false);
    const lvUp = (m, to) => {
      const from = m.level;
      m.level = to;
      m.points += (to - from) * LV.pointsPerLevel;
      applyLevelGrowth(m, to - from);
      gainLevelPerks(m, from, to);
    };
    const mage = mk('mage');
    const startKnown = Object.keys(mage.known).sort().join();
    // buy every dot on the way to a technique, as far as points and level allow
    const buyPath = (m, id) => {
      const path = [];
      for (let n = skillTreeFor(m.cid).byId.get(id); n && !treeOwned(m, n); n = n.parent) path.unshift(n);
      return path.every(n => buyDot(m, n));
    };
    const fireballAt1 = buyPath(mage, 'fireball');
    const manaAt1 = mage.c.mana;
    const hpAt1 = mage.c.hp;
    lvUp(mage, 5);
    const hpGain = mage.c.hp - hpAt1;
    const points5 = mage.treePts;
    const tier5 = maxSpellTier(mage);
    const mana5 = mage.c.mana;
    const learned = buyPath(mage, 'fireball') && !!mage.known.fireball;
    const spent = points5 - mage.treePts;
    mage.treePts = 99;
    const meteorLearnable = buyPath(mage, 'meteor');
    // mana skills: cost reduction and Overchannel
    mage.mul.manaCost = 0.15;
    mage.mana = 100;
    payMana(mage, 20);
    const paid = 100 - mage.mana;
    mage.mana = 0;
    const noOver = payMana(mage, 10);
    mage.add.overchannel = 1;
    mage.hp = 100;
    const over = payMana(mage, 10);
    const overHp = 100 - mage.hp;
    // knight follow-through
    const knight = mk('knight');
    knight.sta = maxSta(knight);
    startSwing(knight, 'right');
    const normalWind = knight.atk.wind;
    knight.atk = null;
    lvUp(knight, 5);
    knight.sta = maxSta(knight);
    noteSwingEnd(knight, { hit: new Set([1]) });
    const followT = knight.followT;
    startSwing(knight, 'right');
    const followWind = knight.atk.wind;
    // cleric Turn Undead on V, ranger musket reload, per-enemy XP
    const cleric = mk('cleric');
    lvUp(cleric, 5);
    const ranger = mk('ranger');
    ranger.eq.weapon = 'musket';
    ranger.hand = 'weapon';
    ranger.ai = true; // companions keep the timed reload
    ranger.sta = maxSta(ranger);
    startSwing(ranger, 'thrust');
    const reload1 = ranger.reloads.musket;
    delete ranger.reloads.musket;
    ranger.ai = false; // no tree perks: the spike is measured alone
    lvUp(ranger, 5);
    ranger.ai = true;
    ranger.sta = maxSta(ranger);
    startSwing(ranger, 'thrust');
    const reload5 = ranger.reloads.musket;
    const goblinXp = enemyXp({ b: EN.goblin, maxhp: EN.goblin.hp });
    return {
      cap: LV.maxLevel,
      startKnown,
      fireballAt1,
      hpGain,
      points5,
      spent,
      tier5,
      manaSpike: mana5 > (manaAt1 + 4 * CL.mage.manaPerLevel) * 1.3,
      learned,
      meteorLearnable,
      paid,
      noOver,
      over,
      overHp,
      normalWind,
      followT,
      followWind,
      turnUndead: activeAbility(cleric),
      reload1,
      reload5,
      goblinXp,
    };
  });
  check(
    progRes.cap === 20 &&
      progRes.startKnown === 'air,earth,firebolt,water' &&
      !progRes.fireballAt1 &&
      progRes.hpGain === 4 * 5 &&
      progRes.points5 === 12 &&
      progRes.spent > 0 &&
      progRes.spent % 3 === 0 &&
      progRes.tier5 === 3 &&
      progRes.manaSpike &&
      progRes.learned &&
      !progRes.meteorLearnable &&
      Math.abs(progRes.paid - 17) < 1e-6 &&
      !progRes.noOver &&
      progRes.over &&
      progRes.overHp === 17 &&
      progRes.followT > 0.3 &&
      progRes.followWind < progRes.normalWind * 0.2 &&
      progRes.turnUndead === 'turnUndead' &&
      Math.abs(progRes.reload5 - progRes.reload1 * 0.6) < 1e-6 &&
      progRes.goblinXp === 15,
    'progression: cap 20, starter spells, 3 tree points per level, tiers (fireball at 5, meteor later), class HP growth, level 5 spikes (mage mana, knight follow-through, cleric Turn Undead, musket reload), spell cost reduction, Overchannel, goblin 15 XP ' +
      JSON.stringify(progRes)
  );
  await zPage.close();

  await dtPage.close();

  // AI detection and captions: off by default, anyone can turn them on, a label changed in edit mode imports
  const aPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(aPage, 'ai detection');
  await aPage.goto(base + 'index.html?stage=devtest');
  await aPage.waitForFunction(() => window.__game && window.__game.state === 'play' && typeof originAt === 'function');
  const aOff = await aPage.evaluate(() => {
    sfx('chop', ctrl);
    return originPanel.hidden && captionBox.hidden && captions.size === 0;
  });
  check(aOff, 'AI detection and captions are off until turned on in Settings');
  await aPage.evaluate(() => {
    openSettings();
    document.getElementById('sCaptions').click();
    document.getElementById('sAiDetect').click();
    closeSettings();
    sfx('chop', ctrl);
    sfx('musket_shot', { x: ctrl.x + 8, y: ctrl.y - 8 });
    sfx('ui_click');
    sfx('parry', { x: ctrl.x + 100, y: ctrl.y });
  });
  await aPage.waitForTimeout(600);
  await aPage.screenshot({ path: path.join(shots, 'ai-detection.png') });
  const aOn = await aPage.evaluate(() => ({
    panel: !originPanel.hidden && originPanel.textContent.includes('Ground'),
    caps: captionBox.textContent,
    names: [...captions.keys()],
    me: originAt(toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0).x, toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0).y - 30),
  }));
  check(
    aOn.panel &&
      aOn.caps.includes('ChoppingAI') &&
      aOn.caps.includes('Musket shot›OUTSIDE') &&
      !aOn.names.some(n => /click|Parry/.test(n)) &&
      aOn.me.kind === 'people' &&
      aOn.me.o.origin === 'ai',
    'the panel lists what is on screen, captions are stamped, UI and far sounds have none, a person can be inspected ' +
      JSON.stringify(aOn)
  );
  const aText = await aPage.evaluate(() => {
    setMark('sound:musket_shot', { origin: 'outside', source: 'https://example.org/shot' });
    setMark('kind:grass', { origin: 'yours' });
    setMark('kind:trees', { origin: 'nobody' });
    setMark('sound:chop', { origin: 'outside', source: 'javascript:alert(1)' });
    EDITS.edits = EDITS.edits.filter(e => WT_editOk(e));
    return editText();
  });
  check(
    aText.includes('found at https://example.org/shot') && !aText.includes('javascript:'),
    'label changes are copied for Claude, and only web links are kept'
  );
  await aPage.close();
  const aTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-origins-'));
  for (const d of ['data', 'js', 'tools', 'sounds'])
    if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(aTmp, d), { recursive: true });
  const talk = JSON.parse(fs.readFileSync(path.join(aTmp, 'data/story.json'), 'utf8')).events[0].lines;
  const typed = talk.map((l, i) => (i ? l : { ...l, text: 'Words of my own' }));
  const aPayload = JSON.parse(/```json\s*([\s\S]*?)```/.exec(aText)[1]);
  aPayload.edits.push({ path: ['story', 'events', 'venor_agrees', 'lines'], old: talk, new: typed });
  fs.writeFileSync(path.join(aTmp, 'edits.json'), JSON.stringify(aPayload));
  require('child_process').execFileSync(process.execPath, [path.join(aTmp, 'tools/import.js'), 'edits.json'], {
    cwd: aTmp,
    env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
    stdio: 'ignore',
  });
  const marks = JSON.parse(fs.readFileSync(path.join(aTmp, 'data/origins.json'), 'utf8')).marks;
  check(
    marks['sound:musket_shot'].source === 'https://example.org/shot' &&
      marks['kind:grass'].origin === 'yours' &&
      Object.keys(marks).some(k => k.startsWith('line:')),
    'import writes labels and source links, and marks typed words as the designer’s'
  );

  // the stand-alone character creator: draws, keeps the draft, and its saved file unpacks
  const crPage = await browser.newPage({ acceptDownloads: true });
  const crErrors = [];
  crPage.on('pageerror', e => crErrors.push(String(e)));
  await crPage.goto(base + 'creator.html');
  await crPage.waitForSelector('#parts .look-tile');
  await crPage.selectOption('#outfit', 'mage');
  await crPage.click('#randomize');
  await crPage.fill('#name', 'Smoke');
  await crPage.fill('#comment', 'a longer braid');
  await crPage.setInputFiles('#pics', path.join(root, 'ui/mage.webp'));
  await crPage.waitForSelector('#thumbs img');
  const [crDownload] = await Promise.all([crPage.waitForEvent('download'), crPage.click('#save')]);
  const crDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-creator-')),
    crFile = path.join(crDir, crDownload.suggestedFilename());
  await crDownload.saveAs(crFile);
  const crRead = require('child_process').spawnSync(
    process.execPath,
    [path.join(root, 'tools/read-character.js'), crFile, crDir],
    { encoding: 'utf8' }
  );
  await crPage.reload();
  await crPage.waitForSelector('#parts .look-tile');
  check(
    crRead.status === 0 &&
      crRead.stdout.includes('a longer braid') &&
      fs.existsSync(path.join(crDir, 'sheet.png')) &&
      fs.existsSync(path.join(crDir, 'reference-1.jpg')) &&
      (await crPage.inputValue('#name')) === 'Smoke' &&
      (await crPage.inputValue('#outfit')) === 'mage' &&
      !crErrors.length,
    'character creator keeps the draft and saves a file that unpacks ' + crErrors.join(' ')
  );
  await crPage.close();

  await browser.close();
  server.close();
  const unique = [...new Set(failures)];
  console.log(unique.length ? '\n' + unique.length + ' failures:\n' + unique.join('\n') : '\nsmoke test passed');
  process.exit(unique.length ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
