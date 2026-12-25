const fs = require('fs');
const path = require('path');

// Damaged and hostile saves and files. The editor opens every tab with them, the game starts and fights, and nothing
// is fetched from another website.
module.exports = async ({ browser, base, check, root }) => {
  const D = JSON.parse(fs.readFileSync(path.join(root, 'data/defaults.json'), 'utf8')),
    M = JSON.parse(fs.readFileSync(path.join(root, 'data/maps.json'), 'utf8')).maps;
  const stats = change => {
    const d = JSON.parse(JSON.stringify(D));
    change(d);
    return JSON.stringify(d);
  };
  const EVIL = 'https://evil.invalid/x';
  /** @type {[string, Record<string, string>][]} */
  const saves = [
    ['no JSON at all', { 'wt-data-v2': '{{{', 'wt-maps-v1': 'x', 'wt-anims-v1': '[', 'wt-prefabs-v1': '1', 'wt-sounds-v1': '"a"' }], // prettier-ignore
    ['lists and nulls for objects', { 'wt-data-v2': '[1]', 'wt-maps-v1': '[null]', 'wt-anims-v1': '[null]', 'wt-prefabs-v1': 'null' }], // prettier-ignore
    [
      'broken combos and guard',
      {
        'wt-data-v2': stats(d => {
          const s = d.sword.styles;
          s.blade.steps = [];
          s.axe.steps = [null];
          s.mace.steps[0].pose = [];
          s.knife.steps[0].pose = [[0.5, 1, 1, 1], [0.1, 1, 1, 1]]; // prettier-ignore
          s.staff.steps[0].dir = 'up';
          s.tome = '[object Object]';
          d.sword.guard.stance.hand = [];
          d.sword.guard.hold = 0;
          d.sword.windup = 0;
        }),
      },
    ],
    [
      'numbers that kill or never end',
      {
        'wt-data-v2': stats(d => {
          for (const c of Object.values(d.classes)) c.hp = -5;
          d.items.iron_sword.speed = 0;
        }).replace(/"stamina":\d+/, '"stamina":1e999'),
      },
    ],
    ['emptied lists', { 'wt-data-v2': stats(d => ((d.waves.counts = []), (d.glyphs.templates = [null]), (d.levels.spellTierLevels = ['a']))) }], // prettier-ignore
    [
      'broken animations and outside pictures',
      {
        'wt-anims-v1': JSON.stringify({
          'player.rest': { kind: 'pose', keys: [null] },
          'player.swing_thrust': { kind: 'pose', keys: null },
          'player.knight.idle': { kind: 'sprite', sheet: EVIL, cols: 1e9, rows: 1e9, count: 1e9, order: {} },
          'player.knight.walk': { kind: 'sprite', sheet: '//evil.invalid/x.png' },
          'weapon.iron_sword': { kind: 'model', file: EVIL + '.glb', png: EVIL + '.png', scale: -9 },
        }),
      },
    ],
    [
      'broken maps',
      {
        'wt-maps-v1': JSON.stringify({
          saved: 2,
          removed: ['waves', 'floor3'],
          maps: {
            waves: { ...M.waves, biomes: 5, elev: {}, bridges: [null, { x: 'a' }], prefabs: [{ id: '__proto__', x: 1, y: 1 }, null] }, // prettier-ignore
            floor1: { rows: ['x'.repeat(9999)] },
            constructor: { rows: ['.'] },
          },
        }),
      },
    ],
    ['endless prefabs', { 'wt-prefabs-v1': JSON.stringify({ a: { name: 'a', w: 1e9, d: -4, boxes: [{ x: 0, y: 0, z: 0, w: -1, d: 0, h: 1e9, color: 'url(x)' }] } }) }], // prettier-ignore
    ['extreme sounds from a website', { 'wt-sounds-v1': JSON.stringify({ mix: { maxVoices: -4, refDistance: 0, reverbSeconds: 1e6 }, sounds: { hit_flesh: { files: [EVIL + '.wav'], synth: null, volume: 1e9 } } }) }], // prettier-ignore
    ['broken skill boards', { 'wt-skill-design-v1:knight:tree': '{"nodes":null}', 'wt-skill-design-v1:knight:skills': '{"nodes":[{"id":1,"x":1,"y":1},{"id":1}],"links":[{"from":1,"to":99}]}', 'wt.character.v1': '{"version":1,"views":[1,2,3,4,5,6,7,8]}' }], // prettier-ignore
  ];
  const watchFor = (page, errors) => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => /evil/.test(r.url()) && errors.push('asked ' + r.url()));
  };
  const attack = async ([name, store]) => {
    const ctx = await browser.newContext(),
      errors = [];
    await ctx.addInitScript(s => {
      if (sessionStorage.attacked) return;
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      sessionStorage.attacked = 1;
    }, store);
    const ed = await ctx.newPage();
    watchFor(ed, errors);
    await ed.goto(base + 'editor.html');
    await ed.waitForFunction(() => document.querySelectorAll('nav button.on').length === 1);
    for (const tab of ['anims', 'skills', 'maps', 'prefabs', 'sounds', 'changes', 'stats']) {
      await ed.click('nav button[data-tab="' + tab + '"]');
      await ed.waitForTimeout(40);
    }
    await ed.close();
    const game = await ctx.newPage();
    watchFor(game, errors);
    await game.goto(base + 'index.html?dev=arena&class=knight');
    await game.waitForFunction(() => typeof ctrl !== 'undefined' && ctrl && ctrl.c && typeof startSwing === 'function');
    errors.push(
      ...(await game.evaluate(() => {
        const bad = [];
        for (const w of [
          'iron_sword',
          ...Object.keys(IT).filter(id => IT[id].type === 'weapon' && !IT[id].range),
        ].slice(0, 25)) {
          ctrl.eq.weapon = w;
          ctrl.atk = null;
          ctrl.sta = 99;
          startSwing(ctrl, 'left');
          for (let i = 0; i < 20; i++) updateMember(ctrl, 1 / 30);
          ctrl.blocking = true;
          tickGuard(ctrl, 0.2);
          guardCaught(ctrl, 'left');
          if (!guardPose(ctrl).hand.every(Number.isFinite)) bad.push('guard pose is not a number');
        }
        if (![ctrl.x, ctrl.y, ctrl.hp, ctrl.sta].every(Number.isFinite)) bad.push('the player is not a number');
        if (!(ctrl.hp > 0)) bad.push('the player starts dead');
        return bad;
      }))
    );
    await ctx.close();
    check(!errors.length, 'a save with ' + name + ' is survived ' + [...new Set(errors)].slice(0, 3).join(' | '));
  };
  // three at a time: each one is mostly waiting for pages to load
  const queue = saves.slice();
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await attack(queue.shift()); })); // prettier-ignore

  // the same through Import
  const ed = await browser.newPage(),
    errors = [];
  watchFor(ed, errors);
  await ed.goto(base + 'editor.html');
  await ed.waitForFunction(() => document.querySelectorAll('nav button.on').length === 1);
  const load = async v => {
    await ed.evaluate(() => document.getElementById('toasts').replaceChildren());
    await ed.setInputFiles('#import', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)) }); // prettier-ignore
    await ed.waitForSelector('.toast');
    return ed.textContent('#toasts');
  };
  const refused = [];
  for (const v of ['{{', 'null', '[]', '5', '{}', { hello: 1 }, { format: 'whiskeytunnels-editor-v1' }, { views: [] }])
    refused.push(/^Imported/.test(await load(v)));
  check(
    !refused.includes(true) && (await ed.evaluate(() => !unsaved().length)),
    'files that are not from the editor are refused'
  );
  const said = await load(
    '{"format":"whiskeytunnels-editor-v1","stats":{"__proto__":{"hacked":1},"classes":{"knight":{"hp":-1,"name":"<img src=x onerror=hacked=1>"}},"sword":{"styles":{"blade":{"steps":[{}]}}}},' +
      '"animations":{"__proto__":{"kind":"pose"},"player.knight.idle":{"kind":"sprite","sheet":"' +
      EVIL +
      '"},"player.rest":{"kind":"pose","keys":[]}},' +
      '"maps":{"maps":{"__proto__":{"rows":["."]},"../x":{"rows":["."]},"floor1":{"name":"<b>","rows":[3]}},"removed":["waves","devtest"]},' +
      '"prefabs":{"prefabs":{"__proto__":{"boxes":[]},"a b":{"boxes":[]}}},' +
      '"sounds":{"mix":{"master":99},"sounds":{"swing":{"files":["' +
      EVIL +
      '"]}},"files":{"swing":[{"name":"a","data":"' +
      EVIL +
      '"},{"data":"data:audio/wav;base64,AAAA"}],"constructor":[]}},' +
      '"skills":{"classes":{"constructor":{},"knight":{"tree":{"nodes":[{"id":"x"}],"links":7}}}}}'
  );
  for (const tab of ['anims', 'skills', 'maps', 'prefabs', 'sounds', 'changes', 'stats'])
    await ed.click('nav button[data-tab="' + tab + '"]');
  const after = await ed.evaluate(() => ({
    proto: 'hacked' in {} || 'hacked' in window,
    hp: data.classes.knight.hp,
    steps: data.sword.styles.blade.steps.length,
    sheet: anims['player.knight.idle'].sheet,
    maps: Object.keys(maps).sort().join(),
    prefabs: Object.keys(prefabs).length === Object.keys(WT_PREFABS_DEFAULT).length,
    files: sdata.sounds.swing.files.every(f => f.startsWith('sounds/')) && !myFiles.swing,
    master: sdata.mix.master,
  }));
  check(
    !errors.length &&
      /left out/.test(said) &&
      !after.proto &&
      after.hp === D.classes.knight.hp &&
      after.steps === D.sword.styles.blade.steps.length &&
      after.sheet === '' &&
      after.maps === Object.keys(M).sort().join() &&
      after.prefabs &&
      after.files &&
      after.master === 2,
    'a hostile file cannot run code, reach a website or break the data ' + JSON.stringify({ errors, after })
  );
  // boxes: nothing that doesn't fit is taken
  const typed = await ed.evaluate(async () => {
    openTab('stats');
    statsFilter = 'classes';
    build();
    const out = [];
    const f = [...document.querySelectorAll('#forms .f')].find(x => x.querySelector('span').textContent === 'Hp'),
      i = f.querySelector('input'),
      was = data.classes.knight.hp;
    for (const v of ['', '-4', '0', '1e400']) {
      i.value = v;
      i.dispatchEvent(new Event('input'));
      out.push(data.classes.knight.hp === was);
      i.dispatchEvent(new Event('blur'));
      out.push(i.value === String(was));
    }
    return out.every(Boolean) && !document.body.textContent.includes('[object Object]');
  });
  check(typed, 'a stat box refuses values that do not fit and shows the last good one');
  // leaving with unsaved work asks first, and a full browser says so instead of losing it
  const asked = new Promise(ok => ed.once('dialog', d => (ok(d.type()), d.dismiss())));
  const full = await ed.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    data.classes.knight.hp = 77;
    setDirty(true);
    const ok = saveAll();
    Storage.prototype.setItem = real;
    return !ok && unsaved().includes('stats') && /out of space/.test(document.getElementById('toasts').textContent);
  });
  check(full, 'a full browser keeps the work unsaved and says so');
  await ed.click('h1');
  ed.reload({ timeout: 3000 }).catch(() => {});
  check(
    (await Promise.race([asked, new Promise(r => setTimeout(r, 3000))])) === 'beforeunload',
    'closing with unsaved work asks first'
  );
};
