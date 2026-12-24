// Drawing the things in the world: forts, props, pickups, labels, zombies and party/enemy bodies.
function drawDeco(t, x, y) {
  const T = treeKindAt(y * MW + x),
    w = T ? Math.max(0.09, T.trunkWidth * 0.6) : 0.12; // stumps are as wide as the tree was
  if (t === 13) {
    prismAt(x + 0.5 - w, y + 0.5 - w, x + 0.5 + w, y + 0.5 + w, 0, 5 * ZS, '#2e2824', '#161311', '#221d19');
    return;
  } // charred stump from forest fire
  if (drawSprite(t === 12 ? 'object.stump' : 'object.sapling', x + 0.5, y + 0.5, 0, false)) return;
  if (t === 12) {
    prismAt(x + 0.5 - w, y + 0.5 - w, x + 0.5 + w, y + 0.5 + w, 0, 6 * ZS, '#a0723c', '#5b4128', '#7a5530');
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
  const isBp = ghost === undefined && !f.built;
  if (f.flash > 0) f.flash -= 1 / 60;
  if (ghost === undefined && !isBp && drawSprite('object.build.' + f.kind, f.x, f.y, f.d.manaCost ? f.cd : 0, false))
    return;
  if (ghost !== undefined) ctx.globalAlpha = 0.55;
  else if (isBp) ctx.globalAlpha = 0.42;
  const cs = fortCorners(f);
  if (f.kind === 'plank') {
    boxPrism(cs, 0, Math.max(3, h), shade(c, 1.12), shade(c, 0.55), shade(c, 0.78));
    // Plank board seams (or iron rivets)
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    for (const off of [-0.18, 0.18]) {
      const a = toScreen(f.x - f.ca * 0.48 - f.sa * off, f.y - f.sa * 0.48 + f.ca * off);
      const b = toScreen(f.x + f.ca * 0.48 - f.sa * off, f.y + f.sa * 0.48 + f.ca * off);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - Math.max(3, h));
      ctx.lineTo(b.x, b.y - Math.max(3, h));
      ctx.stroke();
    }
  } else if (f.kind === 'palisade') {
    // Tall thin 1x2 row of pointed timber or iron stakes
    boxPrism(cs, 0, h * 0.85, shade(c, 1.1), shade(c, 0.52), shade(c, 0.76));
    for (let k = -0.4; k <= 0.41; k += 0.2) {
      const px = f.x + f.ca * k * f.len,
        py = f.y + f.sa * k * f.len;
      prismAt(
        px - 0.07,
        py - 0.07,
        px + 0.07,
        py + 0.07,
        h * 0.85,
        h * 0.22,
        shade(c, 1.28),
        shade(c, 0.48),
        shade(c, 0.7)
      );
    }
  } else if (f.kind === 'gate') {
    // 1x2 gate frame connecting to palisades (openable for party, blocks zombies)
    boxPrism(cs, 0, h * 0.78, shade(c, 1.16), shade(c, 0.56), shade(c, 0.82));
    for (const end of [-0.46, 0.46]) {
      const px = f.x + f.ca * end * f.len,
        py = f.y + f.sa * end * f.len;
      prismAt(px - 0.1, py - 0.1, px + 0.1, py + 0.1, 0, h * 1.06, shade(c, 1.25), shade(c, 0.48), shade(c, 0.7));
    }
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = iron ? '#cfd6de' : '#f3c76a';
    ctx.fillRect(m.x - 5, m.y - h * 0.52, 10, 6);
  } else if (f.kind === 'barricade') {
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
    ctx.fillStyle = iron ? '#cfd6de' : '#000';
    ctx.fillRect(m.x - 4, m.y - h * 0.55, 8, 6);
  } else if (f.kind === 'ballista') {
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

  // Auto-connect links (within 1.1 tiles) for palisades, gates, and doors
  if (f.links && f.links.length) {
    ctx.strokeStyle = ghost !== undefined ? '#7ee07e' : shade(c, 0.9);
    ctx.lineWidth = ghost !== undefined ? 3 : 5;
    for (const lk of f.links) {
      const pa = toScreen(lk.ax, lk.ay),
        pb = toScreen(lk.bx, lk.by);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y - h * 0.55);
      ctx.lineTo(pb.x, pb.y - h * 0.55);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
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
    ctx.strokeStyle = ghost ? '#e14b4b' : f.links && f.links.length ? '#7ee07e' : UI.paper;
    ctx.lineWidth = 3;
    poly(
      cs.map(p => toScreen(p.x, p.y)),
      null,
      ctx.strokeStyle
    );
    ctx.lineWidth = 1;
    const m = toScreen(f.x, f.y);
    const linkNote = f.links && f.links.length ? ' [LINKED]' : '';
    const txt =
      ghost ||
      (f.d.manaCost
        ? f.d.name + ' -' + costText(costOf(f))
        : f.d.name + ' ' + f.mat + ' -' + f.d[f.mat + 'Cost'] + linkNote);
    drawUiTag(m.x, m.y - h - 25, txt, { color: ghost ? '#e3b3ad' : UI.paper, edge: ghost ? '#e14b4b' : UI.edge });
  } else if (isBp) {
    // Blueprint wireframe outline & retained 5s build effort progress bar
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = buildChannelFort === f ? '#7ee07e' : UI.paper;
    ctx.lineWidth = 2;
    poly(
      cs.map(p => toScreen(p.x, p.y)),
      null,
      ctx.strokeStyle
    );
    ctx.setLineDash([]);
    const m = toScreen(f.x, f.y);
    const bw = 64,
      bh = 8,
      bx = m.x - bw / 2,
      by = m.y - Math.max(18, h) - 18;
    const frac = clamp((f.effort || 0) / Math.max(0.1, f.effortMax || 5), 0, 1);
    drawSlate(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = buildChannelFort === f ? '#7ee07e' : UI.paper;
    ctx.fillRect(bx, by, Math.round(bw * frac), bh);
    ctx.font = uiText(10, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e9e4d4';
    ctx.fillText(
      (buildChannelFort === f ? 'BUILDING ' : 'EFFORT ') + (f.effort || 0).toFixed(1) + '/' + (f.effortMax || 5) + 'S',
      m.x,
      by - 4
    );
    ctx.restore();
  } else if (f.hp < f.maxhp) {
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x - 16, m.y - h - 10, 32, 5);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(m.x - 16, m.y - h - 10, (32 * f.hp) / f.maxhp, 5);
  }
}
/** How far a wading body is drawn below its feet's height, in px. h: the body's drawn height. */
const sinkPx = (o, h) => Math.round((o.sink || 0) * D.water.sink * h);
let waterY = null; // screen y of the surface around the body being drawn, in its own shifted space; null when dry
/** Hide what is under the surface: everything below a curved waterline. Pair with unclipWater. */
function clipToWater(o, h) {
  if (waterY === null) return;
  const x = toScreen(o.x, o.y).x;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 200, waterY - h - 300, 400, h + 300);
  ctx.ellipse(x, waterY, o.r * HW * 1.1, o.r * HH * 1.1, 0, 0, Math.PI);
  ctx.clip();
}
function unclipWater() {
  if (waterY !== null) ctx.restore();
}
/** Rings on the surface around a wading body; two flat ones that keep widening. */
function drawWaterRings(o) {
  const s = toScreenZ(o.x, o.y, groundZ(o));
  ctx.strokeStyle = '#8fd6f5';
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const p = (time * 0.7 + k * 0.5) % 1,
      r = o.r * (1.1 + p * 0.9);
    ctx.globalAlpha = 0.75 * (1 - p) * o.sink;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r * HW, r * HH, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}
/** A zombie with its drawn sprite (js/59-foeart.js): one or two stamps, plus the waterline when it wades. */
function drawFoeZombie(o, zLift) {
  const sunk = o.sink > 0 ? sinkPx(o, 22 * ZS) : 0;
  if (sunk) {
    ctx.translate(0, sunk);
    waterY = toScreen(o.x, o.y).y - sunk;
    clipToWater(o, 22 * ZS);
  }
  FoeArt.draw(o);
  if (sunk) {
    unclipWater();
    waterY = null;
    ctx.translate(0, -sunk);
  }
  if (o.st === 'wind') {
    const s = toScreen(o.x, o.y);
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(s.x - 3, s.y + sunk - FoeArt.height(o.type) - 14, 6, 10);
  }
  if (zLift) ctx.translate(0, zLift);
}
// cheap draw for crowds: one box, a head, a hit flash
function drawZombie(o) {
  const zLift = (o.z || 0) * Z_PX + (o.lift || 0) * ZS;
  if (zLift) ctx.translate(0, -zLift);
  const r = o.r * 0.8,
    sunk = o.sink > 0 ? Math.round(sinkPx(o, 22 * ZS) / 5) * 5 : 0, // in steps, so few looks get baked
    h = 22 * ZS - sunk, // a box in water is just a shorter box
    c = o.flash > 0 ? '#ffffff' : o.b.color;
  if (AN['enemy.zombie.walk'] && AN['enemy.zombie.walk'].sheet && entSprite(o)) return;
  if (FoeArt.has(o.type)) return drawFoeZombie(o, zLift);
  const oct = ((Math.round(o.face / (Math.PI / 4)) % 8) + 8) % 8,
    fa = (oct * Math.PI) / 4;
  stamp(
    bake('z' + c + r + oct + (sunk && '~' + sunk), 80, 90, 40, 70, () => {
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
  if (zLift) ctx.translate(0, zLift);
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
  } else if (p.d.shop) {
    drawTraderProp(p, c);
  } else drawContainer(p, open);
  if (ctrl && nearProp(ctrl) === p && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(
      s.x,
      s.y - (p.d.shop ? 92 : 58) * ZS + 10,
      keyName(KB.interact) + (p.d.shop ? ': TRADE' : ': OPEN ' + p.d.name.toUpperCase()),
      { edge: UI.paper }
    );
  } else if (p.d.shop && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(s.x, s.y - 92 * ZS + 10, p.d.name.toUpperCase(), { accent: '#c9a24a', edge: UI.paper });
  }
}
/** Placeholder trader: a rug of goods, a pack and a standing figure (the designer's sprite replaces it). */
function drawTraderProp(p, c) {
  const x = p.x,
    y = p.y;
  prismAt(x - 0.1, y - 0.05, x + 1.1, y + 1.05, 0, 2, shade(c, 1.25), shade(c, 0.55), shade(c, 0.75));
  prism(x + 0.05, y + 0.6, x + 0.4, y + 0.95, 18 * ZS, '#8a6a3a', '#4a3521', '#5b4128');
  prismAt(x + 0.08, y + 0.08, x + 0.3, y + 0.3, 2, 9 * ZS, '#8fa3b8', '#55606e', '#6b7785');
  prismAt(x + 0.75, y + 0.1, x + 0.95, y + 0.3, 2, 7 * ZS, '#c63d3d', '#7a2424', '#9a2e2e');
  if (p.npc) return; // a person stands here already (js/32-residents.js)
  prism(x + 0.5, y + 0.45, x + 0.78, y + 0.73, 46 * ZS, shade(c, 1.4), shade(c, 0.7), shade(c, 0.95));
  const s = toScreen(x + 0.64, y + 0.59);
  ctx.fillStyle = '#d8c4a8';
  ctx.beginPath();
  ctx.arc(s.x, s.y - 54 * ZS, 7 * ZS, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(c, 0.6);
  ctx.fillRect(s.x - 9 * ZS, s.y - 60 * ZS, 18 * ZS, 4 * ZS);
}
/** Coins (a small gold stack) or an item (a little bundle in its colour) lying on the floor. */
function drawPickup(p) {
  const s = toScreen(p.x, p.y),
    lift = (p.z || 0) * Z_PX + 4 + Math.abs(Math.sin(time * 4 + p.x)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - (p.z || 0) * Z_PX, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.item) {
    const it = IT[p.item];
    ctx.fillStyle = (it && it.color) || '#cfd6de';
    ctx.fillRect(s.x - 6, s.y - lift - 10, 12, 10);
    ctx.strokeStyle = '#1c1c1e';
    ctx.strokeRect(s.x - 5.5, s.y - lift - 9.5, 11, 9);
    return;
  }
  const n = Math.min(4, 1 + Math.floor(p.coins / 4));
  for (let k = 0; k < n; k++) {
    const yy = s.y - lift - k * 2.5;
    ctx.fillStyle = '#8a6a2a';
    ctx.beginPath();
    ctx.ellipse(s.x, yy + 1, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e3c26a';
    ctx.beginPath();
    ctx.ellipse(s.x, yy, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
/** World marker: a charcoal tag with ivory type and a pointer, optionally with a colour strip. */
function label(wx, wy, z, text, accent = '') {
  const s = toScreen(wx, wy),
    y = s.y - z;
  drawUiTag(s.x, y - 8, text, { font: uiText(13, true), accent, edge: UI.paper, h: 24 });
  ctx.fillStyle = UI.paper;
  ctx.beginPath();
  ctx.moveTo(s.x - 7, y + 4);
  ctx.lineTo(s.x + 7, y + 4);
  ctx.lineTo(s.x, y + 13);
  ctx.fill();
}
function drawLabels() {
  if (!gate) return;
  if (gate.label) {
    if (seen[Math.floor(gate.y) * MW + Math.floor(gate.x)])
      label(gate.x, gate.y, WALLH * 2.2 + Math.sin(time * 4) * 4, gate.label);
    return;
  }
  const bob = Math.sin(time * 4) * 4;
  label(20, 10, WALLH * 2.9 + bob, 'KEEP ENTRANCE');
  if (seen[3 * MW + 19]) label(20, 3.5, 40 * ZS + bob, 'WAY DOWN');
}
// points to the keep gate from the edge of the screen when it is off-screen
function drawGatePointer() {
  if (gate) drawEdgePointer(gate.x, gate.y, gate.label || 'KEEP');
}
/** An arrow with a name and distance at the edge of the screen, while the spot itself is out of view. */
function drawEdgePointer(x, y, name) {
  if (!ctrl || state !== 'play') return;
  const s = toScreen(x, y + 0.5),
    m = 60;
  const d = Math.round(Math.hypot(x - ctrl.x, y - ctrl.y));
  if (s.x > m && s.x < VW - m && s.y > m && s.y < VH - m) return;
  const cx = VW / 2,
    cy = VH / 2,
    a = Math.atan2(s.y - cy, s.x - cx);
  const k = Math.min((VW / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
  const px = cx + Math.cos(a) * k,
    py = cy + Math.sin(a) * k;
  ctx.save();
  ctx.translate(px, Math.max(py, (px > VW - 362 ? questHudBottom : 0) + 16));
  ctx.rotate(a);
  ctx.fillStyle = UI.paper;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-8, -14);
  ctx.lineTo(-8, 14);
  ctx.fill();
  ctx.restore();
  // under the tracked quest, not across it
  const tagY = Math.max(py, (px > VW - 362 ? questHudBottom : 0) + 16);
  const text = name + ' ' + d + ' TILES';
  ctx.font = uiText(12, true);
  const half = ctx.measureText(text).width / 2 + 16; // keep the whole tag on screen
  drawUiTag(clamp(px, half, VW - half), tagY + 28, text);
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
function drawEnt(o) {
  const col = o.team === 'party' ? o.c.color : o.b.color,
    r = o.r,
    baseH = (o.team === 'party' ? 30 : o.type === 'brute' ? 34 : 24) * ZS,
    h = baseH; // crouching and sliding lower the body in js/24-characters.js
  const flash = o.flash > 0 || o.hurtT > 0;
  const gZ = groundZ(o);
  const sunk = sinkPx(o, h); // wading: the body is drawn this much lower and hidden below the surface
  if (sunk) drawWaterRings(o);
  // shadow (stays anchored on the supporting floor/terrace/bridge while jumping/bobbing); none on water
  else if (softLight()) contactShadow(o.x, o.y, gZ, r);
  else
    poly(
      [
        toScreenZ(o.x - r, o.y - r, gZ),
        toScreenZ(o.x + r, o.y - r, gZ),
        toScreenZ(o.x + r, o.y + r, gZ),
        toScreenZ(o.x - r, o.y + r, gZ),
      ],
      'rgba(0,0,0,.45)'
    );
  if (o.sliding) {
    const ss = toScreenZ(o.x, o.y, gZ);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(ss.x - 14, ss.y - 2, 28, 4);
  }
  const c = flash ? '#ffffff' : col;
  // walk bob + vertical Z elevation/jump height (1.0 world Z = Z_PX = 44 px, 0.5 step = 22 px)
  const bob = bobOf(o) + (o.z || 0) * Z_PX - sunk + (o.lift || 0) * ZS; // lift: thrown by wind
  if (bob) ctx.translate(0, -bob);
  if (sunk) waterY = toScreen(o.x, o.y).y - sunk + bobOf(o);
  clipToWater(o, h);
  // a combo step turns the hips and bends the knees; put back once drawn
  const face = o.face,
    crouch = o.crouchPose,
    swing = swingBody(o);
  o.face += swing.twist;
  if (swing.crouch) o.crouchPose = Math.max(crouch || 0, swing.crouch);
  const sheet = entSprite(o), // your sprite sheet, if this action has one
    art = !sheet && FoeArt.draw(o), // else the sprite drawn in code, if this enemy has one
    spr = sheet || art;
  unclipWater();
  if (!spr) {
    if (o.team === 'party') Dolls.prepare(o);
    if (o.type !== 'bear') drawWeapon(o, h, 'back'); // anything held behind the body is drawn first, so the body hides it
    if (o.team === 'party') {
      clipToWater(o, h);
      Dolls.body(o, h);
      unclipWater();
    } else
      prismAt(
        o.x - r * 0.8,
        o.y - r * 0.8,
        o.x + r * 0.8,
        o.y + r * 0.8,
        sunk,
        h - sunk,
        shade(c, 1.15),
        shade(c, 0.6),
        shade(c, 0.8)
      );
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
  if (!spr && o.type === 'bear') {
    const hx = o.x + Math.cos(o.face) * r * 1.1,
      hy = o.y + Math.sin(o.face) * r * 1.1;
    prismAt(hx - r * 0.45, hy - r * 0.45, hx + r * 0.45, hy + r * 0.45, h * 0.45, 12 * ZS, shade(c, 1.2), shade(c, 0.65), shade(c, 0.85)); // prettier-ignore
  }
  // weapon, animated through wind-up, strike and recovery
  if (!spr && o.type !== 'bear') drawWeapon(o, h, 'front');
  o.face = face;
  o.crouchPose = crouch;
  if (bob) ctx.translate(0, bob);
  waterY = null;
  const s = toScreenZ(o.x, o.y, o.z); // feet, at the entity's own height
  // labels: enemy wind-up direction, guard direction, stun
  ctx.textAlign = 'center';
  ctx.font = uiText(15, true);
  const ty = s.y - (art ? FoeArt.height(o.type) : h) - (o.team === 'party' ? 16 : 8) - bobOf(o) + sunk; // labels follow the bobbing head
  if (o.st === 'wind' && o.team === 'enemy') {
    const k = 1 - Math.max(0, o.t) / (o.special ? o.windT : o.b.windup);
    if (o.tele) groundRing(o.tele.x, o.tele.y, o.z, o.tele.r, '#e14b4b', k);
    // how far the wind-up has got, under the direction
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 12, ty + 7, 24, 4);
    ctx.fillStyle = '#f0ede4';
    ctx.fillRect(s.x - 11, ty + 8, 22 * clamp(k, 0, 1), 2);
  }
  if (o.st === 'wind' && (!o.b.ranged || (o.special && !o.tele))) {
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
    // above the weapon a party member holds overhead (js/07-guard.js)
    if (o.team === 'party') ctx.fillText('[' + DIRSYM[o.blockDir] + ']', s.x, ty - 24);
    else ctx.fillText('[' + DIRSYM[o.blockDir] + ']', s.x + 24, ty + 4);
  }
  if (o.stunT > 0 || o.st === 'stun') {
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(11, true);
    ctx.fillText('STUN', s.x, ty - 14);
  }
  if (o.team === 'enemy') drawAwareness(o, s.x, ty - 18);
  // hp tick for enemies
  if (o.team === 'enemy' && o.hp < o.maxhp) {
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 15, s.y + 6, 30, 5);
    ctx.fillStyle = '#c63d3d';
    ctx.fillRect(s.x - 15, s.y + 6, 30 * Math.max(0, o.hp / o.maxhp), 5);
  }
  // stamina tick for enemies that have blocked (empty = the next block breaks their guard)
  if (o.team === 'enemy' && o.maxSta > 0 && o.sta < o.maxSta) {
    const y = s.y + (o.hp < o.maxhp ? 12 : 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 15, y, 30, 3);
    ctx.fillStyle = '#cac09f'; // same colour as the party stamina meter
    ctx.fillRect(s.x - 15, y, 30 * Math.max(0, o.sta / o.maxSta), 3);
  }
  if (o === ctrl) {
    const f1 = toScreenZ(o.x + Math.cos(o.face) * (r + 0.55), o.y + Math.sin(o.face) * (r + 0.55), gZ),
      f2 = toScreenZ(o.x + Math.cos(o.face + 0.35) * (r + 0.25), o.y + Math.sin(o.face + 0.35) * (r + 0.25), gZ),
      f3 = toScreenZ(o.x + Math.cos(o.face - 0.35) * (r + 0.25), o.y + Math.sin(o.face - 0.35) * (r + 0.25), gZ);
    poly([f1, f2, f3], UI.paper);
  }
  if (o === ctrl) {
    ctx.strokeStyle = UI.paper;
    ctx.lineWidth = 2;
    poly(
      [
        toScreenZ(o.x - r - 0.15, o.y - r - 0.15, gZ),
        toScreenZ(o.x + r + 0.15, o.y - r - 0.15, gZ),
        toScreenZ(o.x + r + 0.15, o.y + r + 0.15, gZ),
        toScreenZ(o.x - r - 0.15, o.y + r + 0.15, gZ),
      ],
      null,
      UI.paper
    );
    ctx.lineWidth = 1;
  }
}
