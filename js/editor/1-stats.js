// Editor: stats, assets, raw data tabs, save/export/import of the game data (data/defaults.json plus overrides).
const DEF = WT_DEFAULTS;
/** @type {any} the editor walks the data generically, so it is not typed field by field */
let data = WT_load();
/** @type {(id: string) => any} */
const $ = id => document.getElementById(id);
const label = k => k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
const TITLES = {
  props: 'Container',
  loot: 'Loot',
  trade: 'Coins and traders',
  controls: 'Controls',
  classes: 'Class',
  items: 'Item',
  unarmed: 'Unarmed',
  inventory: 'Inventory grid',
  vision: 'Vision',
  sword: 'Swords',
  spells: 'Spells',
  glyphs: 'Glyphs',
  clerical: 'Clerical magic',
  enemies: 'Enemy',
  floors: 'Floors',
  dungeon: 'Dungeons',
  waves: 'Zombie waves',
  resources: 'Resources',
  trees: 'Tree',
  plants: 'Plant',
  build: 'Fortification',
};

function setDirty(d) {
  $('status').textContent = d ? 'Unsaved changes' : 'Saved';
  $('status').className = d ? 'dirty' : '';
}
function field(path, val, def) {
  const row = document.createElement('label');
  row.className = 'f' + (val !== def ? ' changed' : '');
  const name = document.createElement('span');
  name.textContent = label(path[path.length - 1]);
  const inp = document.createElement('input');
  const isColor = typeof def === 'string' && def[0] === '#';
  inp.type = typeof def === 'boolean' ? 'checkbox' : isColor ? 'color' : typeof def === 'number' ? 'number' : 'text';
  if (inp.type === 'number') inp.step = Number.isInteger(def) ? '1' : '0.01';
  if (inp.type === 'checkbox') inp.checked = val;
  else inp.value = val;
  if (inp.type === 'text' && String(def).length > 30) {
    row.classList.add('wide');
    inp.className = 'long';
  }
  inp.oninput = () => {
    let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? parseFloat(inp.value) : inp.value;
    if (inp.type === 'number' && !isFinite(+v)) return;
    let o = data;
    for (const k of path.slice(0, -1)) o = o[k];
    o[path[path.length - 1]] = v;
    row.classList.toggle('changed', v !== def);
    setDirty(true);
    if (path[path.length - 1] === 'name') build();
    else refresh();
  };
  row.append(name, inp);
  return row;
}
let statsFilter = 'all';
function build() {
  const forms = $('forms');
  forms.innerHTML = '';
  // Filter bar so the designer can jump straight to any class's 10 weapons or other stat sections
  const bar = document.createElement('div');
  bar.className = 'mbar';
  bar.style.marginBottom = '12px';
  const filters = [
    ['all', 'All'],
    ['weapons', 'All weapons'],
    ...Object.keys(DEF.classes).map(cid => ['w:' + cid, (data.classes[cid].name || label(cid)) + ' weapons']),
    ['spells', 'Spells'],
    ['classes', 'Classes'],
    ['other', 'Other'],
  ];
  for (const [id, text] of filters) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (statsFilter === id) b.className = 'go';
    b.onclick = () => {
      statsFilter = id;
      build();
    };
    bar.append(b);
  }
  forms.append(bar);
  const sec = (title, fill) => {
    const s = document.createElement('section');
    s.innerHTML = '<h2></h2>';
    s.firstChild.textContent = title;
    const g = document.createElement('div');
    g.className = 'grid';
    fill(g);
    s.append(g);
    forms.append(s);
  };
  const showEntry = (key, sub) => {
    if (statsFilter === 'all') return true;
    if (statsFilter === 'weapons') return key === 'items' && sub && DEF.items[sub].type === 'weapon';
    if (statsFilter.startsWith('w:')) {
      const cid = statsFilter.slice(2);
      return key === 'items' && sub && DEF.items[sub].type === 'weapon' && DEF.items[sub].weaponClass === cid;
    }
    if (statsFilter === 'spells') return key === 'spells' || key === 'clerical' || key === 'glyphs';
    if (statsFilter === 'classes') return key === 'classes';
    return (
      key !== 'classes' &&
      key !== 'spells' &&
      key !== 'clerical' &&
      key !== 'glyphs' &&
      !(key === 'items' && sub && DEF.items[sub].type === 'weapon')
    );
  };
  for (const key of Object.keys(DEF)) {
    const d = DEF[key],
      t = TITLES[key] || label(key);
    const scalars = Object.keys(d).filter(k => typeof d[k] !== 'object');
    if (scalars.length && showEntry(key, null))
      sec(t, g => {
        for (const f of scalars) g.append(field([key, f], data[key][f], d[f]));
      });
    for (const sub of Object.keys(d).filter(k => typeof d[k] === 'object')) {
      if (!showEntry(key, sub)) continue;
      const entry = data[key][sub];
      const heading =
        key === 'items' && entry.type === 'weapon' && entry.weaponClass
          ? 'Weapon [' + label(entry.weaponClass) + ' · T' + (entry.tier || 1) + ']: ' + (entry.name || label(sub))
          : t + ': ' + (entry.name || label(sub));
      sec(heading, g => {
        for (const f of Object.keys(d[sub])) g.append(field([key, sub, f], data[key][sub][f], d[sub][f]));
      });
    }
  }
  refresh();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.min(255, (n >> 16) * f) | 0},${Math.min(255, ((n >> 8) & 255) * f) | 0},${Math.min(255, (n & 255) * f) | 0})`;
}
function block(c, cx, cy, w, h, col) {
  // iso prism placeholder
  const hw = w,
    hh = w / 2;
  const P = (pts, f) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
    c.closePath();
    c.fillStyle = f;
    c.fill();
  };
  P(
    [
      [cx - hw, cy],
      [cx, cy + hh],
      [cx, cy + hh - h],
      [cx - hw, cy - h],
    ],
    shade(col, 0.6)
  );
  P(
    [
      [cx + hw, cy],
      [cx, cy + hh],
      [cx, cy + hh - h],
      [cx + hw, cy - h],
    ],
    shade(col, 0.8)
  );
  P(
    [
      [cx, cy - hh - h],
      [cx + hw, cy - h],
      [cx, cy + hh - h],
      [cx - hw, cy - h],
    ],
    shade(col, 1.15)
  );
}
function prep(cv) {
  const c = cv.getContext('2d'),
    W = (cv.width = Math.max(200, cv.clientWidth) * 2),
    H = (cv.height = 240);
  c.scale(2, 2);
  c.fillStyle = '#2b2825';
  c.fillRect(0, 0, W, H);
  return [c, W / 2, H / 2];
}
function drawUnit(cv, col, size, tall, head) {
  const [c, w, h] = prep(cv);
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.beginPath();
  c.moveTo(w / 2 - size * 60, h - 30);
  c.lineTo(w / 2, h - 30 + size * 30);
  c.lineTo(w / 2 + size * 60, h - 30);
  c.lineTo(w / 2, h - 30 - size * 30);
  c.fill();
  block(c, w / 2, h - 30, size * 48, tall, col);
  if (head) block(c, w / 2, h - 30 - tall, size * 30, 12, '#e9e4d4');
}
function drawEnemy(cv, e) {
  drawUnit(cv, e.color, e.size, e.size > 0.4 ? 50 : 38, false);
}
function drawGlyph(cv, kind) {
  const [c, w, h] = prep(cv);
  c.strokeStyle = kind === 'Dark' ? '#e14b4b' : '#5fd3c0';
  c.lineWidth = 4;
  c.lineJoin = 'miter';
  c.beginPath();
  const cx = w / 2,
    cy = h / 2;
  if (kind === 'Light') {
    c.moveTo(cx - 40, cy + 30);
    c.lineTo(cx, cy - 40);
    c.lineTo(cx + 40, cy + 30);
    c.closePath();
    c.moveTo(cx + 38, cy);
    c.arc(cx, cy, 38, 0, 7);
  }
  if (kind === 'Dark') {
    c.moveTo(cx - 60, cy - 20);
    c.lineTo(cx - 25, cy + 25);
    c.lineTo(cx + 5, cy - 25);
    c.lineTo(cx + 35, cy + 25);
    c.lineTo(cx + 60, cy - 20);
  }
  c.stroke();
  if (kind === 'Burst')
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 4) / 5;
      c.fillStyle = '#f3c76a';
      c.fillRect(cx + Math.cos(a) * 40 - 7, cy + Math.sin(a) * 40 - 7, 14, 14);
      c.fillStyle = '#000';
      c.font = 'bold 11px monospace';
      c.fillText(i + 1, cx + Math.cos(a) * 40 - 3, cy + Math.sin(a) * 40 + 4);
    }
}
function cards(el, items) {
  el.innerHTML = '';
  for (const [title, sub, draw] of items) {
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = '<canvas></canvas><div><b></b><small></small></div>';
    d.querySelector('b').textContent = title;
    d.querySelector('small').textContent = sub;
    el.append(d);
    draw(d.querySelector('canvas'));
  }
}
function refresh() {
  $('raw').textContent = JSON.stringify(data, null, 2);
  if ($('assets').hidden) return;
  cards(
    $('classCards'),
    Object.entries(data.classes).map(([k, c]) => [
      c.name,
      `id ${k} · hp ${c.hp} · st ${c.stamina} · mp ${c.mana} · ink ${c.ink} · ` +
        ['sword', 'spells', 'glyphs', 'clerical'].filter(x => c[x]).join(', ') +
        ` · starts: ${c.items}`,
      cv => drawUnit(cv, c.color, 0.3, 30, true),
    ])
  );
  cards(
    $('propCards'),
    Object.entries(data.props).map(([k, p]) => [
      p.name,
      `id ${k} · grid ${p.w}x${p.h} · ${p.lootRolls} loot rolls`,
      cv => {
        const [c, w, h] = prep(cv);
        block(c, w / 2, h - 34, 34, k === 'barrel' ? 44 : k === 'crate' ? 36 : 24, p.color);
      },
    ])
  );
  cards(
    $('itemCards'),
    Object.entries(data.items).map(([k, it]) => [
      it.name,
      `id ${k} · ${it.type} · grid ${it.w}x${it.h}` +
        (it.damage ? ` · dmg ${it.damage}` : '') +
        (it.heal ? ` · heals ${it.heal}` : '') +
        (it.armor ? ` · armour ${it.armor}` : ''),
      cv => {
        const [c, w, h] = prep(cv);
        const S = Math.min(16, 100 / Math.max(it.w, it.h));
        const x0 = w / 2 - (it.w * S) / 2,
          y0 = h / 2 - (it.h * S) / 2;
        c.fillStyle = shade(it.color, 0.45);
        c.fillRect(x0, y0, it.w * S, it.h * S);
        c.strokeStyle = it.color;
        c.lineWidth = 2;
        c.strokeRect(x0, y0, it.w * S, it.h * S);
        c.strokeStyle = 'rgba(0,0,0,.5)';
        c.lineWidth = 1;
        for (let i = 1; i < it.w; i++) {
          c.beginPath();
          c.moveTo(x0 + i * S, y0);
          c.lineTo(x0 + i * S, y0 + it.h * S);
          c.stroke();
        }
        for (let j = 1; j < it.h; j++) {
          c.beginPath();
          c.moveTo(x0, y0 + j * S);
          c.lineTo(x0 + it.w * S, y0 + j * S);
          c.stroke();
        }
      },
    ])
  );
  cards(
    $('enemyCards'),
    Object.entries(data.enemies).map(([k, e]) => [
      e.name,
      `id ${k} · hp ${e.hp} · dmg ${e.damage} · reach ${e.reach}` + (e.undead ? ' · undead' : ''),
      cv => drawEnemy(cv, e),
    ])
  );
  cards(
    $('buildCards'),
    ['wall', 'gate', 'barricade', 'spikes', 'platform', 'steps']
      .flatMap(k => {
        const d = data.build[k];
        return ['wood', 'iron'].map(m => [
          d.name + ' (' + m + ')',
          `id ${k} · cost ${d.woodCost} wood${m === 'iron' ? ', ' + d.ironCost + ' iron' : ''} · hp ${d[m + 'Hp']}` +
            (d.blocksParty ? '' : ' · party passes') +
            (d.blocksShots ? ' · stops shots' : ''),
          cv => {
            const [c, w, h] = prep(cv);
            block(c, w / 2, h - 30, 18 + d.thickness * 52, d.height * 1.4, m === 'iron' ? '#8fa3b8' : '#8a6a3a');
          },
        ]);
      })
      .concat([
        (d => [
          d.name,
          `id ballista · cost ${d.woodCost} wood, ${d.ironCost} iron, ${d.manaCost} party mana · hp ${d.hp} · range ${d.range} · dmg ${d.damage} every ${d.reload}s · pierces ${d.pierce}`,
          cv => {
            const [c, w, h] = prep(cv);
            block(c, w / 2, h - 30, 40, 14, '#5e5850');
            block(c, w / 2, h - 44, 6, 20, '#8fa3b8');
            c.strokeStyle = d.color;
            c.lineWidth = 4;
            c.beginPath();
            c.moveTo(w / 2 - 36, h - 80);
            c.lineTo(w / 2 + 6, h - 66);
            c.lineTo(w / 2 - 36, h - 52);
            c.stroke();
            c.strokeStyle = '#7a5530';
            c.beginPath();
            c.moveTo(w / 2 - 30, h - 66);
            c.lineTo(w / 2 + 34, h - 66);
            c.stroke();
          },
        ])(data.build.ballista),
      ])
  );
  cards($('glyphCards'), [
    ['Light', 'Closed shape, hold G and draw', cv => drawGlyph(cv, 'Light')],
    ['Dark', 'Open stroke, hold G and draw', cv => drawGlyph(cv, 'Dark')],
    ['Burst', 'F, then click points 1-5 in rhythm', cv => drawGlyph(cv, 'Burst')],
  ]);
}
$('save').onclick = () => {
  localStorage.setItem(WT_KEY, JSON.stringify(data));
  setDirty(false);
};
$('play').onclick = e => {
  if ($('status').className === 'dirty' && !confirm('Play without saving your changes?')) e.preventDefault();
};
$('reset').onclick = () => {
  if (!confirm('Reset every value to the defaults?')) return;
  localStorage.removeItem(WT_KEY);
  data = WT_load();
  build();
  setDirty(false);
};
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'whiskeytunnels-data.json';
  a.click();
};
$('import').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    data = WT_merge(DEF, JSON.parse(await f.text()));
    build();
    setDirty(true);
  } catch (err) {
    alert('That file is not valid JSON.');
  }
  e.target.value = '';
};
/** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button')).forEach(
  b =>
    (b.onclick = () => {
      document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
      for (const t of ['stats', 'assets', 'skills', 'maps', 'prefabs', 'characters', 'anims', 'sounds', 'json'])
        $(t).hidden = t !== b.dataset.tab;
      refresh();
      if (b.dataset.tab === 'maps') drawMap();
      if (b.dataset.tab === 'prefabs' && typeof prefabUI === 'function') prefabUI();
      if (b.dataset.tab === 'anims') animUI();
      if (b.dataset.tab === 'characters') characterUI();
    })
);
build();
