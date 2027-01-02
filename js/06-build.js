// Fortifications for zombie waves (wall, gate, barricade, spikes, platform, steps, ballista, brazier, piano), trees and seeds.
// How they look is in js/12-forts.js.
// ---------- fortifications ----------
// One piece per tile. Walls, gates and barricades reach out to their neighbours ("arms"), straight or at 45 degrees, so
// a drawn line closes by itself. `floor` pieces are walked on; `rise` is how far they lift whoever stands there.
// A placed piece is a plan until someone has worked on it; plans block nothing and nothing can hurt them.
/** Building belongs to zombie waves (and the dev test). */
const canBuild = () => wavesMode();
function makeFort(kind, mat, x, y, a = 0, built = true) {
  const d = BU[kind];
  const grade = fortGrade(), // stronger with the party's experience (js/54-wavetiers.js)
    hp = (d.hp || d[mat + 'Hp']) * grade;
  const effortMax = d.buildSeconds || BU.effortSeconds;
  return {
    kind,
    mat: d.hp ? 'wood' : mat,
    d,
    x: Math.floor(x) + 0.5,
    y: Math.floor(y) + 0.5,
    aim: a,
    hp,
    maxhp: hp,
    grade,
    look: fortLook(),
    cd: 0,
    built: !!built,
    effort: built ? effortMax : 0,
    effortMax,
    turn: kind === 'steps' ? buildTurn : kind === 'piano' ? pianoTurn : null, // the way it was turned by hand
    up: null, // seconds of work done on adding iron, while that is under way
    owed: 0, // wood that repairs have used but not yet paid for
    arms: [],
  };
}
const fortTile = f => Math.floor(f.y) * MW + Math.floor(f.x);
/** The piece on a tile, or null. */
function fortOn(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null;
  const L = fortCells[ty * MW + tx];
  return L ? L[0] : null;
}
/** Does this piece stand in the way (as opposed to a plan, or something walked on)? */
const fortStands = f => f.built && !f.d.floor;
/** Height of the floor a piece was put on. */
function fortBase(f) {
  const tx = Math.floor(f.x),
    ty = Math.floor(f.y),
    dk = deckAt(tx, ty);
  return dk ? dk.z : elevAt(tx, ty);
}
/** How far a finished platform or its steps lift the floor of tile i. */
function fortRise(i) {
  const L = fortCells[i];
  return L && L[0].built ? L[0].d.rise || 0 : 0;
}
const JOINS = new Set(['wall', 'gate', 'barricade']);
/** The ways a joining piece on (tx, ty) reaches out. kindAt(x, y) names what stands or is planned on a tile. */
function fortArms(kind, tx, ty, kindAt) {
  if (!JOINS.has(kind)) return [];
  const on = (dx, dy) => JOINS.has(kindAt(tx + dx, ty + dy)),
    arms = [];
  for (let k = 0; k < 8; k++) {
    const dx = OX8[k],
      dy = OY8[k];
    // a corner needs no diagonal where two straight arms already meet
    if (on(dx, dy) && (k < 4 || !(on(dx, 0) || on(0, dy)))) arms.push([dx, dy]);
  }
  if (arms.length === 1) {
    // a gate always hangs straight, and a wall that ends at a rock, tree or crate runs up to it
    const [dx, dy] = arms[0];
    if (kind === 'gate' || solid(tx - dx, ty - dy)) arms.push([-dx, -dy]);
  }
  return arms.length
    ? arms
    : [
        [1, 0],
        [-1, 0],
      ];
}
const kindOnTile = (tx, ty) => {
  const f = fortOn(tx, ty);
  return f ? f.kind : '';
};
function refreshFortArms(f) {
  const tx = Math.floor(f.x),
    ty = Math.floor(f.y);
  for (let y = ty - 1; y <= ty + 1; y++)
    for (let x = tx - 1; x <= tx + 1; x++) {
      const o = fortOn(x, y);
      if (o && o.kind !== 'barrier') o.arms = fortArms(o.kind, x, y, kindOnTile);
    }
}
/**
 * What it costs. Iron pieces are wooden ones with iron on them, so they take both; a ballista also takes the party's
 * mana. ironOnly: adding iron to a wooden piece that is already there.
 */
function costOf(f, ironOnly = false) {
  const d = f.d;
  /** @type {Record<string, number>} */
  const c = ironOnly ? {} : { wood: d.woodCost };
  const engineer = partyHas(isEngineer); // iron walls take less iron, and a ballista needs nobody's mana
  if (d.ironCost && (ironOnly || d.hp || f.mat === 'iron'))
    c.iron = d.hp || !engineer ? d.ironCost : Math.ceil(d.ironCost * WORKS.ironCost);
  if (d.manaCost && !engineer) c.mana = d.manaCost;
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
function payFort(cost) {
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'mana') spendMana(v);
    else res[k] -= v;
  }
}
const costText = c =>
  Object.entries(c)
    .map(([k, v]) => v + ' ' + k)
    .join(' ');
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay,
    l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
/** How far a circle sinks into the piece (<= 0: not touching). */
function fortPen(f, px, py, r) {
  if (f.d.floor) return r - Math.hypot(Math.max(0, Math.abs(px - f.x) - 0.5), Math.max(0, Math.abs(py - f.y) - 0.5));
  let d = Math.hypot(px - f.x, py - f.y);
  for (const [dx, dy] of f.arms) d = Math.min(d, segDist(px, py, f.x, f.y, f.x + dx / 2, f.y + dy / 2));
  return r + f.d.thickness / 2 - d;
}
const inFort = (f, px, py) => fortPen(f, px, py, 0) >= 0;
function addFort(f) {
  // a piece of a Divine Barrier can lie across a border, so it names every tile it touches
  for (const i of f.cells || [fortTile(f)]) (fortCells[i] || (fortCells[i] = [])).push(f);
  forts.push(f);
  refreshFortArms(f);
  queueFlowRebuild();
  markVisDirty();
}
function removeFort(f) {
  for (const i of f.cells || [fortTile(f)]) {
    const L = fortCells[i];
    if (!L) continue;
    const k = L.indexOf(f);
    if (k >= 0) L.splice(k, 1);
    if (!L.length) fortCells[i] = undefined;
  }
  forts = forts.filter(o => o !== f);
  refreshFortArms(f);
  queueFlowRebuild();
  markVisDirty();
}
function fortAt(px, py, pred) {
  const f = fortOn(Math.floor(px), Math.floor(py));
  return f && (!pred || pred(f)) && inFort(f, px, py) ? f : null;
}
/** Hurt a piece, whatever does it. */
/** `by`: the enemy who did it, where somebody did. */
function fortHit(f, dmg, by = null) {
  if (f.hp <= 0 || !f.built) return;
  if (f.kind === 'barrier') dmg = barrierHurt(f, dmg, by);
  else dmg *= pathFortMul(f);
  if (!dmg) return void (f.flash = 0.1);
  f.hp -= dmg;
  f.flash = 0.1;
  sfx(f.hp <= 0 ? 'fort_break' : 'fort_hit', f);
  if (f.hp <= 0) {
    if (f.kind === 'barrier') barrierShards(f);
    else fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.5, c: f.mat === 'iron' ? '#8fa3b8' : '#8a6a3a' });
    removeFort(f);
  }
}
/** Mend a piece by up to `amount` hp, whoever pays for it. Returns what it gained. */
function repairFort(f, amount) {
  if (!f.built || f.hp <= 0 || f.field) return 0;
  const was = f.hp;
  f.hp = Math.min(f.maxhp, f.hp + amount);
  return f.hp - was;
}
/** A shot that passes above the piece, or one fired from a platform right behind it. */
function shotOver(p, f) {
  const base = fortBase(f);
  if ((p.z || 0) > base + 1.3) return true;
  return p.z0 >= base + 1.4 && !!p.src && Math.hypot(p.src.x - f.x, p.src.y - f.y) < 2.5;
}

/** Which way steps rise (index into OX8 and OY8): as turned by hand, or up to the platform they touch. */
function stepsFace(f) {
  if (f.turn !== null) return f.turn;
  const tx = Math.floor(f.x),
    ty = Math.floor(f.y);
  return Math.max(
    0,
    [0, 1, 2, 3].findIndex(k => kindOnTile(tx + OX8[k], ty + OY8[k]) === 'platform')
  );
}
let pianoTurn = 2; // the side the keys are on: 2 south or 0 east, both toward the camera
/** Rotate key: a quarter turn for the steps or the piano under the cursor, or else for the ones about to be placed. */
function turnSteps() {
  const c = cursorTile(),
    f = fortOn(c.x, c.y),
    there = !!f && (f.kind === 'steps' || f.kind === 'piano') && Math.hypot(f.x - ctrl.x, f.y - ctrl.y) <= BU.range;
  const kind = there ? f.kind : buildPieces()[buildKind];
  if (kind === 'piano') {
    if (there) f.turn = f.turn ? 0 : 2;
    else pianoTurn = pianoTurn ? 0 : 2;
    return sfx('ui_click');
  }
  if (kind !== 'steps') return;
  const o = there ? f : makeFort('steps', buildMat, c.x, c.y, 0, false),
    round = [0, 2, 1, 3], // east, south, west, north
    next = round[(round.indexOf(stepsFace(o)) + 1) % 4];
  if (there) f.turn = next;
  else buildTurn = next;
  sfx('ui_click');
}

// ---------- planning: drawing lines of pieces ----------
// buildLine is the line being drawn: { x0, y0, x1, y1, remove, held }. held: let go of (by a finger) but not placed yet.
const cursorTile = () => ({ x: Math.floor(mouse.wx ?? mouse.x), y: Math.floor(mouse.wy ?? mouse.y) });
/** Only one of these at a time: the line just moves it. */
const singlePiece = kind => kind === 'gate' || kind === 'ballista' || kind === 'brazier' || kind === 'piano';
/** The tiles from (x0, y0) towards (x1, y1), straight or at an exact 45 degrees. */
function lineTiles(x0, y0, x1, y1) {
  let dx = x1 - x0,
    dy = y1 - y0;
  const ax = Math.abs(dx),
    ay = Math.abs(dy);
  if (ax > 2 * ay) dy = 0;
  else if (ay > 2 * ax) dx = 0;
  const n = Math.min(BU.lineLength - 1, Math.max(Math.abs(dx), Math.abs(dy))),
    out = [];
  for (let k = 0; k <= n; k++) out.push({ x: x0 + Math.sign(dx) * k, y: y0 + Math.sign(dy) * k });
  return out;
}
/** Tiles under the line being drawn, or the one under the cursor. */
function plannedTiles() {
  const c = cursorTile(),
    L = buildLine;
  if (!L) return [c];
  if (!L.held) {
    L.x1 = c.x;
    L.y1 = c.y;
  }
  return singlePiece(buildPieces()[buildKind]) && !L.remove
    ? [{ x: L.x1, y: L.y1 }]
    : lineTiles(L.x0, L.y0, L.x1, L.y1);
}
/** Why a piece can't go on its tile, or null. have: what is left to spend. */
function canPlace(f, have = { wood: res.wood, iron: res.iron, mana: partyMana() }) {
  const tx = Math.floor(f.x),
    ty = Math.floor(f.y),
    old = fortOn(tx, ty);
  if (!ctrl || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) return 'Too far';
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || solidAt(f.x, f.y)) return 'Blocked';
  if (f.d.rise && deckAt(tx, ty)) return 'Not on a bridge';
  if (f.kind === 'piano' && !old && forts.filter(o => o.kind === 'piano').length >= party.filter(isBard).length)
    return 'One piano for each bard';
  f.swap = f.iron = null;
  if (old) {
    if (old.kind === f.kind && old.mat === 'wood' && f.mat === 'iron' && old.up === null) f.iron = old;
    else if (old.kind === 'wall' && f.kind === 'gate') f.swap = old;
    else return 'Taken';
  }
  for (const [k, v] of Object.entries(costOf(f, !!f.iron))) if (have[k] < v) return 'Need ' + v + ' ' + k;
  return null;
}
/** Everything the cursor would place now: pieces with `why` they can't be, and the cost of those that can. */
function plannedForts() {
  const have = { wood: res.wood, iron: res.iron, mana: partyMana() },
    kind = buildPieces()[buildKind] || PIECES[0],
    tiles = plannedTiles(),
    planned = new Set(tiles.map(t => t.x + ',' + t.y)),
    kindAt = (x, y) => (planned.has(x + ',' + y) ? kind : kindOnTile(x, y));
  /** @type {Record<string, number>} */
  const cost = {};
  const out = tiles.map(t => {
    const f = makeFort(kind, buildMat, t.x, t.y, 0, false);
    f.arms = fortArms(kind, t.x, t.y, kindAt);
    f.why = canPlace(f, have);
    if (!f.why)
      for (const [k, v] of Object.entries(costOf(f, !!f.iron))) {
        have[k] -= v;
        cost[k] = (cost[k] || 0) + v;
      }
    return f;
  });
  return { forts: out, cost };
}
/** Put down what is planned. True when at least one piece went down. */
function placeForts() {
  const P = plannedForts();
  buildLine = null;
  let n = 0;
  for (const f of P.forts) {
    const why = canPlace(f); // again: the swap below changes what there is
    if (why) continue;
    if (f.swap) takeDown(f.swap);
    payFort(costOf(f, !!f.iron));
    if (f.iron) f.iron.up = 0;
    else addFort(f);
    n++;
  }
  if (!n) {
    say(ctrl, P.forts[0].why || 'Blocked', '#e14b4b', 0.8);
    sfx('build_denied');
    return false;
  }
  sfx('build_place');
  return true;
}
/** Remove a piece and give back part of what it cost. */
function takeDown(f) {
  if (f.field) return {};
  const back = {};
  for (const [k, v] of Object.entries(costOf(f)))
    if (k !== 'mana') {
      back[k] = Math.floor(v * (f.built ? (BU.refund * f.hp) / f.maxhp : 1));
      res[k] += back[k];
    }
  if (f.up !== null) {
    const iron = costOf(f, true).iron; // it was not on the piece yet
    back.iron = (back.iron || 0) + iron;
    res.iron += iron;
  }
  removeFort(f);
  return back;
}
function removeForts() {
  const total = {};
  let n = 0;
  for (const t of plannedTiles()) {
    const f = fortOn(t.x, t.y);
    if (!f || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) continue;
    for (const [k, v] of Object.entries(takeDown(f))) if (v) total[k] = (total[k] || 0) + v;
    n++;
  }
  buildLine = null;
  if (!n) return;
  sfx('build_remove');
  if (Object.keys(total).length) say(ctrl, '+' + costText(total), '#f0ede4');
}
function startLine(remove) {
  const c = cursorTile();
  buildLine = { x0: c.x, y0: c.y, x1: c.x, y1: c.y, remove, held: false };
}
function endLine() {
  if (!buildLine || buildLine.held) return;
  if (buildLine.remove) removeForts();
  else placeForts();
}

// ---------- work: building, adding iron, repairs ----------
/** What a piece still needs: 'build', 'iron', 'repair' or ''. */
function fortNeeds(f) {
  if (f.field) return ''; // a turret or barricade set down with an ability
  if (!f.built) return 'build';
  if (f.up !== null) return 'iron';
  return f.hp < f.maxhp - 0.5 && (res.wood > 0 || f.owed < 0) ? 'repair' : '';
}
/** Whether this party member can build or repair fortifications (Barbarian cannot). */
const memberCanBuild = m => !!(m && m.c && m.c.canBuild !== false);
/** m works on the piece for dt seconds. False when there is nothing to do. */
function workOn(f, m, dt) {
  if (!memberCanBuild(m)) return false;
  const job = fortNeeds(f);
  if (!job) return false;
  if (job === 'repair' && isCarpenter(m)) dt *= WORKS.carpenterRepair;
  else dt *= isCarpenter(m) && hasSpike(m) ? SPK().carpenterBuild || WORKS.carpenterBuild : isEngineer(m) ? 1.25 : 1;
  if (job === 'repair' && pathHas(m, 'quickHands')) dt *= 1 + PSK().quickHands.repair;
  f.workT = time + 0.15;
  if (rnd() < dt * 7) fx.push({ kind: 'spark', x: f.x, y: f.y, t: 0.16 });
  if (job === 'repair') {
    // paid a whole piece of wood ahead at a time
    const got = repairFort(f, (f.maxhp / BU.repairSeconds) * dt);
    if (got > 0 && typeof traitAdd === 'function' && traitAdd(m, 'repairSta'))
      m.sta = Math.min(maxSta(m), m.sta + traitAdd(m, 'repairSta') * (got / Math.max(1, f.maxhp)));
    f.owed += (got / f.maxhp) * f.d.woodCost * BU.repairCost;
    if (f.owed > 0) {
      f.owed--;
      res.wood--;
    }
    return true;
  }
  if (job === 'iron') {
    f.up += dt;
    if (f.up < f.effortMax) return true;
    f.up = null;
    f.mat = 'iron';
    f.hp += f.d.ironHp * f.grade - f.maxhp;
    f.maxhp = f.d.ironHp * f.grade;
  } else {
    f.effort = Math.min(f.effortMax, f.effort + dt);
    if (f.effort < f.effortMax) return true;
    f.built = true;
    if (!f.d.hp && f.mat === 'wood' && partyHas(isCarpenter)) f.maxhp = Math.round(f.maxhp * WORKS.woodHp);
    f.hp = f.maxhp;
  }
  f.by = m; // what a ballista or spikes kill counts for their builder
  queueFlowRebuild();
  sfx('build_place', f);
  fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.4, c: f.mat === 'iron' ? '#8fa3b8' : '#d8b878' });
  return true;
}
/** The nearest piece m could work on from where they stand: plans first. */
function nearestWork(m, reach = 2.6) {
  let best = null,
    bd = Infinity;
  for (const f of forts) {
    const d = Math.hypot(f.x - m.x, f.y - m.y),
      job = d <= reach && fortNeeds(f),
      v = d + (job === 'repair' ? reach : 0);
    if (job && v < bd) {
      bd = v;
      best = f;
    }
  }
  return best;
}
/** Which pieces each companion found no way to, and until when; another companion may still reach them. */
const noWay = new WeakMap();
function setNoWay(m, f, seconds) {
  if (!noWay.has(m)) noWay.set(m, new WeakMap());
  noWay.get(m).set(f, time + seconds);
}
/** Holding the interact key works on whatever is closest. */
function tickBuildEffort(m, dt) {
  if (!memberCanBuild(m) || m.hp <= 0 || invOpen || radial || prayerBook || orderMenu || skillsOpen || book || healRad)
    return false;
  if (!keys[KB.interact] || !forts.length || !canBuild()) return false;
  const f = nearestWork(m);
  return !!f && workOn(f, m, dt);
}
/** A companion with nothing to fight builds and repairs near you. True while they are at it. */
function aiBuild(m, sp, dt) {
  if (!forts.length || !canBuild() || !memberCanBuild(m)) return false;
  let J = m.job;
  if (J && (!forts.includes(J.f) || !fortNeeds(J.f) || Math.hypot(J.f.x - ctrl.x, J.f.y - ctrl.y) > BU.helpRange + 3))
    J = m.job = null;
  if (!J) {
    if (time < (m.jobT || 0)) return false;
    m.jobT = time + 0.4 + rnd() * 0.3;
    let best = null,
      bv = Infinity;
    for (const f of forts) {
      const job = fortNeeds(f);
      if (!job || (noWay.get(m)?.get(f) || 0) > time || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.helpRange) continue;
      if (f.breachT > time && breachDangerNear(f)) continue;
      const v =
        Math.hypot(f.x - m.x, f.y - m.y) +
        (job === 'repair' ? 4 : 0) +
        3 * party.filter(p => p !== m && p.job && p.job.f === f).length -
        fortBreachScore(f);
      if (v < bv) {
        bv = v;
        best = f;
      }
    }
    if (!best) return false;
    const path = findPath(m.x, m.y, best.x, best.y, (x, y) => Math.hypot(x + 0.5 - best.x, y + 0.5 - best.y) <= 2.1);
    if (!path) {
      setNoWay(m, best, 6);
      return false;
    }
    J = m.job = { f: best, path, at: 0, stuck: 0 };
  }
  const { f } = J;
  m.face = Math.atan2(f.y - m.y, f.x - m.x);
  if (J.at >= J.path.length || Math.hypot(f.x - m.x, f.y - m.y) <= 2.1) return workOn(f, m, dt);
  const p = J.path[J.at],
    d = Math.hypot(p.x - m.x, p.y - m.y);
  if (d < 0.15) {
    J.at++;
    return true;
  }
  const step = Math.min(d, sp * dt),
    x = m.x,
    y = m.y;
  m.face = Math.atan2(p.y - m.y, p.x - m.x);
  moveBody(m, ((p.x - x) / d) * step, ((p.y - y) / d) * step);
  J.stuck = Math.hypot(m.x - x, m.y - y) < step * 0.3 ? J.stuck + dt : 0;
  if (J.stuck > 1) {
    setNoWay(m, f, 3);
    m.job = null;
  }
  return true;
}
/** Standing on a platform, above whatever is attacking. */
const perched = m => forts.length > 0 && (m.z || 0) > 0.9 && fortRise(Math.floor(m.y) * MW + Math.floor(m.x)) >= 1;
/** Spikes hurt and slow every enemy on them, and wear out doing it. */
function updateSpikes(dt) {
  const S = BU.spikes;
  if (Math.floor(time / S.every) === Math.floor((time - dt) / S.every)) return;
  for (const e of ents) {
    if (e.hp <= 0 || airZ(e) > 0.2) continue;
    const f = fortOn(Math.floor(e.x), Math.floor(e.y));
    if (!f || !f.built || f.kind !== 'spikes') continue;
    e.slowT = Math.max(e.slowT || 0, S.every + 0.2);
    if (f.by) e.lastBy = f.by;
    damage(e, S[f.mat + 'Damage'] * fortSkill(), { x: f.x, y: f.y }, { by: f.by, kb: 0, die: 'impale' });
    fortHit(f, S.wear * f.grade);
  }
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
  queueFlowRebuild();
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
    queueFlowRebuild();
  }
}
