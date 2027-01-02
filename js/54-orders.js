// Orders for companions: right click a teammate (or their card, top left) for a list of what they can do, RimWorld style.
//
// Three kinds of order, each on the member:
// - `m.task`: something to do once ("Heal me"). It runs until it is done, then they go back to what they were doing.
// - `m.rts`: standing orders, saved with them. `post` where they stand, `dist` how close they fight, `fire` whom they
//   fight, `target` which of them first, `allowed` what they do on their own (a flag that is missing counts as on, see `allows`).
// - `m.holdAt`: the spot they were told to hold on this map.
// The rows of the list come from `orderRows`: a new order for a class is one more row there.

const ORD = {
  tap: 0.25, // seconds: a longer right press is a guard or an aim
  row: 26,
  head: 24,
  title: 40,
  col: 250,
  point: 4.5, // tiles ahead of you when taking point
  guard: 5, // tiles from you within which a bodyguard fights
  near: 3.5, // tiles from them or you that count as close for "only what comes close"
  farHit: 9, // tiles from which a target they were given is close enough to fight
};
/** The open list: { m, x, y, pick }. `pick` is the order waiting for a click in the world. */
let orderMenu = /** @type {any} */ (null);
/** The right press that may turn into the list when it is let go: { m, at, x, y }. */
let orderPress = /** @type {any} */ (null);
/** The party cards on screen, for right clicks: { m, x, y, w, h }. */
let rosterCards = /** @type {any[]} */ ([]);

// ---------- what they are allowed ----------
/** Whether m may do `flag` on their own. Healing follows the older `clerical` flag until set. */
function allows(m, flag) {
  const a = (m.rts && m.rts.allowed) || {};
  return a[flag] ?? (flag === 'heal' ? a.clerical : undefined) ?? true;
}
const postOf = m => (m.rts && m.rts.post) || 'follow';
/** Told to hold a spot. While you are down with nobody to steer, everyone comes to you. */
const holding = m => !!(m.ai && m.holdAt && !spectating());
const focusOf = m => (m.ai && m.task && m.task.type === 'focus' && m.task.foe.hp > 0 ? m.task.foe : null);
/** Whether a companion's orders let them fight e. */
function mayFight(m, e) {
  const fire = (m.rts && m.rts.fire) || 'free';
  if (fire === 'hold') return false;
  const own = dist(e, m),
    yours = ctrl ? dist(e, ctrl) : own;
  if (fire === 'near' && own > ORD.near && yours > ORD.near) return false;
  return !(postOf(m) === 'guard' && !holding(m) && yours > ORD.guard && own > 2.5);
}
/** Where m walks when nothing is going on, from their post, or null for the usual formation. */
function postSpot(m, side) {
  const post = postOf(m);
  if (post === 'guard') {
    const a = ctrl.face + (Math.PI / 2) * side;
    return { x: ctrl.x + Math.cos(a), y: ctrl.y + Math.sin(a) };
  }
  if (post !== 'point') return null;
  // ahead of the way you walk, as far as there is room
  const a = (ctrl.heading ?? ctrl.face) + 0.22 * side;
  for (const far of [ORD.point, 3, 1.8]) {
    const x = ctrl.x + Math.cos(a) * far,
      y = ctrl.y + Math.sin(a) * far;
    if (los(ctrl.x, ctrl.y, x, y) && canStand(Math.floor(x), Math.floor(y))) return { x, y };
  }
  return null;
}
function clearOrders(m) {
  endTask(m);
  m.holdAt = null;
}

// ---------- walking ----------
/** Walk m to within `reach` of p, by a path when there is no straight way. True once there. */
function orderWalk(m, p, sp, dt, reach) {
  const d = Math.hypot(p.x - m.x, p.y - m.y),
    sees = los(m.x, m.y, p.x, p.y);
  if (d <= reach && (sees || d < 0.3)) return true;
  let to = p;
  if (!sees || Math.abs((p.z ?? groundZ(m)) - (m.z || 0)) > 0.55) {
    const goal = Math.floor(p.y) * MW + Math.floor(p.x);
    if (!m.way || time >= m.way.until || (m.way.goal !== goal && time >= m.way.since + 0.4)) {
      const path = findPath(m.x, m.y, p.x, p.y, (x, y) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 1);
      m.way = { goal, path, at: 0, since: time, until: time + 2 };
    }
    const W = m.way;
    if (!W.path) return false;
    while (W.at < W.path.length && Math.hypot(W.path[W.at].x - m.x, W.path[W.at].y - m.y) < 0.35) W.at++;
    to = W.path[W.at] || p;
  } else m.way = null;
  const l = Math.hypot(to.x - m.x, to.y - m.y) || 1,
    step = Math.min(l, sp * dt);
  m.face = Math.atan2(to.y - m.y, to.x - m.x);
  moveBody(m, ((to.x - m.x) / l) * step, ((to.y - m.y) / l) * step);
  return false;
}

// ---------- tasks ----------
const nameFor = p => (p === ctrl ? 'you' : p.name || p.c.name);
/** What m is busy with, in a few words. */
function taskText(m) {
  const T = m.task;
  if (T.type === 'heal') return (T.dry ? 'Waiting for mana to heal ' : 'Healing ') + nameFor(T.who);
  if (T.type === 'pray') return 'Praying';
  if (T.type === 'focus') return 'Attacking ' + (T.foe.b.name || 'target');
  if (T.type === 'revive') return 'Getting ' + nameFor(T.d.m) + ' up';
  if (T.type === 'song') return 'Playing the ' + D.bard.instruments[T.id].name.toLowerCase();
  return 'Fetching the turret';
}
function giveTask(m, task) {
  endTask(m);
  m.order = null; // an order from village command mode gives way
  m.task = task;
  say(m, taskText(m), '#f0ede4', 1.2);
}
function endTask(m, word = '') {
  if (!m.task) return;
  if (m.task.type === 'song') stopPlaying(m);
  if (m.task.type === 'pray') stopPrayer(m);
  m.task = m.way = null;
  m.reviving = null;
  if (word) say(m, word, '#7ee07e', 1);
}
/** One frame of m's task. True when it took the frame; false leaves them to fight and follow as usual. */
function runTask(m, sp, dt) {
  const T = m.task;
  if (!T) return false;
  const busy = () => {
    m.blocking = false;
    return true;
  };
  if (T.type === 'heal') {
    const p = T.who;
    if (p.hp <= 0 || !party.includes(p)) return (endTask(m), false);
    if (p.hp >= p.maxhp - 0.01) return (endTask(m, 'All healed'), false);
    // out of mana: carry on as usual until there is enough for a few seconds of it
    const cost = healCost(m);
    if (T.dry ? m.mana < cost * 4 : m.mana < cost * 0.2) return !(T.dry = true);
    T.dry = false;
    if (p !== m && !orderWalk(m, p, sp, dt, healReach(m) * 0.8)) return busy();
    if (p !== m) m.face = Math.atan2(p.y - m.y, p.x - m.x);
    healTick(m, p, dt);
    return busy();
  }
  if (T.type === 'pray') {
    if (m.pray) return busy();
    if (T.begun) return (endTask(m), false);
    if (!orderWalk(m, ctrl, sp, dt, 1.2)) return busy();
    m.prayers = T.list.slice();
    T.begun = true;
    const why = startPrayer(m);
    if (why) return (endTask(m, why), false);
    return busy();
  }
  if (T.type === 'focus') {
    const e = T.foe;
    if (e.hp <= 0 || !ents.includes(e)) return (endTask(m), false);
    // in reach the usual fighting takes over, with this enemy as the only one (nearestFoe)
    const reach = Math.max((weapon(m).range || 0) * 0.9, ORD.farHit);
    if (holding(m) || (dist(e, m) <= reach && los(m.x, m.y, e.x, e.y))) return false;
    orderWalk(m, e, sp, dt, 1);
    return busy();
  }
  if (T.type === 'revive') {
    if (!downed.includes(T.d)) return (endTask(m), false);
    m.reviving = orderWalk(m, T.d.m, sp, dt, DOWN.reach * 0.7) ? T.d : null;
    return busy();
  }
  if (T.type === 'song') {
    if (!m.playing) {
      if (T.begun) return (endTask(m), false);
      m.instrument = T.id;
      startPlaying(m, true);
      if (!m.playing) return false;
      T.begun = true;
    }
    m.playing.keep = true;
    orderWalk(m, ctrl, sp, dt, tuneRange(m) * 0.5);
    return busy();
  }
  const f = fieldPieceOf(m);
  if (!f) return (endTask(m), false);
  if (orderWalk(m, f, sp, dt, WORKS.reach * 0.9)) {
    takeFieldPiece(m);
    endTask(m);
  }
  return busy();
}

// ---------- the list ----------
const orderFoeSeen = e => e.hp > 0 && vis[Math.floor(e.y) * MW + Math.floor(e.x)];
/** Companions who take your orders: never someone another player steers. */
const orderable = m => !!m && m !== ctrl && m.ai && !m.netRemote && m.hp > 0 && party.includes(m);
const POST_TEXT = { follow: 'Follow me', point: 'Take point', guard: 'Stay at my side', hold: 'Hold here' };
const FIRE_TEXT = { free: 'Any enemy', near: 'Only close ones', hold: 'Nobody' };
const TARGET_TEXT = { threat: 'Biggest threat', near: 'Closest', strong: 'Highest HP', weak: 'Lowest HP' };
const DIST_TEXT = { close: 'Up close', mid: 'A step back', far: 'From afar' };
const ABILITY_ORDER = {
  shoulderCharge: 'Charge the nearest enemy',
  throwingAxe: 'Throw your axe',
  markTarget: 'Mark the toughest enemy',
  swivelGun: 'Set up a swivel gun here',
  glyphTurret: 'Set up a turret here',
  quickBarricade: 'Put up a barricade here',
};
/**
 * Everything m can be told, by group: `where`, `now`, `fight` and `own`.
 * id: the same order on anyone; off: why not right now; on: a choice in force; value: what a setting is at;
 * run(v): give it (v: the value to take, so one click can set everybody the same).
 * @returns {{ id: string, group: string, label: string, off?: string, on?: boolean, value?: any, next?: any, text?: string, pick?: string, run: (v?: any) => void }[]}
 */
function orderRows(m) {
  const rows = [],
    add = (group, id, label, run, more = {}) => rows.push({ id, group, label, run, ...more }),
    A = m.rts.allowed;

  for (const post of ['follow', 'point', 'guard', 'hold'])
    add(
      'where',
      post,
      POST_TEXT[post],
      () => {
        endTask(m);
        m.order = null;
        m.held = false;
        m.holdAt = post === 'hold' ? { x: m.x, y: m.y, z: m.z || 0 } : null;
        if (post !== 'hold') m.rts.post = post;
        say(m, POST_TEXT[post], '#f0ede4', 1);
      },
      { on: post === 'hold' ? !!m.holdAt : !m.holdAt && postOf(m) === post }
    );
  add('where', 'go', 'Go and hold a spot…', () => {}, { pick: 'spot' });

  if (m.task) add('now', 'stop', 'Stop: ' + taskText(m).toLowerCase(), () => endTask(m));
  if (m.c.clerical) {
    const heal = p => () => giveTask(m, { type: 'heal', who: p, dry: false }),
      whole = p => p.hp >= p.maxhp,
      no = spellKnown(m, 'heal') ? '' : 'not learned';
    add('now', 'healMe', 'Heal me', heal(ctrl), { off: no || (whole(ctrl) ? 'unhurt' : '') });
    const worst = party
      .filter(p => p !== ctrl && p.hp > 0 && !whole(p))
      .sort((a, b) => triageBurden(b) - triageBurden(a))[0];
    if (worst)
      add('now', 'healWorst', worst === m ? 'Heal yourself' : 'Heal ' + nameFor(worst), heal(worst), { off: no });
  }
  if (m.c.rite === 'cleric')
    add('now', 'barrier', 'Raise a barrier in front of me', () => orderBarrier(m), {
      off: barrierBlocked(m).toLowerCase(),
    });
  if (m.c.rite === 'nun')
    for (const [id, label, list] of /** @type {[string, string, string[]][]} */ ([
      ['prayRestore', 'Pray: health and stamina', ['restore_health', 'restore_stamina']],
      ['prayShield', 'Pray: Divine Shield', ['divine_shield']],
      ['prayStrength', 'Pray: more health and stamina', ['bless_health', 'bless_stamina']],
    ]))
      add('now', id, label, () => giveTask(m, { type: 'pray', list, begun: false }), {
        off: m.pray ? 'praying' : m.mana < prayerMana(m, list) ? 'low mana' : '',
      });
  const seenFoe = ents.some(orderFoeSeen);
  add('now', 'attack', 'Attack a target…', () => {}, { pick: 'foe', off: seenFoe ? '' : 'none in sight' });
  for (const id of classAbilities(m)) {
    const cd = (m.abilityCd && m.abilityCd[id]) || 0,
      aimed = id === 'shoulderCharge' || id === 'throwingAxe' || id === 'markTarget';
    const abLabel =
      id === 'markTarget' && typeof rangerUsesArrowRain === 'function' && rangerUsesArrowRain(m)
        ? 'Mark ground for Arrow Rain'
        : ABILITY_ORDER[id];
    add('now', id, abLabel, () => orderAbility(m, id), {
      off: cd > 0 ? Math.ceil(cd) + 's' : aimed && !seenFoe ? 'none in sight' : '',
    });
  }
  if (fieldPieceOf(m) && fieldPieceOf(m).kind === 'turret')
    add('now', 'fold', 'Pick up the turret', () => giveTask(m, { type: 'fold' }));
  if (isBard(m))
    for (const id of INSTRUMENTS)
      if (D.bard.instruments[id].kind === 'song')
        add('now', 'song_' + id, 'Play the ' + D.bard.instruments[id].name.toLowerCase(), () =>
          giveTask(m, { type: 'song', id, begun: false })
        );
  for (const d of downed)
    add('now', 'revive_' + (d.m.storyId || downed.indexOf(d)), 'Get ' + nameFor(d.m) + ' up', () =>
      giveTask(m, { type: 'revive', d })
    );
  if (m.hp < m.maxhp) {
    const id = HEALS.find(h => m.inv.some(e => e.id === h));
    if (id) add('now', 'useHeal', 'Use a ' + IT[id].name.toLowerCase(), () => quickUse(m, id));
  }
  if (canControl(m) && !MP.running) add('now', 'control', 'Let me take over', () => switchControl(m));

  /** A setting that steps through its choices. */
  const cycle = (id, label, texts, now) => {
    const all = Object.keys(texts);
    add('fight', id, label, v => (m.rts[id] = v), {
      value: now,
      next: all[(all.indexOf(now) + 1) % all.length],
      text: texts[now],
    });
  };
  cycle('fire', 'Fight', FIRE_TEXT, m.rts.fire || 'free');
  cycle('target', 'Target', TARGET_TEXT, targetOf(m));
  cycle('dist', 'Stand', DIST_TEXT, m.rts.dist);
  /** A switch for something they do on their own. */
  const own = (flag, label) =>
    add('own', flag, label, v => (A[flag] = v), { value: allows(m, flag), next: !allows(m, flag) });
  const musket = weapon(m).shape === 'musket' || m.subclass === 'musketeer' || isMageMusketeer(m),
    shoots = [m.eq.weapon, m.eq.secondary].some(id => id && IT[id].range);
  if (m.c.clerical) {
    // an older save's single order against all of it
    if (A.clerical === false) Object.assign(A, { heal: false, clerical: true });
    own('heal', 'Heal allies');
  }
  if (m.c.rite === 'cleric') {
    own('divinity', 'Use ' + SP.melee_divinity.name);
    own('barrier', 'Raise barriers');
  }
  if (m.c.rite === 'nun') own('prayers', 'Pray when it is quiet');
  if (isBard(m)) own('music', 'Play music');
  if (m.c.spells || m.c.glyphs) own('magic', m.c.spells ? 'Cast attack spells' : 'Cast glyphs');
  if (shoots) own('ranged', 'Shoot');
  if (isMageMusketeer(m)) own('runes', 'Inscribe runes');
  own('melee', musket ? 'Bayonet charges' : 'Fight hand to hand');
  for (const id of classAbilities(m)) own(id, 'Use ' + ABILITY_NAME[id]);
  if (canBuild() && memberCanBuild(m)) own('build', 'Build and repair');
  own('items', 'Use potions and bandages');
  return rows;
}
/** A barrier two tiles ahead of you, across the way you look, or the way the nearest enemy comes. */
function orderBarrier(m) {
  const e = nearestFoe(ctrl, 9),
    a = e ? Math.atan2(e.y - ctrl.y, e.x - ctrl.x) : ctrl.face,
    d = e ? Math.min(2, dist(e, ctrl) * 0.5) : 2,
    why = raiseAcross(m, ctrl.x + Math.cos(a) * d, ctrl.y + Math.sin(a) * d, SP.divine_barrier.segments);
  say(m, why || SP.divine_barrier.name + '!', why ? '#8c8578' : '#f0ede4', 1);
}
/** Use a class ability because you said so. */
function orderAbility(m, id) {
  const near = ents.filter(e => orderFoeSeen(e) && los(m.x, m.y, e.x, e.y)).sort((a, b) => dist(a, m) - dist(b, m))[0];
  m.order = null;
  if (id === 'shoulderCharge' || id === 'throwingAxe') {
    if (!near) return say(m, 'No clear way', '#8c8578', 1);
    m.face = Math.atan2(near.y - m.y, near.x - m.x);
    m.gazeAt = { x: near.x, y: near.y };
  } else if (id !== 'markTarget') m.face = near ? Math.atan2(near.y - m.y, near.x - m.x) : ctrl.face;
  if (useClassAbility(m, id)) say(m, ABILITY_NAME[id] + '!', '#f0ede4', 0.9);
  else say(m, id === 'markTarget' ? 'No target' : id === 'throwingAxe' ? 'Axe required' : 'No room', '#8c8578', 1);
}

function openOrders(m, x = mouse.sx, y = mouse.sy) {
  orderPress = null;
  if (!orderable(m)) return;
  if (MP.role === 'guest') return say(ctrl, 'Only the host gives orders', '#8c8578', 1.2);
  aiming = false;
  mouse.l = false;
  radial = null;
  ctrl.aimTime = null;
  orderMenu = { m, x, y, pick: '' };
}
function closeOrders() {
  orderMenu = orderPress = null;
}
/** Once a frame: the list goes away with the person it is about. */
function tickOrders() {
  if (orderMenu && (!orderable(orderMenu.m) || ctrl.hp <= 0)) closeOrders();
}
/** Where everything in the list is drawn. */
function orderLayout() {
  const { m } = orderMenu,
    rows = orderRows(m),
    heads = { where: 'WHERE', now: 'DO NOW', fight: 'FIGHTING', own: 'ON THEIR OWN' },
    out = /** @type {any[]} */ ([]),
    colH = [ORD.title, ORD.title];
  for (const [group, col] of /** @type {[string, number][]} */ ([
    ['where', 0],
    ['now', 0],
    ['fight', 1],
    ['own', 1],
  ])) {
    // prettier-ignore
    out.push({ head: heads[group], col, y: colH[col] });
    colH[col] += ORD.head;
    for (const r of rows.filter(q => q.group === group)) {
      out.push({ row: r, col, y: colH[col] });
      colH[col] += ORD.row;
    }
  }
  const w = ORD.col * 2 + 24,
    h = Math.max(...colH) + 10,
    x = clamp(orderMenu.x + 12, 8, Math.max(8, VW - w - 8)),
    y = clamp(orderMenu.y - 20, 8, Math.max(8, VH - h - 8));
  for (const o of out) Object.assign(o, { x: x + 8 + o.col * (ORD.col + 8), y: y + o.y });
  return { x, y, w, h, out };
}
const orderRowAt = L =>
  L.out.find(o => o.row && mouse.sx >= o.x && mouse.sx < o.x + ORD.col && mouse.sy >= o.y && mouse.sy < o.y + ORD.row);
/** The enemy under the cursor, or the companion: whoever is drawn nearest to it. */
function bodyAt(list, sx, sy) {
  let best = null,
    bd = 28 * ZS;
  for (const o of list) {
    const s = bodyScreen(o),
      d = Math.hypot(s.x - sx, (s.y - sy) * 0.75);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}
/** Whose list a right click here opens: a party card, or a companion with no enemy nearer the cursor. */
function orderTargetAt(sx, sy) {
  const card = !invOpen && rosterCards.find(c => sx >= c.x && sx < c.x + c.w && sy >= c.y && sy < c.y + c.h);
  if (card) return orderable(card.m) ? card.m : null;
  const who = bodyAt(party.filter(orderable).concat(ents.filter(orderFoeSeen)), sx, sy);
  return who && who.team === 'party' ? who : null;
}
/** The right button went down in play. A short press on a companion opens their list when it comes up. */
function orderPressAt(sx, sy) {
  const m = orderTargetAt(sx, sy);
  orderPress = m ? { m, at: time, x: sx, y: sy } : null;
}
function orderReleaseAt(sx, sy) {
  const P = orderPress;
  orderPress = null;
  if (P && !orderMenu && time - P.at <= ORD.tap && Math.hypot(sx - P.x, sy - P.y) < 12) openOrders(P.m, sx, sy);
}
/** A click while the list is open. `all` (Shift): everyone who can takes the same order. */
function orderClick(button, all = false) {
  const { m, pick } = orderMenu,
    crew = all ? party.filter(orderable) : [m];
  if (button === 2) return closeOrders();
  if (button !== 0) return;
  if (pick) {
    const team = orderMenu.all ? party.filter(orderable) : [m];
    if (pick === 'foe') {
      const e = bodyAt(ents.filter(orderFoeSeen), mouse.sx, mouse.sy);
      if (!e) return sfx('ui_denied');
      for (const p of team) giveTask(p, { type: 'focus', foe: e });
    } else {
      const w = pickWorld(mouse.sx, mouse.sy),
        tx = Math.floor(w.x),
        ty = Math.floor(w.y);
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || !seen[ty * MW + tx] || !canStand(tx, ty)) return sfx('ui_denied');
      const taken = new Set();
      for (const p of team) {
        const path = findPath(p.x, p.y, w.x, w.y, (x, y) => !taken.has(y * MW + x) && Math.hypot(x + 0.5 - w.x, y + 0.5 - w.y) < (team.length > 1 ? 2.2 : 0.75)); // prettier-ignore
        if (!path) {
          say(p, "Can't get there", '#8c8578', 1.4);
          continue;
        }
        const at = path[path.length - 1] || { x: p.x, y: p.y };
        taken.add(Math.floor(at.y) * MW + Math.floor(at.x));
        endTask(p);
        p.order = null;
        p.held = false;
        p.holdAt = { x: at.x, y: at.y, z: standZ(Math.floor(at.x), Math.floor(at.y)) };
        say(p, 'Going there', '#f0ede4', 1);
      }
    }
    sfx('ui_click');
    return closeOrders();
  }
  const L = orderLayout();
  if (mouse.sx < L.x || mouse.sx >= L.x + L.w || mouse.sy < L.y || mouse.sy >= L.y + L.h) return closeOrders();
  if (mouse.sy < L.y + ORD.title) {
    // the name at the top: on to the next companion
    const mates = party.filter(orderable);
    orderMenu.m = mates[(mates.indexOf(m) + 1) % mates.length];
    return sfx('ui_click');
  }
  const hit = orderRowAt(L);
  if (!hit) return;
  if (hit.row.off) return sfx('ui_denied');
  sfx('ui_click');
  if (hit.row.pick) {
    orderMenu.pick = hit.row.pick;
    orderMenu.all = all;
    return;
  }
  const { id, next } = hit.row;
  for (const p of id === 'control' ? [m] : crew) {
    const r = p === m ? hit.row : orderRows(p).find(q => q.id === id);
    if (r && !r.off) r.run(next);
  }
  // settings stay open for the next one; an order given closes the list
  if (next === undefined) closeOrders();
}

// ---------- drawing ----------
/** In the world: held spots, and what everyone is busy with. */
function drawOrderMarks() {
  if (!party || state !== 'play') return;
  for (const m of party) {
    if (!m.ai || m.hp <= 0) continue;
    if (m.holdAt) groundRing(m.holdAt.x, m.holdAt.y, m.holdAt.z || 0, 0.4, '#f0ede4', 0, 1.5);
    const e = focusOf(m);
    if (e) groundRing(e.x, e.y, e.z || 0, e.r + 0.3, '#e14b4b', 0, 2);
    if (m.task) {
      const s = toScreenZ(m.x, m.y, m.z || 0);
      drawUiTag(s.x, s.y - 74 * ZS, taskText(m), { font: uiText(11, true), h: 18 });
    }
  }
  if (orderMenu) groundRing(orderMenu.m.x, orderMenu.m.y, orderMenu.m.z || 0, 0.5, '#7fe3ff', 0, 2);
}
function drawOrders() {
  if (!ctrl || state !== 'play' || dialogue) return;
  if (!orderMenu) {
    // say that they take orders, while nothing is going on
    if (touchOn || command || buildOn || invOpen || skillsOpen || memOpen || radial || prayerBook || healRad || book)
      return;
    const m = !ents.some(e => e.hp > 0 && e.aggro) && orderTargetAt(mouse.sx, mouse.sy);
    if (m) drawUiTag(mouse.sx, mouse.sy - 26, 'RIGHT CLICK: ORDERS', { font: uiText(11, true), h: 18 });
    return;
  }
  const { m, pick } = orderMenu;
  if (pick) {
    const e = pick === 'foe' && bodyAt(ents.filter(orderFoeSeen), mouse.sx, mouse.sy),
      who = orderMenu.all ? 'EVERYONE' : nameFor(m).toUpperCase();
    if (e) drawUiTag(mouse.sx, mouse.sy - 28, 'ATTACK ' + (e.b.name || 'TARGET').toUpperCase(), { accent: '#e14b4b' });
    drawUiHint(VW / 2, 82, who + ': click ' + (pick === 'foe' ? 'an enemy' : 'the spot to hold') + '   right click: cancel'); // prettier-ignore
    return;
  }
  const L = orderLayout(),
    hot = orderRowAt(L);
  drawSlate(L.x, L.y, L.w, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = m.c.color;
  ctx.fillRect(L.x, L.y, 4, ORD.title - 6);
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(23);
  ctx.fillText(m.name || m.c.name, L.x + 16, L.y + 26, 230);
  ctx.textAlign = 'right';
  ctx.font = uiText(11);
  ctx.fillStyle = UI.muted;
  const many = party.filter(orderable).length > 1;
  if (many)
    ctx.fillText(touchOn ? 'Tap here: next' : 'Click here: next   Shift + click: everyone', L.x + L.w - 12, L.y + 24);
  for (const o of L.out) {
    if (o.head) {
      ctx.textAlign = 'left';
      ctx.font = uiText(10, true);
      ctx.fillStyle = UI.muted;
      ctx.fillText(o.head, o.x + 4, o.y + 16);
      continue;
    }
    const r = o.row,
      on = o === hot && !r.off,
      chosen = !!r.on;
    if (on || chosen) {
      ctx.fillStyle = on ? UI.on : UI.lift;
      ctx.fillRect(o.x, o.y, ORD.col, ORD.row - 2);
    }
    if (chosen) {
      ctx.fillStyle = '#7fe3ff';
      ctx.fillRect(o.x, o.y, 4, ORD.row - 2);
    }
    const ink = r.off ? UI.dim : on ? UI.ink : UI.paper;
    let side = r.off || '';
    if (r.group === 'own') {
      // a box, filled while it is on
      const bx = o.x + ORD.col - 22,
        by = o.y + 6;
      ctx.strokeStyle = ink;
      ctx.strokeRect(bx + 0.5, by + 0.5, 12, 12);
      if (r.value) {
        ctx.fillStyle = on ? UI.ink : '#7ee07e';
        ctx.fillRect(bx + 3, by + 3, 7, 7);
      }
    } else if (r.text) side = r.text;
    ctx.font = uiText(12);
    ctx.textAlign = 'right';
    ctx.fillStyle = r.off ? UI.dim : on ? '#3a3a3c' : '#bfe3ee';
    const sideW = side ? ctx.measureText(side).width + 16 : r.group === 'own' ? 28 : 0;
    if (side) ctx.fillText(side, o.x + ORD.col - 10, o.y + 17);
    ctx.textAlign = 'left';
    ctx.font = uiText(13);
    ctx.fillStyle = ink;
    ctx.fillText(r.label, o.x + 12, o.y + 17, ORD.col - 20 - sideW);
  }
}
