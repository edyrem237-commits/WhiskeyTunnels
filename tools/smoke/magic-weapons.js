/** Tomes and staffs: spells, glyphs and heals grow with the tier, and an echo staff repeats the damage alone. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'magic weapons');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  const out = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'mage' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z },
      step = s => {
        for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60);
      };
    let m;
    const member = (cid, weapon, subclass) => {
      m = makeMember({ cid, subclass, gender: 'Female' }, false);
      Object.assign(m, at);
      m.eq.weapon = weapon;
      m.mana = m.ink = 1000;
      party = [m];
      ctrl = m;
      m.known = Object.fromEntries(Object.keys(SP).map(id => [id, true]));
      ents = [];
      projs.length = 0;
      resetSpellWorld();
      fireTiles.clear();
      return m;
    };
    const foe = (dx, dy = 0) => {
      spawnEnemy('troll', at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true, spd: 0 });
    };
    const bolt = (weapon, wait = 1.4) => {
      member('mage', weapon);
      const e = foe(3);
      m.rocks = [{ slot: 0, t: 1, from: at, seed: 0 }];
      shootRock(m, 'earth', e.x, e.y, at.z);
      let stuns = 0,
        was = 0;
      for (let t = 0; t < wait; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (e.stunT > was) stuns++;
        was = e.stunT;
      }
      return { dmg: 9000 - e.hp, stuns };
    };
    const r = { base: bolt('tome'), best: bolt('mage_mythril_codex'), echo: bolt('mage_echo_staff') };
    // held spells: the same burst of flame with and without the echo
    const flame = weapon => {
      member('mage', weapon);
      const e = foe(3);
      const s = SP.firebolt;
      withMastery(m, 'firebolt', () =>
        tickStream(m, { t: 1, tick: 0, id: 'firebolt', sound: 1 }, SP.firebolt, 0, 0.01)
      );
      const hit = 9000 - e.hp;
      e.burn = 0;
      step(0.6);
      return { hit, total: 9000 - e.hp, base: s.damagePerSecond };
    };
    r.flame = flame('mage_echo_staff');
    r.flameTome = flame('tome');
    // wind throws once; its echo only hurts
    member('mage', 'mage_echo_staff');
    const w = foe(2);
    withMastery(m, 'air', () => tickGust(m, { t: 2, id: 'air' }, SP.air, 0));
    const first = 9000 - w.hp;
    w.loft = null;
    step(0.6);
    r.wind = { first, total: 9000 - w.hp, loft: !!w.loft };
    // the echo of a fireball lights nothing
    const ball = weapon => {
      member('mage', weapon);
      const e = foe(4);
      castSpell(m, 'fireball', e.x, e.y, at.z);
      const queued = echoes.length;
      step(0.3);
      projs.length = 0;
      step(0.3);
      const p = projs.find(q => q.spell === 'fireball');
      return { queued, echo: !!(p && p.echo), dmg: p && p.dmg, left: echoes.length };
    };
    r.ball = ball('mage_echo_staff');
    r.ballTome = ball('tome');
    // glyphs, and a trap that remembers its staff
    const glyph = (weapon, trap, el = 'dark') => {
      member('mage', weapon);
      m.maxhp = 5000;
      m.hp = 100;
      const e = foe(trap ? 0.5 : 3);
      castGlyph(m, { el, cx: e.x, cy: e.y, scale: 1, accPct: 100, trap });
      m.eq.weapon = 'tome';
      const now = 9000 - e.hp,
        healed = m.hp - 100;
      step(1.4);
      return { now, total: 9000 - e.hp, healed, after: m.hp - 100 };
    };
    r.dark = glyph('tome');
    r.darkBest = glyph('mage_mythril_codex');
    r.darkEcho = glyph('mage_echo_staff');
    r.trapEcho = glyph('mage_echo_staff', true, 'light');
    r.trapTome = glyph('tome', true, 'light');
    // healing
    const heal = (weapon, subclass) => {
      member('cleric', weapon, subclass);
      return withMastery(m, 'big_heal', () => healOf(m, SP.big_heal));
    };
    r.heal = { mace: heal('morning_star'), best: heal('cleric_mythril_warhammer'), nun: heal('tome', 'nun') };
    r.heal.nunBest = heal('mage_mythril_codex', 'nun');
    // a cast inside a cast does not grow twice, and nothing leaks into the data
    member('mage', 'mage_mythril_codex');
    r.nested = withMastery(m, 'earth', () => withMastery(m, 'earth', () => SP.earth.damage));
    r.clean = SP.earth.damage;
    // loot
    const roll = n => Array.from({ length: n }, () => IT[pickWeapon('mage', 6)].shape);
    member('cleric', 'tome', 'nun');
    r.nunLoot = [...new Set(roll(200))].sort().join() + ' ' + weaponKit(m);
    member('mage', 'tome');
    r.mageLoot = [...new Set(roll(200))].sort().join();
    r.smith = [betterWeapon('mage_echo_staff'), betterWeapon('tome')].join();
    r.text = focusText(IT.mage_iron_echo_staff, m).join(', ');
    // the echoes of a crowd stay cheap: one entry per tick of flame, however many it burned
    member('mage', 'mage_echo_staff');
    for (let i = 0; i < 40; i++) foe(2 + (i % 10) * 0.2, 0);
    withMastery(m, 'firebolt', () => tickStream(m, { t: 1, tick: 0, id: 'firebolt', sound: 1 }, SP.firebolt, 0, 0.01));
    r.crowd = echoes.length;
    resetSpellWorld();
    r.reset = echoes.length;
    return r;
  });
  const say = JSON.stringify(out),
    near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
  check(near(out.best.dmg, out.base.dmg * 1.9), 'the best tome adds 90% to a spell ' + say);
  check(near(out.echo.dmg, out.base.dmg * 1.05 * 1.4), 'an echo staff repeats a stone at 40%');
  check(out.echo.stuns === out.base.stuns && out.base.stuns === 1, 'the echo of a stone does not stun');
  check(
    out.flame.total > out.flame.hit && out.flameTome.total === out.flameTome.hit,
    'flame echoes, from a staff only'
  );
  check(near(out.wind.total, out.wind.first * 1.4) && !out.wind.loft, 'wind echoes its damage and throws nobody twice');
  check(out.ball.queued === 1 && out.ball.echo && out.ball.left === 0, 'fireball echoes once, and the echo does not');
  check(near(out.ball.dmg, 70 * 1.05 * 0.4, 0.1) && out.ballTome.queued === 0, 'its echo carries 40% of the damage');
  check(near(out.darkBest.now, out.dark.now * 1.9), 'glyphs grow with the tome');
  check(near(out.darkBest.healed, out.dark.healed * 1.45), 'drained life grows by half as much');
  check(
    out.darkEcho.total > out.darkEcho.now && out.darkEcho.after === out.darkEcho.healed,
    'a glyph echo drains none'
  );
  check(out.trapEcho.total > out.trapTome.total * 1.3, 'a trap keeps the staff it was drawn with');
  check(near(out.heal.best, out.heal.mace * 1.45, 0.1), 'healing grows with the mace');
  check(near(out.heal.nunBest, out.heal.nun * 1.45, 0.1), 'and with the tome of a Nun');
  check(near(out.nested, 9 * 1.9, 0.01) && out.clean === 9, 'the tome counts once and the data stays as it was');
  check(
    out.nunLoot === 'book,staff mage' && out.mageLoot === 'book,staff',
    'a Nun finds tomes and staffs, a Mage tomes and staffs'
  );
  check(out.smith === 'mage_iron_echo_staff,mage_bound_grimoire', 'the smith stays on the ladder');
  check(out.text === 'Spells +15%, Spells echo', 'the satchel says what a staff does');
  check(out.crowd === 1 && out.reset === 0, 'a burned crowd is one echo, and a new map clears them');
  await page.close();
};
