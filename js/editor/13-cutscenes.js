// Editor: Cutscenes tab — list, timeline blocks, step inspector, Copy for Claude.
const CUT_KEY = 'wt-cutscenes-v1';
let cutDefs = {},
  cutDef = {},
  cutSel = '',
  cutPlay = false,
  cutT = 0;
function cutBase() {
  const o = {};
  for (const [id, raw] of Object.entries(window.WT_CUTSCENES_DEFAULT || {})) {
    const s = typeof cutsceneFitScene === 'function' ? cutsceneFitScene(raw) : raw;
    if (s) o[id] = WT_copy(s);
  }
  return o;
}
function cutLoadSaved() {
  try {
    return JSON.parse(localStorage.getItem(CUT_KEY) || '{}');
  } catch {
    return {};
  }
}
function cutMerge() {
  cutDefs = cutBase();
  const saved = cutLoadSaved();
  for (const [id, v] of Object.entries(saved))
    if (v && v.format === 'whiskeytunnels-cutscene-v1') cutDefs[id] = WT_fitCutscene(v, cutDefs[id]) || cutDefs[id];
}
/** Push in-memory edits (including the selected scene) into localStorage before an in-game preview iframe loads. */
function cutsceneSyncPreviewStorage() {
  const saved = cutLoadSaved();
  for (const [id, v] of Object.entries(cutEdits())) saved[id] = v;
  if (cutSel && cutDefs[cutSel]) saved[cutSel] = cutDefs[cutSel];
  keep(CUT_KEY, Object.keys(saved).length ? saved : null);
}
let cutPreviewOverlay = null;
function cutsceneClosePreview() {
  if (!cutPreviewOverlay) return;
  cutPreviewOverlay.remove();
  cutPreviewOverlay = null;
  cutPlay = false;
  cutUI();
}
function cutsceneOpenPreview() {
  if (!cutSel || !cutDefs[cutSel]) return;
  cutsceneSyncPreviewStorage();
  cutPlay = false;
  const at = cutT > 0 ? '&cutsceneAt=' + encodeURIComponent(String(cutT)) : '';
  const src = 'index.html?noattract=1&cutscenePreview=' + encodeURIComponent(cutSel) + at;
  cutPreviewOverlay = el('div', { id: 'cutPreviewOverlay', role: 'dialog', 'aria-modal': 'true' });
  const frame = el('iframe', { title: 'Cutscene preview', src, width: '100%', height: '100%' });
  const bar = el('div', { className: 'cutPreviewBar' });
  bar.append(
    el('span', { textContent: cutDefs[cutSel].title || cutSel }),
    el('button', {
      type: 'button',
      className: 'quiet',
      textContent: 'Close (Esc)',
      onclick: () => cutsceneClosePreview(),
    })
  );
  cutPreviewOverlay.append(frame, bar);
  document.body.append(cutPreviewOverlay);
}
addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.t !== 'wt-cutscene-preview-done') return;
  cutsceneClosePreview();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && cutPreviewOverlay) {
    e.preventDefault();
    cutsceneClosePreview();
  }
});
function WT_fitCutscene(v, base) {
  const s = typeof cutsceneFitScene === 'function' ? cutsceneFitScene(v) : null;
  return s || (base ? WT_copy(base) : null);
}
cutMerge();
function cutChanged(id) {
  const b = cutBase()[id],
    n = cutDefs[id];
  return !!b && !!n && !WT_same(b, n);
}
function cutEdits() {
  const out = {};
  for (const id of Object.keys(cutDefs)) if (cutChanged(id)) out[id] = cutDefs[id];
  return out;
}
registerSaver('cutscenes', () => {
  const e = cutEdits();
  keep(CUT_KEY, Object.keys(e).length ? e : null);
});
function cutTracks(scene) {
  const rows = new Set(['camera', 'dialogue', 'sound', 'fade']);
  for (const st of scene.steps)
    if (st.who) rows.add(st.who);
    else if (st.op === 'say') rows.add('dialogue');
  return [...rows];
}
function cutStepTrack(st) {
  if (st.op === 'say') return 'dialogue';
  if (st.op === 'camera') return 'camera';
  if (st.op === 'fade') return 'fade';
  if (st.op === 'sound') return 'sound';
  return st.who || 'camera';
}
function cutLen(scene) {
  let m = 4;
  for (const st of scene.steps) {
    const end = st.at + (st.dur || st.op === 'walk' ? 1.5 : st.op === 'wait' ? st.dur || 1 : 0.35);
    if (end > m) m = end;
  }
  return m + 1;
}
function cutList() {
  const box = $('cutItems'),
    f = ($('cutFilter')?.value || '').toLowerCase();
  box.replaceChildren();
  for (const id of Object.keys(cutDefs).sort()) {
    const s = cutDefs[id];
    if (f && !(id + ' ' + s.title).toLowerCase().includes(f)) continue;
    const b = el('button', { className: (id === cutSel ? 'on' : '') + (cutChanged(id) ? ' changed' : '') });
    b.append(el('span', { textContent: s.title || id }));
    b.append(el('i', { textContent: s.placeholder ? 'placeholder' : 'final' }));
    b.onclick = () => {
      cutSel = id;
      cutT = 0;
      cutPlay = false;
      cutUI();
    };
    box.append(b);
  }
}
function cutInspector(E, st, idx) {
  const box = el('div', { className: 'cutInspector' });
  const row = (k, val, on) => {
    const inp = el('input', { value: val ?? '', oninput: () => on(inp.value) });
    box.append(lab(k, inp));
  };
  row('op', st.op, v => (st.op = v));
  row('at', String(st.at), v => (st.at = +v || 0));
  if (st.who !== undefined) row('who', st.who, v => (st.who = v));
  if (st.x !== undefined) row('x', String(st.x), v => (st.x = +v));
  if (st.y !== undefined) row('y', String(st.y), v => (st.y = +v));
  if (st.face !== undefined) row('face', String(st.face), v => (st.face = +v));
  if (st.event !== undefined) row('event', st.event, v => (st.event = v));
  if (st.line !== undefined) row('line', String(st.line), v => (st.line = +v | 0));
  if (st.mode !== undefined) row('mode', st.mode, v => (st.mode = v));
  if (st.dur !== undefined) row('dur', String(st.dur), v => (st.dur = +v));
  if (st.speed !== undefined) row('speed', String(st.speed), v => (st.speed = +v));
  if (st.zoom !== undefined) row('zoom', String(st.zoom), v => (st.zoom = +v));
  if (st.expression !== undefined) row('expression', st.expression, v => (st.expression = v));
  if (st.id !== undefined) row('sound id', st.id, v => (st.id = v));
  box.append(
    el('button', {
      className: 'quiet',
      textContent: 'Delete step',
      onclick: () => {
        cutDefs[cutSel].steps.splice(idx, 1);
        changed();
        cutUI();
      },
    })
  );
  E.append(box);
}
function cutTimeline(E, scene) {
  const len = cutLen(scene),
    tracks = cutTracks(scene),
    cv = el('canvas', { width: 1040, height: 24 + tracks.length * 28 }),
    pad = 16,
    X = t => pad + (t / len) * (cv.width - pad * 2),
    rowH = 28;
  cv.oncontextmenu = e => e.preventDefault();
  cv.onpointerdown = e => {
    if (e.button === 2) return;
    const r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) * cv.width) / r.width,
      y = ((e.clientY - r.top) * cv.height) / r.height;
    const row = Math.floor((y - 20) / rowH);
    if (row < 0 || row >= tracks.length) {
      cutT = ((x - pad) / (cv.width - pad * 2)) * len;
      cutPlay = false;
      cutDrawTimeline();
      return;
    }
    const track = tracks[row];
    const hit = scene.steps.findIndex(st => cutStepTrack(st) === track && Math.abs(X(st.at) - x) < 14);
    if (hit >= 0 && e.button === 0) cutInspector(E, scene.steps[hit], hit);
  };
  function cutDrawTimeline() {
    const c = cv.getContext('2d');
    c.fillStyle = '#1a1816';
    c.fillRect(0, 0, cv.width, cv.height);
    c.strokeStyle = '#3a3530';
    c.beginPath();
    c.moveTo(pad, 18);
    c.lineTo(cv.width - pad, 18);
    c.stroke();
    tracks.forEach((tr, i) => {
      const y = 22 + i * rowH;
      c.fillStyle = '#8a8278';
      c.font = '11px system-ui';
      c.fillText(tr, 4, y + 16);
      for (const st of scene.steps) {
        if (cutStepTrack(st) !== tr) continue;
        const x = X(st.at),
          w = Math.max(10, (st.dur || 0.3) * ((cv.width - pad * 2) / len));
        c.fillStyle = tr === 'dialogue' ? '#6a5a8a' : '#4a6a5a';
        c.fillRect(x, y + 4, w, rowH - 8);
        c.fillStyle = '#e8e0d4';
        c.fillText(st.op, x + 4, y + 18);
      }
    });
    const ph = X(cutT);
    c.strokeStyle = '#f0c070';
    c.beginPath();
    c.moveTo(ph, 0);
    c.lineTo(ph, cv.height);
    c.stroke();
  }
  cutDrawTimeline();
  E.append(cv);
  const bar = el('div', { className: 'stageBar' });
  const play = el('button', {
    id: 'cutPlay',
    className: 'go',
    textContent: cutPlay ? 'Pause' : 'Play',
    onclick: () => {
      cutPlay = !cutPlay;
      play.textContent = cutPlay ? 'Pause' : 'Play';
    },
  });
  bar.append(
    play,
    el('button', {
      className: 'quiet',
      textContent: 'Add step',
      onclick: () => {
        scene.steps.push({ at: cutT, op: 'wait', dur: 1 });
        changed();
        cutUI();
      },
    }),
    el('button', {
      type: 'button',
      className: 'quiet',
      textContent: 'Preview scene',
      onclick: () => cutsceneOpenPreview(),
    })
  );
  E.append(bar);
  line = {
    draw() {
      if (cutPlay) {
        cutT += 0.016 * (stage.speed || 0.5);
        if (cutT > len) {
          cutT = 0;
          cutPlay = false;
          play.textContent = 'Play';
        }
        cutDrawTimeline();
      }
    },
  };
}
function cutPanel() {
  const E = $('cutEdit');
  E.replaceChildren();
  const s = cutDefs[cutSel];
  if (!s) return E.append(el('p', { textContent: 'Pick a scene from the list.' }));
  E.append(
    panelHead(
      s.title + (s.placeholder ? ' (placeholder)' : ''),
      cutChanged(cutSel),
      () => {
        cutDefs[cutSel] = WT_copy(cutBase()[cutSel]);
        changed();
        cutUI();
      },
      'Event ' + s.eventId + ' · map ' + s.map
    )
  );
  const tools = el('div', { className: 'mbar' });
  tools.append(
    lab(
      'Placeholder (agents may edit)',
      el('input', {
        type: 'checkbox',
        checked: !!s.placeholder,
        onchange: e => {
          s.placeholder = e.target.checked;
          changed();
          cutList();
        },
      })
    ),
    el('button', {
      className: 'quiet',
      textContent: 'Duplicate',
      onclick: () => {
        const id = cutSel + '_copy';
        cutDefs[id] = WT_copy(s);
        cutDefs[id].id = cutDefs[id].title = id;
        cutDefs[id].placeholder = true;
        cutSel = id;
        changed();
        cutUI();
      },
    }),
    el('button', {
      className: 'quiet',
      textContent: 'Rename id',
      onclick: () => {
        const n = prompt('Scene id', cutSel);
        if (!n || n === cutSel || cutDefs[n]) return;
        cutDefs[n] = cutDefs[cutSel];
        cutDefs[n].id = n;
        delete cutDefs[cutSel];
        cutSel = n;
        changed();
        cutUI();
      },
    }),
    el('button', {
      className: 'quiet',
      textContent: 'Copy for Claude',
      onclick: () => {
        const txt =
          '# Cutscene ' +
          cutSel +
          '\n\n```json\n' +
          JSON.stringify(cutDefs[cutSel], null, 2) +
          '\n```\n\nDialogue lines stay in data/story.json; edit text in the dialogue editor.';
        navigator.clipboard.writeText(txt);
        toast('Copied scene JSON for the chat.');
      },
    })
  );
  E.append(tools);
  cutTimeline(E, s);
  E.append(
    el('p', {
      className: 'note',
      textContent:
        'Preview scene plays your edits on the home village map (letterbox, dialogue, camera). The playhead time is where playback starts. Export saves JSON; agents can also use tools/cutscene-preview.js.',
    })
  );
}
function cutUI() {
  if ($('cutscenes').hidden) return;
  if (!cutSel || !cutDefs[cutSel]) cutSel = Object.keys(cutDefs)[0] || '';
  cutList();
  cutPanel();
  setTabDirty('cutscenes', Object.keys(cutEdits()).length > 0);
}
$('cutFilter') && ($('cutFilter').oninput = cutList);
function cutNewScene() {
  const id = 'scene_' + ((Object.keys(cutDefs).length + 1) | 0);
  cutDefs[id] = {
    format: 'whiskeytunnels-cutscene-v1',
    id,
    title: 'New scene',
    eventId: id,
    placeholder: true,
    map: 'home',
    steps: [{ at: 0, op: 'fade', mode: 'in', dur: 0.5 }],
  };
  cutSel = id;
  changed();
  cutUI();
}
$('cutNew') && ($('cutNew').onclick = cutNewScene);
if (typeof openTab === 'function') openTab(location.hash.slice(1) || 'stats');
