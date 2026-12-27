/** The leaderboard: what counts, who gets the credit, and the key that opens it. */
const path = require('path');
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'leaderboard');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { party: 'knight,ranger,cleric' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
  });
  const fight = await page.evaluate(() => {
    const [a, b, c] = party,
      foe = () => {
        ents.length = 0;
        window.WT_DEV.spawn('zombie', 1);
        const e = ents[0];
        e.dummy = false;
        return e;
      };
    const clean = combatStats().every(r => TALLY_KEYS.every(k => r[k] === 0));
    let e = foe();
    const whole = shown(e.hp, e);
    damage(e, e.hp * 50, a);
    const overkill = Math.abs(a.tally.damage - whole) < 0.01;
    // fire keeps burning in the name of whoever lit it
    e = foe();
    e.hp = 1;
    damage(e, 50, e, { by: b });
    const fire = b.tally.kills;
    // a zombie that rots away is nobody's kill
    e = foe();
    e.hp = 0;
    crumble(e);
    const kills = a.tally.kills + b.tally.kills + c.tally.kills;
    ents.length = 0;
    memberDown(c);
    const board = combatStats().find(r => r.m === c);
    b.x = a.x + 30;
    a.x = c.x;
    a.y = c.y;
    takeControl(a);
    a.hurtT = a.stunT = 0;
    keys[KB.interact] = true;
    for (let i = 0; i < 6 * 60 && downed.length; i++) updateDowned(1 / 60);
    keys[KB.interact] = false;
    const lifted = { up: party.includes(c), revives: a.tally.revives, others: b.tally.revives };
    const saved = restoreMember(JSON.parse(JSON.stringify(pickKeys(a, MEMBER_SAVED))));
    return { clean, overkill, fire, kills, knocks: c.tally.knocks, deaths: c.tally.deaths, down: board.down, lifted, saved: saved.tally, own: a.tally }; // prettier-ignore
  });
  check(fight.clean, 'a new run starts with an empty board');
  check(fight.overkill, 'damage counts only what the enemy had left');
  check(fight.fire === 1 && fight.kills === 2, 'fire credits who lit it, and a rotted zombie credits nobody');
  check(fight.knocks === 1 && fight.deaths === 0 && fight.down, 'going down is a knock, not a death');
  check(fight.lifted.up && fight.lifted.revives === 1 && !fight.lifted.others, 'whoever held F gets the revive');
  check(JSON.stringify(fight.saved) === JSON.stringify(fight.own), 'a campaign save keeps the numbers');

  const open = () => page.evaluate(() => scoresOpen);
  await page.keyboard.press('o');
  check(await open(), 'O opens the leaderboard');
  await page.evaluate(() => window.__game.render());
  await page.screenshot({ path: path.join(shots, 'leaderboard.png') });
  await page.keyboard.press('Escape');
  check(!(await open()) && !(await page.evaluate(() => settingsOpen())), 'Esc closes it and nothing else');

  const lost = await page.evaluate(() => {
    const [a, b, c] = party;
    const living = () => party.filter(m => m.hp > 0);
    while (living().length > 1) damage(living()[living().length - 1], 99999, living()[0], { kb: 0 });
    const last = living()[0];
    if (last) damage(last, 99999, last, { kb: 0 });
    while (downed.length && state === 'play') updateDowned(downed[0].t + 1);
    if (state === 'wave_revive') wavePartyReviveDecline();
    window.__game.render();
    return { state, deaths: [a, b, c].map(m => m.tally.deaths), knocks: a.tally.knocks, rows: combatStats().length };
  });
  check(lost.state === 'dead' && lost.rows === 3, 'the board stays when the party is lost');
  check(lost.deaths.join() === '1,1,1' && lost.knocks === 0, 'everyone lost with the party counts as one death');

  const keysFor = await page.evaluate(() => {
    const old = Object.assign({}, KB_DEFAULT, { plant: 'o' }),
      saved = Object.assign({}, old);
    delete saved.scores;
    addScoresKey(old, saved);
    return [old.scores, old.plant];
  });
  check(keysFor[0] !== 'o' && keysFor[1] === 'o', 'an older key setup that uses O keeps it');
  await page.close();
};
