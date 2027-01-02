// Campaign: the hex world map, the random terrain map of each hex, and the save (written only at home).
// Each new campaign draws its own world map. Layout limits, terrain numbers and enemy counts are `campaign` in data/story.json; story flow is in js/21-story.js.
const CAMPAIGN = STORY.campaign || {};
/** @typedef {{ id: string, c: number, r: number, t: string }} Hex */
/** Every hex of this campaign's map by id ('column,row'). t: ~ water, H home, L lair, else a terrain id. */
const HEXES = /** @type {Map<string, Hex>} */ (new Map());
let HEX_COLS = 1,
  HEX_ROWS = 1,
  HOME_HEX = '0,0';
/** Load a map: one string per row, one character per hex, '.' for nothing. */
function setWorldMap(rows) {
  HEXES.clear();
  rows.forEach((row, r) =>
    [...row].forEach((t, c) => {
      if (t !== '.') HEXES.set(c + ',' + r, { id: c + ',' + r, c, r, t });
      if (t === 'H') HOME_HEX = c + ',' + r;
    })
  );
  HEX_COLS = Math.max(...rows.map(row => row.length));
  HEX_ROWS = rows.length;
}
/** Draw a random world map for a new campaign: sea and home on the left, the lair at the far right. */
function generateWorldMap(seed) {
  const G = CAMPAIGN.layout || {},
    kinds = Object.keys(CAMPAIGN.terrain || {}).filter(t => t !== 'L');
  let rows = null;
  for (let k = 0; k < 200; k++) {
    rows = tryWorldMap(mulberry32((seed + k * 7919) | 0), G);
    setWorldMap(rows);
    const land = [...HEXES.values()].filter(h => h.t !== '~');
    if (
      land.length >= (G.minLand || 0) &&
      land.some(h => h.t === 'L') &&
      hexNeighbors(HOME_HEX).length >= 3 &&
      kinds.every(t => land.filter(h => h.t === t).length >= (G.minPerTerrain || 1))
    )
      break;
  }
  return rows;
}
function tryWorldMap(rng, G) {
  const int = (a, b) => a + Math.floor(rng() * (b - a + 1)),
    range = (v, d) => (Array.isArray(v) ? int(v[0], v[1]) : v || d),
    cols = range(G.cols, 21),
    n = range(G.rows, 8),
    grid = Array.from({ length: n }, () => new Array(cols).fill('.'));
  // the coast: a wandering edge that bulges out toward the top or the bottom corner
  const lean = rng() < 0.5 ? -1 : 1,
    coast = [];
  for (let r = 0; r < n; r++) {
    const out = lean > 0 ? r / (n - 1) : 1 - r / (n - 1);
    coast.push(Math.round(1.6 + out * out * 3.4 + (rng() - 0.5) * 1.6));
  }
  // top and bottom edges wander from column to column and close in on the lair
  const lairRow = int(1, n - 2);
  let top = int(0, 1),
    bottom = n - 1 - int(0, 1);
  for (let c = 0; c < cols - 1; c++) {
    top = clamp(top + int(-1, 1), 0, 2);
    bottom = clamp(bottom + int(-1, 1), n - 3, n - 1);
    const room = (cols - 1 - c) * 1.1,
      lo = Math.max(top, Math.ceil(lairRow - room)),
      hi = Math.min(bottom, Math.floor(lairRow + room));
    for (let r = 0; r < n; r++) {
      if (c < coast[r]) grid[r][c] = '~';
      else if (r >= lo && r <= hi) grid[r][c] = 'p';
    }
  }
  grid[lairRow][cols - 1] = 'L';
  const land = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < cols; c++) if (grid[r][c] === 'p') land.push([c, r]);
  // biomes: each land hex takes the terrain of the closest of a few random centres
  const pool = [];
  for (const [t, T] of Object.entries(CAMPAIGN.terrain || {})) for (let k = 0; k < (T.share || 0); k++) pool.push(t);
  const centres = [];
  for (let k = 0; k < 15 && pool.length; k++) {
    const [c, r] = land[int(0, land.length - 1)];
    centres.push({ c, r, t: pool[int(0, pool.length - 1)] });
  }
  for (const [c, r] of land) {
    let bd = Infinity;
    for (const p of centres) {
      const d = Math.hypot((p.c - c) * 0.87, p.r + (p.c % 2) / 2 - r - (c % 2) / 2) + rng() * 0.9;
      if (d < bd) {
        bd = d;
        grid[r][c] = p.t;
      }
    }
  }
  // mountain ridges run down the map between home and the lair
  const ridges = CAMPAIGN.terrain && CAMPAIGN.terrain.m ? range(G.ridges, 2) : 0;
  for (let k = 0; k < ridges; k++) {
    let c = Math.round(cols * (0.32 + (0.45 * (k + rng())) / ridges));
    const from = int(0, 2),
      to = from + int(4, 6);
    for (let r = from; r <= to && r < n; r++) {
      for (const x of rng() < 0.6 ? [c, c + 1] : [c])
        if (grid[r][x] !== undefined && !'.~L'.includes(grid[r][x])) grid[r][x] = 'm';
      c += int(-1, 1);
    }
  }
  // home sits on the shore, about half way down, with forest around it (the first venture is a forest)
  const homeRow = int(2, n - 3),
    homeCol = grid[homeRow].findIndex(t => t !== '~');
  for (const [c, r] of land) if (Math.abs(c - homeCol) <= 1 && Math.abs(r - homeRow) <= 1) grid[r][c] = 'f';
  grid[homeRow][homeCol] = 'H';
  // drop land that can't be reached from home
  setWorldMap(grid.map(row => row.join('')));
  const seen = new Set([HOME_HEX]);
  for (const id of seen) for (const h of hexNeighbors(id)) seen.add(h.id);
  for (const h of HEXES.values()) if (h.t !== '~' && !seen.has(h.id)) grid[h.r][h.c] = '.';
  return grid.map(row => row.join(''));
}
const terrainOf = id => (CAMPAIGN.terrain || {})[(HEXES.get(id) || { t: '' }).t] || {};
const hexName = id =>
  id === HOME_HEX
    ? 'Village'
    : story && relicAt(id)
      ? relicPlace(relicAt(id))
      : story && siteAt(id)
        ? ACT1.villages[siteAt(id)].name
        : terrainOf(id).name || 'Unknown';
/** How far the world map leans back (1 = seen from straight above), and how thick its slab is in hex radii. */
const HEX_TILT = 0.72,
  HEX_SLAB = 0.24;
/** Centre of a hex in units of its radius: flat-top hexes, odd columns half a hex lower. */
const hexCenter = h => ({ x: 1 + h.c * 1.5, y: Math.sqrt(3) * (h.r + 0.5 + (h.c % 2) * 0.5) });
/** Land hexes touching this one. */
function hexNeighbors(id) {
  const h = HEXES.get(id);
  if (!h) return [];
  const k = h.c % 2;
  return [
    [h.c, h.r - 1],
    [h.c, h.r + 1],
    [h.c - 1, h.r - 1 + k],
    [h.c - 1, h.r + k],
    [h.c + 1, h.r - 1 + k],
    [h.c + 1, h.r + k],
  ]
    .map(([c, r]) => HEXES.get(c + ',' + r))
    .filter(n => n && n.t !== '~');
}
/** Hexes you can venture to: not explored yet, next to an explored one. (`story.captured` holds the explored ids.) */
const openHexes = () => {
  const relics = story.opening?.hex ? relicHexes() : {};
  return [...HEXES.values()].filter(
    h =>
      h.t !== '~' &&
      !(h.t === 'L' && lairShut()) &&
      (!relics[h.id] || h.id === story.opening.hex) &&
      (!!relicAt(h.id) ||
        (campaignCanVenture() &&
          (revisitable(h) ||
            revisitableTeacherHex(h.id) ||
            (!story.captured.includes(h.id) && hexNeighbors(h.id).some(n => story.captured.includes(n.id))))))
  );
};
/** Mark a venture's hex as explored. True when that was the lair, for the first time. */
function captureHex(id) {
  if (HEXES.has(id) && !story.captured.includes(id)) story.captured.push(id);
  if (story.won || (HEXES.get(id) || { t: '' }).t !== 'L') return false;
  story.won = true;
  return true;
}

// ---------- world map screen (a dialogue of kind 'map', so time is frozen while it is open) ----------
/** view: only look (on a venture you can't set out for another hex). */
function openWorldMap(view = false) {
  freezeInput();
  if (!view && villageHeld()) {
    view = true;
    const venor = party.find(m => m.storyId === 'venor') || ctrl;
    say(venor, 'Not yet. We see to the village first.', '#f0ede4', 2.6);
  }
  const open = view ? [] : openHexes();
  // start on the open hex closest to the lair side
  dialogue = { kind: 'map', view, sel: open.length ? open.reduce((a, h) => (h.c > a.c ? h : a)).id : null };
}
function ventureTo(id) {
  if (depth !== 0 || !openHexes().some(h => h.id === id)) return;
  dialogue = null;
  const go = () => {
    story.hex = id;
    enterStoryDungeon();
  };
  saveCampaign(); // dying on the venture comes back to this moment
  if (revisitable(HEXES.get(id))) go();
  else ventureLead(id, go);
}
/** Home and the two villages, for the buttons on the world map. Once you have been to a village you can go straight there. */
function quickPlaces() {
  const away = siteAway();
  if (!sitesKnown() || (depth > 0 && !away)) return [];
  const busy = !!story.raid || ents.some(e => e.hp > 0 && e.aggro),
    at = siteHexes();
  return [
    { id: 'home', name: 'Home', hex: HOME_HEX, here: depth === 0, open: !!away && !busy },
    ...SITE_IDS.map(kind => ({
      id: kind,
      name: ACT1.villages[kind].name,
      hex: at[kind],
      here: away === kind,
      open: away !== kind && !busy && story.captured.includes(at[kind]) && campaignCanVenture(),
    })),
  ];
}
function quickTravel(p) {
  if (!p) return;
  if (!p.open) {
    // show where it is, and why not
    dialogue.look = p.hex;
    return sfx('ui_denied');
  }
  sfx('ui_click');
  dialogue = null;
  if (depth === 0) ventureTo(p.hex);
  else if (p.id === 'home') finishStoryDungeon();
  else finishStoryDungeon(() => ventureTo(p.hex));
}
function worldMapLayout() {
  const top = 84,
    bottom = 104,
    s = Math.min(
      (VW - 48) / (HEX_COLS * 1.5 + 0.5),
      (VH - top - bottom) / (Math.sqrt(3) * HEX_TILT * (HEX_ROWS + 0.5) + HEX_SLAB)
    );
  const w = s * (HEX_COLS * 1.5 + 0.5),
    h = s * (Math.sqrt(3) * HEX_TILT * (HEX_ROWS + 0.5) + HEX_SLAB);
  const by = VH - 74,
    quickW = Math.min(210, (VW - 290 - 170) / 3 - 8);
  return {
    s,
    x: (VW - w) / 2,
    y: top + (VH - top - bottom - h) / 2,
    quick: k => ({ x: 290 + k * (quickW + 8), y: 22, w: quickW, h: 40 }),
    go: { x: VW - 24 - 190, y: by, w: 190, h: 44 },
    back: { x: VW - 24 - 190 - 160, y: by, w: 150, h: 44 },
  };
}
const overRect = r => mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h;
/** The land hex under the cursor, or null. */
function hoveredHex(L) {
  for (const h of HEXES.values()) {
    if (h.t === '~') continue;
    const p = hexCenter(h);
    if (Math.hypot(mouse.sx - L.x - p.x * L.s, (mouse.sy - L.y) / HEX_TILT - p.y * L.s) < L.s * 0.86) return h;
  }
  return null;
}
function worldMapClick() {
  const L = worldMapLayout();
  if (overRect(L.back)) return closeWorldMap();
  if (overRect(L.go)) return ventureTo(dialogue.sel);
  const quick = quickPlaces().find((p, k) => overRect(L.quick(k)));
  if (quick) return quickTravel(quick);
  dialogue.look = null;
  const h = hoveredHex(L);
  if (h && !dialogue.view && openHexes().includes(h)) {
    dialogue.sel = h.id;
    sfx('ui_click');
  }
}
function closeWorldMap() {
  dialogue = null;
}
function worldMapKey(k) {
  const dir =
    k === KB.left || k === 'arrowleft'
      ? [-1, 0]
      : k === KB.right || k === 'arrowright'
        ? [1, 0]
        : k === KB.up || k === 'arrowup'
          ? [0, -1]
          : k === KB.down || k === 'arrowdown'
            ? [0, 1]
            : null;
  if (k === 'escape' || k === KB.settings || k === KB.worldMap) closeWorldMap();
  else if (/^[1-3]$/.test(k)) quickTravel(quickPlaces()[+k - 1]);
  else if (k === KB.interact || k === 'enter' || k === ' ') ventureTo(dialogue.sel);
  else if (dir && dialogue.sel) {
    // step to the nearest open hex on that side
    const from = hexCenter(HEXES.get(dialogue.sel));
    let best = null,
      bd = Infinity;
    for (const h of openHexes()) {
      const p = hexCenter(h),
        along = (p.x - from.x) * dir[0] + (p.y - from.y) * dir[1],
        side = Math.abs((p.x - from.x) * dir[1]) + Math.abs((p.y - from.y) * dir[0]);
      if (along > 0.1 && along + side * 2 < bd) {
        bd = along + side * 2;
        best = h;
      }
    }
    if (best) dialogue.sel = best.id;
  }
  return true;
}
/** A hex lying on the tilted ground of the world map. */
function hexPath(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++)
    ctx.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * HEX_TILT);
  ctx.closePath();
}
/** Fill straight-edged shapes, each a flat list of x, y pairs in hex radii around (x, y). */
function hexShapes(x, y, s, color, shapes) {
  ctx.fillStyle = color;
  for (const p of shapes) {
    ctx.beginPath();
    for (let i = 0; i < p.length; i += 2) ctx.lineTo(x + p[i] * s, y + p[i + 1] * s);
    ctx.closePath();
    ctx.fill();
  }
}
function drawWorldMap() {
  const L = worldMapLayout(),
    s = L.s,
    open = openHexes(),
    hover = hoveredHex(L);
  woodBackdrop();
  ctx.fillStyle = 'rgba(12,10,10,.62)';
  ctx.fillRect(0, 0, VW, VH);
  const at = h => {
    const p = hexCenter(h);
    return { x: L.x + p.x * s, y: L.y + p.y * s * HEX_TILT };
  };
  const lit = new Set([...HEXES.keys()].filter(id => siteAt(id)));
  for (const id of story.captured) lit.add(id);
  for (const h of open) lit.add(h.id);
  drawWorldArt(L, lit);
  for (const h of open) if (!siteAt(h.id)) drawHexTag(at(h).x, at(h).y, s, h.id);
  // outlines go on top, so a neighbour never covers them
  ctx.lineJoin = 'miter';
  const outline = (h, color, width, inset) => {
    const p = at(h);
    hexPath(p.x, p.y, s - inset);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const id of story.captured) {
    const h = HEXES.get(id);
    if (!h) continue;
    outline(h, '#7fe3ff', 3, 3);
    if (h.t === 'H' || siteAt(h.id)) continue;
    const p = at(h);
    ctx.fillStyle = '#f0ede4';
    ctx.fillRect(p.x + s * 0.3, p.y - s * 0.62, 3, s * 0.7);
    hexShapes(p.x, p.y, s, '#7fe3ff', [[0.34, -0.62, 0.72, -0.46, 0.34, -0.3]]);
  }
  for (const h of open) outline(h, '#b8b6b0', 2, 3);
  if (lairShut() && lairHex()) outline(lairHex(), '#e14b4b', 3, 3);
  if (hover && open.includes(hover)) outline(hover, '#f0ede4', 3, 3);
  const sel = dialogue.sel && HEXES.get(dialogue.sel);
  if (sel) outline(sel, '#f0ede4', 5, 4);
  if (dialogue.view && HEXES.get(story.hex)) outline(HEXES.get(story.hex), '#e3c26a', 5, 4); // you are here
  // villages last, so their names lie over the neighbouring hexes
  for (const h of HEXES.values()) {
    const site = siteAt(h.id);
    if (site) drawSiteMark(at(h).x, at(h).y, s, site);
  }
  ctx.lineWidth = 1;

  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(44);
  ctx.fillText('WORLD MAP', 24, 54);
  ctx.textAlign = 'right';
  ctx.font = uiText(14);
  ctx.fillStyle = UI.muted;
  const land = [...HEXES.values()].filter(h => h.t !== '~').length;
  ctx.fillText('Explored ' + story.captured.length + ' / ' + land, VW - 24, 48);
  // what is selected (or under the cursor), and the two buttons
  drawSlate(12, VH - 88, VW - 24, 76);
  const info = hover || HEXES.get(dialogue.look) || sel || (dialogue.view ? HEXES.get(story.hex) : null);
  ctx.textAlign = 'left';
  if (info) {
    ctx.font = uiDisplay(28);
    ctx.fillStyle = UI.paper;
    ctx.fillText(hexName(info.id).toUpperCase(), 30, VH - 52);
    ctx.font = uiText(13);
    ctx.fillStyle = UI.muted;
    const site = siteAt(info.id);
    const status =
      story.captured.includes(info.id) && !site
        ? 'Explored'
        : dialogue.view && info.id === story.hex
          ? 'You are here'
          : open.includes(info)
            ? 'Venture ' + (story.visits + 1)
            : info.t === 'L' && lairShut()
              ? lairShutText()
              : site
                ? 'Explore your way to it. After the first visit you can go straight there'
                : 'Explore a neighboring hex first';
    const offer = !story.captured.includes(info.id) && info.id !== HOME_HEX ? hexOffer(info.id) : '';
    ctx.fillText('Hex ' + info.id + '   ·   ' + status + (offer && '   ·   ' + offer), 30, VH - 35);
    const relic = relicAt(info.id);
    ctx.fillText(
      relic
        ? 'Venor knows of a ' + String(relicDef(relic).label).toLowerCase() + ' here. Go unseen.'
        : site
          ? siteStatus(site)
          : terrainOf(info.id).ruleText || '',
      30,
      VH - 19
    );
  }
  for (const [r, text] of /** @type {[typeof L.go, string][]} */ ([
    [L.back, touchOn ? 'STAY' : 'STAY  [ESC]'],
    [L.go, touchOn ? 'VENTURE' : 'VENTURE  [' + keyName(KB.interact) + ']'],
  ])) {
    const locked = r === L.go && !sel,
      on = !locked && overRect(r);
    drawUiTile(r.x, r.y, r.w, r.h, { on, locked, cur: r === L.go });
    ctx.fillStyle = uiTileInk({ on, locked });
    ctx.font = uiDisplay(20);
    ctx.textAlign = 'center';
    ctx.fillText(text, r.x + r.w / 2, r.y + 29);
  }
  quickPlaces().forEach((p, k) => {
    const r = L.quick(k),
      on = p.open && overRect(r);
    drawUiTile(r.x, r.y, r.w, r.h, { on, locked: !p.open, cur: p.here });
    ctx.fillStyle = uiTileInk({ on, locked: !p.open });
    ctx.font = uiDisplay(r.w < 150 ? 14 : 18);
    ctx.textAlign = 'center';
    ctx.fillText(p.name.toUpperCase() + (touchOn ? '' : '  [' + (k + 1) + ']'), r.x + r.w / 2, r.y + 26, r.w - 10);
  });
  ctx.textAlign = 'left';
}

// ---------- a hex's map: open terrain in the hex's biome, a trail from your side to the guarded chest ----------
/** Tiles the party can walk to from where it arrived (1 = yes); hexSpot only offers these. */
let hexReach = null;
function floodHex(sx, sy) {
  hexReach = new Uint8Array(MW * MH);
  const q = [sy * MW + sx];
  hexReach[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const x = q[i] % MW,
      y = (q[i] / MW) | 0;
    for (const n of [q[i] + 1, q[i] - 1, q[i] + MW, q[i] - MW]) {
      const nx = n % MW,
        ny = (n / MW) | 0;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1 || hexReach[n] || solid(nx, ny)) continue;
      if (Math.abs(elev[n] - elev[q[i]]) > 0.5) continue;
      hexReach[n] = 1;
      q.push(n);
    }
  }
}
/** A random free, reachable, dry tile between lo and hi tiles from (x, y), or null. */
function hexSpot(x, y, lo, hi) {
  for (let k = 0; k < 60; k++) {
    const a = rnd() * Math.PI * 2,
      d = lo + rnd() * (hi - lo),
      tx = Math.round(x + Math.cos(a) * d),
      ty = Math.round(y + Math.sin(a) * d);
    if (tx < 2 || ty < 2 || tx >= MW - 2 || ty >= MH - 2) continue;
    const i = ty * MW + tx;
    if (hexReach[i] && !solid(tx, ty) && map[i] !== 11) return [tx, ty];
  }
  return null;
}
/** Which way you walk into a hex, as a world direction: away from a captured neighbour on the world map. */
function hexEntryAngle(id) {
  const h = HEXES.get(id),
    from = hexNeighbors(id).find(n => story.captured.includes(n.id));
  if (!h || !from) return -Math.PI / 4;
  const a = hexCenter(from),
    b = hexCenter(h),
    dx = b.x - a.x,
    dy = b.y - a.y;
  return Math.atan2(dy - dx, dx + dy); // screen right is world (+x, -y), screen down is (+x, +y)
}
/** The hex's river on its own map: a winding, wadeable channel crossing the same way it does on the world map. */
function carveRiver(lines, S, seed, trail, clear) {
  const water = new Uint8Array(S * S),
    // world map to world: screen right is (+x, -y), screen down is (+x, +y), and an edge sits half a map out
    k = S / 2 / (Math.sqrt(3) / 2) / Math.SQRT2,
    tile = ([x, y]) => [S / 2 + (x + y) * k, S / 2 + (y - x) * k];
  for (const line of lines) {
    const pts = line.map(tile);
    // run on past the edge to the border of the square map
    const run = (p, q) => [p[0] + (p[0] - q[0]) * 40, p[1] + (p[1] - q[1]) * 40];
    pts.unshift(run(pts[0], pts[1]));
    if (Math.hypot(...line[line.length - 1]) > 0.6) pts.push(run(pts[pts.length - 1], pts[pts.length - 2]));
    let z = null,
      step = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        len = Math.hypot(bx - ax, by - ay);
      for (let d = 0; d < len; d++) {
        const wind = (fbm2D(step++ * 0.07, 3.1, seed + 53, 2) - 0.5) * 6,
          cx = ax + ((bx - ax) * d) / len - ((by - ay) / len) * wind,
          cy = ay + ((by - ay) * d) / len + ((bx - ax) / len) * wind;
        if (cx < 0 || cy < 0 || cx >= S || cy >= S) continue;
        const ground = elevAt(Math.floor(cx), Math.floor(cy));
        if (z === null) z = ground;
        else if (step % 8 === 0) z += clamp(ground - z, -0.5, 0.5);
        for (let y = Math.floor(cy - 4); y <= cy + 4; y++)
          for (let x = Math.floor(cx - 4); x <= cx + 4; x++) {
            const at = y * S + x,
              r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1 || r > 3.4 || clear(x, y)) continue;
            if (trail[at] === 99) elev[at] = z;
            if (r <= 2) water[at] = 1;
          }
      }
    }
  }
  return water;
}
function shapeHexTerrain(T, S, seed, angle, flat, lines = []) {
  const rng = mulberry32(seed ^ 0x3c6ef372);
  newMap(S, S, 0);
  const base = Math.max(0, BIOME_IDS.indexOf(T.biome)),
    snow = BIOME_IDS.indexOf('snow');
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const n = fbm2D(x * 0.04, y * 0.04, seed + 17, 4);
      elev[y * S + x] = flat ? 0 : clamp(Math.round(((n - 0.45) / 0.3) * (T.hills || 0) * 2) / 2, 0, 4);
    }
  // the trail: a winding line across the map, climbing at most half a step every few tiles
  const mid = S / 2,
    half = S * 0.37,
    bend = (rng() < 0.5 ? -1 : 1) * (5 + rng() * 7),
    steps = Math.round(half * 4);
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  const point = k => {
    const t = (k / steps) * 2 - 1,
      off = Math.sin(t * Math.PI) * bend;
    return { x: mid + cs * t * half - sn * off, y: mid + sn * t * half + cs * off };
  };
  const trail = new Float32Array(S * S).fill(99),
    clearStart = 5,
    clearGoal = 8,
    a = point(0),
    b = point(steps);
  let z = elevAt(Math.floor(a.x), Math.floor(a.y));
  const hold = k => k < clearStart * 2 + 2 || k > steps - clearGoal * 2 - 4;
  const lift = (p, r) => {
    for (let y = Math.floor(p.y - r); y <= p.y + r; y++)
      for (let x = Math.floor(p.x - r); x <= p.x + r; x++) {
        if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) continue;
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y),
          i = y * S + x;
        if (d > r || d >= trail[i]) continue;
        trail[i] = d;
        elev[i] = z;
      }
  };
  for (let k = 0; k <= steps; k++) {
    const p = point(k),
      want = elevAt(Math.floor(p.x), Math.floor(p.y));
    if (k % 8 === 0 && !hold(k) && trail[Math.floor(p.y) * S + Math.floor(p.x)] === 99) z += clamp(want - z, -0.5, 0.5);
    else if (k % 8 === 0 && !hold(k)) {
      const ahead = point(Math.min(steps, k + 8));
      z += clamp(elevAt(Math.floor(ahead.x), Math.floor(ahead.y)) - z, -0.5, 0.5);
    }
    lift(p, 2);
  }
  const zGoal = z;
  const clearing = (p, r, level) => {
    for (let y = Math.floor(p.y - r); y <= p.y + r; y++)
      for (let x = Math.floor(p.x - r); x <= p.x + r; x++) {
        if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1 || Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > r) continue;
        elev[y * S + x] = level;
        trail[y * S + x] = Math.min(trail[y * S + x], 2);
      }
  };
  clearing(a, clearStart, elevAt(Math.floor(a.x), Math.floor(a.y)));
  clearing(b, clearGoal, zGoal);
  // the river goes round both clearings; where the trail meets it, the stones make a ford
  const near = (p, r, x, y) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < r + 1;
  const water = carveRiver(lines, S, seed, trail, (x, y) => near(a, clearStart, x, y) || near(b, clearGoal, x, y));
  // ground cover
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x,
        r = rng();
      biome[i] = T.snowAbove !== undefined && elev[i] >= T.snowAbove ? snow : base;
      if (x === 0 || y === 0 || x === S - 1 || y === S - 1) map[i] = 1;
      else if (trail[i] < 1.2) map[i] = 9;
      else if (water[i]) map[i] = 11;
      else if (trail[i] < 99) continue;
      else if (T.ponds && elev[i] === 0 && fbm2D(x * 0.09, y * 0.09, seed + 311, 2) > T.ponds) map[i] = 11;
      else {
        const thick = 0.5 + fbm2D(x * 0.08, y * 0.08, seed + 997, 2);
        if (r < (T.trees || 0) * thick) map[i] = 2;
        else if (r > 1 - (T.rocks || 0) * thick) map[i] = 1;
        else if (r > 0.5 && r < 0.5 + (T.charred || 0)) map[i] = r < 0.5 + T.charred / 3 ? 13 : 14;
      }
    }
  // no pits you can fall into and not jump out of
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      const low = Math.min(elevAt(x + 1, y), elevAt(x - 1, y), elevAt(x, y + 1), elevAt(x, y - 1));
      if (low - elev[y * S + x] > 1) elev[y * S + x] = low;
    }
  const start = [Math.floor(a.x), Math.floor(a.y)],
    goal = [Math.floor(b.x), Math.floor(b.y)];
  floodHex(start[0], start[1]);
  const path = [];
  for (let k = 0; k <= steps; k += 2) path.push(point(k));
  return { start, goal, path, ok: !!hexReach[goal[1] * S + goal[0]] };
}
const LATE_VENTURE = 3; // from this venture a terrain adds its `lateMix` and uses its full boss
/** Who lives on a terrain: a weighted draw from its `mix`, plus `lateMix` later on. */
function foePicker(T, fallback) {
  const bag = [];
  const add = str => {
    for (const [type, n] of WT_splitList(str || '')) if (EN[type]) for (let k = 0; k < +n; k++) bag.push(type);
  };
  add(T.mix);
  if (story.visits >= LATE_VENTURE) add(T.lateMix);
  return () => (bag.length ? bag[ri(0, bag.length - 1)] : fallback);
}
function buildHexWorld(id) {
  const site = siteAt(id);
  if (site) {
    story.overworld = true;
    return buildSite(site);
  }
  const W = CAMPAIGN.world || {},
    D = STORY.dungeon || {},
    T = terrainOf(id),
    h = HEXES.get(id) || { c: 0, r: 0 },
    S = W.size || 88,
    seed = (story.seed ^ Math.imul(h.c + 1, 73856093) ^ Math.imul(h.r + 1, 19349663)) | 0,
    angle = hexEntryAngle(id);
  let land = null;
  for (let k = 0; k < 6 && !(land && land.ok); k++)
    land = shapeHexTerrain(T, S, seed + k * 101, angle, k === 5, riverLines(h));
  const { start, goal, path } = land;
  story.overworld = true;
  story.rules = T.rules || null;
  placeParty(start[0], start[1]);
  const mult = 1 + (W.enemyScalingPerVenture || 0) * Math.max(0, story.visits - 1);
  const foe = EN[T.enemy || D.enemy] ? T.enemy || D.enemy : 'grunt',
    early = story.visits < LATE_VENTURE,
    wanted = (early && T.earlyBoss) || T.boss || D.boss,
    bossType = EN[wanted] ? wanted : 'brute';
  const pick = madeBy(foePicker, T, foe);
  const spawnNear = (type, x, y, lo, hi) => {
    let t = hexSpot(x, y, lo, hi);
    if (!t) return null;
    if ((T.rules || {}).highGround && EN[type].ranged)
      for (let k = 0; k < 8; k++) {
        const u = hexSpot(x, y, lo, hi + 3);
        if (u && elevAt(u[0], u[1]) > elevAt(t[0], t[1])) t = u;
      }
    spawnEnemy(type, t[0] + 0.5, t[1] + 0.5, mult);
    const e = ents[ents.length - 1];
    e.z = elevAt(t[0], t[1]);
    return e;
  };
  // the main chest and its guards at the far end of the trail
  const chest = addProp('chest', goal[0], goal[1]);
  if (chest) {
    chest.main = true;
    fillMainChest(chest, D.treasureRolls || 3);
  }
  story.mainChest = chest;
  let boss = null;
  // the demon prince and his two hold the lair until he is dead (js/65-prince.js)
  const prince = h === lairHex() && !story.won ? placeDemons(goal, path, spawnNear) : null;
  for (let k = 0; k < (prince ? 0 : T.bosses || 1); k++) boss = spawnNear(bossType, goal[0], goal[1], 2, 4) || boss;
  for (let k = 0; k < (W.guards || 0); k++) spawnNear(pick(), goal[0], goal[1], 3, 7);
  // smaller camps with a container each, spread over the rest of the map
  const range = (v, lo, hi) => (Array.isArray(v) ? ri(v[0], v[1]) : ri(lo, hi));
  const kinds = lootPropKinds().filter(k => k !== 'chest');
  const camps = [];
  const want = range(T.camps || W.camps, 4, 6);
  for (let k = 0; k < 80 && camps.length < want; k++) {
    const t = hexSpot(S / 2, S / 2, 0, S * 0.42);
    if (!t || Math.hypot(t[0] - start[0], t[1] - start[1]) < 15) continue;
    if (Math.hypot(t[0] - goal[0], t[1] - goal[1]) < 14) continue;
    if (camps.some(c => Math.hypot(t[0] - c[0], t[1] - c[1]) < 11)) continue;
    camps.push(t);
    const box = map[t[1] * MW + t[0]] === 0 && kinds.length ? kinds[ri(0, kinds.length - 1)] : null;
    if (box) addProp(box, t[0], t[1]);
    const n = range(T.campEnemies || W.campEnemies, 2, 3);
    for (let j = 0; j < n; j++) spawnNear(pick(), t[0], t[1], 1.5, 4);
  }
  setupVenture({ id, goal, start, path, chest, boss, foe, pick, mult, prince });
  // whoever is standing about has not noticed you yet (js/56-stealth.js)
  for (const e of ents) if (!e.aggro && !e.march && !e.boss) postEnemy(e);
  gate = null;
}

// ---------- save: one slot in this browser, written only at home ----------
const CAMPAIGN_KEY = 'wt.campaign.v1';
const STORY_SAVED = [
  'map',
  'visits',
  'completed',
  'done',
  'seed',
  'captured',
  'hex',
  'burned',
  'bench',
  'opening',
  'history', // dialogue you have read (js/57-history.js)
  'relics', // which of Venor's three weapons you have (js/57-relics.js)
  'lastRun',
  'won',
  'pending',
  'traderStock',
  'villageTime',
  'rebuilt', // site ids of rebuilt buildings (js/33-rebuild.js)
  'smithed', // finished ventures when the smith last worked for you
  'baked',
  'patrols', // which orc patrols are beaten (js/56-patrols.js)
  'search', // who has been found, and the church meeting (js/54-search.js)
  'lairOpen', // the lair was already in reach before it needed both elders (js/55-act1.js)
  'act1', // people ready to help, what the other villages have told you and their repairs (js/55-act1.js)
  'town', // the village's own resources, jobs and projects (js/34-manage.js)
  'tracked', // the quest shown under the venture panel (js/56-quests.js)
  'ventureDialogueSeen',
  'scenesWatched',
];
// Everything about a member that outlives a floor. Positions, timers and references to other bodies stay out.
const MEMBER_SAVED = [
  'cid',
  'lamp',
  'subclass',
  'gender',
  'hair',
  'hairColor',
  'beard',
  'mustache',
  'eyes',
  'eyeColor',
  'brows',
  'mouth',
  'blemish',
  'faceAcc',
  'name',
  'storyId',
  'classless',
  'c',
  'hp',
  'maxhp',
  'sta',
  'mana',
  'ink',
  'inv',
  'eq',
  'loads',
  'slots',
  'mem',
  'spell',
  'spellCd',
  'prayerCd',
  'known',
  'discovered',
  'casts',
  'mastery',
  'ripe',
  'rts',
  'healPick',
  'level',
  'tally',
  'xp',
  'points',
  'ranks',
  'mul',
  'add',
  'abilities',
  'spikeDone',
  'activeAbility',
  'glyphCasts',
  'knightSk',
  'rangerSk',
  'pathSk',
  'pathPick',
  'pathPts',
  'pointsMig',
];
const pickKeys = (o, list) => Object.fromEntries(list.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
function saveCampaign() {
  if (!story || depth !== 0 || sandbox) return false;
  story.villageTime = dayTime;
  const data = {
    v: 1,
    story: pickKeys(story, STORY_SAVED),
    party: party
      .map(m => pickKeys(m, MEMBER_SAVED))
      // whoever is down or has fallen in the village is still one of you
      .concat(
        [...downed.map(d => d.m), ...(story.fallen || [])].map(m => ({
          ...pickKeys(m, MEMBER_SAVED),
          hp: Math.round(m.maxhp / 2),
        }))
      ),
    res,
    coins,
  };
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    banner('COULD NOT SAVE', '#e14b4b');
    return false;
  }
}
/** Update only dialogue progress on the current checkpoint, leaving venture loot and party state untouched. */
function saveVentureDialogueProgress() {
  if (sandbox) return;
  const saved = campaignSave();
  if (!saved || saved.story.seed !== story.seed) return;
  try {
    const already = Array.isArray(saved.story.ventureDialogueSeen) ? saved.story.ventureDialogueSeen : [];
    saved.story.ventureDialogueSeen = [...new Set([...already, ...story.ventureDialogueSeen])];
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(saved));
  } catch {
    banner('COULD NOT SAVE DIALOGUE PROGRESS', '#e14b4b');
  }
}

/** Save on the way out of the game, if you are home. Open dialogue keeps the arrival save, so it plays again. */
function saveAtHome() {
  if (story && state === 'play' && depth === 0 && (!dialogue || dialogue.kind === 'map')) saveCampaign();
}
addEventListener('pagehide', saveAtHome);
const CAMPAIGN_PARTY_MAX = 6;
const CAMPAIGN_IMPORT_MAX = 2e6; // bytes; a readable export is far smaller, even with browser keys
const finiteSaveNum = n => typeof n === 'number' && Number.isFinite(n);
const nonNegSaveNum = n => finiteSaveNum(n) && n >= 0;
const isSaveObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
/** True when a resource bag is missing or only holds finite amounts that are not negative. */
function saveResOk(bag) {
  if (bag === undefined) return true;
  if (!isSaveObj(bag)) return false;
  return ['wood', 'iron', 'seeds'].every(k => bag[k] === undefined || nonNegSaveNum(bag[k]));
}
/** Older saves have the Carpenter as a class of its own. It is the Engineer's subclass now, and nobody loses anything. */
function carpentersToEngineers(s) {
  const st = isSaveObj(s.story) ? s.story : {},
    op = isSaveObj(st.opening) ? st.opening : {};
  for (const list of [s.party, Object.values(st.bench || {}), st.fallen])
    if (Array.isArray(list))
      for (const m of list)
        if (isSaveObj(m) && m.cid === 'carpenter') Object.assign(m, { cid: 'engineer', subclass: 'carpenter' });
  if (isSaveObj(op.teachers) && 'carpenter' in op.teachers) {
    op.teachers.engineer = op.teachers.carpenter;
    delete op.teachers.carpenter;
  }
  if (Array.isArray(op.seen)) op.seen = op.seen.map(x => (x === 'deferred/carpenter' ? 'deferred/engineer' : x));
}
/** Read a save from text (this browser's slot or an imported file). Null when it isn't a usable campaign save. */
function parseCampaign(text) {
  const strings = a => Array.isArray(a) && a.every(x => typeof x === 'string');
  try {
    const s = JSON.parse(text || 'null');
    if (isSaveObj(s)) carpentersToEngineers(s);
    const good =
      isSaveObj(s) &&
      s.v === 1 &&
      isSaveObj(s.story) &&
      isSaveObj(s.story.done) &&
      strings(s.story.captured) &&
      strings(s.story.map) &&
      s.story.map.length <= 64 &&
      s.story.map.every(row => row.length <= 64) &&
      s.story.map.some(row => row.includes('H')) &&
      (s.coins === undefined || nonNegSaveNum(s.coins)) &&
      saveResOk(s.res) &&
      Array.isArray(s.party) &&
      s.party.length >= 1 &&
      s.party.length <= CAMPAIGN_PARTY_MAX &&
      s.party.filter(m => m && m.storyId === 'player').length === 1 &&
      s.party.every(
        m =>
          isSaveObj(m) &&
          CL[m.cid] &&
          finiteSaveNum(m.hp) &&
          m.hp > 0 &&
          ['c', 'eq', 'rts', 'mul', 'add', 'abilities', 'known', 'ranks'].every(k => isSaveObj(m[k])) &&
          ['inv', 'slots', 'mem'].every(k => Array.isArray(m[k])) &&
          (m.discovered === undefined || isSaveObj(m.discovered)) &&
          m.inv.every(isSaveObj)
      );
    return good ? s : null;
  } catch (e) {
    return null;
  }
}
/** The saved campaign, or null when there is none or it can't be read. */
function campaignSave() {
  try {
    return parseCampaign(localStorage.getItem(CAMPAIGN_KEY));
  } catch (e) {
    return null;
  }
}
/** Download the readable export (js/51-report.js). In the village this saves first. */
function exportGame() {
  try {
    saveAtHome();
  } catch (e) {
    WT_noteError(e); // a broken game still exports
  }
  return downloadReport();
}
/** The campaign save in a file: a readable export, or a bare save from before those. */
function parseSaveFile(text) {
  try {
    const f = JSON.parse(text);
    return parseCampaign(f && f.whiskeytunnelsExport ? JSON.stringify(f.campaignSave) : text);
  } catch (e) {
    return null;
  }
}
/** Put an imported save (from parseCampaign) in this browser's slot. */
function storeCampaign(s) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(s));
    return true;
  } catch (e) {
    return false;
  }
}
/** After death: back to the last save, or to the menu when there is none. */
function returnToSave() {
  // dying in a dev scene starts the scene again; the player's save is not touched
  if (sandbox && devScene) return void devLoad(devScene.id, devScene.opts);
  if (!loadCampaign()) showMenu();
}
/** Show the death screen for a moment, then go back to the last save. */
function returnToSaveSoon() {
  const run = story;
  setTimeout(() => {
    if (state === 'dead' && story === run) returnToSave();
  }, 5000); // the fall takes about half of it
}
/** Save on arrival, play the home events, then save again once they are over. */
function arriveHome(triggers) {
  story.pending = triggers;
  saveCampaign();
  const next = i => {
    if (i < triggers.length) return storyTrigger(triggers[i], () => next(i + 1));
    story.pending = null;
    // Venor's one hint that the people on the road are worth stopping for
    const looking = sitesKnown() && story.opening?.sword && story.completed > 1 && storyPlayer()?.classless;
    if (looking && !allApprenticeshipTeachersMet() && party.some(m => m.storyId === 'venor'))
      storyTrigger('teacherHint', done);
    else done();
  };
  const done = () => {
    if (settlersHere()) storyTrigger('settlers', finish);
    else finish();
  };
  const finish = () => {
    if (sitesKnown()) checkAct1();
    saveCampaign();
  };
  next(0);
}
/** Highest legal pool for a restored member: shipped class, levels, skills, and the class tree. */
function classProgressCaps(m) {
  const cl = CL[m.cid] || {},
    base = Object.assign({}, cl);
  const prof = subclassProfile(m.cid, m.subclass);
  if (prof) Object.assign(base, prof);
  const per = k => (typeof cl[k] === 'number' ? cl[k] : LV[k] || 0),
    lv = clamp(Math.floor(finiteSaveNum(m.level) ? m.level : 1), 1, LV.maxLevel || 20),
    grown = lv - 1,
    caps = {
      hp: (base.hp || 0) + per('hpPerLevel') * grown,
      stamina: (base.stamina || 0) + per('staminaPerLevel') * grown,
      mana: (base.mana || 0) + ((base.mana || 0) > 0 ? per('manaPerLevel') * grown : 0),
      ink: base.ink || 0,
      speed: base.speed || 0,
    };
  const addSkill = sk => {
    if (!sk.pct && sk.stat in caps) caps[sk.stat] += sk.amt * sk.max;
  };
  for (const sk of parseSkills(LV.generalSkills)) addSkill(sk);
  const tree = classSkillTree(treeClass(m));
  if (tree)
    for (const n of tree.nodes) {
      const hp = String(n.entry || '').match(/\+([\d.]+)\s*max\s*hp\b/i);
      if (hp) caps.hp += +hp[1];
    }
  if (m.cid === 'mage') caps.mana = Math.round(caps.mana * ((LV.spike && LV.spike.mageMana) || 1.4));
  if (m.classless) caps.mana = Math.max(caps.mana, 24 + per('manaPerLevel') * grown);
  return caps;
}
/** Copy finite bonus numbers from a save onto the member's own mul/add tables. */
function restoreBonus(base, saved, hi) {
  const out = Object.assign({}, base);
  if (!isSaveObj(saved)) return out;
  for (const k of Object.keys(out)) if (finiteSaveNum(saved[k])) out[k] = clamp(saved[k], 0, hi);
  return out;
}
/** Put saved level growth and skill pools back onto a class rebuilt from shipped data. */
function restoreClassStats(m, d) {
  const saved = isSaveObj(d.c) ? d.c : {},
    caps = classProgressCaps(m);
  for (const k of ['hp', 'stamina', 'mana', 'ink', 'speed'])
    if (finiteSaveNum(saved[k]) && saved[k] >= 0) m.c[k] = Math.min(saved[k], caps[k]);
  if (m.classless) {
    m.c.glyphs = false;
    m.c.clerical = false;
    m.c.ink = 0;
    if (saved.spells) {
      m.c.spells = true;
      m.c.mana = Math.min(Math.max(finiteSaveNum(saved.mana) ? saved.mana : 24, 24), caps.mana);
    } else {
      m.c.spells = false;
      m.c.mana = 0;
    }
  }
  m.maxhp = m.c.hp;
  m.hp = clamp(finiteSaveNum(d.hp) && d.hp > 0 ? d.hp : m.maxhp, 1e-6, m.maxhp);
  m.sta = clamp(finiteSaveNum(d.sta) ? d.sta : maxSta(m), 0, maxSta(m));
  m.mana = clamp(finiteSaveNum(d.mana) ? d.mana : m.c.mana, 0, m.c.mana);
  m.ink = clamp(finiteSaveNum(d.ink) ? d.ink : m.c.ink || 0, 0, m.c.ink || 0);
}
/** A party member as saved (MEMBER_SAVED) made whole again. */
function restoreMember(d) {
  const m = makeMember(d, d.storyId !== 'player');
  const kept = pickKeys(d, MEMBER_SAVED);
  for (const k of ['c', 'hp', 'maxhp', 'sta', 'mana', 'ink', 'mul', 'add']) delete kept[k];
  for (const k of ['eq', 'rts', 'abilities']) kept[k] = Object.assign(m[k], isSaveObj(kept[k]) ? kept[k] : {});
  // musketeers saved with the old ranger orders (far, no melee) never used the bayonet: give them today's
  if (m.subclass === 'musketeer' && kept.rts.dist === 'far' && kept.rts.allowed && !kept.rts.allowed.melee)
    kept.rts = makeMember(d, true).rts;
  Object.assign(m, kept);
  m.level = clamp(Math.floor(finiteSaveNum(d.level) ? d.level : 1), 1, LV.maxLevel || 20);
  m.classless = !!d.classless;
  m.xp = nonNegSaveNum(d.xp) ? d.xp : 0;
  m.points = nonNegSaveNum(d.points) ? d.points : 0;
  m.pathPts = nonNegSaveNum(d.pathPts) ? d.pathPts : 0;
  m.pointsMig = nonNegSaveNum(d.pointsMig) ? d.pointsMig : 0;
  m.ranks = {};
  if (isSaveObj(d.ranks)) for (const [k, v] of Object.entries(d.ranks)) if (nonNegSaveNum(v) && v > 0) m.ranks[k] = v;
  m.mul = restoreBonus(m.mul, d.mul, 2);
  m.add = restoreBonus(m.add, d.add, 100);
  restoreClassStats(m, d);
  if ((STORY.companions || {})[m.storyId]) Object.assign(m, companionLook(m.storyId));
  if ((STORY.recruits || {})[m.storyId]) Object.assign(m, recruitLook(m.storyId));
  // items and spells the designer has since removed
  m.inv = (Array.isArray(m.inv) ? m.inv : []).filter(e => e && IT[e.id]).slice(0, 200);
  for (const k of Object.keys(m.eq)) if (!IT[m.eq[k]]) m.eq[k] = null;
  // what was learned about the first heal holds for the one that took its place
  for (const k of ['casts', 'mastery'])
    if (isSaveObj(m[k]) && m[k].simple_heal) m[k] = { heal: m[k].simple_heal, ...m[k] };
  // spells the designer has since removed or archived
  const live = id => !!SP[id] && !SP[id].archived;
  m.slots = (Array.isArray(m.slots) ? m.slots : []).map(id => (live(id) ? id : null));
  while (m.slots.length < (SP.slots || 8)) m.slots.push(null);
  m.mem = (Array.isArray(m.mem) ? m.mem : []).filter(live);
  if (!live(m.spell)) m.spell = null;
  // older saves had prayers on the wheel: they are in the prayer book now, and their places come free
  m.slots = m.slots.map(id => (id && SP[id].prayer ? null : id));
  m.mem = m.mem.filter(id => !SP[id].prayer);
  if (m.spell && SP[m.spell].prayer) {
    if (!m.slots.some(Boolean) && m.mem.length) m.slots[0] = m.mem.shift();
    m.spell = m.slots.find(Boolean) || null;
    if (!m.spell && m.hand === 'spell') m.hand = 'weapon';
  }
  m.spellCd = {};
  if (isSaveObj(d.spellCd)) {
    for (const [id, v] of Object.entries(d.spellCd))
      if (live(id) && nonNegSaveNum(v) && v > 0) m.spellCd[id] = Math.min(v, SP[id].cooldown || 60);
  }
  m.prayerCd = nonNegSaveNum(d.prayerCd)
    ? Math.min(d.prayerCd, (SP.healing_prayer && SP.healing_prayer.cooldown) || 60)
    : 0;
  trimWheelSpecials(m);
  if (!m.discovered) m.discovered = {}; // older saves: only learned spells are known
  for (const k of ['known', 'discovered', 'casts', 'mastery'])
    if (m[k] && typeof m[k] === 'object') for (const id of Object.keys(m[k])) if (!live(id)) delete m[k][id];
  if (Array.isArray(m.ripe)) m.ripe = m.ripe.filter(live);
  delete m.abilities.turnUndead;
  updateSubclass(m);
  m.refunded = refundLevelPoints(m);
  // a companion saved before their class had paths
  if (m.ai && hasPaths(m) && m.pathPts > 0) autoSpendPoints(m);
  return m;
}
/** Wood, iron and seeds from a save, ignoring unknown keys and non-numeric amounts. */
function restoreRes(bag) {
  const src = isSaveObj(bag) ? bag : {},
    n = (v, d) => (nonNegSaveNum(v) ? v : d);
  return { wood: n(src.wood, 0), iron: n(src.iron, 0), seeds: n(src.seeds, 0) };
}
/** Go back to the last save. False when there is none. */
function loadCampaign() {
  const s = campaignSave();
  if (!s) return false;
  rnd = seededDice(((Math.random() * 2 ** 32) ^ 0x5bd1e995) & 0xffffffff);
  setWorldMap(s.story.map);
  mode = 'dungeon';
  downed = [];
  resetTally();
  party = s.party.map(restoreMember);
  ctrl = party.find(m => m.storyId === 'player') || party[0];
  ctrl.ai = false;
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = restoreRes(s.res);
  coins = nonNegSaveNum(s.coins) ? s.coins : 0;
  story = Object.assign({ exitArmed: true, smokeT: 0, fallen: [] }, pickKeys(s.story, STORY_SAVED));
  if (Array.isArray(story.history) && story.history.length > HISTORY_MAX)
    story.history = story.history.slice(-HISTORY_MAX);
  migrateLair();
  if (story.traderStock) story.traderStock.inv = story.traderStock.inv.filter(e => IT[e.id]);
  dialogue = null;
  enterFloor();
  state = 'play';
  if (ctrl.refunded)
    banner('LEVELS CHANGED: YOUR POINTS ARE YOURS TO SPEND AGAIN (' + keyName(KB.skills) + ')', '#f0ede4');
  for (const m of party) delete m.refunded;
  if (story.pending) arriveHome(story.pending);
  return true;
}
