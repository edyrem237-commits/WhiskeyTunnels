// Village management (N at home): the village's own stores, jobs and projects, which move one step per finished venture,
// and the screen that zooms out from the party to a picture of the whole village. Numbers: `town` in data/story.json.
/** @type {any} */
const TOWN = STORY.town || {};
const FOODS = ['game', 'bread', 'wheat']; // best first: that is the order people eat them in
const TOWN_STORES = [
  ['wheat', 'Food: wheat', '#c9a24a'],
  ['bread', 'Food: bread', '#c99a55'],
  ['game', 'Food: game', '#b0544c'],
  ['morale', 'Morale', '#7fe3ff'],
  ['wood', 'Wood', '#a0723c'],
  ['stone', 'Stone', '#9a958a'],
  ['metal', 'Metal', '#8fa3b8'],
  ['goods', 'Market goods', '#879a5a'],
  ['treasury', 'Treasury', '#e3c26a'],
];
/** The village starts keeping stores once it has burned (older saves get them on loading). */
function startTown() {
  if (!story.burned || story.town) return;
  story.town = Object.assign({ jobs: {}, projects: [], built: [], newcomers: 0, log: [] }, TOWN.start);
}
const townBuilt = id => !!(story && story.town && story.town.built.includes(id));
/** People who came later because the village was doing well, as `residents` entries. */
function newcomers() {
  const n = (story && story.burned && story.town && story.town.newcomers) || 0,
    G = (STORY.residents || {}).caravan || { x: 249, y: 99 },
    looks = TOWN.newcomerLooks || [];
  return Array.from({ length: n }, (_, k) => {
    const { color, gender, hair, hairColor, wears, size } = looks[k % looks.length] || {};
    return {
      id: 'newcomer_' + (k + 1),
      name: 'Settler',
      x: G.x - 3 + (k % 6) * 1.2,
      y: G.y + 3 + Math.floor(k / 6) * 1.2,
      color,
      gender,
      hair,
      hairColor,
      wears,
      size,
      hand: true,
      talk: (TOWN.newcomerTalk || []).slice(k % 3).concat((TOWN.newcomerTalk || []).slice(0, k % 3)),
    };
  });
}

/** Somebody has just moved in on their own, and nobody has said yet where new people come from when no one can leave. */
const settlersHere = () =>
  !!(story.done.caravan_arrives && story.town?.newcomers && story.town.walkedIn === story.town.newcomers);

// ---------- one step ----------
/** Everyone in the village by now, straight from the data: used by the step, which may run before the map is built. */
function townPeople() {
  const L = [];
  for (const [, G] of residentGroups()) if (groupHere(G)) L.push(...groupPeople(G));
  return L.concat(newcomers()).filter(p => p.id !== 'trader');
}
/** What the step needs to know about the village besides its stores. */
function townFacts() {
  const P = townPeople();
  return {
    people: P.length,
    hands: P.filter(p => p.hand).length,
    beds: houseBeds(),
    caravan: residentGroups().some(([id, G]) => id === 'caravan' && groupHere(G)),
    bakery: hasBuilt('bakery'),
    smithy: hasBuilt('smithy'),
  };
}
const townProject = T => (TOWN.projects || []).find(p => T.projects.some(q => q.id === p.id));
/** Workers per job, never more than there are hands: the last jobs on the list lose theirs first. */
function townJobs(T, hands) {
  const J = {};
  let left = hands;
  for (const id of Object.keys(TOWN.jobs || {})) {
    J[id] = Math.min(left, T.jobs[id] || 0);
    left -= J[id];
  }
  return { J, idle: left };
}
/** One step of the village on a copy of its stores: { next, log }. Also used for the forecast, so it must not use rnd. */
function townStep(T0, F) {
  const T = JSON.parse(JSON.stringify(T0)),
    log = [],
    { J } = townJobs(T, F.hands),
    pace = 0.75 + T.morale / 200, // 1 at morale 50
    made = n => Math.round(n * pace);
  // work
  T.wheat += made((TOWN.farm || 0) + (T.built.includes('fields') ? TOWN.farmReplanted || 0 : 0));
  for (const [id, job] of Object.entries(TOWN.jobs || {}))
    for (const [what, n] of Object.entries(job.gives)) T[what] += made(n * J[id]);
  if (F.bakery) {
    const n = Math.min(T.wheat, TOWN.bakes || 0);
    T.wheat -= n;
    T.bread += n;
  }
  if (F.smithy && T.metal > 0) {
    T.metal--;
    T.goods += TOWN.smithGoods || 0;
  }
  // meals
  let hungry = F.people;
  const ate = {};
  for (const f of FOODS) {
    ate[f] = Math.min(T[f], hungry);
    T[f] -= ate[f];
    hungry -= ate[f];
  }
  if (hungry) log.push(hungry + (hungry === 1 ? ' person' : ' people') + ' went hungry.');
  // morale
  const n = Math.max(1, F.people),
    roofs = F.beds + (TOWN.shelter || 0) + (F.caravan ? TOWN.wagons || 0 : 0);
  let mood = (6 * ate.game + 3 * ate.bread) / n - (18 * hungry) / n;
  if (F.beds >= F.people) mood += 3;
  if (F.people > roofs) {
    mood -= 6;
    log.push('There are not enough roofs.');
  }
  // projects
  const P = townProject(T);
  if (P) {
    const q = T.projects.find(o => o.id === P.id);
    q.done += J.build;
    if (q.done >= P.work) {
      T.projects = T.projects.filter(o => o !== q);
      T.built.push(P.id);
      mood += 8;
      log.push(P.name + ': finished.');
    }
  }
  T.morale = clamp(Math.round(T.morale + mood), 0, 100);
  // trade
  if (F.caravan && T.goods > 0) {
    T.treasury += T.goods * (TOWN.goodsPrice || 0);
    log.push('The trader bought ' + T.goods + ' market goods.');
    T.goods = 0;
  }
  // people come when there is food, a bed and a good mood; they go when it is bad
  const food = FOODS.reduce((s, f) => s + T[f], 0);
  if (
    F.caravan &&
    T.morale >= 60 &&
    !hungry &&
    food >= F.people &&
    F.beds > F.people &&
    T.newcomers < (TOWN.maxNewcomers || 0)
  ) {
    T.walkedIn = ++T.newcomers; // the newest of them came on their own (settlersHere)
    log.push('A settler moved in from a farm nearby.');
  } else if (T.morale < 20 && T.newcomers > 0) {
    T.newcomers--;
    log.push('A settler went back to what is left of their farm.');
  }
  return { next: T, log };
}
/** A venture is finished: move the village on. */
function tickTown() {
  const { next, log } = townStep(story.town, townFacts());
  for (const [k, name] of TOWN_STORES) {
    const by = next[k] - story.town[k];
    if (by) log.push(name + ' ' + signed(by));
  }
  next.log = log;
  story.town = next;
}
/** Give a job one worker more or less. */
function setJob(id, by) {
  const T = story.town,
    { J, idle } = townJobs(T, townFacts().hands);
  if ((by > 0 && idle < 1) || (by < 0 && J[id] < 1)) return sfx('ui_denied');
  J[id] += by;
  T.jobs = J;
  sfx('ui_click');
}
const canStart = p => Object.entries(p.cost).every(([k, n]) => story.town[k] >= n);
function startProject(p) {
  const T = story.town;
  if (T.built.includes(p.id) || T.projects.some(q => q.id === p.id) || !canStart(p)) return sfx('ui_denied');
  for (const [k, n] of Object.entries(p.cost)) T[k] -= n;
  T.projects.push({ id: p.id, done: 0 });
  sfx('ui_click');
}

// ---------- the picture of the whole village ----------
// OV world pixels go into one of its own. It is painted a slice at a time, mostly while you walk about the village, so
// that M finds it ready. Putting up one building repaints only that spot; a bigger change paints a second picture
// behind the one on screen and swaps them.
const OV = 9,
  OV_TOP = 40, // room above the northern corner for tall buildings
  OV_BAND = 32, // rows of ground painted at once
  OV_PATCH = 6; // more buildings changed than this and the whole picture is painted again
/** c: the picture to show. job: the one being painted. minis: small images of buildings, kept between paints. */
const overview = {
  key: '',
  world: '',
  base: '',
  c: null,
  spare: null,
  job: null,
  items: [],
  minis: new Map(),
  tick: 0,
};
const overviewAt = (x, y) => ({ x: ((x - y + MH) * HW) / OV, y: ((x + y) * HH) / OV + OV_TOP });
const overviewWorld = () => [story.seed, story.burned, siteAway()].join();
/** Changes that need the whole picture again; a rebuilt house does not. */
const overviewBase = () => [overviewWorld(), story.completed, ((story.town || {}).built || []).join()].join();
const overviewKey = () => overviewBase() + ':' + (story.rebuilt || []).join();
const overviewId = S => S.key + '@' + S.x + ',' + S.y;
/** Bring the picture up to date: at once for a new building, otherwise by starting a new paint for stepOverview. */
function startOverview() {
  const O = overview,
    key = overviewKey();
  if (O.key === key && O.c) return;
  const base = overviewBase(),
    world = overviewWorld();
  O.key = key;
  if (!O.job && O.c && O.base === base && patchOverview()) return;
  // keep showing the old picture of this village while the new one is painted
  let c = O.job && O.job.c;
  if (!c || c === O.c) {
    const keep = O.c && O.world === world && !(O.job && O.job.c === O.c);
    c = keep ? O.spare || document.createElement('canvas') : O.c || document.createElement('canvas');
    O.spare = null;
    if (!keep) O.c = c;
  }
  O.base = base;
  O.world = world;
  c.width = Math.ceil(((MW + MH) * HW) / OV);
  c.height = Math.ceil(((MW + MH) * HH) / OV) + OV_TOP + 4;
  O.job = { c, row: 0, items: overviewItems(), at: 0 };
  O.items = O.job.items;
}
/** Everything that stands on the ground, back to front. */
function overviewItems() {
  const L = [];
  for (let i = 0; i < map.length; i++) if (map[i] === 2) L.push({ d: (i % MW) + Math.floor(i / MW) + 1, tree: i });
  for (const S of structures) L.push({ d: S.bx1 + S.by1 - Math.min(S.bx1 - S.bx0, S.by1 - S.by0) / 2, S });
  for (const p of worldPrefabs) L.push({ d: p.x + p.y + (p.w + p.d) / 2, pre: p });
  return L.sort((a, b) => a.d - b.d);
}
/** The ground inside the rectangle R of the picture: one lookup per pixel. */
function overviewGround(g, R) {
  const img = g.createImageData(R.w, R.h),
    px = new Uint32Array(img.data.buffer),
    rgb = h => {
      const n = parseInt(h.slice(1), 16);
      return (255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16);
    },
    pair = (a, b) => [rgb(a), rgb(b)],
    grass = pair('#3d4a2a', '#414e2d'),
    sand = pair('#b89a5c', '#bd9f61'),
    soil = pair('#4a3a26', '#4f3e29'),
    wheat = pair('#c2993f', '#cda54a'),
    meadow = pair('#55682f', '#5b6f33'),
    road = pair('#67625a', '#6d685f'),
    water = pair('#25618f', '#286797'),
    burnt = pair('#1f1814', '#241c17'),
    wood = pair('#8a6a3a', '#7d6034'),
    stone = pair('#8a8376', '#7f796d'),
    sandId = BIOME_IDS.indexOf('desert'),
    soilId = BIOME_IDS.indexOf('field'),
    snow = pair('#ccd3da', '#d4dbe1'),
    cliff = pair('#8f9aa8', '#98a3b0'), // the drop below a ledge
    snowId = BIOME_IDS.indexOf('snow'),
    wheatId = PLANT0 + PLANT_IDS.indexOf('wheat');
  for (let y = 0; y < R.h; y++) {
    const s = ((R.y + y + 0.5 - OV_TOP) * OV) / HH;
    for (let x = 0; x < R.w; x++) {
      const u = ((R.x + x + 0.5) * OV) / HW - MH,
        tx = Math.floor((s + u) / 2),
        ty = Math.floor((s - u) / 2);
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
      const i = ty * MW + tx,
        t = map[i],
        dk = t === 11 ? decks.get(i) : null,
        P = dk
          ? dk.mat === 'stone'
            ? stone
            : wood
          : t === 11
            ? water
            : t === 9
              ? road
              : t === 14 || t === 13
                ? burnt
                : flora[i] === wheatId
                  ? wheat
                  : biome[i] === snowId
                    ? elev[i] - Math.min(elev[i + 1] ?? 9, elev[i + MW] ?? 9) >= 0.5
                      ? cliff
                      : snow
                    : biome[i] === sandId
                      ? sand
                      : biome[i] === soilId
                        ? soil
                        : flora[i] >= PLANT0
                          ? meadow
                          : grass;
      px[y * R.w + x] = P[(tx + ty) & 1];
    }
  }
  g.putImageData(img, R.x, R.y);
}
/** The part of the picture an item covers. */
function overviewBox(it) {
  if (it.S) {
    const F = structFrame(it.S),
      p = overviewAt(it.S.x, it.S.y);
    return { x0: p.x - F.ox / OV, y0: p.y - F.oy / OV, x1: p.x + (F.w - F.ox) / OV, y1: p.y + (F.h - F.oy) / OV };
  }
  if (it.tree !== undefined) {
    const p = overviewAt((it.tree % MW) + 0.5, Math.floor(it.tree / MW) + 0.5);
    return { x0: p.x - 3, y0: p.y - 9, x1: p.x + 4, y1: p.y + 1 };
  }
  const R = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const b of it.pre.boxes) {
    const p = overviewAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2),
      w = Math.max(1, ((b.x1 - b.x0) * HW) / OV),
      top = p.y - (b.z1 * Z_PX) / OV;
    R.x0 = Math.min(R.x0, p.x - w / 2);
    R.x1 = Math.max(R.x1, p.x + w / 2);
    R.y0 = Math.min(R.y0, top);
    R.y1 = Math.max(R.y1, top + Math.max(1, w / 2));
  }
  return R;
}
/** Repaint only where buildings have come or gone. False when too much changed for that. */
function patchOverview() {
  const O = overview,
    had = new Map(O.items.filter(it => it.S).map(it => [overviewId(it.S), it.S])),
    changed = [];
  for (const S of structures) if (!had.delete(overviewId(S))) changed.push(S);
  changed.push(...had.values());
  if (changed.length > OV_PATCH) return false;
  O.items = overviewItems();
  const g = O.c.getContext('2d');
  for (const S of changed) {
    const B = overviewBox({ S }),
      pad = 24, // the scorched ring round a ruin reaches past its picture
      x = Math.max(0, Math.floor(B.x0 - pad)),
      y = Math.max(0, Math.floor(B.y0 - pad)),
      R = { x, y, w: Math.min(O.c.width, Math.ceil(B.x1 + pad)) - x, h: Math.min(O.c.height, Math.ceil(B.y1 + pad)) - y }; // prettier-ignore
    overviewGround(g, R);
    g.save();
    g.beginPath();
    g.rect(R.x, R.y, R.w, R.h);
    g.clip();
    for (const it of O.items) {
      const b = overviewBox(it);
      if (b.x1 > R.x && b.x0 < R.x + R.w && b.y1 > R.y && b.y0 < R.y + R.h) overviewItem(g, it);
    }
    g.restore();
  }
  return true;
}
function overviewItem(g, it) {
  if (it.S) miniStructure(g, it.S);
  else if (it.tree !== undefined) {
    const T = treeKindAt(it.tree),
      p = overviewAt((it.tree % MW) + 0.5, Math.floor(it.tree / MW) + 0.5),
      crown = (T && T.leaf) || '#4d6b35';
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.fillRect(p.x - 2.5, p.y - 1, 6, 2);
    g.fillStyle = shade(crown, 0.62);
    g.fillRect(p.x - 3, p.y - 7, 6, 7);
    g.fillStyle = shade(crown, 0.95);
    g.fillRect(p.x - 2, p.y - 9, 4, 6);
  } else
    for (const b of it.pre.boxes) {
      const p = overviewAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2),
        w = Math.max(1, ((b.x1 - b.x0) * HW) / OV);
      g.fillStyle = b.color;
      g.fillRect(p.x - w / 2, p.y - (b.z1 * Z_PX) / OV, w, Math.max(1, w / 2));
    }
}
/** Paint more of the new picture for up to ms milliseconds. True once there is nothing left to paint. */
function stepOverview(ms) {
  const O = overview,
    J = O.job;
  if (!J) return true;
  const t0 = performance.now(),
    g = J.c.getContext('2d');
  while (J.row < J.c.height) {
    overviewGround(g, { x: 0, y: J.row, w: J.c.width, h: Math.min(OV_BAND, J.c.height - J.row) });
    J.row += OV_BAND;
    if (performance.now() - t0 > ms) return false;
  }
  while (J.at < J.items.length) {
    overviewItem(g, J.items[J.at++]);
    if (performance.now() - t0 > ms) break;
  }
  if (J.at < J.items.length) return false;
  if (J.c !== O.c) {
    O.spare = O.c;
    O.c = J.c;
  }
  O.job = null;
  return true;
}
/** While you walk about the village, paint a little of the picture, so that M finds it ready. */
function idleOverview() {
  if (!localMapHere() || state !== 'play' || interior) return;
  // a house put up since the last paint waits for M: patching it now would only add to the frame it was built in
  if (!overview.c || overview.base !== overviewBase()) startOverview();
  if (overview.job && ++overview.tick % 2 === 0) stepOverview(2);
}
/** Stamp a small copy of a building, painted straight at this size so that no full image has to be made for it. */
function miniStructure(g, S) {
  let m = overview.minis.get(S.key);
  if (!m) {
    const F = structFrame(S),
      B = STRUCT_BAKES.get(S.key),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(F.w / OV));
    c.height = Math.max(1, Math.ceil(F.h / OV));
    const k = c.getContext('2d');
    if (B) {
      k.imageSmoothingQuality = 'high';
      k.drawImage(B.full.c, 0, 0, F.w / OV, F.h / OV);
    } else {
      const main = ctx,
        sx = camSX,
        sy = camSY;
      ctx = k;
      k.scale(1 / OV, 1 / OV);
      camSX = VW / 2 - F.ox;
      camSY = VH / 2 - F.oy;
      try {
        faceSeed = 1;
        S.paint(false);
      } finally {
        ctx = main;
        camSX = sx;
        camSY = sy;
      }
    }
    m = { c, ox: F.ox / OV, oy: F.oy / OV };
    overview.minis.set(S.key, m);
  }
  const p = overviewAt(S.x, S.y);
  g.drawImage(m.c, p.x - m.ox, p.y - m.oy);
}

// ---------- the screen ----------
const MANAGE_ZOOM = 1.1; // seconds from the party to the whole village
/** There is a village here to look at from above: home, or the dock or mountain village. */
const localMapHere = () => !!(story && (depth === 0 || siteAway()));
/** M: the village from above. It opens as a map to travel by; `run` opens village management instead. */
function openManage(run = false) {
  if (!localMapHere() || state !== 'play' || dialogue) return;
  leaveInterior(); // the overview is drawn from the village outside
  freezeInput();
  buildOn = false;
  skillsOpen = memOpen = false;
  const snap = liveSnapshot();
  startOverview();
  dialogue = {
    kind: 'manage',
    run: run && depth === 0 && !villageHeld(),
    snap: softEdges(snap),
    t0: performance.now(),
    last: performance.now(),
    closing: false,
    zoom: 0, // 0 = no choice made yet, fit the village
    fx: 0,
    fy: 0,
    sel: null,
    btns: [],
  };
  sfx('ui_click');
}
/** The view as it is now without the HUD: what shrinks into the map and grows out of it. */
function liveSnapshot() {
  const open = dialogue,
    snap = document.createElement('canvas');
  dialogue = null;
  worldOnly = true;
  try {
    recDraw();
  } finally {
    worldOnly = false;
    dialogue = open;
  }
  snap.width = cv.width;
  snap.height = cv.height;
  snap.getContext('2d').drawImage(cv, 0, 0);
  return snap;
}
/** The same picture with its edges faded away, so that it shrinks into the map without a hard frame round it. */
function softEdges(snap) {
  const c = document.createElement('canvas'),
    w = (c.width = snap.width),
    h = (c.height = snap.height),
    g = c.getContext('2d'),
    e = Math.round(Math.min(w, h) * 0.2);
  g.drawImage(snap, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y, rw, rh, x0, y0, x1, y1] of [
    [0, 0, e, h, 0, 0, e, 0],
    [w - e, 0, e, h, w, 0, w - e, 0],
    [0, 0, w, e, 0, 0, 0, e],
    [0, h - e, w, e, 0, h, 0, h - e],
  ]) {
    const fade = g.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(x, y, rw, rh);
  }
  return c;
}
function closeManage() {
  const d = dialogue;
  if (!d || d.closing) return;
  d.closing = true;
  d.t0 = performance.now();
}
const fitZoom = () => Math.max(0.2, Math.min(VW / overview.c.width, VH / overview.c.height));
/** Where the picture sits on the screen: scale and the picture point at the middle. */
function manageView() {
  const d = dialogue,
    c = overview.c,
    raw = clamp((performance.now() - d.t0) / 1000 / MANAGE_ZOOM, 0, 1),
    e = raw * raw * (3 - 2 * raw),
    t = d.closing ? 1 - e : e,
    me = overviewAt(ctrl.x, ctrl.y),
    far = d.zoom || fitZoom(),
    k = Math.exp(Math.log(OV) * (1 - t) + Math.log(far) * t),
    // hold on to the party while close, then drift to the middle
    f = clamp((1 / k - 1 / OV) / (1 / far - 1 / OV), 0, 1),
    tx = c.width / 2 + d.fx,
    ty = c.height / 2 + d.fy;
  return { t, raw, k, x: me.x + (tx - me.x) * f, y: me.y + (ty - me.y) * f };
}
function manageWheel(dy) {
  const d = dialogue,
    old = d.zoom || fitZoom(),
    next = clamp(old * Math.exp(-dy * 0.0012), fitZoom(), 2.4),
    V = manageView();
  if (V.t < 1) return;
  // keep the spot under the cursor in place
  d.fx += (mouse.sx - VW / 2) * (1 / old - 1 / next);
  d.fy += (mouse.sy - VH / 2) * (1 / old - 1 / next);
  d.zoom = next;
  clampManage();
}
function clampManage() {
  const d = dialogue,
    k = d.zoom || fitZoom(),
    mx = Math.max(0, overview.c.width / 2 - VW / 2 / k),
    my = Math.max(0, overview.c.height / 2 - VH / 2 / k);
  d.fx = clamp(d.fx, -mx, mx);
  d.fy = clamp(d.fy, -my, my);
}
function manageKey(k) {
  if (k === 'escape' || k === KB.settings || k === KB.manage) closeManage();
  else if (k === 'tab') toggleRun();
  return true;
}
function manageClick() {
  const d = dialogue;
  if (d.closing) return;
  const b = d.btns.find(overRect);
  if (b) {
    if (b.locked) sfx('ui_denied');
    else if (b.act) b.act();
    return;
  }
  if (d.over) {
    d.sel = d.over;
    sfx('ui_click');
  } else d.sel = null;
}
/** Switch between the map and village management (which only exists once the village needs running). */
function toggleRun() {
  const d = dialogue;
  if (d.closing || !story.town || depth !== 0 || villageHeld()) return sfx('ui_denied');
  d.run = !d.run;
  d.sel = null;
  sfx('ui_click');
}
/** Where you can travel to: the church door, the manor, and every bridge that stands (a lost one once it is rebuilt). */
function travelSpots() {
  const away = siteAway();
  if (away) return (villageState(away).places || []).map(p => ({ ...p, open: true }));
  const spots = [],
    B = (VILLAGE.buildings || []).find(q => q.id === 'church');
  if (B) spots.push({ id: 'church', name: 'Church', x: B.x + INTERIORS.church.door[0], y: B.y + INTERIORS.church.door[1] + 1.2, open: true }); // prettier-ignore
  // other buildings with a travel point of their own (the manor's courtyard)
  for (const [id, I] of Object.entries(INTERIORS)) {
    const H = I.travel && VILLAGE.buildings.find(q => q.id === I.building);
    if (H) spots.push({ id, name: I.name, x: H.x + I.travel[0], y: H.y + I.travel[1], open: true });
  }
  for (const b of VILLAGE.bridges || []) {
    // the pier goes out to sea and crosses nothing
    if (b.id === 'pier') continue;
    const P = (TOWN.projects || []).find(q => q.id === b.id),
      // the end nearer the church
      far = e => Math.hypot(e[0] - (B ? B.x : 0), e[1] - (B ? B.y : 0)),
      [x, y] = far(b.from) < far(b.to) ? b.from : b.to;
    spots.push({
      id: b.id,
      name: P ? P.name : b.name || 'Bridge',
      x,
      y,
      open: !story.burned || !b.lost || townBuilt(b.id),
    });
  }
  return spots;
}
/** Move the party there, then close the map onto the new place. */
function travelTo(s) {
  const d = dialogue;
  if (story.raid || patrolAlert()) {
    banner(story.raid ? 'NOT WHILE THEY ARE INSIDE' : 'NOT WITH ORCS ON YOU', '#e14b4b');
    return sfx('ui_denied');
  }
  if (d.closing || !teleportHome(s.x, s.y)) return;
  d.snap = softEdges(liveSnapshot());
  closeManage();
}
/** The map itself: a marker on each place you can travel to, and the same places as a list. */
function drawTravel(at) {
  const d = dialogue,
    spots = travelSpots(),
    R = { x: 16, y: 16, w: 268, h: 66 + spots.length * 40 };
  drawSlate(R.x, R.y, R.w, R.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(28);
  ctx.fillText('LOCAL MAP', R.x + 16, R.y + 36);
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  ctx.fillText('Pick a place to go straight there.', R.x + 16, R.y + 55);
  spots.forEach((s, k) => {
    const row = { x: R.x + 10, y: R.y + 64 + k * 40, w: R.w - 20, h: 34, locked: !s.open, act: () => travelTo(s) },
      p = at(s.x, s.y),
      mark = { x: p.x - 11, y: p.y - 11, w: 22, h: 22, locked: !s.open, act: row.act },
      on = s.open && (overRect(row) || overRect(mark));
    drawUiTile(row.x, row.y, row.w, row.h, { on });
    ctx.textAlign = 'left';
    ctx.font = uiText(13);
    ctx.fillStyle = s.open ? uiTileInk({ on }) : UI.dim;
    ctx.fillText(s.name, row.x + 12, row.y + 22);
    if (!s.open) {
      ctx.textAlign = 'right';
      ctx.fillText('broken', row.x + row.w - 10, row.y + 22);
    }
    const z = on ? 10 : 8;
    ctx.fillStyle = '#19191a';
    ctx.fillRect(p.x - z - 2, p.y - z - 2, z * 2 + 4, z * 2 + 4);
    ctx.fillStyle = s.open ? '#7fe3ff' : '#6b6964';
    ctx.fillRect(p.x - z, p.y - z, z * 2, z * 2);
    drawUiTag(p.x, p.y - 24, s.name.toUpperCase(), { font: uiText(11, true), h: 17 });
    d.btns.push(row, mark);
  });
}
/** The button that switches between the two, top middle. */
function drawRunToggle() {
  const d = dialogue,
    b = { x: VW / 2 - 110, y: 16, w: 220, h: 34, act: toggleRun },
    on = overRect(b);
  drawUiTile(b.x, b.y, b.w, b.h, { on });
  ctx.textAlign = 'center';
  ctx.font = uiText(13, true);
  ctx.fillStyle = uiTileInk({ on });
  ctx.fillText(
    touchWords(villageHeld() ? 'AFTER THE CHURCH MEETING' : d.run ? 'BACK TO MAP  [TAB]' : 'VILLAGE MANAGEMENT  [TAB]'),
    b.x + b.w / 2,
    b.y + 22
  );
  ctx.textAlign = 'left';
  d.btns.push(b);
}
/** Draws the whole frame. False when it just closed, so the game draws itself instead. */
function drawManage() {
  const d = dialogue,
    now = performance.now(),
    gap = now - d.last,
    dt = Math.min(0.1, gap / 1000);
  d.last = now;
  // a slow frame holds the zoom back instead of making it jump ahead
  if (gap > 50) d.t0 = Math.min(now, d.t0 + gap - 50);
  const V = manageView();
  if (d.closing && V.raw >= 1) {
    dialogue = null;
    return false;
  }
  stepOverview(V.t < 1 ? 5 : 20);
  if (V.t >= 1) {
    const pan = (600 * dt) / V.k;
    if (keys[KB.left] || keys.arrowleft) d.fx -= pan;
    if (keys[KB.right] || keys.arrowright) d.fx += pan;
    if (keys[KB.up] || keys.arrowup) d.fy -= pan;
    if (keys[KB.down] || keys.arrowdown) d.fy += pan;
    clampManage();
  }
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(0, 0, VW, VH);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(VW / 2, VH / 2);
  ctx.scale(V.k, V.k);
  ctx.drawImage(overview.c, -V.x, -V.y);
  ctx.restore();
  // the last frame of the game shrinks away with the camera, then fades
  const near = clamp(1 - V.t / 0.45, 0, 1);
  if (near > 0) {
    const f = V.k / OV,
      me = overviewAt(ctrl.x, ctrl.y);
    const x = VW / 2 + (me.x - V.x) * V.k - (VW * f) / 2,
      y = VH / 2 + (me.y - V.y) * V.k - (VH * f) / 2;
    ctx.globalAlpha = near;
    ctx.drawImage(d.snap, x, y, VW * f, VH * f);
    ctx.globalAlpha = 1;
  }
  d.btns = [];
  if (V.t >= 1 && !d.closing) drawManageUi(V);
  return true;
}
function drawManageUi(V) {
  const d = dialogue,
    T = story.town,
    at = (x, y) => {
      const p = overviewAt(x, y);
      return { x: VW / 2 + (p.x - V.x) * V.k, y: VH / 2 + (p.y - V.y) * V.k };
    },
    left = { x: 16, y: 16, w: 268, h: 0 },
    right = { x: VW - 316, y: 16, w: 300, h: 0 };
  ctx.textAlign = 'left';
  // panels first in the hit list, so a click on them never picks what lies under them
  const F = townFacts();
  const run = !!(T && d.run && depth === 0);
  if (depth === 0) drawSearchMarks(at);
  if (run) {
    left.h = 128 + TOWN_STORES.length * 24 + 22 + Math.min(7, T.log.length) * 17 + 12;
    right.h = 74 + Object.keys(TOWN.jobs || {}).length * 32 + 34 + (TOWN.projects || []).length * 56;
  }
  const overPanel = run && (overRect(left) || overRect(right));
  // marks on the picture
  d.over = null;
  const mark = (x, y, name, site, colour, big) => {
    const p = at(x, y),
      on = !overPanel && Math.hypot(mouse.sx - p.x, mouse.sy - p.y) < (big ? 12 : 7);
    if (on) d.over = { site, name, x, y };
    const s = (big ? 7 : clamp(V.k * 4, 2, 4)) + (on ? 2 : 0);
    ctx.fillStyle = '#19191a';
    ctx.fillRect(p.x - s - 1, p.y - s - 1, s * 2 + 2, s * 2 + 2);
    ctx.fillStyle = colour;
    ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
    return { p, on };
  };
  const tags = [],
    prompts = [];
  if (run) {
    for (const [id, b] of SITES) {
      const S = structures.find(s => s.site === id);
      if (!S) continue;
      const done = isRebuilt(b),
        big = !isHouse(b),
        m = mark(
          (S.bx0 + S.bx1) / 2,
          (S.by0 + S.by1) / 2,
          siteName(b),
          id,
          done ? '#f0ede4' : canPay(siteKind(b)) ? '#7fe3ff' : '#6b6964',
          big
        );
      if (done) {
        if (m.on) tags.push([m.p, siteName(b)]);
      } else prompts.push({ b, p: m.p, big, first: m.on || !!(d.sel && d.sel.site === id) });
    }
    for (const b of VILLAGE.bridges || [])
      if (b.lost) {
        const P = (TOWN.projects || []).find(q => q.id === b.id),
          m = mark(
            (b.from[0] + b.to[0]) / 2,
            (b.from[1] + b.to[1]) / 2,
            P ? P.name : 'Bridge',
            null,
            townBuilt(b.id) ? '#f0ede4' : '#e14b4b',
            true
          );
        tags.push([m.p, P ? P.name : 'Bridge']);
      }
  }
  const me = at(ctrl.x, ctrl.y);
  tags.push([me, 'You']);
  ctx.fillStyle = '#e3c26a';
  ctx.beginPath();
  ctx.arc(me.x, me.y, 5, 0, Math.PI * 2);
  ctx.fill();
  drawRebuildTags(prompts, run ? [left, right] : []);
  for (const [p, name] of tags) drawUiTag(p.x, p.y - 20, name.toUpperCase(), { font: uiText(11, true), h: 17 });
  // header and footer
  ctx.textAlign = 'left';
  if (!run) drawTravel(at);
  else {
    drawStores(left, T, F);
    drawJobs(right, T, F);
    if (d.sel && SITES.has(d.sel.site)) drawSitePanel(SITES.get(d.sel.site));
  }
  if (T && depth === 0) drawRunToggle();
  if (touchOn) drawUiTag(VW / 2, VH - 24, 'DRAG: MOVE   ·   PINCH: ZOOM', { h: 22 });
  else drawUiTag(VW / 2, VH - 24, keyName(KB.manage) + ': BACK DOWN   ·   WHEEL: ZOOM   ·   ' + [KB.up, KB.left, KB.down, KB.right].map(keyName).join('') + ': MOVE', { h: 22 }); // prettier-ignore
}
/**
 * A rebuild prompt over every ruin. They never pile up: the one you point at goes first, then the named buildings,
 * then the houses, and one that would cover another waits until you zoom in (its square still marks it).
 */
function drawRebuildTags(prompts, panels) {
  const d = dialogue,
    font = uiText(11, true),
    taken = [],
    hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  prompts.sort((a, b) => Number(b.first) - Number(a.first) || Number(b.big) - Number(a.big));
  for (const { b, p, big, first } of prompts) {
    const K = siteKind(b),
      name = big || first ? (b.id === 'church' ? 'Repair ' : 'Rebuild ') + siteName(b) + ' · ' : '+ ',
      text = (name + (K.wood || 0) + 'W ' + (K.iron || 0) + 'I').toUpperCase();
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 16,
      free = r => !taken.some(o => hits(r, o)) && !panels.some(o => hits(r, o)),
      // a named building may sit its tag lower or higher rather than go without
      lifts = big ? [29, -6, 48, -25] : [29],
      spots = lifts.map(up => ({ x: p.x - w / 2, y: p.y - up, w, h: 17 })),
      r = spots.find(free) || (first ? spots[0] : null);
    if (!r) continue;
    taken.push(r);
    drawUiTag(p.x, r.y + 9, text, { font, h: 17, color: canPay(K) ? UI.paper : '#c98a84' });
    d.btns.push({ ...r, act: () => (d.sel = { site: siteId(b), name: siteName(b) }) });
  }
}
const signed = n => (n > 0 ? '+' : '') + n;
/** Left panel: the stores with what the next venture will change, and what the last one did. */
function drawStores(R, T, F) {
  const next = townStep(T, F).next;
  drawSlate(R.x, R.y, R.w, R.h);
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(28);
  ctx.fillText('VILLAGE', R.x + 16, R.y + 36);
  ctx.font = uiText(13);
  const beds = F.beds + ' house beds',
    line = (y, a, b, colour = UI.paper) => {
      ctx.fillStyle = UI.muted;
      ctx.fillText(a, R.x + 26, y);
      ctx.fillStyle = colour;
      ctx.textAlign = 'right';
      ctx.fillText(b, R.x + R.w - 16, y);
      ctx.textAlign = 'left';
    };
  line(R.y + 62, 'Population', F.people + '  (' + beds + ')', F.beds >= F.people ? UI.paper : '#e3c26a');
  const lasts = F.people ? Math.floor(FOODS.reduce((n, f) => n + T[f], 0) / F.people) : 0;
  line(R.y + 82, 'Food in store for', lasts + (lasts === 1 ? ' venture' : ' ventures'), lasts ? UI.paper : '#e14b4b');
  ctx.fillStyle = UI.dim;
  ctx.textAlign = 'right';
  ctx.fillText('next venture', R.x + R.w - 16, R.y + 106);
  ctx.textAlign = 'left';
  let y = R.y + 128;
  for (const [k, name, colour] of TOWN_STORES) {
    const diff = next[k] - T[k];
    ctx.fillStyle = colour;
    ctx.fillRect(R.x + 14, y - 11, 4, 14);
    ctx.fillStyle = UI.muted;
    ctx.fillText(name, R.x + 26, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.paper;
    ctx.fillText(String(T[k]), R.x + R.w - 76, y);
    ctx.fillStyle = diff > 0 ? '#a9c47a' : diff < 0 ? '#e14b4b' : UI.dim;
    ctx.fillText(diff ? signed(diff) : '0', R.x + R.w - 16, y);
    ctx.textAlign = 'left';
    y += 24;
  }
  if (!T.log.length) return;
  ctx.fillStyle = UI.dim;
  ctx.fillText('Last venture', R.x + 16, y + 4);
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  T.log.slice(0, 7).forEach((s, k) => ctx.fillText(s, R.x + 26, y + 23 + k * 17, R.w - 40));
}
/** Right panel: who works where, and the big projects. */
function drawJobs(R, T, F) {
  const d = dialogue,
    { J, idle } = townJobs(T, F.hands),
    P = townProject(T);
  drawSlate(R.x, R.y, R.w, R.h);
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(28);
  ctx.fillText('JOBS', R.x + 16, R.y + 36);
  ctx.font = uiText(13);
  ctx.fillStyle = idle ? '#e3c26a' : UI.muted;
  ctx.textAlign = 'right';
  ctx.fillText(idle + ' of ' + F.hands + ' free', R.x + R.w - 16, R.y + 34);
  ctx.textAlign = 'left';
  let y = R.y + 54;
  for (const [id, job] of Object.entries(TOWN.jobs || {})) {
    const minus = { x: R.x + R.w - 98, y, w: 26, h: 24, locked: J[id] < 1, act: () => setJob(id, -1) },
      plus = { x: R.x + R.w - 42, y, w: 26, h: 24, locked: idle < 1, act: () => setJob(id, 1) };
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(13);
    ctx.fillText(job.name, R.x + 16, y + 12);
    ctx.fillStyle = UI.dim;
    ctx.font = uiText(11);
    const gives = Object.entries(job.gives).map(([k, n]) => '+' + n + ' ' + k);
    ctx.fillText(
      gives.length ? gives.join(', ') + ' each' : P ? 'on: ' + P.name : 'no project started',
      R.x + 16,
      y + 25
    );
    for (const [b, s] of /** @type {[any, string][]} */ ([
      [minus, '-'],
      [plus, '+'],
    ])) {
      const on = !b.locked && overRect(b);
      drawUiTile(b.x, b.y, b.w, b.h, { on, locked: b.locked });
      ctx.fillStyle = uiTileInk({ on, locked: b.locked });
      ctx.font = uiText(16, true);
      ctx.textAlign = 'center';
      ctx.fillText(s, b.x + b.w / 2, b.y + 17);
      d.btns.push(b);
    }
    ctx.fillStyle = UI.paper;
    ctx.fillText(String(J[id]), R.x + R.w - 57, y + 17);
    ctx.textAlign = 'left';
    y += 32;
  }
  ctx.font = uiDisplay(22);
  ctx.fillStyle = UI.paper;
  ctx.fillText('PROJECTS', R.x + 16, y + 22);
  y += 34;
  for (const p of TOWN.projects || []) {
    const q = T.projects.find(o => o.id === p.id),
      done = T.built.includes(p.id),
      b = { x: R.x + 12, y, w: R.w - 24, h: 50, locked: done || !!q || !canStart(p), act: () => startProject(p) },
      on = !b.locked && overRect(b);
    drawUiTile(b.x, b.y, b.w, b.h, {
      on,
      locked: b.locked && !q && !done,
      accent: done ? '#a9c47a' : q ? '#e3c26a' : '',
    });
    ctx.font = uiText(13, true);
    ctx.fillStyle = on ? UI.ink : UI.paper;
    ctx.fillText(p.name, b.x + 14, y + 20);
    ctx.font = uiText(11);
    ctx.fillStyle = on ? UI.ink : UI.muted;
    ctx.fillText(
      done
        ? 'Finished'
        : q
          ? q.done + ' / ' + p.work + ' work done'
          : 'Start: ' + Object.entries(p.cost).map(([k, n]) => n + ' ' + k).join(', ') + '. ' + p.work + ' work', // prettier-ignore
      b.x + 14,
      y + 38,
      b.w - 24
    );
    d.btns.push(b);
    y += 56;
  }
}
/** Bottom panel for the building you clicked. */
function drawSitePanel(b) {
  const K = siteKind(b),
    done = isRebuilt(b),
    w = Math.min(560, VW - 640),
    R = { x: Math.round((VW - w) / 2), y: VH - 156, w, h: 104 };
  if (w < 320) Object.assign(R, { x: 16, w: VW - 32 });
  drawSlate(R.x, R.y, R.w, R.h);
  dialogue.btns.push(Object.assign({ locked: false }, R));
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(26);
  ctx.fillText(siteName(b).toUpperCase(), R.x + 16, R.y + 32);
  ctx.font = uiText(13);
  ctx.fillStyle = UI.muted;
  const who = residents.filter(o => o.home === siteId(b)).map(o => o.name);
  ctx.fillText(done && who.length ? 'Lives here: ' + who.join(', ') : K.does || '', R.x + 16, R.y + 54, R.w - 32);
  if (done) {
    ctx.fillText('Standing again.', R.x + 16, R.y + 84);
    return;
  }
  const pay = canPay(K);
  ctx.fillStyle = pay ? UI.paper : '#e14b4b';
  ctx.fillText(
    'Costs ' + siteCost(K) + ' of your own (you have ' + res.wood + ' and ' + res.iron + ')',
    R.x + 16,
    R.y + 84
  );
  const go = {
      x: R.x + R.w - 136,
      y: R.y + 62,
      w: 120,
      h: 32,
      locked: !pay,
      act: () => {
        if (rebuildSite(b)) startOverview();
      },
    },
    on = pay && overRect(go);
  drawUiTile(go.x, go.y, go.w, go.h, { on, locked: !pay, cur: pay });
  ctx.fillStyle = uiTileInk({ on, locked: !pay });
  ctx.font = uiDisplay(19);
  ctx.textAlign = 'center';
  ctx.fillText(b.id === 'church' ? 'REPAIR' : 'REBUILD', go.x + go.w / 2, go.y + 22);
  ctx.textAlign = 'left';
  dialogue.btns.unshift(go);
}
