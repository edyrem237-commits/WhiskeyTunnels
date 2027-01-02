/** Zombie Waves: equal-share XP. Last hits do not decide who levels; qualification does. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'wave share xp');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });

  const r = await page.evaluate(() => {
    const lifeXp = m => {
      let n = m.xp;
      for (let l = 1; l < m.level; l++) n += xpNeed(l);
      return n;
    };
    const load = (party, seed = 3) => {
      window.__game.paused = true;
      window.WT_DEV.load('waves-1', { party, seed, level: 1 });
      window.__game.paused = true;
      godmode = false;
    };
    const startFight = (w, n) => {
      wave = w;
      wphase = 'fight';
      waveTotal = typeof n === 'number' ? n : waveSize(w, party.length);
      ents.length = 0;
      resetWaveShare();
      tickWaveShare(20);
    };
    const kill = (killer, hpMul) => {
      const z = (() => {
        spawnEnemy('zombie', party[0].x + 1, party[0].y, hpMul == null ? waveHp(wave) : hpMul);
        const e = ents[ents.length - 1];
        e.dummy = false;
        return e;
      })();
      damage(z, z.hp * 50, killer);
      return z;
    };
    const why = () => party.map(m => waveShareQualifyWhy(m) || (waveSharePresent(m) ? 'present' : 'absent'));

    // --- idle member: present the whole round, never acts ---
    load('knight,knight');
    startFight(4, 20);
    const idleNeed = waveShareDmgNeed();
    for (let i = 0; i < 20; i++) kill(party[0]);
    const idle = {
      lock: waveXpLockN,
      why: why(),
      ready: party.map(waveShareReady),
      xp: party.map(m => +lifeXp(m).toFixed(2)),
      need: +idleNeed.toFixed(2),
      dmg: party.map(m => +(m.waveDmg || 0).toFixed(2)),
    };

    // --- last hits do not matter: the one who never kills still matches the killer if they qualify ---
    load('knight,knight');
    startFight(4, 10);
    party[1].waveDmg = waveShareDmgNeed();
    waveShareTryPay(party[1]);
    for (let i = 0; i < 10; i++) kill(party[0]);
    const even = {
      why: why(),
      xp: party.map(m => +lifeXp(m).toFixed(2)),
      same: Math.abs(lifeXp(party[0]) - lifeXp(party[1])) < 0.02,
    };

    // --- pure healer, hurt ally ---
    load('cleric,knight');
    startFight(4, 8);
    const patient = party[1];
    patient.hp = patient.maxhp * 0.5;
    const healed = patient.maxhp * 0.12;
    healXp(party[0], healed, patient);
    for (let i = 0; i < 8; i++) kill(party[1]);
    const healer = {
      why: why(),
      ready: party.map(waveShareReady),
      same: Math.abs(lifeXp(party[0]) - lifeXp(party[1])) < 0.02,
    };

    // --- pure healer, unhurt party: overheal does not qualify ---
    load('cleric,knight');
    startFight(4, 8);
    party.forEach(p => (p.hp = p.maxhp));
    healXp(party[0], Math.min(party[1].maxhp, party[1].maxhp - party[1].hp), party[1]);
    for (let i = 0; i < 8; i++) kill(party[1]);
    const unhurt = {
      why: why(),
      ready: party.map(waveShareReady),
      heal: party[0].waveHeal || 0,
      xp: party.map(m => +lifeXp(m).toFixed(2)),
    };

    // --- mid-wave revive (buyback): presence uses time since they returned, not the whole round ---
    load('knight,knight');
    startFight(4, 4);
    const dead = party.pop();
    waveDead.push(dead);
    dead.hp = 0;
    for (let i = 0; i < 2; i++) kill(party[0]);
    reviveDead();
    const atReturn = {
      present: waveSharePresent(party[1]),
      here: party[1].waveHereAt,
      clock: waveClock,
      ready: waveShareReady(party[1]),
    };
    tickWaveShare(1);
    party[1].waveDmg = waveShareDmgNeed();
    waveShareTryPay(party[1]);
    const afterReturn = {
      present: waveSharePresent(party[1]),
      ready: waveShareReady(party[1]),
      why: waveShareQualifyWhy(party[1]),
      xp: +lifeXp(party[1]).toFixed(2),
      fighterXp: +lifeXp(party[0]).toFixed(2),
      caughtUp: Math.abs(lifeXp(party[0]) - lifeXp(party[1])) < 0.02,
    };

    // --- skipped leftovers count toward the wave being fought ---
    load('knight');
    wave = 5;
    wphase = 'fight';
    waveTotal = 10;
    ents.length = 0;
    spawnEnemy('zombie', party[0].x + 2, party[0].y, waveHp(4));
    const carry = ents[ents.length - 1];
    carry.dummy = false;
    carry.waveCarry = true;
    carry.waveCarryWave = 4;
    carry.waveCarryTotal = 100;
    const carryHp = carry.maxhp;
    resetWaveShare();
    tickWaveShare(20);
    const before = lifeXp(party[0]);
    party[0].waveDmg = waveShareDmgNeed();
    waveShareTryPay(party[0]);
    damage(carry, carry.hp * 50, party[0]);
    const skip = {
      paid: +(lifeXp(party[0]) - before).toFixed(3),
      expect: +waveShareZombieXp().toFixed(3),
      totalHp: +waveXpTotalHp.toFixed(1),
      ownHp: +(10 * waveShareTypicalHp(5)).toFixed(1),
      carryHp: +carryHp.toFixed(1),
      usedCurrentWave: Math.abs(lifeXp(party[0]) - before - waveShareZombieXp()) < 0.02,
    };

    // --- turret/trap/fire placed cap: cannot qualify on placed damage alone ---
    load('knight');
    startFight(4, 20);
    const need = waveShareDmgNeed();
    party[0].waveDmgPlaced = need;
    const placedOnly = waveShareQualifyWhy(party[0]);
    party[0].waveDmgPlaced = need * WV.shareXp.placedCap;
    party[0].waveDmg = need * (1 - WV.shareXp.placedCap);
    const placedMix = waveShareQualifyWhy(party[0]);

    // --- guest does not pay ---
    load('knight');
    startFight(4, 4);
    MP.role = 'guest';
    party[0].waveDmg = waveShareDmgNeed();
    for (let i = 0; i < 4; i++) kill(party[0]);
    const guestXp = lifeXp(party[0]);
    MP.role = null;

    // --- other modes still use last-hit XP ---
    window.WT_DEV.load('gym', { party: 'knight,knight', level: 1 });
    window.__game.paused = true;
    godmode = false;
    mode = 'devtest';
    for (const m of party) Object.assign(m, { xp: 0, level: 1 });
    gainXp(100, party[0]);
    const dungeon = party.map(m => m.xp);

    return { idle, even, healer, unhurt, atReturn, afterReturn, skip, placedOnly, placedMix, guestXp, dungeon };
  });

  const said = k => JSON.stringify(r[k]);
  check(r.idle.lock === 2, 'party size is locked at the start of the wave ' + said('idle'));
  check(
    r.idle.ready[0] && !r.idle.ready[1] && r.idle.why[1] === 'present' && r.idle.xp[1] === 0,
    'an idle member who is present does not qualify and earns no share XP ' + said('idle')
  );
  check(r.idle.xp[0] > 0, 'the fighter earns share XP as zombies die ' + said('idle'));
  check(r.even.same && r.even.why[0] === 'damage' && r.even.why[1] === 'damage', 'qualifiers get the same XP whoever landed the kills ' + said('even')); // prettier-ignore
  check(
    r.healer.ready[0] && r.healer.why[0] === 'heal' && r.healer.same,
    'a pure healer who restores 10% of a member’s missing health qualifies and matches the fighter ' + said('healer')
  );
  check(
    !r.unhurt.ready[0] && r.unhurt.why[0] === 'present' && r.unhurt.heal === 0 && r.unhurt.xp[0] === 0,
    'healing an unhurt party does not qualify ' + said('unhurt')
  );
  check(!r.atReturn.present && !r.atReturn.ready, 'a buyback is not present in the same instant they return ' + said('atReturn')); // prettier-ignore
  check(
    r.afterReturn.present && r.afterReturn.why === 'damage' && r.afterReturn.caughtUp,
    'once they are back they can qualify, and catch up on share XP they missed ' + said('afterReturn')
  );
  check(r.skip.usedCurrentWave && r.skip.totalHp > r.skip.ownHp, 'leftovers from a skipped wave count toward the wave being fought ' + said('skip')); // prettier-ignore
  check(!r.placedOnly && r.placedMix === 'damage', 'turret, trap and fire damage counts up to half the damage threshold ' + JSON.stringify({ placedOnly: r.placedOnly, placedMix: r.placedMix })); // prettier-ignore
  check(r.guestXp === 0, 'a multiplayer guest never grants share XP ' + r.guestXp);
  check(r.dungeon[0] === 100 && r.dungeon[1] === 10, 'other modes still pay last-hit and teammate XP ' + JSON.stringify(r.dungeon)); // prettier-ignore
};
