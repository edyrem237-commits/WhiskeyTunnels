// Fortifications (barricade, door, wall, ballista), trees and seeds.
// ---------- fortifications ----------
// A piece is a rotated box (x, y centre, a angle, len, th). Grid mode snaps to tiles and 90 degree turns; free mode does not.
// Each piece is rasterised onto the tiles it touches (fortCells) so collision and pathing only look at nearby pieces.
function makeFort(kind, mat, x, y, a){
  const d = BU[kind];
  const hp = d.manaCost ? d.hp : d[mat + 'Hp'];
  return { kind, mat: d.manaCost ? 'iron' : mat, d, x, y, a, ca: Math.cos(a), sa: Math.sin(a), len: d.length, th: d.thickness, hp, maxhp: hp, cells: [], cd: 0, aim: a };
}
// what a piece costs. A ballista takes wood, iron and the party's mana; other pieces take one material
function costOf(f){ return f.d.manaCost ? { wood: f.d.woodCost, iron: f.d.ironCost, mana: f.d.manaCost } : { [f.mat]: f.d[f.mat + 'Cost'] }; }
const partyMana = () => party.reduce((a, m) => a + m.mana, 0);
function spendMana(n){ for (const m of party.slice().sort((a, b) => b.mana - a.mana)) { const k = Math.min(m.mana, n); m.mana -= k; n -= k; if (n <= 0) break; } }
const costText = c => Object.entries(c).map(([k, v]) => v + ' ' + k).join(' ');
function fortLocal(f, px, py){ const dx = px - f.x, dy = py - f.y; return [dx * f.ca + dy * f.sa, -dx * f.sa + dy * f.ca]; }
function inFort(f, px, py){ const [u, v] = fortLocal(f, px, py); return Math.abs(u) <= f.len / 2 && Math.abs(v) <= f.th / 2; }
function fortPen(f, px, py, r){ // how far a circle sinks into the piece (<= 0: not touching)
  const [u, v] = fortLocal(f, px, py);
  const du = Math.max(0, Math.abs(u) - f.len / 2), dv = Math.max(0, Math.abs(v) - f.th / 2);
  if (du === 0 && dv === 0) return r + Math.min(f.len / 2 - Math.abs(u), f.th / 2 - Math.abs(v));
  return r - Math.hypot(du, dv);
}
function fortSamples(f, n){ const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const u = ((i + .5) / n - .5) * f.len, v = ((j + .5) / 3 - .5) * f.th; out.push([f.x + u * f.ca - v * f.sa, f.y + u * f.sa + v * f.ca]); } return out; }
function fortCorners(f){ return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const u = i * f.len / 2, v = j * f.th / 2; return { x: f.x + u * f.ca - v * f.sa, y: f.y + u * f.sa + v * f.ca }; }); }
function addFort(f){
  const cs = new Set();
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 3; j++) { const u = (i / 8 - .5) * f.len, v = (j / 3 - .5) * f.th; const tx = Math.floor(f.x + u * f.ca - v * f.sa), ty = Math.floor(f.y + u * f.sa + v * f.ca); if (tx >= 0 && ty >= 0 && tx < MW && ty < MH) cs.add(ty * MW + tx); }
  f.cells = [...cs];
  for (const i of f.cells) (fortCells[i] || (fortCells[i] = [])).push(f);
  forts.push(f); flowT = 0;
}
function removeFort(f){
  for (const i of f.cells) { const L = fortCells[i]; if (!L) continue; const k = L.indexOf(f); if (k >= 0) L.splice(k, 1); if (!L.length) fortCells[i] = undefined; }
  forts = forts.filter(o => o !== f); flowT = 0;
}
function fortAt(px, py, pred){ const tx = Math.floor(px), ty = Math.floor(py); if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null; const L = fortCells[ty * MW + tx]; if (L) for (const f of L) if ((!pred || pred(f)) && inFort(f, px, py)) return f; return null; }
function fortHit(f, dmg){
  if (f.hp <= 0) return;
  f.hp -= dmg; f.flash = .1;
  if (f.hp <= 0) { fx.push({ kind: 'puff', x: f.x, y: f.y, t: .5, c: f.mat === 'iron' ? '#8fa3b8' : '#8a6a3a' }); removeFort(f); }
}
// the piece the cursor would place, snapped or free
function ghostFort(){
  const kind = PIECES[buildKind];
  let x = mouse.x, y = mouse.y, a;
  if (buildGrid) { x = Math.floor(x) + .5; y = Math.floor(y) + .5; a = (buildRot % 4) * Math.PI / 2; }
  else a = buildRot * BU.rotateStepFree * Math.PI / 180;
  return makeFort(kind, buildMat, x, y, a);
}
function canPlace(f){
  if (!ctrl || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) return 'Too far';
  if (f.x < 0 || f.y < 0 || f.x >= MW || f.y >= MH || solidAt(f.x, f.y)) return 'Blocked'; // may clip walls and trees, but not sit inside one
  const cost = costOf(f);
  for (const [k, v] of Object.entries(cost)) if ((k === 'mana' ? partyMana() : res[k]) < v) return 'Need ' + v + ' ' + k;
  // pieces may clip each other a little, never badly
  const pts = fortSamples(f, 7), near = new Set();
  for (const [px, py] of pts) { const L = fortCells[Math.floor(py) * MW + Math.floor(px)]; if (L) L.forEach(o => near.add(o)); }
  for (const o of near) { let k = 0; for (const [px, py] of pts) if (inFort(o, px, py)) k++; if (k / pts.length > BU.maxOverlap) return 'Overlaps ' + o.d.name.toLowerCase(); }
  for (const e of party) if (fortPen(f, e.x, e.y, e.r) > .05) return 'Someone is in the way';
  for (const e of ents) if (Math.abs(e.x - f.x) < 1.5 && Math.abs(e.y - f.y) < 1.5 && fortPen(f, e.x, e.y, e.r) > .05) return 'Something is in the way';
  return null;
}
function placeFort(){
  const f = ghostFort(), why = canPlace(f);
  if (why) { say(ctrl, why, '#e14b4b', .8); return false; }
  for (const [k, v] of Object.entries(costOf(f))) { if (k === 'mana') spendMana(v); else res[k] -= v; }
  addFort(f); return true;
}
function removeFortAtCursor(){
  const f = fortAt(mouse.x, mouse.y); if (!f || Math.hypot(f.x - ctrl.x, f.y - ctrl.y) > BU.range) return;
  const back = {}; for (const [k, v] of Object.entries(costOf(f))) if (k !== 'mana') { back[k] = Math.floor(v * BU.refund * f.hp / f.maxhp); res[k] += back[k]; }
  removeFort(f); say(ctrl, '+' + costText(back), '#f3c76a');
}

// ---------- trees and seeds ----------
function chopTree(m, tx, ty, dmg){
  const i = ty * MW + tx, hp = (treeHp.get(i) ?? RS.treeHp) - dmg;
  fx.push({ kind: 'puff', x: tx + .5, y: ty + .5, t: .25, c: '#5b4128' });
  if (hp > 0) { treeHp.set(i, hp); say({ x: tx + .5, y: ty + .5 }, 'chop', '#b8b0a0', .5); return; }
  treeHp.delete(i); map[i] = 12; // stump. Cut trees never grow back on their own
  const sd = ri(RS.seedsMin, RS.seedsMax);
  res.wood += RS.woodPerTree; res.seeds += sd; flowT = 0;
  say({ x: tx + .5, y: ty + .5 }, '+' + RS.woodPerTree + ' wood' + (sd ? ' +' + sd + ' seed' : ''), '#f3c76a', 1.2);
}
function plant(m){
  if (res.seeds <= 0) { say(m, 'No seeds', '#8c8578'); return; }
  const f = front(m, 1.1), tx = Math.floor(f.x), ty = Math.floor(f.y), t = tileAt(tx, ty), i = ty * MW + tx;
  if (t !== 0 && t !== 12) { say(m, 'Plant on grass or a stump', '#8c8578'); return; }
  if (fortCells[i]) { say(m, 'Something is built there', '#8c8578'); return; }
  map[i] = 10; res.seeds--;
  // waves: grows when the next wave that ends is cleared. Otherwise on a timer
  saplings.set(i, { wave: wphase === 'fight' ? wave + 1 : wave + 1, at: time + RS.saplingGrowSeconds });
  say(m, 'Planted', '#6fae4a');
}
function growSaplings(test){
  for (const [i, s] of saplings) {
    if (!test(s)) continue;
    const tx = i % MW, ty = (i / MW) | 0;
    if (party.some(p => Math.floor(p.x) === tx && Math.floor(p.y) === ty)) continue; // wait until nobody stands on it
    map[i] = 2; saplings.delete(i); flowT = 0;
  }
}
function los(ax, ay, bx, by){
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .25);
  for (let i = 1; i < n; i++) if (opaqueAt(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
  return true;
}
function computeVis(){
  vis.fill(0);
  for (const m of party) {
    const R = D.vision.base + light(m);
    const px = Math.floor(m.x), py = Math.floor(m.y);
    for (let y = py - R; y <= py + R; y++) for (let x = px - R; x <= px + R; x++) {
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      const i = y * MW + x; if (vis[i]) continue;
      if ((x - px) ** 2 + (y - py) ** 2 > R * R) continue;
      const s = opaqueT(tileAt(x, y)), cx = x + .5, cy = y + .5;
      const tx = s ? cx + Math.sign(m.x - cx) * .45 : cx, ty = s ? cy + Math.sign(m.y - cy) * .45 : cy;
      if (los(m.x, m.y, tx, ty)) { vis[i] = 1; seen[i] = 1; }
    }
  }
}
// Flow fields. One search from the party serves every enemy, so a thousand zombies cost the same as one.
// Tiles under fortifications cost extra (more for stronger pieces), so the crowd walks around them when it can, and breaks them when it can't.
let heapI = new Int32Array(0), heapD = new Float32Array(0);
function flowField(flow, next, sources, enemy, cap){
  const N = MW * MH; flow.fill(-1); next.fill(-1);
  if (heapI.length < N * 4) { heapI = new Int32Array(N * 4); heapD = new Float32Array(N * 4); }
  const dist = new Float32Array(N).fill(1e9); let n = 0;
  const push = (i, d) => { let k = n++; heapI[k] = i; heapD[k] = d; while (k > 0) { const p = (k - 1) >> 1; if (heapD[p] <= heapD[k]) break; [heapI[p], heapI[k]] = [heapI[k], heapI[p]]; [heapD[p], heapD[k]] = [heapD[k], heapD[p]]; k = p; } };
  const pop = () => { const i = heapI[0]; n--; heapI[0] = heapI[n]; heapD[0] = heapD[n]; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < n && heapD[l] < heapD[m]) m = l; if (r < n && heapD[r] < heapD[m]) m = r; if (m === k) break; [heapI[m], heapI[k]] = [heapI[k], heapI[m]]; [heapD[m], heapD[k]] = [heapD[k], heapD[m]]; k = m; } return i; };
  for (const s of sources) { const i = Math.floor(s.y) * MW + Math.floor(s.x); if (i >= 0 && i < N && dist[i] > 0) { dist[i] = 0; push(i, 0); } }
  const cost = i => { let c = 1; const L = fortCells[i]; if (L) for (const f of L) { if (enemy) c += f.hp * BU.pathCostPerHp; else if (f.d.blocksParty) c += 30; } return c; };
  while (n > 0) {
    const d0 = heapD[0], c = pop(); if (d0 > dist[c]) continue;
    if (d0 > cap) continue;
    const cx = c % MW, cy = (c / MW) | 0;
    for (let k = 0; k < 8; k++) {
      const ox = OX8[k], oy = OY8[k], nx = cx + ox, ny = cy + oy;
      if (solid(nx, ny)) continue;
      if (ox && oy && (solid(cx + ox, cy) || solid(cx, cy + oy))) continue; // no corner cutting
      const ni = ny * MW + nx, nd = d0 + cost(ni) * (ox && oy ? 1.414 : 1);
      if (nd < dist[ni]) { dist[ni] = nd; push(ni, nd); }
    }
  }
  for (let i = 0; i < N; i++) if (dist[i] < 1e9) flow[i] = Math.round(dist[i] * 10);
  // each tile points at its cheapest neighbour
  for (let i = 0; i < N; i++) {
    if (flow[i] < 0) continue;
    const cx = i % MW, cy = (i / MW) | 0; let best = -1, bv = dist[i];
    for (let k = 0; k < 8; k++) {
      const ox = OX8[k], oy = OY8[k], nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || solid(nx, ny)) continue;
      if (ox && oy && (solid(cx + ox, cy) || solid(cx, cy + oy))) continue;
      const ni = ny * MW + nx; if (dist[ni] < bv) { bv = dist[ni]; best = ni; }
    }
    next[i] = best;
  }
}
const OX8 = [1, -1, 0, 0, 1, 1, -1, -1], OY8 = [0, 0, 1, -1, 1, -1, 1, -1];
function stepFlow(o, next, sp){
  const tx = Math.floor(o.x), ty = Math.floor(o.y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const n = next[ty * MW + tx]; if (n < 0) return false;
  const a = Math.atan2(((n / MW) | 0) + .5 - o.y, n % MW + .5 - o.x); o.face = a;
  moveBody(o, Math.cos(a) * sp, Math.sin(a) * sp);
  return n;
}
