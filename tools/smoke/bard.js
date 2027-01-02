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
    const was = mode;
    mode = 'devtest'; // last-hit bard share is not used in Zombie Waves
    const [b, k, other] = party;
    for (const m of party) Object.assign(m, { xp: 0, level: 1 });
    k.tunes = { song: { id: 'lute', t: 5, by: b } };
    gainXp(10, k);
    const out = [b.xp, k.xp, other.xp];
    mode = was;
    return out;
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
  check(ai.played === 'protoguitar,snare', 'a companion bard plays a song and a rhythm on its own: ' + ai.played);
  check(ai.sword, 'a companion bard also uses the blade');
  check(ai.quiet && ai.hand === 'weapon', 'the MUSIC order off keeps it to the blade');
  // the other four instruments: each buff where it is used, and the companion's choice of song
  const more = await page.evaluate(() => {
    window.WT_DEV.freeze(true);
    const k = party[1],
      b = party[2],
      under = (id, f) => {
        k.tunes = {};
        const plain = f();
        k.tunes = { [D.bard.instruments[id].kind]: { id, t: 5, by: b } };
        const tuned = f();
        k.tunes = {};
        return tuned / plain;
      };
    const hurt = () => {
      const e = foeAt(1.5);
      e.type = 'dummy';
      e.maxhp = e.hp = 1e6;
      damage(e, 1000, k, { kb: 0 });
      return e.maxhp - e.hp;
    };
    const walked = () => {
      Object.assign(ctrl, { stunT: 0, slowT: 0, atk: null, blocking: false, hand: 'weapon' });
      ents.length = 0;
      const x = ctrl.x,
        y = ctrl.y;
      keys[KB.up] = true;
      for (let i = 0; i < 60; i++) {
        updateMember(ctrl, 1 / 60);
        Object.assign(ctrl, { x, y }); // on the same ground both times
      }
      const d = Math.hypot(ctrl.vx, ctrl.vy);
      keys[KB.up] = false;
      Object.assign(ctrl, { x, y, vx: 0, vy: 0 });
      return d;
    };
    const swing = () => {
      Object.assign(k, { atk: null, combo: null, hand: 'weapon', stunT: 0, blocking: false, sta: 999 });
      startSwing(k, 'thrust');
      const n = k.atk.reach;
      k.atk = null;
      return n;
    };
    const out = {
      power: under('protoguitar', hurt),
      pace: under('fife', walked),
      sta: under('protosax', () => actionCost(k, 10)),
      regen: under('protosax', () => staShare(k, 10)),
      mana: under('protosax', () => manaCostOf(k, 10)),
      ink: under('protosax', () => glyphCost(k, 'light', false).ink),
      spell: under('trumpet', () => withMastery(k, 'firewall', () => SP.firewall.maxRange)),
      swing: under('trumpet', swing),
      sight: under('trumpet', () => visionRange(k).near) > 1,
    };
    // songs: the lute when someone is badly hurt. The fife while the leader keeps running
    const picks = hp => {
      for (const m of party) Object.assign(m, { tunes: {}, hp: m.maxhp, atk: null });
      k.hp = k.maxhp * hp;
      Object.assign(b, { playing: null, bladeT: 0, hand: 'weapon', stunT: 0 });
      b.rts.allowed.music = true;
      foeAt(6);
      aiBard(b, 3, 1 / 60);
      const id = b.playing && b.playing.id;
      stopPlaying(b);
      return id;
    };
    out.songs = [picks(1), picks(0.3)].join();
    ents.length = 0;
    ctrl.runT = 1;
    aiBard(b, 3, 1 / 60);
    const walk = !!b.playing;
    ctrl.runT = 4;
    const moves = aiBard(b, 3, 1 / 60) === false;
    out.fife = !walk && moves && b.playing.id === 'fife';
    stopPlaying(b);
    return out;
  });
  const near = (a, b) => Math.abs(a - b) < 0.02;
  check(near(more.power, 1.15), 'the protoguitar adds 15% damage ' + more.power);
  check(near(more.pace, 1.2), 'the fife makes everyone walk 20% faster ' + more.pace);
  check(
    [more.sta, more.mana, more.ink].every(v => Math.abs(v - 0.8) < 0.06) && more.regen === 1,
    'the protosax takes 20% off stamina, mana and ink costs and leaves regeneration alone ' + JSON.stringify(more)
  );
  check(near(more.spell, 1.2) && near(more.swing, 1.1) && more.sight, 'the trumpet lengthens spells, swings and sight');
  check(more.songs === 'protoguitar,lute', 'a companion picks the lute when someone is badly hurt: ' + more.songs);
  check(more.fife, 'a companion plays the fife only while you keep sprinting');
  await page.evaluate(() => {
    takeControl(party[0]);
    stopPlaying(ctrl);
    ctrl.instrument = 'lute';
    Object.assign(ctrl, { hand: 'instrument', stunT: 0, atk: null, hp: ctrl.maxhp });
  });
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(100);
  check((await page.evaluate(() => ctrl.instrument)) === 'trumpet', 'the wheel changes instruments too');
  // the piano: offered only with a bard, one each, and played sitting down with the real key
  await page.keyboard.press('1');
  const built = await page.evaluate(() => {
    const all = party.slice(),
      offered = buildPieces().length;
    party.splice(0, party.length, ...all.filter(m => !isBard(m)));
    const without = buildPieces().length;
    party.splice(0, party.length, ...all);
    ents.length = 0;
    forts.slice().forEach(removeFort);
    for (const m of party) Object.assign(m, { tunes: {}, hp: m.maxhp, stunT: 0, atk: null, playing: null });
    res.wood = res.iron = 50;
    // the start differs from run to run: go where nothing is in the way of the piano, the bards or the foe
    const open = (cx, cy) => {
      for (let y = cy - 4; y <= cy + 4; y++)
        for (let x = cx - 4; x <= cx + 9; x++)
          if (
            solidAt(x + 0.5, y + 0.5) ||
            Math.abs(surfaceZAt(x + 0.5, y + 0.5) - surfaceZAt(cx + 0.5, cy + 0.5)) > 0.01
          )
            return false;
      return true;
    };
    let spot = null;
    for (let y = 5; y < MH - 5; y++)
      for (let x = 5; x < MW - 10; x++) {
        const d = Math.hypot(x - ctrl.x, y - ctrl.y);
        if ((!spot || d < spot.d) && open(x, y)) spot = { x: x + 0.5, y: y + 0.5, d };
      }
    for (const m of party) Object.assign(m, { x: spot.x, y: spot.y, z: surfaceZAt(spot.x, spot.y) });
    party[1].x = ctrl.x + 2;
    // room beside you
    const place = () => {
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
          const f = makeFort('piano', 'wood', ctrl.x + x, ctrl.y + y, 0, false);
          if ((x || y) && !canPlace(f) && !seatTaken(ctrl, f)) return f;
        }
    };
    const f = place(),
      cost = costOf(f);
    addFort(f);
    const plan = pianoInteract(ctrl); // only a plan so far
    workOn(f, ctrl, 99);
    addFort(Object.assign(place(), { built: true }));
    const third = canPlace(makeFort('piano', 'wood', ctrl.x + 3, ctrl.y, 0, false));
    removeFort(forts[1]);
    Object.assign(ctrl, stoolOf(f));
    ctrl.x += 0.3;
    return { offered, without, cost, plan, third, stands: f.built };
  });
  check(built.offered === 9 && built.without === 8, 'the piano is offered only with a bard in the party');
  check(
    built.stands && !built.plan && built.cost.wood === 8 && built.cost.iron === 4 && /each bard/.test(built.third),
    'a piano costs wood and iron, works once built, and there is one for each bard ' + JSON.stringify(built)
  );
  await page.keyboard.press('f');
  const sat = await page.evaluate(() => {
    const k = party[1],
      seat = seatOf(ctrl) === forts[0];
    k.x = ctrl.x + 11; // past the reach of the drum
    k.y = ctrl.y;
    runBard(1);
    const both = [tuneOf(k, 'quick'), tuneOf(k, 'guard')];
    k.tunes.song = { id: 'lute', t: 5, by: ctrl };
    const once = tuneOf(k, 'guard');
    ctrl.accentCd = 0; // the accents above may still be cooling down
    const e = foeAt(1.5),
      shove = bardAccent(ctrl) && e.kx > 0;
    ents.length = 0;
    return { seat, both, once, shove, still: !!seatOf(ctrl) };
  });
  check(sat.seat && sat.still, 'interact sits a bard down and the music goes on by itself');
  check(sat.both.join() === '0.15,0.15' && sat.once === 0.15, 'the piano gives two buffs over 14 tiles ' + sat.both);
  check(sat.shove, 'the accent works at the piano');
  await page.keyboard.press('f');
  const up = await page.evaluate(() => {
    const stood = !ctrl.playing && ctrl.hand === 'weapon';
    pianoInteract(ctrl);
    const again = !!seatOf(ctrl);
    keys[KB.up] = true;
    runBard(0.05);
    keys[KB.up] = false;
    const walked = !ctrl.playing;
    pianoInteract(ctrl);
    fortHit(forts[0], 9999);
    runBard(0.05);
    return { stood, again, walked, broke: !ctrl.playing };
  });
  check(up.stood && up.again && up.walked && up.broke, 'standing up: the key, walking, or a broken piano ' + JSON.stringify(up)); // prettier-ignore
  const mate = await page.evaluate(() => {
    const b = party[2],
      f = makeFort('piano', 'wood', ctrl.x, ctrl.y, 0, true);
    takeControl(party[1]);
    addFort(f);
    const s = stoolOf(f);
    Object.assign(b, { x: s.x, y: s.y + 1.5, bladeT: 0, playing: null, hand: 'weapon' });
    party[0].x = ctrl.x = s.x + 2;
    party[0].y = ctrl.y = s.y + 1;
    for (const m of party) m.tunes = { song: { id: 'lute', t: 20, by: b } };
    foeAt(5);
    computeVis(); // everyone was put somewhere else: who can be seen from here?
    for (let i = 0; i < 120 && !seatOf(b); i++) {
      aiBard(b, 3, 1 / 60);
      updateBard(b, 1 / 60);
    }
    return seatOf(b) === f;
  });
  check(mate, 'a companion bard walks to a piano nearby and plays it');
  const slots = await page.evaluate(() =>
    TUNES.every(id => {
      const d = WT_SND.defs.sounds['bard_' + id];
      return d && d.synth === null;
    })
  );
  check(slots, 'every instrument has a sound slot that stays silent until it has a tune');
  await page.close();
};
