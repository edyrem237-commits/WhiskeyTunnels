// Why you go and who you meet: the talk before a venture, on arrival and after it, the people standing on a hex
// (teacher, driver, captive) and the villagers who join the party later. Lines: `ventureTalk` in data/story.json.

const TALK = () => STORY.ventureTalk || {};
const inParty = id => party.some(m => m.storyId === id);

/** The list of line lists for a moment, e.g. ('lead', 'escort'). */
const talkList = (phase, key) => (TALK()[phase] || {})[key] || [];
/**
 * Play one version of a moment, then Beatrice's aside if she travels with you, then `then`. Which version comes up
 * changes with the venture number and the hex, so neighbouring ventures don't repeat each other.
 */
function ventureTalk(phase, key, then) {
  const list = talkList(phase, key);
  if (!story || !list.length || party.some(m => m.classless)) return then && then();
  const h = HEXES.get(story.hex) || { c: 0, r: 0 },
    i = (story.visits + h.c + h.r) % list.length,
    aside = ((TALK().beatrice || {})[phase] || {})[key],
    after = () => {
      if (aside && inParty('nun')) openDialogue(aside, then, ['story', 'ventureTalk', 'beatrice', phase, key]);
      else if (then) then();
    };
  openDialogue(list[i], after, ['story', 'ventureTalk', phase, key, String(i)]);
}
/** Chosen a hex on the map: why you are going there, then go. */
function ventureLead(id, go) {
  if (party.some(m => m.classless)) return go();
  story.hex = id;
  const I = hexInfo(id),
    mark = I.type === 'rescue' ? null : I.mark;
  ventureTalk('lead', I.type, () => (mark ? ventureTalk('mark', mark, go) : go()));
}

// ---------- people on a hex ----------
const venturePerson = id => (TALK().people || []).find(p => p.id === id);
/** Stand one of the venture's people on the map; they are drawn like residents and can speak. */
function placePerson(id, x, y) {
  const def = venturePerson(id);
  if (!def) return null;
  const o = makeResident(def, 'venture', x, y);
  residents.push(o);
  return o;
}
/** Called by setupVenture: the driver, the captive and the teacher, where this hex has them. */
function placeVenturePeople(v, path) {
  if (v.type === 'escort') v.driver = placePerson('driver', v.cart.x - 1.2, v.cart.y);
  if (v.type === 'rescue') v.captive = placePerson('captive', v.x, v.y);
  if (v.mark !== 'teacher') return;
  const p = path[Math.floor(path.length * 0.35)];
  v.teacher = placePerson('teacher', p.x, p.y);
  // nobody holds a class in the middle of a fight
  ents = ents.filter(e => Math.hypot(e.x - p.x, e.y - p.y) > 9);
}
const nearTeacher = () => {
  const v = story && story.venture,
    t = v && v.teacher;
  return t && !v.taught && depth > 0 && story.overworld && Math.hypot(ctrl.x - t.x, ctrl.y - t.y) < 1.8 ? t : null;
};
/** F at the teacher: they talk, then the lesson. */
function teacherInteract() {
  const t = nearTeacher();
  if (!t) return false;
  const v = story.venture;
  t.face = Math.atan2(ctrl.y - t.y, ctrl.x - t.x);
  ventureTalk('meet', 'teacher', () => {
    v.taught = true;
    lesson();
  });
  return true;
}
/** The first time you come on what this venture is about, someone has something to say. */
function meetVenture(v) {
  if (v.met) return;
  const at = v.type === 'escort' ? v.cart : v.type === 'hunt' ? v.prey : v;
  if (!at || v.type === 'rescue') return;
  const d = Math.hypot(ctrl.x - at.x, ctrl.y - at.y);
  if (d > (v.type === 'hunt' ? 9 : v.type === 'escort' ? 3.5 : 6)) return;
  if (v.type === 'hunt' && !vis[Math.floor(at.y) * MW + Math.floor(at.x)]) return;
  if (v.type === 'escort' && ents.some(e => e.hp > 0 && Math.hypot(e.x - at.x, e.y - at.y) < 6)) return;
  v.met = true;
  ventureTalk('meet', v.type);
}

// ---------- villagers who join ----------
/** A villager's entry in `residents`, which holds their name and look. */
function residentDef(id) {
  for (const G of Object.values(STORY.residents || {})) for (const d of G.people || []) if (d.id === id) return d;
  return null;
}
const recruitLook = id => {
  const d = residentDef(id) || {};
  return { name: d.name || id, gender: d.gender, hair: d.hair || null, hairColor: d.hairColor || null };
};
/** Bring a villager into the party at your level (`recruits` in data/story.json). */
function joinParty(id) {
  const R = (STORY.recruits || {})[id],
    d = residentDef(id),
    me = storyPlayer();
  if (!R || !d || !CL[R.class] || !me || inParty(id)) return;
  const m = makeMember(
    { cid: R.class, subclass: R.subclass || R.class, gender: d.gender, hair: d.hair, hairColor: d.hairColor },
    true
  );
  m.name = d.name || id;
  m.storyId = id;
  const lv = clamp(me.level, 1, LV.maxLevel);
  m.level = lv;
  m.points = (lv - 1) * LV.pointsPerLevel;
  applyLevelGrowth(m, lv - 1);
  gainLevelPerks(m, 1, lv);
  autoSpendPoints(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  const at = residents.find(o => o.id === id);
  Object.assign(m, { x: (at || me).x, y: (at || me).y, z: (at || me).z });
  party.push(m);
  placeResidents();
  banner(m.name.toUpperCase() + ' JOINS THE PARTY', '#7ee07e');
  sfx('level_up');
}
