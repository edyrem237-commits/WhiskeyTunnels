/** The Mage Musketeer: runes inscribed on a loaded musket, what each does to the shot, and companions using them. */
const RUNE_SECONDS = 1.3;
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'mage musketeer');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
    window.mmMember = (subclass = 'mage_musketeer') => {
      window.WT_DEV.freeze(true);
      const m = makeMember({ cid: 'ranger', subclass, gender: 'Female' }, false);
      Object.assign(m, at, { face: 0 });
      party = [m];
      ctrl = m;
      ents = [];
      projs.length = 0;
      return m;
    };
    window.mmFoe = (dx, dy = 0) => {
      spawnEnemy('troll', at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, aggro: true, blocking: false });
    };
    window.mmStep = (s, each) => {
      for (let t = 0; t < s; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (each) each();
      }
    };
    // one shot of these runes straight down the line, and what each enemy lost
    window.mmShot = (list, foes) => {
      const m = window.mmMember(),
        es = foes.map(([x, y]) => window.mmFoe(x, y)),
        had = es.map(e => (e.openedBy = m) && e.hp);
      m.runes = { ...newRunes(weaponId(m)), list };
      const shot = { team: 'party', kind: 'bullet', src: m, x: m.x, y: m.y, px: m.x, py: m.y, vx: 20, vy: 0, r: 0.15, life: 0.6, dmg: 40, pierce: 0, hits: new Set(), look: 1 }; // prettier-ignore
      const balls = runeShots(m, shot, takeRunes(m));
      projs.push(...balls);
      let thrown = 0;
      window.mmStep(1, () => (thrown = Math.max(thrown, es.filter(e => e.loft).length)));
      return {
        thrown,
        balls: balls.length,
        each: balls[0].dmg,
        lost: es.map((e, i) => Math.round(had[i] - e.hp)),
        left: m.runes,
      };
    };
  });

  const keysOn = await page.evaluate(() => {
    const out = { options: subclassOptions('ranger').map(o => o.id).join() }, // prettier-ignore
      m = window.mmMember();
    out.name = m.c.name;
    out.kit = m.eq.weapon;
    const press = k => musketKey(KB[k]);
    press('reloadA');
    out.act = m.runes.act;
    press('reloadB'); // too early to count
    window.mmStep(RUNES.time + 0.1);
    out.first = m.runes.list.join();
    press('reloadB');
    window.mmStep(RUNES.time - 0.1);
    press('dumpCharge'); // just before the end: queued
    window.mmStep(RUNES.time + 0.3);
    out.all = m.runes.list.join();
    press('reloadA');
    out.full = m.runes.act;
    m.crouch = true;
    startSwing(m, 'thrust');
    m.crouch = false;
    out.balls = projs.length;
    out.spent = m.runes;
    press('reloadA'); // empty now, so this cocks it
    out.reload = m.loads[weaponId(m)].act;
    out.noRune = m.runes;
    const plain = window.mmMember('musketeer');
    press('reloadA');
    out.plain = plain.runes;
    return out;
  });
  check(
    keysOn.options === 'ranger,musketeer,mage_musketeer' && keysOn.name === 'Mage Musketeer' && keysOn.kit === 'musket',
    'party setup offers the Mage Musketeer with a musket ' + JSON.stringify(keysOn)
  );
  check(
    keysOn.act === 'explode' && keysOn.first === 'explode' && keysOn.all === 'explode,pierce,volley' && !keysOn.full,
    'the reload keys inscribe up to three runes, one after another ' + JSON.stringify(keysOn)
  );
  check(
    keysOn.balls === 5 && !keysOn.spent && keysOn.reload === 'cock' && !keysOn.noRune && !keysOn.plain,
    'one shot spends them, and only a loaded Mage Musketeer has runes ' + JSON.stringify(keysOn)
  );

  const shots = await page.evaluate(() => {
    const line = [2, 3.2, 4.4, 5.6, 6.8].map(x => [x, 0]);
    return {
      plain: window.mmShot([], line),
      pierce: window.mmShot(['pierce'], line),
      explode: window.mmShot(['explode'], [[3, 0], [3.4, 1.1], [3, 4]]), // prettier-ignore
      volley: window.mmShot(['volley'], line),
    };
  });
  const hit = s => s.lost.filter(n => n > 0).length;
  check(hit(shots.plain) === 1 && hit(shots.pierce) === 4, 'piercing goes through 3 more ' + JSON.stringify(shots));
  check(
    hit(shots.explode) === 2 &&
      shots.explode.thrown === 2 &&
      !shots.pierce.thrown &&
      shots.explode.lost[0] > shots.plain.lost[0] &&
      !shots.explode.lost[2],
    'explosive hurts those around the one it hits ' + JSON.stringify(shots.explode)
  );
  check(
    shots.volley.balls === 5 && hit(shots.volley) >= 3 && shots.volley.each < shots.plain.each,
    'a volley is five weaker balls that go through enemies ' + JSON.stringify(shots.volley)
  );

  const stance = await page.evaluate(() => {
    const fire = (crouch, held) => {
      const m = window.mmMember(),
        { x, y } = m;
      keys[KB.slide] = crouch;
      window.mmStep(0.3);
      const out = { crouch: m.crouch, spread: musketSpread(m) };
      mouse.l = true;
      startSwing(m, 'thrust');
      out.atOnce = projs.length;
      window.mmStep(held);
      mouse.l = false;
      window.mmStep(1.5);
      keys[KB.slide] = false;
      return { ...out, fired: !!m.loads[weaponId(m)], back: +Math.hypot(x - m.x, y - m.y).toFixed(2) };
    };
    return { low: fire(true, 0.05), tap: fire(false, 0.3), held: fire(false, 1) };
  });
  check(
    stance.low.crouch && stance.low.atOnce === 1 && !stance.tap.atOnce && !stance.tap.fired && stance.held.fired,
    'a click fires when crouched, standing it has to be held ' + JSON.stringify(stance)
  );
  check(
    stance.held.spread > stance.low.spread * 2.5 && stance.held.back > 1.5 && stance.held.back > stance.low.back * 2.5,
    'standing shots go wide and throw you back ' + JSON.stringify(stance)
  );

  const ai = await page.evaluate(() => {
    const run = (dx, runes = true) => {
      const lead = window.mmMember('ranger'),
        m = makeMember({ cid: 'ranger', subclass: 'mage_musketeer', gender: 'Male' }, true);
      Object.assign(m, { x: lead.x, y: lead.y + 1, z: lead.z });
      m.rts.allowed.runes = runes;
      party.push(m);
      window.mmFoe(dx, 1);
      let most = 0,
        fired = -1,
        t = 0;
      window.mmStep(6, () => {
        t += 1 / 60;
        if (fired >= 0) return;
        const ball = projs.find(p => p.src === m);
        if (ball && ball.runes) most = ball.runes.explode + ball.runes.pierce + ball.runes.volley;
        if (ball) fired = t;
      });
      return { most, fired: +fired.toFixed(1) };
    };
    return { far: run(5), near: run(2), off: run(5, false) };
  });
  check(
    ai.far.most === 2 &&
      ai.far.fired > 2 * RUNE_SECONDS - 0.2 &&
      ai.near.fired >= 0 &&
      ai.near.fired < 1 &&
      ai.near.most === 0,
    'companions set up at a distance and fire at once up close ' + JSON.stringify(ai)
  );
  check(ai.off.most === 0 && ai.off.fired >= 0 && ai.off.fired < 1, 'the order switches it off ' + JSON.stringify(ai));

  await page.close();
};
