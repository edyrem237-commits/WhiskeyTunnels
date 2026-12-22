// Deterministic dev-test gym bay screenshots: npm run capture:bays
// Boots index.html?stage=devtest in headless Chromium, pauses the loop, teleports to each bay with window.WT_DEV
// and saves screenshots to the OS temp folder (os.tmpdir()/whiskeytunnels-shots/bays/, override with BAY_SHOTS_DIR).
// The night bay is captured three ways: day, night without a torch, and night with a lit torch.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const outDir = process.env.BAY_SHOTS_DIR || path.join(os.tmpdir(), 'whiskeytunnels-shots', 'bays');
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?stage=devtest&noaudio=1', {
    waitUntil: 'networkidle',
  });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play' && window.WT_DEV, null, {
    timeout: 20000,
  });
  await page.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.startRun(); // restart from the fixed seed so nothing moved before the pause
    // Freeze enemies so every capture is identical run to run.
    for (const e of g.ents) Object.assign(e, { st: 'stun', t: 1e9 });
    // Pin animation clocks so repeated runs produce identical images.
    time = 0;
    weather.windPhase = 0;
    weather.flashT = 0;
    for (const m of g.party) {
      m.bob = 0;
      m.face = Math.PI / 2; // fixed facing
      m.sprT = 0;
      m.sprSt = 'idle';
    }
    faceTarget = Math.PI / 2;
    for (const m of g.party) {
      m.hp = m.maxhp;
      m.sta = maxSta(m);
      m.mana = m.c.mana;
      m.ink = m.c.ink;
    }
  });

  const shots = [];
  const shoot = async name => {
    await page.evaluate(() => {
      const g = window.__game;
      bannerT = 0; // hide the start banner so the time/weather badge is readable
      g.computeVis();
      g.render();
      g.render();
    });
    const file = path.join(outDir, name + '.png');
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const setup = (bay, time, torch, weather) =>
    page.evaluate(
      ([bay, time, torch, weather]) => {
        const g = window.__game;
        window.WT_DEV.tpBay(bay);
        window.WT_DEV.setTime(time);
        window.WT_DEV.setTorch(torch);
        window.WT_DEV.setWeather(weather || 'sunny');
        g.computeVis();
      },
      [bay, time, torch, weather]
    );

  // Overview from the original start area, then every bay by day.
  await page.evaluate(() => {
    window.WT_DEV.setTime(60);
    window.WT_DEV.setWeather('sunny');
  });
  await shoot('0-devtest-start');
  for (const bay of ['combat', 'biomes', 'elevation', 'building', 'plants', 'structures']) {
    await setup(bay, 60, false, 'sunny');
    await shoot(bay + '-day');
  }

  // Night bay: day vs night (no torch) vs night (torch lit)
  await setup('night', 60, false, 'sunny');
  await shoot('night-day');
  await setup('night', 420, false, 'sunny');
  await shoot('night-dark-notorch');
  await setup('night', 420, true, 'sunny');
  await shoot('night-dark-torch');

  // Night bay with a lit fire pit and no torch (nearby fire glow)
  await setup('night', 420, false, 'sunny');
  await page.evaluate(() => {
    const g = window.__game;
    const pits = (MAPS.devtest.bays.find(b => b.id === 'night') || {}).firePit || [];
    for (const [x, y] of pits) g.igniteTile(x, y, true);
    g.computeVis();
  });
  await shoot('night-dark-firepit');

  // Weather samples on the biomes bay
  for (const w of ['rainy', 'thunder', 'windy']) {
    await setup('biomes', 60, false, w);
    await shoot('biomes-' + w);
  }

  await browser.close();
  server.close();
  for (const f of shots) console.log('saved ' + f);
  if (errors.length) {
    console.log('page errors:\n' + errors.join('\n'));
    process.exit(1);
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
