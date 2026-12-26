/** The lair: two demons while the prince watches, then the prince, the leyline, and the way home. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'demon prince');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && typeof updatePrince === 'function', null, { timeout: 30000 });
  const s = await page.evaluate(() => {
    const out = {};
    window.__game.paused = true;
    window.WT_DEV.load('prince', { seed: 3, cls: 'knight' });
    window.__game.paused = true;
    const v = story.venture,
      P = v.prince,
      { lord } = P,
      [red, blue] = P.pair;
    const talk = () => {
      while (dialogue) dialogueKey(' ');
    };
    const run = (seconds, each) => {
      for (let i = 0; i < seconds * 30; i++) {
        talk();
        if (each) each();
        update(1 / 30);
      }
    };
    talk();
    party = [ctrl]; // no companions, so nobody else strikes
    ents = ents.filter(e => e.boss);
    out.three = ents.length === 3 && [lord.type, red.type, blue.type].join() === 'demon_prince,demon_red,demon_blue';
    out.noChest = !story.mainChest && !story.exitBlock;
    ctrl.hp = ctrl.maxhp = 1e6;
    const stand = (e, d) => Object.assign(ctrl, { x: e.x + d, y: e.y, z: e.z, kx: 0, ky: 0 });
    stand(lord, 4);
    run(0.1);
    out.pair = P.stage === 'pair' && !!story.done.prince_met && red.aggro && blue.aggro;
    // the prince only watches and can't be hurt
    const at = [lord.x, lord.y],
      full = lord.hp;
    damage(lord, 500, ctrl);
    out.warded = lord.hp === full && nearestFoe(ctrl, 30) !== lord;
    // red cuts in combos and a parry ends one; blue slows
    let cuts = 0,
      slowed = false,
      pools = false,
      was = null;
    run(14, () => {
      if (red.special === 'cut' && was !== 'cut') cuts++;
      was = red.special;
      slowed ||= ctrl.slowT > 0;
      pools ||= voidBursts.some(b => !b.len);
    });
    Object.assign(out, { cuts, slowed, pools, stayed: Math.hypot(lord.x - at[0], lord.y - at[1]) < 2 });
    red.combo = 2;
    red.special = 'cut';
    red.dir = 'left';
    red.target = ctrl;
    stand(red, 0.8);
    Object.assign(ctrl, { blocking: true, blockDir: 'left', parryT: 0.1, stunT: 0, sta: 999 });
    foeSpecial(red);
    out.parried = red.st === 'stun' && red.combo === 0;
    ctrl.blocking = false;
    damage(red, 1e6, ctrl);
    run(0.1);
    out.rage = blue.angry === true && P.stage === 'pair';
    damage(blue, 1e6, ctrl);
    run(3);
    out.steps = P.stage === 'prince' && !lord.warded && P.orcs.length >= 3;
    // no guard stops his swing, standing clear of the ring does
    ents = ents.filter(e => e === lord);
    const swing = d => {
      stand(lord, d);
      Object.assign(ctrl, { blocking: true, blockDir: 'over', hp: 1e6, slowT: 0 });
      lord.special = 'cleave';
      lord.tele = { x: lord.x + 1.5, y: lord.y, r: 2.1 };
      foeSpecial(lord);
      return ctrl.hp < 1e6;
    };
    out.crushes = swing(1.5) && !swing(5);
    ctrl.blocking = false;
    // far away: he is suddenly beside you
    const far = hexSpot(lord.x, lord.y, 6.5, 8);
    if (far) Object.assign(ctrl, { x: far[0] + 0.5, y: far[1] + 0.5, z: elevAt(far[0], far[1]) });
    Object.assign(lord, { st: 'chase', t: 0, cdB: 0, special: null, tele: null });
    const gap = dist(lord, ctrl);
    run(0.1);
    out.stepped = gap > 5.5 && dist(lord, ctrl) < 3;
    // the leyline: a crack hurts who stands on it and not who jumps, and the orcs run
    const orc = spawnAt('orc', lord.x, lord.y, 3, 6, 1);
    P.orcs = [orc];
    Object.assign(lord, { st: 'chase', t: 0, hp: lord.maxhp * 0.3, special: null, tele: null });
    run(0.1);
    out.leyline = lord.leyline && lord.special === 'leyline' && !!orc.flees;
    run(2);
    out.cracks = voidBursts.some(b => b.len);
    lord.hp = lord.maxhp;
    const crack = lift => {
      voidBursts = [{ x: ctrl.x, y: ctrl.y, z: ctrl.z, a: 1, len: 10, w: 0.45, t: 0.01, of: 1, dmg: 10, by: lord }];
      ctrl.hp = 1e6;
      const z = ctrl.z;
      ctrl.z += lift;
      updateVoid(0.02);
      ctrl.z = z;
      return ctrl.hp < 1e6;
    };
    out.jump = crack(0) && !crack(1);
    run(4);
    out.orcsGone = !ents.includes(orc);
    lord.st = 'chase';
    out.locked = !story.exitBlock && !v.done;
    damage(lord, 1e9, ctrl);
    run(0.2);
    out.dead = P.stage === 'over' && v.done && !!story.exitBlock && !!story.done.prince_dead && !voidBursts.length;
    finishStoryDungeon();
    talk();
    out.won = story.won && depth === 0;
    // the lair again, once he is dead: only its ordinary guards
    story.hex = lairHex().id;
    enterStoryDungeon();
    talk();
    out.after = !story.venture.prince && !ents.some(e => e.type.startsWith('demon'));
    return out;
  });
  check(
    s.three && s.noChest && s.pair,
    'the lair holds the prince and his two demons, not trolls ' + JSON.stringify(s)
  );
  check(s.warded && s.stayed, 'the prince only watches, unhurt, while his demons live');
  check(s.cuts >= 3 && s.parried, 'the red demon cuts in combos and a parry ends one');
  check(s.slowed && s.pools && s.rage, 'the blue demon slows you and opens pools; the last of the two is enraged');
  check(
    s.steps && s.crushes && s.stepped,
    'the prince steps in, no guard stops him, and he comes to whoever stays away'
  );
  check(s.leyline && s.cracks && s.jump && s.orcsGone, 'at a third he draws on the leyline and his orcs run');
  check(s.locked && s.dead && s.won && s.after, 'only his death opens the way out, and it wins the campaign');
  await page.close();
};
