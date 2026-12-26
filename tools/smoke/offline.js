const http = require('http');
const fs = require('fs');
const path = require('path');
const { offlineFiles } = require('../offline-files');

/** The live site as the deploy leaves it (build id stamped, offline.json written), then the connection goes. */
module.exports = async ({ browser, check, root }) => {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }; // prettier-ignore
  let build = 'aaaa1111',
    broken = '';
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html',
      file = path.join(root, url);
    if (url === 'offline.json') return res.end(JSON.stringify(offlineFiles()));
    if (url === broken || !file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    const stamped = /^(index\.html|sw\.js|js\/boot\.js)$/.test(url);
    res.end(stamped ? fs.readFileSync(file, 'utf8').replaceAll('__BUILD__', build) : fs.readFileSync(file));
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port + '/',
    home = base + 'index.html?noattract=1';
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  let page = await context.newPage();
  const ready = () => page.waitForFunction(() => window.WT_DEV && typeof touchFrame === 'function', null, { timeout: 30000 }); // prettier-ignore
  await page.goto(home);
  await ready();
  const note = () => page.evaluate(() => document.getElementById('offlineNote').textContent);
  const saved = await page.waitForFunction(() => /^Saved/.test(document.getElementById('offlineNote').textContent), null, { timeout: 90000 }).then(() => true, () => false); // prettier-ignore
  check(saved, 'the menu says when the game is saved: ' + (await note()));
  await page.evaluate(() => localStorage.setItem('wt-offline-test', 'kept'));
  await page.close();

  // no internet
  await context.setOffline(true);
  server.closeAllConnections();
  page = await context.newPage();
  const failed = [];
  page.on('requestfailed', r => failed.push(r.url()));
  page.on('pageerror', e => failed.push(e.message));
  await page.goto(home);
  await ready();
  await page.evaluate(() => void window.WT_DEV.load('village-burned', {}));
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => ({ play: !!ctrl, build: WT_BUILD, save: localStorage.getItem('wt-offline-test') })); // prettier-ignore
  check(state.play && state.save === 'kept', 'it starts and plays with the connection off, with its saves');
  check(!failed.length, 'nothing it asked for was missing ' + failed.slice(0, 3));
  // any sound or picture it may ask for later
  const missing = await page.evaluate(async () => {
    const urls = JSON.stringify(window.WT_SOUNDS_DEFAULT).match(/sounds\/[^"]+\.(wav|mp3|ogg)/g) || [],
      out = [];
    for (const u of new Set(urls)) {
      const r = await fetch(u + '?v=' + WT_V, { headers: { range: 'bytes=0-1' } }).catch(() => null);
      if (!r || r.status !== 206 || (await r.arrayBuffer()).byteLength !== 2) out.push(u);
    }
    return out;
  });
  check(!missing.length, 'every sound file is there and can be read in pieces ' + missing);
  await page.close();

  // back online after a deploy: the new version shows at once, and an incomplete one never replaces the old copy
  await context.setOffline(false);
  build = 'bbbb2222';
  broken = 'data/village.json';
  page = await context.newPage();
  await page.goto(home);
  await page.waitForTimeout(1500);
  const names = () => page.evaluate(() => caches.keys());
  check((await names()).includes('wt-game-aaaa1111'), 'a download that fails keeps the old copy');
  broken = '';
  await page.goto(home);
  await ready();
  check((await page.evaluate(() => WT_BUILD)) === 'bbbb2222', 'online, the new version shows at once');
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
    const w = r.installing || r.waiting;
    if (w && w.state === 'installing') await new Promise(ok => w.addEventListener('statechange', ok, { once: true }));
  });
  await page.close();
  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(home);
  await ready();
  check((await page.evaluate(() => WT_BUILD)) === 'bbbb2222', 'and it is the one that plays offline from then on');
  await context.close();
  server.closeAllConnections();
  server.close();
};
