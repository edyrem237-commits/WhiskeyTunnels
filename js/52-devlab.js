// Dev lab: the testing side of the Dev Test. Scenes jump to any part of the game, the panel (F4, or the DEV tab)
// spawns, gives, levels and changes the world, and window.WT_DEV offers the same to scripts (tools/dev.js).
// Every list comes from the game's own data, so new enemies, items, weather, terrain, venture types and interiors
// appear here by themselves; tools/test-devlab.js fails when one of them can't be reached.
// Nothing done in a dev scene is written over the player's saves (`sandbox` in js/02-core.js).

/**
 * @typedef {{ cls?: string, party?: string, level?: number, seed?: number, time?: string | number,
 *   weather?: string, god?: boolean, freeze?: boolean, talk?: boolean }} DevOpts
 * @typedef {{ id: string, group: string, label: string, run: (o: DevOpts) => void }} DevScene
 */

const devFresh = { weather: { ...weather }, mouse: { ...mouse } }; // as the page starts
/** The scene on screen, and the moment jumped to in it.
 * @type {{ id: string, opts: DevOpts, moment?: string } | null} */
let devScene = null;
const devLog = { hits: 0, total: 0, last: 0, start: 0, end: 0, taken: 0, kills: [] };

// ---------- building blocks ----------
function devResetLog() {
  Object.assign(devLog, { hits: 0, total: 0, last: 0, start: 0, end: 0, taken: 0, kills: [] });
}
/** A dummy took damage (called by damage() in js/07-combat.js). It never dies; the log says when it would have. */
function devHit(t, dmg) {
  if (!devLog.hits || time - devLog.end > 3) Object.assign(devLog, { hits: 0, total: 0, taken: 0, start: time });
  devLog.hits++;
  devLog.total += dmg;
  devLog.taken++;
  devLog.last = dmg;
  devLog.end = time;
  if (t.hp <= 0) {
    devLog.kills.unshift({ type: t.type, hits: devLog.taken });
    devLog.kills.length = Math.min(devLog.kills.length, 4);
    devLog.taken = 0;
    t.hp = t.maxhp;
  }
}
/** Once a frame: god mode keeps the party full. */
function devTick() {
  if (!devGod) return;
  for (const m of party) {
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.mana = m.c.mana;
    m.ink = m.c.ink;
    m.burn = 0;
    m.stunT = 0;
  }
}
const devSkipTalk = () => {
  for (let i = 0; i < 200 && dialogue && dialogue.kind === 'talk'; i++) closeDialogue(true);
};
function devTime(v) {
  if (v === undefined || v === '') return;
  const named = { day: 60, night: DAY_SECONDS + 120 };
  const t = named[v] ?? Number(v);
  if (!Number.isFinite(t)) return;
  dayTime = ((t % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  computeVis();
}
function devWeather(t) {
  if (!WEATHER_TYPES.includes(t)) return false;
  weather.type = t;
  weather.timer = 1e9; // hold the chosen weather for inspection
  if (t === 'thunder') weather.flashT = 0.15;
  snapWeatherFx();
  updateWeatherAudio();
  return true;
}
/** Put a fresh member of class `cid` in place of member m (same spot and level). */
function devSetClass(m, cid, subclass = cid) {
  if (!m || !CL[cid] || !party.includes(m)) return null;
  const n = makeMember({ cid, subclass, gender: m.gender, hair: m.hair, hairColor: m.hairColor }, m.ai);
  Object.assign(n, { x: m.x, y: m.y, z: m.z, face: m.face, name: m.name, storyId: m.storyId });
  if (story) applyStoryStartKit(n);
  setMemberLevel(n, m.level);
  party[party.indexOf(m)] = n;
  if (ctrl === m) ctrl = n;
  computeVis();
  return n;
}
function devGive(id, m = ctrl) {
  const d = IT[id];
  if (!d || !m) return false;
  if (d.type === 'weapon') {
    m.eq.weapon = id;
    m.hand = 'weapon';
    return true;
  }
  if (d.type === 'armor') {
    m.eq.body = id;
    return true;
  }
  return autoPlace(m, id);
}
function devAllSpells(m = ctrl) {
  if (!m) return 0;
  m.known = {};
  for (const id of Object.keys(SP))
    if (SP[id] && typeof SP[id] === 'object' && !Array.isArray(SP[id])) m.known[id] = true;
  for (const id of ownSpells(m.c)) slotSpell(m, id);
  delete m.discovered;
  return Object.keys(m.known).length;
}
function devRich() {
  Object.assign(res, { wood: 9999, iron: 9999, seeds: 99 });
  coins = 99999;
  if (story && story.town) for (const k of Object.keys(story.town.stores || {})) story.town.stores[k] = 999;
}
/** Spawn `count` enemies of a type a few tiles ahead of you. A dummy stands still and can't die. */
function devSpawn(type, count = 1, dummy = false) {
  if (!EN[type] || !ctrl) return [];
  const out = [],
    a = ctrl.face || 0,
    r = EN[type].size;
  for (let i = 0, k = 0; i < count && k < count * 40 + 40; k++) {
    const ahead = 4 + Math.floor(k / 7),
      side = (k % 7) - 3,
      x = ctrl.x + Math.cos(a) * ahead - Math.sin(a) * side,
      y = ctrl.y + Math.sin(a) * ahead + Math.cos(a) * side;
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || collides(x, y, r)) continue;
    spawnEnemy(type, x, y);
    const e = ents[ents.length - 1];
    e.z = surfaceZAt(x, y);
    e.dummy = dummy;
    out.push(e);
    i++;
  }
  return out;
}
function devClear() {
  ents = [];
  projs = [];
  fx = [];
  zones = [];
  texts = [];
  fireTiles.clear();
  wetTiles.clear();
  devResetLog();
}
/** Down or hurt states for testing revive and healing. */
function devHurtParty(fraction = 0.3) {
  for (const m of party) m.hp = Math.max(1, Math.round(m.maxhp * fraction));
}

// ---------- scenes ----------
/** A plain open field with nothing on it, for spawning and measuring. Posts every 5 tiles mark range. */
function devArena() {
  devPlain = true;
  const W = 70,
    H = 30;
  newMap(W, H, 0);
  for (let x = 0; x < W; x++) map[x] = map[(H - 1) * W + x] = 1;
  for (let y = 0; y < H; y++) map[y * W] = map[y * W + W - 1] = 1;
  for (let x = 8; x < W - 1; x += 5) for (const y of [8, 22]) map[y * W + x] = 9;
  devClear();
  props = [];
  forts = [];
  fortCells = [];
  wave = 0;
  wT = 1e9;
  placeParty(7, 14);
  ctrl.face = faceTarget = 0;
  camX = ctrl.x;
  camY = ctrl.y;
  resetFlow();
  computeVis();
}
function devStartRun(kind, seed, o) {
  mode = kind;
  const keep = { size: partySize, slots: partySlots.slice() };
  const want = String(o.party || o.cls || '')
    .split(',')
    .filter(c => CL[c]);
  if (want.length) {
    partySize = o.party ? Math.min(7, want.length) : partySize;
    want.forEach((cid, i) => (partySlots[i] = { cid, subclass: cid, gender: 'Unspecified' }));
  }
  startRun();
  partySize = keep.size;
  partySlots.splice(0, partySlots.length, ...keep.slots);
  rnd = seededDice(seed);
}
/** A campaign after `done` finished ventures, at home, with the player as o.cls (classless before the first). */
function devCampaign(o, done) {
  startStory();
  dialogue = null;
  const seed = o.seed || 1;
  story.seed = seed;
  story.map = generateWorldMap(seed);
  story.captured = [HOME_HEX];
  story.pending = null;
  rnd = seededDice(seed);
  if (done) {
    story.visits = story.completed = done;
    story.burned = true;
    // past the first venture: a weapon site is chosen and the church sword is yours
    Object.assign(story.opening, { hex: Object.keys(relicHexes())[0], sword: true });
    for (const ev of STORY.events || []) if (!/^(siteInfo|siteArrive|act1)/.test(ev.on)) story.done[ev.id] = true;
    const cid = CL[o.cls] ? o.cls : 'knight',
      was = party[0],
      m = makeMember({ cid, subclass: cid, gender: was.gender }, false);
    Object.assign(m, { storyId: 'player', name: was.name });
    applyStoryStartKit(m);
    party[0] = ctrl = m;
  }
  enterFloor();
}
/** A hex that offers this venture type, moving the campaign's seed until one does. */
function devHexOfType(type) {
  const first = story.seed;
  for (let s = first; s < first + 500; s++) {
    story.seed = s;
    const hex = openHexes().find(h => hexInfo(h.id).type === type);
    if (hex) return hex;
  }
  story.seed = first;
  return null;
}
/** @returns {DevScene[]} built from the data every time, so it can't fall behind it. */
function devScenes() {
  /** @type {DevScene[]} */
  const out = [];
  const add = (group, id, label, run) => out.push({ group, id, label, run });

  add('Sandbox', 'gym', 'Test gym', o => devStartRun('devtest', o.seed || 1, o));
  add('Sandbox', 'arena', 'Empty arena (solo)', o => {
    // alone unless a party is asked for, so the damage meter measures only you
    devStartRun('devtest', o.seed || 1, o.party ? o : { party: CL[o.cls] ? o.cls : partySlots[0].cid });
    devArena();
  });
  add('Sandbox', 'clothing-tiers', 'Clothing tiers lineup (T1–T9)', o => {
    const cls = ARMOR_PARENT[o.cls] || CL[o.cls] ? o.cls : 'knight';
    const baseCid = ARMOR_PARENT[cls] || cls;
    const sub = ARMOR_PARENT[cls] ? cls : baseCid;
    devStartRun('devtest', o.seed || 1, { party: Array(5).fill(baseCid).join(',') });
    devArena();
    const tiers = Object.keys(IT)
      .filter(id => IT[id].type === 'armor' && IT[id].armorClass === cls)
      .sort((a, b) => (IT[a].tier || 0) - (IT[b].tier || 0));
    const cx = Math.floor(MW / 2),
      cy = Math.floor(MH / 2);
    party.forEach((m, i) => {
      m.subclass = sub;
      if (tiers[i]) m.eq.body = tiers[i];
      m.x = cx + (i - 2) * 1.9;
      m.y = cy - (i - 2) * 1.2;
      m.face = Math.PI * 0.25;
      m.ai = m !== ctrl;
      if (m.ai) m.holdAt = { x: m.x, y: m.y };
    });
    // Put controlled member at the center (Tier 5) so the camera frames all 5 side-by-side
    const mid = party[2];
    if (mid) {
      const mx = ctrl.x,
        my = ctrl.y;
      ctrl.x = mid.x;
      ctrl.y = mid.y;
      mid.x = mx;
      mid.y = my;
      const body0 = ctrl.eq.body;
      ctrl.eq.body = mid.eq.body;
      mid.eq.body = body0;
      mid.holdAt = { x: mid.x, y: mid.y };
      delete ctrl.holdAt;
    }
    computeVis();
  });
  for (const b of (MAPS.devtest && MAPS.devtest.bays) || [])
    add('Sandbox', 'bay-' + b.id, 'Gym: ' + b.label.toLowerCase(), o => {
      devStartRun('devtest', o.seed || 1, o);
      tpBay(b.id);
    });

  for (let n = 1; n <= DELVE_FLOORS; n++)
    add('Dungeons', 'floor-' + n, areaAt(n).A.name + ', floor ' + n + (areaAt(n).last ? ' (boss)' : ''), o => {
      devStartRun('dungeon', o.seed || 1, o);
      setPartyLevel(o.level || floorLevel(n)); // before the floor is filled, so its foes fit
      depth = n;
      enterFloor();
    });
  add('Dungeons', 'surface', 'Dungeons surface', o => {
    devStartRun('dungeon', o.seed || 1, o);
    enterFloor();
  });
  for (const n of [1, 10, 11, 18, 25, 32])
    add('Waves', 'waves-' + n, 'Zombie wave ' + n, o => {
      wavesMapId = null;
      devStartRun('waves', o.seed || 1, o);
      enterFloor();
      wave = n - 1;
      beginWave();
    });
  for (const id of [
    'islands',
    'basalt-tideway',
    'sunken-root-sanctum',
    'astrolabe-mesa',
    'ashen-springs',
    'mountain-ravine',
  ]) {
    const wm = MAPS[id];
    if (!wm) continue;
    add('Waves', id, wm.name, o => {
      wavesMapId = id;
      devStartRun('waves', o.seed || 1, o);
      enterFloor();
      wave = 0;
      beginWave();
    });
  }

  add('Campaign', 'campaign-start', 'New campaign (classless)', o => devCampaign(o, 0));
  add('Campaign', 'first-forest', 'First venture: forest trail', o => {
    devCampaign(o, 0);
    story.hex = openHexes()[0].id;
    enterStoryDungeon();
  });
  for (const id of Object.keys(RELICS()))
    add('Campaign', 'relic-' + id, 'Venture 1: ' + relicPlace(id) + ' (stealth)', o => {
      devCampaign(o, 0);
      if (id !== 'sword') delete story.opening; // the other two are only an older campaign's first venture
      story.hex = Object.keys(relicHexes()).find(k => relicHexes()[k] === id);
      enterStoryDungeon();
    });
  add('Campaign', 'village', 'Village before the fire', o => devCampaign(o, 0));
  add('Campaign', 'village-search', 'Burned village: the search and the meeting', o => {
    devCampaign(o, 1);
    delete story.search;
    for (const ev of STORY.events)
      if (ev.id === 'search_starts' || ev.on === 'found' || ev.on === 'meeting') delete story.done[ev.id];
    enterFloor();
  });
  for (const kind of SITE_IDS)
    add('Campaign', 'village-' + kind, ACT1.villages[kind].name, o => {
      devCampaign(o, 2);
      devSkipTalk();
      story.hex = siteHexes()[kind];
      enterStoryDungeon();
    });
  add('Campaign', 'airships', 'The airships over the dock', o => {
    devCampaign(o, 2);
    devSkipTalk();
    story.hex = siteHexes().dock;
    enterStoryDungeon();
    seen.fill(1);
    addAirship('large', 17, 52);
    addAirship('small', 10, 25);
    addAirship('afloat', 26, 24);
  });
  add('Campaign', 'village-burned', 'Village after the fire', o => devCampaign(o, 2));
  for (const n of [1, 2, 3, 4])
    add('Campaign', 'village-stage-' + n, 'Burned village, clean-up stage ' + n, o => devCampaign(o, n));
  add('Campaign', 'world-map', 'World map', o => {
    devCampaign(o, 2);
    devSkipTalk();
    openWorldMap();
  });
  for (const type of ['chest', ...Object.keys(VENT()).filter(t => t !== 'chest')])
    add('Ventures', 'venture-' + type, 'Venture: ' + type, o => {
      devCampaign(o, 2);
      devSkipTalk();
      const hex = devHexOfType(type);
      if (!hex) throw new Error('no hex offers a ' + type + ' venture');
      ventureTo(hex.id);
    });
  for (const [t, T] of Object.entries(CAMPAIGN.terrain || {}))
    add('Terrain', 'terrain-' + t, T.name || t, o => {
      devCampaign(o, 2);
      devSkipTalk();
      let hex = null;
      for (let s = story.seed; s < story.seed + 100 && !hex; s++) {
        story.map = generateWorldMap(s);
        story.captured = [HOME_HEX];
        hex = [...HEXES.values()].find(h => h.t === t);
      }
      if (!hex) throw new Error('no world map has terrain ' + t);
      story.hex = hex.id;
      enterStoryDungeon();
    });
  add('Campaign', 'prince', 'The lair: the demon prince and his two', o => {
    devCampaign(o, 8);
    devSkipTalk();
    setPartyLevel(o.level || 15); // before the lair is filled, so they fit
    story.hex = lairHex().id;
    enterStoryDungeon();
    const { lord } = story.venture.prince,
      at = hexSpot(story.venture.x, story.venture.y, 6, 9);
    if (at) for (const m of party) Object.assign(m, { x: at[0] + 0.5, y: at[1] + 0.5, z: elevAt(at[0], at[1]) });
    ctrl.face = Math.atan2(lord.y - ctrl.y, lord.x - ctrl.x);
  });
  for (const [id, I] of Object.entries(INTERIORS))
    for (const v of Object.keys(I.versions || {}))
      add('Interiors', 'interior-' + id + '-' + v, I.name + ': ' + (VERSION_NAMES[v] || v).toLowerCase(), o => {
        devCampaign(o, v === 'before' ? 0 : 2);
        devSkipTalk();
        enterInterior(id, v);
      });
  return out;
}
/** Load a scene by id. Returns the state snapshot; throws on an unknown id or a scene that can't be built. */
function devLoad(id, opts = {}) {
  if (WT_EDITION === 'public') return;
  const scene = devScenes().find(s => s.id === id);
  if (!scene) throw new Error('unknown dev scene: ' + id);
  // leave whatever was on screen
  closeEdit();
  closeInv();
  closeKeyMap();
  if (settingsOpen()) closeSettings();
  dialogue = null;
  devPlain = false;
  devResetLog();
  sandbox = true;
  menu.style.display = 'none';
  // the same scene loads the same way whatever was played before
  rnd = seededDice(opts.seed || 1);
  story = null;
  mode = 'dungeon';
  time = simFrame = lodSeed = noiseT = 0;
  Object.assign(weather, devFresh.weather);
  Object.assign(mouse, devFresh.mouse);
  Object.assign(aimPan, { x: 0, y: 0 });
  scene.run(opts);
  devScene = { id, opts };
  state = 'play';
  if (!opts.talk && id !== 'world-map') devSkipTalk();
  if (opts.level) setPartyLevel(clamp(opts.level, 1, levelCap()));
  devTime(opts.time);
  // every load starts the same way: clear sky, normal speed, nothing held over from the last scene
  devWeather(opts.weather || 'sunny');
  devGod = !!opts.god;
  devFreeze = !!opts.freeze;
  devSpeed = 1;
  computeVis();
  return devState();
}
/** The address that opens the current scene again. */
function devLink() {
  if (devScene && devScene.moment) return location.origin + location.pathname + '?moment=' + devScene.moment;
  const q = new URLSearchParams({ dev: devScene ? devScene.id : 'gym' });
  const o = (devScene && devScene.opts) || {};
  for (const k of ['cls', 'party', 'seed', 'talk']) if (o[k]) q.set(k === 'cls' ? 'class' : k, String(+o[k] || o[k]));
  if (ctrl && ctrl.level > 1) q.set('level', String(ctrl.level));
  if (isNight()) q.set('time', 'night');
  if (weather.type !== 'sunny') q.set('weather', weather.type);
  if (devGod) q.set('god', '1');
  if (devFreeze) q.set('freeze', '1');
  return location.origin + location.pathname + '?' + q;
}
function devOptsFromURL(q) {
  return {
    cls: q.get('class') || undefined,
    party: q.get('party') || undefined,
    level: +q.get('level') || undefined,
    seed: +q.get('seed') || undefined,
    time: q.get('time') || undefined,
    weather: q.get('weather') || undefined,
    god: q.has('god') ? q.get('god') !== '0' : undefined,
    freeze: q.has('freeze') ? q.get('freeze') !== '0' : undefined,
    talk: q.has('talk') && q.get('talk') !== '0',
  };
}
/** Run the simulation for `seconds` in fixed steps, whether or not the loop is paused. */
function devStep(seconds = 1) {
  for (let i = 0, n = Math.round(seconds * 30); i < n; i++) {
    devTick();
    update(1 / 30);
    if (ctrl) syncCamera(); // or the cursor would stay over the spot last drawn
  }
}
/** A plain object describing the run, for scripts and bug reports. */
function devState() {
  const enemies = {};
  for (const e of ents) enemies[e.type] = (enemies[e.type] || 0) + 1;
  return {
    scene: devScene && devScene.id,
    mode,
    state,
    depth,
    dialogue: dialogue ? dialogue.kind : null,
    interior: interior ? interior.id + '-' + interior.version : null,
    venture: story && story.venture ? story.venture.type : null,
    map: MW + 'x' + MH,
    time: Math.round(dayTime),
    night: isNight(),
    weather: weather.type,
    wave,
    party: party.map(m => ({
      name: m.name || m.c.name,
      cls: m.cid,
      level: m.level,
      hp: Math.round(m.hp),
      maxhp: m.maxhp,
      x: +m.x.toFixed(2),
      y: +m.y.toFixed(2),
      weapon: m.eq.weapon || null,
      controlled: m === ctrl,
    })),
    enemies,
    damage: { hits: devLog.hits, total: devLog.total, last: devLog.last, kills: devLog.kills.slice() },
    errors: perf.problems.filter(p => p.level === 'error').length,
  };
}

// ---------- panel ----------
const devRoot = document.createElement('div');
devRoot.id = 'devlab';
devRoot.hidden = true;
devRoot.innerHTML = '<button id="devTab" type="button">DEV · F4</button><aside id="devPanel" hidden></aside>';
document.body.append(devRoot);
const devPanel = /** @type {HTMLElement} */ (devRoot.querySelector('#devPanel'));
const devInRun = () =>
  WT_EDITION !== 'public' &&
  state !== 'menu' &&
  (sandbox || mode === 'devtest') &&
  !(typeof cutscenePreviewMode !== 'undefined' && cutscenePreviewMode);
/** Make an element with properties and children. */
function devEl(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const devButton = (text, onclick, id) =>
  devEl('button', { type: 'button', textContent: text, onclick, ...(id ? { id } : {}) });
function devSelect(id, entries) {
  const s = devEl('select', { id });
  for (const [value, text] of entries) s.append(new Option(text, value));
  return s;
}
const devValue = id => /** @type {HTMLSelectElement} */ (devPanel.querySelector('#' + id)).value;
function devSection(title, open, ...rows) {
  return devEl('details', { open }, devEl('summary', { textContent: title }), ...rows);
}
const devRow = (...kids) => devEl('div', { className: 'devRow' }, ...kids);
let devMsg = '';
/** Run a panel action; a scene that fails says so in the panel instead of dying silently. */
function devDo(fn) {
  devMsg = '';
  try {
    fn();
  } catch (err) {
    console.error(err);
    WT_noteError(err);
    devMsg = String((err && err.message) || err);
  }
  devSync();
}
function devPlayed(ok) {
  const last = devPlayLog[devPlayLog.length - 1];
  devMsg = ok ? 'There. The game is yours.' : last && last.kind === 'FAILED' ? 'Stopped at "' + devPlayInfo.step + '": ' + last.text : 'Stopped. The game is yours.'; // prettier-ignore
  devSync();
}
/** Show a picture in the panel; clicking it saves it at full size. */
function devShowPic(c) {
  const img = devEl('img', { src: c.toDataURL('image/jpeg', 0.9), title: 'Click to save' });
  img.onclick = () => devEl('a', { href: c.toDataURL('image/png'), download: 'whiskeytunnels.png' }).click();
  devPanel.querySelector('#devPic').replaceChildren(img);
}
function devBuildPanel() {
  const groups = {};
  for (const s of devScenes()) (groups[s.group] = groups[s.group] || []).push(s);
  const scene = devEl('select', { id: 'devSceneSel' });
  for (const [g, list] of Object.entries(groups)) {
    const og = devEl('optgroup', { label: g });
    for (const s of list) og.append(new Option(s.label, s.id));
    scene.append(og);
  }
  const classes = CLASS_IDS.map(c => [c, CL[c].name]);
  const items = Object.keys(IT)
    .filter(id => typeof IT[id] === 'object')
    .map(id => [id, (IT[id].tier ? 'T' + IT[id].tier + ' ' : '') + IT[id].name]);
  const toggle = (id, text, get, set) => {
    const box = devEl('input', { type: 'checkbox', id, checked: get() });
    box.onchange = () => devDo(() => set(box.checked));
    return devEl('label', {}, box, ' ' + text);
  };
  const moment = devEl('select', { id: 'devMoment' }),
    script = devEl('textarea', {
      id: 'devScript',
      rows: 4,
      spellcheck: false,
      placeholder: 'walk quest\npress interact\ntalk',
    });
  for (const [id, p] of Object.entries(DEV_PLAYS)) {
    const og = devEl('optgroup', { label: p.label });
    for (const m of devMoments()) if (m.play === id) og.append(new Option(m.moment.replace(/-/g, ' '), m.moment));
    moment.append(og);
  }
  if (devScene && devScene.moment) moment.value = devScene.moment;
  devPanel.replaceChildren(
    devRow(
      devEl('b', { textContent: 'DEV LAB' }),
      devButton('Close', () => devOpen(false))
    ),
    devEl('div', { id: 'devStatus' }),
    devSection(
      'Scene',
      true,
      devRow(scene),
      devRow(
        devSelect('devSceneCls', [['', 'Class: default'], ...classes]),
        devEl('input', { id: 'devSeed', type: 'number', value: '1', title: 'Seed', min: '1' })
      ),
      devRow(
        devButton(
          'Load',
          () =>
            devDo(() =>
              devLoad(scene.value, { cls: devValue('devSceneCls') || undefined, seed: +devValue('devSeed') || 1 })
            ),
          'devLoadBtn'
        ),
        devButton('Copy link', () =>
          devDo(() => {
            const link = devLink();
            devMsg = link;
            if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
          })
        )
      )
    ),
    devSection(
      'Moments',
      true,
      devRow(moment),
      devRow(
        devButton('Jump there', () => devDo(() => devGoTo(moment.value, false, devPlayed)), 'devJump'),
        devButton('Watch', () => devDo(() => devGoTo(moment.value, true, devPlayed)), 'devWatchBtn'),
        devButton('Take over', () => devDo(() => devStopPlay()))
      ),
      devRow(script),
      devRow(
        devButton('Run', () => devDo(() => devStartPlay(script.value, '', false, devPlayed)), 'devRunBtn'),
        devButton('Run and watch', () => devDo(() => devStartPlay(script.value, '', true, devPlayed))),
        devButton('Copy report', () =>
          devDo(() => {
            if (navigator.clipboard) navigator.clipboard.writeText(devReport({ log: 40 })).catch(() => {});
            devMsg = 'Report copied';
          })
        )
      )
    ),
    devSection(
      'View',
      true,
      devRow(
        toggle('devClear', 'Fog off, lights on', () => !!(devView && devView.clear), v => devSetView({ clear: v })) // prettier-ignore
      ),
      devRow(
        toggle('devBare', 'Hide the HUD', () => !!(devView && devView.bare), v => devSetView({ bare: v })) // prettier-ignore
      ),
      devRow(
        toggle('devCam', 'Free camera (drag, wheel zooms)', () => !!(devView && devView.cam), v => devSetView({ cam: v ? { x: ctrl.x, y: ctrl.y } : null, zoom: 1 })) // prettier-ignore
      ),
      devRow(
        devButton('Both views', () => devDo(() => devShowPic(devBoth())), 'devBothBtn'),
        devButton('Next second, frame by frame', () => devDo(() => devShowPic(devStrip())), 'devStripBtn')
      ),
      devEl('div', { id: 'devPic' })
    ),
    devSection(
      'Character',
      true,
      devRow(
        devSelect('devCls', classes),
        devButton('Become', () => devDo(() => devSetClass(ctrl, devValue('devCls'))))
      ),
      devRow(
        devSelect(
          'devLevel',
          Array.from({ length: LV.maxLevel }, (_, i) => [String(i + 1), 'Level ' + (i + 1)])
        ),
        devButton('Set party', () => devDo(() => setPartyLevel(+devValue('devLevel'))))
      ),
      devRow(
        devSelect('devItem', items),
        devButton('Give', () =>
          devDo(() => {
            if (!devGive(devValue('devItem'))) devMsg = 'No room in the satchel';
          })
        )
      ),
      devRow(
        devButton('All spells', () => devDo(() => devAllSpells())),
        devButton('Fill stores', () => devDo(devRich)),
        devButton('Hurt party', () => devDo(() => devHurtParty()))
      ),
      devRow(
        toggle(
          'devGod',
          'God mode',
          () => devGod,
          v => (devGod = v)
        )
      )
    ),
    devSection(
      'Enemies',
      true,
      devRow(
        devSelect(
          'devEnemy',
          Object.keys(EN).map(id => [id, id.replace(/_/g, ' ')])
        ),
        devSelect(
          'devCount',
          ['1', '3', '10', '50', '300'].map(n => [n, 'x' + n])
        )
      ),
      devRow(
        devButton('Spawn', () => devDo(() => devSpawn(devValue('devEnemy'), +devValue('devCount')))),
        devButton('Dummy', () => devDo(() => devSpawn(devValue('devEnemy'), +devValue('devCount'), true))),
        devButton('Clear', () => devDo(devClear))
      ),
      devRow(
        toggle(
          'devFreeze',
          'Freeze enemies',
          () => devFreeze,
          v => (devFreeze = v)
        )
      ),
      devEl('div', { id: 'devMeter' })
    ),
    devSection(
      'World',
      false,
      devRow(
        devButton('Day', () => devDo(() => devTime('day'))),
        devButton('Night', () => devDo(() => devTime('night'))),
        devSelect(
          'devWeatherSel',
          WEATHER_TYPES.map(w => [w, w])
        ),
        devButton('Set', () => devDo(() => devWeather(devValue('devWeatherSel'))))
      ),
      devRow(
        devEl('span', { textContent: 'Speed' }),
        ...[0, 0.25, 0.5, 1, 2, 4].map(v =>
          devButton(v ? v + 'x' : 'Pause', () => devDo(() => (devSpeed = v)), 'devSpeed' + String(v).replace('.', ''))
        ),
        devButton('Step', () => devDo(() => devStep(0.1)))
      )
    )
  );
  // show what is on screen now, not the first entry of each list
  const pick = (id, v) => {
    /** @type {HTMLSelectElement} */ (devPanel.querySelector('#' + id)).value = v;
  };
  if (devScene) {
    scene.value = devScene.id;
    pick('devSceneCls', devScene.opts.cls || '');
    pick('devSeed', String(devScene.opts.seed || 1));
  }
  if (ctrl) {
    pick('devCls', ctrl.cid);
    pick('devLevel', String(ctrl.level));
    if (ctrl.eq.weapon) pick('devItem', ctrl.eq.weapon);
  }
  pick('devWeatherSel', weather.type);
}
/** Keep the changing parts of the panel current. */
function devSync() {
  if (devPanel.hidden) return;
  const status = devPanel.querySelector('#devStatus'),
    meter = devPanel.querySelector('#devMeter');
  if (!status || !meter || !ctrl) return;
  const secs = devLog.end - devLog.start;
  status.textContent =
    (devRunning ? `On the way: ${devClockText(devPlayTime)} played, ${devPlayInfo.step}` : devMsg) ||
    `${devScene ? devScene.id : mode} · ${ctrl.c.name} lv ${ctrl.level} · tile ${Math.floor(ctrl.x)},${Math.floor(ctrl.y)} · ${ents.length} enemies`;
  meter.textContent = devLog.hits
    ? `Last ${devLog.last} · ${devLog.hits} hits, ${devLog.total} damage` +
      (secs > 0.2 ? ` · ${Math.round(devLog.total / secs)} per second` : '') +
      devLog.kills.map(k => ` · ${k.type} would die in ${k.hits}`).join('')
    : 'Hit a dummy to measure damage.';
  for (const v of [0, 0.25, 0.5, 1, 2, 4]) {
    const b = devPanel.querySelector('#devSpeed' + String(v).replace('.', ''));
    if (b) b.classList.toggle('on', devSpeed === v);
  }
  for (const [id, v] of [
    ['devGod', devGod],
    ['devFreeze', devFreeze],
  ])
    /** @type {HTMLInputElement} */ (devPanel.querySelector('#' + id)).checked = !!v;
}
function devOpen(open) {
  if (WT_EDITION === 'public') return false;
  if (open && !devInRun()) return false;
  if (open) devBuildPanel();
  devPanel.hidden = !open;
  devSync();
  return open;
}
devRoot.querySelector('#devTab').addEventListener('click', () => devOpen(devPanel.hidden));
// the panel's keys and wheel stay in the panel
for (const type of ['keydown', 'keyup', 'wheel', 'mousedown', 'contextmenu'])
  devRoot.addEventListener(type, e => {
    if (type === 'keydown' && /** @type {KeyboardEvent} */ (e).key === 'F4') return;
    e.stopPropagation();
  });
// buttons give the focus back, so Space and Enter go on playing the game
devRoot.addEventListener('click', e => {
  const b = /** @type {HTMLElement} */ (e.target).closest('button, input[type=checkbox]');
  if (b) /** @type {HTMLElement} */ (b).blur();
});
addEventListener(
  'keydown',
  e => {
    if (e.key !== 'F4' || e.altKey || !devInRun() || WT_EDITION === 'public') return;
    e.preventDefault();
    e.stopPropagation();
    devOpen(devPanel.hidden);
  },
  true
);
setInterval(() => {
  const show = devInRun();
  devRoot.hidden = !show;
  if (show) devSync();
}, 250);

// ---------- scripts and links ----------
if (WT_EDITION !== 'public')
  Object.assign(window.WT_DEV, {
    scenes: () => devScenes().map(({ id, group, label }) => ({ id, group, label })),
    load: devLoad,
    link: devLink,
    state: devState,
    report: devReport,
    replay: recReplay,
    bugFile: recFile,
    play: devPlay,
    plays: () => Object.entries(DEV_PLAYS).map(([id, p]) => ({ id, label: p.label })),
    moments: devMoments,
    goTo: devGoTo,
    goNow: devGoNow,
    view: devSetView,
    shot: devShot,
    both: devBoth,
    strip: devStrip,
    step: devStep,
    spawn: (type, count, dummy) => devSpawn(type, count, dummy).length,
    clear: devClear,
    give: devGive,
    allSpells: devAllSpells,
    rich: devRich,
    hurt: devHurtParty,
    setClass: (cid, subclass) => !!devSetClass(ctrl, cid, subclass),
    god(on) {
      devGod = !!on;
    },
    freeze(on) {
      devFreeze = !!on;
    },
    speed(v) {
      devSpeed = Math.max(0, Number(v) || 0);
    },
    open: devOpen,
  });
// index.html?dev=<scene id>[&class=&level=&seed=&time=&weather=&god=&freeze=&talk=&party=]
{
  const q = new URLSearchParams(location.search),
    id = WT_EDITION === 'public' ? null : q.get('dev'),
    moment = WT_EDITION === 'public' ? null : q.get('moment');
  if (moment) {
    // index.html?moment=<name>[&watch=1]: play up to a moment, then hand over
    menu.style.display = 'none';
    devGoTo(moment, q.get('watch') === '1', ok => {
      if (!ok) devOpen(true);
      devPlayed(ok);
    });
  } else if (id !== null) {
    try {
      devLoad(id || 'gym', devOptsFromURL(q));
    } catch (err) {
      console.error(err);
      sandbox = false;
      showMenu();
    }
  }
}
// the last script of the page, so every variable the bug recorder looks for is there now
recFindNames().catch(err => console.warn('bug recorder off:', err));
