// Only the editor's explicit ?godmode=class launch activates this single-character sandbox.
const godPanel = document.getElementById('godPanel');
const godLevel = inputEl('godLevel'),
  godFloor = inputEl('godFloor');
const levelNote = inputEl('levelNote'),
  floorNote = inputEl('floorNote');
let godNotes;
function refreshGodPanel() {
  godLevel.value = String(ctrl.level);
  godFloor.value = String(depth);
  levelNote.value = godNotes.levels[ctrl.level] || '';
  floorNote.value = godNotes.floors[depth] || '';
  document.getElementById('levelBack').toggleAttribute('disabled', ctrl.level <= 1);
  document.getElementById('levelNext').toggleAttribute('disabled', ctrl.level >= LV.maxLevel);
  document.getElementById('floorBack').toggleAttribute('disabled', depth === 0);
}
function jumpToFloor(value) {
  if (!godmode) return;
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
  const next = clamp(Math.round(value) || ctrl.level, 1, LV.maxLevel);
  if (next < ctrl.level) {
    // Rebuild the skill-dependent stats without replacing equipment or moving the character.
    const base = makeMember(partySlots[0], false);
    for (const key of ['c', 'ranks', 'mul', 'hp', 'maxhp', 'sta', 'mana', 'ink']) ctrl[key] = base[key];
    ctrl.points = (next - 1) * LV.pointsPerLevel;
  } else ctrl.points += (next - ctrl.level) * LV.pointsPerLevel;
  ctrl.level = next;
  refreshGodPanel();
}
function launchGodmode(cid) {
  if (!CLASS_IDS.includes(cid)) return;
  godmode = true;
  mode = 'dungeon';
  partySize = 1;
  partySlots[0] = { cid, subclass: cid, school: CL[cid].form || 'attack', gender: 'Unspecified' };
  menu.style.display = 'none';
  startRun();
  godNotes = skillDrafts.read(cid, 'notes');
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
    skillDrafts.save(cid, 'notes', godNotes, document.getElementById('godStatus'));
  }
  levelNote.oninput = () => note(godNotes.levels, ctrl.level, levelNote.value);
  floorNote.oninput = () => note(godNotes.floors, depth, floorNote.value);
  document.getElementById('godExport').onclick = () => skillDrafts.download(CL);
  // Do not send text-entry keystrokes to the game.
  godPanel.onkeydown = e => {
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
      e.stopPropagation();
      if (e.key === 'Escape' || (e.key === 'Enter' && e.target instanceof HTMLInputElement)) e.target.blur();
    }
  };
  refreshGodPanel();
}
launchGodmode(new URLSearchParams(location.search).get('godmode'));
