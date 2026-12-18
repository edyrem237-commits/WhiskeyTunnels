// Movement and collision against tiles and fortifications.
// ---------- physics ----------
function collides(x, y, r){ return solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r); }
function moveBody(o, dx, dy){ if (!blocked(o, o.x + dx, o.y)) o.x += dx; if (!blocked(o, o.x, o.y + dy)) o.y += dy; }
function blocked(o, x, y){
  if (collides(x, y, o.r)) return true;
  if (!forts.length) return false;
  const enemy = o.team !== 'party';
  for (let ty = Math.floor(y - o.r); ty <= Math.floor(y + o.r); ty++) for (let tx = Math.floor(x - o.r); tx <= Math.floor(x + o.r); tx++) {
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    const L = fortCells[ty * MW + tx]; if (!L) continue;
    for (const f of L) {
      if (!enemy && !f.d.blocksParty) continue;
      const pn = fortPen(f, x, y, o.r); if (pn <= 0) continue;
      if (pn >= fortPen(f, o.x, o.y, o.r) - 1e-6) return true; // already inside (pushed in): only allow moves that get out
    }
  }
  return false;
}
