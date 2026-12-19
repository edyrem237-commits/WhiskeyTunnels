// Start menu, settings screen, main loop, test hooks.
// ---------- menu ----------
const menu = document.getElementById('menu');
const playButton = document.getElementById('play');
const menuModes = document.getElementById('modes');
const menuBack = document.getElementById('menuBack');
const partySetup = document.getElementById('partySetup');
const modeButtons = menuModes.querySelectorAll('button[data-mode]');
// Home -> mode selection -> party setup. Keep the mode buttons in place while configuring the party.
function menuScreen(screen) {
  playButton.hidden = screen !== 'home';
  menuModes.hidden = screen === 'home';
  menuBack.hidden = screen === 'home';
  partySetup.hidden = screen !== 'party';
  for (const b of modeButtons) {
    const selected = screen === 'party' && b.getAttribute('data-mode') === mode;
    b.classList.toggle('on', selected);
    b.setAttribute('aria-pressed', String(selected));
  }
}
playButton.onclick = () => {
  menuScreen('modes');
  /** @type {HTMLElement} */ (modeButtons[0]).focus();
};
menuBack.onclick = () => {
  if (!partySetup.hidden) {
    menuScreen('modes');
    /** @type {HTMLElement} */ (modeButtons[0]).focus();
  } else {
    menuScreen('home');
    playButton.focus();
  }
};
for (const b of modeButtons)
  b.addEventListener('click', () => {
    mode = b.getAttribute('data-mode');
    document.getElementById('setupTitle').textContent = b.textContent;
    buildMenu();
    menuScreen('party');
  });
function controlsTable() {
  const K = a => keyName(KB[a]);
  const rows = [
    [K('up') + K('left') + K('down') + K('right'), 'Move'],
    [
      'Mouse',
      'You face the cursor. Moving the mouse also sets your attack and guard direction (left, right, overhead, thrust), shown next to the cursor',
    ],
    [
      'Hold ' + K('facingMode') + ' + wheel',
      'Turn with the scroll wheel instead (up = clockwise, weighted). Hold or toggle: settings',
    ],
    [
      'Left click',
      'Hold to wind up (it holds while you keep holding), let go to strike the way you face. More stamina means a faster, harder swing',
    ],
    [K('block'), 'Hold to block in your current direction (drains stamina). Press just before a hit to parry and stun'],
    [
      K('mainWeapon') + ' / ' + K('healing'),
      'Hotbar: ready your main weapon / ready healing (left click uses it). Hold ' +
        K('healing') +
        ' for the heal radial: point at bandage or health potion and let go',
    ],
    [
      K('skills'),
      'Levels and skill tree. Kills give the party XP; each level gives a skill point. Each class keeps one sword form',
    ],
    [
      K('spellCycle') + ' / hold ' + K('magic'),
      'Magic: open the radial bar (8 slots; point and click or let go to pick, MEMORY button holds extra spells, also in the inventory) / hold to aim along your facing, let go to cast. Firewall: hold ' +
        K('magic') +
        ', then hold left click and drag to lay fire (mana per tile, lasts 6 s, passable)',
    ],
    [
      'Hold ' + K('glyph'),
      'Spellbook: draw a glyph on the page with the left mouse button. Closed shape = light, open stroke = dark. Let go to cast',
    ],
    [K('burst'), 'Burst glyph: click the five points in order as their rings close'],
    [K('clerical'), 'Clerical: heal the party around you and harm nearby undead'],
    [K('interact'), 'Open a chest, crate or barrel next to you'],
    [
      K('inventory'),
      'Inventory grid. Click to pick up and place, ' + K('rotate') + ' to rotate, right click to use or equip',
    ],
    [K('bandage') + ' / ' + K('potion'), 'Use a bandage / health potion'],
    [
      K('build'),
      'Build: 1 barricade, 2 door, 3 wall, 4 magical ballista. ' +
        K('buildMaterial') +
        ' wood or iron, ' +
        K('buildGrid') +
        ' grid or free, ' +
        K('rotate') +
        ' rotate. Click to place, right click to take down',
    ],
    [
      'Swing at a tree',
      'Cut it for wood and seeds. Axes cut fastest; a morning star hits several trees. Cut trees never grow back',
    ],
    [K('plant'), 'Plant a seed in front of you. It grows into a tree after one wave'],
    [K('nextWave'), 'Zombie waves: start the next wave now'],
    [K('switchChar'), 'Control the next party member'],
    [K('settings') + ' / ' + K('menu'), 'Settings / this menu'],
    [K('perf'), 'Performance overlay: frame times and what is alive'],
  ];
  const t = document.getElementById('ctl');
  t.innerHTML = '';
  for (const [k, d] of rows) {
    const tr = document.createElement('tr'),
      a = document.createElement('td'),
      b = document.createElement('td');
    a.textContent = k;
    b.textContent = d;
    tr.append(a, b);
    t.append(tr);
  }
  document.getElementById('partyHelp').textContent =
    'Slot 1 is you; the rest are AI. ' + K('switchChar') + ' switches who you control.';
}
const setEl = document.getElementById('settings');
let setFromMenu = false;
/** @param {string} id */
const inputEl = id => /** @type {HTMLInputElement} */ (document.getElementById(id));
/** @param {Event} e */
const inputVal = e => /** @type {HTMLInputElement} */ (e.target).value;
function buildSettings() {
  inputEl('sAlt').value = SET.altMode;
  inputEl('sStep').value = String(SET.wheelStep);
  document.getElementById('sStepV').textContent = String(SET.wheelStep);
  inputEl('sSmooth').value = String(SET.smoothing);
  document.getElementById('sSmoothV').textContent = String(SET.smoothing);
  const t = document.getElementById('sKeys');
  t.innerHTML = '';
  for (const a of Object.keys(KB_DEFAULT)) {
    const tr = document.createElement('tr'),
      l = document.createElement('td'),
      r = document.createElement('td'),
      b = document.createElement('button');
    l.textContent = KB_LABEL[a];
    b.textContent = rebinding === a ? 'press a key' : keyName(KB[a]);
    b.className = rebinding === a ? 'wait' : '';
    b.onclick = () => {
      rebinding = a;
      buildSettings();
    };
    r.append(b);
    tr.append(l, r);
    t.append(tr);
  }
  const vt = document.getElementById('sVol');
  vt.innerHTML = '';
  for (const [k, label] of [
    ['master', 'Master volume'],
    ['sfx', 'Effects'],
    ['ui', 'Interface'],
    ['ambience', 'Ambience and horde'],
    ['music', 'Music'],
  ]) {
    const tr = document.createElement('tr'),
      l = document.createElement('td'),
      r = document.createElement('td'),
      inp = document.createElement('input'),
      v = document.createElement('b');
    l.textContent = label;
    inp.type = 'range';
    inp.min = '0';
    inp.max = '1';
    inp.step = '0.05';
    inp.value = String(WT_SND.user[k] ?? 1);
    v.textContent = ' ' + Math.round(+inp.value * 100) + '%';
    inp.oninput = () => {
      WT_SND.user[k] = +inp.value;
      v.textContent = ' ' + Math.round(+inp.value * 100) + '%';
      SET.vol = Object.assign({}, WT_SND.user);
      WT_SND.applyVolumes();
      saveSettings();
    };
    r.append(inp, v);
    tr.append(l, r);
    vt.append(tr);
  }
  controlsTable();
}
function openSettings(fromMenu) {
  setFromMenu = !!fromMenu;
  buildSettings();
  setEl.style.display = 'flex';
  // in a run, settings can also leave to the main menu
  document.getElementById('sMenu').style.display = setFromMenu || state === 'menu' ? 'none' : '';
  for (const k in keys) keys[k] = false;
  aiming = false;
}
function closeSettings() {
  rebinding = null;
  setEl.style.display = 'none';
  saveSettings();
  controlsTable();
  if (setFromMenu) document.getElementById('openSet').focus();
}
document.getElementById('sAlt').onchange = e => {
  SET.altMode = inputVal(e);
  if (SET.altMode === 'hold') wheelMode = false;
  saveSettings();
};
document.getElementById('sStep').oninput = e => {
  SET.wheelStep = +inputVal(e);
  document.getElementById('sStepV').textContent = String(SET.wheelStep);
  saveSettings();
};
document.getElementById('sSmooth').oninput = e => {
  SET.smoothing = +inputVal(e);
  document.getElementById('sSmoothV').textContent = String(SET.smoothing);
  saveSettings();
};
document.getElementById('sReset').onclick = () => {
  Object.assign(KB, KB_DEFAULT);
  SET.altMode = CT.altMode;
  SET.wheelStep = CT.wheelDegreesPerNotch;
  SET.smoothing = CT.turnSmoothing;
  SET.vol = { master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 };
  Object.assign(WT_SND.user, SET.vol);
  WT_SND.applyVolumes();
  saveSettings();
  buildSettings();
};
document.getElementById('sClose').onclick = closeSettings;
document.getElementById('sMenu').onclick = () => {
  closeSettings();
  closeInv();
  closeBook(false);
  aiming = false;
  showMenu();
};
document.getElementById('openSet').onclick = () => openSettings(true);
function buildMenu() {
  controlsTable();
  document.getElementById('go').textContent = goLabel();
  const sz = document.getElementById('sizes');
  sz.innerHTML = '';
  for (let n = 1; n <= 6; n++) {
    const b = document.createElement('button');
    b.textContent = String(n);
    b.className = n === partySize ? 'on' : '';
    b.onclick = () => {
      partySize = n;
      buildMenu();
    };
    sz.append(b);
  }
  const sl = document.getElementById('slots');
  sl.innerHTML = '';
  for (let i = 0; i < partySize; i++) {
    const d = document.createElement('div');
    d.className = 'slot';
    const t = document.createElement('b');
    t.textContent = i === 0 ? 'You' : 'AI ' + i;
    const s = document.createElement('select');
    for (const id of CLASS_IDS) {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = CL[id].name;
      s.append(o);
    }
    const kitText = id =>
      CL[id].blurb +
      ' Starts with: ' +
      String(CL[id].items)
        .split(',')
        .map(p => {
          const mm = p.trim().match(/^([a-z0-9_]+)(?:\s*x\s*(\d+))?$/i);
          return mm && IT[mm[1]] ? (mm[2] ? mm[2] + ' ' : '') + IT[mm[1]].name.toLowerCase() : p.trim();
        })
        .join(', ') +
      '. Sword form: ' +
      (FM[CL[id].form] || FM.attack).name +
      '.';
    s.value = slotClasses[i];
    const sm = document.createElement('small');
    sm.textContent = kitText(slotClasses[i]);
    s.onchange = () => {
      slotClasses[i] = s.value;
      sm.textContent = kitText(s.value);
    };
    d.append(t, s, sm);
    sl.append(d);
  }
}
function showMenu() {
  state = 'menu';
  buildMenu();
  menuScreen('home');
  menu.style.display = 'flex';
  playButton.focus();
}
function goLabel() {
  return mode === 'waves'
    ? 'Start the waves'
    : mode === 'devtest'
      ? 'Start the dev test'
      : party
        ? 'New run'
        : 'Enter the forest';
}
document.getElementById('go').addEventListener('click', () => {
  menu.style.display = 'none';
  startRun();
});
buildMenu();
menuScreen('home');
state = 'menu';
// index.html?stage=devtest skips the menu and starts the dev-test stage (also used by the smoke test)
if (new URLSearchParams(location.search).get('stage') === 'devtest' && MAPS.devtest) {
  mode = 'devtest';
  menu.style.display = 'none';
  startRun();
}

let last = performance.now(),
  loopPaused = false; // tests pause the real loop and step frames themselves (window.__game.paused)
function frame(now) {
  const raw = now - last,
    dt = Math.min(0.05, raw / 1000);
  last = now;
  if (loopPaused) return requestAnimationFrame(frame);
  try {
    const t0 = performance.now();
    update(dt);
    const t1 = performance.now();
    render();
    perfFrame(raw, t1 - t0, performance.now() - t1);
  } catch (err) {
    console.error(err);
  } // one bad frame must not stop the game
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__game = {
  get perf() {
    return perfSummary();
  },
  get sound() {
    return WT_SND.summary();
  },
  get dataProblems() {
    return perf.problems;
  },
  get props() {
    return props;
  },
  get paused() {
    return loopPaused;
  },
  set paused(v) {
    loopPaused = !!v;
  },
  get party() {
    return party;
  },
  get ents() {
    return ents;
  },
  get ctrl() {
    return ctrl;
  },
  get depth() {
    return depth;
  },
  get state() {
    return state;
  },
  update,
  render,
  startRun,
  castSpell,
  clerical,
  castGlyph,
  startBurst,
  setDepth(d) {
    depth = d;
    enterFloor();
  },
  toScreen,
  get forts() {
    return forts;
  },
  get res() {
    return res;
  },
  get wave() {
    return wave;
  },
  get wphase() {
    return wphase;
  },
  get map() {
    return map;
  },
  get MW() {
    return MW;
  },
  setMode(m) {
    mode = m;
  },
  setWave(n) {
    wave = n - 1;
    beginWave();
  },
  addFort(k, m, x, y, a) {
    const f = makeFort(k, m, x, y, a || 0);
    addFort(f);
    return f;
  },
  canPlace(k, m, x, y, a) {
    return canPlace(makeFort(k, m, x, y, a || 0));
  },
  setBuild(o) {
    if ('on' in o) buildOn = o.on;
    if ('grid' in o) buildGrid = o.grid;
    if ('kind' in o) buildKind = o.kind;
    if ('mat' in o) buildMat = o.mat;
    if ('rot' in o) buildRot = o.rot;
  },
};
