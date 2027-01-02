/** The levels screen (U): perks and paths, the three kinds of points, the refund for old saves, companions, layout. */
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(page, 'levels screen');
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.__game && ctrl, null, { timeout: 30000 });
  await page.evaluate(() => (window.__game.paused = true));
  const load = (cls, level) =>
    page.evaluate(
      ([cls, level]) => {
        WT_DEV.load('gym', { cls, level, seed: 3 });
        window.__game.paused = true;
        skillsOpen = false;
      },
      [cls, level]
    );

  // points
  const points = await page.evaluate(() => {
    const out = {};
    for (const cid of CLASS_IDS) {
      const m = makeMember({ cid, subclass: cid, gender: 'Unspecified' }, false),
        at = [];
      for (let l = 2; l <= 20; l++) {
        const was = [m.points, m.pathPts, m.treePts];
        setMemberLevel(m, l);
        at.push([m.points - was[0], m.pathPts - was[1], m.treePts - was[2]]);
      }
      const free = skillTreeFor(cid).nodes.filter(n => n.kind === 'tech' && !n.free).length;
      out[cid] = {
        one: at.every(a => a[0] + a[1] === 1),
        paths: at.map((a, i) => (a[1] ? i + 2 : 0)).filter(Boolean),
        total: m.points + m.pathPts,
        spells: m.treePts,
        share: free ? m.treePts / free : 0,
        free,
      };
    }
    return out;
  });
  check(
    Object.values(points).every(p => p.one && p.total === 19 && p.paths.join() === '3,5,8,10,13,15,18,20'),
    'path points at 3, 5, 8, 10, 13, 15, 18 and 20, a perk point at every other level, 19 in all'
  );
  check(
    Object.values(points).every(p => (p.free ? Math.round(p.free * (2 / 3)) === p.spells : !p.spells)),
    'casters can learn about two thirds of their spells ' + JSON.stringify(points)
  );

  // perks: one page, class first, nothing a class can't use
  await load('knight', 10);
  await page.keyboard.press('u');
  const perks = await page.evaluate(() => {
    const own = classPerks(ctrl).length,
      kinds = L => L.rows.map(r => r.kind),
      L = skillLayout(),
      casters = /mana|spell|focused|overchannel|ink/i;
    return {
      open: skillsOpen && skillTab === 'perks',
      tabs: skillTabIds().map(id => perkSectionTab(id).title),
      first: kinds(L)
        .slice(0, own)
        .every(k => k === 'perk'),
      rest: kinds(L)
        .slice(own)
        .every(k => k === 'general'),
      none: !L.rows.some(r => casters.test(r.name)),
      mage: generalSkills(makeMember({ cid: 'mage', subclass: 'mage' }, false)).filter(s => casters.test(s.stat))
        .length,
    };
  });
  check(
    perks.open && perks.tabs.join() === 'Perks,Paths' && perks.first && perks.rest,
    'U opens Perks: class perks first, shared ones after ' + JSON.stringify(perks)
  );
  check(perks.none && perks.mage === 7, 'mana perks are hidden from a Knight and kept for a Mage');

  // buying with the mouse and the keys
  const spot = await page.evaluate(() => {
    const r = skillLayout().rows.find(r => r.name === 'Health');
    return [r.x + 40, r.y + r.h / 2];
  });
  await page.mouse.click(spot[0], spot[1]);
  const before = await page.evaluate(() => ({ hp: ctrl.maxhp, pts: ctrl.points }));
  const button = await page.evaluate(() => {
    const b = skillsActionRect(skillLayout());
    return [b.x + 20, b.y + 10];
  });
  await page.mouse.click(button[0], button[1]);
  await page.keyboard.press('Enter');
  const after = await page.evaluate(() => ({ hp: ctrl.maxhp, pts: ctrl.points, sel: skillsSel }));
  check(
    after.hp === before.hp + 20 && after.pts === before.pts - 2,
    'a row picked, then its button and Enter each buy a rank ' + JSON.stringify([before, after])
  );

  // paths
  await page.keyboard.press('Tab');
  const paths = await page.evaluate(() => ({
    tab: skillTab,
    sel: skillsTarget(skillLayout()).name,
    pts: ctrl.pathPts,
  }));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const duel = await page.evaluate(() => {
    const L = skillLayout(),
      row = name => L.rows.find(r => r.name === name);
    return {
      riposte: hasKnightSkill(ctrl, 'riposte'),
      dual: !!ctrl.abilities.dualWield,
      oath: !L.rows.some(r => /oath/i.test(r.name)) && !ctrl.ranks['node:1'],
      heads: L.heads.map(h => h.name + ':' + !!h.purpose + ':' + !!h.color + ':' + !!h.icon),
      side: row('Dual Wield').lane === 1 && row('Dual Wield').from === row('Riposte').id && row('Execution').lane === 0,
      pts: ctrl.pathPts,
    };
  });
  check(
    paths.tab === 'paths' && duel.riposte && duel.dual && duel.oath && duel.pts === paths.pts - 2,
    'path skills are learned with path points and the oath is free ' + JSON.stringify([paths, duel])
  );
  check(
    duel.heads.join() === 'Vanguard:true:true:true,Warden:true:true:true,Duelist:true:true:true' && duel.side,
    'three themed Knight columns, Dual Wield a side branch of Riposte'
  );
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => !skillsOpen), 'Escape closes it');

  // spells: on the paths page, for casters only, and frozen while you choose
  const spells = await page.evaluate(() => {
    const out = {};
    for (const cid of ['mage', 'cleric', 'ranger']) {
      WT_DEV.load('gym', { cls: cid, level: 9, seed: 3 });
      window.__game.paused = true;
      openTree();
      const L = skillLayout();
      out[cid] = [L.rows.filter(r => r.kind === 'spell').length, treeOpen(), L.rows.some(r => /point/.test(r.why))];
    }
    skillsOpen = false;
    return out;
  });
  check(
    spells.mage[0] === 12 && spells.cleric[0] === 3 && spells.ranger[0] === 0 && spells.mage[1],
    'casters see their spells there, nobody else does ' + JSON.stringify(spells)
  );

  // nothing overlaps, no name is cut off, at every size and for every class
  for (const [w, h] of [
    [1366, 768],
    [1024, 600],
    [740, 360],
    [390, 844],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(60);
    const bad = await page.evaluate(() => {
      const bad = [];
      for (const cid of CLASS_IDS) {
        const was = ctrl;
        ctrl = makeMember({ cid, subclass: cid, gender: 'Unspecified' }, false);
        setMemberLevel(ctrl, 20);
        for (skillTab of skillTabIds()) {
          skillsScroll = 0;
          const L = skillLayout(),
            boxes = [...L.rows, ...L.heads];
          boxes.forEach((a, i) => {
            if (a.x < L.body.x - 1 || a.x + a.w > L.body.x + L.body.w + 1) bad.push(cid + ' outside ' + a.name);
            for (const b of boxes.slice(i + 1))
              if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1)
                bad.push(cid + ' ' + a.name + ' over ' + b.name);
          });
          for (const r of L.rows) {
            ctx.font = uiText(r.lanes ? 13 : 14, true);
            const room = r.lanes ? r.w - 36 - (r.lanes - 1) * 28 : r.w - 50 - (r.max - 1) * 13;
            if (ctx.measureText(r.name).width > room) bad.push(cid + ' cut ' + r.name);
          }
          // the explanation stays above its button
          for (const r of L.rows) {
            ctx.font = uiText(L.side && !L.low ? 14 : 13);
            const lines = wrapText(r.text, L.detail.w - 28).length;
            if (67 + lines * (L.side && !L.low ? 20 : 17) + (L.side && !L.low ? 23 : 0) > L.detail.h - 36)
              bad.push(cid + ' long ' + r.name);
          }
          if (L.detail.y + L.detail.h > L.y + L.h || L.y < 0) bad.push('panel');
        }
        ctrl = was;
      }
      return bad;
    });
    check(!bad.length, w + 'x' + h + ': no overlaps, no cut names ' + bad.slice(0, 6).join(' | '));
  }
  await page.setViewportSize({ width: 1366, height: 768 });

  // an old save: every spent point comes back once, spells stay, companions choose again
  const old = await page.evaluate(() => {
    const save = (cid, ai, more) => {
      const m = makeMember({ cid, subclass: cid, gender: 'Unspecified' }, ai);
      setMemberLevel(m, 12);
      m.tree = {};
      const d = JSON.parse(JSON.stringify(pickKeys(m, MEMBER_SAVED)));
      delete d.pointsMig;
      delete d.pathPts;
      return Object.assign(d, { storyId: ai ? 'someone' : 'player', ranks: {}, points: 0 }, more);
    };
    const was = story;
    story = { done: {} };
    const knight = restoreMember(save('knight', false, { ranks: { 'node:1': 1, 'node:10': 1, 'gen_hp': 5, 'trait:shield_drill': 3 }, points: 1, knightSk: { cover: 1 } })), // prettier-ignore
      again = restoreMember(JSON.parse(JSON.stringify(pickKeys(knight, MEMBER_SAVED)))),
      mage = restoreMember(save('mage', false, { ranks: { 'gen_mana': 11 }, known: { fire_bolt: true, fireball: true }, slots: ['fireball', 'fire_bolt'] })), // prettier-ignore
      friend = restoreMember(save('ranger', true, { ranks: { 'node:1': 1 }, points: 10 }));
    story = was;
    const fresh = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, false);
    setMemberLevel(fresh, 12);
    return {
      knight: [knight.points, knight.pathPts, Object.keys(knight.ranks).length, knight.maxhp === fresh.maxhp],
      cover: hasKnightSkill(knight, 'cover'),
      again: [again.points, again.pathPts, again.refunded],
      mage: [mage.points, mage.pathPts, mage.treePts, !!mage.known.fireball, mage.slots[0]],
      friend: [friend.points, friend.pathPts, Object.keys(friend.ranks).filter(k => k.startsWith('node:')).length],
    };
  });
  check(
    old.knight.join() === '7,4,0,true' && !old.cover && old.again.join() === '7,4,false',
    'an old save gets its points back once ' + JSON.stringify(old)
  );
  check(
    old.mage.join() === '7,4,0,true,fireball' && old.friend.join() === '0,0,4',
    'learned spells stay, and a companion spends every kind again'
  );

  // companions spend as they level
  const ai = await page.evaluate(() =>
    ['knight', 'ranger', 'mage', 'cleric'].map(cid => {
      const m = makeMember({ cid, subclass: cid, gender: 'Unspecified' }, true);
      for (let l = 2; l <= 20; l++) setMemberLevel(m, l);
      return [m.points, hasPaths(m) ? m.pathPts : 0, m.treePts].join();
    })
  );
  check(
    ai.every(a => a === '0,0,0'),
    'companions spend all three kinds ' + ai.join(' ')
  );

  if (shots) {
    for (const [cls, tab] of [
      ['knight', 'perks'],
      ['knight', 'paths'],
      ['mage', 'paths'],
    ]) {
      await load(cls, 12);
      await page.evaluate(tab => {
        if (tab === 'paths') openTree();
        else skillsOpen = true;
        skillTab = tab;
        __game.render();
      }, tab);
      await page.screenshot({ path: shots + '/levels-' + cls + '-' + tab + '.png' });
    }
  }
  await page.close();
};
