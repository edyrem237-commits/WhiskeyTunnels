/** Capture skills screen before/after shots for PR artifacts. */
module.exports = async ({ browser, base, check }) => {
  const shot = async (page, path, fn) => {
    await fn();
    await page.screenshot({ path });
  };
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desktop.goto(base + 'index.html?stage=devtest&noaudio=1');
  await desktop.waitForFunction(() => window.WT_DEV && typeof drawSkills === 'function', null, { timeout: 30000 });
  await shot(desktop, '/opt/cursor/artifacts/skills-ui-before-desktop-class.png', async () => {
    await desktop.evaluate(() => {
      WT_DEV.load('gym', { cls: 'knight', level: 10, seed: 1 });
      window.__game.paused = true;
      skillsOpen = true;
      skillTab = 'class';
      if (typeof resetSkillsNav === 'function') resetSkillsNav();
    });
  });
  await shot(desktop, '/opt/cursor/artifacts/skills-ui-before-desktop-paths.png', async () => {
    await desktop.evaluate(() => {
      skillTab = 'paths';
      if (typeof skillsSetTreePane === 'function') skillsSetTreePane('paths');
      else skillTab = 'tree';
    });
  });
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(base + 'index.html?stage=devtest&noaudio=1');
  await mobile.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
  await shot(mobile, '/opt/cursor/artifacts/skills-ui-before-mobile-class.png', async () => {
    await mobile.evaluate(() => {
      WT_DEV.load('gym', { cls: 'knight', level: 8, seed: 2 });
      window.__game.paused = true;
      skillsOpen = true;
      skillTab = 'class';
    });
  });
  await mobile.close();
  check(true, 'captured skills UI reference shots');
};
