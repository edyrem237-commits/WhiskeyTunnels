// Editor: Prefabs tab (voxel-prism building & prop box-stacking editor with live 3D iso preview and Ctrl+Z undo/redo).
let prefabs = WT_loadPrefabs();
let curPrefab = Object.keys(prefabs)[0] || '';
let curBoxIdx = 0;
let pfYaw = 0; // 0..3 (90-deg increments)
let pfRoofFade = false;
let pfDirty = false;
/** @type {Array<{ idx: number; minX: number; minY: number; maxX: number; maxY: number }>} */
let pfHitBoxes = [];

function pfStatus(d) {
  pfDirty = d;
  if ($('pfStatus')) {
    $('pfStatus').textContent = d ? 'Unsaved prefab changes' : 'Prefabs saved';
    $('pfStatus').style.color = d ? '#f3c76a' : '#8c8578';
  }
}

const prefabHist = makeHist(
  () => prefabs,
  () => {
    if (!prefabs[curPrefab]) curPrefab = Object.keys(prefabs)[0] || '';
    const p = prefabs[curPrefab];
    if (p && curBoxIdx >= p.boxes.length) curBoxIdx = Math.max(0, p.boxes.length - 1);
    pfStatus(true);
    prefabUI();
  }
);
registerTabHist('prefabs', prefabHist);

function pfMark() {
  pfStatus(true);
  prefabHist.mark();
}

function pfShade(hex, f) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f) | 0;
  const g = Math.min(255, ((n >> 8) & 255) * f) | 0;
  const b = Math.min(255, (n & 255) * f) | 0;
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function pfRotBox(b, w, d, rot) {
  let bx = b.x,
    by = b.y,
    bw = b.w,
    bd = b.d;
  if (rot === 1) {
    bx = d - b.y - b.d;
    by = b.x;
    bw = b.d;
    bd = b.w;
  } else if (rot === 2) {
    bx = w - b.x - b.w;
    by = d - b.y - b.d;
  } else if (rot === 3) {
    bx = b.y;
    by = w - b.x - b.w;
    bw = b.d;
    bd = b.w;
  }
  return { x0: bx, y0: by, x1: bx + bw, y1: by + bd, z0: b.z, z1: b.z + b.h, h: b.h, color: b.color, part: b.part };
}

function drawPrefabPreview() {
  const cv = $('pfCv');
  if (!cv) return;
  const c = cv.getContext('2d');
  const W = (cv.width = 480);
  const H = (cv.height = 360);
  c.fillStyle = '#141311';
  c.fillRect(0, 0, W, H);
  const p = prefabs[curPrefab];
  pfHitBoxes = [];
  if (!p) return;

  const fw = pfYaw % 2 === 1 ? p.d || 1 : p.w || 1;
  const fd = pfYaw % 2 === 1 ? p.w || 1 : p.d || 1;
  const span = Math.max(fw, fd, 3);
  const hw = Math.max(16, Math.min(36, Math.floor(175 / span)));
  const hh = hw * 0.5;
  const zpx = hw; // 1.0 Z = 2 * hh
  const ox = W / 2;
  const oy = H * 0.66 - (fw + fd) * hh * 0.35;
  const iso = (x, y, z) => ({
    x: ox + (x - fw / 2 - (y - fd / 2)) * hw,
    y: oy + (x - fw / 2 + (y - fd / 2)) * hh - (z || 0) * zpx,
  });

  // Footprint grid
  c.strokeStyle = '#2d2a26';
  c.lineWidth = 1;
  for (let gx = 0; gx <= fw; gx++) {
    const a = iso(gx, 0, 0),
      b = iso(gx, fd, 0);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  for (let gy = 0; gy <= fd; gy++) {
    const a = iso(0, gy, 0),
      b = iso(fw, gy, 0);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }

  // Sort boxes back-to-front by isometric depth
  const items = p.boxes.map((b, idx) => {
    const rb = pfRotBox(b, p.w || 1, p.d || 1, pfYaw);
    const dval = (rb.x0 + rb.x1) * 0.5 + (rb.y0 + rb.y1) * 0.5 + (rb.z0 + rb.h * 0.35) * 0.4;
    return { idx, b, rb, dval };
  });
  items.sort((a, b) => a.dval - b.dval);

  const poly = (pts, fill, stroke) => {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.stroke();
    }
  };

  for (const it of items) {
    const rb = it.rb;
    const a0 = iso(rb.x0, rb.y0, rb.z0),
      b0 = iso(rb.x1, rb.y0, rb.z0),
      c0 = iso(rb.x1, rb.y1, rb.z0),
      d0 = iso(rb.x0, rb.y1, rb.z0);
    const a1 = iso(rb.x0, rb.y0, rb.z1),
      b1 = iso(rb.x1, rb.y0, rb.z1),
      c1 = iso(rb.x1, rb.y1, rb.z1),
      d1 = iso(rb.x0, rb.y1, rb.z1);
    const sel = it.idx === curBoxIdx;
    const fade = pfRoofFade && rb.part === 'roof';
    c.globalAlpha = fade ? 0.28 : 1;
    const strokeCol = sel ? '#f3c76a' : '#000';
    c.lineWidth = sel ? 2 : 1;
    poly([d0, c0, c1, d1], pfShade(rb.color, 0.62), strokeCol);
    poly([b0, c0, c1, b1], pfShade(rb.color, 0.84), strokeCol);
    poly([a1, b1, c1, d1], pfShade(rb.color, 1.14), strokeCol);
    c.globalAlpha = 1;
    const xs = [a0.x, b0.x, c0.x, d0.x, a1.x, b1.x, c1.x, d1.x];
    const ys = [a0.y, b0.y, c0.y, d0.y, a1.y, b1.y, c1.y, d1.y];
    pfHitBoxes.push({
      idx: it.idx,
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    });
  }

  c.fillStyle = '#8c8578';
  c.font = '11px "Courier New",monospace';
  c.fillText(
    p.name + ' (' + (p.w || 1) + 'x' + (p.d || 1) + ', ' + p.boxes.length + ' boxes) · Yaw ' + pfYaw * 90 + '°',
    10,
    18
  );
}

function prefabUI() {
  if (!$('prefabs') || $('prefabs').hidden) return;
  const sel = $('pfSel');
  sel.innerHTML = '';
  const ids = Object.keys(prefabs).sort();
  if (!prefabs[curPrefab]) curPrefab = ids[0] || '';
  for (const id of ids) {
    const o = document.createElement('option');
    o.value = id;
    o.textContent = (prefabs[id].name || id) + ' [' + id + ']';
    sel.append(o);
  }
  sel.value = curPrefab;
  const p = prefabs[curPrefab];
  if (!p) {
    drawPrefabPreview();
    return;
  }
  $('pfName').value = p.name || '';
  $('pfCat').value = p.category || 'prop';
  $('pfBiome').value = p.biome || 'any';
  $('pfEnter').checked = !!p.enterable;
  $('pfW').value = p.w || 1;
  $('pfD').value = p.d || 1;

  // Box list
  const list = $('pfBoxList');
  list.innerHTML = '';
  if (curBoxIdx >= p.boxes.length) curBoxIdx = Math.max(0, p.boxes.length - 1);
  p.boxes.forEach((b, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = idx === curBoxIdx ? 'on' : '';
    btn.textContent =
      '#' +
      (idx + 1) +
      ' ' +
      (b.part || 'prop') +
      ' (' +
      b.x +
      ',' +
      b.y +
      ',' +
      b.z +
      ' · ' +
      b.w +
      'x' +
      b.d +
      'x' +
      b.h +
      ')';
    const sw = document.createElement('i');
    sw.style.background = b.color;
    btn.prepend(sw);
    btn.onclick = () => {
      curBoxIdx = idx;
      prefabUI();
    };
    list.append(btn);
  });

  const bx = p.boxes[curBoxIdx];
  const fields = $('pfBoxFields');
  fields.disabled = !bx;
  if (bx) {
    $('pfBx').value = bx.x;
    $('pfBy').value = bx.y;
    $('pfBz').value = bx.z;
    $('pfBw').value = bx.w;
    $('pfBd').value = bx.d;
    $('pfBh').value = bx.h;
    $('pfBcol').value = /^#[0-9a-fA-F]{6}$/.test(bx.color) ? bx.color : '#8a6a3a';
    $('pfBpart').value = bx.part || 'prop';
    $('pfBsolid').checked = !!bx.solid;
  }
  drawPrefabPreview();
}

// Wire Prefab Editor controls
$('pfSel').onchange = () => {
  curPrefab = $('pfSel').value;
  curBoxIdx = 0;
  prefabUI();
};
$('pfCv').addEventListener('click', e => {
  const r = $('pfCv').getBoundingClientRect();
  const mx = ((e.clientX - r.left) * $('pfCv').width) / r.width;
  const my = ((e.clientY - r.top) * $('pfCv').height) / r.height;
  // Pick top-most hit box (reverse draw order)
  for (let i = pfHitBoxes.length - 1; i >= 0; i--) {
    const hb = pfHitBoxes[i];
    if (mx >= hb.minX && mx <= hb.maxX && my >= hb.minY && my <= hb.maxY) {
      curBoxIdx = hb.idx;
      prefabUI();
      return;
    }
  }
});
$('pfRot').onclick = () => {
  pfYaw = (pfYaw + 1) % 4;
  drawPrefabPreview();
};
$('pfFade').onclick = () => {
  pfRoofFade = !pfRoofFade;
  $('pfFade').classList.toggle('on', pfRoofFade);
  drawPrefabPreview();
};
$('pfNew').onclick = () => {
  let n = 1;
  while (prefabs['prefab_' + n]) n++;
  const id = 'prefab_' + n;
  prefabs[id] = {
    name: 'New Prefab ' + n,
    category: 'prop',
    biome: 'any',
    enterable: false,
    w: 2,
    d: 2,
    boxes: [{ x: 0.2, y: 0.2, z: 0, w: 1.6, d: 1.6, h: 1.0, color: '#8a6a3a', part: 'prop', solid: true }],
  };
  curPrefab = id;
  curBoxIdx = 0;
  pfMark();
  prefabUI();
};
$('pfDup').onclick = () => {
  const p = prefabs[curPrefab];
  if (!p) return;
  let n = 2;
  while (prefabs[curPrefab + '_' + n]) n++;
  const id = curPrefab + '_' + n;
  prefabs[id] = JSON.parse(JSON.stringify(p));
  prefabs[id].name = p.name + ' ' + n;
  curPrefab = id;
  curBoxIdx = 0;
  pfMark();
  prefabUI();
};
$('pfDel').onclick = () => {
  if (!curPrefab || Object.keys(prefabs).length <= 1) return;
  if (!confirm('Delete prefab "' + curPrefab + '"?')) return;
  delete prefabs[curPrefab];
  curPrefab = Object.keys(prefabs)[0] || '';
  curBoxIdx = 0;
  pfMark();
  prefabUI();
};

// Metadata inputs
$('pfName').oninput = () => {
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].name = $('pfName').value;
  pfMark();
  drawPrefabPreview();
};
$('pfCat').onchange = () => {
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].category = $('pfCat').value;
  pfMark();
};
$('pfBiome').onchange = () => {
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].biome = $('pfBiome').value;
  pfMark();
};
$('pfEnter').onchange = () => {
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].enterable = $('pfEnter').checked;
  pfMark();
};
$('pfW').oninput = () => {
  const v = Math.max(1, Math.min(16, Math.round(+$('pfW').value) || 1));
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].w = v;
  pfMark();
  drawPrefabPreview();
};
$('pfD').oninput = () => {
  const v = Math.max(1, Math.min(16, Math.round(+$('pfD').value) || 1));
  if (!prefabs[curPrefab]) return;
  prefabs[curPrefab].d = v;
  pfMark();
  drawPrefabPreview();
};

// Box editing inputs
const bindNum = (elId, key, minVal) => {
  $(elId).oninput = () => {
    const p = prefabs[curPrefab];
    const bx = p && p.boxes[curBoxIdx];
    if (!bx) return;
    const v = parseFloat($(elId).value);
    if (!isFinite(v)) return;
    bx[key] = minVal !== undefined ? Math.max(minVal, v) : v;
    pfMark();
    drawPrefabPreview();
  };
};
bindNum('pfBx', 'x');
bindNum('pfBy', 'y');
bindNum('pfBz', 'z', 0);
bindNum('pfBw', 'w', 0.05);
bindNum('pfBd', 'd', 0.05);
bindNum('pfBh', 'h', 0.05);
$('pfBcol').oninput = () => {
  const p = prefabs[curPrefab];
  const bx = p && p.boxes[curBoxIdx];
  if (!bx) return;
  bx.color = $('pfBcol').value;
  pfMark();
  prefabUI();
};
$('pfBpart').onchange = () => {
  const p = prefabs[curPrefab];
  const bx = p && p.boxes[curBoxIdx];
  if (!bx) return;
  bx.part = $('pfBpart').value;
  pfMark();
  prefabUI();
};
$('pfBsolid').onchange = () => {
  const p = prefabs[curPrefab];
  const bx = p && p.boxes[curBoxIdx];
  if (!bx) return;
  bx.solid = $('pfBsolid').checked;
  pfMark();
};
$('pfAddBox').onclick = () => {
  const p = prefabs[curPrefab];
  if (!p) return;
  const last = p.boxes[curBoxIdx] || {
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    d: 1,
    h: 0.5,
    color: '#8a6a3a',
    part: 'prop',
    solid: true,
  };
  p.boxes.push({
    x: last.x,
    y: last.y,
    z: +(last.z + last.h).toFixed(2),
    w: last.w,
    d: last.d,
    h: 0.5,
    color: last.color,
    part: last.part,
    solid: last.solid,
  });
  curBoxIdx = p.boxes.length - 1;
  pfMark();
  prefabUI();
};
$('pfDupBox').onclick = () => {
  const p = prefabs[curPrefab];
  const bx = p && p.boxes[curBoxIdx];
  if (!bx) return;
  p.boxes.splice(curBoxIdx + 1, 0, JSON.parse(JSON.stringify(bx)));
  curBoxIdx++;
  pfMark();
  prefabUI();
};
$('pfDelBox').onclick = () => {
  const p = prefabs[curPrefab];
  if (!p || p.boxes.length <= 1) return;
  p.boxes.splice(curBoxIdx, 1);
  curBoxIdx = Math.max(0, curBoxIdx - 1);
  pfMark();
  prefabUI();
};

// Save / Export / Import / Reset
$('pfSave').onclick = () => {
  localStorage.setItem(WT_PREFABS_KEY, JSON.stringify(prefabs));
  pfStatus(false);
};
$('pfExport').onclick = () => {
  const payload = { format: 'whiskeytunnels-prefabs-v1', prefabs };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  a.download = 'whiskeytunnels-prefabs.json';
  a.click();
};
$('pfImport').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const src = j && j.prefabs && typeof j.prefabs === 'object' ? j.prefabs : j;
    if (!src || typeof src !== 'object') throw 0;
    Object.assign(prefabs, src);
    curPrefab = Object.keys(prefabs)[0] || '';
    curBoxIdx = 0;
    pfMark();
    prefabUI();
  } catch (err) {
    alert('That file is not a valid prefabs JSON.');
  }
  e.target.value = '';
};
$('pfReset').onclick = () => {
  if (!confirm('Reset every prefab back to the defaults?')) return;
  localStorage.removeItem(WT_PREFABS_KEY);
  prefabs = WT_loadPrefabs();
  curPrefab = Object.keys(prefabs)[0] || '';
  curBoxIdx = 0;
  pfStatus(false);
  prefabUI();
};
$('save').addEventListener('click', () => {
  localStorage.setItem(WT_PREFABS_KEY, JSON.stringify(prefabs));
  pfStatus(false);
});
pfStatus(false);
