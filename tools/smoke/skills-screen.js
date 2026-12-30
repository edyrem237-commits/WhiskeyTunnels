/** U opens class perks; Paths / Tree tabs; closing with U, Esc, Close, and outside click. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'skills screen');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });

  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('waves-1', { cls: 'knight', level: 10, seed: 3 });
    __game.paused = true;
    ctrl.treePts = 4;
    skillTab = 'tree';
    skillsOpen = false;
  });

  await page.keyboard.press('u');
  const waveOpen = await page.evaluate(() => ({
    open: skillsOpen,
    tab: skillTab,
    dotTree: typeof treeOpen === 'function' && treeOpen(),
    perks: skillLayout().sk.length > 0,
    pathsTab: skillTabIds().includes('tree'),
  }));
  check(
    waveOpen.open && waveOpen.tab === 'class' && !waveOpen.dotTree && waveOpen.perks && waveOpen.pathsTab,
    'U opens class perks in waves even with unspent tree points ' + JSON.stringify(waveOpen)
  );

  await page.keyboard.press('u');
  check(await page.evaluate(() => !skillsOpen), 'U toggles the skills screen closed');

  await page.keyboard.press('u');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => !skillsOpen), 'Escape closes the skills screen');

  await page.keyboard.press('u');
  const treeTab = await page.evaluate(() => {
    skillTab = 'tree';
    skillsSetTreePane('dots');
    return { dotTree: treeOpen(), tab: skillTab, pane: skillsTreePane() };
  });
  check(treeTab.dotTree && treeTab.tab === 'tree', 'Tree tab opens the dot skill tree ' + JSON.stringify(treeTab));

  const back = await page.evaluate(() => {
    // the Class paths button, where it is drawn over the dot tree
    const b = skillsPaneToggleLayout({ x: 8, y: 8, w: VW - 16 })[0];
    mouse.sx = b.x + b.w / 2;
    mouse.sy = b.y + b.h / 2;
    skillClick(0);
    const pane = skillsTreePane();
    skillsSetTreePane('dots');
    return pane;
  });
  check(back === 'paths', 'the Class paths button leads back from the dot tree ' + back);

  await page.keyboard.press('u');
  check(await page.evaluate(() => !skillsOpen), 'U closes the dot tree');

  const paths = await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'tree';
    skillsSetTreePane('paths');
    normalizeSkillTab();
    return {
      tab: skillTab,
      pane: skillsTreePane(),
      nodes: skillNodes().length,
      hasOath: skillNodes().some(n => n.node && n.node.id === 1),
    };
  });
  check(
    paths.tab === 'tree' && paths.pane === 'paths' && paths.hasOath,
    'Skill tree tab shows Knight paths ' + JSON.stringify(paths)
  );

  const closeBtn = await page.evaluate(() => {
    const L = skillLayout();
    const b = skillCloseBtn(L);
    mouse.sx = b.x + 20;
    mouse.sy = b.y + 14;
    skillClick(0);
    return skillsOpen;
  });
  check(!closeBtn, 'Close button dismisses the skills screen');

  await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'class';
  });
  const outside = await page.evaluate(() => {
    const panel = skillLayout();
    mouse.sx = panel.x - 8;
    mouse.sy = panel.y - 8;
    skillClick(2);
    return skillsOpen;
  });
  check(!outside, 'Right-click outside closes the skills screen');

  await page.close();
};
