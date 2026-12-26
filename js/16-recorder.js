// The bug recorder. While you play, the game remembers the last half minute or more: a copy of everything in the run,
// then every key, mouse move and frame since. The bug key (F8) downloads that as one small file, and
// `npm run dev -- --replay <file>` plays it again exactly (recReplay), as often as needed.
//
// How it holds together:
// - Everything in play is in top-level `let`s and lower-case `const`s. Their names are read from the game's own
//   scripts, so new variables are recorded by themselves. CAPITAL constants are fixed data: only pointed to by path.
// - Things that can't be copied (canvases, page elements, functions made while playing) are left out, so a cache must
//   be able to fill itself again, and a copy is only taken while no conversation is open.
// - Dice: `rnd` comes from seededDice, and Math.random is the recorder's own dice except while drawing.
// - Every second a short check of the run is stored. A replay that stops matching says when.

const REC_KEEP = 30e3; // ms of play a file holds at least
const REC_LATEST = 75e3; // a copy is taken by then, quiet moment or not (much later where copies are slow: the village)
const REC_EVENTS = ['keydown', 'keyup', 'mousemove', 'mousedown', 'mouseup', 'click', 'wheel', 'blur', 'movestick'];
const REC_FIELDS = ['key', 'code', 'ctrlKey', 'shiftKey', 'altKey', 'metaKey', 'repeat', 'button', 'buttons', 'clientX', 'clientY', 'deltaY', 'deltaMode', 'aimed', 'stickX', 'stickY']; // prettier-ignore
/** Not part of the run: the testing tools, the frame clock, the window, the editor and the settings' own windows. */
const REC_SKIP =
  /^(dev|rec|perf|km|edit|touch|attract)([A-Z]|$)|^(last|noted|loopPaused|VW|VH|renderScale|uiRes|SET|cv|ctx|weatherAud|weatherAudioState)$/;

const recDrawDice = Math.random; // for drawing, which happens a different number of times in a replay
const recDice = seededDice((recDrawDice() * 2 ** 32) | 0);
Math.random = recDice;

const recRun = {
  /** @type {null | { get: () => any, set: (o: any) => void, lets: Set<string>, consts: string[], functions: Map<any, string>, fixed: Map<any, [any, string] | null> }} */
  names: null,
  /** @type {any[]} */
  stream: [], // [type, clock, ...] events and ['f', clock, dt, speed] frames, in the order they happened
  /** @type {{ at: number, clock: number, copy: any }[]} */
  copies: [],
  map: /** @type {any} */ (null),
  active: false,
  touched: 0, // clock of the last key or button
  checkAt: 0,
  cost: 0, // ms the last copy took
};

// ---------- which variables there are ----------
/** Read the top-level names out of the game's scripts, a file at a time while nothing is going on. */
async function recFindNames() {
  const words = new Set();
  for (const s of [...document.scripts].filter(s => /\/js\/\d\d-/.test(s.src))) {
    const text = await (await fetch(s.src)).text();
    for (const m of text.matchAll(/^(?:(?:let|const|var|function) .*| {2}[A-Za-z_$][\w$]*(?= =|,|;))/gm))
      for (const w of m[0].match(/[A-Za-z_$][\w$]*/g)) words.add(w);
    await new Promise(ok => setTimeout(ok, 0));
  }
  const usable = [...words].filter(w => {
    try {
      new Function('"use strict"; let ' + w);
      return !(w in window);
    } catch {
      return false;
    }
  });
  const kinds = new Function(
    'return {' +
      usable.map(w => `${w}: (() => { try { ${w}; return typeof ${w} } catch { return '' } })()`).join() +
      '}'
  )();
  // many have no value before the first run, but reading them works
  const there = usable.filter(w => kinds[w]),
    isLet = w => {
      try {
        return new Function(`${w} = ${w}; return true`)();
      } catch {
        return false;
      }
    },
    data = there.filter(w => kinds[w] !== 'function' && !REC_SKIP.test(w)),
    lets = data.concat(there.filter(w => w === 'rnd')).filter(isLet),
    consts = data.filter(w => !lets.includes(w) && kinds[w] === 'object' && !/^[A-Z][A-Z0-9_]*$/.test(w)),
    fixedNames = there.filter(w => kinds[w] === 'object' && /^[A-Z][A-Z0-9_]*$/.test(w) && !lets.includes(w)),
    run = lets.concat(consts);
  const functions = new Map(),
    calls = there.filter(w => kinds[w] === 'function');
  for (const [w, f] of Object.entries(new Function('return {' + calls.join() + '}')())) functions.set(f, w);
  for (const w of words) if (typeof window[w] === 'function') functions.set(window[w], w);
  const fixed = new Map(),
    walk = Object.entries(new Function('return {' + fixedNames.join() + '}')());
  for (const [w, o] of walk) if (o && !fixed.has(o)) fixed.set(o, [null, w]);
  for (const o of fixed.keys()) {
    if (ArrayBuffer.isView(o) || !recPlain(o)) continue;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (v && (typeof v === 'object' || typeof v === 'function') && !fixed.has(v)) fixed.set(v, [o, k]);
    }
  }
  recRun.names = {
    get: /** @type {any} */ (new Function('return {' + run.join() + '}')),
    set: /** @type {any} */ (new Function('$', lets.map(w => `if ('${w}' in $) ${w} = $.${w};`).join('\n'))),
    lets: new Set(lets),
    consts,
    functions,
    fixed,
  };
}
const recPlain = o => {
  const p = Object.getPrototypeOf(o);
  return p === Object.prototype || p === null || Array.isArray(o);
};

// ---------- copying the run ----------
// A copied value is itself (numbers, text, yes and no, null) or a list: [i] thing number i · ['c', path] fixed data ·
// ['f', name] a function of the game · ['n', name] a number JSON can't hold · ['u'] undefined · ['x'] left out.
// A thing is ['o', key, value, ...] · ['a', ...values] · ['m', key, value, ...] · ['s', ...values] · ['t', kind, numbers]
// · ['d', state of the dice] · ['r', maker, ...args] a function made with madeBy.
// · ['h'] something holding pictures or page elements: a cache, which the game fills again when it isn't there.
/** @returns {{ roots: any, things: any[], dice: number, left: string[] }} */
function recCopy() {
  const { get, functions, fixed } = recRun.names,
    number = new Map(),
    queue = [],
    things = [],
    left = new Set();
  let where = '',
    holds = false; // a picture or page element
  const value = (v, key) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : ['n', Object.is(v, -0) ? '-0' : String(v)]; // prettier-ignore
    if (v === undefined) return ['u'];
    const i = number.get(v);
    if (i !== undefined) return [i];
    if (fixed.has(v)) {
      const path = [];
      for (let o = v; o;) {
        const [up, k] = fixed.get(o);
        path.unshift(k);
        o = up;
      }
      return ['c', path];
    }
    if (typeof v === 'function') {
      if (functions.has(v)) return ['f', functions.get(v)];
      if (!v.state && !v.made) return (left.add(where + '.' + key), ['x']);
    } else if (
      typeof v !== 'object' ||
      !(recPlain(v) || v instanceof Map || v instanceof Set || ArrayBuffer.isView(v))
    ) {
      left.add(where + '.' + key);
      holds = true;
      return ['x'];
    }
    number.set(v, queue.length);
    queue.push([v, where ? where + '.' + key : key]);
    return [queue.length - 1];
  };
  const roots = {};
  for (const [k, v] of Object.entries(get())) roots[k] = value(v, k);
  for (let i = 0; i < queue.length; i++) {
    const o = queue[i][0];
    where = queue[i][1];
    holds = false;
    if (typeof o === 'function') things.push(o.made ? ['r', ...o.made.map(v => value(v, '#'))] : ['d', o.state()]);
    else if (Array.isArray(o)) things.push(['a', ...o.map((v, k) => value(v, '#'))]);
    else if (ArrayBuffer.isView(o)) things.push(['t', o.constructor.name, /** @type {any} */ (o).slice()]);
    else if (o instanceof Set) things.push(['s', ...[...o].map(v => value(v, '#'))]);
    else {
      const t = [o instanceof Map ? 'm' : 'o'];
      if (o instanceof Map) for (const [k, v] of o) t.push(value(k, '#'), value(v, '#'));
      else for (const k of Object.keys(o)) t.push(k, value(o[k], k));
      things.push(t);
    }
    if (holds) things[i] = ['h'];
  }
  return { roots, things, dice: recDice.state(), left: [...left] };
}
/** Put a copy back in place of the run. */
function recPutBack({ roots, things, dice }) {
  const { get, set, lets, functions } = recRun.names,
    now = get(),
    again = [], // things to do once everything is in place
    named = new Map([...functions].map(([f, w]) => [w, f])),
    made = [];
  // constants keep their object and only get new contents, because the rest of the game holds on to it
  for (const k of Object.keys(roots))
    if (!lets.has(k) && k in now && Array.isArray(roots[k]) && typeof roots[k][0] === 'number') made[roots[k][0]] = now[k]; // prettier-ignore
  things.forEach((t, i) => {
    if (made[i]) return;
    if (t[0] === 'd') made[i] = seededDice(t[1]);
    else if (t[0] === 'r') {
      let real = null;
      made[i] = (...args) => real(...args);
      again.push(() => {
        made[i].made = t.slice(1).map(value);
        real = named.get(t[1])(...made[i].made.slice(1));
      });
    } else if (t[0] === 't') made[i] = t[2].slice();
    else
      made[i] = t[0] === 'h' ? undefined : t[0] === 'a' ? [] : t[0] === 'm' ? new Map() : t[0] === 's' ? new Set() : {};
  });
  const GONE = {},
    value = v => {
      if (!Array.isArray(v)) return v;
      const [kind, what] = v;
      if (typeof kind === 'number') return made[kind] || GONE;
      if (kind === 'c') return what.slice(1).reduce((o, k) => (o ? o[k] : undefined), new Function('return ' + what[0])()); // prettier-ignore
      if (kind === 'f') return named.get(what);
      if (kind === 'n') return Number(what);
      return kind === 'u' ? undefined : GONE;
    };
  things.forEach((t, i) => {
    const o = made[i];
    if (t[0] === 'a') {
      o.length = 0;
      for (let k = 1; k < t.length; k++) {
        const v = value(t[k]);
        o.push(v === GONE ? null : v);
      }
    } else if (t[0] === 't') {
      if (o.length === t[2].length) o.set(t[2]);
    } else if (t[0] === 's') {
      o.clear();
      for (let k = 1; k < t.length; k++) o.add(value(t[k]));
    } else if (t[0] === 'm') {
      o.clear();
      for (let k = 1; k < t.length; k += 2) {
        const v = value(t[k + 1]);
        if (v !== GONE) o.set(value(t[k]), v);
      }
    } else if (t[0] === 'o') {
      const had = new Set(Object.keys(o));
      for (let k = 1; k < t.length; k += 2) {
        const v = value(t[k + 1]);
        had.delete(t[k]);
        if (v !== GONE) o[t[k]] = v;
      }
      for (const k of had) delete o[k];
    }
  });
  // buildings get their paint functions by being built again, on the map that is about to be replaced
  const paints = (o, from) => {
    if (!o.paint) o.paint = from.paint;
    if (o.parts) o.parts.forEach((p, k) => paints(p, from.parts[k]));
  };
  for (const o of made)
    if (o && !o.paint && Array.isArray(o.made) && typeof o !== 'function') {
      const [maker, ...args] = o.made;
      if (maker === 'addBuilding') ensurePrefab(args[0]);
      paints(o, named.get(maker)(...args));
    }
  const next = {};
  for (const k of Object.keys(roots)) {
    const v = value(roots[k]);
    if (lets.has(k) && v !== GONE) next[k] = v;
  }
  set(next);
  for (const f of again) f();
  recDice.state(dice);
}

// ---------- while you play ----------
/** A few numbers that differ as soon as two runs do. */
const recCheck = () =>
  [ctrl.x.toFixed(2), ctrl.y.toFixed(2), Math.round(ctrl.hp), party.length, ents.length, ents.reduce((n, e) => n + e.x + e.y + (e.hp || 0), 0).toFixed(1), rnd.state ? rnd.state() : 0].join(' '); // prettier-ignore
/** Called by the game loop before each frame's update. */
function recFrame(dt) {
  const r = recRun,
    clock = performance.now();
  if (!r.names) return;
  const active = state !== 'menu' && !!ctrl && !editOn && !devView;
  if (active !== r.active) {
    r.active = active;
    r.stream = [];
    r.copies = [];
    r.map = null;
  }
  if (!active) return;
  const newest = r.copies[r.copies.length - 1],
    age = newest ? clock - newest.clock : Infinity,
    calm = state === 'play' && !dialogue && !settingsOpen(),
    // a copy takes about as long as a frame: a new place has just loaded anyway, and standing still nobody sees it
    still = clock - r.touched > 700 && !ents.some(e => e.hp > 0 && dist(e, ctrl) < 14);
  if (calm && (map !== r.map || (age > REC_KEEP && (still || age > REC_LATEST * (r.cost > 12 ? 4 : 1))))) {
    const from = performance.now();
    r.copies.push({ at: r.stream.length, clock, copy: recCopy() });
    r.map = map;
    r.cost = performance.now() - from;
    while (r.copies.length > 1 && clock - r.copies[1].clock > REC_KEEP) {
      r.copies.shift();
      const drop = r.copies[0].at;
      r.stream.splice(0, drop);
      for (const c of r.copies) c.at -= drop;
    }
  }
  if (!r.copies.length) return;
  if (clock - r.checkAt > 1000) {
    r.checkAt = clock;
    r.stream.push(['c', recCheck()]);
  }
  r.stream.push(['f', clock, dt, devSpeed]);
}
/** Draw with other dice than the run's. */
function recDraw() {
  Math.random = recDrawDice;
  try {
    render();
  } finally {
    Math.random = recDice;
  }
}
for (const type of REC_EVENTS)
  addEventListener(
    type,
    /** @param {any} e */ e => {
      if (type === 'keydown' && !e.repeat && !rebinding && normKey(e) === KB.saveBug) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return void recSave();
      }
      const r = recRun;
      if (!r.copies.length || loopPaused || (type === 'blur' && e.target !== window)) return;
      if (type !== 'mousemove') r.touched = performance.now();
      const got = {};
      for (const k of REC_FIELDS) if (e[k]) got[k] = e[k];
      r.stream.push([type, performance.now(), got]);
    },
    true
  );

const recBase64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
/** The recording as an object JSON can hold, or null when there is none yet. */
function recFile() {
  const r = recRun;
  if (!r.copies.length) return null;
  const pack = copy => ({
    ...copy,
    things: copy.things.map(t => (t[0] === 't' ? ['t', t[1], recBase64(new Uint8Array(t[2].buffer, t[2].byteOffset, t[2].byteLength))] : t)), // prettier-ignore
  });
  const kept = {};
  for (const k of ['wt-settings-v1', WT_EDITS_KEY]) if (localStorage.getItem(k)) kept[k] = localStorage.getItem(k);
  return {
    whiskeytunnelsBug: 1,
    howToUse: 'Send this file. npm run dev -- --replay <file> plays it again.',
    madeAt: new Date().toISOString(),
    build: WT_BUILD,
    page: location.search,
    window: [innerWidth, innerHeight, devicePixelRatio],
    seconds: Math.round((performance.now() - r.copies[0].clock) / 1000),
    errors: JSON.parse(localStorage.getItem(REPORT_ERRORS_KEY) || '[]'),
    touch: touchOn,
    settings: kept,
    start: pack(r.copies[0].copy),
    stream: r.stream.slice(r.copies[0].at),
    check: recCheck(),
    end: pack(recCopy()),
    picture: devShot().toDataURL('image/jpeg', 0.6),
  };
}
/** Download the last half minute (F8). */
async function recSave() {
  const file = recFile();
  if (!file) return void (state !== 'menu' && banner('Nothing recorded yet: play for a moment first'));
  const packed = new Blob([JSON.stringify(file)]).stream().pipeThrough(new CompressionStream('gzip')),
    url = URL.createObjectURL(await new Response(packed).blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = 'whiskeytunnels-bug-' + file.madeAt.slice(0, 19).replace(/[:T]/g, '-') + '.json.gz';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  banner('Saved the last ' + file.seconds + ' seconds to your downloads');
}

// ---------- playing it again ----------
/**
 * Play a bug file: from its start to `until` seconds after it (below 0: before its end), or only show its end.
 * @param {any} file
 * @param {{ until?: number, end?: boolean }} [how]
 * @returns {{ seconds: number, played: number, matches: boolean, note: string }}
 */
function recReplay(file, { until = Infinity, end = false } = {}) {
  const unpack = copy => ({
    ...copy,
    things: copy.things.map(t => {
      if (t[0] !== 't') return t;
      const bytes = Uint8Array.from(atob(t[2]), c => c.charCodeAt(0));
      return ['t', t[1], new /** @type {any} */ (window)[t[1]](bytes.buffer)];
    }),
  });
  const first = file.stream.find(s => s[0] === 'f')[1],
    lastFrame = file.stream.findLast(s => s[0] === 'f')[1],
    seconds = (lastFrame - first) / 1000,
    stop = first + (until < 0 ? seconds + until : until) * 1000;
  loopPaused = true;
  touchOn = !!file.touch; // where the hotbar and panels sit
  touchHide();
  devLoad('gym'); // a run has to be on for its parts of the page to be there
  loopPaused = true;
  recPutBack(unpack(end ? file.end : file.start));
  dialogue = dialogue || null;
  devPlayLog.length = 0;
  devPlayTime = 0;
  if (end) return { seconds, played: seconds, matches: true, note: 'the end as it was saved, not played' };
  let note = '',
    clock = first,
    drawn = false;
  devQuiet = true;
  devClock.random = recDice;
  try {
    devInside(() => {
      for (const [type, ...s] of file.stream) {
        if (type === 'c') {
          const got = recCheck();
          const same =
            got === s[0] ||
            (() => {
              const a = s[0].split(' '),
                b = got.split(' ');
              if (a.length !== b.length) return false;
              for (let i = 0; i < a.length; i++) {
                if (a[i] === b[i]) continue;
                if (i > 1 || Math.abs(Number(a[i]) - Number(b[i])) > 0.05) return false;
              }
              return true;
            })();
          if (!note && !same)
            note = `differs from ${((clock - first) / 1000).toFixed(1)} s on: was ${s[0]}, now ${got}`;
          continue;
        }
        if (s[0] > stop) break;
        devClock.at = clock = s[0];
        if (type === 'f') {
          devPlayTime = (clock - first) / 1000;
          devRunTimers();
          const n = Math.ceil(s[2]);
          for (let i = 0; i < n; i++) update(s[2] === 1 ? s[1] : (s[1] * s[2]) / n);
          // the village overview moves on while it is drawn, and fades settle
          drawn = (!!dialogue && dialogue.kind === 'manage') || clock > Math.min(stop, lastFrame) - 1000;
          if (drawn) devDraw();
          else syncCamera();
          devWatch();
        } else {
          // windows lay out their buttons while they are drawn
          const press = type === 'mousedown' || type === 'click' || type === 'wheel';
          if (press && !drawn && (dialogue || invOpen || openProp || memOpen || skillsOpen)) devDraw();
          recDispatch(type, s[1]);
        }
      }
    });
  } finally {
    devReleaseTimers();
    devQuiet = false;
  }
  if (!note && stop >= lastFrame && recCheck() !== file.check) note = 'the very end differs: was ' + file.check + ', now ' + recCheck(); // prettier-ignore
  return { seconds, played: (clock - first) / 1000, matches: !note, note };
}
function recDispatch(type, o) {
  const init = { ...o, bubbles: true, cancelable: true };
  if (type === 'blur') return void dispatchEvent(new Event('blur'));
  if (type === 'movestick') return void dispatchEvent(Object.assign(new Event(type), o));
  if (type.startsWith('key')) return void document.body.dispatchEvent(new KeyboardEvent(type, init));
  const under = document.elementFromPoint(o.clientX || 0, o.clientY || 0) || cv;
  const e = type === 'wheel' ? new WheelEvent(type, init) : new MouseEvent(type, init);
  under.dispatchEvent(Object.assign(e, { aimed: !!o.aimed }));
}
