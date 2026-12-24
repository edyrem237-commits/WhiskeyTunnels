// The class choice opens through conversations. The introductions are tracked privately in the campaign.
const TEACHERS = {
  ranger: {
    name: 'Venor',
    id: 'venor',
    intro: [
      'Stop here and listen. Can you tell which way the sound’s going?',
      'Away from us. I think.',
      'Then take another moment until you’re sure. We’ve got time while it’s the other thing doing the walking.',
    ],
    offer: [
      'Venor, I want to learn to scout and fight at range. Can I learn from you?',
      'Yes. First lesson’s on the road. You can tell me what you saw after I tell you what you missed.',
    ],
  },
  cleric: {
    name: 'Beatrice',
    id: 'nun',
    intro: [
      'Could you take the light end of this bundle?',
      'I can take it.',
      'Someone’s waiting for the cloth at the far bench. I’m glad you came through the door.',
    ],
    offer: [
      'Beatrice, I want to learn to keep people on their feet. Will you teach me?',
      'I will. Bring the same patience you’d want someone to have with you.',
    ],
  },
  carpenter: {
    name: 'Dock carpenter',
    id: 'dock_carpenter',
    site: 'dock',
    intro: [
      'Put your weight on that end, please. Tell me if you feel it shift.',
      'A little, when I lean left.',
      'That’s the joint. It’s good you said so before somebody came across with a full basket.',
    ],
    offer: [
      'I want to learn how to put things up that’ll hold. Can I work with you?',
      'Tomorrow morning. You can check the joint while I stand on it. After that we’ll trade places.',
    ],
  },
  knight: {
    name: 'Trail guard',
    id: 'trail_guard',
    intro: [
      'Let the slowest people through first. The rest of us have room to wait.',
      'I can hold the rear.',
      'Good. Tell me when the last person passes you. I’ll stand here until I hear it.',
    ],
    offer: [
      'I want to learn how you stand between trouble and the people behind you.',
      'Come practice with me. We’ll start with where you put your feet when you’re protecting someone else.',
    ],
  },
  barbarian: {
    name: 'Refugee hauler',
    id: 'refugee_hauler',
    intro: [
      'Wait. If you take that handle now, all the weight comes down on your wrist.',
      'How do you want me to lift it?',
      'Feet first. There. Lift when I do.',
    ],
    offer: [
      'I want to learn to put my strength where it counts.',
      'Good. Show me how you lift again. I’ll tell you when you’ve got it.',
    ],
  },
  darkpriest: {
    name: 'Refugee recordkeeper',
    id: 'refugee_recordkeeper',
    intro: [
      'Does anyone remember the name of the person who waited at the last turn?',
      'Are you keeping a record?',
      'Until we know where everyone is, yes. It’s easier to ask after somebody by name.',
    ],
    offer: [
      'I want to learn what you do for the people who don’t make it back.',
      'Start by remembering their names. The rest takes time and care.',
    ],
  },
  mage: {
    name: 'Traveling mapmaker',
    id: 'mountain_mapmaker',
    site: 'mountain',
    intro: [
      'Where were you standing when you saw the trail drop away?',
      'At the turn, where the ground goes pale.',
      'Here, then. That puts the steep bit farther south than I drew it. Someone with a cart will be glad you told me.',
    ],
    offer: [
      'I want to learn to work with mana. Would you teach me?',
      'Bring your own question. If we find an answer, we’ll start with what it lets you ask next.',
    ],
  },
};
const TRAIL_TEACHERS = ['knight', 'barbarian', 'darkpriest'];
let teacherHexCache = { key: '', byHex: {} };

function apprenticeshipHexes() {
  const key = story.seed + ':' + story.map.join('|');
  if (key === teacherHexCache.key) return teacherHexCache.byHex;
  const { dock, mountain } = siteHexes();
  const relics = new Set(Object.keys(relicHexes()));
  const fromDock = routeDistances(dock, relics),
    fromMountain = routeDistances(mountain, relics);
  const candidates = [...fromDock.keys()].filter(
    id => id !== dock && id !== mountain && id !== HOME_HEX && fromMountain.has(id)
  );
  const byHex = {};
  TRAIL_TEACHERS.forEach((cid, i) => {
    const target = (i + 1) / (TRAIL_TEACHERS.length + 1);
    const score = id => {
      const a = fromDock.get(id),
        b = fromMountain.get(id);
      return a + b + 2 * Math.abs(a / (a + b) - target);
    };
    candidates.sort((a, b) => score(a) - score(b));
    const id = candidates.shift();
    if (id) byHex[id] = cid;
  });
  teacherHexCache = { key, byHex };
  return byHex;
}
function revisitableTeacherHex(id) {
  return !!(
    story.opening?.sword &&
    sitesKnown() &&
    story.captured.includes(id) &&
    apprenticeshipHexes()[id] &&
    storyPlayer()?.classless
  );
}
function allApprenticeshipTeachersMet() {
  return !!(story.opening?.teachers && Object.keys(TEACHERS).every(cid => story.opening.teachers[cid]));
}
function placeApprenticeshipTeachers() {
  if (!story.opening?.sword || !sitesKnown() || !storyPlayer()?.classless || depth === 0) return;
  const cid = story.away
    ? Object.keys(TEACHERS).find(k => TEACHERS[k].site === story.away)
    : apprenticeshipHexes()[story.hex];
  if (!cid) return;
  const def = TEACHERS[cid];
  const home = party.find(m => m.storyId === 'player') || ctrl;
  const tile = !story.away && hexSpot(home.x, home.y, 3, 6);
  const t = tile
    ? freeNear(tile[0] + 0.5, tile[1] + 0.5, 0.8, [...party, ...residents])
    : freeNear(home.x + 4, home.y, 7, [...party, ...residents]);
  const stop = t || freeNear(home.x, home.y, 4, [...party, ...residents]);
  if (!stop) return;
  residents.push(makeResident({ id: def.id, name: def.name, wears: cid }, 'apprenticeship', stop.x, stop.y));
  if (!story.away) {
    for (let i = 1; i <= 2; i++) {
      const s = freeNear(stop.x + i, stop.y, 4, [...party, ...residents]);
      if (s)
        residents.push(
          makeResident({ id: 'teacher_refugee_' + i, name: 'Refugee' }, 'apprenticeship-refugees', s.x, s.y)
        );
    }
  }
}
function teacherNearby(cid) {
  const { id } = TEACHERS[cid];
  if (cid === 'cleric' && openingChurchNearby() && openingBeatriceAvailable()) return true;
  const person = party.find(m => m.storyId === id) || residents.find(o => o.id === id && !o.indoors);
  return person && dist(person, ctrl) < TALK_RANGE;
}
function apprenticeshipInteract() {
  if (!story.opening?.sword || ctrl?.storyId !== 'player' || !ctrl.classless) return false;
  if (story.raid && ents.some(e => e.hp > 0)) return false;
  const cid = Object.keys(TEACHERS).find(teacherNearby);
  if (!cid) return false;
  if (!story.opening.teachers[cid]) {
    const { id, intro } = TEACHERS[cid];
    openDialogue(
      intro.map((line, i) => openingLine(i === 1 ? 'player' : id, line)),
      () => {
        story.opening.teachers[cid] = true;
        saveOpeningDialogue();
        if (allApprenticeshipTeachersMet()) offerApprenticeship(cid);
      }
    );
    return true;
  }
  if (!allApprenticeshipTeachersMet()) return false;
  offerApprenticeship(cid);
  return true;
}
function offerApprenticeship(cid) {
  const def = TEACHERS[cid];
  openChoice(def.name, 'Apprentice as ' + CL[cid].name + '?', () => {
    openDialogue([openingLine('player', def.offer[0]), openingLine(def.id, def.offer[1])], () => apprentice(cid));
  });
}
function apprentice(cid) {
  const old = storyPlayer();
  if (!old?.classless) return;
  const m = makeMember({ ...old, cid, subclass: cid }, false);
  for (const k of ['x', 'y', 'z', 'face', 'look', 'dir', 'level', 'xp', 'name', 'storyId', 'inv', 'eq', 'hand'])
    m[k] = old[k];
  m.points = (m.level - 1) * LV.pointsPerLevel;
  applyLevelGrowth(m, m.level - 1);
  gainLevelPerks(m, 1, m.level);
  m.hp = Math.max(1, (old.hp / old.maxhp) * m.maxhp);
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  if (story.opening.lesson) teachChurchSpell(m, story.opening.lesson);
  party[party.indexOf(old)] = m;
  takeControl(m);
  banner('APPRENTICESHIP · ' + CL[cid].name.toUpperCase(), '#f0ede4');
  if (depth === 0) saveCampaign();
}

function drawApprenticeshipPrompt() {
  if (!story?.opening?.sword || depth === 0 || dialogue || !ctrl?.classless) return;
  const person = residents.find(o => o.group === 'apprenticeship' && dist(o, ctrl) < 4);
  if (!person) return;
  const name = person.name.toUpperCase();
  label(
    person.x,
    person.y,
    73 * ZS,
    dist(person, ctrl) < TALK_RANGE ? '[' + keyName(KB.interact) + '] ' + name : name,
    '#7fe3ff'
  );
}
