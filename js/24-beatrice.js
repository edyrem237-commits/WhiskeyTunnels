// Beatrice's three outfit tiers, veil and coif (drawn by js/24-characters.js).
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
  const side = Math.cos((j * Math.PI) / 4);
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
