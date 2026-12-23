// The search after the first venture: the church survivors move into the manor, four more people are still hidden in the
// village (under rubble or behind a door), and the church meeting you call ends the search. Whoever is still hidden
// then is gone for good; the player and Venor lead the village from there. People and numbers: `search` in
// data/story.json; the scenes are ordinary story events ('found' and 'meeting').
const SEARCH = STORY.search || { people: [], priorities: [] };

/** True while people are still to be found: from the first meeting with the survivors to the church meeting. */
const searching = () => !!(story && story.search && !story.search.over);
/** The burned village has no leaders yet: nobody sets out and nobody manages it until the meeting. */
const villageHeld = () => !!(story && story.burned && !(story.search && story.search.over));
const isFound = id => !!(story && story.search && story.search.found.includes(id));
const stillMissing = () => (searching() ? SEARCH.people.filter(p => !isFound(p.id)) : []);
/** For the meeting's two endings: it is over by the time they are picked. */
const stillMissingAfter = () => SEARCH.people.some(p => !isFound(p.id));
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
    story.search = { found: SEARCH.people.map(p => p.id), over: true, priority: 'none' };
    for (const ev of STORY.events || [])
      if (ev.id === 'search_starts' || ev.on === 'found' || ev.on === 'meeting') story.done[ev.id] = true;
  } else if (story.done.survivors_meet) startSearch();
}

// ---------- the hiding places ----------
DUNGEON_PROPS.survivor_rubble = {
  w: 1,
  d: 1,
  solid: false,
  boxes: [
    [0.05, 0.15, 0.95, 0.85, 0, 7, '#4a4540'],
    [0.14, 0.24, 0.6, 0.7, 7, 8, '#7d776b', 'stone'],
    [0.5, 0.4, 0.9, 0.74, 7, 6, '#5a554c', 'stone'],
    [0.02, 0.46, 0.98, 0.58, 15, 4, '#3a2c20', 'planks'],
    [0.28, 0.08, 0.4, 0.92, 13, 4, '#2b231e', 'planks'],
  ],
};
/** Where each hidden person is in the village as it stands: { id: { x, y, z, knockT, heard } }. */
let searchSpots = {};
/** Called once the village is built. */
function placeSearch() {
  searchSpots = {};
  if (!villageHeld()) return;
  for (const p of SEARCH.people) {
    if (isFound(p.id)) continue;
    let want = p.spot;
    if (p.building) {
      const b = (VILLAGE.buildings || []).find(q => q.x === p.building[0] && q.y === p.building[1]);
      if (!b || !ensurePrefab(b.id)) continue;
      want = [b.x + PREFABS[b.id].w / 2, b.y + PREFABS[b.id].d + 0.6];
    }
    const t = freeNear(want[0], want[1], 6);
    if (!t) continue;
    searchSpots[p.id] = { ...t, z: elevAt(Math.floor(t.x), Math.floor(t.y)), knockT: 0, heard: false };
    if (p.kind === 'rubble') addWreck('survivor_rubble', Math.floor(t.x), Math.floor(t.y));
  }
}
/** The hidden person m is close enough to dig out, or undefined. */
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
  story.search.found.push(p.id);
  delete searchSpots[p.id];
  digging = { id: '', t: 0 };
  dungeonDecor = dungeonDecor.filter(
    o => !(o.kind === 'survivor_rubble' && o.x === Math.floor(s.x) && o.y === Math.floor(s.y))
  );
  for (let k = 0; k < 12; k++)
    fx.push({ kind: 'puff', x: s.x - 0.6 + rnd() * 1.2, y: s.y - 0.6 + rnd() * 1.2, t: 0.6, c: '#8a7a63' });
  sfx('build_remove', s);
  placeResidents();
  banner(stillMissing().length ? 'FOUND · ' + stillMissing().length + ' STILL MISSING' : 'EVERYONE FOUND', '#7ee07e');
  storyTrigger('found', saveCampaign, p.id);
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
  dungeonDecor = dungeonDecor.filter(o => o.kind !== 'survivor_rubble');
  storyTrigger('meeting', saveCampaign);
}
function askMeeting() {
  const n = stillMissing().length;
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
  label(ctrl.x, ctrl.y, 74 * ZS, 'HOLD ' + F + (p.kind === 'rubble' ? 'DIG' : 'FORCE THE DOOR'), '#7fe3ff');
  const s = toScreenZ(ctrl.x, ctrl.y, ctrl.z),
    y = s.y - 66 * ZS;
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.fillRect(s.x - 40, y, 80, 7);
  ctx.fillStyle = '#7fe3ff';
  ctx.fillRect(s.x - 39, y + 1, 78 * done, 5);
}
