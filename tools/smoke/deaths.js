/** Enemy deaths: every kind has five, all of them paint for every enemy, and each attack brings on its own kind. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'deaths');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const s = await page.evaluate(() => {
    const out = {};
    window.WT_DEV.load('arena', { cls: 'knight', level: 5, seed: 7, god: true });
    window.__game.paused = true;
    const foe = (type = 'grunt', dx = 2) => {
      ents = [];
      fx = [];
      spawnEnemy(type, ctrl.x + dx, ctrl.y);
      return ents[0];
    };
    const died = () => fx.filter(f => f.kind === 'foefall').map(f => f.die);
    const wait = seconds => {
      for (let i = 0; i < seconds * 60; i++) update(1 / 60);
    };
    out.kinds = Object.keys(DEATHS).length;
    out.fives = Object.values(DEATHS).every(set => set.length === 5);

    // every animation, at its start, middle and end; every enemy takes its turn
    const types = Object.keys(EN).filter(t => FoeArt.has(t));
    out.blank = [];
    let turn = 0;
    for (const kind of Object.keys(DEATHS))
      for (let n = 0; n < 5; n++) {
        const e = foe(types[turn++ % types.length]);
        startDeath(e, kind, turn, n);
        const f = fx.find(q => q.kind === 'foefall');
        ents = [];
        const run = JSON.stringify(f);
        for (const u of [0.05, 0.3, 0.5, 0.7, 0.95]) {
          f.t = f.dur * (1 - u);
          const real = ctx;
          const c = document.createElement('canvas');
          c.width = c.height = 900;
          ctx = c.getContext('2d');
          const at = toScreenZ(f.x, f.y, f.z);
          ctx.translate(450 - at.x, 600 - at.y);
          DeathArt.draw(f, 0);
          const px = ctx.getImageData(0, 0, 900, 900).data;
          ctx = real;
          let full = 0;
          for (let i = 3; i < px.length; i += 4) if (px[i] > 8) full++;
          if (full < 60 && u < 0.9) out.blank.push(kind + n + '@' + u);
        }
        f.t = f.dur;
        if (JSON.stringify(f) !== run) out.blank.push(kind + n + ' changes the run');
      }

    // none twice in a row, and all five turn up
    const seen = [];
    for (let i = 0; i < 40; i++) {
      damage(foe(), 1e6, ctrl);
      seen.push(fx.find(f => f.kind === 'foefall').n);
    }
    out.repeats = seen.some((n, i) => i && n === seen[i - 1]);
    out.all = new Set(seen).size;

    // what each attack brings on
    window.WT_DEV.load('arena', { cls: 'knight', level: 5, seed: 7, god: true });
    window.__game.paused = true;
    const by = (weaponId, act) => {
      ctrl.eq.weapon = weaponId;
      const e = foe();
      ctrl.xp = -1e9; // a level gained would open the skill tree, which stops time
      e.hp = 1;
      act(e);
      wait(0.7);
      return died().join();
    };
    const hit = e => damage(e, 50, ctrl);
    out.melee = [
      'iron_sword',
      'dagger',
      'two_handed_axe',
      'morning_star',
      'eng_hammer',
      'magic_staff',
      'tome',
      null,
    ].map(id => by(id, hit));
    const shoot = kind => e =>
      projs.push({ x: ctrl.x + 1, y: ctrl.y, vx: 12, vy: 0, team: 'party', kind, dmg: 60, life: 1, r: 0.2, src: ctrl, hits: new Set() }); // prettier-ignore
    out.shots = [
      ['shortbow', 'arrow'],
      ['crossbow', 'arrow'],
      ['musket', 'bullet'],
    ].map(([id, kind]) => by(id, shoot(kind)));
    out.spells = ['fire_bolt', 'water', 'lightning', 'air', 'smite'].map(id =>
      by(null, e => spellHit(e, { ...SP[id], damage: 60 }, spellEl(id), ctrl))
    );
    out.glyphs = [castLight, castDark, castCrossEight].map(cast => by(null, e => cast(ctrl, e.x, e.y, 5, 2)));
    out.burn = by(null, e => ((e.burn = 2), (e.burnTick = 0)));
    out.blast = by(null, e => waveBlast(e.x, e.y, 0, { b: EN.zombie_bomber }, ctrl));
    out.frozen = by('iron_sword', e => ((e.frozenT = 2), hit(e)));

    // a crowd falls back to the plain fall
    const e = foe();
    out.free = deathSlide(e, 0, 3) > 0;
    out.crowd = (() => {
      fx = [];
      for (let i = 0; i < DEATH_CROWD + 5; i++) startDeath(e, 'sword', 0);
      return [fx.filter(f => f.die).length, fx.filter(f => f.kind === 'foefall' && !f.die).length];
    })();
    window.__game.render();
    wait(2.5);
    out.gone = !fx.some(f => f.kind === 'foefall');
    return out;
  });
  check(s.kinds === 23 && s.fives, 'five deaths for each of 23 kinds of damage ' + s.kinds);
  check(!s.blank.length, 'every death draws, and drawing leaves the run alone ' + s.blank);
  check(!s.repeats && s.all === 5, 'all five turn up and none twice in a row');
  check(s.melee.join() === 'sword,dagger,axe,mace,mace,staff,book,fists', 'a weapon in the hand: ' + s.melee);
  check(s.shots.join() === 'bow,crossbow,musket', 'a shot: ' + s.shots);
  check(s.spells.join() === 'fire,water,lightning,air,holy', 'a spell: ' + s.spells);
  check(s.glyphs.join() === 'holy,dark,arcane', 'a glyph: ' + s.glyphs);
  check(s.burn === 'fire' && s.blast === 'blast', 'burning and a bomber: ' + [s.burn, s.blast]);
  check(s.frozen === 'ice', 'whoever is frozen shatters: ' + s.frozen);
  check(s.free && s.crowd.join() === '90,5' && s.gone, 'a crowd of deaths stays cheap and clears ' + s.crowd);
  await page.close();
};
