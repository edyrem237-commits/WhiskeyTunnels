// A lazy same-origin frame loads the game globals without starting its animation loop.
// The editor owns the clock and draws directly into its canvas.
let characterFrame;
function characterUI() {
  if (characterFrame) return;
  characterFrame = document.createElement('iframe');
  characterFrame.hidden = true;
  characterFrame.src = 'index.html?characterPreview=1';
  document.body.append(characterFrame);
  let attempts = 0;
  const timer = setInterval(() => {
    // __game is set by 17-menu.js, after all the art scripts: the studio alone can appear while they still load
    const view = /** @type {any} */ (characterFrame.contentWindow);
    const studio = view.__game && view.characterStudio;
    if (studio) {
      clearInterval(timer);
      setupCharacter(studio);
    } else if (++attempts > 200) {
      clearInterval(timer);
      $('charStatus').textContent = 'Preview failed to load. Reopen this tab to retry.';
      characterFrame.remove();
      characterFrame = null;
    }
  }, 75);
}
function setupCharacter(studio) {
  const d = studio.dolls,
    canvas = $('charCanvas'),
    pen = canvas.getContext('2d');
  let dir = 2,
    t = 1,
    drag = null,
    result = null;
  const view = () => d.design.views[dir];
  const status = s => ($('charStatus').textContent = s);
  const history = makeHist(
    () => d.design,
    () => {
      d.invalidate();
      sync();
      status('Unsaved character');
    }
  );
  registerTabHist('characters', history);
  const dirty = () => {
    history.mark();
    status('Unsaved character');
  };
  const previewSettings = () => Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.value]));
  const options = {},
    sliders = {};
  function select(k, title, values, start, art = false) {
    const label = document.createElement('label'),
      el = document.createElement('select');
    el.id = 'char' + k;
    label.textContent = title;
    options[k] = el;
    for (const id of Object.keys(values)) el.add(new Option(values[id].name || values[id].label || values[id], id));
    if (start != null) el.value = start;
    label.append(el);
    $(art ? 'charArt' : 'charPreview').append(label);
    return el;
  }
  const list = a => Object.fromEntries(a.map(x => [x, x]));
  const items = type => Object.fromEntries(Object.entries(data.items).filter(([, v]) => v.type === type));
  select('zoom', 'Framing', { auto: 'Fit weapon', detail: 'Face detail', wide: 'Wide' }, 'auto');
  select('cid', 'Class', data.classes, 'knight');
  select('hair', 'Hair', studio.hair, 'f_bob');
  const hairColor = select(
    'color',
    'Hair color',
    Object.fromEntries(
      Object.keys(studio.colors).map(id => [id, id.replaceAll('_', ' ').replace(/^./, ch => ch.toUpperCase())])
    ),
    'auburn'
  );
  const sample = document.createElement('span');
  sample.className = 'charColorSample';
  sample.setAttribute('aria-hidden', 'true');
  hairColor.parentElement.append(sample);
  hairColor.onchange = () => (sample.style.backgroundColor = studio.colors[hairColor.value]);
  sample.style.backgroundColor = studio.colors[hairColor.value];
  select('beard', 'Beard', studio.beards || { none: { label: 'None' } }, 'none');
  select('mustache', 'Mustache', studio.mustaches || { none: { label: 'None' } }, 'none');
  select('eyes', 'Eyes', studio.eyes || { m_default: { label: 'Classic (M)' } }, 'm_default');
  select('eyeColor', 'Eye color', studio.eyeColors || { default: { label: 'Class Default' } }, 'default');
  select('brows', 'Eyebrows', studio.brows || { default: { label: 'Default' } }, 'default');
  select('mouth', 'Mouth', studio.mouths || { m_default: { label: 'Classic (M)' } }, 'm_default');
  select('blemish', 'Blemish / Scar', studio.blemishes || { none: { label: 'None' } }, 'none');
  select('acc1', 'Face acc 1', studio.faceAccs || { none: { label: 'None' } }, 'none');
  select('acc2', 'Face acc 2', studio.faceAccs || { none: { label: 'None' } }, 'none');
  select('acc3', 'Face acc 3', studio.faceAccs || { none: { label: 'None' } }, 'none');
  select('armor', 'Armor', { '': 'None', ...items('armor') }, '');
  select('primary', 'Primary', items('weapon'), 'iron_sword');
  select('secondary', 'Secondary', { '': 'None', ...items('weapon') }, 'dagger');
  select(
    'action',
    'Action',
    list([
      'idle',
      'Ranger motion test',
      '360° turntable',
      'walk',
      'sprint',
      'left',
      'right',
      'over',
      'thrust',
      'block',
      'aim',
      'fire',
      'reload',
      'bayonet',
      'dual wield',
      'holster',
    ]),
    'idle'
  ).onchange = () => {
    const a = options.action.value;
    if (a === '360° turntable') t = 0;
    if (a === 'Ranger motion test') {
      options.cid.value = 'ranger';
      options.primary.value = 'musket';
      options.secondary.value = '';
      options.armor.value = '';
      options.zoom.value = 'detail';
      options.action.blur();
      t = 0;
    }
    if (
      ['reload', 'bayonet', 'fire'].includes(a) ||
      (a === 'aim' && data.items[options.primary.value]?.shape !== 'bow')
    )
      options.primary.value = 'musket';
    if (a === 'dual wield') {
      if (data.items[options.primary.value]?.twoHanded) options.primary.value = 'iron_sword';
      if (!options.secondary.value) options.secondary.value = 'dagger';
    }
  };
  select('expression', 'Expression', list(['auto', ...d.expressions]), 'auto');
  const layer = select('layer', 'Layer', list(d.layers), 'clothing', true);
  const motionLabel = document.createElement('output');
  $('charPreview').append(motionLabel);
  const toggle = document.createElement('button');
  toggle.textContent = 'Hide grips';
  let grips = true;
  toggle.onclick = () => {
    grips = !grips;
    toggle.textContent = grips ? 'Hide grips' : 'Show grips';
  };
  $('charPreview').append(toggle);
  function sync() {
    for (const [k, s] of Object.entries(sliders)) {
      s.el.value = (s.global ? d.design : view())[k];
      s.name.textContent = s.title + '  ' + s.el.value;
    }
    $('charInfo').textContent =
      d.directions[dir] + ' · ' + layer.value + ' · ' + (view().art[layer.value] ? 'custom PNG' : 'default');
    Array.from($('charDirs').children).forEach((b, i) => b.classList.toggle('go', dir === i));
  }
  layer.onchange = sync;
  for (const [k, title] of Object.entries({ head: 'Head scale', body: 'Body scale', x: 'Face X', y: 'Face Y' })) {
    const global = k === 'head' || k === 'body',
      label = document.createElement('label'),
      name = document.createElement('span'),
      el = document.createElement('input');
    el.type = 'range';
    el.min = global ? '0.7' : '-32';
    el.max = global ? '1.3' : '32';
    el.step = global ? '0.01' : '1';
    el.oninput = () => {
      (global ? d.design : view())[k] = +el.value;
      sync();
      dirty();
    };
    label.append(name, el);
    $('charArt').append(label);
    sliders[k] = { name, title, el, global };
  }
  d.directions.forEach((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      dir = i;
      sync();
    };
    $('charDirs').append(b);
  });
  $('charReset').onclick = () => {
    Object.assign(view(), { x: 0, y: 0, primary: [0, 0], secondary: [0, 0] });
    dirty();
    sync();
  };
  $('charClear').onclick = () => {
    delete view().art[layer.value];
    d.invalidate();
    dirty();
    sync();
  };
  function file(id, apply) {
    const el = $(id);
    el.onchange = async () => {
      const f = el.files[0];
      if (!f) return;
      try {
        if (f.size > 36000000) throw Error('File too large.');
        await apply(f);
        sync();
        dirty();
      } catch (e) {
        status(e.message);
      } finally {
        el.value = '';
      }
    };
  }
  file('charPNG', async f => {
    const target = view(),
      k = layer.value;
    if (f.type !== 'image/png' || f.size > 370000) throw Error('Use a 128 × 192 PNG under 370 KB.');
    const reader = new FileReader();
    const src = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(f);
    });
    const img = new Image();
    img.src = src;
    await img.decode();
    if (img.naturalWidth !== 128 || img.naturalHeight !== 192 || !src.startsWith('data:image/png;base64,iVBORw0KGgo'))
      throw Error('Use a 128 × 192 PNG.');
    target.art[k] = src;
    d.invalidate();
  });
  file('charImport', async f => {
    const input = JSON.parse(await f.text());
    if (!Array.isArray(input?.views) || input.views.length !== 8) throw Error('Expected eight character views.');
    for (const v of input.views)
      for (const k of d.layers) {
        const src = v.art?.[k];
        if (!src) continue;
        if (typeof src !== 'string' || !src.startsWith('data:image/png;base64,iVBORw0KGgo') || src.length > 500000)
          throw Error('Invalid PNG layer.');
        const img = new Image();
        img.src = src;
        await img.decode();
        if (img.naturalWidth !== 128 || img.naturalHeight !== 192) throw Error('Expected 128 × 192 layers.');
      }
    d.load(input);
  });
  $('charSave').onclick = () => {
    try {
      localStorage.setItem(d.key, JSON.stringify(d.design));
      status('Saved · reload the game to apply');
    } catch {
      status('Storage full. Export JSON to keep your edits.');
    }
  };
  $('save').addEventListener('click', () => {
    if (!$('characters').hidden) $('charSave').click();
  });
  $('charExport').onclick = () => {
    const a = document.createElement('a');
    a.download = 'whiskeytunnels-character.json';
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d.design, null, 2)], { type: 'application/json' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  function pointer(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) * canvas.width) / rect.width,
      ((e.clientY - rect.top) * canvas.height) / rect.height,
    ];
  }
  canvas.onpointerdown = e => {
    if (!grips || !result) return;
    const [x, y] = pointer(e);
    for (const k of Object.keys(result.points)) {
      const [px, py] = result.points[k];
      if (Math.hypot(px - x, py - y) < 30) {
        canvas.setPointerCapture(e.pointerId);
        drag = { k, x, y, start: view()[k] };
        break;
      }
    }
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    const [x, y] = pointer(e);
    view()[drag.k] = [x - drag.x, y - drag.y].map((n, j) =>
      Math.max(-128, Math.min(128, Math.round(drag.start[j] + n / result.scale)))
    );
    dirty();
  };
  canvas.onlostpointercapture = () => (drag = null);
  setupCharacterSheet(studio, previewSettings);
  let last = 0;
  function tick(now) {
    if (!$('characters').hidden && now - last >= 30) {
      if (!drag) t += Math.min(0.1, (now - last) / 1000);
      last = now;
      result = studio.draw(canvas, { ...previewSettings(), dir }, t);
      const caption = result.caption || '';
      if (motionLabel.textContent !== caption) motionLabel.textContent = caption;
      if (grips)
        for (const k of Object.keys(result.points)) {
          const [x, y] = result.points[k];
          pen.beginPath();
          pen.arc(x, y, 19, 0, Math.PI * 2);
          pen.strokeStyle = k === 'primary' ? '#fff8e8' : '#7fe3ff';
          pen.lineWidth = 4;
          pen.stroke();
        }
    }
    requestAnimationFrame(tick);
  }
  sync();
  status('Ready');
  requestAnimationFrame(tick);
}

// The sheet and its PNG share a canvas so the downloaded reference matches the preview.
function setupCharacterSheet(studio, previewSettings) {
  const panel = $('charSheet'),
    mode = $('charSheetMode'),
    canvas = $('charSheetCanvas'),
    refresh = $('charSheetRefresh'),
    download = $('charSheetPNG'),
    status = $('charSheetStatus'),
    pen = canvas.getContext('2d'),
    tile = document.createElement('canvas');

  tile.width = 164;
  tile.height = 174;
  let revision = 0;

  function render() {
    if (!panel.open) return;
    const current = previewSettings();
    const view = mode.value;
    const base = {
      ...current,
      action: 'idle',
      zoom: 'sheet',
      armor: '',
      primary: '',
      secondary: '',
      expression: 'auto',
      dir: studio.dolls.directions.indexOf('S'),
    };
    let title, note, columns, cards;
    if (view === 'turnaround') {
      title = data.classes[current.cid].name + ' · Turnaround';
      note =
        (studio.hair[current.hair]?.label || current.hair) +
        ' · ' +
        current.color +
        ' · ' +
        (data.items[current.armor]?.name || 'Default outfit') +
        ' · ' +
        (current.expression === 'auto' ? 'Neutral' : current.expression);
      columns = 6;
      cards = ['S', 'SW', 'NW', 'N', 'NE', 'SE'].map(label => ({
        label,
        settings: {
          ...base,
          armor: current.armor,
          expression: current.expression,
          dir: studio.dolls.directions.indexOf(label),
        },
      }));
    } else if (view.startsWith('hair')) {
      const group = view.split('-')[1];
      title = group ? (group === 'female' ? 'Women’s' : 'Men’s') + ' hairstyle catalog' : 'Hairstyle catalog';
      note = data.classes[current.cid].name + ' · ' + current.color + ' · Front view';
      columns = 7;
      cards = Object.entries(studio.hair)
        .filter(([, item]) => !group || item.group === group)
        .map(([hair, item]) => ({
          label: item.label || item.name || hair,
          settings: { ...base, hair },
        }));
    } else {
      title = 'Class lineup';
      note = 'Front view · Two silhouettes per class · Default outfits';
      columns = Object.keys(data.classes).length;
      const classes = Object.entries(data.classes);
      const alternate = Object.keys(studio.hair).find(id => id.startsWith('m_')) || base.hair;
      cards = ['f_bob', alternate].flatMap(hair =>
        classes.map(([cid, entry]) => ({ label: entry.name, settings: { ...base, cid, hair } }))
      );
    }
    const version = ++revision;
    const pad = 24,
      gap = 8,
      top = 94,
      row = tile.height + 32;
    download.disabled = true;
    canvas.hidden = false;
    canvas.width = pad * 2 + columns * tile.width + (columns - 1) * gap;
    canvas.height = top + Math.ceil(cards.length / columns) * (row + gap) - gap + pad;

    function paint() {
      pen.fillStyle = '#222124';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = '#f0ede4';
      pen.font = '28px Georgia, serif';
      pen.fillText('WhiskeyTunnels · ' + title, pad, 42);
      pen.font = '15px system-ui, sans-serif';
      pen.fillStyle = '#c1b8ab';
      pen.fillText(note, pad, 70, canvas.width - 2 * pad);
      pen.textAlign = 'center';
      for (const [index, card] of cards.entries()) {
        const x = pad + (index % columns) * (tile.width + gap),
          y = top + Math.floor(index / columns) * (row + gap);
        pen.fillStyle = '#373439';
        pen.fillRect(x, y, tile.width, row);
        studio.draw(tile, card.settings, 1);
        pen.drawImage(tile, x, y);
        pen.font = '14px system-ui, sans-serif';
        pen.fillStyle = '#f0ede4';
        pen.fillText(card.label, x + tile.width / 2, y + tile.height + 15, tile.width - 12);
      }
      pen.textAlign = 'left';
    }
    paint();
    status.textContent = cards.length + ' views';
    const waiting = studio.dolls.afterImages(() => {
      if (version !== revision) return;
      paint();
      download.disabled = false;
    });
    download.disabled = waiting;
  }
  panel.addEventListener('toggle', render);
  mode.addEventListener('change', render);
  refresh.onclick = render;
  refresh.disabled = false;
  if (panel.open) render();
  download.onclick = () => {
    const name = mode.value;
    canvas.toBlob(blob => {
      if (!blob) {
        status.textContent = 'Could not export PNG.';
        return;
      }
      const a = document.createElement('a');
      a.download = 'whiskeytunnels-character-' + name + '.png';
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  };
}
