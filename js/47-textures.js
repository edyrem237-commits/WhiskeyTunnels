// Road and dungeon textures: cobbles, flagstones and masonry, each drawn once into a small canvas and stamped per tile.
// Everything runs along the tiles (see "Built things follow the tiles" in HANDOFF.md).
const TEX_VARIANTS = 4;
const texHash = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % TEX_VARIANTS;

/** A floor diamond with `draw` painting in tile space: (0,0) to (1,1) is the tile. */
function floorBake(key, draw) {
  let c = BAKED.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = HW * 2;
  c.height = HH * 2;
  const g = c.getContext('2d');
  g.setTransform(HW, HH, -HW, HH, HW, 0);
  g.beginPath();
  g.rect(0, 0, 1, 1);
  g.clip();
  let n = 7;
  for (let i = 0; i < key.length; i++) n = (Math.imul(n, 31) + key.charCodeAt(i)) | 0;
  draw(g, mulberry32(n >>> 0));
  BAKED.set(key, c);
  return c;
}
/** One stone: a face, a lit top-left edge and a shaded bottom-right one. */
function slab(g, x, y, w, h, color, tone) {
  g.fillStyle = shade(color, +tone.toFixed(2));
  g.fillRect(x, y, w, h);
  g.fillStyle = shade(color, +(tone * 1.14).toFixed(2));
  g.fillRect(x, y, w, 0.025);
  g.fillRect(x, y, 0.025, h);
  g.fillStyle = shade(color, +(tone * 0.8).toFixed(2));
  g.fillRect(x, y + h - 0.03, w, 0.03);
  g.fillRect(x + w - 0.03, y, 0.03, h);
}
/** Cobbled road: courses of uneven setts. `edges` is a bit per side without road next to it (n, e, s, w). */
function roadTex(color, variant, edges) {
  return floorBake('road|' + color + '|' + variant + '|' + edges, (g, rng) => {
    g.fillStyle = shade(color, 0.66);
    g.fillRect(0, 0, 1, 1);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      let x = -((r + variant) % 2) * 0.13;
      while (x < 1) {
        const w = 0.22 + rng() * 0.14;
        slab(g, x + 0.015, r / rows + 0.015, w - 0.03, 1 / rows - 0.03, color, 0.9 + rng() * 0.24);
        x += w;
      }
    }
    // kerb stones along the sides that meet the ground
    const kerb = (x, y, w, h) => {
      for (let k = 0; k < 3; k++)
        slab(
          g,
          w > h ? x + k / 3 : x,
          w > h ? y : y + k / 3,
          w > h ? 0.32 : w,
          w > h ? h : 0.32,
          color,
          1.2 + rng() * 0.08
        );
    };
    if (edges & 1) kerb(0, 0, 1, 0.13);
    if (edges & 2) kerb(0.87, 0, 0.13, 1);
    if (edges & 4) kerb(0, 0.87, 1, 0.13);
    if (edges & 8) kerb(0, 0, 0.13, 1);
  });
}
/** Dungeon flagstones: one slab, two, or four to a tile, with cracks, grit and a stain that suits the room. */
function flagTex(color, variant, stain) {
  return floorBake('flag|' + color + '|' + variant + '|' + stain, (g, rng) => {
    g.fillStyle = shade(color, 0.6);
    g.fillRect(0, 0, 1, 1);
    const cut = [
      [[0, 0, 1, 1]],
      [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]], // prettier-ignore
      [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], // prettier-ignore
      [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], // prettier-ignore
    ][variant];
    for (const [x, y, w, h] of cut) slab(g, x + 0.018, y + 0.018, w - 0.036, h - 0.036, color, 0.94 + rng() * 0.14);
    if (stain)
      for (let k = 0; k < 14; k++) {
        g.fillStyle = stain;
        g.globalAlpha = 0.18 + rng() * 0.2;
        g.fillRect(rng() * 0.9, rng() * 0.9, 0.04 + rng() * 0.12, 0.03 + rng() * 0.06);
        g.globalAlpha = 1;
      }
    // a crack across one stone, and loose grit
    if (rng() < 0.7) {
      g.strokeStyle = shade(color, 0.58);
      g.lineWidth = 0.018;
      g.beginPath();
      let x = 0.15 + rng() * 0.5,
        y = 0.1 + rng() * 0.3;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += rng() * 0.16 - 0.04;
        y += 0.08 + rng() * 0.08;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let k = 0; k < 5; k++) {
      g.fillStyle = shade(color, rng() < 0.5 ? 0.7 : 1.2);
      g.fillRect(rng(), rng(), 0.035, 0.035);
    }
  });
}
const STAINS = { slate: '#32424a', basalt: '#121214', moss: '#5c7040', ochre: '#8a4a2a' };
/** The texture to lay over the flat floor colour of a tile, or null. */
function floorTex(t, x, y) {
  if (t === 9) {
    const road = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH || map[ty * MW + tx] === 9 || !!deckAt(tx, ty);
    const edges =
      (road(x, y - 1) ? 0 : 1) | (road(x + 1, y) ? 0 : 2) | (road(x, y + 1) ? 0 : 4) | (road(x - 1, y) ? 0 : 8);
    const c = tileColorFor(9, x, y);
    return roadTex(scorched.has(y * MW + x) ? tone(c, 0.55) : c, texHash(x, y), edges);
  }
  if ((t === 3 || t === 5) && dungeonPal && isDungeonUnderground()) {
    if (dungeonStairs && dungeonStairs.has(y * MW + x)) return null;
    const pal = DUNGEON_PALETTES[dungeonPalAt(x, y)] || DUNGEON_PALETTES[0];
    return flagTex(tileColorFor(t, x, y), texHash(x, y), STAINS[pal.id]);
  }
  return null;
}
const stampFloor = (c, sx, sy) => ctx.drawImage(c, Math.round(sx) - HW, Math.round(sy));

// ---------- masonry ----------
/** A block of dressed stone on the tile grid, `h` px high, painted once. Footprint in tile units. */
function stoneBlock(x0, y0, x1, y1, h, side, top, pattern, variant) {
  const key = ['block', x0, y0, x1, y1, h, side, top, pattern, variant].join();
  const z = h / Z_PX,
    w = Math.ceil((x1 - x0 + (y1 - y0)) * HW) + 4,
    ox = Math.ceil((y1 - x0) * HW) + 2,
    oy = Math.ceil(h - Math.min(0, (x0 + y0) * HH)) + 2,
    hh = oy + Math.ceil((x1 + y1) * HH) + 2;
  return bake(key, Math.max(w, ox + Math.ceil((x1 - y0) * HW) + 2), hh, ox, oy, () => {
    faceSeed = 17 + variant;
    paintPrism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0, z, { color: side, pattern, top, topPattern: 'flag' }); // prettier-ignore
  });
}
/** `prismAt` with masonry: a textured block at tile (x, y), its base `z` px up. */
function stonePrism(x, y, x0, y0, x1, y1, z, h, side, top, pattern = 'stone') {
  const c = stoneBlock(x0, y0, x1, y1, Math.round(h), side, top, pattern, texHash(x, y));
  ctx.drawImage(c, Math.round(sxOf(x, y) - c.ox), Math.round(syOf(x, y) - z - c.oy));
}
