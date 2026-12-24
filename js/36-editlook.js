// Edit mode, continued: how people look (the same options as character creation, and more for villagers), and pictures in
// notes. Pictures live in this browser's IndexedDB; the list of changes only names them (note.pics). They are handed over
// as one labelled image per four pictures (picSheet), or at full size inside "Save file".

// ---------- where a look is stored ----------
const LOOK_FIELDS = ['name', 'gender', 'hair', 'hairColor', 'color', 'wears', 'size'];
const LOOK_LABELS = {
  name: 'name',
  gender: 'gender',
  hair: 'hair',
  hairColor: 'hair color',
  color: 'clothes color',
  wears: 'clothes',
  size: 'size',
};
const settlerLooks = () => /** @type {any[]} */ ((STORY.town || {}).newcomerLooks || []);
/** Everyone whose look can be edited: 'player', a companion id, a resident id or one of the settlers' looks. */
function lookPeople() {
  return [
    { who: 'player', path: ['story', 'player'] },
    ...Object.keys(STORY.companions || {}).map(id => ({ who: id, path: ['story', 'companions', id] })),
    ...editPeople().map(p => ({ who: p.id, path: ['story', 'residents', p.group, 'people', p.id] })),
    ...settlerLooks().map(l => ({ who: l.id, path: ['story', 'town', 'newcomerLooks', l.id] })),
  ];
}
const lookPath = who => (lookPeople().find(p => p.who === who) || { path: null }).path;
/** Whose look a change belongs to, or '' when it isn't about a look. */
function lookOwner(path) {
  if (path[0] !== 'story' || !LOOK_FIELDS.includes(path[path.length - 1])) return '';
  const of = pathKey(path.slice(0, -1)),
    p = lookPeople().find(x => pathKey(x.path) === of);
  return p ? p.who : '';
}
const lookMember = who => (party || []).find(m => m.storyId === who);
const settlerIndex = who => settlerLooks().findIndex(l => l.id === who);
/** Which look a body in the world wears. */
const lookOfBody = o =>
  o.group === 'newcomers'
    ? (settlerLooks()[(Number(o.id.split('_')[1]) - 1) % settlerLooks().length] || {}).id
    : o.storyId;
function lookTitle(who) {
  if (who === 'player') return 'Your character';
  if (settlerIndex(who) >= 0) return 'Later settler ' + (settlerIndex(who) + 1);
  return speakerName(who);
}
function lookSub(who) {
  if (who === 'player') return 'Changes your character now, and the look new campaigns start with.';
  if (settlerIndex(who) >= 0) return 'Every fifth person who moves in later looks like this.';
  return (STORY.companions || {})[who] ? 'Travels with you' : 'Lives in the village';
}
/** The look as it is now, with every field filled in. */
function lookNow(who) {
  const d = liveValue(lookPath(who)) || {},
    m = who === 'player' ? lookMember(who) : null,
    from = m || d;
  return {
    name: d.name || '',
    gender: from.gender || 'Unspecified',
    hair: from.hair || (m ? hairOf(m) : defaultHair(d.gender, 0)),
    hairColor: from.hairColor || (m ? defaultHairColor(Math.max(0, party.indexOf(m))) : defaultHairColor(0)),
    color: d.color || '#7a6a55',
    wears: d.wears || 'villager',
    size: d.size || 1,
  };
}
/** Clothes and their color, as the character art wants them. Party members wear their class. */
function lookBody(who) {
  const L = lookNow(who),
    comp = (STORY.companions || {})[who] || null,
    person = !comp && who !== 'player' ? editPeople().find(p => p.id === who) || null : null,
    def = comp || person,
    cid = lookMember(who) ? lookMember(who).cid : comp?.class;
  if (who === 'player') return { cid: cid || STORY_BASE_CLASS, color: CL[cid || STORY_BASE_CLASS].color };
  const base = CL[cid] ? { cid, color: CL[cid].color } : { cid: L.wears, color: L.color };
  if (def?.outfit) {
    const m = lookMember(who) || { outfit: def.outfit };
    return {
      ...base,
      outfit: def.outfit,
      outfitTier: characterOutfitTier(m),
      beard: def.beard || 'none',
      mustache: def.mustache || 'none',
      eyes: def.eyes || null,
      eyeColor: def.eyeColor || 'default',
      brows: def.brows || 'default',
      mouth: def.mouth || null,
      blemish: def.blemish || 'none',
      faceAcc: Array.isArray(def.faceAcc) ? def.faceAcc.slice(0, 3) : [],
    };
  }
  return base;
}
/** Bring the people in the world in line with the data after a look changed. */
function applyLook(who) {
  previewCast.clear();
  if (who === 'player') return void Object.assign(storyPlayerSlot, WT_copy(STORY.player));
  const c = (STORY.companions || {})[who],
    m = lookMember(who);
  if (c) {
    if (m) Object.assign(m, companionLook(who));
    return;
  }
  for (const o of residents) {
    if (lookOfBody(o) !== who) continue;
    const def = o.group === 'newcomers' ? newcomers().find(d => d.id === o.id) : liveValue(lookPath(who));
    if (!def) continue;
    const { name, cid, c: art, gender, hair, hairColor, size, r } = makeResident(def, o.group, 0, 0);
    Object.assign(o, { name, cid, c: art, gender, hair, hairColor, size, r });
  }
}
function setLook(who, field, value) {
  const path = [...lookPath(who), field],
    m = who === 'player' && lookMember(who);
  // your own character may look different from the default: remember that, so Undo can bring it back
  setEdit(path, value, 'look' + who + field, m ? { mine: lookNow(who)[field] } : {});
  if (m) m[field] = value;
}
/** Your character's look, kept with every undo step. */
const myLook = () => {
  const m = lookMember('player');
  return m ? { gender: m.gender, hair: m.hair, hairColor: m.hairColor } : null;
};

// ---------- the screens ----------
const lookChanged = who => EDITS.edits.some(e => lookOwner(e.path) === who);
const lookCanvas = (w, h, cls = '') =>
  /** @type {HTMLCanvasElement} */ (el('canvas', { width: w, height: h, class: cls }));
function drawLook(canvas, who, over = {}, zoom = undefined, feet = undefined, face = undefined) {
  const L = { ...lookNow(who), ...over },
    B = /** @type {any} */ (lookBody(who));
  drawPortrait(
    canvas,
    B.color,
    L.hair,
    L.hairColor,
    B.cid,
    L.gender,
    zoom,
    feet,
    face,
    B.beard || 'none',
    B.mustache || 'none',
    B.outfit
      ? {
          eyes: B.eyes || null,
          eyeColor: B.eyeColor || 'default',
          brows: B.brows || 'default',
          mouth: B.mouth || null,
          blemish: B.blemish || 'none',
          faceAcc: B.faceAcc || [],
          outfit: B.outfit,
          outfitTier: B.outfitTier || 0,
        }
      : {}
  );
}
function viewLooks() {
  const list = /** @type {any} */ (el('div', { class: 'list' }));
  const row = who => {
    if (!matches(lookTitle(who), lookSub(who), who)) return null;
    const c = lookCanvas(72, 72);
    drawLook(c, who, {}, 1 / 34, 1.84);
    return el(
      'button',
      { type: 'button', class: 'item' + (lookChanged(who) ? ' changed' : ''), onclick: () => openLook(who) },
      c,
      el('b', {}, lookTitle(who)),
      el('small', {}, who === 'player' ? '' : lookSub(who))
    );
  };
  list.fill = () => {
    const rows = lookPeople()
      .map(p => row(p.who))
      .filter(Boolean);
    return rows.length ? rows : [el('p', {}, 'Nothing matches that.')];
  };
  list.append(...list.fill());
  return [
    panelHead('Characters', 'Pick someone, or click them in the world.'),
    searchField('Search people', list),
    list,
  ];
}
function openLook(who) {
  ed.face = Math.PI / 4;
  editGo('look', who);
}
const colorTitle = id => (HAIR_COLORS[id] ? niceId(id) : 'Custom');
function viewLook() {
  const who = ed.who,
    path = lookPath(who),
    party1 = who === 'player' || !!(STORY.companions || {})[who],
    settler = settlerIndex(who) >= 0,
    L = lookNow(who);
  const big = lookCanvas(300, 330, 'portrait');
  const thumbs = /** @type {{ id: string, c: HTMLCanvasElement, b: HTMLElement }[]} */ ([]);
  const swatches = /** @type {{ id: string, b: HTMLElement }[]} */ ([]);
  const drawBig = () => drawLook(big, who, {}, 1 / 73, 0.95, ed.face);
  const mark = () => {
    const now = lookNow(who);
    for (const t of thumbs) t.b.classList.toggle('on', t.id === now.hair);
    for (const s of swatches) s.b.classList.toggle('on', s.id === now.hairColor);
    putBack.toggleAttribute('disabled', !lookChanged(who));
  };
  const drawThumbs = () => thumbs.forEach(t => drawLook(t.c, who, { hair: t.id }, 1 / 34, 1.84));
  const set = (field, v, all = false) => {
    setLook(who, field, v);
    drawBig();
    mark();
    if (all) drawThumbs();
  };
  const turn = by => {
    ed.face += (by * Math.PI) / 4;
    drawBig();
  };
  const putBack = btn('Put back', () => {
    for (const e of EDITS.edits.filter(x => lookOwner(x.path) === who)) dropEdit(e.path);
    drawEdit();
  });
  const pick = (label, value, options, go) => {
    const s = /** @type {HTMLSelectElement} */ (
      el('select', { 'aria-label': label }, ...options.map(([id, name]) => new Option(name, id)))
    );
    s.value = value;
    s.onchange = () => go(s.value);
    return el('label', { class: 'field2' }, el('span', {}, label), s);
  };
  const fields = [
    pick(
      'Gender',
      L.gender,
      ['Unspecified', 'Female', 'Male', 'Nonbinary'].map(g => [g, g]),
      g => {
        set('gender', g);
        // character creation offers each gender its own styles, so your own hair has to be one of those
        if (who === 'player' && !hairIdsFor(hairGroupFor(g)).includes(lookNow(who).hair))
          set('hair', defaultHair(g, 0));
        drawEdit();
      }
    ),
  ];
  if (!party1) {
    fields.push(
      pick('Clothes', L.wears, [['villager', 'Plain clothes'], ...CLASS_IDS.map(id => [id, CL[id].name])], v => {
        set('wears', v);
        drawEdit();
      })
    );
    if (!CL[L.wears]) {
      const c = el('input', { type: 'color', value: L.color, 'aria-label': 'Clothes color' });
      c.oninput = () => set('color', c.value);
      c.onchange = drawThumbs;
      fields.push(el('label', { class: 'field2' }, el('span', {}, 'Clothes color'), c));
    }
    const out = el('small', {}, Math.round(L.size * 100) + '%');
    const s = el('input', { type: 'range', min: 0.6, max: 1.3, step: 0.02, value: L.size, 'aria-label': 'Size' });
    s.oninput = () => {
      set('size', s.valueAsNumber);
      out.textContent = Math.round(s.valueAsNumber * 100) + '%';
    };
    fields.push(el('label', { class: 'field2' }, el('span', {}, 'Size ', out), s));
  }
  const custom = el('input', {
    type: 'color',
    value: hairHex(L.hairColor),
    title: 'Any other color',
    'aria-label': 'Any other hair color',
  });
  custom.oninput = () => set('hairColor', custom.value);
  custom.onchange = drawThumbs;
  const colors = HAIR_COLOR_IDS.map(id => {
    const b = btn('', () => set('hairColor', id, true), 'swatch');
    b.style.background = HAIR_COLORS[id];
    b.title = colorTitle(id);
    b.setAttribute('aria-label', colorTitle(id) + ' hair');
    swatches.push({ id, b });
    return b;
  });
  const own = hairGroupFor(L.gender),
    groups = own === 'all' ? ['male', 'female'] : own === 'male' ? ['male', 'female'] : ['female', 'male'];
  const grid = groups
    .filter(g => who !== 'player' || own === 'all' || g === own)
    .flatMap(g => [
      el('h3', {}, g === 'male' ? 'Male styles' : 'Female styles'),
      el(
        'div',
        { class: 'hairs' },
        ...hairIdsFor(g).map(id => {
          const c = lookCanvas(96, 96),
            b = btn('', () => set('hair', id), 'hair');
          b.append(c, HAIR_STYLES[id].label);
          thumbs.push({ id, c, b });
          return b;
        })
      ),
    ]);
  const name = el('input', {
    class: 'title',
    value: L.name,
    'aria-label': 'Name',
    oninput: () => {
      if (name.value.trim()) setLook(who, 'name', name.value.trim());
      mark();
    },
  });
  const member = lookMember(who),
    armed = member && IT[member.eq.weapon] ? member.eq.weapon : '';
  const talk = settler
    ? ['story', 'town', 'newcomerTalk']
    : party1
      ? null
      : ['story', 'residents', path[2], 'people', who, 'talk'];
  drawBig();
  drawThumbs();
  mark();
  return [
    el(
      'header',
      {},
      btn('‹ All', () => editGo('looks'), 'small'),
      who === 'player' || settler ? el('h2', {}, lookTitle(who)) : name,
      el('p', {}, lookSub(who))
    ),
    el(
      'div',
      { class: 'list' },
      el(
        'div',
        { class: 'lookTop' },
        el(
          'div',
          { class: 'turn' },
          big,
          el(
            'div',
            {},
            btn('Turn left', () => turn(1), 'small'),
            btn('Turn right', () => turn(-1), 'small')
          )
        ),
        el('div', {}, ...fields)
      ),
      el('h3', {}, 'Hair color'),
      el('div', { class: 'row' }, ...colors, el('label', { class: 'other' }, 'Other', custom)),
      ...grid
    ),
    el(
      'div',
      { class: 'row' },
      talk && btn('What they say', () => openScene(talk)),
      (STORY.companions || {})[who] &&
        btn('Their scenes', () => {
          ed.query = lookTitle(who);
          editGo('scenes');
        }),
      armed && btn(IT[armed].name, () => editGo('weapon', armed)),
      putBack
    ),
    noteField('look:' + who, 'Character, ' + lookTitle(who)),
  ];
}

// ---------- pictures ----------
const PIC_DB = 'wt-edit-pictures';
const PIC_MAX = 1600; // longest side kept, in pixels
const PICS_PER_SHEET = 4;
/** @type {Map<string, Blob>} */
const picBlobs = new Map(); // what this page has seen, also the fallback when the browser refuses to store
const picUrls = new Map();
let picStored = true;
/** Run one request on the picture store. */
function picRequest(mode, run) {
  return new Promise((ok, no) => {
    const open = indexedDB.open(PIC_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pics');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const db = open.result,
        t = db.transaction('pics', mode),
        q = run(t.objectStore('pics'));
      t.oncomplete = () => (db.close(), ok(q.result));
      t.onabort = t.onerror = () => (db.close(), no(t.error));
    };
  });
}
async function picBlob(id) {
  if (!picBlobs.has(id)) {
    const b = await picRequest('readonly', s => s.get(id)).catch(() => null);
    if (b) picBlobs.set(id, b);
  }
  return picBlobs.get(id) || null;
}
/** Every picture on the list, numbered in the order the hand-over uses. */
const allPics = () =>
  EDITS.notes.flatMap(n => (n.pics || []).map(p => ({ id: p.id, note: n }))).map((p, i) => ({ ...p, n: i + 1 }));
// pictures whose note is gone are cleared out when the game starts
picRequest('readonly', s => s.getAllKeys())
  .then(keys => {
    const used = new Set(allPics().map(p => p.id)),
      gone = keys.filter(k => !used.has(k));
    if (gone.length) return picRequest('readwrite', s => (gone.forEach(k => s.delete(k)), s.count()));
  })
  .catch(() => {});
/** A picture small enough to keep and send. */
async function shrinkPic(file) {
  const img = await createImageBitmap(file),
    k = Math.min(1, PIC_MAX / Math.max(img.width, img.height));
  if (k === 1 && file.size < 1.5e6 && /^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const c = lookCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k))),
    g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
/** Add pictures to the note on screen, or to a general note when no note is open. */
async function addPics(files) {
  if (!files.length) return;
  if (!editPanel.querySelector('.note')) editNoteAt(null);
  const { id, about, spot } = ed.note,
    added = [];
  let bad = 0;
  for (const f of files) {
    try {
      const blob = await shrinkPic(f),
        pic = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      picBlobs.set(pic, blob);
      await picRequest('readwrite', s => s.put(blob, pic)).catch(() => (picStored = false));
      added.push({ id: pic });
    } catch (e) {
      bad++;
    }
  }
  const n = EDITS.notes.find(x => x.id === id);
  if (added.length) setNote(id, about, {}, spot, ((n && n.pics) || []).concat(added));
  if (ed.note.id !== id) return;
  const strip = editPanel.querySelector('.pics');
  if (strip)
    strip.replaceWith(picStrip(id, bad ? (bad > 1 ? bad + ' files are not pictures.' : 'That is not a picture.') : ''));
}
function picThumb(id) {
  const img = /** @type {HTMLImageElement} */ (el('img', { alt: '' }));
  if (picUrls.has(id)) img.src = picUrls.get(id);
  else
    picBlob(id).then(b => {
      if (!b) return void (img.alt = 'missing');
      if (!picUrls.has(id)) picUrls.set(id, URL.createObjectURL(b));
      img.src = picUrls.get(id);
    });
  return img;
}
/** The pictures of a note, with a way to add and remove them. */
function picStrip(id, said = '') {
  const n = EDITS.notes.find(x => x.id === id),
    file = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  file.onchange = () => addPics([...file.files]);
  return el(
    'div',
    { class: 'pics' },
    ...((n && n.pics) || []).map(p => {
      const x = btn('✕', () => {
        const now = EDITS.notes.find(q => q.id === id);
        setNote(
          id,
          now.about,
          {},
          undefined,
          now.pics.filter(q => q.id !== p.id)
        );
        editPanel.querySelector('.pics').replaceWith(picStrip(id));
      });
      x.setAttribute('aria-label', 'Remove picture');
      const thumb = picThumb(p.id);
      thumb.title = 'Draw on this picture';
      thumb.onclick = () => openSketch(p.id);
      return el('span', {}, thumb, x);
    }),
    btn('Draw', () => openSketch(), 'small'),
    btn('Add picture', () => file.click(), 'small', 'Ctrl+V'),
    file,
    (said || !picStored) &&
      el('small', { class: 'said', role: 'status' }, said || 'Kept until you close this page: the browser is full.')
  );
}
const imageFiles = list => [...(list || [])].filter(f => f.type.startsWith('image/'));
addEventListener('paste', e => {
  const files = editOn && e.clipboardData ? imageFiles(e.clipboardData.files) : [];
  if (!files.length) return;
  e.preventDefault();
  addPics(files);
});
editRoot.addEventListener('dragover', e => e.preventDefault());
editRoot.addEventListener('drop', e => {
  e.preventDefault();
  addPics([...e.dataTransfer.files]);
});

// ---------- drawing what you mean ----------
const PENS = ['#ff3b30', '#f0ede4', '#19191a', '#3fa9ff', '#4cd964'];
/** The drawing screen, while it is open. */
let sketch = /** @type {any} */ (null);
/** Ring the tile a note is pinned to, so the drawing says where it is. */
function markSpot(g, k) {
  const s = ed.note.spot;
  if (!s) return;
  const z = floorZAt(s.x, s.y),
    P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => toScreenZ(s.x + a, s.y + b, z)); // prettier-ignore
  g.strokeStyle = '#7fe3ff';
  g.lineWidth = 3 * k;
  g.beginPath();
  P.forEach((p, i) => (i ? g.lineTo(p.x * k, p.y * k) : g.moveTo(p.x * k, p.y * k)));
  g.closePath();
  g.stroke();
}
/** Draw over what is on screen, over a blank page, or over a picture the note already has. */
async function openSketch(picId = '') {
  const { id } = ed.note,
    old = picId ? await picBlob(picId) : null,
    under = old && (await createImageBitmap(old).catch(() => null)),
    fit = under ? Math.min(1, (innerWidth - 40) / under.width, (innerHeight - 90) / under.height) : 1,
    w = under ? Math.round(under.width * fit) : innerWidth,
    h = under ? Math.round(under.height * fit) : innerHeight,
    k = Math.min(1, PIC_MAX / Math.max(w, h));
  const shot = lookCanvas(Math.round(w * k), Math.round(h * k)),
    g = shot.getContext('2d');
  if (under) g.drawImage(under, 0, 0, shot.width, shot.height);
  else {
    g.drawImage(cv, 0, 0, shot.width, shot.height);
    markSpot(g, k);
  }
  const page = lookCanvas(shot.width, shot.height);
  Object.assign(page.style, { width: w + 'px', height: h + 'px' });
  const S = { id, picId, pen: PENS[0], wide: 4, blank: false, strokes: /** @type {any[]} */ ([]), now: null };
  const paint = () => {
    const p = page.getContext('2d');
    p.lineCap = p.lineJoin = 'round';
    if (S.blank) {
      p.fillStyle = '#d8d4c8';
      p.fillRect(0, 0, page.width, page.height);
      p.fillStyle = '#b9b5a9';
      for (let x = 0; x < page.width; x += 32) p.fillRect(x, 0, 1, page.height);
      for (let y = 0; y < page.height; y += 32) p.fillRect(0, y, page.width, 1);
    } else p.drawImage(shot, 0, 0);
    for (const s of S.strokes) {
      p.strokeStyle = s.pen;
      p.lineWidth = s.wide;
      p.beginPath();
      s.at.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      if (s.at.length === 1) p.lineTo(s.at[0][0] + 0.1, s.at[0][1]);
      p.stroke();
    }
  };
  const at = e => {
    const r = page.getBoundingClientRect();
    return [((e.clientX - r.left) * page.width) / r.width, ((e.clientY - r.top) * page.height) / r.height];
  };
  page.onpointerdown = e => {
    if (e.button) return;
    page.setPointerCapture(e.pointerId);
    S.now = { pen: S.pen, wide: S.wide * (page.width / w), at: [at(e)] };
    S.strokes.push(S.now);
    paint();
  };
  page.onpointermove = e => {
    if (!S.now) return;
    S.now.at.push(at(e));
    paint();
  };
  page.onpointerup = page.onpointercancel = () => (S.now = null);
  const tools = el('div', { class: 'tools' });
  const drawTools = () =>
    tools.replaceChildren(
      ...PENS.map(c => {
        const b = btn('', () => ((S.pen = c), drawTools()), 'swatch' + (S.pen === c ? ' on' : ''));
        b.style.background = c;
        b.setAttribute('aria-label', 'Pen colour ' + c);
        return b;
      }),
      btn('Thin', () => ((S.wide = 4), drawTools()), S.wide === 4 ? 'on' : ''),
      btn('Thick', () => ((S.wide = 12), drawTools()), S.wide === 12 ? 'on' : ''),
      btn('Blank page', () => ((S.blank = !S.blank), drawTools(), paint()), S.blank ? 'on' : ''),
      btn('Undo', () => (S.strokes.pop(), paint()), '', 'Ctrl+Z'),
      btn('Cancel', closeSketch, '', 'Esc'),
      btn('Add to note', saveSketch, 'main')
    );
  drawTools();
  closeSketch();
  sketch = { ...S, state: S, page, paint, root: el('div', { id: 'editDraw' }, tools, page) };
  editRoot.append(sketch.root);
  paint();
}
function closeSketch() {
  if (!sketch) return;
  sketch.root.remove();
  sketch = null;
}
async function saveSketch() {
  if (!sketch) return;
  const { page, state } = sketch,
    blob = await new Promise(ok => page.toBlob(ok, 'image/jpeg', 0.92));
  closeSketch();
  await addPics([new File([blob], 'drawing.jpg', { type: 'image/jpeg' })]);
  // a drawing over a picture takes that picture's place (after adding, so the note is never empty in between)
  const n = EDITS.notes.find(x => x.id === state.id);
  if (!state.picId || !n || !n.pics.some(p => p.id === state.picId)) return;
  setNote(state.id, n.about, {}, undefined, n.pics.filter(p => p.id !== state.picId)); // prettier-ignore
  editPanel.querySelector('.pics').replaceWith(picStrip(state.id));
}
function sketchKey(e, k) {
  if (k === 'escape') closeSketch();
  else if ((e.ctrlKey || e.metaKey) && k === 'z') {
    sketch.state.strokes.pop();
    sketch.paint();
  } else if (k === KB.editMode) closeEdit();
  e.preventDefault();
}

// ---------- handing pictures over ----------
const sheetCount = () => Math.ceil(allPics().length / PICS_PER_SHEET);
/** Up to four pictures on one image, each with its number, what it is about and the note. */
async function picSheet(k) {
  const pics = allPics().slice(k * PICS_PER_SHEET, (k + 1) * PICS_PER_SHEET),
    cols = pics.length > 1 ? 2 : 1,
    pad = 16,
    w = cols === 1 ? 1200 : 760,
    c = lookCanvas(10, 10),
    g = c.getContext('2d'),
    font = '20px system-ui, sans-serif';
  const cells = [];
  for (const p of pics) {
    const blob = await picBlob(p.id),
      img = blob && (await createImageBitmap(blob).catch(() => null)),
      s = img ? Math.min(w / img.width, 900 / img.height, 3) : 0;
    g.font = font;
    const lines = [];
    const said = [p.note.text, p.note.why && 'Why: ' + p.note.why].filter(Boolean).join(' ');
    let line = 'Picture ' + p.n + '. ' + p.note.about + (said ? ':' : '');
    for (const word of said.split(/\s+/).filter(Boolean)) {
      if (g.measureText(line + ' ' + word).width > w) {
        lines.push(line);
        line = word;
      } else line += ' ' + word;
    }
    lines.push(line);
    if (lines.length > 4) lines.splice(3, lines.length, lines[3] + ' …');
    cells.push({ img, lines, iw: img ? img.width * s : 0, ih: img ? img.height * s : 0 });
  }
  const rows = [];
  for (let i = 0; i < cells.length; i += cols) rows.push(cells.slice(i, i + cols));
  const heights = rows.map(r => Math.max(...r.map(x => x.lines.length * 27 + 8 + x.ih)) + pad);
  c.width = cols * (w + pad) + pad;
  c.height = heights.reduce((a, b) => a + b, pad);
  g.fillStyle = '#242426';
  g.fillRect(0, 0, c.width, c.height);
  g.font = font;
  g.textBaseline = 'top';
  let y = pad;
  rows.forEach((r, i) => {
    r.forEach((cell, j) => {
      const x = pad + j * (w + pad);
      g.fillStyle = '#f0ede4';
      cell.lines.forEach((t, q) => g.fillText(t, x, y + q * 27));
      if (cell.img) g.drawImage(cell.img, x, y + cell.lines.length * 27 + 8, cell.iw, cell.ih);
    });
    y += heights[i];
  });
  return /** @type {Promise<Blob>} */ (new Promise(ok => c.toBlob(ok, 'image/png')));
}
/** Put one sheet on the clipboard; browsers that refuse get it as a file. True when it was copied. */
async function copySheet(k) {
  const blob = picSheet(k);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch (e) {
    saveBlob(await blob, 'whiskeytunnels-pictures-' + (k + 1) + '.png');
    return false;
  }
}
const picData = blob =>
  new Promise(ok => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(blob);
  });
/** The pictures at full size, for the saved file. */
async function picPayload() {
  const out = [];
  for (const p of allPics()) {
    const b = await picBlob(p.id);
    if (b) out.push({ n: p.n, about: p.note.about, data: await picData(b) });
  }
  return out;
}
