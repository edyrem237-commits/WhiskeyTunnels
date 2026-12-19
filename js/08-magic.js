// Spells, fire zones, glyph spellbook and burst glyph.
// ---------- magic ----------
function emitFireFx(x, y, count = 6) {
  const smokeCols = ['#1c1917', '#2b2623', '#3b3530'];
  const blazeCols = ['#e14b4b', '#ff8a3d', '#f3c76a'];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 0.6 + rnd() * 1.9;
    const dur = 0.65 + rnd() * 0.55;
    fx.push({
      kind: 'dark_smoke',
      x: x + (rnd() - 0.5) * 0.45,
      y: y + (rnd() - 0.5) * 0.45,
      z: 10 + rnd() * 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: 24 + rnd() * 20,
      size: 11 + rnd() * 9,
      c: smokeCols[i % smokeCols.length],
      t: dur,
      dur,
    });
    const bdur = 0.28 + rnd() * 0.25;
    fx.push({
      kind: 'blaze',
      x: x + (rnd() - 0.5) * 0.55,
      y: y + (rnd() - 0.5) * 0.55,
      z: 4 + rnd() * 8,
      vx: Math.cos(a) * sp * 0.4,
      vy: Math.sin(a) * sp * 0.4,
      vz: 32 + rnd() * 18,
      size: 9 + rnd() * 7,
      c: blazeCols[i % blazeCols.length],
      t: bdur,
      dur: bdur,
    });
  }
}
function addPuddle(x, y, r = 0.75, dur = 16) {
  if (!puddles) return;
  puddles.push({ x, y, r, t: dur, maxT: dur });
  if (puddles.length > 90) puddles.shift();
}
function emitWaterSplash(x, y, count = 8, leavePuddle = true) {
  const cols = ['#4ba8e1', '#7cc6ee', '#d8f0ff'];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 1.2 + rnd() * 2.8;
    const dur = 0.35 + rnd() * 0.25;
    fx.push({
      kind: 'splash',
      x: x + (rnd() - 0.5) * 0.3,
      y: y + (rnd() - 0.5) * 0.3,
      z: 8 + rnd() * 8,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: 42 + rnd() * 26,
      size: 4 + rnd() * 4,
      c: cols[i % cols.length],
      t: dur,
      dur,
    });
  }
  if (leavePuddle) addPuddle(x, y, 0.7 + rnd() * 0.45, 16);
}
function emitAirGust(x, y, angle, scale = 1.0) {
  const dur = 0.42;
  fx.push({
    kind: 'gust',
    x,
    y,
    angle,
    scale,
    range: 4.2 * scale,
    t: dur,
    dur,
    c: '#cfd6de',
  });
  for (let i = 0; i < 8; i++) {
    const spA = angle + (rnd() - 0.5) * 0.7;
    const sp = (4.5 + rnd() * 4.0) * scale;
    const d2 = 0.32 + rnd() * 0.22;
    fx.push({
      kind: 'smoke',
      x: x + Math.cos(angle) * 0.4 + (rnd() - 0.5) * 0.4,
      y: y + Math.sin(angle) * 0.4 + (rnd() - 0.5) * 0.4,
      z: 10 + rnd() * 14,
      vx: Math.cos(spA) * sp,
      vy: Math.sin(spA) * sp,
      vz: 8 + rnd() * 10,
      size: 5 + rnd() * 4,
      c: i % 2 ? '#e9eef2' : '#9aa6b2',
      t: d2,
      dur: d2,
    });
  }
}
function castSpell(m, id, tx, ty) {
  const s = SP[id];
  if (!s) return false;
  if (!m.c.spells) {
    if (m === ctrl) say(m, 'This class has no spells', '#8c8578');
    return false;
  }
  if (m.mana < s.mana) {
    if (m === ctrl) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
    }
    return false;
  }
  if (s.manaPerTile) return false;
  m.mana -= s.mana;
  const a = Math.atan2(ty - m.y, tx - m.x),
    el = spellEl(id);
  if (s.manaPerTile) return false; // firewall is laid with the mouse (layFire), not cast
  sfx('cast_' + el, m);
  const cx = m.x + Math.cos(a) * 0.45,
    cy = m.y + Math.sin(a) * 0.45;
  if (el === 'fire') emitFireFx(cx, cy, id === 'fireball' ? 6 : 3);
  else if (el === 'water') emitWaterSplash(cx, cy, 5, true);
  else if (el === 'air') emitAirGust(cx, cy, a, 1.15);
  projs.push({
    x: m.x + Math.cos(a) * 0.4,
    y: m.y + Math.sin(a) * 0.4,
    vx: Math.cos(a) * s.speed,
    vy: Math.sin(a) * s.speed,
    team: 'party',
    kind: el,
    spell: id,
    dmg: s.damage,
    burn: s.burnTime,
    aoe: s.radius || 0,
    life: SPELL_LIFE,
    r: s.radius ? 0.26 : el === 'fire' ? 0.14 : 0.18,
    src: m,
  });
  return true;
}
// fireball: bursts on whatever it hits, hurting everything around
function explode(p) {
  if (p.done) return;
  p.done = true;
  if (p.kind === 'water') {
    const rad = p.aoe || (SP.water && SP.water.radius) || 2.4;
    const wet = (SP.water && SP.water.wetDuration) || 14;
    sfx('cast_water', p);
    emitWaterSplash(p.x, p.y, 12, true);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rnd() * 0.8;
      addPuddle(p.x + Math.cos(a) * rad * 0.45, p.y + Math.sin(a) * rad * 0.45, 0.75 + rnd() * 0.35, wet);
    }
    douseFire(p.x, p.y, rad, wet);
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > rad + e.r) continue;
      damage(e, p.dmg * (1 - (0.4 * d) / rad), p, { col: ELCOL.water, kb: 2 });
      e.slowT = Math.max(e.slowT || 0, (SP.water && SP.water.slowTime) || 2.5);
      e.burn = 0;
    }
    return;
  }
  sfx('fireball_boom', p);
  fx.push({ kind: 'ring', x: p.x, y: p.y, r: p.aoe, t: 0.5, c: ELCOL.fire });
  emitFireFx(p.x, p.y, 10);
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > p.aoe + e.r) continue;
    damage(e, p.dmg * (1 - (0.5 * d) / p.aoe), p, { col: ELCOL.fire, kb: 4 });
    e.burn = p.burn || 0;
  }
  if (p.kind === 'fire') igniteArea(p.x, p.y, Math.max(1.8, p.aoe * 0.85));
}
// Firewall: while Magic is held, holding left click lays fire under the cursor. Not on a grid: a point every
// third of a tile. Each tile of length costs manaPerTile. Each point burns for duration seconds. Anyone can walk through.
let fireLay = null;
function layFire(m, dt) {
  const s = SP.firewall;
  if (!s) return;
  if (!fireLay) {
    fireLay = { kind: 'fire', pts: [], tick: 0, s, src: m, last: null };
    zones.push(fireLay);
  }
  let x = mouse.x,
    y = mouse.y;
  const d0 = Math.hypot(x - m.x, y - m.y);
  if (d0 > s.maxRange) {
    x = m.x + ((x - m.x) / d0) * s.maxRange;
    y = m.y + ((y - m.y) / d0) * s.maxRange;
  }
  if (solidAt(x, y)) return;
  const L = fireLay.last;
  if (!L) {
    if (m.mana < s.manaPerTile * 0.34) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
      return;
    }
    m.mana -= s.manaPerTile * 0.34;
    fireLay.pts.push({ x, y, t: s.duration });
    emitFireFx(x, y, 3);
    igniteArea(x, y, 0.9);
    fireLay.last = { x, y };
    return;
  }
  const d = Math.hypot(x - L.x, y - L.y),
    step = 0.34;
  for (let k = step; k <= d; k += step) {
    const cost = s.manaPerTile * step;
    if (m.mana < cost) {
      say(m, 'Out of mana', '#8c8578', 0.5);
      return;
    }
    m.mana -= cost;
    const px = L.x + ((x - L.x) * k) / d,
      py = L.y + ((y - L.y) * k) / d;
    fireLay.pts.push({ x: px, y: py, t: s.duration });
    igniteArea(px, py, 0.9);
    fireLay.last = { x: px, y: py };
  }
}
function updateZones(dt) {
  for (const z of zones) {
    for (const p of z.pts) p.t -= dt;
    z.pts = z.pts.filter(p => p.t > 0);
    z.tick -= dt;
    if (z.tick > 0 || !z.pts.length) continue;
    z.tick = 0.5;
    const cells = new Map();
    for (const p of z.pts) {
      const i = Math.floor(p.y) * MW + Math.floor(p.x);
      (cells.get(i) || cells.set(i, []).get(i)).push(p);
    }
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const tx = Math.floor(e.x),
        ty = Math.floor(e.y);
      let hit = false;
      for (let yy = ty - 1; yy <= ty + 1 && !hit; yy++)
        for (let xx = tx - 1; xx <= tx + 1 && !hit; xx++) {
          const L = cells.get(yy * MW + xx);
          if (L)
            for (const p of L)
              if (Math.hypot(p.x - e.x, p.y - e.y) < 0.3 + e.r) {
                hit = true;
                break;
              }
        }
      if (hit) {
        damage(
          e,
          z.s.damagePerSecond * 0.5,
          { x: e.x - Math.cos(e.face), y: e.y - Math.sin(e.face) },
          { col: ELCOL.fire, kb: 0 }
        );
        e.burn = Math.max(e.burn || 0, z.s.burnTime);
      }
    }
  }
  zones = zones.filter(z => z.pts.length || z === fireLay);
}
function drawFireTiles() {
  if (!fireTiles || !fireTiles.size) return;
  const f = Math.floor(time * 12);
  for (const fl of fireTiles.values()) {
    const idx = fl.y * MW + fl.x;
    if (!seen[idx]) continue;
    const q = toScreen(fl.x + 0.5, fl.y + 0.5);
    if (q.x < -60 || q.x > VW + 60 || q.y < -80 || q.y > VH + 80) continue;
    const hBase = fl.isTree ? 34 : 15;
    const flick = ((fl.x * 13 + fl.y * 7 + f) % 4) * (fl.isTree ? 5 : 3);
    const h = hBase + flick;
    const w = fl.isTree ? 18 : 13;
    ctx.globalAlpha = vis[idx] ? 0.92 : 0.45;
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(q.x - w / 2, q.y - h, w, h);
    ctx.fillStyle = '#ff8a3d';
    ctx.fillRect(q.x - w * 0.36, q.y - h * 0.78, w * 0.72, h * 0.78);
    ctx.fillStyle = '#f3c76a';
    ctx.fillRect(q.x - w * 0.18, q.y - h * 0.48, w * 0.36, h * 0.48);
  }
  ctx.globalAlpha = 1;
}
function drawZones() {
  const f = Math.floor(time * 10);
  for (const z of zones)
    z.pts.forEach((p, i) => {
      if (drawSprite('object.fx.firewall', p.x, p.y, -i * 0.13, false, Math.min(1, p.t))) return;
      const q = toScreen(p.x, p.y),
        h = 10 + ((i * 7 + f) % 4) * 5;
      ctx.globalAlpha = Math.min(1, p.t);
      ctx.fillStyle = '#ff8a3d';
      ctx.fillRect(q.x - 6, q.y - h, 12, h);
      ctx.fillStyle = '#f3c76a';
      ctx.fillRect(q.x - 2, q.y - h * 0.6, 4, h * 0.6);
    });
  ctx.globalAlpha = 1;
}
const SPELL_LIFE = 1.4;
const front = (m, d) => ({ x: m.x + Math.cos(m.face) * d, y: m.y + Math.sin(m.face) * d });
// hold C: a long, thin path preview along your facing; the scroll wheel turns it; release to cast
let aiming = false;
function drawSpellPreview() {
  if (!aiming || !ctrl || !ctrl.c.spells) return;
  const id = curSpell(),
    s = SP[id],
    el = spellEl(id),
    m = ctrl,
    col = ELCOL[el];
  if (s.manaPerTile) {
    // firewall: show how far you can lay it, and the cursor
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283;
      pts.push(toScreen(m.x + Math.cos(a) * s.maxRange, m.y + Math.sin(a) * s.maxRange));
    }
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    poly(pts, null, col);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.fillText(
      s.name.toUpperCase() + ': HOLD LEFT CLICK AND DRAG  ' + s.manaPerTile + ' MP / TILE',
      mouse.sx,
      mouse.sy - 18
    );
    return;
  }
  const range = s.speed * SPELL_LIFE;
  let end = range;
  for (let d = 0.4; d < range; d += 0.1)
    if (solidAt(m.x + Math.cos(m.face) * d, m.y + Math.sin(m.face) * d)) {
      end = d;
      break;
    }
  const z = 18,
    a = toScreen(m.x + Math.cos(m.face) * 0.4, m.y + Math.sin(m.face) * 0.4),
    b = toScreen(m.x + Math.cos(m.face) * end, m.y + Math.sin(m.face) * end);
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - z);
  ctx.lineTo(b.x, b.y - z);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - z);
  ctx.lineTo(b.x, b.y - z);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = col;
  for (let d = 1; d < end; d += 1) {
    const p = toScreen(m.x + Math.cos(m.face) * d, m.y + Math.sin(m.face) * d);
    ctx.fillRect(p.x - 2, p.y - z - 2, 4, 4);
  }
  ctx.fillRect(b.x - 6, b.y - z - 6, 12, 12);
  ctx.fillStyle = '#000';
  ctx.fillRect(b.x - 2, b.y - z - 2, 4, 4);
  ctx.font = 'bold 12px "Courier New",monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = col;
  ctx.fillText((s.name || id).toUpperCase() + ' ' + s.mana + ' MP', b.x, b.y - z - 12);
  if (s.radius) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283;
      pts.push(
        toScreen(
          m.x + Math.cos(m.face) * end + Math.cos(a) * s.radius,
          m.y + Math.sin(m.face) * end + Math.sin(a) * s.radius
        )
      );
    }
    ctx.lineWidth = 2;
    poly(pts, null, col);
    ctx.lineWidth = 1;
  }
}
function castLight(m, x, y, scale) {
  const g = GL.light;
  const R = g.radius * scale;
  fx.push({ kind: 'ring', x, y, r: R, t: 0.45, c: ELCOL.light });
  for (const e of ents)
    if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r) {
      damage(e, g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1), { x, y }, { col: ELCOL.light, kb: 3 });
      e.stunT = Math.max(e.stunT, g.stun);
      e.st = 'stun';
      e.t = g.stun;
    }
}
function castGlyph(m, shape) {
  if (!shape) return;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return;
  }
  const g = GL[shape.el];
  if (m.mana < g.mana || m.ink < g.ink) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return;
  }
  m.mana -= g.mana;
  m.ink -= g.ink;
  sfx(shape.el === 'light' ? 'glyph_light' : 'glyph_dark', m);
  say(
    m,
    (shape.el === 'light' ? 'Light' : 'Dark') + ' glyph ' + Math.round(shape.scale * 100) + '%',
    ELCOL[shape.el],
    1
  );
  if (shape.el === 'light') castLight(m, shape.cx, shape.cy, shape.scale);
  else {
    const a = Math.atan2(shape.ey - m.y, shape.ex - m.x);
    projs.push({
      x: m.x,
      y: m.y,
      vx: Math.cos(a) * g.speed,
      vy: Math.sin(a) * g.speed,
      team: 'party',
      kind: 'dark',
      dmg: g.damage * shape.scale,
      life: 1.4,
      r: 0.2,
      src: m,
    });
  }
}
// ---------- spreadable forest fire & Water fire negation ----------
const FIRE_CAP = 220;
let fireDmgTick = 0;

function isFlammableTile(t) {
  // Trees (2), grass/forest floor (0), saplings (10), and unburnt stumps (12) can catch fire.
  // Stone/roads (9), dungeon floors (3), walls (1,7,8), and already charred tiles (13,14) do not burn.
  return t === 2 || t === 0 || t === 10 || t === 12;
}
function igniteTile(tx, ty, force = false) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const i = ty * MW + tx;
  const t = map[i];
  if (!isFlammableTile(t)) return false;
  if (!force && wetTiles.has(i)) return false;
  if (fireTiles.has(i)) return false;
  if (fireTiles.size >= FIRE_CAP) return false;
  const bName = biomeNameAt(tx, ty);
  const bPal = BIOME_PALETTE[bName] || BIOME_PALETTE.forest;
  // Snow/frozen ground resists ignition unless forced
  if (!force && bName === 'snow' && t !== 2 && rnd() > 0.35) return false;
  const isTree = t === 2;
  const lifeMult = bName === 'snow' ? 0.55 : bName === 'desert' ? 0.85 : 1;
  const maxLife = (isTree ? 6.2 + rnd() * 1.6 : t === 12 ? 5.0 : 4.2 + rnd() * 1.2) * lifeMult;
  fireTiles.set(i, {
    x: tx,
    y: ty,
    life: maxLife,
    maxLife,
    spreadT: (0.65 + rnd() * 0.55) / (bPal.fireRate || 1),
    isTree,
  });
  return true;
}
function igniteArea(wx, wy, radius) {
  const r = Math.ceil(radius);
  const cx = Math.floor(wx),
    cy = Math.floor(wy);
  let count = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (Math.hypot(x + 0.5 - wx, y + 0.5 - wy) <= radius + 0.35) {
        if (igniteTile(x, y)) count++;
      }
    }
  return count;
}
// Water magic extinguishes active fire tiles & firewall points, clears burn status, and wets tiles against re-ignition.
function douseFire(wx, wy, radius, wetDuration = 14) {
  const r = Math.ceil(radius);
  const cx = Math.floor(wx),
    cy = Math.floor(wy);
  let putOut = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      if (Math.hypot(x + 0.5 - wx, y + 0.5 - wy) > radius + 0.35) continue;
      const i = y * MW + x;
      if (fireTiles.delete(i)) {
        putOut++;
        fx.push({ kind: 'puff', x: x + 0.5, y: y + 0.5, t: 0.35, c: '#cfe8f7' });
      }
      wetTiles.set(i, Math.max(wetTiles.get(i) || 0, wetDuration));
    }
  for (const z of zones) {
    if (z.kind !== 'fire') continue;
    const before = z.pts.length;
    z.pts = z.pts.filter(pt => Math.hypot(pt.x - wx, pt.y - wy) > radius);
    putOut += before - z.pts.length;
  }
  for (const p of party) if (p.hp > 0 && Math.hypot(p.x - wx, p.y - wy) <= radius + p.r) p.burn = 0;
  for (const e of ents) if (e.hp > 0 && Math.hypot(e.x - wx, e.y - wy) <= radius + e.r) e.burn = 0;
  fx.push({ kind: 'ring', x: wx, y: wy, r: radius, t: 0.45, c: ELCOL.water });
  fx.push({ kind: 'puff', x: wx, y: wy, t: 0.4, c: ELCOL.water });
  return putOut;
}
function updateFireTiles(dt) {
  if (wetTiles.size) {
    for (const [i, rem] of wetTiles) {
      if (rem - dt <= 0) wetTiles.delete(i);
      else wetTiles.set(i, rem - dt);
    }
  }
  if (!fireTiles.size) return;
  fireDmgTick -= dt;
  const doDmg = fireDmgTick <= 0;
  if (doDmg) fireDmgTick = 0.5;
  const toSpread = [];
  const burnedOut = [];
  for (const [i, f] of fireTiles) {
    f.life -= dt;
    f.spreadT -= dt;
    if (f.spreadT <= 0) {
      f.spreadT = 0.7 + rnd() * 0.6;
      toSpread.push(f);
    }
    if (f.life <= 0) burnedOut.push([i, f]);
  }
  for (const f of toSpread) {
    if (fireTiles.size >= FIRE_CAP) break;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = f.x + dx,
          ny = f.y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const nt = map[ny * MW + nx];
        if (!isFlammableTile(nt)) continue;
        const diag = dx && dy ? 0.72 : 1;
        const nb = BIOME_PALETTE[biomeNameAt(nx, ny)] || BIOME_PALETTE.forest;
        // High spread rate into Forest & dry Desert; Snow resists/slows fire spread cleanly
        const chance = (nt === 2 ? 0.68 : nt === 10 || nt === 12 ? 0.52 : 0.38) * diag * (nb.fireMult ?? 1);
        if (rnd() < chance) igniteTile(nx, ny);
      }
  }
  for (const [i, f] of burnedOut) {
    fireTiles.delete(i);
    const t = map[i];
    if (t === 2 || t === 12) {
      map[i] = 13; // charred stump
      treeHp.delete(i);
      flowT = 0;
    } else if (t === 0 || t === 10) {
      map[i] = 14; // scorched ground
      saplings.delete(i);
    }
    fx.push({ kind: 'puff', x: f.x + 0.5, y: f.y + 0.5, t: 0.35, c: '#3a3631' });
  }
  if (doDmg && fireTiles.size) {
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const i = Math.floor(e.y) * MW + Math.floor(e.x);
      if (fireTiles.has(i)) {
        damage(e, 6, { x: e.x, y: e.y }, { col: ELCOL.fire, kb: 0 });
        e.burn = Math.max(e.burn || 0, 1.5);
      }
    }
    for (const p of party) {
      if (p.hp <= 0 || (p.z || 0) >= 0.5) continue;
      const i = Math.floor(p.y) * MW + Math.floor(p.x);
      if (fireTiles.has(i)) {
        damage(p, 4, { x: p.x, y: p.y }, { col: ELCOL.fire, kb: 0 });
        p.burn = Math.max(p.burn || 0, 1.2);
      }
    }
    for (const f of forts.slice()) {
      if (f.mat !== 'wood') continue;
      if (f.cells.some(ci => fireTiles.has(ci))) fortHit(f, 8);
    }
  }
}
// glyph recognition: closed shape = light, open stroke = dark. Size on the page sets strength.
function classify(strokes, pageDiag) {
  const raw = strokes.reduce((a, b) => (b.length > a.length ? b : a), []);
  if (raw.length < 6) return null;
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9,
    L = 0;
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    minx = Math.min(minx, p.x);
    maxx = Math.max(maxx, p.x);
    miny = Math.min(miny, p.y);
    maxy = Math.max(maxy, p.y);
    if (i) L += Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y);
  }
  const diag = Math.hypot(maxx - minx, maxy - miny);
  if (diag < 25) return null;
  const s = raw[0],
    e = raw[raw.length - 1],
    gap = Math.hypot(e.x - s.x, e.y - s.y);
  const closed = gap < diag * 0.3 && L > diag * 1.6;
  return { el: closed ? 'light' : 'dark', scale: clamp(diag / (pageDiag * 0.5), 0.6, 1.6) };
}
function ensureAuxCursor() {
  if (!ctrl) return;
  if (!auxCursor.active) {
    const f = front(ctrl, 3.0);
    auxCursor.x = clamp(f.x, 1, (MW || 10) - 1);
    auxCursor.y = clamp(f.y, 1, (MH || 10) - 1);
    auxCursor.active = true;
  }
}
function setAuxCursor(wx, wy) {
  auxCursor.x = clamp(wx, 0.5, (MW || 10) - 0.5);
  auxCursor.y = clamp(wy, 0.5, (MH || 10) - 0.5);
  auxCursor.active = true;
}
function aimShape(m, shape) {
  ensureAuxCursor();
  const tx = auxCursor.active ? auxCursor.x : front(m, 2.6).x;
  const ty = auxCursor.active ? auxCursor.y : front(m, 2.6).y;
  return Object.assign(shape, { cx: tx, cy: ty, ex: tx, ey: ty });
}
// ---------- spellbook (toggle with G, anchored bottom-right, casts at 2nd cursor) ----------
let book = null;
function bookLayout() {
  const w = Math.min(368, VW - 24),
    h = Math.min(244, VH - 90),
    x = VW - w - 14,
    y = VH - h - 72;
  return { x, y, w, h, px: x + Math.round(w * 0.48) + 8, py: y + 26, pw: Math.round(w * 0.52) - 18, ph: h - 54 };
}
function inBook(L, x, y) {
  return x >= L.x - 8 && x <= L.x + L.w + 8 && y >= L.y - 8 && y <= L.y + L.h + 8;
}
function openBook() {
  if (!ctrl || !ctrl.c.glyphs) {
    if (ctrl) say(ctrl, 'This class has no glyphs', '#8c8578');
    return;
  }
  book = { strokes: [], cur: null };
  ensureAuxCursor();
}
function closeBook(cast) {
  if (!book) return;
  const L = bookLayout(),
    shape = cast ? classify(book.strokes, Math.hypot(L.pw, L.ph)) : null;
  book = null;
  auxCursor.dragging = false;
  if (!isClericFatigueSapping(ctrl)) auxCursor.active = false;
  if (cast && shape) castGlyph(ctrl, aimShape(ctrl, shape));
}
function castBookStroke() {
  if (!book || !ctrl) return false;
  const L = bookLayout();
  const shape = classify(book.strokes, Math.hypot(L.pw, L.ph));
  book.strokes = [];
  book.cur = null;
  if (!shape) {
    say(ctrl, 'No glyph drawn', '#8c8578');
    return false;
  }
  castGlyph(ctrl, aimShape(ctrl, shape));
  return true;
}
function inPage(L, x, y) {
  return x >= L.px && x < L.px + L.pw && y >= L.py && y < L.py + L.ph;
}
function drawBook() {
  if (!book) return;
  const L = bookLayout(),
    m = ctrl,
    mid = L.x + Math.round(L.w * 0.48);
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 6, L.y + 6, L.w, L.h);
  ctx.fillStyle = '#3d2c1b';
  ctx.fillRect(L.x - 6, L.y - 6, L.w + 12, L.h + 12); // leather cover
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.strokeRect(L.x - 6, L.y - 6, L.w + 12, L.h + 12);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#d8d0b8';
  ctx.fillRect(L.x, L.y, mid - L.x - 2, L.h);
  ctx.fillStyle = '#e8e2d0';
  ctx.fillRect(mid + 2, L.y, L.x + L.w - mid - 2, L.h);
  ctx.fillStyle = '#000';
  ctx.fillRect(mid - 2, L.y, 4, L.h);
  ctx.fillStyle = '#1a1408';
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px "Courier New",monospace';
  ctx.fillText('SPELLBOOK [' + keyName(KB.glyph) + ']', L.x + 10, L.y + 22);
  ctx.font = '11px "Courier New",monospace';
  const lines = [
    'LMB map: place/drag',
    '2nd cast cursor.',
    '',
    'Draw on right page:',
    'Closed = LIGHT',
    'Open   = DARK',
    'Release to cast at',
    '2nd cursor.',
    '',
    'MP ' + Math.floor(m.mana) + '  INK ' + Math.floor(m.ink),
    'L:' + GL.light.mana + 'MP/' + GL.light.ink + 'I D:' + GL.dark.mana + 'MP/' + GL.dark.ink + 'I',
  ];
  lines.forEach((t, i) => ctx.fillText(t, L.x + 10, L.y + 42 + i * 16));
  ctx.strokeStyle = '#8c8578';
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(L.px, L.py, L.pw, L.ph);
  ctx.setLineDash([]);
  ctx.strokeStyle = '#1a1408';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'miter';
  for (const st of book.strokes.concat(book.cur ? [book.cur] : [])) {
    if (st.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(st[0].x, st[0].y);
    for (const p of st) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  const g = classify(book.strokes.concat(book.cur ? [book.cur] : []), Math.hypot(L.pw, L.ph));
  ctx.fillStyle = g ? (g.el === 'light' ? '#7a5530' : '#7a2f2f') : '#8c8578';
  ctx.font = 'bold 11px "Courier New",monospace';
  ctx.fillText(g ? g.el.toUpperCase() + ' ' + Math.round(g.scale * 100) + '%' : 'DRAW GLYPH HERE', L.px, L.y + L.h - 8);
}
function startBurst() {
  const m = ctrl,
    g = GL.burst;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return;
  }
  if (m.mana < g.mana || m.ink < g.ink) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return;
  }
  m.mana -= g.mana;
  m.ink -= g.ink;
  const pts = [],
    w = front(m, 2.6),
    sc = toScreen(w.x, w.y);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * ((Math.PI * 4) / 5);
    pts.push({ sx: sc.x + Math.cos(a) * 70, sy: sc.y - 20 + Math.sin(a) * 70, at: time + 0.75 + i * 0.42, res: null });
  }
  burst = { wx: w.x, wy: w.y, pts, idx: 0, hits: 0 };
}
function burstClick() {
  const p = burst.pts[burst.idx];
  if (!p) return;
  const dt = Math.abs(time - p.at),
    d = Math.hypot(mouse.sx - p.sx, mouse.sy - p.sy);
  if (d < 26 && dt < 0.2) {
    p.res = 'hit';
    burst.hits++;
    sfx('burst_tick');
  } else {
    p.res = 'miss';
    sfx('burst_miss');
  }
  burst.idx++;
}
function updateBurst() {
  if (!burst) return;
  const p = burst.pts[burst.idx];
  if (p && time > p.at + 0.2) {
    p.res = 'miss';
    sfx('burst_miss');
    burst.idx++;
  }
  if (burst.idx >= 5) {
    const g = GL.burst;
    if (burst.hits >= 3) {
      fx.push({ kind: 'ring', x: burst.wx, y: burst.wy, r: g.radius, t: 0.5, c: '#f3c76a' });
      for (const e of ents)
        if (e.hp > 0 && Math.hypot(e.x - burst.wx, e.y - burst.wy) < g.radius + e.r)
          damage(
            e,
            g.damagePerHit * burst.hits * (e.b.undead ? GL.light.undeadMultiplier : 1),
            { x: burst.wx, y: burst.wy },
            { col: '#f3c76a', kb: 4 }
          );
      say(ctrl, 'Burst ' + burst.hits + '/5', '#f3c76a');
      sfx('glyph_light', { x: burst.wx, y: burst.wy });
    } else say(ctrl, 'Burst fizzles', '#8c8578');
    burst = null;
  }
}

// ---------- modular magic unlock helpers & Clerical spells ----------
let healHoverTarget = null;
let healBeam = null; // { from, to } while Simple Heal is actively channeling
let healTextAcc = 0;
let fatigueHoverTarget = null;
let fatigueBeam = null; // { from, to } while Fatigue Sapping is actively channeling
let fatigueTextAcc = 0;

function magicCatUnlocked(m, cat) {
  if (!m || !cat || !cat.integrated) return false;
  if (cat.clericOnly) return !!m.c.clerical;
  return !!m.c.spells;
}
function magicSpellUnlocked(m, id) {
  if (!m || !id || !SP[id]) return false;
  const cat = MAGIC_CATEGORIES.find(c => c.spells.includes(id));
  if (!cat) return false;
  return magicCatUnlocked(m, cat);
}
function canOpenMagicRadial(m) {
  return !!(m && (m.c.spells || m.c.clerical));
}
function isClericSimpleHeal(m) {
  return !!(m && m.c.clerical && m.spell === 'simple_heal');
}
function isClericFatigueSapping(m) {
  return !!(m && m.c.clerical && m.spell === 'fatigue_sapping');
}
function isClericPrayer(m) {
  return !!(m && m.c.clerical && m.spell === 'healing_prayer');
}

// Find the party member under the cursor for targeted Clerical spells (Simple Heal & Fatigue Sapping).
function clericalAllyHover() {
  if (!party) return null;
  let best = null,
    bestPx = 46;
  for (const p of party) {
    if (p.hp <= 0) continue;
    const s = toScreen(p.x, p.y);
    const d = Math.hypot(mouse.sx - s.x, mouse.sy - (s.y - 16 * ZS));
    if (d < bestPx) {
      bestPx = d;
      best = p;
    }
  }
  return best;
}
function simpleHealHover(m) {
  return isClericSimpleHeal(m) ? clericalAllyHover() : null;
}
function fatigueSappingHover(m) {
  return isClericFatigueSapping(m) ? clericalAllyHover() : null;
}

// Simple Heal: max distance 2 tiles, highlight hovered teammate, holding left click heals 2 HP/s & drains 3 mana/s.
function tickSimpleHeal(m, dt) {
  healBeam = null;
  if (!isClericSimpleHeal(m) || invOpen || radial || rtsRad || skillsOpen || book || buildOn || healRad) {
    healHoverTarget = null;
    healTextAcc = 0;
    return false;
  }
  healHoverTarget = simpleHealHover(m);
  if (!mouse.l || !healHoverTarget) {
    healTextAcc = 0;
    return false;
  }
  const sp = SP.simple_heal || { maxRange: 2, healPerSecond: 2, manaPerSecond: 3 };
  const maxD = sp.maxRange || 2;
  if (dist(m, healHoverTarget) > maxD) {
    healTextAcc = 0;
    return false;
  }
  if (healHoverTarget.hp >= healHoverTarget.maxhp || m.mana <= 0) {
    healTextAcc = 0;
    return false;
  }
  const manaCost = (sp.manaPerSecond || 3) * dt;
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  const gained = Math.min(healHoverTarget.maxhp - healHoverTarget.hp, (sp.healPerSecond || 2) * dt * frac);
  healHoverTarget.hp += gained;
  healBeam = { from: m, to: healHoverTarget };
  healTextAcc += gained;
  if (healTextAcc >= 1) {
    const shown = Math.floor(healTextAcc);
    healTextAcc -= shown;
    texts.push({ x: healHoverTarget.x, y: healHoverTarget.y, z: 1.35, s: '+' + shown, c: '#7ee07e', t: 0.65 });
  }
  return true;
}

let fatigueZone = null; // { x, y, r, active, count } while Fatigue Sapping AoE is active
// Fatigue Sapping overhaul: uses the secondary world cursor (auxCursor) and casts an AoE zone
// around it that restores stamina to all teammates inside the radius.
function tickFatigueSapping(m, dt) {
  fatigueBeam = null;
  fatigueZone = null;
  if (!isClericFatigueSapping(m) || invOpen || radial || rtsRad || skillsOpen || book || buildOn || healRad) {
    fatigueHoverTarget = null;
    fatigueTextAcc = 0;
    if (!book) {
      auxCursor.active = false;
      auxCursor.dragging = false;
    }
    return false;
  }
  ensureAuxCursor();
  const sp = SP.fatigue_sapping || { maxRange: 5, staminaPerSecond: 5, manaPerSecond: 7, radius: 2.8 };
  const maxD = sp.maxRange || 5;
  const rad = sp.radius || 2.8;
  const dCur = Math.hypot(auxCursor.x - m.x, auxCursor.y - m.y);
  const inRange = dCur <= maxD;
  const channeling = (mouse.l || !!keys[KB.magic]) && inRange && m.mana > 0;
  fatigueZone = { x: auxCursor.x, y: auxCursor.y, r: rad, inRange, active: false, count: 0 };
  if (!channeling) {
    fatigueTextAcc = 0;
    return false;
  }
  const allies = party.filter(p => p.hp > 0 && Math.hypot(p.x - auxCursor.x, p.y - auxCursor.y) <= rad);
  const needy = allies.filter(p => p.sta < maxSta(p));
  if (!needy.length) {
    fatigueZone.active = true;
    fatigueZone.count = allies.length;
    return true;
  }
  const manaCost = (sp.manaPerSecond || 7) * dt;
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  let totalGained = 0;
  for (const ally of needy) {
    const ms = maxSta(ally);
    const gained = Math.min(ms - ally.sta, (sp.staminaPerSecond || 5) * dt * frac);
    ally.sta += gained;
    totalGained += gained;
  }
  fatigueZone.active = true;
  fatigueZone.count = needy.length;
  fatigueBeam = { from: m, to: { x: auxCursor.x, y: auxCursor.y } };
  fatigueTextAcc += totalGained / Math.max(1, needy.length);
  if (fatigueTextAcc >= 1) {
    const shown = Math.floor(fatigueTextAcc);
    fatigueTextAcc -= shown;
    for (const ally of needy) {
      texts.push({
        x: ally.x,
        y: ally.y,
        z: 1.35,
        s: '+' + shown + ' STA',
        c: '#f3c76a',
        t: 0.65,
      });
    }
  }
  return true;
}

// Healing Prayer: holding E channels for 3.5s (letting go spills progress to 0).
// Finishing heals all party within 2.5 tiles for 50 HP, costs 55 mana, 45s cooldown.
function tickHealingPrayer(m, dt) {
  if (!m) return;
  if (m.prayerCd > 0) m.prayerCd = Math.max(0, m.prayerCd - dt);
  if (m !== ctrl) return;
  const sp = SP.healing_prayer || { holdTime: 3.5, radius: 2.5, heal: 50, mana: 55, cooldown: 45 };
  const holding =
    isClericPrayer(m) &&
    !!keys[KB.magic] &&
    !invOpen &&
    !radial &&
    !rtsRad &&
    !skillsOpen &&
    !book &&
    !buildOn &&
    !healRad;
  if (!holding) {
    m.prayerT = 0;
    return;
  }
  if (m.prayerCd > 0 || m.mana < (sp.mana || 55)) {
    m.prayerT = 0;
    return;
  }
  m.prayerT = (m.prayerT || 0) + dt;
  const holdTime = sp.holdTime || 3.5;
  if (m.prayerT >= holdTime) {
    m.prayerT = 0;
    m.mana = Math.max(0, m.mana - (sp.mana || 55));
    m.prayerCd = sp.cooldown || 45;
    const rad = sp.radius || 2.5;
    const amt = sp.heal || 50;
    sfx('clerical', m);
    fx.push({ kind: 'ring', x: m.x, y: m.y, r: rad, t: 0.55, c: '#7ee07e' });
    say(m, 'Healing Prayer!', '#7ee07e', 1.1);
    for (const p of party) {
      if (p.hp > 0 && dist(p, m) <= rad) {
        const h = Math.min(amt, p.maxhp - p.hp);
        p.hp += h;
        if (h > 0) texts.push({ x: p.x, y: p.y, z: 1.4, s: '+' + Math.round(h), c: '#7ee07e', t: 0.9 });
      }
    }
  }
}
