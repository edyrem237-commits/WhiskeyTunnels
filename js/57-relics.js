// The three special weapons Venor knows of: a bow in a bear cave, a tome in a hut by an abandoned wizard tower and a
// sword in a mercenary camp, on hexes close to home. Names and enemies are in `relics` in data/story.json.
const RELICS = () => STORY.relics || {};
const relicDef = id => (STORY.pedestals || []).find(d => d.id === id);
/** { hexId: relicId }, the same for one campaign: home's neighbours, then the ring beyond on a narrow coast. */
function relicHexes() {
  if (story.opening) {
    // one job, at the camp; an older campaign keeps the site it already went to
    const all = openingRelicHexes(),
      pick = story.opening.hex || Object.keys(all).find(id => all[id] === 'sword');
    return pick && all[pick] ? { [pick]: all[pick] } : {};
  }
  const taken = new Set(Object.values(siteHexes())),
    ok = h => h.t !== 'L' && !taken.has(h.id),
    near = hexNeighbors(HOME_HEX).filter(ok);
  for (const h of near.slice())
    for (const n of hexNeighbors(h.id)) if (near.length < 3 && n.id !== HOME_HEX && ok(n) && !near.includes(n)) near.push(n); // prettier-ignore
  const turn = Math.abs(story.seed) % near.length,
    out = {};
  Object.keys(RELICS()).forEach((id, i) => {
    const h = near[(turn + i) % near.length];
    if (h) out[h.id] = id;
  });
  return out;
}
function routeDistances(root, excluded) {
  const out = new Map([[root, 0]]);
  for (const id of out.keys()) {
    for (const h of hexNeighbors(id)) {
      if (!out.has(h.id) && !excluded.has(h.id) && h.t !== 'L') out.set(h.id, out.get(id) + 1);
    }
  }
  return out;
}
let openingRelicCache = { map: null, seed: null, sites: {} };
function openingRelicHexes() {
  const { map, seed } = story;
  if (map === openingRelicCache.map && seed === openingRelicCache.seed) return openingRelicCache.sites;
  const villages = new Set(Object.values(siteHexes()));
  const weapons = Object.keys(RELICS());
  const blocked = new Set();
  const available = routeDistances(HOME_HEX, blocked);
  // A burned weapon site can't be used for travel. Leave every route connected
  // even when the player never returns to the chosen ruin.
  for (const id of available.keys()) {
    if (id === HOME_HEX || villages.has(id)) continue;
    blocked.add(id);
    if (routeDistances(HOME_HEX, blocked).size !== available.size - blocked.size) blocked.delete(id);
    if (blocked.size === weapons.length) break;
  }
  const turn = Math.abs(seed) % weapons.length;
  const sites = Object.fromEntries([...blocked].map((id, i) => [id, weapons[(i + turn) % weapons.length]]));
  openingRelicCache = { map, seed, sites };
  return sites;
}
/** Which weapons you have. An older campaign that already chose a class has that class's weapon. */
function relicState() {
  if (!story.relics) {
    story.relics = {};
    const me = storyPlayer();
    if (me && !me.classless) for (const d of STORY.pedestals || []) if (d.class === me.cid) story.relics[d.id] = true;
  }
  return story.relics;
}
/** The weapon still waiting on a hex, or null. */
function relicAt(hex) {
  if (!story) return null;
  const id = relicHexes()[hex];
  if (story.opening?.hex) return hex === story.opening.hex ? id : null;
  return id && !relicState()[id] ? id : null;
}
const relicPlace = id =>
  story?.opening && id === 'sword' ? 'Mage tower camp' : (RELICS()[id] || {}).place || 'Unknown';

// ---------- the maps ----------
function buildRelicHex(hex, id) {
  const aftermath = story.opening?.hex === hex;
  const R = RELICS()[id],
    def = relicDef(id),
    h = HEXES.get(hex) || { c: 0, r: 0 },
    S = 72,
    seed = (story.seed ^ Math.imul(h.c + 1, 73856093) ^ Math.imul(h.r + 1, 19349663)) | 0,
    T = CAMPAIGN.terrain.f;
  let land = null;
  for (let k = 0; k < 6 && !(land && land.ok); k++)
    land = shapeHexTerrain(T, S, seed + k * 101, hexEntryAngle(hex), k === 5);
  const { start, goal } = land;
  let [gx, gy] = goal;
  if (story.opening && id === 'sword') {
    // the camp, its tower and the way round the back all have to fit: pull it in from the hex's edge
    const len = Math.hypot(start[0] - gx, start[1] - gy) || 1;
    gx = clamp(Math.round(gx + ((start[0] - gx) / len) * 10), 18, S - 19);
    gy = clamp(Math.round(gy + ((start[1] - gy) / len) * 10), 18, S - 19);
  }
  const level = elevAt(gx, gy),
    rng = mulberry32(seed ^ 0x51ab);
  const at = (x, y) => y * MW + x;
  const inside = (x, y) => x > 1 && y > 1 && x < MW - 2 && y < MH - 2;
  // open ground for the camp, then cover around it: trees, boulders and tall grass
  for (let y = gy - 16; y <= gy + 16; y++)
    for (let x = gx - 16; x <= gx + 16; x++) {
      const d = Math.hypot(x - gx, y - gy);
      if (!inside(x, y) || d > 16) continue;
      const i = at(x, y);
      if (d <= 13) {
        elev[i] = level;
        flora[i] = 0;
        if (map[i] !== 9) map[i] = 0;
      }
      if (map[i] !== 0 || d < 6) continue;
      const n = fbm2D(x * 0.21, y * 0.21, seed + 41, 2);
      if (n > 0.6) setPlant(x, y, 'tall_grass');
      else if (rng() < 0.05) map[i] = 2;
      else if (rng() < 0.015) map[i] = 1;
    }
  const wall = (dx, dy, prefab) => {
    const x = gx + dx,
      y = gy + dy;
    if (!inside(x, y)) return;
    map[at(x, y)] = prefab ? T_BUILT : 7;
    flora[at(x, y)] = 0;
    if (prefab) addPrefabInstance(prefab, x, y, 0);
  };
  const clear = (dx, dy, tile = 0) => {
    map[at(gx + dx, gy + dy)] = tile;
    flora[at(gx + dx, gy + dy)] = 0;
  };
  const prop = (dx, dy, prefab) => {
    clear(dx, dy);
    addPrefabInstance(prefab, gx + dx, gy + dy, 0);
  };
  // which way the trail comes in, so doors and cave mouths face you
  const sx = Math.sign(start[0] - gx) || 1,
    sy = Math.sign(start[1] - gy) || 1,
    alongX = Math.abs(start[0] - gx) >= Math.abs(start[1] - gy);
  const turn = (u, v) => (alongX ? [u * sx, v] : [v, u * sy]); // u: toward the trail, v: across
  const W = (u, v, prefab) => wall(...turn(u, v), prefab);
  ['hut_wall', 'camp_tent', 'camp_fire', 'stake_wall', 'cave_rock'].forEach(ensurePrefab);
  let spot = [0, 0];
  let camp = null;
  if (story.opening && id === 'sword') {
    camp = buildOpeningCamp({ gx, gy, level, W, clear, prop, turn });
    spot = camp.spot;
  } else if (id === 'tome') {
    for (let u = -3; u <= 2; u++)
      for (let v = -3; v <= 3; v++) {
        clear(...turn(u, v), 3);
        const door = u === 2 && Math.abs(v) <= 0,
          hole = u === -3 && v === 2; // a fallen plank at the back: the quiet way in
        if ((u === -3 || u === 2 || Math.abs(v) === 3) && !door && !hole) W(u, v, 'hut_wall');
      }
    spot = turn(-1, 0);
    for (let u = -5; u <= 0; u++)
      for (let v = -11; v <= -6; v++) {
        const edge = u === -5 || u === 0 || v === -11 || v === -6,
          corner = (u === -5 || u === 0) && (v === -11 || v === -6);
        if (edge && !corner && !(u === 0 && v === -8)) W(u, v);
      }
    for (const [u, v] of [[5, -3], [4, 5], [-1, 7]]) prop(...turn(u, v), 'camp_fire'); // prettier-ignore
    for (const [u, v] of [[6, 6], [-4, 7], [7, -5]]) prop(...turn(u, v), 'camp_tent'); // prettier-ignore
  } else if (id === 'sword') {
    for (let v = -8; v <= 8; v++)
      for (const u of [-8, 8]) if (Math.abs(v) > 1 && !(u === -8 && v > 3 && v < 7)) W(u, v, 'stake_wall');
    for (let u = -7; u <= 7; u++) for (const v of [-8, 8]) if (Math.abs(u - 2) > 1) W(u, v, 'stake_wall');
    for (const [u, v] of [[-5, -5], [-5, 4], [4, -5], [4, 5], [-1, -5]]) prop(...turn(u, v), 'camp_tent'); // prettier-ignore
    for (const [u, v] of [[1, 1], [-4, 0]]) prop(...turn(u, v), 'camp_fire'); // prettier-ignore
    spot = turn(-6, 0);
  } else {
    // a horseshoe of rock, open toward the trail
    for (let u = -9; u <= 3; u++)
      for (let v = -8; v <= 8; v++) {
        const r = Math.hypot((u + 3) / 6, v / 6.5),
          mouth = u > -1 && Math.abs(v) <= 2;
        if (r < 0.82 || (mouth && r < 1.25)) clear(...turn(u, v), 3);
        else if (r < 1.2) W(u, v);
      }
    for (const [u, v] of [[-3, -3], [-3, 3]]) W(u, v); // prettier-ignore
    spot = turn(-6, 0);
  }
  floodHex(start[0], start[1]);
  camp?.openRoute({ x: start[0] + 0.5, y: start[1] + 0.5 }); // the hex's edge can cut across the camp
  story.overworld = true;
  story.rules = null;
  placeParty(start[0], start[1]);
  const px = gx + spot[0],
    py = gy + spot[1];
  clear(spot[0], spot[1], map[at(px, py)] === 3 ? 3 : 0);
  addPrefabInstance(camp ? 'armory_stand' : 'pedestal', px, py, 0);
  // on the first venture it is a plain sword off their rack, not the old heirloom
  const rack = story.opening && id === 'sword' ? { ...def, label: 'a sword', glow: '#cfd6df', diegetic: true } : def;
  story.pedestals = [{ x: px + 0.5, y: py + 0.5, def: rack, taken: false, t: 0 }];
  if (aftermath) {
    story.pedestals[0].taken = true;
    for (const inst of worldPrefabs) {
      if (Math.hypot(inst.x - gx, inst.y - gy) < 14) burnPrefab(inst, 0.15);
    }
  }
  for (const [type, u, v, face, asleep] of aftermath ? [] : R.enemies || []) {
    const [dx, dy] = turn(u, v),
      [fx, fy] = turn(Math.cos((face * Math.PI) / 180), Math.sin((face * Math.PI) / 180));
    if (!EN[type] || !inside(gx + dx, gy + dy)) continue;
    if (solid(gx + dx, gy + dy)) clear(dx, dy);
    spawnEnemy(type, gx + dx + 0.5, gy + dy + 0.5, 1);
    const e = ents[ents.length - 1];
    e.z = level;
    e.face = Math.atan2(fy, fx);
    postEnemy(e, !!asleep);
  }
  // face away from nothing: you arrive looking up the trail
  for (const m of party) m.face = m.look = Math.atan2(gy - start[1], gx - start[0]);
  if (ctrl) faceTarget = ctrl.face;
  story.venture = { type: 'relic', relic: id, mark: null, done: false, failed: false, got: false, ran: false, x: px + 0.5, y: py + 0.5, z: level, from: { x: start[0] + 0.5, y: start[1] + 0.5 } }; // prettier-ignore
  if (aftermath || (story.opening && !story.opening.hex && storyPlayer()?.classless)) {
    story.venture.opening = true;
    story.venture.aftermath = aftermath;
    story.venture.initialEnemies = ents.slice();
    if (camp) Object.assign(story.venture, { gates: camp.gates, back: camp.back, centre: camp.centre });
    relicExit(aftermath ? 'RETURN TRAIL' : 'TRAIL HEAD');
    if (aftermath) {
      for (const t of strikeTargets(story.venture)) wreckAt(story.venture, t, t.r);
      story.pedestals = [];
    } else {
      story.venture.watch = watchSpot(story.venture);
      raiseHill(story.venture.watch);
    }
  }
  gate = null;
}

// ---------- the way out ----------
function relicExit(title) {
  const v = story.venture;
  if (story.exitBlock) return;
  story.exitArmed = false;
  spawnExitBlock({ x: Math.floor(v.from.x), y: Math.floor(v.from.y) }, title || (v.ran ? 'RUN' : 'SLIP AWAY'));
}
/** Someone has made you out: Venor's plan is to run for the trail head. */
function relicSpotted() {
  const v = story && story.venture;
  if (!v || v.type !== 'relic' || v.ran) return;
  v.ran = true;
  relicExit();
  // on the first venture the lines are Venor's, so he has to be on his feet
  if (!v.opening) return storyTrigger('spotted');
  // with the sword already in hand, what he says about getting it no longer fits
  if (v.got) return;
  // he calls it from wherever he is
  if (party.some(m => m.storyId === 'venor' && m.hp > 0)) storyTrigger('spotted');
}
/** The weapon is in your hands (js/21-story.js takePedestal). */
function relicTaken(id) {
  relicState()[id] = true;
  const v = story.venture;
  if (!v || v.type !== 'relic') return;
  v.got = true;
  relicExit();
}
function updateRelic() {
  const v = story.venture;
  if (!v || v.type !== 'relic') return;
  if (v.opening) return updateOpening(v);
  // on the way back, once he has his breath
  if (v.ran && !v.scolded) {
    const home = Math.hypot(ctrl.x - v.from.x, ctrl.y - v.from.y);
    if (home < Math.max(8, Math.hypot(v.x - v.from.x, v.y - v.from.y) * 0.5)) {
      v.scolded = true;
      storyTrigger('fleeing');
    }
  }
}
function relicGoalText() {
  const v = story.venture,
    name = String(relicDef(v.relic).label).toLowerCase();
  if (v.opening) return openingGoalText(v);
  if (v.ran) return v.got ? 'Spotted: run for the trail head' : 'Spotted: run, or grab the ' + name + ' first';
  if (v.got) return 'Slip back to the trail head';
  return 'Take the ' + name + ' without being seen  ·  C: crouch';
}
