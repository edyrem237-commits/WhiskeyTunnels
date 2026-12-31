// Codex: a catalogue of every attack at base values. Opened from the main menu; a smaller card sits on the
// Levels screen for the selected skill. Dummy DPS uses the named presets in data.codex (line, cluster, ring, wedge).
// Live preview (js/73-codex-preview.js) is optional: the Preview button is hidden until that script loads.

const CODEX_SECTIONS = [
  { id: 'melee', name: 'Melee' },
  { id: 'ranged', name: 'Ranged' },
  { id: 'magic', name: 'Magic' },
];
let codexSel = '';
let codexSection = 'melee';
let codexClass = '';
let codexLevel = 20;
let codexQuery = '';
let codexPreset = 'cluster';
let codexReveal = ''; // bar id whose numbers stay open after a tap

const codexPage = () => /** @type {HTMLDialogElement} */ (document.getElementById('codex'));
const codexIsOpen = () => !!(codexPage() && codexPage().open);

function codexData() {
  return (
    window.WT_ATTACK_DATA ||
    (typeof AttackMath !== 'undefined' && AttackMath.buildCatalog()) || { attacks: [], layouts: [], legend: {} }
  );
}
function codexPresets() {
  const d = codexData();
  return d.layouts && d.layouts.length ? d.layouts : (D.codex && D.codex.dummyPresets) || [];
}
function codexAttacks() {
  return (codexData().attacks || []).filter(a => a.kind !== 'note');
}
function codexFind(id) {
  return (
    (codexData().attacks || []).find(a => a.id === id) ||
    (codexData().rage && codexData().rage.id === id ? codexData().rage : null)
  );
}
function attackOpenLevel(a) {
  if (a && a.node && a.node.level) return a.node.level;
  const m = String((a && a.unlock) || '').match(/level\s+(\d+)/i);
  return m ? +m[1] : 1;
}
function attackForClass(a, sid) {
  if (!sid) return true;
  if (a.subclasses && a.subclasses.includes(sid)) return true;
  const row = (codexData().subclasses || []).find(s => s.id === sid);
  return !!(row && a.classes && a.classes.includes(row.cid));
}
function attackLocked(a) {
  if (!codexClass) return false;
  if (!attackForClass(a, codexClass)) return false;
  return attackOpenLevel(a) > codexLevel;
}

function filteredCodex() {
  const q = codexQuery.trim().toLowerCase();
  const list = [];
  const rage = codexData().rage;
  if (codexSection === 'melee' && rage && (!q || /rage/.test((rage.name + rage.id).toLowerCase()))) list.push(rage);
  for (const a of codexAttacks()) {
    if (a.section !== codexSection) continue;
    if (codexClass && !attackForClass(a, codexClass)) continue;
    if (q && !(a.name + ' ' + a.id + ' ' + (a.tags || []).join(' ') + ' ' + (a.unlock || '')).toLowerCase().includes(q))
      continue;
    list.push(a);
  }
  return list;
}

function barFill(kind, a) {
  const st = a.stored || {};
  if (kind === 'damage') return Math.min(1, (typeof st.damage === 'number' ? st.damage : 0) / 80);
  if (kind === 'speed') {
    const c = typeof st.cycle === 'number' && st.cycle > 0 ? st.cycle : 0;
    return c ? Math.min(1, 0.4 / c) : 0;
  }
  if (kind === 'reach') return Math.min(1, (typeof a.reach === 'number' ? a.reach : 0) / 12);
  if (kind === 'targets') {
    const n =
      a.targets && typeof a.targets.max === 'number' ? a.targets.max : a.targets && a.targets.max === 'aoe' ? 12 : 1;
    return Math.min(1, n / 12);
  }
  return 0;
}
function barLabel(kind, a) {
  const st = a.stored || {};
  if (kind === 'damage') return st.damage == null ? 'unknown' : String(st.damage) + ' stored';
  if (kind === 'speed') return st.cycle == null ? 'unknown' : st.cycle + ' s / cycle';
  if (kind === 'reach') return a.reach == null || a.reach === 'unknown' ? 'unknown' : a.reach + ' tiles';
  if (kind === 'targets') {
    const t = a.targets || {};
    if (t.max == null || t.max === 'unknown') return 'unknown';
    return t.max === 'aoe' ? 'area' : t.max + (t.fullCleave ? ' (full ' + t.fullCleave + ')' : '');
  }
  return '';
}

function setCodexPreset(id) {
  const presets = codexPresets();
  if (presets.some(p => p.id === id)) codexPreset = id;
  if (codexIsOpen()) renderCodexCard();
}

function dpsBlock(a) {
  const dps = a.dummyDps && a.dummyDps[codexPreset];
  if (!dps) return '<p class="note">No dummy DPS for this entry.</p>';
  const rows = [1, 5, 20]
    .map(n => {
      const r = dps[n] || dps[String(n)];
      if (!r) return '';
      return `<span>${n}</span><b>${r.burst}</b><b>${r.sustained}</b>`;
    })
    .join('');
  return `<div class="codex-dps" data-preset="${codexPreset}"><span></span><b>Burst</b><b>Sustained</b>${rows}</div>`;
}

function presetButtons() {
  return `<div class="codex-presets" role="group" aria-label="Dummy layout">${codexPresets()
    .map(p => `<button type="button" data-preset="${p.id}" aria-pressed="${p.id === codexPreset}">${p.name}</button>`)
    .join('')}</div><p class="note">${(codexPresets().find(p => p.id === codexPreset) || {}).blurb || ''}</p>`;
}

function renderCodexList() {
  const list = document.getElementById('codexList');
  const rows = filteredCodex();
  if (!rows.some(a => a.id === codexSel)) codexSel = rows[0] ? rows[0].id : '';
  list.replaceChildren(
    ...rows.map(a => {
      const li = document.createElement('li');
      li.dataset.id = a.id;
      li.setAttribute('aria-selected', String(a.id === codexSel));
      if (attackLocked(a)) li.classList.add('locked');
      const name = document.createElement('strong');
      name.textContent = a.name;
      const sub = document.createElement('span');
      sub.textContent = attackLocked(a) ? 'Locked · ' + (a.unlock || '') : a.unlock || a.kind || '';
      li.append(name, sub);
      li.onclick = () => {
        codexSel = a.id;
        renderCodexList();
        renderCodexCard();
      };
      return li;
    })
  );
  const on = list.querySelector('[aria-selected="true"]');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

function renderCodexCard() {
  const card = document.getElementById('codexCard');
  const a = codexFind(codexSel);
  if (!a) {
    card.replaceChildren();
    card.innerHTML = '<p class="note">Pick an attack.</p>';
    return;
  }
  const locked = attackLocked(a);
  card.classList.toggle('locked', locked);
  const shown = a.shown && a.shown[Math.min(codexLevel, 20)];
  const lv = [1, 8, 15, 20].includes(codexLevel) ? codexLevel : 20;
  const shownLv = a.shown && a.shown[lv];
  const zh = a.zombieHits && typeof a.zombieHits === 'object' ? a.zombieHits : null;
  const previewOn = typeof codexPreviewOpen === 'function';
  card.innerHTML = `
    <h3>${a.name}</h3>
    <p class="note">${locked ? 'Locked. ' : ''}${a.unlock || ''}</p>
    <div class="codex-tags">${(a.tags || []).map(t => `<i>${t}</i>`).join('')}</div>
    <div class="codex-bars">
      ${['damage', 'speed', 'reach', 'targets']
        .map(
          k =>
            `<div class="codex-bar${codexReveal === k ? ' open' : ''}" data-bar="${k}" tabindex="0">
              <label>${k}<span class="pct"></span></label>
              <div class="track"><div class="fill" style="width:${Math.round(barFill(k, a) * 100)}%"></div></div>
              <div class="num">${barLabel(k, a)}</div>
            </div>`
        )
        .join('')}
    </div>
    ${presetButtons()}
    ${dpsBlock(a)}
    <div class="codex-meta">
      ${shownLv ? `<p>On-screen at level ${lv}: power-tier ${shownLv.powerTier}, dungeon ${shownLv.dungeon}. ${a.shownLevel || ''}</p>` : shown ? `<p>On-screen (level ${codexLevel}): power-tier ${shown.powerTier}, dungeon ${shown.dungeon}.</p>` : ''}
      ${zh ? `<p>Hits to kill a zombie at waves 1 / 10 / 20: ${zh[1]} / ${zh[10]} / ${zh[20]}.</p>` : ''}
      ${a.cost ? `<p>Cost: ${a.cost.kind || ''}${a.cost.amount != null ? ' ' + a.cost.amount : ''}${a.cost.note ? ' — ' + a.cost.note : ''}</p>` : ''}
      ${a.formula && a.formula !== 'unknown' ? `<p>Formula: ${a.formula}</p>` : ''}
      ${(a.unknown || []).map(u => `<p class="note">Unknown: ${u}</p>`).join('')}
    </div>
    ${previewOn ? '<button type="button" id="codexPreviewBtn">Open live preview</button>' : ''}
  `;
  card.querySelectorAll('.codex-bar').forEach(el => {
    el.addEventListener('click', () => {
      const k = el.getAttribute('data-bar');
      codexReveal = codexReveal === k ? '' : k;
      renderCodexCard();
    });
  });
  card.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      setCodexPreset(btn.getAttribute('data-preset'));
      renderCodexCard();
    });
  });
  const pv = document.getElementById('codexPreviewBtn');
  if (pv)
    pv.onclick = () => {
      if (typeof codexPreviewOpen === 'function') codexPreviewOpen(a);
    };
}

function fillCodexFilters() {
  const secs = document.getElementById('codexSections');
  secs.replaceChildren(
    ...CODEX_SECTIONS.map(s => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.name;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(s.id === codexSection));
      b.onclick = () => {
        codexSection = s.id;
        fillCodexFilters();
        renderCodexList();
        renderCodexCard();
      };
      return b;
    })
  );
  const sel = /** @type {HTMLSelectElement} */ (document.getElementById('codexClass'));
  const subs = [{ id: '', name: 'All classes' }, ...(codexData().subclasses || [])];
  if (sel.options.length !== subs.length) {
    sel.replaceChildren(
      ...subs.map(s => {
        const o = document.createElement('option');
        o.value = s.id;
        o.textContent = s.name;
        return o;
      })
    );
  }
  sel.value = codexClass;
}

function openCodex(opts) {
  if (opts && opts.section) codexSection = opts.section;
  if (opts && opts.id) codexSel = opts.id;
  if (opts && opts.cls) codexClass = opts.cls;
  fillCodexFilters();
  renderCodexList();
  renderCodexCard();
  const page = codexPage();
  if (!page.open) page.showModal();
  document.getElementById('codexList').focus();
}
function closeCodex() {
  const page = codexPage();
  if (page.open) page.close();
}

function codexNavKey(k, e) {
  if (!codexIsOpen()) return false;
  k = k.toLowerCase();
  if (k === 'escape') {
    closeCodex();
    return true;
  }
  if (k === 'tab') {
    e.preventDefault();
    const i = CODEX_SECTIONS.findIndex(s => s.id === codexSection);
    codexSection = CODEX_SECTIONS[(i + (e.shiftKey ? CODEX_SECTIONS.length - 1 : 1)) % CODEX_SECTIONS.length].id;
    fillCodexFilters();
    renderCodexList();
    renderCodexCard();
    return true;
  }
  const rows = filteredCodex();
  const at = Math.max(
    0,
    rows.findIndex(a => a.id === codexSel)
  );
  if (k === 'arrowdown' || k === 'arrowup') {
    e.preventDefault();
    const next = rows[at + (k === 'arrowdown' ? 1 : -1)];
    if (next) {
      codexSel = next.id;
      renderCodexList();
      renderCodexCard();
    }
    return true;
  }
  if (k === 'arrowleft' || k === 'arrowright') {
    e.preventDefault();
    const presets = codexPresets();
    const i = Math.max(
      0,
      presets.findIndex(p => p.id === codexPreset)
    );
    setCodexPreset(presets[(i + (k === 'arrowright' ? 1 : presets.length - 1)) % presets.length].id);
    renderCodexCard();
    return true;
  }
  if (k === 'enter' && typeof codexPreviewOpen === 'function') {
    const a = codexFind(codexSel);
    if (a) codexPreviewOpen(a);
    return true;
  }
  return k === 'enter';
}

document.getElementById('codexButton').onclick = () => openCodex();
document.getElementById('codexClass').onchange = e => {
  codexClass = /** @type {HTMLSelectElement} */ (e.target).value;
  renderCodexList();
  renderCodexCard();
};
document.getElementById('codexLevel').oninput = e => {
  codexLevel = +(/** @type {HTMLInputElement} */ (e.target).value);
  document.getElementById('codexLevelV').textContent = String(codexLevel);
  renderCodexList();
  renderCodexCard();
};
document.getElementById('codexSearch').oninput = e => {
  codexQuery = /** @type {HTMLInputElement} */ (e.target).value;
  renderCodexList();
  renderCodexCard();
};
codexPage().addEventListener('close', () => {
  const btn = document.getElementById('codexButton');
  if (btn) btn.focus();
});
addEventListener('keydown', e => {
  if (!codexIsOpen() || e.altKey) return;
  const t = /** @type {HTMLElement} */ (e.target);
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') && e.key !== 'Escape') return;
  if (codexNavKey(e.key, e)) e.stopPropagation();
});

/** Map a Levels-screen row to a catalogue attack, or null. */
function attackForSkill(row) {
  if (!row) return null;
  if (row.kind === 'spell' && row.ref && row.ref.spell) return codexFind('spell:' + row.ref.spell);
  if (row.kind === 'skill' && row.ref && row.ref.key) {
    const tail = String(row.ref.key).split('.').pop();
    return codexFind('path:' + tail) || codexFind('ability:' + tail);
  }
  return null;
}

/** Compact Codex card on the Levels screen. Returns the height used. */
function drawCodexSkillCard(m, box, row) {
  const a = attackForSkill(row);
  if (!a || !box) return 0;
  const x = box.x,
    w = box.w,
    y0 = box.y;
  let y = y0;
  ctx.fillStyle = UI.line;
  ctx.fillRect(x, y, w, 1);
  y += 12;
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(11, true);
  ctx.textAlign = 'left';
  ctx.fillText('CODEX', x, y, w);
  y += 16;
  const bars = [
    ['Dmg', barFill('damage', a)],
    ['Spd', barFill('speed', a)],
    ['Rch', barFill('reach', a)],
  ];
  for (const [lab, fill] of bars) {
    ctx.fillStyle = UI.dim;
    ctx.font = uiText(10);
    ctx.fillText(lab, x, y + 8, 28);
    ctx.fillStyle = UI.face;
    ctx.fillRect(x + 30, y, w - 30, 8);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(x + 30, y, Math.round((w - 30) * fill), 8);
    y += 14;
  }
  const dps = a.dummyDps && a.dummyDps[codexPreset];
  const one = dps && (dps[1] || dps['1']);
  const preset = codexPresets().find(p => p.id === codexPreset);
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(11, true);
  ctx.fillText((preset && preset.name) || codexPreset, x, y + 10, w * 0.45);
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(11);
  ctx.textAlign = 'right';
  ctx.fillText(one ? 'DPS ' + one.burst + ' / ' + one.sustained : 'no DPS', x + w, y + 10, w * 0.55);
  ctx.textAlign = 'left';
  y += 22;
  ctx.fillStyle = UI.dim;
  ctx.font = uiText(10);
  ctx.fillText(
    'tap: layout   ' + (typeof codexPreviewOpen === 'function' ? 'hold: preview' : 'open Codex for numbers'),
    x,
    y,
    w
  );
  y += 8;
  return y - y0;
}

function cycleCodexPreset(dir) {
  const presets = codexPresets();
  if (!presets.length) return;
  const i = Math.max(
    0,
    presets.findIndex(p => p.id === codexPreset)
  );
  setCodexPreset(presets[(i + (dir >= 0 ? 1 : presets.length - 1)) % presets.length].id);
}

function hitCodexSkillCard(box, sx, sy) {
  if (!box) return false;
  return sx >= box.x && sx <= box.x + box.w && sy >= box.y && sy <= box.y + box.h;
}
