// Rebuilding the burnt village: which buildings can be put up again and what they cost (the player's own wood and iron),
// where the people live after that, what the smith and the baker do for you, and the notice board outside the church.
// Numbers and wording: `rebuild` and `board` in data/story.json. The village's own resources are in js/34-manage.js.
const REBUILD = STORY.rebuild || {};
const siteId = b => b.x + ',' + b.y;
const siteKind = b => (REBUILD.kinds || {})[b.id] || null;
/** Buildings the fire took that can be rebuilt, by site id ('x,y'), in the order of data/village.json. */
const SITES = new Map((VILLAGE.buildings || []).filter(b => siteKind(b) && b.after).map(b => [siteId(b), b]));
const isRebuilt = b => !!(story && story.rebuilt && story.rebuilt.includes(siteId(b)));
const siteOf = prefab => [...SITES.values()].find(b => b.id === prefab);
const hasBuilt = prefab => !!(siteOf(prefab) && isRebuilt(siteOf(prefab)));
const isHouse = b => siteKind(b).beds > 0;
const rebuiltHouses = () => (story.rebuilt || []).map(id => SITES.get(id)).filter(b => b && isHouse(b));
const houseBeds = () => rebuiltHouses().reduce((n, b) => n + siteKind(b).beds, 0);
const siteName = b => b.name || siteKind(b).name;
const siteCost = c => (c.wood || 0) + ' wood, ' + (c.iron || 0) + ' iron';
const canPay = c => res.wood >= (c.wood || 0) && res.iron >= (c.iron || 0);

/** Pay for a building and put it up where its ruin stands. False when it can't be done. */
function rebuildSite(b) {
  const K = siteKind(b);
  if (!story.burned || isRebuilt(b)) return false;
  if (!canPay(K)) {
    say(ctrl, 'Needs ' + siteCost(K), '#8c8578', 1.6);
    sfx('ui_denied');
    return false;
  }
  res.wood -= K.wood || 0;
  res.iron -= K.iron || 0;
  story.rebuilt = (story.rebuilt || []).concat(siteId(b));
  // swap the ruin for the finished building without touching the rest of the map
  const old = structures.find(s => s.site === siteId(b));
  if (old) removeStructure(old);
  placeBuilding(b, 'intact');
  story.ruins = (story.ruins || []).filter(r => r !== old);
  placeResidents();
  for (let k = 0; k < 14; k++) fx.push({ kind: 'puff', x: b.x + rnd() * 6, y: b.y + rnd() * 6, t: 0.5, c: '#8a7a63' });
  sfx('tree_fall', { x: b.x, y: b.y });
  banner(siteName(b).toUpperCase() + (b.id === 'church' ? ' REPAIRED' : ' REBUILT'), '#f0ede4');
  saveCampaign();
  return true;
}
/** Put a village building on the map and remember which site it is. */
function placeBuilding(b, state) {
  const S = addBuilding(b.id, b.x, b.y, b.rot || 0, {
    state,
    burn: b.burn,
    tint: b.tint,
    look: VILLAGE.buildings.indexOf(b),
    name: b.name,
  });
  if (S) S.site = siteId(b);
  return S;
}
function askRebuild(b) {
  const K = siteKind(b);
  openChoice(
    siteName(b),
    (b.id === 'church' ? 'Repair it' : 'Rebuild it') + ' for ' + siteCost(K) + '? ' + (K.does || ''),
    () => rebuildSite(b)
  );
}
/** The ruin you stand next to, if it can be rebuilt. */
function nearSite(m) {
  // nothing is offered until the meeting has put you in charge (js/54-search.js)
  if (!story || depth !== 0 || !story.burned || !m || villageHeld()) return null;
  let best = null,
    bd = 1.5;
  for (const S of structures) {
    if (!S.site || !SITES.has(S.site) || m.x < S.bx0 - 2 || m.x > S.bx1 + 2) continue;
    const d = Math.hypot(Math.max(S.bx0 - m.x, 0, m.x - S.bx1), Math.max(S.by0 - m.y, 0, m.y - S.by1));
    if (d < bd && !isRebuilt(SITES.get(S.site))) {
      bd = d;
      best = SITES.get(S.site);
    }
  }
  return best;
}
/** The tavern's door step, ruined or repaired: the place to call party members from. */
function tavernDoor() {
  const b = (VILLAGE.buildings || []).find(o => o.id === 'tavern');
  return b ? { x: b.x + PREFABS.tavern.w / 2, y: b.y + PREFABS.tavern.d + 0.6 } : null;
}
function atTavern(m) {
  if (!story || depth !== 0 || !m || interior) return false;
  // before the fire it only matters once there is someone to call
  if (!story.burned && !Object.keys(STORY.recruits || {}).some(recruited)) return false;
  const d = tavernDoor();
  return !!d && Math.hypot(m.x - d.x, m.y - d.y) < 1.8;
}
/** What a finished venture brings home for building. */
function ventureSalvage() {
  const [w0, w1] = REBUILD.salvageWood || [0, 0],
    [i0, i1] = REBUILD.salvageIron || [0, 0],
    w = ri(w0, w1),
    ir = ri(i0, i1);
  res.wood += w;
  res.iron += ir;
  if (w || ir) texts.push({ x: ctrl.x, y: ctrl.y, z: 2, s: '+' + w + ' wood  +' + ir + ' iron', c: '#f0ede4', t: 3.5 });
}
/** Coming home from a venture: beds heal the party. */
function restAtHome() {
  if (!rebuiltHouses().length) return;
  for (const m of party) {
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.mana = m.c.mana;
  }
}
/** Stamina comes back faster in the village, standing or crouched. */
const homeRegen = () => (story && depth === 0 && !patrolAlert() ? (STORY.village || {}).staminaRegen || 1 : 1);

// ---------- where people stand ----------
/** The free tile centre closest to (x, y), away from the given bodies, or null. */
function freeNear(x, y, reach, taken = []) {
  let best = null,
    bd = Infinity;
  for (let ty = Math.floor(y - reach); ty <= y + reach; ty++)
    for (let tx = Math.floor(x - reach); tx <= x + reach; tx++) {
      const px = tx + 0.5,
        py = ty + 0.5,
        d = Math.hypot(px - x, py - y);
      if (d >= bd || tx < 1 || ty < 1 || tx >= MW - 1 || ty >= MH - 1 || map[ty * MW + tx] === 11) continue;
      // two sizes: collides tests corners, which can straddle a piece of wreckage in the middle of a tile
      if (collides(px, py, 0.4) || collides(px, py, 0.25) || propAt(tx, ty)) continue;
      if (taken.some(o => Math.hypot(o.x - px, o.y - py) < 0.95)) continue;
      bd = d;
      best = { x: px, y: py };
    }
  return best;
}
/** The spot in front of a building (its south side, which faces the screen). */
function doorstep(b, k = 0) {
  const S = structures.find(s => s.site === siteId(b));
  return S ? { x: (S.bx0 + S.bx1) / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.2, y: S.by1 + 1 } : b;
}
/** Move people to where they work or live now: the smithy, the bakery, then houses in the order they were built. */
function houseResidents() {
  const homes = rebuiltHouses().map(b => ({ b, left: siteKind(b).beds })),
    placed = [];
  const put = (o, b, k) => {
    const want = doorstep(b, k),
      t = freeNear(want.x, want.y, 5, placed);
    if (!t) return;
    o.x = t.x;
    o.y = t.y;
    o.z = elevAt(Math.floor(t.x), Math.floor(t.y));
    o.face = o.rest = Math.PI / 4;
    o.home = siteId(b);
    placed.push(o);
  };
  for (const o of residents) {
    if (o.stays) continue;
    const work = o.works && siteOf(o.works);
    // a family shares a bed count; whoever works in a rebuilt shop lives above it
    if (work && isRebuilt(work)) {
      put(o, work, residents.filter(q => q.home === siteId(work)).length);
      continue;
    }
    const h = homes.find(q => q.left > 0);
    if (!h) continue;
    h.left--;
    put(o, h.b, siteKind(h.b).beds - h.left - 1);
  }
}

// ---------- the smith and the baker ----------
/** The next weapon up this one's ladder (same class and shape). Null at the top and for special weapons. */
function betterWeapon(id) {
  const it = IT[id];
  if (!it || !it.tier || !it.weaponClass || it.weaponClass === 'relic' || it.weaponClass === 'sidearm') return null;
  const up = Object.keys(IT)
    .filter(
      k =>
        IT[k].weaponClass === it.weaponClass &&
        IT[k].shape === it.shape &&
        IT[k].twist === it.twist &&
        IT[k].tier > it.tier
    )
    .sort((a, b) => IT[a].tier - IT[b].tier);
  return up[0] || null;
}
/** What someone does for you once their building stands. True when it took over the talk. */
function residentService(o) {
  if (o.works === 'smithy' && o.id === 'blacksmith' && hasBuilt('smithy') && story.smithed !== story.completed) {
    const slot = ctrl.hand === 'secondary' ? 'secondary' : 'weapon',
      from = ctrl.eq[slot],
      to = betterWeapon(from),
      iron = REBUILD.smithIron ?? 6;
    if (!to) return false;
    openChoice(
      o.name,
      'Rework your ' + IT[from].name + ' into a ' + IT[to].name + ' for ' + iron + ' iron? Once per venture.',
      () => {
        if (res.iron < iron) {
          say(ctrl, 'Needs ' + iron + ' iron', '#8c8578', 1.4);
          sfx('ui_denied');
          return;
        }
        res.iron -= iron;
        ctrl.eq[slot] = to;
        story.smithed = story.completed;
        say(ctrl, IT[to].name, '#f0ede4', 1.6);
        sfx('level_up');
        saveCampaign();
      },
      () => talkTo(o)
    );
    return true;
  }
  if (o.id === 'baker' && hasBuilt('bakery') && story.baked !== story.completed && IT.bread) {
    let n = 0;
    while (n < (REBUILD.loaves ?? 3) && autoPlace(ctrl, 'bread')) n++;
    if (!n) return false;
    story.baked = story.completed;
    say(ctrl, '+' + n + ' ' + IT.bread.name.toLowerCase(), '#f0ede4', 1.6);
    saveCampaign();
  }
  return false;
}

// ---------- moving around the village ----------
/** Put the party down near a spot in the village. */
function teleportHome(x, y) {
  const t = freeNear(x, y, 12, residents);
  if (!t) return false;
  placeParty(Math.floor(t.x), Math.floor(t.y));
  camX = ctrl.x;
  camY = ctrl.y;
  fogSnap = true;
  computeVis();
  prebakeStructures(250, 32);
  sfx('ui_click');
  return true;
}
/** N: the world map. At home you can set out from it; on a venture it only shows where you are. */
function toggleWorldMap() {
  if (!story || dialogue || state !== 'play') return;
  openWorldMap(depth !== 0);
}

// ---------- the notice board outside the church ----------
const BOARD = STORY.board || {};
const boardHere = () => !!(story && depth === 0 && story.burned && BOARD.x);
/** Whether m can read the board: close to it, and closer than to anyone they could talk to. */
function atBoard(m) {
  if (!boardHere() || !m) return false;
  const d = Math.hypot(m.x - BOARD.x - 1, m.y - BOARD.y - 0.5),
    o = nearResident(m);
  return d < 2.2 && (!o || d < Math.hypot(o.x - m.x, o.y - m.y));
}
/** Everything you can do in the village right now: what it is, and where (or `act` for a screen). */
function boardEntries() {
  const L = [],
    T = BOARD.text || {},
    add = (id, to, extra = '', act = null) => {
      const t = T[id] || [id, ''];
      L.push({ id, title: t[0], text: t[1] + (extra ? '  ' + extra : ''), to, act });
    },
    person = id => residents.find(o => o.id === id);
  if (searching() && INTERIORS.church) {
    const c = travelSpots()[0];
    add('meeting', [c.x, c.y]);
  }
  if (!villageHeld()) add('venture', [story.gate.x, story.gate.y + 1.5]);
  for (const id of ['smithy', 'bakery', 'church']) {
    const b = siteOf(id);
    if (b && !isRebuilt(b) && !villageHeld()) {
      const d = doorstep(b);
      // beside the front door, where F offers the repair instead of going in
      add(id, [d.x - (INTERIORS[id] ? 2.5 : 0), d.y], siteCost(siteKind(b)) + '.');
    }
  }
  // the closest house to the church that is still a ruin
  const c = siteOf('church') || { x: BOARD.x, y: BOARD.y },
    house = [...SITES.values()]
      .filter(b => isHouse(b) && !isRebuilt(b))
      .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  if (house && !villageHeld()) {
    const d = doorstep(house);
    add('house', [d.x, d.y], siteCost(siteKind(house)) + '.');
  }
  const smith = person('blacksmith'),
    baker = person('baker'),
    shop = props.find(p => p.d.shop);
  if (smith && hasBuilt('smithy')) add('smith', [smith.x, smith.y + 1]);
  if (baker && hasBuilt('bakery')) add('baker', [baker.x, baker.y + 1]);
  if (shop) add('trader', [shop.x + 0.5, shop.y + 1.5]);
  if (BOARD.wood) add('wood', BOARD.wood);
  if (BOARD.manor) add('manor', BOARD.manor);
  if (!villageHeld()) add('manage', null, '', () => openManage(true));
  if (Object.keys(STORY.recruits || {}).some(recruited)) add('company', null, '', () => openCompany());
  return L;
}
function openBoard() {
  freezeInput();
  dialogue = { kind: 'board', rows: boardEntries(), sel: 0 };
}
function boardLayout() {
  const n = dialogue.rows.length,
    rh = Math.min(50, (VH - 190) / n),
    w = Math.min(760, VW - 40),
    h = 96 + n * rh + 34,
    x = Math.round((VW - w) / 2),
    y = Math.round((VH - h) / 2);
  return { x, y, w, h, rh, row: k => ({ x: x + 20, y: y + 84 + k * rh, w: w - 40, h: rh - 6 }) };
}
function takeBoard(k) {
  const r = dialogue.rows[k];
  if (!r) return;
  dialogue = null;
  if (r.act) r.act();
  else teleportHome(r.to[0], r.to[1]);
}
function boardKey(k) {
  const n = dialogue.rows.length;
  if ((k === 'escape' || k === KB.settings) && !dialogue.locked) dialogue = null;
  else if (k === KB.interact || k === 'enter' || k === ' ') takeBoard(dialogue.sel);
  else if (k === KB.up || k === 'arrowup') dialogue.sel = (dialogue.sel + n - 1) % n;
  else if (k === KB.down || k === 'arrowdown') dialogue.sel = (dialogue.sel + 1) % n;
  return true;
}
function boardClick() {
  const L = boardLayout(),
    k = dialogue.rows.findIndex((_, i) => overRect(L.row(i)));
  if (k >= 0) takeBoard(k);
  else if (!overRect(L) && !dialogue.locked) dialogue = null;
}
function drawBoard() {
  const L = boardLayout();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(36);
  ctx.fillText(String(dialogue.title || BOARD.title || 'Notice board').toUpperCase(), L.x + 22, L.y + 46);
  ctx.font = uiText(13);
  ctx.fillStyle = UI.muted;
  ctx.fillText(
    dialogue.sub || 'You have ' + res.wood + ' wood and ' + res.iron + ' iron. Pick one to go straight there.',
    L.x + 23,
    L.y + 68
  );
  dialogue.rows.forEach((r, k) => {
    const b = L.row(k);
    if (overRect(b) && (mouse.sx !== dialogue.mx || mouse.sy !== dialogue.my)) dialogue.sel = k;
    const on = dialogue.sel === k;
    drawUiTile(b.x, b.y, b.w, b.h, { on });
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = uiDisplay(21);
    ctx.fillText(r.title, b.x + 14, b.y + b.h / 2 + 7);
    ctx.font = uiText(13);
    ctx.fillStyle = on ? UI.ink : UI.muted;
    ctx.fillText(r.text, b.x + 220, b.y + b.h / 2 + 5, b.w - 234);
  });
  dialogue.mx = mouse.sx;
  dialogue.my = mouse.sy;
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  ctx.fillText(
    (touchOn ? 'TAP' : keyName(KB.interact)) +
      ': ' +
      (dialogue.verb || 'GO') +
      (dialogue.locked || touchOn ? '' : '   ·   ESC: CLOSE'),
    L.x + 22,
    L.y + L.h - 16
  );
}
/** Prompts over the board and over ruins you can rebuild. */
function drawRebuildPrompts() {
  if (!story || depth !== 0 || dialogue || state !== 'play') return;
  if (atBoard(ctrl)) {
    label(BOARD.x + 1, BOARD.y + 0.5, 92 * ZS, '[' + keyName(KB.interact) + '] NOTICE BOARD', '#7fe3ff');
    return;
  }
  if (atGate(ctrl) || nearResident(ctrl) || nearProp(ctrl) || doorAt(ctrl) || interior) return;
  if (atTavern(ctrl)) {
    const d = tavernDoor();
    label(d.x, d.y, 92 * ZS, '[' + keyName(KB.interact) + '] SUMMON PARTY', '#7fe3ff');
    return;
  }
  const b = nearSite(ctrl);
  if (!b) return;
  const K = siteKind(b),
    verb = b.id === 'church' ? 'REPAIR ' : 'REBUILD ';
  label(
    ctrl.x,
    ctrl.y,
    74 * ZS,
    '[' + keyName(KB.interact) + '] ' + verb + siteName(b).toUpperCase() + ': ' + siteCost(K).toUpperCase(),
    canPay(K) ? '#7fe3ff' : '#e14b4b'
  );
}
/** F in the village: the board, then a ruin. True when it did something. */
function rebuildInteract() {
  if (atBoard(ctrl)) {
    openBoard();
    return true;
  }
  if (!nearProp(ctrl) && atTavern(ctrl)) {
    if (Object.keys(STORY.recruits || {}).some(recruited)) openCompany();
    else say(ctrl, 'No one to summon yet', '#8c8578', 1.6);
    return true;
  }
  const b = nearProp(ctrl) || interior ? null : nearSite(ctrl);
  if (!b) return false;
  if (canPay(siteKind(b))) askRebuild(b);
  else {
    say(ctrl, 'Needs ' + siteCost(siteKind(b)), '#8c8578', 1.6);
    sfx('ui_denied');
  }
  return true;
}
