// Edit mode: the versions of the open scene, under its lines. What it said before, who asked for the change, why, and what is
// true in the story when it plays. Written down in data/dialogue by tools/dialogue.js, and fetched only when a scene is opened.

/** Every change, oldest first; null until fetched. */
let lineChanges = /** @type {any[] | null} */ (null);
let lineChangesAsked = false;
function fetchLineChanges() {
  if (lineChangesAsked) return;
  lineChangesAsked = true;
  const get = f =>
    fetch('data/dialogue/' + f + '?v=' + WT_V).then(r => {
      if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
      return r.text();
    });
  get('files.txt')
    .then(list => Promise.all(list.split('\n').filter(Boolean).map(get)))
    .then(files => {
      lineChanges = files.map(f => JSON.parse(f)).sort((a, b) => a.at.localeCompare(b.at));
      if (editOn && ed.view === 'scene') fillVersions();
    })
    .catch(() => {
      lineChangesAsked = false; // offline: try again with the next scene
      const box = editPanel.querySelector('.history');
      if (box) box.replaceChildren(el('p', {}, 'The versions could not be loaded.'));
    });
}
/** The versions of a scene, newest first, each with the lines it had (undefined: not kept). */
function lineVersions(path) {
  const key = pathKey(path.slice(1)),
    list = (lineChanges || []).filter(c => c.scenes[key]);
  return list
    .map((c, i) => ({
      n: i + 1,
      title: c.title,
      at: c.at,
      asked: c.asked,
      why: c.scenes[key].why || c.why,
      context: c.scenes[key].context || c.context,
      lines:
        i + 1 < list.length
          ? list[i + 1].scenes[key].was
          : (baseValue(path) || []).map(l => (typeof l === 'string' ? l : l.speaker + ': ' + l.text)),
    }))
    .reverse();
}
function fillVersions() {
  const box = editPanel.querySelector('.history');
  if (!box || !lineChanges) return;
  const part = (name, text) => el('p', {}, el('b', {}, name + ' '), text);
  const said = text => {
    const m = isScene(ed.path) && /^([^:]+): ([^]*)$/.exec(text);
    return el('p', { class: 'said' }, m ? el('b', {}, speakerName(m[1]) + ' ') : '', m ? m[2] : text);
  };
  const list = lineVersions(ed.path);
  box.replaceChildren(
    ...list.map((v, i) =>
      el(
        'details',
        { open: i === 0 },
        el('summary', {}, 'Version ' + v.n + (i ? '' : ' (now)') + ': ' + v.title),
        part('Why', v.why),
        part('True when it plays', v.context),
        part('Asked by', v.asked),
        part('Date', new Date(v.at).toLocaleDateString()),
        // the lines of the newest version are the ones above
        ...(i ? (v.lines || ['The words were not kept.']).map(said) : [])
      )
    ),
    ...(list.length ? [] : [el('p', {}, 'Nothing written down about this scene yet.')])
  );
}
/** The part of the scene panel that holds them. */
function versionsField() {
  fetchLineChanges();
  if (lineChanges) queueMicrotask(fillVersions); // once the panel is on the page
  return el(
    'section',
    { class: 'field2' },
    el('span', {}, 'Versions'),
    el('div', { class: 'history' }, el('p', {}, 'Loading…'))
  );
}
