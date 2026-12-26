// Serves the repo and opens the game in headless Chromium, paused, for tools/dev.js and the tests.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

/** Serve the repo on a free port. */
async function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url === '/' ? 'index.html' : url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  return { server, base: 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port + '/' };
}
/** Every new page and context of this browser shows the still main menu: the live fight there is not what is tested. */
function stillMenu(browser) {
  for (const make of ['newPage', 'newContext']) {
    const plain = browser[make].bind(browser);
    browser[make] = async o => {
      const made = await plain(o);
      await made.addInitScript(() => (window['WT_STILL_MENU'] = true));
      return made;
    };
  }
}
async function open(viewport = { width: 1280, height: 800 }) {
  const { server, base } = await serve();
  const browser = await chromium.launch();
  stillMenu(browser);
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  /** Load the page (again), paused, with everything ready. */
  const reload = async () => {
    await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
    await page.evaluate(() => {
      window.__game.paused = true;
    });
  };
  await reload();
  return {
    base,
    page,
    errors,
    reload,
    async close() {
      await browser.close();
      server.close();
    },
  };
}
/** `--shard 2/3` on the command line: the list's share for this process. */
function shard(list) {
  const at = process.argv.indexOf('--shard');
  if (at < 0) return list;
  const [i, n] = process.argv[at + 1].split('/').map(Number);
  return list.filter((_, k) => k % n === i - 1);
}
module.exports = { open, serve, stillMenu, shard };
