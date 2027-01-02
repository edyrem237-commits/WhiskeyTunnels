// Pack and expand the generated attack catalogue. The committed file is a dictionary
// (shared tags, weapons, timings, dummy DPS cells, per-level rows) plus one compact
// row per attack. Codex / skill tree / preview keep reading a full WT_ATTACK_DATA
// object: adoptAttackData() expands the file once at load.

var ATTACK_DATA_FORMAT = 'whiskeytunnels-attack-data-v2';

(function () {
  const COLS = [
    'id',
    'name',
    'section',
    'kind',
    'tags',
    'classes',
    'subclasses',
    'weapon',
    'unlock',
    'cost',
    'timing',
    'reach',
    'arc',
    'targets',
    'control',
    'support',
    'formula',
    'unknown',
    'stored',
    'shown',
    'shownLevel',
    'dummyDps',
    'zombieHits',
    'comboDps',
    'spellLevels',
    'clerical',
    'spike',
    'node',
    'style',
    'step',
  ];
  const INTERN = [
    'tags',
    'classes',
    'subclasses',
    'weapon',
    'unlock',
    'cost',
    'timing',
    'targets',
    'control',
    'support',
    'formula',
    'unknown',
    'stored',
    'shownLevel',
    'spellLevels',
    'clerical',
    'spike',
    'node',
    'style',
  ];

  function intern() {
    const list = [];
    const idx = new Map();
    function put(v) {
      const k = JSON.stringify(v);
      if (idx.has(k)) return idx.get(k);
      const i = list.length;
      idx.set(k, i);
      list.push(v);
      return i;
    }
    return { put, list };
  }

  function presetIds(full) {
    return ((full && full.layouts) || []).map(p => p.id);
  }

  function countsOf(full) {
    const n = full && full.counts;
    if (n && n.length) return n.slice();
    const a = ((full && full.attacks) || []).find(x => x && x.dummyDps && !Array.isArray(x.dummyDps));
    if (a && a.dummyDps) {
      const pid = Object.keys(a.dummyDps)[0];
      if (pid) return Object.keys(a.dummyDps[pid]).map(Number);
    }
    return [1, 5, 20];
  }

  function shownLevelsOf(full) {
    const n = full && full.shownLevels;
    if (n && n.length) return n.slice();
    const w = full && full.levels && full.levels.weapons;
    return w && w.length ? w.slice() : [1, 8, 15, 20];
  }

  const HIT_WAVES = [1, 10, 20];

  function packDummy(dps, presetIds, counts, cells, rows) {
    if (!dps) return null;
    return presetIds.map(pid => {
      const row = dps[pid] || {};
      return rows.put(
        counts.map(n => {
          const c = row[n] != null ? row[n] : row[String(n)];
          if (!c) return cells.put(null);
          return cells.put([c.targets, c.burst, c.sustained]);
        })
      );
    });
  }

  function expandDummy(refs, presetIds, counts, cells, rows) {
    if (!refs) return null;
    const dps = {};
    presetIds.forEach((pid, i) => {
      const row = rows[refs[i]] || [];
      dps[pid] = {};
      counts.forEach((n, j) => {
        const c = cells[row[j]];
        if (c) dps[pid][n] = { targets: c[0], burst: c[1], sustained: c[2] };
      });
    });
    return dps;
  }

  function packShown(shown, levels) {
    if (!shown) return null;
    return levels.map(lv => {
      const s = shown[lv] != null ? shown[lv] : shown[String(lv)];
      return s ? [s.powerTier, s.dungeon] : null;
    });
  }

  function expandShown(row, levels) {
    if (!row) return null;
    const out = {};
    levels.forEach((lv, i) => {
      const s = row[i];
      if (s) out[lv] = { powerTier: s[0], dungeon: s[1] };
    });
    return out;
  }

  function packZombie(zh, waves) {
    if (zh == null) return null;
    if (typeof zh !== 'object') return zh;
    return waves.map(w => (zh[w] != null ? zh[w] : zh[String(w)]));
  }

  function expandZombie(row, waves) {
    if (row == null) return null;
    if (!Array.isArray(row)) return row;
    const out = {};
    waves.forEach((w, i) => {
      out[w] = row[i];
    });
    return out;
  }

  function colsOf(attacks) {
    const seen = new Set();
    for (const a of attacks || []) for (const k of Object.keys(a || {})) seen.add(k);
    const head = COLS.filter(c => seen.has(c));
    const extra = [...seen].filter(c => !COLS.includes(c)).sort();
    return head.concat(extra);
  }

  function packAttackData(full) {
    const attacks = full.attacks || [];
    const cols = colsOf(attacks);
    const preset = presetIds(full);
    const counts = countsOf(full);
    const shownLevels = shownLevelsOf(full);
    const tables = {};
    for (const k of INTERN) tables[k] = intern();
    const dpsCell = intern();
    const dpsRow = intern();
    const dummy = intern();
    const combo = intern();
    const shown = intern();
    const zombie = intern();

    const rows = attacks.map(a =>
      cols.map(c => {
        const v = a[c] === undefined ? null : a[c];
        if (c === 'dummyDps') return dummy.put(packDummy(v, preset, counts, dpsCell, dpsRow));
        if (c === 'comboDps') return combo.put(packDummy(v, preset, counts, dpsCell, dpsRow));
        if (c === 'shown') return shown.put(packShown(v, shownLevels));
        if (c === 'zombieHits') return zombie.put(packZombie(v, HIT_WAVES));
        if (tables[c]) return tables[c].put(v);
        return v;
      })
    );

    const dict = {};
    for (const k of INTERN) dict[k] = tables[k].list;
    dict.dpsCell = dpsCell.list;
    dict.dpsRow = dpsRow.list;
    dict.dummy = dummy.list;
    dict.combo = combo.list;
    dict.shown = shown.list;
    dict.zombie = zombie.list;

    return {
      format: ATTACK_DATA_FORMAT,
      cols,
      counts,
      shownLevels,
      hitWaves: HIT_WAVES,
      dict,
      legend: full.legend,
      layouts: full.layouts,
      rage: full.rage,
      levels: full.levels,
      classesOff: full.classesOff,
      subclasses: full.subclasses,
      unknowns: full.unknowns || [],
      attacks: rows,
    };
  }

  function expandAttackData(packed) {
    if (!packed || packed.format !== ATTACK_DATA_FORMAT) return packed;
    if (!packed.dict || !packed.cols || !Array.isArray(packed.attacks)) return packed;
    if (packed.attacks.length && packed.attacks[0] && !Array.isArray(packed.attacks[0])) return packed;
    const cols = packed.cols;
    const dict = packed.dict;
    const preset = presetIds(packed);
    const counts = packed.counts || countsOf(packed);
    const shownLevels = packed.shownLevels || shownLevelsOf(packed);
    const hitWaves = packed.hitWaves || HIT_WAVES;
    const attacks = packed.attacks.map(row => {
      const a = {};
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        const v = row[i];
        if (c === 'dummyDps') a[c] = expandDummy(dict.dummy[v], preset, counts, dict.dpsCell, dict.dpsRow);
        else if (c === 'comboDps') a[c] = expandDummy(dict.combo[v], preset, counts, dict.dpsCell, dict.dpsRow);
        else if (c === 'shown') a[c] = expandShown(dict.shown[v], shownLevels);
        else if (c === 'zombieHits') a[c] = expandZombie(dict.zombie[v], hitWaves);
        else if (dict[c]) a[c] = dict[c][v];
        else a[c] = v;
      }
      return a;
    });
    return {
      format: packed.format,
      legend: packed.legend,
      layouts: packed.layouts,
      rage: packed.rage,
      levels: packed.levels,
      classesOff: packed.classesOff,
      subclasses: packed.subclasses,
      attacks,
      unknowns: packed.unknowns,
    };
  }

  function adoptAttackData(raw) {
    if (!raw) return raw;
    return expandAttackData(raw);
  }

  function formatPackedAttackData(packed) {
    const keys = Object.keys(packed).filter(k => k !== 'attacks');
    const lines = ['{'];
    for (const k of keys) lines.push(JSON.stringify(k) + ':' + JSON.stringify(packed[k]) + ',');
    lines.push('"attacks":[');
    const rows = packed.attacks || [];
    for (let i = 0; i < rows.length; i++) {
      const comma = i < rows.length - 1 ? ',' : '';
      lines.push(JSON.stringify(rows[i]) + comma);
    }
    lines.push(']}');
    return lines.join('\n') + '\n';
  }

  globalThis.packAttackData = packAttackData;
  globalThis.expandAttackData = expandAttackData;
  globalThis.adoptAttackData = adoptAttackData;
  globalThis.formatPackedAttackData = formatPackedAttackData;

  if (typeof window !== 'undefined' && window.WT_ATTACK_DATA)
    window.WT_ATTACK_DATA = adoptAttackData(window.WT_ATTACK_DATA);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ATTACK_DATA_FORMAT,
      packAttackData,
      expandAttackData,
      adoptAttackData,
      formatPackedAttackData,
    };
  }
})();
