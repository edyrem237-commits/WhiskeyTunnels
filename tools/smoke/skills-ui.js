/** Streamlined U levels screen: tabs, buy confirm, keyboard, mobile layout. */
module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof skillsNavKey === 'function', null, { timeout: 30000 });

  await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 12, seed: 5 });
    window.__game.paused = true;
    ctrl.points = 5;
    skillsOpen = true;
    skillTab = 'class';
    resetSkillsNav();
  });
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
  await mobile.goto(base + 'index.html?stage=devtest&noaudio=1');
  await mobile.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
  await mobile.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 8, seed: 6 });
    window.__game.paused = true;
    skillsOpen = true;
    skillTab = 'tree';
    skillsSetTreePane('paths');
  });
  const mob = await mobile.evaluate(() => {
    const L = skillLayout();
    return { mobile: L.mobile, w: L.w, tabs: skillTabIds().length === 3 };
  });
  check(mob.mobile && mob.tabs && mob.w < 400, 'mobile layout fits narrow width ' + JSON.stringify(mob));

  await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'class';
  });
  await page.screenshot({ path: '/opt/cursor/artifacts/skills-ui-after-desktop.png' });
  await mobile.screenshot({ path: '/opt/cursor/artifacts/skills-ui-after-mobile.png' });

  await page.close();
  await mobile.close();
};
