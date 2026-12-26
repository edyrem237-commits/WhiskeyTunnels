// Live zombie combat backdrop on the main menu (Mindustry-style attract mode).

const ATTRACT_MAP_IDS = [
  'islands',
  'mountain-ravine',
  'basalt-tideway',
  'sunken-root-sanctum',
  'astrolabe-mesa',
  'ashen-springs',
];
const ATTRACT_CAM_MENU_SHIFT = 0.17; // pan so fighting stays right of the home menu
const ATTRACT_NEAR_SPAWN_R = [7, 22];
const ATTRACT_PARTY_SLOTS = [
  { cid: 'knight', subclass: 'knight', gender: 'Male' },
  { cid: 'ranger', subclass: 'musketeer', gender: 'Female' },
  { cid: 'cleric', subclass: 'cleric', gender: 'Unspecified' },
  { cid: 'engineer', subclass: 'glyph_engineer', gender: 'Female' },
];
const ATTRACT_ZOMBIE_CAP = 42;
const ATTRACT_ZOMBIE_TARGET = 28;
const ATTRACT_SCENE_SECONDS = 52;
const ATTRACT_ORBIT_R = 4.2;
const ATTRACT_ORBIT_SPEED = 0.045;

let attractActive = false,
  attractPaused = false,
  attractMapIx = 0,
  attractSceneT = 0,
  attractOrbit = 0,
  attractSavedWavesMapId = null,
  attractMute = false,
  attractCamX = 0,
  attractCamY = 0;

const attractMaps = () => ATTRACT_MAP_IDS.filter(id => MAPS[id] && MAPS[id].kind === 'waves');

function attractOn() {
  return attractActive;
}
function attractMutesSfx() {
  return attractMute;
}
function attractHomeScreen() {
  return (
    typeof menu !== 'undefined' && menu.style.display !== 'none' && menu.dataset.screen === 'home' && !settingsOpen()
  );
}
function attractShouldSimulate() {
  if (!attractActive || attractPaused || loopPaused) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;
  if (!attractHomeScreen()) return false;
  if (versionHistory && versionHistory.open) return false;
  return true;
}
function attractDtScale() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  if (!attractShouldSimulate()) return 0;
  return 1;
}

function attractSetMenuClass(on) {
  if (typeof menu === 'undefined') return;
  menu.classList.toggle('attract-live', on && attractHomeScreen());
}

function attractZombieKind() {
  const r = rnd();
  return r < 0.08 ? 'zombie_bomber' : r < 0.28 ? 'zombie_runner' : 'zombie';
}
/** Spawns around the party so combat is on screen immediately (edge spawns are too far on big maps). */
function attractSpawnBatch(n) {
  if (!party || !party.length) return 0;
  let made = 0;
  let cx = 0,
    cy = 0;
  for (const m of party) {
    cx += m.x;
    cy += m.y;
  }
  cx /= party.length;
  cy /= party.length;
  const mult = waveHp(Math.max(1, wave));
  for (let i = 0; i < n && ents.length < ATTRACT_ZOMBIE_CAP; i++) {
    const kind = attractZombieKind();
    let placed = false;
    for (let t = 0; t < 24 && !placed; t++) {
      const ang = rnd() * Math.PI * 2,
        dist = ATTRACT_NEAR_SPAWN_R[0] + rnd() * (ATTRACT_NEAR_SPAWN_R[1] - ATTRACT_NEAR_SPAWN_R[0]),
        x = Math.floor(cx + Math.cos(ang) * dist),
        y = Math.floor(cy + Math.sin(ang) * dist);
      if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || solid(x, y) || fortCells[y * MW + x]) continue;
      spawnInTile(kind, x, y, mult);
      const e = ents[ents.length - 1];
      e.aggro = true;
      e.z = elevAt(x, y);
      placed = true;
      made++;
    }
    if (!placed && spawnZombieEdge()) {
      const e = ents[ents.length - 1];
      e.type = kind;
      e.b = Object.assign({}, EN[kind]);
      e.maxhp = e.hp = mult;
      made++;
    }
  }
  return made;
}

function attractCombatCenter() {
  let sx = 0,
    sy = 0,
    n = 0;
  for (const m of party) {
    if (m.hp <= 0) continue;
    sx += m.x;
    sy += m.y;
    n++;
  }
  for (const e of ents) {
    if (!e.zombie || e.hp <= 0) continue;
    let near = false;
    for (const m of party) {
      if (m.hp > 0 && Math.hypot(m.x - e.x, m.y - e.y) < 32) {
        near = true;
        break;
      }
    }
    if (!near) continue;
    sx += e.x;
    sy += e.y;
    n++;
  }
  if (!n) return null;
  return { x: sx / n, y: sy / n };
}

function attractPlaceParty(map) {
  let sx = MW >> 1,
    sy = MH >> 1;
  if (map.spawn) {
    sx = map.spawn[0];
    sy = map.spawn[1];
  } else if (map.supplyAt) {
    sx = map.supplyAt[0];
    sy = map.supplyAt[1];
  }
  placeParty(sx, sy);
  for (const m of party) {
    m.level = 10;
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.ai = true;
    m.order = null;
    setMemberLevel(m, 10);
  }
  ctrl = party[0];
  ctrl.ai = true;
}

function attractBootWorld() {
  const maps = attractMaps();
  if (!maps.length) return false;
  const id = maps[attractMapIx % maps.length];
  attractMapIx++;
  rnd = seededDice(((attractMapIx * 2654435761) ^ 0x9e3779b9) & 0xffffffff);
  mode = 'waves';
  wavesMapId = id;
  ents = [];
  projs = [];
  fx = [];
  zones = [];
  props = [];
  pickups = [];
  texts = [];
  forts = [];
  fortCells = [];
  party = ATTRACT_PARTY_SLOTS.map((s, i) =>
    makeMember(
      {
        cid: s.cid,
        subclass: s.subclass,
        gender: s.gender,
        hair: defaultHair(s.gender, i),
        hairColor: defaultHairColor(i),
      },
      true
    )
  );
  ctrl = party[0];
  elem = 0;
  depth = 0;
  time = 0;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  resetWaveKit();
  buildAuthoredWaves(MAPS[id]);
  attractPlaceParty(MAPS[id]);
  bannerT = 0;
  wave = 4;
  wphase = 'fight';
  wT = 0;
  toSpawn = ATTRACT_ZOMBIE_TARGET;
  waveTotal = ATTRACT_ZOMBIE_TARGET;
  spawnAcc = 12;
  attractSpawnBatch(ATTRACT_ZOMBIE_TARGET);
  time = 14 * 60; // afternoon light for a readable backdrop
  attractSceneT = 0;
  attractOrbit = rnd() * 6.28;
  const cx = party.reduce((s, m) => s + m.x, 0) / party.length,
    cy = party.reduce((s, m) => s + m.y, 0) / party.length;
  attractCamX = cx;
  attractCamY = cy;
  computeVis();
  if (typeof resetFlow === 'function') resetFlow();
  return true;
}

function startAttract() {
  const q = new URLSearchParams(location.search);
  if (q.get('stage') || q.has('noattract')) return;
  attractSavedWavesMapId = wavesMapId;
  attractMute = true;
  attractActive = true;
  attractPaused = false;
  state = 'attract';
  if (!attractBootWorld()) {
    attractActive = false;
    attractMute = false;
    state = 'menu';
    return;
  }
  attractSetMenuClass(true);
}

function stopAttract() {
  if (!attractActive) return;
  attractActive = false;
  attractMute = false;
  attractPaused = false;
  wavesMapId = attractSavedWavesMapId;
  attractSetMenuClass(false);
  party = null;
  ctrl = null;
  ents = [];
  projs = [];
  fx = [];
  forts = [];
  fortCells = [];
  props = [];
  pickups = [];
  texts = [];
  bannerT = 0;
  resetFlow();
  state = 'menu';
}

function attractMemberDied(m) {
  if (!attractActive) return false;
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.infection = 0;
  say(m, '', '#fff', 0.01);
  return true;
}

function attractReviveParty() {
  for (const m of party) {
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.infection = 0;
    m.stunT = 0;
  }
  downed.length = 0;
}

function attractSyncCamera(dt) {
  if (!party || !party.length) return;
  let cx = 0,
    cy = 0,
    n = 0;
  for (const m of party) {
    if (m.hp <= 0) continue;
    cx += m.x;
    cy += m.y;
    n++;
  }
  if (!n) {
    attractReviveParty();
    return;
  }
  cx /= n;
  cy /= n;
  attractOrbit += dt * ATTRACT_ORBIT_SPEED;
  const blob = attractCombatCenter();
  const focusX = (blob ? blob.x : cx) + Math.cos(attractOrbit) * ATTRACT_ORBIT_R * 0.22;
  const focusY = (blob ? blob.y : cy) + Math.sin(attractOrbit) * ATTRACT_ORBIT_R * 0.18;
  const k = 1 - Math.exp(-2.8 * dt);
  attractCamX += (focusX - attractCamX) * k;
  attractCamY += (focusY - attractCamY) * k;
  camX = attractCamX;
  camY = attractCamY;
  camSX = (camX - camY) * HW - VW * ATTRACT_CAM_MENU_SHIFT;
  camSY = (camX + camY) * HH - (elevAt(Math.floor(camX), Math.floor(camY)) || 0) * Z_PX - VH * 0.02;
}

function attractAfterUpdate(dt) {
  if (!attractActive) return;
  bannerT = 0;
  wphase = 'fight';
  if (wT > 0) wT = 0;
  const live = ents.filter(e => e.zombie && e.hp > 0).length;
  if (live < ATTRACT_ZOMBIE_TARGET - 4) attractSpawnBatch(ATTRACT_ZOMBIE_TARGET - live);
  if (toSpawn <= 0 && live < 8) toSpawn = 12;
  if (!party.some(m => m.hp > 0)) attractReviveParty();
  attractSceneT += dt;
  if (attractSceneT >= ATTRACT_SCENE_SECONDS) {
    attractBootWorld();
    attractSetMenuClass(true);
  }
}

function tickAttractMenu() {
  if (!attractActive) return;
  const sim = attractShouldSimulate();
  if (attractPaused !== !sim) {
    attractPaused = !sim;
    attractSetMenuClass(attractHomeScreen());
  }
}

function drawAttractVignette() {
  if (!attractActive || !attractHomeScreen()) return;
  beginUi();
  const edge = ctx.createLinearGradient(0, 0, VW * 0.48, 0);
  edge.addColorStop(0, 'rgba(8, 7, 10, 0.55)');
  edge.addColorStop(0.5, 'rgba(8, 7, 10, 0.1)');
  edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, VW, VH);
  const g = ctx.createRadialGradient(VW * 0.62, VH * 0.48, VH * 0.15, VW * 0.62, VH * 0.48, Math.max(VW, VH) * 0.82);
  g.addColorStop(0, 'rgba(255, 248, 230, 0.06)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
}

function attractHudHidden() {
  return attractActive && typeof attractHomeScreen === 'function' && attractHomeScreen();
}
