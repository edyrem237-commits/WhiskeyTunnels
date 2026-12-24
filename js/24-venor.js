// Venor's three outfit tiers (drawn by js/24-characters.js).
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
