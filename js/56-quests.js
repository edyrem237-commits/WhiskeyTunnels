// The quest list (J): what there is to do in the campaign, the one you are tracking under the venture panel, and a
// marker to it. Quests are read from the state of the run, so nothing but the tracked id (story.tracked) is saved.
// Titles and descriptions: `quests` in data/story.json.
const QUESTS = STORY.quests || {};
const QUEST_CATS = [
  ['venture', 'VENTURE'],
  ['main', 'STORY'],
  ['village', 'VILLAGE'],
];

/** A quest as listed: where it is shown, what to do now, and a spot on the current map (or null). */
function quest(id, cat, goal, at = null, title = '') {
  const t = QUESTS[id.split(':')[0]] || {};
  return { id, cat, title: title || t.title || id, text: t.text || '', goal, at };
}
const spot = o => (o ? { x: o.x, y: o.y } : null);

/** Where this venture's next step is. */
function ventureSpot() {
  const o = story.venture;
  if (o?.opening && !o.aftermath && !o.reunited) {
    if (!o.got) return spot(o.watch?.on ? o : o.watch);
    // then out the back of the camp, and round to Venor
    if (o.centre && Math.max(Math.abs(ctrl.x - o.centre.x), Math.abs(ctrl.y - o.centre.y)) < 8) return spot(o.back);
    return spot(party.find(m => m.storyId === 'venor' && m.hp > 0) || story.exitBlock || o);
  }
  if (story.exitBlock) return spot(story.exitBlock);
  const v = story.venture;
  if (!v || v.type === 'chest') return spot(story.mainChest);
  if (v.done) return null;
  if (v.type === 'escort') return spot(v.cart);
  if (v.type === 'refugees' && v.following) return spot(v.home);
  if (v.type === 'repair') return spot(v.posts.find(p => !p.done));
  return spot(v);
}
function ventureStep() {
  if (story.venture?.opening) return relicGoalText();
  if (story.exitBlock) return 'Step into the block to go home';
  return ventureGoalText() || 'Take the chest at the end of the trail';
}

function questList() {
  if (!story) return [];
  const L = [],
    home = depth === 0 && !interior,
    gateSpot = home && story.gate ? { x: story.gate.x, y: story.gate.y + 1 } : null,
    first = story.opening ? !story.opening.hex : story.completed < 1 || party.some(m => m.classless);
  if (first) {
    const goal = story.opening
      ? depth === 0
        ? 'Press ' + keyName(KB.interact) + ' at the north gate and set out with Venor'
        : ventureStep()
      : depth === 0
        ? 'Press ' + keyName(KB.interact) + ' at the north gate and choose a weapon site'
        : ventureStep();
    const v = story.venture,
      regroup = depth > 0 && v?.opening && v.got && !v.reunited && !v.aftermath;
    const at = depth === 0 ? gateSpot : ventureSpot();
    L.push(regroup ? quest('regroup', 'main', goal, at, 'Regroup with Venor') : quest('first', 'main', goal, at));
  } else if (depth > 0 && story.venture && !story.away) {
    const title =
      (story.venture.prince ? 'Demon prince' : ventureName(story.venture.type)) + ' · ' + hexName(story.hex);
    L.push(quest('venture', 'venture', ventureStep(), ventureSpot(), title));
    const T = story.venture.teacher;
    if (T && !story.venture.taught) L.push(quest('teacher', 'venture', 'Speak with the teacher on the trail', spot(T)));
  }
  if (story.opening?.sword && !story.opening.lesson && home && openingBeatriceAvailable()) {
    L.push(
      quest(
        'mana',
        'village',
        'Talk to Beatrice to ask about using mana',
        spot(residents.find(o => o.id === 'nun' && !o.indoors) || churchDoor()),
        'Practice mana'
      )
    );
  }
  // nothing about teachers shows until you have met them all
  if (story.opening?.sword && storyPlayer()?.classless && sitesKnown() && allApprenticeshipTeachersMet()) {
    const goal = 'Press ' + keyName(KB.interact) + ' beside someone you learned from to talk about an apprenticeship';
    L.push(quest('apprentice', 'main', goal, gateSpot, 'Learn a trade'));
  }
  if (story.burned && !story.search) {
    const G = residentGroups().find(([id]) => id === 'survivors');
    L.push(quest('survivors', 'main', 'Speak with the people at the church', home && G ? spot(groupOrigin(G[1])) : null)); // prettier-ignore
  }
  if (searching()) {
    // places still holding someone; the count is of people (they are hidden in pairs)
    const missing = stillMissing(),
      total = searchPeople().length,
      found = total - missingCount();
    // only someone you have already heard is marked
    const heard = missing.map(p => searchSpots[p.id]).filter(s => s && s.heard);
    heard.sort((a, b) => Math.hypot(a.x - ctrl.x, a.y - ctrl.y) - Math.hypot(b.x - ctrl.x, b.y - ctrl.y));
    const church = home && !missing.length ? travelSpots()[0] : null;
    L.push(
      quest(
        'search',
        'main',
        missing.length
          ? 'Find those still missing (' + found + ' of ' + total + ' found)'
          : 'Call the meeting at the front of the church',
        home ? spot(missing.length ? heard[0] : church) : null
      )
    );
  }
  if (sitesKnown()) {
    const people = act1State().manpower,
      ready = short => (short && people ? ' (' + people + ' ready to help)' : short ? ' (find refugees, camps and waystations)' : ''); // prettier-ignore
    // the village you are in comes first
    for (const kind of SITE_IDS.slice().sort((a, b) => +(b === story.away) - +(a === story.away))) {
      const V = villageState(kind),
        C = ACT1.villages[kind],
        heard = act1State().learned.includes(kind);
      // a safe village still has something to tell: act 1 can't end until both elders have been asked
      if (secured(kind) && heard) continue;
      const here = story.away === kind,
        elder = here && !heard ? residents.find(o => o.id === C.elder) : null,
        // raiders only come once you have been away (buildSite)
        raid = V.defended ? '' : story.raid ? ', fight off the raid' : C.work.kind === 'dig' ? ', then hold the pass' : here ? ', then come back later to fight off a raid' : ', return and fight off a raid'; // prettier-ignore
      const goal = !heard
        ? here
          ? 'Ask the elder what they know'
          : 'Travel there on the world map and ask the elder what they know'
        : siteJobs(kind)
            .join(', ')
            .replace(/^./, c => c.toUpperCase()) +
          ready(V.guard < C.guard) +
          raid;
      L.push(quest('site:' + kind, 'main', goal, elder ? spot(elder) : gateSpot, C.name));
    }
    const lairGoal = lairShut()
      ? unheard().length
        ? 'Hear what the elders of both villages know (' + act1State().learned.length + ' of ' + SITE_IDS.length + ')'
        : 'Make both villages safe (' + SITE_IDS.filter(secured).length + ' of ' + SITE_IDS.length + ')'
      : 'Explore toward the lair on the far side of the world map';
    if (!story.won) L.push(quest('lair', 'main', lairGoal, gateSpot));
  }
  if (story.burned && !villageHeld()) {
    const left = [...SITES.values()].filter(b => !isRebuilt(b));
    if (left.length) {
      const near = home
        ? left.map(b => doorstep(b)).sort((a, b) => Math.hypot(a.x - ctrl.x, a.y - ctrl.y) - Math.hypot(b.x - ctrl.x, b.y - ctrl.y))[0] // prettier-ignore
        : null;
      const goal = 'Rebuild the village (' + (SITES.size - left.length) + ' of ' + SITES.size + ' buildings)';
      L.push(quest('rebuild', 'village', goal, spot(near)));
    }
  }
  const order = QUEST_CATS.map(c => c[0]);
  return L.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
}
/** The quest under the venture panel: your pick, or the first in the list until you pick one. '' means none. */
function trackedQuest(list = questList()) {
  if (!story || story.tracked === '') return null;
  return list.find(q => q.id === story.tracked) || list[0] || null;
}

// ---------- the list (a dialogue of kind 'quests', so time is frozen while it is open) ----------
function openQuests() {
  if (!story) return say(ctrl, 'Quests are part of the campaign', '#b8b0a0');
  freezeInput();
  skillsOpen = memOpen = false;
  const list = questList(),
    t = trackedQuest(list);
  dialogue = { kind: 'quests', sel: t ? t.id : list.length ? list[0].id : '' };
  sfx('ui_click');
}
function toggleTracked(q) {
  if (!q) return;
  const t = trackedQuest();
  story.tracked = t && t.id === q.id ? '' : q.id;
  sfx('ui_click');
  if (depth === 0) saveCampaign();
}
function questLayout(list) {
  const w = Math.min(860, VW - 32),
    h = Math.min(520, VH - 40),
    x = Math.round((VW - w) / 2),
    y = Math.round((VH - h) / 2),
    left = Math.round(w * 0.42);
  // rows under a heading for each kind of quest, squeezed when the screen is short
  const heads = new Set(list.map(q => q.cat)).size,
    rh = Math.min(42, (h - 110 - heads * 24) / Math.max(1, list.length));
  const rows = [],
    titles = [];
  let at = y + 70,
    cat = '';
  for (const q of list) {
    if (q.cat !== cat) {
      cat = q.cat;
      titles.push({ name: QUEST_CATS.find(c => c[0] === cat)[1], x: x + 22, y: at + 16 });
      at += 24;
    }
    rows.push({ q, x: x + 16, y: at, w: left - 16, h: rh - 4 });
    at += rh;
  }
  const rx = x + left + 24;
  return { x, y, w, h, rows, titles, rx, rw: x + w - 24 - rx, track: { x: x + w - 224, y: y + h - 66, w: 200, h: 42 } };
}
function questKey(k) {
  const list = questList(),
    i = Math.max(
      0,
      list.findIndex(q => q.id === dialogue.sel)
    ),
    n = list.length;
  if (k === 'escape' || k === KB.settings || k === KB.quests) dialogue = null;
  else if (!n) return true;
  else if (k === KB.up || k === 'arrowup') dialogue.sel = list[(i + n - 1) % n].id;
  else if (k === KB.down || k === 'arrowdown') dialogue.sel = list[(i + 1) % n].id;
  else if (k === KB.interact || k === 'enter' || k === ' ') toggleTracked(list[i]);
  return true;
}
function questClick() {
  const L = questLayout(questList()),
    row = L.rows.find(overRect);
  if (row) {
    dialogue.sel = row.q.id;
    sfx('ui_click');
  } else if (overRect(L.track)) toggleTracked((L.rows.find(r => r.q.id === dialogue.sel) || {}).q);
  else if (!overRect(L)) dialogue = null;
}
const questDistance = q => (q.at ? Math.round(Math.hypot(q.at.x - ctrl.x, q.at.y - ctrl.y)) + ' TILES' : '');
function drawQuests() {
  const list = questList(),
    L = questLayout(list),
    t = trackedQuest(list),
    cur = list.find(q => q.id === dialogue.sel) || list[0];
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(36);
  ctx.fillText('QUESTS', L.x + 22, L.y + 46);
  ctx.font = uiText(12, true);
  ctx.fillStyle = UI.muted;
  for (const h of L.titles) ctx.fillText(h.name, h.x, h.y);
  for (const r of L.rows) {
    const on = !!cur && r.q.id === cur.id;
    drawUiTile(r.x, r.y, r.w, r.h, { on });
    ctx.fillStyle = uiTileInk({ on });
    ctx.textAlign = 'left';
    ctx.font = uiDisplay(Math.min(20, Math.round(r.h * 0.55)));
    ctx.fillText((t && t.id === r.q.id ? '◆ ' : '') + r.q.title, r.x + 12, r.y + r.h / 2 + 6, r.w - 24);
  }
  if (cur) {
    ctx.fillStyle = UI.paper;
    ctx.font = uiDisplay(30);
    ctx.fillText(cur.title, L.rx, L.y + 96, L.rw);
    ctx.font = uiText(14);
    ctx.fillStyle = UI.muted;
    let y = L.y + 126;
    for (const line of wrapText(cur.text, L.rw)) ctx.fillText(line, L.rx, (y += 20) - 20);
    ctx.font = uiText(12, true);
    ctx.fillText('NOW', L.rx, (y += 24));
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(15, true);
    y += 4;
    for (const line of wrapText(cur.goal, L.rw)) ctx.fillText(line, L.rx, (y += 20));
    ctx.font = uiText(13);
    ctx.fillStyle = UI.muted;
    ctx.fillText(questDistance(cur), L.rx, y + 24);
    const on = overRect(L.track);
    drawUiTile(L.track.x, L.track.y, L.track.w, L.track.h, { on });
    ctx.fillStyle = uiTileInk({ on });
    ctx.textAlign = 'center';
    ctx.font = uiDisplay(19);
    ctx.fillText(t && t.id === cur.id ? 'STOP TRACKING' : 'TRACK', L.track.x + L.track.w / 2, L.track.y + 28);
  } else {
    ctx.fillStyle = UI.muted;
    ctx.font = uiText(14);
    ctx.fillText('Nothing to do right now.', L.rx, L.y + 96);
  }
  ctx.textAlign = 'left';
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  if (!touchOn) ctx.fillText(keyName(KB.interact) + ': TRACK   ·   ' + keyName(KB.quests) + ' OR ESC: CLOSE', L.x + 22, L.y + L.h - 16); // prettier-ignore
}

// ---------- on screen while you play ----------
/** Where the tracked quest's box ends, 0 while it is not shown. */
let questHudBottom = 0;
/** The tracked quest under the venture panel, and where to go. */
function drawQuestHud() {
  questHudBottom = 0;
  if (!story || !ctrl || state !== 'play' || dialogue) return;
  const q = trackedQuest();
  if (!q) return;
  const w = 280,
    x = VW - 12 - touchSafe.r - w,
    y = 90;
  ctx.font = uiText(13);
  const lines = wrapText(q.goal, w - 40),
    dist = questDistance(q),
    h = 38 + lines.length * 17 + (dist ? 18 : 0);
  questHudBottom = y + h;
  ctx.fillStyle = 'rgba(12,10,10,.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = UI.paper;
  ctx.fillRect(x, y, 3, h);
  ctx.textAlign = 'left';
  ctx.font = uiDisplay(19);
  ctx.fillText('◆ ' + q.title, x + 14, y + 23, w - 72);
  ctx.textAlign = 'right';
  ctx.font = uiText(12, true);
  ctx.fillStyle = UI.muted;
  if (!touchOn) ctx.fillText('[' + keyName(KB.quests) + ']', x + w - 10, y + 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e9e4d4';
  ctx.font = uiText(13);
  lines.forEach((line, i) => ctx.fillText(line, x + 26, y + 42 + i * 17));
  if (dist) {
    ctx.fillStyle = UI.muted;
    ctx.fillText(dist, x + 26, y + 42 + lines.length * 17);
  }
}
/** After the other edge pointers, so the quest's is never under one. */
function drawQuestPointer() {
  if (!story || !ctrl || state !== 'play' || dialogue) return;
  const q = trackedQuest();
  // near the armory you can see it for yourself
  const v = story.venture,
    inSight = v?.opening && !v.got && q?.at && Math.hypot(q.at.x - v.x, q.at.y - v.y) < 1 && dist(ctrl, v) < 12;
  if (q && q.at && !inSight) drawQuestMarker(q.at);
}
/** A diamond over the spot while it is in view, an arrow at the edge of the screen while it is not. */
function drawQuestMarker(at) {
  const s = toScreenZ(at.x, at.y, elevAt(Math.floor(at.x), Math.floor(at.y))),
    m = 60;
  if (!(s.x > m && s.x < VW - m && s.y > m && s.y < VH - m)) return drawEdgePointer(at.x, at.y, 'QUEST');
  if (Math.hypot(at.x - ctrl.x, at.y - ctrl.y) < 3) return;
  const y = s.y - 96 * ZS;
  ctx.beginPath();
  ctx.moveTo(s.x, y - 11);
  ctx.lineTo(s.x + 8, y);
  ctx.lineTo(s.x, y + 11);
  ctx.lineTo(s.x - 8, y);
  ctx.closePath();
  ctx.fillStyle = UI.paper;
  ctx.fill();
  ctx.strokeStyle = '#19191a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1;
}
