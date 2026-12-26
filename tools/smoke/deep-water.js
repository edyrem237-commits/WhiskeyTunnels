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
    // on a bridge over deep water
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
    out.still = e.x === x && e.z > 2;
    run(3);
    out.landed = e.z <= elevAt(Math.floor(e.x), Math.floor(e.y)) + 0.01 && e.hp > 0;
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
    const set = waveMapNow().dressing;
    set.forEach(drawDressing); // throws on an unknown kind
    out.dressing = set.length;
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
  check(r.waded && r.climbed, 'a zombie knocked off a bridge gets out of the water ' + s);
  check(r.dressing > 30, 'the quarantine station pieces are on the map and draw ' + s);
};
