// Fortifications (barricade, door, wall, ballista), trees and seeds.
// ---------- fortifications ----------
// A piece is a rotated box (x, y centre, a angle, len, th). Grid mode snaps to tiles and 90 degree turns; free mode does not.
// Each piece is rasterised onto the tiles it touches (fortCells) so collision and pathing only look at nearby pieces.
function makeFort(kind, mat, x, y, a, built = true) {
  const d = BU[kind];
  const hp = d.manaCost ? d.hp : d[mat + 'Hp'];
  const effortMax = BU.effortSeconds || 5;
  return {
    kind,
    mat: d.manaCost ? 'iron' : mat,
    d,
    x,
    y,
    a,
    ca: Math.cos(a),
    sa: Math.sin(a),
    len: d.length,
    th: d.thickness,
    hp,
    maxhp: hp,
    cells: [],
    cd: 0,
    aim: a,
    built: !!built,
    effort: built ? effortMax : 0,
    effortMax,
    links: [],
  };
}
function fortEndpoints(f) {
  const hl = f.len * 0.5;
  return [
    { x: f.x - f.ca * hl, y: f.y - f.sa * hl },
    { x: f.x + f.ca * hl, y: f.y + f.sa * hl },
  ];
}
function canConnectForts(a, b) {
  if (!a || !b || a === b) return false;
  if (a.kind === 'palisade') return b.kind === 'palisade' || b.kind === 'gate';
  if (a.kind === 'gate') return b.kind === 'palisade' || b.kind === 'gate';
  if (a.kind === 'door') return b.kind === 'wall' || b.kind === 'door';
  if (a.kind === 'wall') return b.kind === 'door';
  return false;
}
function computeFortLinks(f, pool = forts) {
  const maxD = f.d.autoConnect || (f.kind === 'wall' ? BU.connectRadius || 1.1 : 0);
  if (!maxD) return [];
  const endsA = fortEndpoints(f);
  const out = [];
  for (const o of pool) {
    if (!canConnectForts(f, o)) continue;
    const endsB = fortEndpoints(o);
    let best = null;
    for (const pa of endsA) {
      for (const pb of endsB) {
        const dd = Math.hypot(pa.x - pb.x, pa.y - pb.y);
        if (dd <= maxD && (!best || dd < best.dist)) {
          best = { ax: pa.x, ay: pa.y, bx: pb.x, by: pb.y, target: o, dist: dd };
        }
      }
    }
    if (best) out.push(best);
  }
  return out;
}
function refreshFortLinks() {
  for (const f of forts) f.links = computeFortLinks(f, forts);
}
// what a piece costs. A ballista takes wood, iron and the party's mana; other pieces take one material
function costOf(f) {
  const c = f.d.manaCost
    ? { wood: f.d.woodCost, iron: f.d.ironCost, mana: f.d.manaCost }
    : { [f.mat]: f.d[f.mat + 'Cost'] };
  // Carpenter level 5 spike: builds take less wood for the whole party.
  if (c.wood && partyCarpenterSpike()) c.wood = Math.ceil(c.wood * ((LV.spike || {}).carpenterWood || 0.7));
  return c;
}
const partyMana = () => party.reduce((a, m) => a + m.mana, 0);
function spendMana(n) {
  for (const m of party.slice().sort((a, b) => b.mana - a.mana)) {
    const k = Math.min(m.mana, n);
    m.mana -= k;
    n -= k;
    if (n <= 0) break;
  }
}
const costText = c =>
  Object.entries(c)
    .map(([k, v]) => v + ' ' + k)
    .join(' ');
function fortLocal(f, px, py) {
  const dx = px - f.x,
    dy = py - f.y;
  return [dx * f.ca + dy * f.sa, -dx * f.sa + dy * f.ca];
}
function inFort(f, px, py) {
  const [u, v] = fortLocal(f, px, py);
  return Math.abs(u) <= f.len / 2 && Math.abs(v) <= f.th / 2;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay,
    l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function fortPen(f, px, py, r) {
  // how far a circle sinks into the piece (<= 0: not touching)
  const [u, v] = fortLocal(f, px, py);
  const du = Math.max(0, Math.abs(u) - f.len / 2),
    dv = Math.max(0, Math.abs(v) - f.th / 2);
  let pen =
    du === 0 && dv === 0 ? r + Math.min(f.len / 2 - Math.abs(u), f.th / 2 - Math.abs(v)) : r - Math.hypot(du, dv);
  // Also block gaps bridged by auto-connected built palisade segments
  if (f.built && f.kind === 'palisade' && f.links && f.links.length) {
    for (const lk of f.links) {
      if (!lk.target || !lk.target.built || lk.target.kind !== 'palisade' || lk.dist < 0.05) continue;
      const d = segDist(px, py, lk.ax, lk.ay, lk.bx, lk.by);
      const lpen = r + f.th * 0.45 - d;
      if (lpen > pen) pen = lpen;
    }
  }
  return pen;
}
function fortSamples(f, n) {
  const out = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) {
      const u = ((i + 0.5) / n - 0.5) * f.len,
        v = ((j + 0.5) / 3 - 0.5) * f.th;
      out.push([f.x + u * f.ca - v * f.sa, f.y + u * f.sa + v * f.ca]);
    }
  return out;
}
function fortCorners(f) {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const u = (i * f.len) / 2,
      v = (j * f.th) / 2;
    return { x: f.x + u * f.ca - v * f.sa, y: f.y + u * f.sa + v * f.ca };
  });
}
function addFort(f) {
  const cs = new Set();
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 3; j++) {
      const u = (i / 8 - 0.5) * f.len,
        v = (j / 3 - 0.5) * f.th;
      const tx = Math.floor(f.x + u * f.ca - v * f.sa),
        ty = Math.floor(f.y + u * f.sa + v * f.ca);
      if (tx >= 0 && ty >= 0 && tx < MW && ty < MH) cs.add(ty * MW + tx);
    }
  f.cells = [...cs];
  for (const i of f.cells) (fortCells[i] || (fortCells[i] = [])).push(f);
  forts.push(f);
  refreshFortLinks();
  flowT = 0;
}
function removeFort(f) {
  for (const i of f.cells) {
    const L = fortCells[i];
    if (!L) continue;
    const k = L.indexOf(f);
    if (k >= 0) L.splice(k, 1);
    if (!L.length) fortCells[i] = undefined;
  }
  forts = forts.filter(o => o !== f);
  if (buildChannelFort === f) buildChannelFort = null;
  refreshFortLinks();
  flowT = 0;
}
function fortAt(px, py, pred) {
  const tx = Math.floor(px),
    ty = Math.floor(py);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null;
  const L = fortCells[ty * MW + tx];
  if (L) for (const f of L) if ((!pred || pred(f)) && inFort(f, px, py)) return f;
  return null;
}
function fortHit(f, dmg) {
  if (f.hp <= 0) return;
  f.hp -= dmg;
  f.flash = 0.1;
  sfx(f.hp <= 0 ? 'fort_break' : 'fort_hit', f);
  if (f.hp <= 0) {
    fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.5, c: f.mat === 'iron' ? '#8fa3b8' : '#8a6a3a' });
    removeFort(f);
  }
}
/** Mend a built piece by up to `amount` health; returns how much it took. Whoever calls it settles the price. */
function repairFort(f, amount) {
  if (!f.built || f.hp <= 0) return 0;
  const n = Math.min(amount, f.maxhp - f.hp);
  f.hp += n;
  return n;
}
// the piece the cursor would place, grid-snapped by default with free-place toggle (X or hold Alt)
function ghostFort() {
  const kind = PIECES[buildKind] || PIECES[0];
  const d = BU[kind];
  const snap = buildGrid && !keys.alt;
  let x = mouse.x,
    y = mouse.y,
    a;
  if (snap) {
    a = ((buildRot % 4) * Math.PI) / 2;
    const horiz = buildRot % 2 === 0;
    if (d.length >= 2) {
      x = horiz ? Math.round(x) : Math.floor(x) + 0.5;
      y = horiz ? Math.floor(y) + 0.5 : Math.round(y);
    } else {
      x = Math.floor(x) + 0.5;
      y = Math.floor(y) + 0.5;
    }
  } else {
    a = (buildRot * BU.rotateStepFree * Math.PI) / 180;
  }
  const f = makeFort(kind, buildMat, x, y, a, false);
  f.links = computeFortLinks(f, forts);
  return f;
}
function canPlace(f) {
  if (!ctrl || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) return 'Too far';
  if (f.x < 0 || f.y < 0 || f.x >= MW || f.y >= MH || solidAt(f.x, f.y)) return 'Blocked';
  const cost = costOf(f);
  for (const [k, v] of Object.entries(cost))
    if ((k === 'mana' ? partyMana() : res[k]) < v) return 'Need ' + v + ' ' + k;
  // pieces may clip each other a little, never badly (floor planks can sit under walls/palisades)
  const pts = fortSamples(f, 7),
    near = new Set();
  for (const [px, py] of pts) {
    const L = fortCells[Math.floor(py) * MW + Math.floor(px)];
    if (L) L.forEach(o => near.add(o));
  }
  for (const o of near) {
    if (!!f.d.isFloor !== !!o.d.isFloor) continue; // planks can lie under walls/palisades cleanly
    let k = 0;
    for (const [px, py] of pts) if (inFort(o, px, py)) k++;
    if (k / pts.length > BU.maxOverlap) return 'Overlaps ' + o.d.name.toLowerCase();
  }
  if (!f.d.isFloor) {
    for (const e of party) if (fortPen(f, e.x, e.y, e.r) > 0.05) return 'Someone is in the way';
    for (const e of ents)
      if (Math.abs(e.x - f.x) < 1.5 && Math.abs(e.y - f.y) < 1.5 && fortPen(f, e.x, e.y, e.r) > 0.05)
        return 'Something is in the way';
  }
  return null;
}
function placeFort() {
  const f = ghostFort(),
    why = canPlace(f);
  if (why) {
    say(ctrl, why, '#e14b4b', 0.8);
    sfx('build_denied');
    return false;
  }
  for (const [k, v] of Object.entries(costOf(f))) {
    if (k === 'mana') spendMana(v);
    else res[k] -= v;
  }
  addFort(f);
  sfx('build_place');
  say(ctrl, touchWords('Blueprint placed (hold ' + keyName(KB.interact) + ' or LMB 5s)'), '#f0ede4', 1.1);
  return true;
}
function nearestBlueprint(m, maxD = 4.5) {
  if (!m || !forts.length) return null;
  let best = null,
    bestD = maxD;
  for (const f of forts) {
    if (f.built) continue;
    const d = Math.hypot(f.x - m.x, f.y - m.y);
    if (d <= bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}
function tickBuildEffort(m, dt) {
  buildChannelFort = null;
  if (!m || m.hp <= 0 || invOpen || radial || rtsRad || skillsOpen || book || healRad) return false;
  const holdingInteract = !!keys[KB.interact];
  const cursorBp = mouse.l ? fortAt(mouse.x, mouse.y, f => !f.built) : null;
  const nearBp = nearestBlueprint(m, 4.5);
  let target = null;
  if (holdingInteract && nearBp) target = nearBp;
  else if (mouse.l && !buildOn && cursorBp && Math.hypot(cursorBp.x - m.x, cursorBp.y - m.y) <= 4.5) target = cursorBp;
  else if (mouse.l && !buildOn && nearBp && Math.hypot(mouse.x - nearBp.x, mouse.y - nearBp.y) <= 1.6) target = nearBp;
  if (!target) return false;
  buildChannelFort = target;
  const rate = spikeIs(m, 'carpenter') ? (LV.spike || {}).carpenterBuild || 1.5 : 1;
  target.effort = Math.min(target.effortMax, (target.effort || 0) + dt * rate);
  if (rnd() < dt * 7) {
    fx.push({ kind: 'spark', x: target.x, y: target.y, t: 0.16 });
  }
  if (target.effort >= target.effortMax) {
    target.effort = target.effortMax;
    target.built = true;
    target.by = m; // a ballista's kills count for its builder
    target.hp = target.maxhp;
    buildChannelFort = null;
    refreshFortLinks();
    flowT = 0;
    sfx('build_place', target);
    fx.push({ kind: 'puff', x: target.x, y: target.y, t: 0.4, c: target.mat === 'iron' ? '#8fa3b8' : '#d8b878' });
    say(target, target.d.name + ' built!', '#7ee07e', 1.0);
  }
  return true;
}
function removeFortAtCursor() {
  const f = fortAt(mouse.x, mouse.y);
  if (!f || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) return;
  const back = {};
  for (const [k, v] of Object.entries(costOf(f)))
    if (k !== 'mana') {
      back[k] = Math.floor(v * (f.built ? (BU.refund * f.hp) / f.maxhp : 1));
      res[k] += back[k];
    }
  removeFort(f);
  sfx('build_remove');
  say(ctrl, '+' + costText(back), '#f0ede4');
}

// ---------- trees and seeds ----------
// How much a hit takes off a tree. chopHits > 0: the weapon fells a tree in that many hits, and chopOneHitChance is
// the chance that the first hit on an uncut tree fells it at once. chopHits 0: the swing's damage against treeHp.
function treeDamage(w, dmg, i) {
  if (!(w.chopHits > 0)) return dmg;
  if (!treeHp.has(i) && w.chopOneHitChance > 0 && rnd() < w.chopOneHitChance) return Infinity;
  const T = treeKindAt(i);
  return (T ? T.hp : RS.treeHp) / w.chopHits + 1e-6;
}
// A swing that reached the tree at (tx, ty). chopRadius > 0 (the morning star) hits every tree within that many
// tiles of it too.
function chopSwing(m, w, dmg, tx, ty) {
  const r = w.chopRadius || 0;
  if (r <= 0) {
    chopTree(m, tx, ty, treeDamage(w, dmg, ty * MW + tx));
    return;
  }
  const R = Math.ceil(r);
  for (let y = ty - R; y <= ty + R; y++)
    for (let x = tx - R; x <= tx + R; x++)
      if (tileAt(x, y) === 2 && Math.hypot(x - tx, y - ty) <= r) chopTree(m, x, y, treeDamage(w, dmg, y * MW + x));
}
function chopTree(m, tx, ty, dmg) {
  const i = ty * MW + tx,
    T = treeKindAt(i) || { hp: RS.treeHp, wood: RS.woodPerTree, seedsMin: RS.seedsMin, seedsMax: RS.seedsMax },
    hp = (treeHp.get(i) ?? T.hp) - dmg;
  fx.push({ kind: 'puff', x: tx + 0.5, y: ty + 0.5, t: 0.25, c: '#5b4128' });
  sfx(hp > 0 ? 'chop' : 'tree_fall', { x: tx + 0.5, y: ty + 0.5 });
  if (hp > 0) {
    treeHp.set(i, hp);
    say({ x: tx + 0.5, y: ty + 0.5 }, 'chop', '#b8b0a0', 0.5);
    return;
  }
  treeHp.delete(i);
  map[i] = 12; // stump. Cut trees never grow back on their own
  const sd = ri(T.seedsMin, T.seedsMax);
  res.wood += T.wood;
  res.seeds += sd;
  flowT = 0;
  say({ x: tx + 0.5, y: ty + 0.5 }, '+' + T.wood + ' wood' + (sd ? ' +' + sd + ' seed' : ''), '#f0ede4', 1.2);
}
function plant(m) {
  if (res.seeds <= 0) {
    say(m, 'No seeds', '#8c8578');
    sfx('ui_denied');
    return;
  }
  const f = front(m, 1.1),
    tx = Math.floor(f.x),
    ty = Math.floor(f.y),
    t = tileAt(tx, ty),
    i = ty * MW + tx;
  if (t !== 0 && t !== 12) {
    say(m, 'Plant on grass or a stump', '#8c8578');
    sfx('ui_denied');
    return;
  }
  if (fortCells[i]) {
    say(m, 'Something is built there', '#8c8578');
    sfx('ui_denied');
    return;
  }
  map[i] = 10; // on a stump the same kind of tree grows back; elsewhere a plain one
  if (t !== 12) flora[i] = 0;
  res.seeds--;
  // waves: grows when the next wave that ends is cleared. Otherwise on a timer
  saplings.set(i, { wave: wphase === 'fight' ? wave + 1 : wave + 1, at: time + RS.saplingGrowSeconds });
  say(m, 'Planted', '#6fae4a');
  sfx('plant');
}
function growSaplings(test) {
  for (const [i, s] of saplings) {
    if (!test(s)) continue;
    const tx = i % MW,
      ty = (i / MW) | 0;
    if (party.some(p => Math.floor(p.x) === tx && Math.floor(p.y) === ty)) continue; // wait until nobody stands on it
    map[i] = 2;
    saplings.delete(i);
    flowT = 0;
  }
}
