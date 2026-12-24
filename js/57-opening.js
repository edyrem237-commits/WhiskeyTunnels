// First venture progression. Campaigns already using the relic route keep that route.
const OPENING_SITES = {
  bow: {
    lead: [
      'You said there was a bow in the cave. I’d like to see if I can get near enough to tell.',
      'Then mind what lives in the cave. It has as much right to be there as the bow.',
      'Watch the way out as you go in. Every step you remember will be one less to guess at later.',
    ],
    smoke: [
      'There’s smoke above the cave now.',
      'I see it. Keep walking. We don’t know who’s still up there.',
      'Let’s get word to the village before anyone else goes that way.',
    ],
    report: 'People came from the tower road and the camp. Both burned. The paths up to them are closed.',
    reply: 'Then we tell anyone asking for the tome or the sword to stay clear.',
    revisit: [
      'This was where we saw the bow. I can barely make out the entrance.',
      'The ground’s loose where it burned. Look from here.',
      'We can come away knowing why we left.',
    ],
  },
  tome: {
    lead: [
      'I want to see the tome in that hut. A dagger can only take me so far.',
      'It’s a book. It won’t hurry. Go quietly enough to have time to read the cover.',
      'You can learn a great deal before you open a book. Pay attention to what’s around it first.',
    ],
    smoke: [
      'Smoke. Right where the tower was.',
      'The hut’s below that. Leave it. We’re still a long way from home.',
      'Whatever started it, people on the trail will need to be warned.',
    ],
    report:
      'Someone saw smoke over the cave. Then people came in from the camp road. Both places burned, and neither path is passable.',
    reply: 'We’ll have to leave the bow and the sword where they are.',
    revisit: [
      'That’s the threshold. I remember where the tome was.',
      'I remember the sound that sent us back. Come away from that wall.',
      'We can leave it here. Someone may still need us at home.',
    ],
  },
  sword: {
    lead: [
      'I’d put the sword to use straightaway. Let’s try the camp.',
      'They may have put it there because they use it, too. Watch the people before you watch the rack.',
      'The way you go in will decide how hard it is to get back out.',
    ],
    smoke: [
      'The smoke behind us is coming from the camp.',
      'It is. We’re going to find out where the smoke ahead is coming from.',
      'Remember where you saw it. We can tell the others when we get back.',
    ],
    report: 'The cave road and the track to the tower are closed. Both sites burned. Nobody here saw how it started.',
    reply: 'So there’s no going after the bow or the tome. I’ll pass the word.',
    revisit: [
      'That was the way into the room with the sword.',
      'It’s easier to see the opening now. Harder to trust anything over it.',
      'Stay on the clear ground. We’ve seen enough.',
    ],
  },
};
const OPENING_OUTCOMES = {
  unseen: [
    'They never saw us. I wish I had something to show for it.',
    'You got to the door unseen on your first try. The empty hands are a nuisance. What you learned will serve you.',
    'You paid attention. You can do that again, wherever we go next.',
  ],
  unseenCleared: [
    'Nobody raised an alarm. I checked the approach twice.',
    'You cleared it and kept it quiet. I’ll be disappointed about the weapon on my own time.',
    'You kept your head through it. Remember how that felt when we get home.',
  ],
  seen: [
    'I let them see me. There were still people between us and the weapon room.',
    'They saw you before you’d picked your way back. Remember where you stood when that happened. We’ll go over it once we’re clear.',
    'Watch the return trail. We can make the rest of the walk more carefully.',
  ],
  seenCleared: [
    'They saw me, but I got through the whole camp.',
    'I heard the alarm and thought I’d be hauling you out. By the time I got there, you’d cleared it. I didn’t see that coming.',
    'You held your ground. Save enough of that strength for the walk home.',
  ],
  earlyUnseen: [
    'I couldn’t see a good way in. I turned us back.',
    'You made a choice while you could still make it. We can look again.',
    'We have the trail back. Take that much with you.',
  ],
  earlySeen: [
    'They saw me before I could reach the weapon.',
    'Then remember where they first turned toward you. We got out early enough to do something with that.',
    'Take a breath when we’re clear. We can decide about going back from somewhere quiet.',
  ],
  earlyCleared: [
    'The way I came back was clear by then.',
    'I saw the camp when you were done. I hadn’t expected you to clear it.',
    'Then we have a little room to walk more slowly.',
  ],
};
/** Health and extraction lines, [player, Venor, Beatrice]. null: nobody says that one. */
const OPENING_HEALTH = {
  unhurt: ['I’m steady. Let’s keep going.', 'Good. Watch the next turn.', 'Keep a pace the rest of us can follow.'],
  wounded: [
    'I can walk. Give me a moment.',
    'Show me your side when we get clear. We can talk about the approach after that.',
    'Take shorter steps. I’ll keep the same pace.',
  ],
  recovered: [
    'I lost my feet back there. I’m up now.',
    'I saw you go down. Look at the ground in front of you for the next few steps. The rest can wait.',
    'Tell me straightaway if your legs start to go again.',
  ],
  carriedVenor: [
    'I can hear you.',
    'Good. Keep listening. I’ve got you. Whatever I was going to say about that approach can wait until you’re on your own feet.',
    'I’ll take the lead. Call if you need to stop.',
  ],
  carriedNun: [
    'Sorry. I thought I could make it.',
    'Save your breath. I’ll look ahead.',
    'You can save that breath for walking later. Right now I’ve got you.',
  ],
  carriedOther: [
    'I’m still here.',
    'Keep still a moment. They’ve got you. I’ll look where they’re walking.',
    'Tell us if the movement makes it worse. We can slow down.',
  ],
  venorWounded: ['Venor, let me take the lead.', 'All right. Call before you turn.', 'We’ll set a pace you can keep.'],
  nunWounded: [
    'Beatrice, can you keep walking?',
    'We’ll slow down. Tell me when you need a stop.',
    'I can walk. Stay close enough that I can ask for help if that changes.',
  ],
  venorRecovered: [
    'You went down. Can you stand?',
    'I can stand. Give me a second before you ask me to prove it.',
    'Take my arm if you need it.',
  ],
  nunRecovered: [
    'Can you hear me, Beatrice?',
    'Leave her room to get her feet under her.',
    'I can hear you. Give me a hand up.',
  ],
  venorCarried: ['I’ve got Venor. Keep the way clear.', null, 'I’ll walk ahead and warn you before the path narrows.'],
  nunCarried: ['I’ve got Beatrice. Keep the way clear.', 'I’ll go ahead. Tell me the moment you need a stop.', null],
  several: [
    'We can’t all carry someone and watch the trail. Who can still walk?',
    'Everyone who can walk answers. Then we go together.',
    'Start with the person closest to you. Call if you need another pair of hands.',
  ],
};
const OPENING_APPROACH = {
  bow: [
    'I can see the mouth of the cave.',
    'Then stop where you are and listen to it.',
    'Give your eyes a moment before you walk into the dark.',
  ],
  tome: [
    'That must be the hut. I can get there using the cover.',
    'Watch the last stretch. That’s where people start thinking they’ve already arrived.',
    'I’ll remember the way back from here.',
  ],
  sword: [
    'The camp’s just ahead. I’ll look for a way in.',
    'Look for a gap someone can walk through twice.',
    'Let’s find somewhere we can meet if we’re separated.',
  ],
};
const OPENING_CAST = ['player', 'venor', 'nun'];
const openingLine = (speaker, text) => ({ speaker, text });
const openingCastLines = (texts, able) =>
  OPENING_CAST.flatMap((id, i) => (texts[i] && able.has(id) ? [openingLine(id, texts[i])] : []));
const openingAble = () => new Set(party.filter(m => m.hp > 0).map(m => m.storyId));
const campaignCanVenture = () => {
  const player = storyPlayer();
  if (story?.opening && (!player || player.classless)) return !!story.opening.sword;
  return !party.some(m => m.classless);
};

function openingScene(id, lines, then) {
  const seen = story.opening.seen;
  if (seen.includes(id) || !lines.length) return then?.();
  openDialogue(lines, () => {
    seen.push(id);
    if (depth > 0) saveOpeningDialogue();
    then?.();
  });
}
function saveOpeningDialogue() {
  if (depth === 0) return saveCampaign();
  if (sandbox) return;
  const saved = campaignSave();
  if (!saved?.story.opening || saved.story.seed !== story.seed) return;
  try {
    saved.story.opening.seen = story.opening.seen;
    saved.story.opening.teachers = story.opening.teachers;
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(saved));
  } catch {
    banner('COULD NOT SAVE DIALOGUE PROGRESS', '#e14b4b');
  }
}
function openingOnArrival() {
  const v = story.venture;
  // A retry on the same trail skips its briefing. Another trail has its own information.
  openingScene(
    (v.aftermath ? 'revisit/' : 'brief/') + v.relic,
    openingCastLines(OPENING_SITES[v.relic][v.aftermath ? 'revisit' : 'lead'], openingAble())
  );
}
function openingExitText() {
  const v = story.venture;
  if (v.aftermath) return 'Return to the village?';
  if (v.interrupted) return 'Follow the trail home and warn the village?';
  return 'Return without reaching the weapon room? You can try again.';
}
function openingGoalText(v, name) {
  if (v.aftermath) return 'Return to the village along the trail';
  if (v.interrupted) return 'Fire toward home. Leave the weapon and return to the trail head';
  return (v.ran ? 'Spotted. ' : '') + 'Reach the room with the ' + name + '  ·  ' + keyName(KB.slide) + ': crouch';
}
function interruptOpening() {
  const v = story.venture;
  if (!v?.opening || v.interrupted || v.aftermath) return !!v?.opening;
  v.interrupted = true;
  for (const p of story.pedestals) p.taken = true;
  banner('DISTANT THUNDER · SMOKE TOWARD HOME', '#f2b28b');
  sfx('amb_rumble', ctrl);
  const able = openingAble(),
    venor = able.has('venor'),
    nun = able.has('nun'),
    me = able.has('player');
  const lines = [];
  const say_ = (id, text) => able.has(id) && lines.push(openingLine(id, text));
  if (venor || nun) say_('player', 'Is that toward the village?');
  else say_('player', 'That’s the way home. I need to get back while the road is clear.');
  say_('venor', 'Yes. How far the fire’s gone, I can’t tell. We’re going back.');
  say_('nun', 'They’ll be able to hear it from the church. Let’s get back while we can see the road.');
  if (me) say_('player', 'The ' + v.relic + ' is right there.');
  if (venor) say_('venor', 'Leave it. We need the time more.');
  else if (nun) say_('nun', 'Leave it here. We know where we’re needed.');
  else say_('player', 'I can see it. I’m leaving it.');
  openingScene('interruption', lines);
  return true;
}
function updateOpening(v) {
  if (!v.interrupted && !v.aftermath && ctrl.hp > 0) {
    const distance = dist(ctrl, v);
    if (distance < 1.55) return interruptOpening();
    if (!v.ran && distance < 9) {
      openingScene('approach/' + v.relic, openingCastLines(OPENING_APPROACH[v.relic], openingAble()));
    }
  }
  if (!v.interrupted || !spectating()) return;
  // Venor is normally not playable. He can extract the player once he reaches them.
  const carrier = party.find(m => m.hp > 0 && dist(m, ctrl) < DOWN.reach);
  if (carrier) finishStoryDungeon();
}
function openingExtraction(v) {
  const able = openingAble();
  const bodies = new Map(downed.map(d => [d.m.storyId, d.m]));
  const standing = party.filter(m => m.hp > 0);
  const carriers = new Map();
  for (const [id, body] of bodies) {
    const candidates = standing.filter(m => ![...carriers.values()].includes(m));
    const carrier = candidates.sort((a, b) => dist(a, body) - dist(b, body))[0];
    if (carrier) carriers.set(id, carrier);
  }
  const lines = [];
  const speakers = new Set(able);
  const playerCarrier = carriers.get('player');
  if (playerCarrier) speakers.add('player'); // carried, but can still answer
  const add = row => {
    for (const l of openingCastLines(OPENING_HEALTH[row], speakers))
      if (!lines.some(x => x.speaker === l.speaker && x.text === l.text)) lines.push(l);
  };
  const me = storyPlayer();
  const hurt = m => m.hp < m.maxhp * 0.75;
  if (playerCarrier) {
    const id = playerCarrier.storyId;
    add(id === 'venor' ? 'carriedVenor' : id === 'nun' ? 'carriedNun' : 'carriedOther');
  } else if (me && me.hp > 0) add(v.wentDown?.has('player') ? 'recovered' : hurt(me) ? 'wounded' : 'unhurt');
  for (const id of ['venor', 'nun']) {
    const m = standing.find(o => o.storyId === id);
    if (carriers.has(id)) add(id + 'Carried');
    else if (m && v.wentDown?.has(id)) add(id + 'Recovered');
    else if (m && hurt(m)) add(id + 'Wounded');
  }
  if (bodies.size > 1) add('several');
  const lenient = !!playerCarrier || !!(me && hurt(me));
  return { able, lines, lenient, carrier: playerCarrier?.storyId };
}
function finishOpeningTrip(v, then) {
  if (v.aftermath) return then();
  const { able, lines: extraction, carrier } = v.extraction;
  const cleared = v.initialEnemies.every(e => e.hp <= 0);
  const outcome = v.interrupted
    ? (v.ran ? 'seen' : 'unseen') + (cleared ? 'Cleared' : '')
    : v.ran
      ? 'earlySeen'
      : 'earlyUnseen';
  const lines = openingCastLines(OPENING_OUTCOMES[outcome], able);
  if (!v.interrupted) {
    const injuries = () => openingScene('earlyInjury/' + extraction.map(l => l.text).join('|'), extraction, then);
    return openingScene(outcome, lines, () => {
      if (cleared) openingScene('earlyCleared', openingCastLines(OPENING_OUTCOMES.earlyCleared, able), injuries);
      else injuries();
    });
  }
  const smoke = openingCastLines(OPENING_SITES[v.relic].smoke, able);
  if (!smoke.length && carrier)
    smoke.push(openingLine(carrier, 'Smoke’s coming from the place we just left. Keep moving.'));
  openingScene('debrief', [...lines, ...extraction], () => {
    for (const inst of worldPrefabs) {
      if (Math.hypot(inst.x - v.x, inst.y - v.y) < 9) burnPrefab(inst, 0.2);
    }
    v.departureSmoke = true;
    banner('SMOKE RISING BEHIND YOU', '#f2b28b');
    openingScene('smoke', smoke, then);
  });
}

const churchDoor = () => travelSpots().find(p => p.id === 'church');
const openingChurchNearby = () => {
  if (depth !== 0 || !ctrl || ctrl.storyId !== 'player') return false;
  if (interior) return interior.id === 'church' && !interior.preview && !atMeeting(ctrl);
  const door = churchDoor();
  return door && dist(ctrl, door) < 3;
};
function openingBeatriceAvailable() {
  return inParty('nun') || residents.some(o => o.id === 'nun');
}
/** The refugees at the church can help once you have met them. */
const refugeesMet = () => !!(story.opening.sword || story.done.survivors_meet);
function drawChurchOpeningPrompt() {
  if (!story?.opening?.hex || !refugeesMet() || dialogue || !openingChurchNearby()) return;
  let text = '';
  if (!story.opening.sword) text = 'SPEAK WITH THE REFUGEES';
  else if (!story.opening.lesson && openingBeatriceAvailable()) text = 'ASK BEATRICE';
  if (!text) return;
  const p = interior ? ctrl : churchDoor();
  label(p.x, p.y, 86 * ZS, '[' + keyName(KB.interact) + '] ' + text, '#7fe3ff');
}
function giveChurchSword() {
  const m = storyPlayer();
  const old = m.eq.weapon;
  if (old && old !== 'iron_sword' && m.eq.secondary && !autoPlace(m, old)) {
    say(m, 'Make space in your pack for your current weapon.', '#f0ede4');
    return;
  }
  if (old && old !== 'iron_sword' && !m.eq.secondary) m.eq.secondary = old;
  m.eq.weapon = 'iron_sword';
  m.hand = 'weapon';
  story.opening.sword = true;
  banner('IRON SWORD EQUIPPED', '#f0ede4');
  saveCampaign();
}
function churchSword() {
  const site = OPENING_SITES[relicHexes()[story.opening.hex]];
  const who = new Set(party.map(m => m.storyId));
  const refugee = text => openingLine('Church refugee', text);
  const has = (id, text) => (who.has(id) ? [openingLine(id, text)] : []);
  openingScene(
    'churchSword',
    [
      refugee(site.report),
      openingLine('player', site.reply),
      ...has('venor', 'Three sites gone. That’s what we know. Keep it to that when you tell people.'),
      ...has('nun', 'I’ll repeat the warning at the church. Someone will try those roads if they haven’t heard.'),
      openingLine(
        'player',
        'I need something longer than a dagger. If someone sees me coming, I’d like to reach them before they reach me.'
      ),
      refugee('There’s a sword under the bench. It’s plain, but the edge is good. Take it.'),
      ...has('venor', 'We went all that way, and there was a sword under the bench.'),
      ...(who.has('venor') ? [refugee('You didn’t ask.')] : []),
      ...has('nun', 'Try the grip before you go. Bring it back for sharpening when you need to.'),
      openingLine('player', 'It fits. Thank you.'),
    ],
    giveChurchSword
  );
}

const CHURCH_LESSONS = [
  [
    'firebolt',
    'Fire. Something small enough to aim.',
    'Clear the space in front of you. Breathe, and keep it where your eyes are.',
    'That was a Firebolt. Let your hands settle before you try another one.',
  ],
  [
    'water',
    'Water. I want to see if I can make it move.',
    'Keep your hand open. Start with a little, and show it where to go.',
    'You did it. Keep the motion small until you can call it twice the same way.',
  ],
  [
    'air',
    'Air. I’d like to try a gust.',
    'Put both feet down first. Feel which way you want the air to pass.',
    'You moved it where you meant to. Try once more when you’ve caught your breath.',
  ],
  [
    'earth',
    'Earth. I want to try moving a stone.',
    'Choose a small one. Give it somewhere safe to land before you lift it.',
    'That’s enough weight for today. Remember what your hands were doing before it moved.',
  ],
];
function practiceMana(m, index) {
  const [spell, request, practice, learned] = CHURCH_LESSONS[index];
  openDialogue([openingLine('player', request), openingLine('nun', practice)], () => {
    const d = (dialogue = { kind: 'practice', started: performance.now() });
    setTimeout(() => {
      if (dialogue !== d) return;
      teachChurchSpell(m, spell);
      story.opening.lesson = spell;
      openDialogue(
        [
          openingLine('nun', learned),
          openingLine('player', 'It worked. Can I do it again?'),
          openingLine(
            'nun',
            'Once more, slowly. You’ll learn more from remembering that first try than from rushing through a dozen more.'
          ),
        ],
        saveCampaign
      );
    }, 1350);
  });
}
function teachChurchSpell(m, spell) {
  m.c.spells = true;
  m.c.mana = Math.max(m.c.mana, 24);
  m.mana = m.c.mana;
  m.known[spell] = true;
  slotSpell(m, spell);
  m.spell = spell;
}
function chooseChurchElement(m, index = 0) {
  const names = ['FIRE', 'WATER', 'AIR', 'EARTH'];
  openChoice(
    'Practice mana',
    'Try ' + names[index].toLowerCase() + '?',
    () => practiceMana(m, index),
    () => {
      if (index < names.length - 1) return chooseChurchElement(m, index + 1);
      if (!story.opening.seen.includes('lessonLater')) story.opening.seen.push('lessonLater');
      saveCampaign();
      openDialogue([
        openingLine('player', 'I’d like a little time to think.'),
        openingLine('nun', 'Take it. Ask me again when you’re ready.'),
      ]);
    }
  );
  dialogue.labels = [names[index], index < names.length - 1 ? 'NEXT' : 'LATER'];
  dialogue.cancelChoice = true;
}
function openingInteract() {
  if (!story.opening?.hex || !refugeesMet() || !openingChurchNearby()) return false;
  if (!story.opening.sword) {
    churchSword();
    return true;
  }
  if (story.opening.lesson || !openingBeatriceAvailable()) return false;
  // after "later", F at the door goes back to opening the door: ask inside the church or beside Beatrice
  const nun = residents.find(o => o.id === 'nun' && !o.indoors);
  if (story.opening.seen.includes('lessonLater') && !interior && !(nun && dist(nun, ctrl) < TALK_RANGE)) return false;
  if (ctrl.classless && allApprenticeshipTeachersMet()) {
    openChoice(
      'Beatrice',
      'Practice using mana with Beatrice?',
      () => askChurchLesson(),
      () => offerApprenticeship('cleric')
    );
    dialogue.labels = ['PRACTICE', 'APPRENTICE'];
    dialogue.cancelChoice = true;
  } else askChurchLesson();
  return true;
}
function askChurchLesson() {
  openDialogue(
    [
      openingLine('player', 'Beatrice, could you show me how to use mana?'),
      openingLine(
        'nun',
        'I can show you how to begin. Most people can call on one element. Which would you like to try?'
      ),
    ],
    () => chooseChurchElement(storyPlayer())
  );
}

function drawOpeningSmoke() {
  const v = story.venture;
  if (!v?.interrupted && !v?.aftermath) return;
  const site = v.departureSmoke || v.aftermath;
  const x = site ? v.x : v.from.x,
    y = site ? v.y : v.from.y;
  const p = toScreenZ(x, y, elevAt(Math.floor(x), Math.floor(y)));
  // Show a plume on the skyline even when the actual source is outside the camera.
  const sx = clamp(p.x, 60, VW - 60);
  const sy = clamp(p.y, 90, VH - 48);
  const img = smokeSprite();
  ctx.save();
  if (!site) drawFlameCluster(sx, sy, 1, v.x + v.y, ZS * 0.72, 0.65, weather.wind || 0);
  for (let i = 0; i < 6; i++) {
    const phase = (time * 0.18 + i / 6) % 1;
    const size = (36 + 72 * phase) * ZS;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.67;
    ctx.drawImage(img, sx + phase * 44 - size / 2, sy - phase * 130 - size / 2, size, size);
  }
  ctx.restore();
}
