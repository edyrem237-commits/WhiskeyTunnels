// Loads each preview fantasy wave map via ?stage= and checks pathing + console errors.
const MAPS = [
  'salt-mirror-cistern',
  'basalt-tideway',
  'sunken-root-sanctum',
  'astrolabe-mesa',
  'ashen-springs',
  'mountain-ravine',
];

module.exports = async ({ browser, base, check, failures }) => {
  for (const id of MAPS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => failures.push(id + ' pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') failures.push(id + ' console: ' + m.text());
    });
    await page.goto(base + 'index.html?stage=' + id + '&noaudio=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 25000 });
    const res = await page.evaluate(mapId => {
      const g = window.__game;
      if (!g || g.state !== 'play') return { bad: 'not in play', mapId };
      g.paused = true;
      for (const m of g.party) {
        m.vx = 0;
        m.vy = 0;
        m.vz = 0;
      }
      const okMap = g.wavesMapId === mapId && g.MW > 40 && g.MH > 40;
      const water = [];
      let stone = 0;
      for (let y = 0; y < g.MH; y++)
        for (let x = 0; x < g.MW; x++) {
          const t = g.map[y * g.MW + x];
          if (t === 11) water.push([x, y]);
          if (t === 3) stone++;
        }
      g.resetFlow();
      if (typeof refreshEnemyFlowNow === 'function') refreshEnemyFlowNow();
      const fin = g.flowEnemyDist(g.ctrl.x, g.ctrl.y);
      let zx = g.ctrl.x + 8,
        zy = g.ctrl.y,
        spawnFlow = 1e9;
      for (const [sx, sy] of g.zSpawns) {
        const d = g.flowEnemyDist(sx + 0.5, sy + 0.5);
        if (d < spawnFlow) {
          spawnFlow = d;
          zx = sx + 0.5;
          zy = sy + 0.5;
        }
      }
      g.spawnEnemy('zombie', zx, zy);
      const z = g.ents[g.ents.length - 1];
      z.x = zx;
      z.y = zy;
      z.z = g.groundZ(z);
      const x0 = z.x,
        y0 = z.y;
      for (let i = 0; i < 120; i++) g.update(0.05);
      const moved = Math.hypot(z.x - x0, z.y - y0) > 0.35;
      const dist = g.flowEnemyDist(z.x, z.y);
      return {
        okMap,
        zSpawns: g.zSpawns.length,
        water: water.length,
        stone,
        moved,
        dist,
        spawnFlow,
        fin,
        MW: g.MW,
        MH: g.MH,
      };
    }, id);
    check(
      res.okMap && res.zSpawns > 0 && res.moved && res.spawnFlow < 1e6 && res.fin < 1 && res.dist < 1e6,
      id + ' loads with spawns, terrain, zombie movement and flow field toward party ' + JSON.stringify(res)
    );
    await page.close();
  }
};
