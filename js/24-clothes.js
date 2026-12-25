// Class outfits for the party sprites, and the shape helpers every outfit uses (drawn by js/24-characters.js).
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
  engineer: {
    cloth: '#5f6f78',
    mantle: '#3f3a36',
    trim: '#c98f4f',
    boots: '#4b3a30',
    glove: '#7d5a3c',
    hem: 150,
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
  bard: {
    cloth: '#8a5fa3',
    mantle: '#472f5c',
    trim: '#e0c088',
    boots: '#5a3a35',
    glove: '#7a4a3c',
    hem: 152,
    kit: null,
  },
};

/** Whose clothes a body wears: its class's, or its subclass's where that has its own. */
const outfitOf = o => (o.subclass === 'carpenter' ? 'carpenter' : o.cid);

function classClothes(o, i, width, side, part = null) {
  const knight = o.cid === 'knight';
  const wears = outfitOf(o),
    outfit = outfits[wears];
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
    if (front && o.cid === 'bard') {
      // a sash from the shoulder, and a buckle on it
      facet(
        [
          [x + 17, 93],
          [x + 24, 97],
          [x - 13, 134],
          [x - 21, 128],
        ],
        trim,
        1.6
      );
      facet(
        [
          [x + 1, 110],
          [x + 7, 114],
          [x + 2, 120],
          [x - 4, 116],
        ],
        '#5a3a35',
        1
      );
    }
    if (wears === 'carpenter' || wears === 'engineer') {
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
    if (['barbarian', 'carpenter', 'engineer'].includes(wears)) {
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
