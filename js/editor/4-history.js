// Editor: universal undo / redo (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z) across all tabs.
// Each tab registers a history controller. Edits are grouped: a paint stroke or drag is one step,
// and quick slider or field changes merge into one step after a short pause.
let mouseHeld = false;
/** @type {Record<string, { commit(): void; mark(): void; step(back: boolean): boolean; counts: [number, number] }>} */
const tabHists = {};
function registerTabHist(tabIds, hist) {
  for (const id of Array.isArray(tabIds) ? tabIds : [tabIds]) tabHists[id] = hist;
}
function commitAllHists() {
  for (const h of new Set(Object.values(tabHists))) h.commit();
}
addEventListener('mousedown', () => (mouseHeld = true), true);
addEventListener('mouseup', () => {
  mouseHeld = false;
  commitAllHists();
});
addEventListener(
  'focusin',
  e => {
    const t = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (e.target);
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) t.dataset.wtFocusVal = t.value;
  },
  true
);

function makeHist(dict, apply) {
  const strs = () => {
    const d = dict(),
      o = {};
    for (const k of Object.keys(d)) o[k] = JSON.stringify(d[k]);
    return o;
  };
  let snap = strs(),
    timer = 0;
  const undo = [],
    redo = [];
  const H = {
    commit() {
      clearTimeout(timer);
      if (mouseHeld) return; // finish the stroke first
      const cur = strs(),
        b = {},
        a = {};
      let n = 0;
      for (const k of new Set([...Object.keys(snap), ...Object.keys(cur)]))
        if (snap[k] !== cur[k]) {
          b[k] = snap[k] ?? null;
          a[k] = cur[k] ?? null;
          n++;
        }
      if (!n) return;
      undo.push({ b, a });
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
      const st = back ? e.b : e.a,
        d = dict();
      for (const [k, v] of Object.entries(st)) {
        if (v === null) delete d[k];
        else d[k] = JSON.parse(v);
      }
      (back ? redo : undo).push(e);
      snap = strs();
      apply(Object.keys(st));
      return true;
    },
    get counts() {
      return /** @type {[number, number]} */ ([undo.length, redo.length]);
    },
  };
  return H;
}

function makeSnapHist(readSnap, applySnap) {
  let snap = JSON.stringify(readSnap()),
    timer = 0;
  const undo = [],
    redo = [];
  const H = {
    reset() {
      clearTimeout(timer);
      snap = JSON.stringify(readSnap());
      undo.length = 0;
      redo.length = 0;
    },
    commit() {
      clearTimeout(timer);
      if (mouseHeld) return;
      const cur = JSON.stringify(readSnap());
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
      applySnap(JSON.parse(next));
      return true;
    },
    get counts() {
      return /** @type {[number, number]} */ ([undo.length, redo.length]);
    },
  };
  return H;
}

const statsHist = makeSnapHist(
  () => data,
  next => {
    data = next;
    build();
    setDirty(true);
  }
);
const mapHist = makeHist(
  () => maps,
  ids => {
    if (!maps[curMap]) curMap = maps[ids[0]] ? ids[0] : 'waves';
    else if (ids.length === 1 && maps[ids[0]]) curMap = ids[0];
    mapStatus(true);
    drawMap();
  }
);
const anHist = makeHist(
  () => anims,
  ids => {
    if (ids.length === 1 && anims[ids[0]]) anSel = ids[0];
    const A = anims[anSel];
    if (A && A.keys) anKey = Math.min(anKey, A.keys.length - 1);
    anStatus(true);
    animUI();
  }
);
registerTabHist(['stats', 'assets', 'json'], statsHist);
registerTabHist('maps', mapHist);
registerTabHist('anims', anHist);

{
  const sd = setDirty,
    ms = mapStatus,
    as = anStatus;
  // wrap the status functions so every edit also records an undo step
  // @ts-expect-error reassigning a function declaration is intended here
  setDirty = d => {
    sd(d);
    if (d) statsHist.mark();
  };
  // @ts-expect-error reassigning a function declaration is intended here
  mapStatus = d => {
    ms(d);
    mapHist.mark();
  };
  // @ts-expect-error see above
  anStatus = d => {
    as(d);
    anHist.mark();
  };
}

function activeTabHist() {
  for (const id of Object.keys(tabHists)) {
    const el = $(id);
    if (el && !el.hidden) return tabHists[id];
  }
  return null;
}

addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  const t = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (e.target);
  const isTextInput =
    t &&
    (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['range', 'checkbox', 'file', 'color'].includes(t.type)));
  // Let text boxes undo their own in-progress typing; once unmodified (or blurred), undo editor history.
  if (isTextInput && t.dataset.wtFocusVal !== undefined && t.value !== t.dataset.wtFocusVal) return;
  const H = activeTabHist();
  if (!H) return;
  e.preventDefault();
  H.step(k === 'z' && !e.shiftKey);
});

if ($('undoBtn')) $('undoBtn').onclick = () => activeTabHist()?.step(true);
if ($('redoBtn')) $('redoBtn').onclick = () => activeTabHist()?.step(false);

$('anResetAll').onclick = () => {
  if (!confirm('Put every animation back to the defaults?')) return;
  localStorage.removeItem(WT_ANIMS_KEY);
  anims = JSON.parse(JSON.stringify(anDef));
  anStatus(false);
  animUI();
};
$('save').addEventListener('click', () => $('anSave').click());
anStatus(false);
