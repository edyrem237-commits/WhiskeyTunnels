// AI detection: who made what. Marks live in data/origins.json; anything without one counts as AI, so new AI content can
// never pass for the designer's. Anyone can turn it on (Settings > AI detection). While on: a side panel lists the kinds
// on screen, pointing at a thing shows its tag, and every one of a kind can be highlighted. Edit mode (tab 7) changes a
// label and records where something was found.

const ORIGIN_NAMES = { yours: 'Yours', design: 'Your design, AI made', ai: 'AI', outside: 'Outside or unknown' };
const ORIGIN_SHORT = { yours: 'YOURS', design: 'DESIGN + AI', ai: 'AI', outside: 'OUTSIDE' };
const ORIGIN_COLORS = { yours: '#63d471', design: '#5fc8ff', ai: '#ff8a3d', outside: '#c9c9c9' };
// what players read; the designer is "you" only in edit mode
const ORIGIN_PUBLIC = {
  yours: 'Made by the designer',
  design: "Designer's idea, AI made",
  ai: 'AI',
  outside: 'Outside or unknown',
};
/** Kinds of thing: what the panel calls them. */
const ORIGIN_KINDS = {
  ground: 'Ground',
  water: 'Water',
  walls: 'Walls and cliffs',
  grass: 'Grass',
  flowers: 'Flowers',
  trees: 'Trees',
  buildings: 'Buildings',
  village: 'Village layout',
  props: 'Objects',
  people: 'People',
  enemies: 'Enemies',
  weapons: 'Weapon art',
  rules: 'Weapon numbers and names',
  skills: 'Skill trees',
  weather: 'Weather and effects',
  dialogue: 'Dialogue',
  interface: 'Interface and text',
  menuart: 'Menu pictures',
};

const originMarks = () => (EDIT_FILES.origins || {}).marks || {};
/** The first mark among the keys, else the kind's, else AI. @returns {{ origin: string, key: string, source?: string, note?: string }} */
function originOf(kind, ...keys) {
  const M = originMarks();
  for (const key of keys.concat('kind:' + kind)) if (key && M[key]) return { ...M[key], key };
  return { origin: 'ai', key: keys[0] || 'kind:' + kind };
}
/** Words someone says. Typed in edit mode on this browser, they are the designer's. */
function lineOrigin(text, path) {
  const key = 'line:' + WT_hash(text),
    M = originMarks();
  if (M[key]) return { ...M[key], key };
  if (path && findEdit(path)) {
    const textOf = l => (typeof l === 'string' ? l : l.text);
    if (!(baseValue(path) || []).some(l => textOf(l) === text))
      return { origin: 'yours', key, note: 'Typed in edit mode.' };
  }
  const o = originOf('dialogue', key, path && path[1] === 'events' ? 'scene:' + path[2] : '');
  return { ...o, key };
}
function soundOrigin(id) {
  const key = 'sound:' + id,
    M = originMarks(),
    from = WT_SND.source[id] || (((WT_SND.defs.sounds[id] || {}).files || []).length ? 'repo' : 'synth');
  if (from === 'synth') return { origin: 'ai', key, note: 'Placeholder sound made by AI-written code.' };
  if (M[key]) return { ...M[key], key };
  return { origin: 'outside', key, note: 'Audio file. Where it was found is not recorded yet.' };
}
/** A weapon's picture: drawn by code unless the designer loaded art for it. */
function weaponArtOrigin(id) {
  const a = AN['weapon.' + id] || {},
    M = originMarks();
  if (M['weapon:' + id]) return { ...M['weapon:' + id], key: 'weapon:' + id };
  if (a.png || a.file) return { origin: 'outside', key: 'weapon:' + id, note: 'Loaded art file.' };
  return { ...originOf('weapons'), key: 'weapon:' + id };
}
function personOrigin(who) {
  return { ...originOf('people', who && 'person:' + who), key: who ? 'person:' + who : 'kind:people' };
}

// ---------- on and off ----------
function setAiDetect(on) {
  SET.aiDetect = !!on;
  saveSettings();
  const box = inputEl('sAiDetect');
  if (box) box.checked = SET.aiDetect;
  originView.all = false;
  originView.kind = '';
  refreshOrigins();
}

// ---------- what is where ----------
const originView = { kind: '', all: false, things: /** @type {Record<string, any[]>} */ ({}), shut: false, html: '' };
const PLANT_KIND = i => (/grass/i.test(PLANT_IDS[flora[i] - PLANT0]) ? 'grass' : 'flowers');
/** The kind of what stands or grows on tile i. */
function tileKind(i) {
  const t = map[i];
  if (flora[i] >= PLANT0 && t === 0) return PLANT_KIND(i);
  if (t === 2) return 'trees';
  if (t === 11) return 'water';
  if (t === 1 || t === 7 || t === 8) return 'walls';
  return 'ground';
}
/** Screen box of a structure, roof included. */
function structureRect(S) {
  const x = sxOf(S.bx0, S.by1),
    y = syOf(S.bx0, S.by0) - S.h * Z_PX;
  return { x, y, w: sxOf(S.bx1, S.by0) - x, h: syOf(S.bx1, S.by1) - y };
}
const bodyRect = o => {
  const s = toScreenZ(o.x, o.y, o.z || 0),
    k = o.size && o.npc ? o.size : 1;
  return { x: s.x - 24 * k, y: s.y - 72 * k, w: 48 * k, h: 80 * k };
};
const onScreen = r => r.x + r.w > 0 && r.x < VW && r.y + r.h > 0 && r.y < VH;
/** Everything on screen by kind: tiles as { x, y }, other things as screen boxes. */
function scanOrigins() {
  const out = /** @type {Record<string, any[]>} */ ({});
  const add = (k, v) => (out[k] || (out[k] = [])).push(v);
  if (!ctrl || !map || (state !== 'play' && state !== 'dead')) return out;
  const R = Math.ceil(Math.max(VW, VH) / HH / 2) + 2,
    cx = Math.floor(ctrl.x),
    cy = Math.floor(ctrl.y);
  for (let y = Math.max(0, cy - R); y <= Math.min(MH - 1, cy + R); y++)
    for (let x = Math.max(0, cx - R); x <= Math.min(MW - 1, cx + R); x++) {
      const i = y * MW + x;
      if (!seen[i]) continue;
      const s = toScreenZ(x + 0.5, y + 0.5, floorZAt(x, y));
      if (s.x < -HW || s.x > VW + HW || s.y < -HH || s.y > VH + HH) continue;
      const k = tileKind(i);
      add(k, { x, y });
      if (k !== 'ground' && k !== 'water' && k !== 'walls') add('ground', { x, y });
    }
  for (const S of structures) {
    const r = structureRect(S);
    if (onScreen(r)) add('buildings', r);
  }
  for (const p of props) {
    const s = toScreenZ(p.x, p.y, floorZAt(Math.floor(p.x), Math.floor(p.y)));
    const r = { x: s.x - 28, y: s.y - 44, w: 56, h: 60 };
    if (onScreen(r)) add('props', r);
  }
  for (const o of party.concat(/** @type {any} */ (story && depth === 0 ? residents : []))) {
    const r = bodyRect(o);
    if (onScreen(r)) add('people', r);
  }
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const r = bodyRect(e),
      i = Math.floor(e.y) * MW + Math.floor(e.x);
    if (seen[i] && onScreen(r)) add('enemies', r);
  }
  return out;
}

/** The thing at a screen point: { title, kind, o } where o is its origin. Null over nothing. */
function originAt(sx, sy) {
  if (!ctrl || !map) return null;
  const inside = r => sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h;
  const weapon = id => ({ title: IT[id].name, kind: 'weapons', o: weaponArtOrigin(id) });
  if (dialogue && dialogue.kind === 'talk' && inside(dialogueBox())) {
    const l = dialogue.lines[dialogue.i];
    if (!l) return null;
    const text = typeof l === 'string' ? l : l.text;
    return { title: 'This line', kind: 'dialogue', o: lineOrigin(text, dialogue.src) };
  }
  const belt = beltHit(sx, sy);
  if (belt >= 0) {
    const id = belt < 2 && ctrl.eq[beltHands[belt]];
    return id && IT[id] && IT[id].type === 'weapon'
      ? weapon(id)
      : { title: 'Hotbar', kind: 'interface', o: originOf('interface') };
  }
  const bodies = party
    .concat(
      /** @type {any} */ (story && depth === 0 ? residents : []),
      ents.filter(e => e.hp > 0)
    )
    .sort((a, b) => b.x + b.y - a.x - a.y);
  for (const e of bodies) {
    const o = /** @type {any} */ (e);
    if (!inside(bodyRect(o))) continue;
    if (o.team === 'enemy') {
      if (!seen[Math.floor(o.y) * MW + Math.floor(o.x)]) continue;
      return { title: (o.b && o.b.name) || niceId(o.type), kind: 'enemies', o: originOf('enemies', 'enemy:' + o.type) };
    }
    return { title: o.name, kind: 'people', o: personOrigin(lookOfBody(o)) };
  }
  const w = pickWorld(sx, sy),
    x = Math.floor(w.x),
    y = Math.floor(w.y);
  for (const p of props)
    if (Math.floor(p.x) === x && Math.floor(p.y) === y)
      return { title: niceId(p.type || p.kind || 'object'), kind: 'props', o: originOf('props') };
  const S = structures.filter(s => inside(structureRect(s))).sort((a, b) => b.bx1 + b.by1 - a.bx1 - a.by1)[0];
  if (S)
    return {
      title: PREFABS[S.id] ? PREFABS[S.id].name : niceId(S.id || 'building'),
      kind: 'buildings',
      o: originOf('buildings', S.id && 'prefab:' + S.id),
    };
  if (x < 0 || y < 0 || x >= MW || y >= MH || !seen[y * MW + x]) return null;
  const k = tileKind(y * MW + x),
    i = y * MW + x;
  const T = k === 'trees' ? treeKindAt(i) : null,
    P = k === 'grass' || k === 'flowers' ? plantKindAt(i) : null;
  return { title: (T && T.name) || (P && P.name) || ORIGIN_KINDS[k], kind: k, o: originOf(k) };
}

// ---------- the screen ----------
const originPanel = el('div', { id: 'origins', hidden: true }),
  originTag = el('div', { id: 'originTag', hidden: true });
document.body.append(originPanel, originTag);

const originBadge = o =>
  el('b', { class: 'badge ' + o.origin, title: ORIGIN_PUBLIC[o.origin] }, ORIGIN_SHORT[o.origin]);
/** A link to where something was found. Only web addresses become links. */
const sourceLink = url =>
  /^https?:\/\//.test(url || '')
    ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Source')
    : null;

/** Rows for the menu, where the pictures are files. */
function menuRows() {
  return [
    { kind: 'menuart', title: 'Menu pictures', o: originOf('menuart', 'file:ui/wood.webp') },
    { kind: 'menuart', title: 'Class emblems', o: originOf('menuart', 'file:ui/knight.webp') },
    { kind: 'menuart', title: 'Title font', o: originOf('menuart', 'file:ui/cormorant.woff') },
    { kind: 'interface', title: ORIGIN_KINDS.interface, o: originOf('interface') },
  ];
}
function refreshOrigins() {
  const show = SET.aiDetect && !settingsOpen() && !editOn;
  originPanel.hidden = !show;
  originPanel.classList.toggle('inMenu', state === 'menu');
  // stop short of the dialogue box and its stamp
  originPanel.style.maxHeight =
    state !== 'menu' && dialogue && dialogue.kind === 'talk' ? dialogueBox().y - 122 + 'px' : '';
  if (!show) {
    originTag.hidden = true;
    return;
  }
  const inRun = !!ctrl && (state === 'play' || state === 'dead');
  originView.things = inRun ? scanOrigins() : {};
  let rows;
  if (inRun) {
    const list = Object.keys(ORIGIN_KINDS)
      .filter(k => originView.things[k])
      .map(k => ({ kind: k, title: ORIGIN_KINDS[k], o: originOf(k) }));
    if (weather && weather.type !== 'sunny')
      list.push({ kind: 'weather', title: ORIGIN_KINDS.weather, o: originOf('weather') });
    if (story && depth === 0) list.push({ kind: 'village', title: ORIGIN_KINDS.village, o: originOf('village') });
    for (const k of ['weapons', 'rules', 'skills', 'interface'])
      list.push({ kind: k, title: ORIGIN_KINDS[k], o: originOf(k) });
    rows = list;
  } else rows = menuRows();
  const files = Object.entries(originMarks()).filter(([, m]) => m.source || m.origin === 'outside');
  // rebuilt only when it changes, so scrolling and hovering are left alone
  const sig = JSON.stringify([rows.map(r => [r.title, r.o.origin]), files, originView.shut, originView.all, inRun]);
  if (sig === originView.html) return;
  originView.html = sig;
  const row = r =>
    el(
      'li',
      {
        onmouseenter: () => (originView.kind = r.kind),
        onmouseleave: () => (originView.kind = ''),
      },
      el('span', {}, r.title),
      originBadge(r.o)
    );
  const nameOf = key =>
    key
      .replace(/^(file|sound):/, '')
      .replace(/^.*\//, '')
      .replace(/^\w+:/, '');
  const toggle = el(
    'button',
    {
      type: 'button',
      'aria-expanded': String(!originView.shut),
      onclick: () => {
        originView.shut = !originView.shut;
        refreshOrigins();
      },
    },
    originView.shut ? 'Show' : 'Hide'
  );
  const all = el(
    'button',
    {
      type: 'button',
      class: originView.all ? 'on' : '',
      'aria-pressed': String(originView.all),
      onclick: () => {
        originView.all = !originView.all;
        refreshOrigins();
      },
    },
    'Highlight all'
  );
  originPanel.replaceChildren(
    el('header', {}, el('h2', {}, 'AI detection'), toggle),
    ...(originView.shut
      ? []
      : [
          el('ul', {}, ...rows.map(row)),
          inRun && all,
          inRun && el('p', {}, 'Point at a row or at anything in the world.'),
          el(
            'details',
            {},
            el('summary', {}, 'Outside files and sources'),
            el(
              'ul',
              {},
              ...files.map(([key, m]) =>
                el(
                  'li',
                  {},
                  el('span', { title: m.note || '' }, nameOf(key)),
                  sourceLink(m.source) || el('i', {}, 'no link yet')
                )
              )
            )
          ),
        ]
    ).filter(Boolean)
  );
}

/** Highlights over the world. Called by render() before the HUD. */
function drawOrigins() {
  if (!SET.aiDetect || !ctrl) return;
  const kinds = originView.all ? Object.keys(originView.things).filter(k => k !== 'ground') : [originView.kind];
  if (originView.all) kinds.unshift('ground');
  ctx.save();
  for (const k of kinds) {
    const list = originView.things[k];
    if (!list) continue;
    const color = ORIGIN_COLORS[originOf(k).origin];
    ctx.fillStyle = color + (k === 'ground' && originView.all ? '33' : '77');
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const t of list) {
      if (t.w === undefined) {
        const s = toScreenZ(t.x + 0.5, t.y + 0.5, floorZAt(t.x, t.y));
        ctx.moveTo(s.x, s.y - HH);
        ctx.lineTo(s.x + HW, s.y);
        ctx.lineTo(s.x, s.y + HH);
        ctx.lineTo(s.x - HW, s.y);
        ctx.closePath();
      }
    }
    ctx.fill();
    for (const r of list) if (r.w !== undefined) ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  ctx.restore();
}
/** The stamp on the line being said, over the dialogue box. */
function drawOriginLine() {
  if (!SET.aiDetect) return;
  ctx.save();
  if (dialogue && dialogue.kind === 'talk' && dialogue.lines[dialogue.i]) {
    const l = dialogue.lines[dialogue.i],
      o = lineOrigin(typeof l === 'string' ? l : l.text, dialogue.src),
      B = dialogueBox(),
      label = ORIGIN_SHORT[o.origin];
    ctx.font = 'bold 12px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = '#19191a';
    ctx.fillRect(B.x + B.w - w, B.y - 22, w, 20);
    ctx.fillStyle = ORIGIN_COLORS[o.origin];
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, B.x + B.w - w + 7, B.y - 11);
  }
  ctx.restore();
}

addEventListener('mousemove', e => {
  if (!SET.aiDetect || editOn || e.target !== cv || state !== 'play' || settingsOpen()) {
    originTag.hidden = true;
    return;
  }
  const p = originAt(e.clientX, e.clientY);
  originTag.hidden = !p;
  if (!p) return;
  originTag.replaceChildren(
    el('span', {}, p.title),
    originBadge(p.o),
    el('small', {}, ORIGIN_PUBLIC[p.o.origin] + (p.o.note ? '. ' + p.o.note : ''))
  );
  originTag.style.left = Math.min(e.clientX + 16, VW - originTag.offsetWidth - 8) + 'px';
  originTag.style.top = Math.min(e.clientY + 18, VH - originTag.offsetHeight - 8) + 'px';
});
setInterval(refreshOrigins, 400);

// ---------- edit mode: change a label, record where it was found ----------
/** Every marked thing and every kind, for the list. */
function originEntries() {
  const M = originMarks(),
    out = Object.keys(ORIGIN_KINDS).map(k => ({ key: 'kind:' + k, title: ORIGIN_KINDS[k], o: originOf(k) }));
  for (const [key, m] of Object.entries(M))
    if (!key.startsWith('kind:')) out.push({ key, title: originTitle(key), o: { ...m, key } });
  for (const id of Object.keys(WT_SND.defs.sounds)) {
    const key = 'sound:' + id;
    if (!M[key]) out.push({ key, title: originTitle(key), o: soundOrigin(id) });
  }
  return out;
}
/** What a mark is about, in words. */
function originTitle(key, given) {
  if (given) return given;
  const [type, ...rest] = key.split(':'),
    id = rest.join(':');
  if (type === 'kind') return ORIGIN_KINDS[id] || niceId(id);
  if (type === 'sound') return 'Sound: ' + ((WT_SND.defs.sounds[id] || {}).label || id);
  if (type === 'file') return id.replace(/^.*\//, '');
  if (type === 'weapon') return 'Art: ' + (IT[id] ? IT[id].name : niceId(id));
  if (type === 'line') return 'A line of dialogue';
  return niceId(type) + ': ' + niceId(id);
}
function openOrigin(key, title) {
  leaveScene();
  ed.view = 'origins';
  ed.origin = key ? { key, title: originTitle(key, title) } : null;
  drawEdit();
}
function setMark(key, mark, tag = '') {
  setEdit(['origins', 'marks', key], mark, tag);
}
function originForm(key, title) {
  const M = originMarks(),
    type = key.split(':')[0],
    now = M[key] || (type === 'sound' ? soundOrigin(key.slice(6)) : originOf(type === 'kind' ? key.slice(5) : type));
  const mark = over => {
    const m = {
      origin: now.origin,
      ...(now.source && { source: now.source }),
      ...(now.note && { note: now.note }),
      ...over,
    };
    if (!m.source) delete m.source;
    return m;
  };
  const link = el('input', {
    type: 'url',
    value: now.source || '',
    placeholder: 'https://…',
    'aria-label': 'Where you found it',
  });
  const said = el('small', { class: 'warn' });
  link.onchange = () => {
    const v = link.value.trim();
    if (v && !/^https?:\/\/\S+$/.test(v)) return void (said.textContent = 'A link starts with https://');
    setMark(key, mark({ source: v, ...(v && now.origin === 'ai' && { origin: 'outside' }) }));
    drawEdit();
  };
  return el(
    'div',
    { class: 'originForm' },
    el('h3', {}, title),
    el(
      'div',
      { class: 'row' },
      ...WT_ORIGINS.map(k =>
        btn(ORIGIN_NAMES[k], () => (setMark(key, mark({ origin: k })), drawEdit()), now.origin === k ? 'on' : '')
      )
    ),
    el('label', {}, 'Where you found it (link)', link),
    said,
    now.note && el('p', { class: 'fine' }, now.note)
  );
}
function viewOrigins() {
  const list = /** @type {any} */ (el('div', { class: 'list' }));
  list.fill = () => {
    const rows = originEntries()
      .filter(e => matches(e.title, ORIGIN_NAMES[e.o.origin]))
      .map(e =>
        el(
          'button',
          {
            type: 'button',
            class: 'item' + (findEdit(['origins', 'marks', e.key]) ? ' changed' : ''),
            onclick: () => openOrigin(e.key, e.title),
          },
          el('b', {}, e.title),
          originBadge(e.o),
          e.o.source && el('small', {}, e.o.source)
        )
      );
    return rows.length ? rows : [el('p', {}, 'Nothing matches that.')];
  };
  list.append(...list.fill());
  const on = el('input', {
    type: 'checkbox',
    checked: SET.aiDetect,
    onchange: () => setAiDetect(on.checked),
  });
  return [
    panelHead('AI detection', 'Click anything in the world, or pick from the list. Unmarked things count as AI.', null),
    el('label', {}, on, ' Show AI detection while playing'),
    ed.origin ? originForm(ed.origin.key, ed.origin.title) : null,
    searchField('Search things and labels', list),
    list,
  ];
}
/** A click in the world while the AI detection tab is open. */
function originEditPick(sx, sy) {
  const p = originAt(sx, sy);
  if (!p) return null;
  return {
    rect: { x: sx - 14, y: sy - 14, w: 28, h: 28 },
    label: p.title + ': ' + ORIGIN_NAMES[p.o.origin],
    go: () => openOrigin(p.o.key, p.title),
  };
}
/** A label change in the list of changes. */
function originWords(e) {
  const key = e.path[2],
    m = e.new || {};
  return {
    kind: 'Label',
    text: originTitle(key) + ': ' + (ORIGIN_NAMES[m.origin] || 'default') + (m.source ? ', found at ' + m.source : ''),
  };
}
refreshOrigins();
