// Screen-facing paper dolls. All artwork uses a transparent 128 x 192 frame, feet at (64,192).
// Private character-specific outfits (never exposed in creation, loot, shops, or clothing pickers).
const CHARACTER_OUTFIT_TIERS = {
  venor: [
    { name: 'Weathered Traveler', armor: 0, stamina: 0, manaRegen: 0 },
    { name: 'Road Veteran', armor: 0.04, stamina: 8, manaRegen: 0 },
    { name: 'Master Marksman', armor: 0.08, stamina: 15, manaRegen: 0 },
  ],
  beatrice: [
    { name: 'Parish Sister', armor: 0, stamina: 0, manaRegen: 0 },
    { name: 'Road Confessor', armor: 0.04, stamina: 0, manaRegen: 0.1 },
    { name: 'Battle Abbess', armor: 0.08, stamina: 0, manaRegen: 0.2 },
  ],
};
function characterOutfitId(o) {
  return o && o.outfit && CHARACTER_OUTFIT_TIERS[o.outfit] ? o.outfit : null;
}
function characterOutfitTier(o) {
  const id = characterOutfitId(o);
  if (!id) return 0;
  const maxT = CHARACTER_OUTFIT_TIERS[id].length;
  if (typeof o.outfitTier === 'number' && o.outfitTier >= 1) return clamp(Math.floor(o.outfitTier), 1, maxT);
  if (typeof story !== 'undefined' && story) {
    const completed = story.completed || 0;
    const inLair = !!(story.hex && typeof HEXES !== 'undefined' && HEXES.get(story.hex)?.t === 'L');
    if (story.won || completed >= 6 || inLair) return Math.min(3, maxT);
    if (completed >= 3 || !!story.done?.caravan_arrives) return Math.min(2, maxT);
  }
  return 1;
}
function characterOutfitBonus(o) {
  const id = characterOutfitId(o);
  if (!id) return { armor: 0, stamina: 0, manaRegen: 0 };
  const t = characterOutfitTier(o);
  return CHARACTER_OUTFIT_TIERS[id][t - 1] || { armor: 0, stamina: 0, manaRegen: 0 };
}
const Dolls = (() => {
  const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'],
    layers = ['backHair', 'clothing', 'armor', 'head', 'eyes', 'brows', 'mouth', 'frontHair', 'hands', 'accessory'],
    expressions = ['neutral', 'blink', 'sprint', 'winded', 'hurt', 'low health', 'aim', 'attack', 'talk', 'death'],
    key = 'wt.character.v1',
    scale = (40 * ZS) / 172,
    step = Math.PI / 4;
  const empty = () => ({
    version: 1,
    head: 1,
    body: 1,
    views: directions.map(() => ({ x: 0, y: 0, primary: [0, 0], secondary: [0, 0], art: {} })),
  });
  const PART_MAX = 384, // baked body parts kept, about 0.19 MB each
    cache = new Map(),
    images = new Map();
  let design = empty();
  function load(d) {
    if (d?.version !== 1 || d.views?.length !== 8) throw Error('Expected a character v1 file with eight views.');
    const next = empty();
    function number(x, min, max) {
      if (!Number.isFinite(x) || x < min || x > max) throw Error('Invalid size or offset.');
      return x;
    }
    for (const k of ['head', 'body']) next[k] = number(d[k], 0.7, 1.3);
    next.views.forEach((v, i) => {
      const source = d.views[i];
      for (const k of ['x', 'y']) v[k] = number(source[k], -32, 32);
      for (const k of ['primary', 'secondary']) v[k] = [0, 1].map(j => number(source[k][j], -128, 128));
      for (const k of layers) {
        const src = source.art[k];
        if (!src) continue;
        if (
          typeof src !== 'string' ||
          src.length > 500000 ||
          !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(src)
        )
          throw Error('Expected PNG layers.');
        v.art[k] = src;
      }
    });
    design = next;
    images.clear();
    cache.clear();
    return design;
  }
  try {
    const saved = localStorage.getItem(key);
    if (saved) load(JSON.parse(saved));
  } catch {
    /* retain defaults */
  }
  function facing(a, last) {
    const n = a / step + 1;
    if (last != null && Math.abs(Math.atan2(Math.sin((n - last) * step), Math.cos((n - last) * step))) < step * 0.6)
      return last;
    return ((Math.round(n) % 8) + 8) % 8;
  }
  const gameplayViews = [1, 2, 3, 5, 6, 7];
  function spriteFacing(angle, last, inspectAllViews = false) {
    if (inspectAllViews) return facing(angle, last);
    const slot = (((angle / step + 1) % 8) + 8) % 8;
    const distance = view => {
      const diff = Math.abs(slot - view);
      return Math.min(diff, 8 - diff);
    };
    let best = gameplayViews[0];
    for (const view of gameplayViews) if (distance(view) < distance(best)) best = view;
    // Small hysteresis keeps the sprite from chattering across a boundary.
    if (gameplayViews.includes(last) && distance(last) <= distance(best) + 0.2) return last;
    return best;
  }
  function mood(o) {
    if (o.expression) return o.expression;
    if (o.hp <= 0) return 'death';
    if (o.hurtT > 0) return 'hurt';
    if (o.atk || o.bayonetMeleeT > 0 || time - o.firedAt < 0.2) return 'attack';
    if (o.aimBlend > 0.2 || o.bowDrawing || o.blocking) return 'aim';
    if (o.sta < o.c.stamina * 0.1 || o.windedUntil > time) return 'winded';
    if (o.talkUntil > time) return 'talk';
    if (o.hp < o.maxhp * 0.3) return 'low health';
    if (o.sprint) return 'sprint';
    return 'neutral';
  }
  function box(x, y, w, h, r, c, outline = true) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = c;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = '#18151a';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  function layer(v, k, fallback) {
    const src = v.art[k];
    if (!src) return fallback();
    const img = characterImage(src);
    if (img) ctx.drawImage(img, 0, 0, 128, 192);
    else fallback();
  }
  function characterImage(src) {
    let img = images.get(src);
    if (!img) {
      img = new Image();
      images.set(src, img);
      img.onload = () => cache.clear();
      img.src = src;
    }
    return img.complete && img.naturalWidth ? img : null;
  }
  function cached(id, draw) {
    let c = cache.get(id);
    if (c) {
      // keep what is in use: the least recently drawn part is the one to go
      cache.delete(id);
      cache.set(id, c);
    } else {
      // A new or reused canvas. A party of five turning needs a few hundred parts, so a small cache redrew
      // and re-uploaded several of them every frame.
      if (cache.size >= PART_MAX) {
        const old = cache.keys().next().value;
        c = cache.get(old);
        cache.delete(old);
      } else c = document.createElement('canvas');
      // Existing procedural styles have spikes, ribbons and tails beyond the PNG frame.
      c.width = 192; // setting the size also clears a reused one
      c.height = 256;
      const original = ctx;
      ctx = c.getContext('2d');
      ctx.translate(32, 48);
      try {
        draw();
      } finally {
        ctx = original;
      }
      cache.set(id, c);
    }
    ctx.drawImage(c, -32, -48);
  }
  const ink = '#241512';
  function facet(points, fill, line = 0) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = line;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }
  function feminine(o) {
    return o.gender === 'Female' || (o.gender !== 'Male' && hairOf(o).startsWith('f_'));
  }
  // Tunic, mantle and equipment palettes for the seven party silhouettes.
  const outfits = {
    knight: {
      cloth: '#9b403a',
      mantle: '#6d3031',
      trim: '#dbbb7a',
      boots: '#68747d',
      glove: '#73808a',
      hem: 155,
      kit: 'knight_gear',
    },
    ranger: {
      cloth: '#efcc91',
      mantle: '#375957',
      trim: '#e0bc77',
      boots: '#85462c',
      glove: '#a8552d',
      hem: 155,
      kit: null,
    },
    mage: {
      cloth: '#4f79a8',
      mantle: '#254269',
      trim: '#b5d1d5',
      boots: '#343b59',
      glove: '#445677',
      hem: 172,
      kit: 'mage_robes',
    },
    cleric: {
      cloth: '#e5d1a4',
      mantle: '#b29b61',
      trim: '#f4dfac',
      boots: '#594a38',
      glove: '#ac8955',
      hem: 169,
      kit: 'cleric_robes',
    },
    darkpriest: {
      cloth: '#713b51',
      mantle: '#362538',
      trim: '#ca9899',
      boots: '#362434',
      glove: '#613747',
      hem: 174,
      kit: 'dark_priest_robes',
    },
    barbarian: {
      cloth: '#a66b3d',
      mantle: '#674939',
      trim: '#d5a069',
      boots: '#7e482d',
      glove: '#934d2d',
      hem: 147,
      kit: null,
    },
    carpenter: {
      cloth: '#967444',
      mantle: '#505b43',
      trim: '#c5a16c',
      boots: '#63432b',
      glove: '#765739',
      hem: 150,
      kit: null,
    },
  };
  // Private 3-tier palette for Venor's signature black turncoat + dark green cloak + gold trim.
  const VENOR_TIERS = {
    1: {
      coat: '#2a2b30',
      coatShadow: '#15161b',
      coatHi: '#3f434e',
      vest: '#202127',
      pants: '#282930',
      pantsShadow: '#17181d',
      boots: '#241e1d',
      bootTrim: '#423936',
      glove: '#332926',
      gloveTrim: '#1c1513',
      cloak: '#1f4232',
      cloakShadow: '#0f251b',
      cloakHi: '#33674f',
      gold: '#e0b85c',
      goldShadow: '#9e7728',
      goldHi: '#f8e3a1',
      cravat: '#f2eee3',
      cravatShadow: '#cac2b2',
    },
    2: {
      coat: '#23252c',
      coatShadow: '#111318',
      coatHi: '#3a3f4b',
      vest: '#1b1d24',
      pants: '#22242a',
      pantsShadow: '#131419',
      boots: '#1f1b1c',
      bootTrim: '#4b4039',
      glove: '#2c2322',
      gloveTrim: '#c9a14d',
      cloak: '#1c4734',
      cloakShadow: '#0d261b',
      cloakHi: '#317154',
      gold: '#e6be60',
      goldShadow: '#a37a27',
      goldHi: '#fae6a8',
      cravat: '#f5f1e6',
      cravatShadow: '#cbc3b2',
    },
    3: {
      coat: '#1e2028',
      coatShadow: '#0e0f14',
      coatHi: '#383e4d',
      vest: '#171920',
      pants: '#1d1f26',
      pantsShadow: '#0f1016',
      boots: '#1a1719',
      bootTrim: '#5c4b37',
      glove: '#262020',
      gloveTrim: '#e5bf62',
      cloak: '#184a35',
      cloakShadow: '#0b261a',
      cloakHi: '#347d5c',
      gold: '#edc564',
      goldShadow: '#aa7e26',
      goldHi: '#fff0b8',
      cravat: '#f8f5ec',
      cravatShadow: '#cec6b5',
    },
  };
  function buttonDot(x, y, r, T) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = T.gold;
    ctx.fill();
    ctx.strokeStyle = T.goldShadow;
    ctx.lineWidth = Math.max(0.8, r * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, Math.max(0.7, r * 0.32), 0, Math.PI * 2);
    ctx.fillStyle = T.goldHi;
    ctx.fill();
  }
  function venorClothes(o, i, width, sx, part, tier) {
    const T = VENOR_TIERS[tier] || VENOR_TIERS[1];
    const front = i < 5;
    const shoulder = width * 0.64;
    const waist = width * 0.31;
    const hem = width * 0.47;
    const hemY = 160;
    const x = 64 + sx * 5;
    if (part !== 'mantle') {
      facet(
        [
          [64 - shoulder, 102],
          [x - waist - 2, 130],
          [x - hem - 3, hemY],
          [x - 7, hemY + 5],
          [x - 2, 144],
          [x + 2, 144],
          [x + 7, hemY + 5],
          [x + hem + 3, hemY],
          [x + waist + 2, 130],
          [64 + shoulder, 102],
          [79, 83],
          [49, 83],
        ],
        T.coat,
        4.4
      );
      facet(
        [
          [x + waist, 129],
          [x + hem + 2, hemY - 1],
          [x + 7, hemY + 3],
          [x + 2, 142],
          [x + 5, 124],
          [x + 11, 105],
          [64 + shoulder - 1, 101],
        ],
        T.coatShadow
      );
      facet(
        [
          [64 - shoulder + 3, 101],
          [50, 86],
          [58, 86],
          [64 - shoulder + 11, 105],
          [x - waist - 1, 128],
          [x - hem, hemY - 2],
          [x - hem + 7, hemY - 2],
          [x - waist + 5, 128],
        ],
        T.coatHi
      );
      if (front) {
        facet(
          [
            [x - 12, 92],
            [x + 12, 92],
            [x + 10, 136],
            [x, 142],
            [x - 10, 136],
          ],
          T.vest,
          2
        );
        if (tier >= 2) {
          ctx.strokeStyle = T.gold;
          ctx.lineWidth = tier === 3 ? 2.1 : 1.5;
          ctx.beginPath();
          ctx.moveTo(x - 11, 95);
          ctx.lineTo(x - 9, 135);
          ctx.lineTo(x, 141);
          ctx.lineTo(x + 9, 135);
          ctx.lineTo(x + 11, 95);
          ctx.stroke();
        }
        // Crisp ivory white cravat framed by upturned collar.
        facet(
          [
            [x - 9, 82],
            [x + 9, 82],
            [x + 7, 94],
            [x, 101],
            [x - 7, 94],
          ],
          T.cravat,
          1.8
        );
        facet(
          [
            [x, 83],
            [x + 8, 83],
            [x + 6, 94],
            [x, 100],
          ],
          T.cravatShadow
        );
        facet(
          [
            [x - 4, 88],
            [x + 4, 88],
            [x + 3, 95],
            [x, 98],
            [x - 3, 95],
          ],
          T.cravat,
          1.1
        );
        facet(
          [
            [x - 16, 92],
            [x - 19, 77],
            [x - 9, 81],
            [x - 8, 95],
          ],
          T.coat,
          2.2
        );
        facet(
          [
            [x + 16, 92],
            [x + 19, 77],
            [x + 9, 81],
            [x + 8, 95],
          ],
          T.coatShadow,
          2.2
        );
        if (tier >= 2) {
          ctx.strokeStyle = T.gold;
          ctx.lineWidth = tier === 3 ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.moveTo(x - 18, 79);
          ctx.lineTo(x - 10, 82);
          ctx.moveTo(x + 18, 79);
          ctx.lineTo(x + 10, 82);
          ctx.stroke();
        }
        for (const s of [-1, 1]) {
          facet(
            [
              [x + s * 10, 91],
              [x + s * 22, 97],
              [x + s * 18, 109],
              [x + s * 11, 127],
              [x + s * 7, 125],
            ],
            s < 0 ? T.coatHi : shade(T.coat, 0.8),
            2.1
          );
          facet(
            [
              [x + s * 10, 134],
              [x + s * 23, 132],
              [x + s * 24, 139],
              [x + s * 11, 141],
            ],
            s < 0 ? T.coatHi : T.coatShadow,
            1.8
          );
          if (tier >= 2) {
            ctx.strokeStyle = T.gold;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x + s * 11, 135);
            ctx.lineTo(x + s * 23, 133);
            ctx.stroke();
          }
        }
        for (const by of [104, 111, 118, 125, 132]) buttonDot(x, by, tier === 3 ? 2.1 : 1.8, T);
        for (const by of [105, 114, 123, 132]) buttonDot(x - 11, by, tier === 3 ? 2.4 : 2.1, T);
        if (tier === 3) {
          for (const by of [105, 114, 123, 132]) {
            buttonDot(x + 11, by, 2.4, T);
            ctx.strokeStyle = T.gold;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(x - 10, by);
            ctx.lineTo(x + 10, by);
            ctx.stroke();
          }
        }
        facet(
          [
            [x - waist, 129],
            [x + waist, 129],
            [x + waist - 1, 136],
            [x - waist + 1, 136],
          ],
          tier === 3 ? '#2c2019' : '#3a2a21',
          2.2
        );
        const bw = tier === 3 ? 6 : 4.5;
        facet(
          [
            [x - bw, 129],
            [x + bw, 129],
            [x + bw, 136],
            [x - bw, 136],
          ],
          T.gold,
          1.5
        );
        facet(
          [
            [x - 2, 131],
            [x + 2, 131],
            [x + 2, 134],
            [x - 2, 134],
          ],
          '#3a2a21'
        );
        if (tier >= 2) {
          for (const s of [-1, 1]) {
            const cx = 64 + s * (shoulder - 2);
            facet(
              [
                [cx - 3, 108],
                [cx + 3, 108],
                [cx + 3, 116],
                [cx - 3, 116],
              ],
              T.gold,
              1
            );
          }
        }
      } else {
        facet(
          [
            [x - 2, 126],
            [x + 2, 126],
            [x + 2, hemY],
            [x - 2, hemY],
          ],
          T.coatShadow
        );
        facet(
          [
            [x - 13, 127],
            [x + 13, 127],
            [x + 11, 134],
            [x - 11, 134],
          ],
          T.coatHi,
          1.8
        );
        buttonDot(x - 9, 130.5, 2.2, T);
        buttonDot(x + 9, 130.5, 2.2, T);
        if (tier === 3) {
          ctx.strokeStyle = T.gold;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 11, 133.5);
          ctx.lineTo(x + 11, 133.5);
          ctx.stroke();
        }
      }
    }
    if (part === 'tunic') return;
    const drop = tier === 1 ? 131 : tier === 2 ? 139 : 148;
    const leftEdge = 64 - shoulder - (tier >= 2 ? 6 : 4);
    const rightEdge = 64 + shoulder + (tier >= 2 ? 6 : 4);
    if (front) {
      if (tier === 3) {
        for (const s of [-1, 1]) {
          facet(
            [
              [64 + s * (shoulder - 14), 85],
              [64 + s * (shoulder + 5), 90],
              [64 + s * (shoulder + 6), 99],
              [64 + s * (shoulder - 10), 94],
            ],
            T.gold,
            2
          );
          facet(
            [
              [64 + s * (shoulder - 12), 86],
              [64 + s * (shoulder + 3), 91],
              [64 + s * (shoulder + 1), 94],
              [64 + s * (shoulder - 10), 89],
            ],
            T.goldHi
          );
        }
      }
      facet(
        [
          [leftEdge, 108],
          [64 - shoulder + 2, 87],
          [49, 78],
          [79, 78],
          [64 + shoulder - 2, 87],
          [rightEdge, 108],
          [x + waist + (tier >= 2 ? 14 : 9), drop],
          [x + waist + 4, 114],
          [x + shoulder * 0.56, 98],
          [x + 12, 88],
          [x - 12, 88],
          [x - shoulder * 0.56, 98],
          [x - waist - 4, 114],
          [x - waist - (tier >= 2 ? 14 : 9), drop],
        ],
        T.cloakShadow,
        3.8
      );
      facet(
        [
          [leftEdge + 1, 107],
          [64 - shoulder + 3, 88],
          [50, 79],
          [x - 12, 88],
          [x - shoulder * 0.56, 98],
          [x - waist - 5, 112],
          [x - waist - (tier >= 2 ? 12 : 8), drop - 2],
        ],
        T.cloak
      );
      facet(
        [
          [rightEdge - 1, 107],
          [64 + shoulder - 3, 88],
          [78, 79],
          [x + 12, 88],
          [x + shoulder * 0.56, 98],
          [x + waist + 5, 112],
          [x + waist + (tier >= 2 ? 12 : 8), drop - 2],
        ],
        T.cloakShadow
      );
      facet(
        [
          [leftEdge + 2, 105],
          [64 - shoulder + 4, 88],
          [52, 80],
          [x - 14, 87],
          [x - shoulder * 0.5, 92],
        ],
        T.cloakHi
      );
      if (tier >= 2) {
        facet(
          [
            [leftEdge - 1, 102],
            [64 - shoulder + 2, 86],
            [50, 78],
            [x - 14, 86],
            [x - shoulder * 0.62, 101],
          ],
          T.cloak,
          2.2
        );
        facet(
          [
            [rightEdge + 1, 102],
            [64 + shoulder - 2, 86],
            [78, 78],
            [x + 14, 86],
            [x + shoulder * 0.62, 101],
          ],
          T.cloakShadow,
          2.2
        );
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo(leftEdge + 2, 106);
        ctx.lineTo(x - waist - 12, drop - 2);
        ctx.moveTo(rightEdge - 2, 106);
        ctx.lineTo(x + waist + 12, drop - 2);
        ctx.stroke();
      }
      if (tier === 1) {
        facet(
          [
            [x - 18, 86],
            [x - 11, 88],
            [x - 11, 94],
            [x - 18, 96],
            [x - 22, 91],
          ],
          T.gold,
          1.8
        );
        facet(
          [
            [x - 17, 88],
            [x - 13, 89],
            [x - 14, 92],
          ],
          T.goldHi
        );
      } else {
        for (const s of [-1, 1]) {
          const cx = x + s * 15;
          const r = tier === 3 ? 5.2 : 4.2;
          facet(
            [
              [cx, 85 - r * 0.2],
              [cx + r, 89],
              [cx + r * 0.7, 94],
              [cx, 96],
              [cx - r * 0.7, 94],
              [cx - r, 89],
            ],
            T.gold,
            1.8
          );
          facet(
            [
              [cx - 1.5, 87],
              [cx + 1.5, 88],
              [cx, 91],
            ],
            T.goldHi
          );
        }
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 13, 92);
        ctx.quadraticCurveTo(x, tier === 3 ? 105 : 101, x + 13, 92);
        ctx.stroke();
      }
    } else {
      const bhem = width * 0.48 * (tier === 1 ? 0.85 : tier === 2 ? 0.96 : 1.08);
      const bdrop = tier === 1 ? 146 : tier === 2 ? 152 : 158;
      facet(
        [
          [leftEdge, 104],
          [64 - shoulder + 4, 86],
          [50, 77],
          [78, 77],
          [64 + shoulder - 4, 86],
          [rightEdge, 104],
          [x + bhem, bdrop],
          [x + bhem * 0.45, bdrop + (tier === 3 ? 7 : 3)],
          [x, bdrop + (tier === 3 ? 4 : 6)],
          [x - bhem * 0.45, bdrop + (tier === 3 ? 7 : 3)],
          [x - bhem, bdrop],
        ],
        T.cloak,
        4
      );
      facet(
        [
          [x, 80],
          [64 + shoulder - 2, 89],
          [rightEdge - 1, 104],
          [x + bhem - 1, bdrop - 1],
          [x, bdrop + (tier === 3 ? 3 : 5)],
          [x + 8, 120],
        ],
        T.cloakShadow
      );
      facet(
        [
          [leftEdge + 2, 104],
          [64 - shoulder + 5, 87],
          [53, 80],
          [x - 8, 118],
          [x - bhem * 0.65, bdrop - 2],
        ],
        T.cloakHi
      );
      if (tier >= 2) {
        facet(
          [
            [leftEdge - 2, 102],
            [64 - shoulder + 3, 85],
            [50, 77],
            [78, 77],
            [64 + shoulder - 3, 85],
            [rightEdge + 2, 102],
            [x + shoulder * 0.55, 114],
            [x, 120],
            [x - shoulder * 0.55, 114],
          ],
          T.cloak,
          2.8
        );
        facet(
          [
            [x, 79],
            [64 + shoulder - 2, 87],
            [rightEdge, 102],
            [x + shoulder * 0.54, 113],
            [x, 118],
          ],
          T.cloakShadow
        );
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.moveTo(x - bhem + 2, bdrop - 3);
        ctx.lineTo(x, bdrop + (tier === 3 ? 1 : 3));
        ctx.lineTo(x + bhem - 2, bdrop - 3);
        ctx.stroke();
      }
      if (tier === 3) {
        facet(
          [
            [x, 126],
            [x + 9, 136],
            [x, 146],
            [x - 9, 136],
          ],
          T.gold,
          1.4
        );
        facet(
          [
            [x, 130],
            [x + 5, 136],
            [x, 142],
            [x - 5, 136],
          ],
          T.cloakShadow
        );
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftEdge + 2, 101);
        ctx.lineTo(x, 118);
        ctx.lineTo(rightEdge - 2, 101);
        ctx.stroke();
      }
    }
  }
  // Private 3-tier palette for Beatrice's signature nun habit + crimson-red inner lining.
  const BEATRICE_TIERS = {
    1: {
      habit: '#262830',
      habitShadow: '#15161c',
      habitHi: '#3d414e',
      lining: '#9a1d2a',
      liningShadow: '#5e0f17',
      liningHi: '#c83443',
      white: '#f3f0e7',
      whiteShadow: '#cfc9bc',
      corset: '#5b5f69',
      corsetShadow: '#3a3d46',
      corsetHi: '#787d8a',
      stocking: '#332d33',
      stockingShadow: '#1f1b20',
      bootSole: '#242026',
      gold: '#e6be62',
      goldShadow: '#9e7624',
      goldHi: '#fae6a8',
      glove: '#2c272d',
      gloveCuff: '#f3f0e7',
    },
    2: {
      habit: '#22242c',
      habitShadow: '#111319',
      habitHi: '#3b404e',
      lining: '#a71f2e',
      liningShadow: '#640f19',
      liningHi: '#d43a49',
      white: '#f5f2ea',
      whiteShadow: '#d0cabd',
      corset: '#535863',
      corsetShadow: '#343741',
      corsetHi: '#737988',
      stocking: '#2e2930',
      stockingShadow: '#1c181e',
      bootSole: '#211d24',
      gold: '#ebc364',
      goldShadow: '#a37924',
      goldHi: '#fff0bc',
      glove: '#27222a',
      gloveCuff: '#e6be62',
    },
    3: {
      habit: '#1d1f28',
      habitShadow: '#0d0e14',
      habitHi: '#393f4f',
      lining: '#b82232',
      liningShadow: '#6c101b',
      liningHi: '#e24656',
      white: '#f8f6f0',
      whiteShadow: '#d2ccbf',
      corset: '#4c515c',
      corsetShadow: '#2f323b',
      corsetHi: '#71788a',
      stocking: '#28232a',
      stockingShadow: '#18141a',
      bootSole: '#1d1920',
      gold: '#f0ca68',
      goldShadow: '#a87d23',
      goldHi: '#fff5ca',
      glove: '#231e26',
      gloveCuff: '#f0ca68',
    },
  };
  function drawCrossPendant(x, y, s, T) {
    ctx.save();
    ctx.strokeStyle = T.goldShadow;
    ctx.lineWidth = Math.max(1.2, s * 0.4);
    ctx.beginPath();
    ctx.moveTo(x, y - s * 2.1);
    ctx.lineTo(x, y + s * 2.4);
    ctx.moveTo(x - s * 1.45, y - s * 0.4);
    ctx.lineTo(x + s * 1.45, y - s * 0.4);
    ctx.stroke();
    ctx.strokeStyle = T.gold;
    ctx.lineWidth = Math.max(1.0, s * 0.28);
    ctx.stroke();
    ctx.fillStyle = T.goldHi;
    ctx.beginPath();
    ctx.arc(x, y - s * 0.4, Math.max(0.8, s * 0.35), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function beatriceClothes(o, i, width, sx, tier) {
    const T = BEATRICE_TIERS[tier] || BEATRICE_TIERS[1];
    const front = i < 5;
    const shoulder = width * 0.51;
    const waist = width * 0.24;
    const hem = width * 0.57;
    const hemY = 169;
    const x = 64 + sx * 4;
    if (front) {
      facet(
        [
          [x - hem + 3, hemY - 2],
          [x - waist - 4, 134],
          [x + waist + 4, 134],
          [x + hem - 3, hemY - 2],
          [x + hem * 0.45, hemY + 2],
          [x, 141],
          [x - hem * 0.45, hemY + 2],
        ],
        T.lining,
        2.2
      );
      facet(
        [
          [x - 2, 137],
          [x + waist + 2, 135],
          [x + hem - 4, hemY - 2],
          [x + hem * 0.46, hemY + 1],
          [x, 141],
        ],
        T.liningShadow
      );
      facet(
        [
          [x - waist - 2, 131],
          [x - hem - 6, hemY],
          [x - hem + 6, hemY + 4],
          [x - 13, hemY - 10],
          [x - 9, 137],
        ],
        T.habit,
        4
      );
      facet(
        [
          [x - waist - 1, 132],
          [x - hem - 4, hemY - 1],
          [x - hem + 2, hemY + 1],
          [x - waist + 3, 134],
        ],
        T.habitHi
      );
      facet(
        [
          [x - 13, 140],
          [x - 9, 137],
          [x - 13, hemY - 10],
          [x - 20, hemY - 1],
        ],
        T.liningHi,
        1.3
      );
      facet(
        [
          [x + waist + 2, 131],
          [x + hem + 6, hemY],
          [x + hem - 6, hemY + 4],
          [x + 13, hemY - 10],
          [x + 9, 137],
        ],
        T.habitShadow,
        4
      );
      facet(
        [
          [x + 13, 140],
          [x + 9, 137],
          [x + 13, hemY - 10],
          [x + 20, hemY - 1],
        ],
        T.lining,
        1.3
      );
      facet(
        [
          [x - 4, 133],
          [x + 6, 133],
          [x + 12, 159],
          [x + 16, 174],
          [x + 8, 166],
          [x + 1, 149],
        ],
        T.habit,
        2.2
      );
      facet(
        [
          [x + 3, 136],
          [x + 6, 134],
          [x + 15, 172],
          [x + 9, 164],
        ],
        T.lining,
        0.8
      );
      if (tier >= 2) {
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2.1 : 1.4;
        ctx.beginPath();
        ctx.moveTo(x - hem - 4, hemY - 1);
        ctx.lineTo(x - 14, hemY - 11);
        ctx.lineTo(x - 9, 139);
        ctx.moveTo(x + hem + 4, hemY - 1);
        ctx.lineTo(x + 14, hemY - 11);
        ctx.lineTo(x + 9, 139);
        ctx.stroke();
      }
      if (tier === 3) {
        for (const s of [-1, 1]) {
          facet(
            [
              [x + s * (hem - 7), hemY - 12],
              [x + s * (hem - 3), hemY - 6],
              [x + s * (hem - 7), hemY - 1],
              [x + s * (hem - 11), hemY - 6],
            ],
            T.gold,
            0.9
          );
        }
      }
    } else {
      facet(
        [
          [x - waist - 2, 130],
          [x - hem - 4, hemY],
          [x + hem + 4, hemY],
          [x + waist + 2, 130],
        ],
        T.habit,
        4
      );
      facet(
        [
          [x + 4, 131],
          [x + waist + 2, 130],
          [x + hem + 3, hemY - 1],
          [x + 8, hemY - 1],
        ],
        T.habitShadow
      );
      facet(
        [
          [x - 7, 139],
          [x + 7, 139],
          [x + 13, hemY - 2],
          [x, hemY + 2],
          [x - 13, hemY - 2],
        ],
        T.lining,
        1.8
      );
      facet(
        [
          [x, 140],
          [x + 7, 140],
          [x + 12, hemY - 2],
          [x, hemY + 1],
        ],
        T.liningShadow
      );
      if (tier >= 2) {
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.moveTo(x - hem - 1, hemY - 3);
        ctx.lineTo(x + hem + 1, hemY - 3);
        ctx.stroke();
      }
      if (tier === 3) {
        facet(
          [
            [x, 149],
            [x + 6, 156],
            [x, 163],
            [x - 6, 156],
          ],
          T.gold,
          1.1
        );
      }
    }
    facet(
      [
        [64 - shoulder - 5, 111],
        [64 - shoulder + 2, 90],
        [51, 82],
        [77, 82],
        [64 + shoulder - 2, 90],
        [64 + shoulder + 5, 111],
        [x + waist + 4, 131],
        [x - waist - 4, 131],
      ],
      T.habit,
      4
    );
    facet(
      [
        [x + 5, 86],
        [77, 83],
        [64 + shoulder + 4, 110],
        [x + waist + 3, 130],
        [x + 3, 130],
      ],
      T.habitShadow
    );
    if (tier >= 2) {
      facet(
        [
          [64 - shoulder - 7, 108],
          [64 - shoulder + 1, 89],
          [50, 82],
          [78, 82],
          [64 + shoulder - 1, 89],
          [64 + shoulder + 7, 108],
          [x + waist + 12, 111],
          [x - waist - 12, 111],
        ],
        T.habit,
        2.6
      );
      facet(
        [
          [64 - shoulder - 6, 108],
          [64 - shoulder - 1, 111],
          [x + waist + 11, 111],
          [64 + shoulder + 6, 108],
        ],
        T.lining,
        0.9
      );
    }
    if (front) {
      facet(
        [
          [x - 8, 80],
          [x + 8, 80],
          [x + 7, 90],
          [x - 7, 90],
        ],
        T.white,
        1.9
      );
      facet(
        [
          [x, 81],
          [x + 7, 81],
          [x + 6, 89],
          [x, 89],
        ],
        T.whiteShadow
      );
      facet(
        [
          [x - 21, 90],
          [x - 8, 84],
          [x, 96],
          [x + 8, 84],
          [x + 21, 90],
          [x + 19, 113],
          [x + 13, 127],
          [x + 5, 111],
          [x, 124],
          [x - 5, 111],
          [x - 13, 127],
          [x - 19, 113],
        ],
        T.white,
        2.4
      );
      facet(
        [
          [x + 2, 95],
          [x + 8, 85],
          [x + 20, 90],
          [x + 18, 112],
          [x + 13, 125],
          [x + 6, 110],
        ],
        T.whiteShadow
      );
      if (tier >= 2) {
        ctx.strokeStyle = T.gold;
        ctx.lineWidth = tier === 3 ? 2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(x - 19, 112);
        ctx.lineTo(x - 13, 125);
        ctx.lineTo(x - 5, 111);
        ctx.moveTo(x + 19, 112);
        ctx.lineTo(x + 13, 125);
        ctx.lineTo(x + 5, 111);
        ctx.stroke();
      }
      facet(
        [
          [x - 5, 92],
          [x + 5, 92],
          [x + 4, 124],
          [x - 4, 124],
        ],
        T.habit,
        1.5
      );
      for (const by of [112, 118, 123]) {
        ctx.fillStyle = tier >= 2 ? T.gold : T.white;
        ctx.beginPath();
        ctx.arc(x, by, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = tier === 3 ? T.gold : '#3b3228';
      ctx.lineWidth = tier === 3 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(x - (tier === 3 ? 7 : 5), 86);
      ctx.lineTo(x, 99.5);
      ctx.lineTo(x + (tier === 3 ? 7 : 5), 86);
      ctx.stroke();
      drawCrossPendant(x, 103, tier === 1 ? 3.2 : tier === 2 ? 3.8 : 4.4, T);
    }
    facet(
      [
        [x - waist - 4, 121],
        [x + waist + 4, 121],
        [x + waist + 2, 134],
        [x, front ? 142 : 138],
        [x - waist - 2, 134],
      ],
      T.corset,
      2.8
    );
    facet(
      [
        [x + 1, 122],
        [x + waist + 3, 122],
        [x + waist + 1, 133],
        [x, front ? 141 : 137],
      ],
      T.corsetShadow
    );
    facet(
      [
        [x - waist - 2, 122],
        [x - 1, 122],
        [x - 2, 132],
        [x - waist - 1, 132],
      ],
      T.corsetHi
    );
    if (tier >= 2 && front)
      facet(
        [
          [x, 125],
          [x + 4, 131],
          [x, 136],
          [x - 4, 131],
        ],
        T.gold,
        1.2
      );
    if (tier === 3) {
      ctx.strokeStyle = T.gold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - waist - 3, 122);
      ctx.lineTo(x + waist + 3, 122);
      ctx.moveTo(x - waist - 1, 133);
      ctx.lineTo(x, front ? 141 : 137);
      ctx.lineTo(x + waist + 1, 133);
      ctx.stroke();
    }
  }
  function beatriceVeilBack(tier, back) {
    const T = BEATRICE_TIERS[tier] || BEATRICE_TIERS[1];
    const swayW = tier === 1 ? 38 : tier === 2 ? 43 : 49;
    const dropY = tier === 1 ? 105 : tier === 2 ? 114 : 124;
    facet(
      [
        [64 - swayW + 2, 82],
        [64 - swayW - 7, dropY],
        [64 - 16, dropY - 12],
        [64 + 16, dropY - 12],
        [64 + swayW + 7, dropY],
        [64 + swayW - 2, 82],
      ],
      T.lining,
      2.4
    );
    facet(
      [
        [64 + 2, 82],
        [64 + swayW - 2, 82],
        [64 + swayW + 6, dropY - 1],
        [64 + 16, dropY - 12],
      ],
      T.liningShadow
    );
    facet(
      [
        [64 - 36, 36],
        [64 - 31, 17],
        [64, 12],
        [64 + 31, 17],
        [64 + 36, 36],
        [64 + swayW + 6, dropY - 3],
        [64 + 22, dropY - 15],
        [64, dropY - 18],
        [64 - 22, dropY - 15],
        [64 - swayW - 6, dropY - 3],
      ],
      T.habit,
      3.8
    );
    facet(
      [
        [64 + 1, 13],
        [64 + 30, 18],
        [64 + 35, 36],
        [64 + swayW + 5, dropY - 4],
        [64 + 20, dropY - 15],
        [64 + 2, dropY - 17],
      ],
      T.habitShadow
    );
    if (tier >= 2) {
      ctx.strokeStyle = T.gold;
      ctx.lineWidth = tier === 3 ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(64 - swayW - 5, dropY - 4);
      ctx.lineTo(64 - 22, dropY - 15);
      ctx.moveTo(64 + swayW + 5, dropY - 4);
      ctx.lineTo(64 + 22, dropY - 15);
      ctx.stroke();
    }
    if (back && tier === 3) {
      drawCrossPendant(64, 62, 5.2, T);
      ctx.strokeStyle = T.gold;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(64 - swayW - 4, dropY - 4);
      ctx.quadraticCurveTo(64, dropY - 22, 64 + swayW + 4, dropY - 4);
      ctx.stroke();
    }
  }
  function beatriceVeilCoif(tier, j) {
    const T = BEATRICE_TIERS[tier] || BEATRICE_TIERS[1];
    const side = Math.cos(j * step);
    const sx = side * 2.5;
    facet(
      [
        [29 + sx * 0.4, 30],
        [33 + sx * 0.4, 13],
        [64 + sx * 0.3, 6],
        [95 + sx * 0.4, 13],
        [99 + sx * 0.4, 30],
        [91 + sx * 0.4, 24],
        [64 + sx * 0.3, 14],
        [37 + sx * 0.4, 24],
      ],
      T.habit,
      3.4
    );
    facet(
      [
        [31 + sx * 0.4, 28],
        [34 + sx * 0.4, 14],
        [64 + sx * 0.3, 7],
        [52 + sx * 0.3, 14],
        [38 + sx * 0.4, 22],
      ],
      T.habitHi
    );
    facet(
      [
        [27 + sx * 0.4, 36],
        [33 + sx * 0.4, 27],
        [34 + sx * 0.4, 42],
        [27 + sx * 0.4, 48],
      ],
      T.liningHi,
      1.2
    );
    facet(
      [
        [101 + sx * 0.4, 36],
        [95 + sx * 0.4, 27],
        [94 + sx * 0.4, 42],
        [101 + sx * 0.4, 48],
      ],
      T.lining,
      1.2
    );
    facet(
      [
        [36 + sx * 0.5, 23],
        [44 + sx * 0.4, 13],
        [64 + sx * 0.3, 10],
        [84 + sx * 0.4, 13],
        [92 + sx * 0.5, 23],
        [89 + sx * 0.5, 28],
        [64 + sx * 0.3, 21],
        [39 + sx * 0.5, 28],
      ],
      T.white,
      2.2
    );
    facet(
      [
        [64 + sx * 0.3, 11],
        [84 + sx * 0.4, 14],
        [91 + sx * 0.5, 23],
        [88 + sx * 0.5, 27],
        [64 + sx * 0.3, 20],
      ],
      T.whiteShadow
    );
    if (tier >= 2) {
      ctx.strokeStyle = T.gold;
      ctx.lineWidth = tier === 3 ? 2.0 : 1.3;
      ctx.beginPath();
      ctx.moveTo(39 + sx * 0.5, 27);
      ctx.quadraticCurveTo(64 + sx * 0.3, 19, 89 + sx * 0.5, 27);
      ctx.stroke();
    }
    if (tier === 3) {
      facet(
        [
          [64 + sx * 0.3, 8],
          [67.5 + sx * 0.3, 13],
          [64 + sx * 0.3, 18],
          [60.5 + sx * 0.3, 13],
        ],
        T.gold,
        1.2
      );
    }
  }
  function classClothes(o, i, width, side, part = null) {
    const knight = o.cid === 'knight';
    const outfit = outfits[o.cid];
    const shoulder = width * (feminine(o) ? 0.51 : 0.64) * (o.cid === 'barbarian' ? 1.13 : 1);
    const hemY = outfit.hem;
    const waist = width * (feminine(o) ? 0.23 : 0.31);
    const hem = width * (feminine(o) ? 0.53 : 0.43);
    const x = 64 + side * 5;
    const front = i < 5;
    const { cloth, mantle: cape, trim } = outfit;
    const clothShadow = shade(cloth, 0.58);
    const capeShadow = shade(cape, 0.51);
    if (part !== 'mantle') {
      facet(
        [
          [64 - shoulder, 102],
          [x - waist, 132],
          [x - hem, hemY],
          [x - 5, hemY + 7],
          [x, hemY],
          [x + 6, hemY + 7],
          [x + hem, hemY],
          [x + waist, 132],
          [64 + shoulder, 102],
          [78, 84],
          [50, 84],
        ],
        cloth,
        4.6
      );
      facet(
        [
          [x + waist, 131],
          [x + hem, hemY],
          [x + 6, hemY + 5],
          [x, hemY - 1],
          [x + 5, 136],
          [x + 9, 111],
          [64 + shoulder, 101],
        ],
        clothShadow
      );
      if (knight) {
        facet(
          [
            [64 - shoulder + 3, 98],
            [50, 89],
            [79, 89],
            [64 + shoulder - 3, 98],
            [x + waist, 127],
            [x - waist, 127],
          ],
          '#a1a9af',
          3
        );
        facet(
          [
            [48, 99],
            [x, 111],
            [81, 99],
            [x + waist, 125],
            [x - waist, 125],
          ],
          '#49525e'
        );
        facet(
          [
            [x - 4, 101],
            [x + 1, 98],
            [x + 5, 102],
            [x + 3, 113],
            [x - 1, 117],
            [x - 5, 113],
          ],
          '#dbbb7a',
          1.4
        );
      } else {
        for (const sign of [-1, 1]) {
          facet(
            [
              [64 + sign * 13, 97],
              [x + sign * 8, 131],
              [x + sign * 19, hemY + 1],
              [x + sign * 16, hemY + 2],
              [x + sign * 6, 131],
              [64 + sign * 10, 97],
            ],
            shade(cloth, 0.64)
          );
        }
      }
      facet(
        [
          [x - waist - 2, 128],
          [x + waist + 2, 128],
          [x + waist, 138],
          [x - waist, 138],
        ],
        '#784026',
        2.8
      );
      if (front) {
        facet(
          [
            [x - 5, 129],
            [x + 6, 129],
            [x + 6, 137],
            [x - 5, 137],
          ],
          '#dbc077',
          1.8
        );
        facet(
          [
            [x - 2, 131],
            [x + 3, 131],
            [x + 3, 135],
            [x - 2, 135],
          ],
          '#522c24'
        );
      }
      if (front && o.cid === 'mage') {
        // Split sleeve-length coat with a pointed silver fastening.
        facet(
          [
            [x - 5, 98],
            [x, 104],
            [x + 5, 98],
            [x + 3, 118],
            [x, 124],
            [x - 3, 118],
          ],
          trim,
          1.3
        );
      }
      if (front && o.cid === 'cleric') {
        facet(
          [
            [x - 8, 95],
            [x + 7, 95],
            [x + 11, 146],
            [x + 5, 154],
            [x + 2, 117],
            [x - 4, 117],
            [x - 7, 154],
            [x - 12, 146],
          ],
          '#896729',
          1.3
        );
        facet(
          [
            [x - 3, 108],
            [x, 104],
            [x + 3, 108],
            [x, 113],
          ],
          trim
        );
      }
      if (front && o.cid === 'darkpriest') {
        facet(
          [
            [x - 13, 98],
            [x, 108],
            [x + 13, 98],
            [x + 8, 118],
            [x, 125],
            [x - 8, 118],
          ],
          '#251c2d',
          2
        );
        facet(
          [
            [x, 106],
            [x + 4, 113],
            [x, 121],
            [x - 4, 113],
          ],
          trim,
          1
        );
      }
      if (front && o.cid === 'barbarian') {
        facet(
          [
            [x - 25, 94],
            [x - 16, 92],
            [x + 21, 126],
            [x + 12, 132],
            [x - 5, 116],
          ],
          '#442a21',
          2
        );
        facet(
          [
            [x - 16, 101],
            [x - 10, 98],
            [x - 2, 105],
            [x - 8, 109],
          ],
          trim,
          1
        );
      }
      if (o.cid === 'carpenter') {
        facet(
          [
            [x - 11, 100],
            [x + 9, 100],
            [x + 13, 128],
            [x + 20, 150],
            [x, 154],
            [x - 19, 150],
            [x - 12, 128],
          ],
          '#664633',
          2
        );
        if (front)
          facet(
            [
              [x - 9, 134],
              [x + 8, 134],
              [x + 6, 143],
              [x - 5, 145],
            ],
            trim,
            1.6
          );
      }
    }
    if (part === 'tunic') return;
    const mantle = [
      [64 - shoulder - 3, 102],
      [64 - shoulder + 4, 88],
      [51, 79],
      [77, 79],
      [64 + shoulder - 4, 88],
      [64 + shoulder + 3, 102],
      [x + waist + 3, 128],
      [x + waist, 112],
      [x + shoulder * 0.73, 102],
      [x, 94],
      [x - shoulder * 0.73, 102],
      [x - waist, 112],
      [x - waist - 3, 128],
    ];
    if (front) {
      if (o.cid === 'barbarian' || o.cid === 'carpenter') {
        facet(
          mantle.slice(0, 6).concat([
            [x + 11, 103],
            [x, 91],
            [x - 11, 103],
          ]),
          cape,
          3
        );
        return;
      }
      facet(mantle, capeShadow, 4);
      facet(
        mantle.slice(0, 6).concat([
          [x + shoulder * 0.73, 101],
          [x, 94],
          [x - shoulder * 0.73, 101],
        ]),
        cape
      );
      facet(
        [
          [64 - shoulder, 99],
          [51, 83],
          [x, 91],
        ],
        shade(cape, 1.45)
      );
      facet(
        [
          [x + 11, 86],
          [x + 17, 88],
          [x + 17, 94],
          [x + 11, 97],
          [x + 6, 94],
          [x + 6, 89],
        ],
        trim,
        2
      );
    } else {
      facet(
        [
          [64 - shoulder - 3, 102],
          [64 - shoulder + 4, 88],
          [51, 79],
          [77, 79],
          [64 + shoulder - 4, 88],
          [64 + shoulder + 3, 102],
          [x + hem * 0.8, 145],
          [x, 150],
          [x - hem * 0.8, 145],
        ],
        cape,
        4
      );
      facet(
        [
          [x, 84],
          [x + shoulder, 98],
          [x + hem * 0.8, 144],
          [x, 148],
          [x + 7, 119],
        ],
        capeShadow
      );
    }
  }
  function face(o, i, gaze, t) {
    if (i > 4) return;
    const v = design.views[i],
      side = Math.cos(i * step),
      state = mood(o),
      closed = state === 'blink' || state === 'death' || state === 'hurt' || (state !== 'aim' && t % 3.9 < 0.12),
      fierce = ['aim', 'attack', 'sprint'].includes(state),
      tired = ['low health', 'winded', 'hurt'].includes(state);
    ctx.save();
    ctx.translate(v.x, v.y);
    const profile = i === 0 || i === 4;
    const eyesList = profile ? [0] : [-1, 1];
    const center = 64 + side * (profile ? 17 : 11);
    const eyeStyle = eyeOf(o);
    const browStyle = browOf(o);
    const mouthStyle = mouthOf(o);
    drawBlemish(blemishOf(o), i, center, side, profile);
    ctx.save();

    if ((closed && eyeStyle !== 'nekomimi') || tired || state === 'aim') {
      ctx.translate(0, 54);
      ctx.scale(1, closed ? 0.15 : tired ? 0.54 : 0.72);
      ctx.translate(0, -54);
    }
    layer(v, 'eyes', () => drawCustomEyes(eyeStyle, o, eyesList, center, side, profile, gaze, ink));
    ctx.restore();
    ctx.save();
    ctx.translate(0, fierce ? 4 : tired ? 3 : 0);
    layer(v, 'brows', () => drawCustomBrows(browStyle, eyesList, center, side, profile, fierce, tired, ink));
    ctx.restore();
    const open =
      state === 'attack' ||
      state === 'hurt' ||
      (state === 'talk' && Math.sin(t * 21) > 0) ||
      state === 'winded' ||
      state === 'sprint';
    ctx.save();
    ctx.translate(0, 70);
    ctx.scale(1, state === 'sprint' ? 1.25 : state === 'attack' ? 2.8 : open ? 2 : 1);
    ctx.translate(0, -70);
    layer(v, 'mouth', () => {
      const x = center + side * (profile ? 3 : 5);
      if (profile) {
        ctx.translate(x, 69);
        ctx.scale(0.7, 0.7);
        ctx.translate(-x, -70);
      }
      drawCustomMouth(mouthStyle, x, state, open, ink);
    });
    ctx.restore();
    const facialColor = hairColorOf(o);
    drawBeard(beardOf(o), i, facialColor);
    drawMustache(mustacheOf(o), i, facialColor);
    drawFaceAcc(faceAccOf(o), i, center, side, profile, ink);
    ctx.restore();
  }
  function drawProfileHead(right) {
    // The cheek and back of the skull are round. The lower edge runs forward
    // into the chin point from the side-view sketch.
    ctx.save();
    if (!right) {
      ctx.translate(128, 0);
      ctx.scale(-1, 1);
    }
    const outline = new Path2D();
    outline.moveTo(94, 33);
    outline.bezierCurveTo(86, 23, 77, 18, 67, 18);
    outline.bezierCurveTo(51, 17, 40, 27, 40, 44);
    outline.bezierCurveTo(39, 58, 46, 66, 58, 70);
    outline.bezierCurveTo(65, 73, 72, 77.5, 79, 78);
    outline.bezierCurveTo(84, 78, 89, 67, 92, 59);
    outline.bezierCurveTo(95, 56, 96, 54, 93, 51);
    outline.bezierCurveTo(94, 45, 97, 38, 94, 33);
    outline.closePath();
    ctx.fillStyle = '#efbc91';
    ctx.fill(outline);
    ctx.save();
    ctx.clip(outline);
    ctx.beginPath();
    ctx.moveTo(57, 21);
    ctx.bezierCurveTo(47, 38, 51, 59, 61, 66);
    ctx.bezierCurveTo(67, 71, 75, 76, 79, 78);
    ctx.lineTo(28, 80);
    ctx.lineTo(28, 21);
    ctx.closePath();
    ctx.fillStyle = '#b87657';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(62, 29);
    ctx.bezierCurveTo(75, 24, 86, 30, 92, 38);
    ctx.bezierCurveTo(89, 49, 93, 52, 92, 56);
    ctx.bezierCurveTo(88, 65, 83, 74, 79, 75);
    ctx.bezierCurveTo(72, 74, 57, 68, 55, 55);
    ctx.bezierCurveTo(54, 44, 57, 35, 62, 29);
    ctx.fillStyle = '#f6d3aa';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.6;
    ctx.lineJoin = 'round';
    ctx.stroke(outline);
    ctx.beginPath();
    ctx.ellipse(59, 54, 4, 5.6, -0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#efbc91';
    ctx.fill();
    ctx.strokeStyle = '#ad7054';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(58.2, 52);
    ctx.quadraticCurveTo(61.1, 50.8, 60.1, 55.6);
    ctx.stroke();
    ctx.restore();
  }
  const states = new WeakMap();
  const CROUCH_DROP = 33; // how far a full crouch lowers the torso, head and hands, in art pixels
  const crouchOf = o => (o.hp > 0 && !o.previewMotion ? o.crouchPose || 0 : 0);
  function movementPose(o) {
    if (o.previewMotion) return o.previewMotion;
    if (o.hp <= 0) return { step: 0, lean: 0, head: 0, follow: 0 };
    // portraits only breathe: nothing about weapons or walking to look up (creator.html loads neither)
    if (o.still) return { step: 0, lean: 0, head: 0, follow: Math.sin(time * 3) * 0.019 };
    // Alternate the loose leg on each footstep. The existing world bob supplies vertical travel.
    const airborne = o.sliding || Math.abs(o.vz || 0) > 0.1;
    const phase = clamp((o.stride || 0) / AUD.stepDistance, 0, 1);
    const gait = o.bobWalk && !airborne ? (o.leftStep ? -1 : 1) * Math.sin(Math.PI * phase) : 0;
    const bearing = Math.cos(o.face + step);
    const lead = bearing < -0.05 ? -1 : 1;
    const weight = o.cid === 'knight' || o.cid === 'barbarian' ? 0.8 : 1;
    const attack = o.atk;
    let effort = 0;
    if (attack) {
      const age = attack.t;
      if (age < attack.wind) effort = -0.65 * clamp(age / Math.max(0.01, attack.wind), 0, 1);
      else if (age < attack.wind + attack.strike)
        effort = -0.65 + 1.65 * clamp((age - attack.wind) / Math.max(0.01, attack.strike), 0, 1);
      else effort = 1 - clamp((age - attack.wind - attack.strike) / Math.max(0.01, attack.rec), 0, 1);
    }
    const thrust =
      o.bayonetMeleeT > 0 ? Math.sin(Math.PI * clamp(o.bayonetMeleeT / (o.bayonetMeleeDur || 0.45), 0, 1)) : 0;
    const shotAge = time - (o.firedAt ?? -100);
    const rangedKick = shotAge >= 0 ? Math.max(0, 1 - shotAge / 0.23) ** 2 : 0;
    const kick = weapon(o).shape === 'musket' ? rangedKick : rangedKick * 0.36;
    const draw = o.bowDrawing ? clamp((o.bowDraw || 0) / BOW_DRAW.fullDraw, 0, 1) : 0;
    const walk = gait * weight * (o.sprint ? 1.22 : 1);
    const lean =
      weight *
      lead *
      (0.065 * gait +
        (o.sprint ? 0.11 : 0) +
        effort * 0.19 +
        thrust * 0.21 -
        kick * 0.2 -
        draw * 0.06 -
        (o.blocking ? 0.06 : 0) +
        (o.sliding ? 0.24 : 0) +
        crouchOf(o) * 0.14);
    const bodyState = states.get(o);
    const turn = bodyState ? bodyState.turn * Math.exp(-Math.max(0, time - bodyState.turnAt) * 10) : 0;
    const follow = walk ? Math.sin(phase * Math.PI - 0.65) * Math.sign(gait) * 0.105 : Math.sin(time * 3) * 0.019;
    return { step: walk, lean, head: -lean * 0.39 - turn * 0.11, follow: follow - turn * 0.17 - lean * 0.45 };
  }
  function rotateFrom(x, y, angle) {
    if (!angle) return;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.translate(-x, -y);
  }
  // Hurt flash: a filter costs a full compositing pass on every path drawn under it (a doll has about a hundred), so a
  // flashing part is drawn plain into this scratch canvas and stamped once with the filter.
  let scratch = null;
  function flashing(o, x, y, left, up, right, down, draw) {
    if (!(o.flash > 0 || o.hurtT > 0)) return draw();
    const main = ctx,
      m = main.getTransform(),
      px = m.a * x + m.c * y + m.e,
      py = m.b * x + m.d * y + m.f,
      k = Math.hypot(m.a, m.b) * scale,
      ox = Math.floor(px - left * k),
      oy = Math.floor(py - up * k),
      w = Math.ceil((left + right) * k) + 1,
      h = Math.ceil((up + down) * k) + 1;
    scratch = scratch || document.createElement('canvas');
    if (scratch.width < w || scratch.height < h) {
      scratch.width = Math.max(scratch.width, w);
      scratch.height = Math.max(scratch.height, h);
    }
    ctx = scratch.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(m.a, m.b, m.c, m.d, m.e - ox, m.f - oy);
    try {
      draw();
    } finally {
      ctx = main;
    }
    // brighten by adding the body to itself: a canvas filter costs a whole extra pass on the graphics card
    const g = scratch.getContext('2d');
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.55;
    g.drawImage(scratch, 0, 0, w, h, 0, 0, w, h);
    g.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scratch, 0, 0, w, h, ox, oy, w, h);
    ctx.restore();
  }
  function body(o, h) {
    const p = toScreen(o.x, o.y);
    flashing(o, p.x, p.y, 200, 280, 200, 60, () => drawBody(o, h));
  }
  function drawBody(o, h) {
    const p = toScreen(o.x, o.y),
      t = time + Math.max(0, party?.indexOf(o) ?? 0) * 0.76;
    const state = states.get(o) || {};
    states.set(o, state);
    const i = (state.body = spriteFacing(o.face, state.body, o.inspectAllViews)),
      v = design.views[i];
    const target =
      o === ctrl
        ? Math.atan2((mouse.sy - p.y + 32 + (o.z || 0) * Z_PX) / HH, (mouse.sx - p.x) / HW) - step
        : (o.gaze ?? o.face);
    const delta = Math.atan2(Math.sin(target - o.face), Math.cos(target - o.face));
    const a = o.face + clamp(delta, -step, step);
    const j = (state.head = spriteFacing(a, state.head, o.inspectAllViews)),
      hv = design.views[j],
      back = j > 4,
      mirror = j >= 3 && j <= 5;
    const hairId = hairOf(o);
    const style = HAIR_STYLES[hairId],
      color = hairColorOf(o),
      view = back ? 'back' : j === 0 || j === 4 ? 'side' : 'front';
    const hair = parts => {
      if (!o.eq.head) drawHairParts(parts, 64 + (view === 'front' ? Math.cos(j * step) * 4 : 0), 23, 32, mirror, color);
    };
    const sx = Math.cos(i * step),
      w = 66 - 17 * Math.abs(sx),
      c = o.c.color;
    const outfit = outfits[o.cid];
    const charOutfit = characterOutfitId(o);
    const charTier = charOutfit ? characterOutfitTier(o) : 0;
    const motion = movementPose(o);
    const animatedMantle = (outfit || charOutfit) && !v.art.clothing;
    const customHead = design.views.some(view =>
      ['head', 'eyes', 'brows', 'mouth', 'backHair', 'frontHair'].some(key => view.art[key])
    );
    const id = [i, j, hairId, color, o.eq.head, o.eq.body, c, o.cid, feminine(o), charOutfit || '', charTier].join('/');
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, (scale * h) / (30 * ZS));
    ctx.translate(-64, -192);
    if (o.hp <= 0) {
      ctx.translate(64, 170);
      ctx.rotate(Math.PI * 0.45);
      ctx.translate(-64, -170);
    }
    const lift = o.hp <= 0 ? 0 : Math.sin(t * (mood(o) === 'winded' ? 10 : 3)) * 2;
    ctx.translate(64, 192);
    ctx.scale(design.body, design.body);
    ctx.translate(-64, -192);
    const crouch = crouchOf(o);
    for (const sign of [-1, 1]) {
      const swing = motion.step * sign;
      const x = 64 + sign * w * (0.26 + crouch * 0.1) + swing * (7 + Math.abs(sx) * 5);
      const y = -Math.max(0, swing * 12);
      ctx.save();
      rotateFrom(x, 148 + y, swing * 0.2);
      if (charOutfit === 'beatrice') {
        const T = BEATRICE_TIERS[charTier] || BEATRICE_TIERS[1];
        facet(
          [
            [x - 8.5, 140 + y],
            [x + 8.5, 140 + y],
            [x + 7, 165 + y],
            [x - 7, 165 + y],
          ],
          T.stocking,
          2.6
        );
        facet(
          [
            [x + 1, 141 + y],
            [x + 7.5, 141 + y],
            [x + 6.5, 164 + y],
            [x + 1, 164 + y],
          ],
          T.stockingShadow
        );
        if (i < 5) {
          ctx.strokeStyle = '#1b161b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 8, 144 + y);
          ctx.lineTo(x + 8, 144 + y);
          ctx.stroke();
        }
        const toe = x + sx * 3.5;
        facet(
          [
            [x - 9, 161 + y],
            [x + 9, 161 + y],
            [x + 8, 176 + y],
            [toe + 12, 182 + y],
            [toe + 10, 190 + y],
            [toe - 11, 190 + y],
            [toe - 12, 184 + y],
            [x - 8, 176 + y],
          ],
          T.white,
          3.2
        );
        facet(
          [
            [x + 1, 162 + y],
            [x + 8, 162 + y],
            [x + 7, 176 + y],
            [toe + 11, 183 + y],
            [toe + 9, 189 + y],
            [x + 1, 189 + y],
          ],
          T.whiteShadow
        );
        facet(
          [
            [toe - 12, 185 + y],
            [toe + 11, 185 + y],
            [toe + 10, 190 + y],
            [toe - 11, 190 + y],
          ],
          T.bootSole,
          1.5
        );
        if (charTier >= 2)
          facet(
            [
              [x - 9, 161 + y],
              [x + 9, 161 + y],
              [x + 9, 165.5 + y],
              [x - 9, 165.5 + y],
            ],
            T.lining,
            1.2
          );
        if (i < 5) {
          ctx.strokeStyle = '#332b2d';
          ctx.lineWidth = 1.25;
          for (const ly of [167, 172, 177]) {
            ctx.beginPath();
            ctx.moveTo(x - 4, ly + y);
            ctx.lineTo(x + 4, ly + 3.5 + y);
            ctx.moveTo(x + 4, ly + y);
            ctx.lineTo(x - 4, ly + 3.5 + y);
            ctx.stroke();
          }
          if (charTier === 3)
            facet(
              [
                [x - 3, 161.5 + y],
                [x + 3, 161.5 + y],
                [x + 3, 165 + y],
                [x - 3, 165 + y],
              ],
              T.gold,
              0.8
            );
        }
      } else if (charOutfit === 'venor') {
        const T = VENOR_TIERS[charTier] || VENOR_TIERS[1];
        facet(
          [
            [x - 11, 142 + y],
            [x + 11, 142 + y],
            [x + 8, 171 + y],
            [x - 7, 172 + y],
          ],
          T.pants,
          3
        );
        facet(
          [
            [x + 1, 143 + y],
            [x + 10, 143 + y],
            [x + 7, 170 + y],
            [x + 1, 171 + y],
          ],
          T.pantsShadow
        );
        const toe = x + sx * 4;
        facet(
          [
            [x - 10, 164 + y],
            [x + 9, 164 + y],
            [x + 8, 176 + y],
            [toe + 13, 182 + y],
            [toe + 11, 190 + y],
            [toe - 12, 190 + y],
            [toe - 14, 184 + y],
            [x - 8, 176 + y],
          ],
          T.boots,
          3.4
        );
        facet(
          [
            [x - 10, 164 + y],
            [x + 9, 164 + y],
            [x + 9, 171 + y],
            [x - 10, 171 + y],
          ],
          T.bootTrim,
          charTier >= 2 ? 1.5 : 0
        );
        if (charTier >= 2)
          facet(
            [
              [x + sign * 4 - 2.5, 166 + y],
              [x + sign * 4 + 2.5, 166 + y],
              [x + sign * 4 + 2.5, 170 + y],
              [x + sign * 4 - 2.5, 170 + y],
            ],
            T.gold,
            0.9
          );
        if (charTier === 3) {
          ctx.strokeStyle = T.gold;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 9, 165 + y);
          ctx.lineTo(x + 8, 165 + y);
          ctx.stroke();
        }
      } else if (outfit) {
        facet(
          [
            [x - 11, 143 + y],
            [x + 11, 143 + y],
            [x + 7, 172 + y],
            [x - 6, 173 + y],
          ],
          '#5d3529',
          3
        );
        const toe = x + sx * 4;
        facet(
          [
            [x - 10, 165 + y],
            [x + 9, 165 + y],
            [x + 8, 176 + y],
            [toe + 13, 182 + y],
            [toe + 11, 190 + y],
            [toe - 12, 190 + y],
            [toe - 14, 184 + y],
            [x - 8, 176 + y],
          ],
          outfit.boots,
          3.5
        );
        facet(
          [
            [x - 9, 166 + y],
            [x + 8, 166 + y],
            [x + 8, 171 + y],
            [x - 9, 171 + y],
          ],
          shade(outfit.boots, 1.43)
        );
      } else {
        box(x - 11, 142 + y, 22, 46, 7, '#392e2d');
        box(x - 12 + sx * 4, 172 + y, 24, 18, 6, '#211e23');
      }
      ctx.restore();
    }
    ctx.translate(0, lift + crouch * CROUCH_DROP);
    rotateFrom(64, 135, motion.lean);
    const headTransform = () => {
      rotateFrom(64, 84, motion?.head);
      ctx.translate(64, 86);
      const headScale = ((customHead ? 1 : 1.15) * design.head) / design.body;
      // Compress only the built-in east/west views, including hair and facial features.
      const profileWidth = !customHead && (j === 0 || j === 4) ? 0.8 : 1;
      ctx.scale(headScale * profileWidth, headScale);
      ctx.translate(-64, -86);
    };
    if (!back) {
      ctx.save();
      headTransform();
      rotateFrom(64, 32, motion?.follow);
      cached('tail' + id, () => {
        if (charOutfit === 'beatrice') beatriceVeilBack(charTier, false);
        layer(hv, 'backHair', () => {
          hair(HAIR_CROWN[view]);
          hair(style.behind?.[view]);
        });
      });
      ctx.restore();
    }
    cached('coat' + id, () => {
      layer(v, 'clothing', () => {
        if (charOutfit === 'beatrice') return beatriceClothes(o, i, w, sx, charTier);
        if (charOutfit === 'venor') return venorClothes(o, i, w, sx, animatedMantle ? 'tunic' : null, charTier);
        if (outfit) return classClothes(o, i, w, sx, animatedMantle ? 'tunic' : null);
        box(64 - w / 2, 78, w, 82, 14, c);
        box(66 - w / 2, 105, 9, 46, 4, shade(c, 0.78), false);
        if (i < 5) {
          const seam = 64 + sx * w * 0.36;
          box(seam - 2, 101, 4, 54, 1, shade(c, 0.58), false);
          for (const y of [110, 122]) box(seam - 3, y, 6, 6, 3, '#decb9e');
        } else {
          box(61 - sx * 12, 100, 6, 55, 2, shade(c, 0.7), false);
        }
        box(64 - w / 2 - 2, 131, w + 4, 12, 3, '#503429');
        if (i < 5) box(56 + sx * 20, 130, 16, 14, 2, '#b39b71');
        box(64 - w / 2 - 4, 84, w + 8, 19, 8, shade(c, 0.68));
        box(67 - w / 2, 88, w - 6, 5, 2, shade(c, 0.95), false);
        if (i < 5) box(58 + sx * w * 0.35, 90, 12, 12, 6, '#cfac77');
      });
      if (o.eq.body && !charOutfit && (o.eq.body !== outfit?.kit || v.art.armor))
        layer(v, 'armor', () => {
          const metal = IT[o.eq.body]?.color || '#86878a';
          if (outfit) {
            facet(
              [
                [64 - w * 0.34, 99],
                [64, 94],
                [64 + w * 0.34, 99],
                [64 + w * 0.25, 123],
                [64, 130],
                [64 - w * 0.25, 123],
              ],
              metal,
              3
            );
            facet(
              [
                [64, 101],
                [64 + w * 0.31, 100],
                [64 + w * 0.23, 122],
                [64, 128],
              ],
              shade(metal, 0.58)
            );
            return;
          }
          box(66 - w / 2, 93, w - 4, 37, 10, metal);
          box(71 - w / 2, 98, w - 14, 6, 3, shade(metal, 1.3), false);
          for (const sign of [-1, 1]) box(52 + sign * w * 0.46, 86, 24, 24, 8, metal);
        });
      layer(v, 'accessory', () => {});
    });
    if (animatedMantle && charOutfit !== 'beatrice') {
      ctx.save();
      rotateFrom(64, 85, motion.follow);
      cached('mantle' + id, () =>
        charOutfit === 'venor' ? venorClothes(o, i, w, sx, 'mantle', charTier) : classClothes(o, i, w, sx, 'mantle')
      );
      ctx.restore();
    }
    ctx.save();
    headTransform();
    cached('skin' + id, () =>
      layer(hv, 'head', () => {
        if (j === 0 || j === 4) return drawProfileHead(j === 0);
        const side = Math.cos(j * step);
        const chin = 64 + side * 13;
        const jaw = feminine(o) ? 15 : 18;
        const outline = new Path2D();
        outline.moveTo(42, 23);
        outline.lineTo(85, 23);
        outline.lineTo(95, 39);
        outline.lineTo(93, 56);
        // Round the cheeks and jaw into a short, distinct chin point.
        outline.bezierCurveTo(91, 64, chin + jaw, 73, chin, 78);
        outline.bezierCurveTo(chin - jaw, 73, 40, 66, 37, 58);
        outline.lineTo(33, 39);
        outline.closePath();

        ctx.fillStyle = '#efbc91';
        ctx.fill(outline);
        ctx.save();
        ctx.clip(outline);
        ctx.fillStyle = '#b87657';
        ctx.beginPath();
        ctx.moveTo(33, 39);
        ctx.lineTo(43, 45);
        ctx.bezierCurveTo(44, 63, chin - 17, 72, chin, 78);
        ctx.lineTo(29, 78);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f6d3aa';
        ctx.beginPath();
        ctx.moveTo(44, 29);
        ctx.lineTo(84, 29);
        ctx.lineTo(91, 41);
        ctx.lineTo(88, 56);
        ctx.bezierCurveTo(86, 64, chin + 12, 72, chin, 75);
        ctx.bezierCurveTo(chin - 13, 71, 47, 64, 45, 57);
        ctx.lineTo(41, 40);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.6;
        ctx.lineJoin = 'round';
        ctx.stroke(outline);
        const earSide = Math.cos(j * step);
        if (Math.abs(earSide) > 0.1) {
          ctx.save();
          ctx.translate(64 - earSide * 28, 56);
          ctx.rotate(-earSide * 0.28);
          box(-4, -6, 9, 13, 4, '#efbc91');
          ctx.restore();
        }
      })
    );
    face(o, j, -Math.sin(delta), t);
    if (back) {
      ctx.save();
      rotateFrom(64, 32, motion.follow);
      cached('rear-tail' + id, () => {
        if (charOutfit === 'beatrice') return beatriceVeilBack(charTier, true);
        layer(hv, 'backHair', () => hair(style.behind?.[view]));
      });
      ctx.restore();
    }
    cached('hair' + id, () => {
      layer(hv, 'frontHair', () => {
        if (!back) hair(hairSideLocks(hairId, view));
        hair(style.parts[view]);
        if (back && j !== 6 && !o.eq.head && !hv.art.head && charOutfit !== 'beatrice')
          box(57 + Math.cos(j * step) * 42, 52, 13, 16, 6, '#e3b994');
      });
    });
    if (!back && charOutfit === 'beatrice') cached('coif' + id, () => beatriceVeilCoif(charTier, j));
    ctx.restore();
    ctx.restore();
  }
  function offset(o, side, handZ, loose = false, stowed = false) {
    const [x, y] = stowed
      ? [0, 0]
      : design.views[states.get(o)?.body ?? spriteFacing(o.face, null, o.inspectAllViews)][
          side === 1 ? 'primary' : 'secondary'
        ];
    if (handZ == null) return [x * scale, y * scale];
    const pose = movementPose(o);
    const bodyScale = scale * design.body;
    // Move the grip with the torso pivot, then project the whole weapon from that grip.
    const armHeight = handZ - 57 * bodyScale;
    const sway = Math.sin(pose.lean) * armHeight;
    const lift = Math.sin((time + Math.max(0, party?.indexOf(o) ?? 0) * 0.76) * (mood(o) === 'winded' ? 10 : 3)) * 2;
    const swing = loose ? pose.step * side : 0;
    return [
      x * scale + sway + swing * 3,
      y * scale +
        (lift + crouchOf(o) * CROUCH_DROP) * bodyScale +
        armHeight * (1 - Math.cos(pose.lean)) -
        Math.abs(swing),
    ];
  }
  function hand(o, p, side) {
    flashing(o, p.x, p.y, 70, 100, 70, 100, () => drawHand(o, p, side));
  }
  function drawHand(o, p, side) {
    const v = design.views[states.get(o)?.body ?? spriteFacing(o.face, null, o.inspectAllViews)];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(side * scale, scale);
    ctx.translate(-64, -96);
    layer(v, 'hands', () => {
      const charOutfit = characterOutfitId(o);
      const vT = charOutfit === 'venor' ? VENOR_TIERS[characterOutfitTier(o)] || VENOR_TIERS[1] : null;
      const bT = charOutfit === 'beatrice' ? BEATRICE_TIERS[characterOutfitTier(o)] || BEATRICE_TIERS[1] : null;
      const glove = vT ? vT.glove : bT ? bT.glove : outfits[o.cid]?.glove || '#a8552d';
      const cuff = vT ? vT.gloveTrim : bT ? bT.gloveCuff : '#34211e';
      ctx.translate(64, 96);
      if (!feminine(o)) ctx.scale(1.13, 1.13);
      facet(
        [
          [-9, -9],
          [6, -9],
          [10, -4],
          [17, -2],
          [16, 4],
          [10, 5],
          [7, 12],
          [-6, 13],
          [-12, 7],
          [-12, -3],
        ],
        glove,
        3
      );
      facet(
        [
          [-11, 5],
          [-4, 7],
          [7, 5],
          [10, 1],
          [9, 7],
          [6, 11],
          [-6, 11],
        ],
        '#492619'
      );
      facet(
        [
          [-9, -11],
          [7, -11],
          [7, -6],
          [-10, -6],
        ],
        cuff,
        2
      );
      facet(
        [
          [-9, -4],
          [1, -5],
          [-4, 1],
          [-10, 2],
        ],
        shade(glove, 1.45)
      );
    });
    ctx.restore();
    if (o.markers) o.markers[side] = p;
  }
  function prepare(o) {
    const s = states.get(o) || { turn: 0, turnAt: time };
    const next = spriteFacing(o.face, s.body, o.inspectAllViews);
    if (s.body != null && next !== s.body) {
      const difference = ((next - s.body + 12) % 8) - 4;
      s.turn = clamp(difference, -1, 1);
      s.turnAt = time;
    }
    s.body = next;
    states.set(o, s);
  }
  return {
    body,
    hand,
    prepare,
    offset,
    weaponScale: () => 0.68 * design.body,
    scale,
    facing,
    spriteFacing,
    mood,
    directions,
    layers,
    expressions,
    key,
    load,
    empty,
    get design() {
      return design;
    },
    afterImages(redraw) {
      const pending = [...images.values()].filter(img => !img.complete);
      if (pending.length) Promise.allSettled(pending.map(img => img.decode())).then(redraw);
      return pending.length > 0;
    },
    invalidate: () => {
      cache.clear();
      images.clear();
    },
  };
})();

// Render into an isolated canvas using the same projection, hand passes and models as gameplay.
function characterCanvas(canvas, o, zoom, feet, t, armed) {
  const saved = { ctx, time, camSX, camSY };
  ctx = canvas.getContext('2d');
  ctx.save();
  try {
    time = t;
    camSX = VW / 2;
    camSY = VH / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, feet);
    ctx.scale(zoom, zoom);
    ctx.fillStyle = '#0006';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 5, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.translate(0, -bobOf(o));
    Dolls.prepare(o);
    if (armed && o.hp > 0) drawWeapon(o, 30 * ZS, 'back');
    Dolls.body(o, 30 * ZS);
    if (armed && o.hp > 0) drawWeapon(o, 30 * ZS, 'front');
  } finally {
    ctx.restore();
    ctx = saved.ctx;
    time = saved.time;
    camSX = saved.camSX;
    camSY = saved.camSY;
  }
}

function rangerMotionAt(t) {
  const beat = ((t % 7.5) + 7.5) % 7.5;
  const walkTime = beat - 1.5;
  const walking = walkTime >= 0 && walkTime < 2.7;
  const gait = walkTime * 2.3 * Math.PI * 2;
  const step = walking ? Math.sin(gait) : 0;
  const turn = clamp((beat - 4.2) / 0.56, 0, 1);
  const anticipation = Math.sin(turn * Math.PI);
  const recoilTime = beat - 5.9;
  const recoil = recoilTime >= 0 ? Math.exp(-10 * recoilTime) : 0;
  const aimed = clamp((beat - 4.85) / 0.64, 0, 1);
  return {
    face: (turn < 0.34 ? 0.61 : turn < 0.7 ? 0.26 : -0.19) * Math.PI,
    caption:
      beat < 1.5 ? 'Idle' : walking ? 'Walk' : beat < 4.85 ? 'Quick turn' : beat < 5.9 ? 'Aim' : 'Recoil and settle',
    bob: walking ? 2.2 * Math.abs(step) : 0,
    firedAt: recoilTime >= 0 ? t - recoilTime : -100,
    aim: aimed,
    pose: {
      step,
      lean: step * 0.11 + anticipation * 0.15 - recoil * 0.21,
      head: -step * 0.05 - anticipation * 0.12 + recoil * 0.08,
      follow:
        (walking ? Math.sin(gait - 0.8) * 0.13 : Math.sin(beat * 3) * 0.028) - anticipation * 0.25 + recoil * 0.16,
    },
  };
}

if (new URLSearchParams(location.search).has('characterPreview')) {
  const actor = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, false);
  Object.assign(window, {
    characterStudio: {
      dolls: Dolls,
      hair: HAIR_STYLES,
      colors: HAIR_COLORS,
      beards: BEARD_STYLES,
      mustaches: MUSTACHE_STYLES,
      eyes: EYE_STYLES,
      brows: BROW_STYLES,
      mouths: MOUTH_STYLES,
      blemishes: BLEMISH_STYLES,
      faceAccs: FACE_ACC_STYLES,
      draw(canvas, settings, t) {
        const { dir, action, expression, hair, color, beard, mustache, eyes, brows, mouth, blemish, acc1, acc2, acc3 } =
          settings;
        const demo = action === 'Ranger motion test' ? rangerMotionAt(t) : null;
        const { cid, primary, secondary, armor } = demo
          ? { cid: 'ranger', primary: 'musket', secondary: null, armor: null }
          : settings;
        const turntable = action === '360° turntable';
        const facingStart = ((dir - 1) * Math.PI) / 4;
        const face = demo?.face ?? facingStart + (turntable ? ((t % 3) / 3) * 2 * Math.PI : 0);
        const phase = t % 1;
        const walk = action === 'walk' || action === 'sprint';
        const bow = IT[primary]?.shape === 'bow';
        const dual = action === 'dual wield';
        const o = {
          ...actor,
          face,
          previewMotion: demo?.pose,
          inspectAllViews: !demo && !turntable,
          markers: {},
          cid,
          c: CL[cid],
          hair,
          hairColor: color,
          beard: beard || 'none',
          mustache: mustache || 'none',
          eyes: eyes || null,
          brows: brows || 'default',
          mouth: mouth || null,
          blemish: blemish || 'none',
          faceAcc: [acc1, acc2, acc3].filter(id => id && id !== 'none'),
          eq: { weapon: primary, secondary, body: armor, offhand: null },
          hand: action === 'holster' ? 'offhand' : 'weapon',
          dualWieldOn: dual,
          abilities: { dualWield: dual },
          expression: expression === 'auto' ? null : expression,
          hp: expression === 'death' ? 0 : 100,
          blocking: action === 'block',
          aimBlend: demo?.aim ?? (action === 'aim' ? 1 : 0),
          bowDrawing: bow && action === 'aim',
          bowDraw: phase * BOW_DRAW.fullDraw,
          reloads: action === 'reload' ? { [primary]: 1 } : {},
          firedAt: demo?.firedAt ?? (action === 'fire' ? t - phase : -1),
          bayonetFixed: action === 'bayonet',
          bayonetMeleeT: action === 'bayonet' ? 0.45 - phase : 0,
          atk: ['left', 'right', 'over', 'thrust'].includes(action)
            ? { dir: action, t: phase, wind: 0.4, strike: 0.3, rec: 0.3, face }
            : null,
          sprint: action === 'sprint',
          bobWalk: walk,
          leftStep: Math.floor(t) % 2,
          stride: phase * AUD.stepDistance,
          bob: demo?.bob ?? (walk ? Math.sin(phase * Math.PI) * 5 : 0),
        };
        const reach = Math.max(IT[primary]?.reach || 1, IT[secondary]?.reach || 0);
        const width = action === 'bayonet' ? 350 : Math.max(130, reach * 130 + 30);
        const zoom = demo
            ? Math.min(canvas.width / 162, canvas.height / 113)
            : settings.zoom === 'sheet'
              ? Math.min(canvas.width / 116, canvas.height / 105)
              : settings.zoom === 'detail'
                ? canvas.height / 105
                : settings.zoom === 'wide'
                  ? canvas.width / 370
                  : canvas.width / width,
          feet = canvas.height * 0.5 + zoom * 26;
        characterCanvas(canvas, o, zoom, feet, t, true);
        const points = {};
        for (const side of [1, -1]) {
          const p = o.markers[side];
          if (!p || (side === -1 && IT[primary]?.twoHanded && !dual)) continue;
          points[side === 1 ? 'primary' : 'secondary'] = [canvas.width / 2 + p.x * zoom, feet + (p.y - o.bob) * zoom];
        }
        return {
          points,
          scale: zoom * Dolls.scale,
          caption: turntable ? Dolls.directions[Dolls.spriteFacing(face, null)] : demo?.caption,
        };
      },
    },
  });
}
