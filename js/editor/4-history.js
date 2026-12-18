// Editor: undo / redo for the Maps and Animations tabs.
// ---------- undo / redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z) for the Maps and Animations tabs ----------
// Each tab keeps snapshots per entry (one map, one action). Edits are grouped: a paint stroke or a
// drag is one step, and quick slider changes merge into one step after a short pause.
let mouseHeld = false;
addEventListener('mousedown', () => (mouseHeld = true), true);
addEventListener('mouseup', () => {
  mouseHeld = false;
  mapHist.commit();
  anHist.commit();
});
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
      return [undo.length, redo.length];
    },
  };
  return H;
}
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
{
  const ms = mapStatus,
    as = anStatus;
  // wrap the status functions so every edit also records an undo step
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
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['range', 'checkbox', 'file'].includes(t.type))))
    return; // let text boxes undo their own typing
  const H = !$('maps').hidden ? mapHist : !$('anims').hidden ? anHist : null;
  if (!H) return;
  e.preventDefault();
  H.step(k === 'z' && !e.shiftKey);
});
$('anResetAll').onclick = () => {
  if (!confirm('Put every animation back to the defaults?')) return;
  localStorage.removeItem(WT_ANIMS_KEY);
  anims = JSON.parse(JSON.stringify(anDef));
  anStatus(false);
  animUI();
};
$('save').addEventListener('click', () => $('anSave').click());
anStatus(false);
