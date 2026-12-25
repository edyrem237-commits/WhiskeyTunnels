// Orc patrols in the burned home village, from the return after the first venture until the church meeting. They walk
// the streets in small bands, watch and listen like the enemies of a venture map (js/56-stealth.js), and can be fought or
// slipped past. Routes, numbers: `patrols` in data/story.json; first sight of them is the 'patrol' event.
const PATROLS = STORY.patrols || { routes: [] };
/** The bands walking the village now: who is alive, the route point they are heading for and how long they still stand. */
/** @type {{ id: string, path: number[][], alive: any[], to: number, dir: number, wait: number }[]} */
let patrolBands = [];
let patrolCalmT = 0;
/** Orcs are about: sneaking counts at home too. */
const patrolled = () => depth === 0 && !interior && patrolBands.length > 0;
/** One of them is fighting you. */
const patrolAlert = () => patrolled() && patrolBands.some(b => b.alive.some(e => e.hp > 0 && e.aggro));
const patrolsBeaten = () => story?.patrols?.beaten || [];

/** Nobody faces the patrols, or sets out after them, at death's door: there is no bed to rest in yet. */
function patchUp() {
  for (const m of party) m.hp = Math.max(m.hp, Math.round(m.maxhp * (PATROLS.arriveHealth || 0)));
}

/** Called once the village is built. */
function placePatrols() {
  patrolBands = [];
  patrolCalmT = 0;
  if (!villageHeld() || story.completed !== 1) return;
  story.patrols ||= { beaten: [] };
  patchUp(); // also after a reload, so a save made half dead can be played on
  for (const R of PATROLS.routes) {
    if (patrolsBeaten().includes(R.id)) continue;
    const alive = [],
      [x, y] = R.path[0];
    for (const type of R.foes) {
      const t = EN[type] && freeNear(x, y, 6, alive);
      if (!t) continue;
      spawnEnemy(type, t.x, t.y, 1);
      const e = ents[ents.length - 1];
      e.z = elevAt(Math.floor(t.x), Math.floor(t.y));
      e.band = R.id;
      e.arrived = false;
      postEnemy(e);
      alive.push(e);
    }
    if (alive.length) patrolBands.push({ id: R.id, path: R.path, alive, to: 1, dir: 1, wait: 0 });
  }
}

/** One frame of a patrolling enemy that has noticed nothing. */
function walkBeat(e, sp) {
  const b = patrolBands.find(q => q.id === e.band);
  if (!b) return;
  if (!e.arrived) {
    const [x, y] = b.path[b.to],
      k = b.alive.indexOf(e);
    // side by side at the stop rather than on one spot
    if (stealthWalk(e, { x: x + (k % 2 ? 0.7 : -0.7), y: y + (k > 1 ? 1.2 : 0) }, sp)) {
      e.arrived = true;
      e.path = null;
      e.lookFace = e.face;
    }
  } else e.face = e.lookFace + Math.sin(time * 0.9 + b.alive.indexOf(e) * 2) * 1.1;
  // wherever it is on the route is where it comes back to after a search
  Object.assign(e.post, { x: e.x, y: e.y, face: e.face });
}

function updatePatrols(dt) {
  if (depth !== 0 || interior) return;
  patrolCalmT = patrolAlert() ? 0 : patrolCalmT + dt;
  // a companion who fell in the village is back on their feet once it is quiet
  if (story.fallen?.length && patrolCalmT > 4) bringFallenBack(0.5);
  if (!patrolBands.length) return;
  if (!villageHeld()) {
    // the village has decided to stand together: the rest have moved on
    ents = ents.filter(e => !e.band);
    patrolBands = [];
    patchUp();
    return;
  }
  for (const b of patrolBands.slice()) {
    b.alive = b.alive.filter(e => e.hp > 0);
    if (!b.alive.length) {
      patrolBands.splice(patrolBands.indexOf(b), 1);
      story.patrols.beaten.push(b.id);
      const left = patrolBands.length;
      banner(left ? 'PATROL BEATEN · ' + left + ' LEFT' : 'THE LAST PATROL IS BEATEN', '#7ee07e');
      saveCampaign();
      continue;
    }
    // they move on together, once everyone who isn't off looking at something has caught up
    if (b.alive.every(e => e.watch !== 'post' || e.arrived) && b.alive.some(e => e.arrived)) {
      if ((b.wait += dt) < (PATROLS.pause || 3)) continue;
      b.wait = 0;
      if (!b.path[b.to + b.dir]) b.dir = -b.dir;
      b.to += b.dir;
      for (const e of b.alive) {
        e.arrived = false;
        if (e.watch === 'post') e.path = null;
      }
    }
  }
  const near = e => dist(e, ctrl) < 18 && vis[Math.floor(e.y) * MW + Math.floor(e.x)];
  if (
    (STORY.events || []).some(ev => storyEventMatches(ev, 'patrol')) &&
    party.some(m => m.storyId === 'venor' && m.hp > 0) &&
    patrolBands.some(b => b.alive.some(near))
  )
    storyTrigger('patrol', saveCampaign);
}
