/** The Dungeons mode: new floors every run, rooms with a purpose, bosses that hold the way down, and how a run ends. */
const path = require('path');
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'dungeons');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  const load = (id, o = {}) =>
    page.evaluate(
      ([id, o]) => {
        window.WT_DEV.load(id, o);
        window.__game.paused = true;
      },
      [id, o]
    );

  // ---- layouts ----
  const built = await page.evaluate(() => {
    const out = { floors: 0, secrets: 0, bad: [], prints: new Set(), same: true, foes: [] };
    window.WT_DEV.load('floor-1', { seed: 1 });
    window.__game.paused = true;
    for (let run = 1; run <= 5; run++)
      for (let n = 1; n <= DELVE_FLOORS; n++) {
        delve = newDelve(run * 7717);
        depth = n;
        enterFloor();
        out.floors++;
        const bad = why => out.bad.push(`run ${run} floor ${n}: ${why}`),
          print = map.join('');
        if (out.prints.has(print)) bad('the same layout again');
        out.prints.add(print);
        if (n === 1) {
          enterFloor();
          if (map.join('').length !== print.length) out.same = false;
        }
        // everything can be walked to from the start; water counts, the secret room only once its wall is down
        const reach = () => {
          const R = delveReach(Math.floor(ctrl.x), Math.floor(ctrl.y));
          return { has: i => !!R[i] };
        };
        const S = delve.floor.secret,
          hatch = map.indexOf(5);
        let R = reach();
        if (!R.has(hatch)) bad('no way to the stairs');
        const cell = o => Math.floor(o.y) * MW + Math.floor(o.x);
        for (const e of ents) if (![0, 1, -1, MW, -MW].some(d => R.has(cell(e) + d))) bad(e.type + ' is walled in');
        for (const p of props)
          if (!p.secret && ![1, -1, MW, -MW].some(d => R.has(p.y * MW + p.x + d))) bad(p.type + ' out of reach');
        for (const p of props) {
          const i = p.y * MW + p.x,
            next = [i + 1, i - 1, i + MW, i - MW].filter(j => map[j] === 3);
          if (next.length && !next.some(j => elev[j] === elev[i])) bad(p.type + ' down a hole');
          if (!p.secret && !p.locked && next.some(j => !R.has(j) && !(prefabSolidCells[j] || []).length))
            bad(p.type + ' shuts a corner off');
        }
        if (S) {
          out.secrets++;
          if (R.has((S.y + 1) * MW + S.x + 1) || R.has((S.y + 2) * MW + S.x + 1)) bad('the secret room is open');
          breakSecret();
          R = reach();
          if (!R.has((S.y + 2) * MW + S.x + 1)) bad('the secret room can not be entered');
        }
        const boss = ents.filter(e => e.boss).length;
        if (boss !== (n % 3 === 0 ? 1 : 0)) bad(boss + ' bosses');
        if (props.some(p => p.locked) !== ents.some(e => e.bearer)) bad('lock and key do not match');
        for (const [room, kind] of [
          ['shrine', 'fountain'],
          ['graves', 'grave'],
        ])
          // prettier-ignore
          if (dungeonRooms.some(r => r.kind === room) && !dungeonDecor.some(o => o.kind === kind)) bad('no ' + kind);
        const total = ents.reduce((a, e) => a + (e.xpPart || 0), 0);
        if (Math.abs(total - 1) > 0.001) bad('kills are worth ' + total + ' of the floor');
        out.foes.push(ents.length);
      }
    return { ...out, prints: out.prints.size };
  });
  check(!built.bad.length, `${built.floors} floors: all reachable, all different ` + built.bad.slice(0, 6).join('; '));
  check(built.secrets > built.floors * 0.7, 'most floors hide a secret room (' + built.secrets + ')');
  check(Math.max(...built.foes) < 60, 'foes on a floor: ' + Math.min(...built.foes) + ' to ' + Math.max(...built.foes));

  // ---- the way down, bosses and levels ----
  await load('floor-3', { seed: 4, level: 5 });
  const fight = await page.evaluate(() => {
    const out = {},
      step = s => {
        for (let i = 0; i < s * 60; i++) update(1 / 60);
      },
      boss = ents.find(e => e.boss),
      hall = dungeonRooms.find(r => r.role === 'hatch'),
      stand = (dx, dy) => {
        ctrl.x = hall.cx + 0.5 + dx;
        ctrl.y = hall.cy + 0.5 + dy;
        ctrl.z = elevAt(Math.floor(ctrl.x), Math.floor(ctrl.y));
      };
    devGod = true;
    ents = [boss];
    boss.x += 3;
    stand(0, 0);
    step(0.1);
    out.sealed = depth === 3 && !delve.floor.open;
    boss.aggro = true;
    party.forEach(m => (m.ai = m !== ctrl));
    boss.hp = boss.maxhp * 0.6;
    out.called = 0;
    for (let i = 0; i < 240 && !out.called; i++) {
      update(1 / 60);
      out.called = ents.filter(e => e !== boss && e.xpPart === 0).length;
    }
    const seenMoves = new Set();
    for (let i = 0; i < 1500 && boss.hp > 0; i++) {
      boss.hp = Math.max(boss.hp, boss.maxhp * 0.5);
      if (boss.special) seenMoves.add(boss.special);
      update(1 / 60);
    }
    out.moves = [...seenMoves];
    const lv = ctrl.level;
    stand(0, 0);
    damage(boss, 1e7, ctrl);
    out.minions = ents.filter(e => e.hp > 0).length;
    step(0.1);
    out.waits = depth === 3;
    stand(-4, 0);
    step(0.1);
    out.open = delve.floor.open;
    out.levels = ctrl.level - lv;
    const dead = party.find(m => m !== ctrl);
    party = party.filter(m => m !== dead);
    dead.hp = 0;
    delve.fallen.push(dead);
    stand(0, 0);
    step(0.1);
    out.next = depth === 4 && party.includes(dead) && dead.hp > 0;
    return out;
  });
  check(fight.sealed, 'the stairs are shut while the boss lives');
  check(
    fight.called >= 2 && fight.moves.length >= 2,
    'the boss calls help and uses its moves ' + JSON.stringify(fight)
  );
  check(fight.minions === 0 && fight.waits && fight.open, 'its death ends the fight, and the stairs wait for you');
  check(fight.levels >= 0 && fight.next, 'the next floor brings the fallen back');

  // ---- things to use, with real keys ----
  await load('floor-2', { seed: 3, god: true });
  const use = await page.evaluate(() => {
    const out = {},
      press = () => {
        for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { key: KB.interact, bubbles: true }));
      },
      go = (x, y) => {
        ctrl.x = x;
        ctrl.y = y;
        ctrl.z = elevAt(Math.floor(x), Math.floor(y));
        pickups = [];
        if (invOpen) closeInv();
        update(1 / 60);
      },
      beside = p => {
        for (const [dx, dy] of [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ])
          // prettier-ignore
          if (map[(p.y + dy) * MW + p.x + dx] === 3) {
            go(p.x + dx + 0.5, p.y + dy + 0.5);
            if (nearProp(ctrl) === p) return; // the floor is dealt afresh: another container may stand by this side
          }
      };
    // the vault can stand by the cracked wall, or by a fountain or grave: those wait for their turn
    const S = delve.floor.secret,
      extras = dungeonDecor.filter(o => o.kind === 'fountain' || o.kind === 'grave');
    S.open = true;
    for (const o of extras) o.used = true;
    const lock = props.find(p => p.locked),
      key = ents.find(e => e.bearer);
    beside(lock);
    press();
    out.locked = !invOpen;
    damage(key, 1e7, ctrl);
    press();
    out.unlocked = invOpen && openProp === lock && lock.inv.some(i => IT[i.id].type === 'weapon');
    closeInv();
    // the floor is dealt afresh, and on some every chest has a neighbour: take the one with most room and clear around it
    const room = p => Math.min(...props.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.y - p.y))),
      chest = props.filter(p => p.type === 'chest' && !p.secret && p !== lock).sort((p, q) => room(q) - room(p))[0];
    props = props.filter(q => q === chest || q === lock || q.secret || Math.hypot(q.x - chest.x, q.y - chest.y) >= 3);
    chest.mimic = true;
    const had = chest.inv.length;
    beside(chest);
    press();
    const m = ents.find(e => e.type === 'mimic');
    out.mimic = !!m && !invOpen;
    render(); // it has a look of its own
    pickups = [];
    damage(m, 1e7, ctrl);
    out.hoard = pickups.filter(p => p.item).length >= had;
    S.open = false;
    go(S.door[0] + 0.5 + (S.north ? 0 : 1), S.door[1] + 0.5 + (S.north ? 1 : 0));
    // a barrel further along the wall does not take the key
    props.push({ ...props.find(p => !p.secret), type: 'barrel', d: PR.barrel, x: S.door[0] + (S.north ? 1 : 2), y: S.door[1] + (S.north ? 2 : 1) }); // prettier-ignore
    out.text = (delveThing(ctrl) || {}).text;
    press();
    out.broke = S.open && map[S.door[1] * MW + S.door[0]] === 3;
    for (const o of extras) o.used = false;
    props = props.filter(p => p.secret); // a nearer container would rightly take the key
    for (const kind of ['fountain', 'grave']) {
      const o = dungeonDecor.find(o => o.kind === kind);
      if (!o) continue;
      go(o.x - 0.5, o.y + 0.5);
      press();
      out[kind] = o.used;
    }
    ents = [];
    const s = delve.floor.spikes[0];
    devGod = false;
    ctrl.hp = ctrl.maxhp;
    go(s.x + 0.5, s.y + 0.5);
    for (let i = 0; i < 40; i++) update(1 / 60);
    out.spikes = ctrl.hp < ctrl.maxhp && delve.floor.spikes.length >= 4;
    return out;
  });
  check(use.locked && use.unlocked, 'the vault chest opens with the key only ' + JSON.stringify(use));
  check(use.mimic && use.hoard, 'a mimic bites, and gives up its loot');
  check(/CRACKED/.test(use.text) && use.broke, 'the cracked wall breaks ' + JSON.stringify(use));
  check(use.fountain && use.grave && use.spikes, 'fountain, grave and spikes work ' + JSON.stringify(use));

  // ---- how a run ends ----
  await load('floor-12', { seed: 2, level: 19 });
  const end = await page.evaluate(() => {
    const out = {};
    delve.floor.open = true;
    takeStairs();
    out.won = state === 'dead' && delve.won;
    render();
    return out;
  });
  await page.screenshot({ path: path.join(shots, 'dungeons-won.png') });
  await load('floor-2', { seed: 2, party: 'knight', level: 4 });
  const lost = await page.evaluate(() => {
    const e = ents.find(e => !e.bearer);
    e.lvl = 60;
    ctrl.hp = 1;
    damage(ctrl, 1e5, e);
    const over = state === 'dead' && !delve.won && !!delve.cause;
    render();
    const old = delve.seed;
    partySize = 1;
    startRun();
    return { over, fresh: ctrl.level === 1 && depth === 0 && delve.seed !== old && coins === 0 && !delve.kills };
  });
  check(end.won, 'clearing the last floor wins the run');
  check(lost.over && lost.fresh, 'death ends the run and the next starts at level 1 ' + JSON.stringify(lost));
  await page.close();
};
