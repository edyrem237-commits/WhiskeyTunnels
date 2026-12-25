// Editor: Export and Import for everything at once, and the Changes tab. Export writes one file with only what differs
// from the game; Import takes that file or any older export, and leaves out whatever the game could not run with.
const EDITOR_FORMAT = 'whiskeytunnels-editor-v1';
async function exportAll() {
  const sounds = await soundPart(),
    skills = skillDrafts.collect(DEF.classes),
    now = anEdits();
  // boards that are as the game has them stay out
  for (const [cid, c] of Object.entries(skills.classes)) {
    const own = part => WT_same(c[part], skillDrafts.fit(skillDrafts.base(cid, part), part)) || WT_same(c[part], skillDrafts.base(cid, part)); // prettier-ignore
    if (['tree', 'skills', 'notes'].every(own)) delete skills.classes[cid];
  }
  /** @type {any} */
  const out = { format: EDITOR_FORMAT };
  const stats = WT_diff(DEF, data),
    m = WT_setDiff(WT_MAPS_DEFAULT, maps, 'maps'),
    p = WT_setDiff(WT_PREFABS_DEFAULT, prefabs, 'prefabs');
  if (stats) out.stats = stats;
  if (Object.keys(now).length) out.animations = now;
  if (m) out.maps = m;
  if (p) out.prefabs = p;
  if (sounds) out.sounds = sounds;
  if (Object.keys(skills.classes).length) out.skills = skills;
  if (Object.keys(out).length === 1) return toast('Nothing to export: everything is as the game has it.');
  if (runCheck().some(x => x.level === 'error')) return toast('Fix the errors in the list first, then export.', true);
  $('problems').hidden = true;
  downloadJSON('whiskeytunnels-changes.json', out);
  toast('Exported. Send the file in the project chat to have it built into the game.');
}
/** Take over one kind of export. Returns [what came in, how many parts were left out]. */
const TAKE = {
  stats(j) {
    const laid = WT_merge(DEF, j),
      fit = WT_fitData(laid),
      count = d => (d && typeof d === 'object' && !Array.isArray(d) ? Object.values(d).reduce((n, v) => n + count(v), 0) : d === undefined ? 0 : 1); // prettier-ignore
    data = WT_copy(fit);
    build();
    setDirty(true);
    return ['stats', count(WT_diff(laid, fit))];
  },
  animations(j) {
    let left = 0;
    for (const [id, v] of Object.entries(j))
      if (Object.hasOwn(anims, id) && v?.kind === anims[id].kind) {
        anims[id] = WT_fitAnim(v, anDef[id]);
        if (Object.keys(anStrip(v)).some(k => k in anims[id] && !WT_same(v[k], anims[id][k]))) left++;
      } else left++;
    anStatus(true);
    return ['animations', left];
  },
  maps(j) {
    let left = 0,
      last = '';
    for (const [id, m] of Object.entries(j.maps || {})) {
      const ok = WT_fitMap(m, id);
      if (ok) maps[(last = id)] = ok;
      else left++;
    }
    for (const id of j.removed || []) if (/^floor\d+$/.test(id)) delete maps[id];
    if (last) curMap = last;
    mapStatus(true);
    return ['maps', left];
  },
  prefabs(j) {
    let left = 0;
    for (const [id, p] of Object.entries(j.prefabs || {})) {
      const ok = WT_fitPrefab(p, id);
      if (ok) prefabs[(curPrefab = id)] = ok;
      else left++;
    }
    for (const id of j.removed || []) if (Object.hasOwn(prefabs, id)) delete prefabs[id];
    curBoxIdx = 0;
    pfMark();
    return ['prefabs', left];
  },
  sounds: async j => ['sounds', await importSounds(j)],
  skills(j) {
    let left = 0;
    for (const [cid, c] of Object.entries(j.classes || {}))
      for (const part of ['tree', 'skills', 'notes']) {
        const ok = Object.hasOwn(DEF.classes, cid) && c && skillDrafts.fit(c[part], part);
        if (ok) skillDrafts.save(cid, part, ok, null);
        else left++;
      }
    return ['skill boards', left];
  },
};
/** What an export file holds, as [[kind, content]]. Throws a message for the designer. */
function readExport(j) {
  const no = 'That is not a file from this editor.';
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error(no);
  if (j.format === EDITOR_FORMAT)
    return Object.keys(TAKE)
      .filter(k => j[k] && typeof j[k] === 'object')
      .map(k => [k, j[k]]);
  if (j.format === WT_EDITS_FORMAT)
    throw new Error('That file is from edit mode in the game. Send it in the project chat.');
  if (j.format === 'whiskeytunnels-skill-drafts-v1') return [['skills', j]];
  if (j.format === 'whiskeytunnels-prefabs-v1') return [['prefabs', j]];
  if (j.type === 'whiskeytunnels-animations') return [['animations', j.actions || {}]];
  if (j.type === 'whiskeytunnels-sounds') return [['sounds', j]];
  if (Array.isArray(j.rows)) {
    const { id, ...map } = j;
    return [['maps', { maps: { [String(id || curMap)]: map } }]];
  }
  if (Array.isArray(j.views)) throw new Error('That is a character. Import it on the Character Designer tab.');
  if (Object.keys(j).some(k => Object.hasOwn(DEF, k))) return [['stats', j]];
  throw new Error(no);
}
async function importFile(f) {
  try {
    if (f.size > 150e6) throw new Error('That file is too big.');
    let j;
    try {
      j = JSON.parse(await f.text());
    } catch {
      throw new Error('That file is not valid JSON.');
    }
    const parts = readExport(j);
    if (!parts.length) throw new Error('There is nothing in that file.');
    const got = [];
    let left = 0;
    for (const [kind, v] of parts) {
      const [name, n] = await TAKE[kind](v);
      got.push(name);
      left += n;
    }
    commitAllHists();
    openTab(location.hash.slice(1) || 'stats');
    toast(
      'Imported ' + got.join(', ') + '. Press Save to keep it.' +
        (left ? ' ' + left + (left === 1 ? ' part was' : ' parts were') + ' damaged or unknown and left out.' : ''),
      left > 0
    ); // prettier-ignore
  } catch (e) {
    toast(e.message, true);
  }
}
$('export').onclick = exportAll;
$('import').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) await importFile(f);
};

// ---------- changes ----------
/** Every changed value as [path, old, new]. */
function changeList(base, now, path = []) {
  if (Array.isArray(base) || !base || typeof base !== 'object') return WT_same(base, now) ? [] : [[path, base, now]];
  return Object.keys(base).flatMap(k => changeList(base[k], now[k], [...path, k]));
}
function changesUI() {
  const box = $('changeList');
  if ($('changes').hidden) return;
  box.replaceChildren();
  const short = v => {
    const t = typeof v === 'string' ? v : JSON.stringify(v);
    return t.length > 70 ? t.slice(0, 70) + '…' : t;
  };
  const group = (title, rows) => {
    if (!rows.length) return;
    const s = el('section', {}, el('h2', { textContent: title + ' (' + rows.length + ')' }));
    for (const [name, was, is, undo] of rows.slice(0, 500))
      s.append(
        el(
          'div',
          { className: 'change' },
          el('b', { textContent: name }),
          el('span', {
            textContent:
              was === null || Array.isArray(was) ? (was === null ? is : 'changed') : short(was) + ' → ' + short(is),
          }),
          el('button', {
            className: 'quiet',
            textContent: 'Undo',
            onclick: () => {
              undo();
              changesUI();
            },
          })
        )
      );
    box.append(s);
  };
  group(
    'Stats, combos and guard',
    changeList(DEF, data).map(([p, was, is]) => [
      p.map(label).join(' › '),
      was,
      is,
      () => {
        at(data, p.slice(0, -1))[p.at(-1)] = WT_copy(was);
        build();
        setDirty(true);
      },
    ])
  );
  group(
    'Animations',
    Object.keys(anEdits()).map(id => [
      LIVE_POSES[id] || anims[id].label,
      null,
      'changed',
      () => {
        anims[id] = WT_copy(anDef[id]);
        anStatus(true);
      },
    ])
  );
  const sets = (title, base, now, back) => {
    const d = WT_setDiff(base, now, 'x');
    if (!d) return;
    group(
      title,
      [...Object.keys(d.x).map(id => [id, base[id] ? 'changed' : 'new']), ...d.removed.map(id => [id, 'removed'])].map(
        ([id, what]) => [
          id,
          null,
          what,
          () => {
            if (base[id]) now[id] = WT_copy(base[id]);
            else delete now[id];
            back();
          },
        ]
      )
    );
  };
  sets('Maps', WT_MAPS_DEFAULT, maps, () => mapStatus(true));
  sets('Prefabs', WT_PREFABS_DEFAULT, prefabs, () => pfMark());
  const baseSounds = tunables(WT_SOUNDS_DEFAULT);
  group(
    'Sounds',
    changeList(baseSounds, tunables()).map(([p, was, is]) => [
      p.map(label).join(' › '),
      was,
      is,
      () => {
        at(sdata, p.slice(0, -1))[p.at(-1)] = was;
        sndUI();
        sDirty();
      },
    ])
  );
  if (!box.children.length)
    box.append(el('p', { className: 'empty', textContent: 'Everything is as the game has it.' }));
}

// ---------- starting up ----------
{
  const saved = WT_stored(WT_KEY),
    n = saved && !saved.saved ? changeList(DEF, data).length : 0;
  // saves from before only the changes were kept hold every old number of the game
  if (n) toast(n + ' saved stats differ from the game. Some may be old numbers you never changed: see the Changes tab.', true); // prettier-ignore
}
const OUR_KEYS = [WT_KEY, WT_MAPS_KEY, WT_ANIMS_KEY, WT_PREFABS_KEY, WT_SOUNDS_KEY];
addEventListener('storage', e => {
  if (!OUR_KEYS.includes(e.key) || $('otherTab')) return;
  toast('The editor was saved in another tab. Reload this one before you save, or it overwrites that work.', true);
  $('toasts').lastChild.id = 'otherTab';
});
openTab(location.hash.slice(1));
showStatus();
requestAnimationFrame(stageLoop);
