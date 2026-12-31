const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildSite, noteTitles } = require('../build-site');

/** The website as the deploy leaves it. */
module.exports = async ({ browser, check, watch, shots, root }) => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-site-')),
    home = path.join(site, 'next'),
    TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }; // prettier-ignore
  buildSite('public', root, site, 'aaaa1111');
  const notes = noteTitles(root);
  buildSite('home', root, home, 'bbbb2222', { notes: notes.slice(0, -2), date: '2026-12-26T12:00:00Z' });
  check(!fs.existsSync(path.join(site, 'editor.html')) && fs.existsSync(path.join(home, 'editor.html')), 'the editor is only at home'); // prettier-ignore
  const asked = [];
  const server = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    asked.push(url);
    if (url.endsWith('/')) url += 'index.html';
    const file = path.join(site, url);
    if (!file.startsWith(site) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port + '/',
    context = await browser.newContext({ viewport: { width: 1280, height: 800 } }),
    page = await context.newPage();
  watch(page, 'editions');
  // this test leaves pages while their last files still load, which cancels those requests: only other failures count
  page.removeAllListeners('requestfailed');
  page.on('requestfailed', r => {
    const why = r.failure().errorText;
    if (why !== 'net::ERR_ABORTED') check(false, `request failed: ${r.url()} ${why}`);
  });
  const ready = () => page.waitForFunction(() => window.__game && typeof touchFrame === 'function', null, { timeout: 30000 }); // prettier-ignore

  await page.goto(base + '?dev=gym&join=ABC123');
  await ready();
  const open = await page.evaluate(() => ({
    edition: WT_EDITION,
    search: location.search,
    menu: menu.style.display !== 'none',
    modes: [...modeButtons].map(b => b.getAttribute('data-mode')),
    shown: [...document.querySelectorAll('.menu-editor, #versionPhrase, #sEditor, #diffButton')].filter(e => e.getClientRects().length).length, // prettier-ignore
  }));
  check(open.edition === 'public' && open.menu && open.search === '?join=ABC123', 'it opens at once, without test links, and keeps invites'); // prettier-ignore
  check(open.modes.join() === 'dungeon,waves' && !open.shown, 'and leaves out what is home only: ' + open.modes); // prettier-ignore
  const lab = await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F4', bubbles: true }));
    const root = document.getElementById('devlab');
    return {
      wt: typeof window.WT_DEV,
      hidden: !root || root.hidden || !root.getClientRects().length,
      panel: !!(root && root.querySelector('#devPanel') && !root.querySelector('#devPanel').hidden),
    };
  });
  check(
    lab.wt === 'undefined' && lab.hidden && !lab.panel,
    'public has no Dev lab console, tab or F4 panel ' + JSON.stringify(lab)
  );
  await page.click('#codexButton');
  await page.waitForSelector('#codex[open]');
  await page.click('#codexPreviewBtn');
  const preview = await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 600));
    return {
      on: typeof codexPreviewOn === 'function' && codexPreviewOn(),
      dummies: ents.filter(e => e.dummy).length,
      sandbox: !!sandbox,
      wt: typeof window.WT_DEV,
    };
  });
  check(
    preview.on && preview.dummies > 0 && preview.sandbox && preview.wt === 'undefined',
    'public Codex preview runs on dummies without exposing the lab ' + JSON.stringify(preview)
  );
  await page.screenshot({ path: path.join(shots, 'editions-public-codex.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !codexPreviewOn() && document.getElementById('menu').style.display !== 'none');
  await page.click('#play');
  await page.screenshot({ path: path.join(shots, 'editions-public.png') });
  await page.evaluate(async () => {
    localStorage.setItem('wt-best-wave', '7');
    await WT_SND_DB._tx('readwrite', st => st.put([{ name: 'a.wav', type: 'audio/wav', data: new ArrayBuffer(4) }], 'x')); // prettier-ignore
    await navigator.serviceWorker.ready; // its offline copy, which covers the home folder too
  });

  // the lock. The real word isn't written down, so the test sets another
  asked.length = 0;
  const lock = path.join(home, 'js/edition.js'),
    code = fs.readFileSync(lock, 'utf8'),
    sesame = await page.evaluate(() => WT_fingerprint('sesame'));
  fs.writeFileSync(lock, code.replace(/WT_WORD ?= ?(["'])\w+\1/, `WT_WORD='${sesame}'`));
  await page.goto(base + 'next/');
  await page.waitForSelector('#wtGate input');
  await page.screenshot({ path: path.join(shots, 'editions-lock.png') });
  await page.locator('#wtGate input').pressSequentially('sesam');
  await page.waitForTimeout(500);
  const loaded = asked.filter(u => /\/js\/|\/data\//.test(u) && !/js\/(edition|boot)\.js$/.test(u));
  check(!loaded.length && !(await page.locator('#menu').isVisible()), 'home shows and loads nothing before the word ' + loaded.slice(0, 3)); // prettier-ignore
  await page.locator('#wtGate input').press('e');
  await ready();
  check(await page.locator('#menu').isVisible(), 'the word opens it');
  check(
    await page.evaluate(() => typeof window.WT_DEV === 'object' && !!window.WT_DEV.load),
    'home still exposes the Dev lab to scripts'
  );
  await page.screenshot({ path: path.join(shots, 'editions-home.png') });
  // the dialogue page, as the editor's button opens it: it has no boot.js, so it opens the lock itself
  await page.goto(base + 'next/editor.html');
  await page.click('a[href="dialogue.html"]');
  await page.waitForSelector('#scene textarea', { timeout: 15000 }).catch(() => {});
  check(await page.locator('#scene textarea').first().isVisible(), 'the dialogue page shows its lines at home');
  await page.fill('#search', 'CHURCH LESSONS');
  const hasLessons = (await page.locator('#list [data-key="code/CHURCH_LESSONS"]').count()) === 1;
  if (hasLessons) await page.click('#list [data-key="code/CHURCH_LESSONS"]');
  const lessonLines = hasLessons ? await page.$$eval('#scene textarea', list => list.map(t => t.value)) : [];
  check(
    hasLessons && lessonLines.length >= 4 && lessonLines.some(t => /Fire\./.test(t)),
    'the minified home dialogue page keeps code scenes intact: ' + lessonLines.length
  );
  await page.goto(base + 'next/');
  await ready();
  const kept = await page.evaluate(async () => ({ best: bestWave, sounds: Object.keys(await WT_SND_DB.all()), modes: modeButtons.length })); // prettier-ignore
  await page.click('#diffButton');
  const diff = await page.evaluate(() => ({
    button: diffButton.textContent,
    fresh: [...document.querySelectorAll('#diffNew strong')].map(e => e.textContent),
    kept: document.getElementById('diffKept').textContent,
    from: document.getElementById('diffFrom').textContent,
  }));
  await page.screenshot({ path: path.join(shots, 'editions-diff.png') });
  check(diff.button === '2 updates not public yet' && diff.fresh.join() === `2. ${notes.at(-1)},1. ${notes.at(-2)}` && diff.kept.includes('Campaign') && diff.from.includes('2026'), 'the home menu lists what the public game does not have ' + JSON.stringify(diff)); // prettier-ignore
  await page.keyboard.press('Escape');
  check(!(await page.locator('#editionDiff').isVisible()), 'Escape closes the list');
  check(kept.best === 7 && kept.sounds.join() === 'x' && kept.modes === 4, 'home starts with the saves from the main link ' + JSON.stringify(kept)); // prettier-ignore
  await page.evaluate(() => {
    localStorage.setItem('wt-best-wave', '30');
    return navigator.serviceWorker.ready;
  });
  await page.goto(base);
  await ready();
  check((await page.evaluate(() => bestWave)) === 7, 'after that, playing at home leaves the public saves alone');
  await page.goto(base + 'next/');
  await ready();
  check((await page.evaluate(() => bestWave)) === 30, 'home remembers the word and its own saves');
  const copies = await page.evaluate(() => caches.keys());
  check(copies.includes('wt-game-aaaa1111') && copies.includes('wt-home-bbbb2222'), 'each keeps its own offline copy ' + copies); // prettier-ignore
  await context.close();
  server.closeAllConnections();
  server.close();
  fs.rmSync(site, { recursive: true, force: true });
};
