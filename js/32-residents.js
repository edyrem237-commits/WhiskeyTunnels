// The people of the home village: groups that turn up as the campaign goes on (`residents` in data/story.json). They stand
// at their spots, face whoever comes near and talk on the interact key. A group with an unplayed 'meet' event is marked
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
    size: def.size || 1,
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
/** Put everyone who has arrived where they belong now. Also called when a building is finished. */
function placeResidents() {
  const said = new Map(residents.map(o => [o.id, o.said]));
  residents = [];
  for (const [id, G] of residentGroups()) {
    if (!groupHere(G)) continue;
    for (const d of G.people) residents.push(makeResident(d, id, G.x + d.x, G.y + d.y));
  }
  for (const d of newcomers()) residents.push(makeResident(d, 'newcomers', d.x, d.y));
  if (story.burned) houseResidents();
  for (const o of residents) o.said = said.get(o.id) || 0;
}
/** The person a dialogue line names, whether or not they are in the village yet. */
function residentById(id) {
  const here = residents.find(o => o.id === id);
  if (here) return here;
  const late = newcomers().find(d => d.id === id);
  if (late) return makeResident(late, 'newcomers', 0, 0);
  for (const [group, G] of residentGroups())
    for (const d of G.people) if (d.id === id) return makeResident(d, group, 0, 0);
  return null;
}
/** The unplayed 'meet' event of a group that is here, or undefined. */
const meetEvent = id => (STORY.events || []).find(ev => ev.group === id && storyEventMatches(ev, 'meet'));

function updateResidents(dt) {
  if (!residents.length || depth !== 0) return;
  for (const o of residents) {
    let to = o.rest,
      bd = 4;
    for (const m of party) {
      const dx = m.x - o.x,
        dy = m.y - o.y,
        d = Math.hypot(dx, dy);
      if (d < bd) {
        bd = d;
        to = Math.atan2(dy, dx);
      }
      // they stand their ground: walking into one slides you around
      const gap = m.r + o.r - d;
      if (gap > 0 && d > 0) moveBody(m, (dx / d) * gap, (dy / d) * gap);
    }
    o.face += Math.atan2(Math.sin(to - o.face), Math.cos(to - o.face)) * Math.min(1, dt * 6);
  }
  for (const [id] of residentGroups()) {
    const near = residents.some(o => o.group === id && Math.hypot(o.x - ctrl.x, o.y - ctrl.y) < MEET_RANGE);
    if (!near || !meetEvent(id)) continue;
    storyTrigger('meet', saveCampaign, id);
    return;
  }
}
/** Whoever is close enough to talk to and has something to say. */
function nearResident(m) {
  let best = null,
    bd = TALK_RANGE;
  if (story && depth === 0 && m)
    for (const o of residents) {
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < bd && o.talk.length) {
        bd = d;
        best = o;
      }
    }
  return best;
}
/** Say this person's next line; they go round in order. */
function talkTo(o) {
  const text = o.talk[o.said % o.talk.length];
  o.said++;
  openDialogue([{ speaker: o.id, text }]);
}

function queueResidents() {
  for (const o of residents) {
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
  Dolls.body(o, 30 * ZS);
  ctx.restore();
}
function drawResidentPrompts() {
  if (!story || depth !== 0 || dialogue || state !== 'play') return;
  const o = atGate(ctrl) || atBoard(ctrl) ? null : nearResident(ctrl);
  if (o) label(o.x, o.y, 66 * ZS * o.size + 10, '[' + keyName(KB.interact) + '] ' + o.name.toUpperCase(), '#7fe3ff');
}
function drawResidentPointers() {
  if (!story || depth !== 0 || dialogue) return;
  for (const [id, G] of residentGroups())
    if (groupHere(G) && meetEvent(id)) drawEdgePointer(G.x, G.y, (G.label || id).toUpperCase());
}
