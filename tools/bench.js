// Repeatable performance benchmark: npm run bench
// Serves the repo, starts Zombie waves on a fixed seed in headless Chromium, places zombies around the player and
// times update() and render() for fixed scenes (zombie count x weather). Render time waits for the canvas to finish
// drawing (perfFlush), so it includes the pixel work that the plain F3 numbers miss.
//
//   npm run bench                         all scenes, results table, JSON written to <tmp>/wt-bench.json
//   npm run bench -- --out file.json      write the JSON somewhere else
//   npm run bench -- --compare old.json   also compare with an earlier run; exits 1 if a scene got 20% (and 1 ms) slower
//   npm run bench -- --quick              fewer scenes and frames (a quick look while working)
//   npm run bench -- --size 2560x1440     another viewport (default 1600x900)
//
// Headless Chromium here usually has no GPU, so absolute numbers are pessimistic; compare runs on the same machine.
// Needs Playwright with Chromium (npm i --no-save playwright), the same as npm run smoke.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const quick = args.includes('--quick');
const out = arg('--out', process.env.WT_BENCH_OUT || path.join(os.tmpdir(), 'wt-bench.json'));
const compare = arg('--compare', null);
const [VW, VH] = arg('--size', '1600x900').split('x').map(Number);
const ZOMBIES = quick ? [0, 1500] : [0, 300, 1500, 3000];
const WEATHER = quick ? ['sunny', 'thunder'] : ['sunny', 'rainy', 'thunder', 'windy'];
// scenes: every zombie count x every weather, with the zombies crowded within 20 tiles of the player, plus one
// wave-like scene where 3000 zombies stand where waves spawn them (mostly far off screen)
const SCENES = [];
for (const nz of ZOMBIES) for (const w of WEATHER) SCENES.push({ nz, w, spread: false });
if (!quick) SCENES.push({ nz: 3000, w: 'sunny', spread: true });
const FRAMES = quick ? 60 : 150;
const SLOWER = 1.2;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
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
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // same visual randomness every run (weather particles use Math.random)
  await page.addInitScript(() => {
    let s = 12345;
    Math.random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  });
  await page.goto(base + 'index.html?stage=devtest', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.setMode('waves');
    g.startRun();
    g.buildWaves(133742);
    g.setDayTime(90);
  });
  const results = [];
  for (const { nz, w, spread } of SCENES) {
    {
      const r = await page.evaluate(
        ([nz, w, spread, frames]) => {
          const g = window.__game;
          // fresh scene: zombies in a 40x40 tile square around the player, fixed positions
          // (spread: left where the wave spawner put them)
          ents.length = 0;
          let s = 777;
          const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
          for (let i = 0; i < nz; i++) {
            spawnZombieEdge();
            if (spread) continue;
            const e = ents[ents.length - 1];
            e.x = g.ctrl.x + (rnd() - 0.5) * 40;
            e.y = g.ctrl.y + (rnd() - 0.5) * 40;
          }
          g.setWeather(w);
          const keepAlive = () => {
            for (const m of g.party) m.hp = m.maxhp;
          };
          for (let i = 0; i < 20; i++) {
            g.update(1 / 60);
            keepAlive();
            g.render();
          }
          const U = [],
            R = [];
          for (let i = 0; i < frames; i++) {
            const t0 = performance.now();
            g.update(1 / 60);
            const t1 = performance.now();
            g.render();
            perfFlush();
            R.push(performance.now() - t1);
            U.push(t1 - t0);
            keepAlive();
            if (g.state !== 'play') throw new Error('run ended during the benchmark: ' + g.state);
          }
          const st = a => {
            a.sort((x, y) => x - y);
            return { med: +a[a.length >> 1].toFixed(2), p95: +a[Math.floor(a.length * 0.95)].toFixed(2) };
          };
          const u = st(U),
            rr = st(R);
          return {
            scene: nz + ' zombies, ' + w + (spread ? ', spread' : ''),
            zombies: nz,
            weather: w,
            update: u,
            render: rr,
          };
        },
        [nz, w, spread, FRAMES]
      );
      r.total = +(r.update.med + r.render.med).toFixed(2);
      results.push(r);
      console.log(
        r.scene.padEnd(30) +
          ' update ' +
          String(r.update.med).padStart(6) +
          ' ms  render ' +
          String(r.render.med).padStart(6) +
          ' ms  total ' +
          String(r.total).padStart(6) +
          ' ms  (p95 ' +
          r.update.p95 +
          ' / ' +
          r.render.p95 +
          ')'
      );
    }
  }
  await browser.close();
  server.close();
  fs.writeFileSync(out, JSON.stringify({ size: VW + 'x' + VH, frames: FRAMES, results }, null, 2));
  console.log('written ' + out);
  let bad = errors.length;
  for (const e of errors) console.log('FAIL page error: ' + e);
  if (compare) {
    const old = JSON.parse(fs.readFileSync(compare, 'utf8'));
    console.log('\ncompared with ' + compare);
    for (const r of results) {
      const o = (old.results || []).find(x => x.scene === r.scene);
      if (!o) continue;
      const ratio = r.total / Math.max(0.5, o.total);
      const tag = ratio > SLOWER && r.total - o.total > 1 ? 'SLOWER' : ratio < 1 / SLOWER ? 'faster' : 'same';
      if (tag === 'SLOWER') bad++;
      console.log(r.scene.padEnd(30) + ' ' + o.total + ' -> ' + r.total + ' ms  ' + tag);
    }
  }
  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
