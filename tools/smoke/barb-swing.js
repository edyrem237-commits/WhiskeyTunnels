/** Barbarian greataxe: snappier wind-up and strike, original recovery, DPS within 0..+15% of the prior cadence. */
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => failures.push('barb-swing pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=devtest&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.WT_DEV && window.AttackMath && window.WT_DEFAULTS);

  const res = await page.evaluate(() => {
    const D = window.WT_DEFAULTS;
    const SW = D.sword;
    const math = window.AttackMath;
    const out = [];
    const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail });

    // Cadence before this change (greataxe wind/strike only; recover, land and pose stay).
    const OLD = {
      wind: [2.35, 2.05, 2.25],
      strike: [3.6, 3.8, 3.8],
      recover: [1.45, 1.45, 1.7],
      land: [0.42, 0.44, 0.48],
      pose: [
        [
          [0, -110, 26, 0.82],
          [0.28, -135, 20, 0.78],
          [0.58, -10, 14, 1.32],
          [0.82, 95, 16, 1.24],
          [1, 118, 22, 1.02],
        ],
        [
          [0, 118, 22, 1.02],
          [0.26, 138, 18, 0.82],
          [0.56, 8, 12, 1.34],
          [0.82, -100, 16, 1.26],
          [1, -122, 24, 1],
        ],
        [
          [0, -122, 24, 1],
          [0.3, -45, 68, 0.72],
          [0.62, 0, 10, 1.36],
          [0.86, 42, -18, 1.32],
          [1, 60, -10, 1.12],
        ],
      ],
    };
    const ga = SW.styles.greataxe;
    const oldStyle = {
      ...ga,
      steps: ga.steps.map((s, i) => ({ ...s, wind: OLD.wind[i], strike: OLD.strike[i], recover: OLD.recover[i] })),
    };
    const barb = D.classes.barbarian;
    const weapons = Object.keys(D.items).filter(
      id => D.items[id].weaponClass === 'barbarian' && D.items[id].type === 'weapon'
    );

    ok(
      'only greataxe wind/strike changed; recover, land and pose stay',
      ga.steps.every(
        (s, i) =>
          s.wind < OLD.wind[i] &&
          s.strike < OLD.strike[i] &&
          s.recover === OLD.recover[i] &&
          s.land === OLD.land[i] &&
          JSON.stringify(s.pose) === JSON.stringify(OLD.pose[i])
      ),
      ga.steps.map((s, i) => ({ i, wind: s.wind, strike: s.strike, recover: s.recover, land: s.land }))
    );

    const axeStyle = SW.styles.axe;
    ok(
      'Carpenter one-handed axe style is unchanged',
      axeStyle.steps[0].wind === 0.9 && axeStyle.steps[0].strike === 2 && axeStyle.steps[0].recover === 1.2,
      { wind: axeStyle.steps[0].wind, strike: axeStyle.steps[0].strike, recover: axeStyle.steps[0].recover }
    );
    const kn = math.chainDps(D.classes.knight, D.items.iron_sword, SW.styles.blade);
    ok('Knight single-target DPS is unchanged (~30-31)', kn.dps >= 29 && kn.dps <= 32, +kn.dps.toFixed(2));

    const rows = [];
    for (const id of weapons) {
      const w = D.items[id];
      for (let i = 0; i < ga.steps.length; i++) {
        const now = math.stepTimes(barb, w, ga, i);
        const was = math.stepTimes(barb, w, oldStyle, i);
        const dps0 = was.damage / was.time;
        const dps1 = now.damage / now.time;
        const pct = dps1 / dps0 - 1;
        const spec = {
          reach: w.reach * ga.steps[i].reach,
          dir: ga.steps[i].dir,
          arc: ga.steps[i].arc,
          maxTargets: ga.maxTargets,
          fullCleave: ga.fullCleave,
        };
        const hits5 = math.dummyHits('melee', spec).cluster[5];
        const share5 = hits5.reduce((s, h) => s + h.share, 0);
        const dps5_0 = (was.damage * share5) / was.time;
        const dps5_1 = (now.damage * share5) / now.time;
        const pct5 = dps5_1 / dps5_0 - 1;
        rows.push({
          id,
          step: i,
          tth0: was.timeToHit,
          tth1: now.timeToHit,
          rec0: was.rec,
          rec1: now.rec,
          cyc0: was.time,
          cyc1: now.time,
          dps0,
          dps1,
          pct,
          share5,
          dps5_0,
          dps5_1,
          pct5,
        });
      }
    }
    const badDps = rows.filter(r => r.pct < -1e-9 || r.pct > 0.15 || r.pct5 < -1e-9 || r.pct5 > 0.15);
    const slowSwing = rows.filter(r => r.tth1 >= r.tth0 - 1e-9);
    const recMoved = rows.filter(r => Math.abs(r.rec1 - r.rec0) > 1e-9);
    ok(
      'every Barbarian weapon/step time-to-hit is faster',
      !slowSwing.length,
      slowSwing.slice(0, 3).map(r => r.id + ':' + r.step)
    );
    ok(
      'recovery between swings is unchanged',
      !recMoved.length,
      recMoved.slice(0, 3).map(r => r.id + ':' + r.step)
    );
    ok(
      'DPS (single target and vs 5) stays within 0..+15%',
      !badDps.length,
      badDps.slice(0, 5).map(r => ({
        id: r.id,
        step: r.step,
        pct: +(r.pct * 100).toFixed(2),
        pct5: +(r.pct5 * 100).toFixed(2),
      }))
    );

    // Live dummy: hit lands when the visual cut does (wind + strike × land).
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'barbarian' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const m = ctrl;
    const home = { x: m.x, y: m.y, z: m.z };
    m.sta = maxSta(m);
    Object.assign(m, { x: home.x, y: home.y, z: home.z, face: 0, atk: null, combo: null, vx: 0, vy: 0 });
    ents.length = 0;
    spawnEnemy('zombie', home.x + 1.1, home.y, 1);
    const dummy = ents[ents.length - 1];
    Object.assign(dummy, { x: home.x + 1.1, y: home.y, z: home.z, dummy: true, blocking: false });
    dummy.hp = dummy.maxhp = 1e6;
    dummy.sx = dummy.x;
    dummy.sy = dummy.y;
    mouse.l = false;
    const hp0 = dummy.hp;
    startSwing(m, 'left');
    const a = m.atk;
    a.hold = false;
    a.move = null;
    a.face = 0;
    m.face = 0;
    const expect = a.wind + a.strike * a.fig.land;
    const mathExpect = math.stepTimes(barb, D.items[weaponId(m)], ga, 0).timeToHit;
    let hitAt = null;
    for (let i = 0; i < 180 && m.atk === a; i++) {
      updateSwing(m, 1 / 60, [dummy]);
      if ((dummy.hp < hp0 || a.hit.has(dummy)) && hitAt == null) hitAt = a.t;
    }
    const poseAtHit = comboPose(a, expect);
    const poseLand = a.fig.pose;
    const landKey = poseLand.filter(k => k[0] <= a.fig.land).pop();
    const nextKey = poseLand.find(k => k[0] >= a.fig.land);
    ok(
      'dev-lab dummy is hit at wind + strike × land (visual cut)',
      hitAt != null && Math.abs(hitAt - expect) <= 1 / 60 + 1e-4 && Math.abs(expect - mathExpect) < 0.02,
      {
        hitAt,
        expect,
        mathExpect,
        hpLost: hp0 - dummy.hp,
        marked: a.hit.has(dummy),
        dist: dist(dummy, m),
        reach: a.reach,
        land: a.fig.land,
      }
    );
    ok(
      'hit timing sits on the strike pose between the land keyframes',
      poseAtHit && landKey && nextKey && landKey[0] <= a.fig.land && nextKey[0] >= a.fig.land,
      { land: a.fig.land, from: landKey && landKey[0], to: nextKey && nextKey[0], pose: poseAtHit }
    );

    return out;
  });

  for (const r of res) check(r.ok, 'barb-swing: ' + r.name + (r.ok ? '' : ' ' + JSON.stringify(r.detail)));
  await page.close();
};
