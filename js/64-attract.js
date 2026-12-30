// The fight on the main menu: four companions against zombies on The Islands, on the real engine, without sound, fog,
// HUD or words. Settings > Theme puts it in the window, behind the whole menu, or turns it off. The page around it never
// notices: what a run would own (state, mode, the map choice) is swapped in for one step and put back after it.

const ATTRACT_MAP = 'islands',
  ATTRACT_STEP = 1 / 30, // seconds between steps: half the usual rate leaves the menu its speed
  ATTRACT_ZOMBIES = 24,
  ATTRACT_NEAR = [6, 13], // tiles from the party for the first ones, so the fight is on at once
  ATTRACT_FAR = [8, 17], // ...and for the ones after them, who also start out of sight
  ATTRACT_LOST = 22, // tiles from the party at which a zombie is given up
  ATTRACT_STRAY = 9, // tiles from the leader at which a companion comes back
  ATTRACT_LEAN = 2.5, // tiles the view may lean from the party towards the zombies
  ATTRACT_ZOOM = 16 / 22, // the window is small, so it shows the world smaller (a step of RENDER_STEPS: no seams)
  ATTRACT_FRESH = 240; // seconds until the scene starts over, so nothing piles up while the menu is left open
const ATTRACT_PARTY = [
  { cid: 'knight', subclass: 'knight', gender: 'Male' },
  { cid: 'ranger', subclass: 'musketeer', gender: 'Female' },
  { cid: 'cleric', subclass: 'cleric', gender: 'Unspecified' },
  { cid: 'engineer', subclass: 'glyph_engineer', gender: 'Female' },
];

let attractOn = false, // there is a scene to go on with
  attractWait = 0, // seconds since the last step
  attractAge = 0,
  attractRnd = null,
  attractGlassMask = /** @type {HTMLImageElement | null} */ (null),
  attractGlassSrc = '';
const attractCam = { x: 0, y: 0, turn: 0, shift: 0 };
const attractPane = /** @type {HTMLCanvasElement} */ (document.getElementById('menuFight')),
  attractCalm = matchMedia('(prefers-reduced-motion: reduce)'),
  attractStill = new URLSearchParams(location.search).has('noattract') || !!window['WT_STILL_MENU']; // tests

/** Where the fight is to be seen now: 'window', 'behind' or 'off'. */
function attractPlace() {
  const q = SET.menuFight;
  if (attractStill || attractCalm.matches || q === 'off' || !MAPS[ATTRACT_MAP]) return 'off';
  if (state !== 'menu' || menu.style.display === 'none' || menu.dataset.screen !== 'home') return 'off';
  return q === 'behind' ? 'behind' : 'window';
}
/** The still window picture (ui/window.webp and theme variants) is only for attract-off and other non-live cases. */
function attractStillWindow() {
  const place = attractPlace();
  if (menu.dataset.screen !== 'home') return true;
  return place !== 'window' && place !== 'behind';
}
function attractGlassUrl() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--art-window-glass').trim();
  const m = raw.match(/url\((['"]?)(.+?)\1\)/);
  return m ? m[2] : 'ui/window-glass.webp';
}
/** ui/*-window-glass.webp: canvas masks alone are unreliable, so the pane is clipped when copied. */
function attractLoadGlassMask() {
  const src = attractGlassUrl();
  if (src === attractGlassSrc && attractGlassMask?.complete) return;
  attractGlassSrc = src;
  attractGlassMask = null;
  const i = new Image();
  i.onload = () => (attractGlassMask = i);
  i.src = src;
}
function attractCopyPane() {
  const w = attractPane.width,
    h = attractPane.height,
    ctx = attractPane.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(cv, 0, 0, w, h);
  if (!attractGlassMask?.complete) return;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(attractGlassMask, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
}
function attractSyncWindow() {
  menu.classList.toggle('menu-still-window', attractStillWindow());
  if (!menu.classList.contains('fight-window')) menu.classList.remove('fight-ready');
  attractLoadGlassMask();
}
/** Called by the game loop every frame. */
function attractFrame(dt) {
  if (state !== 'menu') attractOn = false; // a run has taken over the world
  const place = attractPlace();
  attractSyncWindow();
  if (place === 'off' || !attractOn) menu.classList.remove('fight-window', 'fight-behind');
  if (
    place === 'off' ||
    settingsOpen() ||
    versionHistory.open ||
    creditsPage.open ||
    diffPage.open ||
    document.hidden ||
    !recRun.names
  )
    return;
  attractWait += dt;
  if (attractWait < ATTRACT_STEP - 0.004) return;
  const step = Math.min(attractWait, 0.05);
  attractWait = 0;
  // the window is hidden on narrow screens, and some themes have none
  const live = attractPane.closest('.menu-live');
  if (place === 'window' && (!live || !live.offsetWidth)) return;
  attractStep(step, place);
  menu.classList.toggle('fight-window', place === 'window');
  menu.classList.toggle('fight-behind', place === 'behind');
}
/** One step of the fight and its picture. */
function attractStep(dt, place) {
  const keep = { state, mode, wavesMapId, rnd, VW, VH, renderScale, worldOnly };
  state = 'play';
  mode = 'waves';
  wavesMapId = ATTRACT_MAP;
  attractBusy = true;
  WT_SND.noMuffle = true;
  try {
    if (!attractOn || attractAge > ATTRACT_FRESH) attractBoot();
    rnd = attractRnd;
    attractAge += dt;
    const box = place === 'window' ? attractPane.closest('.menu-live').getBoundingClientRect() : null;
    if (box) {
      const w = Math.max(1, Math.round(box.width / pageShrink)),
        h = Math.max(1, Math.round(box.height / pageShrink));
      if (attractPane.width !== w || attractPane.height !== h) Object.assign(attractPane, { width: w, height: h });
      // drawn in a corner of the game's canvas, which the menu covers, and copied from there
      renderScale = Math.min(ATTRACT_ZOOM, 1);
      VW = Math.ceil(w / renderScale);
      VH = Math.ceil(h / renderScale);
    }
    attractCam.shift = !box && VW > 880 ? VW * 0.17 : 0; // the open menu has its panel on the left
    update(dt);
    attractTend();
    attractLook(dt);
    attractDraw();
    if (box) {
      attractCopyPane();
      menu.classList.add('fight-ready');
    }
  } finally {
    attractBusy = false;
    WT_SND.noMuffle = false;
    ({ state, mode, wavesMapId, rnd, VW, VH, renderScale, worldOnly } = keep);
  }
}
function attractBoot() {
  attractRnd = rnd = seededDice((recDrawDice() * 2 ** 32) | 0);
  story = null;
  dialogue = null;
  delve = null;
  command = null;
  downed = [];
  buildOn = false;
  time = depth = elem = coins = simFrame = lodSeed = 0;
  res = { wood: 0, iron: 0, seeds: 0 };
  resetTally();
  party = ATTRACT_PARTY.map((s, i) =>
    makeMember({ ...s, hair: defaultHair(s.gender, i), hairColor: defaultHairColor(i) }, true)
  );
  party.forEach((m, i) => equipWaveWeapon(m, ATTRACT_PARTY[i]));
  ctrl = party[0];
  resetWaveKit();
  enterFloor();
  for (const m of party) {
    setMemberLevel(m, 10);
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.ai = true;
  }
  wave = 4;
  attractAge = 0;
  attractOn = true;
  bannerT = 0;
  Object.assign(attractCam, { x: ctrl.x, y: ctrl.y, turn: recDrawDice() * 6.28 });
  weather.type = 'sunny';
  snapWeatherFx();
  computeVis();
  attractSend(ATTRACT_ZOMBIES, true);
}
/** Where the fight is: the first of the party, whom the others follow. */
const attractMiddle = () => ({ x: ctrl.x, y: ctrl.y });
const attractSeen = (x, y) => {
  const s = toScreen(x, y);
  return s.x > -60 && s.x < VW + 60 && s.y > -40 && s.y < VH + 100;
};
/** A dry tile between `near` and `far` tiles from the party, out of sight if `hidden`. Null when the dice miss. */
function attractSpot(range, hidden) {
  const [near, far] = range,
    at = attractMiddle(),
    a = rnd() * Math.PI * 2,
    r = near + rnd() * (far - near),
    x = Math.floor(at.x + Math.cos(a) * r),
    y = Math.floor(at.y + Math.sin(a) * r);
  if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || solid(x, y) || tileAt(x, y) === 11) return null;
  return hidden && attractSeen(x, y) ? null : { x, y };
}
/** New zombies around the party. */
function attractSend(n, first) {
  const hp = waveHp(wave);
  for (let tries = n * 12; n > 0 && tries > 0; tries--) {
    const at = attractSpot(first ? ATTRACT_NEAR : ATTRACT_FAR, !first);
    if (!at) continue;
    const k = rnd();
    spawnInTile(k < 0.08 ? 'zombie_bomber' : k < 0.28 ? 'zombie_runner' : 'zombie', at.x, at.y, hp);
    Object.assign(ents[ents.length - 1], { aggro: true, z: elevAt(at.x, at.y) });
    n--;
  }
}
/** Keep the fight going: nobody falls for good, the light stays, and lost zombies make room for new ones. */
function attractTend() {
  while (downed.length) getUp(downed[0], 1);
  for (const m of party) if (m.hp < m.maxhp * 0.35) m.hp = m.maxhp;
  dayTime = 60;
  weather.timer = 60;
  const at = attractMiddle();
  // who chased a zombie too far walks back in from the edge of the view
  for (const m of party) {
    if (Math.hypot(m.x - at.x, m.y - at.y) < ATTRACT_STRAY || attractSeen(m.x, m.y)) continue;
    const to = attractSpot([5, 14], true);
    if (to) Object.assign(m, { x: to.x + 0.5, y: to.y + 0.5, z: elevAt(to.x, to.y), vx: 0, vy: 0 });
  }
  ents = ents.filter(e => e.hp <= 0 || Math.hypot(e.x - at.x, e.y - at.y) < ATTRACT_LOST);
  const live = ents.reduce((n, e) => n + (e.hp > 0 ? 1 : 0), 0);
  if (live < ATTRACT_ZOMBIES - 3) attractSend(ATTRACT_ZOMBIES - live, false);
}
/** The view drifts around the party and leans towards the zombies close by. */
function attractLook(dt) {
  const at = attractMiddle(),
    lean = { x: 0, y: 0 };
  let n = 0;
  for (const e of ents) {
    if (e.hp <= 0 || Math.hypot(e.x - at.x, e.y - at.y) > 12) continue;
    lean.x += e.x - at.x;
    lean.y += e.y - at.y;
    n++;
  }
  const len = n ? Math.hypot(lean.x, lean.y) / n : 0,
    f = len ? Math.min(ATTRACT_LEAN, len * 0.6) / len / n : 0,
    k = 1 - Math.exp(-2 * dt);
  attractCam.turn += dt * 0.05;
  attractCam.x += (at.x + lean.x * f + Math.cos(attractCam.turn) * 0.8 - attractCam.x) * k;
  attractCam.y += (at.y + lean.y * f + Math.sin(attractCam.turn) * 0.8 - attractCam.y) * k;
}
/** For syncCamera(). */
function attractCamera() {
  camX = attractCam.x;
  camY = attractCam.y;
  camSX = (camX - camY) * HW - attractCam.shift;
  camSY = (camX + camY) * HH - Z_PX * 0.5;
}
const attractLit = { vis: new Uint8Array(0), seen: new Uint8Array(0), visFade: new Float32Array(0) };
/** Only the world: no fog, no HUD, no words, and nobody marked as the one you control. */
function attractDraw() {
  const you = ctrl,
    said = texts,
    fog = { vis, seen, visFade },
    n = map.length;
  if (attractLit.vis.length !== n)
    Object.assign(attractLit, { vis: new Uint8Array(n), seen: new Uint8Array(n), visFade: new Float32Array(n) });
  vis = attractLit.vis.fill(1);
  seen = attractLit.seen.fill(1);
  visFade = attractLit.visFade.fill(1);
  ctrl = { ...ctrl };
  texts = [];
  worldOnly = true;
  worldCtx.fillText = worldCtx.strokeText = () => {};
  if (uiCtx) uiCtx.clearRect(0, 0, uiCtx.canvas.width, uiCtx.canvas.height);
  try {
    recDraw();
  } finally {
    delete worldCtx.fillText;
    delete worldCtx.strokeText;
    ({ vis, seen, visFade } = fog);
    ctrl = you;
    texts = said;
  }
}
attractSyncWindow();
