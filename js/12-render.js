// World drawing: tiles, forts, props, entities.
// ---------- render ----------
// ---- drawing primitives. prismAt and prism work on plain numbers (no temporary objects) because
// they run thousands of times a frame. poly() is kept for the rarer odd shapes.
const poly = (pts, fill, stroke) => {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};
const up = (p, h) => ({ x: p.x, y: p.y - h });
const sxOf = (x, y) => (x - y) * HW - camSX + VW / 2,
  syOf = (x, y) => (x + y) * HH - camSY + VH / 2;
function quad(ax, ay, bx, by, cx, cy, dx, dy, fill) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.lineTo(dx, dy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function prism(x0, y0, x1, y1, h, top, left, right) {
  prismAt(x0, y0, x1, y1, 0, h, top, left, right);
}
const FLOORC = {
  15: ['#4a4128', '#3d3622'],
  0: ['#2b3523', '#2f3a26'],
  10: ['#2b3523', '#2f3a26'],
  12: ['#2b3523', '#2f3a26'],
  13: ['#1d1916', '#181412'],
  14: ['#221d19', '#1c1815'],
  3: ['#2b2825', '#282522'],
  9: ['#5a554d', '#524d46'],
  4: ['#f3c76a', '#f3c76a'],
  5: ['#f3c76a', '#f3c76a'],
};
// Draw list, reused every frame: records are pooled so a frame with thousands of zombies does not
// allocate thousands of objects. dpush(depth) returns a cleared record to fill in.
const drawPool = [],
  draws = [];
let drawN = 0;
function dpush(d) {
  let o = drawPool[drawN];
  if (!o) o = drawPool[drawN] = {};
  drawN++;
  o.d = d;
  o.tile = 0;
  o.deco = 0;
  o.ent = null;
  o.fort = null;
  o.ghost = undefined; // Only previews carry a placement result (null or an error message).
  o.proj = null;
  o.lintel = false;
  o.v = 0;
  draws.push(o);
  return o;
}
const floorBuckets = {},
  floorSpecial = [];
const floorBucket = (col, v) => floorBuckets[col + v] || (floorBuckets[col + v] = []);
function render() {
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(0, 0, VW, VH);
  if (!party || !party.length) {
    hud();
    return;
  }
  camX = ctrl.x;
  camY = ctrl.y;
  camSX = (camX - camY) * HW;
  camSY = (camX + camY) * HH;
  const R = Math.ceil(Math.max(VW, VH) / HH / 2) + 2;
  const cx = Math.floor(camX),
    cy = Math.floor(camY);
  const x0 = Math.max(0, cx - R),
    x1 = Math.min(MW - 1, cx + R),
    y0 = Math.max(0, cy - R),
    y1 = Math.min(MH - 1, cy + R);
  drawN = 0;
  draws.length = 0;
  // floors first. Tiles off screen are skipped (culling), and floor diamonds are grouped by colour
  // so the whole floor is a handful of fill() calls instead of one per tile.
  for (const k in floorBuckets) floorBuckets[k].length = 0;
  floorSpecial.length = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * MW + x;
      if (!seen[i]) continue;
      const sx = sxOf(x, y),
        sy = syOf(x, y); // top corner of the tile
      const t = map[i],
        solid = solidT(t);
      if (sx < -HW - 4 || sx > VW + HW + 4 || sy < (solid ? -2 * HH - 4 : -2 * HH - 4) || sy > VH + (solid ? 130 : 4))
        continue;
      const v = vis[i] ? 1 : 0;
      if (solid) {
        const o = dpush(x + y + 1);
        o.tile = t;
        o.x = x;
        o.y = y;
        o.v = vis[i];
        if (t === 2) floorBucket('#2b3523', v).push(sx, sy);
        continue;
      }
      const col = FLOORC[t] || FLOORC[3];
      floorBucket(col[(x + y) & 1], v).push(sx, sy);
      if (t === 15 || t === 4 || t === 5) floorSpecial.push(t, x, y, v);
      if (t === 10 || t === 12 || t === 13) {
        const o = dpush(x + y + 1);
        o.deco = t;
        o.x = x;
        o.y = y;
      }
    }
  for (const k in floorBuckets) {
    const B = floorBuckets[k];
    if (!B.length) continue;
    ctx.globalAlpha = k.charCodeAt(k.length - 1) === 49 ? 1 : 0.45;
    ctx.fillStyle = k.slice(0, -1);
    ctx.beginPath();
    for (let j = 0; j < B.length; j += 2) {
      const x = B[j],
        y = B[j + 1];
      ctx.moveTo(x, y);
      ctx.lineTo(x + HW, y + HH);
      ctx.lineTo(x, y + 2 * HH);
      ctx.lineTo(x - HW, y + HH);
      ctx.closePath();
    }
    ctx.fill();
  }
  for (let j = 0; j < floorSpecial.length; j += 4) {
    const t = floorSpecial[j],
      x = floorSpecial[j + 1],
      y = floorSpecial[j + 2];
    ctx.globalAlpha = floorSpecial[j + 3] ? 1 : 0.45;
    if (t === 15) {
      ctx.strokeStyle = '#f3c76a';
      ctx.beginPath();
      ctx.moveTo(sxOf(x, y + 1), syOf(x, y + 1));
      ctx.lineTo(sxOf(x + 1, y), syOf(x + 1, y));
      ctx.stroke();
    } else
      for (let k = 0; k < 3; k++) {
        const a = x + 0.2 + k * 0.2;
        quad(
          sxOf(a, y + 0.2),
          syOf(a, y + 0.2),
          sxOf(a + 0.1, y + 0.2),
          syOf(a + 0.1, y + 0.2),
          sxOf(a + 0.1, y + 0.8),
          syOf(a + 0.1, y + 0.8),
          sxOf(a, y + 0.8),
          syOf(a, y + 0.8),
          '#000'
        );
      }
  }
  // Wet/damp ground overlay from Water magic (flat color, no gradient)
  if (wetTiles && wetTiles.size) {
    ctx.fillStyle = '#4ba8e1';
    for (const [idx, rem] of wetTiles) {
      if (!seen[idx]) continue;
      const wx = idx % MW,
        wy = (idx / MW) | 0;
      if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue;
      const sx = sxOf(wx, wy),
        sy = syOf(wx, wy);
      ctx.globalAlpha = (vis[idx] ? 0.24 : 0.11) * Math.min(1, rem / 3);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + HW, sy + HH);
      ctx.lineTo(sx, sy + 2 * HH);
      ctx.lineTo(sx - HW, sy + HH);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // glyph-in-progress and rings on the ground
  for (const f of fx)
    if (f.kind === 'ring') {
      const k = 1 - f.t / 0.5;
      ctx.strokeStyle = f.c;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, f.t * 2);
      const pts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.283;
        pts.push(toScreen(f.x + Math.cos(a) * f.r * (0.6 + 0.4 * k), f.y + Math.sin(a) * f.r * (0.6 + 0.4 * k)));
      }
      poly(pts, null, f.c);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }
  for (const m of party) dpush(m.x + m.y).ent = m;
  const onScreen = (x, y, m) => {
    const sx = sxOf(x, y),
      sy = syOf(x, y);
    return sx > -m && sx < VW + m && sy > -m && sy < VH + m * 2;
  };
  for (const e of ents)
    if (vis[Math.floor(e.y) * MW + Math.floor(e.x)] && onScreen(e.x, e.y, 60)) dpush(e.x + e.y).ent = e;
  for (const f of forts)
    if (seen[Math.floor(f.y) * MW + Math.floor(f.x)] && onScreen(f.x, f.y, 90)) dpush(f.x + f.y + 0.3).fort = f;
  if (buildOn && state === 'play') {
    const g = ghostFort(),
      o = dpush(g.x + g.y + 0.3);
    o.fort = g;
    o.ghost = canPlace(g);
  }
  for (const p of projs)
    if (p.team === 'party' || vis[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y).proj = p;
  if (gate && seen[9 * MW + 19]) dpush(19 + 9 + 1.05).lintel = true;
  draws.sort((a, b) => a.d - b.d);
  const pd = ctrl.x + ctrl.y,
    ps = toScreen(ctrl.x, ctrl.y);
  for (const o of draws) {
    if (o.tile) {
      const s = toScreen(o.x + 0.5, o.y + 0.5);
      let alpha = o.v ? 1 : 0.45;
      if (o.d > pd + 0.5 && o.d < pd + 6 && Math.abs(s.x - ps.x) < 120 && s.y > ps.y - 10) alpha = 0.25; // cutaway
      ctx.globalAlpha = alpha;
      if (o.tile === 1)
        stamp(
          bake('wall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH, '#5e5850', '#3a3631', '#4a453e')),
          o.x,
          o.y
        );
      else if (o.tile === 7)
        stamp(
          bake('keepwall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH * 1.6, '#8a8378', '#55504a', '#6b655d')),
          o.x,
          o.y
        );
      else if (o.tile === 8) drawTower(o.x, o.y);
      else if (o.tile === 6) drawProp(propAt(o.x, o.y));
      else if (!drawSprite('object.tree', o.x + 0.5, o.y + 0.5, 0, false))
        stamp(
          bake('tree', 100, 160, 50, 110, () => {
            prism(0.4, 0.4, 0.6, 0.6, 16 * ZS, '#5b4128', '#3d2c1b', '#4a3521');
            prismAt(0.15, 0.15, 0.85, 0.85, 16 * ZS, 44 * ZS, '#3f5a2c', '#2a3d1d', '#334a24');
          }),
          o.x,
          o.y
        );
      ctx.globalAlpha = 1;
    } else if (o.deco) drawDeco(o.deco, o.x, o.y);
    else if (o.fort) drawFort(o.fort, o.ghost);
    else if (o.ent) o.ent.zombie ? drawZombie(o.ent) : drawEnt(o.ent);
    else if (o.lintel) drawLintel();
    else drawProj(o.proj);
  }
  drawLabels();
  // fx
  for (const f of fx) {
    const s = toScreen(f.x, f.y);
    if (f.kind === 'spark') {
      ctx.fillStyle = '#fff6c0';
      for (let k = 0; k < 6; k++) ctx.fillRect(s.x + (rnd() - 0.5) * 26, s.y - 20 + (rnd() - 0.5) * 26, 3, 3);
    }
    if (f.kind === 'puff') {
      ctx.globalAlpha = f.t * 2.5;
      ctx.fillStyle = f.c;
      for (let k = 0; k < 8; k++) ctx.fillRect(s.x + (rnd() - 0.5) * 34, s.y - 10 + (rnd() - 0.5) * 24, 5, 5);
      ctx.globalAlpha = 1;
    }
    if (f.kind === 'muzzle') {
      const k = Math.max(0, f.t / (f.dur || 0.09));
      const sz = Math.round(12 + (1 - k) * 10);
      ctx.globalAlpha = k;
      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(s.x - sz / 2, s.y - f.z - sz / 2, sz, sz);
      ctx.fillStyle = '#f3c76a';
      ctx.fillRect(s.x - sz / 4, s.y - f.z - sz / 4, sz / 2, sz / 2);
      ctx.globalAlpha = 1;
    }
    if (f.kind === 'smoke') {
      const k = Math.max(0, f.t / (f.dur || 0.7));
      const sz = Math.round((f.size || 8) * (1.85 - 0.85 * k));
      ctx.globalAlpha = Math.min(0.85, k * 0.9);
      ctx.fillStyle = f.c || '#b8b1a3';
      ctx.fillRect(s.x - sz / 2, s.y - f.z - sz / 2, sz, sz);
      ctx.globalAlpha = 1;
    }
  }
  // texts
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px "Courier New",monospace';
  for (const t of texts) {
    const s = toScreen(t.x, t.y);
    const yy = s.y - t.z * 30;
    ctx.globalAlpha = Math.min(1, t.t * 2);
    ctx.fillStyle = '#000';
    ctx.fillText(t.s, s.x + 1, yy + 1);
    ctx.fillStyle = t.c;
    ctx.fillText(t.s, s.x, yy);
  }
  ctx.globalAlpha = 1;
  // glyph stroke
  if (burst)
    burst.pts.forEach((p, i) => {
      if (p.res) return;
      const until = p.at - time;
      ctx.fillStyle = i === burst.idx ? '#f3c76a' : '#5e5850';
      ctx.fillRect(p.sx - 13, p.sy - 13, 26, 26);
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px "Courier New",monospace';
      ctx.fillText(String(i + 1), p.sx, p.sy + 5);
      const r = 13 + Math.max(0, until) * 45;
      ctx.strokeStyle = '#f3c76a';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.sx - r, p.sy - r, r * 2, r * 2);
      ctx.lineWidth = 1;
    });
  // hard-edged darkness bands, no gradient
  const RR = Math.max(VW, VH);
  for (const [r, a] of [
    [0.42, 0.16],
    [0.52, 0.28],
    [0.62, 0.42],
  ]) {
    ctx.fillStyle = 'rgba(0,0,0,' + a + ')';
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.moveTo(VW / 2 + RR * r, VH / 2);
    ctx.arc(VW / 2, VH / 2, RR * r, 0, 7, true);
    ctx.fill();
  }
  drawFireTiles();
  drawZones();
  drawSpellPreview();
  drawClericalOverlay();
  if (ctrl.aimTime !== null && state === 'play') drawMusketCone(ctrl);
  hud();
  drawGatePointer();
  drawBook();
  drawInventory();
  if (!buildOn) drawHotbar();
  drawRadial();
  drawRtsRadial();
  drawHealRadial();
  drawMemory();
  drawSkills();
}
function drawMusketCone(m) {
  const center = screenBearing(m.face),
    spread = musketSpread(m);
  const x = VW / 2,
    y = VH / 2 - MUSKET_Z;
  const radius = Math.min(Math.hypot(VW, VH), Math.max(110, Math.hypot(mouse.sx - x, mouse.sy - y)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - spread, center + spread);
  ctx.closePath();
  ctx.fillStyle = 'rgba(243,199,106,0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,219,140,0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function drawDeco(t, x, y) {
  if (t === 13) {
    prismAt(x + 0.38, y + 0.38, x + 0.62, y + 0.62, 0, 5 * ZS, '#2e2824', '#161311', '#221d19');
    return;
  } // charred stump from forest fire
  if (drawSprite(t === 12 ? 'object.stump' : 'object.sapling', x + 0.5, y + 0.5, 0, false)) return;
  if (t === 12) {
    prismAt(x + 0.38, y + 0.38, x + 0.62, y + 0.62, 0, 6 * ZS, '#a0723c', '#5b4128', '#7a5530');
    return;
  } // stump
  const s = saplings.get(y * MW + x),
    k = s ? (wavesMode() ? 0.5 : clamp(1 - (s.at - time) / RS.saplingGrowSeconds, 0.2, 1)) : 0.5; // sapling
  prismAt(x + 0.47, y + 0.47, x + 0.53, y + 0.53, 0, 8 * ZS, '#5b4128', '#3d2c1b', '#4a3521');
  prismAt(
    x + 0.5 - 0.16 * k,
    y + 0.5 - 0.16 * k,
    x + 0.5 + 0.16 * k,
    y + 0.5 + 0.16 * k,
    8 * ZS,
    14 * ZS * k + 4,
    '#6fae4a',
    '#3f5a2c',
    '#4f7a34'
  );
}
// a rotated box. Sides are painted back to front
function boxPrism(cs, z, h, top, left, right) {
  const S = cs.map(c => up(toScreen(c.x, c.y), z));
  const sides = [0, 1, 2, 3]
    .map(i => ({ i, j: (i + 1) % 4, d: cs[i].x + cs[i].y + cs[(i + 1) % 4].x + cs[(i + 1) % 4].y }))
    .sort((a, b) => a.d - b.d);
  for (const sd of sides) {
    const a = S[sd.i],
      b = S[sd.j];
    const lit = cs[sd.j].x - cs[sd.i].x - (cs[sd.j].y - cs[sd.i].y) < 0;
    poly([a, b, up(b, h), up(a, h)], lit ? right : left, '#000');
  }
  poly(
    S.map(p => up(p, h)),
    top,
    '#000'
  );
}
function drawFort(f, ghost) {
  const iron = f.mat === 'iron',
    base = iron ? '#8fa3b8' : '#8a6a3a',
    c = f.flash > 0 ? '#ffffff' : base,
    h = f.d.height * ZS;
  if (f.flash > 0) f.flash -= 1 / 60;
  if (ghost === undefined && drawSprite('object.build.' + f.kind, f.x, f.y, f.d.manaCost ? f.cd : 0, false)) return;
  if (ghost !== undefined) ctx.globalAlpha = 0.55;
  const cs = fortCorners(f);
  if (f.kind === 'barricade') {
    // a low box with stakes on top
    boxPrism(cs, 0, h * 0.6, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
    for (const k of [-0.35, 0, 0.35]) {
      const px = f.x + f.ca * k * f.len,
        py = f.y + f.sa * k * f.len;
      prismAt(
        px - 0.05,
        py - 0.05,
        px + 0.05,
        py + 0.05,
        h * 0.6,
        h * 0.8,
        shade(c, 1.3),
        shade(c, 0.5),
        shade(c, 0.7)
      );
    }
  } else if (f.kind === 'door') {
    boxPrism(cs, 0, h, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x - 3, m.y - h * 0.55, 6, 6); // handle
  } else if (f.kind === 'ballista') {
    // a low iron base, a post, and a glowing bow that turns to its target
    const bc = f.flash > 0 ? '#ffffff' : '#5e5850';
    boxPrism(cs, 0, h * 0.35, shade(bc, 1.2), shade(bc, 0.6), shade(bc, 0.85));
    prismAt(f.x - 0.1, f.y - 0.1, f.x + 0.1, f.y + 0.1, h * 0.35, h * 0.4, '#8fa3b8', '#55504a', '#6b655d');
    const z = h * 0.75,
      a = f.aim,
      P = (u, v) => {
        const q = toScreen(f.x + Math.cos(a) * u - Math.sin(a) * v, f.y + Math.sin(a) * u + Math.cos(a) * v);
        q.y -= z;
        return q;
      };
    const tip = P(0.55, 0),
      tail = P(-0.35, 0),
      l = P(-0.05, 0.45),
      r = P(-0.05, -0.45);
    ctx.strokeStyle = '#7a5530';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = f.d.color || '#7fe3ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(P(0.2, 0).x, P(0.2, 0).y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
    ctx.lineWidth = 1;
    if (f.cd > f.d.reload - 0.15) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(tip.x - 4, tip.y - 4, 8, 8);
    }
  } else boxPrism(cs, 0, h, shade(c, 1.1), shade(c, 0.5), shade(c, 0.75));
  ctx.globalAlpha = 1;
  if (ghost !== undefined) {
    if (f.d.range) {
      const pts = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * 6.283;
        pts.push(toScreen(f.x + Math.cos(a) * f.d.range, f.y + Math.sin(a) * f.d.range));
      }
      ctx.lineWidth = 2;
      poly(pts, null, '#7fe3ff');
    }
    ctx.strokeStyle = ghost ? '#e14b4b' : '#f3c76a';
    ctx.lineWidth = 3;
    poly(
      cs.map(p => toScreen(p.x, p.y)),
      null,
      ctx.strokeStyle
    );
    ctx.lineWidth = 1;
    const m = toScreen(f.x, f.y);
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.textAlign = 'center';
    const txt =
      ghost ||
      (f.d.manaCost ? f.d.name + ' -' + costText(costOf(f)) : f.d.name + ' ' + f.mat + ' -' + f.d[f.mat + 'Cost']);
    const w = ctx.measureText(txt).width + 10;
    ctx.fillStyle = ghost ? '#e14b4b' : '#f3c76a';
    ctx.fillRect(m.x - w / 2, m.y - h - 34, w, 18);
    ctx.fillStyle = '#000';
    ctx.fillText(txt, m.x, m.y - h - 21);
  } else if (f.hp < f.maxhp) {
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x - 16, m.y - h - 10, 32, 5);
    ctx.fillStyle = '#f3c76a';
    ctx.fillRect(m.x - 16, m.y - h - 10, (32 * f.hp) / f.maxhp, 5);
  }
}
// cheap draw for crowds: one box, a head, a hit flash
function drawZombie(o) {
  const r = o.r * 0.8,
    h = 22 * ZS,
    c = o.flash > 0 ? '#ffffff' : o.b.color;
  if (AN['enemy.zombie.walk'] && AN['enemy.zombie.walk'].sheet && entSprite(o)) return;
  const oct = ((Math.round(o.face / (Math.PI / 4)) % 8) + 8) % 8,
    fa = (oct * Math.PI) / 4;
  stamp(
    bake('z' + c + r + oct, 80, 90, 40, 70, () => {
      prismAt(-r, -r, r, r, 0, h, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
      const hx = Math.cos(fa) * 0.08,
        hy = Math.sin(fa) * 0.08;
      prismAt(
        hx - r * 0.6,
        hy - r * 0.6,
        hx + r * 0.6,
        hy + r * 0.6,
        h,
        7 * ZS,
        shade(c, 1.3),
        shade(c, 0.6),
        shade(c, 0.9)
      );
    }),
    o.x,
    o.y
  );
  if (o.st === 'wind') {
    const s = toScreen(o.x, o.y);
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(s.x - 3, s.y - h - 22, 6, 10);
  }
}
// keep entrance: tall towers with lit braziers, a lintel over the gate, and labels
function drawTower(x, y) {
  const H = WALLH * 2.3;
  prism(x - 0.05, y - 0.05, x + 1.05, y + 1.05, H, '#9a9387', '#5e5850', '#7a7369');
  prismAt(x - 0.1, y - 0.1, x + 1.1, y + 1.1, H, 8 * ZS, '#a8a194', '#5e5850', '#7a7369');
  const c = toScreen(x + 0.5, y + 0.5),
    f = Math.floor(time * 12) % 3;
  ctx.fillStyle = '#5b4128';
  ctx.fillRect(c.x - 7, c.y - H - 14 * ZS, 14, 8);
  ctx.fillStyle = '#ff8a3d';
  ctx.fillRect(c.x - 6 + f, c.y - H - 26 * ZS - f * 2, 12, 12);
  ctx.fillStyle = '#f3c76a';
  ctx.fillRect(c.x - 3, c.y - H - 22 * ZS - f, 6, 6);
}
function drawLintel() {
  prismAt(19, 9, 21, 10, WALLH * 1.6, 10 * ZS, '#a8a194', '#5e5850', '#7a7369');
}
function drawProp(p) {
  if (!p) return;
  const x = p.x,
    y = p.y,
    c = p.d.color,
    open = invOpen && openProp === p;
  if (drawSprite('object.' + p.type, x + 0.5, y + 0.5, 0, false)) {
    /* your sprite */
  } else if (p.type === 'chest') {
    prism(x + 0.15, y + 0.25, x + 0.85, y + 0.75, 14 * ZS, shade(c, 1.2), shade(c, 0.6), shade(c, 0.8));
    prismAt(
      x + 0.12,
      y + 0.22,
      x + 0.88,
      y + 0.78,
      14 * ZS,
      open ? 2 : 6 * ZS,
      open ? '#000' : shade(c, 1.35),
      '#3d2c1b',
      '#4a3521'
    );
  } else if (p.type === 'crate') {
    prism(x + 0.18, y + 0.18, x + 0.82, y + 0.82, 22 * ZS, shade(c, 1.2), shade(c, 0.6), shade(c, 0.8));
    const a = toScreen(x + 0.82, y + 0.18),
      b = toScreen(x + 0.82, y + 0.82);
    ctx.strokeStyle = '#3d2c1b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y - 22 * ZS);
    ctx.moveTo(a.x, a.y - 22 * ZS);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineWidth = 1;
  } else {
    prism(x + 0.25, y + 0.25, x + 0.75, y + 0.75, 26 * ZS, shade(c, 1.3), shade(c, 0.6), shade(c, 0.8));
    prismAt(x + 0.24, y + 0.24, x + 0.76, y + 0.76, 8 * ZS, 3, '#2b2825', '#2b2825', '#2b2825');
    prismAt(x + 0.24, y + 0.24, x + 0.76, y + 0.76, 19 * ZS, 3, '#2b2825', '#2b2825', '#2b2825');
  }
  if (ctrl && nearProp(ctrl) === p && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    ctx.fillStyle = '#f3c76a';
    ctx.fillRect(s.x - 46, s.y - 58 * ZS, 92, 20);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(keyName(KB.interact) + ': OPEN ' + p.d.name.toUpperCase(), s.x, s.y - 58 * ZS + 14);
  }
}
function label(wx, wy, z, text, bg, fg) {
  const s = toScreen(wx, wy);
  ctx.font = 'bold 14px "Courier New",monospace';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 16,
    y = s.y - z;
  ctx.fillStyle = '#000';
  ctx.fillRect(s.x - w / 2 + 3, y - 17, w, 24);
  ctx.fillStyle = bg;
  ctx.fillRect(s.x - w / 2, y - 20, w, 24);
  ctx.fillStyle = fg;
  ctx.fillText(text, s.x, y - 3);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s.x - 8, y + 4);
  ctx.lineTo(s.x + 8, y + 4);
  ctx.lineTo(s.x, y + 14);
  ctx.fill();
}
function drawLabels() {
  if (!gate) return;
  const bob = Math.sin(time * 4) * 4;
  label(20, 10, WALLH * 2.9 + bob, 'KEEP ENTRANCE', '#f3c76a', '#000');
  if (seen[3 * MW + 19]) label(20, 3.5, 40 * ZS + bob, 'WAY DOWN', '#e9e4d4', '#000');
}
// points to the keep gate from the edge of the screen when it is off-screen
function drawGatePointer() {
  if (!gate || !ctrl || state !== 'play') return;
  const s = toScreen(gate.x, gate.y + 0.5),
    m = 60;
  const d = Math.round(Math.hypot(gate.x - ctrl.x, gate.y - ctrl.y));
  if (s.x > m && s.x < VW - m && s.y > m && s.y < VH - m) return;
  const cx = VW / 2,
    cy = VH / 2,
    a = Math.atan2(s.y - cy, s.x - cx);
  const k = Math.min((VW / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
  const px = cx + Math.cos(a) * k,
    py = cy + Math.sin(a) * k;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(a);
  ctx.fillStyle = '#f3c76a';
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-8, -14);
  ctx.lineTo(-8, 14);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#000';
  ctx.fillRect(px - 52, py + 18, 104, 20);
  ctx.fillStyle = '#f3c76a';
  ctx.font = 'bold 12px "Courier New",monospace';
  ctx.textAlign = 'center';
  ctx.fillText('KEEP ' + d + ' TILES', px, py + 32);
}
function prismAt(x0, y0, x1, y1, z, h, top, left, right) {
  const ax = sxOf(x0, y0),
    ay = syOf(x0, y0) - z,
    bx = sxOf(x1, y0),
    by = syOf(x1, y0) - z,
    cx = sxOf(x1, y1),
    cy = syOf(x1, y1) - z,
    dx = sxOf(x0, y1),
    dy = syOf(x0, y1) - z;
  quad(dx, dy, cx, cy, cx, cy - h, dx, dy - h, left); // south face
  quad(bx, by, cx, cy, cx, cy - h, bx, by - h, right); // east face
  quad(ax, ay - h, bx, by - h, cx, cy - h, dx, dy - h, top);
}
const SHADES = new Map(); // shade() is called per body per frame; the strings are cached
function shade(hex, f) {
  const k = hex + f;
  let v = SHADES.get(k);
  if (v === undefined) {
    v = shadeRaw(hex, f);
    SHADES.set(k, v);
  }
  return v;
}
// Baked sprites: the iso projection is the same everywhere on screen, so a shape drawn once at the
// origin can be stamped with drawImage. Used for zombies, trees and wall tiles (the big crowds).
const BAKED = new Map();
function bake(key, w, h, ox, oy, draw) {
  let c = BAKED.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const sc = ctx,
    sx = camSX,
    sy = camSY;
  ctx = c.getContext('2d');
  camSX = VW / 2 - ox;
  camSY = VH / 2 - oy; // toScreen(0, 0) lands on (ox, oy)
  try {
    draw();
  } finally {
    ctx = sc;
    camSX = sx;
    camSY = sy;
  }
  c.ox = ox;
  c.oy = oy;
  BAKED.set(key, c);
  return c;
}
function stamp(c, wx, wy) {
  ctx.drawImage(c, Math.round(sxOf(wx, wy) - c.ox), Math.round(syOf(wx, wy) - c.oy));
}
function shadeRaw(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) * f) | 0,
    g = Math.min(255, ((n >> 8) & 255) * f) | 0,
    b = Math.min(255, (n & 255) * f) | 0;
  return `rgb(${r},${g},${b})`;
}
function drawEnt(o) {
  const col = o.team === 'party' ? o.c.color : o.b.color,
    r = o.r,
    baseH = (o.team === 'party' ? 30 : o.type === 'brute' ? 34 : 24) * ZS,
    h = o.sliding ? baseH * 0.72 : baseH;
  const flash = o.flash > 0 || o.hurtT > 0;
  // shadow (stays anchored on the floor while jumping/bobbing)
  poly(
    [toScreen(o.x - r, o.y - r), toScreen(o.x + r, o.y - r), toScreen(o.x + r, o.y + r), toScreen(o.x - r, o.y + r)],
    'rgba(0,0,0,.45)'
  );
  if (o.sliding) {
    const ss = toScreen(o.x, o.y);
    ctx.fillStyle = '#f3c76a';
    ctx.fillRect(ss.x - 14, ss.y - 2, 28, 4);
  }
  const c = flash ? '#ffffff' : col;
  const spr = entSprite(o); // your sprite sheet, if this action has one
  // walk bob + vertical jump height: body, head, hair and held items rise; shadow stays on the floor
  const bob = bobOf(o) + (o.z || 0) * 28 * ZS;
  if (bob) ctx.translate(0, -bob);
  if (!spr) {
    drawHair(o, h, 'behind'); // long hair, tails and braids behind the body
    drawWeapon(o, h, 'back'); // anything held behind the body is drawn first, so the body hides it
    prismAt(
      o.x - r * 0.8,
      o.y - r * 0.8,
      o.x + r * 0.8,
      o.y + r * 0.8,
      0,
      h,
      shade(c, 1.15),
      shade(c, 0.6),
      shade(c, 0.8)
    );
    if (o.team === 'party')
      prismAt(o.x - r * 0.5, o.y - r * 0.5, o.x + r * 0.5, o.y + r * 0.5, h, 10 * ZS, '#e9e4d4', '#8c8578', '#b8b0a0');
    if (o.team === 'party') drawHair(o, h, 'front'); // cap, bangs and spikes over the head
  }
  if (!spr && o.team !== 'party') {
    if (o.type.startsWith('skeleton')) {
      prismAt(
        o.x - r * 0.45,
        o.y - r * 0.45,
        o.x + r * 0.45,
        o.y + r * 0.45,
        h,
        9 * ZS,
        '#f0ead8',
        '#8c8578',
        '#b8b0a0'
      );
      if (o.type === 'skeleton_mage')
        prismAt(
          o.x - r * 0.3,
          o.y - r * 0.3,
          o.x + r * 0.3,
          o.y + r * 0.3,
          h + 9 * ZS,
          8 * ZS,
          ELCOL[o.b.bolt] || '#e9e4d4',
          '#3a3631',
          '#5e5850'
        );
    }
  }
  // weapon, animated through wind-up, strike and recovery
  if (!spr) drawWeapon(o, h, 'front');
  if (bob) ctx.translate(0, bob);
  const s = toScreen(o.x, o.y);
  // labels: enemy wind-up direction, guard direction, stun
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px "Courier New",monospace';
  const ty = s.y - h - (o.team === 'party' ? 16 : 8) - bob; // labels follow the bobbing head
  if (o.st === 'wind' && !o.b.ranged) {
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(s.x - 11, ty - 15, 22, 20);
    ctx.fillStyle = '#000';
    ctx.fillText(DIRSYM[o.dir], s.x, ty);
  } else if (o.st === 'wind') {
    ctx.fillStyle = '#e14b4b';
    ctx.fillText('!', s.x, ty);
  }
  if (o.blocking) {
    ctx.fillStyle = '#9fb0c8';
    ctx.fillText('[' + DIRSYM[o.blockDir] + ']', s.x + 24, ty + 4);
  }
  if (o.stunT > 0 || o.st === 'stun') {
    ctx.fillStyle = '#f3c76a';
    ctx.font = 'bold 11px "Courier New",monospace';
    ctx.fillText('STUN', s.x, ty - 14);
  }
  // hp tick for enemies
  if (o.team === 'enemy' && o.hp < o.maxhp) {
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 15, s.y + 6, 30, 5);
    ctx.fillStyle = '#c63d3d';
    ctx.fillRect(s.x - 15, s.y + 6, 30 * Math.max(0, o.hp / o.maxhp), 5);
  }
  if (o === ctrl) {
    const f1 = toScreen(o.x + Math.cos(o.face) * (r + 0.55), o.y + Math.sin(o.face) * (r + 0.55)),
      f2 = toScreen(o.x + Math.cos(o.face + 0.35) * (r + 0.25), o.y + Math.sin(o.face + 0.35) * (r + 0.25)),
      f3 = toScreen(o.x + Math.cos(o.face - 0.35) * (r + 0.25), o.y + Math.sin(o.face - 0.35) * (r + 0.25));
    poly([f1, f2, f3], '#f3c76a');
  }
  if (o === ctrl) {
    ctx.strokeStyle = '#f3c76a';
    ctx.lineWidth = 2;
    poly(
      [
        toScreen(o.x - r - 0.15, o.y - r - 0.15),
        toScreen(o.x + r + 0.15, o.y - r - 0.15),
        toScreen(o.x + r + 0.15, o.y + r + 0.15),
        toScreen(o.x - r - 0.15, o.y + r + 0.15),
      ],
      null,
      '#f3c76a'
    );
    ctx.lineWidth = 1;
  }
}

function drawClericalOverlay() {
  if (!ctrl || state !== 'play' || !ctrl.c.clerical) return;
  // Simple Heal hover highlight & 2-tile range ring + active heal beam
  if (isClericSimpleHeal(ctrl)) {
    const sp = SP.simple_heal || { maxRange: 2 };
    const maxD = sp.maxRange || 2;
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push(toScreen(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD));
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(126,224,126,0.35)';
    ctx.lineWidth = 1.5;
    poly(pts, null, 'rgba(126,224,126,0.35)');
    if (healHoverTarget) {
      const inRange = dist(ctrl, healHoverTarget) <= maxD;
      const hs = toScreen(healHoverTarget.x, healHoverTarget.y);
      const col = inRange ? '#7ee07e' : '#c63d3d';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(hs.x - 22, hs.y - 54 * ZS, 44, 56 * ZS);
      ctx.fillStyle = '#000';
      ctx.fillRect(hs.x - 44, hs.y - 54 * ZS - 18, 88, 16);
      ctx.fillStyle = col;
      ctx.font = 'bold 10px "Courier New",monospace';
      ctx.textAlign = 'center';
      ctx.fillText(inRange ? (healBeam ? 'HEALING +2/S' : 'HOLD LMB: HEAL') : 'OUT OF RANGE', hs.x, hs.y - 54 * ZS - 6);
    }
    if (healBeam) {
      const a = toScreen(healBeam.from.x, healBeam.from.y);
      const b = toScreen(healBeam.to.x, healBeam.to.y);
      ctx.strokeStyle = '#7ee07e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 20 * ZS);
      ctx.lineTo(b.x, b.y - 20 * ZS);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Fatigue Sapping: 5-tile range ring, hover highlight & active stamina beam
  if (isClericFatigueSapping(ctrl)) {
    const sp = SP.fatigue_sapping || { maxRange: 5 };
    const maxD = sp.maxRange || 5;
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreen(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD));
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(243,199,106,0.35)';
    ctx.lineWidth = 1.5;
    poly(pts, null, 'rgba(243,199,106,0.35)');
    if (fatigueHoverTarget) {
      const inRange = dist(ctrl, fatigueHoverTarget) <= maxD;
      const hs = toScreen(fatigueHoverTarget.x, fatigueHoverTarget.y);
      const col = inRange ? '#f3c76a' : '#c63d3d';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(hs.x - 22, hs.y - 54 * ZS, 44, 56 * ZS);
      ctx.fillStyle = '#000';
      ctx.fillRect(hs.x - 54, hs.y - 54 * ZS - 18, 108, 16);
      ctx.fillStyle = col;
      ctx.font = 'bold 10px "Courier New",monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        inRange ? (fatigueBeam ? 'SAPPING +5 STA/S' : 'HOLD LMB: +STA') : 'OUT OF RANGE',
        hs.x,
        hs.y - 54 * ZS - 6
      );
    }
    if (fatigueBeam) {
      const a = toScreen(fatigueBeam.from.x, fatigueBeam.from.y);
      const b = toScreen(fatigueBeam.to.x, fatigueBeam.to.y);
      ctx.strokeStyle = '#f3c76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 20 * ZS);
      ctx.lineTo(b.x, b.y - 20 * ZS);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Healing Prayer: 2.5-tile AoE ring + progress bar while holding E
  if (isClericPrayer(ctrl) && ctrl.prayerT > 0) {
    const sp = SP.healing_prayer || { holdTime: 3.5, radius: 2.5 };
    const holdTime = sp.holdTime || 3.5;
    const rad = sp.radius || 2.5;
    const frac = clamp(ctrl.prayerT / holdTime, 0, 1);
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreen(ctrl.x + Math.cos(a) * rad, ctrl.y + Math.sin(a) * rad));
    }
    ctx.save();
    poly(pts, 'rgba(126,224,126,0.12)', '#7ee07e');
    const s = toScreen(ctrl.x, ctrl.y);
    const bw = 112,
      bh = 16,
      bx = s.x - bw / 2,
      by = s.y - 68 * ZS;
    ctx.fillStyle = '#000';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#141311';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#7ee07e';
    ctx.fillRect(bx, by, Math.round(bw * frac), bh);
    ctx.strokeStyle = '#f3c76a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#e9e4d4';
    ctx.font = 'bold 10px "Courier New",monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PRAYER ' + ctrl.prayerT.toFixed(1) + '/' + holdTime.toFixed(1) + 'S', s.x, by - 5);
    ctx.restore();
  }
}
