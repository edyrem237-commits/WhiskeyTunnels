const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + '/index.html?noattract=1', { waitUntil: 'networkidle' });
  await page.click('#play');
  await page.click('#modes button[data-mode="story"]');
  await page.fill('#slots input[name=name]', 'Cut');
  await page.click('#go');
  await page.waitForFunction(() => window.__game.state === 'play');

  const played = await page.evaluate(() => {
    let first = null;
    for (let i = 0; i < 6000 && (cutscene || dialogue); i++) {
      if (dialogue?.lines?.length && !first) first = dialogue.lines[0].speaker;
      if (dialogue) dialogueKey(' ');
      else cutsceneTick(1 / 25);
    }
    return { first, done: !!story?.done?.venor_agrees, watched: !!story?.scenesWatched?.venor_agrees, hadCut: true };
  });
  check(played.first === 'player' && played.done, 'venor_agrees cutscene finishes with story event done');
  check(played.watched, 'venor_agrees marks scene watched');

  // Test engine features via synthetic scene
  const eng = await page.evaluate(() => {
    const out = {};
    const me = cutsceneMember('player') || ctrl;
    const venor = cutsceneMember('venor');
    const prevDef = CUTSCENES._test_eng;
    CUTSCENES._test_eng = {
      format: 'whiskeytunnels-cutscene-v1',
      id: '_test_eng',
      title: 'Test',
      eventId: 'venor_agrees',
      placeholder: true,
      map: 'home',
      steps: [
        { at: 0, op: 'place', who: 'player', x: 240, y: 100, face: 0 },
        { at: 0, op: 'place', who: 'venor', x: 244, y: 100, lookAt: 'player' },
        { at: 0, op: 'emote', who: 'venor', expression: 'grim' },
        { at: 0, op: 'spawn', who: '_temp_foe', kind: 'enemy', type: 'grunt', x: 246, y: 100 },
        { at: 0, op: 'camera', x: 242, y: 100, zoom: 1.5, dur: 1.0, ease: 'inOut', wait: false },
        { at: 0, op: 'walk', who: 'player', x: 244, y: 100, speed: 2.0, wait: false },
        { at: 0, op: 'walk', who: 'venor', x: 240, y: 100, speed: 2.0, wait: false },
        { at: 0, op: 'sync' },
        { at: 0, op: 'place', who: 'player', x: 250, y: 95, face: 1.5 },
      ],
    };
    const ents0 = ents.length;
    playCutscene('_test_eng', () => {}, { replay: true });
    out.spawned = ents.length === ents0 + 1;
    out.lookAtOk = !!venor && Math.abs(Math.abs(venor.face) - Math.PI) < 0.05;
    out.emoteSet = !!venor && venor.cutsceneExpr === 'grim';
    const pExpr = venor ? speakerPortrait(venor) : null;
    out.portraitOk = !!pExpr;

    // Step halfway through 2.0s walk (4 tiles at 2 tiles/s) and 1.0s camera zoom
    const t0 = time;
    for (let i = 0; i < 30; i++) {
      cutsceneAmbientTick(1 / 30);
      cutsceneTick(1 / 30);
    }
    out.ambientMoved = time > t0 + 0.9;
    out.concurrentWalks = me.x > 241.5 && me.x < 242.5 && venor.x < 242.5 && venor.x > 241.5;
    out.strideAdvanced = (me.stride || 0) > 0 || !!me.leftStep;
    out.zoomMid = cutsceneZoom();
    cutsceneCamera();
    const expectedCamSX = (cutCam.x - cutCam.y) * HW;
    out.camNotScaled = Math.abs(camSX - expectedCamSX) < 0.5;
    beginWorld();
    const wt = ctx.getTransform();
    beginUi();
    const ut = ctx.getTransform();
    out.worldZoomed = wt.a > 1.2 * renderScale;
    out.uiReset = Math.abs(ut.a - uiRes) < 0.01 || Math.abs(ut.a - 1) < 0.01;

    // Skip mid-walk: final place end-state applied, temp actor cleaned up, expr cleared
    endCutscene(true);
    out.skipPlaced = Math.abs(me.x - 250) < 0.01 && Math.abs(me.y - 95) < 0.01;
    out.skipCleaned = ents.length === ents0 && !venor.cutsceneExpr;

    // Multiplayer guest sync & clean exit
    const prevRole = MP.role,
      prevRun = MP.running;
    MP.role = 'host';
    MP.running = true;
    playCutscene('_test_eng', () => {}, { replay: true });
    for (let i = 0; i < 15; i++) cutsceneTick(1 / 30);
    const snap = cutsceneMpSnap();
    cutscene = null;
    MP.role = 'guest';
    cutsceneMpApplySnap({ cutscene: snap });
    out.guestStarted = !!cutscene && cutscene.id === '_test_eng';
    const sc = cutsceneSkipCount();
    out.skipShape = typeof sc === 'object' && typeof sc.votes === 'number' && typeof sc.need === 'number';
    cutsceneMpApplySnap({ cutscene: null });
    out.guestExited = !cutscene;
    MP.role = prevRole;
    MP.running = prevRun;
    if (prevDef) CUTSCENES._test_eng = prevDef;
    else delete CUTSCENES._test_eng;
    return out;
  });
  check(
    eng.spawned && eng.lookAtOk && eng.emoteSet && eng.portraitOk,
    'spawn, lookAt, emote, and portrait override work ' + JSON.stringify(eng)
  );
  check(
    eng.ambientMoved && eng.concurrentWalks && eng.strideAdvanced,
    'ambient time, concurrent walks, and stride work ' + JSON.stringify(eng)
  );
  check(
    eng.zoomMid > 1.3 && eng.camNotScaled && eng.worldZoomed && eng.uiReset,
    'true world zoom keeps camSX unscaled and UI crisp ' + JSON.stringify(eng)
  );
  check(
    eng.skipPlaced && eng.skipCleaned,
    'skip applies final end-state and cleans up actors/emotes ' + JSON.stringify(eng)
  );
  check(
    eng.guestStarted && eng.skipShape && eng.guestExited,
    'co-op guest sync, skipCount shape, and clean exit work ' + JSON.stringify(eng)
  );

  await page.evaluate(() => {
    cutscene = null;
    dialogue = null;
    playCutscene('venor_agrees', () => {}, { replay: true });
  });
  await page.waitForTimeout(200);
  const skipOk = await page.evaluate(() => {
    keys.escape = true;
    for (let i = 0; i < 80; i++) cutsceneTrySkip(0.02);
    keys.escape = false;
    return !cutscene;
  });
  check(skipOk, 'hold Esc skips an active cutscene');

  await page.evaluate(() => showMenu());
  await page.waitForFunction(() => window.__game.state === 'menu');
  const scenesBtn = await page.locator('#scenesButton').isVisible();
  check(scenesBtn, 'Scenes menu entry appears after watching venor_agrees');

  const ed = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await ed.goto(base + 'editor.html');
  await ed.waitForSelector('#forms *', { timeout: 15000 });
  await ed.click('nav button[data-tab="cutscenes"]');
  await ed.waitForSelector('#cutItems button', { timeout: 15000 });
  const hasVenor = await ed.locator('#cutItems button').filter({ hasText: 'Venor' }).count();
  check(hasVenor > 0, 'editor Cutscenes tab lists venor_agrees');
  const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data/cutscenes/index.json'), 'utf8'));
  check(idx.scenes.includes('venor_agrees'), 'cutscenes index lists venor_agrees');
};
