// Serves the repo and opens the game in headless Chromium, paused, for tools/dev.js and tools/test-devlab.js.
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

async function open(viewport = { width: 1280, height: 800 }) {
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
  const base = 'http://127.0.0.1:' + /** @type {any} */ (server.address()).port + '/';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.WT_DEV && window.WT_DEV.load, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
  });
  return {
    base,
    page,
    errors,
    async close() {
      await browser.close();
      server.close();
    },
  };
}
module.exports = { open };
