// Exercise the production generator, including maps with no trees and every approved rare trio.
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage();
  watch(page, 'procedural biomes');
  await page.goto(base + '?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.__game?.state === 'play');
  const result = await page.evaluate(() => {
    window.__game.paused = true;
    const S = ZOMBIE_MAP_SIZE,
      c = S >> 1,
      center = c * (S + 1),
      cfg = WV.procedural;
    const expected = [...cfg.pairs, ...cfg.triples].map(a => a.slice().sort().join('/'));
    const found = new Set(),
      bearings = new Set();
    let dry = 0,
      triples = 0;
    function digest(land) {
      let h = 2166136261;
      for (const arr of [land.map, land.biome, land.elev])
        for (const v of arr) h = Math.imul(h ^ (v * 2), 16777619) >>> 0;
      return h;
    }
    for (let seed = 0; seed < 256; seed++) {
      const l = waveLand(seed),
        ids = [...new Set(l.biome)],
        key = ids
          .map(i => BIOME_IDS[i])
          .sort()
          .join('/');
      found.add(key);
      triples += Number(ids.length === 3);
      if (!expected.includes(key)) throw Error('Unexpected combination on seed ' + seed);
      const counts = new Uint32Array(5);
      for (const id of l.biome) counts[id]++;
      if (ids.some(id => counts[id] < S * S * 0.08)) throw Error('Small biome on seed ' + seed);
      const peak = l.elev.indexOf(Math.max(...l.elev)),
        x = peak % S,
        y = Math.floor(peak / S);
      bearings.add(Math.floor(((Math.atan2(y - c, x - c) + Math.PI) * 4) / Math.PI) % 8);
      const reachable = waveReachable(l.map, l.elev, l.decks, S);
      const entries = waveSpawnRing(l.map, l.elev, S, reachable);
      if (!entries.length || entries.some(([x, y]) => !reachable[y * S + x])) throw Error('Spawn ring on seed ' + seed);
      if (!l.decks.size || [...l.decks.keys()].some(i => !reachable[i] || l.map[i] !== 11))
        throw Error('Bridge on seed ' + seed);
      for (let j = -3; j <= 3; j++)
        for (let k = -3; k <= 3; k++) {
          const i = center + j * S + k;
          if (!reachable[i] || l.elev[i] !== 0 || l.map[i] !== 9) throw Error('Spawn on seed ' + seed);
        }
      if (!l.map.includes(2)) dry++;
      if (seed % 32 === 0 && digest(l) !== digest(waveLand(seed))) throw Error('Terrain changed for seed ' + seed);
    }
    mode = 'waves';
    wavesMapId = null;
    waveLandVersion = WAVE_LAND_VERSION;
    buildWaves(6);
    const paths = waveReachable(map, elev, decks, S);
    const spawns = zSpawns.length > 0 && zSpawns.every(([x, y]) => paths[y * S + x]);
    const peak = elev.indexOf(Math.max(...elev)),
      id = biome[peak];
    const color = tileColorFor(0, peak % S, Math.floor(peak / S));
    // Props overlay terrain tiles after generation. Compare all underlying terrain and both sparse feature lists.
    const matchesLand = l =>
      map.every((t, i) => t === 6 || t === l.map[i]) &&
      biome.every((b, i) => b === l.biome[i]) &&
      elev.every((z, i) => z === l.elev[i]) &&
      JSON.stringify([...decks]) === JSON.stringify([...l.decks]) &&
      JSON.stringify(waterfalls) === JSON.stringify(l.waterfalls);
    const host = waveLand(6),
      hostMatches = matchesLand(host);
    MP.mode = 'waves';
    const msg = { ...mpRunStartMessage(), slot: 0 };
    startMpGuestRun(msg);
    const same = hostMatches && matchesLand(host);
    delete msg.waveLandVersion;
    msg.seed = 133742;
    startMpGuestRun(msg);
    const legacyLand = waveLand(133742, 1);
    return {
      combos: expected.every(k => found.has(k)),
      triples,
      dry,
      bearings: bearings.size,
      spawns,
      same,
      peak: id !== 1 && color === BIOME_PALETTE[BIOME_IDS[id]].floor[0],
      legacy: waveLandVersion === 1 && digest(legacyLand) === 2841299783 && matchesLand(legacyLand),
    };
  });
  for (const k of ['combos', 'spawns', 'same', 'peak', 'legacy']) check(result[k], 'procedural waves ' + k);
  check(
    result.triples > 0 && result.triples < 26 && result.dry > 0 && result.bearings === 8,
    '256 seeds ' + JSON.stringify(result)
  );
  await page.evaluate(() => {
    waveSeed = 6;
    const canvas = document.createElement('canvas');
    drawMapPicture(canvas, '');
    canvas.id = 'climate-proof';
    document.body.replaceChildren(canvas);
  });
  await page.locator('#climate-proof').screenshot({ path: shots + '/wave-climate.png' });
  await page.close();
};
