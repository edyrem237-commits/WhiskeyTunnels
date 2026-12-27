module.exports = async ({ browser, base, check, failures }) => {
  // 10c. Edit mode: off by default, then dialogue and weapons changed in a frozen run, undone, copied and imported
  // campaign variety: archetypes, venture types, revive, the new abilities, scrolls and mastery
  const vPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  vPage.on('pageerror', e => failures.push('campaign variety pageerror: ' + e.message));
  await vPage.goto(base + 'index.html?noattract=1&noaudio=1', { waitUntil: 'networkidle' });
  const camp = await vPage.evaluate(() => {
    window.__game.paused = true;
    const out = { types: {} };
    const step = n => {
      for (let i = 0; i < n * 30; i++) update(1 / 30);
    };
    // a campaign past its first venture, with the player as `cls`
    const campaign = (cls, level) => {
      startStory();
      dialogue = null;
      story.visits = story.completed = 2;
      for (const ev of STORY.events) story.done[ev.id] = 1;
      const m = makeMember({ cid: cls, subclass: cls }, false);
      Object.assign(m, { storyId: 'player', name: 'Smoke' });
      if (cls === 'mage') applyStoryStartKit(m);
      party[0] = ctrl = m;
      setMemberLevel(m, level);
    };
    const skip = () => {
      while (dialogue && dialogue.kind === 'talk') closeDialogue(true);
    };
    const go = (x, y) => {
      for (const m of party) Object.assign(m, { x, y, z: surfaceZAt(x, y) });
    };
    for (const type of ['hunt', 'rescue', 'hold', 'escort']) {
      campaign('knight', 6);
      godmode = true;
      let hex = null;
      for (let s = 1; s < 300 && !hex; s++) {
        story.seed = s;
        hex = openHexes().find(h => hexInfo(h.id).type === type);
      }
      ventureTo(hex.id);
      skip(); // why you are going
      const v = story.venture;
      if (type === 'hunt') v.prey.hp = 0;
      if (type === 'rescue') {
        ents = [];
        go(v.x, v.y + 0.5);
        ventureInteract();
        skip();
      }
      if (type === 'hold') {
        ents = [];
        go(v.x, v.y);
        for (let i = 0; i < 9 && !v.done; i++) {
          updateVenture(0.1);
          skip();
          for (const e of v.alive) e.hp = 0;
        }
      }
      for (let i = 0; type === 'escort' && !v.done && i < 20000; i++) {
        ents = [];
        go(v.cart.x, v.cart.y);
        updateVenture(0.1);
        skip();
      }
      updateVenture(0.1);
      out.types[type] = !!(v.done && !v.failed && story.exitBlock);
      godmode = false;
    }
    campaign('barbarian', 6);
    ventureTo(openHexes()[0].id);
    skip();
    ents = [];
    const me = ctrl,
      venor = party.find(m => m.storyId === 'venor');
    out.support = supporting(venor);
    damage(me, 9999, venor);
    out.down = downed.length === 1 && ctrl === me && spectating() && state === 'play';
    WT_DEV.setCtrl?.(0);
    out.noSwitch = !canControl(venor) && !takeControl(venor) && ctrl === me;
    Object.assign(venor, { x: me.x + 0.5, y: me.y, z: me.z });
    venor.reviving = downed[0];
    for (let i = 0; i < 60; i++) updateDowned(1 / 30);
    venor.reviving = null;
    for (let i = 0; i < 60; i++) updateDowned(1 / 30);
    out.drains = Math.abs(downed[0].p - 1) < 0.1;
    venor.reviving = downed[0];
    for (let i = 0; i < 130; i++) updateDowned(1 / 30);
    venor.reviving = null;
    out.up = !downed.length && ctrl === me && me.hp > 0 && !me.ai;
    spawnEnemy('brute', me.x + 1.5, me.y, 1);
    const foe = ents[0];
    Object.assign(foe, { z: me.z });
    me.face = 0;
    const hp = foe.hp;
    useClassAbility(me, 'shoulderCharge');
    for (let i = 0; i < 15; i++) updateClassAbility(me, 1 / 30);
    out.charge = foe.hp < hp && foe.st === 'stun';
    out.heavy = foe.b.ai;
    campaign('mage', 6);
    const mage = ctrl;
    out.eight = MAGIC_CATEGORIES.map(c => catSpells(mage, c).length).join();
    autoPlace(mage, 'spell_scroll');
    useItem(
      mage,
      mage.inv.find(e => e.id === 'spell_scroll')
    );
    out.scroll = Object.keys(mage.known).length;
    // a scroll never teaches above your level, and is kept until you can read it
    mage.level = 1;
    mage.known = {}; // the first scroll was drawn at random
    for (const id of SPELLS) if (spellLevel(id) <= 1) mage.known[id] = true;
    autoPlace(mage, 'spell_scroll');
    const hard = mage.inv.find(e => e.id === 'spell_scroll'),
      knew = Object.keys(mage.known).length;
    useItem(mage, hard);
    out.tooHard = mage.inv.includes(hard) && Object.keys(mage.known).length === knew;
    mage.level = 5; // Flamethrower opens here, Firewall a level later
    useItem(mage, hard);
    out.readLater = !!mage.known.firebolt && !mage.known.firewall && !mage.inv.includes(hard);
    mage.level = 6;
    out.picks = mage.treePts || 0; // no tree in the campaign
    for (let i = 0; i < MASTERY_CASTS; i++) practice(mage, 'firebolt');
    updateMastery();
    out.asked = !!dialogue && dialogue.kind === 'choice';
    if (dialogue) closeDialogue(false);
    out.mastery = mage.mastery.firebolt;
    step(1);
    // every line in the venture talk has someone to say it
    const T = STORY.ventureTalk,
      lines = ['lead', 'mark', 'meet', 'done', 'failed'].flatMap(k => Object.values(T[k]).flat(2));
    const known = ['player', 'venor', 'nun', ...T.people.map(p => p.id)];
    out.voices = lines.length > 20 && lines.every(l => l.text && known.includes(l.speaker));
    // a teacher hex: talk first, and the lesson comes from them
    campaign('mage', 6);
    let hex = null;
    for (let s = 1; s < 500 && !hex; s++) {
      story.seed = s;
      hex = openHexes().find(h => hexInfo(h.id).mark === 'teacher' && hexInfo(h.id).type === 'chest');
    }
    ventureTo(hex.id);
    out.lead = !!dialogue && depth === 0;
    skip();
    const t = story.venture.teacher;
    go(t.x + 1, t.y);
    ventureInteract();
    out.teacher = !!dialogue && !story.venture.taught;
    skip();
    out.taught = story.venture.taught && (ctrl.ripe || []).length === 1;
    // Beatrice asks to join on the return that brings the caravan, and is there for the next venture
    startStory();
    skip();
    for (const ev of STORY.events) if (!/caravan|beatrice/.test(ev.id)) story.done[ev.id] = 1;
    story.visits = story.completed = 3;
    ctrl.classless = false;
    storyTrigger('villageReturn');
    skip();
    const nun = party.find(m => m.storyId === 'nun');
    out.nun = !!nun && nun.cid === 'cleric' && !residents.some(o => o.id === 'nun');
    saveCampaign();
    loadCampaign();
    skip();
    out.nunSaved = party.some(m => m.storyId === 'nun' && m.name === 'Beatrice');
    // recruiting and joining are two steps; the settlers who came with the caravan can do both
    const settler = residents.find(o => o.id === 'settler_1');
    talkTo(settler);
    skip();
    out.offered = !!dialogue && dialogue.kind === 'choice';
    closeDialogue(true);
    out.recruited = !!story.bench.settler_1 && !party.some(m => m.storyId === 'settler_1');
    talkTo(residents.find(o => o.id === 'settler_1'));
    skip();
    closeDialogue(true);
    const joined = party.find(m => m.storyId === 'settler_1');
    out.joined = !!joined && !story.bench.settler_1 && !residents.some(o => o.id === 'settler_1');
    // the tavern door calls party members, ruined or repaired
    const at = [ctrl.x, ctrl.y],
      door = tavernDoor(),
      wasBurned = story.burned;
    out.tavern = [false, true].every(built => {
      story.burned = true;
      story.rebuilt = built ? ['247,105'] : [];
      buildVillage(true);
      placeParty(Math.floor(door.x), Math.floor(door.y));
      const state = structures.find(s => s.id === 'tavern').state,
        open = !collides(door.x, door.y, ctrl.r);
      const ok = rebuildInteract() && !!dialogue && dialogue.title === 'Company';
      dialogue = null;
      return ok && open && state === (built ? 'intact' : 'ruin');
    });
    story.rebuilt = [];
    story.burned = wasBurned;
    enterFloor();
    skip();
    placeParty(Math.floor(at[0]), Math.floor(at[1]));
    openCompany();
    out.company = dialogue.rows.map(r => r.id).join() === 'nun,settler_1';
    dialogue.rows[1].act();
    dialogue = null;
    out.stayed = !!story.bench.settler_1 && residents.some(o => o.id === 'settler_1');
    loadCampaign();
    skip();
    out.benchSaved = !!story.bench.settler_1 && party.every(m => m.storyId !== 'settler_1');
    out.back = askToJoin('settler_1') && party.some(m => m.storyId === 'settler_1');
    out.venorStays = !askToStay('venor') && party.some(m => m.storyId === 'venor');
    // the switch key walks past Venor
    const seenCtrl = new Set();
    for (let i = 0; i < party.length + 1; i++) {
      dispatchEvent(new KeyboardEvent('keydown', { key: KB.switchChar }));
      dispatchEvent(new KeyboardEvent('keyup', { key: KB.switchChar }));
      seenCtrl.add(ctrl.storyId);
    }
    out.cycle = [...seenCtrl].sort().join() === 'nun,player,settler_1';
    takeControl(party.find(m => m.storyId === 'player'));
    // the upgrades every class shares
    const before = ctrl.maxhp;
    ctrl.points = 1;
    out.general = buySkill(ctrl, generalSkills(ctrl)[0]) && ctrl.maxhp === before + 10;
    skillsOpen = true;
    const tab = skillTabs(skillLayout())[1];
    Object.assign(mouse, { sx: tab.x + 5, sy: tab.y + 5 });
    skillClick(0);
    out.tab = skillNodes().length >= 4 && skillNodes().every(n => n.sk && n.sk.id.startsWith('gen_'));
    skillsOpen = false;
    return out;
  });
  check(
    camp.voices &&
      camp.lead &&
      camp.teacher &&
      camp.taught &&
      camp.nun &&
      camp.nunSaved &&
      camp.general &&
      camp.tab &&
      camp.offered &&
      camp.tavern &&
      camp.recruited &&
      camp.joined &&
      camp.company &&
      camp.stayed &&
      camp.benchSaved &&
      camp.back &&
      camp.venorStays &&
      camp.cycle &&
      camp.noSwitch,
    'venture talk has speakers, a teacher gives the lesson, Beatrice joins and is saved, general upgrades buy ' +
      JSON.stringify(camp)
  );
  check(
    Object.values(camp.types).every(Boolean) &&
      camp.support &&
      camp.down &&
      camp.drains &&
      camp.up &&
      camp.charge &&
      camp.heavy === 'heavy' &&
      camp.eight === '4,5,3,2,1' &&
      camp.scroll === 2 &&
      camp.tooHard &&
      camp.readLater &&
      camp.picks === 0 &&
      camp.asked &&
      camp.mastery === 'cheap',
    'campaign variety: each venture type finishes, a downed player is revived, Shoulder Charge staggers, handmade campaign spells, scrolls teach and practice masters ' +
      JSON.stringify(camp)
  );
  // act 1: the other villages, what order they are asked in, their watch and raid, and the gathering ventures
  await vPage.reload({ waitUntil: 'domcontentloaded' });
  await vPage.waitForFunction(() => window.__game && recRun?.names, null, { timeout: 90000 });
  const act = await vPage.evaluate(() => {
    window.__game.paused = true;
    const talk = () => {
      const seen = [];
      for (let n = 0; dialogue && n < 40; n++) {
        const d = dialogue;
        if (d.src) seen.push(d.src[2]);
        if (d.kind === 'choice') closeDialogue(true);
        else while (dialogue === d) advanceDialogue();
      }
      return seen;
    };
    window.WT_DEV.load('world-map', { level: 8, god: true });
    dialogue = null;
    const at = siteHexes(),
      out = { apart: !!at.dock && !!at.mountain && at.dock !== at.mountain, scenes: [], raids: 0 };
    for (const kind of ['mountain', 'dock']) {
      story.hex = at[kind];
      enterStoryDungeon();
      talk();
      learn(kind);
      out.scenes.push(...talk());
      res.wood = res.iron = 500;
      const heard = foes => foes.length && foes.every(e => /^orc/.test(e.type));
      if (kind === 'dock') {
        for (const s of villageState(kind).spots) repairSpot(s);
        out.boats = structures.filter(s => s.id === 'boat').length;
      } else
        for (const s of villageState(kind).spots) {
          // digging is held, brings orcs, and the last rock lets the rest up the pass at once
          ents = [];
          Object.assign(ctrl, { x: s.x, y: s.y });
          keys[KB.interact] = true;
          updateDig(0.1);
          out.dug = (out.dug ?? true) && heard(ents);
          updateDig(ACT1.villages[kind].work.seconds);
          keys[KB.interact] = false;
        }
      out.rocks = structures.filter(s => s.id === 'rockfall').length;
      out.passRaid ??= !!story.raid && siteJobs(kind).join();
      act1State().manpower = 20;
      organize(kind);
      talk();
      finishStoryDungeon();
      talk();
      story.hex = at[kind];
      enterStoryDungeon();
      talk();
      out.raids += story.raid ? 1 : 0;
      for (let k = 0; k < 6 && story.raid; k++) {
        updateRaid(0.1);
        for (const e of ents) e.hp = 0;
      }
      talk();
      finishStoryDungeon();
      talk();
    }
    out.done = !!act1State().done;
    // the lair: shut until both elders are heard, both always in reach before it, and open in a save already at its door
    window.WT_DEV.load('world-map', { level: 8, god: true });
    dialogue = null;
    const lair = lairHex(),
      isOpen = () => openHexes().includes(lair);
    story.captured.push(hexNeighbors(lair.id)[0].id);
    const shut = !isOpen() && /elder/.test(lairShutText());
    ventureTo(lair.id);
    const refused = depth === 0 && !dialogue;
    act1State().learned = ['dock'];
    const half = !isOpen();
    act1State().learned = ['dock', 'mountain'];
    const unsafe = !isOpen() && /safe: Dock village and Mountain village/.test(lairShutText());
    const secure = kind =>
      Object.assign(villageState(kind), {
        repaired: works(kind).map(w => w.id),
        guard: ACT1.villages[kind].guard,
        defended: true,
      });
    secure('dock');
    const oneSafe = !isOpen();
    secure('mountain');
    const opened = unsafe && oneSafe && isOpen();
    act1State().villages = {};
    act1State().learned = [];
    const migrated = [undefined, false].map(v => {
      story.lairOpen = v;
      migrateLair();
      return isOpen();
    });
    story.captured = [HOME_HEX];
    delete story.lairOpen;
    migrateLair();
    out.lair = shut && refused && half && opened && migrated.join() === 'true,false' && story.lairOpen === false;
    out.villagesReached = true;
    for (let s = 1; s <= 60; s++) {
      story.seed = s;
      story.map = generateWorldMap(s);
      setWorldMap(story.map);
      story.captured = [HOME_HEX];
      for (let more = openHexes().filter(h => !story.captured.includes(h.id)); more.length;) {
        story.captured.push(...more.map(h => h.id));
        more = openHexes().filter(h => !story.captured.includes(h.id));
      }
      const at = siteHexes();
      out.villagesReached &&=
        SITE_IDS.every(k => story.captured.includes(at[k])) && !story.captured.includes(lairHex().id);
    }
    // coming back to a village pays salvage only when its raid was beaten
    window.WT_DEV.load('world-map', { level: 8, god: true });
    dialogue = null;
    const pays = beaten => {
      story.hex = siteHexes().dock;
      enterStoryDungeon();
      talk();
      if (beaten) Object.assign(villageState('dock'), { defended: true });
      const wood = res.wood;
      finishStoryDungeon();
      talk();
      return res.wood > wood;
    };
    out.pays = [pays(false), pays(false), pays(true), pays(false)].join();
    // hearing the second elder with both villages safe: act 1 ends at home, not in the same breath
    for (const kind of SITE_IDS)
      Object.assign(villageState(kind), {
        repaired: works(kind).map(w => w.id),
        guard: ACT1.villages[kind].guard,
        defended: true,
      });
    act1State().learned = ['mountain'];
    act1State().done = false;
    for (const id of ['dock_second', 'act1_why', 'act1_done']) delete story.done[id];
    story.hex = siteHexes().dock;
    enterStoryDungeon();
    talk();
    learn('dock');
    talk();
    const early = act1State().done;
    finishStoryDungeon();
    talk();
    out.endsAtHome = !early && act1State().done && !!story.done.act1_done;
    // the meeting names whoever was left behind
    story.search = { found: ['hunter', 'tavern_keeper'], over: true };
    delete story.done.meeting_missing;
    delete story.done.village_meeting;
    const said = [];
    storyTrigger('meeting');
    for (let k = 0; k < 60 && dialogue?.kind === 'talk'; k++) {
      said.push(dialogue.lines[dialogue.i].text);
      advanceDialogue();
    }
    out.named = said.some(t => t.includes('the mason and the record keeper.')) && !said.some(t => t.includes('{'));
    // buttons on the world map: straight to a village you have been to, on to the next one, and home; not during a raid
    window.WT_DEV.load('world-map', { level: 8, god: true });
    const spots = siteHexes(),
      press = id => (openWorldMap(depth !== 0), quickTravel(quickPlaces().find(p => p.id === id)), (dialogue = null)),
      where = () => (depth === 0 ? 'home' : story.away),
      went = [];
    press('dock'); // never been there
    went.push(where());
    story.captured.push(spots.dock, spots.mountain);
    for (const id of ['dock', 'mountain', 'home', 'mountain']) {
      press(id);
      talk();
      went.push(where());
    }
    story.raid = { wave: 1, alive: [], x: 0, y: 0 };
    press('home');
    went.push(where());
    out.quick = went.join();
    // an old save: the gate, wall and well count as the new jobs, and the mountain's watch is free to help
    act1State().manpower = 0;
    act1State().villages = { mountain: { repaired: ['gate', 'well'], guard: 6, defended: false, visits: 3 } };
    out.oldSave = villageState('mountain').repaired.join() + act1State().manpower;
    // Venor's hint about teachers: once, on coming home without a trade
    window.WT_DEV.load('world-map', { level: 1, god: true });
    dialogue = null;
    story.opening = { seen: [], teachers: {}, sword: true, musician: true };
    storyPlayer().classless = true;
    story.completed = 2;
    delete story.done.venor_teachers_hint;
    const hint = () => (arriveHome([]), talk().includes('venor_teachers_hint'));
    out.hint = [hint(), hint()].join();
    // a settler who walked in says where they come from, once; a survivor you brought in doesn't
    delete story.done.settlers_arrive;
    story.done.caravan_arrives = true;
    Object.assign(story.town, { newcomers: 1, walkedIn: 0 });
    const settlers = () => {
      arriveHome([]);
      const who = dialogue && residentById(dialogue.lines[0].speaker)?.id;
      return talk().includes('settlers_arrive') ? who : '-';
    };
    const brought = settlers();
    Object.assign(story.town, { newcomers: 2, walkedIn: 2 });
    out.settlers = [brought, settlers(), settlers()].join();
    // a safe village whose elder was never asked keeps its quest, which says so and leads to them; asking ends it
    window.WT_DEV.load('world-map', { level: 8, god: true });
    dialogue = null;
    story.hex = siteHexes().dock;
    enterStoryDungeon();
    talk();
    const dock = villageState('dock'),
      siteQuest = () => questList().find(q => q.id === 'site:dock');
    dock.repaired = works('dock').map(w => w.id);
    dock.guard = ACT1.villages.dock.guard;
    // manned but not raided yet: the watch says why nothing has come
    organize('dock');
    out.raidWarning = /once you’ve gone/.test(dialogue?.lines[0].text);
    talk();
    dock.defended = true;
    const asked = siteQuest(),
      elder = residents.find(o => o.id === 'dock_elder');
    out.elderQuest = !!asked && /elder/.test(asked.goal) && asked.at.x === elder.x && asked.at.y === elder.y;
    learn('dock');
    talk();
    out.elderQuestEnds = !siteQuest();
    // both of you saw the smoke at the camp, so nobody is told to look at the village back home
    const seen = STORY.events.find(e => e.id === 'venor_burned_village_ran');
    out.noLecture = !seen.lines.some(l => /Look at the village|not finished/.test(l.text));
    // with Venor down the player notices the smoke, and nobody absent speaks
    const trip = { interrupted: true, extraction: { able: new Set(['player']), lines: [] } };
    story.opening.seen = story.opening.seen.filter(s => s !== 'debrief');
    finishOpeningTrip(trip, () => {});
    out.smokeAlone = /smoke/.test(dialogue?.lines[0].text) && dialogue.lines.every(l => l.speaker === 'player');
    talk();
    // a wave finds its way to a camp with nobody near it
    window.WT_DEV.load('venture-defend', { level: 8, god: true });
    const v = story.venture;
    v.met = true;
    updateVenture(0.05);
    out.marchers = v.alive.filter(e => e.march && e.march.field[Math.floor(e.y) * MW + Math.floor(e.x)] >= 0).length;
    return out;
  });
  check(
    act.apart &&
      act.scenes.join() === 'mountain_first,dock_second,act1_why' &&
      act.raids === 2 &&
      act.boats === 3 &&
      act.dug &&
      act.rocks === 0 &&
      act.passRaid === 'rockfalls cleared 3/3' &&
      act.quick === 'home,dock,mountain,home,mountain,mountain' &&
      act.oldSave === 'west,far6' &&
      act.hint === 'true,false' &&
      act.settlers === '-,newcomer_2,-' &&
      act.done &&
      act.lair &&
      act.villagesReached &&
      act.pays === 'true,false,true,false' &&
      act.endsAtHome &&
      act.named &&
      act.elderQuest &&
      act.elderQuestEnds &&
      act.noLecture &&
      act.raidWarning &&
      act.smokeAlone &&
      act.marchers > 0,
    'act 1: the dock and mountain villages are on the map, the second one tells you something else, each is repaired, manned and defended, and raiders can reach a camp ' +
      JSON.stringify(act)
  );
  // the two villages themselves: a church in the middle, a short walk, everything in reach, the watch's welcome, the map
  const places = await vPage.evaluate(() => {
    const tap = k => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
      },
      out = {};
    for (const kind of SITE_IDS) {
      const o = (out[kind] = { lost: [], walk: 0 });
      for (const seed of [1, 2, 3]) {
        window.WT_DEV.load('village-' + kind, { level: 8, seed, god: true });
        const V = villageState(kind),
          C = ACT1.villages[kind],
          way = marchField(ctrl.x, ctrl.y, 400),
          steps = p => way[Math.floor(p.y) * MW + Math.floor(p.x)],
          reach = (name, p) => steps(p) < 0 && o.lost.push(seed + ':' + name);
        residents.forEach(r => reach(r.id, r));
        V.spots.forEach(s => reach(s.id, s));
        V.places.forEach(s => reach(s.id, freeNear(s.x, s.y, 12, residents)));
        if (kind === 'dock') {
          // the boardwalk: one stretch of planks holds all the piers and reaches the boathouses and the quay road
          const [first] = decks.keys(),
            joined = new Set([first]);
          for (const i of joined) for (const j of [i - 1, i + 1, i - MW, i + MW]) if (decks.has(j)) joined.add(j);
          const near = (ok, i) => [i - 1, i + 1, i - MW, i + MW].some(ok);
          o.walkway =
            joined.size === decks.size &&
            [...joined].some(i => near(j => map[j] === 9 && !decks.has(j), i)) &&
            structures
              .filter(s => s.id === 'boathouse')
              .every(s =>
                [...joined].some(i =>
                  near(j => {
                    const x = j % MW,
                      y = (j / MW) | 0;
                    return x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.d;
                  }, i)
                )
              ) && // prettier-ignore
            [...joined].filter(i => !prefabSolidCells[i]).every(i => way[i] >= 0);
        }
        o.walk = Math.max(o.walk, steps(residents.find(r => r.id === C.elder)));
        const B = structures.filter(s => s.id === 'church')[0],
          houses = structures.filter(s => /house|cottage|barn/.test(s.id));
        o.houses = houses.length;
        o.round = [-1, 1].every(d => houses.some(h => (h.x - B.x) * d > 8) && houses.some(h => (h.y - B.y) * d > 5));
      }
      dialogue = null;
      const V = villageState(kind),
        C = ACT1.villages[kind],
        captain = residents.find(r => r.id === C.captain),
        folk = residents.find(r => r.id === C.folk[0]);
      Object.assign(ctrl, { x: captain.x, y: captain.y + 3 });
      updateStory(0.01);
      o.hello = dialogue?.lines[0].speaker;
      dialogue = null;
      updateStory(0.01);
      o.once = !dialogue;
      Object.assign(ctrl, { x: folk.x, y: folk.y + 1 });
      siteInteract();
      o.folk = dialogue?.lines[0].speaker === folk.id;
      dialogue = null;
      // M is the local map here too, without the management of the home village; N is the world map
      tap(KB.manage);
      window.__game.render();
      while (!stepOverview(500));
      dialogue.t0 -= 5000;
      window.__game.render();
      tap('tab');
      o.map = dialogue.kind === 'manage' && !dialogue.run && dialogue.btns.length === V.places.length * 2;
      const door = V.places[0];
      travelTo(door);
      o.travel = Math.hypot(ctrl.x - door.x, ctrl.y - door.y) < 4;
      dialogue = null;
      tap(KB.worldMap);
      o.world = dialogue?.kind === 'map' && !!dialogue.view;
      dialogue = null;
    }
    const swap = keys => (swapMapKeys(keys, { ...keys }), keys.worldMap + keys.manage);
    out.keys = [KB_DEFAULT.worldMap + KB_DEFAULT.manage, swap({ worldMap: 'm', manage: 'n' }), swap({ worldMap: 'u', manage: 'n' })].join(); // prettier-ignore
    return out;
  });
  check(
    places.keys === 'nm,nm,un' &&
      ['dock', 'mountain'].every(k => {
        const o = places[k];
        if (k === 'dock' && !o.walkway) return false;
        return !o.lost.length && o.walk > 0 && o.walk < 45 && o.houses >= 8 && o.round && o.hello === k + '_captain' && o.once && o.folk && o.map && o.travel && o.world; // prettier-ignore
      }),
    'the dock and mountain villages stand round a church a short walk from the gate, everything in them can be reached, a boardwalk joins the dock’s piers, boathouses and road, the watch greets you once, and N and M open the maps ' +
      JSON.stringify(places)
  );
  // what the two villages know: written for both orders, and the rift stays unknown until act 2
  const lore = await vPage.evaluate(() => {
    const ids = ['dock_first', 'mountain_second', 'mountain_first', 'dock_second', 'act1_why', 'act1_done'],
      text = id => (STORY.events.find(e => e.id === id) || { lines: [] }).lines.map(l => l.text).join(' ');
    return {
      unwritten: ids.filter(id => !text(id) || /placeholder/i.test(text(id))),
      rift: ids.filter(id => /\brift\b/i.test(text(id))),
      named: ['mountain_second', 'dock_second', 'act1_why'].filter(id => /leyline/i.test(text(id))).length,
      early: ['dock_first', 'mountain_first'].filter(id => /leyline/i.test(text(id))),
    };
  });
  check(
    !lore.unwritten.length && !lore.rift.length && lore.named === 3 && !lore.early.length,
    'act 1: both elders have their account in either order, only the second names the leyline, and nobody mentions the rift ' +
      JSON.stringify(lore)
  );
  await vPage.close();
};
