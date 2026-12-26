// The search after the first venture: the church survivors move into the manor, four more people are still hidden in the
// village, two to a place (under rubble or under jammed boards), and the church meeting you call ends the search. Whoever is still hidden
// then is gone for good; the player and Venor lead the village from there. People and numbers: `search` in
// data/story.json; the scenes are ordinary story events ('found' and 'meeting').
const SEARCH = STORY.search || { sites: [], priorities: [] };
const searchPeople = () => SEARCH.sites.flatMap(p => p.people);

/** True while people are still to be found: from the first meeting with the survivors to the church meeting. */
const searching = () => !!(story && story.search && !story.search.over);
/** The burned village has no leaders yet: nobody sets out and nobody manages it until the meeting. */
const villageHeld = () => !!(story && story.burned && !(story.search && story.search.over));
const isFound = id => !!(story && story.search && story.search.found.includes(id));
/** The hiding places with someone still in them. */
const stillMissing = () => (searching() ? SEARCH.sites.filter(p => !p.people.every(isFound)) : []);
const missingCount = () => (searching() ? searchPeople().filter(id => !isFound(id)).length : 0);
/** For the meeting's two endings: it is over by the time they are picked. */
const stillMissingAfter = () => searchPeople().some(id => !isFound(id));
/** "the mason and the record keeper": whoever was still hidden when the meeting began, for {missing} in its lines. */
function lostNames() {
  const names = searchPeople()
    .filter(id => !isFound(id))
    .map(id => 'the ' + (residentDef(id)?.name || id).toLowerCase());
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.join('');
}
/** The people of a residents group who are around: the hidden ones only once they have been found. */
const groupPeople = G => (G.found ? G.people.filter(p => isFound(p.id)) : G.people);
/** Where a group lives: the manor, once everyone has moved there. */
const groupOrigin = G => (story && story.search && G.manor ? G.manor : G);
/** Changes whenever someone should be standing somewhere else. */
const searchKey = () => (story && story.search ? story.search.found.length + 1 : 0);

function startSearch() {
  if (!story.search) story.search = { found: [], over: false };
}
/** Saves from before the search: past the second venture it is long over, and nobody is lost for it. */
function migrateSearch() {
  if (!story.burned || story.search) return;
  if (story.completed >= 2) {
    story.search = { found: searchPeople(), over: true, priority: 'none' };
    for (const ev of STORY.events || [])
      if (ev.id === 'search_starts' || ev.on === 'found' || ev.on === 'meeting') story.done[ev.id] = true;
  } else if (story.done.survivors_meet) startSearch();
}

// ---------- the hiding places ----------
/** Where each occupied hiding place is in the village as it stands: { site id: { x, y, z, knockT, bangAt, heard } }. */
let searchSpots = {};
/** Called once the village is built. */
function placeSearch() {
  searchSpots = {};
  if (!villageHeld()) return;
  for (const p of SEARCH.sites) {
    if (p.people.every(isFound)) continue;
    let want = p.spot;
    if (p.building) {
      const b = (VILLAGE.buildings || []).find(q => q.x === p.building[0] && q.y === p.building[1]);
      if (!b || !ensurePrefab(b.id)) continue;
      want = [b.x + PREFABS[b.id].w / 2, b.y + PREFABS[b.id].d + 0.6];
    }
    const t = freeNear(want[0], want[1], 6);
    if (!t) continue;
    searchSpots[p.id] = {
      ...t,
      z: elevAt(Math.floor(t.x), Math.floor(t.y)),
      kind: p.kind,
      knockT: 0,
      bangAt: -1e9,
      heard: false,
    };
  }
}
/** The occupied hiding place m is close enough to dig into, or undefined. */
function nearHidden(m) {
  if (!searching() || depth !== 0 || interior || !m) return undefined;
  return stillMissing().find(p => {
    const s = searchSpots[p.id];
    return s && Math.hypot(m.x - s.x, m.y - s.y) < 1.9;
  });
}
let digging = { id: '', t: 0 };
function rescue(p) {
  const s = searchSpots[p.id];
  for (const id of p.people) if (!isFound(id)) story.search.found.push(id);
  delete searchSpots[p.id];
  digging = { id: '', t: 0 };
  for (let k = 0; k < 18; k++)
    fx.push({ kind: 'puff', x: s.x - 0.8 + rnd() * 1.6, y: s.y - 0.8 + rnd() * 1.6, t: 0.6, c: '#8a7a63' });
  sfx('build_remove', s);
  placeResidents();
  banner(missingCount() ? 'FOUND TWO · ' + missingCount() + ' STILL MISSING' : 'EVERYONE FOUND', '#7ee07e');
  storyTrigger('found', saveCampaign, p.id);
}
// ---------- the banging ----------
/** When each of the three knocks in the `knock` sound lands, in seconds (data/sounds.json). */
const BANGS = [0, 0.26, 0.52];
const BANG_TIME = 0.22;
/** 0 to 1: how hard the hiding place is jumping right now. */
function bangPulse(s) {
  const t = (performance.now() - s.bangAt) / 1000;
  for (const at of BANGS) if (t >= at && t < at + BANG_TIME) return 1 - (t - at) / BANG_TIME;
  return 0;
}
/** Knocking from whoever is still hidden, and digging while the interact key is held. */
function updateSearch(dt) {
  if (!searching() || depth !== 0 || interior || !ctrl) return;
  const range = SEARCH.knockRange || 20;
  for (const p of stillMissing()) {
    const s = searchSpots[p.id];
    if (!s) continue;
    const d = Math.hypot(ctrl.x - s.x, ctrl.y - s.y);
    if (d > range) continue;
    s.knockT -= dt;
    if (s.knockT > 0) continue;
    s.knockT = SEARCH.knockEvery || 3.5;
    s.bangAt = performance.now();
    sfx('knock', s);
    if (!s.heard) {
      s.heard = true;
      const venor = party.find(m => m.storyId === 'venor' && m.hp > 0);
      if (venor) say(venor, 'Hold on. Hear that?', '#f0ede4', 2.4);
    }
  }
  const p = nearHidden(ctrl);
  if (p && keys[KB.interact]) {
    if (digging.id !== p.id) digging = { id: p.id, t: 0 };
    digging.t += dt;
    if (digging.t >= (SEARCH.digSeconds || 2.5)) rescue(p);
  } else digging = { id: '', t: 0 };
}

// ---------- drawing the hiding places ----------
/** Boxes of a hiding place, in tiles from its middle and pixels high: [x0, y0, x1, y1, z, height, colour]. */
const HIDE_BOXES = {
  rubble: [
    [-0.65, -0.5, 0.65, 0.5, 0, 9, '#4a4540'],
    [-0.5, -0.36, 0.1, 0.24, 9, 11, '#7d776b'],
    [0.05, -0.1, 0.55, 0.36, 9, 8, '#5a554c'],
    [-0.7, -0.02, 0.7, 0.14, 20, 5, '#3a2c20'],
    [-0.24, -0.58, -0.08, 0.58, 18, 5, '#2b231e'],
  ],
  // a hatch of jammed boards with a beam across it
  door: [
    [-0.62, -0.62, 0.62, 0.62, 0, 4, '#2b231e'],
    [-0.52, -0.52, -0.2, 0.52, 4, 4, '#6b4a2e'],
    [-0.16, -0.52, 0.16, 0.52, 4, 4, '#5b4128'],
    [0.2, -0.52, 0.52, 0.52, 4, 4, '#6b4a2e'],
    [-0.72, -0.14, 0.72, 0.12, 8, 7, '#3a2c20'],
  ],
};
/** Put the hiding places in this frame's draw list. */
function queueSearch() {
  if (!searching() || depth !== 0 || interior) return;
  for (const s of Object.values(searchSpots)) {
    const at = toScreen(s.x, s.y);
    if (at.x < -90 || at.x > VW + 90 || at.y < -60 || at.y > VH + 120) continue;
    if (seen[Math.floor(s.y) * MW + Math.floor(s.x)] || bangPulse(s)) dpush(s.x + s.y).hide = s;
  }
}
/** Every bang swells the heap or hatch and flashes it red. */
function drawHiding(s) {
  const pulse = bangPulse(s),
    k = 1 + 0.45 * pulse,
    mid = toScreenZ(s.x, s.y, s.z);
  ctx.save();
  ctx.globalAlpha = Math.max(pulse, fogA(visFade[Math.floor(s.y) * MW + Math.floor(s.x)]));
  ctx.translate(mid.x, mid.y);
  ctx.scale(k, k);
  ctx.translate(-mid.x, -mid.y);
  for (const [x0, y0, x1, y1, z, h, color] of HIDE_BOXES[s.kind] || HIDE_BOXES.rubble) {
    const c = pulse ? mixColor(color, '#ff2a1f', 0.75 * pulse) : color,
      corner = (x, y, up) => {
        const p = toScreenZ(s.x + x, s.y + y, s.z);
        return { x: p.x, y: p.y - (z + up) * ZS };
      };
    poly([corner(x0, y1, 0), corner(x1, y1, 0), corner(x1, y1, h), corner(x0, y1, h)], mixColor(c, '#000000', 0.25));
    poly([corner(x1, y0, 0), corner(x1, y1, 0), corner(x1, y1, h), corner(x1, y0, h)], mixColor(c, '#000000', 0.42));
    poly([corner(x0, y0, h), corner(x1, y0, h), corner(x1, y1, h), corner(x0, y1, h)], c);
  }
  ctx.restore();
}

// ---------- the screams and the marks on the map ----------
/** A wide, rough ring on the village picture: the whereabouts, not the spot. `at` maps tiles to the screen. */
function drawSearchArea(p, at, strength = 1) {
  const [x, y, r] = p.area,
    beat = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2,
      q = at(x + r * Math.cos(a), y + r * Math.sin(a));
    if (i) ctx.lineTo(q.x, q.y);
    else ctx.moveTo(q.x, q.y);
  }
  ctx.globalAlpha = strength * (0.2 + 0.18 * beat);
  ctx.fillStyle = '#e14b4b';
  ctx.fill();
  ctx.globalAlpha = strength;
  ctx.strokeStyle = '#ff6a5e';
  ctx.lineWidth = 3;
  ctx.stroke();
  const c = at(x, y);
  drawUiTag(c.x, c.y, p.name.toUpperCase(), { font: uiText(14, true), h: 24 });
  ctx.restore();
}
/** On the local map: everywhere a scream came from that still has someone in it. */
function drawSearchMarks(at) {
  if (!searching() || !story.done.search_starts) return;
  for (const p of stillMissing()) drawSearchArea(p, at);
}
const SCREAM_ZOOM = 1.1; // seconds from the party out to the whole village
/**
 * The dialogue cuts to the village from above, pulling back from the party, with the screamer's area marked.
 * Earlier screams in the same talk stay marked.
 */
function drawScreamMap() {
  const d = /** @type {any} */ (dialogue),
    lines = d.lines.slice(0, d.i + 1),
    first = lines.findIndex(l => l.area);
  if (d.areaFrom === undefined) d.areaFrom = performance.now();
  // the picture can only be painted from outdoors; indoors it was painted on the way here
  if (!interior) {
    startOverview();
    stepOverview(14);
  }
  if (first < 0 || !overview.c) return;
  const raw = clamp((performance.now() - d.areaFrom) / 1000 / SCREAM_ZOOM, 0, 1),
    e = raw * raw * (3 - 2 * raw),
    MH0 = VILLAGE.size[1],
    at = (x, y) => ({ x: ((x - y + MH0) * HW) / OV, y: ((x + y) * HH) / OV + OV_TOP }),
    far = fitZoom(),
    k = Math.exp(Math.log(far * 3) * (1 - e) + Math.log(far) * e),
    // indoors (the talk in the rain) the party is in the church
    home = interior ? (VILLAGE.buildings || []).find(q => q.id === INTERIORS[interior.id].building) : ctrl,
    from = at(home.x, home.y),
    cx = from.x + (overview.c.width / 2 - from.x) * e,
    cy = from.y + (overview.c.height / 2 - from.y) * e,
    // above the dialogue box
    on = p => ({ x: VW / 2 + (p.x - cx) * k, y: VH * 0.42 + (p.y - cy) * k });
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(0, 0, VW, VH);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  const o = on({ x: 0, y: 0 });
  ctx.drawImage(overview.c, o.x, o.y, overview.c.width * k, overview.c.height * k);
  ctx.restore();
  for (const l of lines) {
    const p = l.area && SEARCH.sites.find(q => q.id === l.area);
    if (p) drawSearchArea(p, (x, y) => on(at(x, y)), l === lines[lines.length - 1] ? e : 1);
  }
}

// ---------- the meeting ----------
/** Whether m stands where the meeting is called from: the front of the church, inside. */
function atMeeting(m) {
  if (!searching() || !interior || interior.preview || interior.id !== 'church' || !m) return false;
  const [x, y] = SEARCH.meetingSpot;
  return Math.hypot(m.x - x, m.y - y) < 2.5;
}
function holdMeeting() {
  story.search.over = true;
  searchSpots = {};
  storyTrigger('meeting', saveCampaign);
}
function askMeeting() {
  const n = missingCount();
  openChoice(
    'Call the meeting?',
    n
      ? n + (n === 1 ? ' person is' : ' people are') + ' still missing. If the meeting starts now, they will die.'
      : 'Everyone is accounted for. Start the meeting?',
    holdMeeting
  );
}
/** The first thing the new leaders decide. It can't be skipped. */
function openPriority() {
  freezeInput();
  dialogue = {
    kind: 'board',
    locked: true,
    title: 'What comes first?',
    sub: 'The village is yours to run now. Pick its first push.',
    verb: 'CHOOSE',
    sel: 0,
    rows: SEARCH.priorities.map(o => ({
      id: o.id,
      title: o.title,
      text: o.text,
      act: () => {
        story.search.priority = o.id;
        for (const [k, n] of Object.entries(o.res || {})) res[k] += n;
        for (const [k, n] of Object.entries(o.town || {})) if (story.town) story.town[k] += n;
        banner('VILLAGE MANAGEMENT UNLOCKED  [' + keyName(KB.manage) + ']', '#7ee07e');
        sfx('level_up');
        saveCampaign();
      },
    })),
  };
}

/** F: digging is held, so the press is only swallowed; at the front of the church it calls the meeting. */
function searchInteract() {
  if (nearHidden(ctrl)) return true;
  if (atMeeting(ctrl) && !nearResident(ctrl)) {
    askMeeting();
    return true;
  }
  return false;
}
/** Beatrice says where she last saw whoever is still missing. True when that took over the talk. */
function searchTalk(o) {
  const missing = stillMissing();
  if (o.id !== 'nun' || !missing.length) return false;
  openDialogue(
    missing.map(p => ({ speaker: 'nun', text: p.hint })),
    null
  );
  return true;
}
function drawSearchPrompts() {
  if (!searching() || depth !== 0 || dialogue || state !== 'play') return;
  const F = '[' + keyName(KB.interact) + '] ';
  if (atMeeting(ctrl) && !nearResident(ctrl)) label(ctrl.x, ctrl.y, 74 * ZS, F + 'CALL THE MEETING', '#7fe3ff');
  const p = nearHidden(ctrl);
  if (!p) return;
  const done = Math.min(1, digging.t / (SEARCH.digSeconds || 2.5));
  label(ctrl.x, ctrl.y, 74 * ZS, 'HOLD ' + F + (p.kind === 'rubble' ? 'DIG' : 'PRY IT OPEN'), '#7fe3ff');
  const s = toScreenZ(ctrl.x, ctrl.y, ctrl.z),
    y = s.y - 66 * ZS;
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.fillRect(s.x - 40, y, 80, 7);
  ctx.fillStyle = '#7fe3ff';
  ctx.fillRect(s.x - 39, y + 1, 78 * done, 5);
}
