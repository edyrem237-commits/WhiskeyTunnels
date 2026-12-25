module.exports = async ({ browser, base, check, failures }) => {
  // Open a fresh Dev test stage page for Multi-Biome, Hybrid Z-levels, Bridges, Voxel Prefabs, Translucency, and Apex Slide tests
  const dtPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  dtPage.on('pageerror', e => failures.push('devtest pageerror: ' + e.message));
  await dtPage.goto(base + 'index.html?stage=devtest', { waitUntil: 'networkidle' });
  await dtPage.evaluate(() => {
    window.__game.paused = true;
  });

  // 6. Multi-biome regions (Forest, Snow, Desert) & Snow fire-spread resistance vs Forest/Desert
  const biomeFireRes = await dtPage.evaluate(() => {
    const g = window.__game;
    const bForest = g.biomeNameAt(5, 10);
    const bSnow = g.biomeNameAt(22, 4);
    const bDesert = g.biomeNameAt(18, 17);
    // Test fire spread on Snow vs Desert over identical open grass patches
    g.setWeather('sunny');
    g.weather.wet = 0;
    const countPatchSpread = (x0, y0) => {
      let total = 0;
      for (let y = y0; y <= y0 + 4; y++)
        for (let x = x0; x <= x0 + 4; x++) {
          const idx = y * g.MW + x;
          if (g.fireTiles.has(idx) || g.map[idx] === 14) total++;
        }
      return Math.max(0, total - 4);
    };
    g.fireTiles.clear();
    g.wetTiles.clear();
    for (let y = 5; y <= 9; y++)
      for (let x = 20; x <= 24; x++) {
        g.map[y * g.MW + x] = 0;
        g.biome[y * g.MW + x] = 1;
      }
    for (const [tx, ty] of [
      [21, 6],
      [22, 6],
      [21, 7],
      [22, 7],
    ])
      g.igniteTile(tx, ty, true, null, 1.0);
    for (let i = 0; i < 70; i++) g.update(0.1);
    const snowSpread = countPatchSpread(20, 5);

    g.fireTiles.clear();
    g.wetTiles.clear();
    for (let y = 15; y <= 19; y++)
      for (let x = 20; x <= 24; x++) {
        g.map[y * g.MW + x] = 0;
        g.biome[y * g.MW + x] = 2;
      }
    for (const [tx, ty] of [
      [21, 16],
      [22, 16],
      [21, 17],
      [22, 17],
    ])
      g.igniteTile(tx, ty, true, null, 1.0);
    for (let i = 0; i < 70; i++) g.update(0.1);
    const desertSpread = countPatchSpread(20, 15);
    g.fireTiles.clear();
    return { bForest, bSnow, bDesert, snowSpread, desertSpread };
  });
  check(
    biomeFireRes.bForest === 'forest' &&
      biomeFireRes.bSnow === 'snow' &&
      biomeFireRes.bDesert === 'desert' &&
      biomeFireRes.desertSpread > biomeFireRes.snowSpread,
    'multi-biome devtest (forest/snow/desert) with Snow resisting fire spread vs Desert ' + JSON.stringify(biomeFireRes)
  );

  // 7. Hybrid Z-levels: 0.5-step walkable ramp, 1.5 cliff wall blocked, walking UNDER and OVER bridge, height-aware pickWorld & high-ground FoW
  const zLevelRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    // Start at foot of west ramp (13.5, 3.5, z=0), walk east up 0.5 -> 1.0 -> 1.5 terrace & OVER bridge (18..20, 2..3)
    m.x = 13.5;
    m.y = 3.2;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    const stepsUp = [];
    for (let tx = 14; tx <= 19; tx++) {
      // step smoothly across each 0.5 tile
      for (let k = 0; k < 10; k++) {
        m.x += 0.1;
        m.z = g.groundZ(m);
      }
      stepsUp.push(Number(m.z.toFixed(2)));
    }
    const overBridgeZ = m.z; // should be 1.5 on deck at x=19, y=3
    // Walk UNDER the same bridge at (19.5, 1.5, z=0) moving south through y=2..3
    m.x = 19.5;
    m.y = 1.5;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    for (let k = 0; k < 20; k++) {
      m.y += 0.1;
      m.z = g.groundZ(m);
    }
    const underBridgeZ = m.z; // should remain 0.0 underneath deckZ=1.5
    // High cliff (>= 1.5) from z=0 at (17, 5) trying to enter (17, 4) which has elev=1.5 must be blocked
    m.x = 17.5;
    m.y = 5.4;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = -m.c.speed * 5;
    for (let i = 0; i < 10; i++) g.update(0.025);
    const blockedByCliff = m.y >= 4.95;

    // Height-aware mouse picking on elevated 1.5 terrace at (16.5, 3.5)
    m.x = 16.5;
    m.y = 3.5;
    m.z = 1.5;
    m.vz = 0;
    g.render();
    const sTop = g.toScreenZ(16.5, 3.5, 1.5);
    const picked = g.pickWorld(sTop.x, sTop.y);

    // High-ground FoW advantage: compare visible tile count at z=1.5 vs z=0.0 at same (x,y)
    for (const p of g.party) {
      p.x = 16.5;
      p.y = 3.5;
      p.z = 0;
    }
    g.computeVis();
    let visLow = 0;
    for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) visLow++;
    for (const p of g.party) {
      p.x = 16.5;
      p.y = 3.5;
      p.z = 1.5;
    }
    g.computeVis();
    let visHigh = 0;
    for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) visHigh++;

    return { stepsUp, overBridgeZ, underBridgeZ, blockedByCliff, pickedZ: picked.z, visLow, visHigh };
  });
  check(
    zLevelRes.overBridgeZ === 1.5 &&
      zLevelRes.underBridgeZ === 0 &&
      zLevelRes.blockedByCliff &&
      zLevelRes.pickedZ === 1.5 &&
      zLevelRes.visHigh > zLevelRes.visLow,
    'hybrid Z-levels: 0.5-step ramp, walk over & under bridge, 1.5 cliff blocks 5x bhop, height-aware pickWorld, high-ground FoW ' +
      JSON.stringify(zLevelRes)
  );

  // 8. Unified partial translucency (party inside enterable building + FoW-gated cursor hover!)
  const occRes = await dtPage.evaluate(() => {
    const g = window.__game;
    const cabin = g.worldPrefabs.find(p => p.id === 'timber_cabin');
    const key = cabin.id + '@' + cabin.x + ',' + cabin.y;
    // Move party inside timber_cabin (x: 8..13, y: 1..6)
    for (const p of g.party) {
      p.x = 10.5;
      p.y = 3.5;
      p.z = 0;
    }
    g.computeVis();
    g.setMouse(0, 0, false);
    g.render();
    const partyInsideFade = !!g.lastOcclusion.prefabs.get(key);

    // Move party away so cabin interior is NOT visible in FoW (vis = 0), hover cursor over cabin -> MUST NOT fade!
    for (const p of g.party) {
      p.x = 28.5;
      p.y = 18.5;
      p.z = 0;
    }
    g.computeVis();
    for (let ty = cabin.y; ty < cabin.y + cabin.d; ty++)
      for (let tx = cabin.x; tx < cabin.x + cabin.w; tx++) {
        g.seen[ty * g.MW + tx] = 1;
        g.vis[ty * g.MW + tx] = 0;
      }
    g.render();
    const cs = g.toScreenZ(cabin.x + 2.5, cabin.y + 2.5, 1.5);
    g.setMouse(cs.x, cs.y, false);
    g.render();
    const hoverUnseenFade = !!g.lastOcclusion.prefabs.get(key);

    // Now mark one interior tile visible in FoW (vis = 1), hover cursor over cabin -> MUST fade!
    g.vis[(cabin.y + 2) * g.MW + (cabin.x + 2)] = 1;
    g.render();
    const hoverSeenFade = !!g.lastOcclusion.prefabs.get(key);
    g.setMouse(0, 0, false);
    return { partyInsideFade, hoverUnseenFade, hoverSeenFade };
  });
  check(
    occRes.partyInsideFade && !occRes.hoverUnseenFade && occRes.hoverSeenFade,
    'unified partial translucency: fades when party inside & on cursor hover ONLY when interior is FoW-visible ' +
      JSON.stringify(occRes)
  );

  // 8b. Large assets partially in vision: strips/tiles must not all share one max visibility
  const partialFogRes = await dtPage.evaluate(() => {
    const g = window.__game;
    const litCorner = (tx, ty) => {
      for (let i = 0; i < g.seen.length; i++) {
        g.seen[i] = 1;
        g.vis[i] = 0;
        g.visFade[i] = 0;
      }
      const idx = ty * g.MW + tx;
      g.vis[idx] = 1;
      g.visFade[idx] = 1;
    };
    window.WT_DEV.tpBay('structures');
    window.WT_DEV.setTime(2 * 3600);
    const hall = g.structures.find(s => s.id === 'guild_hall');
    if (!hall) return { bad: 'no guild_hall' };
    litCorner(Math.floor(hall.x), Math.floor(hall.y + hall.d - 1));
    for (const p of g.party) {
      p.x = hall.x + hall.w * 0.5;
      p.y = hall.y - 4;
      p.z = 0;
    }
    g.render();
    const hallImg = structImage(hall);
    const structVs = g.draws.filter(d => d.struct === hallImg && d.w).map(d => d.v);
    const structSpread = structVs.length ? Math.max(...structVs) - Math.min(...structVs) : 0;

    const cabin = g.worldPrefabs.find(p => p.id === 'timber_cabin' && p.x === 8);
    if (!cabin) return { bad: 'no timber_cabin', structSpread, structN: structVs.length };
    litCorner(Math.floor(cabin.x), Math.floor(cabin.y + cabin.d - 1));
    for (const p of g.party) {
      p.x = cabin.x + cabin.w + 2;
      p.y = cabin.y + cabin.d * 0.5;
      p.z = 0;
    }
    g.render();
    const prefabVs = g.draws.filter(d => d.pinst === cabin && d.pbox && d.w !== 0).map(d => d.v);
    const prefabSpread = prefabVs.length ? Math.max(...prefabVs) - Math.min(...prefabVs) : 0;
    const structAllLit = structVs.length > 0 && structVs.every(v => v > 0.89);
    const prefabAllLit = prefabVs.length > 0 && prefabVs.every(v => v > 0.89);
    const structSomeDark = structVs.some(v => v < 0.45);
    const prefabSomeDark = prefabVs.some(v => v < 0.45);
    return {
      structSpread,
      structN: structVs.length,
      prefabSpread,
      prefabN: prefabVs.length,
      structAllLit,
      prefabAllLit,
      structSomeDark,
      prefabSomeDark,
    };
  });
  check(
    partialFogRes.structN > 2 &&
      partialFogRes.prefabN > 2 &&
      !partialFogRes.structAllLit &&
      !partialFogRes.prefabAllLit &&
      partialFogRes.structSomeDark &&
      partialFogRes.prefabSomeDark &&
      partialFogRes.structSpread > 0.04 &&
      partialFogRes.prefabSpread > 0.04,
    'large assets in fog: only tiles/strips under lit ground reveal, not the whole footprint at once ' +
      JSON.stringify(partialFogRes)
  );

  // 9. Requirement A (C slide key + Ctrl+S/D/F/R/W blocked in gameplay) & Requirement B (0.25s slide peak -> decay into a crouch; a late jump leaves at sprint speed)
  const apexCtrlRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    const baseSp = m.c.speed;
    // Clear flat strip for Apex slide test
    for (let y = 10; y <= 14; y++)
      for (let x = 2; x <= 20; x++) {
        g.map[y * g.MW + x] = 0;
        g.elev[y * g.MW + x] = 0;
      }
    // Test Ctrl+S/D/F/R/W defaultPrevented in gameplay
    const prevented = {};
    for (const k of ['s', 'd', 'f', 'r', 'w']) {
      const ev = new KeyboardEvent('keydown', {
        key: k,
        code: 'Key' + k.toUpperCase(),
        ctrlKey: true,
        cancelable: true,
      });
      window.dispatchEvent(ev);
      prevented[k] = ev.defaultPrevented;
      g.setKey(k, false);
    }
    g.setKey('control', false); // held by the Ctrl+W guard
    g.setKey(KB.up, false);

    // Built-in 'c' key: sprint, slide, decay, then a jump at the end of the slide
    m.x = 4;
    m.y = 12;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideCdT = 0;
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    g.setKey('c', true);
    // Run 0.20s inside the 0.25s Apex peak window
    for (let i = 0; i < 4; i++) g.update(0.05);
    const peakSp = Math.hypot(m.vx, m.vy);
    const cSlideActive = m.sliding;
    // Keep sliding past 0.25s (another 0.35s) -> speed should decay noticeably
    for (let i = 0; i < 7; i++) g.update(0.05);
    const decayedSp = Math.hypot(m.vx, m.vy);
    // Jump out of the decayed slide: back to sprint speed, not to the slide's peak
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const lateJumpSp = Math.hypot(m.vx, m.vy);
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    g.setKey('c', false);
    return { prevented, baseSp, cSlideActive, peakSp, decayedSp, lateJumpSp, maxAllowed: baseSp * 5 };
  });
  check(
    Object.values(apexCtrlRes.prevented).every(Boolean) &&
      apexCtrlRes.cSlideActive &&
      apexCtrlRes.peakSp > apexCtrlRes.baseSp * 1.4 &&
      apexCtrlRes.decayedSp < apexCtrlRes.peakSp * 0.85 &&
      apexCtrlRes.lateJumpSp >= apexCtrlRes.baseSp * 1.5 &&
      apexCtrlRes.lateJumpSp < apexCtrlRes.peakSp * 0.75,
    'Firefox/Chrome Ctrl+S/D/F/R/W guard + C key slide -> decay -> late jump at sprint speed ' +
      JSON.stringify(apexCtrlRes)
  );

  // 9b. Stamina costs for sliding and jumping (and blocking when stamina is insufficient)
  const stamMoveRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    m.x = 6;
    m.y = 12;
    m.z = 0;
    m.vz = 0;
    m.vx = 0;
    m.vy = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.sta = 100;
    m.staT = 0;
    // Slide deducts SLIDE_STAM_COST (14)
    m.vx = m.c.speed * 1.6;
    g.setKey(KB.sprint, true);
    g.setKey(KB.right, true);
    g.setKey('c', true);
    g.update(0.025);
    const staAfterSlide = m.sta;
    const slidWithSta = m.sliding;
    g.setKey('c', false);
    g.setKey(KB.right, false);
    // Reset to grounded non-sliding and test standalone jump deducts JUMP_STAM_COST (12)
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.z = 0;
    m.vz = 0;
    m.sta = 100;
    m.staT = 0;
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const staAfterJump = m.sta;
    const jumpedWithSta = m.vz > 0;
    // Insufficient stamina (< cost) blocks both initiating a slide and jumping
    m.z = 0;
    m.vz = 0;
    m.sliding = false;
    m.slideT = 0;
    m.slideGraceT = 0;
    m.slideCdT = 0;
    m.sta = 5;
    m.staT = 1;
    m.vx = m.c.speed * 1.6;
    g.setKey(KB.right, true);
    g.setKey('c', true);
    g.update(0.025);
    const slidLowSta = m.sliding;
    g.setKey('c', false);
    g.setKey(KB.right, false);
    m.jumpBufT = g.MOVE.jumpBuf;
    g.update(0.025);
    const jumpedLowSta = m.vz > 0;
    g.setKey(KB.sprint, false);
    return {
      slideCost: actionCost(m, g.SLIDE_STAM_COST),
      jumpCost: actionCost(m, g.JUMP_STAM_COST),
      staAfterSlide,
      slidWithSta,
      staAfterJump,
      jumpedWithSta,
      slidLowSta,
      jumpedLowSta,
    };
  });
  check(
    stamMoveRes.slidWithSta &&
      stamMoveRes.staAfterSlide <= 100 - stamMoveRes.slideCost + 0.4 &&
      stamMoveRes.jumpedWithSta &&
      stamMoveRes.staAfterJump <= 100 - stamMoveRes.jumpCost + 0.4 &&
      !stamMoveRes.slidLowSta &&
      !stamMoveRes.jumpedLowSta,
    'sliding and jumping deduct their share of stamina and are blocked when stamina is insufficient ' +
      JSON.stringify(stamMoveRes)
  );

  // 9c. Crouch: C or Ctrl without a sprint never slides, halves walking speed and returns stamina 1.4x as fast;
  // sprinting jumps gain no speed; and game keys still work while Ctrl is held to crouch
  const crouchRes = await dtPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0);
    const m = g.ctrl;
    const reset = () =>
      Object.assign(m, {
        x: 4,
        y: 12,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        sta: 20,
        staT: 0,
        sliding: false,
        slideGraceT: 0,
        slideCdT: 0,
      });
    const regen = key => {
      reset();
      if (key) g.setKey(key, true);
      g.update(0.025);
      const from = m.sta;
      for (let i = 0; i < 20; i++) g.update(0.025);
      const out = { gain: m.sta - from, crouch: m.crouch, sliding: m.sliding };
      if (key) g.setKey(key, false);
      return out;
    };
    const stand = regen(null),
      c = regen('c'),
      ctrlKey = regen('control');
    reset();
    g.setKey(KB.right, true);
    g.setKey('c', true);
    let slid = false;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      slid ||= m.sliding;
    }
    const crouchSpeed = Math.hypot(m.vx, m.vy) / m.c.speed;
    g.setKey('c', false);
    // sprinting jump, no slide
    reset();
    m.sta = m.c.stamina;
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 12; i++) g.update(0.025);
    m.jumpBufT = g.MOVE.jumpBuf;
    let airSpeed = 0;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      if (m.z > 0) airSpeed = Math.max(airSpeed, Math.hypot(m.vx, m.vy) / m.c.speed);
    }
    g.setKey(KB.sprint, false);
    g.setKey(KB.right, false);
    for (let i = 0; i < 20; i++) g.update(0.025);
    // slide cooldown: letting go and pressing crouch again right away crouches; a second later it slides
    const trySlide = () => {
      Object.assign(m, { x: 4, z: 0, vz: 0, vx: m.c.speed * 1.6, vy: 0, sta: m.c.stamina });
      g.setKey('c', true);
      g.update(0.025);
      const started = m.sliding;
      g.setKey('c', false);
      g.update(0.025);
      return started;
    };
    reset();
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    const slides = [trySlide(), trySlide()];
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    for (let i = 0; i < 42; i++) g.update(0.025);
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    slides.push(trySlide());
    g.setKey(KB.right, false);
    g.setKey(KB.sprint, false);
    // spread: crouching narrows musket (hip and aimed) and bow cones
    const cone = crouch => {
      const o = { crouch, aimTime: null };
      return [musketSpread(o), musketSpread({ ...o, aimTime: 2 }), bowDrawMetrics(1, steadiness(o)).spreadRad];
    };
    const wide = cone(false),
      spread = cone(true).map((v, i) => +(v / wide[i]).toFixed(3));
    // Ctrl held to crouch + the build key must still open build mode
    const press = type =>
      window.dispatchEvent(
        new KeyboardEvent(type, { key: KB.build, code: 'KeyB', ctrlKey: true, cancelable: true, bubbles: true })
      );
    const before = buildOn;
    const blocked = !press('keydown');
    press('keyup');
    const toggled = buildOn !== before;
    press('keydown');
    press('keyup');
    return { stand, c, ctrlKey, slid, crouchSpeed, airSpeed, blocked, toggled, slides, spread, key: KB_DEFAULT.slide };
  });
  check(
    !crouchRes.stand.crouch &&
      [crouchRes.c].every(x => x.crouch && !x.sliding && Math.abs(x.gain / crouchRes.stand.gain - 1.4) < 0.01) &&
      !crouchRes.ctrlKey.crouch &&
      !crouchRes.slid &&
      Math.abs(crouchRes.crouchSpeed - 0.5) < 0.02 &&
      crouchRes.airSpeed > 1.5 &&
      crouchRes.airSpeed <= 1.61 &&
      crouchRes.blocked &&
      crouchRes.toggled &&
      crouchRes.slides.join() === 'true,false,true' &&
      crouchRes.spread.every(v => v === 0.7) &&
      crouchRes.key === 'c',
    'crouch: no slide without sprint, half speed, 1.4x stamina regen, plain jumps gain no speed, Ctrl alone does not crouch, Ctrl + game keys work, 1 s slide cooldown, 30% tighter spread ' +
      JSON.stringify(crouchRes)
  );
  await dtPage.close();
};
