/** Zombie Waves: killbox pathing, wall chewing, bomber breach targeting and blast radius. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'zombie pathing');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && typeof refreshEnemyFlowNow === 'function', null, {
    timeout: 30000,
  });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 3 });
    window.__game.paused = true;
    window.step = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (each) each();
        update(1 / 60);
      }
    };
    window.fresh = () => {
      ents = [];
      waveFuses = [];
      for (const f of forts.slice()) removeFort(f);
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      ctrl.kx = ctrl.ky = ctrl.slowT = 0;
      toSpawn = 0;
      wphase = 'build';
      wT = 999;
    };
    window.foe = (type, dx, dy) => {
      spawnEnemy(type, ctrl.x + dx, ctrl.y + dy, waveHp(1));
      ents[ents.length - 1].aggro = true;
      return ents[ents.length - 1];
    };
    window.wallAt = (dx, dy) => {
      const f = makeFort('wall', 'wood', ctrl.x + dx, ctrl.y + dy, 0);
      addFort(f);
      return f;
    };
    window.syncFlow = () => refreshEnemyFlowNow();
  });

  let s = await page.evaluate(() => {
    fresh();
    for (let dy = -4; dy <= 4; dy++) wallAt(-5, dy);
    for (let dx = -5; dx <= 4; dx++) wallAt(dx, -5);
    for (let dx = -5; dx <= 4; dx++) wallAt(dx, 5);
    const westProbe = wallAt(-5, 0);
    syncFlow();
    const z = foe('zombie', 9, 0);
    let reached = false;
    for (let i = 0; i < 420; i++) {
      if (Math.hypot(z.x - ctrl.x, z.y - ctrl.y) < 2.8) reached = true;
      update(1 / 60);
    }
    return { reached, westHp: westProbe.hp, max: westProbe.maxhp };
  });
  check(
    s.reached && s.westHp === s.max,
    'zombies route around a walled box into the open side instead of chewing the far wall ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fresh();
    const block = wallAt(-4, 0);
    for (let dy = -4; dy <= 4; dy++) if (dy) wallAt(-4, dy);
    syncFlow();
    const chewCost = Math.max(BU.pathCostMin, BU.wall.woodHp * BU.pathCostPerHp);
    const flowDist = flowEnemyDist(ctrl.x - 10, ctrl.y);
    foe('zombie', -10, 0);
    let chewed = false;
    for (let i = 0; i < 480; i++) {
      if (block.hp < block.maxhp) chewed = true;
      update(1 / 60);
    }
    return { chewed, flowDist, chewCost };
  });
  check(
    s.chewed && s.flowDist <= s.chewCost + 2,
    'when chewing is the shortest path, zombies break the wall instead of infinite detours ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fresh();
    const shield = wallAt(5, 0),
      decoy = wallAt(1, 8);
    syncFlow();
    foe('zombie_bomber', 10, 0);
    for (let i = 0; i < 480; i++) update(1 / 60);
    const b = ents.find(e => e.type === 'zombie_bomber');
    return {
      shieldHp: shield.hp,
      decoyFull: decoy.hp === decoy.maxhp,
      goalOk: b && b.bombGoal === shield,
    };
  });
  check(
    s.decoyFull && s.shieldHp < 1,
    'bombers ignore an isolated decoy stub and breach the wall on the lane to the party ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fresh();
    const walls = [];
    for (let dy = -2; dy <= 2; dy++) walls.push(wallAt(6, dy));
    const near = walls[2],
      farN = walls[0],
      farS = walls[4];
    syncFlow();
    const b = foe('zombie_bomber', 7.2, 0);
    b.x = ctrl.x + 7.2;
    b.y = ctrl.y;
    b.st = 'wind';
    b.t = 0.02;
    for (let i = 0; i < 10; i++) update(1 / 60);
    return {
      centerHit: near.hp < near.maxhp,
      farOk: farN.hp === farN.maxhp && farS.hp === farS.maxhp,
    };
  });
  check(
    s.centerHit && s.farOk,
    'bomber blasts punch a tight breach without shredding distant fort tiles ' + JSON.stringify(s)
  );

  await page.close();
};
