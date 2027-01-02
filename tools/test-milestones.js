// Boot every public milestone (versions.json) to the main menu and into a
// short run, on the same local-server + lock the Windows launcher uses.
// Old builds that will not start are reported; history is not patched.
//   node tools/test-milestones.js
// Exit 1 only when versions.json is bad, the public build will not boot, or
// the Dev lab lock fails on a build that did boot.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { buildMap } = require('./versions-map');
const { ensureExtracted, serveDir } = require('./milestone-files');

const root = path.join(__dirname, '..');
const shots = path.join(root, 'milestone-shots');

function label(v) {
  return 'beta-' + v.beta + (v.public ? '-public' : '');
}

async function waitMenu(page, ms) {
  await page.waitForFunction(
    () => {
      const g = window.__game;
      if (g && (g.state === 'menu' || g.state === 'play')) return true;
      const play = document.getElementById('play');
      return !!(play && play.getClientRects().length);
    },
    null,
    { timeout: ms }
  );
}

async function startRun(page) {
  const play = page.locator('#play');
  if (await play.count()) await play.click();
  const dungeon = page.locator('#modes button[data-mode="dungeon"]');
  const waves = page.locator('#modes button[data-mode="waves"]');
  if (await dungeon.count()) await dungeon.click();
  else if (await waves.count()) await waves.click();
  else {
    const other = page.locator('#modes button').first();
    if (await other.count()) await other.click();
  }
  const go = page.locator('#go');
  if (await go.count()) {
    await go.click();
    // some builds ask to replace a save
    await page.waitForTimeout(200);
    if (await go.isVisible()) await go.click();
  }
  await page.waitForFunction(
    () => {
      const g = window.__game;
      if (g && g.state === 'play') return true;
      if (typeof state === 'string' && state === 'play') return true;
      const menu = document.getElementById('menu');
      return !!(menu && menu.style.display === 'none');
    },
    null,
    { timeout: 45000 }
  );
}

async function checkLock(page, base) {
  await page.goto(base + '?dev=gym&moment=boot&stage=devtest', { waitUntil: 'domcontentloaded' });
  await waitMenu(page, 60000);
  await page.waitForTimeout(800);
  await page.keyboard.press('F4');
  return page.evaluate(() => {
    const q = location.search;
    const panel = document.getElementById('devPanel');
    const lab = document.getElementById('devlab');
    return {
      search: q,
      wt: typeof window.WT_DEV,
      panel: !!(panel && !panel.hidden && panel.getClientRects().length),
      lab: !!(lab && !lab.hidden && lab.getClientRects().length),
    };
  });
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const map = buildMap(root);
  fs.writeFileSync(path.join(shots, 'versions.json'), JSON.stringify(map, null, 2) + '\n');
  const browser = await chromium.launch();
  const results = [];
  let failedPublic = false;
  let lockBroken = false;
  try {
    for (const v of map.versions) {
      const row = {
        beta: v.beta,
        sha: v.sha,
        title: v.title,
        public: !!v.public,
        menu: false,
        run: false,
        lock: false,
        error: '',
      };
      console.log('milestone Beta ' + v.beta + ' ' + v.sha.slice(0, 8) + ' ' + v.title);
      let server;
      try {
        const dir = ensureExtracted(v.sha);
        const served = await serveDir(dir);
        server = served.server;
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        page.setDefaultTimeout(60000);
        const errors = [];
        page.on('pageerror', e => errors.push(String(e.message || e)));
        await page.goto(served.base, { waitUntil: 'domcontentloaded' });
        await waitMenu(page, 90000);
        row.menu = true;
        await page.screenshot({ path: path.join(shots, label(v) + '-menu.png') });
        try {
          await startRun(page);
          row.run = true;
          await page.waitForTimeout(400);
          await page.screenshot({ path: path.join(shots, label(v) + '-run.png') });
        } catch (err) {
          row.error = 'run: ' + (err.message || err);
          await page.screenshot({ path: path.join(shots, label(v) + '-run-fail.png') }).catch(() => {});
        }
        const lock = await checkLock(page, served.base);
        const q = lock.search || '';
        row.lock =
          lock.wt !== 'object' &&
          !lock.panel &&
          !lock.lab &&
          !/[?&]dev=/.test(q) &&
          !/[?&]moment=/.test(q) &&
          !/[?&]stage=/.test(q);
        if (row.menu && !row.lock) {
          lockBroken = true;
          row.error = (row.error ? row.error + '; ' : '') + 'lock ' + JSON.stringify(lock);
        }
        if (errors.length) row.error = (row.error ? row.error + '; ' : '') + errors.slice(0, 3).join(' | ');
        await page.close();
      } catch (err) {
        row.error = String(err.message || err);
        console.log('  FAIL boot: ' + row.error);
      }
      if (server) server.close();
      if (v.public && (!row.menu || !row.run || !row.lock)) failedPublic = true;
      results.push(row);
      console.log('  menu=' + row.menu + ' run=' + row.run + ' lock=' + row.lock + (row.error ? ' ' + row.error : ''));
    }
  } finally {
    await browser.close();
  }
  const report = { public: map.public, results };
  fs.writeFileSync(path.join(shots, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('wrote ' + path.join(shots, 'report.json'));
  for (const r of results) {
    const mark = r.menu && r.run && r.lock ? 'ok' : r.public ? 'FAIL public' : 'report';
    console.log(mark + '  Beta ' + r.beta + (r.error ? '  ' + r.error : ''));
  }
  if (failedPublic || lockBroken) process.exit(1);
})().catch(e => {
  console.log('FAIL ' + (e.stack || e));
  process.exit(1);
});
