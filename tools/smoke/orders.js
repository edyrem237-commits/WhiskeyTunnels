/** Right click a companion for their orders: the list, one-time tasks, posts, and what they may do on their own. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'orders');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof openOrders === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    window.WT_DEV.load('arena', { party: 'knight', level: 5 });
    window.__game.paused = true;
    window.WT_DEV.freeze(true); // no enemies of the arena's own
    window.ordParty = (...list) => {
      ents = [];
      downed = [];
      orderMenu = null;
      const at = { x: 0, y: 0, z: 0 };
      Object.assign(at, window.ordAt || (window.ordAt = { x: ctrl.x, y: ctrl.y, z: ctrl.z }));
      const make = ([cid, subclass], i) =>
        Object.assign(makeMember({ cid, subclass, gender: 'Female' }, i > 0), at, {
          x: at.x + (i ? 1.5 : 0),
          y: at.y - (i ? 1.5 * i : 0),
        });
      party = [['knight', 'knight'], ...list].map(make);
      ctrl = party[0];
      for (const m of party) if (m.c.clerical) for (const id of Object.keys(SP)) if (SP[id] && SP[id].element === 'clerical') m.known[id] = true; // prettier-ignore
      return party[1];
    };
    window.ordFoe = (dx, dy = 0) => {
      spawnEnemy('troll', ctrl.x + dx, ctrl.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: ctrl.x + dx, y: ctrl.y + dy, z: ctrl.z, aggro: true, dummy: true, stunT: 1e9 });
    };
    window.ordStep = (s, until) => {
      for (let t = 0; t < s; t += 1 / 60) {
        update(1 / 60);
        if (until && until()) return +t.toFixed(2);
      }
      return s;
    };
    window.ordGive = (m, id, v) =>
      orderRows(m)
        .find(r => r.id === id)
        .run(v);
    window.ordSpot = id => {
      const o = orderLayout().out.find(q => q.row && q.row.id === id);
      return [o.x + 40, o.y + 10];
    };
  });
  const is = (f, arg) => page.evaluate(f, arg);
  const frame = () => is(() => (update(1 / 60), render()));

  // the list, with a real mouse
  let at = await is(() => {
    const c = ordParty(['cleric', 'cleric'], ['mage', 'mage']);
    ctrl.hp = 40;
    ordStep(1.5);
    render();
    const s = bodyScreen(c);
    return [s.x, s.y];
  });
  await page.mouse.move(...at);
  await page.mouse.down({ button: 'right' });
  await is(() => ordStep(0.1));
  const guarding = await is(() => ctrl.blocking);
  await page.mouse.up({ button: 'right' });
  await frame();
  check(guarding && (await is(() => orderMenu && orderMenu.m === party[1])), 'a short right click on a companion opens their orders'); // prettier-ignore
  await page.mouse.click(...(await is(() => ordSpot('healMe'))));
  let r = await is(() => {
    const m = party[1],
      T = m.task && m.task.type,
      open = !!orderMenu;
    m.mana = m.c.mana = 900;
    const t = ordStep(90, () => !m.task);
    return { T, open, t, hp: ctrl.hp, max: ctrl.maxhp };
  });
  check(r.T === 'heal' && !r.open && r.t < 90 && r.hp >= r.max - 0.02, '“Heal me” runs until you are whole, then ends ' + JSON.stringify(r)); // prettier-ignore

  at = await is(() => { render(); const s = bodyScreen(party[1]); return [s.x, s.y]; }); // prettier-ignore
  await page.mouse.move(...at);
  await page.mouse.down({ button: 'right' });
  await is(() => ordStep(0.5));
  await page.mouse.up({ button: 'right' });
  check(await is(() => !orderMenu), 'holding right click over a companion only guards');
  at = await is(() => { render(); const c = rosterCards.find(q => q.m === party[1]); return [c.x + 40, c.y + 20]; }); // prettier-ignore
  const said = await is(([x, y]) => {
    const words = [],
      real = ctx.fillText,
      was = [mouse.sx, mouse.sy];
    ctx.fillText = (...a) => words.push(String(a[0]));
    [mouse.sx, mouse.sy] = [0, 0];
    drawRoster();
    const away = words.splice(0).includes('Health');
    [mouse.sx, mouse.sy] = [x, y];
    downed.push({ m: party[2], t: 21.5, p: 0 });
    drawRoster();
    downed.pop();
    ctx.fillText = real;
    [mouse.sx, mouse.sy] = was;
    return { away, over: words.includes('Health'), down: words.includes('Down 22s') };
  }, at);
  check(!said.away && said.over && said.down, 'a party row shows its numbers when pointed at, and who is down stays listed ' + JSON.stringify(said)); // prettier-ignore
  await page.mouse.click(at[0], at[1], { button: 'right' });
  await frame();
  check(await is(() => orderMenu && orderMenu.m === party[1]), 'so does their card at the top left');
  await page.mouse.click(...(await is(() => ordSpot('heal'))));
  check(await is(() => !!orderMenu && !allows(party[1], 'heal')), 'a switch turns healing on their own off, and the list stays'); // prettier-ignore
  await page.keyboard.down('Shift');
  await page.mouse.click(...(await is(() => ordSpot('point'))));
  await page.keyboard.up('Shift');
  check(await is(() => !orderMenu && party.slice(1).every(m => m.rts.post === 'point')), 'Shift gives everyone the order'); // prettier-ignore

  // what the orders do
  r = await is(() => {
    const m = ordParty(['cleric', 'cleric']);
    m.c.mana = m.mana = 900;
    m.rts.allowed.heal = false;
    ctrl.hp = 30;
    ordStep(4);
    const off = ctrl.hp;
    m.rts.allowed.heal = true;
    ordStep(6);
    return { off, on: ctrl.hp };
  });
  check(r.off < 31 && r.on > 35, 'a Cleric heals on their own only while allowed ' + JSON.stringify(r));

  r = await is(() => {
    const m = ordParty(['cleric', 'cleric']);
    ctrl.sta = 5;
    ctrl.hp = 30;
    m.mana = m.c.mana = 900;
    const rows = orderRows(m);
    ordGive(m, 'prayer');
    const t = ordStep(12, () => !m.task);
    ctrl.sta = 5;
    ordGive(m, 'stamina');
    ordStep(1.5);
    return { prayed: ctrl.hp > 60, t, sta: ctrl.sta, can: rows.filter(q => q.group === 'now').map(q => q.id) };
  });
  check(r.prayed && r.sta > 10, 'a Cleric prays beside you and restores your stamina when asked ' + JSON.stringify(r));

  r = await is(() => {
    const m = ordParty(['barbarian', 'barbarian']);
    ctrl.heading = ctrl.face = 0;
    ordGive(m, 'point');
    ordStep(4);
    const ahead = m.x - ctrl.x;
    ordGive(m, 'guard');
    ordStep(4);
    const side = dist(m, ctrl);
    const far = ordFoe(8);
    ordStep(2);
    const left = far.hp === far.maxhp;
    ordGive(m, 'hold');
    const spot = { ...m.holdAt };
    ents = [];
    ctrl.x -= 6;
    ordStep(3);
    const held = Math.hypot(m.x - spot.x, m.y - spot.y);
    ordGive(m, 'follow');
    ordStep(5);
    return { ahead, side, left, held, back: dist(m, ctrl) };
  });
  check(r.ahead > 2.5 && r.side < 1.8 && r.left && r.held < 0.6 && r.back < 4, 'take point, stay at my side, hold here and follow me ' + JSON.stringify(r)); // prettier-ignore

  r = await is(() => {
    const m = ordParty(['ranger', 'ranger']);
    const near = ordFoe(4),
      far = ordFoe(0, 7);
    ordGive(m, 'fire', 'hold');
    ordStep(3);
    const quiet = near.hp === near.maxhp && far.hp === far.maxhp;
    m.task = { type: 'focus', foe: far };
    ordStep(4);
    const only = far.hp < far.maxhp && near.hp === near.maxhp;
    far.hp = 0;
    ordStep(0.2);
    return { quiet, only, done: !m.task };
  });
  check(r.quiet && r.only && r.done, 'a companion told to fight nobody still attacks the target you give ' + JSON.stringify(r)); // prettier-ignore

  r = await is(() => {
    const m = ordParty(['bard', 'bard']);
    ordGive(m, 'song_lute');
    ordStep(D.bard.songSeconds + 1, () => !m.task);
    const song = !!(ctrl.tunes && ctrl.tunes.song && ctrl.tunes.song.id === 'lute') && !m.task;
    const g = ordParty(['engineer', 'glyph_engineer'], ['ranger', 'ranger']);
    ordGive(g, 'glyphTurret');
    const set = !!fieldPieceOf(g);
    g.rts.allowed.glyphTurret = false;
    ordGive(g, 'fold');
    ordStep(4, () => !g.task);
    const folded = !fieldPieceOf(g);
    memberDown(party[2]);
    ordGive(g, orderRows(g).find(q => q.id.startsWith('revive_')).id);
    ordStep(9, () => !g.task);
    const kept = restoreMember(JSON.parse(JSON.stringify(pickKeys(g, MEMBER_SAVED)))).rts;
    return { song, set, folded, up: party.length === 3, kept: kept.allowed.glyphTurret };
  });
  check(r.song && r.set && r.folded && r.up && r.kept === false, 'songs, turrets, getting someone up, and orders kept in saves ' + JSON.stringify(r)); // prettier-ignore

  r = await is(() => {
    const out = {};
    for (const cid of OPEN_CLASS_IDS) {
      const m = ordParty([cid, cid]);
      ordFoe(3);
      computeVis();
      openOrders(m, 1200, 700);
      render();
      const L = orderLayout();
      out[cid] = L.x >= 0 && L.y >= 0 && L.x + L.w <= VW && L.y + L.h <= VH && L.h < 540;
    }
    return out;
  });
  check(Object.values(r).every(Boolean), 'every class has a list that fits the screen ' + JSON.stringify(r));
  await page.close();
};
