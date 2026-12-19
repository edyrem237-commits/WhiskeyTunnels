// Movement and collision, line of sight and fog, and flow-field pathing for crowds.
// ---------- physics ----------
// Movement & jump physics constants (max velocity strictly capped at 5x base speed).
const MOVE = {
  maxMult: 5,
  gravity: 24,
  jumpV: 7.8, // apex ~1.27 blocks: clears 1-block-high obstacles cleanly
  stepClearZ: 0.45,
  slideAccel: 9.5,
  slideMinMult: 1.35,
  slideMaxMult: 2.35,
  slideFriction: 1.5,
  groundAccel: 26,
  groundFriction: 14,
  airAccel: 10,
  airDrag: 0.45,
  bhopBoost: 1.32,
  coyote: 0.12,
  jumpBuf: 0.14,
};
// One-block-high obstacles that a jumping player (z >= MOVE.stepClearZ) can traverse/stand atop.
function jumpableTileAt(tx, ty) {
  if (tx <= 0 || ty <= 0 || tx >= MW - 1 || ty >= MH - 1) return false; // map border is never climbable
  const t = tileAt(tx, ty);
  return t === 1 || t === 6; // 1-block walls & props (crates/chests/barrels); tall keep walls/towers/trees stay solid
}
function solidAtFor(x, y, z) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
  const t = tileAt(tx, ty);
  if (!solidT(t)) return false;
  if (z >= MOVE.stepClearZ && jumpableTileAt(tx, ty)) return false;
  return true;
}
function collides(x, y, r, z = 0) {
  return (
    solidAtFor(x - r, y - r, z) ||
    solidAtFor(x + r, y - r, z) ||
    solidAtFor(x - r, y + r, z) ||
    solidAtFor(x + r, y + r, z)
  );
}
// Floor height beneath an entity (0 on normal ground, 1.0 when standing atop a 1-block obstacle or low fort).
function groundZ(o) {
  const z = o.z || 0;
  if (z < MOVE.stepClearZ) return 0;
  const r = o.r;
  const corners = [
    [o.x - r, o.y - r],
    [o.x + r, o.y - r],
    [o.x - r, o.y + r],
    [o.x + r, o.y + r],
  ];
  for (const [cx, cy] of corners) {
    if (jumpableTileAt(Math.floor(cx), Math.floor(cy))) return 1;
  }
  if (forts.length) {
    for (let ty = Math.floor(o.y - r); ty <= Math.floor(o.y + r); ty++)
      for (let tx = Math.floor(o.x - r); tx <= Math.floor(o.x + r); tx++) {
        if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
        const L = fortCells[ty * MW + tx];
        if (!L) continue;
        for (const f of L) if (fortPen(f, o.x, o.y, r) > 0) return 1;
      }
  }
  return 0;
}
function moveBody(o, dx, dy) {
  const z = o.z || 0;
  if (z < MOVE.stepClearZ && collides(o.x, o.y, o.r, 0)) unstick(o);
  const mag = Math.hypot(dx, dy);
  // Sub-step fast movement (e.g. 5x bhop velocity) so entities never tunnel through walls.
  const steps = mag > 0.16 ? Math.min(16, Math.ceil(mag / 0.14)) : 1;
  const sx = dx / steps,
    sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (!blocked(o, o.x + sx, o.y)) o.x += sx;
    else if (o.vx) o.vx = 0;
    if (!blocked(o, o.x, o.y + sy)) o.y += sy;
    else if (o.vy) o.vy = 0;
  }
}
// A body that already overlaps a wall or tree would refuse every move (each step still collides).
// Pull it back fully inside its own tile, which is always free when the tile itself isn't solid.
function unstick(o) {
  const tx = Math.floor(o.x),
    ty = Math.floor(o.y);
  if (solid(tx, ty) || o.r >= 0.5) return;
  const m = o.r + 0.001;
  o.x = Math.min(Math.max(o.x, tx + m), tx + 1 - m);
  o.y = Math.min(Math.max(o.y, ty + m), ty + 1 - m);
}
function blocked(o, x, y) {
  const z = o.z || 0;
  if (collides(x, y, o.r, z)) return true;
  if (!forts.length) return false;
  const enemy = o.team !== 'party';
  for (let ty = Math.floor(y - o.r); ty <= Math.floor(y + o.r); ty++)
    for (let tx = Math.floor(x - o.r); tx <= Math.floor(x + o.r); tx++) {
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
      const L = fortCells[ty * MW + tx];
      if (!L) continue;
      for (const f of L) {
        if (!enemy && !f.d.blocksParty) continue;
        if (!enemy && z >= MOVE.stepClearZ) continue; // player can vault 1-block forts
        const pn = fortPen(f, x, y, o.r);
        if (pn <= 0) continue;
        if (pn >= fortPen(f, o.x, o.y, o.r) - 1e-6) return true; // already inside (pushed in): only allow moves that get out
      }
    }
  return false;
}

// ---------- line of sight, fog, and flow-field pathing ----------
function los(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay),
    n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) if (opaqueAt(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
  return true;
}
function computeVis() {
  vis.fill(0);
  for (const m of party) {
    const R = D.vision.base + light(m);
    const px = Math.floor(m.x),
      py = Math.floor(m.y);
    for (let y = py - R; y <= py + R; y++)
      for (let x = px - R; x <= px + R; x++) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
        const i = y * MW + x;
        if (vis[i]) continue;
        if ((x - px) ** 2 + (y - py) ** 2 > R * R) continue;
        const s = opaqueT(tileAt(x, y)),
          cx = x + 0.5,
          cy = y + 0.5;
        const tx = s ? cx + Math.sign(m.x - cx) * 0.45 : cx,
          ty = s ? cy + Math.sign(m.y - cy) * 0.45 : cy;
        if (los(m.x, m.y, tx, ty)) {
          vis[i] = 1;
          seen[i] = 1;
        }
      }
  }
  // Active forest fires cast a small local glow through Fog of War
  if (fireTiles && fireTiles.size) {
    for (const f of fireTiles.values()) {
      for (let yy = f.y - 2; yy <= f.y + 2; yy++)
        for (let xx = f.x - 2; xx <= f.x + 2; xx++) {
          if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
          if ((xx - f.x) ** 2 + (yy - f.y) ** 2 > 4) continue;
          const idx = yy * MW + xx;
          if (seen[idx]) vis[idx] = 1;
        }
    }
  }
}
// Flow fields. One search from the party serves every enemy, so a thousand zombies cost the same as one.
// Tiles under fortifications cost extra (more for stronger pieces), so the crowd walks around them when it can, and breaks them when it can't.
let heapI = new Int32Array(0),
  heapD = new Float32Array(0);
function flowField(flow, next, sources, enemy, cap) {
  const N = MW * MH;
  flow.fill(-1);
  next.fill(-1);
  if (heapI.length < N * 4) {
    heapI = new Int32Array(N * 4);
    heapD = new Float32Array(N * 4);
  }
  const dist = new Float32Array(N).fill(1e9);
  let n = 0;
  const push = (i, d) => {
    let k = n++;
    heapI[k] = i;
    heapD[k] = d;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapD[p] <= heapD[k]) break;
      [heapI[p], heapI[k]] = [heapI[k], heapI[p]];
      [heapD[p], heapD[k]] = [heapD[k], heapD[p]];
      k = p;
    }
  };
  const pop = () => {
    const i = heapI[0];
    n--;
    heapI[0] = heapI[n];
    heapD[0] = heapD[n];
    let k = 0;
    for (;;) {
      const l = k * 2 + 1,
        r = l + 1;
      let m = k;
      if (l < n && heapD[l] < heapD[m]) m = l;
      if (r < n && heapD[r] < heapD[m]) m = r;
      if (m === k) break;
      [heapI[m], heapI[k]] = [heapI[k], heapI[m]];
      [heapD[m], heapD[k]] = [heapD[k], heapD[m]];
      k = m;
    }
    return i;
  };
  for (const s of sources) {
    const i = Math.floor(s.y) * MW + Math.floor(s.x);
    if (i >= 0 && i < N && dist[i] > 0) {
      dist[i] = 0;
      push(i, 0);
    }
  }
  const cost = i => {
    let c = 1;
    const L = fortCells[i];
    if (L)
      for (const f of L) {
        if (enemy) c += f.hp * BU.pathCostPerHp;
        else if (f.d.blocksParty) c += 30;
      }
    return c;
  };
  while (n > 0) {
    const d0 = heapD[0],
      c = pop();
    if (d0 > dist[c]) continue;
    if (d0 > cap) continue;
    const cx = c % MW,
      cy = (c / MW) | 0;
    for (let k = 0; k < 8; k++) {
      const ox = OX8[k],
        oy = OY8[k],
        nx = cx + ox,
        ny = cy + oy;
      if (solid(nx, ny)) continue;
      if (ox && oy && (solid(cx + ox, cy) || solid(cx, cy + oy))) continue; // no corner cutting
      const ni = ny * MW + nx,
        nd = d0 + cost(ni) * (ox && oy ? 1.414 : 1);
      if (nd < dist[ni]) {
        dist[ni] = nd;
        push(ni, nd);
      }
    }
  }
  for (let i = 0; i < N; i++) if (dist[i] < 1e9) flow[i] = Math.round(dist[i] * 10);
  // each tile points at its cheapest neighbour
  for (let i = 0; i < N; i++) {
    if (flow[i] < 0) continue;
    const cx = i % MW,
      cy = (i / MW) | 0;
    let best = -1,
      bv = dist[i];
    for (let k = 0; k < 8; k++) {
      const ox = OX8[k],
        oy = OY8[k],
        nx = cx + ox,
        ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || solid(nx, ny)) continue;
      if (ox && oy && (solid(cx + ox, cy) || solid(cx, cy + oy))) continue;
      const ni = ny * MW + nx;
      if (dist[ni] < bv) {
        bv = dist[ni];
        best = ni;
      }
    }
    next[i] = best;
  }
}
const OX8 = [1, -1, 0, 0, 1, 1, -1, -1],
  OY8 = [0, 0, 1, -1, 1, -1, 1, -1];
function stepFlow(o, next, sp) {
  const tx = Math.floor(o.x),
    ty = Math.floor(o.y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const n = next[ty * MW + tx];
  if (n < 0) return false;
  const a = Math.atan2(((n / MW) | 0) + 0.5 - o.y, (n % MW) + 0.5 - o.x);
  o.face = a;
  moveBody(o, Math.cos(a) * sp, Math.sin(a) * sp);
  return n;
}
