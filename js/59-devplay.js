// Dev lab, playing part: scripts that play the game with real key and mouse events, moments to jump to, and a short
// text report. The same scripts run from the F4 panel, `WT_DEV.play` and `npm run dev -- play ...` (tools/dev.js).
//
// A script is text, one step per line (or split by ';'). Lines starting with # are notes. Steps:
//   scene <id> [class=ranger level=5 seed=3 ...]   load a Dev lab scene
//   walk <target> [near=1] [sneak] [run]           walk there with the movement keys, around obstacles
//   look <target>                                  put the cursor on it
//   press <action or key> [seconds]                an action from the controls list (interact, jump...) or a key
//   click [left|right] [seconds]                   a mouse button where the cursor is
//   drag <target> <target> [right]                 press a mouse button on one spot and let go on another
//   talk                                           read on until the conversation ends or asks something
//   choose <number or words>                       answer a question, or pick a row of a list
//   loot                                           take everything out of the open container
//   tap <words>                                    click those words on the screen
//   fight [type]                                   walk up to enemies and swing until none are left on this map
//   wait <seconds>                                 let time pass
//   until <condition> [max=60]                     let time pass (reading what is said) until it is true
//   expect <condition>                             fail unless it is true now
//   if <condition>, <step>                         do the step only when it is true now
//   play <name>                                    everything another playthrough does, first
//   upto <moment> <name>                           another playthrough, as far as that moment
//   mark <name>                                    a moment: `to` stops here
//   cheat <js>                                     change the game directly. The report lists every cheat used
// Targets: x,y · me:dx,dy (tiles from you) · quest · exit · stairs · gate · church · door · hidden (people to dig out) · meeting · weapon · chest ·
// enemy · a party member, person, enemy type or container by id or name. Conditions: quest <words> · said <words> · asks <words> · banner <words> · holds <item id> ·
// near <target> · enemies <n> · home · away · free · js <expression>. `not` in front turns one round.

const DEV_DT = 1 / 30; // seconds per step while a script runs
const DEV_WALK_LIMIT = 240; // seconds a single walk may take

// ---------- time that belongs to the script ----------
// While a script runs, clocks, timers and random numbers are its own, so a run is the same every time and a minute of
// play doesn't take a minute. Afterwards the real clock goes on from where the script's clock stopped.
const devReal = {
  now: performance.now.bind(performance),
  setTimeout: window.setTimeout.bind(window),
  clearTimeout: window.clearTimeout.bind(window),
  random: Math.random,
  date: Date.now,
};
const devClock = { ahead: 0, at: 0, inside: false, timers: [], nextId: -1, random: mulberry32(1) };
performance.now = () => (devClock.inside ? devClock.at : devReal.now() + devClock.ahead);

/** Run fn on the script's clock. */
function devInside(fn) {
  if (devClock.inside) return fn();
  devClock.inside = true;
  devClock.at = devReal.now() + devClock.ahead;
  Math.random = devClock.random;
  Date.now = () => 1.7e12 + Math.round(devPlayTime * 1000); // seeds are taken from the date
  window.setTimeout = /** @type {any} */ (
    (f, ms = 0, ...args) => {
      const id = devClock.nextId--;
      devClock.timers.push({ id, at: devClock.at + (Number(ms) || 0), f: () => f(...args) });
      return id;
    }
  );
  window.clearTimeout = /** @type {any} */ (
    id => {
      if (id < 0) devClock.timers = devClock.timers.filter(t => t.id !== id);
      else devReal.clearTimeout(id);
    }
  );
  try {
    return fn();
  } finally {
    devClock.inside = false;
    devClock.ahead = devClock.at - devReal.now();
    Math.random = devReal.random;
    Date.now = devReal.date;
    window.setTimeout = /** @type {any} */ (devReal.setTimeout);
    window.clearTimeout = /** @type {any} */ (devReal.clearTimeout);
  }
}
/** Timers a finished script leaves behind go on in real time. */
function devReleaseTimers() {
  for (const t of devClock.timers.splice(0)) devReal.setTimeout(t.f, Math.max(0, t.at - devClock.at));
}
function devRunTimers() {
  const due = devClock.timers.filter(t => t.at <= devClock.at).sort((a, b) => a.at - b.at);
  devClock.timers = devClock.timers.filter(t => t.at > devClock.at);
  for (const t of due) t.f();
}
/** One step of the game on the script's clock. */
function devTickOnce(dt = DEV_DT) {
  devClock.at += dt * 1000;
  devRunTimers();
  devTick();
  update(dt);
  if (ctrl) syncCamera(); // the cursor's spot in the world follows the camera, which drawing would have moved
}

// ---------- hands on the keyboard and mouse ----------
const DEV_CODES = { ' ': 'Space', '`': 'Backquote', shift: 'ShiftLeft', alt: 'AltLeft', tab: 'Tab', escape: 'Escape' };
const devKeyOf = name => KB[name] || String(name).toLowerCase();
const devHeld = new Set();
function devKey(key, down) {
  if (key.startsWith('mouse')) return devMouse(key === 'mouse2' ? 2 : 0, down);
  const code = DEV_CODES[key] || (/^[a-z]$/.test(key) ? 'Key' + key.toUpperCase() : /^\d$/.test(key) ? 'Digit' + key : key); // prettier-ignore
  if (down) devHeld.add(key);
  else devHeld.delete(key);
  document.body.dispatchEvent(
    new KeyboardEvent(down ? 'keydown' : 'keyup', {
      key,
      code,
      shiftKey: devHeld.has('shift'),
      altKey: devHeld.has('alt'),
      bubbles: true,
      cancelable: true,
    })
  );
}
/** Hold exactly these keys of the walking set. */
function devHoldOnly(want, among) {
  for (const k of among) if (devHeld.has(k) !== want.includes(k)) devKey(k, want.includes(k));
}
function devPoint(sx, sy) {
  const o = { clientX: clamp(sx, 2, VW - 2), clientY: clamp(sy, 2, VH - 2), bubbles: true, cancelable: true };
  cv.dispatchEvent(new MouseEvent('mousemove', o));
}
function devMouse(button, down) {
  const o = { button, clientX: mouse.sx, clientY: mouse.sy, bubbles: true, cancelable: true };
  cv.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', o));
}
/** Let go of everything. */
function devHandsOff() {
  for (const k of [...devHeld]) devKey(k, false);
  if (mouse.l) devMouse(0, false);
  if (keys.mouse2) devMouse(2, false);
}

// ---------- words for places and states ----------
const devSame = (a, b) => String(a || '').toLowerCase().replace(/[_-]/g, ' ') === b; // prettier-ignore
const devNearest = list =>
  list.filter(Boolean).reduce((a, b) => (!a || dist(b, ctrl) < dist(a, ctrl) ? b : a), /** @type {any} */ (null));
function devTiles(...kinds) {
  const out = [];
  for (let i = 0; i < map.length; i++)
    if (kinds.includes(map[i])) out.push({ x: (i % MW) + 0.5, y: Math.floor(i / MW) + 0.5 });
  return out;
}
function devExit() {
  const [x, y, w] = INTERIORS[interior.id].exit;
  return { x: x + (w || 1) / 2, y: y + 0.5 };
}
/** The thing or spot a script means, or null. */
function devTarget(name) {
  const at = /^(-?[\d.]+),(-?[\d.]+)$/.exec(name);
  if (at) return { x: +at[1], y: +at[2] };
  const off = /^me:(-?[\d.]+),(-?[\d.]+)$/.exec(name);
  if (off) return { x: Math.floor(ctrl.x) + 0.5 + +off[1], y: Math.floor(ctrl.y) + 0.5 + +off[2] };
  const n = name.toLowerCase().replace(/[_-]/g, ' ');
  if (n === 'quest') return (trackedQuest() || {}).at || null;
  if (n === 'exit') return (story && story.exitBlock) || devNearest(devTiles(4, 5));
  if (n === 'stairs') return devNearest(devTiles(4, 5));
  if (n === 'gate') return story && story.gate ? { x: story.gate.x, y: story.gate.y + 1 } : null;
  if (n === 'church' && story && depth === 0) return churchDoor();
  if (n === 'door') return interior ? devExit() : story ? devNearest(travelSpots()) : null;
  if (n === 'hidden') return devNearest(stillMissing().map(p => searchSpots[p.id]));
  if (n === 'meeting') {
    // a place at the front where F isn't taken by somebody standing there
    const [x, y] = SEARCH.meetingSpot,
      open = [];
    for (let a = 0; a < 25; a++) open.push({ x: x + ((a % 5) - 2) * 0.8, y: y + (Math.floor(a / 5) - 2) * 0.8 });
    return devNearest(
      open.filter(s => Math.hypot(s.x - x, s.y - y) < 2.2 && canStand(Math.floor(s.x), Math.floor(s.y)) && residents.every(o => o.indoors || dist(o, s) > TALK_RANGE)) // prettier-ignore
    );
  }
  if (n === 'chest' && story && story.mainChest) return { x: story.mainChest.x + 0.5, y: story.mainChest.y + 0.5 };
  if (n === 'weapon') return devNearest((story && story.pedestals) || []);
  if (n === 'enemy') return devNearest(ents.filter(e => e.hp > 0));
  const who = party.concat(depth === 0 && story ? residents : []);
  return (
    who.find(m => m !== ctrl && (devSame(m.storyId, n) || devSame(m.id, n) || devSame(m.name, n) || devSame(m.cid, n))) ||
    devNearest(ents.filter(e => e.hp > 0 && devSame(e.type, n))) ||
    devNearest(props.filter(p => devSame(p.type, n) || devSame(p.id, n)).map(p => ({ ...p, x: p.x + 0.5, y: p.y + 0.5 })))
  ); // prettier-ignore
}
const devHas = (text, words) => String(text || '').toLowerCase().includes(words.toLowerCase()); // prettier-ignore
/** What the open conversation or prompt says and offers. */
function devAsked() {
  const d = dialogue;
  if (!d) return { text: '', options: [] };
  if (d.kind === 'replies') return { text: d.lines[0].text, options: d.options.map(o => o.text) };
  if (d.kind === 'choice') return { text: d.title + ': ' + d.text, options: d.labels || ['YES', 'NO'] };
  if (d.kind === 'talk') return { text: d.lines[d.i].text, options: [] };
  if (d.kind === 'board') return { text: d.title, options: d.rows.map(o => o.title) };
  return { text: d.kind, options: [] };
}
/** @returns {boolean} */
function devIs(cond) {
  const [, word, rest] = /^(\S+)\s*(.*)$/s.exec(cond.trim()) || [];
  switch (word) {
    case 'not':
      return !devIs(rest);
    case 'quest':
      return questList().some(q => devHas(q.title + ' ' + q.goal, rest));
    case 'said':
      return devPlayLog.some(l => l.kind === 'said' && devHas(l.text, rest));
    case 'asks':
      return !!dialogue && dialogue.kind !== 'talk' && devHas([devAsked().text, ...devAsked().options].join(' '), rest);
    case 'banner':
      return devPlayLog.some(l => l.kind === 'banner' && devHas(l.text, rest));
    case 'holds':
      return Object.values(ctrl.eq).includes(rest) || ctrl.inv.some(i => i.id === rest);
    case 'near': {
      const t = devTarget(rest);
      return !!t && dist(t, ctrl) < 3;
    }
    case 'enemies':
      return ents.filter(e => e.hp > 0).length === +rest;
    case 'home':
      return !!story && depth === 0;
    case 'away':
      return !!story && depth > 0;
    case 'free':
      return !dialogue;
    case 'js':
      return !!devJs('return (' + rest + ')');
  }
  throw new Error('unknown condition: ' + cond);
}
/** Game variables are script globals, so code from a script line sees them like the console does. */
const devJs = code => new Function(code)();

// ---------- what happened ----------
/** @type {{ t: number, kind: string, text: string }[]} */
const devPlayLog = [];
let devQuiet = false; // a minute of sounds in a second is only noise
{
  const play = WT_SND.play;
  WT_SND.play = /** @type {any} */ (
    function (...args) {
      return devQuiet ? null : play.apply(this, args);
    }
  );
}
const devSeen = { line: null, banner: '', quest: '', place: '', party: '', foes: 0 };
let devPlayTime = 0; // seconds of play since the script started
function devNote(kind, text) {
  devPlayLog.push({ t: devPlayTime, kind, text });
  if (devPlayLog.length > 400) devPlayLog.shift();
}
const devPlace = () =>
  interior
    ? 'inside ' + interior.id
    : story
      ? depth
        ? story.away || (story.venture ? story.venture.type + ' venture' : 'venture')
        : 'home village'
      : mode + (depth ? ' floor ' + depth : '');
/** Note anything new since the last step: lines, banners, goals, places, hurt and fallen. */
function devWatch() {
  const line = dialogue && dialogue.kind === 'talk' ? dialogue.lines[dialogue.i] : null;
  if (line !== devSeen.line) {
    if (line) devNote('said', dialogueName(line.speaker) + ': ' + line.text);
    devSeen.line = line;
  }
  const b = bannerT > 0 ? bannerS : '';
  if (b !== devSeen.banner && (devSeen.banner = b)) devNote('banner', b);
  const place = devPlace();
  if (place !== devSeen.place) devNote('place', (devSeen.place = place));
  const q = story ? trackedQuest() : null,
    goal = q ? q.title + ': ' + q.goal : '';
  if (goal !== devSeen.quest && (devSeen.quest = goal)) devNote('quest', goal);
  const hurt = party.map(m => m.cid + (m.hp <= 0 ? ' down' : m.hp < m.maxhp / 2 ? ' hurt' : '')).join();
  if (hurt !== devSeen.party) {
    if (/down|hurt/.test(hurt)) devNote('party', hurt);
    devSeen.party = hurt;
  }
  const foes = ents.filter(e => e.hp > 0).length;
  if (foes < devSeen.foes) devNote('killed', devSeen.foes - foes + ', ' + foes + ' left');
  devSeen.foes = foes;
}

// ---------- the steps ----------
const DEV_STEER = [];
for (const v of ['', 'up', 'down']) for (const h of ['', 'left', 'right']) if (v || h) DEV_STEER.push([v, h].filter(Boolean)); // prettier-ignore
/** The movement keys that come closest to going from the controlled member toward (x, y). */
function devSteer(x, y) {
  const want = Math.atan2(y - ctrl.y, x - ctrl.x);
  let best = null,
    bd = Infinity;
  for (const combo of DEV_STEER) {
    const ux = combo.includes('right') ? 1 : combo.includes('left') ? -1 : 0,
      uy = combo.includes('down') ? 1 : combo.includes('up') ? -1 : 0,
      a = Math.atan2(uy / HH - ux / HW, ux / HW + uy / HH),
      d = Math.abs(angDiff(want, a));
    if (d < bd) {
      bd = d;
      best = combo;
    }
  }
  return best.map(devKeyOf);
}
function* devFor(seconds) {
  for (let t = 0; t < seconds - 1e-6; t += DEV_DT) yield;
}
/** Look where you walk, like a player does. */
function devLookAt(o, ahead = 0) {
  const p = toScreenZ(o.x, o.y, o.z || 0);
  if (!ahead) return devPoint(p.x, p.y - 12);
  const me = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0),
    d = Math.hypot(p.x - me.x, p.y - me.y) || 1;
  devPoint(me.x + ((p.x - me.x) / d) * ahead, me.y + ((p.y - me.y) / d) * ahead);
}
/**
 * The way from the controlled member to within `near` of `to`, as tile centres, or null. Sneaking keeps clear of
 * enemies where it can, in front of them most of all.
 */
function devRoute(to, near, sneak) {
  const start = Math.floor(ctrl.y) * MW + Math.floor(ctrl.x),
    foes = sneak ? ents.filter(e => e.hp > 0) : [],
    risk = (x, y) => {
      let r = 0;
      for (const e of foes) {
        const d = Math.hypot(x - e.x, y - e.y);
        if (d > 13) continue;
        const front = Math.abs(angDiff(Math.atan2(y - e.y, x - e.x), e.face)) < 1.2;
        r += front ? (14 - d) * 1.5 : Math.max(0, 5 - d) * 2;
      }
      return r;
    },
    // steps left at the very least
    ahead = (x, y) => {
      const a = Math.abs(x - to.x),
        b = Math.abs(y - to.y);
      return Math.max(0, Math.max(a, b) + 0.414 * Math.min(a, b) - near);
    },
    cost = new Map([[start, 0]]),
    from = new Map(),
    closed = new Set(),
    first = ahead(ctrl.x, ctrl.y),
    buckets = [[start]]; // by quarter steps, which is close enough for a walk
  for (let b = 0; b < buckets.length; b++)
    for (const i of buckets[b] || []) {
      if (closed.has(i)) continue;
      closed.add(i);
      const cx = i % MW,
        cy = Math.floor(i / MW);
      if (Math.hypot(cx + 0.5 - to.x, cy + 0.5 - to.y) <= Math.max(near, 0.75)) {
        const path = [];
        for (let k = i; k !== start; k = from.get(k)) path.push({ x: (k % MW) + 0.5, y: Math.floor(k / MW) + 0.5 });
        return path.reverse();
      }
      for (let k = 0; k < 8; k++) {
        const nx = cx + OX8[k],
          ny = cy + OY8[k],
          j = ny * MW + nx;
        if (closed.has(j) || !canStand(nx, ny) || !flowEdgeOk(cx, cy, nx, ny)) continue;
        if (k > 3 && !(canStand(nx, cy) && canStand(cx, ny))) continue;
        // the way down ends the floor, so it is walked round unless it is where the walk goes
        const stairs = map[j] === 5 && Math.hypot(nx + 0.5 - to.x, ny + 0.5 - to.y) > 1.5 ? 60 : 0;
        const c = cost.get(i) + stairs + (k > 3 ? 1.414 : 1) * (1 + (sneak ? risk(nx + 0.5, ny + 0.5) : 0));
        if (c >= (cost.get(j) ?? Infinity)) continue;
        cost.set(j, c);
        from.set(j, i);
        (buckets[Math.max(b, Math.floor((c + ahead(nx + 0.5, ny + 0.5) - first) * 4))] ||= []).push(j);
      }
    }
  return null;
}
function* devWalk(name, near, how) {
  const moves = ['up', 'down', 'left', 'right'].map(devKeyOf),
    extra = [
      ...(how.includes('sneak') ? [devKeyOf('slide')] : []),
      ...(how.includes('run') ? [devKeyOf('sprint')] : []),
    ];
  const here = map;
  /** @type {{ x: number, y: number, tight?: boolean }[] | null} */
  let path = null;
  let planned = -1,
    goal = null,
    best = Infinity,
    stuck = 0,
    jams = 0;
  try {
    for (let t = 0; t < DEV_WALK_LIMIT; t += DEV_DT) {
      // someone spoke up: hear them out and go on. A question is for the next step.
      if (dialogue) {
        devHoldOnly([], [...moves, ...extra]);
        yield* devTalk();
        if (dialogue) return;
      }
      // a level-up opens the paths by themselves, which stops the game: close it as a player would
      if (treeOpen()) {
        devHoldOnly([], [...moves, ...extra]);
        yield* devPress('skills', 0.05);
      }
      if (map !== here) return; // through a door, down the stairs
      const to = devTarget(name);
      if (!to && how.includes('fight')) return;
      if (!to) throw new Error('nothing called "' + name + '" here');
      if (dist(to, ctrl) <= near) return;
      if (name === 'quest' && goal && dist(to, goal) > 2) return; // got there, and the quest moved on
      const jammed = stuck > 0.6;
      if (jammed && ++jams > 2) {
        // backing out of a corner
        const a = Math.random() * 6.283;
        devHoldOnly(devSteer(ctrl.x + Math.cos(a), ctrl.y + Math.sin(a)), [...moves, ...extra]);
        yield* devFor(0.4);
        jams = 0;
      }
      if (!path || (how.includes('sneak') && t - planned > 1.5) || dist(to, goal) > 1 || jammed) {
        path = devRoute(to, near, how.includes('sneak'));
        planned = t;
        goal = { x: to.x, y: to.y };
        best = Infinity;
        stuck = 0;
        // caught on a corner: back to the middle of the tile first
        if (path && jammed) path.unshift({ x: Math.floor(ctrl.x) + 0.5, y: Math.floor(ctrl.y) + 0.5, tight: true });
        if (!path) throw new Error('no way to walk to ' + name + ' at ' + to.x.toFixed(1) + ',' + to.y.toFixed(1));
      }
      while (path.length > 1 && dist(path[0], ctrl) < (path[0].tight ? 0.15 : 0.45)) path.shift();
      const next = path[0] && dist(path[0], ctrl) > 0.2 ? path[0] : to;
      const left = path.length * 2 + dist(next, ctrl);
      stuck = left < best - 0.02 ? 0 : stuck + DEV_DT;
      best = Math.min(best, left);
      devLookAt(next, 160);
      devHoldOnly([...devSteer(next.x, next.y), ...extra], [...moves, ...extra]);
      yield;
    }
    throw new Error('still not at ' + name + ' after ' + DEV_WALK_LIMIT + ' s of walking');
  } finally {
    devHoldOnly([], [...moves, ...extra]);
  }
}
function* devPress(name, seconds) {
  const k = devKeyOf(name);
  devKey(k, true);
  yield* devFor(Math.max(DEV_DT, seconds));
  devKey(k, false);
  yield;
}
/** Read a conversation to its end, or to a question. */
function* devTalk() {
  for (let i = 0; i < 400 && dialogue && (dialogue.kind === 'talk' || dialogue.kind === 'practice'); i++) {
    if (dialogue.kind === 'talk') yield* devPress('interact', 0);
    else yield;
  }
}
function* devChoose(what) {
  const { options, text } = devAsked();
  if (!options.length) throw new Error('nobody is asking anything' + (text ? ' (' + text + ')' : ''));
  const n = /^\d+$/.test(what) ? +what - 1 : options.findIndex(o => devHas(o, what));
  if (!options[n]) throw new Error('no answer "' + what + '" among: ' + options.join(' | '));
  devNote('chose', options[n]);
  if (dialogue.kind === 'replies') yield* devPress(String(n + 1), 0);
  else if (dialogue.kind === 'board') {
    while (dialogue.sel !== n) yield* devPress('down', 0);
    yield* devPress('interact', 0);
  } else yield* devPress(n ? 'n' : 'y', 0);
}
/** Right-click everything out of the open container and close it. */
function* devLoot() {
  if (!openProp) throw new Error('no container is open');
  for (let tries = openProp.inv.length; tries > 0 && openProp && openProp.inv.length; tries--) {
    const P = propLayout(invLayout()),
      it = openProp.inv[0],
      had = openProp.inv.length;
    devPoint(P.gx + (it.x + 0.5) * CELL, P.gy + (it.y + 0.5) * CELL);
    devMouse(2, true);
    yield;
    devMouse(2, false);
    if (openProp && openProp.inv.length === had) break; // the pack is full
    devNote('took', IT[it.id].name);
  }
  yield* devPress('interact', 0);
}
function* devTap(words) {
  const at = devScreenWords().find(o => devHas(o.text, words));
  if (!at) throw new Error('"' + words + '" is not on the screen');
  devPoint(at.x, at.y - 4);
  yield;
  devMouse(0, true);
  yield;
  devMouse(0, false);
  yield;
}
function* devFight(type) {
  const here = map;
  for (let t = 0; t < 240;) {
    if (map !== here) return; // the chase led onto the stairs
    const foe = devTarget(type || 'enemy');
    if (!foe || dialogue) return;
    const reach = weapon(ctrl).range ? 6 : 1.3;
    if (dist(foe, ctrl) > reach) {
      const from = devPlayTime;
      yield* devWalk(type || 'enemy', reach, ['fight']);
      t += Math.max(DEV_DT, devPlayTime - from);
      continue;
    }
    devLookAt(foe);
    devMouse(0, true);
    yield* devFor(0.1);
    devMouse(0, false);
    yield* devFor(0.35);
    t += 0.45;
  }
  throw new Error('still fighting after 4 minutes');
}
/** "a b near=2 run" -> { words: ['a', 'b'], opts: { near: '2' } } */
function devWords(text) {
  const words = [],
    opts = /** @type {Record<string, string>} */ ({});
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const m = /^([a-z]+)=(.+)$/.exec(w);
    if (m) opts[m[1]] = m[2];
    else words.push(w);
  }
  return { words, opts };
}
const devPlayInfo = { name: '', step: '', cheats: /** @type {string[]} */ ([]), marks: /** @type {string[]} */ ([]) };
/** Do one line of a script. */
function* devDoLine(line) {
  const [, verb, rest] = /^(\S+)\s*(.*)$/s.exec(line);
  const { words, opts } = devWords(rest);
  switch (verb) {
    case 'scene': {
      const o = devOptsFromURL(new URLSearchParams(Object.entries(opts)));
      return void devLoad(words[0], o);
    }
    case 'walk': {
      const how = words.filter(w => w === 'sneak' || w === 'run');
      return yield* devWalk(words.filter(w => !how.includes(w)).join(' '), +opts.near || 1, how);
    }
    case 'look': {
      const t = devTarget(rest);
      if (!t) throw new Error('nothing called "' + rest + '" here');
      devLookAt(t);
      return yield* devFor(0.4);
    }
    case 'press':
      return yield* devPress(words[0], +words[1] || 0);
    case 'click': {
      const b = words[0] === 'right' ? 2 : 0;
      devMouse(b, true);
      yield* devFor(Math.max(DEV_DT, +words.at(-1) || 0));
      devMouse(b, false);
      return yield;
    }
    case 'drag': {
      const b = words[2] === 'right' ? 2 : 0,
        [from, to] = words.slice(0, 2).map(devTarget);
      if (!from || !to) throw new Error('drag needs two places');
      for (const t of [from, to]) {
        const p = toScreenZ(t.x, t.y, surfaceZAt(t.x, t.y));
        devPoint(p.x, p.y);
        yield* devFor(0.1);
        devMouse(b, t === from);
        yield* devFor(0.1);
      }
      return yield;
    }
    case 'talk':
      return yield* devTalk();
    case 'choose':
      return yield* devChoose(rest);
    case 'loot':
      return yield* devLoot();
    case 'tap':
      return yield* devTap(rest);
    case 'fight':
      return yield* devFight(rest);
    case 'wait':
      return yield* devFor(+rest);
    case 'until': {
      const cond = rest.replace(/\s+max=[\d.]+$/, ''),
        max = +opts.max || 60;
      for (let t = 0; t < max; t += DEV_DT) {
        if (devIs(cond)) return;
        if (dialogue && dialogue.kind === 'talk') yield* devPress('interact', 0);
        else yield;
      }
      throw new Error('waited ' + max + ' s for: ' + cond);
    }
    case 'if': {
      const [, cond, then] = /^(.+?), (.+)$/s.exec(rest);
      if (devIs(cond)) yield* devDoLine(then);
      return;
    }
    case 'expect':
      if (!devIs(rest)) throw new Error('expected: ' + rest);
      return;
    case 'mark':
      devPlayInfo.marks.push(rest);
      return devNote('mark', rest);
    case 'cheat':
      devPlayInfo.cheats.push(rest);
      return void devJs(rest);
  }
  throw new Error('unknown step: ' + line);
}
const DEV_VERBS =
  'scene|walk|look|press|click|drag|talk|choose|loot|tap|fight|wait|until|expect|if|play|upto|mark|cheat';
/** `;` splits steps too, where another step follows it (so js keeps its own). */
const devLines = text =>
  String(text)
    .split(new RegExp('\\n|;\\s*(?=(?:' + DEV_VERBS + ')\\b)|;\\s*$'))
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));
/** The whole script as a generator that yields once per step of the game. Stops after `mark <to>`. */
function* devScript(text, to = '') {
  Object.assign(devPlayInfo, { step: '', cheats: [], marks: [] });
  Object.assign(devSeen, { line: null, banner: '', quest: '', place: '', party: '', foes: 0 });
  devPlayLog.length = 0;
  devPlayTime = 0;
  if (!(yield* devDoLines(text, to)) && to) throw new Error('no moment called ' + to);
}
/** Do the lines in order. True when it stopped at the moment asked for. */
function* devDoLines(text, to) {
  for (const line of devLines(text)) {
    devPlayInfo.step = line;
    if (line.startsWith('upto ')) {
      const [, moment, play] = line.split(' ');
      yield* devDoLines(devPlayScript(play), moment);
    } else if (line.startsWith('play ')) {
      if (yield* devDoLines(devPlayScript(line.slice(5)), to)) return true;
    } else yield* devDoLine(line);
    if (to && line === 'mark ' + to) return true;
  }
  return false;
}
function devAdvance(run) {
  const { done } = run.next();
  if (done) return false;
  devPlayTime += DEV_DT;
  devTickOnce();
  if (party && ctrl) devWatch();
  return true;
}
const devFail = err => (devPlayLog.push({ t: devPlayTime, kind: 'FAILED', text: String(err.message || err) }), false);
function devPlayScript(name) {
  const p = DEV_PLAYS[name];
  if (!p) throw new Error('no playthrough called ' + name + '. There is: ' + Object.keys(DEV_PLAYS).join(', '));
  return p.script;
}
/** Play a script (a name from DEV_PLAYS or the text itself) at once. Returns true when every step worked. */
function devPlay(script, to = '') {
  if (WT_EDITION === 'public') return false;
  const known = DEV_PLAYS[script];
  devPlayInfo.name = known ? script : 'script';
  const run = devScript(known ? known.script : script, to),
    held = loopPaused;
  loopPaused = true;
  devClock.random = mulberry32(1);
  devQuiet = true;
  try {
    return devInside(() => {
      while (devAdvance(run));
      return true;
    });
  } catch (err) {
    return devFail(err);
  } finally {
    devHandsOff();
    devReleaseTimers();
    devQuiet = false;
    loopPaused = held;
  }
}
/** The script running a little per frame, so the page stays alive: the panel's Jump, Watch and Run, and links. */
let devRunning = /** @type {{ run: Generator, watch: boolean, then: (ok: boolean) => void, at: number } | null} */ (
  null
);
function devStartPlay(script, to = '', watch = false, then = (/** @type {boolean} */ _ok) => {}) {
  if (WT_EDITION === 'public') return;
  devStopPlay();
  const known = DEV_PLAYS[script];
  devPlayInfo.name = known ? script : 'script';
  devClock.random = mulberry32(1);
  loopPaused = true;
  devRunning = { run: devScript(known ? known.script : script, to), watch, then, at: devReal.now() };
  requestAnimationFrame(devPlayFrame);
}
/** Stop a running script and hand the game back to whoever is at the keyboard. */
function devStopPlay(ok = false) {
  if (!devRunning) return;
  const { then } = devRunning;
  devRunning = null;
  devHandsOff();
  devReleaseTimers();
  devQuiet = false;
  loopPaused = false;
  then(ok);
}
function devPlayFrame() {
  const r = devRunning;
  if (!r) return;
  const from = devReal.now();
  let more = true;
  devQuiet = !r.watch;
  try {
    devInside(() => {
      if (!r.watch) while (more && devReal.now() - from < 14) more = devAdvance(r.run);
      else for (; more && r.at < from; r.at += DEV_DT * 1000) more = devAdvance(r.run);
      if (r.watch) {
        r.at = Math.max(r.at, from - 100); // after a slow frame, don't race to catch up
        devDraw();
      }
    });
  } catch (err) {
    devFail(err);
    return devStopPlay(false);
  }
  if (!more) return devStopPlay(true);
  requestAnimationFrame(devPlayFrame);
}
/** Go to a moment, or watch the way there. */
function devGoTo(moment, watch = false, then = undefined) {
  if (WT_EDITION === 'public') return void (then && then(false));
  const m = devMoments().find(q => q.moment === moment);
  if (!m) throw new Error('no moment called ' + moment);
  devStartPlay(m.play, moment, watch, ok => {
    if (devScene) devScene.moment = ok ? moment : '';
    if (then) then(ok);
  });
}
/** Go to a moment at once, then on with more steps. For scripts; the page stands still meanwhile. */
function devGoNow(moment, more = '') {
  const m = devMoments().find(q => q.moment === moment);
  if (!m) throw new Error('no moment called ' + moment + '. There is: ' + devMoments().map(q => q.moment).join(', ')); // prettier-ignore
  return devPlay('upto ' + moment + ' ' + m.play + '\n' + more);
}
/** Every moment that can be jumped to. */
const devMoments = () =>
  Object.entries(DEV_PLAYS).flatMap(([play, p]) =>
    devLines(p.script)
      .filter(l => l.startsWith('mark '))
      .map(l => ({ play, moment: l.slice(5), label: p.label }))
  );

// ---------- the report ----------
const DEV_WAYS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']; // on the map, x to the east and y to the south
const devWay = o =>
  Math.round(dist(o, ctrl)) + ' tiles ' + DEV_WAYS[(Math.round(Math.atan2(o.y - ctrl.y, o.x - ctrl.x) / (Math.PI / 4)) + 8) % 8]; // prettier-ignore
const devClockText = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
/** Every piece of text on the screen right now, and where it starts. */
function devScreenWords() {
  const got = [],
    P = CanvasRenderingContext2D.prototype,
    draw = P.fillText;
  P.fillText = function (text, x, y, ...max) {
    const t = this.getTransform();
    if (this === ctx || this === worldCtx || this === uiCtx)
      got.push({
        x: (t.a * x + t.c * y + t.e) / (this === uiCtx ? uiRes : renderScale),
        y: (t.b * x + t.d * y + t.f) / (this === uiCtx ? uiRes : renderScale),
        text: String(text).trim(),
      });
    return draw.call(this, text, x, y, ...max);
  };
  try {
    render();
  } finally {
    P.fillText = draw;
  }
  return got.filter(o => o.text);
}
/** The same as rows, top to bottom. */
function devScreenText() {
  const rows = [];
  for (const o of devScreenWords().sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find(r => Math.abs(r.y - o.y) < 6);
    if (row) row.items.push(o);
    else rows.push({ y: o.y, items: [o] });
  }
  return rows.map(r => r.items.sort((a, b) => a.x - b.x).map(o => o.text).join(' | ')); // prettier-ignore
}
/** The run in a few lines of text. `log`: how many of the latest events to list. */
function devReport({ log = 12, screen = false } = {}) {
  const out = [],
    m = ctrl,
    who = o =>
      `${o.name || o.c.name} (${o.classless ? 'no class' : o.cid} ${o.level}) ${Math.round(o.hp)}/${o.maxhp} hp`;
  out.push(
    `${devPlace()} · ${isNight() ? 'night' : 'day'}, ${weather.type} · ${state}` +
      (devPlayTime ? ` · ${devClockText(devPlayTime)} played` : '')
  );
  out.push(`you: ${who(m)} at ${m.x.toFixed(1)},${m.y.toFixed(1)}, holding ${(IT[m.eq[m.hand]] || {}).name || m.hand}`);
  const others = party.filter(o => o !== m);
  if (others.length) out.push('with: ' + others.map(o => who(o) + ', ' + devWay(o)).join(' · '));
  const q = story ? trackedQuest() : null;
  if (q) out.push(`quest: ${q.title}: ${q.goal}` + (q.at ? ` (${devWay(q.at)})` : ''));
  if (dialogue) {
    const a = devAsked(),
      line = dialogue.kind === 'talk' ? dialogueName(dialogue.lines[dialogue.i].speaker) + ': ' : '';
    out.push(`open: ${dialogue.kind}: ${line}${a.text}` + a.options.map((o, i) => `\n  ${i + 1}. ${o}`).join(''));
  }
  const foes = {};
  for (const e of ents) if (e.hp > 0) (foes[e.type] = foes[e.type] || []).push(e);
  const kinds = Object.entries(foes).map(([type, list]) => {
    const alert = list.filter(e => e.aggro).length;
    return `${list.length} ${type}${alert ? ' (' + alert + ' after you)' : ''}, nearest ${devWay(devNearest(list))}`;
  });
  if (kinds.length) out.push('enemies: ' + kinds.join(' · '));
  const prompts = devScreenText();
  if (screen) out.push('on screen:', ...prompts.map(t => '  ' + t));
  else {
    const hints = prompts.flatMap(r => r.split(' | ')).filter(t => /^(HOLD )?\[/.test(t));
    if (hints.length) out.push('prompts: ' + hints.join(' · '));
  }
  if (devLog.hits) out.push(`damage: ${devLog.total} in ${devLog.hits} hits`);
  if (devPlayInfo.cheats.length) out.push('cheats used: ' + devPlayInfo.cheats.join(' · '));
  const errors = perf.problems.filter(p => p.level === 'error');
  if (errors.length) out.push('errors: ' + errors.map(p => p.msg).join(' · '));
  const last = devPlayLog.slice(-log);
  if (last.length) out.push('log:', ...last.map(l => `  ${devClockText(l.t)} ${l.kind}: ${l.text}`));
  if (devPlayLog.some(l => l.kind === 'FAILED')) out.push('stopped at: ' + devPlayInfo.step);
  return out.join('\n');
}
