// Only the editor's explicit ?godmode=class launch activates this single-character sandbox.
const godPanel = document.getElementById('godPanel');
const godLevel = inputEl('godLevel'),
  godFloor = inputEl('godFloor');
const levelNote = inputEl('levelNote'),
  floorNote = inputEl('floorNote');
let godNotes;
let godHist = null;
function refreshGodPanel() {
  godLevel.value = String(ctrl.level);
  godFloor.value = String(depth);
  levelNote.value = godNotes.levels[ctrl.level] || '';
  floorNote.value = godNotes.floors[depth] || '';
  levelNote.dataset.wtFocusVal = levelNote.value;
  floorNote.dataset.wtFocusVal = floorNote.value;
  document.getElementById('levelBack').toggleAttribute('disabled', ctrl.level <= 1);
  document.getElementById('levelNext').toggleAttribute('disabled', ctrl.level >= LV.maxLevel);
  document.getElementById('floorBack').toggleAttribute('disabled', depth === 0);
}
function jumpToFloor(value) {
  if (!godmode) return;
  if (godHist) godHist.commit();
  if (Number.isSafeInteger(value) && value >= 0 && value !== depth) {
    closeInv();
    closeBook(false);
    depth = value;
    buildOn = false;
    enterFloor();
  }
  refreshGodPanel();
}
function jumpToLevel(value) {
  if (!godmode) return;
  if (godHist) godHist.commit();
  const next = clamp(Math.round(value) || ctrl.level, 1, LV.maxLevel);
  setMemberLevel(ctrl, next);
  refreshGodPanel();
}
function launchGodmode(cid) {
  if (!CLASS_IDS.includes(cid)) return;
  godmode = true;
  mode = 'dungeon';
  partySize = 1;
  partySlots[0] = { cid, subclass: cid, gender: 'Unspecified' };
  menu.style.display = 'none';
  startRun();
  godNotes = skillDrafts.read(cid, 'notes');
  const godStatus = document.getElementById('godStatus');
  // Undo / redo (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z) for Godmode notes
  godHist = (() => {
    let snap = JSON.stringify(godNotes),
      timer = 0;
    const undo = [],
      redo = [];
    const H = {
      commit() {
        clearTimeout(timer);
        const cur = JSON.stringify(godNotes);
        if (cur === snap) return;
        undo.push({ b: snap, a: cur });
        if (undo.length > 200) undo.shift();
        redo.length = 0;
        snap = cur;
      },
      mark() {
        clearTimeout(timer);
        timer = setTimeout(H.commit, 350);
      },
      step(back) {
        H.commit();
        const e = (back ? undo : redo).pop();
        if (!e) return false;
        const next = back ? e.b : e.a;
        (back ? redo : undo).push(e);
        snap = next;
        godNotes = JSON.parse(next);
        skillDrafts.save(cid, 'notes', godNotes, godStatus);
        refreshGodPanel();
        return true;
      },
    };
    return H;
  })();
  godPanel.hidden = false;
  godLevel.max = String(LV.maxLevel);
  document.getElementById('godClass').textContent = CL[cid].name;
  document.getElementById('godSkills').textContent = keyName(KB.skills);
  document.getElementById('levelBack').onclick = () => jumpToLevel(ctrl.level - 1);
  document.getElementById('levelNext').onclick = () => jumpToLevel(ctrl.level + 1);
  document.getElementById('floorBack').onclick = () => jumpToFloor(depth - 1);
  document.getElementById('floorNext').onclick = () => jumpToFloor(depth + 1);
  godLevel.onchange = () => jumpToLevel(godLevel.valueAsNumber);
  godFloor.onchange = () => jumpToFloor(godFloor.valueAsNumber);
  function note(table, key, value) {
    if (value) table[key] = value;
    else delete table[key];
    skillDrafts.save(cid, 'notes', godNotes, godStatus);
    godHist.mark();
  }
  levelNote.oninput = () => note(godNotes.levels, ctrl.level, levelNote.value);
  floorNote.oninput = () => note(godNotes.floors, depth, floorNote.value);
  levelNote.onfocus = () => (levelNote.dataset.wtFocusVal = levelNote.value);
  floorNote.onfocus = () => (floorNote.dataset.wtFocusVal = floorNote.value);
  // pick or step through the hairstyle catalog and choose a hair color
  const godHair = /** @type {HTMLSelectElement} */ (document.getElementById('godHair')),
    godHairColor = /** @type {HTMLSelectElement} */ (document.getElementById('godHairColor'));
  for (const g of ['male', 'female']) {
    const og = document.createElement('optgroup');
    og.label = g === 'male' ? 'Male styles' : 'Female styles';
    for (const id of hairIdsFor(g)) og.append(new Option(HAIR_STYLES[id].label, id));
    godHair.append(og);
  }
  for (const id of HAIR_COLOR_IDS) godHairColor.append(new Option(id.replace('_', ' '), id));
  const showHair = () => {
    godHair.value = hairOf(ctrl);
    godHairColor.value = ctrl.hairColor || defaultHairColor(0);
  };
  const stepHair = dir => {
    const i = HAIR_IDS.indexOf(hairOf(ctrl));
    ctrl.hair = HAIR_IDS[(i + dir + HAIR_IDS.length) % HAIR_IDS.length];
    showHair();
    // weapon selector: equip any of the class weapons directly in Godmode
    const godWeapon = /** @type {HTMLSelectElement} */ (document.getElementById('godWeapon'));
    const weaponIds = Object.keys(IT).filter(id => IT[id].type === 'weapon');
    for (const c of CLASS_IDS) {
      const list = weaponIds.filter(id => IT[id].weaponClass === c);
      if (!list.length) continue;
      const og = document.createElement('optgroup');
      og.label = CL[c].name;
      for (const id of list) og.append(new Option('T' + (IT[id].tier || 1) + ' ' + IT[id].name, id));
      godWeapon.append(og);
    }
    const showWeapon = () => {
      if (ctrl.eq.weapon) godWeapon.value = ctrl.eq.weapon;
    };
    const stepWeapon = dir => {
      const i = Math.max(0, weaponIds.indexOf(ctrl.eq.weapon));
      ctrl.eq.weapon = weaponIds[(i + dir + weaponIds.length) % weaponIds.length];
      ctrl.hand = 'weapon';
      showWeapon();
    };
    godWeapon.onchange = () => {
      ctrl.eq.weapon = godWeapon.value;
      ctrl.hand = 'weapon';
    };
    document.getElementById('weaponBack').onclick = () => stepWeapon(-1);
    document.getElementById('weaponNext').onclick = () => stepWeapon(1);
    showWeapon();
  };
  godHair.onchange = () => (ctrl.hair = godHair.value);
  godHairColor.onchange = () => (ctrl.hairColor = godHairColor.value);
  document.getElementById('hairBack').onclick = () => stepHair(-1);
  document.getElementById('hairNext').onclick = () => stepHair(1);
  showHair();
  const godArmor = /** @type {HTMLSelectElement} */ (document.getElementById('godArmor'));
  const armorIds = Object.keys(IT).filter(id => IT[id].type === 'armor');
  for (const c of [...CLASS_IDS, 'carpenter']) {
    const list = armorIds.filter(id => IT[id].armorClass === c);
    if (!list.length) continue;
    const og = document.createElement('optgroup');
    og.label = c === 'carpenter' ? 'Carpenter' : CL[c].name;
    for (const id of list) og.append(new Option('T' + (IT[id].tier || 1) + ' ' + IT[id].name, id));
    godArmor.append(og);
  }
  const showArmor = () => {
    if (ctrl.eq.body) godArmor.value = ctrl.eq.body;
  };
  const stepArmor = dir => {
    const i = Math.max(0, armorIds.indexOf(ctrl.eq.body));
    ctrl.eq.body = armorIds[(i + dir + armorIds.length) % armorIds.length];
    showArmor();
  };
  godArmor.onchange = () => (ctrl.eq.body = godArmor.value);
  document.getElementById('armorBack').onclick = () => stepArmor(-1);
  document.getElementById('armorNext').onclick = () => stepArmor(1);
  showArmor();
  document.getElementById('godExport').onclick = () => skillDrafts.download(CL);
  // Do not send text-entry keystrokes to the game, and support Ctrl+Z / Ctrl+Y for Godmode notes.
  godPanel.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      const t = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (e.target);
      const isText = t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement;
      if (!isText || t.value === t.dataset.wtFocusVal) {
        e.preventDefault();
        e.stopPropagation();
        godHist.step(e.key.toLowerCase() === 'z' && !e.shiftKey);
        return;
      }
    }
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
      e.stopPropagation();
      if (e.key === 'Escape' || (e.key === 'Enter' && e.target instanceof HTMLInputElement)) e.target.blur();
    }
  };
  addEventListener('keydown', e => {
    if (!godmode || !(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const t = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (e.target);
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT') && t.value !== t.dataset.wtFocusVal) return;
    e.preventDefault();
    godHist.step(k === 'z' && !e.shiftKey);
  });
  refreshGodPanel();
}
launchGodmode(new URLSearchParams(location.search).get('godmode'));
