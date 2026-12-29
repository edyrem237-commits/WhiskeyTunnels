const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ browser, base, check, failures }) => {
  // 10b. Campaign: character creation, village, world map, frozen dialogue, first venture, exit block, burned village,
  // a terrain venture, hex events, dying back to the save, continuing after a reload
  const sPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  sPage.on('pageerror', e => failures.push('story pageerror: ' + e.message));
  await sPage.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await sPage.click('#play');
  await sPage.click('#modes button[data-mode="story"]');
  check(
    (await sPage.locator('#slots .slot').count()) === 1 &&
      !(await sPage.locator('#roster').isVisible()) &&
      !(await sPage.locator('#classList').isVisible()) &&
      !(await sPage.locator('#slots .subs').isVisible()),
    'Campaign shows one character card with no party size, class or subclass'
  );
  await sPage.fill('#slots input[name=name]', 'Smoke');
  await sPage.click('#go');
  await sPage.waitForFunction(() => window.__game.state === 'play');
  const agreed = await sPage.evaluate(() => {
    let first = null;
    const tick = () => {
      if (cutscene) cutsceneTick(1 / 20);
    };
    for (let i = 0; i < 8000 && (cutscene || dialogue); i++) {
      if (dialogue && dialogue.lines?.length && !first) first = dialogue.lines[0].speaker;
      if (dialogue) dialogueKey(' ');
      else tick();
    }
    tick();
    return first === 'player' && !!story.done.venor_agrees && hexNeighbors(HOME_HEX).every(h => h.t === 'f');
  });
  check(agreed, 'a new campaign opens with Venor agreeing to go, and every hex next to home is forest');
  const st1 = await sPage.evaluate(() => ({
    story: !!story,
    mode,
    names: party.map(m => m.name),
    venorLv: party[1] && party[1].level,
    venorGun: party[1] && party[1].eq.weapon,
    kit: [ctrl.eq.weapon, ctrl.eq.secondary, ctrl.eq.offhand, ctrl.eq.body, ctrl.inv.length],
    spells: ctrl.slots.filter(Boolean).concat(ctrl.mem),
    fountain: structures.filter(p => /fountain$/.test(p.id)).length,
    houses: structures.filter(s => PREFABS[s.id]).length,
    size: MW + 'x' + MH,
    walls: structures.filter(s => s.id === 'town_wall').length,
    snapped: JSON.stringify(
      tilePath([
        [0, 0],
        [5.2, 2],
        [5, 9],
      ])
    ),
    offGrid: VILLAGE.walls.runs.flatMap(r =>
      r.slice(1).filter(([x, y], k) => {
        const dx = Math.abs(x - r[k][0]),
          dy = Math.abs(y - r[k][1]);
        return dx && dy && dx !== dy;
      })
    ).length,
    // road tiles carry cobbles, baked once per variant and edge set
    cobbles: (() => {
      const i = map.indexOf(9),
        t = floorTex(9, i % MW, Math.floor(i / MW));
      return !!t && t === floorTex(9, i % MW, Math.floor(i / MW));
    })(),
    wheat: flora.filter(f => f === PLANT0 + PLANT_IDS.indexOf('wheat')).length,
    stalls: structures.filter(p => p.id === 'market_stall').length,
    gate: !!story.gate,
  }));
  check(
    st1.story &&
      st1.mode === 'dungeon' &&
      st1.names[0] === 'Smoke' &&
      st1.names[1] === 'Venor' &&
      st1.venorLv === 10 &&
      st1.venorGun === 'musket' &&
      st1.kit.join() === 'dagger,,,,0' &&
      st1.spells.join() === '' &&
      st1.fountain === 2 &&
      st1.size === '474x290' &&
      st1.houses > 100 &&
      st1.walls > 50 &&
      st1.offGrid === 0 &&
      st1.snapped === '[[0,0],[2,2],[5,2],[5,9]]' &&
      st1.cobbles &&
      st1.wheat > 10000 &&
      st1.stalls >= 3 &&
      st1.gate,
    'story start: classless level 1 (dagger only, no spells), level 10 Venor, river village with houses/walls (on the tile axes or 45 degrees)/wheat/market/gate ' +
      JSON.stringify(st1)
  );
  // Depth sorting: a character at the back of a house floor draws after the floor (not under it),
  // and one standing behind the house draws before its back wall.
  const depthRes = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const h = addPrefabInstance('timber_cabin', 240, 262);
    const [a, v] = party;
    const keep = [a.x, a.y, v.x, v.y];
    a.x = h.x + 1.2;
    a.y = h.y + 1.0;
    v.x = h.x + 2.5;
    v.y = h.y - 0.6;
    g.render();
    const idx = f => draws.findIndex(f);
    const base = h.boxes.find(b => b.part === 'base');
    const back = h.boxes.find(b => b.part === 'wall' && b.y0 === h.y);
    const r = {
      inside: idx(o => o.ent === a) > idx(o => o.pbox === base),
      behind: idx(o => o.ent === v) < idx(o => o.pbox === back),
    };
    // On a bridge: standing on the back corner of a deck tile still draws over that deck.
    const br = VILLAGE.bridges[0];
    const bx = Math.floor((br.from[0] + br.to[0]) / 2),
      by = Math.floor((br.from[1] + br.to[1]) / 2);
    const keepZ = a.z;
    a.x = bx + 0.2;
    a.y = by + 0.2;
    a.z = deckAt(bx, by) ? deckAt(bx, by).z : 0;
    seen[by * MW + bx] = 1;
    g.render();
    r.bridge =
      idx(o => o.bridge === deckAt(bx, by)) >= 0 &&
      idx(o => o.ent === a) > idx(o => o.bridge === deckAt(bx, by) && !o.brail);
    a.z = keepZ;
    [a.x, a.y, v.x, v.y] = keep;
    g.paused = false;
    return r;
  });
  check(
    depthRes.inside && depthRes.behind && depthRes.bridge,
    'depth sort: inside a house over its floor, behind it under its back wall, on a bridge over its deck ' +
      JSON.stringify(depthRes)
  );
  // Structures: bodies stop at the walls, sort in front of and behind the image strips, and fade a building that hides
  // them; every place in the village can be walked to on dry ground, before and after the fire.
  const strRes = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const [a, v] = party,
      keep = [a.x, a.y, v.x, v.y],
      S = structures.find(s => s.id === 'townhouse_a' && !s.rot),
      out = {};
    out.solid = collides(S.x + 2.5, S.y + 3, a.r, 0) && solid(S.x + 2, S.y + 3);
    const order = (dx, dy) => {
      a.x = v.x = S.x + dx;
      a.y = v.y = S.y + dy;
      for (let k = 0; k < 40; k++) {
        time += 0.05;
        g.render();
      }
      const at = draws.findIndex(o => o.ent === a),
        strips = draws
          .map((o, i) =>
            o.struct && o.struct === STRUCT_BAKES.get(S.key) && Math.abs(o.x + HW / 2 - VW / 2) < 60 ? i : -1
          )
          .filter(i => i >= 0);
      return { over: strips.every(i => i < at), under: strips.every(i => i > at), fade: S.fade };
    };
    const front = order(2.5, S.d + 0.5),
      back = order(2.5, -0.6);
    out.front = front.over && front.fade === 0;
    out.back = back.under && back.fade === 1;
    // The church draws block by block: in the notch east of its nave, a body draws after the tower and nave blocks
    // behind it and before the aisle block in front of it.
    const C = structures.find(s => s.id === 'church' && !s.rot);
    a.x = v.x = C.x + 10.9;
    a.y = v.y = C.y + 5.8;
    for (let k = 0; k < 10; k++) {
      time += 0.05;
      g.render();
    }
    const at2 = draws.findIndex(o => o.ent === a),
      partStrips = (i, near) =>
        draws.map((o, j) => (o.struct === STRUCT_BAKES.get(C.parts[i].key) && near(o) ? j : -1)).filter(j => j >= 0),
      onMe = o => Math.abs(o.x + HW / 2 - VW / 2) < 50;
    out.church =
      !!C.parts &&
      C.parts.length === C.solids.length + 1 &&
      partStrips(1, onMe).length > 0 &&
      partStrips(1, onMe).every(j => j < at2) &&
      partStrips(3, () => true).some(j => j > at2);
    [a.x, a.y, v.x, v.y] = keep;
    const walk = () => {
      const N = MW * MH,
        zz = new Float32Array(N).fill(-1),
        q = [VILLAGE.start[1] * MW + VILLAGE.start[0]];
      zz[q[0]] = 0;
      while (q.length) {
        const i = q.pop(),
          x = i % MW,
          y = (i / MW) | 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx,
            ny = y + dy,
            j = ny * MW + nx;
          if (nx < 1 || ny < 1 || nx > MW - 2 || ny > MH - 2 || zz[j] >= 0) continue;
          let z = zz[i],
            ok = true;
          for (let k = 1; k <= 4 && ok; k++) {
            const px = x + 0.5 + (dx * k) / 4,
              py = y + 0.5 + (dy * k) / 4;
            if (collides(px, py, a.r, z, true)) ok = false;
            else z = floorZAt(Math.floor(px), Math.floor(py), z);
          }
          if (!ok || (map[j] === 11 && z < 0.4)) continue;
          zz[j] = z;
          q.push(j);
        }
      }
      const near = (x, y) => {
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) if (zz[(y + dy) * MW + x + dx] >= 0) return true;
        return false;
      };
      return Object.entries({
        gate: [249, 75], north: [285, 50], church: [232, 134], market: [288, 155], manor: [270, 215],
        pocket: [312, 110], coast: [25, 95], south: [141, 230], pier: [9, 95],
      }).filter(([, [x, y]]) => !near(x, y)).map(([k]) => k); // prettier-ignore
    };
    out.cutOff = walk();
    story.burned = true;
    // the four stages of the cleanup: each has to stay walkable, and each leaves less lying about
    const was = story.completed;
    out.cutOffBurned = [];
    out.stages = [1, 2, 3, 4].map(n => {
      story.completed = n;
      buildVillage(true);
      out.cutOffBurned.push(...walk().map(k => n + ':' + k));
      return {
        wreck: dungeonDecor.length,
        fires: villageFires.length,
        smoke: villageSmoke.length,
        turret: dungeonDecor.filter(o => o.kind.startsWith('turret_')).length,
      };
    });
    story.completed = was;
    story.burned = false;
    enterFloor();
    g.paused = false;
    return out;
  });
  check(
    strRes.solid &&
      strRes.front &&
      strRes.back &&
      strRes.church &&
      !strRes.cutOff.length &&
      !strRes.cutOffBurned.length,
    'structures block, sort and fade around bodies; every village area is reachable on foot, burnt or not ' +
      JSON.stringify(strRes)
  );
  const [s1, s2, s3, s4] = strRes.stages;
  check(
    s1.fires > 20 &&
      !s2.fires &&
      s1.smoke > s2.smoke &&
      s2.smoke > 0 &&
      !s3.smoke &&
      s1.wreck > s2.wreck &&
      s2.wreck > s3.wreck &&
      s3.wreck > s4.wreck &&
      s4.turret > 0 &&
      s4.turret === s1.turret,
    'the burned village is cleaned up a stage per venture, and the fallen turrets stay ' + JSON.stringify(strRes.stages)
  );
  const st2 = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    for (const m of party) {
      m.x = story.gate.x;
      m.y = story.gate.y + 0.6;
    }
    g.update(1 / 60);
    const quiet = !dialogue; // walking through the gate opens nothing
    storyInteract();
    const prompt = quiet && dialogue && dialogue.kind;
    const t0 = time;
    g.update(1 / 60);
    const frozen = time === t0;
    const far = [...HEXES.values()].find(h => h.t === 'L').id;
    ventureTo(far); // out of reach: nothing happens
    const kept = dialogue && dialogue.kind === 'map' && story.visits === 0;
    g.render();
    delete story.opening; // exercise the original relic route for older campaigns
    // with only a dagger, the three weapon hexes are the only ones open
    const spots = relicHexes(),
      open = openHexes().map(h => spots[h.id]);
    closeWorldMap();
    const put = (x, y) => {
      for (const m of party) {
        m.x = x;
        m.y = y;
        m.z = elevAt(Math.floor(x), Math.floor(y));
        m.vx = m.vy = 0;
      }
    };
    const hexOf = id => Object.keys(spots).find(k => spots[k] === id);
    const skip = () => {
      while (dialogue) dialogueKey(' ');
    };
    ventureTo(hexOf('bow'));
    const talk = dialogue && dialogue.kind;
    skip();
    const visits = story.visits;
    const v = story.venture;
    const posted = ents.filter(e => e.post).length;
    const sleeping = ents.filter(e => e.asleep).length;
    floodHex(Math.floor(v.from.x), Math.floor(v.from.y));
    const trail = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([x, y]) => hexReach[(Math.floor(v.y) + y) * MW + Math.floor(v.x) + x]);
    g.render();
    // a gunshot from the trail head draws them without giving you away
    put(v.from.x, v.from.y);
    sfx('musket_shot', ctrl);
    const heard = ents.filter(e => e.watch === 'go').length;
    const unseen = stealthQuiet() && !v.ran;
    // step in front of one that is awake: it sees you, and Venor calls the run
    const bear = ents.find(e => !e.asleep);
    godmode = true;
    bear.face = 0;
    // open ground in front of it, whatever this campaign's map put there
    for (const dx of [0, 1, 2]) map[Math.floor(bear.y) * MW + Math.floor(bear.x) + dx] = 0;
    put(bear.x + 1.2, bear.y);
    for (let k = 0; k < 240 && !dialogue; k++) g.update(1 / 60);
    const spotted = v.ran && !!story.done.venor_spotted && !!story.exitBlock;
    skip();
    // out of their sight they go to where they last saw you, then look for you
    put(2.5, 2.5);
    for (let k = 0; k < 150; k++) {
      skip(); // Venor may start on you as soon as you are clear
      g.update(1 / 60);
    }
    const lost = stealthQuiet() && ents.some(e => e.watch === 'go' || e.watch === 'look');
    // take the bow on the way: the player becomes that class at the same level
    const p = story.pedestals[0];
    put(p.x, p.y + 0.6);
    const level = ctrl.level;
    storyInteract();
    const training = !!story.done.take_bow && !!dialogue && dialogue.lines.some(l => /special training/.test(l.text));
    skip();
    // the chastising on the way back (stay clear of exitBlock so skip() doesn't accept the exit choice)
    const eb = story.exitBlock,
      fx = v.from.x + 4,
      fy = eb && Math.hypot(fx - eb.x, v.from.y - eb.y) < 2 ? v.from.y + (eb.y > v.from.y ? -3 : 3) : v.from.y;
    put(fx, fy);
    g.update(1 / 60);
    const scolded = !!story.done.venor_fleeing;
    skip();
    godmode = false;
    return {
      prompt,
      kept,
      frozen,
      talk,
      visits,
      depth,
      open,
      posted,
      sleeping,
      trail,
      heard,
      unseen,
      spotted,
      lost,
      training,
      scolded,
      cid: ctrl.cid,
      weapon: ctrl.eq.weapon,
      secondary: ctrl.eq.secondary,
      sameLevel: ctrl.level === level && party[0] === ctrl,
      taken: p.taken && !!story.relics.bow && v.got,
    };
  });
  check(
    st2.prompt === 'map' &&
      st2.kept &&
      st2.frozen &&
      st2.talk === 'talk' &&
      st2.visits === 1 &&
      st2.depth === 1 &&
      st2.open.slice().sort().join() === 'bow,sword,tome' &&
      st2.posted === 3 &&
      st2.sleeping === 2 &&
      st2.trail &&
      st2.heard >= 1 &&
      st2.unseen &&
      st2.spotted &&
      st2.lost &&
      st2.training &&
      st2.scolded &&
      st2.cid === 'ranger' &&
      st2.weapon === 'shortbow' &&
      st2.secondary === 'dagger' &&
      st2.sameLevel &&
      st2.taken,
    'venture 1 goes to one of three weapon hexes by home; enemies hear a shot, see you, search where they lost you; being seen starts the run, and the weapon sets the class ' +
      JSON.stringify(st2)
  );
  await sPage.evaluate(() => {
    // walk up to the survivors at the church and talk to the nun
    window.__survivors = g => {
      const near = (x, y) => {
        for (const m of party) {
          m.x = x;
          m.y = y;
        }
      };
      const clear = residents.every(
        (o, i) =>
          !collides(o.x, o.y, o.r) && residents.every((q, j) => i === j || Math.hypot(o.x - q.x, o.y - q.y) > o.r + q.r)
      );
      weather.type = 'sunny'; // in rain they would be inside the church
      let nun = residents.find(o => o.id === 'nun');
      const waiting = !!meetEvent('survivors') && !dialogue;
      near(nun.x + 0.2, nun.y + 1.1);
      g.update(1 / 60);
      const met = dialogue && dialogue.lines[0].speaker;
      g.render();
      while (dialogue) dialogueKey(' ');
      g.update(1 / 60);
      const once = !dialogue && !meetEvent('survivors');
      // they move to the manor once the talking is over
      nun = residents.find(o => o.id === 'nun');
      const smith = residents.find(o => o.id === 'blacksmith');
      near(smith.x, smith.y + 1.1);
      g.update(1 / 60);
      talkTo(smith);
      const first = dialogue && dialogue.lines[0];
      while (dialogue) dialogueKey(' ');
      talkTo(smith);
      const second = dialogue && dialogue.lines[0];
      while (dialogue) dialogueKey(' ');
      near(nun.x, nun.y + 1.1);
      g.update(1 / 60);
      talkTo(nun);
      while (dialogue) dialogueKey(' ');
      near(nun.x + 0.1, nun.y);
      g.update(1 / 60);
      return {
        people: residents.length,
        apart: clear,
        waiting,
        met,
        once,
        saved: !!campaignSave().story.done.survivors_meet,
        nun: nun.id,
        turns: !!second && second.text !== first.text,
        pushed: Math.hypot(ctrl.x - nun.x, ctrl.y - nun.y) > (ctrl.r + nun.r) * 0.95,
      };
    };
  });
  const st3 = await sPage.evaluate(() => {
    const g = window.__game;
    // a guarded chest beside you, to check how looting one opens the way home
    for (const e of ents) e.hp = 0;
    ents.length = 0;
    story.exitBlock = null;
    floodHex(Math.floor(ctrl.x), Math.floor(ctrl.y));
    const [tx, ty] = hexSpot(ctrl.x, ctrl.y, 3, 8);
    const c = addProp('chest', tx, ty);
    c.main = true;
    fillMainChest(c, 3);
    story.mainChest = c;
    ctrl.x = c.x + 0.5;
    ctrl.y = c.y + 1.4;
    openProp = c;
    invOpen = true;
    g.update(1 / 60);
    const beforeEmpty = !!story.exitBlock;
    // take one item and close the chest (a full pack must not lock you in): that counts as looted
    const first = c.inv[0];
    if (autoPlace(ctrl, first.id)) c.inv.splice(0, 1);
    const left = c.inv.length;
    invOpen = false;
    openProp = null;
    g.update(1 / 60);
    const block = !!story.exitBlock && left > 0;
    while (dialogue) dialogueKey(' '); // the word on a finished chest run
    // a companion who falls in the dungeon comes home at half health
    const friend = party.find(m => m !== ctrl);
    if (friend) damage(friend, 99999, { x: friend.x + 1, y: friend.y });
    const fellOut = friend ? !party.includes(friend) : true;
    ctrl.x = story.exitBlock.x;
    ctrl.y = story.exitBlock.y;
    g.update(1 / 60);
    g.render();
    const prompt = dialogue && dialogue.kind;
    dialogueKey(KB.interact); // Yes: finish exploring
    const talk = dialogue && dialogue.kind;
    while (dialogue) dialogueKey(' ');
    g.render();
    const res = {
      beforeEmpty,
      block,
      prompt,
      talk,
      depth,
      completed: story.completed,
      burned: structures.filter(s => s.state === 'ruin').length,
      lost: VILLAGE.bridges
        .filter(b => b.lost)
        .every(b => {
          const x = Math.floor((b.from[0] + b.to[0]) / 2),
            y = Math.floor((b.from[1] + b.to[1]) / 2);
          return map[y * MW + x] === 11 && !deckAt(x, y);
        }),
      coins,
      trader: props.filter(p => p.d.shop).length,
      ...window.__survivors(g),
      fellOut,
      friendBack: friend
        ? party.includes(friend) && friend.hp === Math.round(friend.maxhp * PATROLS.arriveHealth)
        : true,
    };
    g.paused = false;
    return res;
  });
  check(
    !st3.beforeEmpty &&
      st3.block &&
      st3.prompt === 'choice' &&
      st3.talk === 'talk' &&
      st3.depth === 0 &&
      st3.completed === 1 &&
      st3.burned > 10 &&
      st3.lost &&
      st3.coins > 0 &&
      st3.trader === 0 &&
      st3.people === 8 &&
      st3.apart &&
      st3.waiting &&
      st3.met === 'blacksmith' &&
      st3.once &&
      st3.saved &&
      st3.turns &&
      st3.pushed &&
      st3.fellOut &&
      st3.friendBack,
    'taking from the main chest and closing it spawns the exit block and pays coins; its prompt returns to a burned village (ruins, 3 bridges lost) with the Venor dialogue, no trader yet and the fallen companion back with the health everyone has at least on this return; 8 survivors stand apart by the church, meeting them plays once and is saved, F talks to one, and nobody walks through them ' +
      JSON.stringify(st3)
  );
  // the search for the four still hidden, and the church meeting that ends it
  const hunt = await sPage.evaluate(() => {
    const g = window.__game,
      out = {},
      was = { res: { ...res }, at: party.map(m => [m, m.x, m.y]), done: { ...story.done } },
      run = seconds => {
        for (let i = 0; i < seconds * 30; i++) g.update(1 / 30);
      },
      put = (x, y) => {
        for (const m of party) Object.assign(m, { x, y, z: elevAt(Math.floor(x), Math.floor(y)) });
      },
      talk = () => {
        const all = [];
        while (dialogue && dialogue.kind === 'talk') {
          all.push(...dialogue.lines.map(l => l.text));
          dialogue.i = dialogue.lines.length - 1;
          dialogueKey(' ');
        }
        return all;
      };
    g.paused = true;
    weather.type = 'sunny';
    weather.timer = 999;
    openWorldMap();
    out.held = dialogue.view;
    dialogue = null;
    out.board = !boardEntries().some(r => r.id === 'venture' || r.id === 'manage');
    openManage(true);
    out.locked = !dialogue.run;
    dialogue = null;
    {
      // ruins offer nothing until the meeting
      const d = doorstep(siteOf('smithy'));
      put(d.x, d.y);
      out.noPrompt =
        !nearSite(ctrl) && !boardEntries().some(r => ['smithy', 'bakery', 'church', 'house'].includes(r.id));
    }
    out.hidden = Object.keys(searchSpots).length === 2;
    // the screams cut to the map with each area marked
    openDialogue(STORY.events.find(e => e.id === 'search_starts').lines, null);
    dialogue.i = dialogue.lines.findIndex(l => l.area);
    g.render();
    out.screams = dialogue.lines.filter(l => l.area && SEARCH.sites.some(q => q.id === l.area)).length === 2;
    dialogue = null;
    openManage();
    g.render();
    dialogue = null;
    {
      const id = 'market',
        s = searchSpots[id];
      put(s.x, s.y + 0.2);
      run(0.5);
      out.heard = s.heard;
      out.banged = s.bangAt > 0;
      g.render();
      storyInteract();
      keys[KB.interact] = true;
      run(1);
      out.slow = !isFound('mason');
      run(2);
      keys[KB.interact] = false;
      out.pair =
        isFound('mason') &&
        isFound('record_keeper') &&
        talk().length > 1 &&
        ['mason', 'record_keeper'].every(q => residents.some(o => o.id === q));
    }
    const nun = residents.find(o => o.id === 'nun');
    put(nun.x, nun.y + 1.1);
    run(0.2);
    searchTalk(nun);
    out.hint = talk().join() === SEARCH.sites.find(p => p.id === 'shore').hint;
    enterInterior('church');
    out.gathered = residents.filter(o => o.group === 'survivors' || o.group === 'found').length;
    put(...SEARCH.meetingSpot);
    out.stand = !collides(ctrl.x, ctrl.y, ctrl.r);
    residents = residents.filter(o => Math.hypot(o.x - ctrl.x, o.y - ctrl.y) > 2);
    storyInteract();
    out.warned = dialogue && dialogue.kind === 'choice' && dialogue.text.startsWith('2 people');
    dialogueKey(KB.interact);
    const said = talk();
    out.meeting = said.some(t => t.includes('Ask the kid')) && said.some(t => t.startsWith('Before we go'));
    run(0.2);
    out.pick = dialogue && dialogue.kind === 'board' && dialogue.locked;
    dialogueKey('escape');
    out.stays = !!dialogue;
    g.render();
    const iron = res.iron;
    dialogue.sel = 1;
    dialogueKey(KB.interact);
    out.paid = res.iron === iron + 16 && campaignSave().story.search.priority === 'forge';
    leaveInterior();
    run(0.2);
    openWorldMap();
    out.free = !dialogue.view;
    dialogue = null;
    openManage(true);
    out.managed = dialogue.run;
    dialogue.t0 -= 5000;
    g.render();
    out.prompts = dialogue.btns.filter(b => b.w > 30 && b.h === 17).length > 3;
    dialogue = null;
    out.workers = townPeople().filter(p => p.hand && p.id === 'mason').length === 1;
    out.lost = !residents.some(o => o.id === 'hunter') && !Object.keys(searchSpots).length;
    // the checks below were written for the eight from the church
    story.search = { found: [], over: true, priority: 'none' };
    story.done = was.done;
    Object.assign(res, was.res);
    for (const [m, x, y] of was.at) Object.assign(m, { x, y });
    placeResidents();
    saveCampaign();
    g.paused = false;
    return out;
  });
  check(
    Object.values(hunt).every(Boolean) && hunt.gathered === 10,
    'after the survivors are met: no setting out or managing until the meeting; hidden people knock, are dug out by holding the key and join the village; Beatrice hints at the rest; the church meeting warns, loses who is still missing, and ends in a first priority that unlocks management ' +
      JSON.stringify(hunt)
  );
  const talkers = await sPage.evaluate(async () => {
    const kept = dialogue,
      was = party.slice();
    // stand-ins that only have what a portrait needs
    for (const [storyId, outfit] of [
      ['venor', 'venor'],
      ['nun', 'beatrice'],
    ])
      if (!party.some(m => m.storyId === storyId)) party.push({ ...party[0], storyId, outfit });
    openDialogue(
      [
        { speaker: 'venor', text: 'a' },
        { speaker: 'nun', text: 'b' },
        { speaker: 'player', text: 'c' },
        { speaker: 'farmer', text: 'd' },
      ],
      null
    );
    const step = async () => {
      drawTalkPortraits(dialogueBox(), dialogue.lines[dialogue.i].speaker);
      await new Promise(ok => setTimeout(ok, 400));
      drawTalkPortraits(dialogueBox(), dialogue.lines[dialogue.i].speaker);
      return [talkPose.lit.get('venor'), talkPose.lit.get('nun')];
    };
    const first = await step();
    dialogue.i = 1;
    const second = await step();
    dialogue.i = 2;
    const third = await step();
    const noOutsider = !talkPose.lit.has('player') && !talkPose.lit.has('farmer');
    const art = ['venor', 'nun'].every(id => speakerPortrait(speakerMember(id)) instanceof HTMLImageElement);
    dialogue = kept;
    party.length = 0;
    party.push(...was);
    return { first, second, third, noOutsider, art };
  });
  check(
    talkers.art &&
      talkers.first[0] > 0.95 &&
      talkers.first[1] === 0 &&
      talkers.second[0] < 0.05 &&
      talkers.second[1] > 0.95 &&
      talkers.third.every(v => v < 0.05) &&
      talkers.noOutsider,
    'party members and private-outfit speakers (Venor, Beatrice) have portraits; the player, narrator and unnamed villagers do not, and only the current line lights its portrait ' +
      JSON.stringify(talkers)
  );
  // the caravan: it comes home with the third finished venture (and to older saves that are already past it)
  const cav = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const state0 = { visits: story.visits, completed: story.completed, done: { ...story.done } };
    const at = (n, done) => {
      story.visits = story.completed = n;
      story.done = { ...state0.done, ...done };
      enterFloor();
      arriveHome(['villageReturn']);
      const lines = dialogue ? dialogue.lines.map(l => l.speaker) : [];
      const faces = lines.every(id => !dialoguePortraitSpeaker(id) || !!speakerPortrait(speakerMember(id)));
      if (dialogue) g.render();
      while (dialogue) dialogueKey(' ');
      g.update(1 / 60);
      g.render();
      return {
        lines: [...new Set(lines)].sort().join(),
        faces,
        people: residents.length,
        wagons: structures.filter(s => s.id === 'wagon').length,
        shop: props.filter(p => p.d.shop && p.inv.some(e => IT[e.id].type === 'weapon')).length,
        clear: residents.every(o => !collides(o.x, o.y, o.r)) && party.every(m => !collides(m.x, m.y, m.r)),
      };
    };
    const two = at(2, {}),
      three = at(3, {}),
      again = at(4, story.done),
      old = at(6, {});
    // the trader's figure talks through the shop
    const shop = props.find(p => p.d.shop);
    ctrl.x = shop.x + 0.5;
    ctrl.y = shop.y + 1.5;
    const opens = !nearResident(ctrl) && nearProp(ctrl) === shop;
    Object.assign(story, state0);
    delete story.traderStock;
    enterFloor();
    saveCampaign();
    g.paused = false;
    return { two, three, again, old, opens };
  });
  check(
    cav.two.people === 8 &&
      cav.two.wagons === 0 &&
      cav.two.shop === 0 &&
      cav.three.lines === 'caravan_leader,player,trader,venor' &&
      cav.three.faces &&
      cav.three.people === 13 &&
      cav.three.wagons === 2 &&
      cav.three.shop === 1 &&
      cav.three.clear &&
      cav.again.lines === '' &&
      cav.again.people === 13 &&
      cav.old.lines === cav.three.lines &&
      cav.opens,
    'the caravan arrives with the third finished venture: 2 wagons, 6 people and a stocked trader by the gate (Beatrice leaves the church crowd to join the party), its dialogue plays once with a portrait for every speaker, and an older save further along still gets it ' +
      JSON.stringify(cav)
  );
  const routines = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const before = {
      completed: story.completed,
      time,
      dayTime,
      weather: weather.type,
      trader: story.traderStock,
      done: story.done,
    };
    story.done = { ...story.done, survivors_meet: true, caravan_meet: true };
    story.completed = 3;
    party = party.filter(m => m.storyId !== 'nun'); // back in the village crowd for the rest of these checks
    enterFloor();
    const nun = residents.find(o => o.id === 'nun');
    const trader = residents.find(o => o.id === 'trader');
    const active = residents.filter(o => o.routine);
    const tick = seconds => {
      for (let frame = 0; frame < seconds * 60; frame++) {
        time += 1 / 60;
        updateResidents(1 / 60);
      }
    };
    for (const m of party) {
      m.x = 231;
      m.y = 129;
    }
    weather.type = 'sunny';
    dayTime = 140;
    tick(8);
    const works = active.some(o => Math.hypot(o.x - o.routine.home.x, o.y - o.routine.home.y) > 1);
    const offsets = new Set(active.map(o => o.routine.offset)).size;
    dayTime = 250;
    let chats = false;
    for (let second = 0; second < 24; second++) {
      tick(1);
      chats ||= active.some(o => o.routine.chat?.routine.chat === o);
    }
    const gathers = active.every(o => o.routine.goal === o.routine.gather);
    weather.type = 'rainy';
    tick(11);
    const rain = active.every(o =>
      o.group === 'survivors' && !o.home
        ? o.indoors
        : o.routine.goal === o.routine.shelter &&
          Math.hypot(o.x - o.routine.shelter.x, o.y - o.routine.shelter.y) < 0.15
    );
    weather.type = 'sunny';
    tick(1);
    spawnEnemy('grunt', nun.x + 1, nun.y, 1);
    tick(2);
    const flee = nun.routine.threatUntil > time && nun.routine.goal === nun.routine.refuge;
    const shop = !trader.routine;
    story.completed = before.completed;
    story.traderStock = before.trader;
    story.done = before.done;
    enterFloor();
    time = before.time;
    dayTime = before.dayTime;
    weather.type = before.weather;
    g.paused = false;
    return { works, offsets, gathers, chats, rain, flee, shop };
  });
  check(
    routines.works &&
      routines.offsets === 13 &&
      routines.gathers &&
      routines.chats &&
      routines.rain &&
      routines.flee &&
      routines.shop,
    'residents walk staggered schedules, gather and chat, shelter from rain, and flee nearby enemies while the trader remains at the shop ' +
      JSON.stringify(routines)
  );
  // rain before you have met the survivors: they wait in the church, and meeting them there has its own lines
  const rain = await sPage.evaluate(() => {
    const g = window.__game,
      was = {
        done: { ...story.done },
        type: weather.type,
        venture: story.completed,
        party: party.map(m => [m, m.x, m.y]),
      };
    g.paused = true;
    while (dialogue) dialogueKey(' ');
    delete story.done.survivors_meet;
    const search = story.search;
    delete story.search; // unmet survivors have not started the search
    story.completed = 1;
    placeResidents();
    weather.type = 'rainy';
    weather.timer = 999;
    for (let i = 0; i < 700; i++) g.update(1 / 30);
    const inside = residents.filter(o => o.group === 'survivors').every(o => o.indoors) && !dialogue;
    enterInterior('church');
    g.update(1 / 30);
    const src = dialogue && dialogue.src.join('/');
    while (dialogue) dialogueKey(' ');
    leaveInterior();
    story.done = was.done;
    story.search = search;
    story.completed = was.venture;
    weather.type = was.type;
    for (const [m, x, y] of was.party) Object.assign(m, { x, y });
    placeResidents();
    g.paused = false;
    return { inside, src };
  });
  check(
    rain.inside && rain.src === 'story/events/survivors_meet/rainLines',
    'in rain the unmet survivors wait in the church and the meeting there uses the rain lines ' + JSON.stringify(rain)
  );
  // rebuilding with your own wood and iron, the faster stamina, the board and village management
  const reb = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const keep = JSON.stringify(campaignSave()),
      res0 = { ...res },
      back = { visits: story.visits, completed: story.completed, done: { ...story.done } };
    story.visits = story.completed = 3;
    story.done = { ...story.done, survivors_meet: true, caravan_arrives: true };
    delete story.traderStock;
    enterFloor();
    const tap = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })),
      out = {};
    // every ruin can be reached from its doorstep
    let bad = 0;
    for (const b of SITES.values()) {
      const d = doorstep(b);
      if (!teleportHome(d.x, d.y) || collides(ctrl.x, ctrl.y, ctrl.r) || !nearSite(ctrl)) bad++;
    }
    out.sites = SITES.size;
    out.bad = bad;
    // too poor, then paid for from your own pocket
    const smithy = siteOf('smithy'),
      K = siteKind(smithy),
      d = doorstep(smithy),
      ruins = () => structures.filter(s => s.state === 'ruin' || s.state === 'burnt').length,
      before = ruins();
    teleportHome(d.x, d.y);
    residents = residents.filter(o => Math.hypot(o.x - ctrl.x, o.y - ctrl.y) > 4);
    res.wood = K.wood - 1;
    res.iron = K.iron;
    storyInteract();
    out.poor = !dialogue && !isRebuilt(smithy) && res.iron === K.iron;
    res.wood = K.wood + 3;
    storyInteract();
    const asked = dialogue && dialogue.kind === 'choice';
    dialogueKey(KB.interact);
    out.paid = asked && res.wood === 3 && res.iron === 0 && isRebuilt(smithy) && ruins() === before - 1;
    out.solid = collides(smithy.x + 0.2, smithy.y + 0.2, 0.2);
    const smith = residents.find(o => o.id === 'blacksmith');
    out.moved = Math.hypot(smith.x - d.x, smith.y - d.y) < 5;
    // the smith: one tier up, once per venture
    const from = Object.keys(IT).find(k => betterWeapon(k)),
      hand = ctrl.hand,
      weapon = ctrl.eq.weapon;
    ctrl.hand = 'primary';
    ctrl.eq.weapon = from;
    res.iron = 50;
    residentService(smith);
    dialogueKey(KB.interact);
    out.smith =
      IT[ctrl.eq.weapon].tier === IT[from].tier + 1 && res.iron === 50 - REBUILD.smithIron && !residentService(smith);
    ctrl.eq.weapon = weapon;
    ctrl.hand = hand;
    // the bakery and a house: bread once per venture, beds, a full rest
    res.wood = res.iron = 500;
    // the N map's picture: a new building repaints its own spot at once, and matches a picture painted from scratch
    startOverview();
    while (!stepOverview(500));
    rebuildSite(siteOf('bakery'));
    startOverview();
    out.patched = !overview.job;
    const patched = overview.c.toDataURL();
    overview.key = '';
    overview.c = null;
    startOverview();
    while (!stepOverview(500));
    out.samePicture = overview.c.toDataURL() === patched;
    const inv = ctrl.inv;
    ctrl.inv = [];
    residentService(residents.find(o => o.id === 'baker'));
    residentService(residents.find(o => o.id === 'baker'));
    out.bread = ctrl.inv.filter(e => e.id === 'bread').length;
    ctrl.inv = inv;
    ctrl.hp = 1;
    restAtHome();
    out.noRest = ctrl.hp === 1;
    rebuildSite([...SITES.values()].find(isHouse));
    restAtHome();
    out.rest = ctrl.hp === ctrl.maxhp;
    out.apart = residents.every(
      (o, i) =>
        !collides(o.x, o.y, o.r) && residents.every((q, j) => i === j || Math.hypot(o.x - q.x, o.y - q.y) > o.r + q.r)
    );
    // stamina at home against the same second away, standing and crouched
    const gain = (dep, crouch) => {
      const real = depth;
      ctrl.sta = 1;
      ctrl.crouch = crouch;
      ctrl.staDelay = 0;
      depth = dep;
      const s0 = ctrl.sta,
        spd = homeRegen();
      depth = real;
      if (dep === 0) g.update(1 / 60);
      const got = ctrl.sta - s0;
      ctrl.crouch = false;
      return { spd, got };
    };
    out.regen = [gain(0, false), gain(0, true), gain(1, false)].map(o => [o.spd, +o.got.toFixed(3)]);
    // the board: a row per thing to do, each puts you on free ground
    const board = [];
    teleportHome(BOARD.x + 1, BOARD.y + 2);
    out.atBoard = atBoard(ctrl);
    storyInteract();
    out.board = dialogue && dialogue.kind;
    const n = dialogue.rows.length;
    g.render();
    for (let k = 0; k < n; k++) {
      dialogue = null;
      openBoard();
      const r = dialogue.rows[k];
      dialogue.sel = k;
      dialogueKey(KB.interact);
      board.push(r.id);
      if (r.act) out.boardManage = dialogue && dialogue.kind;
      else if (Math.hypot(ctrl.x - r.to[0], ctrl.y - r.to[1]) > 6 || party.some(m => collides(m.x, m.y, m.r))) bad++;
    }
    out.rows = board.join();
    out.badTeleport = bad;
    dialogue = null;
    // N and M
    tap(KB.worldMap);
    out.map = dialogue && dialogue.kind === 'map' && !dialogue.view && dialogue.sel !== null;
    tap(KB.worldMap);
    out.mapShut = !dialogue;
    tap(KB.manage);
    out.manage = dialogue && dialogue.kind;
    const frozen = ctrl.sta;
    g.render();
    while (!stepOverview(500));
    dialogue.t0 -= 5000;
    g.render();
    // M opens the map: the church door, the manor and eight bridges (three still broken), to travel by
    out.spots = dialogue.btns
      .filter((b, i) => i < dialogue.btns.length - 1 && i % 2 === 0)
      .map(b => !b.locked)
      .join();
    tap('tab');
    g.render();
    const btn = dialogue.btns.length;
    setJob('fields', 1);
    setJob('build', 1);
    g.render();
    out.buttons = btn;
    out.jobs = townJobs(story.town, townFacts()['hands']).idle;
    const cue = townStep(story.town, townFacts()).next;
    tickTown();
    out.forecast = ['wheat', 'bread', 'morale', 'treasury'].every(k => cue[k] === story.town[k]);
    // a bridge project: paid from the village's stores, not yours
    Object.assign(story.town, { wood: 90, stone: 90, metal: 90 });
    const mine = JSON.stringify(res);
    startProject(TOWN.projects.find(p => p.id === 'market'));
    for (let k = 0; k < 4; k++) tickTown();
    out.bridge = townBuilt('market') && JSON.stringify(res) === mine && story.town.wood < 90;
    tap('tab');
    g.render();
    const spot = travelSpots().find(q => q.id === 'market');
    out.spots += '|' + spot.open;
    travelTo(spot);
    dialogue.t0 -= 5000;
    g.render();
    out.travel = !dialogue && Math.hypot(ctrl.x - spot.x, ctrl.y - spot.y) < 12 && !collides(ctrl.x, ctrl.y, ctrl.r);
    openManage();
    dialogue.t0 -= 5000;
    g.render();
    tap(KB.manage);
    dialogue.t0 -= 5000;
    g.render();
    out.shut = !dialogue && frozen >= 0;
    // all of it survives a save, and the floor is built from it
    saveCampaign();
    loadCampaign();
    dialogue = null;
    const mb = VILLAGE.bridges.find(b => b.id === 'market'),
      mx = Math.floor((mb.from[0] + mb.to[0]) / 2),
      my = Math.floor((mb.from[1] + mb.to[1]) / 2);
    out.kept =
      hasBuilt('smithy') &&
      structures.find(s => s.site === siteId(siteOf('smithy'))).state === 'intact' &&
      !!deckAt(mx, my) &&
      townJobs(story.town, 9).J.fields === 1;
    // put the campaign back as it was
    Object.assign(story, back);
    for (const k of ['traderStock', 'rebuilt', 'town', 'smithed', 'baked']) delete story[k];
    Object.assign(res, res0);
    enterFloor();
    saveCampaign();
    out.clean = JSON.stringify(campaignSave()).length > 0 && keep.length > 0 && !hasBuilt('smithy');
    g.paused = false;
    return out;
  });
  check(
    reb.sites > 50 &&
      reb.bad === 0 &&
      reb.poor &&
      reb.paid &&
      reb.solid &&
      reb.moved &&
      reb.smith &&
      reb.bread === 3 &&
      reb.patched &&
      reb.samePicture &&
      reb.noRest &&
      reb.rest &&
      reb.apart,
    'ruined buildings: F needs enough of your own wood and iron, pays it and puts the building up; the blacksmith moves in and raises a weapon one tier per venture, the baker gives bread once per venture, a house rests the party ' +
      JSON.stringify(reb)
  );
  check(
    reb.regen[0][0] === 10 &&
      reb.regen[1][0] === 10 &&
      reb.regen[2][0] === 1 &&
      reb.regen[1][1] > reb.regen[0][1] * 1.2,
    'stamina comes back 10x faster in the village, crouched on top of that, and at the normal rate away from it'
  );
  check(
    reb.atBoard &&
      reb.board === 'board' &&
      reb.boardManage === 'manage' &&
      reb.badTeleport === 0 &&
      reb.rows === 'venture,church,house,smith,baker,trader,wood,manor,manage' &&
      reb.map &&
      reb.mapShut &&
      reb.manage === 'manage' &&
      reb.spots === 'true,true,true,true,true,false,true,false,true,false|true' &&
      reb.travel &&
      reb.buttons >= 14 &&
      reb.jobs === 4 &&
      reb.forecast &&
      reb.bridge &&
      reb.shut &&
      reb.kept &&
      reb.clean,
    'the notice board lists what there is to do and puts the party there on free ground; M opens the world map; N opens village management: jobs, a forecast that comes true, a bridge project paid from the village stores, all kept in the save'
  );
  // command mode: select party members (never villagers), send them, chop and rebuild on order, release
  const cmd = await sPage.evaluate(() => {
    const g = window.__game,
      keep = { res: { ...res }, rebuilt: story.rebuilt, seed: story.seed },
      out = {},
      run = n => {
        for (let i = 0; i < n; i++) g.update(1 / 30);
        g.render();
      };
    g.paused = true;
    enterFloor();
    res.wood = 80;
    res.iron = 40;
    weather.type = 'sunny';
    const site = [...SITES.values()].find(b => isHouse(b) && !isRebuilt(b)),
      d = doorstep(site);
    teleportHome(d.x, d.y + 2);
    run(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: KB.command }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: KB.command }));
    out.open = !!command;
    const o = party.find(m => m !== ctrl),
      at = freeNear(ctrl.x + 2, ctrl.y + 1, 6, party);
    out.partyOnly = commandable().every(m => party.includes(m));
    Object.assign(o, { x: at.x, y: at.y, z: elevAt(Math.floor(at.x), Math.floor(at.y)) });
    command.sel = new Set([o]);
    // move: they walk there and then wait
    const to = freeNear(o.x - 4, o.y + 1, 6, party);
    out.sent = giveOrder(o, { type: 'move', x: to.x, y: to.y, reach: 0.75 });
    run(150);
    out.moved = Math.hypot(o.x - to.x, o.y - to.y) < 1 && o.order.type === 'hold';
    // chop: a tree falls and its wood is yours
    const i = Math.floor(o.y) * MW + Math.floor(o.x) + 3,
      was = map[i],
      wood = res.wood;
    map[i] = 2;
    giveOrder(o, { type: 'chop', tx: i % MW, ty: Math.floor(i / MW), x: (i % MW) + 0.5, y: Math.floor(i / MW) + 0.5 });
    run(200);
    out.chopped = map[i] !== 2 && res.wood > wood;
    map[i] = was;
    // rebuild: only once someone has worked on it
    const S = structures.find(s => s.site === siteId(site));
    out.build = giveOrder(o, { type: 'build', site: S.site, S, x: (S.bx0 + S.bx1) / 2, y: S.by1 + 0.5 });
    out.notYet = !isRebuilt(site);
    run(600);
    out.rebuilt = isRebuilt(site);
    release(o);
    out.released = !o.order;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    out.shut = !command;
    // an order still standing when you set out must not hold them in place on the venture
    giveOrder(o, { type: 'move', x: o.x, y: o.y, reach: 0.75 });
    run(2);
    const visits = story.visits;
    enterStoryDungeon();
    while (dialogue) dialogueKey(' ');
    out.freed = party.every(m => !m.order);
    story.visits = visits;
    depth = 0;
    Object.assign(res, keep.res);
    story.rebuilt = keep.rebuilt;
    enterFloor();
    g.paused = false;
    return out;
  });
  check(
    Object.values(cmd).every(Boolean),
    'command mode orders party members only: move, chop a tree, rebuild a ruin, release ' + JSON.stringify(cmd)
  );
  // venture 2: a terrain map with a hex event; dying goes back to the save made on leaving the village
  const st4 = await sPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    const saved = campaignSave();
    const first = story.captured[1];
    // these checks are about the chest run; the other venture types have their own
    for (const v of Object.values(CAMPAIGN.ventures)) v.chance = 0;
    const plain = () => openHexes().filter(h => !relicAt(h.id) && !siteAt(h.id));
    // on about 1 map in 150 only story places touch the hexes held so far: hold one more then
    while (!plain().length) story.captured.push(openHexes().find(h => !story.captured.includes(h.id)).id);
    const held = story.captured.length; // 2, or more on such a map
    openWorldMap();
    const open = plain();
    const legal = open.length > 0 && open.every(h => hexNeighbors(h.id).some(n => story.captured.includes(n.id)));
    const target = open.find(h => !hexNeighbors(HOME_HEX).includes(h)) || open[0];
    STORY.events.push(
      { id: 't_terrain', on: 'ventureStart', terrain: target.t, lines: [] },
      { id: 't_hex', on: 'ventureStart', hex: target.id, lines: [{ speaker: 'venor', text: 'x' }] },
      { id: 't_lair', on: 'ventureStart', terrain: 'L', lines: [] },
      { id: 't_other', on: 'ventureStart', hex: HOME_HEX, lines: [{ speaker: 'venor', text: 'x' }] }
    );
    coins = 77;
    ventureTo(target.id);
    for (let i = 0; i < 9 && depth === 0 && dialogue; i++) closeDialogue(true);
    const hexEvent =
      !!story.done.t_hex &&
      !!story.done.t_terrain &&
      !story.done.t_other &&
      !story.done.t_lair &&
      dialogue &&
      dialogue.kind === 'talk';
    while (dialogue) dialogueKey(' ');
    const world = {
      over: story.overworld && !isDungeonUnderground(),
      size: MW,
      foes: ents.length,
      chest: !!story.mainChest,
      reach: [1, -1, MW, -MW].some(d => hexReach[story.mainChest.y * MW + story.mainChest.x + d]),
    };
    coins = 999;
    // the created character dies while you control a companion who still stands
    const hero = party.find(m => m.storyId === 'player');
    g.setCtrl(party.findIndex(m => m !== hero));
    damage(hero, 99999, { x: hero.x + 1, y: hero.y });
    updateDowned(DOWN.time + 1); // nobody lifts them in time
    const dead = party.length === 1 ? g.state : 'party gone';
    g.render();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR' }));
    dispatchEvent(new KeyboardEvent('keyup', { key: 'r', code: 'KeyR' }));
    const back = {
      state: g.state,
      depth,
      visits: story.visits,
      captured: story.captured.length,
      coins,
      party: party.length,
      cid: ctrl.cid,
      weapon: ctrl.eq.weapon,
      burned: structures.some(s => s.state === 'ruin'),
      done: !!story.done.t_hex,
    };
    // finish it this time: the hex is captured and saved
    openWorldMap();
    ventureTo(target.id);
    while (dialogue) dialogueKey(' ');
    story.mainChestOpened = true;
    story.mainChest.inv = [];
    for (const e of ents) e.hp = 0;
    g.update(1 / 60);
    const block = !!story.exitBlock;
    finishStoryDungeon();
    while (dialogue) dialogueKey(' ');
    const after = campaignSave();
    // every hex builds a map whose chest can be reached
    const bad = [],
      dry = [];
    const keep = story;
    story = Object.assign({}, story);
    depth = 1;
    for (const h of HEXES.values()) {
      if (h.t === '~' || h.t === 'H' || siteAt(h.id) || relicAt(h.id)) continue; // villages and weapon hexes
      story.hex = h.id;
      story.captured = [hexNeighbors(h.id)[0].id];
      buildHexWorld(h.id);
      // in the lair the way out is the prince's death, and he has to have found his place
      const P = story.venture && story.venture.prince,
        c = P ? P.pair.length === 2 && props.find(p => p.type === 'chest') : story.mainChest;
      if (!c || ![1, -1, MW, -MW].some(d => hexReach[c.y * MW + c.x + d])) bad.push(h.id);
      if (worldRivers().has(h.id) && map.filter(t => t === 11).length < 100) dry.push(h.id);
    }
    // a river leaves each hex by an edge its neighbour shares
    const flows = worldRivers(),
      torn = [...flows].filter(([id, edges]) =>
        edges.some(i => {
          const n = hexAcross(HEXES.get(id), i);
          return !n || (n.t !== '~' && !(flows.get(n.id) || []).includes((i + 3) % 6));
        })
      );
    const river = { hexes: flows.size, torn: torn.length, dry };
    // the cursor finds each hex where the tilted map draws it
    const L = worldMapLayout(),
      cursor = [mouse.sx, mouse.sy],
      missed = [...HEXES.values()].filter(h => {
        const p = hexCenter(h);
        mouse.sx = L.x + p.x * L.s;
        mouse.sy = L.y + p.y * L.s * HEX_TILT;
        return h.t !== '~' && hoveredHex(L) !== h;
      }).length;
    [mouse.sx, mouse.sy] = cursor;
    const lairWins = captureHex([...HEXES.values()].find(h => h.t === 'L').id) && story.won;
    story = keep;
    depth = 0;
    enterFloor();
    return {
      legal,
      held,
      savedVisits: saved && saved.story.completed,
      firstCaptured: first,
      hexEvent,
      world,
      dead,
      back,
      block,
      savedHexes: after && after.story.captured.length,
      pending: after && after.story.pending,
      bad,
      river,
      missed,
      lairWins,
    };
  });
  check(
    st4.legal && st4.savedVisits === 1 && st4.firstCaptured && st4.hexEvent && st4.world.over && st4.world.size > 60,
    "venture 2 goes to a hex next to a captured one, runs only that hex's event and builds an open terrain map " +
      JSON.stringify(st4)
  );
  check(
    st4.world.foes > 5 && st4.world.chest && st4.world.reach && !st4.bad.length && st4.lairWins,
    'every hex on the world map builds with a reachable main chest, and capturing the lair wins'
  );
  check(st4.missed === 0, 'the cursor picks every land hex on the tilted world map');
  check(
    st4.river.hexes > 3 && !st4.river.torn && !st4.river.dry.length,
    'rivers cross hex edges without a break, and river hexes have water on their own maps ' + JSON.stringify(st4.river)
  );
  check(
    st4.dead === 'dead' &&
      st4.back.state === 'play' &&
      st4.back.depth === 0 &&
      st4.back.visits === 1 &&
      st4.back.captured === st4.held &&
      st4.back.coins === 77 &&
      st4.back.party === 2 &&
      st4.back.cid === 'ranger' &&
      st4.back.weapon === 'shortbow' &&
      st4.back.burned &&
      !st4.back.done,
    'your character dying on a venture, with a companion still standing, goes back to the last save: class, gear, coins, party and burned village'
  );
  check(
    st4.block && st4.savedHexes === st4.held + 1 && st4.pending === null,
    'finishing a venture captures the hex and saves'
  );
  await sPage.reload({ waitUntil: 'networkidle' });
  await sPage.click('#play');
  await sPage.click('#modes button[data-mode="story"]');
  const resumeText = await sPage.locator('#resume').textContent();
  // export, refuse a bad file, then import over a changed save after asking
  const [saveFile] = await Promise.all([sPage.waitForEvent('download'), sPage.click('#saveExport')]);
  const savePath = path.join(os.tmpdir(), 'wt-smoke-save.json');
  await saveFile.saveAs(savePath);
  const input = sPage.locator('#saveInput');
  await input.setInputFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"v":1,"party":[]}'),
  });
  await sPage.waitForFunction(() => /not a campaign save/.test(document.getElementById('saveNote').textContent));
  await sPage.evaluate(() => {
    const s = campaignSave();
    s.coins = 1;
    s.story.captured.length = 1;
    storeCampaign(s);
  });
  const exported = JSON.parse(fs.readFileSync(savePath, 'utf8'));
  await input.setInputFiles(savePath);
  await sPage.waitForFunction(() => document.getElementById('saveImport').textContent === 'Replace save?');
  const before = await sPage.evaluate(() => campaignSave().coins);
  await sPage.click('#saveImport');
  const after = await sPage.evaluate(() => JSON.stringify(campaignSave()));
  check(
    /^whiskeytunnels-export-[\d-]+-venture-2\.json$/.test(saveFile.suggestedFilename()) &&
      exported.summary.length > 1 &&
      !!exported.browserStorage &&
      !exported.summary.couldNotRead &&
      before === 1 &&
      after === JSON.stringify(exported.campaignSave) &&
      (await sPage.locator('#resume').textContent()).includes('Continue · ' + (st4.held + 1) + ' hexes'),
    'a save exports to a readable file, a wrong file is refused, and importing asks before replacing and restores it exactly'
  );
  const saveGuard = await sPage.evaluate(() => {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    const base = parseCampaign(raw);
    const clone = o => JSON.parse(JSON.stringify(o));
    const big = clone(base);
    while (big.party.length <= 6) {
      const extra = clone(big.party[0]);
      extra.storyId = 'extra' + big.party.length;
      big.party.push(extra);
    }
    const badCoins = clone(base);
    badCoins.coins = 'nope';
    const badRes = clone(base);
    badRes.res = { wood: 'lots', iron: 0, seeds: 3 };
    return {
      roundTrip: !!base && JSON.stringify(campaignSave().story.map) === JSON.stringify(base.story.map),
      big: parseCampaign(JSON.stringify(big)) === null,
      coins: parseCampaign(JSON.stringify(badCoins)) === null,
      res: parseCampaign(JSON.stringify(badRes)) === null,
    };
  });
  check(
    saveGuard.roundTrip && saveGuard.big && saveGuard.coins && saveGuard.res,
    'campaign saves still parse after export, and oversized parties or bad coins and resources are refused ' +
      JSON.stringify(saveGuard)
  );
  await sPage.click('#go'); // first click only asks
  const asks = (await sPage.evaluate(() => window.__game.state)) === 'menu';
  await sPage.click('#resume');
  await sPage.waitForFunction(() => window.__game.state === 'play');
  const maps = await sPage.evaluate(() => {
    const same =
      JSON.stringify(campaignSave().story.map) === JSON.stringify(story.map) && HOME_HEX === story.captured[0];
    const bad = [],
      seen = new Set();
    let near = Infinity;
    for (let seed = 1; seed <= 300; seed++) {
      const rows = generateWorldMap(seed * 9973);
      seen.add(rows.join('|'));
      const land = [...HEXES.values()].filter(h => h.t !== '~'),
        lair = land.find(h => h.t === 'L'),
        steps = { [HOME_HEX]: 0 },
        q = [HOME_HEX];
      for (const id of q)
        for (const h of hexNeighbors(id))
          if (steps[h.id] === undefined) {
            steps[h.id] = steps[id] + 1;
            q.push(h.id);
          }
      const home = HEXES.get(HOME_HEX);
      const shore = home.c === 0 || (HEXES.get(home.c - 1 + ',' + home.r) || {}).t === '~';
      const all = 'pfdm'.split('').every(t => land.some(h => h.t === t));
      const right = lair && land.every(h => h === lair || h.c < lair.c);
      if (!right || !shore || !all || q.length !== land.length || land.length < 85) bad.push(seed);
      else near = Math.min(near, steps[lair.id]);
    }
    setWorldMap(story.map);
    return { same, bad, different: seen.size, near };
  });
  check(
    maps.same && !maps.bad.length && maps.different === 300 && maps.near >= 14,
    'every campaign draws its own world map (300 tried): home on the shore, lair farthest right, all land reachable, all biomes present; a save keeps its map ' +
      JSON.stringify(maps)
  );
  const st5 = await sPage.evaluate(() => ({
    hexes: story.captured.length,
    done: story.completed,
    name: ctrl.name,
    cid: ctrl.cid,
    burned: story.burned,
    names: party.map(m => m.name).join(),
  }));
  check(
    resumeText.includes(st4.held + 1 + ' hexes') &&
      asks &&
      st5.hexes === st4.held + 1 &&
      st5.done === 2 &&
      st5.name === 'Smoke' &&
      st5.cid === 'ranger' &&
      st5.burned &&
      st5.names === 'Smoke,Venor',
    'after a reload Continue restores the campaign, and New campaign asks before replacing the save ' +
      JSON.stringify(st5)
  );
  await sPage.close();
};
