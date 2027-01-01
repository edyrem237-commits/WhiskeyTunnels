// Live Codex preview: loops the real attack on lab dummies in a sandbox, then puts the run or menu back.
// Never writes saves (sandbox). Public edition uses this path only; the F4 lab stays closed.

let codexPreview = null; // { entry, keep, slow, count, wait, fromMenu }
const CODEX_SLOW = 0.4;
const CODEX_COUNTS = [1, 5, 20];

function codexPreviewOn() {
  return !!codexPreview;
}
function codexPreviewTimeScale() {
  return codexPreview ? codexPreview.slow : null;
}

function previewHud() {
  let el = document.getElementById('codexPreviewHud');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'codexPreviewHud';
  el.hidden = true;
  el.innerHTML =
    '<p id="codexPreviewLabel"></p>' +
    '<p id="codexPreviewDps" class="note"></p>' +
    '<div class="codex-preview-row">' +
    '<button type="button" id="codexPreviewClose">Close</button>' +
    '<button type="button" id="codexPreviewSlow">Slow</button>' +
    '<span>Dummies</span>' +
    CODEX_COUNTS.map(n => `<button type="button" data-count="${n}">${n}</button>`).join('') +
    '<span>Layout</span>' +
    '<span id="codexPreviewPresets"></span>' +
    '<span>Level</span>' +
    '<button type="button" id="codexPreviewTier">1</button>' +
    '<button type="button" id="codexPreviewMode">Campaign/Waves</button>' +
    '</div>';
  document.body.append(el);
  el.querySelector('#codexPreviewClose').onclick = () => codexPreviewClose();
  el.querySelector('#codexPreviewSlow').onclick = () => {
    if (!codexPreview) return;
    codexPreview.slow = codexPreview.slow > 0.9 ? CODEX_SLOW : 1;
    el.querySelector('#codexPreviewSlow').textContent = codexPreview.slow > 0.9 ? 'Slow' : 'Normal';
  };
  el.querySelectorAll('[data-count]').forEach(b => {
    b.onclick = () => {
      if (!codexPreview) return;
      codexPreview.count = +b.getAttribute('data-count');
      previewPlaceDummies();
      previewSyncHud();
    };
  });
  el.querySelector('#codexPreviewTier').onclick = () => {
    if (!codexPreview) return;
    const wlv = typeof weaponLevels === 'function' ? weaponLevels() : [1, 8, 15, 20];
    codexPreview.tier = (codexPreview.tier % wlv.length) + 1;
    previewApplyGear();
    previewSyncHud();
  };
  el.querySelector('#codexPreviewMode').onclick = () => {
    if (typeof cycleCodexPowerMode === 'function') cycleCodexPowerMode(1);
    previewSyncHud();
  };
  return el;
}

function previewSyncHud() {
  const el = previewHud();
  if (!codexPreview) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const plv =
    typeof codexPreviewTierLevel === 'function' ? codexPreviewTierLevel(codexPreview.tier) : codexPreview.tier;
  document.getElementById('codexPreviewLabel').textContent =
    (codexPreview.entry.name || 'Attack') + ' · ' + (codexPresets().find(p => p.id === codexPreset) || {}).name;
  const dpsEl = document.getElementById('codexPreviewDps');
  if (dpsEl)
    dpsEl.textContent =
      typeof codexDummyDpsLine === 'function' ? codexDummyDpsLine(codexPreview.entry, plv) : '';
  const modeBtn = el.querySelector('#codexPreviewMode');
  if (modeBtn && typeof codexModeLabel === 'function') modeBtn.textContent = codexModeLabel();
  const box = document.getElementById('codexPreviewPresets');
  box.replaceChildren(
    ...codexPresets().map(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.name;
      b.setAttribute('aria-pressed', String(p.id === codexPreset));
      b.onclick = () => {
        setCodexPreset(p.id);
        previewPlaceDummies();
        previewSyncHud();
      };
      return b;
    })
  );
  el.querySelector('#codexPreviewTier').textContent = 'Lvl ' + plv;
  el.querySelectorAll('[data-count]').forEach(b =>
    b.setAttribute('aria-pressed', String(+b.getAttribute('data-count') === codexPreview.count))
  );
}

function previewSubclass(entry) {
  const sid = (entry.subclasses && entry.subclasses[0]) || (entry.classes && entry.classes[0]) || 'knight';
  const row = (codexData().subclasses || []).find(s => s.id === sid);
  return { cid: (row && row.cid) || sid, subclass: sid };
}

function previewSnap() {
  return {
    state,
    mode,
    sandbox,
    party,
    ents,
    projs,
    fx,
    zones,
    texts,
    ctrl,
    wavesMapId,
    skillsOpen,
    story,
    dialogue,
    weatherType: weather.type,
    menuDisplay: menu.style.display,
    fireTiles,
    wetTiles,
    pickups,
    props,
  };
}

function previewRestore(k) {
  state = k.state;
  mode = k.mode;
  sandbox = k.sandbox;
  party = k.party;
  ents = k.ents;
  projs = k.projs;
  fx = k.fx;
  zones = k.zones;
  texts = k.texts;
  ctrl = k.ctrl;
  wavesMapId = k.wavesMapId;
  skillsOpen = k.skillsOpen;
  story = k.story;
  dialogue = k.dialogue;
  weather.type = k.weatherType;
  fireTiles = k.fireTiles;
  wetTiles = k.wetTiles;
  pickups = k.pickups;
  props = k.props;
  menu.style.display = k.menuDisplay;
}

function previewWalkable(x, y) {
  return x > 2 && y > 2 && x < MW - 2 && y < MH - 2 && !solid(x, y);
}

function previewPlaceParty() {
  const cx = Math.floor(MW / 2),
    cy = Math.floor(MH / 2);
  let at = null;
  for (let r = 0; r < 20 && !at; r++)
    for (let dx = -r; dx <= r && !at; dx++)
      for (let dy = -r; dy <= r && !at; dy++)
        if (previewWalkable(cx + dx, cy + dy)) at = { x: cx + dx + 0.5, y: cy + dy + 0.5 };
  if (!at) at = { x: cx + 0.5, y: cy + 0.5 };
  for (const m of party) Object.assign(m, { x: at.x, y: at.y, z: elevAt(at.x, at.y), face: 0, ai: false });
}

function previewDummyPts() {
  const n = String((codexPreview && codexPreview.count) || 5);
  const lists = [typeof codexPresets === 'function' ? codexPresets() : [], (D.codex && D.codex.dummyPresets) || []];
  for (const list of lists) {
    const p = list.find(x => x.id === (typeof codexPreset === 'string' ? codexPreset : 'cluster')) || list[0];
    const pts = p && p.dummies && (p.dummies[n] || p.dummies[+n]);
    if (pts && pts.length) return pts;
  }
  const count = Math.max(1, +(codexPreview && codexPreview.count) || 5),
    out = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    out.push([1.6 * Math.cos(a) + 1.2, 1.6 * Math.sin(a)]);
  }
  return out;
}

function previewPlaceDummies() {
  if (!ctrl || !codexPreview) return;
  ents = ents.filter(e => !e.dummy);
  const type = EN && EN.zombie ? 'zombie' : EN && Object.keys(EN).find(k => k.startsWith('zombie'));
  const face = ctrl.face || 0;
  const c = Math.cos(face),
    s = Math.sin(face);
  for (const pt of previewDummyPts()) {
    const dx = +pt[0] || 1.5,
      dy = +pt[1] || 0;
    const x = ctrl.x + dx * c - dy * s,
      y = ctrl.y + dx * s + dy * c;
    let e = null;
    if (type && typeof spawnEnemy === 'function') {
      spawnEnemy(type, x, y);
      e = ents[ents.length - 1];
    }
    if (!e) {
      e = {
        team: 'enemy',
        type: type || 'zombie',
        b: (EN && EN[type]) || { hp: 100, size: 0.4, stamina: 40, color: '#6a6' },
        x,
        y,
        r: 0.4,
        hp: 5000,
        maxhp: 5000,
        st: 'idle',
        t: 0,
        face: 0,
        dir: 'right',
        aggro: false,
        zombie: true,
        dummy: true,
        sx: x,
        sy: y,
        z: 0,
      };
      ents.push(e);
    }
    e.dummy = true;
    e.sx = e.x = x;
    e.sy = e.y = y;
    e.z = typeof elevAt === 'function' ? elevAt(x, y) : 0;
    e.aggro = false;
    e.hp = e.maxhp = Math.max(e.maxhp || 0, 5000);
  }
}

function previewApplyGear() {
  const m = ctrl,
    entry = codexPreview && codexPreview.entry;
  if (!m || !entry) return;
  const wid = entry.weapon && entry.weapon.id;
  if (wid && wid !== 'unarmed' && IT[wid]) {
    if (!m.inv.some(it => it.id === wid)) autoPlace(m, wid);
    m.eq.weapon = wid;
  }
  if (entry.kind === 'spell') {
    const id = String(entry.id).slice(6);
    m.known[id] = 1;
    if (typeof slotSpell === 'function') slotSpell(m, id);
  }
  if (entry.kind === 'path') {
    const id = String(entry.id).slice(5);
    m.pathSk = m.pathSk || {};
    m.pathSk[id] = 1;
    m.abilityCd[id] = 0;
  }
  if (entry.kind === 'ability') {
    const id = String(entry.id).slice(8);
    m.abilityCd = m.abilityCd || {};
    m.abilityCd[id] = 0;
  }
  if (entry.kind === 'bayonet') m.bayonetFixed = true;
  const plv =
    typeof codexPreviewTierLevel === 'function'
      ? codexPreviewTierLevel(codexPreview.tier)
      : Math.min(20, Math.max(1, (codexPreview.tier - 1) * 5 + 1));
  setMemberLevel(m, plv);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
}

function previewFire() {
  const m = ctrl,
    entry = codexPreview && codexPreview.entry;
  if (!m || !entry || m.atk || m.hp <= 0) return;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  m.ink = m.c.ink;
  if (m.abilityCd) for (const k of Object.keys(m.abilityCd)) m.abilityCd[k] = 0;
  const dummy = ents.find(e => e.dummy);
  const tx = dummy ? dummy.x : m.x + 3,
    ty = dummy ? dummy.y : m.y;
  m.face = Math.atan2(ty - m.y, tx - m.x) || 0;
  if (entry.kind === 'spell') {
    const id = String(entry.id).slice(6);
    if (SP[id].rite || id === 'heal') showDivine(m, id, tx, ty);
    else if (typeof castSpell === 'function') castSpell(m, id, tx, ty);
    return;
  }
  if (entry.kind === 'path') {
    const id = String(entry.id).slice(5);
    if (typeof usePathAbility === 'function') usePathAbility(m, id);
    return;
  }
  if (entry.kind === 'ability') {
    const id = String(entry.id).slice(8);
    if (typeof useClassAbility === 'function') useClassAbility(m, id);
    return;
  }
  if (entry.kind === 'glyph') {
    // glyphs need a drawing; the preview uses the stored burst on the nearest dummy
    if (dummy && typeof damage === 'function') damage(dummy, shown(entry.stored && entry.stored.damage, m) || 8, m);
    return;
  }
  const dir = (entry.tags || []).includes('thrust') || (entry.tags || []).includes('bayonet') ? 'thrust' : 'right';
  startSwing(m, dir);
}

function codexPreviewOpen(entry) {
  if (!entry) return;
  if (codexPreview) codexPreviewClose();
  const keep = previewSnap();
  const fromMenu = state === 'menu' || menu.style.display !== 'none';
  try {
    sandbox = true;
    skillsOpen = false;
    if (typeof closeCodex === 'function') closeCodex();
    menu.style.display = 'none';
    story = null;
    dialogue = null;
    mode = 'waves';
    const mapId =
      typeof ATTRACT_MAP !== 'undefined' && MAPS[ATTRACT_MAP]
        ? ATTRACT_MAP
        : Object.keys(MAPS).find(id => MAPS[id] && MAPS[id].kind === 'waves');
    if (mapId) wavesMapId = mapId;
    const who = previewSubclass(entry);
    if (!CL[who.cid]) throw new Error('no class ' + who.cid);
    party = [makeMember({ cid: who.cid, subclass: who.subclass, gender: 'Unspecified' }, false)];
    ctrl = party[0];
    ctrl.ai = false;
    enterFloor();
    wphase = 'build';
    wT = 1e9;
    toSpawn = 0;
    bannerT = 0;
    weather.type = 'sunny';
    snapWeatherFx();
    computeVis();
    previewPlaceParty();
    state = 'play';
    codexPreview = {
      entry,
      keep,
      slow: CODEX_SLOW,
      count: 5,
      wait: 0.2,
      fromMenu,
      tier:
        typeof codexPreviewTierForLevel === 'function' && typeof codexLevel === 'number'
          ? codexPreviewTierForLevel(codexLevel)
          : 1,
    };
    previewApplyGear();
    previewPlaceDummies();
    ents = ents.filter(e => e.dummy);
    previewHud();
    previewSyncHud();
  } catch (err) {
    console.error(err);
    if (codexPreview) codexPreviewClose();
    else {
      previewRestore(keep);
      if (fromMenu) showMenu();
    }
  }
}

function codexPreviewClose() {
  if (!codexPreview) return;
  const { keep, fromMenu } = codexPreview;
  previewHud().hidden = true;
  codexPreview = null;
  if (fromMenu) {
    showMenu();
    return;
  }
  previewRestore(keep);
}

function codexPreviewTick(dt) {
  if (!codexPreview) return;
  wphase = 'build';
  wT = 1e9;
  toSpawn = 0;
  if (ents.filter(e => e.dummy).length < (codexPreview.count || 1)) previewPlaceDummies();
  for (const e of ents) if (e.dummy && e.hp < e.maxhp) e.hp = e.maxhp;
  if (ctrl) {
    ctrl.hp = ctrl.maxhp;
    ctrl.sta = maxSta(ctrl);
    ctrl.vx = ctrl.vy = 0;
  }
  codexPreview.wait -= dt;
  if (codexPreview.wait <= 0) {
    previewFire();
    const cyc = (codexPreview.entry.stored && codexPreview.entry.stored.cycle) || 1.2;
    const n = typeof cyc === 'number' && cyc > 0 ? cyc : 1.2;
    codexPreview.wait = Math.max(0.45, Math.min(3, n));
  }
}

function drawCodexPreview() {
  if (!codexPreview || !ctrl) return;
  const entry = codexPreview.entry;
  const reach = typeof entry.reach === 'number' ? entry.reach : 3;
  const a0 = ctrl.face || 0;
  ctx.save();
  ctx.strokeStyle = 'rgba(240, 220, 160, 0.55)';
  ctx.lineWidth = 2;
  const steps = 24;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = a0 - 0.6 + (1.2 * i) / steps;
    const p = toScreen(ctrl.x + Math.cos(a) * reach, ctrl.y + Math.sin(a) * reach);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  const origin = toScreen(ctrl.x, ctrl.y);
  ctx.lineTo(origin.x, origin.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

addEventListener(
  'keydown',
  e => {
    if (!codexPreview || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      codexPreviewClose();
    }
  },
  true
);
