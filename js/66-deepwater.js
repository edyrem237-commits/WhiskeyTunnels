// Deep water, rope bridges and the ships' places: what the Islands map in Zombie Waves is made of (data/maps.json `deepFrom`,
// `bridges[].rope`, `ships`). Numbers: `water` in data/defaults.json.
//
// On a map with `deepFrom`, water that many tiles or more from land is deep. Only the player can swim there. It eats
// stamina, and at none left the swimmer drowns: they go down, and the current carries them to the shallows.

/** Tiles to the nearest land for each water tile (0 on land), or null on a map without deep water. */
let shoreDist = null;

function buildDeepWater(m) {
  shoreDist = null;
  findRopeSpans();
  for (const a of m.ships || []) addAirship(a.kind, a.x, a.y, { face: a.face || 0, z: a.z });
  if (!m.deepFrom) return;
  shoreDist = new Uint8Array(MW * MH).fill(255);
  const todo = [];
  for (let i = 0; i < map.length; i++)
    if (map[i] !== 11) {
      shoreDist[i] = 0;
      todo.push(i);
    }
  for (let k = 0; k < todo.length; k++) {
    const i = todo[k],
      x = i % MW,
      y = (i / MW) | 0;
    for (let q = 0; q < 8; q++) {
      const nx = x + OX8[q],
        ny = y + OY8[q],
        n = ny * MW + nx;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || shoreDist[n] !== 255) continue;
      shoreDist[n] = Math.min(254, shoreDist[i] + 1);
      todo.push(n);
    }
  }
}
/** Is tile i deep? A bridge over it doesn't count here: ask deckAt for that. */
const deepTile = i => {
  const m = shoreDist && waveMapNow();
  return !!m && !!m.deepFrom && shoreDist[i] >= m.deepFrom;
};
/** Is tile x, y deep with no bridge over it? */
const openDeep = (x, y) => deepTile(y * MW + x) && !deckAt(x, y);
/** Is this body in deep water, not on a bridge over it? */
const inDeep = o => !!o.inWater && deepTile(Math.floor(o.y) * MW + Math.floor(o.x));
/** Nobody but the player walks from the shallows, the shore or a bridge into deep water. */
function shunsDeep(o, x, y) {
  if (!shoreDist || (o.team === 'party' && !o.ai)) return false;
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (!deepTile(ty * MW + tx) || deckAt(tx, ty)) return false;
  const fx0 = Math.floor(o.x),
    fy0 = Math.floor(o.y);
  return !!deckAt(fx0, fy0) || !deepTile(fy0 * MW + fx0);
}

function tickDeepWater(m, dt) {
  if (!shoreDist || m.hp <= 0) return;
  if (!inDeep(m)) return void (m.drownT = 0);
  if (godmode || devGod) return;
  const W = D.water;
  m.staT = Math.max(m.staT, 0.5); // no breath to catch out here
  m.sta = Math.max(0, m.sta - maxSta(m) * W.deepStaminaShare * dt);
  if (m.sta > 0) return void (m.drownT = 0);
  if (!m.drownT) say(m, 'Drowning', '#6fc3ff', 1.4);
  m.drownT = (m.drownT || 0) + dt;
  if (m.drownT < W.drownSeconds) return;
  m.drownT = 0;
  m.hp = 0;
  sfx('member_fall', m);
  memberDown(m);
}
/** Whoever is down in deep water drifts to where the others can stand and lift them. */
function driftDowned(m, dt) {
  const tx = Math.floor(m.x),
    ty = Math.floor(m.y),
    i = ty * MW + tx;
  if (!shoreDist || shoreDist[i] <= 1 || deckAt(tx, ty)) return;
  let best = shoreDist[i],
    to = -1;
  for (let q = 0; q < 8; q++) {
    const n = (ty + OY8[q]) * MW + tx + OX8[q];
    if (shoreDist[n] < best) {
      best = shoreDist[n];
      to = q;
    }
  }
  if (to < 0) return;
  const dx = tx + OX8[to] + 0.5 - m.x,
    dy = ty + OY8[to] + 0.5 - m.y,
    d = Math.hypot(dx, dy) || 1,
    step = D.water.driftSpeed * dt;
  m.x += (dx / d) * step;
  m.y += (dy / d) * step;
  m.z = 0;
}

/** Let go from an airship: a zombie falls to the ground before it starts walking. True while it falls. */
function fallFromShip(e, dt) {
  if (!e.dropV) return false;
  const floor = elevAt(Math.floor(e.x), Math.floor(e.y));
  e.dropV += MOVE.gravity * dt;
  e.z -= e.dropV * dt;
  if (e.z > floor) return true;
  e.z = floor;
  e.dropV = 0;
  if (burstRoom('puff')) fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.35, c: '#d9c79a' });
  return false;
}

// ---------- looks ----------
const ropeSway = f => Math.sin(Math.PI * f) * (0.05 * Math.sin(time * 1.6 + f * 5) - 0.1);
const ROPE_HALF = 1.3, // tiles from a bridge's middle line to its hand ropes
  PLANK = 0.5; // tiles of the span that one plank takes
/** The span a bridge tile belongs to: its shore points, length, heading and the side nearer the camera. */
function ropeSpan(dk) {
  const r = dk.rope,
    ax = dk.x + r.x0,
    ay = dk.y + r.y0,
    len = Math.hypot(r.x1 - r.x0, r.y1 - r.y0),
    ux = (r.x1 - r.x0) / len,
    uy = (r.y1 - r.y0) / len,
    near = -uy + ux >= 0 ? 1 : -1;
  return {
    len,
    near,
    at: (dk.x + 0.5 - ax) * ux + (dk.y + 0.5 - ay) * uy,
    /** World point t tiles along the span and s tiles off its middle. */
    point: (t, s) => [ax + ux * t - uy * s, ay + uy * t + ux * s],
  };
}
/** Does the point at (t, s) of a span fall on this tile? Each piece of a bridge is drawn by one tile only. */
function ownsPiece(dk, S, t, s) {
  const [x, y] = S.point(t, s);
  return Math.floor(x) === dk.x && Math.floor(y) === dk.y;
}
/** Stroke the current path as a thick rope or timber: a dark outline, the colour, then a light line along it. */
function inked(width, color, lit) {
  color = islandTone(color);
  lit = lit && islandTone(lit);
  ctx.strokeStyle = '#2a1c10';
  ctx.lineWidth = width + 2.5;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  if (!lit) return;
  ctx.strokeStyle = lit;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]); // the twist of the rope
  ctx.stroke();
  ctx.setLineDash([]);
}
/** Every rope bridge of the map once, and the four posts they are tied to. */
let ropeSpans = [],
  ropePosts = [];
/** Bridge tiles whose middle lies outside the ropes: paths keep off them (flowCost), and lead back in from them. */
const ropeRim = new Set();
/** For tiles at a rope bridge: which of the 8 steps out of them (as a bit mask) go through the rope, so no path takes them. */
const ropeBars = new Map();
function findRopeSpans() {
  ropeSpans = [];
  ropePosts = [];
  ropeRim.clear();
  ropeBars.clear();
  const got = new Set();
  for (const dk of decks.values()) {
    if (!dk.rope) continue;
    const S = ropeSpan(dk),
      [ax, ay] = S.point(0, 0),
      [bx, by] = S.point(S.len, 0),
      key = Math.round(ax) + ',' + Math.round(ay) + ',' + Math.round(bx) + ',' + Math.round(by);
    const [x, y] = [dk.x + 0.5, dk.y + 0.5],
      off = Math.abs(((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / S.len);
    if (off >= ROPE_WALL && S.at > 0.3 && S.at < S.len - 0.3) ropeRim.add(dk.y * MW + dk.x);
    if (got.has(key)) continue;
    got.add(key);
    ropeSpans.push({ ax, ay, ux: (bx - ax) / S.len, uy: (by - ay) / S.len, len: S.len, z: dk.z });
    for (const t of [0, S.len])
      for (const side of [-ROPE_HALF, ROPE_HALF]) {
        const [x, y] = S.point(t, side);
        ropePosts.push({ x, y, t, side, dk });
      }
  }
  for (const dk of decks.values()) {
    if (!dk.rope) continue;
    const [x, y] = [dk.x + 0.5, dk.y + 0.5];
    let m = 0;
    for (let k = 0; k < 8; k++) if (ropeStops(dk, x, y, x + OX8[k], y + OY8[k])) m |= 1 << k;
    if (m) ropeBars.set(dk.y * MW + dk.x, m);
  }
}
/** A fat post where a bridge is tied to the bank, capped and wrapped. Its own depth item, so planks never cover it. */
function drawRopePost({ dk, x, y, t }) {
  const z = dk.z + ropeSway(t ? 1 : 0),
    s = toScreenZ(x, y, z - 0.1),
    e = toScreenZ(x, y, z + 1.3);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(e.x, e.y);
  inked(8, '#7a5230');
  ctx.fillStyle = islandTone('#b0844f');
  ctx.strokeStyle = '#2a1c10';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, 5.5, 3, 0, 0, 6.29);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1;
}
/** Where (x, y) lies on a span: how far along it, and how far off its middle. */
const onSpan = (R, x, y) => [(x - R.ax) * R.ux + (y - R.ay) * R.uy, Math.abs((y - R.ay) * R.ux - (x - R.ax) * R.uy)];
const ROPE_WALL = ROPE_HALF - 0.1; // how far off the middle a body can go
/** A step into the rope slides along it: the part of (dx, dy) that runs with the bridge, or null away from a rope. */
function ropeSlide(o, dx, dy) {
  for (const R of ropeSpans) {
    if (!ropeStops(o, o.x, o.y, o.x + dx, o.y + dy)) return null;
    const [t, s] = onSpan(R, o.x + dx, o.y + dy);
    if (s < ROPE_WALL || s > 2.5 || t < 0.3 || t > R.len - 0.3) continue;
    const p = dx * R.ux + dy * R.uy;
    return [p * R.ux, p * R.uy];
  }
  return null;
}
/** Would a step from (x0, y0) to (x1, y1) go out through a bridge's rope? A high enough jump clears it. */
function ropeStops(o, x0, y0, x1, y1) {
  for (const R of ropeSpans) {
    if ((o.z || 0) > R.z + 0.7) continue;
    const [t, s] = onSpan(R, x1, y1);
    if (s < ROPE_WALL || s > 2.5 || t < 0.3 || t > R.len - 0.3) continue;
    const was = onSpan(R, x0, y0)[1];
    if (s > was && (was < ROPE_WALL || deckAt(Math.floor(x1), Math.floor(y1))?.rope)) return true;
  }
  return false;
}
/** Does this tile draw the piece of rope at t along the span? Near a bank, where no deck lies under it, one nearby does. */
function ownsRope(dk, S, t, side) {
  for (const [dt, ds] of [
    [0, 0.6],
    [0, 0.2],
    [0.6, 0],
    [-0.6, 0],
    [1.2, 0],
    [-1.2, 0],
  ]) {
    const [x, y] = S.point(t + dt, side * ds),
      d = deckAt(Math.floor(x), Math.floor(y));
    if (d?.rope) return d === dk;
  }
  return false;
}
/** The rope along one edge of a bridge, the part of it over this tile: near is the edge toward the camera. */
function drawRopeRail(dk, near) {
  const S = ropeSpan(dk),
    side = (near ? S.near : -S.near) * ROPE_HALF,
    p = (t, h) => {
      const f = Math.max(0, Math.min(1, t / S.len)),
        // the hand rope hangs in a deeper curve than the planks under it
        z = dk.z + ropeSway(f) + h - (h ? 0.34 * Math.sin(Math.PI * f) : 0),
        [x, y] = S.point(t, side);
      return toScreenZ(x, y, z);
    },
    stroke = (pts, width, color, lit) => {
      ctx.beginPath();
      pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      inked(width, color, lit);
    };
  const first = Math.max(0, Math.floor((S.at - 2.5) / PLANK)),
    last = Math.min(Math.ceil(S.len / PLANK) - 1, Math.ceil((S.at + 2.5) / PLANK));
  /** Is rope segment k over this tile, on a bit of the bridge? */
  const mid = k => Math.min((k + 0.5) * PLANK, S.len - 0.05);
  ctx.lineCap = 'round';
  for (let k = first; k <= last; k++) {
    if (!ownsRope(dk, S, mid(k), side)) continue;
    const a = k * PLANK,
      b = Math.min(a + PLANK, S.len),
      m = (a + b) / 2;
    stroke([p(m, 0), p(m, 0.95)], 1.5, '#a8844f'); // a hanger tying the deck to the hand rope
    stroke([p(a, 0), p(b, 0)], 3, '#8a6636', '#c29a5e');
    stroke([p(a, 0.95), p(b, 0.95)], 3.5, '#c89c55', '#f0d091');
  }
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
}
/** The part of a hanging bridge over one tile: planks across its line, gaps between them, lower in mid-span. */
function drawRopeDeck(dk) {
  const S = ropeSpan(dk),
    tones = ['#a97c48', '#8f6437', '#b98d55', '#9c7040', '#7f5830'],
    across = 4,
    wide = (ROPE_HALF * 2) / across;
  drawRopeRail(dk, false);
  const first = Math.max(0, Math.floor((S.at - 1.5) / PLANK)),
    last = Math.min(Math.ceil(S.len / PLANK) - 1, Math.ceil((S.at + 1.5) / PLANK));
  for (let k = first; k <= last; k++) {
    const a = k * PLANK + 0.04,
      b = Math.min((k + 1) * PLANK, S.len) - 0.04,
      z = dk.z + ropeSway((a + b) / 2 / S.len),
      c = islandTone(tones[(k * 7) % tones.length]);
    for (let j = 0; j < across; j++) {
      const lo = -ROPE_HALF + j * wide,
        hi = lo + wide;
      if (b <= a || !ownsPiece(dk, S, (a + b) / 2, (lo + hi) / 2)) continue;
      const corner = (t, s, drop) => toScreenZ(...S.point(t, s), z - drop);
      const face = (pts, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        pts.forEach((q, m) => (m ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.fill();
      };
      // the plank's thickness, on the edges toward the camera, then its top with a dark line along each long side
      face([corner(a, lo, 0), corner(a, hi, 0), corner(a, hi, 0.14), corner(a, lo, 0.14)], shade(c, 0.6));
      face([corner(b, lo, 0), corner(b, hi, 0), corner(b, hi, 0.14), corner(b, lo, 0.14)], shade(c, 0.6));
      face([corner(a, lo, 0), corner(b, lo, 0), corner(b, hi, 0), corner(a, hi, 0)], c);
      ctx.strokeStyle = '#2a1c10';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const t of [a, b]) {
        const q = corner(t, lo, 0),
          r = corner(t, hi, 0);
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(r.x, r.y);
      }
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1;
}
