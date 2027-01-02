/** Rebuild the attack catalogue from the live game and fail if it differs from the committed file. */
module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
  const t0 = Date.now();
  await page.waitForFunction(
    () => window.AttackMath && window.WT_ATTACK_DATA && window.WT_DEFAULTS && window.__game,
    null,
    {
      timeout: 30000,
    }
  );
  const menuMs = Date.now() - t0;
  const timing = await page.evaluate(() => {
    const json = performance.getEntriesByType('resource').find(r => /attack-data\.json/.test(r.name));
    return {
      transfer: json ? json.transferSize : 0,
      encoded: json ? json.encodedBodySize : 0,
      duration: json ? Math.round(json.duration) : 0,
    };
  });
  console.log(
    'menu ready in ' +
      menuMs +
      ' ms after goto; attack-data.json transfer ' +
      timing.transfer +
      ' B encoded ' +
      timing.encoded +
      ' B fetch ' +
      timing.duration +
      ' ms'
  );
  const res = await page.evaluate(() => {
    const live = AttackMath.buildCatalog();
    const saved = window.WT_ATTACK_DATA;
    const issues = [];
    if (
      !saved ||
      (saved.format !== 'whiskeytunnels-attack-data-v2' && saved.format !== 'whiskeytunnels-attack-data-v1')
    )
      issues.push('WT_ATTACK_DATA missing or wrong format');
    if (saved.attacks && saved.attacks[0] && Array.isArray(saved.attacks[0]))
      issues.push('WT_ATTACK_DATA was not expanded at load');
    const presets = (window.WT_DEFAULTS.codex && window.WT_DEFAULTS.codex.dummyPresets) || [];
    const ids = presets.map(p => p.id);
    for (const need of ['line', 'cluster', 'ring', 'wedge'])
      if (!ids.includes(need)) issues.push('missing dummy preset ' + need);
    if ((saved.layouts || []).map(p => p.id).join() !== ids.join())
      issues.push('saved layouts do not match defaults.json presets');
    if (live.attacks.length !== (saved.attacks || []).length)
      issues.push('attack count ' + live.attacks.length + ' vs ' + (saved.attacks || []).length);
    const savedBy = Object.fromEntries((saved.attacks || []).map(a => [a.id, a]));
    for (const a of live.attacks) {
      const b = savedBy[a.id];
      if (!b) {
        issues.push('committed file missing ' + a.id);
        continue;
      }
      if (JSON.stringify(a.dummyDps) !== JSON.stringify(b.dummyDps)) issues.push('dummyDps stale: ' + a.id);
      if (JSON.stringify(a.stored) !== JSON.stringify(b.stored)) issues.push('stored stale: ' + a.id);
      if (JSON.stringify(a.zombieHits) !== JSON.stringify(b.zombieHits)) issues.push('zombieHits stale: ' + a.id);
    }
    return {
      issues: issues.slice(0, 25),
      attacks: live.attacks.length,
      unknowns: (live.unknowns || []).length,
      presets: ids,
    };
  });
  check(
    !res.issues.length,
    'live AttackMath matches committed attack-data.json (' +
      res.attacks +
      ' attacks, ' +
      res.unknowns +
      ' unknowns, presets ' +
      res.presets.join('/') +
      ')' +
      (res.issues.length ? ' — ' + res.issues.join('; ') : '')
  );
  await page.close();
};
