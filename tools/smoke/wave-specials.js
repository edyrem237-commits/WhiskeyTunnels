/** Zombie Waves: special zombies, points, the supply post, the gamble chest and the end screen. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'wave specials');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 3 });
    window.__game.paused = true;
    window.step = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (each) each();
        update(1 / 60);
      }
    };
    /** An empty field in the middle of a wave that never ends by itself, with only you on it. */
    window.fresh = () => {
      ents = [];
      waveFuses = [];
      for (const f of forts.slice()) removeFort(f);
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      ctrl.kx = ctrl.ky = ctrl.slowT = 0;
      toSpawn = 0;
      wphase = 'build';
      wT = 999;
    };
    window.foe = (type, dx, dy) => {
      spawnEnemy(type, ctrl.x + dx, ctrl.y + dy, waveHp(1));
      ents[ents.length - 1].aggro = true;
      return ents[ents.length - 1];
    };
    window.wallAt = (dx, dy) => {
      const f = makeFort('wall', 'wood', ctrl.x + dx, ctrl.y + dy, 0);
      addFort(f);
      return f;
    };
  });

  let s = await page.evaluate(() => {
    const share = w => {
      wave = w;
      pickWaveMix();
      const n = {};
      for (let i = 0; i < 4000; i++) {
        const k = waveKind();
        n[k] = (n[k] || 0) + 1;
      }
      return n;
    };
    const out = [
      share(1),
      share(2),
      share(3),
      share(23),
      waveHp(43) > 2 * waveHp(23),
      waveHp(123) > 20 * waveHp(23),
      waveSize(4, 1),
      waveSize(1, 1),
    ];
    wave = 1;
    return out;
  });
  check(Object.keys(s[0]).join() === 'zombie', 'prelim wave 1 is shamblers only');
  check(s[1].zombie_runner > 0 && !s[1].zombie_bomber && !s[1].zombie_armored, 'prelim wave 2 adds runners only');
  check(
    Object.keys(s[2]).join() === 'zombie' || (s[2].zombie_runner > 0 && !s[2].zombie_bomber && !s[2].zombie_armored),
    'prelim wave 3 stays light ' + JSON.stringify(s[2])
  );
  check(
    Object.keys(s[3]).length === 4 && s[3].zombie > 2400,
    'late waves mix all, mostly ordinary ' + JSON.stringify(s[3])
  );
  check(s[4] && s[5], 'zombie health keeps growing past the scaled wave 20');
  check(s[6] === 150 && s[7] === 100, 'wave 4 opens the first tier with 150');

  s = await page.evaluate(() => {
    fresh();
    const near = foe('zombie_armored', 2, 0);
    near.face = Math.PI; // looks at you
    damage(near, 100, ctrl);
    const front = near.maxhp - near.hp;
    near.hp = near.maxhp;
    near.face = 0;
    damage(near, 100, ctrl);
    const back = near.maxhp - near.hp;
    near.hp = near.maxhp;
    near.face = Math.PI;
    damage(near, 100, { x: near.x, y: near.y, vx: 40, vy: 0, src: ctrl });
    const shot = near.maxhp - near.hp;
    return { front, back, shot };
  });
  check(
    s.front < s.back * 0.4 && s.shot < s.back * 0.4,
    'armor stops blows and shots from the front only ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    fresh();
    foe('zombie_runner', 3, 0);
    let slowed = false;
    step(240, () => (slowed = slowed || ctrl.slowT > 0.3));
    return { slowed, hurt: ctrl.hp < ctrl.maxhp };
  });
  check(s.slowed && s.hurt, 'a runner that hits you slows you ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const wall = wallAt(5, 0),
      far = wallAt(-9, 0);
    syncFlow = () => refreshEnemyFlowNow();
    syncFlow();
    const b = foe('zombie_bomber', 8, 0);
    step(600);
    return { gone: !forts.includes(wall), far: far.hp === far.maxhp, dead: b.hp <= 0, wallHp: wall.hp };
  });
  check(s.gone && s.far && s.dead, 'a bomber walks to a wall and blows it up ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    wave = 6;
    waveTotal = waveSize(6, 1);
    pickWaveMix();
    coins = 0;
    const b = foe('zombie_bomber', 6, 0),
      z = foe('zombie', 7, 0);
    const full = z.hp;
    damage(b, 9999, ctrl);
    const now = z.hp > 0;
    step(30);
    return { now, chip: z.hp < full * 0.85, full, left: z.hp, coins, hurt: ctrl.hp < ctrl.maxhp };
  });
  check(
    s.now && s.chip && !s.hurt,
    'a shot bomber still chips neighbours without wiping the horde ' + JSON.stringify(s)
  );
  check(s.coins > 6 && s.coins < 12, 'both kills pay you points ' + s.coins);

  s = await page.evaluate(() => {
    fresh();
    coins = 0;
    crumble(foe('zombie_armored', 4, 0));
    const rotted = coins;
    const wall = wallAt(3, 3);
    wall.hp = 40 * wall.grade; // the prices don't count what experience added
    const post = props.find(p => p.type === 'supply_post');
    useWaveProp(post);
    const open = waveShop === post;
    buyAtPost(1);
    const broke = coins;
    coins = 2;
    buyAtPost(0);
    const part = wall.hp / wall.grade;
    coins = 100;
    buyAtPost(0);
    const full = wall.hp === wall.maxhp,
      left = coins,
      wood = res.wood;
    buyAtPost(3);
    ctrl.x += 9;
    step(1);
    return { rotted, open, broke, part, full, left, wood: res.wood - wood, coins, closed: !waveShop };
  });
  check(s.rotted === 0 && s.open && s.broke === 0, 'no points for rot, nothing on credit ' + JSON.stringify(s));
  check(
    s.part > 40 && s.part < 140 && s.full && s.left === 99,
    'repairs go as far as the points do ' + JSON.stringify(s)
  );
  check(s.wood === 20 && s.coins === s.left - 40 && s.closed, 'wood is sold, walking off closes the post');

  s = await page.evaluate(() => {
    fresh();
    const spots = [],
      got = [];
    let oldOpen = false;
    for (let i = 0; i < 6; i++) {
      const g = gamble;
      spots.push([g.prop.x, g.prop.y].join());
      const near = Math.hypot(g.prop.x - (MW >> 1), g.prop.y - (MH >> 1));
      ctrl.inv = [];
      pickups = [];
      coins = 100;
      useWaveProp(g.prop);
      const paid = coins === 0,
        waits = !ctrl.inv.length;
      coins = 100;
      useWaveProp(g.prop); // busy: takes nothing
      step(140);
      got.push(paid && waits && coins === 100 && near >= 13 && near <= 20.5 && ctrl.inv.length === 1);
      // looked at right after the first move: the second one may put the chest back on the first spot
      if (i === 2) oldOpen = !solid(...spots[0].split(',').map(Number));
    }
    return { spots, got, oldOpen, chests: props.filter(p => p.type === 'gamble_chest').length };
  });
  check(s.got.every(Boolean), 'every pull pays out one thing ' + JSON.stringify(s.got));
  check(
    s.spots[0] === s.spots[2] && s.spots[3] !== s.spots[0] && s.oldOpen && s.chests === 1,
    'the chest moves after three pulls ' + JSON.stringify(s.spots)
  );

  s = await page.evaluate(() => {
    const nurse = makeMember({ cid: 'cleric' }, true);
    nurse.x = 0;
    const with_ = level => {
      fresh();
      nurse.level = level;
      nurse.hp = nurse.maxhp;
      nurse.x = ctrl.x + 3;
      nurse.y = ctrl.y;
      if (level) party = [ctrl, nurse];
      ctrl.infection = 0.4;
      infect(ctrl, foe('zombie_runner', 50, 0));
      const bite = ctrl.infection - 0.4;
      for (let i = 0; i < 100; i++) tickInfection(0.1);
      return [bite, ctrl.infection - 0.4 - bite].map(v => +v.toFixed(4));
    };
    const out = { alone: with_(0), weak: with_(3), strong: with_(12) };
    ctrl.infection = 0.8;
    pushInfection(ctrl, nurse, ctrl.maxhp * 0.2);
    out.healed = ctrl.infection;
    fresh();
    ctrl.infection = 1;
    for (let i = 0; i < 100; i++) tickInfection(0.1);
    out.sick = ctrl.hp / ctrl.maxhp;
    nurse.infection = 1;
    waveTurn(nurse);
    out.turned = ents.map(e => e.type).join();
    ctrl.infection = 0;
    return out;
  });
  check(
    s.alone[0] > s.weak[0] && s.alone[1] > s.weak[1] && s.weak[1] > 0 && s.strong[0] === 0 && s.strong[1] < 0,
    'a weak Cleric slows infection, a strong one stops it and drives it out ' + JSON.stringify(s)
  );
  check(s.healed < 0.6 && s.sick < 0.95 && s.sick > 0.5, 'heals push it back, a full one drains health');
  check(s.turned === 'zombie_runner', 'whoever dies fully infected turns');

  s = await page.evaluate(() => {
    fresh();
    bestWave = 9;
    wave = 7;
    wphase = 'fight';
    const z = foe('zombie_runner', 1, 0);
    foe('zombie', 2, 0);
    damage(ctrl, 99999, z);
    render();
    return { state, end: waveEnd };
  });
  check(
    s.state === 'dead' && s.end.cause === 'Runner' && s.end.crowd === 2 && s.end.wave === 7 && s.end.best === 9,
    'the end screen knows what killed you ' + JSON.stringify(s)
  );
  await page.close();
};
