// Editor: Animations tab. The list, and the panels for held poses, sprite sheets and 3D weapon models.
// The stage they play on is in 10-stage.js, the combos and guard poses in 11-melee.js.
let anims = WT_loadAnims(data),
  anDef = (saved => {
    // what the game itself has, without this browser's edits
    const base = WT_animDefaults(data);
    for (const [k, v] of Object.entries(saved || {}))
      if (Object.hasOwn(base, k) && v?.kind === base[k].kind) base[k] = WT_fitAnim(v, base[k]);
    return base;
  })(WT_ANIMS_SAVED),
  anSel = 'combo:' + Object.keys(DEF.sword.styles)[0],
  anKey = 0;
// The only plain poses the game still draws. The rest gave way to the combos, the guard and the enemy sprites.
const LIVE_POSES = { 'player.rest': 'Weapon at rest', 'player.swing_thrust': 'Sword Flurry thrust' };
const anStrip = a => {
  const o = Object.assign({}, a);
  delete o.cat;
  delete o.label;
  return o;
};
const anChanged = id => !WT_same(anStrip(anims[id]), anStrip(anDef[id]));
function anStatus(d) {
  setTabDirty('anims', d);
}
function anEdits() {
  const out = {};
  for (const id of Object.keys(anims)) if (anChanged(id)) out[id] = anStrip(anims[id]);
  return out;
}
registerSaver('anims', () => {
  const e = anEdits();
  keep(WT_ANIMS_KEY, Object.keys(e).length ? e : null);
});
const isMelee = id => /^(combo|guard):/.test(id);
function animUI() {
  if ($('anims').hidden) return;
  if (!isMelee(anSel) && !anims[anSel]) anSel = 'player.rest';
  anList();
  anPanel();
}
/** @type {[string, () => any[]][]} */
const AN_GROUPS = [
  ['Melee combos', () => comboEntries()],
  ['Guard', () => guardEntries()],
  ['Held weapon', () => Object.entries(LIVE_POSES).map(([id, l]) => [id, l, 'Pose', anChanged(id)])],
  ...[
    ['player', 'Player sprite sheets'],
    ['enemy', 'Enemy sprite sheets'],
    ['weapon', 'Weapon models'],
    ['object', 'Object sprite sheets'],
  ].map(
    ([cat, title]) =>
      /** @type {[string, () => any[]]} */ ([
        title,
        () =>
          Object.keys(anims)
            .filter(id => anims[id].cat === cat && anims[id].kind !== 'pose')
            .map(id => [
              id,
              anims[id].label,
              anims[id].sheet || anims[id].file || anims[id].png ? 'Yours' : '',
              anChanged(id),
            ]),
      ])
  ),
];
const anOpen = new Set(['Melee combos', 'Guard', 'Held weapon']);
function anList() {
  const box = $('anItems'),
    f = $('anFilter').value.toLowerCase(),
    top = $('anList').scrollTop;
  box.replaceChildren();
  for (const [title, entries] of AN_GROUPS) {
    const list = entries().filter(e => !f || (title + ' ' + e[1]).toLowerCase().includes(f));
    if (!list.length) continue;
    const group = el('details', { open: !!f || anOpen.has(title) || list.some(e => e[0] === anSel) });
    group.append(el('summary', { textContent: title }, el('small', { textContent: String(list.length) })));
    group.ontoggle = () => {
      if (!f) anOpen[group.open ? 'add' : 'delete'](title);
    };
    for (const [id, text, tag, changed] of list) {
      const b = el('button', { className: (id === anSel ? 'on' : '') + (changed ? ' changed' : '') });
      b.append(el('span', { textContent: text }));
      if (tag) b.append(el('i', { textContent: tag }));
      b.onclick = () => {
        anSel = id;
        anKey = 0;
        stage.t = 0;
        animUI();
      };
      group.append(b);
    }
    box.append(group);
  }
  $('anList').scrollTop = top;
}
$('anFilter').oninput = anList;
function anPanel() {
  const E = $('anEdit');
  E.replaceChildren();
  scene = null;
  if (anSel.startsWith('combo:')) return comboPanel(E);
  if (anSel.startsWith('guard:')) return guardPanel(E);
  const A = anims[anSel];
  E.append(
    panelHead(LIVE_POSES[anSel] || A.label, anChanged(anSel), () => {
      anims[anSel] = WT_copy(anDef[anSel]);
      anKey = 0;
      changed();
      anPanel();
    })
  );
  if (A.kind === 'pose') posePanel(E, A);
  else if (A.kind === 'model') modelPanel(E, A);
  else spritePanel(E, A);
}
/** A panel's title with its Reset button. */
function panelHead(title, isChanged, reset, note = '') {
  const b = el('button', { className: 'quiet', id: 'anResetOne', textContent: 'Reset to the game’s', onclick: reset });
  b.disabled = !isChanged;
  return el('div', { className: 'panelHead' }, el('h2', { textContent: title }), el('small', { textContent: note }), b);
}
function changed() {
  anStatus(true);
  anList();
  const b = /** @type {HTMLButtonElement} */ ($('anResetOne'));
  if (b && anims[anSel]) b.disabled = !anChanged(anSel);
}
const rowEl = (...kids) => el('div', { className: 'row2' }, ...kids);
function lab(text, input, tip = '') {
  return el('label', { title: tip }, el('span', { textContent: text }), input);
}
/** A slider with a box to type in. */
function num(v, min, max, step, on) {
  const a = el('input', { type: 'range', min, max, step }),
    b = el('input', { type: 'number', min, max, step: 'any' });
  a.value = b.value = v;
  a.oninput = () => {
    b.value = a.value;
    on(+a.value);
  };
  b.oninput = () => {
    if (b.value === '' || !isFinite(+b.value)) return;
    const x = Math.max(min, Math.min(max, +b.value));
    a.value = String(x);
    on(x);
  };
  b.onblur = () => (b.value = +b.value === +a.value ? b.value : a.value);
  return el('span', { className: 'num' }, a, b);
}
const clamp01 = v => Math.max(0, Math.min(1, v));
const sorted = A => [...A.keys].sort((a, b) => a.t - b.t);
const easeF = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function poseAtU(keys, u) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= u) i++;
  const a = keys[i],
    b = keys[Math.min(i + 1, keys.length - 1)],
    sp = b.t - a.t,
    f = sp > 0 ? (b.ease === 'linear' ? x => x : easeF)(clamp01((u - a.t) / sp)) : 0;
  return { a: a.a + (b.a - a.a) * f, z: a.z + (b.z - a.z) * f, ext: a.ext + (b.ext - a.ext) * f };
}
function posePanel(E, A) {
  const still = anSel === 'player.rest',
    len = still ? 2 : 0.6;
  E.append(
    el('p', {
      className: 'note',
      textContent: still
        ? 'How every class holds a weapon while nothing happens.'
        : 'One thrust of Sword Flurry. The game plays it far faster than the preview.',
    }),
    stageEl({ weapon: id => data.items[id].shape !== 'musket' && data.items[id].shape !== 'bow' })
  );
  // the game reads these when it draws
  const live = () => {
    const original = $('anOriginal')?.checked;
    return original ? anDef[anSel] : A;
  };
  scene = {
    len,
    draw(studio, cv) {
      studio.anims[anSel] = live();
      const atk = still
        ? null
        : { dir: 'thrust', t: stage.t, wind: 0.22 * len, strike: 0.56 * len, rec: 0.22 * len, set: 'player' };
      return stageDraw(studio, cv, { atk });
    },
  };
  if (!still)
    E.append(
      timeline({
        len: () => len,
        bands: () => [
          [0, 0.22 * len, 'Wind-up'],
          [0.22 * len, 0.78 * len, 'Strike'],
          [0.78 * len, len, 'Recovery'],
        ],
        keys: () => A.keys.map(k => k.t * len),
        move(i, t) {
          A.keys[i].t = +clamp01(t / len).toFixed(3);
          changed();
        },
        done: anPanel,
      }),
      keyButtons(
        () => {
          const u = clamp01(stage.t / len),
            p = poseAtU(sorted(A), u);
          A.keys.push({ t: +u.toFixed(3), a: Math.round(p.a), z: Math.round(p.z), ext: +p.ext.toFixed(2), ease: 'ease' }); // prettier-ignore
          return A.keys.length - 1;
        },
        () => A.keys.splice(anKey, 1),
        A.keys.length,
        changed
      )
    );
  const k = A.keys[Math.min(anKey, A.keys.length - 1)],
    set = f => v => {
      k[f] = v;
      changed();
    };
  const g = el('div', { className: 'knobs' });
  if (!still) g.append(lab('Time', num(k.t, 0, 1, 0.01, set('t'))));
  g.append(
    lab('Angle', num(k.a, -180, 180, 1, set('a')), 'Degrees from where the character faces'),
    lab('Height', num(k.z, -40, 80, 1, set('z')), 'How far the tip points up or down'),
    lab('Reach', num(k.ext, 0.2, 1.8, 0.01, set('ext')), 'How far the hand is pushed out')
  );
  E.append(g);
}
/** Load a file the designer picked. `good` says why it can't be used, or nothing. */
function pickFile(accept, maxMB, good, done) {
  const i = el('input', { type: 'file', accept });
  i.onchange = async () => {
    const f = i.files[0];
    i.value = '';
    if (!f) return;
    if (f.size > maxMB * 1e6) return toast(f.name + ' is over ' + maxMB + ' MB. Make it smaller first.', true);
    try {
      const url = await readUrl(f);
      await good(url, f);
      done(url);
      changed();
      anPanel();
    } catch {
      toast(f.name + ' could not be read as ' + (accept.startsWith('image') ? 'a picture.' : 'a model.'), true);
    }
  };
  return i;
}
async function isPicture(url) {
  if (!url.startsWith('data:image/')) throw new Error('not a picture');
  const img = new Image();
  img.src = url;
  await img.decode();
}
function spritePanel(E, A) {
  const field = (k, min, max, step) => {
    const i = el('input', { type: 'number', min, max, step });
    i.value = A[k];
    i.oninput = () => {
      if (i.value === '' || !isFinite(+i.value)) return;
      A[k] = Math.max(min, Math.min(max, step === 1 ? Math.round(+i.value) : +i.value));
      changed();
      frames();
    };
    i.onblur = () => (i.value = A[k]);
    return i;
  };
  const loop = el('input', { type: 'checkbox', checked: A.loop });
  loop.onchange = () => {
    A.loop = loop.checked;
    changed();
  };
  const order = el('input', { type: 'text', value: A.order, placeholder: '0,1,2,1' });
  order.oninput = () => {
    order.value = order.value.replace(/[^\d,\s]/g, '');
    A.order = order.value;
    changed();
  };
  const strip = el('div', { id: 'anStrip' });
  E.append(
    el('p', {
      className: 'note',
      textContent: A.sheet
        ? 'Click a frame below to add it to the frame order.'
        : 'Add a sprite sheet and the game draws it instead of its own art.',
    }),
    rowEl(
      lab(
        'Sprite sheet',
        pickFile('image/*', 4, isPicture, url => (A.sheet = url))
      ),
      el('button', {
        className: 'quiet',
        textContent: 'Remove sheet',
        disabled: !A.sheet,
        onclick: () => {
          A.sheet = '';
          changed();
          anPanel();
        },
      })
    ),
    el('canvas', { id: 'anSp', width: 640, height: 320 }),
    strip
  );
  E.append(
    rowEl(
      lab('Columns', field('cols', 1, 64, 1)),
      lab('Rows', field('rows', 1, 64, 1)),
      lab('Frames', field('count', 1, 256, 1)),
      lab('Frames per second', field('fps', 1, 60, 1)),
      lab('Scale', field('scale', 0.1, 10, 0.1)),
      lab('Loop', loop),
      lab('Frame order (blank = in order)', order)
    )
  );
  function frames() {
    strip.replaceChildren();
    if (!A.sheet) return;
    const img = new Image();
    img.onload = () => {
      strip.replaceChildren();
      const fw = img.width / A.cols,
        fh = img.height / A.rows,
        n = Math.min(A.count, A.cols * A.rows);
      for (let i = 0; i < n; i++) {
        const c = el('canvas', { width: 56, height: 56, title: 'Frame ' + i });
        const g = c.getContext('2d'),
          k = Math.min(56 / fw, 56 / fh);
        g.imageSmoothingEnabled = false;
        g.drawImage(img, (i % A.cols) * fw, Math.floor(i / A.cols) * fh, fw, fh, (56 - fw * k) / 2, (56 - fh * k) / 2, fw * k, fh * k); // prettier-ignore
        c.onclick = () => {
          A.order = (A.order ? A.order + ',' : '') + i;
          changed();
          anPanel();
        };
        strip.append(c);
      }
    };
    img.src = A.sheet;
  }
  frames();
}
const spImg = {};
function drawSpritePreview() {
  const cv = $('anSp'),
    A = anims[anSel];
  if (!cv || !A || A.kind !== 'sprite') return;
  const c = cv.getContext('2d'),
    x = cv.width / 2,
    y = cv.height - 40;
  c.clearRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#ffffff10';
  c.beginPath();
  c.moveTo(x, y - 22);
  c.lineTo(x + 44, y);
  c.lineTo(x, y + 22);
  c.lineTo(x - 44, y);
  c.fill();
  if (!A.sheet) return;
  const img = (spImg[A.sheet] ??= Object.assign(new Image(), { src: A.sheet }));
  if (!img.complete || !img.naturalWidth) return;
  const { cols, rows } = A,
    fw = img.width / cols,
    fh = img.height / rows,
    order = String(A.order || '')
      .split(',')
      .map(v => parseInt(v))
      .filter(v => v >= 0),
    n = order.length || Math.max(1, Math.min(A.count, cols * rows)),
    f = Math.floor((performance.now() / 1000) * A.fps),
    at = A.loop ? f % n : Math.min(f % (n + 8), n - 1),
    idx = order.length ? order[at] : at,
    sc = (A.scale * 44) / 32;
  c.imageSmoothingEnabled = false;
  c.drawImage(img, (idx % cols) * fw, Math.floor(idx / cols) * fh, fw, fh, x - (fw * sc) / 2, y - fh * sc, fw * sc, fh * sc); // prettier-ignore
}
// ---------- 3D weapon models ----------
function modelPanel(E, A) {
  const item = anSel.replace(/^weapon\./, ''),
    w = data.items[item],
    drop = (text, k) =>
      el('button', {
        className: 'quiet',
        textContent: text,
        disabled: !A[k],
        onclick: () => {
          A[k] = '';
          changed();
          anPanel();
        },
      });
  const axis = el('select');
  for (const [v, t] of [
    ['auto', 'Longest side'],
    ['x', 'X'],
    ['y', 'Y'],
    ['z', 'Z'],
  ])
    axis.add(new Option(t, v));
  axis.value = A.axis;
  axis.onchange = () => {
    A.axis = axis.value;
    changed();
  };
  const flip = el('input', { type: 'checkbox', checked: A.flip });
  flip.onchange = () => {
    A.flip = flip.checked;
    changed();
  };
  const set = k => v => {
    A[k] = v;
    changed();
  };
  E.append(
    el('p', { className: 'note', textContent: 'Give this weapon your own 3D model or picture. The game draws it in every pose.' }), // prettier-ignore
    stageEl({ weapon: null }),
    el('p', { className: 'note', id: 'anModelInfo' }),
    rowEl(
      lab('3D model (.glb)', pickFile('.glb,.gltf,model/gltf-binary,model/gltf+json', 8, async () => {}, url => (A.file = url))), // prettier-ignore
      drop('Remove model', 'file'),
      lab('Picture', pickFile('image/png,image/webp', 2, isPicture, url => (A.png = url)), 'Transparent side view pointing right, with the grip 25% from the left'), // prettier-ignore
      drop('Remove picture', 'png')
    ),
    rowEl(lab('Length axis', axis), lab('Tip at the other end', flip)),
    el(
      'div',
      { className: 'knobs' },
      lab('Grip', num(A.grip, 0, 0.9, 0.01, set('grip')), '0 is the butt end, 1 the tip'),
      lab('Roll', num(A.roll, -180, 180, 5, set('roll')), 'Turn around its length, in degrees'),
      lab('Length', num(A.scale, 0.3, 2.5, 0.05, set('scale')), 'Against the weapon’s reach')
    )
  );
  const style = Object.values(data.sword.styles).find(s => fitsStyle(s, w));
  scene = {
    len: 3,
    draw(studio, cv) {
      studio.anims[anSel] = A;
      const inf = WT_MODELS.info(A);
      $('anModelInfo').textContent = A.file ? inf.msg : '';
      let atk = null;
      if (style) {
        const steps = studio.combo(item, style, stage.cid),
          at = steps.findLast(s => stage.t >= s.start) || steps[0];
        scene.len = steps.at(-1).start + steps.at(-1).end + 0.3;
        atk = { ...at.a, t: stage.t - at.start };
        if (atk.t > at.end) atk = null;
      }
      return stageDraw(studio, cv, { atk, primary: item, action: style ? 'idle' : w.shape === 'bow' ? 'aim' : 'idle' });
    },
  };
}
