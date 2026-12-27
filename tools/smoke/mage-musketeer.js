/** The Mage Musketeer: runes inscribed on a loaded musket, what each does to the shot, and companions using them. */
const RUNE_SECONDS = 5;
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
      const balls = runeCount(list, 'volley') ? 5 : 1,
        shots = [];
      for (let i = 0; i < balls; i++) {
        const shot = { team: 'party', kind: 'bullet', src: m, x: m.x, y: m.y, px: m.x, py: m.y, vx: 20, vy: 0, r: 0.15, life: 0.6, dmg: 40, pierce: 0, hits: new Set(), look: 1 }; // prettier-ignore
        if (list.length) putRunes(m, shot, list);
        shots.push(shot);
      }
      projs.push(...shots);
      let thrown = 0;
      window.mmStep(1, () => (thrown = Math.max(thrown, es.filter(e => e.loft).length)));
      return {
        thrown,
        balls,
        each: shots[0].dmg,
        lost: es.map((e, i) => Math.round(had[i] - e.hp)),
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
    mouse.l = true;
    window.mmStep(1.5);
    mouse.l = false;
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
    keysOn.balls === 1 && !keysOn.spent && keysOn.reload === 'cock' && !keysOn.noRune && !keysOn.plain,
    'one shot spends them, and only a loaded Mage Musketeer has runes ' + JSON.stringify(keysOn)
  );

  const shots = await page.evaluate(() => {
    const line = [2, 3.2, 4.4, 5.6, 6.8].map(x => [x, 0]);
    return {
      plain: window.mmShot([], line),
      pierce: window.mmShot(['pierce'], line),
      explode: window.mmShot(['explode'], [[3, 0], [3.4, 1.1], [3, 4]]), // prettier-ignore
      volley: window.mmShot(['volley'], line),
      // the trigger held, let go after the first balls, then held again
      held: (() => {
        const m = window.mmMember(),
          fired = new Set(),
          look = () => projs.forEach(p => fired.add(p));
        keys[KB.slide] = true;
        window.mmStep(0.3);
        m.runes = { ...newRunes(weaponId(m)), list: ['volley'] };
        mouse.l = true;
        startSwing(m, 'thrust');
        look();
        const out = { first: fired.size };
        window.mmStep(0.2, look);
        mouse.l = false;
        const some = fired.size;
        window.mmStep(0.6, look);
        out.paused = fired.size === some && some < 5 && !musketLoad(m);
        mouse.l = true;
        window.mmStep(1.5, look);
        mouse.l = keys[KB.slide] = false;
        out.all = fired.size;
        out.reload = !!musketLoad(m) && !m.runes;
        out.ways = new Set([...fired].map(p => Math.atan2(p.vy, p.vx).toFixed(3))).size;
        return out;
      })(),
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
    shots.held.first === 1 && shots.held.paused && shots.held.all === 5 && shots.held.reload && shots.held.ways === 5,
    'a volley pours out at random while the trigger is held, then needs a reload ' + JSON.stringify(shots.held)
  );
  check(
    shots.volley.balls === 5 && shots.volley.lost[0] > 0 && shots.volley.each < shots.plain.each,
    'a volley is five weaker balls ' + JSON.stringify(shots.volley)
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
    ai.far.most === 1 &&
      ai.far.fired > RUNE_SECONDS - 0.2 &&
      ai.near.fired >= 0 &&
      ai.near.fired < 1 &&
      ai.near.most === 0,
    'companions set up at a distance and fire at once up close ' + JSON.stringify(ai)
  );
  check(ai.off.most === 0 && ai.off.fired >= 0 && ai.off.fired < 1, 'the order switches it off ' + JSON.stringify(ai));

  // the strip under the character: one small panel, words only when there is something to do
  const strip = await page.evaluate(() => {
    const m = window.mmMember(),
      wid = weaponId(m),
      real = ctx.fillText,
      slate = drawSlate;
    const look = f => {
      m.runes = null;
      m.loads[wid] = undefined;
      m.standT = 0;
      m.crouch = false;
      f();
      const words = [];
      let panels = 0;
      ctx.fillText = t => void words.push(t.trim());
      drawSlate = (...a) => (panels++, slate(...a));
      drawMusketLoadHud();
      drawRuneHud();
      delete ctx.fillText;
      drawSlate = slate;
      return panels + ':' + words.join(' ');
    };
    const load = o => () => (m.loads[wid] = { ...newMusketLoad(), ...o }),
      runes = list => () => (m.runes = { ...newRunes(wid), list });
    let at;
    drawSlate = (x, y, w, h) => (at = { mid: x + w / 2, bottom: y + h });
    m.runes = m.loads[wid] = undefined;
    drawRuneHud();
    drawSlate = slate;
    return {
      placed:
        Math.abs(at.mid - beltLeft() - beltWidth() / 2) <= 1 && at.bottom <= beltTop() && at.bottom > beltTop() - 20,
      empty: look(() => {}),
      two: look(runes(['explode', 'volley'])),
      full: look(runes(['explode', 'volley', 'pierce'])),
      powder: look(load({ step: 2 })),
      pour: look(load({ step: 1, act: 'pan', pan: 0.5 })),
      misfire: look(load({ step: 3, foul: 'misfire' })),
      holding: look(() => (m.standT = 0.3)),
      back: ctx.fillText === real,
    };
  });
  check(
    strip.empty === '1:R Explosive G Piercing X Volley' &&
      strip.two === '1:R G X' &&
      strip.full === '1:' &&
      strip.powder === '1:R   Powder' &&
      strip.pour === '1:G   Prime pan Let go in the green' &&
      strip.misfire === '1:Misfire: press X to dump it' &&
      strip.holding.endsWith('Crouch for a steady shot') &&
      strip.back &&
      strip.placed,
    'one strip shows the reload, the runes and what to do ' + JSON.stringify(strip)
  );

  await page.close();
};
