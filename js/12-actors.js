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
/** When an enemy is hurt but alive, how much of its health bar to fill (0 = hide the bar). */
function enemyHpBarShare(o) {
  if (o.team !== 'enemy' || o.hp <= 0 || o.hp >= o.maxhp) return 0;
  return clamp(o.hp / o.maxhp, 0, 1);
}
/** A damaged enemy's health and block stamina at its feet (sx, sy = screen feet). */
function drawEnemyHpStamina(o, sx, sy) {
  const share = enemyHpBarShare(o);
  if (share > 0) {
    ctx.fillStyle = '#000';
    ctx.fillRect(sx - 15, sy + 6, 30, 5);
    ctx.fillStyle = '#c63d3d';
    ctx.fillRect(sx - 15, sy + 6, 30 * share, 5);
  }
  if (o.team === 'enemy' && o.maxSta > 0 && o.sta < o.maxSta) {
    const y = sy + (share > 0 ? 12 : 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(sx - 15, y, 30, 3);
    ctx.fillStyle = '#cac09f'; // same colour as the party stamina meter
    ctx.fillRect(sx - 15, y, 30 * Math.max(0, o.sta / o.maxSta), 3);
  }
}
function drawEnemyHpAt(o) {
  const s = toScreenZ(o.x, o.y, groundZ(o));
  drawEnemyHpStamina(o, s.x, s.y);
}
function finishZombieDraw(o, zLift) {
  drawEnemyHpAt(o);
  if (zLift) ctx.translate(0, zLift);
}
// cheap draw for crowds: one box, a head, a hit flash
function drawZombie(o) {
  const zLift = (o.z || 0) * Z_PX + (o.lift || 0) * ZS;
  if (zLift) ctx.translate(0, -zLift);
  const r = o.r * 0.8,
    sunk = o.sink > 0 ? Math.round(sinkPx(o, 22 * ZS) / 2) * 2 : 0, // in small steps, so few looks get baked
    h = 22 * ZS - sunk, // a box in water is just a shorter box
    c = o.flash > 0 ? '#ffffff' : stoneColor(o.b.color, o.stone);
  if (AN['enemy.zombie.walk'] && AN['enemy.zombie.walk'].sheet && entSprite(o)) return finishZombieDraw(o, zLift);
  if (FoeArt.has(o.type)) {
    drawFoeZombie(o, zLift);
    return finishZombieDraw(o, 0);
  }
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
  finishZombieDraw(o, zLift);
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
    open = (invOpen && openProp === p) || (gamble && gamble.prop === p && gamble.t > 0);
  if (drawSprite('object.' + p.type, x + 0.5, y + 0.5, 0, false)) {
    /* your sprite */
  } else if (p.d.shop) {
    drawTraderProp(p, c);
  } else drawContainer(p, open);
  if (p.d.waveProp) return drawWavePropTag(p);
  if (ctrl && !invOpen && nearProp(ctrl) === p && !FLOOR_VIEW.near && !delveThing(ctrl)) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(
      s.x,
      s.y - (p.d.shop ? 92 : 58) * ZS + 10,
      keyName(KB.interact) + (p.d.shop ? ': TRADE' : (p.locked ? ': UNLOCK ' : ': OPEN ') + p.d.name.toUpperCase()),
      { edge: UI.paper }
    );
  } else if (p.d.shop && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(s.x, s.y - 92 * ZS + 10, p.d.name.toUpperCase(), { accent: '#c9a24a', edge: UI.paper });
  }
}
/** A trader: a rug of goods, a pack and someone behind them (js/59-foeart.js). */
function drawTraderProp(p, c) {
  const x = p.x,
    y = p.y;
  prismAt(x - 0.1, y - 0.05, x + 1.1, y + 1.05, 0, 2, shade(c, 1.25), shade(c, 0.55), shade(c, 0.75));
  prism(x + 0.05, y + 0.6, x + 0.4, y + 0.95, 18 * ZS, '#8a6a3a', '#4a3521', '#5b4128');
  prismAt(x + 0.08, y + 0.08, x + 0.3, y + 0.3, 2, 9 * ZS, '#8fa3b8', '#55606e', '#6b7785');
  prismAt(x + 0.75, y + 0.1, x + 0.95, y + 0.3, 2, 7 * ZS, '#c63d3d', '#7a2424', '#9a2e2e');
  if (p.npc) return; // a person stands here already (js/32-residents.js)
  FoeArt.stand('trader', c, x + 0.64, y + 0.59);
}
/** Coins (a small gold stack) or an item (js/24-flooritems.js) lying on the floor. */
function drawPickup(p) {
  if (p.item) {
    drawFloorItem(p);
    return;
  }
  const s = toScreen(p.x, p.y),
    lift = (p.z || 0) * Z_PX + 4 + Math.abs(Math.sin(time * 4 + p.x)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - (p.z || 0) * Z_PX, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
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
  if (attractBusy) return;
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
    py = Math.min(cy + Math.sin(a) * k, Math.abs(px - cx) < 340 ? VH - 180 : VH); // above the belt, not behind it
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
// Shared sheets: small pictures are copied onto a few big canvases and stamped from there. A graphics chip draws a run
// of stamps from one canvas in one go and starts over at each other source, so this is most of what it saves. Only
// pictures marked `keep` go on a sheet: whoever paints on one again must drop its place first (`c.at = null`).
const SHEET = 1024, // px, square
  SHEET_MAX = 24, // 4 MB each; when all are full they are cleared and filled anew
  SHEET_PIC = 256, // the largest picture that goes on one
  SHEET_GAP = 2;
const sheets = [], // { c, g, gen }
  shelves = new Map(); // by picture height: the row being filled, { s, x, y }
let sheetAt = 0, // the sheet that new rows go on, and how far down it is filled
  sheetTop = 0,
  sheetGen = 1;
// Only with a graphics chip: drawing on the processor, a sheet that gains a picture is slower than separate canvases.
let sheetsOn = null; // unknown until the first stamp
/** Copy a picture onto a sheet and say where it is. */
function putOnSheet(pic) {
  const w = pic.width + SHEET_GAP,
    h = pic.height + SHEET_GAP;
  let row = shelves.get(h);
  if (!row || row.x + w > SHEET) {
    if (sheetTop + h > SHEET) {
      sheetTop = 0;
      if (++sheetAt >= SHEET_MAX) {
        sheetAt = 0;
        sheetGen++;
        shelves.clear();
      }
    }
    let s = sheets[sheetAt];
    if (!s) {
      const c = document.createElement('canvas');
      c.width = c.height = SHEET;
      s = sheets[sheetAt] = { c, g: c.getContext('2d'), gen: sheetGen };
    } else if (s.gen !== sheetGen) {
      s.g.clearRect(0, 0, SHEET, SHEET);
      s.gen = sheetGen;
    }
    row = { s, x: 0, y: sheetTop };
    shelves.set(h, row);
    sheetTop += h;
  }
  row.s.g.drawImage(pic, row.x, row.y);
  pic.at = { c: row.s.c, x: row.x, y: row.y, gen: sheetGen };
  row.x += w;
  return pic.at;
}
const drawPlain = worldCtx.drawImage;
worldCtx.drawImage = function (pic, a, b, c, d, e, f, g, h) {
  if (!pic.keep || pic.width > SHEET_PIC || pic.height > SHEET_PIC || !pic.width || !pic.height)
    return drawPlain.apply(this, arguments);
  if (sheetsOn === null) sheetsOn = perfGpu().startsWith('graphics:');
  if (!sheetsOn) return drawPlain.apply(this, arguments);
  const at = pic.at && pic.at.gen === sheetGen ? pic.at : putOnSheet(pic),
    W = pic.width,
    H = pic.height;
  if (arguments.length === 3) return drawPlain.call(this, at.c, at.x, at.y, W, H, a, b, W, H);
  if (arguments.length === 5) return drawPlain.call(this, at.c, at.x, at.y, W, H, a, b, c, d);
  return drawPlain.call(this, at.c, at.x + a, at.y + b, c, d, e, f, g, h);
};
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
  c.keep = key !== 'struct'; // a building is too big for a sheet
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
  const c = flash ? '#ffffff' : stoneColor(col, o.stone);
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
  const wound = o.team === 'party' ? voidWound(o) : null; // sinking into it as it winds up
  if (wound !== null) o.crouchPose = Math.max(o.crouchPose || 0, 0.45 * wound);
  const sheet = entSprite(o), // your sprite sheet, if this action has one
    art = !sheet && (FoeArt.draw(o) || drawMimic(o)), // else the sprite drawn in code, if this enemy has one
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
  if (o.team === 'party' && o.hp > 0) drawOrb(o, h);
  o.face = face;
  o.crouchPose = crouch;
  if (bob) ctx.translate(0, bob);
  waterY = null;
  const s = toScreenZ(o.x, o.y, o.z); // feet, at the entity's own height
  // labels: enemy wind-up direction, guard direction, stun
  ctx.textAlign = 'center';
  ctx.font = uiText(15, true);
  const ty =
    s.y -
    (art && o.type !== 'mimic' ? FoeArt.height(o.type) * (o.b.big || 1) : h) -
    (o.team === 'party' ? 16 : 8) -
    bobOf(o) +
    sunk; // labels follow the bobbing head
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
  drawEnemyHpStamina(o, s.x, s.y);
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
