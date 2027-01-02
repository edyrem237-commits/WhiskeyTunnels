// Why you go and who you meet: the talk before a venture, on arrival and after it, the people standing on a hex
// (teacher, driver, captive) and the villagers who join the party later. Lines: `ventureTalk` in data/story.json.

const TALK = () => STORY.ventureTalk || {};
const inParty = id => party.some(m => m.storyId === id);

/** Count the scenes the game can select, regardless of campaign progress or active party. */
function ventureDialogueCount() {
  let n = 0;
  for (const types of Object.values(TALK().byCast || {}))
    for (const casts of Object.values(types)) for (const scenes of Object.values(casts)) n += scenes.length;
  return n;
}

function ventureCast() {
  const venor = inParty('venor'),
    beatrice = inParty('nun');
  return venor && beatrice ? 'both' : venor ? 'venor' : beatrice ? 'beatrice' : 'solo';
}

/** A scene belongs to one cast. Each exchange has its own lines. */
function playVentureCast(phase, key, casts, then) {
  const cast = ventureCast(),
    scenes = casts[cast] || [];
  if (!Array.isArray(story.ventureDialogueSeen)) story.ventureDialogueSeen = [];
  const stem = phase + '/' + key + '/' + cast + '/';
  const index = scenes.findIndex((_, i) => !story.ventureDialogueSeen.includes(stem + i));
  if (index < 0) return then && then();
  // A scene counts as heard once it finishes, so quitting halfway through doesn't use it up.
  const done = () => {
    story.ventureDialogueSeen.push(stem + index);
    saveVentureDialogueProgress();
    if (then) then();
  };
  openDialogue(scenes[index], done, ['story', 'ventureTalk', 'byCast', phase, key, cast, String(index)]);
}

/** The list of line lists for a moment, e.g. ('lead', 'escort'). */
const talkList = (phase, key) => (TALK()[phase] || {})[key] || [];
/**
 * Play one version of a moment, then Beatrice's aside if she travels with you, then `then`. Which version comes up
 * changes with the venture number and the hex, so neighbouring ventures don't repeat each other.
 */
function ventureTalk(phase, key, then) {
  if (!story || !campaignCanVenture()) return then && then();
  const casts = TALK().byCast?.[phase]?.[key];
  if (casts) return playVentureCast(phase, key, casts, then);
  // nobody speaks who isn't there: Venor or Beatrice may have fallen on the way
  const list = talkList(phase, key).filter(s =>
    s.every(l => !['venor', 'nun'].includes(l.speaker) || inParty(l.speaker))
  );
  if (!list.length) return then && then();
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
  if (!campaignCanVenture() || id === story.opening?.hex) return go();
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
  if (!at || v.type === 'rescue' || v.type === 'refugees') return;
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
  return {
    name: d.name || id,
    gender: d.gender,
    hair: d.hair || null,
    hairColor: d.hairColor || null,
    eyes: d.eyes || null,
    eyeColor: d.eyeColor || 'default',
    brows: d.brows || 'default',
    mouth: d.mouth || null,
    beard: d.beard || 'none',
    mustache: d.mustache || 'none',
    blemish: d.blemish || 'none',
    faceAcc: Array.isArray(d.faceAcc) ? d.faceAcc.slice(0, 3) : [],
    outfit: d.outfit || null,
  };
};
// Recruiting and joining are two steps. A recruit is one of yours but stays home (their saved self waits in
// `story.bench`) until you ask them to join the party, and can be asked to stay home again.
const MAX_PARTY = 6;
/** The `recruits` entry for someone you can recruit right now (`after`: only once that story event has played). */
const recruitable = id => {
  const R = (STORY.recruits || {})[id];
  return R && CL[R.class] && (!R.after || story.done[R.after]) ? R : null;
};
const recruited = id => !!(story.bench || {})[id] || inParty(id) || (story.fallen || []).some(m => m.storyId === id);
/** Level up someone who has fallen behind you. */
function catchUp(m) {
  const lv = clamp((storyPlayer() || m).level, 1, LV.maxLevel),
    from = m.level;
  if (lv <= from) return;
  m.level = lv;
  grantLevelPoints(m, from, lv);
  applyLevelGrowth(m, lv - from);
  gainLevelPerks(m, from, lv);
  autoSpendPoints(m);
}
/** A recruit who starts with a set list of spells (`spells`): the rest comes from scrolls, like the player. */
function setRecruitSpells(m, list) {
  m.known = {};
  m.discovered = {};
  m.slots = m.slots.map(() => null);
  m.mem = [];
  m.spell = null;
  for (const id of spellList(list)) {
    if (!SP[id]) continue;
    m.known[id] = true;
    slotSpell(m, id);
  }
}
/** An older save's recruit whose subclass has changed since (Beatrice, once a plain cleric). */
function updateSubclass(m) {
  const R = (STORY.recruits || {})[m.storyId];
  if (!R || !R.subclass) return;
  if (R.subclass === 'nun' && m.eq.weapon === 'morning_star') m.eq.weapon = 'tome';
  if (m.subclass === R.subclass) return;
  const base = CL[m.cid],
    alt = subclassProfile(m.cid, R.subclass);
  if (!alt) return;
  m.subclass = R.subclass;
  // numbers move by the difference, so levels and skills already bought are kept
  for (const [k, v] of Object.entries(alt)) {
    if (k === 'items') continue;
    m.c[k] = typeof v === 'number' && typeof base[k] === 'number' ? +(m.c[k] + v - base[k]).toFixed(3) : v;
  }
  m.mana = m.c.mana;
  if (alt.aiDist) m.rts.dist = alt.aiDist;
  if (m.c.clerical) {
    // the Nun has her own starters, and nobody keeps what was archived
    for (const id of Object.keys(m.known)) if (!SP[id] || SP[id].archived || !riteOpen(m.c, id)) delete m.known[id];
    m.slots = m.slots.map(id => (id && m.known[id] ? id : null));
    if (!m.known[m.spell]) m.spell = null;
    for (const id of startingSpells(m.c)) {
      m.known[id] = true;
      if (!m.slots.includes(id)) slotSpell(m, id);
    }
  }
  if (!R.spells) return;
  // drop the plain class's starters; keep anything learned from scrolls since
  const starters = startingSpells(base),
    learned = Object.keys(m.known).filter(id => !starters.includes(id) && SP[id]);
  setRecruitSpells(m, [R.spells, ...learned].join(', '));
}
/** Sign a villager up. They stay where they are. */
function recruit(id) {
  const R = (STORY.recruits || {})[id],
    d = residentDef(id);
  if (!R || !d || !CL[R.class] || !storyPlayer() || recruited(id)) return false;
  const m = makeMember(
    {
      cid: R.class,
      subclass: R.subclass || R.class,
      gender: d.gender,
      hair: d.hair,
      hairColor: d.hairColor,
      eyes: d.eyes || null,
      eyeColor: d.eyeColor || 'default',
      brows: d.brows || 'default',
      mouth: d.mouth || null,
      beard: d.beard || 'none',
      mustache: d.mustache || 'none',
      blemish: d.blemish || 'none',
      faceAcc: Array.isArray(d.faceAcc) ? d.faceAcc.slice(0, 3) : [],
    },
    true
  );
  Object.assign(m, recruitLook(id), { storyId: id });
  if (R.spells) setRecruitSpells(m, R.spells);
  else m.discovered = {};
  catchUp(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  (story.bench = story.bench || {})[id] = pickKeys(m, MEMBER_SAVED);
  return true;
}
/** Ask a recruit who is at home to come along. False when they can't. */
function askToJoin(id) {
  const saved = (story.bench || {})[id];
  if (!saved) return false;
  if (party.length + downed.length >= MAX_PARTY) {
    say(ctrl, 'Your party is full', '#8c8578', 1.4);
    sfx('ui_denied');
    return false;
  }
  const m = restoreMember(saved);
  delete story.bench[id];
  catchUp(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  const at = residents.find(o => o.id === id) || ctrl;
  Object.assign(m, { x: at.x, y: at.y, z: at.z });
  party.push(m);
  if (interior) residents = residents.filter(o => o.id !== id);
  else placeResidents();
  banner(m.name.toUpperCase() + ' JOINS THE PARTY', '#7ee07e');
  sfx('level_up');
  return true;
}
/** Send a recruit home from the party. Venor is not a recruit, so this never applies to him. */
function askToStay(id) {
  const m = party.find(o => o.storyId === id);
  if (!m || !(STORY.recruits || {})[id]) return false;
  if (ctrl === m) takeControl(storyPlayer());
  party = party.filter(o => o !== m);
  (story.bench = story.bench || {})[id] = pickKeys(m, MEMBER_SAVED);
  placeResidents();
  banner(m.name.toUpperCase() + ' STAYS HOME', '#f0ede4');
  sfx('ui_click');
  return true;
}
/** A story event that brings someone in (`join` in data/story.json): both steps at once. */
function joinParty(id) {
  recruit(id);
  askToJoin(id);
}
/** After talking to someone: offer to recruit them or, once recruited, to bring them along. */
function recruitOffer(o) {
  if (!storyPlayer() || !campaignCanVenture() || inParty(o.id)) return null;
  const home = !!(story.bench || {})[o.id],
    R = home ? (STORY.recruits || {})[o.id] : recruitable(o.id);
  if (!R) return null;
  const P = STORY.prompts || {},
    cls = subclassDisplayName(R.class, R.subclass || R.class),
    fill = t =>
      String(t)
        .replace('{name}', o.name)
        .replace('{class}', cls || CL[R.class].name);
  return () =>
    openChoice(
      o.name,
      fill(home ? P.join || 'Ask {name} to join the party?' : P.recruit || 'Recruit {name} ({class})?'),
      () => {
        if (home) askToJoin(o.id);
        else if (recruit(o.id)) {
          banner(o.name.toUpperCase() + ' RECRUITED', '#7ee07e');
          sfx('level_up');
        }
        saveCampaign();
      }
    );
}
/** The recruits, from the notice board or the tavern door: who comes with you and who stays home. */
function openCompany(sel = 0) {
  const rows = [];
  for (const id of Object.keys(STORY.recruits || {})) {
    if (!recruited(id)) continue;
    const m = party.find(o => o.storyId === id) || (story.bench || {})[id];
    if (!m) continue;
    const here = inParty(id);
    rows.push({
      id,
      title: m.name,
      text:
        subclassDisplayName(m.cid, m.subclass || m.cid) +
        ', level ' +
        m.level +
        (here ? '. In the party: pick to ask them to stay home.' : '. At home: pick to ask them to join.'),
      act: () => {
        if (here) askToStay(id);
        else askToJoin(id);
        saveCampaign();
        openCompany(rows.findIndex(r => r.id === id));
      },
    });
  }
  freezeInput();
  dialogue = {
    kind: 'board',
    rows,
    sel,
    title: 'Company',
    sub: 'Party ' + party.length + ' of ' + MAX_PARTY + '. Venor always comes along.',
    verb: 'PICK',
  };
}
