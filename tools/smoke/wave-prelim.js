/** Zombie Waves: three opening warmup rounds and shifted main progression. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'wave prelim');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 1, seed: 3 });
    window.__game.paused = true;
  });

  const s = await page.evaluate(() => {
    const P = WV.prelim;
    const counts = [1, 2, 3].map(w => waveSize(w, 1));
    const hp = [1, 2, 3, 4].map(w => +(waveHp(w) * EN.zombie.hp).toFixed(1));
    const kinds = w => {
      wave = w;
      pickWaveMix();
      const n = {};
      for (let i = 0; i < 3000; i++) {
        const k = waveKind();
        n[k] = (n[k] || 0) + 1;
      }
      return n;
    };
    const mix = [1, 2, 3, 6].map(kinds);
    const SW = D.sword,
      w = D.items.iron_sword,
      m = party[0];
    const sp = (m.c.meleeSpeed || 1) * w.speed * attackSpeedOf(m) * (0.6 + 0.4 * 1),
      fsMul = SW.firstStrikeWind || 1,
      style = SW.styles.blade,
      S = style.steps[0],
      wind = (SW.windup / sp) * S.wind * fsMul,
      strike = (0.13 / Math.sqrt(sp)) * S.strike,
      rec = (SW.recover / sp) * S.recover * style.link,
      openDmg = w.damage * (m.c.meleeDamage || 1) * S.damage,
      dps = {
        dps: +(openDmg / (wind + strike + rec)).toFixed(2),
        openDmg: +openDmg.toFixed(2),
        openTime: +(wind + strike + rec).toFixed(3),
      };
    const ttk1 = dps.dps > 0 ? hp[0] / dps.dps : 99;
    return {
      counts,
      hp,
      mix,
      dps,
      ttk1: +ttk1.toFixed(3),
      wave4count: waveSize(4, 1),
      wave4hp: +waveHp(4).toFixed(2),
      wave1hpLegacy: +waveHp(4).toFixed(2),
      xpScale: P.xpScale,
      pointsScale: P.pointsScale,
      maxAlive: P.maxAlive,
      spawn1: +(counts[0] / (waveRampPrelim(1, P.roundSeconds) * P.spawnPortion)).toFixed(2),
    };
  });

  check(s.counts.join() === '100,150,200', 'prelim waves spawn 100, 150, 200 ' + JSON.stringify(s.counts));
  check(
    s.hp[0] <= 25 && s.ttk1 <= 1.0 && s.dps.dps >= 28,
    'prelim shamblers die in ~1s vs iron sword opener ' + JSON.stringify({ hp: s.hp[0], ttk: s.ttk1, dps: s.dps })
  );
  check(!s.mix[0].zombie_bomber && !s.mix[0].zombie_armored, 'prelim wave 1 has no heavy specials');
  check(
    !s.mix[1].zombie_bomber && !s.mix[1].zombie_armored && s.mix[1].zombie_runner > 0,
    'prelim wave 2 runners only'
  );
  check(s.mix[3].zombie_bomber > 0, 'scaled wave 6 (old wave 3) brings bombers back');
  check(s.wave4count === 100 && s.wave4hp === s.wave1hpLegacy, 'wave 4 matches prior wave 1 size and HP curve');
  check(
    s.maxAlive === 320 && s.spawn1 > 3,
    'prelim spawn pacing is brisk ' + JSON.stringify({ maxAlive: s.maxAlive, spawnPerSec: s.spawn1 })
  );
};
