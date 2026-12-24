// First venture progression. Campaigns already using the relic route keep that route.
const OPENING_SITES = {
  bow: {
    lead: [
      ['venor', 'Smell that? Old fish and wet fur. The cave’s just ahead.'],
      ['player', 'You want me to take a bow off a bear.'],
      [
        'venor',
        'I want you to borrow from one. You can’t argue with it and your dagger will only annoy it, so it can’t know you were there.',
      ],
    ],
    watch: [
      ['player', 'I can see the mouth of the cave.'],
      [
        'venor',
        'Two are asleep inside. Stay low, don’t run, and listen before each step. Feet carry further than you think.',
      ],
    ],
    smoke: [
      'Now the cave’s burning too.',
      'Whoever threw that stone wasn’t done. Don’t stop to watch it.',
      'Let’s get word home that nobody should come this way.',
    ],
    report: 'People came from the tower road and the camp. Both burned. The paths up to them are closed.',
    reply: 'Then we tell anyone asking for the tome or the sword to stay clear.',
    revisit: [
      'The bow’s still under there. I can barely make out the entrance.',
      'That’s what one stone did. The ground’s still loose, so look from here.',
      'We can come away knowing why we left.',
    ],
  },
  tome: {
    lead: [
      ['venor', 'There’s the tower. The hut beside it is the part that still has a roof.'],
      ['player', 'And about half a dozen orcs.'],
      [
        'venor',
        'You asked for so long I wanted it to be worth the asking. Orcs see what’s in front of them. Don’t be in front of them.',
      ],
    ],
    watch: [
      ['player', 'That’s the hut. I can get there through the grass.'],
      ['venor', 'Stay low. If the door looks crowded, there’s a gap in the back wall. And remember the way out.'],
    ],
    smoke: [
      'Now the hut’s burning too.',
      'Whoever threw that stone wasn’t done. Don’t stop to watch it.',
      'People on this trail will need to be warned.',
    ],
    report:
      'Someone saw smoke over the cave. Then people came in from the camp road. Both places burned, and neither path is passable.',
    reply: 'We’ll have to leave the bow and the sword where they are.',
    revisit: [
      'That was the door. The tome was just inside.',
      'I still hear that stone coming in. Come away from what’s left of the wall.',
      'We can leave it here. Someone may still need us at home.',
    ],
  },
  sword: {
    lead: [
      ['venor', 'Smoke and bad singing. That’s our sellswords.'],
      ['player', 'Couldn’t we just ask them for the sword?'],
      ['venor', 'They’d sell it back to you after they took your boots. This one you earn.'],
    ],
    watch: [
      ['player', 'The camp’s just ahead. I’ll look for a way in.'],
      [
        'venor',
        'Hired swords watch the front, because that’s what they’re paid to look like they’re doing. Go round, and find a gap you can use twice.',
      ],
    ],
    smoke: [
      'Now the camp’s burning too.',
      'Whoever threw that stone wasn’t done. Don’t stop to watch it.',
      'We’ll tell the others what we saw when we get back.',
    ],
    report: 'The cave road and the track to the tower are closed. Both sites burned. Nobody here saw how it started.',
    reply: 'So there’s no going after the bow or the tome. I’ll pass the word.',
    revisit: [
      'That was the way into the room with the sword.',
      'One stone did all that. Don’t trust anything still standing over it.',
      'Stay on the clear ground. We’ve seen enough.',
    ],
  },
};
const OPENING_OUTCOMES = {
  unseen: [
    'They never saw me. I wish I had something to show for it.',
    'I watched you the whole way and not one head turned. Empty hands aren’t your fault. You did your part.',
    'You paid attention. You can do that again, wherever we go next.',
  ],
  unseenCleared: [
    'Nobody raised an alarm. There’s nobody left who could.',
    'You cleared it and I barely heard a thing. I’ll be sorry about the weapon on my own time.',
    'You kept your head through it. Remember how that felt when we get home.',
  ],
  seen: [
    'I let them see me. There were still people between us and the weapon room.',
    'They did. Remember where you were standing when the first head turned. We’ll go over it once we’re clear.',
    'Watch the return trail. We can make the rest of the walk more carefully.',
  ],
  seenCleared: [
    'They saw me, but I got through the whole camp.',
    'I heard the alarm and thought I’d be hauling you out. By the time I got there, you’d cleared it. I didn’t see that coming.',
    'You held your ground. Save enough of that strength for the walk home.',
  ],
  earlyUnseen: [
    'I couldn’t see a good way in, so I turned back.',
    'You chose while you still had a choice. That’s most of the job. We can look again.',
    'We have the trail back. Take that much with you.',
  ],
  earlySeen: [
    'They saw me before I could reach the weapon.',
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
  const site = OPENING_SITES[v.relic];
  const lines = v.aftermath ? openingCastLines(site.revisit, openingAble()) : rowLines(site.lead, openingAble());
  openingScene((v.aftermath ? 'revisit/' : 'brief/') + v.relic, lines);
}
function openingExitText() {
  const v = story.venture;
  if (v.aftermath) return 'Return to the village?';
  if (v.interrupted) return 'Follow the trail home and warn the village?';
  return 'Return without reaching the weapon room? You can try again.';
}
function openingGoalText(v, name) {
  if (v.aftermath) return 'Return to the village along the trail';
  if (v.interrupted)
    return v.watch?.on && !v.reunited
      ? 'The weapon is buried. Smoke toward home: get back to Venor'
      : 'Smoke toward home: get back to the trail head';
  return (v.ran ? 'Spotted. ' : '') + 'Reach the room with the ' + name + '  ·  ' + keyName(KB.slide) + ': crouch';
}
function interruptOpening() {
  const v = story.venture;
  if (!v?.opening || v.interrupted || v.aftermath) return !!v?.opening;
  v.interrupted = true;
  for (const p of story.pedestals) p.taken = true;
  openingScene('interruption', strikeLines(v, openingAble()));
  return true;
}
// Stand-in lines, written by Claude for the designer to replace.
/** At the wrecked room: whoever is left shouts, then you. Venor is back up the trail and says nothing here. */
function strikeLines(v, able) {
  const lines = [];
  const alive = kind => v.initialEnemies.filter(e => e.hp > 0 && String(e.type).startsWith(kind)).length;
  const shout = (speaker, rows, n) => rows.slice(0, n).forEach(text => lines.push(openingLine(speaker, text)));
  shout('Orc', ['Sky’s falling! Run!', 'What was that?! Get away from it!'], alive('orc'));
  shout('Mercenary', ['What in blazes was that?!', 'Hold your posts! Nobody moves until we know!'], alive('mercenary'));
  const room = 'The whole room’s gone.';
  if (able.has('venor'))
    lines.push(openingLine('player', room + ' And that’s smoke, over toward home. I need to get back to Venor.'));
  else {
    lines.push(openingLine('player', room + ' And that smoke is toward home. I have to get back.'));
    if (able.has('nun')) lines.push(openingLine('nun', 'Then leave it. There may be people hurt. Come.'));
  }
  return lines;
}
/** What the two of you make of it, once you are back beside him. */
function reunionLines(v, able) {
  return rowLines(
    [
      ['venor', 'That was a catapult. I heard it go clean over my head. You whole, kid?'],
      ['player', 'I’m whole. The ' + v.relic + ' isn’t coming with me. It’s under burning rubble.'],
      ['venor', 'Then it stays there. Look past my shoulder. That smoke’s coming from home.'],
      ['player', 'That’s a lot of smoke.'],
      ['venor', 'Dark, and still climbing. Something’s feeding it. We go now, the way we came.'],
    ],
    able
  );
}
function updateReunion(v) {
  if (!v.interrupted || v.reunited || ctrl.hp <= 0) return;
  if (!party.some(m => m !== ctrl && m.storyId === 'venor' && m.hp > 0 && dist(m, ctrl) < 5)) return;
  v.reunited = true;
  openingScene('reunion', reunionLines(v, openingAble()));
}
/** Caught while he was back up the trail: he has his say when he reaches you. */
function updateCaughtTalk(v) {
  if (!v.tellCaught || !party.some(m => m.storyId === 'venor' && m.hp > 0 && dist(m, ctrl) < 6)) return;
  v.tellCaught = false;
  storyTrigger('spotted');
}

// ---------- Venor's watch ----------
// On the first venture Venor walks in with you, then stops short of their reach and watches from there. Until you are
// seen nobody can pick him out, so whether you are caught is down to you.
const WATCH = { clear: 12, join: 3, leash: 5 };
/** A spot on the way in, just before any of them could see it. */
function watchSpot(v) {
  const path = findPath(v.from.x, v.from.y, v.x, v.y, (x, y) => Math.hypot(x + 0.5 - v.x, y + 0.5 - v.y) < 6) || [];
  let spot = v.from;
  for (const n of path) {
    if (dist(n, v) < STRIKE.range + 4 || v.initialEnemies.some(e => dist(n, e) < WATCH.clear)) break;
    spot = n;
  }
  return { x: spot.x, y: spot.y, on: false };
}
const venorUnseen = m => {
  const v = story?.venture;
  return !!(v?.opening && !v.ran && !v.aftermath && m.storyId === 'venor' && m.ai);
};
/** He stays put while you go on alone. Turning back, falling or being seen brings him to you. */
function venorWatching(m) {
  const v = story?.venture;
  if (!v?.watch?.on || v.reunited || !venorUnseen(m) || !ctrl || ctrl.hp <= 0 || ctrl === m) return false;
  return dist(ctrl, v) < dist(v.watch, v) + WATCH.leash;
}
function holdWatch(m, sp) {
  const w = story.venture.watch;
  m.blocking = false;
  if (stealthWalk(m, w, sp)) m.face = Math.atan2(story.venture.y - m.y, story.venture.x - m.x);
}
function updateWatch(v) {
  const w = v.watch;
  if (!w || w.on || v.ran || v.interrupted || v.strike || ctrl.hp <= 0) return;
  if (dist(ctrl, w) > WATCH.join && dist(ctrl, v) > dist(w, v)) return;
  if (!party.some(m => m.storyId === 'venor' && m.hp > 0 && m.ai)) return;
  w.on = true;
  // stand-in lines; his last one follows the designer's wording
  const stay = [
    'venor',
    'Two of us is too many, kid. They’d spot us. I’ll hold here and watch over you. Good practice, anyway.',
  ];
  openingScene('watch/' + v.relic, rowLines([...OPENING_SITES[v.relic].watch, stay], openingAble()));
}

// ---------- the catapult stone ----------
// As you near the weapon, a stone from far off flattens its room. It doesn't give you away.
const STRIKE = { range: 7, flight: 1.3, settle: 2.2, radius: 2.8, hutRadius: 3.4 };
const RUBBLE = 'opening_rubble';
function rubblePrefab() {
  const box = (x, y, z, w, d, h, color, solid) => ({ x, y, z, w, d, h, color, part: 'prop', solid });
  PREFABS[RUBBLE] ||= {
    w: 1,
    d: 1,
    category: 'prop',
    boxes: [
      box(0, 0, 0, 1, 1, 0.3, '#3b3530', false),
      box(0.08, 0.12, 0.3, 0.5, 0.4, 0.55, '#57504a', false),
      box(0.45, 0.48, 0.3, 0.45, 0.42, 0.35, '#2a2522', false),
      box(0.15, 0.55, 0.85, 0.7, 0.14, 0.14, '#1c1917', false),
    ],
  };
}
/** The weapon's room as burning rubble that nobody can walk into. */
function wreckWeaponRoom(v) {
  const R = v.relic === 'tome' ? STRIKE.hutRadius : STRIKE.radius;
  const off = (x, y) => Math.hypot(x - v.x, y - v.y);
  rubblePrefab();
  for (const inst of worldPrefabs) {
    const d = off(inst.x + 0.5, inst.y + 0.5);
    if (inst.id === 'pedestal' && d < R) inst.boxes = [];
    else if (d < R + 1.5) burnPrefab(inst, 0.1);
  }
  story.pedestals = [];
  v.flames = [];
  for (let y = Math.floor(v.y - R); y <= v.y + R; y++)
    for (let x = Math.floor(v.x - R); x <= v.x + R; x++) {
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
  // anyone standing where it came down is thrown clear
  for (const o of [...party, ...ents]) {
    if (o.hp <= 0 || off(o.x, o.y) > R + o.r) continue;
    const at = clearSpot(v, Math.atan2(o.y - v.y, o.x - v.x), R + 1);
    o.x = at.x;
    o.y = at.y;
    o.path = null;
    if (o.post) o.post = { x: at.x, y: at.y, face: o.post.face };
  }
}
/** Open ground about `far` from the weapon, as near the given bearing as there is. */
function clearSpot(v, bearing, far) {
  for (let turn = 0; turn < 24; turn++) {
    const a = bearing + ((turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * Math.PI) / 12;
    for (let d = far; d < far + 5; d++) {
      const x = v.x + Math.cos(a) * d,
        y = v.y + Math.sin(a) * d;
      if (x > 2 && y > 2 && x < MW - 2 && y < MH - 2 && !solidAt(x, y) && !prefabBlocksAt(x, y, v.z)) return { x, y };
    }
  }
  return { x: v.from.x, y: v.from.y };
}
function strikeImpact(v) {
  v.strike.hit = true;
  wreckWeaponRoom(v);
  // orcs and beasts run from it; mercenaries stand where they were posted
  for (const e of v.initialEnemies) {
    if (e.hp <= 0 || !e.post || String(e.type).startsWith('mercenary')) continue;
    // away from where it landed, and away from you so that running doesn't walk it into you
    const off = Math.max(1, dist(e, v)),
      you = Math.max(1, dist(e, ctrl));
    const bearing = Math.atan2((e.y - v.y) / off + (1.5 * (e.y - ctrl.y)) / you, (e.x - v.x) / off + (1.5 * (e.x - ctrl.x)) / you); // prettier-ignore
    e.flee = clearSpot(v, bearing, Math.max(9, off + 6));
    e.fleeT = 5;
    e.aggro = e.asleep = e.urgent = false;
    e.aware = 0;
    e.st = 'chase';
    e.path = e.anim = null;
  }
  fx.push({ kind: 'ring', x: v.x, y: v.y, z: v.z, r: 4, t: 0.5, c: '#d8b878' });
  for (const f of v.flames) fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.6, c: '#8a6a3a' });
  sfx('amb_rumble');
  v.impactAt = performance.now();
  joltCamera();
  banner('THE ROOM IS HIT · SMOKE TOWARD HOME', '#f2b28b');
}
function updateStrike(v) {
  if (v.interrupted || v.aftermath) return;
  if (!v.strike) {
    if (ctrl.hp > 0 && dist(ctrl, v) < STRIKE.range) {
      v.strike = { t0: time, hit: false };
      banner('SOMETHING IS COMING DOWN', '#f2b28b');
      sfx('amb_rumble');
    }
    return;
  }
  const t = time - v.strike.t0;
  if (!v.strike.hit && t >= STRIKE.flight) strikeImpact(v);
  else if (v.strike.hit && t >= STRIKE.flight + STRIKE.settle) interruptOpening();
}
/** Three hard frames as it lands: the picture in negative, then white, then black, with lines from the hit. */
function drawImpact(v) {
  const ms = performance.now() - (v.impactAt ?? -1e9);
  if (ms > 520) return;
  const at = toScreenZ(v.x, v.y, v.z);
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
/** The stone in the air, then the fires where it landed. */
function drawStrike() {
  const v = story.venture;
  if (!v?.opening) return;
  if (v.strike && !v.strike.hit) {
    const at = toScreenZ(v.x, v.y, v.z),
      k = clamp((time - v.strike.t0) / STRIKE.flight, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + 0.3 * k) + ')';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y, (10 + 26 * k) * ZS, (5 + 13 * k) * ZS, 0, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = '#57504a';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(at.x - (1 - k) * 420 * ZS, at.y - (1 - k * k) * 340 * ZS, 20 * ZS, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  if (v.aftermath) return;
  // a burning room shows through the dark
  for (const f of v.flames || []) {
    const p = toScreenZ(f.x, f.y, v.z + 0.7);
    drawFlameCluster(p.x, p.y, 1, f.x * 13.7 + f.y * 7.3, ZS * 1.3, 0.92, weather.wind || 0);
  }
  drawImpact(v);
}
function updateOpening(v) {
  if (!dialogue) updateCaughtTalk(v);
  if (!dialogue) updateWatch(v);
  if (!dialogue) updateStrike(v);
  if (!dialogue) updateReunion(v);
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
  const missed = v.reunited || !v.watch?.on || !able.has('venor') ? [] : reunionLines(v, able);
  openingScene('debrief', [...missed, ...lines, ...extraction], () => {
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
  const question = 'I can show you how to begin. Most people can call on one element. Which would you like to try?';
  openDialogue(
    [openingLine('player', 'Beatrice, could you show me how to use mana?'), openingLine('nun', question)],
    () => chooseChurchElement(storyPlayer(), question)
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
