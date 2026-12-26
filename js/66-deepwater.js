// Deep water, rope bridges and airships: what the Islands map in Zombie Waves is made of (data/maps.json `deepFrom`,
// `bridges[].rope`, `ships`). Numbers: `water` in data/defaults.json.
//
// On a map with `deepFrom`, water that many tiles or more from land is deep. Only the player can swim there. It eats
// stamina, and at none left the swimmer drowns: they go down, and the current carries them to the shallows.

/** Tiles to the nearest land for each water tile (0 on land), or null on a map without deep water. */
let shoreDist = null;

function buildDeepWater(m) {
  shoreDist = null;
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
const ropeSway = (dk, f) => Math.sin(Math.PI * f) * (0.05 * Math.sin(time * 1.6 + dk.rope.from + f * 5) - 0.1);
/** The rope along one edge of a bridge tile: near is the south or east edge. */
function drawRopeRail(dk, near) {
  const { dir, at, len } = dk.rope,
    p = (a, h) => {
      const f = (at + a) / len,
        z = dk.z + ropeSway(dk, f) + h - (h ? 0.22 * Math.sin(Math.PI * f) : 0);
      return dir === 'x'
        ? toScreenZ(dk.x + a, dk.y + (near ? 1 : 0), z)
        : toScreenZ(dk.x + (near ? 1 : 0), dk.y + a, z);
    };
  ctx.strokeStyle = '#c9ab74';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const h of [0.75, 0.38]) {
    const a = p(0, h),
      b = p(1, h);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  for (const a of [0, 0.5]) {
    const s = p(a, 0),
      e = p(a, 0.75);
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
  }
  ctx.stroke();
  // posts where it is tied to the bank
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (const a of [at === 0 ? 0 : -1, at === len - 1 ? 1 : -1]) {
    if (a < 0) continue;
    const s = p(a, 0),
      e = p(a, 1);
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
}
/** One tile of a hanging bridge: loose planks with gaps between them, a little lower in the middle of the span. */
function drawRopeDeck(dk) {
  const { dir, at, len } = dk.rope;
  const far = dir === 'x' ? !deckAt(dk.x, dk.y - 1) : !deckAt(dk.x - 1, dk.y);
  if (far) drawRopeRail(dk, false);
  for (let k = 0; k < 3; k++) {
    const a = k / 3 + 0.04,
      b = (k + 1) / 3 - 0.04,
      z = (dk.z + ropeSway(dk, (at + a) / len)) * Z_PX - 3,
      c = shade(dk.color, 0.9 + (((at * 3 + k) * 7) % 5) * 0.06);
    if (dir === 'x') prismAt(dk.x + a, dk.y, dk.x + b, dk.y + 1, z, 3, c, shade(c, 0.55), shade(c, 0.75));
    else prismAt(dk.x, dk.y + a, dk.x + 1, dk.y + b, z, 3, c, shade(c, 0.55), shade(c, 0.75));
  }
}
/** Airships as placeholder shapes: a balloon, a hull under it and a shadow on the water. */
function drawAirships() {
  const m = waveMapNow();
  if (!m || !m.ships) return;
  for (const a of m.ships) {
    const g = toScreenZ(a.x, a.y, 0),
      s = toScreenZ(a.x, a.y, a.z),
      w = a.size * HW;
    if (s.x < -w * 2 || s.x > VW + w * 2 || s.y < -w * 2 || g.y > VH + w * 2) continue;
    const oval = (x, y, rx, ry, c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, 6.29);
      ctx.fill();
    };
    ctx.globalAlpha = 0.25;
    oval(g.x, g.y, w, w * 0.4, '#04121c');
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#3a2f26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const k of [-0.4, 0, 0.4]) {
      ctx.moveTo(s.x + w * k, s.y);
      ctx.lineTo(s.x + w * k * 0.8, s.y + w * 0.62);
    }
    ctx.stroke();
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath();
    ctx.moveTo(s.x - w * 0.5, s.y + w * 0.5);
    ctx.lineTo(s.x + w * 0.5, s.y + w * 0.5);
    ctx.lineTo(s.x + w * 0.36, s.y + w * 0.7);
    ctx.lineTo(s.x - w * 0.36, s.y + w * 0.7);
    ctx.fill();
    oval(s.x, s.y, w, w * 0.36, '#8d7f6c');
    oval(s.x, s.y - w * 0.07, w * 0.9, w * 0.25, '#a99a84');
    ctx.lineWidth = 1;
  }
}
