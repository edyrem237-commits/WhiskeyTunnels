// Editor: Maps tab (paint the authored maps).
// ---------- maps ----------
let maps = WT_loadMaps(),
  curMap = 'waves',
  paintCh = 'T',
  mapDirty = false,
  painting = 0;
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
      c.fillStyle = obj ? TILECOL[outdoor(m) ? '.' : ','] : TILECOL[ch];
      c.fillRect(x * S, y * S, S, S);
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
  const ch = painting === 2 ? baseCh(m) : paintCh,
    b = ch === '@' ? 1 : +$('brush').value,
    h = b >> 1;
  if (ch === '@') m.rows = m.rows.map(row => row.replace(/@/g, outdoor(m) ? '.' : ',')); // one party start
  for (let y = cy - h; y <= cy + h; y++) for (let x = cx - h; x <= cx + h; x++) if (x < W) setCell(m, x, y, ch);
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
