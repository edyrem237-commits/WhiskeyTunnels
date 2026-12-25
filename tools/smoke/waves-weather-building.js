const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ browser, base, check, failures, shots }) => {
  // 11. 4x Procedural Noise-Generated Zombie Map, Weather/Day-Night, Magic/Weapon FX + Dagger, G-Book 2nd Cursor, Building Overhaul
  const shotDir = process.env.SMOKE_SHOTS_DIR || path.join(os.tmpdir(), 'whiskeytunnels-shots');
  fs.mkdirSync(shotDir, { recursive: true });
  const zPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  zPage.on('pageerror', e => failures.push('zombie overhaul pageerror: ' + e.message));
  await zPage.goto(base + '?stage=devtest', { waitUntil: 'networkidle' });
  await zPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.setMode('waves');
    g.startRun();
    g.buildWaves(133742);
  });

  // A. 4x Procedural Zombie Map (144x144 = 4x 72x72) + features + randomization across seeds
  const mapRes = await zPage.evaluate(() => {
    const g = window.__game;
    const W = g.MW,
      H = g.MH;
    let hills = 0,
      river = 0,
      snow = 0,
      cliffs = 0,
      mountains = 0,
      trees = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const z = g.elev[i];
        if (z >= 0.5 && z <= 1.5) hills++;
        if (z >= 2.5) mountains++;
        if (g.map[i] === 11) river++;
        if (g.biome[i] === 1) snow++;
        if (g.map[i] === 2) trees++;
        if (Math.abs(z - g.elev[i + 1]) >= 1.5 || Math.abs(z - g.elev[i + W]) >= 1.5) cliffs++;
      }
    }
    const wfCount = g.waterfalls.length;
    const sig1 = Array.from(g.elev.slice(0, 400)).join(',');
    g.buildWaves(998877);
    const sig2 = Array.from(g.elev.slice(0, 400)).join(',');
    g.buildWaves(133742);
    // Move camera near waterfall + river + snow/hills for crisp world screenshot
    if (g.waterfalls.length) {
      const wf = g.waterfalls[0];
      g.ctrl.x = wf.x + 2.5;
      g.ctrl.y = wf.y + 2.5;
      g.ctrl.z = g.elevAt(Math.floor(g.ctrl.x), Math.floor(g.ctrl.y));
    }
    g.setWeather('sunny');
    g.setDayTime(90);
    g.computeVis();
    g.render();
    return { W, H, hills, river, wfCount, snow, cliffs, mountains, trees, randomized: sig1 !== sig2 };
  });
  check(
    mapRes.W === 144 &&
      mapRes.H === 144 &&
      mapRes.hills > 200 &&
      mapRes.river > 80 &&
      mapRes.wfCount >= 1 &&
      mapRes.snow > 500 &&
      mapRes.cliffs > 20 &&
      mapRes.mountains > 5 &&
      mapRes.trees > 500 &&
      mapRes.randomized,
    '4x procedural Zombie map (144x144) generates hills, river, waterfall, snow biome, cliffs, mountain(s), varied trees & randomizes across seeds ' +
      JSON.stringify(mapRes)
  );
  await zPage.screenshot({ path: path.join(shotDir, '1-zombie-4x-world.png') });

  // Performance pass: far zombies are simulated less often but still advance at the same pace, the deck mask agrees
  // with the deck Map, and the rain draws from a small cache of slanted sheet tiles.
  const perfRes = await zPage.evaluate(() => {
    const g = window.__game;
    const m = g.ctrl;
    // the whole party beside the player, a far zombie and a near one, then 2 s of simulation
    for (const p of g.party) {
      p.x = m.x;
      p.y = m.y;
      p.z = m.z;
    }
    ents.length = 0;
    spawnZombieEdge();
    const far = ents[ents.length - 1];
    // put it on open ground at least 65 tiles away
    for (let i = 0; i < g.MW * g.MH; i++) {
      const tx = i % g.MW,
        ty = Math.floor(i / g.MW);
      if (Math.max(Math.abs(tx - m.x), Math.abs(ty - m.y)) < 65 || solid(tx, ty) || g.map[i] === 11) continue;
      far.x = tx + 0.5;
      far.y = ty + 0.5;
      far.z = g.elevAt(tx, ty);
      break;
    }
    spawnZombieEdge();
    const near = ents[ents.length - 1];
    near.x = m.x + 3;
    near.y = m.y;
    const farStep = zombieLodStep(far),
      nearStep = zombieLodStep(near);
    const d0 = Math.hypot(far.x - m.x, far.y - m.y);
    for (let i = 0; i < 120; i++) {
      g.update(1 / 60);
      for (const p of g.party) p.hp = p.maxhp;
    }
    const d1 = Math.hypot(far.x - m.x, far.y - m.y);
    let deckOk = true;
    for (const [k, dk] of g.decks) if (g.deckAt(k % g.MW, Math.floor(k / g.MW)) !== dk) deckOk = false;
    let nonDeck = 0;
    for (let i = 0; i < g.MW * g.MH; i += 97)
      if (!g.decks.has(i) && g.deckAt(i % g.MW, Math.floor(i / g.MW))) nonDeck++;
    g.setWeather('thunder');
    for (let i = 0; i < 90; i++) {
      weather.wind = Math.sin(i / 9) * 1.2;
      g.render();
    }
    const drops = rainN,
      cap = RAIN_MAX;
    g.setWeather('sunny');
    return {
      farStep,
      nearStep,
      d0: +d0.toFixed(1),
      d1: +d1.toFixed(1),
      deckOk,
      decks: g.decks.size,
      nonDeck,
      drops,
      cap,
    };
  });
  check(
    perfRes.farStep > 1 &&
      perfRes.nearStep === 1 &&
      perfRes.d1 < perfRes.d0 - 1 &&
      perfRes.deckOk &&
      perfRes.nonDeck === 0 &&
      perfRes.drops > 0 &&
      perfRes.drops <= perfRes.cap,
    'perf pass: far zombies run at a lower rate but still close in, deck mask matches the deck map, rain stays within its pool of drops ' +
      JSON.stringify(perfRes)
  );

  // Fullscreen pass: spread-out path searches agree with one done in a single go, a changed tile repaints its cached
  // ground cell, and a render scale below 100% shrinks the world canvas while the HUD keeps a full-size one.
  const fullRes = await zPage.evaluate(() => {
    const g = window.__game;
    const A = makeFlow(),
      B = makeFlow();
    flowStart(A, [ctrl], true, 60);
    flowStart(B, [ctrl], true, 60);
    const whole = flowRun(A, Infinity);
    let part = null,
      slices = 0;
    while (!part && slices < 1e4) {
      part = flowRun(B, 200);
      slices++;
    }
    let differ = 0,
      reached = 0;
    for (let i = 0; i < whole.length; i++) {
      if (whole[i] !== part[i]) differ++;
      if (whole[i] >= 0) reached++;
    }

    for (let i = 0; i < 8; i++) g.render();
    const tx = Math.floor(ctrl.x) + 1,
      ty = Math.floor(ctrl.y),
      t = ty * g.MW + tx,
      gx = Math.floor(((tx - ty) * HW) / GROUND_PX),
      gy = Math.floor(((tx + ty + 1) * HH) / GROUND_PX),
      cell = groundCells.get(gx * 65536 + gy),
      before = cell && cell.sign,
      kind = g.map[t];
    g.map[t] = kind === 11 ? 0 : 11;
    for (let i = 0; i < 40; i++) g.render();
    const repainted = !!cell && cell.sign !== before;
    g.map[t] = kind;
    for (let i = 0; i < 40; i++) g.render();
    const restored = !!cell && cell.sign === before;

    const was = SET.renderScale;
    SET.renderScale = '16';
    applyRenderScale();
    g.render();
    const ui = /** @type {HTMLCanvasElement} */ (document.getElementById('ui'));
    const small = cv.width === Math.ceil((innerWidth * 16) / 22) && ui.width === innerWidth && !ui.hidden;
    SET.renderScale = '22';
    applyRenderScale();
    g.render();
    const full = cv.width === innerWidth && ui.hidden;
    // Auto: slow frames step down; a step that does not help is taken back
    SET.renderScale = 'auto';
    applyRenderScale();
    const state0 = state;
    state = 'play';
    for (let i = 0; i < AUTO_WINDOW; i++) tickRenderScale(30);
    const down = renderScale < 1;
    for (let i = 0; i < AUTO_WINDOW; i++) tickRenderScale(30);
    const back = renderScale === 1;
    state = state0;
    SET.renderScale = was;
    applyRenderScale();
    return { differ, reached, slices, repainted, restored, small, full, down, back };
  });
  check(
    fullRes.differ === 0 &&
      fullRes.reached > 100 &&
      fullRes.slices > 1 &&
      fullRes.repainted &&
      fullRes.restored &&
      fullRes.small &&
      fullRes.full &&
      fullRes.down &&
      fullRes.back,
    'fullscreen pass: sliced path search matches a whole one, changed ground repaints, render scale keeps the HUD sharp and Auto takes back a step that does not help ' +
      JSON.stringify(fullRes)
  );

  // Performance pass: the world map covers the screen, so the world under it isn't drawn
  const coverRes = await zPage.evaluate(() => {
    const g = window.__game;
    const was = dialogue;
    g.render();
    const drawn = drawN;
    let queued = 0;
    const real2 = window.drawGround,
      map0 = window.drawWorldMap;
    window.drawGround = () => queued++;
    window.drawWorldMap = () => {};
    dialogue = /** @type {any} */ ({ kind: 'map' });
    g.render();
    dialogue = was;
    window.drawGround = real2;
    window.drawWorldMap = map0;
    return { drawn, queued };
  });
  check(coverRes.queued === 0, 'performance pass: nothing is drawn under the world map ' + JSON.stringify(coverRes));

  // B. Weather & 5m Day/Night Cycle + Harsh Night FoW without torch vs with torch + Muffled Dungeon Weather
  const wnRes = await zPage.evaluate(() => {
    const g = window.__game;
    const c = g.ctrl;
    c.x = 72.5;
    c.y = 72.5;
    c.z = 0;
    const countVis = () => {
      let n = 0;
      for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) n++;
      return n;
    };
    g.setDayTime(60); // Day
    const dayNight = g.isNight();
    const origOff = c.eq.offhand;
    c.eq.offhand = null;
    g.computeVis();
    const dayVisNoTorch = countVis();

    g.setDayTime(420); // Night (5m day = 300s, 5m night = 300..600s)
    const nightFlag = g.isNight();
    const nf = g.nightFactor();
    g.computeVis();
    const nightVisNoTorch = countVis();

    c.eq.offhand = 'torch';
    g.computeVis();
    const nightVisWithTorch = countVis();
    g.setWeather('thunder');
    g.update(0.05);
    const surfaceAudio = Object.assign({}, g.weatherAudioState);
    g.render();
    c.eq.offhand = origOff;
    return {
      dayNight,
      nightFlag,
      nf,
      dayVisNoTorch,
      nightVisNoTorch,
      nightVisWithTorch,
      surfaceMuffled: surfaceAudio.muffled,
      surfaceLp: surfaceAudio.lowpassHz,
    };
  });
  await zPage.screenshot({ path: path.join(shotDir, '2-night-torch-weather.png') });
  const dungeonWeather = await zPage.evaluate(() => {
    const g = window.__game;
    g.setMode('dungeon');
    g.setDepth(1);
    g.setDayTime(420); // should NOT make dungeon night
    g.setWeather('thunder');
    g.update(0.05);
    return {
      dungeonNightFactor: g.nightFactor(),
      muffled: g.weatherAudioState.muffled,
      active: g.weatherAudioState.active,
      lowpassHz: g.weatherAudioState.lowpassHz,
    };
  });
  check(
    !wnRes.dayNight &&
      wnRes.nightFlag &&
      wnRes.nf === 1 &&
      wnRes.nightVisNoTorch < wnRes.dayVisNoTorch * 0.35 &&
      wnRes.nightVisWithTorch > wnRes.nightVisNoTorch * 1.6 &&
      !wnRes.surfaceMuffled &&
      dungeonWeather.dungeonNightFactor === 0 &&
      dungeonWeather.active &&
      dungeonWeather.muffled &&
      dungeonWeather.lowpassHz <= 400,
    'weather & 5m day/night cycle: harsh night FoW without torch vs with torch, dungeon has no day/night & muffled thunder/rain ' +
      JSON.stringify({ ...wnRes, ...dungeonWeather })
  );

  // C. Magic FX (fire dark smoke+blaze, water splash+puddles, air gust), Weapon FX (slash/tracer), Caster secondary dagger
  const fxDaggerRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setMode('waves');
    g.startRun();
    g.buildWaves(133742);
    g.setDayTime(90);
    g.setWeather('sunny');
    g.setCtrl(1); // Mage
    const mage = g.ctrl;
    const magePrimary = mage.eq.weapon;
    const mageSecondary = mage.eq.secondary;
    const dagger = window.WT_DEFAULTS.items.dagger;
    const sword = window.WT_DEFAULTS.items.iron_sword;
    mage.mana = 200;
    mage.known.fireball = true; // tier 3: learned at level 5, granted here for the FX check
    g.castSpell(mage, 'fireball', mage.x + 4, mage.y);
    g.castSpell(mage, 'water', mage.x, mage.y + 4);
    // held spells take one at a time: let the whip lash before the wind gathers
    const early = new Set();
    for (let i = 0; i < 16; i++) {
      g.update(0.05);
      for (const f of g.fx) early.add(f.kind);
    }
    g.castSpell(mage, 'air', mage.x + 3, mage.y + 3);
    // Melee dagger combo smear (drawn with the blade, not an effect) + Knight/Bow tracer
    mage.hand = 'secondary';
    mage.sta = 100;
    g.startSwing(mage, 'right');
    let hasDarkSmoke = early.has('dark_smoke'),
      hasBlaze = early.has('blaze'),
      hasSplash = early.has('splash'),
      hasGust = false,
      hasSlash = false;
    for (let i = 0; i < 30; i++) {
      g.update(0.05); // long enough for the gust to charge
      if (g.fx.some(f => f.kind === 'dark_smoke')) hasDarkSmoke = true;
      if (g.fx.some(f => f.kind === 'blaze')) hasBlaze = true;
      if (g.fx.some(f => f.kind === 'splash')) hasSplash = true;
      if (g.fx.some(f => f.kind === 'gust')) hasGust = true;
      if (mage.atk && mage.atk.fig && mage.atk.smear > 0 && mage.atk.t > mage.atk.wind) hasSlash = true;
    }
    const puddleCount = g.puddles.length;
    // Also test bow tracer
    mage.atk = null;
    mage.eq.secondary = 'shortbow';
    mage.hand = 'secondary';
    g.startSwing(mage, 'right');
    const hasTracer = g.fx.some(f => f.kind === 'tracer');
    mage.eq.secondary = 'dagger';
    // every element throws its own layered effects (fire: lots of sparks), and weapon sprites draw
    g.fx.length = 0;
    g.castSpell(mage, 'fireball', mage.x + 4, mage.y);
    const fireSparks = g.fx.filter(f => f.kind === 'spark_streak').length;
    const elKinds = {};
    for (const el of ['fire', 'water', 'air', 'earth', 'clerical']) {
      g.fx.length = 0;
      fxImpact(el, mage.x + 3, mage.y, 1.8);
      elKinds[el] = g.fx.length;
    }
    const icons = Weapons2D.shapes.every(s => {
      const id = Object.keys(IT).find(k => IT[k].type === 'weapon' && IT[k].shape === s);
      return !id || !!Weapons2D.icon(id);
    });
    g.render();
    return {
      magePrimary,
      mageSecondary,
      daggerDmg: dagger.damage,
      swordDmg: sword.damage,
      daggerSta: dagger.staminaCost,
      swordSta: sword.staminaCost,
      hasDarkSmoke,
      hasBlaze,
      hasSplash,
      hasGust,
      hasSlash,
      hasTracer,
      puddleCount,
      fireSparks,
      elKinds,
      icons,
    };
  });
  check(
    fxDaggerRes.magePrimary === 'tome' &&
      fxDaggerRes.mageSecondary === 'dagger' &&
      fxDaggerRes.daggerDmg < fxDaggerRes.swordDmg &&
      fxDaggerRes.daggerSta < fxDaggerRes.swordSta &&
      fxDaggerRes.hasDarkSmoke &&
      fxDaggerRes.hasBlaze &&
      fxDaggerRes.hasSplash &&
      fxDaggerRes.hasGust &&
      fxDaggerRes.hasSlash &&
      fxDaggerRes.hasTracer &&
      fxDaggerRes.fireSparks >= 20 &&
      Object.values(fxDaggerRes.elKinds).every(n => n > 5) &&
      fxDaggerRes.icons &&
      fxDaggerRes.puddleCount > 0,
    'magic FX (fire dark_smoke+blaze, water splash+puddles, air gust), weapon FX (slash+tracer), and caster secondary dagger ' +
      JSON.stringify(fxDaggerRes)
  );

  // D. Lock-and-draw page at the cursor + glyph cast on the locked tile + Fatigue Sapping AoE teammate assist
  const glyphRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(1); // Mage
    const mage = g.ctrl;
    mage.mana = 200;
    mage.ink = 50;
    g.openBook();
    const tx = g.book.x,
      ty = g.book.y;
    const L = g.bookLayout();
    const stroke = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      stroke.push({ x: L.px + L.pw * 0.5 + Math.cos(a) * 60, y: L.py + L.ph * 0.5 + Math.sin(a) * 60 });
    }
    g.book.strokes.push(stroke);
    g.render();
    const inkBefore = mage.ink;
    const casted = g.closeBook(true);
    const ringAtTile = g.fx.some(f => f.kind === 'ring' && Math.hypot(f.x - tx, f.y - ty) < 0.25);
    return { glyphKey: KB.ultimate, casted, inkSpent: inkBefore - mage.ink, ringAtTile };
  });
  await zPage.screenshot({ path: path.join(shotDir, '3-glyph-book-cursor-fx.png') });
  const aoeFatigueRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.closeBook(false);
    g.setCtrl(2); // Cleric
    const cleric = g.ctrl;
    cleric.spell = 'fatigue_sapping';
    cleric.hand = 'spell';
    cleric.mana = 150;
    const a1 = g.party[0],
      a2 = g.party[1];
    a1.x = cleric.x + 2.0;
    a1.y = cleric.y;
    a1.sta = 15;
    a2.x = cleric.x + 3.0;
    a2.y = cleric.y + 0.5;
    a2.sta = 15;
    g.setAuxCursor(cleric.x + 2.5, cleric.y + 0.2);
    g.setMouse(400, 300, true);
    for (let i = 0; i < 30; i++) g.update(0.05);
    g.setMouse(0, 0, false);
    return { a1Sta: a1.sta, a2Sta: a2.sta, activeCount: g.fatigueZone ? g.fatigueZone.count : 0 };
  });
  check(
    glyphRes.glyphKey === 'q' &&
      glyphRes.casted &&
      glyphRes.inkSpent > 0 &&
      glyphRes.ringAtTile &&
      aoeFatigueRes.a1Sta > 21 &&
      aoeFatigueRes.a2Sta > 21,
    'Q locks a tile and casts the drawn glyph on it, and Fatigue Sapping AoE assists multiple teammates ' +
      JSON.stringify({ ...glyphRes, ...aoeFatigueRes })
  );

  // E. Building Overhaul: 1x1 wooden plank (1 wood), 5s retained build effort, 1x2 palisades (grid/free + 1.1 auto-connect), 1x2 gate & door, iron variants
  const buildRes = await zPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0); // Knight
    const c = g.ctrl;
    c.x = 72.5;
    c.y = 72.5;
    g.res.wood = 80;
    g.res.iron = 80;
    // Place 1x1 wooden plank via placeFort() -> costs 1 wood & starts as unbuilt blueprint (effort=0)
    g.setBuild({ on: true, kind: 0, mat: 'wood', grid: true, rot: 0 });
    const woodBefore = g.res.wood;
    const scPlank = g.toScreen(c.x + 2, c.y);
    g.setMouse(scPlank.x, scPlank.y, false);
    g.update(0.016);
    const placedPlank = g.placeFort();
    const woodSpentPlank = woodBefore - g.res.wood;
    const plankBp = g.forts[g.forts.length - 1];
    const bpStartsUnbuilt = !plankBp.built && plankBp.effort === 0 && plankBp.effortMax === 5;
    // Hold interact (F) for 2.0s -> effort ~ 2.0s
    g.setBuild({ on: false });
    g.setKey(KB.interact, true);
    for (let i = 0; i < 40; i++) g.update(0.05);
    const effortMid = plankBp.effort;
    // Interrupt (release F) for 0.5s -> effort is retained!
    g.setKey(KB.interact, false);
    for (let i = 0; i < 10; i++) g.update(0.05);
    const effortRetained = plankBp.effort;
    // Resume holding F for 3.2s -> completes blueprint!
    g.setKey(KB.interact, true);
    for (let i = 0; i < 64; i++) g.update(0.05);
    g.setKey(KB.interact, false);
    const plankCompleted = plankBp.built;

    // 1x2 palisades auto-connect within 1.1 tiles + gate connects to palisade + door connects to wall + iron variants
    const pal1 = g.addFort('palisade', 'wood', c.x - 2.0, c.y - 2.0, 0, true);
    const pal2 = g.addFort('palisade', 'iron', c.x + 0.6, c.y - 2.0, 0, true); // endpoint gap = 0.6 <= 1.1!
    const gateIron = g.addFort('gate', 'iron', c.x + 3.2, c.y - 2.0, 0, true); // endpoint gap = 0.6 <= 1.1!
    g.addFort('wall', 'wood', c.x - 2.0, c.y + 2.0, 0, true);
    const doorIron = g.addFort('door', 'iron', c.x - 0.1, c.y + 2.0, 0, true); // connects to wall!
    // Also place one active blueprint mid-progress (2.5/5.0s) for screenshot 4
    const bpShow = g.addFort('palisade', 'wood', c.x + 2.0, c.y + 2.0, 0, false);
    bpShow.effort = 2.5;
    g.render();
    return {
      placedPlank,
      woodSpentPlank,
      bpStartsUnbuilt,
      effortMid: Number(effortMid.toFixed(2)),
      effortRetained: Number(effortRetained.toFixed(2)),
      plankCompleted,
      pal1Len: pal1.len,
      pal1Links: pal1.links.length,
      gateLinks: gateIron.links.length,
      doorLinks: doorIron.links.length,
      ironStronger: pal2.maxhp > pal1.maxhp && gateIron.mat === 'iron' && doorIron.mat === 'iron',
    };
  });
  await zPage.screenshot({ path: path.join(shotDir, '4-building-overhaul.png') });
  check(
    buildRes.placedPlank &&
      buildRes.woodSpentPlank === 1 &&
      buildRes.bpStartsUnbuilt &&
      buildRes.effortMid >= 1.9 &&
      buildRes.effortRetained >= 1.9 &&
      buildRes.plankCompleted &&
      buildRes.pal1Len === 2 &&
      buildRes.pal1Links >= 1 &&
      buildRes.gateLinks >= 1 &&
      buildRes.doorLinks >= 1 &&
      buildRes.ironStronger,
    'building overhaul: 1x1 plank (1 wood), 5s retained effort, 1x2 palisades/gate/door auto-connect within 1.1 tiles & iron variants ' +
      JSON.stringify(buildRes)
  );

  // Progression: cap 20, per-enemy XP, spell tiers + learning, level 5 power spikes, mana skills
  const progRes = await zPage.evaluate(() => {
    const mk = cid => makeMember({ cid, subclass: cid, gender: 'Unspecified' }, false);
    const lvUp = (m, to) => {
      const from = m.level;
      m.level = to;
      m.points += (to - from) * LV.pointsPerLevel;
      applyLevelGrowth(m, to - from);
      gainLevelPerks(m, from, to);
    };
    const mage = mk('mage');
    const startKnown = Object.keys(mage.known).sort().join();
    // buy every dot on the way to a technique, as far as points and level allow
    const buyPath = (m, id) => {
      const path = [];
      for (let n = skillTreeFor(m.cid).byId.get(id); n && !treeOwned(m, n); n = n.parent) path.unshift(n);
      return path.every(n => buyDot(m, n));
    };
    const fireballAt1 = buyPath(mage, 'fireball');
    const manaAt1 = mage.c.mana;
    const hpAt1 = mage.c.hp;
    lvUp(mage, 5);
    const hpGain = mage.c.hp - hpAt1;
    const points5 = mage.treePts;
    const tier5 = maxSpellTier(mage);
    const mana5 = mage.c.mana;
    const learned = buyPath(mage, 'fireball') && !!mage.known.fireball;
    const spent = points5 - mage.treePts;
    mage.treePts = 99;
    const meteorLearnable = buyPath(mage, 'meteor');
    // mana skills: cost reduction and Overchannel
    mage.mul.manaCost = 0.15;
    mage.mana = 100;
    payMana(mage, 20);
    const paid = 100 - mage.mana;
    mage.mana = 0;
    const noOver = payMana(mage, 10);
    mage.add.overchannel = 1;
    mage.hp = 100;
    const over = payMana(mage, 10);
    const overHp = 100 - mage.hp;
    // knight follow-through
    const knight = mk('knight');
    knight.sta = maxSta(knight);
    startSwing(knight, 'right');
    const normalWind = knight.atk.wind;
    knight.atk = null;
    lvUp(knight, 5);
    knight.sta = maxSta(knight);
    noteSwingEnd(knight, { hit: new Set([1]) });
    const followT = knight.followT;
    startSwing(knight, 'right');
    const followWind = knight.atk.wind;
    // cleric Turn Undead on V, ranger musket reload, per-enemy XP
    const cleric = mk('cleric');
    lvUp(cleric, 5);
    const ranger = mk('ranger');
    ranger.eq.weapon = 'musket';
    ranger.hand = 'weapon';
    ranger.ai = true; // companions keep the timed reload
    ranger.sta = maxSta(ranger);
    startSwing(ranger, 'thrust');
    const reload1 = ranger.reloads.musket;
    delete ranger.reloads.musket;
    ranger.ai = false; // no tree perks: the spike is measured alone
    lvUp(ranger, 5);
    ranger.ai = true;
    ranger.sta = maxSta(ranger);
    startSwing(ranger, 'thrust');
    const reload5 = ranger.reloads.musket;
    const goblinXp = enemyXp({ b: EN.goblin, maxhp: EN.goblin.hp });
    return {
      cap: LV.maxLevel,
      startKnown,
      fireballAt1,
      hpGain,
      points5,
      spent,
      tier5,
      manaSpike: mana5 > (manaAt1 + 4 * CL.mage.manaPerLevel) * 1.3,
      learned,
      meteorLearnable,
      paid,
      noOver,
      over,
      overHp,
      normalWind,
      followT,
      followWind,
      turnUndead: activeAbility(cleric),
      reload1,
      reload5,
      goblinXp,
    };
  });
  check(
    progRes.cap === 20 &&
      progRes.startKnown === 'air,earth,firebolt,water' &&
      !progRes.fireballAt1 &&
      progRes.hpGain === 4 * 5 &&
      progRes.points5 === 12 &&
      progRes.spent > 0 &&
      progRes.spent % 3 === 0 &&
      progRes.tier5 === 3 &&
      progRes.manaSpike &&
      progRes.learned &&
      !progRes.meteorLearnable &&
      Math.abs(progRes.paid - 17) < 1e-6 &&
      !progRes.noOver &&
      progRes.over &&
      progRes.overHp === 17 &&
      progRes.followT > 0.3 &&
      progRes.followWind < progRes.normalWind * 0.2 &&
      progRes.turnUndead === 'turnUndead' &&
      Math.abs(progRes.reload5 - progRes.reload1 * 0.6) < 1e-6 &&
      progRes.goblinXp === 15,
    'progression: cap 20, starter spells, 3 tree points per level, tiers (fireball at 5, meteor later), class HP growth, level 5 spikes (mage mana, knight follow-through, cleric Turn Undead, musket reload), spell cost reduction, Overchannel, goblin 15 XP ' +
      JSON.stringify(progRes)
  );
  await zPage.close();
};
