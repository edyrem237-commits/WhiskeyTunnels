// The class choice opens through conversations. The introductions are tracked privately in the campaign.
const TEACHERS = {
  ranger: {
    name: 'Venor',
    id: 'venor',
    ask: 'You used to ask me to take you along. Now you tell me what you saw. If it’s my trade you want, I’ll teach it properly.',
    offer: [
      'Venor, I want to learn to scout and fight at range. Can I learn from you?',
      'Yes. First lesson’s on the road. You can tell me what you saw after I tell you what you missed.',
    ],
  },
  cleric: {
    name: 'Beatrice',
    id: 'nun',
    ask: 'You keep checking on people after the fuss is over. That’s most of what I do. I could teach you the rest.',
    offer: [
      'Beatrice, I want to learn to keep people on their feet. Will you teach me?',
      'I will. Bring the same patience you’d want someone to have with you.',
    ],
  },
  engineer: {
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
      'I want to learn what you do with the things people are afraid to face.',
      'Sit with me a while. Listen to what people say when they know you’ll stay to hear it.',
    ],
  },
  bard: {
    name: 'Wandering musician',
    id: 'wandering_musician',
    intro: [
      'Everyone’s feet hurt. When we set off again I’ll play, and they’ll walk in time.',
      'Does that help?',
      'A little. And when somebody stops, I hear it before I see it. Then we all wait.',
    ],
    offer: [
      'I want to learn to play so the people beside me can keep going.',
      'Good. You’ll play while I walk. If I stumble, you’re going too fast.',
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
      'I want to understand how you use and study magic. Will you show me?',
      'Bring me something you can already do once. We’ll start by finding out how to do it twice.',
    ],
  },
};
// Adding a class here moves the others in saved campaigns. The bard has one of the groups without a teacher instead.
const TRAIL_TEACHERS = ['knight', 'barbarian', 'darkpriest'];
/** The people you have to have met. Venor and Beatrice come with the story. */
const MET_ON_THE_ROAD = ['engineer', 'mage', ...TRAIL_TEACHERS].filter(classOn);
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
    if (id) byHex[id] = classOn(cid) ? cid : ''; // a class that is off leaves its group without a teacher
  });
  // some groups on the road have nobody to learn from, so a refugee group doesn't give a teacher away
  candidates.slice(0, 2).forEach((id, i) => (byHex[id] = i === 0 && classOn('bard') ? 'bard' : ''));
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
  return !!(story.opening?.teachers && MET_ON_THE_ROAD.every(cid => story.opening.teachers[cid]) && musicianMet());
}
/** Campaigns begun before the musician was on the road (no `musician` mark) don't have to have met them. */
function musicianMet() {
  const { musician, teachers } = story.opening;
  return !musician || !!teachers.bard || !Object.values(apprenticeshipHexes()).includes('bard');
}
function placeApprenticeshipTeachers() {
  if (!story.opening?.sword || !sitesKnown() || !storyPlayer()?.classless || depth === 0) return;
  const cid = story.away
    ? Object.keys(TEACHERS).find(k => TEACHERS[k].site === story.away)
    : apprenticeshipHexes()[story.hex];
  if (cid === undefined) return;
  const def = TEACHERS[cid];
  const home = party.find(m => m.storyId === 'player') || ctrl;
  const taken = () => [...party, ...residents];
  // freeNear reads ground level, so on high ground along a trail fall back to a tile the party can walk to
  const place = (x, y, reach) => {
    const free = freeNear(x, y, reach, taken());
    if (free || story.away) return free;
    for (let k = 0; k < 40; k++) {
      const s = hexSpot(x, y, 1, 6);
      if (s && !taken().some(o => Math.hypot(o.x - s[0] - 0.5, o.y - s[1] - 0.5) < 0.95))
        return { x: s[0] + 0.5, y: s[1] + 0.5 };
    }
    return null;
  };
  const stop = place(home.x + 4, home.y, 7);
  if (!stop) return;
  if (def) {
    const wears = cid === 'engineer' ? 'carpenter' : cid,
      teacher = makeResident({ id: def.id, name: def.name, wears }, 'apprenticeship', stop.x, stop.y);
    residents.push(cid === 'bard' ? Object.assign(teacher, { instrument: 'lute' }) : teacher);
  }
  if (!story.away) {
    for (let i = 1; i <= 2; i++) {
      const s = place(stop.x + i, stop.y, 4);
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
/** F beside a teacher. `companions`: also those walking with you, asked last so they don't get in the way of F. */
function apprenticeshipInteract(companions = false) {
  if (!story.opening?.sword || ctrl?.storyId !== 'player' || !ctrl.classless) return false;
  if (story.raid && ents.some(e => e.hp > 0)) return false;
  const cid = Object.keys(TEACHERS).find(
    k => teacherNearby(k) && (companions || !party.some(m => m.storyId === TEACHERS[k].id))
  );
  if (!cid) return false;
  const { id, intro } = TEACHERS[cid];
  const ready = allApprenticeshipTeachersMet();
  if (intro && !story.opening.teachers[cid]) {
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
  if (ready) offerApprenticeship(cid);
  else if (intro)
    openDialogue([
      openingLine('player', 'Will you be around later?'),
      openingLine(id, 'Ask for me here if you’re passing back through. Someone will know where I’ve gone.'),
    ]);
  else return false;
  return true;
}
function offerApprenticeship(cid) {
  const def = TEACHERS[cid];
  const deferred = story.opening.seen.includes('deferred/' + cid);
  const opening = deferred
    ? [
        openingLine('player', 'I’ve had time to think. Is the offer still open?'),
        openingLine(def.id, 'It is. Tell me what you want to learn.'),
      ]
    : [
        openingLine(
          def.id,
          def.ask ||
            'You asked good questions, and you waited for the answers. If you want to spend some time learning my trade, I can make time to teach you.'
        ),
      ];
  openDialogue(opening, () =>
    openChoice(
      def.name,
      'Apprentice as ' + CL[cid].name + '?',
      () =>
        openDialogue([openingLine('player', def.offer[0]), openingLine(def.id, def.offer[1])], () =>
          cid === 'engineer' ? chooseWorkshop(def) : apprentice(cid)
        ),
      () => {
        if (!deferred) story.opening.seen.push('deferred/' + cid);
        saveOpeningDialogue();
        openDialogue([
          openingLine('player', 'I want to think about what I’d spend that time learning.'),
          openingLine(def.id, 'Do. Come see me when you’ve decided.'),
        ]);
      }
    )
  );
}
/** The Dock carpenter teaches both sides of the trade: you pick which to follow. */
function chooseWorkshop(def) {
  openReplies(def.id, 'What do you want to learn?', [
    { text: 'Machines. (Engineer)', pick: () => apprentice('engineer') },
    { text: 'Runes that work alone. (Glyph Engineer)', pick: () => apprentice('engineer', 'glyph_engineer') },
    { text: 'Woodwork. (Carpenter)', pick: () => apprentice('engineer', 'carpenter') },
  ]);
}
function apprentice(cid, subclass = cid) {
  const old = storyPlayer();
  if (!old?.classless) return;
  const m = makeMember({ ...old, cid, subclass }, false);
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
  banner('APPRENTICESHIP · ' + m.c.name.toUpperCase(), '#f0ede4');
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
