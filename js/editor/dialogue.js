// The dialogue writing page (dialogue.html): every line in the game, to read and rewrite. It changes nothing in the game's
// look. Rewrites to data/story.json are kept with edit mode's own changes (localStorage wt-edits-v1), so F2 and the game
// in this browser have them too. Lines edit mode can't hold (written in code, quips, hints) are kept apart and go into
// the saved file as notes. `npm run import` reads that file.
(function () {
  const OWN_KEY = 'wt-dialogue-v1';
  const $ = id => /** @type {any} */ (document.getElementById(id));
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props))
      if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    node.append(...kids.filter(k => k !== null && k !== ''));
    return node;
  };
  const read = key => {
    try {
      return JSON.parse(localStorage.getItem(key) || '') || {};
    } catch {
      return {};
    }
  };

  /** Every scene: { key, path, lines, spoken, story (edit mode can hold it), note } */
  let scenes = [];
  let story = null;
  let history = [];
  let open = null;
  /** Code and other lines, and the reasons given: { drafts: {key: lines}, base: {key: lines}, why: {key: text} } */
  const own = { drafts: {}, base: {}, why: {}, ...read(OWN_KEY) };
  let stored = WT_loadEdits();

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const copy = v => JSON.parse(JSON.stringify(v));
  const editOf = s => stored.edits.find(e => e.path.join('/') === s.path.join('/'));
  const linesOf = s => (s.story ? editOf(s)?.new : own.drafts[s.key]) || s.lines;
  const changed = s => !same(linesOf(s), s.lines);
  const isOutdated = s =>
    s.story
      ? !!(editOf(s) && editOf(s).old != null && !same(editOf(s).old, s.lines))
      : !!(own.drafts[s.key] && own.base[s.key] && !same(own.base[s.key], s.lines));
  const textOf = l => (typeof l === 'string' ? l : l.text);

  function keep(s, lines) {
    stored = WT_loadEdits(); // edit mode in another tab may have saved since
    if (s.story) {
      const path = s.path.join('/');
      stored.edits = stored.edits.filter(e => e.path.join('/') !== path);
      if (!same(lines, s.lines)) stored.edits.push({ path: s.path, old: s.lines, new: lines });
    } else if (same(lines, s.lines)) {
      delete own.drafts[s.key];
      delete own.base[s.key];
    } else {
      own.drafts[s.key] = lines;
      own.base[s.key] = copy(s.lines);
    }
    try {
      localStorage.setItem(WT_EDITS_KEY, JSON.stringify({ ...read(WT_EDITS_KEY), edits: stored.edits }));
      localStorage.setItem(OWN_KEY, JSON.stringify(own));
      status();
    } catch {
      $('status').textContent = 'This browser would not save. Download your rewrites now.';
    }
  }
  const syncBtn = el('button', {
    type: 'button',
    id: 'syncOutdated',
    textContent: 'Sync outdated drafts',
    hidden: true,
    onclick: () => {
      for (const s of scenes.filter(isOutdated)) {
        delete own.why[s.key];
        keep(s, copy(s.lines));
      }
      fillList();
      if (open) show(open);
    },
  });
  document.querySelector('header .tools')?.prepend(syncBtn);
  function status() {
    const n = scenes.filter(changed).length;
    const oldN = scenes.filter(isOutdated).length;
    syncBtn.hidden = !oldN;
    $('status').textContent = n
      ? n + ' scene(s) rewritten, saved in this browser' + (oldN ? ' (' + oldN + ' outdated)' : '')
      : scenes.length + ' scenes';
  }

  // ---------- where the lines are ----------
  // the same walk as storyScenes in tools/dialogue.js, keeping each list as it is in the file
  function storyScenes() {
    const plain =
      /^(residents\/.*\/talk|ventureTalk\/people\/.*\/talk(After)?|town\/newcomerTalk|quips\/speakers\/.*)$/;
    const walk = (o, path, note) => {
      const key = path.slice(1).join('/');
      if (typeof o === 'string') {
        if (/^search\/.*\/hint$/.test(key)) add(key, path, [{ speaker: 'nun', text: o }], note);
        return;
      }
      if (!o || typeof o !== 'object' || key === 'ventureTalk/about') return;
      note = (typeof o.note === 'string' && o.note) || note;
      if (Array.isArray(o) && o.length) {
        if (o.every(l => typeof l?.text === 'string' && 'speaker' in l)) return add(key, path, o, note);
        if (plain.test(key) && o.every(l => typeof l === 'string')) return add(key, path, o, note);
      }
      for (const [k, v] of Object.entries(o)) walk(v, path.concat(Array.isArray(o) && v?.id ? v.id : k), note);
    };
    for (const part of ['events', 'residents', 'town', 'ventureTalk', 'quips', 'search'])
      if (story[part]) walk(story[part], ['story', part], '');
  }
  function add(key, path, lines, note) {
    const s = { key, path, lines: copy(lines), note, spoken: typeof lines[0] !== 'string', story: false };
    s.story = !key.startsWith('search/') && WT_editOk({ path, old: s.lines, new: s.lines });
    scenes.push(s);
  }
  /** The sentences written in a script, under the top-level name that holds them: { 'code/NAME': [text] }. */
  function codeScenes(source, out) {
    const token =
      /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`|\/(?![/*])(?<=[=(,:!&|?{;[]\s*\/)(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n])+\/|^(?:async )?(?:function\*?|const|let|var) +([\w$]+)/gm;
    let name = '';
    for (const m of source.matchAll(token)) {
      if (m[4]) name = m[4];
      const raw = m[1] ?? m[2] ?? m[3];
      if (raw === undefined || !name) continue;
      const text = raw
        .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c));
      if (/\s/.test(text) && /^[\p{Lu}…“.]/u.test(text) && /[.?!…”]$/.test(text))
        (out['code/' + name] ||= []).push(text);
    }
    return out;
  }

  // ---------- names ----------
  function people() {
    const names = { player: 'You', nun: 'Nun', scream: 'A scream' };
    const walk = o => {
      if (!o || typeof o !== 'object') return;
      if (typeof o.id === 'string' && typeof o.name === 'string') names[o.id] = o.name;
      Object.values(o).forEach(walk);
    };
    walk(story);
    for (const [id, c] of Object.entries(story.companions || {})) names[id] = c.name;
    return names;
  }
  let names = {};
  const nameOf = id => names[id] || words(id);
  const words = k => (k === 'rainLines' ? 'in rain' : k).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  const groupOf = s =>
    ({
      events: 'Story scenes',
      residents: 'Villagers',
      town: 'Newcomers',
      quips: 'Remarks and banter',
      search: 'The search',
      code: 'Other lines (written in code)',
    })[s.key.split('/')[0]] || 'Venture talk';
  const titleOf = s =>
    s.key
      .split('/')
      .slice(1)
      .filter(k => !/^(lines|talk|byCast)$/.test(k))
      .map(words)
      .join(' · ');

  // ---------- when a scene plays ----------
  const eventOf = s => (s.key.startsWith('events/') ? story.events.find(e => e.id === s.path[2]) : null);
  /** Only a campaign saved before today's first venture reaches these: its jobs are never `opening: false`, its one
   *  weapon is taken off the rack without `itemTaken`, and it has its own way home instead of `fleeing`. */
  const oldOnly = s => {
    const e = eventOf(s);
    return !!e && (e.opening === false || e.on === 'itemTaken' || e.on === 'fleeing');
  };
  /** What a new game has to do to see it, where the event's own conditions say. */
  function whenPlays(s) {
    const [group, section, mission, variant] = s.key.split('/');
    if (group === 'ventureTalk') {
      const phase = section === 'beatrice' ? mission : section;
      const type = section === 'beatrice' ? variant : mission;
      if (story.ventureTalk.byCast?.[phase]?.[type])
        return 'Fallback scene. The current game uses the party-specific dialogue for this mission and phase.';
    }
    if (oldOnly(s)) return 'New games never show this scene, only older saves. No need to rewrite it.';
    const e = eventOf(s),
      out = [];
    if (!e) return '';
    if (e.opening) out.push('you are seen on the first venture');
    if (e.ran === true) out.push('you were seen on the first venture and got home without bad injuries');
    if (e.ran === false) out.push('you were not seen on the first venture, or came home badly hurt');
    if (e.found === 'all') out.push('everyone missing was found');
    if (e.found === 'some') out.push('someone is still missing');
    if (s.key.endsWith('/rainLines')) out.push('it is raining');
    return out.length ? 'Plays only if ' + out.join(', and ') + '.' : '';
  }

  // ---------- the list ----------
  function fillList() {
    const need = $('search').value.toLowerCase().split(/\s+/).filter(Boolean),
      only = $('onlyChanged').checked;
    const groups = new Map();
    let shown = 0,
      left = 0;
    for (const s of scenes) {
      if (only && !changed(s)) continue;
      const hay = (
        titleOf(s) +
        ' ' +
        linesOf(s)
          .map(l => (l.speaker ? nameOf(l.speaker) + ' ' : '') + textOf(l))
          .join(' ')
      ).toLowerCase();
      if (!need.every(w => hay.includes(w))) continue;
      if (++shown > 400) {
        left++;
        continue;
      }
      const group = groupOf(s);
      if (!groups.has(group)) groups.set(group, []);
      const b = el('button', {
        type: 'button',
        textContent: titleOf(s) + (oldOnly(s) ? ' (never in new games)' : '') + (isOutdated(s) ? ' (outdated)' : ''),
      });
      b.dataset.key = s.key;
      b.classList.toggle('changed', changed(s));
      b.classList.toggle('outdated', isOutdated(s));
      b.classList.toggle('on', s === open);
      b.classList.toggle('old', oldOnly(s));
      b.onclick = () => show(s);
      groups.get(group).push(b);
    }
    $('list').replaceChildren(
      ...[...groups].flatMap(([g, list]) => [el('h3', {}, g), ...list]),
      el('p', { class: 'dim' }, left ? left + ' more: search to narrow them down.' : shown ? '' : ' Nothing found.')
    );
  }

  // ---------- one scene ----------
  const grow = t => {
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 2 + 'px';
  };
  function show(s, focus = -1) {
    open = s;
    const lines = copy(linesOf(s));
    const mark = () => {
      const b = $('list').querySelector('[data-key="' + CSS.escape(s.key) + '"]');
      b?.classList.toggle('changed', changed(s));
    };
    const save = () => {
      keep(s, lines);
      mark();
    };
    const redraw = i => {
      save();
      show(s, i);
    };
    const free = s.spoken && s.story; // a speaker can be chosen
    const cards = lines.map((line, i) => {
      const was = el('div', { class: 'was' });
      const card = el('div', { class: 'line' });
      const compare = () => {
        const old = s.lines[i];
        const differs = !old || !same(old, lines[i]);
        card.classList.toggle('changed', differs);
        was.textContent = !differs
          ? ''
          : old
            ? 'Was (' + (old.speaker ? nameOf(old.speaker) : 'this line') + '): ' + textOf(old)
            : 'New line';
      };
      const box = el('textarea', { rows: 1, value: textOf(line), 'aria-label': 'Line ' + (i + 1) });
      box.oninput = () => {
        if (typeof line === 'string') lines[i] = box.value;
        else line.text = box.value;
        grow(box);
        compare();
        save();
      };
      let who = el('span', {}, line.speaker ? nameOf(line.speaker) : 'Line ' + (i + 1));
      if (free) {
        who = el('select', { 'aria-label': 'Speaker' });
        const ids = new Set([line.speaker, 'player', ...Object.keys(names)]);
        who.append(...[...ids].map(id => el('option', { value: id }, nameOf(id))));
        who.value = line.speaker;
        who.onchange = () => {
          line.speaker = who.value;
          compare();
          save();
        };
      }
      const tools = s.story
        ? [
            el('button', {
              type: 'button',
              textContent: 'Add below',
              onclick: () => {
                lines.splice(i + 1, 0, s.spoken ? { speaker: line.speaker, text: '' } : '');
                redraw(i + 1);
              },
            }),
            el('button', {
              type: 'button',
              textContent: 'Delete',
              disabled: lines.length < 2,
              onclick: () => {
                lines.splice(i, 1);
                redraw(-1);
              },
            }),
          ]
        : [];
      compare();
      card.append(el('div', { class: 'who' }, who, el('span', { class: 'spacer' }), ...tools), box, was);
      return card;
    });
    const why = el('input', {
      id: 'why',
      value: own.why[s.key] || '',
      placeholder: 'Why you changed it (optional, goes with the rewrite)',
    });
    why.oninput = () => {
      own.why[s.key] = why.value;
      keep(s, lines);
    };
    const step = by => {
      const keys = [...$('list').querySelectorAll('button')].map(b => b.dataset.key);
      const next = scenes.find(x => x.key === keys[keys.indexOf(s.key) + by]);
      if (next) show(next);
    };
    const old = history.filter(c => c.scenes[s.key]).reverse();
    const stale = isOutdated(s)
      ? el(
          'div',
          { class: 'outdated-banner' },
          el('span', {}, 'The game’s lines changed since this browser draft was saved.'),
          el('button', {
            type: 'button',
            textContent: "Use the game's current lines",
            onclick: () => {
              delete own.why[s.key];
              keep(s, copy(s.lines));
              fillList();
              show(s);
            },
          })
        )
      : '';
    $('scene').replaceChildren(
      el('p', { class: 'dim' }, groupOf(s)),
      el('h2', {}, titleOf(s)),
      el('p', { class: 'note' }, s.note || (old[0] ? old[0].scenes[s.key].context || old[0].context : '')),
      el('p', { class: 'when' }, whenPlays(s)),
      stale,
      ...cards,
      el(
        'div',
        { class: 'bar' },
        why,
        el('button', { type: 'button', textContent: 'Previous scene', onclick: () => step(-1) }),
        el('button', { type: 'button', textContent: 'Next scene', onclick: () => step(1) }),
        el('button', {
          type: 'button',
          textContent: 'Undo my rewrite of this scene',
          onclick: () => {
            delete own.why[s.key];
            keep(s, copy(s.lines));
            fillList();
            show(s);
          },
        })
      ),
      ...old.map(c =>
        el(
          'details',
          {},
          el('summary', {}, c.at.slice(0, 10) + ': ' + c.title),
          el('p', {}, 'Why: ' + (c.scenes[s.key].why || c.why)),
          el('p', {}, 'True when it plays: ' + (c.scenes[s.key].context || c.context)),
          ...(c.scenes[s.key].was || []).map(t => el('div', {}, 'Before it: ' + t))
        )
      )
    );
    const boxes = $('scene').querySelectorAll('textarea');
    boxes.forEach(grow);
    boxes[focus]?.focus();
    for (const b of $('list').querySelectorAll('button')) b.classList.toggle('on', b.dataset.key === s.key);
  }

  // ---------- taking them out ----------
  function file() {
    const notes = [];
    const note = (about, text) => notes.push({ id: 'dialogue-' + notes.length, about, text });
    for (const s of scenes.filter(changed)) {
      if (!s.story)
        linesOf(s).forEach((l, i) => {
          if (textOf(l) !== textOf(s.lines[i]))
            note(s.key, 'Rewrite "' + textOf(s.lines[i]) + '" as "' + textOf(l) + '"');
        });
      if (own.why[s.key]) note(s.key, 'Why it was rewritten: ' + own.why[s.key]);
    }
    const edits = scenes.filter(s => s.story && changed(s)).map(editOf);
    return JSON.stringify({ format: WT_EDITS_FORMAT, edits, notes }, null, 1);
  }
  $('save').onclick = () => {
    const a = el('a', {
      href: URL.createObjectURL(new Blob([file()], { type: 'application/json' })),
      download: 'whiskeytunnels-edits-dialogue.json',
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('copy').onclick = () =>
    navigator.clipboard.writeText('My dialogue rewrites:\n```json\n' + file() + '\n```\n').then(
      () => ($('status').textContent = 'Copied'),
      () => ($('status').textContent = 'Could not copy. Use Download instead.')
    );
  $('search').oninput = fillList;
  $('onlyChanged').onchange = fillList;

  // ---------- loading ----------
  const get = url =>
    fetch(url + '?v=' + Date.now(), { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
      return r.text();
    });
  async function load() {
    await WT_ready(); // js/edition.js: until then the page may be kept hidden
    story = JSON.parse(await get('data/story.json'));
    names = people();
    storyScenes();
    // the scripts that open a dialogue (as tools/dialogue.js finds them)
    const scripts = [
      '21-story',
      '32-residents',
      '46-venture-story',
      '54-search',
      '55-act1',
      '57-apprenticeship',
      '57-opening',
    ];
    let code = null;
    if (WT_EDITION === 'home') {
      try {
        const r = await fetch('data/dialogue/code-scenes.json?v=' + Date.now(), { cache: 'no-store' });
        if (r.ok) code = await r.json();
      } catch {
        // fall back to reading the scripts directly
      }
    }
    if (!code) {
      code = {};
      for (const f of scripts.slice(1)) codeScenes(await get('js/' + f + '.js'), code);
    }
    for (const [key, lines] of Object.entries(code))
      add(key, ['code', key], lines, 'Written in the game code: the words can be rewritten, not added or removed.');
    const files = (await get('data/dialogue/files.txt')).split('\n').filter(Boolean);
    history = (await Promise.all(files.map(async f => JSON.parse(await get('data/dialogue/' + f))))).sort((a, b) =>
      a.at.localeCompare(b.at)
    );
    // a rewrite that is part of the game now is done
    for (const s of scenes) {
      if (s.story && editOf(s) && WT_sameDialogue(editOf(s).new, s.lines)) keep(s, s.lines);
      if (!s.story && own.drafts[s.key] && WT_sameDialogue(own.drafts[s.key], s.lines)) keep(s, s.lines);
    }
    fillList();
    status();
    if (scenes[0]) show(scenes[0]);
  }
  load().catch(e => ($('status').textContent = 'Could not load the dialogue: ' + e.message));
})();
