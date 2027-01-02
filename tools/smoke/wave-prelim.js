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
    // runners never come back to back, in a normal round or a surge
    wave = 9;
    pickWaveMix();
    const runnerGap = next => {
      let last = -1e9,
        gap = 1e9;
      for (let i = 0; i < 3000; i++)
        if (next() === 'zombie_runner') {
          gap = Math.min(gap, i - last);
          last = i;
        }
      return gap;
    };
    const gaps = [runnerGap(waveKind), runnerGap(waveKindSurge)];
    // the catch-up floor, one rule at a time, on a freshly cleared round
    const clear = (w, set) => {
      wave = w;
      waveTotal = 100;
      resetWaveShare();
      wphase = 'fight';
      for (const p of party) Object.assign(p, { level: 1, xp: 0, paidWave: 0, actedWave: 0, seenWave: 0 });
      tickWaveShare(10);
      set();
      payWaveClear();
      return party.map(p => p.level);
    };
    const all = () =>
      party.forEach(p => {
        p.waveDmg = waveShareDmgNeed();
        waveShareTryPay(p);
      });
    const floor = {
      levels: [1, 2, 3].map(w => clear(w, all)[0]),
      after: clear(4, () => {
        m.level = 9;
        all();
      })[0],
      sum: [m.xp, waveClearXp(4), xpNeed(1)],
      idleLater: (clear(4, () => {}), m.xp),
      above: clear(1, () => {
        m.level = 9;
        m.xp = 7;
        all();
      })[0],
      aboveXp: m.xp,
      idle: clear(3, () => {})[0],
      late: clear(3, () => {
        m.seen = 4;
        all();
      })[0],
      dead: clear(3, () => {
        all();
        party[1].hp = 0;
        waveDead.push(party.splice(1, 1)[0]);
      }),
    };
    const gone = waveDead.shift();
    floor.gone = [gone.level, gone.hp];
    party.push(gone);
    gone.hp = gone.maxhp;
    Object.assign(m, { level: 1, xp: 0 });
    payWaveClear(); // again, same round
    floor.twice = m.level;
    MP.role = 'guest';
    floor.guest = clear(3, all)[0];
    MP.role = null;
    const act = f => {
      wave = 2;
      wphase = 'fight';
      m.actedWave = 0;
      f();
      return m.actedWave === 2;
    };
    floor.damage = act(() => damage({ team: 'enemy', hp: 50, x: 0, y: 0, b: EN.zombie, type: 'zombie' }, 1, m));
    floor.heal = act(() => healXp(m, 5));
    floor.buff = act(() => addBuff(party[1], 'haste', 1.1, 1, m));
    const ttk1 = dps.dps > 0 ? hp[0] / dps.dps : 99;
    return {
      counts,
      hp,
      mix,
      gaps,
      floor,
      dps,
      ttk1: +ttk1.toFixed(3),
      wave4count: waveSize(4, 1),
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
  check(
    s.gaps.every(g => g >= 3),
    'runners arrive spaced out ' + JSON.stringify(s.gaps)
  );
  const f = s.floor,
    said = JSON.stringify(f);
  check(f.levels.join() === '3,4,5', 'clearing the warmup tops you up to 3, 4 and 5 ' + said);
  check(f.after === 9 && f.sum[0] === f.sum[1] && f.sum[1] === f.sum[2] / 4 && f.idleLater === 0, 'later waves pay a quarter level to whoever took part ' + said); // prettier-ignore
  check(f.above === 9 && f.aboveXp === 7, 'nothing for anyone at or above the floor ' + said);
  check(f.idle === 1, 'idle members get nothing ' + said);
  check(f.late === 1, 'there for under half the round gets nothing ' + said);
  check(f.gone[0] === 5 && f.gone[1] === 0, 'the dead who took part get it and stay dead ' + said);
  check(f.twice === 1, 'once a round ' + said);
  check(f.guest === 1, 'a multiplayer guest never grants it ' + said);
  check(f.damage && f.heal && f.buff, 'damage, healing and buffs count as taking part ' + said);
  check(s.mix[3].zombie_bomber > 0, 'scaled wave 6 (old wave 3) brings bombers back');
  check(s.wave4count === 150 && s.hp[3] > 2 * s.hp[2], 'wave 4 opens the first tier with tougher zombies');
  check(
    s.maxAlive === 160 && s.spawn1 > 3,
    'prelim spawn pacing is brisk ' + JSON.stringify({ maxAlive: s.maxAlive, spawnPerSec: s.spawn1 })
  );
};
