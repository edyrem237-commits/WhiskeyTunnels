// Rebuild a player's export (js/51-report.js): node tools/clone-export.js <export.json> [screenshot.png]
// Puts their browser storage back, loads the campaign save or starts the same mode with their party, moves the party to
// where it stood, prints what the export says and takes a screenshot. Venture and dungeon maps are random, so those
// come back as a new map; the export's own map picture (now.map) shows the one they had.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

(async () => {
  const [file, shot = path.join(os.tmpdir(), 'wt-clone.png')] = process.argv.slice(2);
  if (!file) throw new Error('usage: node tools/clone-export.js <export.json> [screenshot.png]');
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  console.log('Made ' + report.madeAt + ' on build ' + report.build);
  console.log((report.summary || []).join('\n'));
  for (const e of report.errors || []) console.log('ERROR x' + e.times + ' (' + e.build + '): ' + e.error);
  const server = http.createServer((req, res) => {
    const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  const browser = await chromium.launch();
  const size = report.window || [1280, 720];
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  page.on('pageerror', e => console.log('PAGE ERROR ' + e.message));
  await page.addInitScript(r => {
    if (sessionStorage.getItem('cloned')) return;
    sessionStorage.setItem('cloned', '1');
    const all = { ...r.browserStorage };
    if (r.campaignSave) all['wt.campaign.v1'] = r.campaignSave;
    for (const [k, v] of Object.entries(all)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }, report);
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForFunction('typeof state !== "undefined" && state === "menu"');
  // The game's names are page globals, so this runs as page code.
  const result = await page.evaluate(`(now => {
    const campaign = !now || (now.mode === 'dungeon' && !!now.story);
    if (campaign) {
      if (!loadCampaign()) return 'no usable campaign save: ' + (now ? now.place : 'menu only');
    } else {
      mode = now.mode;
      partySize = now.party.length;
      now.party.forEach((m, i) => Object.assign(partySlots[i], pickKeys(m, MEMBER_SAVED)));
      startRun();
      if (now.depth > 0 && now.mode === 'dungeon') { depth = now.depth; enterFloor(); }
      now.party.forEach((m, i) => {
        if (party[i]) Object.assign(party[i], pickKeys(m, MEMBER_SAVED), { c: Object.assign(party[i].c, m.c) });
      });
      res = Object.assign(res, now.resources);
      coins = now.coins;
      if (wavesMode()) wave = now.wave;
      dayTime = now.dayTime;
    }
    document.getElementById('menu').style.display = 'none';
    const samePlace = now && (campaign ? now.depth === 0 && !now.story.inside : now.mode !== 'dungeon');
    if (samePlace)
      now.party.forEach((m, i) => party[i] && Object.assign(party[i], { x: m.x, y: m.y, z: m.z, hp: m.hp }));
    return samePlace ? 'rebuilt where they stood' : 'rebuilt; new map (see now.map for theirs): ' + (now ? now.place : '');
  })(${JSON.stringify(report.now)})`);
  console.log(result);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot });
  console.log('screenshot: ' + shot);
  await browser.close();
  server.close();
})();
