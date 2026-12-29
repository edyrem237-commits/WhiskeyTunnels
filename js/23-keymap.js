// Keyboard map: every binding drawn on a keyboard and mouse layout, with search, click-to-rebind,
// undo/redo (Ctrl+Z / Ctrl+Y), save/discard and keybind presets. Opened with K in a run or from Settings.
// Edits go to a draft copy of the keys; nothing changes in play until Save (Ctrl+S).
/** @type {[string, string, string, string[]][]} */
const KM_CATS = [
  ['movement', 'Movement', '#7f9fb5', ['up', 'down', 'left', 'right', 'sprint', 'slide', 'jump', 'facingMode']],
  [
    'combat',
    'Combat',
    '#b0544c',
    ['block', 'mainWeapon', 'secondaryWeapon', 'reloadA', 'reloadB', 'dumpCharge', 'bayonet'],
  ],
  ['magic', 'Class', '#5f9d92', ['ability', 'execution', 'ultimate']],
  ['items', 'Items', '#c29a4f', ['torch', 'light', 'healing', 'bandage', 'interact', 'inventory']],
  ['build', 'Build and waves', '#879a5a', ['build', 'buildMaterial', 'rotate', 'plant', 'nextWave']],
  ['party', 'Party', '#b8794a', ['switchChar', 'skills', 'quests', 'scores', 'worldMap', 'manage', 'command']],
  ['interface', 'Interface', '#cfc8b8', ['settings', 'perf', 'keyMap', 'editMode', 'saveBug']],
];
const KM_SHORT = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  interact: 'Use',
  inventory: 'Pack',
  settings: 'Menu',
  build: 'Build',
  reloadA: 'Load 1',
  reloadB: 'Load 2',
  dumpCharge: 'Dump',
  bayonet: 'Bayo',
  switchChar: 'Char',
  facingMode: 'Facing',
  block: 'Block',
  sprint: 'Sprint',
  slide: 'Crouch',
  jump: 'Jump',
  skills: 'Skills',
  quests: 'Quests',
  scores: 'Scores',
  mainWeapon: 'Wpn 1',
  secondaryWeapon: 'Wpn 2',
  torch: 'Torch',
  light: 'Light',
  healing: 'Heal',
  bandage: 'Bndg',
  ability: 'Ability',
  execution: 'Exec',
  ultimate: 'Ult',
  plant: 'Plant',
  nextWave: 'Wave',
  worldMap: 'World',
  manage: 'Village',
  command: 'Order',
  buildMaterial: 'Mat',
  rotate: 'Rot',
  perf: 'Perf',
  keyMap: 'Map',
  editMode: 'Edit',
  saveBug: 'Bug',
};
/** Built-in uses that can't be rebound, shown as context on their keys. */
const KM_FIXED = {
  mouse0: ['Attack, shoot, wind up, draw firewall'],
  mouse2: ['On a teammate, a short click: their orders'],
  wheel: ['Turn while the facing key is active'],
  1: ['Build mode: piece 1'],
  2: ['Build mode: piece 2'],
  3: ['Build mode: piece 3'],
  4: ['Build mode: piece 4'],
  5: ['Build mode: piece 5'],
  6: ['Build mode: piece 6'],
  7: ['Build mode: piece 7'],
  8: ['Build mode: piece 8'],
  r: ['Back to menu after death'],
  y: ['Dialogue: yes'],
  n: ['Dialogue: no'],
  e: ['Dialogue: next line'],
  enter: ['Dialogue: next line / confirm'],
  ' ': ['Dialogue: next line / confirm'],
  escape: ['Close dialogue and panels'],
};
/** Keys the browser or OS keeps for itself. */
const KM_RESERVED = {
  meta: 'Taken by the OS',
  contextmenu: 'Opens the browser menu',
  f5: 'Reloads the page',
  f11: 'Browser fullscreen',
  f12: 'Browser dev tools',
  h: 'Turned off as a game key',
  control: 'Turned off as a game key (Ctrl+Z, Ctrl+Y and Ctrl+S still work in this editor)',
};
// [key id (normKey value), label, width in key units]; null id = gap
/** @type {[string | null, string, number?][][]} */
const KM_ROWS = [
  [
    ['escape', 'Esc'],
    [null, '', 1],
    ['f1', 'F1'],
    ['f2', 'F2'],
    ['f3', 'F3'],
    ['f4', 'F4'],
    [null, '', 0.5],
    ['f5', 'F5'],
    ['f6', 'F6'],
    ['f7', 'F7'],
    ['f8', 'F8'],
    [null, '', 0.5],
    ['f9', 'F9'],
    ['f10', 'F10'],
    ['f11', 'F11'],
    ['f12', 'F12'],
  ],
  [
    ['`', '~'],
    ['1', '1'],
    ['2', '2'],
    ['3', '3'],
    ['4', '4'],
    ['5', '5'],
    ['6', '6'],
    ['7', '7'],
    ['8', '8'],
    ['9', '9'],
    ['0', '0'],
    ['-', '-'],
    ['=', '='],
    ['backspace', 'Backspace', 2],
  ],
  [
    ['tab', 'Tab', 1.5],
    ['q', 'Q'],
    ['w', 'W'],
    ['e', 'E'],
    ['r', 'R'],
    ['t', 'T'],
    ['y', 'Y'],
    ['u', 'U'],
    ['i', 'I'],
    ['o', 'O'],
    ['p', 'P'],
    ['[', '['],
    [']', ']'],
    ['\\', '\\', 1.5],
  ],
  [
    ['capslock', 'Caps', 1.75],
    ['a', 'A'],
    ['s', 'S'],
    ['d', 'D'],
    ['f', 'F'],
    ['g', 'G'],
    ['h', 'H'],
    ['j', 'J'],
    ['k', 'K'],
    ['l', 'L'],
    [';', ';'],
    ["'", "'"],
    ['enter', 'Enter', 2.25],
  ],
  [
    ['shift', 'Shift', 2.25],
    ['z', 'Z'],
    ['x', 'X'],
    ['c', 'C'],
    ['v', 'V'],
    ['b', 'B'],
    ['n', 'N'],
    ['m', 'M'],
    [',', ','],
    ['.', '.'],
    ['/', '/'],
    ['shift', 'Shift', 2.75],
  ],
  [
    ['control', 'Ctrl', 1.5],
    ['meta', 'Win', 1.25],
    ['alt', 'Alt', 1.25],
    [' ', 'Space', 6.25],
    ['alt', 'Alt', 1.25],
    ['contextmenu', 'Menu', 1.25],
    ['control', 'Ctrl', 1.5],
  ],
];
/** @type {[string | null, string, number?][][]} */
const KM_NAV = [
  [
    ['insert', 'Ins'],
    ['home', 'Home'],
    ['pageup', 'PgUp'],
  ],
  [
    ['delete', 'Del'],
    ['end', 'End'],
    ['pagedown', 'PgDn'],
  ],
  [[null, '', 3]],
  [
    [null, '', 1],
    ['arrowup', '↑'],
    [null, '', 1],
  ],
  [
    ['arrowleft', '←'],
    ['arrowdown', '↓'],
    ['arrowright', '→'],
  ],
];
const KM_ALL_KEYS = new Set(
  [...KM_ROWS, ...KM_NAV]
    .flat()
    .map(k => k[0])
    .filter(Boolean)
);
/** @param {Record<string,string>} map @param {Record<string,string>} swap */
const kmShift = (map, swap) => Object.fromEntries(Object.entries(map).map(([a, k]) => [a, swap[k] || k]));
/** @type {[string, () => Record<string, string>][]} */
const KM_BUILTIN = [
  ['Default', () => Object.assign({}, KB_DEFAULT)],
  [
    'ESDF (shifted right)',
    () =>
      kmShift(KB_DEFAULT, {
        w: 'e',
        a: 's',
        s: 'd',
        d: 'f',
        f: 'g',
        e: 'r',
        q: 'w',
        g: 'h',
        y: 'u',
        b: 'n',
        j: 'k',
        l: ';',
        z: 'x',
        v: 'b',
        p: '[',
        n: 'm',
        m: ',',
        t: 'y',
        x: 'v',
        r: 't',
        h: 'j',
        k: 'l',
        1: '2',
        2: '3',
        3: '4',
        4: '5',
      }),
  ],
];
const KM_PRESET_STORE = 'wt-keypresets-v1';
const km = {
  open: false,
  fromSettings: false,
  /** @type {Record<string,string>} */ draft: {},
  /** @type {Record<string,string>[]} */ undo: [],
  /** @type {Record<string,string>[]} */ redo: [],
  /** @type {string|null} */ armed: null, // action waiting for a key
  /** @type {string|null} */ pickKey: null, // key whose details are pinned
  /** @type {string|null} */ hoverKey: null,
  search: '',
  /** @type {Set<string>} */ hiddenCats: new Set(),
  msg: '',
  confirmClose: false,
  /** @type {string|null} */ modDown: null, // a lone modifier pressed while armed (assigned on release)
};
const kmEl = document.getElementById('keymap');
const kmCat = a => KM_CATS.find(c => c[3].includes(a)) || KM_CATS[KM_CATS.length - 1];
const kmName = k => (k === 'mouse2' ? 'RMB' : k === 'mouse0' ? 'LMB' : k === 'wheel' ? 'Wheel' : keyName(k));
function kmPresets() {
  try {
    const list = JSON.parse(localStorage.getItem(KM_PRESET_STORE) || '[]');
    return Array.isArray(list) ? list.filter(p => p && typeof p.name === 'string' && p.keys) : [];
  } catch (e) {
    return [];
  }
}
function kmStorePresets(list) {
  try {
    localStorage.setItem(KM_PRESET_STORE, JSON.stringify(list));
  } catch (e) {}
}
const kmDirty = () => Object.keys(KB_DEFAULT).filter(a => km.draft[a] !== KB[a]);
/** Actions bound to each key in the draft. */
function kmByKey() {
  /** @type {Record<string,string[]>} */
  const by = {};
  for (const a of Object.keys(KB_DEFAULT)) (by[km.draft[a]] ||= []).push(a);
  return by;
}
function kmPush() {
  km.undo.push(Object.assign({}, km.draft));
  if (km.undo.length > 200) km.undo.shift();
  km.redo.length = 0;
}
/** Bind action a to key k in the draft; whoever had k takes a's old key (like the Settings table). */
function kmAssign(a, k) {
  if (KM_RESERVED[k]) return (km.msg = kmName(k) + ': ' + KM_RESERVED[k] + '. Pick another key.');
  if (k === 'mouse0' || k === 'wheel') return (km.msg = kmName(k) + ' is built in and can\u2019t be rebound.');
  if (k === 'mouse2' && a !== 'block') return (km.msg = 'Right click can only hold Block / parry.');
  const old = km.draft[a];
  if (old === k) return (km.msg = KM_SHORT[a] + ' is already on ' + kmName(k) + '.');
  kmPush();
  const moved = bindKey(km.draft, a, k);
  for (const b of moved) {
    if (km.draft[b] !== 'mouse2') continue;
    const used = new Set(Object.values(km.draft));
    km.draft[b] = [...KM_ALL_KEYS].find(x => !used.has(x) && !KM_RESERVED[x] && !KM_FIXED[x]) || old;
  }
  km.pickKey = k;
  km.msg =
    KM_SHORT[a] +
    ' → ' +
    kmName(k) +
    (moved.length ? '. Swapped: ' + moved.map(b => KM_SHORT[b] + ' → ' + kmName(km.draft[b])).join(', ') : '');
}
function kmUndo() {
  if (!km.undo.length) return (km.msg = 'Nothing to undo.');
  km.redo.push(Object.assign({}, km.draft));
  km.draft = km.undo.pop();
  km.msg = 'Undone.';
}
function kmRedo() {
  if (!km.redo.length) return (km.msg = 'Nothing to redo.');
  km.undo.push(Object.assign({}, km.draft));
  km.draft = km.redo.pop();
  km.msg = 'Redone.';
}
function kmSave() {
  const n = kmDirty().length;
  Object.assign(KB, km.draft);
  saveSettings();
  if (typeof buildSettings === 'function') buildSettings();
  km.confirmClose = false;
  km.msg = n ? 'Saved ' + n + ' change' + (n > 1 ? 's' : '') + '.' : 'Nothing to save.';
}
function kmDiscard() {
  if (!kmDirty().length) return (km.msg = 'No unsaved changes.');
  kmPush();
  km.draft = Object.assign({}, KB);
  km.confirmClose = false;
  km.msg = 'Changes discarded (Ctrl+Z brings them back).';
}
/** @param {Record<string,string>} keys */
function kmLoad(name, keys) {
  kmPush();
  km.draft = Object.assign({}, KB_DEFAULT);
  for (const a of Object.keys(KB_DEFAULT))
    if (typeof keys[a] === 'string' && !KB_BLOCKED.has(keys[a])) km.draft[a] = keys[a];
  addMusketKeys(km.draft, keys);
  addQuestKey(km.draft, keys);
  addScoresKey(km.draft, keys);
  km.armed = null;
  km.msg = 'Loaded preset "' + name + '". Save to use it.';
}
/** @param {boolean} fromSettings */
function openKeyMap(fromSettings) {
  if (!settingsOpen()) openSettings(false);
  km.open = true;
  km.fromSettings = fromSettings;
  km.draft = Object.assign({}, KB);
  km.undo = [];
  km.redo = [];
  km.armed = null;
  km.pickKey = null;
  km.msg = '';
  km.confirmClose = false;
  setEl.classList.add('km-on');
  kmEl.hidden = false;
  kmRender();
  /** @type {HTMLElement} */ (kmEl.querySelector('.km-close')).focus();
}
function closeKeyMap() {
  if (kmDirty().length && !km.confirmClose) {
    km.confirmClose = true;
    km.msg = 'You have unsaved changes. Save, Discard, or press Esc / Close again to leave without saving.';
    return kmRender();
  }
  km.open = false;
  km.armed = null;
  setEl.classList.remove('km-on');
  kmEl.hidden = true;
  if (km.fromSettings) {
    buildSettings();
    document.getElementById('sKeyMap').focus();
  } else closeSettings();
}
/** @param {string} tag @param {string} [cls] @param {string} [text] */
function kmNode(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function kmMatches() {
  const words = km.search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const hit = new Set();
  for (const a of Object.keys(KB_DEFAULT)) {
    const c = kmCat(a);
    const text = [KB_LABEL[a], KM_SHORT[a], a, c[1], kmName(km.draft[a]), km.draft[a]].join(' ').toLowerCase();
    if (words.every(w => text.includes(w))) hit.add(a);
  }
  return hit;
}
function kmRender() {
  if (!km.open) return;
  const focus = document.activeElement;
  const focusCls = focus && kmEl.contains(focus) ? focus.className : null;
  const caret = focus instanceof HTMLInputElement ? focus.selectionStart : null;
  kmEl.innerHTML = '';
  const by = kmByKey();
  const hits = kmMatches();
  const dirty = new Set(kmDirty());
  const shown = a => !km.hiddenCats.has(kmCat(a)[0]) && (!hits || hits.has(a));

  // ---- left: Gothic arch with the title, save/undo controls and presets (like the Settings nav) ----
  const nav = kmNode('nav', 'arch km-arch');
  nav.setAttribute('aria-label', 'Keyboard map controls');
  const card = kmNode('div', 'km-card');
  kmEl.append(nav, card);
  nav.append(kmNode('h1', '', 'Keyboard map'));
  nav.append(
    kmNode('p', 'km-label', dirty.size ? dirty.size + ' unsaved change' + (dirty.size > 1 ? 's' : '') : 'All saved')
  );
  const btn = (label, fn, cls, title) => {
    const b = /** @type {HTMLButtonElement} */ (kmNode('button', cls || '', label));
    b.type = 'button';
    if (title) b.title = title;
    b.onclick = () => {
      fn();
      kmRender();
    };
    return b;
  };
  const saveB = btn('Save', kmSave, dirty.size ? 'on km-save' : 'km-save', 'Ctrl+S');
  const discardB = btn('Discard', kmDiscard, 'km-discard');
  discardB.disabled = !dirty.size;
  const undoB = btn('Undo', kmUndo, 'km-undo', 'Ctrl+Z');
  undoB.disabled = !km.undo.length;
  const redoB = btn('Redo', kmRedo, 'km-redo', 'Ctrl+Y');
  redoB.disabled = !km.redo.length;
  const pair = kmNode('div', 'km-pair');
  pair.append(undoB, redoB);
  nav.append(saveB, discardB, pair, btn('Close', closeKeyMap, 'km-close', 'Esc'), kmPresetPanel());

  // ---- right: charcoal card with search, map, actions and key details ----
  const searchBar = kmNode('div', 'settings-search');
  const search = /** @type {HTMLInputElement} */ (kmNode('input', 'km-search'));
  search.type = 'search';
  search.placeholder = 'Search actions or keys (press / or Ctrl+F)';
  search.setAttribute('aria-label', 'Search keybinds');
  search.value = km.search;
  search.oninput = () => {
    km.search = search.value;
    kmRender();
  };
  searchBar.append(search);
  card.append(searchBar);

  // ---- status line ----
  const status = kmNode('div', 'km-status' + (km.armed ? ' armed' : km.confirmClose ? ' warn' : ''));
  status.setAttribute('role', 'status');
  status.textContent = km.armed
    ? 'Press a key or click one on the map for "' +
      KB_LABEL[km.armed] +
      '"' +
      (km.armed === 'block' ? ' (right click works too)' : '') +
      '. Esc cancels.'
    : km.msg || 'Click an action, then press a key or click one on the map. Hover a key to see what it does.';
  card.append(status);

  // ---- legend / category filter ----
  card.append(kmNode('h2', '', 'Keyboard and mouse'));
  const legend = kmNode('div', 'km-legend');
  for (const [id, name, col] of KM_CATS) {
    const b = /** @type {HTMLButtonElement} */ (kmNode('button', 'km-cat' + (km.hiddenCats.has(id) ? ' off' : '')));
    b.type = 'button';
    b.style.setProperty('--c', col);
    b.append(kmNode('i'), name);
    b.title = 'Show or hide ' + name;
    b.setAttribute('aria-pressed', String(!km.hiddenCats.has(id)));
    b.onclick = () => {
      if (km.hiddenCats.has(id)) km.hiddenCats.delete(id);
      else km.hiddenCats.add(id);
      kmRender();
    };
    legend.append(b);
  }
  const fixedL = kmNode('span', 'km-cat fixed');
  fixedL.append(kmNode('i', '', '◆'), 'Built-in use (fixed)');
  const chgL = kmNode('span', 'km-cat changed');
  chgL.append(kmNode('i'), 'Unsaved change');
  legend.append(fixedL, chgL);
  card.append(legend);

  // ---- keyboard + mouse ----
  const board = kmNode('div', 'km-board');
  const keyCap = (id, label, w) => {
    if (!id) {
      const g = kmNode('div', 'km-gap');
      g.style.setProperty('--w', String(w || 1));
      return g;
    }
    const acts = by[id] || [];
    const vis = acts.filter(shown);
    const k = /** @type {HTMLButtonElement} */ (kmNode('button', 'km-key'));
    k.type = 'button';
    k.dataset.key = id;
    k.style.setProperty('--w', String(w || 1));
    if (KM_RESERVED[id]) k.classList.add('reserved');
    if (!acts.length) k.classList.add('free');
    const kmClash = acts.length > 1 && new Set(acts.map(kbCtx)).size < acts.length;
    if (kmClash) k.classList.add('clash');
    if (hits && vis.length) k.classList.add('hit');
    if (hits && !vis.length) k.classList.add('dim');
    if (acts.some(a => dirty.has(a))) k.classList.add('changed');
    if (km.pickKey === id) k.classList.add('picked');
    if (km.armed && km.draft[km.armed] === id) k.classList.add('current');
    if (vis.length) k.style.setProperty('--c', kmCat(vis[0])[2]);
    k.append(kmNode('b', '', label));
    for (const a of vis) {
      const chip = kmNode('span', 'km-chip', KM_SHORT[a]);
      chip.style.setProperty('--c', kmCat(a)[2]);
      k.append(chip);
    }
    if (KM_FIXED[id]) k.append(kmNode('em', '', '◆'));
    k.title = [
      kmName(id),
      ...acts.map(a => KB_LABEL[a]),
      ...(KM_FIXED[id] || []).map(f => '◆ ' + f),
      KM_RESERVED[id] || '',
    ]
      .filter(Boolean)
      .join('\n');
    k.onmouseenter = () => {
      km.hoverKey = id;
      kmInfo();
    };
    k.onmouseleave = () => {
      km.hoverKey = null;
      kmInfo();
    };
    k.onclick = () => {
      if (km.armed && km.draft[km.armed] === id) km.armed = null;
      else if (km.armed) {
        kmAssign(km.armed, id);
        km.armed = null;
      } else {
        km.pickKey = km.pickKey === id ? null : id;
        if (km.pickKey && acts.length === 1) km.armed = acts[0];
      }
      kmRender();
    };
    return k;
  };
  const rowsEl = (rows, cls) => {
    const wrap = kmNode('div', cls);
    for (const r of rows) {
      const row = kmNode('div', 'km-row');
      for (const [id, label, w] of r) row.append(keyCap(id, label, w));
      wrap.append(row);
    }
    return wrap;
  };
  board.append(rowsEl(KM_ROWS, 'km-main'), rowsEl([[[null, '', 3]], ...KM_NAV], 'km-nav'));
  const mouse = kmNode('div', 'km-mouse');
  const mtop = kmNode('div', 'km-mtop');
  mtop.append(keyCap('mouse0', 'LMB', 1.4), keyCap('wheel', 'Wheel', 0.9), keyCap('mouse2', 'RMB', 1.4));
  mouse.append(mtop, kmNode('div', 'km-mbody', 'Mouse'));
  board.append(mouse);
  card.append(board);

  // ---- bottom: actions list, key details, presets ----
  const bottom = kmNode('div', 'km-bottom');
  card.append(kmNode('h2', '', 'Actions'));
  const list = kmNode('div', 'km-list');
  for (const [id, name, col, acts] of KM_CATS) {
    if (km.hiddenCats.has(id)) continue;
    const vis = acts.filter(shown);
    if (!vis.length) continue;
    const g = kmNode('section');
    g.style.setProperty('--c', col);
    g.append(kmNode('h3', 'km-label', name));
    for (const a of vis) {
      const r = /** @type {HTMLButtonElement} */ (
        kmNode('button', 'km-act' + (km.armed === a ? ' armed' : '') + (dirty.has(a) ? ' changed' : ''))
      );
      r.type = 'button';
      r.dataset.action = a;
      r.append(kmNode('span', '', KB_LABEL[a]), kmNode('kbd', '', kmName(km.draft[a])));
      r.onclick = () => {
        km.armed = km.armed === a ? null : a;
        km.pickKey = km.draft[a];
        kmRender();
      };
      g.append(r);
    }
    list.append(g);
  }
  if (!list.childElementCount)
    list.append(kmNode('p', 'km-empty', 'No actions match. Clear the search or show more categories.'));
  const side = kmNode('div', 'km-side');
  side.append(kmNode('div', 'km-info'));
  bottom.append(list, side);
  card.append(bottom);
  kmInfo();
  if (focusCls) {
    const again = /** @type {HTMLElement} */ (kmEl.getElementsByClassName(focusCls.split(' ')[0])[0]);
    if (again) {
      again.focus();
      if (again instanceof HTMLInputElement && caret != null) again.setSelectionRange(caret, caret);
    }
  }
}
function kmInfo() {
  const box = kmEl.querySelector('.km-info');
  if (!box) return;
  box.innerHTML = '';
  const id = km.hoverKey || km.pickKey;
  if (!id) {
    box.append(kmNode('h3', '', 'Key details'), kmNode('p', '', 'Hover or click a key to see everything it does.'));
    return;
  }
  const acts = kmByKey()[id] || [];
  box.append(kmNode('h3', '', kmName(id)));
  if (KM_RESERVED[id]) box.append(kmNode('p', 'km-warn', KM_RESERVED[id] + '. It can\u2019t be bound.'));
  if (!acts.length && !KM_RESERVED[id])
    box.append(kmNode('p', '', 'Free key. Pick an action, then click this key to bind it.'));
  for (const a of acts) {
    const r = /** @type {HTMLButtonElement} */ (kmNode('button', 'km-act' + (km.armed === a ? ' armed' : '')));
    r.type = 'button';
    r.style.setProperty('--c', kmCat(a)[2]);
    r.append(kmNode('span', '', KB_LABEL[a]), kmNode('kbd', '', 'Rebind'));
    r.onclick = () => {
      km.armed = a;
      km.pickKey = id;
      kmRender();
    };
    box.append(r);
  }
  if (acts.length > 1)
    box.append(
      new Set(acts.map(kbCtx)).size < acts.length
        ? kmNode('p', 'km-warn', 'Several actions share this key.')
        : kmNode(
            'p',
            'km-fixed',
            'Shared on purpose: one works in build mode or the inventory, the other everywhere else.'
          )
    );
  for (const f of KM_FIXED[id] || []) box.append(kmNode('p', 'km-fixed', '◆ ' + f));
}
function kmPresetPanel() {
  const box = kmNode('div', 'km-presets');
  box.append(kmNode('p', 'km-label', 'Presets'));
  const row = (name, keys, del) => {
    const r = kmNode('div', 'km-preset');
    r.append(kmNode('span', '', name));
    const load = /** @type {HTMLButtonElement} */ (kmNode('button', '', 'Load'));
    load.type = 'button';
    load.onclick = () => {
      kmLoad(name, keys);
      kmRender();
    };
    r.append(load);
    if (del) {
      const x = /** @type {HTMLButtonElement} */ (kmNode('button', 'warn', 'Delete'));
      x.type = 'button';
      x.onclick = () => {
        kmStorePresets(kmPresets().filter(p => p.name !== name));
        km.msg = 'Deleted preset "' + name + '".';
        kmRender();
      };
      r.append(x);
    }
    return r;
  };
  for (const [name, make] of KM_BUILTIN) box.append(row(name, make(), false));
  for (const p of kmPresets()) box.append(row(p.name, p.keys, true));
  const form = kmNode('div', 'km-preset km-new');
  const name = /** @type {HTMLInputElement} */ (kmNode('input', 'km-pname'));
  name.placeholder = 'New preset name';
  name.maxLength = 32;
  name.setAttribute('aria-label', 'New preset name');
  const add = /** @type {HTMLButtonElement} */ (kmNode('button', '', 'Add'));
  add.title = 'Save the current layout as a preset';
  add.type = 'button';
  const store = () => {
    const n = name.value.trim();
    if (!n) return (km.msg = 'Type a name for the preset first.');
    if (KM_BUILTIN.some(([b]) => b.toLowerCase() === n.toLowerCase()))
      return (km.msg = 'That name belongs to a built-in preset.');
    const list = kmPresets().filter(p => p.name.toLowerCase() !== n.toLowerCase());
    list.push({ name: n, keys: Object.assign({}, km.draft) });
    kmStorePresets(list);
    km.msg = 'Saved the current layout as preset "' + n + '".';
  };
  add.onclick = () => {
    store();
    kmRender();
  };
  name.onkeydown = e => {
    if (e.key === 'Enter') {
      store();
      kmRender();
    }
  };
  form.append(name, add);
  box.append(form);
  return box;
}
// All keys go here first while the map is open, before the game and the Settings screen see them.
addEventListener(
  'keydown',
  e => {
    if (!km.open) return;
    const k = normKey(e);
    const typing = e.target instanceof HTMLInputElement && !km.armed;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !km.armed && (k === 's' || k === 'z' || k === 'y')) {
      e.preventDefault();
      e.stopPropagation();
      if (k === 's') kmSave();
      else if (k === 'y' || (k === 'z' && e.shiftKey)) kmRedo();
      else kmUndo();
      return kmRender();
    }
    if (typing) {
      e.stopPropagation();
      if (k === 'escape') {
        e.preventDefault();
        const inp = /** @type {HTMLInputElement} */ (e.target);
        if (inp.value) {
          inp.value = '';
          if (inp.classList.contains('km-search')) km.search = '';
        } else closeKeyMap();
        kmRender();
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (km.armed) {
      if (k === 'escape') {
        km.armed = null;
        km.msg = 'Cancelled.';
      } else if (k === 'control' || k === 'shift' || k === 'alt') {
        km.modDown = k; // bind on release so Ctrl+Z still works while armed
        return;
      } else if (mod && k === 'z') {
        km.armed = null;
        kmUndo();
      } else {
        km.modDown = null;
        kmAssign(km.armed, k);
        km.armed = null;
      }
      return kmRender();
    }
    if (k === '/' || (mod && k === 'f')) /** @type {HTMLElement} */ (kmEl.querySelector('.km-search')).focus();
    else if (k === 'escape' || (k === KB.keyMap && !km.fromSettings)) closeKeyMap();
  },
  true
);
addEventListener(
  'keyup',
  e => {
    if (!km.open) return;
    const k = normKey(e);
    if (km.armed && km.modDown === k) {
      kmAssign(km.armed, k);
      km.armed = null;
      km.modDown = null;
      kmRender();
    }
  },
  true
);
kmEl.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (km.armed === 'block') {
    kmAssign('block', 'mouse2');
    km.armed = null;
    kmRender();
  }
});
document.getElementById('sKeyMap').onclick = () => openKeyMap(true);
