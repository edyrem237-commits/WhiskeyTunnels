const fs = require('fs');
const path = require('path');
const { buildMap, parseNotes } = require('../versions-map');
const { serveDir, skipFile } = require('../milestone-files');

module.exports = async ({ browser, check, watch, shots, root }) => {
  const release = JSON.parse(fs.readFileSync(path.join(root, 'release.json'), 'utf8'));
  const file = path.join(root, 'versions.json');
  check(fs.existsSync(file), 'versions.json is in the repo');
  const map = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(map.public && map.public.sha === release.public, 'versions.json public SHA matches release.json');
  check(Array.isArray(map.versions) && map.versions.length >= 2, 'versions.json lists milestones');
  const last = map.versions.at(-1);
  check(last && last.public && last.sha === release.public, 'the last row is the public build');
  const betas = map.versions.map(v => v.beta);
  const multiples = [];
  for (let n = 50; n <= map.public.beta; n += 50) multiples.push(n);
  if (!multiples.includes(map.public.beta)) multiples.push(map.public.beta);
  check(betas.join() === multiples.join(), 'milestones are every 50 plus public, not home-only: ' + betas);
  check(
    map.versions.every(v => v.sha && /^[0-9a-f]{40}$/.test(v.sha) && v.date && v.title),
    'each milestone has sha, date and title'
  );
  const notes = parseNotes(fs.readFileSync(path.join(root, 'js/17-menu.js'), 'utf8'));
  check(notes && notes.length >= map.public.beta, 'current versionNotes cover the public Beta');
  check(skipFile('roblox/game/default.project.json') && skipFile('tools/dev.js'), 'playable files skip roblox/ and tools/'); // prettier-ignore
  check(!skipFile('index.html') && !skipFile('js/17-menu.js'), 'and keep the game itself');

  // a full git walk needs history the check job may not have: only do it when asked
  if (process.env.WT_VERSIONS_WALK) {
    const fresh = buildMap(root);
    check(fresh.public.sha === map.public.sha && fresh.versions.length === map.versions.length, 'walking git history matches versions.json'); // prettier-ignore
  }

  const served = await serveDir(root);
  // one profile, two origins: isolation is the port, not a fresh browser profile
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  watch(page, 'launcher');
  await page.goto(served.base + '?dev=gym&moment=boot&stage=devtest');
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('F4');
  const lock = await page.evaluate(() => {
    const panel = document.getElementById('devPanel');
    const lab = document.getElementById('devlab');
    return {
      edition: typeof WT_EDITION === 'string' ? WT_EDITION : '',
      search: location.search,
      wt: typeof window.WT_DEV,
      panel: !!(panel && !panel.hidden && panel.getClientRects().length),
      lab: !!(lab && lab.getClientRects().length),
      modes: [...document.querySelectorAll('#modes button')].map(b => b.getAttribute('data-mode')),
    };
  });
  check(lock.edition === 'public', 'served builds are the public edition: ' + lock.edition);
  check(!/[?&](dev|moment|stage)=/.test(lock.search), 'test query links are stripped: ' + lock.search);
  check(lock.wt !== 'object' && !lock.panel && !lock.lab, 'F4 and WT_DEV stay closed ' + JSON.stringify(lock));
  await page.screenshot({ path: path.join(shots, 'launcher-lock.png') });

  await page.evaluate(() => localStorage.setItem('wt-launcher-probe', 'a'));
  const other = await serveDir(root);
  const page2 = await context.newPage();
  await page2.goto(other.base);
  await page2.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 30000 });
  const isolated = await page2.evaluate(() => localStorage.getItem('wt-launcher-probe'));
  check(isolated === null, 'a second origin does not see the first version’s saves');
  await page.close();
  await page2.close();
  await context.close();
  served.server.close();
  other.server.close();
};
