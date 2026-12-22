// Editor: Maps tab (paint the authored maps).
// ---------- maps ----------
let maps = WT_loadMaps(),
  curMap = 'waves',
  paintCh = 'T',
  mapLayer = 'tiles', // 'tiles' | 'biome' | 'elev' | 'bridges' | 'prefabs'
  paintBiome = 'f',
  bridgeZ = 1.5,
  paintPrefab = 'timber_cabin',
  mapDirty = false,
  painting = 0;
const BIOMECOL = { f: '#2f4526', s: '#cfd8df', d: '#c9a86a', a: '#3a3532' };
const BIOMELABEL = { f: 'Forest', s: 'Snow', d: 'Desert', a: 'Ash' };
const TILECOL = {
  '.': '#2f3a26',
  '#': '#5e5850',
  T: '#3f5a2c',
  ',': '#2b2825',
  '=': '#5a554d',
  K: '#8a8378',
  '>': '#f3c76a',
  '?': '#4a4128',
  '@': '#f3c76a',
  C: '#7a5530',
  c: '#8a6a3a',
  b: '#5b4128',
  Z: '#7f9a6a',
  ...Object.fromEntries(
    Object.entries(WT_LEGEND).flatMap(([ch, id]) => {
      const t = DEF.trees[id],
        p = DEF.plants[id];
      return t ? [[ch, t.leaf]] : p ? [[ch, p.flower ? p.head : p.leafLight]] : [];
    })
  ),
};
const enemyCol = ch => {
  const id = WT_LEGEND[ch];
  return data.enemies[id] ? data.enemies[id].color : null;
};
const outdoor = m => m.kind === 'waves' || m.kind === 'devtest'; // grass base, zombie spawns allowed
const baseCh = m => (outdoor(m) ? '.' : '#');
function mapStatus(d) {
  mapDirty = d;
  $('mapStatus').textContent = d ? 'Unsaved map changes' : 'Maps saved';
  $('mapStatus').style.color = d ? '#f3c76a' : '#8c8578';
}
function mapList() {
  const sel = $('mapSel');
  sel.innerHTML = '';
  const keys = Object.keys(maps).sort((a, b) =>
    a === 'waves' ? -1 : b === 'waves' ? 1 : (parseInt(a.slice(5)) || 0) - (parseInt(b.slice(5)) || 0)
  );
  for (const k of keys) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent =
      k === 'waves'
        ? 'Zombie waves map'
        : k === 'devtest'
          ? 'Dev test stage'
          : 'Dungeon ' + k.replace('floor', 'floor ');
    sel.append(o);
  }
  if (!maps[curMap]) curMap = keys[0];
  sel.value = curMap;
  const m = maps[curMap];
  $('mapW').value = Math.max(...m.rows.map(r => r.length));
  $('mapH').value = m.rows.length;
  $('mapDel').disabled = curMap === 'waves' || curMap === 'devtest';
}
function palette() {
  const p = $('palette');
  p.innerHTML = '';
  const hint = $('mapLayerHint');
  if (mapLayer === 'tiles') {
    if (hint) hint.textContent = 'Left-click paints tile, right-click erases';
    for (const [ch, name] of Object.entries(WT_LEGEND)) {
      if (outdoor(maps[curMap]) ? ch === '>' : ch === 'Z') continue;
      const b = document.createElement('button');
      b.className = ch === paintCh ? 'on' : '';
      const sw = document.createElement('i');
      sw.style.background = TILECOL[ch] || enemyCol(ch) || '#e9e4d4';
      sw.textContent = ch;
      b.append(sw, document.createTextNode(name.replace(/_/g, ' ')));
      b.onclick = () => {
        paintCh = ch;
        palette();
      };
      p.append(b);
    }
  } else if (mapLayer === 'biome') {
    if (hint) hint.textContent = 'Left-click paints biome, right-click resets to Forest';
    for (const [ch, name] of Object.entries(BIOMELABEL)) {
      const b = document.createElement('button');
      b.className = ch === paintBiome ? 'on' : '';
      const sw = document.createElement('i');
      sw.style.background = BIOMECOL[ch];
      sw.textContent = ch;
      b.append(sw, document.createTextNode(name));
      b.onclick = () => {
        paintBiome = ch;
        palette();
      };
      p.append(b);
    }
  } else if (mapLayer === 'elev') {
    if (hint) hint.textContent = 'Left-click raises +0.5, right-click lowers -0.5';
    const b = document.createElement('span');
    b.className = 'note';
    b.textContent = '0.5-step heightmap: ≤ 0.5 walkable, 1.0 jumpable, ≥ 1.5 cliff wall.';
    p.append(b);
  } else if (mapLayer === 'bridges') {
    if (hint) hint.textContent = 'Left-click places bridge deck, right-click removes';
    for (const z of [1.0, 1.5, 2.0]) {
      const b = document.createElement('button');
      b.className = z === bridgeZ ? 'on' : '';
      b.textContent = 'Deck Z = ' + z.toFixed(1);
      b.onclick = () => {
        bridgeZ = z;
        palette();
      };
      p.append(b);
    }
  } else if (mapLayer === 'prefabs') {
    if (hint) hint.textContent = 'Left-click places prefab, right-click removes prefab at tile';
    const pfMap = typeof prefabs !== 'undefined' ? prefabs : WT_PREFABS_DEFAULT || {};
    for (const [id, pf] of Object.entries(pfMap)) {
      const b = document.createElement('button');
      b.className = id === paintPrefab ? 'on' : '';
      b.textContent = (pf.name || id) + ' (' + (pf.w || 1) + 'x' + (pf.d || 1) + ')';
      b.onclick = () => {
        paintPrefab = id;
        palette();
      };
      p.append(b);
    }
  }
}
function cellSize(m) {
  const W = Math.max(...m.rows.map(r => r.length));
  return Math.max(9, Math.min(22, Math.floor(1060 / W)));
}
function drawMap() {
  if ($('maps').hidden) return;
  mapList();
  palette();
  const m = maps[curMap],
    cv = $('mapCv'),
    c = cv.getContext('2d'),
    S = cellSize(m),
    H = m.rows.length,
    W = Math.max(...m.rows.map(r => r.length));
  cv.width = W * S;
  cv.height = H * S;
  c.font = 'bold ' + Math.floor(S * 0.75) + 'px "Courier New",monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ch = m.rows[y][x] || baseCh(m),
        ec = enemyCol(ch),
        obj = !TILECOL[ch] || '@CcbZ'.includes(ch);
      const bCh = m.biomes && m.biomes[y] ? m.biomes[y][x] || 'f' : 'f';
      const baseFill =
        ch === '.' && bCh !== 'f' && BIOMECOL[bCh]
          ? BIOMECOL[bCh]
          : obj
            ? BIOMECOL[bCh] || TILECOL[outdoor(m) ? '.' : ',']
            : TILECOL[ch];
      c.fillStyle = baseFill;
      c.fillRect(x * S, y * S, S, S);
      const ez = m.elev && m.elev[y] ? Number(m.elev[y][x]) || 0 : 0;
      if (ez > 0) {
        c.fillStyle = 'rgba(243,199,106,' + Math.min(0.45, ez * 0.16) + ')';
        c.fillRect(x * S, y * S, S, S);
        if (mapLayer === 'elev' || S >= 14) {
          c.fillStyle = '#000';
          c.fillText(String(ez), x * S + S / 2, y * S + S / 2 + 1);
        }
      }
      if (ch === '?') {
        c.strokeStyle = '#f3c76a';
        c.beginPath();
        c.moveTo(x * S, y * S + S);
        c.lineTo(x * S + S, y * S);
        c.stroke();
      }
      if (obj) {
        c.fillStyle = ec || TILECOL[ch] || '#e9e4d4';
        c.fillRect(x * S + 2, y * S + 2, S - 4, S - 4);
        c.fillStyle = '#000';
        c.fillText(ch, x * S + S / 2, y * S + S / 2 + 1);
      }
      if (ch === '>') {
        c.fillStyle = '#000';
        c.fillText('>', x * S + S / 2, y * S + S / 2 + 1);
      }
    }
  // Draw bridges & placed prefabs on map canvas
  if (Array.isArray(m.bridges)) {
    for (const br of m.bridges) {
      c.strokeStyle = '#7fe3ff';
      c.lineWidth = 2;
      c.strokeRect(br.x * S + 1, br.y * S + 1, S - 2, S - 2);
      c.fillStyle = '#7fe3ff';
      c.fillText('B', br.x * S + S / 2, br.y * S + S / 2 + 1);
    }
    c.lineWidth = 1;
  }
  if (Array.isArray(m.prefabs)) {
    const pfMap = typeof prefabs !== 'undefined' ? prefabs : WT_PREFABS_DEFAULT || {};
    for (const inst of m.prefabs) {
      const pf = pfMap[inst.id];
      const pw = (pf && pf.w) || 1,
        pd = (pf && pf.d) || 1;
      c.strokeStyle = '#f3c76a';
      c.lineWidth = 2;
      c.strokeRect(inst.x * S + 1, inst.y * S + 1, pw * S - 2, pd * S - 2);
      c.fillStyle = 'rgba(243,199,106,0.18)';
      c.fillRect(inst.x * S + 1, inst.y * S + 1, pw * S - 2, pd * S - 2);
    }
    c.lineWidth = 1;
  }
  c.strokeStyle = 'rgba(0,0,0,.35)';
  c.beginPath();
  for (let x = 0; x <= W; x++) {
    c.moveTo(x * S + 0.5, 0);
    c.lineTo(x * S + 0.5, H * S);
  }
  for (let y = 0; y <= H; y++) {
    c.moveTo(0, y * S + 0.5);
    c.lineTo(W * S, y * S + 0.5);
  }
  c.stroke();
}
function setCell(m, x, y, ch) {
  if (y < 0 || y >= m.rows.length || x < 0) return;
  const r = m.rows[y].padEnd(x + 1, baseCh(m));
  m.rows[y] = r.slice(0, x) + ch + r.slice(x + 1);
}
function paintAt(e) {
  const m = maps[curMap],
    S = cellSize(m),
    r = $('mapCv').getBoundingClientRect();
  const cx = Math.floor((e.clientX - r.left) / S),
    cy = Math.floor((e.clientY - r.top) / S),
    W = Math.max(...m.rows.map(r => r.length));
  if (cx < 0 || cy < 0 || cx >= W || cy >= m.rows.length) return;
  const H = m.rows.length;
  const b = mapLayer === 'prefabs' || mapLayer === 'bridges' || paintCh === '@' ? 1 : +$('brush').value;
  const h = b >> 1;
  if (mapLayer === 'tiles') {
    const ch = painting === 2 ? baseCh(m) : paintCh;
    if (ch === '@') m.rows = m.rows.map(row => row.replace(/@/g, outdoor(m) ? '.' : ',')); // one party start
    for (let y = cy - h; y <= cy + h; y++) for (let x = cx - h; x <= cx + h; x++) if (x < W) setCell(m, x, y, ch);
  } else if (mapLayer === 'biome') {
    if (!Array.isArray(m.biomes)) m.biomes = Array.from({ length: H }, () => 'f'.repeat(W));
    const bCh = painting === 2 ? 'f' : paintBiome;
    for (let y = cy - h; y <= cy + h; y++)
      for (let x = cx - h; x <= cx + h; x++) {
        if (y < 0 || y >= H || x < 0 || x >= W) continue;
        const r = (m.biomes[y] || '').padEnd(W, 'f');
        m.biomes[y] = r.slice(0, x) + bCh + r.slice(x + 1);
      }
  } else if (mapLayer === 'elev') {
    if (!Array.isArray(m.elev)) m.elev = Array.from({ length: H }, () => Array(W).fill(0));
    const delta = painting === 2 ? -0.5 : 0.5;
    for (let y = cy - h; y <= cy + h; y++)
      for (let x = cx - h; x <= cx + h; x++) {
        if (y < 0 || y >= H || x < 0 || x >= W) continue;
        if (!Array.isArray(m.elev[y])) m.elev[y] = Array(W).fill(0);
        const cur = Number(m.elev[y][x]) || 0;
        m.elev[y][x] = Math.max(0, Math.min(3.0, Math.round((cur + delta) * 2) / 2));
      }
  } else if (mapLayer === 'bridges') {
    if (!Array.isArray(m.bridges)) m.bridges = [];
    const idx = m.bridges.findIndex(br => br.x === cx && br.y === cy);
    if (painting === 2) {
      if (idx >= 0) m.bridges.splice(idx, 1);
    } else if (idx >= 0) {
      m.bridges[idx].z = bridgeZ;
    } else {
      m.bridges.push({ x: cx, y: cy, z: bridgeZ, thick: 0.22, color: '#8a6a3a', mat: 'wood' });
    }
  } else if (mapLayer === 'prefabs') {
    if (!Array.isArray(m.prefabs)) m.prefabs = [];
    if (painting === 2) {
      m.prefabs = m.prefabs.filter(inst => !(inst.x === cx && inst.y === cy));
    } else {
      const idx = m.prefabs.findIndex(inst => inst.x === cx && inst.y === cy);
      if (idx >= 0) m.prefabs[idx].id = paintPrefab;
      else m.prefabs.push({ id: paintPrefab, x: cx, y: cy });
    }
  }
  mapStatus(true);
  drawMap();
}
$('mapCv').addEventListener('mousedown', e => {
  painting = e.button === 2 ? 2 : 1;
  paintAt(e);
});
$('mapCv').addEventListener('mousemove', e => {
  if (painting) paintAt(e);
});
addEventListener('mouseup', () => (painting = 0));
$('mapCv').addEventListener('contextmenu', e => e.preventDefault());
$('mapSel').onchange = () => {
  curMap = $('mapSel').value;
  drawMap();
};
$('mapNew').onclick = () => {
  let n = 1;
  while (maps['floor' + n]) n++;
  const W = 40,
    H = 32,
    rows = [];
  for (let y = 0; y < H; y++) rows.push(y > 0 && y < H - 1 ? '#' + ','.repeat(W - 2) + '#' : '#'.repeat(W));
  rows[2] = '#,@' + ','.repeat(W - 4) + '#';
  rows[H - 3] = '#' + ','.repeat(W - 4) + '>,#';
  maps['floor' + n] = { name: 'Floor ' + n, kind: 'dungeon', rows };
  curMap = 'floor' + n;
  mapStatus(true);
  drawMap();
};
$('mapDel').onclick = () => {
  if (curMap === 'waves' || curMap === 'devtest' || !confirm('Delete ' + curMap + '?')) return;
  delete maps[curMap];
  curMap = 'waves';
  mapStatus(true);
  drawMap();
};
$('mapSize').onclick = () => {
  const m = maps[curMap],
    W = clampN(+$('mapW').value),
    H = clampN(+$('mapH').value),
    b = baseCh(m);
  m.rows = Array.from({ length: H }, (_, y) => (m.rows[y] || '').padEnd(W, b).slice(0, W));
  mapStatus(true);
  drawMap();
};
const clampN = v => Math.max(8, Math.min(200, Math.round(v) || 8));
$('mapSave').onclick = () => {
  localStorage.setItem(WT_MAPS_KEY, JSON.stringify(maps));
  mapStatus(false);
};
const mapJSON = () => JSON.stringify(Object.assign({ id: curMap }, maps[curMap]), null, 1);
$('mapExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([mapJSON()], { type: 'application/json' }));
  a.download = 'whiskeytunnels-map-' + curMap + '.json';
  a.click();
};
$('mapCopy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(mapJSON());
    $('mapStatus').textContent = 'Copied ' + curMap;
  } catch (e) {
    alert('Copy failed. Use Export map instead.');
  }
};
$('mapImport').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const m = JSON.parse(await f.text());
    if (!Array.isArray(m.rows)) throw 0;
    const id = m.id || curMap;
    delete m.id;
    m.kind = m.kind || (id === 'waves' ? 'waves' : 'dungeon');
    maps[id] = m;
    curMap = id;
    mapStatus(true);
    drawMap();
  } catch (err) {
    alert('That file is not a map.');
  }
  e.target.value = '';
};
$('mapReset').onclick = () => {
  if (!confirm('Put every map back to the defaults?')) return;
  localStorage.removeItem(WT_MAPS_KEY);
  maps = WT_loadMaps();
  curMap = 'waves';
  mapStatus(false);
  drawMap();
};
$('save').addEventListener('click', () => {
  localStorage.setItem(WT_MAPS_KEY, JSON.stringify(maps));
  mapStatus(false);
});
mapStatus(false);

if ($('mapLayerBar')) {
  /** @type {NodeListOf<HTMLButtonElement>} */ ($('mapLayerBar').querySelectorAll('button[data-mlayer]')).forEach(
    btn =>
      (btn.onclick = () => {
        mapLayer = btn.dataset.mlayer || 'tiles';
        $('mapLayerBar')
          .querySelectorAll('button[data-mlayer]')
          .forEach(x => x.classList.toggle('on', x === btn));
        drawMap();
      })
  );
}
