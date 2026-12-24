// The Dev lab has to keep up with the game: every scene loads and runs, every enemy, item, class and weather can be
// put on screen, every game mode has a scene, and nothing in it touches the player's saves. Part of npm run smoke.
const { open } = require('./devlab-browser');

(async () => {
  const failures = [];
  let passed = 0;
  const check = (ok, what) => {
    if (ok) passed++;
    else failures.push(what);
    console.log((ok ? 'ok   ' : 'FAIL ') + what);
  };
  const lab = await open();
  const { page, errors } = lab;
  try {
    // a save and best scores that must still be there, unchanged, at the end
    await page.evaluate(() => {
      localStorage.setItem(CAMPAIGN_KEY, 'the player save');
      localStorage.setItem('wt-best', '7');
      localStorage.setItem('wt-best-wave', '7');
    });
    const scenes = await page.evaluate(() => window.WT_DEV.scenes());
    check(new Set(scenes.map(s => s.id)).size === scenes.length, scenes.length + ' scenes with unique ids');
    // every mode the game code switches on has a scene: add one to devScenes() (js/52-devlab.js) for a new mode
    const modes = new Set();
    for (const s of scenes) {
      const before = errors.length;
      const got = await page.evaluate(id => {
        try {
          window.WT_DEV.load(id);
          window.WT_DEV.step(0.5);
          window.__game.render();
          return { ...window.WT_DEV.state(), m: mode, story: !!story };
        } catch (e) {
          return { error: String(e.stack || e) };
        }
      }, s.id);
      modes.add(got.story ? 'campaign' : got.m);
      check(
        !got.error && got.state === 'play' && errors.length === before,
        'scene ' + s.id + ' ' + (got.error || errors.slice(before).join('; '))
      );
    }
    const menuModes = await page.evaluate(() =>
      [...document.querySelectorAll('#modes [data-mode]')].map(b => b.dataset.mode)
    );
    const covers = { story: 'campaign', campaign: 'campaign' };
    check(
      menuModes.length > 2 && menuModes.every(m => modes.has(covers[m] || m)),
      'every menu mode has a scene (' + menuModes.join(', ') + ')'
    );

    const all = await page.evaluate(() => {
      const D = window.WT_DEV,
        bad = { enemies: [], items: [], classes: [], weather: [] };
      D.load('arena', { god: true });
      for (const id of Object.keys(EN)) {
        D.clear();
        if (D.spawn(id, 1) !== 1) bad.enemies.push(id);
        D.step(0.5);
        window.__game.render();
      }
      D.clear();
      for (const id of Object.keys(IT).filter(k => typeof IT[k] === 'object')) {
        ctrl.inv = [];
        if (!D.give(id)) bad.items.push(id);
        window.__game.render();
      }
      for (const cid of CLASS_IDS) {
        if (!D.setClass(cid) || ctrl.cid !== cid) bad.classes.push(cid);
        D.step(0.1);
        window.__game.render();
      }
      for (const w of WEATHER_TYPES) {
        D.load('arena', { weather: w });
        if (weather.type !== w) bad.weather.push(w);
      }
      return bad;
    });
    for (const [what, list] of Object.entries(all)) check(!list.length, 'every one of the ' + what + ' works ' + list);

    // enemies with a drawn sprite (js/59-foeart.js): every pose paints something, and a killed one falls over
    const art = await page.evaluate(() => {
      const bad = [];
      for (const type of Object.keys(FoeArt.looks)) {
        if (!EN[type]) bad.push(type + ' is not an enemy');
        for (const act of ['idle', 'walk', 'wind', 'strike', 'rec', 'block', 'hurt'])
          for (const dir of ['left', 'right', 'over', 'thrust'])
            for (const back of [false, true]) {
              const f = FoeArt.frame(type, EN[type].color, back, act, 0, dir, 0, back);
              if (f.image.width < 20 || f.image.height < 40) bad.push([type, act, dir, back].join(' '));
            }
        window.WT_DEV.load('arena', { god: true });
        window.WT_DEV.spawn(type, 1);
        window.__game.render();
        damage(ents[0], 1e6, ctrl);
        if (!fx.some(f => f.kind === 'foefall')) bad.push(type + ' does not fall');
        window.__game.render();
      }
      return bad;
    });
    check(!art.length, 'every enemy sprite paints and falls ' + art);

    const tools = await page.evaluate(() => {
      const D = window.WT_DEV;
      D.load('arena');
      D.spawn('brute', 1, true);
      const e = ents[0],
        at = [e.x, e.y];
      const hp = ctrl.hp;
      for (let i = 0; i < 40; i++) damage(e, 25, ctrl, { kb: 4 });
      D.step(2);
      const s = D.state();
      const still = Math.hypot(e.x - at[0], e.y - at[1]) < 0.5 && ctrl.hp === hp && e.hp > 0 && ents.length === 1;
      D.god(true);
      damage(ctrl, 9999, e);
      const god = ctrl.hp > 0;
      D.load('gym', { level: 10, time: 'night' });
      D.open(true);
      const panel = !document.getElementById('devPanel').hidden;
      D.open(false);
      return {
        still,
        meter: s.damage.hits === 40 && s.damage.kills.length > 0,
        god,
        opts: ctrl.level === 10 && D.state().night,
        panel,
        link: D.link().includes('dev=gym') && D.link().includes('level=10'),
      };
    });
    check(
      Object.values(tools).every(Boolean),
      'dummies, damage meter, god mode, options, panel ' + JSON.stringify(tools)
    );

    await page.keyboard.press('F4');
    check(await page.locator('#devPanel').isVisible(), 'F4 opens the panel');
    await page.selectOption('#devSceneSel', 'floor-3');
    await page.click('#devLoadBtn');
    check((await page.evaluate(() => window.WT_DEV.state().depth)) === 3, 'the panel loads a scene');

    // dying in a campaign scene starts it again
    await page.evaluate(() => {
      window.WT_DEV.load('venture-chest');
      damage(ctrl, 1e9, ctrl);
    });
    await page.waitForFunction(() => window.WT_DEV.state().state === 'play', null, { timeout: 8000 });
    check((await page.evaluate(() => window.WT_DEV.state().scene)) === 'venture-chest', 'death restarts the scene');

    const kept = await page.evaluate(() => {
      showMenu();
      return [CAMPAIGN_KEY, 'wt-best', 'wt-best-wave'].map(k => localStorage.getItem(k)).join();
    });
    check(kept === 'the player save,7,7', 'the save and best scores are untouched (' + kept + ')');
    check(await page.locator('#devlab').isHidden({ timeout: 1000 }), 'no dev panel on the menu');

    await page.goto(lab.base + 'index.html?dev=village-burned&class=ranger&level=5&noaudio=1');
    await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 30000 });
    const s = await page.evaluate(() => window.WT_DEV.state());
    check(
      s.scene === 'village-burned' && s.party[0].cls === 'ranger' && s.party[0].level === 5,
      'a ?dev= link opens its scene'
    );
    check(!errors.length, 'no page errors ' + errors.slice(0, 3).join('; '));
  } finally {
    await lab.close();
  }
  console.log(`${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
