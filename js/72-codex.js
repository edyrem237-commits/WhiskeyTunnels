// Codex: a catalogue of every attack at base values. Opened from the main menu; a smaller card sits on the
// Levels screen for the selected skill. Dummy DPS uses the named presets in data.codex (line, cluster, ring, wedge).
// Live preview (js/73-codex-preview.js) is optional: the Preview button is hidden until that script loads.
// Melee (and ranged weapon kits) group by family: one box with a Tier selector and weapon-level Character level.

const CODEX_SECTIONS = [
  { id: 'melee', name: 'Melee' },
  { id: 'ranged', name: 'Ranged' },
  { id: 'magic', name: 'Magic' },
];
const CODEX_FAMILY_NAMES = {
  blade: 'Swords',
  greatsword: 'Greatswords',
  axe: 'Axes',
  greataxe: 'Greataxes',
  mace: 'Maces',
  hammer: 'Hammers',
  knife: 'Knives',
  staff: 'Staves',
  tome: 'Tomes',
  fists: 'Unarmed',
  bayonet: 'Bayonets',
  bow: 'Bows',
  crossbow: 'Crossbows',
  musket: 'Muskets',
};
const CODEX_FAMILY_ORDER = [
  'blade',
  'greatsword',
  'axe',
  'greataxe',
  'mace',
  'hammer',
  'knife',
  'staff',
  'tome',
  'fists',
  'bayonet',
  'bow',
  'crossbow',
  'musket',
];
let codexSel = '';
let codexSection = 'melee';
let codexClass = '';
let codexLevel = 20;
let codexQuery = '';
let codexPreset = 'cluster';
let codexReveal = ''; // bar id whose numbers stay open after a tap
let codexWeapon = '';
let codexStep = 0;
/** @type {'waves' | 'dungeons'} */
let codexPowerMode = 'waves';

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
function weaponLevels() {
  const lv = codexData().levels && codexData().levels.weapons;
  return lv && lv.length ? lv.slice() : [1, 8, 15, 20];
}
function kitSection() {
  return codexSection === 'melee' || codexSection === 'ranged';
}
function snapWeaponLevel(n) {
  const lv = weaponLevels();
  if (lv.includes(n)) return n;
  let best = lv[lv.length - 1] || 20,
    dist = 99;
  for (const x of lv)
    if (Math.abs(x - n) < dist) {
      best = x;
      dist = Math.abs(x - n);
    }
  return best;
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
function subclassName(sid) {
  const row = (codexData().subclasses || []).find(s => s.id === sid);
  return (row && row.name) || sid || '';
}
function weaponKey(a) {
  return (a.weapon && a.weapon.id) || '';
}
function familyKindOf(a) {
  if (!a) return null;
  if (a.kind === 'combo' && a.style) return a.style;
  if (a.kind === 'bayonet') return 'bayonet';
  if (a.section === 'ranged' && a.weapon && (a.kind === 'bow' || a.kind === 'musket' || a.kind === 'crossbow'))
    return a.kind;
  return null;
}
function queryHitsAttack(a, q) {
  if (!q) return true;
  const hay = [a.name, a.id, (a.tags || []).join(' '), a.unlock || '', (a.weapon && a.weapon.name) || ''];
  return hay.join(' ').toLowerCase().includes(q);
}

function preferredWeaponAttack(list, wid) {
  const hits = list.filter(a => weaponKey(a) === wid);
  if (!hits.length) return null;
  if (codexClass) return hits.find(a => attackForClass(a, codexClass)) || hits[0];
  return hits.find(a => a.subclasses && a.classes && a.subclasses[0] === a.classes[0]) || hits[0];
}

function familyRow(section, fam, attacks) {
  const sorted = attacks.slice().sort((a, b) => {
    const ta = (a.weapon && a.weapon.tier) || 99;
    const tb = (b.weapon && b.weapon.tier) || 99;
    if (ta !== tb) return ta - tb;
    const na = (a.weapon && a.weapon.name) || a.name;
    const nb = (b.weapon && b.weapon.name) || b.name;
    if (na !== nb) return na.localeCompare(nb);
    return (a.step || 0) - (b.step || 0);
  });
  const weapons = [];
  const seen = new Set();
  for (const a of sorted) {
    const id = weaponKey(a);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const pick = preferredWeaponAttack(sorted, id) || a;
    weapons.push({
      id,
      name: (pick.weapon && pick.weapon.name) || pick.name,
      tier: (pick.weapon && pick.weapon.tier) || 1,
      subclass: (pick.subclasses && pick.subclasses[0]) || '',
    });
  }
  return {
    id: 'family:' + section + ':' + fam,
    type: 'family',
    section,
    fam,
    name: CODEX_FAMILY_NAMES[fam] || fam,
    attacks: sorted,
    weapons,
    classes: [...new Set(sorted.flatMap(a => a.classes || []))],
    subclasses: [...new Set(sorted.flatMap(a => a.subclasses || []))],
  };
}

function queryHitsFamily(row, q) {
  if (!q) return true;
  if (row.name.toLowerCase().includes(q) || String(row.fam).toLowerCase().includes(q)) return true;
  if (row.weapons.some(w => (w.name + ' ' + w.id).toLowerCase().includes(q))) return true;
  return row.attacks.some(a => queryHitsAttack(a, q));
}

function familyAttack(row, wid, step) {
  const id = wid || (row.weapons[0] && row.weapons[0].id);
  const kit = row.attacks.filter(a => weaponKey(a) === id);
  const pool = kit.length ? kit : row.attacks;
  const want = step == null ? 0 : step;
  return (
    preferredWeaponAttack(
      pool.filter(a => (a.step == null && want === 0) || a.step === want),
      id
    ) ||
    preferredWeaponAttack(pool, id) ||
    pool[0]
  );
}

function filteredCodex() {
  const q = codexQuery.trim().toLowerCase();
  const rows = [];
  const rage = codexData().rage;
  if (
    codexSection === 'melee' &&
    rage &&
    attackForClass(rage, codexClass) &&
    (!q || queryHitsAttack(rage, q) || /rage/.test(q))
  )
    rows.push(rage);

  const grouped = new Map();
  const leftovers = [];
  for (const a of codexAttacks()) {
    if (a.section !== codexSection) continue;
    if (codexClass && !attackForClass(a, codexClass)) continue;
    const fam = kitSection() ? familyKindOf(a) : null;
    if (fam) {
      if (!grouped.has(fam)) grouped.set(fam, []);
      grouped.get(fam).push(a);
    } else leftovers.push(a);
  }
  const order = CODEX_FAMILY_ORDER.filter(k => grouped.has(k));
  for (const k of grouped.keys()) if (!order.includes(k)) order.push(k);
  for (const k of order) {
    const row = familyRow(codexSection, k, grouped.get(k));
    if (queryHitsFamily(row, q)) rows.push(row);
  }
  for (const a of leftovers) if (queryHitsAttack(a, q)) rows.push(a);
  return rows;
}

function applySearchWeapon(row) {
  if (!row || row.type !== 'family') return;
  const q = codexQuery.trim().toLowerCase();
  if (!q) return;
  const hit = row.weapons.find(w => w.name.toLowerCase().includes(q) || w.id.toLowerCase().includes(q));
  if (hit) codexWeapon = hit.id;
}

function adoptCodexSel(rows) {
  if (rows.some(r => r.id === codexSel)) {
    const on = rows.find(r => r.id === codexSel);
    if (on && on.type === 'family') {
      applySearchWeapon(on);
      if (!on.weapons.some(w => w.id === codexWeapon)) codexWeapon = (on.weapons[0] && on.weapons[0].id) || '';
    }
    return;
  }
  const fromAttack = rows.find(r => r.type === 'family' && r.attacks.some(a => a.id === codexSel));
  if (fromAttack) {
    const a = fromAttack.attacks.find(x => x.id === codexSel);
    codexSel = fromAttack.id;
    codexWeapon = weaponKey(a);
    if (a.step != null) codexStep = a.step;
    applySearchWeapon(fromAttack);
    return;
  }
  if (!rows.length) {
    codexSel = '';
    return;
  }
  const first = rows[0];
  codexSel = first.id;
  if (first.type === 'family') {
    applySearchWeapon(first);
    if (!first.weapons.some(w => w.id === codexWeapon)) codexWeapon = (first.weapons[0] && first.weapons[0].id) || '';
  }
}

function codexActiveRow() {
  const rows = filteredCodex();
  return rows.find(r => r.id === codexSel) || rows[0] || null;
}
function codexActiveAttack() {
  const row = codexActiveRow();
  if (!row) return null;
  if (row.type === 'family') return familyAttack(row, codexWeapon, codexStep);
  return row;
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

function codexModeTiered() {
  return codexPowerMode === 'waves';
}
function codexModeLabel() {
  return codexPowerMode === 'waves' ? 'Campaign/Waves' : 'Dungeons';
}
function codexDisplayLevel() {
  return kitSection() ? snapWeaponLevel(codexLevel) : Math.min(codexLevel, 20);
}
function codexScaleStored(v, level) {
  if (typeof v !== 'number' || !isFinite(v)) return v;
  const am = typeof AttackMath !== 'undefined' ? AttackMath : null;
  if (!am || typeof am.shownAt !== 'function') return v;
  const lv = level == null ? codexDisplayLevel() : level;
  return am.shownAt(v, lv, codexModeTiered());
}
function codexScaleForMember(v, m) {
  const lv = Math.min(typeof combatLevel === 'function' ? combatLevel(m) : m.level || 1, 20);
  return codexScaleStored(v, lv);
}
function codexOnscreenLab() {
  return 'On-screen · Lvl ' + codexDisplayLevel() + ' · ' + codexModeLabel();
}
function fmtDpsNum(n) {
  if (typeof n !== 'number' || !isFinite(n)) return 'unknown';
  if (n >= 1000) return typeof shortNum === 'function' ? shortNum(n) : String(Math.round(n));
  return n.toFixed(1);
}
function fmtDpsAt(stored, level) {
  if (typeof stored !== 'number' || !isFinite(stored)) return 'unknown';
  return fmtDpsNum(codexScaleStored(stored, level));
}
function fmtDps(v) {
  return fmtDpsAt(v, null);
}
/** Dummy DPS burst/sustained at level for preview HUD and other overlays. */
function codexDummyDpsLine(entry, level) {
  const dps = entry && entry.dummyDps && entry.dummyDps[codexPreset];
  const one = dps && (dps[1] || dps['1']);
  if (!one) return '';
  return (
    'On-screen DPS · Lvl ' +
    level +
    ' · ' +
    codexModeLabel() +
    ': ' +
    fmtDpsAt(one.burst, level) +
    ' burst / ' +
    fmtDpsAt(one.sustained, level) +
    ' sustained'
  );
}
function codexPreviewTierLevel(tier) {
  const wlv = weaponLevels();
  const i = Math.max(0, Math.min((tier || 1) - 1, wlv.length - 1));
  return wlv[i];
}
function codexPreviewTierForLevel(level) {
  const wlv = weaponLevels();
  const lv = snapWeaponLevel(level);
  const i = wlv.indexOf(lv);
  return i >= 0 ? i + 1 : 1;
}
function fmtShown(v) {
  if (typeof v !== 'number' || !isFinite(v)) return 'unknown';
  const n = Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(1);
  const s = String(n);
  return Math.abs(n) >= 1000 ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s;
}
function dpsRowOf(table, n) {
  return table && (table[n] || table[String(n)]);
}
function comboTable(a) {
  return (a && a.comboDps) || (a && a.dummyDps) || null;
}

const CODEX_SHOWN_TIP =
  'On-screen damage is stored × 0.25 × the level curve. Campaign/Waves use the power-tier curve; Dungeons use 1.44^(level−1).';

function headlineDps(a) {
  const table = comboTable(a);
  if (!table) return '';
  const single = dpsRowOf(table[codexPreset] || table.cluster, 1);
  const crowdN = 5;
  const aoe = dpsRowOf(table[codexPreset], crowdN);
  const preset = (codexPresets().find(p => p.id === codexPreset) || {}).name || codexPreset;
  const hit = aoe && typeof aoe.targets === 'number' ? aoe.targets : null;
  const aoeLab =
    hit == null
      ? preset
      : hit < crowdN
        ? preset + ', capped at ' + hit + ' of ' + crowdN + ' targets'
        : preset + ', ' + hit + ' targets';
  return `<p class="codex-onscreen-lab">${codexOnscreenLab()}</p><div class="codex-headline">
    <div data-kind="single">
      <span>Single-target DPS</span>
      <b>${fmtDps(single && single.sustained)}</b>
      <small>whole combo, full stamina, no Rage</small>
    </div>
    <div data-kind="aoe">
      <span>AoE DPS</span>
      <b>${fmtDps(aoe && aoe.sustained)}</b>
      <small>${aoeLab}</small>
    </div>
  </div>`;
}

function dpsBlock(a) {
  const dps = a.dummyDps && a.dummyDps[codexPreset];
  if (!dps) return '<p class="note">No dummy DPS for this entry.</p>';
  const rows = [1, 5, 20]
    .map(n => {
      const r = dps[n] || dps[String(n)];
      if (!r) return '';
      const cap = typeof r.targets === 'number' && r.targets < n ? ` <i>capped at ${r.targets}</i>` : '';
      return `<span>${n}${cap}</span><b>${fmtDps(r.burst)}</b><b>${fmtDps(r.sustained)}</b>`;
    })
    .join('');
  return `<p class="codex-onscreen-lab">${codexOnscreenLab()}</p><div class="codex-dps" data-preset="${codexPreset}"><span></span><b>Burst</b><b>Sustained</b>${rows}</div>`;
}

function presetButtons() {
  return `<div class="codex-presets" role="group" aria-label="Dummy layout">${codexPresets()
    .map(p => `<button type="button" data-preset="${p.id}" aria-pressed="${p.id === codexPreset}">${p.name}</button>`)
    .join('')}</div><p class="note">${(codexPresets().find(p => p.id === codexPreset) || {}).blurb || ''}</p>`;
}

function levelButtons() {
  const lv = kitSection() ? snapWeaponLevel(codexLevel) : codexLevel;
  if (kitSection()) codexLevel = lv;
  return `<div class="codex-lv" role="group" aria-label="Character level">${weaponLevels()
    .map(n => `<button type="button" data-level="${n}" aria-pressed="${n === lv}">Lvl ${n}</button>`)
    .join('')}</div>`;
}

function shownBlockHtml(a) {
  const lv = codexDisplayLevel();
  const row = a.shown && (a.shown[lv] || a.shown[String(lv)]);
  const zh = a.zombieHits && typeof a.zombieHits === 'object' ? a.zombieHits : null;
  const hit = row ? (codexModeTiered() ? row.powerTier : row.dungeon) : null;
  const shownLine =
    hit != null
      ? `<p title="${CODEX_SHOWN_TIP}">On-screen hit · Lvl ${lv} · ${codexModeLabel()}: <b>${fmtShown(hit)}</b></p>`
      : '';
  return `
    ${shownLine}
    ${zh ? `<p>Hits to kill a zombie at waves 1 / 10 / 20: ${zh[1]} / ${zh[10]} / ${zh[20]}.</p>` : ''}
    ${a.cost ? `<p>Cost: ${a.cost.kind || ''}${a.cost.amount != null ? ' ' + a.cost.amount : ''}${a.cost.note ? ' — ' + a.cost.note : ''}</p>` : ''}
    ${a.formula && a.formula !== 'unknown' ? `<p>Formula: ${a.formula}</p>` : ''}
    ${(a.unknown || []).map(u => `<p class="note">Unknown: ${u}</p>`).join('')}
  `;
}

function barsHtml(a) {
  return `<div class="codex-bars">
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
  </div>`;
}

function bindCardChrome(card, a) {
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
  card.querySelectorAll('[data-level]').forEach(btn => {
    btn.addEventListener('click', () => {
      codexLevel = +btn.getAttribute('data-level');
      const slider = /** @type {HTMLInputElement} */ (document.getElementById('codexLevel'));
      const out = document.getElementById('codexLevelV');
      if (slider) slider.value = String(codexLevel);
      if (out) out.textContent = String(codexLevel);
      renderCodexList();
      renderCodexCard();
    });
  });
  const pv = document.getElementById('codexPreviewBtn');
  if (pv)
    pv.onclick = () => {
      if (typeof codexPreviewOpen === 'function') codexPreviewOpen(a);
    };
}

function renderCodexList() {
  const list = document.getElementById('codexList');
  const rows = filteredCodex();
  adoptCodexSel(rows);
  list.replaceChildren(
    ...rows.map(row => {
      const li = document.createElement('li');
      li.dataset.id = row.id;
      li.setAttribute('aria-selected', String(row.id === codexSel));
      const locked = row.type === 'family' ? false : attackLocked(row);
      if (locked) li.classList.add('locked');
      const name = document.createElement('strong');
      name.textContent = row.name;
      const sub = document.createElement('span');
      if (row.type === 'family') {
        const firstW = row.weapons[0] && row.weapons[0].id;
        const nHit = new Set(row.attacks.filter(a => weaponKey(a) === firstW).map(a => a.step)).size;
        const combo = row.attacks.some(a => a.kind === 'combo');
        sub.textContent = combo
          ? nHit + '-hit combo · ' + row.weapons.length + ' weapon' + (row.weapons.length === 1 ? '' : 's')
          : row.weapons.length + ' weapon' + (row.weapons.length === 1 ? '' : 's');
      } else {
        sub.textContent = locked ? 'Locked · ' + (row.unlock || '') : row.unlock || row.kind || '';
      }
      li.append(name, sub);
      li.onclick = () => {
        codexSel = row.id;
        if (row.type === 'family') {
          applySearchWeapon(row);
          if (!row.weapons.some(w => w.id === codexWeapon)) codexWeapon = (row.weapons[0] && row.weapons[0].id) || '';
        }
        renderCodexList();
        renderCodexCard();
      };
      return li;
    })
  );
  const on = list.querySelector('[aria-selected="true"]');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

function renderFamilyCard(row) {
  const card = document.getElementById('codexCard');
  if (!row.weapons.some(w => w.id === codexWeapon)) codexWeapon = (row.weapons[0] && row.weapons[0].id) || '';
  const steps = row.attacks.filter(a => weaponKey(a) === codexWeapon).sort((a, b) => (a.step || 0) - (b.step || 0));
  const kit = [];
  const kitSeen = new Set();
  for (const s of steps) {
    const k = s.step == null ? -1 : s.step;
    if (kitSeen.has(k)) continue;
    kitSeen.add(k);
    kit.push(
      preferredWeaponAttack(
        steps.filter(x => (x.step == null ? -1 : x.step) === k),
        codexWeapon
      ) || s
    );
  }
  if (!kit.some(a => (a.step == null ? 0 : a.step) === codexStep))
    codexStep = kit[0] && kit[0].step != null ? kit[0].step : 0;
  const a = familyAttack(row, codexWeapon, codexStep) || kit[0];
  if (!a) {
    card.replaceChildren();
    card.innerHTML = '<p class="note">Pick an attack.</p>';
    return;
  }
  const w = row.weapons.find(x => x.id === codexWeapon);
  const cls = subclassName((w && w.subclass) || (a.subclasses && a.subclasses[0]) || '');
  const combo = kit.length > 1 || (kit[0] && kit[0].kind === 'combo');
  const previewOn = typeof codexPreviewOpen === 'function';
  const locked = attackLocked(a);
  card.classList.toggle('locked', locked);
  card.innerHTML = `
    <h3>${row.name}</h3>
    <p class="note">${locked ? 'Locked. ' : ''}${cls ? cls + ' · ' : ''}${w ? w.name : a.name}${combo ? ' · ' + kit.length + '-hit combo' : ''}</p>
    <div class="codex-pick">
      <label>Tier
        <select id="codexTier" aria-label="Weapon tier">${row.weapons
          .map(x => `<option value="${x.id}" ${x.id === codexWeapon ? 'selected' : ''}>${x.name}</option>`)
          .join('')}</select>
      </label>
      <span class="codex-lv-wrap"><span class="codex-lv-lab">Character level</span>${levelButtons()}</span>
    </div>
    ${headlineDps(a)}
    ${
      combo
        ? `<div class="codex-steps" role="group" aria-label="Combo steps">${kit
            .map(s => {
              const i = s.step == null ? 0 : s.step;
              const dirs = ['thrust', 'left', 'right', 'over'];
              const tag = (s.tags || []).includes('finisher')
                ? 'finisher'
                : (s.tags && s.tags.find(t => dirs.includes(t))) || '';
              return `<button type="button" data-step="${i}" aria-pressed="${i === codexStep}">Hit ${i + 1}${tag ? ' · ' + tag : ''}</button>`;
            })
            .join('')}</div>`
        : ''
    }
    <div class="codex-tags">${(a.tags || []).map(t => `<i>${t}</i>`).join('')}</div>
    ${barsHtml(a)}
    ${presetButtons()}
    ${dpsBlock(a)}
    <div class="codex-meta">${shownBlockHtml(a)}</div>
    ${previewOn ? '<button type="button" id="codexPreviewBtn">Open live preview</button>' : ''}
  `;
  const tier = /** @type {HTMLSelectElement} */ (document.getElementById('codexTier'));
  if (tier)
    tier.onchange = () => {
      codexWeapon = tier.value;
      renderCodexCard();
    };
  card.querySelectorAll('[data-step]').forEach(btn => {
    btn.addEventListener('click', () => {
      codexStep = +btn.getAttribute('data-step');
      renderCodexCard();
    });
  });
  bindCardChrome(card, a);
}

function renderCodexCard() {
  const card = document.getElementById('codexCard');
  const row = codexActiveRow();
  if (!row) {
    card.replaceChildren();
    card.innerHTML = '<p class="note">Pick an attack.</p>';
    return;
  }
  if (row.type === 'family') {
    renderFamilyCard(row);
    return;
  }
  const a = row;
  const locked = attackLocked(a);
  card.classList.toggle('locked', locked);
  const previewOn = typeof codexPreviewOpen === 'function';
  card.innerHTML = `
    <h3>${a.name}</h3>
    <p class="note">${locked ? 'Locked. ' : ''}${a.unlock || ''}</p>
    ${kitSection() ? `<div class="codex-pick"><span class="codex-lv-wrap"><span class="codex-lv-lab">Character level</span>${levelButtons()}</span></div>` : ''}
    <div class="codex-tags">${(a.tags || []).map(t => `<i>${t}</i>`).join('')}</div>
    ${barsHtml(a)}
    ${presetButtons()}
    ${dpsBlock(a)}
    <div class="codex-meta">${shownBlockHtml(a)}</div>
    ${previewOn ? '<button type="button" id="codexPreviewBtn">Open live preview</button>' : ''}
  `;
  bindCardChrome(card, a);
}

function syncLevelControl() {
  const discrete = kitSection();
  const lab = document.getElementById('codexLevelLabel') || document.getElementById('codexLevel').closest('label');
  const out = document.getElementById('codexLevelV');
  if (lab) lab.hidden = discrete;
  if (out) out.hidden = discrete;
  if (discrete) {
    codexLevel = snapWeaponLevel(codexLevel);
    if (out) out.textContent = String(codexLevel);
  }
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
  syncLevelControl();
  syncCodexModeButtons();
}

function setCodexPowerMode(mode) {
  codexPowerMode = mode === 'dungeons' ? 'dungeons' : 'waves';
  syncCodexModeButtons();
  if (codexIsOpen()) {
    renderCodexList();
    renderCodexCard();
  }
}
function syncCodexModeButtons() {
  const w = document.getElementById('codexModeWaves');
  const d = document.getElementById('codexModeDungeon');
  if (w) w.setAttribute('aria-pressed', String(codexPowerMode === 'waves'));
  if (d) d.setAttribute('aria-pressed', String(codexPowerMode === 'dungeons'));
}
function cycleCodexPowerMode(dir) {
  setCodexPowerMode(codexPowerMode === 'waves' ? 'dungeons' : 'waves');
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
      if (next.type === 'family') {
        applySearchWeapon(next);
        if (!next.weapons.some(w => w.id === codexWeapon)) codexWeapon = (next.weapons[0] && next.weapons[0].id) || '';
      }
      renderCodexList();
      renderCodexCard();
    }
    return true;
  }
  if (k === 'm') {
    cycleCodexPowerMode(1);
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
    const a = codexActiveAttack();
    if (a) codexPreviewOpen(a);
    return true;
  }
  return k === 'enter';
}

document.getElementById('codexButton').onclick = () => openCodex();
document.getElementById('codexModeWaves').onclick = () => setCodexPowerMode('waves');
document.getElementById('codexModeDungeon').onclick = () => setCodexPowerMode('dungeons');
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
  const lv = Math.min(typeof combatLevel === 'function' ? combatLevel(m) : m.level || 1, 20);
  ctx.fillStyle = UI.dim;
  ctx.font = uiText(10);
  ctx.fillText('Lvl ' + lv + ' · ' + codexModeLabel(), x, y + 8, w);
  y += 12;
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(11, true);
  ctx.fillText((preset && preset.name) || codexPreset, x, y + 10, w * 0.45);
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(11);
  ctx.textAlign = 'right';
  ctx.fillText(
    one ? 'DPS ' + fmtDpsAt(one.burst, lv) + ' / ' + fmtDpsAt(one.sustained, lv) : 'no DPS',
    x + w,
    y + 10,
    w * 0.55
  );
  ctx.textAlign = 'left';
  y += 22;
  ctx.fillStyle = UI.dim;
  ctx.font = uiText(10);
  ctx.fillText(
    'tap: layout   ' +
      (typeof cycleCodexPowerMode === 'function' ? 'M: mode   ' : '') +
      (typeof codexPreviewOpen === 'function' ? 'hold: preview' : 'open Codex for numbers'),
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
