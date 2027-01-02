module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage();
  watch(page, 'island gathering');
  await page.goto(base + 'index.html?stage=islands&noaudio=1');
  await page.waitForFunction(() => window.__game?.state === 'play');
  const results = await page.evaluate(() => {
    if (!islandGather && islandGatherConfig()) islandGather = { piles: [], clear: 0 };
    window.__game.paused = true;
    const cfg = islandGatherConfig(),
      m = waveMapNow();
    // Flood from spawn over dry land and actual rope decks, allowing only reversible steps.
    const height = new Map(m.bridges.map(b => [b.y * MW + b.x, b.z]));
    const level = i => height.get(i) ?? (map[i] === 11 || solidT(map[i]) ? NaN : elev[i]);
    const start = m.rows.findIndex(r => r.includes('@'));
    const queue = [start * MW + m.rows[start].indexOf('@')],
      visited = new Set(queue);
    for (let k = 0; k < queue.length; k++)
      for (const d of [-1, 1, -MW, MW]) {
        const i = queue[k],
          j = i + d;
        if (!visited.has(j) && Math.abs(level(i) - level(j)) <= 0.5) {
          visited.add(j);
          queue.push(j);
        }
      }
    const sites = [...cfg.pileSites, ...cfg.wreckSites];
    const reachable =
      sites.every(([x, y]) => visited.has(y * MW + x) && m.rows[y][x] === '.' && !height.has(y * MW + x)) &&
      cfg.wreckSites.every(([x, y]) => [-1, 1, -MW, MW].some(d => height.has(y * MW + x + d)));
    if (!reachable)
      throw Error(
        JSON.stringify({
          start,
          total: visited.size,
          sites: sites.map(([x, y]) => [
            x,
            y,
            visited.has(y * MW + x),
            m.rows[y][x],
            height.has(y * MW + x),
            map[y * MW + x],
          ]),
        })
      );
    wave = 1;
    wphase = 'fight';
    toSpawn = 1;
    waveLedgerPaid.clear();
    waveSkipped.clear();
    islandGather.clear = 0;
    rotateIslandWreck();
    tickWaveLedger();
    const empty = !islandGather.piles.length;
    toSpawn = 0;
    waveLedgerPay(1);
    const piles = islandGather.piles,
      p = piles[0],
      starting = { ...res };
    ctrl.x = p.x - 0.45;
    ctrl.y = p.y + 0.5;
    ctrl.face = 0;
    for (let i = 0; i < cfg.hits; i++) {
      ctrl.atk = {
        t: 0,
        wind: 0,
        strike: 0.2,
        rec: 0.2,
        reach: 1.5,
        face: 0,
        dir: 'thrust',
        hit: new Set(),
        dmg: 10,
        sw: true,
      };
      updateSwing(ctrl, 0.05, []);
    }
    ctrl.atk = null;
    const wood =
      res.wood === starting.wood + cfg.woodPerPile && res.iron === starting.iron && !chopIslandPile(p.x, p.y);
    const wreck = islandGather.wreck;
    ctrl.x = wreck.x + 0.5;
    ctrl.y = wreck.y + 0.5;
    keys[KB.interact] = true;
    tickIslandSalvage(cfg.salvageSeconds / 2);
    keys[KB.interact] = false;
    tickIslandSalvage(1);
    const halfway = wreck.progress === cfg.salvageSeconds / 2;
    // A guest finishes the host's interrupted search with a held-input packet.
    keys[KB.interact] = true;
    const input = collectLocalInput();
    keys[KB.interact] = false;
    const guest = party.find(m => m !== ctrl);
    Object.assign(guest, { netRemote: true, netIn: input, x: ctrl.x, y: ctrl.y });
    tickIslandSalvage(cfg.salvageSeconds / 2);
    tickIslandSalvage(1);
    guest.netRemote = false;
    const paid =
      res.iron === starting.iron + cfg.wreckIron && res.wood === starting.wood + cfg.woodPerPile + cfg.wreckWood;
    if (!islandGather.wreck) rotateIslandWreck();
    const wreckBefore = islandGather.wreck.x;
    beginWave();
    waveSkipped.add(wave - 1);
    const kept = islandGather.piles.length === cfg.piles - 1 && islandGather.wreck.x !== wreckBefore;
    waveLedgerPaid.delete(wave - 1);
    waveSkipped.delete(wave - 1);
    islandGather.clear = 0;
    waveLedgerPay(wave - 1);
    const replaced = islandGather.piles.length === cfg.piles && islandGather.piles.every(q => !piles.includes(q));
    const snapshot = JSON.parse(JSON.stringify(buildHostSnap().islandGather));
    MP.role = 'guest';
    const before = JSON.stringify(islandGather);
    rotateIslandWreck();
    washIslandPiles();
    chopIslandPile(islandGather.piles[0].x, islandGather.piles[0].y);
    const hostOnly = before === JSON.stringify(islandGather) && JSON.stringify(snapshot) === before;
    islandGather = null;
    applyGuestSnap({ party: [], islandGather: snapshot });
    const synced = JSON.stringify(islandGather) === before;
    MP.role = null;
    const previous = wavesMapId;
    wavesMapId = null;
    const isolated = !islandGatherConfig() && !chopIslandPile(p.x, p.y);
    wavesMapId = previous;
    const target = islandGather.wreck;
    ctrl.x = target.x + 0.5;
    ctrl.y = target.y + 0.8;
    camX = ctrl.x;
    camY = ctrl.y;
    computeVis();
    window.__game.render();
    return { reachable, empty, wood, halfway, paid, kept, replaced, synced, isolated, hostOnly };
  });
  for (const [name, pass] of Object.entries(results)) check(pass, 'island gathering ' + name);
  await page.screenshot({ path: shots + '/island-gathering.png' });
  await page.close();
};
