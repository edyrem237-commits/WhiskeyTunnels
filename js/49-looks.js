// Appearance picker on each character card: one tab per feature, every choice visible as a picture.
// Hovering a tile previews it on the portrait, clicking picks it.

const LOOK_MAX_ACC = 3;
const lookTabOf = new WeakMap(); // slot -> open tab, kept when the menu is rebuilt
const lookLocks = new WeakMap(); // slot -> parts Randomize leaves alone
function locksOf(slot) {
  if (!lookLocks.has(slot)) lookLocks.set(slot, new Set());
  return lookLocks.get(slot);
}
const lookColorName = id => (id[0] === '#' ? 'custom' : id).replace('_', ' ').replace(/^./, ch => ch.toUpperCase());

// Own gender's options first, everything stays available.
function lookIds(styles, gender) {
  const other = gender === 'Female' ? 'male' : 'female';
  return Object.keys(styles).sort((a, b) => Number(styles[a].group === other) - Number(styles[b].group === other));
}
const lookList = (styles, gender) => lookIds(styles, gender).map(id => ({ id, label: styles[id].label }));

// field: the slot property a tab edits. items: the choices it offers. head: thumbnail framing.
const LOOK_TABS = [
  {
    id: 'hair',
    label: 'Hair',
    field: 'hair',
    head: [1 / 34, 1.84],
    items: s => hairIdsFor(hairGroupFor(s.gender)).map(id => ({ id, label: HAIR_STYLES[id].label })),
  },
  { id: 'eyes', label: 'Eyes', field: 'eyes', items: s => lookList(EYE_STYLES, s.gender) },
  { id: 'brows', label: 'Brows', field: 'brows', items: s => lookList(BROW_STYLES, s.gender) },
  { id: 'mouth', label: 'Mouth', field: 'mouth', items: s => lookList(MOUTH_STYLES, s.gender) },
  { id: 'beard', label: 'Beard', field: 'beard', items: s => lookList(BEARD_STYLES, s.gender) },
  { id: 'mustache', label: 'Mustache', field: 'mustache', items: s => lookList(MUSTACHE_STYLES, s.gender) },
  { id: 'blemish', label: 'Marks', field: 'blemish', items: s => lookList(BLEMISH_STYLES, s.gender) },
  { id: 'acc', label: 'Extras', field: 'faceAcc', items: s => lookList(FACE_ACC_STYLES, s.gender) },
];

/**
 * A random look for the selected gender: Female and Male draw only from their own hair, eyes and mouths,
 * the other two from everything. Facial hair never goes on Female. Nekomimi stays a deliberate pick.
 * Locked parts are left as they are.
 */
function randomizeLook(slot) {
  const one = list => list[Math.floor(Math.random() * list.length)];
  const group = hairGroupFor(slot.gender);
  const own = styles =>
    Object.keys(styles).filter(id => id !== 'nekomimi' && (group === 'all' || styles[id].group === group));
  const sometimes = (chance, ids) => (Math.random() < chance ? one(ids.filter(id => id !== 'none')) : 'none');
  const shaven = slot.gender === 'Female';
  const acc = sometimes(0.3, FACE_ACC_IDS);
  const rolled = {
    hair: one(hairIdsFor(group)),
    hairColor: one(HAIR_COLOR_IDS),
    eyes: one(own(EYE_STYLES)),
    eyeColor: one(EYE_COLOR_IDS),
    mouth: one(own(MOUTH_STYLES)),
    brows: one(BROW_IDS),
    beard: shaven ? 'none' : sometimes(0.3, BEARD_IDS),
    mustache: shaven ? 'none' : sometimes(0.25, MUSTACHE_IDS),
    blemish: sometimes(0.25, BLEMISH_IDS),
    faceAcc: acc === 'none' ? [] : [acc],
  };
  for (const part of locksOf(slot)) delete rolled[part];
  Object.assign(slot, rolled);
}

// Party and story portraits use the same layered south-facing art as gameplay.
function drawPortrait(
  canvas,
  color,
  hairId,
  hairColorId,
  cid,
  gender,
  zoom = 1 / 73,
  feet = 0.91,
  face = Math.PI / 4,
  beard = 'none',
  mustache = 'none',
  extra = {}
) {
  const o = {
    team: 'party',
    c: { color },
    cid,
    gender,
    x: 0,
    y: 0,
    face,
    hair: hairId,
    hairColor: hairColorId,
    beard: beard || 'none',
    mustache: mustache || 'none',
    eyes: extra.eyes || null,
    eyeColor: extra.eyeColor || 'default',
    brows: extra.brows || 'default',
    mouth: extra.mouth || null,
    blemish: extra.blemish || 'none',
    faceAcc: Array.isArray(extra.faceAcc) ? extra.faceAcc.slice(0, 3) : [],
    outfit: extra.outfit || null,
    outfitTier: extra.outfitTier || 0,
    eq: {},
    hp: 1,
    expression: 'neutral',
    still: true,
  };
  characterCanvas(canvas, o, canvas.height * zoom, canvas.height * feet, 1, false);
  canvas.dataset.hairRendered = hairId || '';
  Dolls.afterImages(() => {
    if (canvas.isConnected && canvas.dataset.hairRendered === (hairId || ''))
      characterCanvas(canvas, o, canvas.height * zoom, canvas.height * feet, 1, false);
  });
}
/** Draws a slot's look on a canvas. `patch` overrides fields for hover previews and thumbnails. */
function drawSlotLook(canvas, slot, patch = {}, zoom = 1 / 78, feet = 0.92, face = Math.PI / 4) {
  const o = { ...slot, ...patch };
  drawPortrait(
    canvas,
    CL[o.cid] ? CL[o.cid].color : o.color, // plain clothes aren't a class
    o.hair,
    o.hairColor,
    o.cid,
    o.gender,
    zoom,
    feet,
    face,
    o.beard,
    o.mustache,
    o
  );
}

/**
 * @param {any} slot the party slot being edited
 * @param {HTMLCanvasElement} portrait the card's large preview
 * @param {() => void} changed called after a pick
 * @returns {{ el: HTMLElement, sync: () => void }}
 */
function looksPicker(slot, portrait, changed) {
  const el = document.createElement('div');
  el.className = 'looks';
  el.innerHTML = `
    <div class="look-tabs" role="tablist"></div>
    <div class="look-colors" role="group" aria-label="Hair color"></div>
    <div class="look-eye-colors" role="group" aria-label="Eye color"></div>
    <div class="look-tools">
      <div class="look-locks"></div>
      <input type="search" placeholder="Find a hairstyle" aria-label="Find a hairstyle" />
      <span></span>
    </div>
    <div class="look-grid" role="group"></div>`;
  const [tabs, colors, eyeColors, tools, grid] = /** @type {HTMLElement[]} */ ([...el.children]);
  const search = tools.querySelector('input');
  const note = tools.querySelector('span');
  const lockRow = tools.querySelector('.look-locks');
  const tab = () => LOOK_TABS.find(t => t.id === lookTabOf.get(slot)) || LOOK_TABS[0];
  const jobs = new Map();
  const seen = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const draw = jobs.get(entry.target);
        if (draw) draw();
        jobs.delete(entry.target);
        seen.unobserve(entry.target);
      }
    },
    { root: grid, rootMargin: '80px' }
  );
  const restore = () => drawSlotLook(portrait, slot);
  let drawn = '';

  const button = (parent, cls, id, label, onClick, patch) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.dataset.id = id;
    b.title = label;
    b.onclick = onClick;
    b.onmouseenter = b.onfocus = () => drawSlotLook(portrait, slot, patch());
    parent.append(b);
    return b;
  };

  for (const t of LOOK_TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tab = t.id;
    b.setAttribute('role', 'tab');
    b.textContent = t.label;
    b.onclick = () => {
      lookTabOf.set(slot, t.id);
      search.value = '';
      grid.scrollTop = 0;
      sync();
    };
    tabs.append(b);
  }
  // a lock keeps that part through Randomize; picking by hand still works
  const lockButtons = [...LOOK_TABS.map(t => ({ part: t.field, tab: t.id, label: t.label.toLowerCase() }))];
  lockButtons.splice(1, 0, { part: 'hairColor', tab: 'hair', label: 'color' });
  lockButtons.splice(3, 0, { part: 'eyeColor', tab: 'eyes', label: 'color' });
  lockButtons[0].label = 'style';
  lockButtons[2].label = 'style';
  for (const { part, tab: tabId, label } of lockButtons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'look-lock';
    b.dataset.lock = part;
    b.dataset.for = tabId;
    b.dataset.label = label;
    b.onclick = () => {
      const locks = locksOf(slot);
      if (!locks.delete(part)) locks.add(part);
      sync();
    };
    lockRow.append(b);
  }
  for (const id of HAIR_COLOR_IDS) {
    const b = button(
      colors,
      'look-color',
      id,
      lookColorName(id),
      () => {
        slot.hairColor = id;
        changed();
      },
      () => ({ hairColor: id })
    );
    b.setAttribute('aria-label', lookColorName(id));
    b.style.background = hairHex(id);
  }
  for (const id of EYE_COLOR_IDS) {
    const label = EYE_COLORS[id].label;
    const b = button(
      eyeColors,
      'look-eye-color',
      id,
      label,
      () => {
        slot.eyeColor = id;
        changed();
      },
      () => ({ eyeColor: id })
    );
    b.setAttribute('aria-label', label);
    b.style.background = EYE_COLORS[id].hex || 'linear-gradient(135deg, #6099c0 0%, #c96f8f 50%, #68a796 100%)';
  }
  colors.onmouseleave = eyeColors.onmouseleave = grid.onmouseleave = restore;

  // Extras hold up to three at once: a click adds or removes one, "None" clears them.
  const withAcc = id => {
    const have = slot.faceAcc;
    if (id === 'none') return [];
    if (have.includes(id)) return have.filter(a => a !== id);
    return have.length < LOOK_MAX_ACC ? [...have, id] : have;
  };
  const patchFor = (t, id) => ({ [t.field]: t.id === 'acc' ? withAcc(id) : id });

  function filter() {
    const q = search.value.trim().toLowerCase();
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (grid.children))
      b.hidden = !b.title.toLowerCase().includes(q);
  }
  search.oninput = filter;

  function fill(t) {
    seen.disconnect();
    jobs.clear();
    const top = grid.scrollTop;
    grid.replaceChildren();
    grid.setAttribute('aria-label', t.label);
    for (const { id, label } of t.items(slot)) {
      const b = button(
        grid,
        'look-tile',
        id,
        label,
        () => {
          Object.assign(slot, patchFor(t, id));
          changed();
        },
        () => patchFor(t, id)
      );
      const art = document.createElement('canvas');
      art.width = art.height = 96;
      const name = document.createElement('span');
      name.textContent = label;
      b.append(art, name);
      // each tile shows the current character wearing just that choice (Extras: that one alone)
      const patch = { [t.field]: t.id === 'acc' ? (id === 'none' ? [] : [id]) : id };
      const [zoom, feet] = t.head || [1 / 24, 2.45];
      jobs.set(b, () => drawSlotLook(art, slot, patch, zoom, feet));
      seen.observe(b);
    }
    filter();
    grid.scrollTop = top;
  }

  function sync() {
    const t = tab();
    const locks = locksOf(slot);
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (tabs.children)) {
      b.setAttribute('aria-selected', String(b.dataset.tab === t.id));
      b.classList.toggle(
        'locked',
        LOOK_TABS.some(x => x.id === b.dataset.tab && locks.has(x.field)) ||
          (b.dataset.tab === 'hair' && locks.has('hairColor')) ||
          (b.dataset.tab === 'eyes' && locks.has('eyeColor'))
      );
    }
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (lockRow.children)) {
      const on = locks.has(b.dataset.lock);
      b.hidden = b.dataset.for !== t.id;
      b.textContent = (on ? 'Locked: ' : 'Lock ') + b.dataset.label;
      b.setAttribute('aria-pressed', String(on));
    }
    colors.hidden = t.id !== 'hair';
    eyeColors.hidden = t.id !== 'eyes';
    search.hidden = t.id !== 'hair';
    note.textContent =
      t.id === 'acc' ? slot.faceAcc.length + ' of ' + LOOK_MAX_ACC + ' worn. Click one again to remove it.' : '';
    // thumbnails are redrawn only when something other than this tab's own choice changes
    const key = JSON.stringify([
      t.id,
      slot.gender,
      slot.cid,
      ...['hair', 'hairColor', 'eyes', 'eyeColor', 'brows', 'mouth', 'beard', 'mustache', 'blemish', 'faceAcc']
        .filter(f => f !== t.field)
        .map(f => slot[f]),
    ]);
    if (key !== drawn) {
      drawn = key;
      fill(t);
    }
    const on = t.id === 'acc' ? (slot.faceAcc.length ? slot.faceAcc : ['none']) : [slot[t.field]];
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (grid.children))
      b.setAttribute('aria-pressed', String(on.includes(b.dataset.id)));
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (colors.children))
      b.setAttribute('aria-pressed', String(b.dataset.id === slot.hairColor));
    for (const b of /** @type {HTMLCollectionOf<HTMLElement>} */ (eyeColors.children))
      b.setAttribute('aria-pressed', String(b.dataset.id === (slot.eyeColor || 'default')));
  }
  return { el, sync };
}
