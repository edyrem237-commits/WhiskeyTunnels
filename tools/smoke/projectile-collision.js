/** Smoke test for data-driven swept projectile collision, corner-slip, safe spawn, enemy parity, co-op sync, and F4 debug overlay. */
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => failures.push('projectile-collision pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=devtest&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.WT_MP && window.WT_DEFAULTS.projectiles);

  const res = await page.evaluate(async () => {
    const g = window.__game;
    g.paused = true;
    const out = [];
    const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail });

    const clearBox = (x0, y0, x1, y1) => {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * g.MW + x;
          g.map[i] = 0;
          g.elev[i] = 0;
          delete prefabSolidCells[i];
          if (fortCells[i]) {
            while (fortCells[i] && fortCells[i].length) removeFort(fortCells[i][0]);
          }
        }
      }
      for (let i = ents.length - 1; i >= 0; i--) ents.pop();
      g.projs.length = 0;
      g.PROJ_DEBUG.traces.length = 0;
    };

    const mkProj = (x, y, vx, vy, opts = {}) => {
      const p = {
        id: ++nextProjId,
        x,
        y,
        px: x,
        py: y,
        z: opts.z ?? 0.55,
        pz: opts.z ?? 0.55,
        vx,
        vy,
        team: opts.team || 'party',
        kind: opts.kind || 'arrow',
        dmg: opts.dmg || 20,
        r: opts.r ?? 0.15,
        life: opts.life ?? 2,
        hits: new Set(),
        src: opts.src || g.ctrl,
        aim3d: opts.aim3d !== undefined ? opts.aim3d : true,
        z0: opts.z ?? 0.55,
        tz: opts.z ?? 0.55,
        aimDist: 20,
        arc: 0,
        traveled: 0,
      };
      return p;
    };

    const mkDummy = (x, y, z = 0) => {
      spawnEnemy('zombie', x, y);
      const e = ents[ents.length - 1];
      e.hp = e.maxhp = 500;
      e.z = z;
      e.st = 'stun';
      e.t = 1e9;
      return e;
    };

    // 1. Data-driven config & separate radii
    const cfg = window.WT_DEFAULTS.projectiles;
    const pArrow = mkProj(0, 0, 10, 0, { kind: 'arrow' });
    const wr = g.projectileWorldRadius(pArrow);
    const hr = g.projectileEnemyRadius(pArrow);
    ok('data config separates small worldRadius from forgiving enemyHitRadius', cfg && wr > 0 && wr < hr && hr >= 0.2, {
      wr,
      hr,
    });

    // 2. Low tiles (crate tile 6, water 11, stumps 12/13, low ruin 17) do NOT block shots
    clearBox(4, 4, 18, 12);
    for (const [dx, tid] of [
      [0, 6],
      [1, 11],
      [2, 12],
      [3, 13],
      [4, 17],
    ])
      g.map[7 * g.MW + (7 + dx)] = tid;
    const lowTileHit = g.sweepProjectileWorld(5.5, 7.5, 0.55, 13.5, 7.5, 0.55, pArrow);
    ok('low tiles (crate 6, water 11, stumps 12/13, ruin 17) do not block shots', lowTileHit === null, lowTileHit);

    // 3. Low prefabs (fence, boulder, shore_rocks, crate_stack, hedge) do NOT block shots
    const lowPass = {};
    for (const pid of ['village_fence', 'ice_boulder', 'crate_stack', 'manor_hedge', 'shore_rocks']) {
      clearBox(4, 4, 18, 12);
      g.addPrefabInstance(pid, 8, 7, 0);
      lowPass[pid] = g.sweepProjectileWorld(6.5, 7.5, 0.55, 13.5, 7.5, 0.55, pArrow) === null;
    }
    ok('low prefabs pass shots through', Object.values(lowPass).every(Boolean), lowPass);

    // 4. Tall tiles block (wall 1, keep wall 7, tree trunk center 2, cliff elev 1.5)
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 9] = 1;
    const wallHit = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
    g.map[7 * g.MW + 9] = 7;
    const keepHit = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
    g.map[7 * g.MW + 9] = 0;
    g.elev[7 * g.MW + 9] = 1.5;
    const cliffHit = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
    ok(
      'walls, keep walls, and cliffs block shots',
      wallHit && wallHit.kind === 'wall' && keepHit && keepHit.kind === 'wall' && cliffHit && cliffHit.kind === 'cliff',
      { wall: wallHit && wallHit.kind, keep: keepHit && keepHit.kind, cliff: cliffHit && cliffHit.kind }
    );

    // 5. Tree tile blocks ONLY at trunk base, NOT at empty tile edge/corner
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 9] = 2;
    const treeCenter = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
    const treeEdge = g.sweepProjectileWorld(6.5, 7.08, 0.55, 12.5, 7.08, 0.55, pArrow);
    ok(
      'tree blocks at trunk center and passes near empty tile corner',
      treeCenter && treeCenter.kind === 'tree' && treeEdge === null,
      { center: treeCenter && treeCenter.kind, edge: treeEdge }
    );

    // 6. Tall prop base-only blocking (stone_pillar, snow_pine, manor_lamp)
    const propBase = {};
    for (const pid of ['stone_pillar', 'snow_pine', 'manor_lamp']) {
      clearBox(4, 4, 18, 12);
      g.addPrefabInstance(pid, 9, 7, 0);
      const center = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
      const edge = g.sweepProjectileWorld(6.5, 7.05, 0.55, 12.5, 7.05, 0.55, pArrow);
      propBase[pid] = !!center && center.kind === 'prefab' && edge === null;
    }
    ok('tall props block at base center and pass outer sprite edge', Object.values(propBase).every(Boolean), propBase);

    // 7. Safe spawn beside wall (never inside wall, parallel shot does not snag)
    clearBox(4, 4, 18, 12);
    g.map[6 * g.MW + 9] = 1;
    const shooter = { x: 8.5, y: 7.5, z: 0 };
    const intoWall = mkProj(shooter.x, shooter.y, 20, 0);
    g.placeProjectileSpawn(shooter, 0, 0.8, intoWall);
    const parallel = mkProj(shooter.x, 7.12, 20, 0);
    g.placeProjectileSpawn(shooter, 0, 0.4, parallel);
    g.map[7 * g.MW + 9] = 1;
    const directWall = mkProj(8.85, 7.5, 20, 0);
    g.placeProjectileSpawn({ x: 8.85, y: 7.5, z: 0 }, 0, 0.4, directWall);
    ok(
      'safe spawn clamps before wall and never starts inside blocker',
      directWall.x < 9.0 &&
        g.sweepProjectileWorld(directWall.x, directWall.y, 0.55, directWall.x, directWall.y, 0.55, directWall, {
          noSlip: true,
        }) === null &&
        parallel.x > shooter.x,
      { directX: +directWall.x.toFixed(3), parallelX: +parallel.x.toFixed(3) }
    );

    // 8. Corner near-miss slip slips past exposed corner; deep hit stops
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 9] = 1;
    const slipHit = g.sweepProjectileWorld(6.5, 7.06, 0.55, 12.5, 7.06, 0.55, pArrow);
    const deepHit = g.sweepProjectileWorld(6.5, 7.5, 0.55, 12.5, 7.5, 0.55, pArrow);
    ok(
      'corner near-miss slips past exposed wall corner while deep shot stops',
      slipHit && slipHit.slipped && deepHit && !deepHit.slipped && deepHit.kind === 'wall',
      { slip: !!slipHit?.slipped, deep: deepHit && deepHit.kind }
    );

    // 9. Fast 40 t/s anti-tunneling against thin fort wall AND open-ground enemy (dt = 0.05 -> 2 tiles/step)
    clearBox(4, 4, 18, 12);
    const fortWall = makeFort('wall', 'wood', 9, 7, 0, true);
    fortWall.arms = [
      [0, -1],
      [0, 1],
    ];
    addFort(fortWall);
    const fastFort = mkProj(8.2, 7.5, 40, 0, { kind: 'bullet' });
    g.projs.push(fastFort);
    g.update(0.05);
    const fortStopped = g.projs.length === 0 && fastFort.x < fortWall.x;

    clearBox(4, 4, 18, 12);
    const openE = mkDummy(9.5, 7.5, 0);
    const openHp0 = openE.hp;
    const fastArrow = mkProj(8.2, 7.5, 40, 0, { kind: 'arrow', dmg: 25 });
    g.projs.push(fastArrow);
    g.update(0.05);
    ok(
      '40 t/s shot never tunnels through thin fort wall or open enemy at dt = 0.05',
      fortStopped && openE.hp < openHp0,
      { fortStopped, fortStopX: +fastFort.x.toFixed(3), enemyDmg: openHp0 - openE.hp }
    );

    // 10. Never hit enemy behind wall or thin fort wall (even within forgiving hit radius!)
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 9] = 1;
    const behindE = mkDummy(10.18, 7.5, 0);
    const behindHp0 = behindE.hp;
    const blockedShot = mkProj(7.5, 7.5, 40, 0, { kind: 'arrow', dmg: 30 });
    g.projs.push(blockedShot);
    for (let i = 0; i < 6; i++) g.update(0.05);

    clearBox(4, 4, 18, 12);
    const thinFort = makeFort('wall', 'wood', 9, 7, 0, true);
    thinFort.arms = [
      [0, -1],
      [0, 1],
    ];
    addFort(thinFort);
    const behindFortE = mkDummy(9.88, 7.5, 0);
    const behindFortHp0 = behindFortE.hp;
    const blockedFortShot = mkProj(7.8, 7.5, 40, 0, { kind: 'arrow', dmg: 30 });
    g.projs.push(blockedFortShot);
    for (let i = 0; i < 6; i++) g.update(0.05);
    ok(
      'shot never hits enemy hiding right behind wall or thin fort wall',
      behindE.hp === behindHp0 &&
        behindFortE.hp === behindFortHp0 &&
        !g.projs.includes(blockedShot) &&
        !g.projs.includes(blockedFortShot),
      {
        wallDmg: behindHp0 - behindE.hp,
        wallStopX: +blockedShot.x.toFixed(3),
        fortDmg: behindFortHp0 - behindFortE.hp,
        fortStopX: +blockedFortShot.x.toFixed(3),
      }
    );

    // 11. Enemy projectiles follow the same rules (pass low props, stop on walls, cannot hit party behind wall)
    clearBox(4, 4, 18, 12);
    g.addPrefabInstance('village_fence', 9, 7, 0);
    const ePass = g.sweepProjectileWorld(7.0, 7.5, 0.55, 11.5, 7.5, 0.55, mkProj(7.0, 7.5, 15, 0, { team: 'enemy' }));
    g.map[7 * g.MW + 10] = 1;
    const hero = g.party[0];
    hero.x = 11.18;
    hero.y = 7.5;
    hero.z = 0;
    hero.hp = hero.maxhp;
    const heroHp0 = hero.hp;
    const eShot = mkProj(7.0, 7.5, 35, 0, { team: 'enemy', kind: 'arrow', dmg: 15 });
    g.projs.push(eShot);
    for (let i = 0; i < 6; i++) g.update(0.05);
    ok('enemy projectiles pass low fences and cannot hit party behind walls', ePass === null && hero.hp === heroHp0, {
      ePass,
      heroDmg: heroHp0 - hero.hp,
    });

    // 12. Co-op host/guest agreement on active projs & stop coordinates
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 10] = 1;
    mpLeaveLobby();
    MP.role = 'host';
    MP.mode = 'waves';
    MP.running = true;
    state = 'play';
    const mpShot = mkProj(7.5, 7.5, 35, 0, { kind: 'arrow' });
    g.projs.push(mpShot);
    g.update(0.02);
    const snapMid = buildHostSnap();
    for (let i = 0; i < 6; i++) g.update(0.05);
    const snapStop = buildHostSnap();
    const hostStop = snapStop.projStops && snapStop.projStops.find(s => s[1] === mpShot.id);

    MP.role = 'guest';
    MP.lastGuestStopSeq = 0;
    MP.lastProjStops.length = 0;
    applyGuestSnap(snapMid);
    const guestSawMid = g.projs.length === 1 && g.projs[0].id === mpShot.id;
    applyGuestSnap(snapStop);
    const guestStop = MP.lastProjStops.find(s => s.id === mpShot.id);
    const guestCheck = g.sweepProjectileWorld(7.5, 7.5, 0.55, 11.5, 7.5, 0.55, mpShot);
    mpLeaveLobby();
    ok(
      'co-op host and guest agree on active projectiles and stop location',
      guestSawMid &&
        hostStop &&
        guestStop &&
        Math.abs(hostStop[2] - guestStop.x) < 1e-4 &&
        guestCheck &&
        Math.abs(guestCheck.x - guestStop.x) < 0.01,
      { hostStop, guestStop, guestCheckX: guestCheck && +guestCheck.x.toFixed(3) }
    );

    // 13. Debug view toggle via F4 & render with zero errors
    clearBox(4, 4, 18, 12);
    g.map[7 * g.MW + 10] = 1;
    g.map[8 * g.MW + 9] = 2;
    g.addPrefabInstance('village_fence', 7, 7, 0);
    g.addPrefabInstance('stone_pillar', 9, 6, 0);
    g.projDebug = false;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F4', code: 'F4', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'F4', code: 'F4', bubbles: true }));
    const onAfterKey = g.projDebug;
    const dbgShot = mkProj(6.5, 7.5, 25, 0, { kind: 'arrow' });
    g.projs.push(dbgShot);
    for (let i = 0; i < 6; i++) g.update(0.05);
    g.render();
    const traced = g.PROJ_DEBUG.traces.some(t => t.id === dbgShot.id && t.stop === 'wall');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F4', code: 'F4', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'F4', code: 'F4', bubbles: true }));
    const offAfterKey = !g.projDebug;
    ok('F4 toggles debug view and records swept projectile trace + stop reason', onAfterKey && traced && offAfterKey, {
      onAfterKey,
      traced,
      offAfterKey,
    });

    return out;
  });

  for (const r of res) check(r.ok, 'proj-collision: ' + r.name + (r.ok ? '' : ' ' + JSON.stringify(r.detail)));
  await page.close();
};
