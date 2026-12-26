// First venture: a scouting job with Venor at the mercenary camp under the mage tower. You steal a sword from their
// armory while he watches from a hill, a catapult stone hits, he covers you out, and only once you are back with him
// does either of you see the smoke over home. All lines here are stand-ins written by Claude.
const OPENING_SITES = {
  sword: {
    lead: [
      ['venor', 'There’s the tower. Whoever lived up there is long gone. The sellswords under it aren’t.'],
      ['player', 'How many?'],
      ['venor', 'Half a dozen, maybe more. Count them as you go. That’s the job.'],
      ['player', 'And the armory?'],
      ['venor', 'The little house in the middle. One sword, in and out.'],
    ],
    watch: [
      ['venor', 'This is as far as I go. Two of us is too many, kid. They’d spot us.'],
      ['player', 'You could be in and out before I got there.'],
      ['venor', 'I could. You’d learn nothing from watching me. Go and get the experience.'],
      [
        'venor',
        'You have my leave. Stay low, count every head, and take one good sword. If it turns ugly, I’ll back you.',
      ],
    ],
    revisit: [
      'That was the armory. I was standing right in it with the sword.',
      'Four stones did all that. Don’t trust anything still standing.',
      'Stay on the clear ground. We’ve seen enough.',
    ],
  },
  // only older campaigns, whose first venture was one of these, come back to them
  bow: {
    revisit: [
      'The bow’s still under there. I can barely make out the entrance.',
      'That’s what one stone did. The ground’s still loose, so look from here.',
      'We can come away knowing why we left.',
    ],
  },
  tome: {
    revisit: [
      'That was the door. The tome was just inside.',
      'I still hear that stone coming in. Come away from what’s left of the wall.',
      'We can leave it here. Someone may still need us at home.',
    ],
  },
};
/** Said on the way home when you turn back before taking anything. */
const OPENING_OUTCOMES = {
  earlyUnseen: [
    'I couldn’t see a good way in, so I turned back.',
    'You chose while you still had a choice. That’s most of the job. We can look again.',
    'We have the trail back. Take that much with you.',
  ],
  earlySeen: [
    'They saw me before I could reach the armory.',
    'Then remember where they first turned toward you. You got out early enough to learn something from it.',
    'Take a breath when we’re clear. We can decide about going back from somewhere quiet.',
  ],
  earlyCleared: [
    'The way I came back was clear by then.',
    'I saw what you left behind. I hadn’t expected you to clear it.',
    'Then we have a little room to walk more slowly.',
  ],
};
/** Health and extraction lines, [player, Venor, Beatrice]. null: nobody says that one. */
const OPENING_HEALTH = {
  unhurt: [
    'I’m steady. Let’s keep going.',
    'Good. Stay that way until we’re home.',
    'Keep a pace the rest of us can follow.',
  ],
  wounded: [
    'I can walk. Give me a moment.',
    'Show me your side when we get clear. We can talk about the approach after that.',
    'Take shorter steps. I’ll match you.',
  ],
  recovered: [
    'I lost my feet back there. I’m up now.',
    'I saw you go down, and I didn’t care for it. Watch your footing. The rest can wait.',
    'Tell me straightaway if your legs start to go again.',
  ],
  carriedVenor: [
    'I can hear you.',
    'Good. Keep listening, kid. I’ve got you. The lecture can wait until you’re on your own feet.',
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
  venorWounded: [
    'Venor, let me take the lead.',
    'All right. But call out before you take a turn.',
    'We’ll set a pace you can keep.',
  ],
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
const OPENING_CAST = ['player', 'venor', 'nun'];
const openingLine = (speaker, text) => ({ speaker, text });
const openingCastLines = (texts, able) =>
  OPENING_CAST.flatMap((id, i) => (texts[i] && able.has(id) ? [openingLine(id, texts[i])] : []));
/** A scene written as [speaker, text] rows, without whoever isn't there. */
const rowLines = (rows, able) => rows.flatMap(([id, text]) => (able.has(id) ? [openingLine(id, text)] : []));
const openingAble = () => new Set(party.filter(m => m.hp > 0).map(m => m.storyId));
const campaignCanVenture = () => {
  const player = storyPlayer();
  if (story?.opening && (!player || player.classless)) return !!(story.opening.sword || story.opening.hex);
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
  const site = OPENING_SITES[v.relic];
  const lines = v.aftermath ? openingCastLines(site.revisit, openingAble()) : rowLines(site.lead, openingAble());
  openingScene((v.aftermath ? 'revisit/' : 'brief/') + v.relic, lines);
}
function openingExitText() {
  const v = story.venture;
  if (v.aftermath) return 'Return to the village?';
  if (v.got) return 'Follow the trail home?';
  return 'Head home without a sword? You can try again.';
}
function openingGoalText(v) {
  if (v.aftermath) return 'Return to the village along the trail';
  if (v.reunited) return 'Smoke toward home: get back to the trail head';
  if (v.got) return 'Get out past the tower and regroup with Venor on the hill';
  const count = '  ·  mercenaries counted: ' + headCount(v);
  const crouch = '  ·  ' + keyName(KB.slide) + ': crouch';
  if (!v.watch?.on) return 'Scout the camp under the mage tower with Venor' + count + crouch;
  return (v.ran ? 'Spotted. ' : '') + 'Steal a sword from their armory' + count + crouch;
}
function interruptOpening() {
  const v = story.venture;
  if (!v?.opening || v.interrupted || v.aftermath) return !!v?.opening;
  v.interrupted = true;
  banner('NEW QUEST: REGROUP WITH VENOR', '#f0ede4');
  openingScene('interruption', strikeLines(v, openingAble()));
  return true;
}
/** As the first stone lands: whoever is left shouts, and Venor calls you out from the hill. */
function strikeLines(v, able) {
  const lines = ['What in the blazes was that?!', 'Stones! Get your heads down!']
    .slice(0, v.initialEnemies.filter(e => e.hp > 0).length)
    .map(text => openingLine('Mercenary', text));
  if (able.has('venor'))
    lines.push(
      openingLine('venor', 'Get out of there, kid! Run! Out the back, past the tower.'),
      openingLine('venor', 'They’re too busy ducking stones to come looking for me. I’ll keep them off you.')
    );
  else lines.push(openingLine('player', 'I have the sword. I need to get out of here.'));
  return lines;
}
const COUNT_WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const countWord = n => COUNT_WORDS[n] || String(n);
const headCount = v => v.initialEnemies.filter(e => e.counted).length;
/** A mercenary counts once you have laid eyes on him. */
function updateCount(v) {
  if (v.reunited || v.aftermath || ctrl.hp <= 0) return;
  for (const e of v.initialEnemies)
    if (!e.counted && e.hp > 0 && dist(e, ctrl) < 14 && vis[Math.floor(e.y) * MW + Math.floor(e.x)]) e.counted = true;
}
/** Back beside him: your count, and only then does either of you see the smoke behind him. */
function reunionLines(v, able) {
  const mine = headCount(v),
    all = v.initialEnemies.length,
    missed = all - mine;
  const verdict = missed
    ? countWord(mine) +
      '? I made it ' +
      countWord(all).toLowerCase() +
      '. You walked past ' +
      countWord(missed).toLowerCase() +
      ' of them. Eyes up next time.'
    : countWord(all) + '. Same as I made it. You looked properly.';
  // how the run really went
  const cleared = v.initialEnemies.every(e => e.hp <= 0);
  const ran = !v.ran
    ? 'Not one head turned your way. Good. Remember how you did that.'
    : cleared && v.sniped
      ? 'They saw you, and between us there’s not one left standing. We’ll talk about the first part.'
      : cleared
        ? 'They saw you, and there’s not one left standing. I’d a lecture ready. I didn’t expect you to win.'
        : 'They saw you. Next time a head turns, you go still. We’ll talk about it.';
  return rowLines(
    [
      ['player', 'I’ve got the sword.'],
      ['venor', ran],
      ['venor', 'Now the count. How many?'],
      ['player', countWord(mine) + '.'],
      ['venor', verdict],
      ['venor', 'That’s the job done.'],
      ['player', 'Venor. Behind you. Is that smoke?'],
      ['venor', '...I had my back to it the whole time. I only had eyes on you.'],
      ['venor', 'That’s home. Dark, and still climbing. We go now.'],
    ],
    able
  );
}
/** Venor is down, so nobody asks for your count and you see the smoke by yourself. */
const SMOKE_ALONE = [
  ['player', 'Is that smoke?'],
  ['player', 'That’s over home. We have to get back. Now.'],
];
function updateReunion(v) {
  if (!v.interrupted || v.reunited || ctrl.hp <= 0) return;
  if (!party.some(m => m !== ctrl && m.storyId === 'venor' && m.hp > 0 && dist(m, ctrl) < 4)) return;
  v.reunited = true;
  openingScene('reunion', reunionLines(v, openingAble()));
}

// ---------- Venor's watch ----------
// He walks in with you, then takes a hill short of their reach and stays on it. While he is there nobody can pick him
// out. Once you are seen, or have the sword, he shoots whoever is after you, far past his musket's usual reach.
const WATCH = { clear: 12, join: 3, leash: 5, hill: 2.6, range: 45, every: 5, threat: 7 };
/** A spot on the way in, just before any of them could see it. */
function watchSpot(v) {
  const path = findPath(v.from.x, v.from.y, v.x, v.y, (x, y) => Math.hypot(x + 0.5 - v.x, y + 0.5 - v.y) < 6) || [];
  let spot = v.from;
  for (const n of path) {
    if (dist(n, v) < 11 || v.initialEnemies.some(e => dist(n, e) < WATCH.clear)) break;
    spot = n;
  }
  return { x: spot.x, y: spot.y, on: false };
}
/** Raise a two-step hill at the spot, level enough around to walk up from any side. */
function raiseHill(w) {
  const base = elevAt(Math.floor(w.x), Math.floor(w.y)),
    R = WATCH.hill + 1.5;
  for (let y = Math.floor(w.y - R); y <= w.y + R; y++)
    for (let x = Math.floor(w.x - R); x <= w.x + R; x++) {
      const d = Math.hypot(x + 0.5 - w.x, y + 0.5 - w.y);
      if (d > R || x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) continue;
      const i = y * MW + x;
      if (map[i] !== 9) map[i] = 0; // no water, rocks or walls on or around it
      if (d <= WATCH.hill) flora[i] = 0;
      elev[i] = base + (d < 1.4 ? 1 : d <= WATCH.hill ? 0.5 : 0);
    }
  for (const m of party) m.z = groundZ(m);
}
/** He has taken his post and you are not back with him yet. */
const venorPosted = v => !!(v?.opening && !v.aftermath && v.watch?.on && !v.reunited);
const venorUnseen = m => {
  const v = story?.venture;
  return !!(v?.opening && !v.aftermath && m.storyId === 'venor' && m.ai && (!v.ran || venorPosted(v)));
};
/** He holds the hill. Falling, or turning back without the sword, brings him to you. */
function venorWatching(m) {
  const v = story?.venture;
  if (!venorPosted(v) || m.storyId !== 'venor' || !m.ai || !ctrl || ctrl.hp <= 0 || ctrl === m) return false;
  return v.got || dist(ctrl, v) < dist(v.watch, v) + WATCH.leash;
}
function holdWatch(m, sp) {
  const w = story.venture.watch;
  m.blocking = false;
  // a route walked for a while may no longer lead anywhere: look again
  if (time >= (m.repath || 0)) {
    m.path = null;
    m.repath = time + 2;
  }
  if (stealthWalk(m, w, sp)) m.face = Math.atan2(story.venture.y - m.y, story.venture.x - m.x);
}
function updateWatch(v) {
  const w = v.watch;
  if (!w || w.on || v.got || ctrl.hp <= 0) return;
  if (dist(ctrl, w) > WATCH.join && dist(ctrl, v) > dist(w, v)) return;
  if (!party.some(m => m.storyId === 'venor' && m.hp > 0 && m.ai)) return;
  w.on = true;
  // already running: no time to talk it through
  if (!v.ran) openingScene('watch/' + v.relic, rowLines(OPENING_SITES.sword.watch, openingAble()));
}
/** One shot from the hill at whoever is closest to being on top of you. */
function updateCover(v) {
  if (!venorPosted(v) || !(v.ran || v.got) || ctrl.hp <= 0 || time < (v.nextShot || 0)) return;
  const m = party.find(o => o.storyId === 'venor' && o.hp > 0);
  if (!m || !venorWatching(m) || dist(m, v.watch) > 2.5) return;
  const after = ents
    .filter(e => e.hp > 0 && (e.aggro || dist(e, ctrl) < WATCH.threat) && dist(e, m) < WATCH.range)
    .sort((a, b) => dist(a, ctrl) - dist(b, ctrl))[0];
  if (!after) return;
  v.nextShot = time + WATCH.every;
  m.face = Math.atan2(after.y - m.y, after.x - m.x);
  const z0 = (m.z || 0) + 0.7,
    z1 = (after.z || 0) + 0.5;
  fx.push({ kind: 'tracer', x0: m.x, y0: m.y, x1: after.x, y1: after.y, z0, z1, c: '#fff0a8', t: 0.3, dur: 0.3, w: 3 });
  fx.push({ kind: 'puff', x: m.x, y: m.y, t: 0.4, c: '#d8d4c8' });
  sfx('musket_shot');
  after.counted = true; // you hear who he drops
  v.sniped = true;
  damage(after, after.maxhp, m);
}

// ---------- the catapult stone ----------
// As you lift the sword a bombardment starts from somewhere out of sight: three stones close the front and side gates,
// leaving the back way past the tower, and the fourth flattens the armory (throwing you out if you're still in it).
// Mercenaries and Venor react to the first. It doesn't give you away.
const STRIKE = { flight: 1.6, gap: 1.5, settle: 0.6, radius: 2.8, gate: 1.8 };
/** The sword goes on your hip; the dagger moves to the second slot. */
function openingSword(m) {
  const old = m.eq.weapon;
  if (old && old !== 'iron_sword') {
    if (!m.eq.secondary) m.eq.secondary = old;
    else if (!autoPlace(m, old)) say(m, 'No room for the ' + IT[old].name.toLowerCase() + '. Left it.', '#f0ede4');
  }
  m.eq.weapon = 'iron_sword';
  m.hand = 'weapon';
  story.opening.sword = true;
  banner('IRON SWORD TAKEN', '#f0ede4');
}
function takeArmorySword(p) {
  const v = story.venture;
  p.taken = true;
  // it leaves the table
  for (const inst of worldPrefabs)
    if (inst.id === 'armory_stand') inst.boxes = inst.boxes.filter(b => b.part !== 'item');
  openingSword(ctrl);
  v.got = true;
  relicExit();
  v.strike = { t0: time, hits: 0 };
  banner('INCOMING', '#f2b28b');
  sfx('amb_rumble');
}
const openingBombarded = () => {
  const v = story?.venture;
  return !!(v?.opening && v.strike && time - v.strike.t0 < STRIKE.flight + 3 * STRIKE.gap + 1.5);
};
const RUBBLE = 'opening_rubble';
function rubblePrefab() {
  const box = (x, y, z, w, d, h, color, solid) => ({ x, y, z, w, d, h, color, part: 'prop', solid });
  PREFABS[RUBBLE] ||= {
    w: 1,
    d: 1,
    category: 'prop',
    boxes: withMaterials([
      box(0, 0, 0, 1, 1, 0.3, '#3b3530', false),
      box(0.08, 0.12, 0.3, 0.5, 0.4, 0.55, '#57504a', false),
      box(0.45, 0.48, 0.3, 0.45, 0.42, 0.35, '#2a2522', false),
      box(0.15, 0.55, 0.85, 0.7, 0.14, 0.14, '#1c1917', false),
    ]),
  };
}
/** What each colour in the camp is made of (js/31-materials.js); a colour not listed stays flat: flames, glows, badges. */
const CAMP_MATERIAL = Object.fromEntries(
  Object.entries({
    grain:
      '#6b4f35 #5c432d #73573b #8d6e4a #b39468 #3d2c1e #4f3a28 #5a4230 #4a3624 #4a3020 #3a2418 #6e4a2c #6f5236 #7b5c3d #664a30 #4a3527 #5e432e #6b4d33 #7d5f3f #77573a',
    crate: '#8a6840 #7a5a36 #9a774c #7a5a3a',
    canvas: '#a8966f #b2a079 #bcaa84 #c6b590 #cfbf9b #d6c7a5 #ddcfae #e4d8b8',
    cloth: '#9c2f27 #7d3b32 #cdbd98 #a33a30 #6e2f29',
    metal: '#3b3b40 #6b6e76 #5d6068 #4a4d55 #6d717b #8f979f #b7bfc6',
    straw: '#c4a463 #d3b675',
    stone: '#7d786f #6c6775 #676271 #625d6c',
    rock: '#57534d #66615a #a39d91 #7b776f #8d8980 #8f8a99 #7d7887 #57525f #3b3530 #57504a #2a2522',
  }).flatMap(([tex, colors]) => colors.split(' ').map(c => [c, tex]))
);
const withMaterials = boxes => boxes.map(b => ({ ...b, tex: CAMP_MATERIAL[b.color] }));
/** The camp's own pieces: palisade, tents, fires and baggage, the armory's stone and the tower's masonry. */
function campPrefabs() {
  const box = (x, y, z, w, d, h, color, solid = true) => ({ x, y, z, w, d, h, color, part: 'prop', solid });
  const trim = (x, y, z, w, d, h, color) => box(x, y, z, w, d, h, color, false);
  const make = (id, boxes) => (PREFABS[id] ||= { w: 1, d: 1, category: 'prop', boxes: withMaterials(boxes) });
  // the same piece turned to run the other way
  const both = (id, boxes) => {
    make(id + '_x', boxes);
    make(
      id + '_y',
      boxes.map(b => ({ ...b, x: b.y, y: b.x, w: b.d, d: b.w }))
    );
  };
  // sharpened logs lashed with a rail
  both('opening_stakes', [
    ...[0.02, 0.35, 0.68].flatMap((x, i) => {
      const h = [1.05, 1.2, 0.98][i];
      return [
        box(x, 0.34, 0, 0.3, 0.32, h, ['#6b4f35', '#5c432d', '#73573b'][i]),
        box(x + 0.06, 0.4, h, 0.18, 0.2, 0.12, '#8d6e4a'),
        trim(x + 0.11, 0.45, h + 0.12, 0.08, 0.1, 0.1, '#b39468'),
      ];
    }),
    trim(0, 0.66, 0.55, 1, 0.07, 0.12, '#3d2c1e'),
  ]);
  // a gate post flying the company's colours
  make('opening_gatepost', [
    box(0.3, 0.3, 0, 0.4, 0.4, 1.7, '#4f3a28'),
    trim(0.24, 0.24, 1.7, 0.52, 0.52, 0.12, '#6b6e76'),
    trim(0.46, 0.46, 1.82, 0.08, 0.08, 0.65, '#3d2c1e'),
    trim(0.5, 0.54, 1.95, 0.05, 0.42, 0.45, '#9c2f27'),
    trim(0.52, 0.66, 2.08, 0.05, 0.18, 0.18, '#d8b14c'),
  ]);
  // a company tent: three tiles of canvas on a ridge pole, its flap tied back, guyed down at the corners
  const canvas = ['#a8966f', '#b2a079', '#bcaa84', '#c6b590', '#cfbf9b', '#d6c7a5', '#ddcfae'];
  const tent = withMaterials([
    ...canvas.map((c, i) => {
      const b = box(0.15, 0.08 + i * 0.13, i * 0.27, 2.7, 1.84 - i * 0.26, 0.27, c, i < 3);
      return i < 3 ? b : { ...b, part: 'roof' };
    }),
    { ...trim(0.08, 1, 1.89, 2.9, 0.12, 0.09, '#5a4230'), part: 'roof' },
    trim(2.84, 0.58, 0, 0.05, 0.84, 0.54, '#241d16'),
    trim(2.84, 0.71, 0.54, 0.05, 0.58, 0.54, '#241d16'),
    trim(2.84, 0.84, 1.08, 0.05, 0.32, 0.4, '#241d16'),
    trim(2.86, 0.4, 0, 0.06, 0.2, 0.75, '#e4d8b8'),
    trim(0.5, 0.06, 0.54, 0.45, 0.05, 0.08, '#9c2f27'),
    trim(1.9, 0.06, 0.54, 0.45, 0.05, 0.08, '#9c2f27'),
    ...[
      [0.02, 0.02],
      [2.9, 0.02],
      [0.02, 1.9],
      [2.9, 1.9],
    ].map(([x, y]) => trim(x, y, 0, 0.08, 0.08, 0.22, '#4a3624')),
  ]);
  PREFABS.opening_tent_x ||= { w: 3, d: 2, category: 'prop', boxes: tent };
  PREFABS.opening_tent_y ||= { w: 2, d: 3, category: 'prop', boxes: tent.map(b => ({ ...b, x: b.y, y: b.x, w: b.d, d: b.w })) }; // prettier-ignore
  // ringed with stones, a pot over it
  make('opening_fire', [
    ...[
      [0.14, 0.4],
      [0.24, 0.18],
      [0.46, 0.12],
      [0.68, 0.2],
      [0.74, 0.44],
      [0.66, 0.68],
      [0.42, 0.74],
      [0.2, 0.64],
    ].map(([x, y], i) => trim(x, y, 0, 0.16, 0.16, 0.13, i % 2 ? '#7b776f' : '#8d8980')),
    trim(0.24, 0.45, 0.02, 0.56, 0.11, 0.1, '#4a3020'),
    trim(0.45, 0.24, 0.06, 0.11, 0.56, 0.1, '#3a2418'),
    trim(0.36, 0.36, 0.12, 0.3, 0.3, 0.18, '#d9682f'),
    trim(0.42, 0.44, 0.3, 0.18, 0.16, 0.18, '#f3a63a'),
    trim(0.47, 0.47, 0.48, 0.08, 0.08, 0.14, '#ffe08a'),
  ]);
  make('opening_crates', [
    box(0.06, 0.08, 0, 0.5, 0.5, 0.5, '#8a6840'),
    trim(0.04, 0.06, 0.2, 0.54, 0.54, 0.07, '#4a3624'),
    box(0.5, 0.48, 0, 0.42, 0.42, 0.38, '#7a5a36'),
    box(0.16, 0.18, 0.5, 0.32, 0.32, 0.3, '#9a774c'),
  ]);
  const barrel = (x, y) => [
    box(x, y, 0, 0.36, 0.36, 0.55, '#6e4a2c'),
    trim(x - 0.02, y - 0.02, 0.1, 0.4, 0.4, 0.06, '#3b3b40'),
    trim(x - 0.02, y - 0.02, 0.4, 0.4, 0.4, 0.06, '#3b3b40'),
    trim(x + 0.05, y + 0.05, 0.55, 0.26, 0.26, 0.04, '#9a774c'),
  ];
  make('opening_barrels', [...barrel(0.08, 0.14), ...barrel(0.52, 0.5)]);
  both('opening_bedroll', [
    box(0.06, 0.24, 0, 0.88, 0.5, 0.05, '#7d3b32', false),
    box(0.1, 0.28, 0.05, 0.22, 0.42, 0.04, '#cdbd98', false),
  ]);
  // something to hit that doesn't hit back
  make('opening_dummy', [
    box(0.44, 0.44, 0, 0.12, 0.12, 0.6, '#4a3624'),
    box(0.3, 0.34, 0.6, 0.4, 0.32, 0.55, '#c4a463'),
    trim(0.1, 0.45, 0.92, 0.8, 0.1, 0.09, '#4a3624'),
    trim(0.37, 0.39, 1.15, 0.26, 0.22, 0.24, '#d3b675'),
    trim(0.68, 0.44, 0.74, 0.04, 0.16, 0.18, '#9c2f27'),
  ]);
  make('opening_plank', [
    box(0.02, 0.02, 0, 0.96, 0.32, 0.12, '#6f5236', false),
    box(0.02, 0.35, 0, 0.96, 0.32, 0.12, '#7b5c3d', false),
    box(0.02, 0.68, 0, 0.96, 0.32, 0.12, '#664a30', false),
  ]);
  // dressed stone on a plinth, capped
  const stone = h => [
    box(0, 0, 0, 1, 1, 0.18, '#57534d'),
    box(0.04, 0.04, 0.18, 0.92, 0.92, h - 0.18, '#7d786f'),
    trim(0.02, 0.02, h * 0.6, 0.96, 0.96, 0.06, '#66615a'),
    box(0, 0, h, 1, 1, 0.12, '#a39d91'),
  ];
  make('armory_wall', stone(1.5));
  make('armory_wall_low', stone(0.4));
  make('armory_pillar', [...stone(1.75), trim(0.3, 0.3, 1.87, 0.4, 0.4, 0.16, '#5d6068')]);
  // the company's banner and a shield, hung on the inside of the back wall
  both('armory_hung', [
    ...stone(1.5),
    trim(0.95, 0.2, 0.55, 0.07, 0.6, 0.85, '#9c2f27'),
    trim(0.97, 0.33, 0.8, 0.07, 0.34, 0.34, '#5d6068'),
    trim(0.99, 0.43, 0.9, 0.07, 0.14, 0.14, '#d8b14c'),
    trim(0.93, 0.14, 1.4, 0.08, 0.72, 0.07, '#3d2c1e'),
  ]);
  make('armory_doorpost', [
    ...stone(0.9),
    trim(0.42, 0.42, 1.02, 0.16, 0.16, 0.34, '#4a3624'),
    trim(0.38, 0.38, 1.36, 0.24, 0.24, 0.18, '#d9682f'),
    trim(0.44, 0.44, 1.54, 0.12, 0.12, 0.14, '#ffd36a'),
  ]);
  // old masonry, three storeys still standing, with a rune that glows
  const high = (x, y, z, w, d, h, color) => ({ ...box(x, y, z, w, d, h, color), part: 'roof' });
  const slit = (z, h) => [
    { ...trim(0.95, 0.4, z, 0.04, 0.2, h, '#17141c'), part: 'roof' },
    { ...trim(0.4, 0.95, z, 0.2, 0.04, h, '#17141c'), part: 'roof' },
  ];
  const masonry = [
    ...stone(1.4),
    box(0.03, 0.03, 1.52, 0.94, 0.94, 1.5, '#6c6775'),
    high(0, 0, 3.02, 1, 1, 0.14, '#8f8a99'),
    high(0.05, 0.05, 3.16, 0.9, 0.9, 1.6, '#676271'),
    high(0, 0, 4.76, 1, 1, 0.14, '#8f8a99'),
    high(0.08, 0.08, 4.9, 0.84, 0.84, 1.25, '#625d6c'),
  ];
  const crown = [high(0, 0, 6.15, 1, 1, 0.16, '#8f8a99'), high(0.08, 0.08, 6.31, 0.4, 0.4, 0.36, '#7d7887')];
  make('tower_wall', [...masonry, ...crown, ...slit(3.6, 0.7)]);
  make('tower_rune', [
    ...masonry,
    high(0.2, 0.2, 6.15, 0.6, 0.6, 0.3, '#7d7887'),
    { ...trim(0.95, 0.42, 2.0, 0.07, 0.16, 0.55, '#7fe3ff'), part: 'roof' },
    { ...trim(0.42, 0.95, 2.0, 0.16, 0.07, 0.55, '#7fe3ff'), part: 'roof' },
    ...slit(5.2, 0.5),
  ]);
  make('tower_stub', [...stone(0.6), trim(0.12, 0.5, 0.72, 0.4, 0.34, 0.2, '#8f8a99')]);
  make('tower_crystal', [
    box(0.16, 0.16, 0, 0.68, 0.68, 0.22, '#57525f'),
    box(0.28, 0.28, 0.22, 0.44, 0.44, 0.2, '#8f8a99'),
    trim(0.39, 0.39, 0.62, 0.22, 0.22, 0.42, '#9b7bff'),
    trim(0.43, 0.43, 1.04, 0.14, 0.14, 0.18, '#cbb8ff'),
    trim(0.43, 0.43, 0.5, 0.14, 0.14, 0.12, '#7a5ad6'),
  ]);
  // swords stood hilt up in a timber rack against the wall
  const steel = '#8f979f',
    leather = '#3d2a1c',
    brass = '#a8863c';
  const stood = x => [
    trim(x, 0.2, 0.2, 0.09, 0.05, 0.6, steel),
    trim(x - 0.06, 0.18, 0.8, 0.21, 0.09, 0.06, brass),
    trim(x + 0.015, 0.195, 0.86, 0.06, 0.06, 0.2, leather),
    trim(x + 0.005, 0.185, 1.06, 0.08, 0.08, 0.07, brass),
  ];
  both('armory_rack', [
    box(0.04, 0.06, 0, 0.92, 0.3, 0.2, '#4a3527'),
    box(0.04, 0.06, 0.2, 0.08, 0.12, 0.75, '#5e432e'),
    box(0.88, 0.06, 0.2, 0.08, 0.12, 0.75, '#5e432e'),
    trim(0.04, 0.08, 0.62, 0.92, 0.08, 0.09, '#6b4d33'),
    ...stood(0.2),
    ...stood(0.46),
    ...stood(0.72),
  ]);
  make('armory_spears', [
    box(0.1, 0.1, 0, 0.5, 0.5, 0.6, '#6b4d33'),
    trim(0.08, 0.08, 0.14, 0.54, 0.54, 0.06, '#3b3b40'),
    trim(0.08, 0.08, 0.44, 0.54, 0.54, 0.06, '#3b3b40'),
    ...[
      [0.18, 0.2],
      [0.42, 0.18],
      [0.28, 0.42],
    ].flatMap(([x, y]) => [
      trim(x, y, 0.6, 0.06, 0.06, 0.95, '#7d5f3f'),
      trim(x - 0.015, y - 0.015, 1.55, 0.09, 0.09, 0.2, steel),
    ]),
  ]);
  make('armory_stores', [
    box(0.08, 0.1, 0, 0.55, 0.55, 0.5, '#7a5a3a'),
    box(0.55, 0.45, 0, 0.38, 0.45, 0.3, '#4a4d55'),
    box(0.5, 0.4, 0.3, 0.48, 0.55, 0.14, '#6d717b'),
    box(0.16, 0.18, 0.5, 0.36, 0.36, 0.08, '#a33a30', false),
    box(0.27, 0.29, 0.58, 0.14, 0.14, 0.06, '#c8a24a', false),
  ]);
  // where the one you came for lies: on a cloth across a trestle table
  const sword = (x, y, z, w, d, h, color) => ({ ...trim(x, y, z, w, d, h, color), part: 'item' });
  make('armory_stand', [
    box(0.12, 0.3, 0, 0.1, 0.4, 0.42, '#4a3527'),
    box(0.78, 0.3, 0, 0.1, 0.4, 0.42, '#4a3527'),
    box(0.06, 0.24, 0.42, 0.88, 0.52, 0.09, '#77573a'),
    trim(0.14, 0.3, 0.51, 0.72, 0.4, 0.02, '#6e2f29'),
    sword(0.34, 0.47, 0.53, 0.5, 0.07, 0.03, '#b7bfc6'),
    sword(0.3, 0.38, 0.53, 0.05, 0.25, 0.05, brass),
    sword(0.18, 0.47, 0.53, 0.12, 0.07, 0.05, leather),
    sword(0.13, 0.46, 0.53, 0.05, 0.09, 0.06, brass),
  ]);
}
/** Where a shot lands, as burning rubble nobody can walk into. `at` is its centre, `R` how far it spreads. */
function wreckAt(v, at, R) {
  const off = (x, y) => Math.hypot(x - at.x, y - at.y);
  rubblePrefab();
  for (const inst of worldPrefabs) {
    const d = off(inst.x + 0.5, inst.y + 0.5);
    if ((inst.id === 'pedestal' || inst.id === 'armory_stand') && d < R) inst.boxes = [];
    else if (inst.id !== RUBBLE && d < R + 0.5) burnPrefab(inst, 0.1);
  }
  v.flames ||= [];
  for (let y = Math.floor(at.y - R); y <= at.y + R; y++)
    for (let x = Math.floor(at.x - R); x <= at.x + R; x++) {
      const d = off(x + 0.5, y + 0.5);
      if (d > R || x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) continue;
      const i = y * MW + x;
      flora[i] = 0;
      map[i] = T_BUILT;
      const inst = addPrefabInstance(RUBBLE, x, y, 0);
      // the block you can't climb, which isn't drawn
      const z = inst.z;
      (prefabSolidCells[i] ||= []).push({ x0: x, y0: y, x1: x + 1, y1: y + 1, z0: z, z1: z + 1.4 });
      // a ragged ring of fires, the same every time
      if (d < 1 || (x * 7 + y * 13) % 4 === 0) v.flames.push({ x: x + 0.5, y: y + 0.5 });
    }
  // anyone standing where it came down is thrown clear; your side of it goes out of the door
  for (const o of [...party, ...ents]) {
    if (o.hp <= 0 || off(o.x, o.y) > R + o.r) continue;
    const ours = o.team !== 'enemy';
    const bearing = ours ? Math.atan2(v.from.y - at.y, v.from.x - at.x) : Math.atan2(o.y - at.y, o.x - at.x);
    const to = clearSpot(v, at, bearing, R + 1);
    o.x = to.x;
    o.y = to.y;
    o.z = groundZ(o);
    o.path = null;
    if (o.post) o.post = { x: to.x, y: to.y, face: o.post.face };
  }
}
/** Open ground about `far` from `c`, as near the given bearing as there is. */
function clearSpot(v, c, bearing, far) {
  for (let turn = 0; turn < 24; turn++) {
    const a = bearing + ((turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * Math.PI) / 12;
    for (let d = far; d < far + 5; d++) {
      const x = c.x + Math.cos(a) * d,
        y = c.y + Math.sin(a) * d;
      if (x > 2 && y > 2 && x < MW - 2 && y < MH - 2 && !solidAt(x, y) && !prefabBlocksAt(x, y, v.z)) return { x, y };
    }
  }
  return { x: v.from.x, y: v.from.y };
}
/** Where the stones come down, in order: the camp's ways out, then the armory. */
const strikeTargets = v => [
  ...(v.gates || []).map(g => ({ ...g, r: STRIKE.gate })),
  { x: v.x, y: v.y, r: STRIKE.radius },
];
function strikeImpact(v, target) {
  wreckAt(v, target, target.r);
  story.pedestals = [];
  fx.push({ kind: 'ring', x: target.x, y: target.y, z: v.z, r: target.r + 1.5, t: 0.5, c: '#d8b878' });
  for (const f of v.flames)
    if (Math.hypot(f.x - target.x, f.y - target.y) <= target.r)
      fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.6, c: '#8a6a3a' });
  // they are too busy ducking to do much
  for (const e of v.initialEnemies) if (e.hp > 0) e.stunT = Math.max(e.stunT || 0, STRIKE.gap);
  sfx('amb_rumble');
  v.impactAt = performance.now();
  v.impactSpot = target;
  joltCamera();
  banner('THE CAMP IS UNDER BOMBARDMENT', '#f2b28b');
}
function updateStrike(v) {
  if (!v.strike || v.aftermath) return;
  const t = time - v.strike.t0,
    shots = strikeTargets(v);
  while (v.strike.hits < shots.length && t >= STRIKE.flight + v.strike.hits * STRIKE.gap)
    strikeImpact(v, shots[v.strike.hits++]);
  // a moment after the first one lands, time stands still while they shout
  if (v.strike.hits && t >= STRIKE.flight + STRIKE.settle) interruptOpening();
}
/** Three hard frames as it lands: the picture in negative, then white, then black, with lines from the hit. */
function drawImpact(v) {
  const ms = performance.now() - (v.impactAt ?? -1e9);
  if (ms > 520) return;
  const spot = v.impactSpot || v,
    at = toScreenZ(spot.x, spot.y, v.z);
  const wash = (color, mode = /** @type {GlobalCompositeOperation} */ ('source-over')) => {
    ctx.globalCompositeOperation = mode;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'source-over';
  };
  if (ms >= 280) return wash('rgba(255,255,255,' + 0.35 * (1 - (ms - 280) / 240) + ')');
  if (ms < 90) wash('#fff', 'difference');
  else wash(ms < 180 ? 'rgba(255,255,255,.88)' : 'rgba(0,0,0,.78)');
  ctx.fillStyle = ms < 180 ? '#000' : '#fff';
  const far = VW + VH;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283 + ((i * 7) % 5) * 0.05,
      near = 70 + ((i * 37) % 130),
      half = 0.012 + ((i * 11) % 7) * 0.005;
    ctx.beginPath();
    ctx.moveTo(at.x + Math.cos(a) * near, at.y + Math.sin(a) * near);
    ctx.lineTo(at.x + Math.cos(a - half) * far, at.y + Math.sin(a - half) * far);
    ctx.lineTo(at.x + Math.cos(a + half) * far, at.y + Math.sin(a + half) * far);
    ctx.fill();
  }
}
/** A stone on its way in from beyond the edge of the view, and the shadow where it will land. */
function drawSiegeStone(v, target, i) {
  const k = (time - v.strike.t0 - i * STRIKE.gap) / STRIKE.flight;
  if (i < v.strike.hits || k < 0 || k > 1) return;
  const at = toScreenZ(target.x, target.y, v.z),
    // from the side away from the trail
    far = toScreenZ(target.x * 2 - v.from.x, target.y * 2 - v.from.y, v.z),
    sx = at.x + (far.x < at.x ? -520 : 520) * ZS;
  ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + 0.3 * k) + ')';
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, (10 + 26 * k) * ZS, (5 + 13 * k) * ZS, 0, 0, 6.283);
  ctx.fill();
  const x = sx + (at.x - sx) * k,
    y = -40 + (at.y + 40) * k - Math.sin(k * Math.PI) * 90 * ZS;
  ctx.fillStyle = '#6b625a';
  ctx.strokeStyle = '#14100d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 18 * ZS, 0, 6.283);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1;
}
/** The stones in the air, then the fires where they landed. */
function drawStrike() {
  const v = story.venture;
  if (!v?.opening) return;
  if (v.aftermath) return;
  // a burning room shows through the dark
  for (const f of v.flames || []) {
    const p = toScreenZ(f.x, f.y, v.z + 0.7);
    drawFlameCluster(p.x, p.y, 1, f.x * 13.7 + f.y * 7.3, ZS * 1.3, 0.92, weather.wind || 0);
  }
  if (v.strike && !v.reunited) {
    strikeTargets(v).forEach((target, i) => drawSiegeStone(v, target, i));
  }
  drawImpact(v);
}
function updateOpening(v) {
  updateCount(v);
  if (!dialogue) updateWatch(v);
  if (!dialogue) updateStrike(v);
  if (!dialogue) updateReunion(v);
  if (!dialogue) updateCover(v);
  if (!spectating()) return;
  // Venor is normally not playable. He can carry the player out once he reaches them.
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
  const { able, lines: extraction } = v.extraction;
  if (v.interrupted) {
    const missed = v.reunited ? [] : able.has('venor') ? reunionLines(v, able) : rowLines(SMOKE_ALONE, able);
    return openingScene('debrief', [...missed, ...extraction], then);
  }
  const outcome = v.ran ? 'earlySeen' : 'earlyUnseen';
  const cleared = v.initialEnemies.every(e => e.hp <= 0);
  const injuries = () => openingScene('earlyInjury/' + extraction.map(l => l.text).join('|'), extraction, then);
  if (v.extraction.carrier) return injuries();
  openingScene(outcome, openingCastLines(OPENING_OUTCOMES[outcome], able), () => {
    if (cleared) openingScene('earlyCleared', openingCastLines(OPENING_OUTCOMES.earlyCleared, able), injuries);
    else injuries();
  });
}

const churchDoor = () => travelSpots().find(p => p.id === 'church');
const openingChurchNearby = () => {
  if (depth !== 0 || !ctrl || ctrl.storyId !== 'player') return false;
  // at the way out, F leaves: it doesn't ask for a lesson
  if (interior) return interior.id === 'church' && !interior.preview && !atMeeting(ctrl) && !atExit(ctrl);
  const door = churchDoor();
  return door && dist(ctrl, door) < 3;
};
function openingBeatriceAvailable() {
  return inParty('nun') || residents.some(o => o.id === 'nun');
}
/** The refugees at the church can help once you have met them. */
const refugeesMet = () => !!story.done.survivors_meet;
function drawChurchOpeningPrompt() {
  if (!story?.opening?.hex || !refugeesMet() || dialogue || !openingChurchNearby()) return;
  if (story.opening.lesson || !openingBeatriceAvailable()) return;
  const p = interior ? ctrl : churchDoor();
  label(p.x, p.y, 86 * ZS, '[' + keyName(KB.interact) + '] ASK BEATRICE', '#7fe3ff');
}
const CHURCH_LESSONS = [
  [
    'fire_bolt',
    'Fire. Something small enough to aim.',
    'Clear the space in front of you. Breathe, and hold it where your eyes are.',
    'That was real flame. Let your hands settle before you try another one.',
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
  const [spell, , practice, learned] = CHURCH_LESSONS[index];
  openDialogue([openingLine('nun', practice)], () => {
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
function chooseChurchElement(m, question) {
  openReplies('nun', question, [
    ...CHURCH_LESSONS.map(([, request], i) => ({ text: request, pick: () => confirmElement(m, i, question) })),
    {
      text: 'I’d like a little time to think.',
      pick: () => {
        logReply('I’d like a little time to think.');
        if (!story.opening.seen.includes('lessonLater')) story.opening.seen.push('lessonLater');
        saveCampaign();
        openDialogue([openingLine('nun', 'Take it. Ask me again when you’re ready.')]);
      },
    },
  ]);
}
function confirmElement(m, index, question) {
  const [, request] = CHURCH_LESSONS[index],
    name = ['fire', 'water', 'air', 'earth'][index];
  openChoice(
    'Learn ' + name + '?',
    'Beatrice can only teach you one element. This choice is permanent.',
    () => {
      logReply(request);
      practiceMana(m, index);
    },
    () => chooseChurchElement(m, question)
  );
}
function openingInteract() {
  if (!story.opening?.hex || !refugeesMet() || !openingChurchNearby()) return false;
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
  const question = 'I can show you how to begin. Most people can call on one element. Which would you like to try?';
  openDialogue(
    [openingLine('player', 'Beatrice, could you show me how to use mana?'), openingLine('nun', question)],
    () => chooseChurchElement(storyPlayer(), question)
  );
}

function drawOpeningSmoke() {
  const v = story.venture;
  if (!v?.reunited && !v?.aftermath) return;
  const site = v.aftermath;
  const x = site ? v.x : v.from.x,
    y = site ? v.y : v.from.y;
  const p = toScreenZ(x, y, elevAt(Math.floor(x), Math.floor(y)));
  // Show a plume on the skyline even when the actual source is outside the camera.
  const sx = clamp(p.x, 60, VW - 60);
  const sy = clamp(p.y, 90, VH - 48);
  const img = smokeSprite();
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const phase = (time * 0.18 + i / 6) % 1;
    const size = (36 + 72 * phase) * ZS;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.67;
    ctx.drawImage(img, sx + phase * 44 - size / 2, sy - phase * 130 - size / 2, size, size);
  }
  ctx.restore();
}

/** The camp under the mage tower: stake wall, tents and fires, the stone armory in the middle and the tower behind.
 * `u` runs toward the trail and `v` across. Returns where the sword rests, and the gates the bombardment closes. */
function buildOpeningCamp({ gx, gy, level, W, clear, prop, turn }) {
  campPrefabs();
  const trail = (u, v) => {
    const [dx, dy] = turn(u, v),
      x = gx + dx,
      y = gy + dy;
    if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) return;
    clear(dx, dy);
    elev[y * MW + x] = level;
  };
  // the way round: out of the back gap and along one side to the front, always level and open
  const openRoute = head => {
    // pulling the camp in from the hex's edge can leave it up a cliff: grade a track down to the trail head
    const [u, v] = turn(12, 0),
      a = { x: gx + u + 0.5, y: gy + v + 0.5 },
      end = elevAt(Math.floor(head.x), Math.floor(head.y)),
      n = Math.ceil(dist(a, head));
    for (let k = 0; k <= n; k++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = Math.floor(a.x + ((head.x - a.x) * k) / n) + dx,
            y = Math.floor(a.y + ((head.y - a.y) * k) / n) + dy,
            i = y * MW + x;
          if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2 || map[i] === 9 || map[i] === T_BUILT) continue;
          map[i] = 0;
          flora[i] = 0;
          // whole half steps: a body climbs 0.5, no more
          elev[i] = Math.round((level + ((end - level) * k) / n) * 2) / 2;
        }
    for (let v = 4; v <= 11; v++) for (const u of [-10, -9]) trail(u, v);
    for (let u = -8; u <= 12; u++) for (const v of [9, 10, 11]) trail(u, v);
    // and inside: from the armory door to the back gap
    for (let u = -8; u <= -1; u++) for (let v = 3; v <= 6; v++) if (u > -3 || v > 2) trail(u, v);
    for (let v = 0; v <= 3; v++) for (const u of [-2, -1]) trail(u, v);
  };
  // which way a line across (or along) the camp runs on the map
  const across = turn(0, 1)[0] ? '_x' : '_y',
    along = turn(0, 1)[0] ? '_y' : '_x';
  const lay = (u, v, id) => prop(...turn(u, v), id);
  for (let v = -8; v <= 8; v++)
    for (const u of [-8, 8])
      if (!(u === 8 && Math.abs(v) <= 1) && !(u === -8 && v > 3 && v < 7))
        W(u, v, u === 8 && Math.abs(v) === 2 ? 'opening_gatepost' : 'opening_stakes' + across);
  for (let u = -7; u <= 7; u++)
    for (const v of [-8, 8])
      if (Math.abs(u - 2) > 1) W(u, v, Math.abs(u - 2) === 2 ? 'opening_gatepost' : 'opening_stakes' + along);
  // tents in two rows with a bedroll by each, two cook fires, and the baggage against the palisade
  // each tent covers three tiles toward the trail and two across
  for (const [u, v] of [
    [-6, -6],
    [3, -6],
    [3, 4],
    [0, 5],
  ]) {
    const xs = [],
      ys = [];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        const [x, y] = turn(u + i, v + j);
        clear(x, y);
        xs.push(x);
        ys.push(y);
      }
    prop(Math.min(...xs), Math.min(...ys), 'opening_tent' + along);
  }
  for (const [u, v] of [[-4, -4], [1, 4], [4, -4], [2, 4]]) lay(u, v, 'opening_bedroll' + across); // prettier-ignore
  for (const [u, v] of [
    [1, 1],
    [-1, -4],
  ])
    lay(u, v, 'opening_fire');
  for (const [u, v] of [
    [7, -7],
    [-7, -7],
    [7, 6],
  ])
    lay(u, v, 'opening_crates');
  for (const [u, v] of [
    [6, -7],
    [7, 7],
    [-7, -6],
  ])
    lay(u, v, 'opening_barrels');
  for (const [u, v] of [
    [6, -3],
    [6, 3],
  ])
    lay(u, v, 'opening_dummy');
  // the armory: tall stone at the back with the racks against it, low walls on the side you look in from
  const [cx, cy] = turn(-5, 0);
  for (let u = -7; u <= -3; u++)
    for (let v = -2; v <= 2; v++) {
      clear(...turn(u, v), 3);
      const door = u === -3 && v === 0,
        [dx, dy] = turn(u, v),
        ox = dx - cx,
        oy = dy - cy;
      if (!(u === -7 || u === -3 || Math.abs(v) === 2)) prop(dx, dy, 'opening_plank');
      else if (door) prop(dx, dy, 'opening_plank');
      else if (u === -3 && Math.abs(v) === 1) W(u, v, 'armory_doorpost');
      else if (ox === 2 || oy === 2) W(u, v, 'armory_wall_low');
      else if (ox === -2 && oy === -2) W(u, v, 'armory_pillar');
      else if (ox === 0)
        W(u, v, 'armory_hung_y'); // on the back wall that faces +y
      else if (oy === 0) W(u, v, 'armory_hung_x');
      else W(u, v, 'armory_wall');
    }
  for (let du = -1; du <= 1; du++)
    for (let dv = -1; dv <= 1; dv++) {
      const x = cx + du,
        y = cy + dv;
      const [a, b] = turn(1, 0); // toward the door
      if ((du === 0 && dv === 0) || (du === a && dv === b)) continue;
      // against whichever walls are tall, so nothing stands between you and the sword
      if (du === -1 && dv === -1) prop(x, y, 'armory_spears');
      else if (du === -1) prop(x, y, 'armory_rack_y');
      else if (dv === -1) prop(x, y, du === 1 ? 'armory_stores' : 'armory_rack_x');
    }
  // setting furniture down cleared the floor under it back to grass
  for (let u = -6; u <= -4; u++) for (let v = -1; v <= 1; v++) map[(gy + turn(u, v)[1]) * MW + gx + turn(u, v)[0]] = 3;
  // the tower: a broken ring of old stone behind the camp, tall on its far side, its doorway toward the camp
  const [tx, ty] = turn(-13, 5);
  for (let u = -15; u <= -11; u++)
    for (let v = 3; v <= 7; v++) {
      const r = Math.hypot(u + 13, v - 5);
      if (r > 2.4) continue;
      trail(u, v);
      clear(...turn(u, v), 3);
      const [dx, dy] = turn(u, v);
      const near = dx - tx + (dy - ty) > 0;
      if (r > 1.4 && !(u === -11 && v === 5)) W(u, v, near ? 'tower_stub' : (u + v) % 2 ? 'tower_rune' : 'tower_wall');
    }
  lay(-13, 5, 'tower_crystal');
  // Posts, crates and the like are narrower than their tile, but a route is found by whole tiles: a body that slips into
  // the spare room gets stuck there. Each of these fills its tile.
  const filled = /^(opening_(stakes|gatepost|tent|crates|barrels|dummy)|tower_crystal)/;
  for (const inst of worldPrefabs)
    if (filled.test(inst.id))
      for (let y = inst.y; y < inst.y + inst.d; y++)
        for (let x = inst.x; x < inst.x + inst.w; x++)
          (prefabSolidCells[y * MW + x] ||= []).push({
            x0: x,
            y0: y,
            x1: x + 1,
            y1: y + 1,
            z0: inst.z,
            z1: inst.z + 1.2,
          });
  const gate = (u, v) => {
    const [dx, dy] = turn(u, v);
    return { x: gx + dx + 0.5, y: gy + dy + 0.5 };
  };
  return {
    openRoute,
    spot: turn(-5, 0),
    gates: [gate(8, 0), gate(2, 8), gate(2, -8)],
    back: gate(-9, 5),
    centre: gate(0, 0),
  };
}
