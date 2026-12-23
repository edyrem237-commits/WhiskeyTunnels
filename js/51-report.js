// The readable export: one text file a person or an agent can read to rebuild what was happening when something broke.
// It holds a plain summary, recent errors, a picture of the live run, the campaign save and everything else the game keeps
// in this browser. export.html loads only this file, so the export works even when the game can't start: everything that
// needs the game is guarded. `node tools/clone-export.js <file>` rebuilds it; Import save reads it too.

const REPORT_ERRORS_KEY = 'wt-errors-v1';
const REPORT_TILES = '.#T_>=P#G:s~,,x?Wr'; // map picture, by tile number (js/02-core.js)

/** A plain copy that JSON can hold: no functions, no loops, long lists and very deep objects cut short. */
function reportCopy(v, depth = 0, seenIn = new Set()) {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v);
  if (typeof v !== 'object') return undefined;
  if (ArrayBuffer.isView(v)) return '(' + v.byteLength + ' bytes)';
  if (seenIn.has(v)) return '(seen above)';
  if (depth > 6) return '(too deep)';
  seenIn.add(v);
  let out;
  if (v instanceof Set) out = reportCopy([...v], depth, seenIn);
  else if (v instanceof Map) out = reportCopy(Object.fromEntries([...v].slice(0, 300)), depth, seenIn);
  else if (Array.isArray(v)) {
    out = v.slice(0, 300).map(x => reportCopy(x, depth + 1, seenIn));
    if (v.length > 300) out.push('(' + (v.length - 300) + ' more)');
  } else if (typeof Node !== 'undefined' && v instanceof Node) out = '(page element)';
  else {
    out = {};
    for (const k of Object.keys(v)) out[k] = reportCopy(v[k], depth + 1, seenIn);
  }
  seenIn.delete(v);
  return out;
}

/** JSON laid out for reading: anything that fits on a line stays on it. */
function reportText(v, indent = '') {
  const line = JSON.stringify(v);
  if (line === undefined) return 'null';
  if (line.length + indent.length <= 110 || v === null || typeof v !== 'object') return line;
  const inner = indent + '  ';
  const rows = Array.isArray(v)
    ? v.map(x => inner + reportText(x, inner))
    : Object.keys(v)
        .filter(k => v[k] !== undefined)
        .map(k => inner + JSON.stringify(k) + ': ' + reportText(v[k], inner));
  const [open, close] = Array.isArray(v) ? ['[', ']'] : ['{', '}'];
  return open + '\n' + rows.join(',\n') + '\n' + indent + close;
}

/** Every key the game keeps in this browser, parsed where it is JSON. Pictures and sounds are too long to read. */
function reportStorage() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!/^wt[-._]/.test(k) || k === REPORT_ERRORS_KEY) continue;
    const raw = localStorage.getItem(k);
    try {
      out[k] = JSON.parse(raw, (_, x) =>
        typeof x === 'string' && x.length > 2000 && x.startsWith('data:')
          ? '(data left out, ' + x.length + ' chars)'
          : x
      );
    } catch (e) {
      out[k] = raw;
    }
  }
  return out;
}

const reportName = (table, id) => (id && table && table[id] && table[id].name) || id || 'nothing';

/** One party member as a sentence. */
function reportMember(m) {
  const items = typeof IT === 'undefined' ? null : IT,
    spells = typeof SP === 'undefined' ? null : SP;
  const known = Object.keys(m.known || {}).filter(k => m.known[k]);
  const points = Object.entries(m.ranks || {}).filter(([, n]) => n);
  return [
    (m.name || m.storyId || (m.ai ? 'AI' : 'You')) +
      ': level ' +
      (m.level || 1) +
      ' ' +
      (m.classless ? '(no class yet)' : m.subclass || m.cid),
    'HP ' + Math.round(m.hp) + '/' + Math.round(m.maxhp),
    'wearing ' +
      (Object.values(m.eq || {})
        .filter(Boolean)
        .map(id => reportName(items, id))
        .join(', ') || 'nothing'),
    'carrying ' +
      ((m.inv || []).map(e => reportName(items, e.id) + (e.n > 1 ? ' x' + e.n : '')).join(', ') || 'nothing'),
    known.length ? 'spells ' + known.map(id => reportName(spells, id)).join(', ') : '',
    points.length ? 'skills ' + points.map(([k, n]) => k + ' ' + n).join(', ') : '',
  ]
    .filter(Boolean)
    .join('; ');
}

/** What was on screen. Only the game page has this. */
function reportLive() {
  if (typeof party === 'undefined' || !party || !ctrl) return null;
  const at = e => Math.hypot(e.x - ctrl.x, e.y - ctrl.y);
  const foes = (ents || []).filter(e => !party.includes(e));
  const byType = {};
  for (const e of foes) {
    const t = e.type || e.kind || e.cid || 'unknown';
    byType[t] = (byType[t] || 0) + 1;
  }
  const campaign = mode === 'dungeon' && !!story;
  const place = campaign
    ? story.inside
      ? 'campaign, inside a building'
      : depth === 0
        ? 'campaign, home village'
        : 'campaign, on a venture (floor ' + depth + ')'
    : wavesMode()
      ? mode + ', wave ' + wave + ' (' + wphase + ')'
      : 'dungeons freeplay, floor ' + depth;
  const map2 = [];
  const cx = Math.floor(ctrl.x),
    cy = Math.floor(ctrl.y);
  for (let y = cy - 20; y <= cy + 20; y++) {
    let row = '';
    for (let x = cx - 20; x <= cx + 20; x++) {
      if (x === cx && y === cy) row += '@';
      else if (x < 0 || y < 0 || x >= MW || y >= MH) row += ' ';
      else if (party.some(m => Math.floor(m.x) === x && Math.floor(m.y) === y)) row += 'A';
      else if (foes.some(e => Math.floor(e.x) === x && Math.floor(e.y) === y)) row += 'E';
      else row += REPORT_TILES[map[y * MW + x]] || '?';
    }
    map2.push(row);
  }
  return {
    screen: state,
    mode,
    place,
    depth,
    wave,
    wavePhase: wphase,
    toSpawn,
    waveTotal,
    dayTime: Math.round(dayTime),
    weather: weather.type,
    resources: res,
    coins,
    controlling: party.indexOf(ctrl),
    party,
    downed: typeof downed === 'undefined' ? [] : downed,
    enemyCount: byType,
    nearestEnemies: foes.sort((a, b) => at(a) - at(b)).slice(0, 25),
    built: forts,
    nearbyContainers: (props || []).filter(p => p.inv && at(p) < 30).slice(0, 20),
    dialogue,
    story: campaign ? story : null,
    map: {
      note: '@ you, A ally, E enemy, # wall, T tree, ~ water, : road, P prop. Top left is ' + [cx - 20, cy - 20],
      rows: map2,
    },
  };
}

/** The whole export as an object. One broken part never stops the rest. */
function buildReport() {
  const part = fn => {
    try {
      return fn();
    } catch (e) {
      return { couldNotRead: String((e && e.stack) || e) };
    }
  };
  const storage = part(reportStorage);
  const save = storage['wt.campaign.v1'] || null;
  delete storage['wt.campaign.v1'];
  const summary = part(() => {
    const lines = [];
    if (save && save.story) {
      const s = save.story;
      lines.push(
        'Campaign save: ' +
          (s.completed || 0) +
          ' ventures finished, ' +
          (s.captured || []).length +
          ' hexes held, village ' +
          (s.burned ? 'burned' : 'intact') +
          ', ' +
          (save.coins || 0) +
          ' coins, ' +
          ((save.res || {}).wood || 0) +
          ' wood, ' +
          ((save.res || {}).iron || 0) +
          ' iron.'
      );
      for (const m of save.party || []) lines.push('  ' + reportMember(m));
    } else lines.push('No campaign save in this browser.');
    const live = reportLive();
    if (live) {
      lines.push('At export time: ' + live.place + '; screen: ' + live.screen + '.');
      for (const m of party) lines.push('  ' + reportMember(m));
    }
    return lines;
  });
  return {
    whiskeytunnelsExport: 1,
    howToUse: 'Send this whole file. The game reads it with Import save; agents rebuild it with tools/clone-export.js.',
    madeAt: new Date().toISOString(),
    build: typeof WT_BUILD === 'undefined' ? 'unknown' : WT_BUILD,
    page: location.pathname + location.search,
    window: [innerWidth, innerHeight, devicePixelRatio],
    browser: navigator.userAgent,
    summary,
    errors: part(() => JSON.parse(localStorage.getItem(REPORT_ERRORS_KEY) || '[]')),
    now: part(() => reportCopy(reportLive())),
    campaignSave: save,
    browserStorage: storage,
  };
}

/** Download the export. */
function downloadReport() {
  const r = buildReport();
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([reportText(r)], { type: 'application/json' }));
  a.href = url;
  const done = r.campaignSave && r.campaignSave.story ? Number(r.campaignSave.story.completed) || 0 : 0;
  a.download = 'whiskeytunnels-export-' + r.madeAt.slice(0, 16).replace(/[:T]/g, '-') + '-venture-' + done + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
