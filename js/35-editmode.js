// Edit mode (F2 in a run, once turned on in Settings): the world freezes and dialogue, weapons and how people look can be
// changed on the spot. Looks and pictures in notes are in js/36-editlook.js,
// and the versions of a scene in js/36-lineversions.js.
// Edits apply to the live data at once and are kept as a list of changes in this browser (EDITS, WT_EDITS_KEY), so they can
// be undone one by one and handed over with "Copy for Claude" (npm run import applies them to data/*.json).
// Reading and writing a change by path: WT_editGet / WT_editSet in js/data.js.

// ---------- the list of changes ----------
/** @typedef {{ path: string[], old: any, new: any, copyOf?: string, mine?: any }} Edit */
/** @typedef {{ id: string, about: string, text: string, why?: string, when?: string, only?: boolean, spot?: any, pics?: { id: string }[] }} EditNote */
const editUndo = { undo: [], redo: [], tag: '', at: 0 };
const pathKey = path => path.join('/');
const findEdit = path => /** @type {Edit | undefined} */ (EDITS.edits.find(e => pathKey(e.path) === pathKey(path)));
const liveValue = path => WT_editGet(EDIT_FILES, path);
const baseValue = path => WT_editGet(EDIT_BASE, path);
let editStored = true;
function storeEdits() {
  try {
    localStorage.setItem(WT_EDITS_KEY, JSON.stringify(EDITS));
    editStored = true;
  } catch (e) {
    editStored = false;
  }
}
const editSnapshot = () => JSON.stringify({ ...EDITS, me: myLook() });
/** Remember the list as it is now. Calls with the same tag within a second (typing, dragging a slider) count as one step. */
function markUndo(tag = '') {
  const now = performance.now();
  if (!(tag && tag === editUndo.tag && now - editUndo.at < 1000)) {
    editUndo.undo.push(editSnapshot());
    if (editUndo.undo.length > 200) editUndo.undo.shift();
  }
  editUndo.redo.length = 0;
  editUndo.tag = tag;
  editUndo.at = now;
}
/** Bring the live value at a path in line with the list. */
function applyEdit(path) {
  const e = findEdit(path),
    v = e && e.new !== null ? e.new : baseValue(path);
  if (WT_same(liveValue(path), v)) return;
  WT_editSet(EDIT_FILES, path, v);
  if (lookOwner(path)) applyLook(lookOwner(path));
  if (path[1] !== 'items') return;
  weaponIndex = null; // loot picks weapons by class and tier
  const id = path[2],
    model = 'weapon.' + id;
  if (IT[id] && !AN[model])
    AN[model] = Object.assign({}, AN['weapon.' + ((e && e.copyOf) || '')], { label: IT[id].name });
  if (!IT[id]) dropItem(id);
}
/** A weapon that no longer exists leaves every hand, pack and shelf. */
function dropItem(id) {
  for (const m of party || []) {
    m.inv = m.inv.filter(e => e.id !== id);
    for (const k of Object.keys(m.eq)) if (m.eq[k] === id) m.eq[k] = null;
  }
  for (const p of props) if (p.inv) p.inv = p.inv.filter(e => e.id !== id);
  if (story && story.traderStock) story.traderStock.inv = story.traderStock.inv.filter(e => e.id !== id);
  pickups = pickups.filter(p => p.item !== id);
  if (held && held.id === id) held = null;
}
/** Change one value. A value equal to the original takes the change off the list. */
function setEdit(path, value, tag = '', extra = {}) {
  markUndo(tag);
  // fields of a weapon made in edit mode belong to that weapon's entry
  const own = path.length === 4 && path[1] === 'items' ? findEdit(path.slice(0, 3)) : undefined;
  if (own && own.new) own.new[path[3]] = value;
  else {
    const e = findEdit(path),
      base = baseValue(path);
    if (WT_same(value, base) && !(value === null && base === null)) EDITS.edits = EDITS.edits.filter(x => x !== e);
    else if (e) e.new = WT_copy(value);
    else EDITS.edits.push({ path, old: WT_copy(base), new: WT_copy(value), ...extra });
  }
  applyEdit(own ? own.path : path);
  storeEdits();
  editBar();
}
function dropEdit(path) {
  markUndo();
  const e = findEdit(path),
    me = lookOwner(path) === 'player' && lookMember('player');
  if (e && me) me[path[2]] = e.mine || e.old;
  EDITS.edits = EDITS.edits.filter(e => pathKey(e.path) !== pathKey(path));
  applyEdit(path);
  storeEdits();
}
function stepUndo(back) {
  const from = back ? editUndo.undo : editUndo.redo,
    s = from.pop();
  if (!s) return;
  (back ? editUndo.redo : editUndo.undo).push(editSnapshot());
  editUndo.tag = '';
  const before = EDITS.edits.map(e => e.path);
  const { me, ...was } = JSON.parse(s);
  Object.assign(EDITS, was);
  if (me && lookMember('player')) Object.assign(lookMember('player'), me);
  for (const path of before.concat(EDITS.edits.map(e => e.path))) applyEdit(path);
  storeEdits();
  if (ed.view === 'weapon' && !IT[ed.id]) ed.view = 'weapons';
  if (ed.view === 'scene') previewScene();
  drawEdit();
}
/** What the game looks like right now, for the "when" of a note. */
function whenNow() {
  if (interior) return interior.version + ' version';
  if (story)
    return (
      (story.burned ? 'after the fire' : 'before the fire') +
      ', ' +
      story.completed +
      (story.completed === 1 ? ' venture' : ' ventures') +
      ' finished'
    );
  return mode === 'waves' ? 'zombie waves' : mode === 'devtest' ? 'dev test stage' : 'dungeons';
}
/**
 * The note about one thing (a weapon, a scene, a spot): what should change (`more.text`), why, and whether it is only
 * for how things look now. Where and when are filled in here. A note with no words and no pictures is removed.
 */
function setNote(id, about, more, spot, pics) {
  const n = EDITS.notes.find(x => x.id === id),
    next = { id, about, text: '', when: whenNow(), ...(spot && { spot, only: true }), ...n, ...more };
  markUndo(pics ? '' : 'note' + id + Object.keys(more).join());
  if (pics) next.pics = pics;
  if (!next.text.trim() && !(next.why || '').trim() && !(next.pics || []).length)
    EDITS.notes = EDITS.notes.filter(x => x !== n);
  else if (n) Object.assign(n, next);
  else EDITS.notes.push(next);
  storeEdits();
  editBar();
}
/** The when, where and why of a note in words, for the list and the copied text. */
const noteWhen = n =>
  n.when ? n.when + (n.spot ? (n.only === false ? ' (change it always)' : ' (change only this)') : '') : '';

// ---------- names for things ----------
// field, label, step
const WEAPON_MAIN = /** @type {any[]} */ ([
  ['damage', 'Damage', 1],
  ['speed', 'Speed', 0.05],
  ['reach', 'Reach', 0.05],
  ['staminaCost', 'Stamina', 1],
]);
const WEAPON_RANGED = /** @type {any[]} */ ([
  ['range', 'Range', 1],
  ['reload', 'Reload time', 0.1],
  ['projectileSpeed', 'Shot speed', 1],
  ['maxTargets', 'Goes through', 1],
]);
const WEAPON_MORE = /** @type {any[]} */ ([
  ['tier', 'Tier', 1],
  ['value', 'Price', 1],
  ['w', 'Pack width', 1],
  ['h', 'Pack height', 1],
  ['twoHanded', 'Two-handed'],
  ['color', 'Color'],
  ['chopHits', 'Hits to fell a tree', 1],
  ['chopOneHitChance', 'Chance to fell in one', 0.05],
  ['chopRadius', 'Tree chop radius', 0.1],
]);
const WHOLE = new Set(['tier', 'w', 'h', 'maxTargets', 'chopHits']); // whole numbers; all but the last at least 1
const fieldLabel = f =>
  (WEAPON_MAIN.concat(WEAPON_RANGED, WEAPON_MORE).find(r => r[0] === f) || [f, f === 'name' ? 'Name' : f])[1];
const niceId = id => {
  const s = String(id).replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const showVal = v => (v === true ? 'yes' : v === false ? 'no' : String(v));
const editPeople = () => residentGroups().flatMap(([g, G]) => G.people.map(p => ({ group: g, ...p })));
const sceneEvents = () => (STORY.events || []).filter(ev => Array.isArray(ev.lines));
function whenText(ev) {
  const n = ev.venture || ev.fromVenture,
    v = ev.fromVenture ? ' (venture ' + n + ' or later)' : n ? ' (venture ' + n + ')' : '';
  const G = (STORY.residents || {})[ev.group];
  const map = {
    villageStart: 'a new campaign starts',
    ventureStart: 'you set out' + (ev.relic ? ' for the ' + ev.relic : ''),
    ventureComplete: 'a venture is finished',
    villageReturn: 'you come home',
    campaignComplete: 'the last hex is explored',
    spotted: 'you are seen going for a weapon',
    fleeing: 'you run home after being seen',
    itemTaken: 'you take ' + (ev.relic ? 'the ' + ev.relic : 'another of the weapons'),
    found: 'you dig out ' + String(ev.group || '').replace(/_/g, ' '),
    meeting:
      'you call the church meeting' + (ev.found ? (ev.found === 'all' ? ', everyone found' : ', someone missing') : ''),
    siteArrive: 'you first walk up to the gate of the ' + ev.group + ' village',
    siteInfo: 'you ask the elder what they know',
    meet: 'you walk up to ' + (G ? G.label.charAt(0).toLowerCase() + G.label.slice(1) : 'them'),
  };
  return 'Plays when ' + (map[ev.on] || ev.on) + v;
}
/** Where a villager's lines live. Settlers who came later share one list. */
const talkPath = o =>
  o.group === 'newcomers'
    ? ['story', 'town', 'newcomerTalk']
    : o.group === 'venture'
      ? ['story', 'ventureTalk', 'people', o.id, o.talkKey || 'talk']
      : ['story', 'residents', o.group, 'people', o.id, 'talk'];
/** Scenes (a speaker on every line), as against the lines one person says when you talk to them. */
const isScene = path => path[1] === 'events' || (path[1] === 'ventureTalk' && path[2] !== 'people');
const VENTURE_PHASES = {
  lead: 'Before a venture',
  mark: 'Marked hex',
  meet: 'On arrival',
  done: 'Venture done',
  failed: 'Venture failed',
};
const VERSION_COLORS = ['#7fe3ff', '#7ee07e', '#ff9a8a', '#c9c4b5'];
/**
 * Every version of the moment these lines belong to (rain or not, one choice or another, venture talk taking turns),
 * so they can be shown together. A moment with one version has a list of one.
 * @returns {{ label: string, color: string, path: string[] }[]}
 */
function versionsOf(path) {
  const make = list => list.map(([label, p, color], i) => ({ label, path: p, color: color || VERSION_COLORS[i % 4] }));
  if (path[1] === 'events') {
    const ev = sceneEvents().find(e => e.id === path[2]);
    if (ev?.rainLines)
      return make([
        ['No rain', ['story', 'events', ev.id, 'lines'], '#f0ede4'],
        ['Rain', ['story', 'events', ev.id, 'rainLines'], '#6fa8ff'],
      ]);
    if (ev?.family)
      return make(
        sceneEvents()
          .filter(e => e.family === ev.family)
          .map(e => [e.version, ['story', 'events', e.id, 'lines']])
      );
  }
  if (path[1] === 'ventureTalk') {
    if (path[2] === 'byCast') {
      const [, , , phase, key, cast] = path;
      const titles = { solo: 'Player', venor: 'With Venor', beatrice: 'With Beatrice', both: 'With both' };
      const scenes = STORY.ventureTalk.byCast?.[phase]?.[key]?.[cast] || [];
      return make(scenes.map((_, i) => [titles[cast] + ' · ' + (i + 1), path.slice(0, 6).concat(String(i))]));
    }
    const aside = path[2] === 'beatrice',
      [phase, key] = aside ? path.slice(3) : path.slice(2),
      T = STORY.ventureTalk,
      list = (T[phase] || {})[key] || [],
      out = list.map((_, i) => ['Version ' + (i + 1), ['story', 'ventureTalk', phase, key, String(i)]]);
    if (((T.beatrice || {})[phase] || {})[key])
      out.push(['+ Beatrice', ['story', 'ventureTalk', 'beatrice', phase, key], '#d6a3b8']);
    return make(out);
  }
  return make([['', path]]);
}
/** Title, explanation and note of a list of lines; `group` names the moment all its versions share. */
function sceneInfo(path) {
  const versions = isScene(path) ? versionsOf(path) : [],
    v = versions.length > 1 ? versions.find(o => pathKey(o.path) === pathKey(path.map(String))) : null,
    named = (group, rest) => ({ group, title: v ? group + ': ' + v.label : group, ...rest });
  if (path[1] === 'events') {
    const ev = sceneEvents().find(e => e.id === path[2]);
    return named(ev?.family || niceId(path[2]), { sub: ev ? whenText(ev) : '', note: ev?.note || '' });
  }
  if (path[1] === 'ventureTalk') {
    const [phase, key] = path[2] === 'beatrice' || path[2] === 'byCast' ? path.slice(3) : path.slice(2);
    return named(VENTURE_PHASES[phase] + ': ' + key, {
      sub:
        path[2] === 'byCast'
          ? 'One-time versions for this party'
          : versions.length > 1
            ? 'Versions take turns from venture to venture'
            : 'Talk around a venture',
      note: (STORY.ventureTalk.about || {})[phase + '.' + key] || '',
    });
  }
  if (path[1] === 'town')
    return named('Later settlers', { sub: 'Shared by everyone who moves in later', note: STORY.town.newcomerNote });
  const p = editPeople().find(x => x.id === path[4]);
  return named(p ? p.name : niceId(path[4]), {
    sub: 'Said one at a time, in this order, when you talk to them',
    note: p?.note || '',
  });
}
const speakerName = id => {
  if (id === 'player') return 'You';
  const c = (STORY.companions || {})[id];
  if (c) return c.name;
  const p = editPeople().find(x => x.id === id) || venturePerson(id);
  return p ? p.name : id;
};
const weaponOwner = it =>
  (CL[it.weaponClass] ? CL[it.weaponClass].name : niceId(it.weaponClass || 'Other')) + ', tier ' + (it.tier || 1);
/** One change in plain words. */
function editWords(e) {
  const [file, , id, field] = e.path;
  if (file === 'origins') return originWords(e);
  if (file === 'stats') {
    const base = WT_editGet(EDIT_BASE, e.path.slice(0, 3)),
      it = IT[id] || base || e.new || {};
    if (!field) {
      if (e.new === null) return { kind: 'Weapon', text: 'Remove ' + (it.name || id) + ' from the game' };
      const src = IT[e.copyOf || ''];
      return { kind: 'New weapon', text: e.new.name + (src ? ', copied from ' + src.name : '') };
    }
    const name = field === 'name' && base ? base.name : it.name || id;
    return {
      kind: 'Weapon',
      text: name + ': ' + fieldLabel(field).toLowerCase() + ' ' + showVal(e.old) + ' to ' + showVal(e.new),
    };
  }
  const who = lookOwner(e.path);
  if (who) {
    const f = e.path[e.path.length - 1];
    const say = v =>
      f === 'hair'
        ? (HAIR_STYLES[v] || { label: v }).label
        : f === 'wears'
          ? CL[v]
            ? CL[v].name
            : 'Plain clothes'
          : f === 'size'
            ? Math.round((v || 1) * 100) + '%'
            : f === 'hairColor' && HAIR_COLORS[v]
              ? niceId(v)
              : v;
    const from = e.old === null && !['wears', 'size'].includes(f) ? '' : ' ' + say(e.old);
    return { kind: 'Look', text: lookTitle(who) + ': ' + LOOK_LABELS[f] + from + ' to ' + say(e.new) };
  }
  const was = e.old || [],
    now = e.new || [],
    n = now.length - was.length,
    same = was.filter((l, i) => WT_same(l, now[i])).length,
    changed = now.map((l, i) => (WT_same(l, was[i]) ? 0 : i + 1)).filter(Boolean);
  const what = n
    ? (n > 0 ? 'added ' + n : 'removed ' + -n) +
      (Math.abs(n) > 1 ? ' lines' : ' line') +
      (same < Math.min(was.length, now.length) ? ' and changed others' : '')
    : 'changed line' + (changed.length > 1 ? 's ' : ' ') + changed.join(', ');
  return { kind: 'Dialogue', text: sceneInfo(e.path).title + ': ' + what };
}
/** An update changed the same thing since this edit was made. */
const editClash = e => !WT_same(e.old, baseValue(e.path));

// ---------- handing over ----------
function editPayload() {
  return {
    format: WT_EDITS_FORMAT,
    build: WT_BUILD.startsWith('__') ? 'local' : WT_BUILD,
    edits: EDITS.edits,
    notes: EDITS.notes.map(({ pics, ...n }) =>
      pics && pics.length
        ? {
            ...n,
            pictures: allPics()
              .filter(p => p.note.id === n.id)
              .map(p => p.n),
          }
        : n
    ),
  };
}
/** What "Copy for Claude" copies: a readable list, then the same changes as data for npm run import. */
function editText() {
  const out = ['Whiskey Tunnels edits. Please apply these to the game.', ''];
  EDITS.edits.forEach((e, i) => {
    const w = editWords(e);
    out.push(
      i + 1 + '. ' + w.kind + ': ' + w.text + (editClash(e) ? ' (the game changed this too since I edited it)' : '')
    );
  });
  if (EDITS.notes.length) out.push('', 'Notes:');
  for (const n of EDITS.notes) {
    const nums = allPics()
      .filter(p => p.note === n)
      .map(p => p.n);
    const see = nums.length ? '(picture' + (nums.length > 1 ? 's ' : ' ') + nums.join(', ') + ')' : '';
    out.push('- ' + n.about + ': ' + [n.text, see].filter(Boolean).join(' '));
    if (n.why) out.push('  Why: ' + n.why);
    if (n.when) out.push('  When: ' + noteWhen(n));
  }
  if (allPics().length) out.push('', 'The pictures come with this message, numbered.');
  out.push('', '```json', JSON.stringify(editPayload()), '```');
  return out.join('\n');
}
async function copyEdits() {
  const text = editText();
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const t = /** @type {HTMLTextAreaElement} */ (el('textarea', { value: text }));
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
async function saveEditFile() {
  const all = allPics().length ? { ...editPayload(), pictures: await picPayload() } : editPayload();
  saveBlob(new Blob([JSON.stringify(all, null, 1)], { type: 'application/json' }), 'whiskeytunnels-edits.json');
}
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- the screen ----------
/** view: '' | 'scenes' | 'scene' | 'weapons' | 'weapon' | 'looks' | 'look' | 'note' | 'changes' | 'origins' */
const ed = {
  view: '',
  id: '', // the weapon shown
  who: '', // the person whose look is shown
  face: Math.PI / 4, // which way their portrait looks
  note: /** @type {any} */ ({ id: '' }), // the note field on screen
  sheet: 0, // which picture sheet is copied next
  path: /** @type {string[]} */ ([]), // the lines shown
  sel: 0, // the selected line
  query: '',
  spot: /** @type {any} */ (null),
  more: false,
  parked: /** @type {any} */ (null), // the game's own dialogue while a preview is on screen
  said: '', // a short message in the changes panel
  origin: /** @type {{ key: string, title: string } | null} */ (null), // the label being changed (js/39-origins.js)
};
/** A DOM element: el('button', { class: 'x', onclick }, 'text', child...). Text is always set as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('aria-') || k === 'for') n.setAttribute(k, v);
    else n[k] = v;
  }
  n.append(...kids.filter(k => k !== null && k !== undefined && k !== false));
  return n;
}
const btn = (text, onclick, cls = '', key = '') =>
  el('button', { type: 'button', class: cls, onclick }, text, key && el('kbd', {}, key));
const editRoot = el('div', { id: 'edit', hidden: true });
const editLayer = el('div', { id: 'editLayer' }),
  editHover = el('div', { id: 'editHover', hidden: true }),
  editBarEl = el('div', { id: 'editBar' }),
  editPanel = el('div', { id: 'editPanel', hidden: true }),
  editBox = /** @type {HTMLTextAreaElement} */ (
    el('textarea', { id: 'editBox', hidden: true, spellcheck: true, 'aria-label': 'Line' })
  );
editRoot.append(editLayer, editHover, editBox, editPanel, editBarEl);
document.body.append(editRoot);

function openEdit() {
  if (editOn || state !== 'play' || !ctrl) return;
  // let go of everything, but keep the satchel open so its weapons can be clicked
  const keep = [invOpen, openProp];
  if (held) closeInv();
  else {
    freezeInput();
    [invOpen, openProp] = keep;
  }
  if (rtsRad) closeRtsRadial();
  if (book) closeBook(false);
  skillsOpen = memOpen = false;
  healRad = healDown = null;
  editOn = true;
  ed.said = '';
  editRoot.hidden = false;
  const d = dialogue;
  if (d && d.kind === 'talk' && d.src && liveValue(d.src)) openScene(d.src, d.at + d.i);
  else drawEdit();
}
function closeEdit() {
  if (!editOn) return;
  closeSketch();
  leaveScene();
  leavePreview();
  editOn = false;
  editRoot.hidden = true;
  if (ed.view === 'scene') ed.view = '';
  const a = /** @type {HTMLElement} */ (document.activeElement);
  if (a && editRoot.contains(a)) a.blur();
  if (dialogue && dialogue.kind === 'talk' && !dialogue.lines.length) closeDialogue(true); // every line was deleted
}
function editGo(view, id = '') {
  leaveScene();
  ed.view = ed.view === view && !id ? '' : view;
  if (view === 'weapon') ed.id = id;
  if (view === 'look') ed.who = id;
  if (view === 'changes') ed.sheet = 0;
  ed.said = '';
  drawEdit();
}
const editTyping = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || document.body).tagName);
function editKey(e, k) {
  const ctrlKey = e.ctrlKey || e.metaKey;
  if (sketch) return sketchKey(e, k);
  if (k === KB.editMode && !(k.length === 1 && editTyping())) closeEdit();
  else if (k === 'escape') {
    if (ed.view)
      editGo(
        ed.view === 'scene' ? 'scenes' : ed.view === 'weapon' ? 'weapons' : ed.view === 'look' ? 'looks' : ed.view
      );
    else closeEdit();
  } else if (ctrlKey && (k === 'z' || k === 'y')) stepUndo(k === 'z' && !e.shiftKey);
  else if (ctrlKey && k === 's') {
    /* everything is saved already */
  } else if (!editTyping() && !ctrlKey && k === '1') editGo('scenes');
  else if (!editTyping() && !ctrlKey && k === '2') editGo('weapons');
  else if (!editTyping() && !ctrlKey && k === '3') editGo('looks');
  else if (!editTyping() && !ctrlKey && k === '4') editNoteAt(null);
  else if (!editTyping() && !ctrlKey && k === '5') editGo('changes');
  else if (!editTyping() && !ctrlKey && k === '6') editGo('places');
  else if (!editTyping() && !ctrlKey && k === '7') editGo('origins');
  else return;
  e.preventDefault();
}
function editBar() {
  const n = EDITS.edits.length + EDITS.notes.length,
    clash = EDITS.edits.some(editClash);
  const tab = (text, key, on, go) => btn(text, go, on ? 'on' : '', key);
  const undo = btn('Undo', () => stepUndo(true), '', 'Ctrl+Z'),
    redo = btn('Redo', () => stepUndo(false), '', 'Ctrl+Y');
  undo.toggleAttribute('disabled', !editUndo.undo.length);
  redo.toggleAttribute('disabled', !editUndo.redo.length);
  editBarEl.replaceChildren(
    el('h1', {}, 'Edit mode'),
    tab('Dialogue', '1', ed.view.startsWith('scene'), () => editGo('scenes')),
    tab('Weapons', '2', ed.view.startsWith('weapon'), () => editGo('weapons')),
    tab('Characters', '3', ed.view.startsWith('look'), () => editGo('looks')),
    tab('Note', '4', ed.view === 'note', () => editNoteAt(null)),
    tab('Interiors', '6', ed.view === 'places', () => editGo('places')),
    ...(interior && interior.preview ? [btn('Back outside', backOutside, 'main')] : []),
    tab('AI detection', '7', ed.view === 'origins', () => ((ed.origin = null), editGo('origins'))),
    el('span', { class: 'grow' }, editStored ? '' : 'This browser is not saving. Copy your changes before you leave.'),
    undo,
    redo,
    tab(n + (n === 1 ? ' change' : ' changes') + (clash ? ' !' : ''), '5', ed.view === 'changes', () =>
      editGo('changes')
    ),
    btn('Resume', closeEdit, 'main', keyName(KB.editMode))
  );
}
function drawEdit() {
  editBar();
  editHover.hidden = true;
  const views = {
    scenes: viewScenes,
    scene: viewScene,
    weapons: viewWeapons,
    weapon: viewWeapon,
    looks: viewLooks,
    look: viewLook,
    note: viewNote,
    changes: viewChanges,
    places: viewPlaces,
    origins: viewOrigins,
  };
  const f = views[ed.view];
  const list = editPanel.querySelector('.list'),
    kept = list && editPanel.className === ed.view ? list.scrollTop : 0;
  editPanel.hidden = !f;
  editPanel.className = ed.view;
  editPanel.replaceChildren(...(f ? f() : []).filter(Boolean));
  for (const t of editPanel.querySelectorAll('textarea')) growArea(t);
  if (kept) editPanel.querySelector('.list')?.scrollTo(0, kept);
  placeEditBox();
}
const growArea = t => {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
};
/** Panel heading with a way back to the list it came from. */
const panelHead = (title, sub, back) =>
  el('header', {}, back && btn('‹ All', back, 'small'), el('h2', {}, title), sub && el('p', {}, sub));
/** The note about what the panel shows: where and when are filled in, you say what and why, with pictures. */
function noteField(id, about, spot) {
  ed.note = { id, about, spot };
  const n = EDITS.notes.find(x => x.id === id);
  const area = (field, cls, label, placeholder) => {
    const t = el('textarea', {
      class: cls,
      rows: 1,
      placeholder,
      'aria-label': label,
      value: (n && n[field]) || '',
      oninput: () => {
        growArea(t);
        setNote(id, about, { [field]: t.value }, spot);
      },
    });
    return el('label', { class: 'field2' }, el('span', {}, label), t);
  };
  const only =
    spot &&
    el(
      'select',
      { 'aria-label': 'Applies', onchange: () => setNote(id, about, { only: only.value === 'now' }, spot) },
      new Option('Only like this (' + ((n && n.when) || whenNow()) + ')', 'now'),
      new Option('Always, in every state', 'always')
    );
  if (only) only.value = n && n.only === false ? 'always' : 'now';
  return el(
    'div',
    {},
    el('p', { class: 'auto' }, el('b', {}, 'Where '), about),
    el('p', { class: 'auto' }, el('b', {}, 'When '), (n && n.when) || whenNow()),
    area('text', 'note', 'What should change?', 'Anything the editor can’t do. Paste or draw pictures too.'),
    area('why', 'why', 'Why (optional)', 'What it is for, or what bothers you about it now.'),
    only && el('label', { class: 'field2' }, el('span', {}, 'Applies'), only),
    picStrip(id)
  );
}
function searchField(placeholder, list) {
  const t = el('input', {
    type: 'search',
    value: ed.query,
    placeholder,
    'aria-label': placeholder,
    oninput: () => {
      ed.query = t.value;
      list.replaceChildren(...list.fill());
    },
  });
  return t;
}
const matches = (...texts) =>
  ed.query
    .toLowerCase()
    .split(/\s+/)
    .every(w => texts.join(' ').toLowerCase().includes(w));

// ---------- dialogue ----------
const sceneLines = path => /** @type {any[]} */ (liveValue(path) || []);
/** The lines as { speaker, text }, whichever way the list stores them. */
const asLines = path =>
  sceneLines(path).map(l =>
    typeof l === 'string' ? { speaker: path[1] === 'residents' ? path[4] : 'Settler', text: l } : { ...l }
  );
function viewScenes() {
  const list = /** @type {any} */ (el('div', { class: 'list' }));
  const texts = path => asLines(path).map(l => speakerName(l.speaker) + ' ' + l.text);
  const found = (info, versions, extra = '') =>
    matches(info.group, info.sub, info.note || '', extra, ...versions.flatMap(v => [v.label, ...texts(v.path)]));
  const count = path => asLines(path).length + (asLines(path).length === 1 ? ' line' : ' lines');
  /** One moment: a single row, or a card holding its versions side by side. */
  const moment = (path, extra = '') => {
    const info = sceneInfo(path),
      versions = isScene(path) ? versionsOf(path) : [{ label: '', color: '', path }];
    if (!found(info, versions, extra)) return null;
    const note = info.note && el('small', { class: 'note2' }, info.note);
    if (versions.length < 2)
      return el(
        'button',
        { type: 'button', class: 'item' + (findEdit(path) ? ' changed' : ''), onclick: () => openScene(path) },
        el('b', {}, info.group),
        el('small', {}, path[1] === 'events' ? info.sub : count(path)),
        note
      );
    // choices are events of their own, each with its own trigger and note; other versions share one
    const apart = versions[0].path[1] === 'events' && versions[0].path[2] !== versions[1].path[2];
    const rows = versions.map(v => {
      const own = apart && sceneInfo(v.path).note,
        first = asLines(v.path)[0],
        b = el(
          'button',
          { type: 'button', class: 'version' + (findEdit(v.path) ? ' changed' : ''), onclick: () => openScene(v.path) },
          el('b', {}, v.label),
          el('small', {}, first ? speakerName(first.speaker) + ': ' + first.text : 'No lines'),
          own && el('small', { class: 'note2' }, own)
        );
      b.style.borderLeftColor = v.color;
      return b;
    });
    const shared = apart ? [] : [el('small', {}, info.sub), note];
    return el('div', { class: 'family' }, el('b', {}, info.group), ...shared, ...rows);
  };
  list.fill = () => {
    const seenGroups = new Set();
    const once = path => {
      const id = pathKey(versionsOf(path)[0].path);
      if (seenGroups.has(id)) return null;
      seenGroups.add(id);
      return moment(path);
    };
    const scenes = sceneEvents()
        .map(ev => once(['story', 'events', ev.id, 'lines']))
        .filter(Boolean),
      venture = Object.keys(VENTURE_PHASES)
        .flatMap(phase => {
          const T = STORY.ventureTalk;
          return Object.keys(T[phase] || {}).flatMap(key => {
            const cast = T.byCast?.[phase]?.[key];
            return cast
              ? Object.keys(cast).map(id => once(['story', 'ventureTalk', 'byCast', phase, key, id, '0']))
              : [once(['story', 'ventureTalk', phase, key, '0'])];
          });
        })
        .filter(Boolean),
      people = editPeople()
        .filter(p => p.talk.length || findEdit(talkPath(p)))
        .map(p => moment(talkPath(p), p.id))
        .concat(
          Array.isArray((STORY.town || {}).newcomerTalk) ? [moment(['story', 'town', 'newcomerTalk'], 'settler')] : []
        )
        .filter(Boolean);
    const part = (name, rows) => (rows.length ? [el('h3', {}, name), ...rows] : []);
    const out = [...part('Scenes', scenes), ...part('Around a venture', venture), ...part('What people say', people)];
    return out.length ? out : [el('p', {}, 'Nothing matches that.')];
  };
  list.append(...list.fill());
  return [
    panelHead('Dialogue', 'Pick one, or click a person in the world.'),
    searchField('Search names and lines', list),
    list,
  ];
}
/** The other versions of the open scene, one button each, the open one lit. */
function versionTabs() {
  const versions = isScene(ed.path) ? versionsOf(ed.path) : [];
  if (versions.length < 2) return null;
  return el(
    'div',
    { class: 'versions' },
    ...versions.map(v => {
      const here = pathKey(v.path) === pathKey(ed.path.map(String)),
        b = btn(v.label + (findEdit(v.path) ? ' •' : ''), () => openScene(v.path), here ? 'on' : '');
      b.style.borderBottomColor = v.color;
      b.setAttribute('aria-pressed', String(here));
      return b;
    })
  );
}
/** Stand-in for a speaker who isn't around, so a preview has a name and a portrait. */
const previewCast = new Map();
function previewSpeaker(id) {
  if (!dialogue || !dialogue.preview || !ctrl) return null;
  if (id === 'player') return Object.create(ctrl, { name: { value: 'You' }, storyId: { value: 'player' } });
  if (!previewCast.has(id)) {
    const p = editPeople().find(x => x.id === id) || venturePerson(id);
    previewCast.set(id, p ? makeResident(p, p.group || 'venture', 0, 0) : makeCompanion(id));
  }
  return previewCast.get(id);
}
/** Is the game itself playing this scene right now? */
const isLive = d =>
  !!d && d.kind === 'talk' && !!d.src && !d.preview && pathKey(d.src) === pathKey(ed.path) && isScene(d.src);
/** Show the open scene in the dialogue box, at the selected line. */
function previewScene() {
  const lines = asLines(ed.path);
  ed.sel = clamp(ed.sel, 0, Math.max(0, lines.length - 1));
  if (!isLive(dialogue)) {
    if (!dialogue || !dialogue.preview) ed.parked = dialogue;
    dialogue = { kind: 'talk', lines, i: 0, onEnd: null, src: ed.path, at: 0, preview: true };
  }
  dialogue.lines = lines;
  dialogue.i = ed.sel;
}
function leaveScene() {
  if (dialogue && dialogue.preview) {
    dialogue = ed.parked;
    ed.parked = null;
    // a villager's line may have been changed while they were saying it
    if (dialogue && dialogue.kind === 'talk' && dialogue.src) {
      const now = asLines(dialogue.src)[dialogue.at + dialogue.i];
      if (now) dialogue.lines = dialogue.lines.map((l, i) => (i === dialogue.i ? now : l));
    }
  }
  editBox.hidden = true;
}
function openScene(path, at = 0) {
  leaveScene();
  ed.path = path;
  ed.view = 'scene';
  ed.sel = at;
  previewScene();
  drawEdit();
  focusLine(false);
}
function setLines(lines, tag = '') {
  const plain = !isScene(ed.path);
  setEdit(
    ed.path,
    lines.map(l => (plain ? l.text : l)),
    tag
  );
  previewScene();
  const back = editPanel.querySelector('.back');
  if (back) back.toggleAttribute('disabled', !findEdit(ed.path));
}
const TALK_ROWS = 5; // lines of text that fit in the dialogue box (drawDialogue)
/** Width of the text in the dialogue box, as drawDialogue lays it out. */
function talkWidth() {
  const B = dialogueBox();
  return B.w - 52;
}
function lineTooLong(text) {
  ctx.save();
  ctx.font = uiText(17);
  const n = wrapText(text, talkWidth()).length;
  ctx.restore();
  return n > TALK_ROWS;
}
/** The text of the line being spoken can be typed right where it is shown. */
function placeEditBox() {
  const line = ed.view === 'scene' && asLines(ed.path)[ed.sel];
  editBox.hidden = !line;
  if (!line) return;
  const B = dialogueBox();
  Object.assign(editBox.style, {
    left: B.x + 14 + 'px',
    top: B.y + 24 + 'px',
    width: talkWidth() + 24 + 'px',
    height: Math.min(TALK_ROWS * 24 + 12, B.h - 56) + 'px',
  });
  if (editBox.value !== line.text) editBox.value = line.text;
}
function typeLine(i, text) {
  const lines = asLines(ed.path);
  if (!lines[i]) return;
  lines[i].text = text;
  ed.sel = i;
  setLines(lines, 'line' + pathKey(ed.path) + i);
  const row = editPanel.querySelectorAll('.line')[i];
  if (row) {
    row.classList.toggle('long', lineTooLong(text));
    const t = row.querySelector('textarea');
    if (t.value !== text) t.value = text;
    growArea(t);
  }
  if (editBox.value !== text) editBox.value = text;
}
editBox.oninput = () => typeLine(ed.sel, editBox.value);
editBox.onkeydown = e => lineKeys(e, ed.sel, true);
function lineKeys(e, i, box) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  addLine(i, box);
}
/** Put the cursor in the selected line, in the list or in the dialogue box. */
function focusLine(box) {
  const t = /** @type {HTMLTextAreaElement} */ (box ? editBox : editPanel.querySelectorAll('.line textarea')[ed.sel]);
  if (!t) return;
  t.focus();
  t.setSelectionRange(t.value.length, t.value.length);
}
function addLine(after, box = false) {
  const lines = asLines(ed.path),
    here = lines[after],
    // conversations go back and forth: offer whoever spoke before this line
    other = lines
      .slice(0, after)
      .reverse()
      .find(l => l.speaker !== here.speaker);
  lines.splice(after + 1, 0, { speaker: other ? other.speaker : here ? here.speaker : 'player', text: '' });
  ed.sel = here ? after + 1 : 0;
  setLines(lines);
  drawEdit();
  focusLine(box);
}
function moveLine(i, by) {
  const lines = asLines(ed.path);
  if (!lines[i + by]) return;
  lines.splice(i + by, 0, lines.splice(i, 1)[0]);
  ed.sel = i + by;
  setLines(lines);
  drawEdit();
  focusLine(false);
}
function speakerField(l, i) {
  const extras = ((STORY.ventureTalk || {}).people || []).map(p => p.id),
    known = ['player', ...Object.keys(STORY.companions || {}), ...editPeople().map(p => p.id), ...extras];
  const pick = v => {
    const lines = asLines(ed.path);
    lines[i].speaker = v;
    ed.sel = i;
    setLines(lines);
    drawEdit();
  };
  if (!known.includes(l.speaker)) known.push(l.speaker);
  const s = /** @type {HTMLSelectElement} */ (
    el(
      'select',
      { 'aria-label': 'Who says line ' + (i + 1) },
      ...known.map(id => new Option(speakerName(id), id)),
      new Option('Someone new…', '\n')
    )
  );
  s.value = l.speaker;
  s.onchange = () => {
    if (s.value !== '\n') return pick(s.value);
    let done = false;
    const name = () => {
      if (done) return;
      done = true;
      if (t.value.trim()) pick(t.value.trim());
      else drawEdit();
    };
    const t = el('input', { placeholder: 'Name', 'aria-label': 'Name of the new speaker', onblur: name });
    t.onkeydown = e => {
      if (e.key === 'Enter') name();
    };
    s.replaceWith(t);
    t.focus();
  };
  return s;
}
function viewScene() {
  const info = sceneInfo(ed.path),
    lines = asLines(ed.path),
    scene = isScene(ed.path);
  const select = i => {
    if (ed.sel === i) return;
    ed.sel = i;
    previewScene();
    editPanel.querySelectorAll('.line').forEach((r, j) => r.classList.toggle('on', j === i));
    placeEditBox();
  };
  const icon = (text, label, f, off = false) => {
    const b = btn(text, f, 'icon');
    b.title = label;
    b.setAttribute('aria-label', label);
    b.toggleAttribute('disabled', off);
    return b;
  };
  const rows = lines.map((l, i) => {
    const t = el('textarea', {
      rows: 1,
      value: l.text,
      'aria-label': 'Line ' + (i + 1),
      onfocus: () => select(i),
      oninput: () => typeLine(i, t.value),
      onkeydown: e => lineKeys(e, i, false),
    });
    return el(
      'div',
      { class: 'line' + (i === ed.sel ? ' on' : '') + (lineTooLong(l.text) ? ' long' : '') },
      el(
        'div',
        { class: 'who' },
        scene ? speakerField(l, i) : el('small', {}, 'Line ' + (i + 1)),
        icon('↑', 'Move up', () => moveLine(i, -1), i === 0),
        icon('↓', 'Move down', () => moveLine(i, 1), i === lines.length - 1),
        icon('✕', 'Delete line', () => {
          const now = asLines(ed.path);
          now.splice(i, 1);
          ed.sel = Math.max(0, i - 1);
          setLines(now);
          drawEdit();
        })
      ),
      t,
      el('small', { class: 'warn' }, 'Too long: the end won’t fit in the box.')
    );
  });
  const back = btn('Put back', () => {
    dropEdit(ed.path);
    previewScene();
    drawEdit();
  });
  back.className = 'back';
  back.toggleAttribute('disabled', !findEdit(ed.path));
  const play = btn('Play from here', playFromHere, 'main');
  play.toggleAttribute('disabled', !lines.length);
  return [
    panelHead(info.group, info.sub, () => editGo('scenes')),
    versionTabs(),
    info.note && el('p', { class: 'note2' }, el('b', {}, 'Note '), info.note),
    el('div', { class: 'list' }, ...rows, !lines.length && el('p', {}, 'No lines. It is skipped in the game.')),
    el(
      'div',
      { class: 'row' },
      btn('+ Line', () => addLine(lines.length ? ed.sel : -1), '', 'Enter'),
      play,
      back
    ),
    versionsField(),
    noteField('lines:' + pathKey(ed.path), 'Dialogue, ' + info.title),
  ];
}
/** Leave edit mode and run the scene from the selected line; a preview comes back to the editor when it ends. */
function playFromHere() {
  const path = ed.path,
    d = dialogue;
  if (interior && interior.preview) leaveInterior();
  if (d.preview)
    d.onEnd = () => {
      dialogue = ed.parked;
      ed.parked = null;
      openEdit();
      openScene(path);
    };
  editOn = false;
  editRoot.hidden = true;
  /** @type {HTMLElement} */ (document.activeElement).blur();
}

// ---------- weapons ----------
const weaponIdsAll = () => Object.keys(IT).filter(id => IT[id].type === 'weapon');
function viewWeapons() {
  const list = /** @type {any} */ (el('div', { class: 'list' }));
  const ids = weaponIdsAll();
  const groups = [...CLASS_IDS, ...new Set(ids.map(id => IT[id].weaponClass).filter(c => !CLASS_IDS.includes(c)))];
  const mine = [ctrl.eq.weapon, ctrl.eq.secondary].filter(id => IT[id] && IT[id].type === 'weapon');
  const row = id => {
    const it = IT[id];
    if (!matches(it.name, weaponOwner(it), it.shape)) return null;
    const pic = Weapons2D.icon(id),
      c = el('canvas', { width: 72, height: 36 });
    if (pic) c.getContext('2d').drawImage(pic, 0, 0, 72, 36);
    return el(
      'button',
      {
        type: 'button',
        class: 'item' + (EDITS.edits.some(e => e.path[1] === 'items' && e.path[2] === id) ? ' changed' : ''),
        onclick: () => editGo('weapon', id),
      },
      c,
      el('b', {}, it.name),
      el('small', {}, 'Tier ' + (it.tier || 1) + ', damage ' + it.damage)
    );
  };
  const group = (name, of) => {
    const rows = of.map(row).filter(Boolean);
    return rows.length ? [el('h3', {}, name), ...rows] : [];
  };
  list.fill = () => {
    const out = [
      ...group('In your hands', mine),
      ...groups.flatMap(c =>
        group(
          CL[c] ? CL[c].name : niceId(c),
          ids.filter(id => IT[id].weaponClass === c)
        )
      ),
    ];
    return out.length ? out : [el('p', {}, 'Nothing matches that.')];
  };
  list.append(...list.fill());
  return [
    panelHead('Weapons', 'Pick one, or click it in the hotbar or satchel.'),
    searchField('Search weapons', list),
    list,
  ];
}
const HIT_LIST = ['goblin', 'skeleton', 'zombie', 'brute', 'troll'].filter(id => EN[id]);
/** Hits at full stamina without bonuses, for the class the weapon belongs to. */
function hitsToKill(it, enemy) {
  const c = CL[it.weaponClass] || ctrl.c,
    ranged = !!it.range,
    dmg = it.damage * (ranged ? 1 : c.meleeDamage || 1);
  return dmg > 0 ? String(Math.ceil(EN[enemy].hp / dmg - 1e-9)) : 'never';
}
/** What the weapon was before the edits: the game's own, or for a new one the weapon it was copied from. */
const weaponBefore = id => {
  const e = findEdit(['stats', 'items', id]);
  return baseValue(['stats', 'items', id]) || baseValue(['stats', 'items', (e && e.copyOf) || '']) || IT[id];
};
function hitsTable(id) {
  const was = weaponBefore(id);
  const row = (tag, ...cells) => el('tr', {}, ...cells.map(c => (c instanceof Node ? c : el(tag, {}, c))));
  return el(
    'table',
    {},
    row('th', 'Hits to kill', 'Before', 'Now'),
    ...HIT_LIST.map(k => {
      const a = hitsToKill(was, k),
        b = hitsToKill(IT[id], k);
      return row('td', EN[k].name, a, el('td', { class: a === b ? '' : 'diff' }, b));
    })
  );
}
function setWeapon(id, field, value) {
  setEdit(['stats', 'items', id, field], value, 'w' + id + field);
}
function weaponField(id, [field, label, step], slider, refresh) {
  const it = IT[id],
    was = weaponBefore(id)[field],
    old = el('small', { class: 'old' });
  const showOld = () => (old.textContent = WT_same(IT[id][field], was) ? '' : 'was ' + showVal(was));
  const done = v => {
    setWeapon(id, field, v);
    showOld();
    refresh();
  };
  showOld();
  const name = el('span', {}, label);
  if (typeof it[field] === 'boolean') {
    const c = el('input', {
      type: 'checkbox',
      checked: it[field],
      'aria-label': label,
      onchange: () => done(c.checked),
    });
    return el('div', { class: 'field' }, name, c, old);
  }
  if (field === 'color') {
    const c = el('input', { type: 'color', value: it.color, 'aria-label': label, oninput: () => done(c.value) });
    return el('div', { class: 'field' }, name, c, old);
  }
  const low = field === 'chopHits' ? 0 : WHOLE.has(field) ? 1 : field === 'speed' || field === 'reach' ? 0.1 : 0;
  // room above the strongest weapon of the game, so there is always somewhere to go
  const top = Math.max(step * 10, it[field] * 1.5, 1.25 * Math.max(...weaponIdsAll().map(w => IT[w][field] || 0)));
  const max = field === 'chopOneHitChance' ? 1 : Math.ceil(top / step) * step;
  const num = el('input', { type: 'number', min: low, step: 'any', value: it[field], 'aria-label': label });
  const bar =
    slider && el('input', { type: 'range', min: 0, max, step, value: it[field], 'aria-label': label + ' slider' });
  const read = (v, from) => {
    if (!Number.isFinite(v)) return;
    v = Math.max(low, field === 'chopOneHitChance' ? Math.min(1, v) : v);
    v = WHOLE.has(field) ? Math.round(v) : Math.round(v * 1000) / 1000;
    if (from !== num) num.value = String(v);
    if (bar && from !== bar) bar.value = String(v);
    done(v);
  };
  num.oninput = () => read(num.valueAsNumber, num);
  num.onchange = () => (num.value = String(IT[id][field]));
  if (bar) bar.oninput = () => read(bar.valueAsNumber, bar);
  return el('div', { class: 'field' }, name, bar, num, old);
}
function viewWeapon() {
  const id = ed.id,
    it = IT[id],
    path = ['stats', 'items', id],
    own = findEdit(path),
    made = !!(own && own.new),
    leaving = !!(own && own.new === null);
  const hits = el('div', {}, hitsTable(id));
  const refresh = () => {
    hits.replaceChildren(hitsTable(id));
    putBack.toggleAttribute('disabled', !changed());
  };
  const changed = () => EDITS.edits.some(e => e.path[1] === 'items' && e.path[2] === id);
  const putBack = btn(made ? 'Delete this copy' : 'Put back', () => {
    markUndo();
    const gone = EDITS.edits.filter(e => e.path[1] === 'items' && e.path[2] === id).map(e => e.path);
    EDITS.edits = EDITS.edits.filter(e => !gone.includes(e.path));
    for (const p of gone) applyEdit(p);
    storeEdits();
    if (IT[id]) drawEdit();
    else editGo('weapons');
  });
  putBack.toggleAttribute('disabled', !changed());
  const name = el('input', {
    class: 'title',
    value: it.name,
    'aria-label': 'Weapon name',
    oninput: () => {
      if (name.value.trim()) setWeapon(id, 'name', name.value.trim());
      refresh();
    },
  });
  const rows = WEAPON_MAIN.concat(WEAPON_RANGED).filter(r => typeof it[r[0]] === 'number');
  const more = el(
    'details',
    { open: ed.more, ontoggle: () => (ed.more = more.open) },
    el('summary', {}, 'More settings')
  );
  more.append(...WEAPON_MORE.filter(r => r[0] in it).map(r => weaponField(id, r, false, refresh)));
  const said = el('small', { class: 'said' });
  const take = btn('Put in my pack', () => {
    said.textContent = autoPlace(ctrl, id) ? 'It is in your satchel.' : 'No room in your satchel.';
  });
  return [
    el(
      'header',
      {},
      btn('‹ All', () => editGo('weapons'), 'small'),
      name,
      el('p', {}, weaponOwner(it))
    ),
    el(
      'div',
      { class: 'list' },
      ...rows.map(r => weaponField(id, r, true, refresh)),
      more,
      hits,
      el('p', { class: 'fine' }, 'At full stamina, without skills or bonuses.')
    ),
    leaving && el('p', { class: 'fine diff' }, 'On your list to be removed. It stays until the change is applied.'),
    el(
      'div',
      { class: 'row' },
      btn('Copy as new weapon', () => copyWeapon(id)),
      take,
      putBack,
      !made && !leaving && btn('Remove', () => (setEdit(path, null), drawEdit()))
    ),
    said,
    noteField('weapon:' + id, 'Weapon, ' + it.name),
  ];
}
function copyWeapon(id) {
  const taken = n => weaponIdsAll().some(w => IT[w].name === n);
  let n = 2;
  const stem = IT[id].name.replace(/ \d+$/, '');
  while (taken(stem + ' ' + n)) n++;
  const src = findEdit(['stats', 'items', id]),
    from = src && src.copyOf ? src.copyOf : id; // a copy of a copy still names the game's own weapon
  let k = 2;
  while (IT[from + '_' + k]) k++;
  const fresh = from + '_' + k;
  setEdit(['stats', 'items', fresh], { ...IT[id], name: stem + ' ' + n }, '', { copyOf: from });
  editGo('weapon', fresh);
  const t = /** @type {HTMLInputElement} */ (editPanel.querySelector('.title'));
  t.focus();
  t.select();
}

// ---------- interiors ----------
/** Look into one version of an interior from wherever you are. The run is put back on the way out. */
let previewTalk = /** @type {any} */ (null);
function lookInside(id, version) {
  leaveScene();
  if (!(interior && interior.preview)) previewTalk = dialogue;
  dialogue = null;
  invOpen = false;
  openProp = null;
  enterInterior(id, version, true);
  ed.view = '';
  drawEdit();
}
function leavePreview() {
  if (!(interior && interior.preview)) return;
  leaveInterior();
  dialogue = previewTalk;
}
function backOutside() {
  leaveScene();
  leavePreview();
  ed.view = '';
  drawEdit();
}
function viewPlaces() {
  const rows = Object.entries(INTERIORS).flatMap(([id, I]) => [
    el('h3', {}, I.name),
    ...Object.keys(I.versions).map(v => {
      const here = interior && interior.id === id && interior.version === v;
      return el(
        'button',
        { type: 'button', class: 'item' + (here ? ' on' : ''), onclick: () => lookInside(id, v) },
        el('b', {}, VERSION_NAMES[v]),
        el(
          'small',
          {},
          { before: 'Clean, at the start', ruined: 'Until you repair it', repaired: 'Scarred, but in use' }[v]
        )
      );
    }),
  ]);
  return [
    panelHead('Interiors', 'Look inside, then click anything in there to note or draw what you want.'),
    el('div', { class: 'list' }, ...rows),
  ];
}

// ---------- notes ----------
/** Write a note about a spot in the world (null: about the game in general). */
function editNoteAt(spot) {
  leaveScene();
  ed.spot = spot;
  ed.view = 'note';
  drawEdit();
  /** @type {HTMLElement} */ (editPanel.querySelector('.note')).focus();
}
function viewNote() {
  const s = ed.spot;
  return [
    panelHead('Note', s ? '' : 'About the game in general. Click a place in the world to pin one there.'),
    el('div', { class: 'list' }, noteField(s ? 'spot:' + s.key : 'general', s ? s.label : 'General', s && s.where)),
  ];
}
function spotAt(sx, sy) {
  const w = pickWorld(sx, sy),
    x = Math.floor(w.x),
    y = Math.floor(w.y);
  if (x < 0 || y < 0 || x >= MW || y >= MH) return null;
  const on = [...structures, ...worldPrefabs].find(p => p.id && x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.d);
  const place = interior
    ? INTERIORS[interior.id].name.toLowerCase() + ' interior, ' + interior.version
    : story
      ? depth === 0
        ? 'home village'
        : story.hex
          ? 'venture hex ' + story.hex
          : 'venture'
      : mode === 'dungeon'
        ? 'floor ' + depth
        : mode;
  const thing = on ? (PREFABS[on.id] ? PREFABS[on.id].name : niceId(on.id)) : 'Ground';
  // the village looks different after the fire, so the same tile takes a second note there
  const burnt = !interior && story && depth === 0 && story.burned ? ' burned' : '';
  // a building is found again by where it stands, whichever of its tiles was clicked
  const at = on && on.site ? ', the one standing at ' + on.site.replace(',', ', ') : '';
  return {
    key: [place + burnt, x, y].join(' '),
    label: thing + at + ': tile ' + x + ', ' + y + ' (' + place + ')',
    where: {
      place,
      ...(interior && { interior: interior.id, version: interior.version }),
      ...(on && on.site && { building: on.site }),
      mode,
      x,
      y,
      thing: on ? on.id : null,
      burned: !!(story && story.burned),
      seed: story ? story.seed : null,
    },
  };
}

// ---------- the list ----------
/** Numbers an old editor.html save keeps from the past, hiding the game's current ones. */
function oldEditorSave() {
  const walk = (a, b) =>
    a && typeof a === 'object' && !Array.isArray(a)
      ? Object.keys(a).reduce((n, k) => n + walk(a[k], b ? b[k] : undefined), 0)
      : WT_same(a, b)
        ? 0
        : 1;
  return WT_stored(WT_KEY) ? walk(WT_DEFAULTS, EDIT_BASE.stats) : 0;
}
function viewChanges() {
  const goTo = e =>
    e.path[0] === 'origins'
      ? openOrigin(e.path[2])
      : e.path[0] === 'stats'
        ? editGo('weapon', e.path[2])
        : lookOwner(e.path)
          ? openLook(lookOwner(e.path))
          : openScene(e.path);
  const rows = EDITS.edits.map(e => {
    const w = editWords(e),
      clash = editClash(e);
    return el(
      'div',
      { class: 'change' },
      el('small', {}, w.kind),
      el(
        'span',
        {},
        w.text,
        clash &&
          el(
            'small',
            { class: 'diff' },
            'An update changed this too' +
              (typeof e.old === 'object' ? '' : ', to ' + showVal(baseValue(e.path))) +
              '. Yours is in use. '
          ),
        clash &&
          btn(
            'Keep mine',
            () => {
              markUndo();
              e.old = WT_copy(baseValue(e.path));
              storeEdits();
              drawEdit();
            },
            'small'
          ),
        clash && btn('Use the update', () => (dropEdit(e.path), drawEdit()), 'small')
      ),
      btn('Go to', () => goTo(e), 'small'),
      btn('Undo', () => (dropEdit(e.path), drawEdit()), 'small')
    );
  });
  const notes = EDITS.notes.map(n =>
    el(
      'div',
      { class: 'change' },
      el('small', {}, 'Note'),
      el(
        'span',
        {},
        n.text,
        el('small', {}, n.about),
        n.why && el('small', {}, 'Why: ' + n.why),
        n.when && el('small', {}, 'When: ' + noteWhen(n)),
        (n.pics || []).length > 0 && el('span', { class: 'pics' }, ...n.pics.map(p => picThumb(p.id)))
      ),
      btn('Delete', () => (setNote(n.id, n.about, { text: '', why: '' }, undefined, []), drawEdit()), 'small')
    )
  );
  const old = oldEditorSave(),
    any = rows.length + notes.length > 0;
  const say = t => {
    ed.said = t;
    drawEdit();
  };
  const copy = btn(
      'Copy for Claude',
      async () =>
        say(
          (await copyEdits())
            ? sheets
              ? 'Copied. Paste it in the project chat, then copy the pictures.'
              : 'Copied. Paste it in the project chat.'
            : 'The browser blocked copying. Use Save file.'
        ),
      'main'
    ),
    file = btn('Save file', saveEditFile),
    sheets = sheetCount(),
    k = ed.sheet % Math.max(1, sheets);
  const pictures =
    sheets > 0 &&
    btn(sheets > 1 ? 'Copy pictures ' + (k + 1) + ' of ' + sheets : 'Copy pictures', async () => {
      const ok = await copySheet(k);
      ed.sheet = k + 1;
      say(
        !ok
          ? 'The browser blocked copying, so it was saved as a picture file. Drag it into the chat.'
          : k + 1 < sheets
            ? 'Copied. Paste it into the same message, then copy the next one.'
            : 'Copied. Paste it into the same message.'
      );
    });
  copy.toggleAttribute('disabled', !any);
  file.toggleAttribute('disabled', !any);
  return [
    panelHead(
      'Your changes',
      any
        ? 'Saved as you go. A change leaves this list once it is part of the game.'
        : 'Nothing yet. Click a person, a weapon or a line of dialogue to start.'
    ),
    el('div', { class: 'list' }, ...rows, ...notes),
    old > 0 &&
      el(
        'p',
        { class: 'fine' },
        'The old editor saved its own numbers in this browser, and ' + old + ' differ from the game’s. ',
        btn(
          'Use the game’s numbers',
          () => {
            // kept under another name, not thrown away
            localStorage.setItem(WT_KEY + '-backup', localStorage.getItem(WT_KEY));
            localStorage.removeItem(WT_KEY);
            say('Done. Reload the page to see the game’s numbers.');
          },
          'small'
        )
      ),
    el('div', { class: 'row' }, copy, pictures, file, el('span', { class: 'said', role: 'status' }, ed.said)),
  ];
}

// ---------- pointing at things in the world ----------
/** What is under the cursor: { rect, label, go }. */
function editPick(sx, sy) {
  if (ed.view === 'origins') return originEditPick(sx, sy);
  const inside = r => sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h;
  const forWeapon = (id, rect) =>
    IT[id] && IT[id].type === 'weapon' ? { rect, label: IT[id].name, go: () => editGo('weapon', id) } : null;
  if (dialogue && dialogue.kind === 'talk') {
    const B = dialogueBox();
    if (inside(B))
      return dialogue.src && ed.view !== 'scene'
        ? { rect: B, label: 'This line', go: () => openScene(dialogue.src, dialogue.at + dialogue.i) }
        : null;
  } else if (dialogue) return null;
  if (invOpen) {
    const L = invLayout(),
      cell = (gx, gy, e) => {
        const [w, h] = dims(e.id, e.rot);
        return { x: gx + e.x * CELL, y: gy + e.y * CELL, w: w * CELL, h: h * CELL };
      };
    if (inside({ x: L.x, y: L.y, w: L.pw, h: L.ph })) {
      const hit = invHit(L, sx, sy);
      if (!hit) return null;
      if (hit.slot) return forWeapon(ctrl.eq[hit.slot], L.slots[hit.slot]);
      return hit.entry ? forWeapon(hit.entry.id, cell(L.gx, L.gy, hit.entry)) : null;
    }
    if (openProp) {
      const P = propLayout(L);
      if (inside({ x: P.x, y: P.y, w: P.pw, h: P.ph })) {
        const e = gridHit(openProp, P.gx, P.gy, sx, sy);
        return e && e !== 'empty' ? forWeapon(e.id, cell(P.gx, P.gy, e)) : null;
      }
    }
  }
  const belt = beltHit(sx, sy);
  if (belt >= 0) {
    const w = beltWidth();
    return belt < 2
      ? forWeapon(ctrl.eq[beltHands[belt]], { x: (VW - w) / 2 + (belt * w) / 4, y: VH - 94, w: w / 4, h: 62 })
      : null;
  }
  const bodies = (story && depth === 0 ? residents : [])
    .concat(/** @type {any} */ (party))
    .sort((a, b) => b.x + b.y - a.x - a.y);
  for (const o of bodies) {
    const s = toScreenZ(o.x, o.y, o.z || 0),
      k = o.size && o.npc ? o.size : 1,
      rect = { x: s.x - 24 * k, y: s.y - 72 * k, w: 48 * k, h: 80 * k };
    if (!inside(rect)) continue;
    const who = lookOfBody(/** @type {any} */ (o));
    if (who && lookPath(who)) return { rect, label: o.name, go: () => openLook(who) };
    return forWeapon(o.eq.weapon, rect);
  }
  const spot = spotAt(sx, sy);
  if (!spot) return null;
  const x = spot.where.x,
    y = spot.where.y,
    s = toScreenZ(x + 0.5, y + 0.5, floorZAt(x, y));
  return {
    rect: { x: s.x - HW, y: s.y - HH, w: HW * 2, h: HH * 2 },
    tile: true,
    label: 'Note here',
    go: () => editNoteAt(spot),
  };
}
editLayer.addEventListener('mousemove', e => {
  mouse.sx = e.clientX;
  mouse.sy = e.clientY;
  const p = editPick(e.clientX, e.clientY);
  editHover.hidden = !p;
  if (!p) return;
  Object.assign(editHover.style, {
    left: p.rect.x + 'px',
    top: p.rect.y + 'px',
    width: p.rect.w + 'px',
    height: p.rect.h + 'px',
  });
  editHover.className = p.tile ? 'tile' : '';
  editHover.replaceChildren(el('span', {}, p.label));
});
editLayer.addEventListener('click', e => {
  const p = editPick(e.clientX, e.clientY);
  if (p) p.go();
});
addEventListener('resize', () => {
  if (editOn) drawEdit();
});
