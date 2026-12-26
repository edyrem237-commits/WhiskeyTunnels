// The people of the home village: groups that turn up as the campaign goes on (`residents` in data/story.json). They follow local
// routines and talk on the interact key. A group with an unplayed 'meet' event is marked
// from the edge of the screen until you walk up to it.
/** People standing in the village right now; empty everywhere else. */
let residents = [];
const TALK_RANGE = 1.9;
const MEET_RANGE = 6.5;

const residentGroups = () =>
  /** @type {[string, any][]} */ (Object.entries(STORY.residents || {}).filter(e => e[1].people));
const groupHere = G => story.completed >= (G.fromVenture ?? 1);
/** A body Dolls can draw. It is no party member: it has no turn in combat, vision or the save. */
function makeResident(def, group, x, y) {
  return {
    npc: true,
    ai: true,
    routine: /** @type {ReturnType<typeof planResident> | null} */ (null),
    team: 'party',
    id: def.id,
    storyId: def.id,
    group,
    name: def.name || def.id,
    cid: def.wears || 'villager', // a class id borrows that class's clothes
    c: { color: def.color || '#7a6a55', stamina: 1 },
    gender: def.gender || 'Unspecified',
    hair: def.hair || null,
    hairColor: def.hairColor || null,
    eyes: def.eyes || null,
    eyeColor: def.eyeColor || 'default',
    brows: def.brows || 'default',
    mouth: def.mouth || null,
    beard: def.beard || 'none',
    mustache: def.mustache || 'none',
    blemish: def.blemish || 'none',
    faceAcc: Array.isArray(def.faceAcc) ? def.faceAcc.slice(0, 3) : [],
    outfit: def.outfit || null,
    size: def.size || 1,
    indoors: false,
    wetT: 0,
    talk: def.talk || [],
    said: 0,
    works: def.works || null, // prefab of the building this person runs once it stands
    stays: !!def.stays, // never moves into a house
    hand: !!def.hand, // can be given a job (js/34-manage.js)
    home: null, // site id of the building they live in
    eq: {},
    hp: 1,
    maxhp: 1,
    sta: 1,
    r: 0.3 * (def.size || 1),
    x,
    y,
    z: elevAt(Math.floor(x), Math.floor(y)),
    face: def.face ?? Math.PI / 4,
    rest: def.face ?? Math.PI / 4,
    bob: 0,
    stride: 0,
  };
}
/** The wagons and crates of the groups that have arrived by now. Called once, after buildVillage. */
function placeGroupProps() {
  for (const [, G] of residentGroups()) {
    if (!groupHere(G)) continue;
    for (const p of G.props || []) {
      ensurePrefab(p.id);
      addPrefabInstance(p.id, G.x + p.x, G.y + p.y, p.rot || 0);
    }
  }
}
/** The searchKey() the residents were placed for. */
let placedFor = 0;
/** Put everyone who has arrived where they belong now. Also called when a building is finished. */
function placeResidents() {
  const said = new Map(residents.map(o => [o.id, o.said]));
  residents = [];
  placedFor = searchKey();
  for (const [id, G] of residentGroups()) {
    if (!groupHere(G)) continue;
    // whoever has joined the party no longer stands about the village
    const at = groupOrigin(G);
    for (const d of groupPeople(G)) {
      if (party.some(m => m.storyId === d.id)) continue;
      let x = at.x + d.x,
        y = at.y + d.y;
      // the manor courtyard has a fountain and garden in it
      if (at !== G) ({ x, y } = freeNear(x, y, 8, residents) || { x, y });
      residents.push(makeResident(d, id, x, y));
    }
  }
  for (const d of newcomers()) residents.push(makeResident(d, 'newcomers', d.x, d.y));
  if (story.burned) houseResidents();
  residents.forEach((o, index) => {
    o.said = said.get(o.id) || 0;
    // Rebuilt shopkeepers stay at their doorsteps so the village services remain available.
    if (o.id === 'trader' || (o.works && hasBuilt(o.works))) return;
    const G = STORY.residents[o.group];
    o.routine = planResident(o, o.home || !G ? o : groupOrigin(G), index);
  });
}
/** The person a dialogue line names, whether or not they are in the village yet. */
function residentById(id) {
  if (id === 'newcomer') id = 'newcomer_' + (story?.town?.newcomers || 1); // whoever came last
  const here = residents.find(o => o.id === id);
  if (here) return here;
  const late = newcomers().find(d => d.id === id);
  if (late) return makeResident(late, 'newcomers', 0, 0);
  for (const [group, G] of residentGroups())
    for (const d of G.people) if (d.id === id) return makeResident(d, group, 0, 0);
  const other = venturePerson(id);
  return other ? makeResident(other, 'venture', 0, 0) : null;
}
/** The unplayed 'meet' event of a group that is here, or undefined. */
const meetEvent = id => (STORY.events || []).find(ev => ev.group === id && storyEventMatches(ev, 'meet'));

// Check short routes once when the village is built. All destinations connect through the resident's camp spot.
function residentStop(o, x, y) {
  for (let f = 1; f >= 0.25; f -= 0.25) {
    const px = o.x + (x - o.x) * f,
      py = o.y + (y - o.y) * f,
      steps = Math.ceil(Math.hypot(px - o.x, py - o.y) * 4);
    let clear = true;
    for (let i = 1; i <= steps; i++) {
      const sx = o.x + ((px - o.x) * i) / steps,
        sy = o.y + ((py - o.y) * i) / steps;
      if (blocked(o, sx, sy, o.z) || elevAt(Math.floor(sx), Math.floor(sy)) !== o.z) {
        clear = false;
        break;
      }
    }
    if (clear) return { x: px, y: py };
  }
  return { x: o.x, y: o.y };
}

function planResident(o, group, index) {
  const angle = index * 2.399963,
    random = mulberry32(story.seed ^ Math.imul(Math.floor(group.x) + index, 0x9e3779b1)),
    home = { x: o.x, y: o.y };
  const work = residentStop(o, o.x + 7 * Math.cos(angle), o.y + 7 * Math.sin(angle));
  const gather = residentStop(o, group.x + 2.6 * Math.cos(angle), group.y + 2.6 * Math.sin(angle));
  // Use the sheltered side of the camp, near the ruins or wagons. Keep the shopkeeper at the shop.
  const shelter = residentStop(o, o.x - 1.5, o.y - 4);
  return {
    home,
    work,
    gather,
    shelter,
    goal: home,
    leg: home,
    offset: (random() - 0.5) * 10,
    next: time + random() * 0.25,
    stepAt: time,
    threatUntil: -1,
    refuge: shelter,
    stops: [home, work, gather, shelter],
    chat: null,
    chatUntil: -1,
  };
}

function updateResidentIntent(o, plan) {
  const day = (dayTime + plan.offset + CYCLE_SECONDS) % CYCLE_SECONDS;
  for (const enemy of ents) {
    if (enemy.team !== 'enemy' || enemy.hp <= 0) continue;
    const dx = enemy.x - o.x,
      dy = enemy.y - o.y;
    if (dx * dx + dy * dy < 100) {
      plan.threatUntil = time + 4;
      let best = -1;
      for (const stop of plan.stops) {
        const ex = enemy.x - stop.x,
          ey = enemy.y - stop.y;
        const distance = ex * ex + ey * ey;
        if (distance > best) {
          best = distance;
          plan.refuge = stop;
        }
      }
      break;
    }
  }
  const rain = weather.type === 'rainy' || weather.type === 'thunder';
  const goal =
    plan.threatUntil > time
      ? plan.refuge
      : rain
        ? plan.shelter
        : day < 70 || day >= DAY_SECONDS + 20
          ? plan.home
          : day < 220
            ? plan.work
            : plan.gather;
  if (goal !== plan.goal) {
    plan.goal = goal;
    plan.leg = plan.home;
    plan.chat = null;
  }
  if (plan.chatUntil <= time) plan.chat = null;
  // During gatherings, two idle neighbors may stop and face one another for a few seconds.
  if (
    goal === plan.gather &&
    !plan.chat &&
    time >= plan.chatUntil + 8 &&
    Math.hypot(o.x - goal.x, o.y - goal.y) < 0.2
  ) {
    for (const other of residents) {
      const p = other.routine;
      if (other === o || other.group !== o.group || !p || p.chat || p.goal !== p.gather || time < p.chatUntil + 8)
        continue;
      if (Math.hypot(other.x - p.goal.x, other.y - p.goal.y) > 0.2 || Math.hypot(other.x - o.x, other.y - o.y) > 3.1)
        continue;
      plan.chat = other;
      p.chat = o;
      plan.chatUntil = p.chatUntil = time + 4;
      break;
    }
  }
}

function updateResident(o, dt) {
  const dx = ctrl.x - o.x,
    dy = ctrl.y - o.y,
    close = dx * dx + dy * dy < 24 * 24,
    sx = (o.x - o.y) * HW - camSX + VW / 2,
    sy = (o.x + o.y) * HH - camSY + VH / 2 - o.z * Z_PX,
    active = close || (sx > -90 && sx < VW + 90 && sy > -90 && sy < VH + 120);
  if (shelterResident(o, dt, active)) return;
  const plan = o.routine;
  if (!active && (!plan || time < plan.next)) return;
  let facing = o.rest,
    nearest = 4,
    talking = false;
  if (active) {
    for (const m of party) {
      if (m.hp <= 0) continue;
      const dx = m.x - o.x,
        dy = m.y - o.y,
        d = Math.hypot(dx, dy);
      if (d < nearest) {
        nearest = d;
        facing = Math.atan2(dy, dx);
      }
      if (m === ctrl && d < TALK_RANGE) talking = true;
      const gap = m.r + o.r - d;
      if (gap > 0 && d > 0) moveBody(m, (dx / d) * gap, (dy / d) * gap);
    }
  }
  let walked = 0;
  if (plan) {
    if (time >= plan.next) {
      updateResidentIntent(o, plan);
      plan.next = time + (active ? 0.25 : 0.9);
    }
    const elapsed = Math.min(active ? dt : 0.9, Math.max(dt, time - plan.stepAt));
    plan.stepAt = time;
    const chat = plan.chat;
    if (chat && chat.routine.chat === o && !talking) facing = Math.atan2(chat.y - o.y, chat.x - o.x);
    if ((!talking || plan.threatUntil > time) && !chat) {
      if (Math.hypot(plan.leg.x - o.x, plan.leg.y - o.y) < 0.08) plan.leg = plan.goal;
      const mx = plan.leg.x - o.x,
        my = plan.leg.y - o.y,
        distance = Math.hypot(mx, my);
      if (distance >= 0.04) {
        const step = Math.min(distance, elapsed * (plan.threatUntil > time ? 2.7 : 1.45));
        const x = o.x,
          y = o.y;
        // Distant residents still respect buildings, but do one coarse movement update per schedule tick.
        moveBody(o, (mx * step) / distance, (my * step) / distance);
        walked = Math.hypot(o.x - x, o.y - y);
        if (walked > 0.001) facing = Math.atan2(o.y - y, o.x - x);
      }
    }
  }
  if (active) {
    updateWalkBob(o, dt, walked, o.stride);
    o.face += Math.atan2(Math.sin(facing - o.face), Math.cos(facing - o.face)) * Math.min(1, dt * 6);
  } else {
    o.bob = 0;
    o.face = facing;
  }
}

function updateResidents(dt) {
  if (interior && !interior.preview && raining()) welcome(interior.waiting()); // rain that starts while you are in
  if (depth !== 0) return;
  if (!interior && placedFor !== searchKey()) placeResidents();
  if (!residents.length) return;
  let meet = null;
  for (const o of residents) {
    updateResident(o, dt);
    const dx = o.x - ctrl.x,
      dy = o.y - ctrl.y;
    // out of the rain they are met inside the church, not on their way there
    const waits = !interior && raining() && sheltersIn(o);
    if (!meet && !waits && dx * dx + dy * dy < MEET_RANGE * MEET_RANGE && meetEvent(o.group)) meet = o.group;
  }
  if (meet) storyTrigger('meet', saveCampaign, meet);
}

/** Whoever is close enough to talk to and has something to say. */
function nearResident(m) {
  let best = null,
    bd = TALK_RANGE;
  if (story && depth === 0 && m)
    for (const o of residents) {
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < bd && o.talk.length && !o.indoors) {
        bd = d;
        best = o;
      }
    }
  return best;
}
/** Say this person's next line; they go round in order. */
function talkTo(o) {
  o.face = Math.atan2(ctrl.y - o.y, ctrl.x - o.x);
  if (o.routine) o.routine.chat = null;
  const text = o.talk[o.said % o.talk.length],
    src = talkPath(o);
  o.said++;
  openDialogue(
    [{ speaker: o.id, text }],
    recruitOffer(o),
    src,
    Math.max(0, (WT_editGet(EDIT_FILES, src) || []).indexOf(text))
  );
}

function queueResidents() {
  for (const o of residents) {
    if (o.indoors) continue;
    const v = visFade[Math.floor(o.y) * MW + Math.floor(o.x)];
    const s = toScreen(o.x, o.y);
    if (v > 0.05 && s.x > -60 && s.x < VW + 60 && s.y > -20 && s.y < VH + 100) dpush(o.x + o.y).ent = o;
  }
}
function drawResident(o) {
  const s = toScreenZ(o.x, o.y, o.z),
    r = o.r;
  ctx.save();
  ctx.globalAlpha = visFade[Math.floor(o.y) * MW + Math.floor(o.x)];
  if (softLight()) contactShadow(o.x, o.y, o.z, r);
  else
    poly(
      [
        toScreenZ(o.x - r, o.y - r, o.z),
        toScreenZ(o.x + r, o.y - r, o.z),
        toScreenZ(o.x + r, o.y + r, o.z),
        toScreenZ(o.x - r, o.y + r, o.z),
      ],
      'rgba(0,0,0,.45)'
    );
  ctx.translate(s.x, s.y);
  ctx.scale(o.size, o.size);
  const flat = toScreen(o.x, o.y);
  ctx.translate(-flat.x, -flat.y);
  Dolls.prepare(o);
  if (o.instrument) drawInstrument(o, 30 * ZS, 'back');
  Dolls.body(o, 30 * ZS);
  if (o.instrument) drawInstrument(o, 30 * ZS, 'front');
  ctx.restore();
  if (o.routine?.chat?.routine.chat === o && !dialogue && Math.hypot(o.x - ctrl.x, o.y - ctrl.y) > TALK_RANGE)
    label(o.x, o.y, 66 * ZS * o.size, '…', '#f0ede4');
}
function drawResidentPrompts() {
  if (!story || depth !== 0 || dialogue || state !== 'play') return;
  const o = atGate(ctrl) || atBoard(ctrl) ? null : nearResident(ctrl);
  if (o) label(o.x, o.y, 66 * ZS * o.size + 10, '[' + keyName(KB.interact) + '] ' + o.name.toUpperCase(), '#7fe3ff');
}
function drawResidentPointers() {
  if (!story || depth !== 0 || dialogue || interior) return;
  for (const [id, G] of residentGroups())
    if (groupHere(G) && meetEvent(id))
      drawEdgePointer(groupOrigin(G).x, groupOrigin(G).y, (G.label || id).toUpperCase());
}
