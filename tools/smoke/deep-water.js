// The Islands map: deep water eats stamina and drowns the player, the current brings them in to be lifted, nobody else
// walks into it, bridges over it are safe, and zombies let go from an airship land before they walk.
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => failures.push('deep water pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=islands&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const g = window.__game,
      out = {},
      run = s => {
        for (let t = 0; t < s; t += 0.05) g.update(0.05);
      };
    g.paused = true;
    render = () => {};
    ents = [];
    toSpawn = 0;
    wphase = 'build';
    wT = 9999;
    const me = ctrl,
      deep = [];
    for (let i = 0; i < map.length; i++) if (deepTile(i) && !deckAt(i % MW, (i / MW) | 0)) deep.push(i);
    const put = (m, i) => Object.assign(m, { x: (i % MW) + 0.5, y: ((i / MW) | 0) + 0.5, z: 0, vx: 0, vy: 0 });
    const shallow = map.findIndex((t, i) => t === 11 && shoreDist[i] === 1 && !deckAt(i % MW, (i / MW) | 0)),
      full = maxSta(me);
    put(me, shallow);
    run(3);
    out.shallow = me.sta / full;
    // walking out from a beach sinks you a little more with each step, not half under at once
    const beach = map.findIndex(
      (t, i) => t !== 11 && [1, 2, 3].every(k => map[i + k] === 11 && !deckAt((i + k) % MW, (i / MW) | 0))
    );
    out.wade = [0.1, 0.6, 1.1, 1.6, 2.4].map(d => {
      Object.assign(me, { x: (beach % MW) + 1 + d, y: ((beach / MW) | 0) + 0.5, z: 0, vx: 0, vy: 0 });
      return Math.round(wadeSink({ x: me.x, y: me.y }) * 100) / 100;
    });
    const dk = [...decks.values()].find(d => d.rope && deepTile(d.y * MW + d.x));
    Object.assign(me, { x: dk.x + 0.5, y: dk.y + 0.5, z: dk.z });
    run(2);
    out.bridge = me.sta / full;
    // a companion told to walk straight off it stays on
    const mate = party.find(m => m.ai);
    Object.assign(mate, { x: dk.x + 0.5, y: dk.y + 0.5, z: dk.z });
    for (let k = 0; k < 200; k++) moveBody(mate, 0.05, 0.05);
    out.mateDeep =
      deepTile(Math.floor(mate.y) * MW + Math.floor(mate.x)) && !deckAt(Math.floor(mate.x), Math.floor(mate.y));
    // ropes: no walking off the side of a bridge, and every bridge has all its posts and rope pieces
    const mid = ropeSpans.reduce((a, b) => (b.len > a.len ? b : a)),
      walker = { r: 0.28, team: 'party', x: mid.ax + mid.ux * mid.len * 0.5, y: mid.ay + mid.uy * mid.len * 0.5, z: mid.z }; // prettier-ignore
    for (let k = 0; k < 200; k++) moveBody(walker, -mid.uy * 0.05, mid.ux * 0.05);
    out.off = Math.round(onSpan(mid, walker.x, walker.y)[1] * 100) / 100;
    out.posts = ropePosts.length / ropeSpans.length;
    out.unowned = 0;
    for (const dk of new Map(
      [...decks.values()].filter(d => d.rope).map(d => [d.rope.x0 + d.x + ',' + (d.rope.y0 + d.y), d])
    ).values()) {
      const S = ropeSpan(dk);
      for (const side of [-1.3, 1.3])
        for (let t = 0.25; t < S.len; t += 0.5)
          if ([...decks.values()].filter(d => d.rope && ownsRope(d, S, t, side)).length !== 1) out.unowned++;
    }
    // out at sea, 8 tiles from land
    const sea = deep.find(i => shoreDist[i] === 8);
    put(me, sea);
    run(2);
    out.swum = me.sta / full;
    out.up = me.hp > 0;
    let t = 2;
    for (; t < 20 && me.hp > 0; t += 0.05) g.update(0.05);
    out.drownedAt = Math.round(t * 10) / 10;
    out.down = downed.some(d => d.m === me);
    run(6);
    const d = downed.find(d => d.m === me);
    out.shoreAt = shoreDist[Math.floor(me.y) * MW + Math.floor(me.x)];
    // a companion wades out and lifts them
    const near = party[0];
    Object.assign(near, { x: me.x, y: me.y, z: 0, hp: near.maxhp });
    for (let k = 0; k < 400 && downed.includes(d); k++) g.update(0.05);
    out.lifted = me.hp > 0;
    // off the great airship
    ents = [];
    const lane = waveLanes().findIndex(l => l.name === 'GREAT AIRSHIP');
    wave = 1;
    spawnZombieEdge(lane);
    const e = ents[0],
      x = e.x;
    out.high = e.z;
    g.update(0.05);
    out.still = Math.abs(e.x - x) < 0.15 && e.z > 2;
    // measured while it lies where it fell: in the step it gets up it can already be on the edge of a walk or bridge
    let ground = false;
    for (let k = 0; k < 100 && e.drop; k++) {
      if (dropPlace(e.drop).act === 'land') ground = e.z <= elevAt(Math.floor(e.x), Math.floor(e.y)) + 0.01;
      g.update(0.05);
    }
    out.landed = ground && !e.drop && e.hp > 0;
    // rotation: the 3 flying ships rotate continuously across headings while the moored pirate ship stays docked
    const afloat = airships.find(s => !s.z),
      flyers = airships.filter(s => s.z > 0),
      tSave = time,
      seenDirs = flyers.map(() => new Set());
    let afloatMoved = false;
    for (let stepT = 0; stepT < 32; stepT += 1.5) {
      time = stepT;
      syncAirships();
      if (Math.abs(afloat.face - Math.PI / 2) > 1e-6) afloatMoved = true;
      flyers.forEach((s, idx) => seenDirs[idx].add(shipDir(s.face)));
    }
    out.rotated = !afloatMoved && flyers.length === 3 && seenDirs.every(d => d.size >= 12);
    time = tSave;
    syncAirships();
    // both airship lanes: every ship lets them go from six places, and all of them reach dry land near the ship
    const left = new Map(),
      falls = new Set();
    out.badDrops = 0;
    out.maxDropDist = 0;
    for (const l of [1, 2])
      for (let k = 0; k < 120; k++) {
        time = (k % 12) * 2.5;
        syncAirships();
        ents = [];
        spawnZombieEdge(l);
        const d = ents[0].drop,
          q = dropExit(d, 'launch'),
          dd = Math.hypot(d.x - q.x, d.y - q.y);
        if (dd > out.maxDropDist) out.maxDropDist = +dd.toFixed(2);
        falls.add(d.fall);
        left.set(d.ship, (left.get(d.ship) || new Set()).add(d.exit));
        if (map[Math.floor(d.y) * MW + Math.floor(d.x)] === 11 || dd > 5.5) out.badDrops++;
      }
    time = tSave;
    syncAirships();
    out.falls = falls.size;
    out.exits = [...left.values()].map(s => s.size);
    // knocked off the pirate ship's gangway into the shallows, with a brazier straight across the sea
    ents = [];
    spawnZombieEdge(0);
    // the shallow tile just north of the gangway, wherever the map puts it
    const beside = map.findIndex(
      (t, i) => t === 11 && !deepTile(i) && !deckAt(i % MW, (i / MW) | 0) && deckAt(i % MW, ((i / MW) | 0) + 1)?.rope
    );
    const z = Object.assign(ents[0], { x: (beside % MW) + 0.5, y: ((beside / MW) | 0) + 0.5, z: 0 });
    out.waded = beside >= 0;
    run(5);
    out.at = [z.x | 0, z.y | 0, +z.z.toFixed(1)];
    out.climbed = !!deckAt(Math.floor(z.x), Math.floor(z.y)) || map[(z.y | 0) * MW + (z.x | 0)] !== 11;
    // a zombie pressed against the ward, its middle on the ward's last tile, finds its way round
    ents = [];
    spawnZombieEdge(0);
    const ward = waveMapNow().look.pieces.find(p => p[0] === 'sick_ward'),
      w = Object.assign(ents[0], { x: ward[1] + 6.5, y: ward[2] + 5.97, z: 0 });
    Object.assign(me, { x: ward[1] + 10.5, y: ward[2] - 6 });
    g.resetFlow();
    run(5);
    out.round = Math.hypot(w.x - ward[1] - 6.5, w.y - ward[2] - 5.97) > 2;
    // the furniture: every piece stands, and none of it blocks a walk, a bridge or a landing place
    const look = waveMapNow().look;
    out.stands = structures.length - look.pieces.length;
    const [, bx, by] = look.pieces.find(q => q[0] === 'waiting_bench');
    out.bench = collides(bx + 1.4, by + 0.1, 0.27, 0.5, true);
    out.blocks = map.reduce((n, t, i) => n + (prefabSolidCells[i] && deckAt(i % MW, (i / MW) | 0)?.rope ? 1 : 0), 0); // prettier-ignore
    out.inLane = waveLanes()
      .flatMap(l => l.spots)
      .filter(([x, y]) => prefabSolidCells[y * MW + x]).length;
    // no beds out in the open, and what people wait and queue with is on the boardwalk
    const onWalk = ([, x, y]) => map[y * MW + x] === 9 || !!deckAt(x, y);
    out.openBeds = look.pieces.filter(p => p[0] === 'sick_cots').length;
    out.offWalk = look.pieces.filter(p => /^(waiting_bench|queue_rail|check_gate)$/.test(p[0]) && !onWalk(p)).length;
    // both posts at each end of every rope bridge stand on sand or on a walk
    const wet = new Set();
    for (const dk of decks.values()) {
      if (!dk.rope) continue;
      const S = ropeSpan(dk);
      for (const t of [0, S.len])
        for (const side of [-ROPE_HALF, ROPE_HALF]) {
          const [x, y] = S.point(t, side).map(Math.floor),
            under = deckAt(x, y);
          if (map[y * MW + x] === 11 && !(under && under.boards)) wet.add(x + ',' + y);
        }
    }
    out.wetPosts = [...wet];
    out.ground = [
      [0, 85, 86],
      [9, 88, 39],
      [11, 96, 80],
    ].every(a => ((isleSpent = 0), islandTile(...a).width === HW * 2));
    // another field after this one keeps none of its ropes, posts or deep water
    buildWaves(3);
    out.leftover = [ropeSpans.length, ropePosts.length, ropeRim.size, ropeBars.size, shoreDist ? 1 : 0];
    return out;
  });
  await page.close();
  const s = JSON.stringify(r);
  check(r.shallow === 1 && r.bridge === 1, 'shallow water and bridges cost no stamina ' + s);
  check(!r.mateDeep, 'a companion does not walk off a bridge into deep water ' + s);
  check(
    r.up && r.swum < 0.75 && r.down && r.drownedAt > 4 && r.drownedAt < 10,
    'too long in deep water drowns you ' + s
  );
  check(r.shoreAt === 1 && r.lifted, 'the drowned drift to the shallows and can be lifted there ' + s);
  check(r.high > 5 && r.still && r.landed, 'a zombie off an airship falls, then lands ' + s);
  check(r.rotated, 'the flying airships rotate while the moored pirate ship stays docked ' + s);
  check(
    r.exits.join() === '6,6,6' && !r.badDrops && r.falls === 8,
    'zombies leave each airship from six places, in eight ways, onto land ' + s
  );
  check(r.waded && r.climbed, 'a zombie knocked off a bridge gets out of the water ' + s);
  check(!r.stands && !r.inLane && r.ground, 'the island pieces all stand, clear of where zombies land ' + s);
  check(!r.openBeds && !r.offWalk, 'sick beds are under a roof, benches and queue ropes on the boardwalk ' + s);
  check(!r.wetPosts.length, 'every rope bridge stands on sand or planks at both ends ' + s);
  check(r.round, 'a zombie against the wall of a tent walks round it ' + s);
  check(!r.blocks, 'no island piece blocks a rope bridge ' + s);
  check(
    r.wade[0] < 0.2 && r.wade.every((v, i) => !i || v >= r.wade[i - 1]) && r.wade[4] === 1,
    'the water gets deeper a little at a time from the beach ' + s
  );
  check(r.bench, 'a bench blocks the way ' + s);
  check(r.off < 1.25, 'the ropes stop you walking off a bridge ' + s);
  check(!r.leftover.some(Boolean), 'the next map keeps none of the ropes or deep water ' + s);
  check(r.posts === 4 && !r.unowned, 'every bridge draws its posts and all of its ropes ' + s);
};
