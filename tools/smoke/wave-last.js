/** Zombie Waves last-enemy highlights: threshold, spawn gate, carry waves, death, new wave, co-op snap, night render. */
module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + '?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.__game && typeof enemyWaveLastMarked === 'function');

  const s = await page.evaluate(() => {
    const out = {};
    mode = 'waves';
    sandbox = true;
    const reset = () => {
      ents.length = 0;
      waveCarryBatches = [];
      wphase = 'fight';
      wave = 2;
      waveTotal = 25;
      toSpawn = 0;
      spawnAcc = 0;
      pickWaveMix();
    };
    out.cap25 = waveLastCap(25);
    out.cap10 = waveLastCap(10);
    out.color = WV.lastFew.outline;
    reset();
    const spawnAt = (n, carry) => {
      for (let i = 0; i < n; i++) {
        spawnEnemy('zombie', ctrl.x + 8 + i * 0.2, ctrl.y, waveHp(wave));
        const e = ents[ents.length - 1];
        e.zombie = true;
        e.aggro = true;
        if (carry) {
          e.waveCarry = true;
          e.waveCarryWave = 1;
          e.waveCarryTotal = 100;
        }
      }
    };
    spawnAt(3, false);
    out.active3of25 = enemyWaveLastMarked(ents[0]) ? 1 : 0;
    reset();
    toSpawn = 5;
    spawnAt(2, false);
    out.spawnGate = enemyWaveLastMarked(ents[0]) ? 1 : 0;
    reset();
    wave = 3;
    waveTotal = 40;
    spawnAt(5, false);
    waveCarryBatches = [];
    spawnAt(2, true);
    out.carry2of100 = ents.filter(enemyWaveLastMarked).length;
    reset();
    spawnAt(1, false);
    out.beforeKill = enemyWaveLastMarked(ents[0]) ? 1 : 0;
    ents[0].hp = 0;
    out.afterDeath = ents.filter(enemyWaveLastMarked).length;
    reset();
    waveCarryBatches = [{ w: 1, total: 100, n: 0, feature: null }];
    spawnAt(2, true);
    out.carryLit = ents.filter(enemyWaveLastMarked).length;
    beginWave();
    toSpawn = waveTotal;
    out.carryAfterBegin = ents.filter(enemyWaveLastMarked).length;
    out.newSpawnGate = waveLastGroupActive(wave, waveTotal, true) ? 1 : 0;
    ents.length = 0;
    waveCarryBatches = [];
    reset();
    waveTotal = 20;
    toSpawn = 0;
    spawnAt(2, false);
    const hostMark = ents.filter(enemyWaveLastMarked).length;
    const snap = buildHostSnap();
    MP.role = 'guest';
    MP.guestSlot = 0;
    applyGuestSnap(snap);
    const guestMark = ents.filter(enemyWaveLastMarked).length;
    out.coop = [hostMark, guestMark];

    const clean = st => st && st.gco === 'source-over' && st.blur === 0 && st.alpha >= 0.99 && st.alpha <= 1.01;
    const nightCases = [];
    reset();
    spawnAt(3, false);
    const wasScale = SET.renderScale;
    const wasSoft = SET.softLight;
    const times = [DAY_SECONDS + 60, DAY_SECONDS - 5, CYCLE_SECONDS - 30];
    for (const t of times) {
      dayTime = t;
      computeVis();
      SET.softLight = true;
      applyRenderScale();
      render();
      const st = waveLastCanvasState();
      nightCases.push({
        t,
        nf: nightFactor(),
        ok: clean(st.world) && (!st.ui || clean(st.ui)) && st.active === 'world',
      });
    }
    drawWaveLastHighlights();
    const afterHi = waveLastCanvasState();
    out.nightCases = nightCases;
    out.afterHiClean = clean(afterHi.world) && (!afterHi.ui || clean(afterHi.ui));
    SET.renderScale = '16';
    applyRenderScale();
    dayTime = DAY_SECONDS + 60;
    computeVis();
    render();
    const scaled = waveLastCanvasState();
    out.scaledNight = clean(scaled.world) && (!scaled.ui || clean(scaled.ui));
    SET.renderScale = wasScale;
    SET.softLight = wasSoft;
    applyRenderScale();
    return out;
  });

  check(s.cap25 === 3 && s.cap10 === 1, 'waveLastCap rounds percent up ' + JSON.stringify(s));
  check(s.color === '#ff3838', 'highlight color is red ' + JSON.stringify(s));
  check(s.active3of25 === 1, 'highlights at or below cap after full spawn ' + JSON.stringify(s));
  check(s.spawnGate === 0, 'no highlight while wave still spawning ' + JSON.stringify(s));
  check(s.carry2of100 === 2, 'carry leftovers use their source wave total ' + JSON.stringify(s));
  check(s.beforeKill === 1 && s.afterDeath === 0, 'clears on death ' + JSON.stringify(s));
  check(
    s.carryAfterBegin === 2 && s.newSpawnGate === 0,
    'new wave waits for spawn; carry keeps its highlight ' + JSON.stringify(s)
  );
  check(s.coop[0] === s.coop[1] && s.coop[0] > 0, 'guest matches host marks ' + JSON.stringify(s));
  check(
    s.nightCases.every(c => c.ok),
    'night/dusk render leaves canvas state clean ' + JSON.stringify(s.nightCases)
  );
  check(s.scaledNight, 'scaled night render stays clean ' + JSON.stringify(s.scaledNight));
  await page.close();
};
