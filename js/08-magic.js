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
/** Cast a spell with the caster's mastery applied; a cast that goes off is practice. */
function castSpell(m, id, tx, ty, floorZ) {
  const ok = withMastery(m, id, () => castPlainSpell(m, id, tx, ty, floorZ));
  if (ok) practice(m, id);
  return ok;
}
function castPlainSpell(m, id, tx, ty, floorZ) {
  const s = SP[id];
  if (!s) return false;
  if (s.form) return castFormSpell(m, id, tx, ty, floorZ); // data-driven spells (js/20-spells.js)
  if (!m.c.spells) {
    if (m === ctrl) say(m, 'This class has no spells', '#8c8578');
    return false;
  }
  if (!spellKnown(m, id)) {
    if (m === ctrl) say(m, 'Not learned', '#8c8578');
    return false;
  }
  if (s.manaPerTile) return false;
  if (!payMana(m, s.mana)) {
    if (m === ctrl) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
    }
    return false;
  }
  const a = Math.atan2(ty - m.y, tx - m.x),
    el = spellEl(id);
  if (s.manaPerTile) return false; // firewall is laid with the mouse (layFire), not cast
  sfx('cast_' + el, m);
  const cx = m.x + Math.cos(a) * 0.45,
    cy = m.y + Math.sin(a) * 0.45;
  if (el === 'fire') emitFireFx(cx, cy, id === 'fireball' ? 6 : 3);
  else if (el === 'water') emitWaterSplash(cx, cy, 5, true);
  else if (el === 'air') emitAirGust(cx, cy, a, 1.15);
  fxCast(m, el, a);
  const spellProj = {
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
  };
  // Elevation-aware flight: aim at PROJECTILE_TARGET_Z_OFFSET above the floor under the target point.
  applyAim3D(spellProj, aimProjectile3D(m, tx, ty, s.speed, { floorZ, angle: a }));
  projs.push(spellProj);
  return true;
}
// fireball: bursts on whatever it hits, hurting everything around
function explode(p) {
  if (p.done) return;
  p.done = true;
  if (p.form) {
    // data-driven spell (js/20-spells.js): a ball bursts in its radius; a water bolt that meets fire douses it
    const s = SP[p.spell];
    spellArea(p.x, p.y, p.aoe || 0.9, p.aoe ? s : Object.assign({}, s, { damage: 0 }), p.kind, p.src, {
      splash: true,
      quiet: !p.aoe,
    });
    return;
  }
  if (p.kind === 'water') {
    const rad = p.aoe || (SP.water && SP.water.radius) || 2.4;
    const wet = (SP.water && SP.water.wetDuration) || 14;
    sfx('cast_water', p);
    emitWaterSplash(p.x, p.y, 12, true);
    fxImpact('water', p.x, p.y, rad);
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
  fx.push({ kind: 'ring', x: p.x, y: p.y, z: p.aim3d ? p.floorZ : undefined, r: p.aoe, t: 0.5, c: ELCOL.fire });
  emitFireFx(p.x, p.y, 10);
  fxImpact('fire', p.x, p.y, p.aoe);
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > p.aoe + e.r) continue;
    damage(e, p.dmg * (1 - (0.5 * d) / p.aoe), p, { col: ELCOL.fire, kb: 4 });
    e.burn = p.burn || 0;
  }
  if (p.kind === 'fire') igniteArea(p.x, p.y, Math.max(1.8, p.aoe * 0.85), p.src);
}
// Firewall: while Magic is held, holding left click lays fire under the cursor. Not on a grid: a point every
// third of a tile. Each tile of length costs manaPerTile. Each point burns for duration seconds. Anyone can walk through.
let fireLay = null;
function layFire(m, dt) {
  withMastery(m, 'firewall', () => layFirePlain(m, dt));
}
function layFirePlain(m, dt) {
  const s = SP.firewall;
  if (!s) return;
  if (!fireLay) {
    fireLay = { kind: 'fire', pts: [], tick: 0, s, src: m, last: null };
    zones.push(fireLay);
  }
  const cur = cursorWorld();
  let x = cur.x,
    y = cur.y;
  const d0 = Math.hypot(x - m.x, y - m.y);
  if (d0 > s.maxRange) {
    x = m.x + ((x - m.x) / d0) * s.maxRange;
    y = m.y + ((y - m.y) / d0) * s.maxRange;
  }
  if (solidAt(x, y)) return;
  const L = fireLay.last;
  if (!L) {
    if (!payMana(m, s.manaPerTile * 0.34)) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
      return;
    }
    fireLay.pts.push({ x, y, t: s.duration });
    emitFireFx(x, y, 3);
    igniteArea(x, y, 0.9, m);
    fireLay.last = { x, y };
    return;
  }
  const d = Math.hypot(x - L.x, y - L.y),
    step = 0.34;
  for (let k = step; k <= d; k += step) {
    if (!payMana(m, s.manaPerTile * step)) {
      say(m, 'Out of mana', '#8c8578', 0.5);
      return;
    }
    const px = L.x + ((x - L.x) * k) / d,
      py = L.y + ((y - L.y) * k) / d;
    practice(m, 'firewall', step * 0.3);
    fireLay.pts.push({ x: px, y: py, t: s.duration });
    igniteArea(px, py, 0.9, m);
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
          { col: ELCOL.fire, kb: 0, by: z.src }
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
    const q = toScreenZ(fl.x + 0.5, fl.y + 0.5, elevAt(fl.x, fl.y));
    if (q.x < -60 || q.x > VW + 60 || q.y < -80 || q.y > VH + 80) continue;
    const big = fl.isTree && treeKindAt(idx) ? Math.min(2.2, treeTopAt(idx) / 1.8) : 1; // taller trees burn taller
    const hBase = (fl.isTree ? 34 : 15) * big;
    const flick = ((fl.x * 13 + fl.y * 7 + f) % 4) * (fl.isTree ? 5 : 3) * big;
    const h = hBase + flick;
    const w = fl.isTree ? 18 * Math.sqrt(big) : 13;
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
      const q = toScreenZ(p.x, p.y, surfaceZAt(p.x, p.y)),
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
  if (!aiming || !ctrl || !canAimSpell(ctrl)) return;
  withMastery(ctrl, curSpell(), drawAimedSpell);
}
function drawAimedSpell() {
  if (isFormSpell(curSpell()) && !PROJECTILE_FORMS[SP[curSpell()].form]) return drawFormPreview(ctrl, curSpell());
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
      pts.push(toScreenZ(m.x + Math.cos(a) * s.maxRange, m.y + Math.sin(a) * s.maxRange, groundZ(m)));
    }
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    poly(pts, null, col);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    drawUiTag(
      mouse.sx,
      mouse.sy - 24,
      s.name.toUpperCase() + ': HOLD LEFT CLICK AND DRAG  ' + s.manaPerTile + ' MP / TILE',
      { color: col }
    );
    return;
  }
  // Non-firewall spells use the 3D elevation-aware aim line + floor marker (drawElevationAim, js/12-render.js).
}
function castLight(m, x, y, scale) {
  const g = GL.light;
  const R = g.radius * scale;
  fx.push({ kind: 'ring', x, y, r: R, t: 0.45, c: ELCOL.light });
  for (const e of ents)
    if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r) {
      damage(e, g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1), { x, y }, { col: ELCOL.light, kb: 3, by: m });
      e.stunT = Math.max(e.stunT, g.stun);
      e.st = 'stun';
      e.t = g.stun;
    }
}
function castCrossEight(m, x, y, scale) {
  const g = GL.cross_eight || { damage: 24, radius: 2.8, stun: 0.9, undeadMultiplier: 1.5 };
  const R = g.radius * (0.75 + 0.35 * scale);
  fx.push({ kind: 'ring', x, y, r: R, t: 0.55, c: ELCOL.cross_eight });
  fx.push({ kind: 'ring', x, y, r: R * 0.55, t: 0.42, c: '#f3c76a' });
  fx.push({ kind: 'puff', x, y, t: 0.45, c: ELCOL.cross_eight });
  for (const e of ents) {
    if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r) {
      damage(
        e,
        g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1),
        { x, y },
        { col: ELCOL.cross_eight, kb: 4.2, by: m }
      );
      e.stunT = Math.max(e.stunT, g.stun);
      e.st = 'stun';
      e.t = g.stun;
    }
  }
}
function castGlyph(m, shape) {
  if (!shape) return false;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return false;
  }
  const accPct = shape.accPct != null ? shape.accPct : Math.round((shape.accuracy ?? 1) * 100);
  if (shape.fizzle) {
    say(m, 'Glyph fizzled (' + accPct + '% ACC)', '#8c8578', 1.1);
    if (m === ctrl) sfx('burst_miss');
    return false;
  }
  const g = GL[shape.el] || GL.light;
  if (m.ink < g.ink || !canPayMana(m, g.mana)) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return false;
  }
  payMana(m, g.mana);
  m.ink -= g.ink;
  sfx(shape.el === 'dark' ? 'glyph_dark' : 'glyph_light', m);
  const label = shape.name || (shape.el === 'cross_eight' ? 'Crossed Eight' : shape.el === 'light' ? 'Light' : 'Dark');
  say(m, label + ' ' + accPct + '% ACC', ELCOL[shape.el] || '#f0ede4', 1.1);
  if (shape.el === 'light') castLight(m, shape.cx, shape.cy, shape.scale);
  else if (shape.el === 'cross_eight') castCrossEight(m, shape.cx, shape.cy, shape.scale);
  else {
    const a = Math.atan2(shape.ey - m.y, shape.ex - m.x);
    const darkProj = {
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
    };
    applyAim3D(darkProj, aimProjectile3D(m, shape.ex, shape.ey, g.speed, { floorZ: auxCursor.z, angle: a }));
    projs.push(darkProj);
  }
  return true;
}
// ---------- spreadable forest fire & Water fire negation ----------
const FIRE_CAP = 220;
let fireDmgTick = 0;

function isFlammableTile(t) {
  // Trees (2), grass/forest floor (0), saplings (10), and unburnt stumps (12) can catch fire.
  // Stone/roads (9), dungeon floors (3), walls (1,7,8), and already charred tiles (13,14) do not burn.
  return t === 2 || t === 0 || t === 10 || t === 12;
}
function igniteTile(tx, ty, force = false, by = null) {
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
    by, // the party member who lit it, for kill credit
  });
  return true;
}
function igniteArea(wx, wy, radius, by = null) {
  const r = Math.ceil(radius);
  const cx = Math.floor(wx),
    cy = Math.floor(wy);
  let count = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (Math.hypot(x + 0.5 - wx, y + 0.5 - wy) <= radius + 0.35) {
        if (igniteTile(x, y, false, by)) count++;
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
        const chance =
          (nt === 2 ? 0.68 * (treeKindAt(ny * MW + nx)?.burn ?? 1) : nt === 10 || nt === 12 ? 0.52 : 0.38) *
          diag *
          (nb.fireMult ?? 1);
        if (rnd() < chance) igniteTile(nx, ny, false, f.by);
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
        damage(e, 6, { x: e.x, y: e.y }, { col: ELCOL.fire, kb: 0, by: fireTiles.get(i).by });
        e.burn = Math.max(e.burn || 0, 1.5);
      }
    }
    for (const p of party) {
      if (p.hp <= 0 || (p.z || 0) >= elevAt(Math.floor(p.x), Math.floor(p.y)) + 0.5) continue;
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
// ---------- $P/$Q multi-stroke point-cloud glyph recognizer (< 1 ms, stroke-order & direction invariant) ----------
const Q_N = 32;
let qTemplatesCache = null;

function qStrokeLen(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}
function qResampleStroke(pts, n, sid) {
  if (!pts.length || n <= 0) return [];
  if (n === 1 || pts.length === 1) return [{ x: pts[0].x, y: pts[0].y, sid }];
  const total = qStrokeLen(pts);
  if (total < 1e-6) {
    const out = [];
    for (let i = 0; i < n; i++) out.push({ x: pts[0].x, y: pts[0].y, sid });
    return out;
  }
  const I = total / (n - 1);
  let D = 0;
  const out = [{ x: pts[0].x, y: pts[0].y, sid }];
  const src = pts.map(p => ({ x: p.x, y: p.y }));
  for (let i = 1; i < src.length; i++) {
    const d = Math.hypot(src[i].x - src[i - 1].x, src[i].y - src[i - 1].y);
    if (D + d >= I) {
      const qx = src[i - 1].x + ((I - D) / d) * (src[i].x - src[i - 1].x);
      const qy = src[i - 1].y + ((I - D) / d) * (src[i].y - src[i - 1].y);
      const q = { x: qx, y: qy, sid };
      out.push(q);
      src.splice(i, 0, { x: qx, y: qy });
      D = 0;
    } else {
      D += d;
    }
  }
  while (out.length < n) out.push({ x: src[src.length - 1].x, y: src[src.length - 1].y, sid });
  if (out.length > n) out.length = n;
  return out;
}
function qNormalizeCloud(strokes, N = Q_N) {
  const clean = [];
  for (const st of strokes || []) {
    if (!st || st.length < 2) continue;
    clean.push(st.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y })));
  }
  if (!clean.length) return null;
  const lens = clean.map(qStrokeLen);
  const sumLen = lens.reduce((a, b) => a + b, 0);
  if (sumLen < 1e-4) return null;
  // Allocate N points proportionally across strokes (each stroke gets >= 2 points)
  const counts = lens.map(l => Math.max(2, Math.round((l / sumLen) * N)));
  let diff = counts.reduce((a, b) => a + b, 0) - N;
  while (diff > 0) {
    let best = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
    if (counts[best] <= 2) break;
    counts[best]--;
    diff--;
  }
  while (diff < 0) {
    let best = 0;
    for (let i = 1; i < lens.length; i++) if (lens[i] > lens[best]) best = i;
    counts[best]++;
    diff++;
  }
  const pts = [];
  for (let i = 0; i < clean.length; i++) {
    for (const p of qResampleStroke(clean[i], counts[i], i)) pts.push(p);
  }
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9;
  for (const p of pts) {
    if (p.x < minx) minx = p.x;
    if (p.x > maxx) maxx = p.x;
    if (p.y < miny) miny = p.y;
    if (p.y > maxy) maxy = p.y;
  }
  const scale = Math.max(maxx - minx, maxy - miny);
  if (scale < 1e-4) return null;
  let cx = 0,
    cy = 0;
  for (const p of pts) {
    p.x = (p.x - minx) / scale;
    p.y = (p.y - miny) / scale;
    cx += p.x;
    cy += p.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  for (const p of pts) {
    p.x -= cx;
    p.y -= cy;
  }
  return pts;
}
function qCloudDistance(ptsA, ptsB, start) {
  const n = ptsA.length;
  const matched = new Uint8Array(n);
  let sum = 0,
    wSum = 0;
  let i = start;
  do {
    let best = 1e9,
      idx = -1;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const d = Math.hypot(ptsA[i].x - ptsB[j].x, ptsA[i].y - ptsB[j].y);
      if (d < best) {
        best = d;
        idx = j;
      }
    }
    if (idx >= 0) matched[idx] = 1;
    const w = 1 - ((i - start + n) % n) / n;
    sum += w * best;
    wSum += w;
    i = (i + 1) % n;
  } while (i !== start);
  return sum / Math.max(1e-6, wSum);
}
function qGreedyCloudMatch(ptsA, ptsB) {
  const n = ptsA.length;
  const step = Math.max(1, Math.floor(Math.sqrt(n)));
  let best = 1e9;
  for (let i = 0; i < n; i += step) {
    const d1 = qCloudDistance(ptsA, ptsB, i);
    const d2 = qCloudDistance(ptsB, ptsA, i);
    if (d1 < best) best = d1;
    if (d2 < best) best = d2;
  }
  return best;
}
function getQTemplates() {
  if (qTemplatesCache && qTemplatesCache.src === GL.templates) return qTemplatesCache.list;
  const raw = Array.isArray(GL.templates) ? GL.templates : [];
  const list = [];
  for (const t of raw) {
    const cloud = qNormalizeCloud(t.strokes, Q_N);
    if (cloud) list.push({ el: t.el, name: t.name || t.el, strokeCount: t.strokes.length, cloud });
  }
  qTemplatesCache = { src: GL.templates, list };
  return list;
}
function classifyGlyphQ(strokes, pageDiag) {
  const valid = (strokes || []).filter(s => s && s.length >= 2);
  if (!valid.length) return null;
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9,
    ptCount = 0;
  for (const s of valid) {
    for (const p of s) {
      const px = Array.isArray(p) ? p[0] : p.x;
      const py = Array.isArray(p) ? p[1] : p.y;
      if (px < minx) minx = px;
      if (px > maxx) maxx = px;
      if (py < miny) miny = py;
      if (py > maxy) maxy = py;
      ptCount++;
    }
  }
  if (ptCount < 4) return null;
  const diag = Math.hypot(maxx - minx, maxy - miny);
  if (diag < 22) return null;
  const cloud = qNormalizeCloud(valid, Q_N);
  if (!cloud) return null;
  const templates = getQTemplates();
  if (!templates.length) return null;
  let bestT = null,
    bestDist = 1e9;
  for (const t of templates) {
    let d = qGreedyCloudMatch(cloud, t.cloud);
    // Light nudge so multi-stroke templates (e.g. Figure-8 + crossbar) don't collide with single-stroke circles
    if (t.strokeCount >= 2 && valid.length === 1) d += 0.08;
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  let totalLen = 0;
  for (const s of valid) totalLen += qStrokeLen(s.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)));
  const chaosPen = totalLen / Math.max(1, diag) > 6.5 ? 0.12 : 0;
  const accuracy = clamp(1 - (bestDist + chaosPen) / 0.27, 0, 1);
  const accPct = Math.round(accuracy * 100);
  const minAcc = GL.minAccuracy != null ? GL.minAccuracy : 0.45;
  const fizzle = accuracy < minAcc;
  const sizeFactor = clamp(diag / Math.max(40, (pageDiag || 160) * 0.55), 0.75, 1.25);
  const scale = clamp((0.55 + 0.95 * accuracy) * (0.85 + 0.15 * sizeFactor), 0.5, 1.6);
  return {
    el: bestT.el,
    name: bestT.name,
    accuracy,
    accPct,
    dist: bestDist,
    scale,
    fizzle,
  };
}
function classify(strokes, pageDiag) {
  return classifyGlyphQ(strokes, pageDiag);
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
  auxCursor.z = targetFloorZAt(auxCursor.x, auxCursor.y);
  auxCursor.active = true;
}
function aimShape(m, shape) {
  ensureAuxCursor();
  const tx = auxCursor.active ? auxCursor.x : front(m, 2.6).x;
  const ty = auxCursor.active ? auxCursor.y : front(m, 2.6).y;
  return Object.assign(shape, { cx: tx, cy: ty, ex: tx, ey: ty });
}
// ---------- spellbook (toggle with G, anchored bottom-right, RMB turns page & casts at 2nd cursor) ----------
let book = null;
function bookLayout() {
  const w = Math.min(392, VW - 24),
    h = Math.min(256, VH - 90),
    x = VW - w - 14,
    y = VH - h - 72;
  return { x, y, w, h, px: x + Math.round(w * 0.48) + 8, py: y + 26, pw: Math.round(w * 0.52) - 18, ph: h - 56 };
}
function inBook(L, x, y) {
  return x >= L.x - 8 && x <= L.x + L.w + 8 && y >= L.y - 8 && y <= L.y + L.h + 8;
}
function openBook() {
  if (!ctrl || !ctrl.c.glyphs) {
    if (ctrl) say(ctrl, 'This class has no glyphs', '#8c8578');
    return;
  }
  book = { strokes: [], cur: null, flipT: 0, flipDur: 0.24, pageNum: 1, lastResult: null };
  ensureAuxCursor();
}
function closeBook(cast) {
  if (!book) return;
  const L = bookLayout(),
    shape = cast ? classifyGlyphQ(book.strokes, Math.hypot(L.pw, L.ph)) : null;
  book = null;
  auxCursor.dragging = false;
  if (!isClericFatigueSapping(ctrl)) auxCursor.active = false;
  if (cast && shape) castGlyph(ctrl, aimShape(ctrl, shape));
}
function turnBookPage() {
  if (!book || !ctrl) return null;
  if (book.cur && book.cur.length > 1) book.strokes.push(book.cur);
  book.cur = null;
  const L = bookLayout();
  const shape = classifyGlyphQ(book.strokes, Math.hypot(L.pw, L.ph));
  book.strokes = [];
  book.flipT = book.flipDur || 0.24;
  book.pageNum = (book.pageNum || 1) + 1;
  if (typeof playPageTurnSfx === 'function') playPageTurnSfx();
  if (!shape) {
    say(ctrl, 'Blank page turned', '#8c8578', 0.8);
    book.lastResult = { name: 'BLANK', accPct: 0, fizzle: true, el: 'light', t: 1.8 };
    return null;
  }
  const aimed = aimShape(ctrl, shape);
  const castOk = castGlyph(ctrl, aimed);
  book.lastResult = {
    name: shape.name || shape.el,
    accPct: shape.accPct,
    fizzle: shape.fizzle || !castOk,
    el: shape.el,
    t: 2.6,
  };
  return aimed;
}
function castBookStroke() {
  return !!turnBookPage();
}
function updateBook(dt) {
  if (!book) return;
  if (book.flipT > 0) book.flipT = Math.max(0, book.flipT - dt);
  if (book.lastResult && book.lastResult.t > 0) book.lastResult.t = Math.max(0, book.lastResult.t - dt);
}
function inPage(L, x, y) {
  return x >= L.px && x < L.px + L.pw && y >= L.py && y < L.py + L.ph;
}
function drawBook() {
  if (!book) return;
  const L = bookLayout(),
    m = ctrl,
    mid = L.x + Math.round(L.w * 0.48);
  // charcoal binding like the Settings card, ivory pages
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  ctx.fillStyle = '#343437';
  ctx.fillRect(L.x - 7, L.y - 7, L.w + 14, L.h + 14);
  ctx.strokeStyle = '#565658';
  ctx.strokeRect(L.x - 6.5, L.y - 6.5, L.w + 13, L.h + 13);
  ctx.fillStyle = '#e9e4d4';
  ctx.fillRect(L.x, L.y, mid - L.x - 2, L.h);
  ctx.fillStyle = '#f0ede4';
  ctx.fillRect(mid + 2, L.y, L.x + L.w - mid - 2, L.h);
  ctx.fillStyle = '#242426';
  ctx.fillRect(mid - 2, L.y, 4, L.h);
  ctx.fillStyle = '#19191a';
  ctx.textAlign = 'left';
  ctx.font = uiDisplay(19);
  ctx.fillText('SPELLBOOK', L.x + 8, L.y + 21);
  ctx.font = uiText(10);
  ctx.textAlign = 'right';
  ctx.fillText('[' + keyName(KB.ultimate) + ']  P.' + (book.pageNum || 1), mid - 8, L.y + 20);
  ctx.textAlign = 'left';
  ctx.font = uiText(11);
  const c8 = GL.cross_eight || { mana: 12, ink: 20 };
  const lines = [
    'LMB page: draw strokes',
    'RMB: turn page & cast',
    'LMB map: 2nd cursor',
    '',
    'GLYPHS ($Q):',
    'O     = LIGHT',
    'Z /   = DARK',
    '8+BAR = CROSSED EIGHT',
    '',
    'MP ' + Math.floor(m.mana) + '  INK ' + Math.floor(m.ink),
    'L:' + GL.light.mana + ' D:' + GL.dark.mana + ' 8:' + c8.mana + ' MP',
  ];
  lines.forEach((t, i) => ctx.fillText(t, L.x + 8, L.y + 39 + i * 16));
  if (book.lastResult && book.lastResult.t > 0) {
    const lr = book.lastResult;
    ctx.fillStyle = '#242426';
    ctx.fillRect(L.x + 8, L.y + L.h - 24, mid - L.x - 18, 18);
    ctx.fillStyle = lr.fizzle ? '#e14b4b' : '#7ee07e';
    ctx.font = uiText(10, true);
    ctx.fillText(
      (lr.fizzle ? 'FIZZLE ' : 'CAST ') + lr.name.toUpperCase().slice(0, 10) + ' ' + lr.accPct + '%',
      L.x + 12,
      L.y + L.h - 11
    );
  }
  ctx.strokeStyle = '#8f8a80';
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(L.px, L.py, L.pw, L.ph);
  ctx.setLineDash([]);
  const allStrokes = book.strokes.concat(book.cur ? [book.cur] : []);
  ctx.strokeStyle = '#19191a';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'miter';
  for (const st of allStrokes) {
    if (st.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(st[0].x, st[0].y);
    for (const p of st) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  // Flat-color rough-UI page-flip animation sweeping from right page across spine to left
  if (book.flipT > 0) {
    const prog = 1 - book.flipT / (book.flipDur || 0.24); // 0 -> 1
    const rw = L.x + L.w - mid - 2;
    const lw = mid - L.x - 2;
    if (prog < 0.5) {
      const w = Math.max(4, Math.round(rw * (1 - prog * 2)));
      ctx.fillStyle = '#d6d2c6';
      ctx.fillRect(mid + 2, L.y + 2, w, L.h - 4);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(mid + 2, L.y + 2, w, L.h - 4);
    } else {
      const w = Math.max(4, Math.round(lw * ((prog - 0.5) * 2)));
      ctx.fillStyle = '#e2ded3';
      ctx.fillRect(mid - 2 - w, L.y + 2, w, L.h - 4);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(mid - 2 - w, L.y + 2, w, L.h - 4);
    }
    ctx.lineWidth = 1;
  }
  const g = classifyGlyphQ(allStrokes, Math.hypot(L.pw, L.ph));
  ctx.fillStyle = '#242426';
  ctx.fillRect(L.px, L.y + L.h - 24, L.pw, 18);
  ctx.font = uiText(11, true);
  if (g) {
    ctx.fillStyle = g.fizzle
      ? '#e14b4b'
      : g.el === 'cross_eight'
        ? '#7fe3ff'
        : g.el === 'light'
          ? '#f3c76a'
          : '#ff8a3d';
    ctx.fillText(g.name.toUpperCase() + '  ' + g.accPct + '% ACC', L.px + 6, L.y + L.h - 11);
  } else {
    ctx.fillStyle = '#dedbd3';
    ctx.fillText(allStrokes.length ? 'RMB: TURN PAGE & CAST' : 'DRAW GLYPH (MULTI-STROKE)', L.px + 6, L.y + L.h - 11);
  }
}
function startBurst() {
  const m = ctrl,
    g = GL.burst;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return;
  }
  if (m.ink < g.ink || !canPayMana(m, g.mana)) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return;
  }
  payMana(m, g.mana);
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
      say(ctrl, 'Burst ' + burst.hits + '/5', '#f0ede4');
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
  return magicCatUnlocked(m, cat) && spellKnown(m, id);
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
  return withMastery(m, 'simple_heal', () => tickSimpleHealPlain(m, dt));
}
function tickSimpleHealPlain(m, dt) {
  healBeam = null;
  if (
    !isClericSimpleHeal(m) ||
    m.hand !== 'spell' ||
    invOpen ||
    radial ||
    rtsRad ||
    skillsOpen ||
    book ||
    buildOn ||
    healRad
  ) {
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
  const manaCost = manaCostOf(m, (sp.manaPerSecond || 3) * dt);
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  m.lastCast = time;
  const gained = Math.min(healHoverTarget.maxhp - healHoverTarget.hp, (sp.healPerSecond || 2) * dt * frac);
  healHoverTarget.hp += gained;
  practice(m, 'simple_heal', dt * frac);
  healXp(m, gained);
  spikeCleanse(m, healHoverTarget);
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
  return withMastery(m, 'fatigue_sapping', () => tickFatigueSappingPlain(m, dt));
}
function tickFatigueSappingPlain(m, dt) {
  fatigueBeam = null;
  fatigueZone = null;
  if (
    !isClericFatigueSapping(m) ||
    m.hand !== 'spell' ||
    invOpen ||
    radial ||
    rtsRad ||
    skillsOpen ||
    book ||
    buildOn ||
    healRad
  ) {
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
  const channeling = mouse.l && inRange && m.mana > 0;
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
  const manaCost = manaCostOf(m, (sp.manaPerSecond || 7) * dt);
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  m.lastCast = time;
  let totalGained = 0;
  for (const ally of needy) {
    const ms = maxSta(ally);
    const gained = Math.min(ms - ally.sta, (sp.staminaPerSecond || 5) * dt * frac);
    ally.sta += gained;
    totalGained += gained;
  }
  practice(m, 'fatigue_sapping', dt * frac);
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
    m.hand === 'spell' &&
    mouse.l &&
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
  if (m.prayerCd > 0 || !spellKnown(m, 'healing_prayer') || !canPayMana(m, sp.mana || 55)) {
    m.prayerT = 0;
    return;
  }
  m.prayerT = (m.prayerT || 0) + dt;
  const holdTime = sp.holdTime || 3.5;
  if (m.prayerT >= holdTime) {
    m.prayerT = 0;
    payMana(m, sp.mana || 55);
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
        healXp(m, h);
        spikeCleanse(m, p);
        if (h > 0) texts.push({ x: p.x, y: p.y, z: 1.4, s: '+' + Math.round(h), c: '#7ee07e', t: 0.9 });
      }
    }
  }
}
