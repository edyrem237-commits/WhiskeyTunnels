// First venture progression. Campaigns already using the relic route keep that route.
const OPENING_SITES = {
  bow: {
    lead: [
      'You said there was a bow in the cave. I’d like to see if I can get near enough to tell.',
      'Then mind what lives in the cave. It has as much right to be there as the bow.',
      'Watch the way out as you go in.',
    ],
    smoke: [
      'There’s smoke above the cave now.',
      'I see it. Keep walking. We don’t know who’s still up there.',
      'Let’s warn anyone else heading this way.',
    ],
    report: 'People came from the tower road and the camp. Both burned. The paths up to them are closed.',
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
      'Pay attention to what’s around it before you open it.',
    ],
    smoke: [
      'Smoke. Right where the tower was.',
      'The hut’s below that. Leave it. We’re still a long way from home.',
      'People on the trail will need to be warned.',
    ],
    report:
      'Someone saw smoke over the cave. Then people came in from the camp road. Both places burned, and neither path is passable.',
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
    'You got to the door unseen. The empty hands are a nuisance. What you learned will serve you.',
    'You paid attention. You can do that again, wherever we go next.',
  ],
  unseenCleared: [
    'Nobody raised an alarm. I checked the approach twice.',
    'You cleared it and kept it quiet. I’ll be disappointed about the weapon on my own time.',
    'You kept your head through it. Remember how that felt when we get home.',
  ],
  seen: [
    'I let them see me. I should have watched the way back.',
    'They saw you before you’d picked your way out. Remember where you stood when that happened.',
    'Watch the return trail. We can make the rest of the walk more carefully.',
  ],
  seenCleared: [
    'They saw me, but I got through every one of them.',
    'I heard the alarm and thought I’d be hauling you out. By the time I got there, you’d cleared the place. I didn’t see that coming.',
    'You held your ground. Save enough of that strength for the walk home.',
  ],
  earlyUnseen: [
    'I decided to turn us back before we reached the weapon.',
    'You made a choice while you could still make it. We can look again.',
    'We have the trail back. Take that much with you.',
  ],
  earlySeen: [
    'They saw me before I could reach the weapon.',
    'Remember where they first turned toward you. We got out early enough to do something with that.',
    'Take a breath when we’re clear. We can decide about going back from somewhere quiet.',
  ],
  earlyCleared: [
    'The way I came back was clear by then.',
    'I saw what you left behind. I hadn’t expected you to clear it.',
    'Then we have a little room to walk more slowly.',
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
  seen.push(id);
  if (depth > 0) saveOpeningDialogue();
  openDialogue(lines, then);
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
  return (v.ran ? 'Spotted. ' : '') + 'Reach the room with the ' + name + '  ·  ' + keyName(KB.crouch) + ': crouch';
}
function interruptOpening() {
  const v = story.venture;
  if (!v?.opening || v.interrupted || v.aftermath) return !!v?.opening;
  v.interrupted = true;
  for (const p of story.pedestals) p.taken = true;
  banner('DISTANT THUNDER · SMOKE TOWARD HOME', '#f2b28b');
  sfx('amb_rumble', ctrl);
  const able = openingAble(),
    lead = able.has('venor') ? 'venor' : able.has('nun') ? 'nun' : 'player';
  const lines = openingCastLines(
    [
      'Is that toward the village?',
      'Yes. How far the fire’s gone, I can’t tell. We’re going back.',
      'They’ll be able to hear it from the church. Let’s get back while we can see the road.',
    ],
    able
  );
  if (able.has('player')) lines.push(openingLine('player', 'The ' + v.relic + ' is right there.'));
  if (able.has(lead))
    lines.push(
      openingLine(
        lead,
        lead === 'player' ? 'I can see the fires from here. I need to get home.' : 'Leave it. We need the time more.'
      )
    );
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
  const playerCarrier = carriers.get('player');
  if (playerCarrier) {
    const id = playerCarrier.storyId;
    lines.push(
      openingLine(
        id,
        id === 'venor'
          ? 'I’ve got you. Whatever I was going to say about that approach can wait until you’re on your own feet.'
          : id === 'nun'
            ? 'Save that breath for walking later. Right now I’ve got you.'
            : 'I’ve got you. We’ll follow the trail home.'
      )
    );
  } else {
    const player = storyPlayer();
    const recovered = v.wentDown?.has('player');
    if (player && (recovered || player.hp < player.maxhp)) {
      lines.push(
        ...openingCastLines(
          recovered
            ? [
                'I lost my feet back there. I’m up now.',
                'I saw you go down. Look at the ground in front of you for the next few steps. The rest can wait.',
                'Tell me if your legs start to go again.',
              ]
            : [
                'I can walk. Give me a moment.',
                'Show me your side when we get clear. We can talk about the approach after that.',
                'Take shorter steps. I’ll keep the same pace.',
              ],
          able
        )
      );
    }
  }
  for (const id of ['venor', 'nun']) {
    const carrier = carriers.get(id);
    const who = id === 'venor' ? 'Venor' : 'Beatrice';
    if (carrier) lines.push(openingLine(carrier.storyId, 'I’ve got ' + who + '. Keep the way clear.'));
    else if (able.has(id) && v.wentDown?.has(id))
      lines.push(
        openingLine(
          id,
          id === 'venor'
            ? 'I can walk. Give me a second before you ask me to prove it.'
            : 'I can hear you. Give me a hand up.'
        )
      );
    else if (standing.some(m => m.storyId === id && m.hp < m.maxhp * 0.75))
      lines.push(
        openingLine(
          id,
          id === 'venor'
            ? 'Let somebody else lead for a bit. Call before you turn.'
            : 'I can walk. Stay close enough that I can ask for help if that changes.'
        )
      );
  }
  if (bodies.size > 1 && able.has('player'))
    lines.push(openingLine('player', 'Everyone who can walk, stay close. Call if you need another pair of hands.'));
  return { able, lines, carrier: playerCarrier?.storyId };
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
function drawChurchOpeningPrompt() {
  if (!story?.opening?.hex || dialogue || !openingChurchNearby()) return;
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
  const relic = relicHexes()[story.opening.hex];
  const venor = inParty('venor');
  openingScene(
    'churchSword',
    [
      openingLine('Church refugee', OPENING_SITES[relic].report),
      openingLine(
        'player',
        'Tell anyone else looking for the weapons to stay clear. I still need something longer than a dagger.'
      ),
      openingLine('Church refugee', 'There’s a sword under the bench. It’s plain, but the edge is good. Take it.'),
      ...(venor
        ? [
            openingLine('venor', 'We went all that way, and there was a sword under the bench.'),
            openingLine('Church refugee', 'You didn’t ask.'),
          ]
        : []),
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
      if (index < names.length - 1) chooseChurchElement(m, index + 1);
    }
  );
  dialogue.labels = [names[index], index < names.length - 1 ? 'NEXT' : 'LATER'];
  dialogue.cancelChoice = true;
}
function openingInteract() {
  if (!story.opening?.hex || !openingChurchNearby()) return false;
  if (!story.opening.sword) {
    churchSword();
    return true;
  }
  if (!story.opening.teachers.cleric && teacherNearby('cleric')) return false;
  if (story.opening.lesson || !openingBeatriceAvailable()) return false;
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
