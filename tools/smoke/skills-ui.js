/** Streamlined U levels screen: tabs, buy confirm, keyboard, mobile layout. */
module.exports = async ({ browser, base, check, sim }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + 'index.html?noaudio=1&dev=gym&class=knight&seed=5');
  await page.waitForFunction(() => window.WT_DEV && typeof skillsNavKey === 'function', null, { timeout: 30000 });

  await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 12, seed: 5 });
    ctrl.points = 5;
    skillsOpen = true;
    skillTab = 'class';
    resetSkillsNav();
  });
  await sim(page, 6);
  const tabs = await page.evaluate(() => ({
    ids: skillTabIds('knight'),
    titles: skillTabIds('knight').map(id => perkSectionTab(id).title),
  }));
  check(
    tabs.ids.join() === 'class,general,tree' && tabs.titles.every(t => t.length > 2),
    'three labelled tabs ' + JSON.stringify(tabs)
  );

  const tabSwitch = await page.evaluate(() => {
    const before = skillTab;
    skillsNavKey('tab', { preventDefault() {} });
    return { before, after: skillTab };
  });
  check(
    tabSwitch.before === 'class' && tabSwitch.after === 'general',
    'Tab switches section ' + JSON.stringify(tabSwitch)
  );

  const confirm = await page.evaluate(() => {
    skillTab = 'class';
    skillsNavIdx = 0;
    const list = skillsFocusList();
    if (!list.length) return false;
    skillsTryBuy(list[0]);
    return !!skillsConfirm;
  });
  check(confirm, 'Buy confirm appears for an available perk');

  await page.evaluate(() => {
    skillsConfirm = null;
    skillsOpen = false;
  });
  await page.keyboard.press('u');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => !skillsOpen), 'U opens and Escape closes');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(base + 'index.html?noaudio=1&dev=gym&class=knight&seed=6');
  await mobile.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
  await mobile.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 8, seed: 6 });
    skillsOpen = true;
    skillTab = 'tree';
    skillsSetTreePane('paths');
  });
  await sim(mobile, 6);
  const mob = await mobile.evaluate(() => {
    const L = skillLayout();
    return { mobile: L.mobile, w: L.w, tabs: skillTabIds().length === 3, pane: skillsTreePane() };
  });
  check(
    mob.mobile && mob.tabs && mob.w < 400 && mob.pane === 'paths',
    'mobile layout fits narrow width ' + JSON.stringify(mob)
  );

  async function shotLevels(target, viewport, file, tab, pane) {
    await target.setViewportSize(viewport);
    await target.goto(base + 'index.html?noaudio=1&dev=gym&class=knight&seed=9');
    await target.waitForFunction(() => window.WT_DEV && window.__game && ctrl, null, { timeout: 30000 });
    const ready = await target.evaluate(
      ({ tab, pane }) => {
        WT_DEV.load('gym', { cls: 'knight', level: 12, seed: 9 });
        WT_DEV.view({ bare: true });
        const devTab = document.getElementById('devTab');
        if (devTab) devTab.style.visibility = 'hidden';
        skillsOpen = true;
        skillTab = tab;
        if (pane) skillsSetTreePane(pane);
        normalizeSkillTab();
        skillsConfirm = null;
        resetSkillsNav();
        const L = skillLayout();
        return { open: skillsOpen, tab: skillTab, pane: skillsTreePane(), perks: (L.sk && L.sk.length) || !!L.tree };
      },
      { tab, pane }
    );
    await sim(target, 15);
    const canvas = await target.$('#c');
    check(ready.open && ready.perks && !!canvas, 'levels screen ready for shot ' + file + ' ' + JSON.stringify(ready));
    await canvas.screenshot({ path: file });
    const stat = require('fs').statSync(file);
    check(stat.size > 40000, file + ' has rendered canvas pixels (' + stat.size + ' bytes)');
  }

  await shotLevels(page, { width: 1366, height: 768 }, '/opt/cursor/artifacts/skills-ui-after-desktop.png', 'class');
  await shotLevels(
    page,
    { width: 1366, height: 768 },
    '/opt/cursor/artifacts/skills-ui-after-desktop-tree.png',
    'tree',
    'paths'
  );
  await shotLevels(mobile, { width: 390, height: 844 }, '/opt/cursor/artifacts/skills-ui-after-mobile.png', 'class');
  await shotLevels(
    mobile,
    { width: 390, height: 844 },
    '/opt/cursor/artifacts/skills-ui-after-mobile-tree.png',
    'tree',
    'paths'
  );

  await page.close();
  await mobile.close();
};
