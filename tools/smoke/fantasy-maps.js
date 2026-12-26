// Plays a round on each authored Zombie Waves map: every lane reaches the party, by its own way in, and the horde arrives.
const MAPS = ['islands', 'basalt-tideway', 'sunken-root-sanctum', 'astrolabe-mesa', 'ashen-springs', 'mountain-ravine'];

module.exports = async ({ browser, base, check, failures }) => {
  const play = async id => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => failures.push(id + ' pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') failures.push(id + ' console: ' + m.text());
    });
    // six maps load at once: on a busy machine that takes a while, and the wait for play below is the real check
    await page.goto(base + 'index.html?stage=' + id + '&noaudio=1', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 60000 });
    const res = await page.evaluate(() => {
      const g = window.__game;
      g.paused = true;
      render = () => {};
      const lanes = waveLanes(),
        [hx, hy] = [Math.floor(ctrl.x), Math.floor(ctrl.y)],
        way = (x, y) => flowEnemyDist(x + 0.5, y + 0.5);
      g.resetFlow();
      refreshEnemyFlowNow();
      const near0 = wavesMapId === 'islands' ? 14 : 9;
      // the tile where a lane's quickest way comes within 9 tiles of the start (14 on the Islands, which is larger)
      const entry = ([x, y]) => {
        let i = y * MW + x;
        for (let n = 0; n < 500 && Math.hypot((i % MW) - hx, Math.floor(i / MW) - hy) > near0; n++) i = nextE[i];
        return Math.round((Math.atan2(Math.floor(i / MW) - hy, (i % MW) - hx) * 180) / Math.PI);
      };
      let cutOff = 0;
      for (let i = 0; i < map.length; i++) if (!solidT(map[i]) && !(FLOW_E.dist[i] < 1e6)) cutOff++;
      const out = {
        id: wavesMapId,
        lanes: lanes.map(l => ({
          name: l.name,
          far: Math.round(Math.min(...l.spots.map(s => way(...s)))),
          lost: l.spots.filter(s => !(way(...s) < 1e6)).length,
          from: entry(l.spots[l.spots.length >> 1]),
        })),
        chests: waveMapNow().chestAt.filter(
          ([x, y]) => !(way(x, y) < 1e6 && map[y * MW + x] !== 11) && !(gamble.prop.x === x && gamble.prop.y === y)
        ).length,
        cutOff,
        push: '',
      };
      // stand still, unhurt and harmless, and let a round of 60 walk in
      party = [ctrl];
      devGod = true;
      ents = [];
      wave = 0; // the first round is plain zombies, so no bomber blows up its neighbours on the way
      beginWave();
      waveTotal = toSpawn = 0;
      surgePlan = [];
      waveSurge = { left: 5, edge: 0, t: 1, bed: 1, label: lanes[0].name };
      tickHordeSurge(1);
      out.push = ents.every(e => lanes[0].spots.some(([x, y]) => Math.floor(e.x) === x && Math.floor(e.y) === y));
      waveSurge = null;
      ents = [];
      for (let k = 0; k < 60; k++) lastSpawnEdge = (spawnZombieEdge(k % lanes.length), lastSpawnEdge);
      const horde = ents.slice(),
        near = new Set();
      for (let t = 0; t < 130 && near.size < 60; t += 0.05) {
        g.update(0.05);
        for (const e of horde) if (Math.hypot(e.x - ctrl.x, e.y - ctrl.y) < 5) near.add(e);
        out.seconds = Math.round(t);
      }
      out.arrived = near.size;
      out.missing = horde.filter(e => !near.has(e)).map(e => `${e.type} ${e.x | 0},${e.y | 0} hp ${Math.round(e.hp)}`);
      return out;
    });
    await page.close();
    check(
      res.id === id &&
        res.lanes.length >= 2 &&
        res.lanes.every(l => !l.lost && l.far >= 25) &&
        new Set(res.lanes.map(l => l.from)).size >= Math.min(3, res.lanes.length) &&
        !res.chests &&
        !res.cutOff &&
        res.push &&
        res.arrived >= 59,
      id + ': every lane has its own way in and the horde arrives ' + JSON.stringify(res)
    );
  };
  await Promise.all(MAPS.map(play));

  // the archived maps are off the menu, a saved choice of one falls back, and Dev Test still has them
  const page = await browser.newPage();
  await page.goto(base + 'index.html?noaudio=1&noattract=1', { waitUntil: 'networkidle' });
  const menu = await page.evaluate(() => {
    localStorage.setItem(WAVE_MAP_STORAGE, 'mountain-ravine');
    return { listed: waveMapsAvailable().map(o => o.id), saved: loadWavesMapChoice() };
  });
  await page.close();
  check(
    menu.listed.join() === ',islands' && menu.saved === '',
    'only the procedural field and the Islands are on the menu ' + JSON.stringify(menu)
  );
};
