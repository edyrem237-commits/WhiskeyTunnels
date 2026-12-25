// Two independent design boards per class. IDs survive renaming, dragging and deleting other dots.
(() => {
  const role = $('draftClass'),
    board = $('draftBoard'),
    canvas = $('draftCanvas'),
    lines = $('draftLines'),
    status = $('draftStatus');
  const name = $('draftName'),
    level = $('draftLevel'),
    entry = $('draftEntry'),
    connect = $('draftConnect');
  let graph,
    selected,
    connecting = false;
  const boardHists = new Map();
  const boardKey = () => role.value + ':' + board.value;
  function currentHist() {
    const k = boardKey();
    if (!boardHists.has(k)) {
      boardHists.set(
        k,
        makeSnapHist(
          () => ({ graph, selectedId: selected ? selected.id : null }),
          snap => {
            graph = snap.graph;
            connecting = false;
            selected = snap.selectedId !== null ? node(snap.selectedId) || null : null;
            name.value = selected?.name ?? '';
            level.value = selected?.level ?? 1;
            entry.value = selected?.entry ?? '';
            name.dataset.wtFocusVal = name.value;
            level.dataset.wtFocusVal = level.value;
            entry.dataset.wtFocusVal = entry.value;
            skillDrafts.save(role.value, board.value, graph, status);
            render();
          }
        )
      );
    }
    return boardHists.get(k);
  }
  const save = (immediate = false) => {
    skillDrafts.save(role.value, board.value, graph, status);
    const h = currentHist();
    if (immediate) h.commit();
    else h.mark();
  };
  const node = id => graph.nodes.find(n => n.id === id);
  function drawLines() {
    lines.replaceChildren();
    for (const { from, to } of graph.links) {
      const a = node(from),
        b = node(to);
      const dx = ((b.x - a.x) * canvas.clientWidth) / 100,
        dy = ((b.y - a.y) * canvas.clientHeight) / 100;
      const gap = Math.min(0.45, 19 / Math.hypot(dx, dy));
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      for (const [key, value] of Object.entries({
        x1: a.x + '%',
        y1: a.y + '%',
        x2: b.x + (a.x - b.x) * gap + '%',
        y2: b.y + (a.y - b.y) * gap + '%',
        stroke: '#e59a6b',
        'stroke-width': '2',
        'marker-end': 'url(#draftArrow)',
      }))
        line.setAttribute(key, value);
      lines.append(line);
    }
  }
  function select(n) {
    if (connecting && selected && n && selected !== n) {
      const i = graph.links.findIndex(e => e.from === selected.id && e.to === n.id);
      if (i >= 0) graph.links.splice(i, 1);
      else graph.links.push({ from: selected.id, to: n.id });
      save(true);
    }
    selected = n;
    connecting = false;
    name.value = n?.name ?? '';
    level.value = n?.level ?? 1;
    entry.value = n?.entry ?? '';
    name.dataset.wtFocusVal = name.value;
    level.dataset.wtFocusVal = level.value;
    entry.dataset.wtFocusVal = entry.value;
    render();
  }
  function render() {
    canvas.querySelectorAll('button').forEach(b => b.remove());
    $('draftHint').hidden = graph.nodes.length > 0;
    $('draftFields').disabled = !selected;
    $('draftHeading').textContent = selected ? 'Entry ' + selected.id : 'Select or place a dot';
    connect.textContent = connecting ? 'Cancel link' : 'Connect';
    connect.setAttribute('aria-pressed', String(connecting));
    const links = $('draftLinks');
    links.replaceChildren();
    for (const edge of graph.links) {
      if (edge.from !== selected?.id && edge.to !== selected?.id) continue;
      const row = document.createElement('div');
      row.textContent = '#' + edge.from + ' → #' + edge.to;
      links.append(row);
    }
    drawLines();
    for (const n of graph.nodes) {
      const dot = document.createElement('button'),
        caption = document.createElement('span');
      dot.textContent = n.id;
      caption.textContent = n.name;
      dot.append(caption);
      dot.setAttribute('aria-pressed', String(n === selected));
      function position() {
        dot.style.left = n.x + '%';
        dot.style.top = n.y + '%';
      }
      position();
      dot.onclick = () => select(n);
      dot.onpointerdown = e => {
        if (connecting || e.button !== 0) return;
        dot.setPointerCapture(e.pointerId);
        dot.onpointermove = ev => {
          if (!dot.hasPointerCapture(ev.pointerId) || Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3)
            return;
          Object.assign(n, point(ev));
          position();
          drawLines();
        };
        dot.onpointerup = dot.onpointercancel = () => {
          dot.onpointermove = null;
          save(true);
        };
      };
      canvas.append(dot);
    }
  }
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    const pos = (v, size, min, max) => Math.max(min, Math.min(max, Math.round((v / size) * 1000) / 10));
    return { x: pos(e.clientX - rect.left, rect.width, 8, 92), y: pos(e.clientY - rect.top, rect.height, 6, 86) };
  }
  canvas.onclick = e => {
    if (e.target !== canvas) return;
    if (connecting) {
      select(selected);
      return;
    }
    const id = graph.nextId ?? 1;
    graph.nextId = id + 1;
    const n = { id, ...point(e), name: '', level: 1, entry: '' };
    graph.nodes.push(n);
    select(n);
    save(true);
    name.focus({ preventScroll: true });
  };
  connect.onclick = () => {
    connecting = !connecting;
    render();
  };
  $('draftDelete').onclick = () => {
    if (!selected || !confirm('Delete dot ' + selected.id + ' and its links?')) return;
    graph.nodes = graph.nodes.filter(n => n !== selected);
    graph.links = graph.links.filter(e => e.from !== selected.id && e.to !== selected.id);
    select(null);
    save(true);
  };
  name.oninput = () => {
    if (!selected) return;
    selected.name = name.value;
    canvas.querySelector('[aria-pressed=true] span').textContent = name.value;
    save();
  };
  entry.oninput = () => {
    if (!selected) return;
    selected.entry = entry.value;
    save();
  };
  level.oninput = () => {
    if (!selected || !level.value || !level.validity.valid) return;
    selected.level = level.valueAsNumber;
    save();
  };
  level.onchange = () => {
    level.value = selected?.level ?? 1;
  };
  function load() {
    graph = skillDrafts.read(role.value, board.value);
    level.max = data.levels.maxLevel;
    $('draftRun').href = 'index.html?godmode=' + encodeURIComponent(role.value);
    status.textContent = 'Autosaves in this browser';
    select(graph.nodes[0]);
    currentHist();
  }
  registerTabHist('skills', {
    commit: () => currentHist().commit(),
    mark: () => currentHist().mark(),
    step: back => currentHist().step(back),
    get counts() {
      return currentHist().counts;
    },
  });
  for (const id of Object.keys(data.classes)) role.add(new Option(data.classes[id].name, id));
  role.onchange = board.onchange = () => {
    currentHist().commit();
    load();
  };
  $('draftExport').onclick = () => skillDrafts.download(data.classes);
  $('draftReset').onclick = () => {
    if (!confirm('Put this board back to the game’s own? Ctrl+Z brings yours back.')) return;
    graph = skillDrafts.base(role.value, board.value);
    select(graph.nodes[0]);
    save(true);
    localStorage.removeItem(skillDrafts.key(role.value, board.value));
  };
  TAB_UI.skills = load;
  new ResizeObserver(drawLines).observe(canvas);
  load();
})();
