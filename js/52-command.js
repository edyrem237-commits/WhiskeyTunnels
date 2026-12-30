// Command mode (T at home): a free camera over the village to select party members and order them about, RimWorld style.
// Nothing here happens on its own: a party member only moves or works because they were ordered to, and when the work is done
// they wait where they are until they get another order or are released.
/** The open command screen, or null. Orders live on the people (`o.order`) and carry on after it closes. */
let command = null;
/** Seconds of work put into each ruin, by site id. Everyone working on it adds up. */
const buildWork = new Map();
const CMD = {
  pan: 14, // tiles per second the camera moves
  chopEvery: 0.8, // seconds between axe blows
  chopHits: 4, // blows to fell a tree
  buildSeconds: 8, // work to put a ruin back up, for one worker
  search: 30000, // most tiles one path search may look at
};

const commandHere = () => !!(story && depth === 0 && !interior && state === 'play');
/** Who takes orders: the party, Venor included. Villagers go about their own day. */
const commandable = () => party.filter(m => m.hp > 0);

function toggleCommand() {
  if (command) return endCommand();
  if (!commandHere() || dialogue) return;
  freezeInput();
  buildOn = false;
  skillsOpen = memOpen = false;
  orderMenu = null;
  healRad = null;
  healDown = null;
  closeBook(false);
  burst = null;
  ctrl.vx = ctrl.vy = 0;
  command = { story, x: ctrl.x, y: ctrl.y, sel: new Set(), drag: null };
  sfx('ui_click');
}
function endCommand() {
  if (!command) return;
  command = null;
  for (const k in keys) keys[k] = false;
  mouse.l = false;
  fogSnap = true;
  sfx('ui_click');
}

/** Once a frame: close the screen when you are no longer at home, and pan the camera. */
function tickCommand(dt) {
  if (!command) return;
  if (command.story !== story || !commandHere()) return endCommand();
  const d = inputDir() || arrowDir();
  if (d) {
    command.x = clamp(command.x + d.x * CMD.pan * dt, 1, MW - 1);
    command.y = clamp(command.y + d.y * CMD.pan * dt, 1, MH - 1);
  }
}
function arrowDir() {
  const ux = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0),
    uy = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0);
  if (!ux && !uy) return null;
  const x = (ux / HW + uy / HH) / 2,
    y = (uy / HH - ux / HW) / 2,
    l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
}
/** The village is in plain view around the command camera. */
function commandLight() {
  if (!command) return;
  const R = Math.ceil(Math.max(VW, VH) / HH / 2) + 2,
    cx = Math.floor(command.x),
    cy = Math.floor(command.y);
  for (let y = Math.max(0, cy - R); y <= Math.min(MH - 1, cy + R); y++) {
    const a = y * MW + Math.max(0, cx - R),
      b = y * MW + Math.min(MW - 1, cx + R) + 1;
    vis.fill(1, a, b);
    seen.fill(1, a, b);
  }
}

// ---------- paths ----------
const standZ = (tx, ty) => {
  const dk = deckAt(tx, ty);
  return dk ? dk.z : elevAt(tx, ty) + (forts.length ? fortRise(ty * MW + tx) : 0);
};
const canStand = (tx, ty) =>
  tx > 0 &&
  ty > 0 &&
  tx < MW - 1 &&
  ty < MH - 1 &&
  !(forts.length && fortOn(tx, ty) && fortStands(fortOn(tx, ty)) && fortOn(tx, ty).d.blocksParty) &&
  !collides(tx + 0.5, ty + 0.5, 0.3, standZ(tx, ty));
/**
 * A* over tiles from (x, y) to the first tile `done` accepts, heading for (gx, gy). Returns the tile centres to walk
 * through (empty when already there), or null when there is no way.
 */
function findPath(x, y, gx, gy, done) {
  const start = Math.floor(y) * MW + Math.floor(x),
    cost = new Map([[start, 0]]),
    from = new Map(),
    heap = [[0, start]];
  const push = (f, i) => {
    let n = heap.push([f, i]) - 1;
    while (n) {
      const p = (n - 1) >> 1;
      if (heap[p][0] <= heap[n][0]) break;
      [heap[p], heap[n]] = [heap[n], heap[p]];
      n = p;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let n = 0; ;) {
        let c = n * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[n][0] <= heap[c][0]) break;
        [heap[n], heap[c]] = [heap[c], heap[n]];
        n = c;
      }
    }
    return top[1];
  };
  const closed = new Set();
  while (heap.length && closed.size < CMD.search) {
    const i = pop();
    if (closed.has(i)) continue;
    closed.add(i);
    const cx = i % MW,
      cy = Math.floor(i / MW);
    if (done(cx, cy)) {
      const path = [];
      for (let k = i; k !== start; k = from.get(k)) path.push({ x: (k % MW) + 0.5, y: Math.floor(k / MW) + 0.5 });
      return path.reverse();
    }
    for (let k = 0; k < 8; k++) {
      const nx = cx + OX8[k],
        ny = cy + OY8[k];
      // a barricade can be crossed (companions jump it), though nobody is sent to stand on one
      const over = forts.length && fortOn(nx, ny) && hopFort(fortOn(nx, ny));
      if (!(over || canStand(nx, ny)) || !flowEdgeOk(cx, cy, nx, ny)) continue;
      if (forts.length && Math.abs(fortRise(ny * MW + nx) - fortRise(i)) > 0.55) continue;
      // no cutting corners
      if (k > 3 && !(canStand(nx, cy) && canStand(cx, ny))) continue;
      const j = ny * MW + nx,
        c = cost.get(i) + (k > 3 ? 1.414 : 1) + (over ? HOP.cost : 0);
      if (closed.has(j) || c >= (cost.get(j) ?? Infinity)) continue;
      cost.set(j, c);
      from.set(j, i);
      push(c + Math.hypot(nx + 0.5 - gx, ny + 0.5 - gy), j);
    }
  }
  return null;
}

// ---------- orders ----------
/** Is the tile next to the thing the order works on? */
function atWork(order, tx, ty) {
  if (order.type === 'chop') return Math.max(Math.abs(tx - order.tx), Math.abs(ty - order.ty)) === 1;
  const S = order.S;
  return (
    Math.hypot(Math.max(S.bx0 - tx - 0.5, 0, tx + 0.5 - S.bx1), Math.max(S.by0 - ty - 0.5, 0, ty + 0.5 - S.by1)) < 1.2
  );
}
/** Give o an order. False when they can't get there. */
function giveOrder(o, order, taken = new Set()) {
  const free = (tx, ty) => !taken.has(ty * MW + tx);
  const done =
    order.type === 'move'
      ? (tx, ty) => free(tx, ty) && Math.hypot(tx + 0.5 - order.x, ty + 0.5 - order.y) < order.reach
      : (tx, ty) => free(tx, ty) && atWork(order, tx, ty);
  const path = findPath(o.x, o.y, order.x, order.y, done);
  if (!path) return false;
  const end = path.length ? path[path.length - 1] : o;
  taken.add(Math.floor(end.y) * MW + Math.floor(end.x));
  o.order = Object.assign({}, order, { path, at: 0, wait: CMD.chopEvery, stuck: 0, retried: false });
  return true;
}
/** Let o go back to following and fighting on their own. */
function release(o) {
  o.order = null;
}
/**
 * What a click at the cursor points at: a tree, a ruin that can be rebuilt, or open ground.
 * @returns {any}
 */
function commandTarget(sx, sy) {
  const w = pickWorld(sx, sy);
  // trees stand well above their tile: take the front-most one drawn under the cursor
  let tree = null;
  for (let ty = Math.floor(w.y) - 1; ty <= w.y + 5; ty++)
    for (let tx = Math.floor(w.x) - 1; tx <= w.x + 5; tx++) {
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || map[ty * MW + tx] !== 2) continue;
      const s = toScreenZ(tx + 0.5, ty + 0.5, elevAt(tx, ty));
      if (Math.abs(sx - s.x) > 24 * ZS || sy > s.y + 10 || sy < s.y - 90 * ZS) continue;
      if (!tree || tx + ty > tree.tx + tree.ty) tree = { type: 'chop', tx, ty, x: tx + 0.5, y: ty + 0.5 };
    }
  if (tree) return tree;
  if (story.burned)
    // walls stand above the ground they are on, so look a little way down the screen as well
    for (let k = 0; k <= 3; k += 0.5)
      for (const S of structures) {
        const b = S.site && SITES.get(S.site);
        if (!b || isRebuilt(b) || villageHeld()) continue;
        if (w.x + k < S.bx0 || w.x + k > S.bx1 || w.y + k < S.by0 || w.y + k > S.by1) continue;
        return { type: 'build', site: S.site, S, x: (S.bx0 + S.bx1) / 2, y: S.by1 + 0.5 };
      }
  return { type: 'move', x: w.x, y: w.y };
}
/** Right click: send everyone selected to it. */
function commandOrder(sx, sy) {
  const who = [...command.sel];
  if (!who.length) return sfx('ui_denied');
  const t = commandTarget(sx, sy),
    taken = new Set();
  if (t.type === 'build') {
    const K = siteKind(SITES.get(t.site));
    if (!canPay(K)) {
      say(who[0], 'Needs ' + siteCost(K), '#8c8578', 1.6);
      return sfx('ui_denied');
    }
  }
  if (t.type === 'move') t.reach = who.length > 1 ? 1 + Math.sqrt(who.length) * 0.7 : 0.75;
  let went = 0;
  for (const o of who)
    if (giveOrder(o, t, taken)) went++;
    else say(o, "Can't get there", '#8c8578', 1.4);
  command.mark = went ? { x: t.x, y: t.y, until: time + 0.7 } : null;
  sfx(went ? 'ui_click' : 'ui_denied');
}

/** Walk the path, then do the work. Runs for anyone with an order, whether or not command mode is open. */
function orderStep(o, dt) {
  const O = o.order;
  if (!O) return;
  if (O.at < O.path.length) {
    const p = O.path[O.at],
      dx = p.x - o.x,
      dy = p.y - o.y,
      d = Math.hypot(dx, dy);
    if (d < 0.15) {
      O.at++;
      O.stuck = 0;
      return;
    }
    const sp = o.c.speed * waterMul(o),
      step = Math.min(d, sp * dt),
      x = o.x,
      y = o.y;
    moveBody(o, (dx / d) * step, (dy / d) * step);
    if (!o.ai) walkSound(o, Math.hypot(o.x - x, o.y - y)); // companions count strides for their bob
    o.face = Math.atan2(dy, dx);
    O.stuck = Math.hypot(o.x - x, o.y - y) < step * 0.3 ? O.stuck + dt : 0;
    if (O.stuck < 1) return;
    // something is in the way that the path did not know about: look again once, then give up
    const goal = O.path[O.path.length - 1],
      path = O.retried
        ? null
        : findPath(o.x, o.y, goal.x, goal.y, (tx, ty) => tx + 0.5 === goal.x && ty + 0.5 === goal.y);
    if (path) Object.assign(O, { path, at: 0, stuck: 0, retried: true });
    else {
      say(o, "Can't get there", '#8c8578', 1.4);
      o.order = { type: 'hold', path: [], at: 0 };
    }
    return;
  }
  const hold = () => (o.order = { type: 'hold', path: [], at: 0 });
  if (O.type === 'move') hold();
  else if (O.type === 'chop') {
    const i = O.ty * MW + O.tx;
    if (map[i] !== 2) return hold();
    o.face = Math.atan2(O.y - o.y, O.x - o.x);
    O.wait -= dt;
    if (O.wait > 0) return;
    O.wait = CMD.chopEvery;
    const T = treeKindAt(i);
    chopTree(o, O.tx, O.ty, (T ? T.hp : RS.treeHp) / CMD.chopHits + 1e-6);
  } else if (O.type === 'build') {
    const b = SITES.get(O.site);
    if (!b || isRebuilt(b)) return hold();
    o.face = Math.atan2((O.S.by0 + O.S.by1) / 2 - o.y, (O.S.bx0 + O.S.bx1) / 2 - o.x);
    const done = (buildWork.get(story.seed + ':' + O.site) || 0) + dt;
    buildWork.set(story.seed + ':' + O.site, done);
    O.wait -= dt;
    if (O.wait <= 0) {
      O.wait = CMD.chopEvery;
      fx.push({ kind: 'puff', x: o.x + Math.cos(o.face) * 0.6, y: o.y + Math.sin(o.face) * 0.6, t: 0.3, c: '#8a7a63' });
      sfx('chop', o);
    }
    if (done < CMD.buildSeconds) return;
    buildWork.delete(story.seed + ':' + O.site);
    if (!rebuildSite(b)) return hold(); // the materials were spent elsewhere meanwhile
    // nobody is left standing inside the new walls
    for (const p of party)
      if (p.order && collides(p.x, p.y, p.r, p.z)) {
        const t = freeNear(p.x, p.y, 6, party.concat(residents).filter(q => q !== p)); // prettier-ignore
        if (t) Object.assign(p, t, { z: elevAt(Math.floor(t.x), Math.floor(t.y)) });
      }
  }
}

// ---------- input ----------
/** Every key while command mode is open. */
function commandKey(k) {
  if (k === KB.command || k === KB.settings || k === 'escape') endCommand();
  else if (k === 'e') command.sel = new Set(commandable().filter(onScreenBody));
  else if (k === 'r') for (const o of command.sel) release(o);
  else if (k === ' ') {
    const o = [...command.sel][0] || ctrl;
    command.x = o.x;
    command.y = o.y;
  }
  return true;
}
/** Where a body is drawn: the middle of the figure. */
function bodyScreen(o) {
  const s = toScreenZ(o.x, o.y, o.z || 0);
  return { x: s.x, y: s.y - 26 * ZS };
}
function onScreenBody(o) {
  const s = bodyScreen(o);
  return s.x > 0 && s.x < VW && s.y > 0 && s.y < VH;
}
function commandDown(e) {
  if (e.button === 2) commandOrder(mouse.sx, mouse.sy);
  else if (e.button === 0) command.drag = { x: mouse.sx, y: mouse.sy };
}
/** Left button up: a click picks the person under the cursor, a drag picks everyone in the box. Shift adds. */
function commandUp(e) {
  if (e.button !== 0 || !command.drag) return;
  const a = command.drag,
    x0 = Math.min(a.x, mouse.sx),
    x1 = Math.max(a.x, mouse.sx),
    y0 = Math.min(a.y, mouse.sy),
    y1 = Math.max(a.y, mouse.sy);
  command.drag = null;
  let picked;
  if (x1 - x0 < 6 && y1 - y0 < 6) {
    let best = null,
      bd = 34 * ZS;
    for (const o of commandable()) {
      const s = bodyScreen(o),
        d = Math.hypot(s.x - mouse.sx, s.y - mouse.sy);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    picked = best ? [best] : [];
  } else
    picked = commandable().filter(o => {
      const s = bodyScreen(o);
      return s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
    });
  if (!e.shiftKey) command.sel.clear();
  for (const o of picked) command.sel.add(o);
  if (picked.length) sfx('ui_click');
}

// ---------- drawing ----------
const nameOf = o => o.name || o.c.name;
const ORDER_WORD = { move: 'moving', chop: 'chopping', build: 'building', hold: 'waiting' };
/** Rings under the selected, work bars, and the command screen's own panel. */
function drawCommand() {
  if (dialogue) return;
  // progress on ruins being worked on shows with or without command mode
  if (story && depth === 0) {
    const shown = new Set();
    for (const o of party) {
      const O = o.order;
      if (!O || O.type !== 'build' || O.at < O.path.length || shown.has(O.site)) continue;
      shown.add(O.site);
      const s = toScreenZ(o.x, o.y, o.z || 0),
        part = clamp((buildWork.get(story.seed + ':' + O.site) || 0) / CMD.buildSeconds, 0, 1);
      ctx.fillStyle = '#19191a';
      ctx.fillRect(s.x - 23, s.y - 76 * ZS, 46, 7);
      ctx.fillStyle = '#f0ede4';
      ctx.fillRect(s.x - 21, s.y - 76 * ZS + 2, 42 * part, 3);
    }
  }
  if (!command) return;
  const ring = (x, y, z, r, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    poly([toScreenZ(x - r, y - r, z), toScreenZ(x + r, y - r, z), toScreenZ(x + r, y + r, z), toScreenZ(x - r, y + r, z)], null, color); // prettier-ignore
    ctx.lineWidth = 1;
  };
  for (const o of commandable()) {
    const on = command.sel.has(o);
    ring(o.x, o.y, o.z || 0, on ? 0.45 : 0.3, on ? '#7fe3ff' : 'rgba(240,237,228,.45)');
    if (!on) continue;
    // a crowd's labels would pile up: past a few, only the one under the cursor is named
    const at = bodyScreen(o);
    const goal = o.order && o.order.at < o.order.path.length && o.order.path[o.order.path.length - 1];
    if (goal) ring(goal.x, goal.y, standZ(Math.floor(goal.x), Math.floor(goal.y)), 0.2, '#7fe3ff');
    if (command.sel.size > 4 && Math.hypot(at.x - mouse.sx, at.y - mouse.sy) > 24 * ZS) continue;
    const O = o.order;
    const s = toScreenZ(o.x, o.y, o.z || 0);
    drawUiTag(s.x, s.y - 66 * ZS, nameOf(o).toUpperCase() + (O ? ' · ' + ORDER_WORD[O.type] : ''), {
      font: uiText(11, true),
      h: 18,
    });
  }
  if (command.mark && command.mark.until > time)
    ring(
      command.mark.x,
      command.mark.y,
      elevAt(Math.floor(command.mark.x), Math.floor(command.mark.y)),
      0.6,
      '#f0ede4'
    );
  const hover = commandTarget(mouse.sx, mouse.sy);
  if (command.sel.size && hover.type !== 'move') {
    const b = hover.type === 'build' && SITES.get(hover.site);
    drawUiTag(
      mouse.sx,
      mouse.sy - 28,
      b ? (b.id === 'church' ? 'REPAIR ' : 'REBUILD ') + siteName(b).toUpperCase() + ': ' + siteCost(siteKind(b)).toUpperCase() : 'CHOP TREE', // prettier-ignore
      { accent: b && !canPay(siteKind(b)) ? '#e14b4b' : '#7fe3ff' }
    );
  }
  const a = command.drag;
  if (a) {
    ctx.fillStyle = 'rgba(127,227,255,.14)';
    ctx.fillRect(a.x, a.y, mouse.sx - a.x, mouse.sy - a.y);
    ctx.strokeStyle = '#7fe3ff';
    ctx.strokeRect(a.x, a.y, mouse.sx - a.x, mouse.sy - a.y);
  }
  drawUiHint(VW / 2, 56, 'COMMAND MODE  ·  ' + command.sel.size + ' selected  ·  ' + res.wood + ' wood, ' + res.iron + ' iron'); // prettier-ignore
  drawUiHint(
    VW / 2,
    82,
    touchOn
      ? 'Tap someone or drag a box: select  ·  Tap the ground, a tree or a ruin: give the order  ·  Stick: camera'
      : 'Click or drag: select  ·  Right click: move, chop, rebuild  ·  E: all  ·  R: release  ·  WASD: camera  ·  ' +
          keyName(KB.command) +
          ': leave'
  );
}
