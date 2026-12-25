/** The bard: songs, rhythms, the limit on them, the accent, XP for helping, companions and touch. */
const path = require('path');
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'bard');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { party: 'bard,knight,bard' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    ents.length = 0;
    party.forEach((m, i) => Object.assign(m, { x: ctrl.x + i, y: ctrl.y }));
    window.runBard = (s, f) => {
      for (let i = 0; i < Math.round(s * 60); i++) {
        for (const m of party) updateBard(m, 1 / 60);
        if (f) f();
      }
    };
    window.foeAt = d => {
      ents.length = 0;
      window.WT_DEV.spawn('zombie', 1);
      Object.assign(ents[0], { dummy: false, x: ctrl.x + d, y: ctrl.y, kx: 0, ky: 0, stunT: 0 });
      return ents[0];
    };
  });
  // the real keys and buttons
  const at = { x: 760, y: 330 };
  await page.mouse.move(at.x, at.y);
  await page.keyboard.press('e');
  const lute = await page.evaluate(() => [ctrl.hand, instrumentOf(ctrl).name, light(ctrl), canBlock(ctrl)]);
  check(lute[0] === 'instrument' && lute[1] === 'Lute' && !lute[3], 'E takes out the lute ' + JSON.stringify(lute));
  await page.mouse.down();
  const song = await page.evaluate(() => {
    const had = !!ctrl.playing && !ctrl.atk;
    runBard(2.9);
    const early = party.some(m => m.tunes && m.tunes.song);
    runBard(0.2);
    const all = party.every(m => tuneOf(m, 'guard') === D.bard.instruments.lute.amount);
    const over = !ctrl.playing;
    const k = party[1],
      hit = () => {
        k.hp = k.maxhp;
        k.eq.body = null;
        damage(k, 40, { x: 0, y: 0 }, { kb: 0 });
        return k.maxhp - k.hp;
      };
    const soft = hit(),
      had2 = k.tunes;
    k.tunes = null;
    const plain = hit();
    k.tunes = had2;
    k.hp = k.maxhp;
    runBard(D.bard.songLasts + 0.1);
    return { had, early, all, over, soft, plain, gone: !tuneOf(k, 'guard') };
  });
  await page.mouse.up();
  check(song.had && !song.early && song.all && song.over, 'three seconds of lute give everyone near it the song');
  check(Math.abs(song.soft / song.plain - 0.85) < 0.03, 'the lute takes 15% off a hit ' + song.soft + '/' + song.plain);
  check(song.gone, 'a song runs out');

  await page.mouse.down();
  const broken = await page.evaluate(() => {
    runBard(1);
    damage(ctrl, ctrl.maxhp * 0.05, { x: 0, y: 0 }, { kb: 0 });
    const light = !!ctrl.playing;
    damage(ctrl, ctrl.maxhp * 0.3, { x: 0, y: 0 }, { kb: 0 });
    ctrl.hp = ctrl.maxhp;
    return { light, hard: !ctrl.playing };
  });
  await page.mouse.up();
  check(broken.light && broken.hard, 'a hard hit breaks a song, a light one does not');

  await page.keyboard.press('e');
  await page.mouse.down();
  const drum = await page.evaluate(() => {
    const id = ctrl.playing.id,
      slow = attackSpeedOf(party[1]);
    runBard(0.5);
    const quick = attackSpeedOf(party[1]) - slow;
    const e = foeAt(1.5);
    ctrl.playing.t = D.bard.beat * 5;
    const went = bardAccent(ctrl),
      push = e.kx,
      again = bardAccent(ctrl);
    ctrl.accentCd = 0;
    e.kx = 0;
    ctrl.playing.t = D.bard.beat * 5.5;
    bardAccent(ctrl);
    const off = e.kx;
    // a second bard's rhythm adds nothing
    startPlaying(party[2], true);
    party[2].instrument = 'snare';
    party[2].playing.id = 'snare';
    runBard(0.2, () => party[2].playing && (party[2].playing.keep = true));
    const twice = attackSpeedOf(party[1]) - slow;
    stopPlaying(party[2]);
    return { id, quick, went, push, again, off, twice };
  });
  await page.evaluate(() => (window.__game.paused = false));
  await page.waitForTimeout(150);
  const seen = await page.evaluate(() => !!ctrl.playing);
  await page.screenshot({ path: path.join(shots, 'bard-snare.png') });
  await page.evaluate(() => (window.__game.paused = true));
  await page.mouse.up();
  const stops = await page.evaluate(() => {
    runBard(0.5);
    return !ctrl.playing && !tuneOf(party[1], 'quick');
  });
  check(drum.id === 'snare' && Math.abs(drum.quick - 0.15) < 1e-6, 'E changes to the snare drum: 15% faster attacks');
  check(seen && stops, 'a rhythm goes on while the button is held and stops with it');
  check(
    drum.went && !drum.again && drum.push > drum.off && drum.off > 0,
    'the accent shoves, harder on the beat, then waits'
  );
  check(Math.abs(drum.twice - drum.quick) < 1e-6, 'two bards with the same rhythm count once');

  const xp = await page.evaluate(() => {
    const [b, k, other] = party;
    for (const m of party) Object.assign(m, { xp: 0, level: 1 });
    k.tunes = { song: { id: 'lute', t: 5, by: b } };
    gainXp(10, k);
    return [b.xp, k.xp, other.xp];
  });
  check(xp[0] === 3 && xp[1] === 10 && xp[2] === 1, 'a bard gets 30% of the XP for kills they helped with ' + xp);

  // a companion bard, playing by itself with the whole game running
  const ai = await page.evaluate(() => {
    window.WT_DEV.freeze(false);
    takeControl(party[1]);
    const b = party[2];
    for (const m of party) m.tunes = {};
    b.bladeT = 0;
    ents.length = 0;
    const did = new Set();
    let sword = false;
    for (let i = 0; i < 60 * 14; i++) {
      if (i % 120 === 0)
        for (let k = 0; k < 3; k++) {
          window.WT_DEV.spawn('zombie', 1);
          Object.assign(ents[ents.length - 1], { dummy: false, x: ctrl.x + 7, y: ctrl.y + k - 1, aggro: true });
        }
      for (const m of party) m.hp = m.maxhp;
      update(1 / 60);
      if (b.playing) did.add(b.playing.id);
    }
    const played = [...did].sort().join();
    // caught with the accent spent: the blade comes out
    b.accentCd = 6;
    for (let i = 0; i < 90; i++) {
      Object.assign(ents[0], { x: b.x + 0.9, y: b.y, hp: ents[0].maxhp });
      for (const m of party) m.hp = m.maxhp;
      update(1 / 60);
      if (b.atk) sword = true;
    }
    b.bladeT = 0;
    b.rts.allowed.music = false;
    update(1 / 60);
    did.clear();
    for (let i = 0; i < 120; i++) {
      for (const m of party) m.hp = m.maxhp;
      update(1 / 60);
      if (b.playing) did.add(b.playing.id);
    }
    for (let i = 0; i < 2; i++) update(1 / 60);
    return { played, sword, quiet: !did.size, hand: b.hand };
  });
  check(ai.played === 'lute,snare', 'a companion bard plays a song and a rhythm on its own: ' + ai.played);
  check(ai.sword, 'a companion bard also uses the blade');
  check(ai.quiet && ai.hand === 'weapon', 'the MUSIC order off keeps it to the blade');
  const slots = await page.evaluate(() =>
    INSTRUMENTS.every(id => {
      const d = WT_SND.defs.sounds['bard_' + id];
      return d && d.synth === null;
    })
  );
  check(slots, 'every instrument has a sound slot that stays silent until it has a tune');
  await page.close();
};
