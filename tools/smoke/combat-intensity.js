/** High-intensity combat: keg detonation, surge budget, riposte, aggression, drag-revive priority. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'combat intensity');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 7 });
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
      resetIntensity();
      for (const f of forts.slice()) removeFort(f);
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      ctrl.aggr = 0;
      ctrl.aggrBurstT = 0;
      toSpawn = 80;
      waveTotal = 80;
      wave = 6;
      wphase = 'fight';
      downed = [];
    };
    window.foe = (type, dx, dy) => {
      spawnEnemy(type, ctrl.x + dx, ctrl.y + dy, waveHp(1));
      ents[ents.length - 1].aggro = true;
      return ents[ents.length - 1];
    };
  });

  let s = await page.evaluate(() => {
    fresh();
    const b = foe('zombie_bomber', 5, 0);
    const z = foe('zombie', 6, 0);
    damage(b, 5, { x: ctrl.x, y: ctrl.y, vx: 12, vy: 0, src: ctrl }, { proj: 'arrow', by: ctrl });
    const now = z.hp > 0;
    step(24);
    return { live: b.hp > 0, chain: z.hp <= 0, keg: b.kegBlown, coins };
  });
  check(!s.live && s.chain && s.keg, 'a ranged hit detonates the bomber keg ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    wave = 8;
    intensityOnBeginWave();
    const before = toSpawn;
    surgePlan = [0];
    tryStartSurge();
    return { surge: !!waveSurge, left: waveSurge && waveSurge.left, toSpawn, before, total: waveTotal };
  });
  check(
    s.surge && s.left >= 12 && s.left <= 20 && s.toSpawn < s.before && s.before === 80,
    'the push spends part of the wave without raising the total ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fresh();
    const n = foe('zombie', 4, 0);
    n.stunT = 1;
    ctrl.riposteT = 0.5;
    ctrl.riposteId = n;
    startSwing(ctrl, 'right');
    const rip = ctrl.atk && ctrl.atk.riposte;
    const wind = ctrl.atk && ctrl.atk.wind;
    return { rip, wind, follow: ctrl.followT };
  });
  check(s.rip && s.wind < 0.25, 'riposte swing skips most wind-up ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    ctrl.aggr = 0;
    const n = foe('zombie', 3, 0);
    ctrl.atk = { finisher: true };
    damage(n, 9999, ctrl);
    return { aggr: ctrl.aggr };
  });
  check(s.aggr >= 0.2, 'melee finisher kills feed aggression ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const mate = makeMember({ cid: 'ranger' }, false);
    mate.x = ctrl.x + 1.2;
    mate.y = ctrl.y;
    party = [ctrl, mate];
    pickups.push({ x: mate.x + 0.3, y: mate.y, z: 0, item: 'bandage', t: 0, coins: 0 });
    memberDown(ctrl);
    takeControl(mate);
    const down = nearDowned(mate);
    return { item: nearFloorItem(mate), down: !!down };
  });
  check(s.down && !s.item, 'revive takes priority over floor items on F ' + JSON.stringify(s));

  await page.close();
};
