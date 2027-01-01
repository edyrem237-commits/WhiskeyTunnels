/** Codex catalogue: filters, preset DPS, and the Levels-screen card. */
const path = require('path');

module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'codex');
  await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.WT_ATTACK_DATA && typeof openCodex === 'function');

  check(await page.locator('#codexButton').isVisible(), 'the main menu has a Codex button');
  await page.click('#codexButton');
  await page.waitForSelector('#codex[open]');
  const home = await page.evaluate(() => {
    const list = [...document.querySelectorAll('#codexList li')];
    const dps = document.querySelector('.codex-dps');
    const presets = [...document.querySelectorAll('.codex-presets button')].map(b => b.textContent.trim());
    return {
      open: document.getElementById('codex').open,
      section: document.querySelector('#codexSections button[aria-selected="true"]').textContent.trim(),
      n: list.length,
      first: list[0] && list[0].querySelector('strong').textContent,
      presets,
      dps: dps && dps.getAttribute('data-preset'),
    };
  });
  check(
    home.open &&
      home.section === 'Melee' &&
      home.n > 8 &&
      home.n < 40 &&
      home.first === 'Rage' &&
      home.presets.join() === 'Line,Cluster,Ring,Wedge',
    'Codex opens from the menu with dummy presets ' + JSON.stringify(home)
  );
  const kit = await page.evaluate(() => {
    const swords = document.querySelector('#codexList li[data-id="family:melee:blade"]');
    if (swords) swords.click();
    const tier = /** @type {HTMLSelectElement} */ (document.getElementById('codexTier'));
    const names = tier ? [...tier.options].map(o => o.textContent.trim()) : [];
    const lv = [...document.querySelectorAll('.codex-lv button')].map(b => b.textContent.trim());
    const steps = [...document.querySelectorAll('.codex-steps button')].map(b => b.textContent.trim());
    const sliderHidden = !!(
      document.getElementById('codexLevelLabel') && document.getElementById('codexLevelLabel').hidden
    );
    const head = document.querySelector('.codex-headline');
    const dpsText = document.querySelector('.codex-dps') && document.querySelector('.codex-dps').textContent;
    const dpsNums = [...document.querySelectorAll('.codex-dps b')]
      .map(b => b.textContent.trim())
      .filter(n => n !== 'Burst' && n !== 'Sustained');
    return {
      title: document.querySelector('#codexCard h3') && document.querySelector('#codexCard h3').textContent,
      names,
      lv,
      steps,
      sliderHidden,
      dps: dpsText,
      dpsNums,
      single:
        head &&
        head.querySelector('[data-kind="single"] b') &&
        head.querySelector('[data-kind="single"] b').textContent,
      aoe: head && head.querySelector('[data-kind="aoe"] b') && head.querySelector('[data-kind="aoe"] b').textContent,
      aoeLab:
        head &&
        head.querySelector('[data-kind="aoe"] small') &&
        head.querySelector('[data-kind="aoe"] small').textContent,
      dpsFmt: dpsNums.length > 0 && dpsNums.every(n => n === 'unknown' || /^[\d.,]+k?$|^\d+\.\d+M$/.test(n)),
      capped: dpsText && /capped at/.test(dpsText),
      shown: document.querySelector('.codex-meta') && document.querySelector('.codex-meta').textContent,
      onscreenLab:
        document.querySelector('.codex-onscreen-lab') && document.querySelector('.codex-onscreen-lab').textContent,
    };
  });
  check(
    kit.title === 'Swords' &&
      kit.names[0] === 'Iron sword' &&
      kit.names.includes('Steel sword') &&
      kit.lv.join() === 'Lvl 1,Lvl 8,Lvl 15,Lvl 20' &&
      kit.steps.length >= 3 &&
      kit.sliderHidden &&
      kit.single &&
      kit.aoe &&
      kit.dpsFmt &&
      kit.single !== kit.aoe &&
      /Cluster/.test(kit.aoeLab) &&
      /capped at/.test(kit.aoeLab) &&
      kit.capped &&
      /On-screen/.test(kit.shown) &&
      /On-screen · Lvl/.test(kit.onscreenLab) &&
      !/power-tier/.test(kit.shown),
    'Melee Swords box has tier names, combo steps, Lvl 1/8/15/20 and headline DPS ' + JSON.stringify(kit)
  );
  await page.screenshot({ path: path.join(shots, 'codex-melee.png') });

  const steel = await page.evaluate(() => {
    const tier = /** @type {HTMLSelectElement} */ (document.getElementById('codexTier'));
    const before = document.querySelector('.codex-dps') && document.querySelector('.codex-dps').textContent;
    const shown = document.querySelector('.codex-meta') && document.querySelector('.codex-meta').textContent;
    const opt = [...tier.options].find(o => o.textContent.trim() === 'Steel sword');
    if (opt) {
      tier.value = opt.value;
      tier.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return {
      after: document.querySelector('.codex-dps') && document.querySelector('.codex-dps').textContent,
      before,
      note: document.querySelector('#codexCard .note') && document.querySelector('#codexCard .note').textContent,
      shown,
      shownAfter: document.querySelector('.codex-meta') && document.querySelector('.codex-meta').textContent,
      value: tier && tier.value,
    };
  });
  check(
    steel.note.includes('Steel sword') && steel.after && steel.after !== steel.before,
    'switching the Swords tier updates the card ' + JSON.stringify(steel)
  );

  const lvl8 = await page.evaluate(() => {
    const head = b => {
      const el = document.querySelector('.codex-headline [data-kind="single"] b');
      return el && el.textContent;
    };
    const before = {
      meta: document.querySelector('.codex-meta') && document.querySelector('.codex-meta').textContent,
      dps: head(),
    };
    const btn = [...document.querySelectorAll('.codex-lv button')].find(b => b.getAttribute('data-level') === '8');
    if (btn) btn.click();
    return {
      before,
      single: head(),
      after: document.querySelector('.codex-meta') && document.querySelector('.codex-meta').textContent,
      pressed:
        document.querySelector('.codex-lv button[aria-pressed="true"]') &&
        document.querySelector('.codex-lv button[aria-pressed="true"]').textContent.trim(),
      lab: document.querySelector('.codex-onscreen-lab') && document.querySelector('.codex-onscreen-lab').textContent,
    };
  });
  check(
    lvl8.pressed === 'Lvl 8' &&
      /Lvl 8/.test(lvl8.lab) &&
      /On-screen hit · Lvl 8/.test(lvl8.after) &&
      lvl8.after !== lvl8.before.meta &&
      lvl8.single &&
      lvl8.single !== lvl8.before.dps,
    'character level Lvl 8 rescales on-screen DPS and hit numbers ' + JSON.stringify(lvl8)
  );

  const dungeon = await page.evaluate(() => {
    const single = () =>
      document.querySelector('.codex-headline [data-kind="single"] b') &&
      document.querySelector('.codex-headline [data-kind="single"] b').textContent;
    const before = single();
    const btn = document.getElementById('codexModeDungeon');
    if (btn) btn.click();
    return {
      before,
      after: single(),
      pressed:
        document.getElementById('codexModeDungeon') &&
        document.getElementById('codexModeDungeon').getAttribute('aria-pressed'),
      lab: document.querySelector('.codex-onscreen-lab') && document.querySelector('.codex-onscreen-lab').textContent,
    };
  });
  check(
    dungeon.pressed === 'true' && /Dungeons/.test(dungeon.lab) && dungeon.after && dungeon.after !== dungeon.before,
    'Dungeons mode rescales headline DPS ' + JSON.stringify(dungeon)
  );

  await page.fill('#codexSearch', 'Steel sword');
  const found = await page.evaluate(() => ({
    family:
      document.querySelector('#codexList li[aria-selected="true"] strong') &&
      document.querySelector('#codexList li[aria-selected="true"] strong').textContent,
    tier:
      document.getElementById('codexTier') &&
      document.getElementById('codexTier').selectedOptions[0] &&
      document.getElementById('codexTier').selectedOptions[0].textContent.trim(),
  }));
  check(
    found.family === 'Swords' && found.tier === 'Steel sword',
    'searching a tier name opens its family box with that tier ' + JSON.stringify(found)
  );
  await page.fill('#codexSearch', '');

  await page.selectOption('#codexClass', 'barbarian');
  const barb = await page.evaluate(() =>
    [...document.querySelectorAll('#codexList li strong')].map(e => e.textContent)
  );
  check(
    barb.includes('Greataxes') && !barb.includes('Swords') && barb.includes('Rage'),
    'class filter keeps Greataxes and Rage, drops Swords ' + JSON.stringify(barb)
  );
  await page.selectOption('#codexClass', '');

  await page.getByRole('tab', { name: 'Ranged' }).click();
  const ranged = await page.evaluate(() => {
    const bows = document.querySelector('#codexList li[data-id="family:ranged:bow"]');
    if (bows) bows.click();
    const tier = /** @type {HTMLSelectElement} */ (document.getElementById('codexTier'));
    const head = document.querySelector('.codex-headline');
    return {
      names: [...document.querySelectorAll('#codexList li strong')].map(e => e.textContent),
      title: document.querySelector('#codexCard h3') && document.querySelector('#codexCard h3').textContent,
      weapons: tier ? [...tier.options].map(o => o.textContent.trim()) : [],
      sliderHidden: !!(document.getElementById('codexLevelLabel') && document.getElementById('codexLevelLabel').hidden),
      single:
        head &&
        head.querySelector('[data-kind="single"] b') &&
        head.querySelector('[data-kind="single"] b').textContent,
    };
  });
  check(
    ranged.title === 'Bows' &&
      ranged.weapons[0] === 'Shortbow' &&
      ranged.weapons.includes('Yew longbow') &&
      ranged.sliderHidden &&
      ranged.single &&
      /^[\d.]+k?$|^\d+\.\d+M$/.test(ranged.single),
    'Ranged uses the same kit box for bows ' + JSON.stringify(ranged)
  );

  await page.getByRole('tab', { name: 'Melee' }).click();
  await page.click('#codexList li[data-id="family:melee:blade"]');
  await page.click('.codex-presets button[data-preset="ring"]');
  const ring = await page.evaluate(() => {
    const dps = document.querySelector('.codex-dps');
    const aoe = document.querySelector('.codex-headline [data-kind="aoe"] small');
    return {
      preset: dps && dps.getAttribute('data-preset'),
      text: dps && dps.textContent,
      aoe: aoe && aoe.textContent,
    };
  });
  check(
    ring.preset === 'ring' && ring.aoe && /Ring/.test(ring.aoe),
    'switching the dummy preset updates the card DPS ' + JSON.stringify(ring)
  );

  await page.getByRole('tab', { name: 'Magic' }).click();
  const magic = await page.evaluate(() => ({
    n: document.querySelectorAll('#codexList li').length,
    name: document.querySelector('#codexCard h3') && document.querySelector('#codexCard h3').textContent,
    section: document.querySelector('#codexSections button[aria-selected="true"]').textContent.trim(),
  }));
  const magicSlider = await page.evaluate(
    () => !(document.getElementById('codexLevelLabel') && document.getElementById('codexLevelLabel').hidden)
  );
  check(
    magic.section === 'Magic' && magic.n > 5 && magicSlider,
    'Magic section lists spells and keeps the 1–20 slider ' + JSON.stringify(magic)
  );
  await page.screenshot({ path: path.join(shots, 'codex-magic.png') });

  await page.selectOption('#codexClass', 'knight');
  await page.evaluate(() => {
    const el = /** @type {HTMLInputElement} */ (document.getElementById('codexLevel'));
    el.value = '3';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const locked = await page.evaluate(() => ({
    locked: document.querySelectorAll('#codexList li.locked').length,
    class: document.getElementById('codexClass').value,
    level: document.getElementById('codexLevel').value,
  }));
  check(locked.class === 'knight' && +locked.level === 3, 'class and level filters take ' + JSON.stringify(locked));

  await page.getByRole('tab', { name: 'Melee' }).click();
  await page.selectOption('#codexClass', '');
  await page.click('#codexList li[data-id="family:melee:blade"]');
  await page.click('#codexPreviewBtn');
  const preview = await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 700));
    return {
      on: typeof codexPreviewOn === 'function' && codexPreviewOn(),
      dummies: ents.filter(e => e.dummy).length,
      sandbox: !!sandbox,
      hud: !!(document.getElementById('codexPreviewHud') && !document.getElementById('codexPreviewHud').hidden),
    };
  });
  check(
    preview.on && preview.dummies >= 1 && preview.sandbox && preview.hud,
    'live preview loops the attack on dummies ' + JSON.stringify(preview)
  );
  await page.screenshot({ path: path.join(shots, 'codex-preview.png') });
  await page.keyboard.press('Escape');
  check(
    await page.evaluate(() => !codexPreviewOn() && document.getElementById('menu').style.display !== 'none'),
    'Escape closes the preview and returns to the menu'
  );

  await page.click('#codexButton');
  await page.waitForSelector('#codex[open]');
  await page.keyboard.press('Escape');
  check(!(await page.locator('#codex').isVisible()), 'Escape closes the Codex');

  await page.goto(base + 'index.html?dev=gym&class=mage&level=10&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play' && ctrl && ctrl.cid === 'mage');
  const card = await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'paths';
    const row = skillLayout().rows.find(r => r.kind === 'spell' && r.ref && r.ref.spell);
    if (row) skillsSel = row.id;
    const atk = row && attackForSkill(row);
    return {
      id: row && row.id,
      has: !!atk,
      name: atk && atk.name,
      dps: atk && atk.dummyDps && Object.keys(atk.dummyDps),
    };
  });
  check(
    card.has && card.dps && card.dps.includes('cluster'),
    'the Levels screen maps a spell to a Codex attack ' + JSON.stringify(card)
  );
  await page.screenshot({ path: path.join(shots, 'codex-skills.png') });
  await page.close();
};
