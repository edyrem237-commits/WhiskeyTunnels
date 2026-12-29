// Editor: what every tab shares (saving, messages, the game's own drawing), the Stats tab and the Gallery.
const DEF = WT_DEFAULTS;
/** @type {any} the editor walks the data generically, so it is not typed field by field */
let data = WT_copy(WT_load()); // a copy, or edits would reach into the defaults
/** @type {(id: string) => any} */
const $ = id => document.getElementById(id);
const label = k => k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
/** @returns {any} an element with properties and children set */
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
/** A short message at the bottom of the page. `bad` ones stay until they are clicked. */
function toast(text, bad = false) {
  const t = el('div', { className: 'toast' + (bad ? ' bad' : ''), textContent: text, onclick: () => t.remove() });
  t.setAttribute('role', bad ? 'alert' : 'status');
  $('toasts').append(t);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  if (!bad) setTimeout(() => t.remove(), 4000);
}
const readUrl = f =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error);
    r.readAsDataURL(f);
  });
function downloadJSON(name, value) {
  const a = el('a', { download: name });
  a.href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 1)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- saving ----------
// Every tab hands in how to store its work. One Save stores them all, and closing the page with unsaved work asks first.
/** @type {Record<string, { store(): void, dirty: boolean }>} */
const savers = {};
function registerSaver(tab, store) {
  savers[tab] = { store, dirty: false };
}
function setTabDirty(tab, d) {
  if (savers[tab]) savers[tab].dirty = d;
  showStatus();
}
const unsaved = () => Object.keys(savers).filter(t => savers[t].dirty);
function showStatus() {
  const n = unsaved();
  $('status').textContent = n.length ? 'Unsaved changes' : 'All changes saved';
  $('status').className = n.length ? 'dirty' : '';
  for (const b of document.querySelectorAll('nav button[data-tab]'))
    b.classList.toggle('dirty', n.includes(/** @type {HTMLElement} */ (b).dataset.tab));
}
/** Keep `value` in this browser, or forget the key when there is nothing to keep. */
function keep(key, value) {
  if (value === undefined || value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
}
function saveAll() {
  let ok = true;
  for (const tab of unsaved())
    try {
      savers[tab].store();
      savers[tab].dirty = false;
    } catch (e) {
      ok = false;
      toast('Could not save ' + tab + ': this browser is out of space. Press Export to keep your work.', true);
    }
  showStatus();
  return ok;
}
addEventListener('beforeunload', e => {
  if (!unsaved().length) return;
  e.preventDefault();
  e.returnValue = true;
});

// ---------- the game's own drawing ----------
// A lazy same-origin frame loads the game's code without starting its loop. The editor draws with it into its canvases.
let characterFrame, studioReady;
/** The game's characterStudio (js/24-characters.js), loaded on first use. */
function withStudio() {
  if (studioReady) return studioReady;
  characterFrame = el('iframe', { hidden: true, src: 'index.html?characterPreview=1' });
  document.body.append(characterFrame);
  studioReady = new Promise((ok, no) => {
    let attempts = 0;
    const timer = setInterval(() => {
      // __game is set by 17-menu.js, after all the art scripts: the studio alone can appear while they still load
      const view = /** @type {any} */ (characterFrame.contentWindow);
      if (view.__game && view.characterStudio) {
        clearInterval(timer);
        ok(view.characterStudio);
      } else if (++attempts > 400) {
        clearInterval(timer);
        characterFrame.remove();
        studioReady = null;
        no(new Error('The game preview did not load. Reopen this tab to try again.'));
      }
    }, 75);
  });
  return studioReady;
}

// ---------- stats ----------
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
  sword: 'Melee',
  musketLoad: 'Musket reload',
  sprint: 'Sprint',
  crouch: 'Crouch',
  water: 'Water',
  spells: 'Spells',
  glyphs: 'Glyphs',
  clerical: 'Clerical magic',
  enemies: 'Enemy',
  levels: 'Levels',
  floors: 'Floors',
  dungeon: 'Dungeons',
  scaling: 'Number curve',
  waves: 'Zombie waves',
  resources: 'Resources',
  trees: 'Tree',
  plants: 'Plant',
  build: 'Fortification',
};
function setDirty(d) {
  setTabDirty('stats', d);
}
const at = (o, path) => path.reduce((v, k) => v[k], o);
const schemaAt = path => path.reduce((s, k) => (s && s.properties ? s.properties[k] : null), WT_SCHEMA);
/** One value as a labelled box. A value that doesn't fit is marked and not taken; leaving the box puts the last good one back. */
function field(path) {
  const def = at(DEF, path),
    val = at(data, path),
    s = schemaAt(path) || {},
    list = Array.isArray(def),
    kind = typeof def;
  const row = el('label', { className: 'f' }),
    name = el('span', { textContent: label(path[path.length - 1]) }),
    inp = el('input');
  row.title = (s.description ? s.description + '\n' : '') + 'Game value: ' + (list ? JSON.stringify(def) : def);
  inp.type =
    kind === 'boolean'
      ? 'checkbox'
      : /^#[0-9a-f]{6}$/i.test(String(def))
        ? 'color'
        : kind === 'number'
          ? 'number'
          : 'text';
  if (inp.type === 'number') {
    inp.step = 'any';
    if (s.minimum !== undefined) inp.min = s.minimum;
    if (s.maximum !== undefined) inp.max = s.maximum;
  }
  const show = v => {
    if (inp.type === 'checkbox') inp.checked = v;
    else inp.value = list ? JSON.stringify(v) : v;
  };
  const mark = () => row.classList.toggle('changed', !WT_same(at(data, path), def));
  show(val);
  mark();
  if (list || (inp.type === 'text' && String(def).length > 30)) row.classList.add('wide');
  inp.oninput = () => {
    let v;
    if (inp.type === 'checkbox') v = inp.checked;
    else if (inp.type === 'number') v = inp.value === '' ? NaN : +inp.value;
    else if (list)
      try {
        v = JSON.parse(inp.value);
      } catch {
        v = null;
      }
    else v = inp.value;
    const bad = (list && def.length && !v?.length) || WT_checkSchema(v, s, '', []).length > 0;
    row.classList.toggle('bad', bad);
    if (bad) return;
    at(data, path.slice(0, -1))[path[path.length - 1]] = v;
    mark();
    setDirty(true);
  };
  inp.onblur = () => {
    if (!row.classList.contains('bad')) return;
    row.classList.remove('bad');
    show(at(data, path));
    toast(label(path[path.length - 1]) + ': that value does not fit, so the last good one stays.');
  };
  row.append(name, inp);
  return row;
}
/** Every value under a path; values in groups get their group's name in front. */
function fields(g, path) {
  const d = at(DEF, path);
  for (const k of Object.keys(d)) {
    const p = [...path, k];
    if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) {
      g.append(el('h3', { textContent: label(k) }));
      fields(g, p);
    } else g.append(field(p));
  }
}
let statsFilter = 'all',
  statsFind = '';
const isWeapon = (key, sub) => key === 'items' && sub && DEF.items[sub].type === 'weapon';
const isArmor = (key, sub) => key === 'items' && sub && DEF.items[sub].type === 'armor';
function showEntry(key, sub) {
  if (statsFilter === 'changed') return true;
  if (statsFilter === 'all') return true;
  if (statsFilter === 'weapons') return isWeapon(key, sub);
  if (statsFilter === 'armor') return isArmor(key, sub);
  if (statsFilter.startsWith('w:')) return isWeapon(key, sub) && DEF.items[sub].weaponClass === statsFilter.slice(2);
  if (statsFilter === 'spells') return ['spells', 'clerical', 'glyphs'].includes(key);
  if (['classes', 'enemies', 'waves', 'build'].includes(statsFilter)) return key === statsFilter;
  return (
    !['classes', 'spells', 'clerical', 'glyphs', 'enemies', 'waves', 'build'].includes(key) &&
    !isWeapon(key, sub) &&
    !isArmor(key, sub)
  );
}
function build() {
  const forms = $('forms');
  const filters = [
    ['all', 'All'],
    ['changed', 'Changed'],
    ['classes', 'Classes'],
    ['weapons', 'All weapons'],
    ['armor', 'All clothing'],
    ...Object.keys(DEF.classes).map(cid => ['w:' + cid, DEF.classes[cid].name + ' weapons']),
    ['spells', 'Spells'],
    ['enemies', 'Enemies'],
    ['waves', 'Zombie waves'],
    ['build', 'Building'],
    ['other', 'Everything else'],
  ];
  const bar = el('div', { className: 'mbar chips' });
  for (const [id, text] of filters)
    bar.append(
      el('button', {
        type: 'button',
        textContent: text,
        className: statsFilter === id ? 'on' : '',
        onclick: () => {
          statsFilter = id;
          build();
        },
      })
    );
  forms.replaceChildren(bar);
  const words = statsFind.toLowerCase().split(/\s+/).filter(Boolean);
  const sec = (title, paths, note) => {
    const g = el('div', { className: 'grid' });
    for (const p of paths)
      if (at(DEF, p) && typeof at(DEF, p) === 'object' && !Array.isArray(at(DEF, p))) fields(g, p);
      else g.append(field(p));
    if (statsFilter === 'changed') for (const f of g.querySelectorAll('.f:not(.changed)')) f.remove();
    // every word has to be in the title or in the value's name
    const left = words.filter(w => !title.toLowerCase().includes(w));
    if (left.length)
      for (const f of g.querySelectorAll('.f')) {
        const t = f.querySelector('span').textContent.toLowerCase();
        if (!left.every(w => t.includes(w))) f.remove();
      }
    if (words.length || statsFilter === 'changed')
      for (const h of g.querySelectorAll('h3')) if (!h.nextElementSibling?.classList.contains('f')) h.remove();
    if (!g.children.length) return;
    if (note) g.prepend(note);
    forms.append(el('section', {}, el('h2', { textContent: title }), g));
  };
  const plain = v => !v || typeof v !== 'object' || Array.isArray(v);
  for (const key of Object.keys(DEF)) {
    const d = DEF[key],
      t = TITLES[key] || label(key);
    const own = Object.keys(d).filter(k => plain(d[k]));
    if (own.length && showEntry(key, null)) sec(t, own.map(k => [key, k])); // prettier-ignore
    for (const sub of Object.keys(d).filter(k => !plain(d[k]))) {
      // the choreography is edited on the Animations tab
      if (!showEntry(key, sub) || (key === 'sword' && (sub === 'styles' || sub === 'guard'))) continue;
      const e = data[key][sub],
        name = e.name || label(sub);
      sec(
        isWeapon(key, sub) && e.weaponClass
          ? 'Weapon [' + label(e.weaponClass) + ' · T' + (e.tier || 1) + ']: ' + name
          : t + ': ' + name,
        [[key, sub]]
      );
    }
  }
  if (forms.children.length < 2)
    forms.append(
      el('p', {
        className: 'empty',
        textContent: words.length ? 'Nothing matches "' + statsFind + '".' : 'You have not changed any stats.',
      })
    );
}
let findTimer = 0;
$('statFind').oninput = () => {
  clearTimeout(findTimer);
  findTimer = setTimeout(() => {
    statsFind = $('statFind').value;
    build();
  }, 150);
};
/** Open the Stats tab on one thing. */
function findStat(text) {
  statsFilter = 'all';
  statsFind = $('statFind').value = text;
  build();
  openTab(location.hash.slice(1) || 'stats');
}
registerSaver('stats', () => keep(WT_KEY, WT_savedData(data)));

// ---------- gallery ----------
async function galleryUI() {
  const box = $('galleryCards');
  if (box.children.length) return;
  let studio;
  try {
    studio = await withStudio();
  } catch (e) {
    return toast(e.message, true);
  }
  if (box.children.length) return;
  const group = (title, entries, sub, draw) => {
    const g = el('div', { className: 'assets' });
    for (const [id, v] of entries) {
      const cv = el('canvas', { width: 320, height: 240 });
      const card = el('button', { className: 'card', title: 'Open its stats', onclick: () => findStat(v.name) });
      card.append(cv, el('b', { textContent: v.name }), el('small', { textContent: sub(v) }));
      g.append(card);
      draw(cv, id);
    }
    box.append(el('section', {}, el('h2', { textContent: title }), g));
  };
  const person = (cv, cid) =>
    studio.draw(
      cv,
      { dir: 2, cid, action: 'idle', expression: 'auto', zoom: 'sheet', primary: startWeapon(cid), hair: 'f_bob', color: 'auburn' }, // prettier-ignore
      1
    );
  const paint = () => {
    box.replaceChildren();
    group('Classes', Object.entries(data.classes), c => c.hp + ' health · ' + c.stamina + ' stamina', person);
    group('Enemies', Object.entries(data.enemies), e => e.hp + ' health · ' + e.damage + ' damage', (cv, id) => studio.picture(cv, 'enemy', id)); // prettier-ignore
    group('Items', Object.entries(data.items), i => i.type + ' · ' + i.w + ' × ' + i.h + (i.damage ? ' · ' + i.damage + ' damage' : ''), (cv, id) => studio.picture(cv, 'item', id)); // prettier-ignore
  };
  paint();
  // class portraits load their pictures late
  studio.dolls.afterImages(paint);
}
/** The first weapon a class starts with. */
const startWeapon = cid =>
  WT_splitList(data.classes[cid].items)
    .map(([id]) => id)
    .find(id => data.items[id]?.type === 'weapon') || '';

$('save').onclick = saveAll;
$('reset').onclick = () => {
  if (!confirm('Put every stat, combo and guard pose back to the game’s values? Ctrl+Z brings them back.')) return;
  data = WT_copy(DEF);
  build();
  animUI();
  setDirty(true);
};
/** Tabs that draw themselves when they are opened. */
const TAB_UI = {
  maps: () => drawMap(),
  prefabs: () => prefabUI(),
  anims: () => animUI(),
  characters: () => characterUI(),
  gallery: () => galleryUI(),
  changes: () => changesUI(),
  cutscenes: () => cutUI(),
};
function openTab(tab) {
  if (!$(tab) || !document.querySelector('nav button[data-tab="' + tab + '"]')) tab = 'stats';
  for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button[data-tab]'))) {
    b.classList.toggle('on', b.dataset.tab === tab);
    b.setAttribute('aria-current', String(b.dataset.tab === tab));
    $(b.dataset.tab).hidden = b.dataset.tab !== tab;
  }
  history.replaceState(null, '', '#' + tab);
  TAB_UI[tab]?.();
}
for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('nav button[data-tab]')))
  b.onclick = () => openTab(b.dataset.tab);
addEventListener('hashchange', () => openTab(location.hash.slice(1)));
build();
