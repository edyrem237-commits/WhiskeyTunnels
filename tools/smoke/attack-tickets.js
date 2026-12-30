/** Attack tickets: only so many melee enemies go in on one party member at once, and no ticket is ever lost. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'attack-tickets');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const run = (list, o = {}) =>
    page.evaluate(
      ({ list, o }) => {
        window.__game.paused = true;
        window.WT_DEV.load('arena', { cls: 'knight', seed: 5 });
        window.__game.paused = true;
        if (o.zombies !== undefined) wave = o.zombies;
        ctrl.x = 35;
        ctrl.y = 15;
        const all = list.flatMap(([type, n]) => devSpawn(type, n)),
          keep = SW.tickets;
        if (o.off) SW.tickets = null;
        all.forEach((e, i) => {
          const a = (i / all.length) * Math.PI * 2,
            d = 3 + (i % 3) * 0.5;
          Object.assign(e, { x: ctrl.x + Math.cos(a) * d, y: ctrl.y + Math.sin(a) * d, z: ctrl.z, aggro: true });
          if (o.boss && !i) e.boss = true;
        });
        const [x, y] = [ctrl.x, ctrl.y],
          went = new Set();
        let peak = 0,
          swings = 0,
          near = 0,
          hurt = 0;
        const was = new Map();
        for (let i = 0; i < 60 * (o.secs || 20); i++) {
          Object.assign(ctrl, { x, y, hp: 1e6, maxhp: 1e6, stunT: 0, kx: 0, ky: 0 });
          for (const e of all) if (o.sturdy !== false) e.hp = e.maxhp;
          update(1 / 60);
          hurt += 1e6 - ctrl.hp;
          let cost = 0;
          for (const e of all) {
            const on = e.hp > 0 && e.st === 'wind' && !e.b.ranged;
            if (on) cost += SW.tickets ? ticketCost(e) : 1;
            if (on && was.get(e) !== 'wind') {
              swings++;
              went.add(e);
            }
            was.set(e, e.st);
          }
          peak = Math.max(peak, cost);
          if (i % 60 === 0) near = all.filter(e => dist(e, ctrl) < 3.2).length;
          // half way: whoever holds one is stunned, killed or put off its swing
          if (o.break && i === 300) {
            const h = all.filter(e => e.tkt);
            stagger(h[0], 0.5);
            if (h[1]) flinch(Object.assign(h[1], { st: 'wind', t: 0.3, flinchReady: 0 }));
            if (h[2]) damage(h[2], 1e9, ctrl);
            went.clear();
          }
        }
        SW.tickets = keep;
        return { peak, swings, went: went.size, near, hurt: Math.round(hurt), n: all.length };
      },
      { list, o }
    );
  const T = await page.evaluate(() => SW.tickets);
  const show = r => ' ' + JSON.stringify(r);
  const orcs = await run([['orc', 10]]),
    orcsOff = await run([['orc', 10]], { off: true });
  check(orcs.peak === T.foes && orcsOff.peak > T.foes, 'ten orcs: three at a time' + show([orcs, orcsOff]));
  check(orcs.went === 10 && orcs.near === 10, 'everyone gets a turn, and the rest wait close by' + show(orcs));
  const mixed = await run([['goblin', 5], ['skeleton', 3], ['brute', 2]]); // prettier-ignore
  check(mixed.peak <= T.foes && mixed.went === 10, 'skirmishers and heavies share them' + show(mixed));
  const early = await run([['zombie', 40]], { zombies: 1 }),
    late = await run([['zombie', 40]], { zombies: 30 }),
    off = await run([['zombie', 40]], { zombies: 1, off: true });
  check(early.peak === T.zombies && late.peak > T.zombies && late.peak <= T.zombiesMax, 'zombies: more at once in later waves' + show([early, late, off])); // prettier-ignore
  check(early.hurt > 0 && early.hurt < off.hurt, 'a horde hurts less at once than it did' + show([early.hurt, off.hurt])); // prettier-ignore
  const one = await run([['orc', 1]]),
    oneOff = await run([['orc', 1]], { off: true });
  check(Math.abs(one.swings - oneOff.swings) <= 1, 'one alone fights as before' + show([one, oneOff]));
  const broken = await run([['orc', 8]], { break: true, sturdy: false });
  check(broken.peak === T.foes && broken.went >= 7, 'a stun, a flinch and a death give theirs back' + show(broken));
  const boss = await run([['troll', 1], ['orc', 6]], { boss: true }); // prettier-ignore
  check(boss.peak <= T.foes + T.heavyCost && boss.went === 7, 'a boss is never kept waiting' + show(boss));
  const line = await page.evaluate(() => {
    window.WT_DEV.load('arena', { cls: 'knight', seed: 5 });
    window.__game.paused = true;
    const [back, front, third] = devSpawn('orc', 3);
    ctrl.face = 0;
    Object.assign(back, { x: ctrl.x - 1.8, y: ctrl.y });
    Object.assign(front, { x: ctrl.x + 2.2, y: ctrl.y });
    Object.assign(third, { x: ctrl.x + 3, y: ctrl.y });
    const ask = list => {
      for (const e of list) ticketFor(e, ctrl, dist(e, ctrl), 0.01);
      tickTickets();
    };
    ask([back, front]);
    const first = front.tkt === ctrl && !back.tkt;
    tickTickets();
    ask([back]);
    const gapHolds = !back.tkt; // the next one normally comes a moment later
    front.st = 'wind';
    tickTickets();
    front.flinchReady = 0;
    flinch(front);
    ask([back]);
    const rushed = back.tkt === ctrl && ticketPace(back) > 1 && !front.tkt;
    back.hp = 0;
    ents = ents.filter(e => e.hp > 0);
    ask([third]);
    return { first, gapHolds, rushed, afterDeath: third.tkt === ctrl && ticketPace(third) > 1 };
  });
  check(line.first, 'the one in front goes before a nearer one behind');
  check(line.gapHolds && line.rushed && line.afterDeath, 'a cancelled swing or a death brings the next in at once' + show(line)); // prettier-ignore
  await page.close();
};
