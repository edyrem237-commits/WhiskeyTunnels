// Preview screenshots: npm run capture:fantasy-maps  (or node tools/capture-fantasy-maps.js)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const outDir = process.env.FANTASY_SHOTS_DIR || '/opt/cursor/artifacts';
const CAM_BIAS = {
  'salt-mirror-cistern': [1, 0],
  'basalt-tideway': [7, 0],
  'mountain-ravine': [1, 1],
};
const MAPS = [
  ['salt-mirror-cistern', 'map-1-salt-mirror-cistern.png', 420],
  ['basalt-tideway', 'map-2-basalt-tideway.png', 380],
  ['sunken-root-sanctum', 'map-3-sunken-root-sanctum.png', 520],
  ['astrolabe-mesa', 'map-4-astrolabe-mesa.png', 1200],
  ['ashen-springs', 'map-5-ashen-springs.png', 440],
  ['mountain-ravine', 'map-6-mountain-ravine.png', 300],
];
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function serve() {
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
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch();
  const port = server.address().port;
  const errors = [];

  for (const [stage, file, dayT] of MAPS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errors.push(stage + ': ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(stage + ': ' + m.text());
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?stage=${stage}&noaudio=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 25000 });
    await page.evaluate(dayTimeSet => {
      const g = window.__game;
      g.paused = false;
      time = 14;
      dayTime = dayTimeSet;
      weather.type = 'sunny';
      weather.timer = 1e9;
      weather.wet = 0;
      if (typeof snapWeatherFx === 'function') snapWeatherFx();
      wave = 1;
      wphase = 'fight';
      wT = 30;
      const zx = g.zSpawns[0] || [Math.floor(g.ctrl.x), Math.floor(g.ctrl.y) + 8];
      g.spawnEnemy('zombie', zx[0] + 0.5, zx[1] + 0.5);
      g.spawnEnemy('zombie', g.ctrl.x + 9, g.ctrl.y - 7);
      g.spawnEnemy('zombie', g.ctrl.x - 11, g.ctrl.y + 5);
      for (const m of g.party) {
        m.face = Math.atan2(6, 8);
        m.bob = 0;
      }
      faceTarget = g.party[0].face;
    }, dayT);
    const bias = CAM_BIAS[stage] || [2, 1];
    await page.evaluate(b => {
      const g = window.__game;
      camX = g.ctrl.x + b[0];
      camY = g.ctrl.y + b[1];
      computeVis();
    }, bias);
    await page.waitForTimeout(400);
    for (let i = 0; i < 8; i++) {
      await page.evaluate(() => window.__game.update(0.05));
      await page.waitForTimeout(40);
    }
    await page.evaluate(() => {
      window.__game.paused = true;
      window.__game.render();
    });
    const out = path.join(outDir, file);
    await page.screenshot({ path: out, type: 'png' });
    console.log('wrote', out);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(`http://127.0.0.1:${port}/index.html?noaudio=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof buildMenu === 'function' && document.getElementById('wavesMapList'), null, {
      timeout: 25000,
    });
    await page.evaluate(() => {
      mode = 'waves';
      storyPick = false;
      applyWavesMapChoice('mountain-ravine');
      menu.style.display = 'block';
      menuScreen('party');
      document.getElementById('setupTitle').textContent = 'Zombie Waves';
      buildMenu();
      state = 'menu';
    });
    await page.waitForTimeout(200);
    const out = path.join(outDir, 'zombies-map-selector.png');
    await page.screenshot({ path: out, type: 'png' });
    console.log('wrote', out);
    await page.close();
  }

  await browser.close();
  server.close();
  if (errors.length) {
    console.error('Errors during capture:\n' + errors.join('\n'));
    process.exit(1);
  }
})();
