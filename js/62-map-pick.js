// Choosing the Zombie Waves map in the party setup: a small picture in the bar, and a page with every map on the menu, a
// large picture, and the seed of the procedural field. A picture is drawn once, when a map or seed is first shown.

const mapPage = /** @type {HTMLDialogElement} */ (document.getElementById('mapPage')),
  mapOpen = /** @type {HTMLButtonElement} */ (document.getElementById('wavesMapOpen')),
  mapBig = /** @type {HTMLCanvasElement} */ (document.getElementById('mapBig')),
  mapSeed = /** @type {HTMLInputElement} */ (document.getElementById('mapSeed'));
const WAVE_SEED_MAX = 0x7fffffff,
  WAVE_SEED_ROLL = 1e6, // rolled seeds stay short enough to read out
  MAP_TW = 4, // half a tile's width in the picture; its height is half of that, as in the game
  MAP_TH = 2,
  MAP_TZ = 9; // a step of 1 in height
let waveSeedTyped = false; // a seed the player typed stays until they ask for another map

function rollWaveSeed() {
  waveSeed = 1 + Math.floor(Math.random() * (WAVE_SEED_ROLL - 1));
  waveSeedTyped = false;
}
/** After a run the setup offers a new field, unless the player typed the seed. */
function freshWaveSeed() {
  if (!waveSeedTyped) waveSeed = null;
}

/**
 * The land of a map as the picture needs it: tiles, heights, biomes, bridges, the party's start and where zombies arrive.
 * @param {string} id '' for the procedural field
 */
function mapPictureLand(id) {
  if (!id) {
    const S = ZOMBIE_MAP_SIZE,
      L = waveLand(waveSeed || 0);
    return { ...L, w: S, h: S, pal: null, start: [S >> 1, S >> 1], from: [] };
  }
  const m = MAPS[id],
    h = m.rows.length,
    w = m.rows[0].length,
    map = new Uint8Array(w * h),
    elev = new Float32Array(w * h),
    biome = new Uint8Array(w * h);
  let start = [w >> 1, h >> 1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        ch = m.rows[y][x];
      if (ch === '@') start = [x, y];
      map[i] = ch in MAPT ? MAPT[ch] : TREES[WT_LEGEND[ch]] ? 2 : 0;
      elev[i] = (m.elev && m.elev[y] && m.elev[y][x]) || 0;
      biome[i] = BIOME_CHAR[m.biomes && m.biomes[y] && m.biomes[y][x]] || 0;
    }
  return {
    map,
    elev,
    biome,
    decks: new Map((m.bridges || []).map(b => [b.y * w + b.x, b])),
    w,
    h,
    pal: WAVE_VIS[m.palette] || null,
    start,
    from: (m.lanes || []).map(l => l.spots[l.spots.length >> 1]),
  };
}
/** Draws a map from the game's own angle, back to front: each tile a strip, and a darker one under a raised tile. */
function drawMapPicture(canvas, id) {
  const { map, elev, biome, decks, w, h, pal, start, from } = mapPictureLand(id),
    top = 4 * MAP_TZ,
    g = canvas.getContext('2d');
  canvas.width = (w + h) * MAP_TW;
  canvas.height = (w + h) * MAP_TH + top;
  const at = (x, y, z) => [(x - y + h - 1) * MAP_TW, (x + y) * MAP_TH + top - z * MAP_TZ];
  const shades = new Map();
  /** A colour made lighter or darker, in steps so that few are ever worked out. */
  const shade = (hex, by) => {
    const step = Math.round(by * 20),
      k = hex + step;
    if (!shades.has(k)) {
      const n = parseInt(hex.slice(1), 16),
        part = s => clamp(Math.round(((n >> s) & 255) * (1 + step / 20)), 0, 255);
      shades.set(k, `rgb(${part(16)},${part(8)},${part(0)})`);
    }
    return shades.get(k);
  };
  for (let sum = 0; sum < w + h - 1; sum++)
    for (let y = Math.max(0, sum - w + 1); y <= Math.min(sum, h - 1); y++) {
      const x = sum - y,
        i = y * w + x,
        t = map[i],
        deck = decks.get(i);
      if (t === 1 && (!x || !y || x === w - 1 || y === h - 1)) continue; // the wall round the field
      const b = BIOME_PALETTE[BIOME_IDS[biome[i]]] || BIOME_PALETTE.forest,
        z = deck ? deck.z : elev[i],
        [px, py] = at(x, y, z),
        lift = !pal && !biome[i] && t !== 11 ? 0.9 : 0, // grass is dark by itself, and here no light falls on it
        grain = lift + hash2D(x, y, 5) * 0.12 - 0.06 + (deck ? 0 : z * 0.09);
      let col = pal ? pal.floor : b.floor[0];
      if (deck) col = deck.color;
      else if (t === 11) col = pal ? pal.water : FLOORC[11][0];
      else if (t === 9 || t === 5) col = pal ? pal.road : b.road[0];
      else if (t === 1 || t === 3 || t === 7) col = pal ? pal.stone : FLOORC[3][0];
      if (z > 0) {
        g.fillStyle = shade(col, grain - 0.35);
        g.fillRect(px, py + MAP_TH, MAP_TW * 2, z * MAP_TZ);
      }
      g.fillStyle = shade(col, grain);
      g.fillRect(px, py, MAP_TW * 2, MAP_TH);
      if (t !== 2) continue;
      g.fillStyle = shade(biome[i] === 1 ? '#55756c' : b.treeL, grain - lift);
      g.beginPath();
      g.moveTo(px, py + 2);
      g.lineTo(px + MAP_TW, py - 9);
      g.lineTo(px + MAP_TW * 2, py + 2);
      g.fill();
    }
  const mark = ([x, y], fill, r) => {
    const [px, py] = at(x, y, elev[y * w + x]);
    g.beginPath();
    g.arc(px + MAP_TW, py, r, 0, 7);
    g.fillStyle = fill;
    g.strokeStyle = '#111';
    g.lineWidth = 4;
    g.stroke();
    g.fill();
  };
  for (const spot of from) mark(spot, '#d8564f', 9);
  mark(start, '#f0ede4', 11);
  // an island map is mostly sea: show the part with land
  let box = [0, 0, canvas.width, canvas.height];
  if (pal) {
    let [x0, y0, x1, y1] = [1e9, 1e9, 0, 0];
    for (let i = 0; i < map.length; i++) {
      if (map[i] === 11 && !decks.has(i)) continue;
      const [px, py] = at(i % w, Math.floor(i / w), 0);
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
    }
    const edge = 40;
    box = [Math.max(0, x0 - edge), Math.max(0, y0 - edge)];
    box.push(Math.min(canvas.width, x1 + edge) - box[0], Math.min(canvas.height, y1 + edge) - box[1]);
  }
  return { lanes: from.length, box, back: pal ? pal.water : '#101417' };
}
const mapPictures = new Map(); // '' or a map's id -> its picture; only one field is kept, the one of waveSeed
/** @returns {{ canvas: HTMLCanvasElement, seed: number | null, lanes: number, box: number[], back: string }} */
function mapPicture(id) {
  const had = mapPictures.get(id);
  if (had && (id || had.seed === waveSeed)) return had;
  const canvas = had ? had.canvas : document.createElement('canvas'),
    made = { canvas, seed: waveSeed, ...drawMapPicture(canvas, id) };
  mapPictures.set(id, made);
  return made;
}
/** Copies a map's picture into a canvas on the page, whole and centred. */
function showMapPicture(to, id) {
  const { canvas, box, back } = mapPicture(id),
    [x, y, w, h] = box,
    k = Math.min(to.width / w, to.height / h),
    g = to.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = back;
  g.fillRect(0, 0, to.width, to.height);
  g.drawImage(canvas, x, y, w, h, (to.width - w * k) / 2, (to.height - h * k) / 2, w * k, h * k);
}
const mapChosen = () => WAVE_MAP_OPTIONS.find(o => o.id === (wavesMapId || '')) || WAVE_MAP_OPTIONS[0];
/** The setup's bar: the chosen map's picture, name and seed. */
function mapBar() {
  if (waveSeed === null) rollWaveSeed();
  const o = mapChosen();
  showMapPicture(mapOpen.querySelector('canvas'), o.id);
  mapOpen.querySelector('span').textContent = o.label;
  mapOpen.querySelector('small').textContent = (o.id ? '' : 'Seed ' + waveSeed + ' · ') + 'Change map';
}
/** The page's right half: the chosen map, large. */
function mapDetail() {
  const o = mapChosen();
  showMapPicture(mapBig, o.id);
  mapBig.setAttribute('aria-label', 'Picture of ' + o.label);
  document.getElementById('mapSeedRow').hidden = !!o.id;
  mapSeed.value = String(waveSeed);
  document.getElementById('mapBlurb').textContent = o.blurb;
  document.getElementById('mapFrom').hidden = !mapPicture(o.id).lanes;
}
/** The page's list of maps, and everything that shows the chosen one. */
function mapList() {
  document.getElementById('wavesMapList').replaceChildren(
    ...waveMapsAvailable().map(o => {
      const b = document.createElement('button'),
        art = document.createElement('canvas'),
        name = document.createElement('span');
      b.type = 'button';
      b.dataset.map = o.id;
      b.setAttribute('aria-pressed', String(o.id === mapChosen().id));
      art.width = 320;
      art.height = 170;
      showMapPicture(art, o.id);
      name.textContent = o.label;
      b.append(art, name);
      b.onclick = () => {
        applyWavesMapChoice(o.id);
        mapList();
        /** @type {HTMLElement} */ (document.querySelector('#wavesMapList [aria-pressed=true]')).focus();
      };
      return b;
    })
  );
  mapDetail();
  mapBar();
}
mapOpen.onclick = () => {
  mapList();
  mapPage.showModal();
};
mapPage.addEventListener('close', () => mapOpen.focus());
document.getElementById('mapRoll').onclick = () => {
  rollWaveSeed();
  mapList();
};
mapSeed.onchange = () => {
  const n = Number(mapSeed.value.replace(/\D/g, ''));
  if (n) {
    waveSeed = Math.min(n, WAVE_SEED_MAX);
    waveSeedTyped = true;
  }
  mapList(); // puts the seed in use back when nothing usable was typed
};
mapSeed.onkeydown = e => {
  if (e.key !== 'Enter') return;
  e.preventDefault(); // Enter shows the map, it doesn't close the page
  mapSeed.blur();
};
