/** 5-tier class clothing: data ladders, starting kits, pixel differentiation, cross-class look/stats, loot/shops/waves. */
const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'clothing tiers');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS && window.characterCanvas, null, {
    timeout: 30000,
  });

  // 1. Data ladders: 9 outfit classes × 5 tiers (1, 3, 5, 7, 9), strictly increasing armor and value
  const dataCheck = await page.evaluate(() => {
    const ladders = ['knight', 'mage', 'cleric', 'darkpriest', 'barbarian', 'ranger', 'engineer', 'carpenter', 'bard'];
    const issues = [];
    let total = 0;
    for (const cls of ladders) {
      const items = Object.entries(IT)
        .filter(([, it]) => it && it.type === 'armor' && it.armorClass === cls)
        .sort((a, b) => (a[1].tier || 0) - (b[1].tier || 0));
      total += items.length;
      const tiers = items.map(([, it]) => it.tier).join(',');
      if (tiers !== '1,3,5,7,9') issues.push(cls + ' tiers=' + tiers);
      for (let i = 1; i < items.length; i++) {
        const prev = items[i - 1][1],
          cur = items[i][1];
        if (!(cur.armor > prev.armor)) issues.push(cls + ' armor not rising at T' + cur.tier);
        if (!(cur.value > prev.value)) issues.push(cls + ' value not rising at T' + cur.tier);
      }
    }
    return { total, issues };
  });
  check(
    dataCheck.total === 45 && !dataCheck.issues.length,
    '9 clothing ladders × 5 tiers with rising armor and value (' + dataCheck.total + ') ' + dataCheck.issues.join('; ')
  );

  // 2. Starting kits: all classes & subclasses start in Tier 1 clothing outside campaign; campaign stays bare
  const kitCheck = await page.evaluate(() => {
    const expected = [
      ['knight', 'knight', 'knight_gear'],
      ['knight', 'bowman', 'knight_gear'],
      ['mage', 'mage', 'mage_robes'],
      ['cleric', 'cleric', 'cleric_robes'],
      ['cleric', 'nun', 'cleric_robes'],
      ['darkpriest', 'darkpriest', 'dark_priest_robes'],
      ['barbarian', 'barbarian', 'barb_hide_tunic'],
      ['ranger', 'ranger', 'ranger_travel_tunic'],
      ['ranger', 'musketeer', 'ranger_travel_tunic'],
      ['ranger', 'mage_musketeer', 'ranger_travel_tunic'],
      ['engineer', 'engineer', 'eng_work_coat'],
      ['engineer', 'glyph_engineer', 'eng_work_coat'],
      ['engineer', 'carpenter', 'carp_apron'],
      ['bard', 'bard', 'bard_tunic'],
    ];
    const bad = [];
    for (const [cid, subclass, want] of expected) {
      const m = makeMember({ cid, subclass, gender: 'Unspecified' }, false);
      if (m.eq.body !== want) bad.push(cid + '/' + subclass + '=' + m.eq.body + ' (want ' + want + ')');
    }
    return bad;
  });
  check(!kitCheck.length, 'every class and subclass starts in Tier 1 clothing ' + kitCheck.join('; '));

  // 3. Visual differentiation: render front & back for all 9 ladders × 5 tiers and confirm consecutive diffs
  const artCheck = await page.evaluate(() => {
    window.WT_DEV.load('arena', { cls: 'knight', seed: 1 });
    window.__game.paused = true;
    const ladders = ['knight', 'mage', 'cleric', 'darkpriest', 'barbarian', 'ranger', 'engineer', 'carpenter', 'bard'];
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 192;
    const g = cv.getContext('2d');
    const diffPx = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (
          Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]) +
            Math.abs(a[i + 3] - b[i + 3]) >
          12
        )
          n++;
      }
      return n;
    };
    const bad = [];
    const iconBad = [];
    for (const cls of ladders) {
      const baseCid = cls === 'carpenter' ? 'engineer' : cls;
      const items = Object.keys(IT)
        .filter(id => IT[id].type === 'armor' && IT[id].armorClass === cls)
        .sort((a, b) => IT[a].tier - IT[b].tier);
      const m = makeMember(
        { cid: baseCid, subclass: cls === 'carpenter' ? 'carpenter' : baseCid, gender: 'Male' },
        false
      );
      for (const [view, face] of [
        ['front', Math.PI * 0.25],
        ['back', -Math.PI * 0.5],
      ]) {
        m.face = face;
        let prev = null;
        for (const id of items) {
          m.eq.body = id;
          characterCanvas(cv, m, 2.0, 174, 0, false);
          const data = new Uint8ClampedArray(g.getImageData(0, 0, cv.width, cv.height).data);
          if (prev && diffPx(prev, data) < 20) bad.push(cls + ' ' + view + ' ' + id);
          prev = data;
        }
      }
      // Verify satchel/floor icon renders distinctly across T1 vs T9
      const ic1 = floorArt(items[0]).getContext('2d').getImageData(0, 0, 96, 96).data;
      const ic5 = floorArt(items[4]).getContext('2d').getImageData(0, 0, 96, 96).data;
      if (diffPx(ic1, ic5) < 20) iconBad.push(cls);
    }
    return { bad, iconBad };
  });
  check(
    !artCheck.bad.length && !artCheck.iconBad.length,
    'all 9 outfit ladders differ visually across T1–T9 (front, back, icons) ' +
      artCheck.bad.concat(artCheck.iconBad).join('; ')
  );

  // 4. Cross-class appearance & dynamic stat bonuses on equip / unequip
  const crossCheck = await page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 192;
    const g = cv.getContext('2d');
    const k = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, false);
    k.face = Math.PI * 0.25;
    k.eq.body = null;
    const baseArmor = armor(k),
      baseSta = maxSta(k),
      baseManaRegen = manaRegenMul(k),
      baseManaCost = manaCostOf(k, 100);
    k.eq.body = 'knight_gear';
    characterCanvas(cv, k, 2.0, 174, 0, false);
    const p1 = new Uint8ClampedArray(g.getImageData(0, 0, cv.width, cv.height).data);
    const t1Armor = armor(k);
    k.eq.body = 'mage_mythril_vestments';
    characterCanvas(cv, k, 2.0, 174, 0, false);
    const p2 = new Uint8ClampedArray(g.getImageData(0, 0, cv.width, cv.height).data);
    let diff = 0;
    for (let i = 0; i < p1.length; i += 4) if (Math.abs(p1[i] - p2[i]) + Math.abs(p1[i + 1] - p2[i + 1]) > 10) diff++;
    const mageWear = {
      armor: armor(k),
      manaRegen: manaRegenMul(k),
      manaCost: manaCostOf(k, 100),
      wears: outfitOf(k),
      tier: outfitTierOf(k),
    };
    k.eq.body = 'knight_mythril_plate';
    const plateSta = maxSta(k),
      plateArmor = armor(k);
    k.eq.body = 'ranger_mythril_coat';
    const speedBonus = bodyBonus(k).speed;
    k.eq.body = null;
    return {
      diff,
      baseArmor,
      t1Armor,
      mageWear,
      plateSta,
      baseSta,
      plateArmor,
      baseManaRegen,
      baseManaCost,
      speedBonus,
      resetArmor: armor(k),
      resetSta: maxSta(k),
      resetManaRegen: manaRegenMul(k),
      resetManaCost: manaCostOf(k, 100),
    };
  });
  check(
    crossCheck.diff > 100 &&
      crossCheck.mageWear.wears === 'mage' &&
      crossCheck.mageWear.tier === 5 &&
      crossCheck.mageWear.manaRegen > crossCheck.baseManaRegen &&
      crossCheck.mageWear.manaCost < crossCheck.baseManaCost &&
      crossCheck.plateSta === crossCheck.baseSta + 34 &&
      crossCheck.plateArmor > crossCheck.t1Armor &&
      crossCheck.speedBonus > 0.1 &&
      crossCheck.resetArmor === crossCheck.baseArmor &&
      crossCheck.resetSta === crossCheck.baseSta &&
      crossCheck.resetManaRegen === crossCheck.baseManaRegen &&
      crossCheck.resetManaCost === crossCheck.baseManaCost,
    'cross-class equipping changes look and applies/clears dynamic stats ' + JSON.stringify(crossCheck)
  );

  // 5. Loot, main chests, traders, CLASSES_OFF, and Zombie Waves gamble chest
  const lootCheck = await page.evaluate(() => {
    window.WT_DEV.load('surface', { cls: 'knight', level: 5, seed: 12 });
    window.__game.paused = true;
    const offIds = new Set(Object.keys(IT).filter(id => IT[id].type === 'armor' && IT[id].armorClass === 'darkpriest'));
    let offRolled = 0,
      rolled = 0;
    for (let i = 0; i < 300; i++) {
      const a = rollArmor(0, 0);
      if (a) rolled++;
      if (offIds.has(a)) offRolled++;
    }
    const chest = { inv: [], gw: 8, gh: 8, coins: 0 };
    fillMainChest(chest, 3);
    const chestHasArmor = chest.inv.some(e => IT[e.id].type === 'armor' && IT[e.id].tier);
    const trader = addTrader(Math.floor(ctrl.x) + 2, Math.floor(ctrl.y));
    const traderArmorCount = trader ? trader.inv.filter(e => IT[e.id].type === 'armor').length : 0;

    // Zombie Waves gamble chest rolls clothing and upgrades AI companion
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 10, seed: 7 });
    window.__game.paused = true;
    wave = 11;
    const mate = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Female' }, true);
    mate.eq.body = 'mage_robes';
    party = [ctrl, mate];
    let armorSeen = 0,
      mateUpgraded = false;
    for (let i = 0; i < 120; i++) {
      ctrl.inv = [];
      pickups = [];
      gamblePays();
      if (ctrl.inv.some(e => IT[e.id].type === 'armor') || pickups.some(p => p.item && IT[p.item].type === 'armor'))
        armorSeen++;
      if (mate.eq.body !== 'mage_robes') mateUpgraded = true;
    }
    return { rolled, offRolled, chestHasArmor, traderArmorCount, armorSeen, mateUpgraded };
  });
  check(
    lootCheck.rolled === 300 &&
      lootCheck.offRolled === 0 &&
      lootCheck.chestHasArmor &&
      lootCheck.traderArmorCount >= 1 &&
      lootCheck.armorSeen > 0 &&
      lootCheck.mateUpgraded,
    'loot, main chests, traders, and gamble chest drop tiered clothing and respect CLASSES_OFF ' +
      JSON.stringify(lootCheck)
  );

  // 6. Save a composite lineup screenshot showing 6 classes × Tiers 1, 3, 5, 7, 9
  const pngData = await page.evaluate(() => {
    window.WT_DEV.load('arena', { cls: 'knight', seed: 1 });
    window.__game.paused = true;
    const show = ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'bard'];
    const tiers = [1, 3, 5, 7, 9];
    const cellW = 168,
      cellH = 192,
      pad = 24;
    const sheet = document.createElement('canvas');
    sheet.width = pad * 2 + tiers.length * cellW;
    sheet.height = pad * 2 + 30 + show.length * cellH;
    const g = sheet.getContext('2d');
    g.fillStyle = '#1d1815';
    g.fillRect(0, 0, sheet.width, sheet.height);
    g.fillStyle = '#eee6d8';
    g.font = 'bold 18px system-ui, sans-serif';
    g.textAlign = 'center';
    tiers.forEach((t, c) => g.fillText('Tier ' + t, pad + c * cellW + cellW / 2, pad + 18));
    const one = document.createElement('canvas');
    one.width = cellW;
    one.height = cellH;
    show.forEach((cls, r) => {
      const m = makeMember({ cid: cls, subclass: cls, gender: r % 2 ? 'Female' : 'Male' }, false);
      m.face = Math.PI * 0.25;
      const items = Object.keys(IT)
        .filter(id => IT[id].type === 'armor' && IT[id].armorClass === cls)
        .sort((a, b) => IT[a].tier - IT[b].tier);
      items.forEach((id, c) => {
        m.eq.body = id;
        characterCanvas(one, m, 2.0, 152, 0.5, false);
        g.drawImage(one, pad + c * cellW, pad + 30 + r * cellH);
        g.fillStyle = '#d4cbb8';
        g.font = '12px system-ui, sans-serif';
        g.fillText(IT[id].name, pad + c * cellW + cellW / 2, pad + 30 + r * cellH + 178, cellW - 8);
      });
    });
    return sheet.toDataURL('image/png').split(',')[1];
  });
  const outDir = path.join(__dirname, '../../smoke-shots');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'clothing-tiers.png'), Buffer.from(pngData, 'base64'));
  await page.close();
};
