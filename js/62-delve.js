// The Dungeons mode: a run down through areas of floors, each new every time, with a boss at the bottom of each area.
// Death ends the run. What a floor holds beyond plain rooms: a den whose leader carries the vault key, a locked vault
// chest, a fountain, graves, a walled-off secret room, spike traps and mimics. Layout is js/04-world.js, furniture
// js/48-dungeon.js. Numbers: `dungeon` in data/defaults.json. Campaign dungeons use none of this.

const DG = D.dungeon;
/** The areas from the top down: every entry of `dungeon` that has floors. */
const DELVE_AREAS = /** @type {(typeof DG.mines)[]} */ (Object.values(DG).filter(a => a && typeof a === 'object'));
const DELVE_FLOORS = DELVE_AREAS.reduce((n, a) => n + a.floors, 0);
/** This run (null outside Dungeons). Plain data, so a bug file can hold it.
 * @type {{ seed: number, fallen: any[], kills: number, bosses: number, seconds: number, won: boolean, cause: string,
 *   bestBefore: number, floor: any } | null} */
let delve = null;

const delving = () => mode === 'dungeon' && !story;
function newDelve(seed = Math.floor(rnd() * 0x7fffffff)) {
  return { seed, fallen: [], kills: 0, bosses: 0, seconds: 0, won: false, cause: '', bestBefore: best, floor: null };
}
/** The area floor n is in, and which floor of that area it is. Past the last floor the last area goes on. */
function areaAt(n = depth) {
  let left = Math.max(1, n);
  for (const A of DELVE_AREAS) {
    if (left <= A.floors) return { A, at: left, last: left === A.floors };
    left -= A.floors;
  }
  const A = DELVE_AREAS[DELVE_AREAS.length - 1],
    at = ((left - 1) % A.floors) + 1;
  return { A, at, last: at === A.floors };
}
/** Whether this floor has a boss, whose death opens the way down. */
const bossFloor = () => delving() && depth > 0 && areaAt().last;
/** The seed of a floor's layout: the same all through one run, different in the next. */
const delveSeed = n => (Math.imul(delve.seed ^ 0x2545f491, 31) + Math.imul(n, 7919)) | 0;

// ---------- the look of an area ----------
const areaPalettes = new Map();
/** The room palettes of the floor you are on: the usual ones, stained with the area's colour. */
function dungeonPalettes() {
  if (!delving() || depth < 1) return DUNGEON_PALETTES;
  const { A } = areaAt();
  let list = areaPalettes.get(A);
  if (!list) {
    const mix = c =>
      '#' +
      [1, 3, 5]
        .map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.72 + parseInt(A.tint.slice(i, i + 2), 16) * 0.28))
        .map(v => v.toString(16).padStart(2, '0'))
        .join('');
    list = DUNGEON_PALETTES.map(P => ({
      id: P.id,
      floor: P.floor.map(mix),
      wallTop: mix(P.wallTop),
      wallL: tone(mix(P.wallL), 0.85),
      wallR: tone(mix(P.wallR), 0.85),
    }));
    areaPalettes.set(A, list);
  }
  return list;
}
const dungeonPaletteAt = (x, y) => dungeonPalettes()[dungeonPalAt(x, y)] || dungeonPalettes()[0];

// ---------- building a floor ----------
/** Coming down: whoever died is back on their feet for the new floor. */
function delveArrive() {
  if (!delve) delve = newDelve();
  for (const m of delve.fallen.splice(0)) {
    m.hp = Math.max(1, Math.round(m.maxhp * DG.reviveHealth));
    m.stunT = m.burn = m.slowT = 0;
    m.atk = null;
    m.ai = true;
    party.push(m);
  }
}
/** Give the plain rooms something to be about, before anything is put in them. */
function assignRoomKinds(rooms, start, seed) {
  const lr = mulberry32(seed ^ 0x1d3a77),
    plain = rooms.filter(r => r !== start && r.role === 'standard');
  start.kind = 'camp';
  for (const kind of ['den', 'shrine', 'graves']) {
    if (!plain.length) return;
    plain.splice(Math.floor(lr() * plain.length), 1)[0].kind = kind;
  }
}
/** How many foes room r starts with. */
function roomFoes(r) {
  if (r.role === 'hatch' && bossFloor()) return 0;
  const more = (party.length - 1) * DG.foesPerMember + (r.kind === 'den' ? DG.denFoes : 0);
  return Math.round(ri(DG.foesPerRoom, FL.maxEnemiesPerRoom) + more);
}
const lastFoe = () => ents[ents.length - 1];
function spawnRoomFoes(r) {
  for (let k = roomFoes(r); k > 0; k--) {
    for (let t = 0; t < 12; t++) {
      const x = ri(r.x + 2, r.x + r.w - 3),
        y = ri(r.y + 2, r.y + r.h - 3);
      if (map[y * MW + x] !== 3 || ents.some(e => Math.hypot(e.x - x - 0.5, e.y - y - 0.5) < 0.9)) continue;
      spawnEnemy(pickEnemy(), x + 0.5, y + 0.5);
      break;
    }
  }
}
/** Foes, the key bearer and the boss. Runs before the furniture, which keeps clear of them. */
function populateDelve(rooms, start) {
  delve.floor = {
    key: false,
    bearer: null,
    boss: null,
    open: !bossFloor(),
    secret: null,
    spikes: [],
    blasts: [],
    pool: 0,
  };
  for (const r of rooms) {
    if (r === start) continue;
    const from = ents.length;
    spawnRoomFoes(r);
    if (r.kind === 'den' && ents.length > from) {
      const e = ents[from];
      e.marked = e.bearer = true;
      e.hp = e.maxhp = e.maxhp * DG.keyBearerHealth;
      e.b = { ...e.b, damage: e.b.damage * 1.2, size: e.b.size * 1.12, big: 1.12 };
      e.r = e.b.size;
    }
  }
  const hatch = rooms.find(r => r.role === 'hatch');
  if (bossFloor()) spawnBoss(hatch.cx + 0.5, hatch.cy + 0.5);
}
function spawnBoss(x, y) {
  const { A } = areaAt();
  spawnEnemy(EN[A.boss] ? A.boss : 'brute', x, y);
  const e = lastFoe();
  e.boss = e.marked = true;
  e.hp = e.maxhp = A.bossHealth * (1 + DG.bossHealthPerMember * (party.length - 1));
  e.b = { ...e.b, name: A.bossName, ai: A.bossAi, damage: A.bossDamage, size: Math.min(0.72, e.b.size * A.bossSize), big: A.bossSize }; // prettier-ignore
  e.r = e.b.size;
  e.maxSta = e.sta = 160;
  e.called = 0;
  e.moveT = 4;
  return e;
}
/** Once the rooms are built and furnished: vault, mimics, pools, traps and what each kill is worth. */
function dressDelve(sx, sy) {
  const F = delve.floor,
    { A } = areaAt(),
    vault = dungeonRooms.find(r => r.role === 'treasure'),
    chests = props.filter(p => p.type === 'chest'),
    lock = vault && chests.find(p => roomHas(vault, p.x, p.y));
  // the raised floors were laid round the containers, which left each one down a hole
  for (const p of props) {
    const i = p.y * MW + p.x,
      beside = [i + 1, i - 1, i + MW, i - MW].filter(j => map[j] === 3).map(j => elev[j]);
    if (beside.length && !beside.includes(elev[i])) elev[i] = Math.min(...beside);
  }
  // columns, steps and fountains went up after the foes were placed: nobody starts inside one
  for (const e of ents) {
    if (!collides(e.x, e.y, e.r, elevAt(Math.floor(e.x), Math.floor(e.y)))) continue;
    const at = openNear(e.x, e.y, e.r);
    if (at) [e.x, e.y] = at;
    e.sx = e.x;
    e.sy = e.y;
    e.z = elevAt(Math.floor(e.x), Math.floor(e.y));
  }
  const bearer = ents.some(e => e.bearer);
  if (lock) {
    lock.locked = bearer;
    fillMainChest(lock, 3);
  }
  for (const p of chests) {
    if (p === lock || p.secret) continue;
    // never an empty chest: a mimic is the only bad surprise
    if (!p.inv.length) fillContainer(p, 1);
    if (depth > 1 && rnd() < DG.mimicChance) p.mimic = true;
  }
  // a container a column or a notched corner shut in is no use to anyone, nor is one that shuts an alcove off
  const sides = p => [1, -1, MW, -MW].map(d => p.y * MW + p.x + d);
  let R = delveReach(sx, sy);
  for (const p of props.slice()) {
    if (p.secret) continue;
    const open = sides(p).some(i => R[i]),
      seals = p !== lock && sides(p).some(i => map[i] === 3 && !R[i] && !(prefabSolidCells[i] || []).length);
    if (open && !seals) continue;
    props.splice(props.indexOf(p), 1);
    map[p.y * MW + p.x] = 3;
    if (open) R = delveReach(sx, sy);
  }
  const spot = (w, d, inside = false) => {
    for (let t = 0; t < 250; t++) {
      const x = ri(3, MW - 4 - w),
        y = ri(3, MH - 4 - d);
      if (inside && dungeonRoomIndexAt(x, y) < 0) continue;
      if (Math.hypot(x - sx, y - sy) > 7 && dungeonSpotFree(x, y, w, d, sx, sy)) return [x, y];
    }
    return null;
  };
  if (A.wet)
    for (let k = 0; k < 10; k++) {
      const w = ri(2, 4),
        d = ri(2, 3),
        at = spot(w, d, true);
      if (at) for (let y = at[1]; y < at[1] + d; y++) for (let x = at[0]; x < at[0] + w; x++) map[y * MW + x] = 11;
    }
  for (let k = 0; k < DG.trapsPerFloor; k++) {
    const at = spot(1, 1);
    if (at) F.spikes.push({ x: at[0], y: at[1], z: elevAt(at[0], at[1]), t: 0, up: 0, rest: 0 });
  }
  // Clearing a floor is worth the levels between it and the next one, whatever the party and the count
  const weight = e => (e.boss ? 0 : (e.b.xp || 1) * (e.bearer ? 2 : 1)),
    all = ents.reduce((n, e) => n + weight(e), 0) || 1,
    boss = ents.some(e => e.boss) ? DG.bossXpShare : 0;
  for (const e of ents) e.xpPart = e.boss ? boss : ((1 - boss) * weight(e)) / all;
  F.pool = floorXp(depth);
}
/** The tiles that can be walked to from (sx, sy). */
function delveReach(sx, sy) {
  const R = new Uint8Array(MW * MH),
    q = [sy * MW + sx];
  R[q[0]] = 1;
  for (const i of q)
    for (const j of [i + 1, i - 1, i + MW, i - MW]) {
      if (R[j] || (map[j] !== 3 && map[j] !== 5 && map[j] !== 11) || Math.abs(elev[j] - elev[i]) > 0.51) continue;
      if (prefabSolidCells[j] && prefabSolidCells[j].length) continue;
      R[j] = 1;
      q.push(j);
    }
  return R;
}
const floorLevel = n => clamp(Math.round(1 + Math.max(0, n - 1) * SC.levelsPerFloor), 1, LV.maxLevel);
function floorXp(n) {
  let sum = 0;
  const from = Math.min(floorLevel(n), LV.maxLevel - 1);
  for (let l = from; l < Math.max(from + 1, floorLevel(n + 1)); l++) sum += xpNeed(l);
  return sum;
}
/**
 * A small chamber behind a cracked wall, dug where a room has solid stone to its north or west (the walls you can see
 * the face of). Runs before the palettes are painted.
 */
function digSecret(seed) {
  const lr = mulberry32(seed ^ 0x77e1),
    order = dungeonRooms.map(r => [lr(), r]).sort((a, b) => a[0] - b[0]);
  const stone = (x0, y0, w, h) => {
    if (x0 < 1 || y0 < 1 || x0 + w > MW - 1 || y0 + h > MH - 1) return false;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (map[y * MW + x] !== 1) return false;
    return true;
  };
  for (const [, r] of order)
    for (const north of lr() < 0.5 ? [true, false] : [false, true])
      for (let k = 3; k < (north ? r.w : r.h) - 3; k++) {
        // the door tile, the open floor before it, and the chamber with a layer of stone all round
        const dx = north ? r.x + k : r.x - 1,
          dy = north ? r.y - 1 : r.y + k,
          fx = north ? dx : dx + 1,
          fy = north ? dy + 1 : dy,
          cx = north ? dx - 1 : dx - 3,
          cy = north ? dy - 3 : dy - 1;
        if (map[fy * MW + fx] !== 3 || prefabSolidCells[fy * MW + fx] || deckAt(fx, fy)) continue;
        if (!stone(cx - 1, cy - 1, 5, 5)) continue;
        const z = elev[fy * MW + fx];
        for (let y = cy; y < cy + 3; y++)
          for (let x = cx; x < cx + 3; x++) {
            map[y * MW + x] = 3;
            elev[y * MW + x] = z;
          }
        elev[dy * MW + dx] = z;
        const chest = addProp('chest', cx + 1, cy + (north ? 0 : 1));
        if (chest) {
          chest.secret = true;
          fillMainChest(chest, DG.secretRolls);
        }
        delve.floor.secret = { door: [dx, dy], north, x: cx, y: cy, w: 3, h: 3, open: false };
        return;
      }
}

// ---------- things to use ----------
/** What F does here: { x, y, z, text, use }, or null. */
function delveThing(m) {
  const T = delveNear(m),
    p = T && nearProp(m);
  // a container only gets the key when it is the nearer of the two
  return p && Math.hypot(p.x + 0.5 - m.x, p.y + 0.5 - m.y) < Math.hypot(T.x - m.x, T.y - m.y) - 0.01 ? null : T;
}
function delveNear(m) {
  if (!delving() || !delve || !delve.floor || depth < 1 || !m) return null;
  const near = (x, y, r = 1.7) => Math.hypot(x - m.x, y - m.y) < r,
    S = delve.floor.secret;
  if (S && !S.open && near(S.door[0] + 0.5, S.door[1] + 0.5, 1.6))
    return {
      x: S.door[0] + 0.5,
      y: S.door[1] + 0.5,
      z: (m.z || 0) + 1.2,
      text: 'BREAK THE CRACKED WALL',
      use: breakSecret,
    };
  for (const o of dungeonDecor) {
    if ((o.kind !== 'fountain' && o.kind !== 'grave') || o.used) continue;
    if (!near(o.x + o.w / 2, o.y + o.d / 2, 1.8)) continue;
    const at = { x: o.x + o.w / 2, y: o.y + o.d / 2, z: o.z + 1 };
    if (o.kind === 'fountain') return { ...at, text: 'DRINK', use: () => drinkFountain(o, m) };
    return { ...at, text: 'DIG UP THE GRAVE', use: () => digGrave(o, m) };
  }
  return null;
}
function delveInteract() {
  const T = delveThing(ctrl);
  if (T) T.use();
  return !!T;
}
/** F on a container in Dungeons: true when it did not simply open. */
function delveOpen(p) {
  if (!delving()) return false;
  if (p.mimic) {
    springMimic(p);
    return true;
  }
  if (!p.locked) return false;
  if (!delve.floor.key) {
    say(ctrl, 'Locked. Someone on this floor has the key', '#e3c26a', 1.6);
    sfx('ui_denied');
    return true;
  }
  p.locked = delve.floor.key = false;
  sfx('container_open', ctrl);
  return false;
}
function breakSecret() {
  const S = delve.floor.secret,
    [x, y] = S.door;
  S.open = true;
  map[y * MW + x] = 3;
  dungeonDecor.push({ kind: 'bones', x: S.x, y: S.y + 2, w: 1, d: 1, z: elev[y * MW + x] });
  sfx('fort_break', { x, y });
  joltCamera(0.5);
  for (let k = 0; k < 3; k++) fx.push({ kind: 'puff', x: x + 0.2 + k * 0.3, y: y + 0.5, t: 0.5, c: '#8a857a' });
  lightReach.clear();
  flowT = 0;
  banner('SECRET ROOM', '#e3c26a');
}
function drinkFountain(o, m) {
  o.used = true;
  sfx('step_water', m);
  const roll = rnd();
  if (roll < DG.fountainFoul) {
    say(m, 'Foul water', '#a8d65c', 1.6);
    m.hp = Math.max(1, m.hp - Math.round(m.maxhp * DG.fountainFoulDamage));
    m.hurtT = 0.2;
    return;
  }
  if (roll < DG.fountainFoul + DG.fountainGift) {
    say(m, 'You feel wiser', '#7fe3ff', 1.6);
    addXp(m, xpNeed(Math.min(m.level, LV.maxLevel - 1)) * 0.5);
    return;
  }
  say(m, 'Refreshed', '#7ee07e', 1.6);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  if (m.maxmana) m.mana = m.maxmana;
  sfx('heal_item', m);
}
function digGrave(o, m) {
  o.used = true;
  sfx('step_dirt', m);
  const x = o.x + 0.5,
    y = o.y + 1.5;
  fx.push({ kind: 'puff', x, y: o.y + 0.9, t: 0.5, c: '#5a4a38' });
  dropCoins(x, o.y + 0.9, o.z, scaledCoins(5, 15));
  if (rnd() < DG.graveItemChance) {
    const id = rnd() < 0.5 ? rollWeapon() : tableItem();
    if (id) addFloorItem(id, x, y, o.z + 0.4, 0, 0.6, 2.2);
  }
  if (rnd() < DG.graveUndead) {
    const e = summonNear('undead', x, y);
    if (e) say(e, 'Disturbed', '#e14b4b', 1.2);
  }
}
/** The chest was never a chest. It keeps its loot until it dies. */
function springMimic(p) {
  props.splice(props.indexOf(p), 1);
  map[p.y * MW + p.x] = 3;
  spawnEnemy('mimic', p.x + 0.5, p.y + 0.5);
  const e = lastFoe();
  e.z = elevAt(p.x, p.y);
  e.aggro = true;
  e.hoard = { items: p.inv.map(i => i.id), coins: p.coins || 0 };
  e.xpPart = 0.06;
  say(e, 'Mimic!', '#e14b4b', 1.4);
  sfx('enemy_windup', e);
}
/** The centre of the nearest free floor tile to (x, y) that a body of radius r fits on, or null. */
function openNear(x, y, r) {
  let best = null,
    bd = 1e9;
  for (let ty = Math.floor(y) - 4; ty <= y + 4; ty++)
    for (let tx = Math.floor(x) - 4; tx <= x + 4; tx++) {
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d >= bd || tileAt(tx, ty) !== 3 || collides(tx + 0.5, ty + 0.5, r, elevAt(tx, ty))) continue;
      bd = d;
      best = [tx + 0.5, ty + 0.5];
    }
  return best;
}
/** An awake foe that came from nowhere, worth no XP, near (x, y). */
function summonNear(type, x, y) {
  for (let r = 0; r < 5; r += 0.5)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8 + r * 0.13) * Math.PI * 2,
        px = x + Math.cos(a) * r,
        py = y + Math.sin(a) * r,
        t = tileAt(Math.floor(px), Math.floor(py));
      if (
        (t !== 3 && t !== 5) ||
        collides(px, py, EN[type].size, elevAt(Math.floor(px), Math.floor(py))) ||
        !los(x, y, px, py)
      )
        continue;
      spawnEnemy(type, px, py);
      const e = lastFoe();
      e.z = elevAt(Math.floor(px), Math.floor(py));
      e.aggro = true;
      e.xpPart = 0;
      fx.push({ kind: 'puff', x: px, y: py, t: 0.5, c: '#8a857a' });
      return e;
    }
  return null;
}

// ---------- bosses ----------
const bossMoves = () => areaAt().A.bossMoves.split(',').map(s => s.trim()); // prettier-ignore
/** The boss's own moves, on top of what its archetype does (js/41-foes.js). */
function tickBoss(e, dt) {
  if (!e.aggro || e.hp <= 0) return;
  // a boss shakes a stun off quickly, so it can't be held in one
  if (e.st === 'stun') {
    e.t = Math.min(e.t, 0.6);
    e.stunT = Math.min(e.stunT, 0.6);
    return;
  }
  e.moveT -= dt;
  if (e.st !== 'chase') return;
  const share = e.hp / e.maxhp;
  if (!e.angry && share < 1 / 3) {
    e.angry = true;
    e.b = { ...e.b, speed: e.b.speed * 1.25, windup: e.b.windup * 0.8, recover: e.b.recover * 0.75 };
    say(e, 'Enraged', '#e14b4b', 1.6);
  }
  if (e.called < 2 && share < (2 - e.called) / 3) {
    e.called++;
    return foeWind(e, 'call', 1);
  }
  if (e.moveT > 0) return;
  e.moveT = e.angry ? 4.5 : 6.5;
  const moves = bossMoves(),
    move = moves[Math.floor(rnd() * moves.length)];
  foeWind(e, move, move === 'volley' ? 0.9 : 0.7);
}
/** The wind-up of a boss move ran out. False when it is not one of these. */
function bossSpecial(e, move) {
  if (move === 'call') {
    joltCamera(0.6);
    fx.push({ kind: 'ring', x: e.x, y: e.y, r: 3, t: 0.5, c: '#e14b4b' });
    const more = Math.floor((party.length - 1) * DG.summonsPerMember);
    let first = true;
    for (const [type, n] of /** @type {[string, number][]} */ (WT_splitList(areaAt().A.summon))) {
      for (let k = n + (first ? more : 0); k > 0; k--) if (EN[type]) summonNear(type, e.x, e.y);
      first = false;
    }
  } else if (move === 'quake') {
    // the ground bursts under everyone in turn: keep moving
    party.forEach((m, i) => {
      for (let k = 0; k < 3; k++)
        delve.floor.blasts.push({
          who: m,
          x: m.x,
          y: m.y,
          z: m.z || 0,
          r: 1.35,
          t: 0.8,
          wait: k * 0.55 + i * 0.1,
          by: e,
        });
    });
  } else if (move === 'volley') {
    const n = e.angry ? 16 : 12,
      turn = rnd() * Math.PI,
      speed = 6;
    sfx('mage_bolt', e);
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2,
        kind = e.b.bolt || 'earth',
        p = { x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, team: 'enemy', kind, dmg: e.b.damage * 0.6, life: 1.8, r: 0.14, src: e }; // prettier-ignore
      applyAim3D(p, aimProjectile3D(e, e.x + Math.cos(a) * 7, e.y + Math.sin(a) * 7, speed, { hintZ: e.z, angle: a }));
      projs.push(p);
    }
  } else if (move === 'blink') {
    // gone, and beside whoever stands furthest off
    const far = party.reduce((a, b) => (dist(b, e) > dist(a, e) ? b : a));
    fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.5, c: e.b.color });
    for (let k = 0; k < 12; k++) {
      const a = rnd() * Math.PI * 2,
        x = far.x + Math.cos(a) * 2.4,
        y = far.y + Math.sin(a) * 2.4;
      if (collides(x, y, e.r, elevAt(Math.floor(x), Math.floor(y))) || !los(far.x, far.y, x, y)) continue;
      e.x = x;
      e.y = y;
      e.z = elevAt(Math.floor(x), Math.floor(y));
      break;
    }
    fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.5, c: e.b.color });
  } else return false;
  return true;
}

// ---------- each frame ----------
function updateDelve(dt) {
  const F = delving() && delve && delve.floor;
  if (!F || depth < 1) return;
  if (F.boss === null) F.boss = ents.find(e => e.boss) || false;
  if (F.boss && F.boss.hp > 0) tickBoss(F.boss, dt);
  if (!F.open && (!F.boss || F.boss.hp <= 0)) {
    // the way down is under the boss: it opens once you are clear of it, so nobody falls past the loot
    const h = dungeonRooms.find(r => r.role === 'hatch');
    if (!h || Math.hypot(ctrl.x - h.cx - 0.5, ctrl.y - h.cy - 0.5) > 1.6) F.open = true;
  }
  tickSpikes(F, dt);
  for (const b of F.blasts) {
    if (b.wait > 0) {
      b.wait -= dt;
      b.x = b.who.x;
      b.y = b.who.y;
      b.z = b.who.z || 0;
      continue;
    }
    b.t -= dt;
    if (b.t > 0) continue;
    fx.push({ kind: 'ring', x: b.x, y: b.y, r: b.r, t: 0.4, c: '#d8c8a0' });
    sfx('fort_hit', b);
    for (const p of partyWithin(b.x, b.y, b.r - 0.2))
      if (airZ(p) < 0.35) damage(p, b.by.b.damage * 0.8, b.by, { kb: 3 });
  }
  keepIf(F.blasts, b => b.t > 0);
}
/** Spikes answer to players only, but they do not care whom they hit. */
function tickSpikes(F, dt) {
  const on = (o, s) => Math.floor(o.x) === s.x && Math.floor(o.y) === s.y && airZ(o) < 0.2;
  for (const s of F.spikes) {
    if (s.up > 0) s.up -= dt;
    if (s.rest > 0) s.rest -= dt;
    else if (s.t > 0) {
      s.t -= dt;
      if (s.t > 0) continue;
      s.up = 0.7;
      s.rest = 2.5;
      sfx('swing_dagger', { x: s.x + 0.5, y: s.y + 0.5 });
      const from = { x: s.x + 0.5, y: s.y + 0.5 };
      for (const o of [...party, ...ents]) if (o.hp > 0 && on(o, s)) damage(o, DG.trapDamage, from, { kb: 0 });
    } else if (party.some(m => (m === ctrl || !m.ai) && m.hp > 0 && on(m, s))) {
      s.t = DG.trapDelay;
      s.known = true;
      sfx('musket_cock', ctrl);
    }
  }
}
/** A foe died in Dungeons. */
function delveKill(e) {
  if (!delving() || !delve || !delve.floor) return;
  delve.kills++;
  if (e.bearer) {
    delve.floor.key = true;
    say(e, 'Vault key', '#e3c26a', 2);
    sfx('coin', e);
  }
  if (e.hoard) {
    if (e.hoard.coins) dropCoins(e.x, e.y, e.z || 0, e.hoard.coins);
    e.hoard.items.forEach((id, k) =>
      addFloorItem(id, e.x, e.y, (e.z || 0) + 0.4, Math.cos(k * 2.4), Math.sin(k * 2.4), 2.4)
    );
  }
  if (!e.boss) return;
  delve.bosses++;
  banner(e.b.name.toUpperCase() + ' SLAIN', '#e3c26a');
  joltCamera(1);
  const w = rollWeapon(LT.mainChestTierBonus + 1, 1);
  if (w) addFloorItem(w, e.x, e.y, (e.z || 0) + 0.6, 1, 1, 3);
  if (IT.health_potion) addFloorItem('health_potion', e.x, e.y, (e.z || 0) + 0.6, -1, 1, 3);
  dropCoins(e.x, e.y, e.z || 0, scaledCoins(60, 90));
  // nothing it called outlives it
  for (const o of ents) if (o !== e && o.xpPart === 0 && o.hp > 0) damage(o, o.hp * 100, e, { kb: 0 });
}
/** You stand on the way down. */
function takeStairs() {
  if (delving() && delve && delve.floor && depth > 0 && !godmode) {
    if (!delve.floor.open) {
      if (bannerT <= 0) banner('SEALED WHILE THE BOSS LIVES', '#e3b3ad');
      return;
    }
    if (depth >= DELVE_FLOORS) return delveOver(true);
  }
  sfx('descend');
  if (godmode) jumpToFloor(depth + 1);
  else {
    depth++;
    enterFloor();
  }
}
function saveBestDepth() {
  if (depth <= best || sandbox) return;
  best = depth;
  try {
    localStorage.setItem('wt-best', String(best));
  } catch (e) {}
}
/** The run is over: everyone fell, or the last boss did. */
function delveOver(won, m = null) {
  if (!delve) delve = newDelve();
  delve.won = won;
  delve.cause = (m && m.hurtBy) || '';
  delve.seconds = time;
  state = 'dead';
  saveBestDepth();
}

// ---------- drawing ----------
/** On the ground, under everyone: spikes and where the floor is about to burst. */
function drawDelveGround() {
  const F = delving() && delve && delve.floor;
  if (!F || depth < 1) return;
  for (const s of F.spikes) {
    if (!vis[s.y * MW + s.x]) continue;
    ctx.globalAlpha = 1;
    const at = (x, y, z = 0) => toScreenZ(s.x + x, s.y + y, s.z + z);
    poly([at(0.12, 0.12), at(0.88, 0.12), at(0.88, 0.88), at(0.12, 0.88)], s.t > 0 ? '#5a2a24' : 'rgba(10,10,12,.38)');
    for (const [x, y] of [
      [0.3, 0.3],
      [0.7, 0.3],
      [0.3, 0.7],
      [0.7, 0.7],
      [0.5, 0.5],
    ]) {
      poly([at(x - 0.05, y), at(x, y - 0.05), at(x + 0.05, y), at(x, y + 0.05)], '#0c0c0e');
      if (s.up > 0) {
        const h = 0.75 * Math.min(1, s.up * 4);
        poly([at(x - 0.06, y + 0.06), at(x, y, h), at(x + 0.06, y - 0.06)], '#b9bec6');
      }
    }
  }
  for (const b of F.blasts) if (b.wait <= 0) groundRing(b.x, b.y, b.z, b.r, '#e14b4b', 1 - b.t / 0.8);
  ctx.globalAlpha = 1;
}
/** The crack in the wall of a secret room, drawn on the face you can see (js/12-render.js calls it for that wall). */
function drawSecretCrack(x, y) {
  const S = delve && delve.floor && delve.floor.secret;
  if (!S || S.open || S.door[0] !== x || S.door[1] !== y || !delving()) return;
  const z0 = elevAt(x, y),
    top = WALLH / Z_PX,
    at = (u, v) => (S.north ? toScreenZ(x + u, y + 1, z0 + v * top) : toScreenZ(x + 1, y + 1 - u, z0 + v * top));
  ctx.lineJoin = 'miter';
  for (const [color, width] of /** @type {[string, number][]} */ ([
    ['#0b0b0c', 4],
    ['#8a867a', 1],
  ])) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const line of [
      [
        [0.45, 0],
        [0.6, 0.22],
        [0.38, 0.45],
        [0.58, 0.66],
        [0.42, 0.92],
      ],
      [
        [0.38, 0.45],
        [0.16, 0.6],
        [0.1, 0.8],
      ],
      [
        [0.6, 0.22],
        [0.85, 0.36],
        [0.9, 0.55],
      ],
    ]) {
      ctx.beginPath();
      line.forEach(([u, v], i) => {
        const p = at(u, v);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1;
}
/** A lock over the way down while the boss lives. */
function drawSeal(x, y, hz) {
  if (!delving() || !delve || !delve.floor || delve.floor.open) return;
  prismAt(x + 0.1, y + 0.1, x + 0.9, y + 0.9, hz, 7, '#3a3a40', '#17171a', '#242428');
  prismAt(x + 0.1, y + 0.42, x + 0.9, y + 0.58, hz + 7, 3, '#8f3b30', '#4a1c17', '#66281f');
  prismAt(x + 0.42, y + 0.1, x + 0.58, y + 0.9, hz + 7, 3, '#8f3b30', '#4a1c17', '#66281f');
}
/** A chest with teeth. It hops when it moves and gapes when it is about to bite. */
function drawMimic(o) {
  if (o.type !== 'mimic') return false;
  const gape = o.st === 'wind' || o.st === 'rec',
    c = o.flash > 0 ? '#ffffff' : o.b.color,
    hop = o.st === 'chase' ? Math.abs(Math.sin(time * 9)) * 7 : 0,
    teeth = [0.24, 0.38, 0.52, 0.66].map(x => [x, 0.72, x + 0.08, 0.76, gape ? 13 : 9, 6, '#ece6d4']);
  const boxes = containerBoxes('chest', c, gape).concat(
    /** @type {any} */ (teeth),
    /** @type {any} */ ([[0.28, 0.77, 0.36, 0.79, 3, 4, '#e14b4b'], [0.64, 0.77, 0.72, 0.79, 3, 4, '#e14b4b']]) // prettier-ignore
  );
  drawModel(boxModel(['mimic', c, gape].join(), 1, 1, boxes), o.x - 0.5, o.y - 0.5, hop);
  return true;
}
/** Over the world: what F does here, and who carries the key. */
function drawDelveTags() {
  if (!delving() || !delve || !delve.floor || depth < 1 || state !== 'play') return;
  for (const e of ents)
    if (e.bearer && e.hp > 0 && vis[Math.floor(e.y) * MW + Math.floor(e.x)]) {
      const s = toScreenZ(e.x, e.y, e.z);
      drawUiTag(s.x, s.y + 24, 'KEY', { accent: '#c9a24a', edge: UI.paper });
    }
  const T = !invOpen && !nearFloorItem(ctrl) && delveThing(ctrl);
  if (!T) return;
  const s = toScreenZ(T.x, T.y, T.z);
  drawUiTag(s.x, s.y - 16, keyName(KB.interact) + ': ' + T.text, { edge: UI.paper });
}
const floorTitle = () => (depth < 1 ? 'SURFACE' : areaAt().A.name.toUpperCase() + '  ·  FLOOR ' + depth + ' OF ' + Math.max(DELVE_FLOORS, depth)); // prettier-ignore

/** The map in the corner: every tile the party has seen, turned the way the game is. */
const delveMap = { canvas: /** @type {HTMLCanvasElement | null} */ (null), at: -1, of: /** @type {any} */ (null) };
function paintDelveMap() {
  if (delveMap.canvas && delveMap.of === map && time - delveMap.at < 0.4 && time >= delveMap.at) return;
  const c = delveMap.canvas || (delveMap.canvas = document.createElement('canvas'));
  if (c.width !== MW || c.height !== MH) {
    c.width = MW;
    c.height = MH;
  }
  const g = c.getContext('2d'),
    img = g.createImageData(MW, MH),
    d = img.data;
  for (let i = 0; i < MW * MH; i++) {
    if (!seen[i]) continue;
    const t = map[i],
      rgb =
        t === 1
          ? null
          : t === 5
            ? [227, 194, 106]
            : t === 11
              ? [70, 120, 140]
              : vis[i]
                ? [168, 164, 154]
                : [104, 102, 98];
    if (rgb) d.set([...rgb, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  delveMap.at = time;
  delveMap.of = map;
}
function drawDelveMap(right, top) {
  const w = 280,
    k = (w - 24) / (MW + MH),
    h = Math.round((MW + MH) * k * 0.5) + 16,
    x = right - 292,
    ox = x + 12 + MH * k,
    oy = top + 8,
    at = (wx, wy) => [ox + (wx - wy) * k, oy + (wx + wy) * k * 0.5];
  paintDelveMap();
  ctx.globalAlpha = 0.86;
  drawSlate(x, top, w, h);
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.transform(k, k * 0.5, -k, k * 0.5, ox, oy);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(delveMap.canvas, 0, 0);
  ctx.restore();
  const dot = (o, color, r) => {
    const [px, py] = at(o.x, o.y);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(px - r), Math.round(py - r), r * 2, r * 2);
  };
  for (const p of props) if (seen[p.y * MW + p.x] && (p.type === 'chest' || p.d.shop)) dot({ x: p.x + 0.5, y: p.y + 0.5 }, p.locked ? '#e3c26a' : '#c98a4a', 2); // prettier-ignore
  for (const e of ents) if (e.boss && e.hp > 0 && (e.aggro || seen[Math.floor(e.y) * MW + Math.floor(e.x)])) dot(e, '#e14b4b', 4); // prettier-ignore
  for (const m of party) if (m !== ctrl) dot(m, m.c.color, 2);
  dot(ctrl, '#0c0c0e', 4);
  dot(ctrl, '#ffffff', 3);
}
function drawDelveHud(right) {
  if (!delving() || !delve || !delve.floor || depth < 1 || state !== 'play') return;
  if (!touchOn && !invOpen) drawDelveMap(right, 90);
  if (delve.floor.key) drawUiTag(VW / 2, touchOn ? 48 : 46, 'VAULT KEY', { accent: '#c9a24a', h: 22 });
  const e = delve.floor.boss;
  if (!e || !(e.hp > 0) || !e.aggro) return;
  const w = Math.min(520, VW - 640 > 240 ? VW - 640 : 300),
    x = Math.round(VW / 2 - w / 2),
    y = bannerT > 0 ? 130 : 64; // under a banner
  drawSlate(x, y, w, 42);
  ctx.textAlign = 'center';
  ctx.font = uiDisplay(20);
  ctx.fillStyle = UI.paper;
  ctx.fillText(e.b.name + (e.angry ? ' (enraged)' : ''), VW / 2, y + 20, w - 20);
  ctx.fillStyle = '#1a1a1c';
  ctx.fillRect(x + 12, y + 27, w - 24, 8);
  ctx.fillStyle = '#b8372f';
  ctx.fillRect(x + 12, y + 27, (w - 24) * clamp(e.hp / e.maxhp, 0, 1), 8);
  ctx.fillStyle = '#1a1a1c';
  for (const k of [1 / 3, 2 / 3]) ctx.fillRect(x + 12 + (w - 24) * k, y + 27, 2, 8);
  ctx.textAlign = 'left';
}
/** How the run ended. */
function drawDelveEnd() {
  ctx.fillStyle = 'rgba(0,0,0,.8)';
  ctx.fillRect(0, 0, VW, VH);
  const E = delve;
  if (!E) return;
  const table = tallyHeight(),
    w = Math.min(660, VW - 32),
    h = 200 + table,
    x = VW / 2 - w / 2,
    y = Math.max(16, VH / 2 - h / 2),
    secs = Math.floor(E.seconds || 0),
    line = (s, yy, font, color) => {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(s, VW / 2, yy, w - 40);
    };
  drawArchPanel(x, y, w, h);
  ctx.textAlign = 'center';
  line(E.won ? 'The dungeon is beaten' : depth < 1 ? 'Party lost on the surface' : 'Party lost on floor ' + depth, y + 46, uiDisplay(38), E.won ? '#e3c26a' : '#e3b3ad'); // prettier-ignore
  const by = E.cause && (/^[AEIOU]/.test(E.cause) ? 'an ' : 'a ') + E.cause;
  line(
    E.won
      ? 'All ' + DELVE_FLOORS + ' floors cleared'
      : (depth < 1 ? '' : areaAt().A.name + '.  ') +
          (by ? 'Killed by ' + (E.cause === 'Fire' ? 'fire' : by) : 'The dungeon took you'),
    y + 74,
    uiText(16),
    UI.paper
  );
  const most = Math.max(1, ...tallied.map(m => m.level || 1));
  line(
    [
      'Level ' + most,
      E.kills.toLocaleString('en-US') + ' kills',
      E.bosses + (E.bosses === 1 ? ' boss' : ' bosses'),
      Math.floor(coins).toLocaleString('en-US') + ' ' + currency().toLowerCase(),
      Math.floor(secs / 60) + ' min ' + (secs % 60) + ' s',
    ].join('   ·   '),
    y + 104,
    uiText(14),
    '#dedbd3'
  );
  line(
    depth > E.bestBefore ? 'New best: floor ' + depth : 'Your best is floor ' + best,
    y + 132,
    uiText(15, true),
    UI.paper
  );
  drawTally(VW / 2, y + 148);
  ctx.textAlign = 'center';
  line((touchOn ? 'Tap' : 'Press R') + ' to start a new run at level 1', y + h - 14, uiText(14), '#dedbd3');
  ctx.textAlign = 'left';
}
