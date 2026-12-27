// Class outfits (5 visual tiers each) for the party sprites, and the shape helpers every outfit uses (drawn by js/24-characters.js).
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

// Base (Tier 1) tunic, mantle and equipment palettes plus starting clothing item IDs for the nine outfit ladders.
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
    kit: 'ranger_travel_tunic',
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
    kit: 'barb_hide_tunic',
  },
  engineer: {
    cloth: '#5f6f78',
    mantle: '#3f3a36',
    trim: '#c98f4f',
    boots: '#4b3a30',
    glove: '#7d5a3c',
    hem: 150,
    kit: 'eng_work_coat',
  },
  carpenter: {
    cloth: '#967444',
    mantle: '#505b43',
    trim: '#c5a16c',
    boots: '#63432b',
    glove: '#765739',
    hem: 150,
    kit: 'carp_apron',
  },
  bard: {
    cloth: '#8a5fa3',
    mantle: '#472f5c',
    trim: '#e0c088',
    boots: '#5a3a35',
    glove: '#7a4a3c',
    hem: 152,
    kit: 'bard_tunic',
  },
  bowman: {
    cloth: '#784844',
    mantle: '#46312e',
    trim: '#d8bc7c',
    boots: '#58443d',
    glove: '#6e5246',
    hem: 155,
    kit: 'bowman_brigandine',
  },
  nun: {
    cloth: '#464d63',
    mantle: '#2a3044',
    trim: '#f2efe6',
    boots: '#323647',
    glove: '#444b60',
    hem: 173,
    kit: 'nun_habit',
  },
  musketeer: {
    cloth: '#445466',
    mantle: '#2c3545',
    trim: '#d8b66c',
    boots: '#3d312c',
    glove: '#5c4334',
    hem: 162,
    kit: 'musketeer_coat',
  },
  mage_musketeer: {
    cloth: '#584a82',
    mantle: '#2c254d',
    trim: '#8fe2f2',
    boots: '#363054',
    glove: '#4b4470',
    hem: 162,
    kit: 'runegun_coat',
  },
  glyph_engineer: {
    cloth: '#5d587a',
    mantle: '#353147',
    trim: '#8cd4f0',
    boots: '#3d3847',
    glove: '#564d66',
    hem: 153,
    kit: 'glyph_eng_coat',
  },
};

// Five visual tiers per outfit ladder (items at tier 1, 3, 5, 7, 9 map to visual tiers 1..5).
const OUTFIT_TIERS = {
  knight: [
    {
      cloth: '#9b403a',
      mantle: '#6d3031',
      trim: '#dbbb7a',
      boots: '#68747d',
      glove: '#73808a',
      cuff: '#34211e',
      metal: '#a1a9af',
      accent: '#49525e',
      hem: 155,
    },
    {
      cloth: '#8c3b36',
      mantle: '#5e282d',
      trim: '#d8c28a',
      boots: '#5f6b75',
      glove: '#6e7b86',
      cuff: '#5a4332',
      metal: '#929ca6',
      accent: '#404854',
      hem: 157,
    },
    {
      cloth: '#6e3a42',
      mantle: '#422933',
      trim: '#e0c47a',
      boots: '#56626e',
      glove: '#6d7a88',
      cuff: '#7c6236',
      metal: '#b4bcc4',
      accent: '#353d4a',
      hem: 159,
    },
    {
      cloth: '#455168',
      mantle: '#7a252d',
      trim: '#ecc86a',
      boots: '#485466',
      glove: '#5e6d80',
      cuff: '#c9a14d',
      metal: '#c9d1da',
      accent: '#2c3442',
      hem: 162,
    },
    {
      cloth: '#425e78',
      mantle: '#2a3954',
      trim: '#f4df9a',
      boots: '#6e8ea8',
      glove: '#85a7c0',
      cuff: '#e5cc82',
      metal: '#d7e6f0',
      accent: '#263a52',
      hem: 164,
    },
  ],
  ranger: [
    {
      cloth: '#efcc91',
      mantle: '#375957',
      trim: '#e0bc77',
      boots: '#85462c',
      glove: '#a8552d',
      cuff: '#34211e',
      metal: '#78624a',
      accent: '#5a442d',
      hem: 155,
    },
    {
      cloth: '#c9a56b',
      mantle: '#2e4e44',
      trim: '#d8b56e',
      boots: '#6d3a24',
      glove: '#854b2c',
      cuff: '#4d3726',
      metal: '#88725a',
      accent: '#4b3624',
      hem: 157,
    },
    {
      cloth: '#9d8556',
      mantle: '#264538',
      trim: '#d6bc78',
      boots: '#5a3222',
      glove: '#6e452e',
      cuff: '#695334',
      metal: '#9ca3a8',
      accent: '#3a2c20',
      hem: 160,
    },
    {
      cloth: '#4d6b5e',
      mantle: '#1f3b32',
      trim: '#e6c46c',
      boots: '#443025',
      glove: '#543c2e',
      cuff: '#b59246',
      metal: '#8ea39e',
      accent: '#263932',
      hem: 162,
    },
    {
      cloth: '#4e7573',
      mantle: '#1e353d',
      trim: '#b8e0e6',
      boots: '#3f5a60',
      glove: '#5d8187',
      cuff: '#cde8ec',
      metal: '#cfe5e8',
      accent: '#203b42',
      hem: 165,
    },
  ],
  mage: [
    {
      cloth: '#4f79a8',
      mantle: '#254269',
      trim: '#b5d1d5',
      boots: '#343b59',
      glove: '#445677',
      cuff: '#34211e',
      metal: '#8daec4',
      accent: '#1e3150',
      hem: 172,
    },
    {
      cloth: '#3d6a9e',
      mantle: '#1f375e',
      trim: '#c4dce3',
      boots: '#2e3654',
      glove: '#3b4e73',
      cuff: '#5a7696',
      metal: '#a3c0d4',
      accent: '#182b47',
      hem: 173,
    },
    {
      cloth: '#35538a',
      mantle: '#1c2f59',
      trim: '#d8e4f0',
      boots: '#293052',
      glove: '#374870',
      cuff: '#b8c8dc',
      metal: '#c6d5e6',
      accent: '#152242',
      hem: 174,
    },
    {
      cloth: '#2d4078',
      mantle: '#422962',
      trim: '#edd078',
      boots: '#26294a',
      glove: '#3a3b68',
      cuff: '#d4b358',
      metal: '#e2c56e',
      accent: '#1d2448',
      hem: 175,
    },
    {
      cloth: '#3b649c',
      mantle: '#1c2e54',
      trim: '#d8f1f8',
      boots: '#385478',
      glove: '#5d85b0',
      cuff: '#bce6f2',
      metal: '#c8ecf6',
      accent: '#1a2d4d',
      hem: 176,
    },
  ],
  cleric: [
    {
      cloth: '#e5d1a4',
      mantle: '#b29b61',
      trim: '#f4dfac',
      boots: '#594a38',
      glove: '#ac8955',
      cuff: '#34211e',
      metal: '#c9a65a',
      accent: '#896729',
      hem: 169,
    },
    {
      cloth: '#dec691',
      mantle: '#9f874f',
      trim: '#f0d797',
      boots: '#524130',
      glove: '#9b7847',
      cuff: '#6f552d',
      metal: '#c9a65a',
      accent: '#7b5c22',
      hem: 170,
    },
    {
      cloth: '#d6ba7d',
      mantle: '#8d7540',
      trim: '#f7e5ad',
      boots: '#4f463a',
      glove: '#8e7c58',
      cuff: '#b5924a',
      metal: '#b4bcc2',
      accent: '#6d5220',
      hem: 172,
    },
    {
      cloth: '#e8d29c',
      mantle: '#6e5830',
      trim: '#fae48c',
      boots: '#4a3d2e',
      glove: '#a88c52',
      cuff: '#e0ba58',
      metal: '#f0cf70',
      accent: '#5a3e1c',
      hem: 174,
    },
    {
      cloth: '#f0e3bf',
      mantle: '#4a6882',
      trim: '#fff1b8',
      boots: '#5d6b78',
      glove: '#8ca0b0',
      cuff: '#e8d58a',
      metal: '#d7e6f0',
      accent: '#365066',
      hem: 176,
    },
  ],
  darkpriest: [
    {
      cloth: '#713b51',
      mantle: '#362538',
      trim: '#ca9899',
      boots: '#362434',
      glove: '#613747',
      cuff: '#34211e',
      metal: '#6a5b6e',
      accent: '#251c2d',
      hem: 174,
    },
    {
      cloth: '#613046',
      mantle: '#2e1d30',
      trim: '#b88b94',
      boots: '#2e1f2d',
      glove: '#522c3c',
      cuff: '#4a3646',
      metal: '#7a6c80',
      accent: '#1e1526',
      hem: 175,
    },
    {
      cloth: '#52253a',
      mantle: '#26172a',
      trim: '#c9b4bc',
      boots: '#281b28',
      glove: '#472536',
      cuff: '#7c7486',
      metal: '#9da1ad',
      accent: '#1a1122',
      hem: 175,
    },
    {
      cloth: '#6e2339',
      mantle: '#28121f',
      trim: '#e0a4a4',
      boots: '#251722',
      glove: '#542030',
      cuff: '#c96f73',
      metal: '#b84f56',
      accent: '#180d18',
      hem: 176,
    },
    {
      cloth: '#422238',
      mantle: '#1c1026',
      trim: '#e8d2e2',
      boots: '#332944',
      glove: '#5b4b70',
      cuff: '#cfc1df',
      metal: '#cbd8e8',
      accent: '#150c1f',
      hem: 176,
    },
  ],
  barbarian: [
    {
      cloth: '#a66b3d',
      mantle: '#674939',
      trim: '#d5a069',
      boots: '#7e482d',
      glove: '#934d2d',
      cuff: '#34211e',
      metal: '#8c7a6b',
      accent: '#442a21',
      hem: 147,
    },
    {
      cloth: '#915730',
      mantle: '#5a4337',
      trim: '#d8b282',
      boots: '#6e3d26',
      glove: '#804428',
      cuff: '#593d2b',
      metal: '#8d8b8a',
      accent: '#3d251d',
      hem: 149,
    },
    {
      cloth: '#7d4528',
      mantle: '#4d3a30',
      trim: '#c9b392',
      boots: '#5c3321',
      glove: '#6e3b24',
      cuff: '#7c746e',
      metal: '#a4abb0',
      accent: '#321e17',
      hem: 151,
    },
    {
      cloth: '#6b3d2b',
      mantle: '#3d2e28',
      trim: '#e0b868',
      boots: '#473630',
      glove: '#5a443c',
      cuff: '#b58d46',
      metal: '#bfc6cc',
      accent: '#281a15',
      hem: 154,
    },
    {
      cloth: '#5f463d',
      mantle: '#2e3844',
      trim: '#dce8f0',
      boots: '#526878',
      glove: '#6f8596',
      cuff: '#d4e4ee',
      metal: '#d7e6f0',
      accent: '#242c36',
      hem: 156,
    },
  ],
  engineer: [
    {
      cloth: '#5f6f78',
      mantle: '#3f3a36',
      trim: '#c98f4f',
      boots: '#4b3a30',
      glove: '#7d5a3c',
      cuff: '#34211e',
      metal: '#8f99a1',
      accent: '#664633',
      hem: 150,
    },
    {
      cloth: '#55646e',
      mantle: '#36312d',
      trim: '#d19854',
      boots: '#443329',
      glove: '#6f4e34',
      cuff: '#5e442c',
      metal: '#95a0a8',
      accent: '#5a3d2b',
      hem: 152,
    },
    {
      cloth: '#4c5c69',
      mantle: '#2d2b2b',
      trim: '#dba85c',
      boots: '#3d3530',
      glove: '#615044',
      cuff: '#8a6b3c',
      metal: '#aeb6be',
      accent: '#4a4340',
      hem: 154,
    },
    {
      cloth: '#585c66',
      mantle: '#3b3024',
      trim: '#edc062',
      boots: '#42382c',
      glove: '#6b5a42',
      cuff: '#cfa042',
      metal: '#c9a65a',
      accent: '#3d3222',
      hem: 157,
    },
    {
      cloth: '#5a7382',
      mantle: '#2d3b46',
      trim: '#f0dc98',
      boots: '#556e7d',
      glove: '#7691a0',
      cuff: '#dce8f0',
      metal: '#d4e4ee',
      accent: '#2e3c47',
      hem: 159,
    },
  ],
  carpenter: [
    {
      cloth: '#967444',
      mantle: '#505b43',
      trim: '#c5a16c',
      boots: '#63432b',
      glove: '#765739',
      cuff: '#34211e',
      metal: '#8c8378',
      accent: '#664633',
      hem: 150,
    },
    {
      cloth: '#856539',
      mantle: '#465239',
      trim: '#cfa86b',
      boots: '#573923',
      glove: '#6a4d32',
      cuff: '#4e3c28',
      metal: '#96989b',
      accent: '#583b28',
      hem: 152,
    },
    {
      cloth: '#705636',
      mantle: '#3d4a33',
      trim: '#d6b67a',
      boots: '#4d3525',
      glove: '#5e4c3a',
      cuff: '#7c766e',
      metal: '#aeb6be',
      accent: '#473424',
      hem: 154,
    },
    {
      cloth: '#5f523a',
      mantle: '#35422f',
      trim: '#e6bf66',
      boots: '#403326',
      glove: '#594b38',
      cuff: '#c49d46',
      metal: '#c2c8ce',
      accent: '#3a3022',
      hem: 157,
    },
    {
      cloth: '#686b56',
      mantle: '#324a42',
      trim: '#e8e0b8',
      boots: '#556862',
      glove: '#728a82',
      cuff: '#dce8e0',
      metal: '#d4e4ee',
      accent: '#2c3d37',
      hem: 159,
    },
  ],
  bard: [
    {
      cloth: '#8a5fa3',
      mantle: '#472f5c',
      trim: '#e0c088',
      boots: '#5a3a35',
      glove: '#7a4a3c',
      cuff: '#34211e',
      metal: '#d4b470',
      accent: '#5a3a35',
      hem: 152,
    },
    {
      cloth: '#764b91',
      mantle: '#3c2552',
      trim: '#e5c686',
      boots: '#4e322e',
      glove: '#6b4036',
      cuff: '#5a3b48',
      metal: '#dbbc74',
      accent: '#4a2e38',
      hem: 154,
    },
    {
      cloth: '#613a7d',
      mantle: '#331d4a',
      trim: '#edd080',
      boots: '#442b2d',
      glove: '#5c363e',
      cuff: '#c49d52',
      metal: '#e6c56e',
      accent: '#3c2434',
      hem: 157,
    },
    {
      cloth: '#543478',
      mantle: '#6e2544',
      trim: '#f4d97c',
      boots: '#3d2834',
      glove: '#593448',
      cuff: '#e5bf5c',
      metal: '#f2d474',
      accent: '#311e33',
      hem: 160,
    },
    {
      cloth: '#5b5498',
      mantle: '#2a2c5a',
      trim: '#e8f0ff',
      boots: '#4d5c82',
      glove: '#7382ab',
      cuff: '#d8e2fa',
      metal: '#dce8fa',
      accent: '#23284d',
      hem: 163,
    },
  ],
  bowman: [
    {
      cloth: '#784844',
      mantle: '#46312e',
      trim: '#d8bc7c',
      boots: '#58443d',
      glove: '#6e5246',
      cuff: '#34211e',
      metal: '#8c949c',
      accent: '#4a2e2c',
      hem: 155,
    },
    {
      cloth: '#684446',
      mantle: '#3d2c2b',
      trim: '#dfc382',
      boots: '#503d38',
      glove: '#644a42',
      cuff: '#574036',
      metal: '#97a0a8',
      accent: '#422c2e',
      hem: 157,
    },
    {
      cloth: '#55444e',
      mantle: '#342a33',
      trim: '#e6c87c',
      boots: '#48404a',
      glove: '#5c525e',
      cuff: '#7c623a',
      metal: '#b0b8c0',
      accent: '#362c34',
      hem: 159,
    },
    {
      cloth: '#434c60',
      mantle: '#5e2c30',
      trim: '#f0ca6a',
      boots: '#3f4758',
      glove: '#545e72',
      cuff: '#c9a14d',
      metal: '#c4cdd6',
      accent: '#283040',
      hem: 161,
    },
    {
      cloth: '#4e6c84',
      mantle: '#26384d',
      trim: '#f4e4a2',
      boots: '#5d7c94',
      glove: '#7896ae',
      cuff: '#e5cf84',
      metal: '#d7e6f0',
      accent: '#243548',
      hem: 163,
    },
  ],
  nun: [
    {
      cloth: '#464d63',
      mantle: '#2a3044',
      trim: '#f2efe6',
      boots: '#323647',
      glove: '#444b60',
      cuff: '#f2efe6',
      metal: '#c8cdd6',
      accent: '#2b3042',
      hem: 173,
    },
    {
      cloth: '#3d465e',
      mantle: '#242a3e',
      trim: '#f5f2e9',
      boots: '#2c3042',
      glove: '#3b4258',
      cuff: '#dcd8cc',
      metal: '#d0d5de',
      accent: '#24293b',
      hem: 174,
    },
    {
      cloth: '#333f5a',
      mantle: '#1e263b',
      trim: '#f7f4ec',
      boots: '#272c40',
      glove: '#343e56',
      cuff: '#c9d4e0',
      metal: '#d4e0ec',
      accent: '#1f2538',
      hem: 175,
    },
    {
      cloth: '#2d3552',
      mantle: '#3e2d52',
      trim: '#f2d478',
      boots: '#24293d',
      glove: '#363b5a',
      cuff: '#e0bc5c',
      metal: '#e8c86a',
      accent: '#1c2136',
      hem: 175,
    },
    {
      cloth: '#3b5278',
      mantle: '#22324d',
      trim: '#fff4c8',
      boots: '#486082',
      glove: '#6580a6',
      cuff: '#f2e09c',
      metal: '#dce8f6',
      accent: '#1d2b44',
      hem: 176,
    },
  ],
  musketeer: [
    {
      cloth: '#445466',
      mantle: '#2c3545',
      trim: '#d8b66c',
      boots: '#3d312c',
      glove: '#5c4334',
      cuff: '#34211e',
      metal: '#8c949c',
      accent: '#3d2f29',
      hem: 162,
    },
    {
      cloth: '#3c4b62',
      mantle: '#252e40',
      trim: '#dfc072',
      boots: '#362c28',
      glove: '#543e30',
      cuff: '#5a4430',
      metal: '#9aa2ab',
      accent: '#4a3529',
      hem: 163,
    },
    {
      cloth: '#6e2e36',
      mantle: '#2a2a38',
      trim: '#e6c674',
      boots: '#2e272a',
      glove: '#473838',
      cuff: '#c49d4a',
      metal: '#b4bcc4',
      accent: '#2c1f24',
      hem: 165,
    },
    {
      cloth: '#2d3950',
      mantle: '#61252e',
      trim: '#f2cf6c',
      boots: '#282c38',
      glove: '#3e4456',
      cuff: '#ddb450',
      metal: '#cbd2da',
      accent: '#1d2436',
      hem: 166,
    },
    {
      cloth: '#405e7a',
      mantle: '#223044',
      trim: '#f6e49e',
      boots: '#4e6882',
      glove: '#6a86a0',
      cuff: '#e5cc80',
      metal: '#d7e6f0',
      accent: '#1f2e40',
      hem: 168,
    },
  ],
  mage_musketeer: [
    {
      cloth: '#584a82',
      mantle: '#2c254d',
      trim: '#8fe2f2',
      boots: '#363054',
      glove: '#4b4470',
      cuff: '#34211e',
      metal: '#8baac4',
      accent: '#241c42',
      hem: 162,
    },
    {
      cloth: '#4b3e78',
      mantle: '#251e45',
      trim: '#9ce8f5',
      boots: '#30294d',
      glove: '#443c6b',
      cuff: '#5c668f',
      metal: '#9cbcd6',
      accent: '#1e183a',
      hem: 164,
    },
    {
      cloth: '#3f326e',
      mantle: '#1f1840',
      trim: '#b4f0fa',
      boots: '#2a2346',
      glove: '#3c3464',
      cuff: '#7fa8c4',
      metal: '#b8d4e8',
      accent: '#1a1434',
      hem: 165,
    },
    {
      cloth: '#38295e',
      mantle: '#4d2858',
      trim: '#f0d47c',
      boots: '#262040',
      glove: '#3d305c',
      cuff: '#d9b558',
      metal: '#e2c56e',
      accent: '#1d1634',
      hem: 167,
    },
    {
      cloth: '#45548c',
      mantle: '#1c244a',
      trim: '#d4f6ff',
      boots: '#485a8a',
      glove: '#667ab0',
      cuff: '#b2e8f8',
      metal: '#d4efff',
      accent: '#1a2346',
      hem: 169,
    },
  ],
  glyph_engineer: [
    {
      cloth: '#5d587a',
      mantle: '#353147',
      trim: '#8cd4f0',
      boots: '#3d3847',
      glove: '#564d66',
      cuff: '#34211e',
      metal: '#939ba8',
      accent: '#2e293d',
      hem: 153,
    },
    {
      cloth: '#504a70',
      mantle: '#2e2940',
      trim: '#9cdcf5',
      boots: '#363040',
      glove: '#4e4560',
      cuff: '#5d5875',
      metal: '#a3acb8',
      accent: '#282336',
      hem: 155,
    },
    {
      cloth: '#433d66',
      mantle: '#252138',
      trim: '#b2e8fa',
      boots: '#2f293c',
      glove: '#463f5a',
      cuff: '#7fa6bd',
      metal: '#b5c2d1',
      accent: '#221d32',
      hem: 157,
    },
    {
      cloth: '#483a5e',
      mantle: '#382942',
      trim: '#f0cc6c',
      boots: '#332b3e',
      glove: '#504462',
      cuff: '#d6ae4c',
      metal: '#d4b464',
      accent: '#261e34',
      hem: 159,
    },
    {
      cloth: '#4c5f8a',
      mantle: '#222d48',
      trim: '#d8f4ff',
      boots: '#4b5f85',
      glove: '#6b81a8',
      cuff: '#b8e6fa',
      metal: '#d4e8f8',
      accent: '#1f2842',
      hem: 161,
    },
  ],
};

/** The equipped armor item object (only when it is `type: 'armor'`), else null. */
function equippedClothing(o) {
  const id = o && o.eq && o.eq.body;
  const it = id && typeof IT !== 'undefined' ? IT[id] : null;
  return it && it.type === 'armor' ? it : null;
}

/** Whose clothes a body wears: the equipped clothing's armorClass (cross-class), else subclass/class default. */
const outfitOf = o => {
  const it = equippedClothing(o);
  if (it && it.armorClass && outfits[it.armorClass]) return it.armorClass;
  return o.subclass && outfits[o.subclass] ? o.subclass : o.cid;
};

/** Visual tier 1..5 for a body's equipped clothing (maps item tiers 1, 3, 5, 7, 9 → 1..5). */
function outfitTierOf(o) {
  const it = equippedClothing(o);
  if (it && it.tier) return clamp(Math.ceil(it.tier / 2), 1, 5);
  return 1;
}

/** Resolved palette object for an outfit ladder and visual tier 1..5. */
function outfitPalette(wears, tier = 1) {
  const list = OUTFIT_TIERS[wears];
  if (list) return list[clamp(Math.floor(tier || 1), 1, list.length) - 1];
  const base = outfits[wears] || outfits.knight;
  return { ...base, cuff: '#34211e', metal: '#a1a9af', accent: '#49525e' };
}

function classClothes(o, i, width, side, part = null) {
  const wears = outfitOf(o);
  const tier = outfitTierOf(o);
  const pal = outfitPalette(wears, tier);
  const knight = wears === 'knight';
  const shoulder =
    width * (feminine(o) ? 0.51 : 0.64) * (wears === 'barbarian' ? 1.13 : 1) + (tier >= 4 ? (tier === 5 ? 5 : 3) : 0);
  const hemY = pal.hem;
  const waist = width * (feminine(o) ? 0.23 : 0.31);
  const hem = width * (feminine(o) ? 0.53 : 0.43) + (tier >= 4 ? (tier === 5 ? 4 : 2) : 0);
  const x = 64 + side * 5;
  const front = i < 5;
  const { cloth, mantle: cape, trim, metal, accent } = pal;
  const clothShadow = shade(cloth, 0.58);
  const capeShadow = shade(cape, 0.51);
  const capeLine = tier >= 4 ? shade(trim, 0.72) : capeShadow;

  if (part !== 'mantle') {
    // Main tunic/coat/robe silhouette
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

    // Tier 2+: hem trim band along the lower skirt/coat edge
    if (tier >= 2) {
      facet(
        [
          [x - hem + 1, hemY - 6],
          [x, hemY - 4],
          [x + hem - 1, hemY - 6],
          [x + hem, hemY],
          [x + 6, hemY + 6],
          [x, hemY],
          [x - 5, hemY + 6],
          [x - hem, hemY],
        ],
        tier >= 4 ? trim : shade(trim, 0.78),
        tier >= 4 ? 1.1 : 0
      );
    }
    // Tier 5: secondary metallic specular hem stripe
    if (tier === 5) {
      facet(
        [
          [x - hem + 2, hemY - 12],
          [x, hemY - 10],
          [x + hem - 2, hemY - 12],
          [x + hem - 1, hemY - 8],
          [x, hemY - 6],
          [x - hem + 1, hemY - 8],
        ],
        metal,
        0.9
      );
    }

    if (knight) {
      // Cuirass plate
      facet(
        [
          [64 - shoulder + 3, 98],
          [50, 89],
          [79, 89],
          [64 + shoulder - 3, 98],
          [x + waist, 127],
          [x - waist, 127],
        ],
        metal,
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
        accent
      );
      // Tier 2+: gorget collar plate
      if (tier >= 2) {
        facet(
          [
            [50, 88],
            [78, 88],
            [73, 97],
            [55, 97],
          ],
          tier >= 4 ? shade(metal, 1.15) : metal,
          1.8
        );
      }
      // Tier 3+: faulds / segmented waist plates over the skirt
      if (tier >= 3) {
        for (const r of [0, 1]) {
          const y0 = 135 + r * 8;
          facet(
            [
              [x - waist - r * 2, y0],
              [x + waist + r * 2, y0],
              [x + waist + r * 2 + 2, y0 + 7],
              [x - waist - r * 2 - 2, y0 + 7],
            ],
            r % 2 ? shade(metal, 0.8) : metal,
            1.6
          );
        }
      }
      // Tier 4+: gilded breastplate border & central ridge
      if (tier >= 4 && front) {
        facet(
          [
            [x - 3, 96],
            [x + 3, 96],
            [x + 2, 125],
            [x - 2, 125],
          ],
          trim,
          1
        );
        // Side tassets
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * (waist - 1), 137],
              [x + sign * (waist + 7), 139],
              [x + sign * (waist + 9), 153],
              [x + sign * (waist - 1), 151],
            ],
            tier === 5 ? shade(metal, 1.12) : metal,
            1.8
          );
          if (tier === 5) {
            facet(
              [
                [x + sign * (waist + 1), 141],
                [x + sign * (waist + 6), 142],
                [x + sign * (waist + 7), 149],
                [x + sign * (waist + 1), 148],
              ],
              trim,
              0.8
            );
          }
        }
      }
      // Chest emblem
      facet(
        [
          [x - (tier >= 4 ? 6 : 4), 101],
          [x + 1, tier >= 5 ? 95 : 98],
          [x + (tier >= 4 ? 7 : 5), 102],
          [x + (tier >= 4 ? 4 : 3), 114],
          [x - 1, tier >= 5 ? 120 : 117],
          [x - (tier >= 4 ? 6 : 5), 113],
        ],
        trim,
        1.4
      );
      if (tier === 5 && front) {
        facet(
          [
            [x - 2, 102],
            [x + 1, 99],
            [x + 3, 103],
            [x + 1, 113],
            [x - 2, 109],
          ],
          '#e8f8ff'
        );
      }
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
      // Tier 2+: vertical front seam trim on non-knight outfits
      if (tier >= 2 && front) {
        facet(
          [
            [x - 2.5, 96],
            [x + 2.5, 96],
            [x + 3.5, hemY - 2],
            [x - 3.5, hemY - 2],
          ],
          shade(trim, 0.85),
          tier >= 4 ? 0.9 : 0
        );
      }
    }

    // Waist belt
    facet(
      [
        [x - waist - 2, 128],
        [x + waist + 2, 128],
        [x + waist, 138],
        [x - waist, 138],
      ],
      tier >= 5 ? accent : tier >= 4 ? '#3d2820' : '#784026',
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
        tier >= 4 ? trim : '#dbc077',
        1.8
      );
      facet(
        [
          [x - 2, 131],
          [x + 3, 131],
          [x + 3, 135],
          [x - 2, 135],
        ],
        tier === 5 ? metal : '#522c24'
      );
      // Tier 3+: side belt studs/plates
      if (tier >= 3) {
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * (waist * 0.55) - 2, 131],
              [x + sign * (waist * 0.55) + 2, 131],
              [x + sign * (waist * 0.55) + 2, 135],
              [x + sign * (waist * 0.55) - 2, 135],
            ],
            tier >= 4 ? trim : metal,
            0.7
          );
        }
      }
    }

    // Class-specific front chest & coat details
    if (front && wears === 'mage') {
      // Split sleeve-length coat with a pointed fastening; expands into layered arcane panels & sigil by T3-T5.
      facet(
        [
          [x - (tier >= 3 ? 8 : 5), 98],
          [x, 104],
          [x + (tier >= 3 ? 8 : 5), 98],
          [x + (tier >= 3 ? 5 : 3), 118],
          [x, tier >= 4 ? 127 : 124],
          [x - (tier >= 3 ? 5 : 3), 118],
        ],
        trim,
        1.3
      );
      if (tier >= 3) {
        facet(
          [
            [x - 4, 104],
            [x, 98],
            [x + 4, 104],
            [x, 112],
          ],
          tier === 5 ? '#e4f8ff' : accent,
          1
        );
      }
      if (tier >= 4) {
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * 8, 140],
              [x + sign * 15, 140],
              [x + sign * 19, hemY - 6],
              [x + sign * 10, hemY - 6],
            ],
            accent,
            1.2
          );
          facet(
            [
              [x + sign * 11, 144],
              [x + sign * 14, 144],
              [x + sign * 16, hemY - 12],
              [x + sign * 12, hemY - 12],
            ],
            trim
          );
        }
      }
    }
    if (front && wears === 'cleric') {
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
        accent,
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
      if (tier >= 3) {
        // Crossed sash border and longer stole ends
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * 5, 140],
              [x + sign * 12, 140],
              [x + sign * 14, hemY - 4],
              [x + sign * 6, hemY - 4],
            ],
            tier >= 4 ? trim : shade(trim, 0.88),
            1.2
          );
        }
      }
      if (tier >= 4) {
        facet(
          [
            [x - 1.5, 99],
            [x + 1.5, 99],
            [x + 1.5, 121],
            [x - 1.5, 121],
          ],
          trim,
          0.8
        );
        facet(
          [
            [x - 7, 106],
            [x + 7, 106],
            [x + 7, 109],
            [x - 7, 109],
          ],
          trim,
          0.8
        );
      }
    }
    if (front && wears === 'darkpriest') {
      facet(
        [
          [x - 13, 98],
          [x, 108],
          [x + 13, 98],
          [x + 8, 118],
          [x, 125],
          [x - 8, 118],
        ],
        accent,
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
      if (tier >= 3) {
        // Twin dark stole panels flanking front
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * 8, 138],
              [x + sign * 15, 138],
              [x + sign * 18, hemY - 5],
              [x + sign * 9, hemY - 5],
            ],
            metal,
            1.2
          );
        }
      }
      if (tier >= 4) {
        // Chest clasp diamond and inner trim chevron
        facet(
          [
            [x - 11, 101],
            [x, 112],
            [x + 11, 101],
            [x + 12, 105],
            [x, 117],
            [x - 12, 105],
          ],
          trim,
          0.9
        );
      }
    }
    if (front && wears === 'barbarian') {
      facet(
        [
          [x - 25, 94],
          [x - 16, 92],
          [x + 21, 126],
          [x + 12, 132],
          [x - 5, 116],
        ],
        accent,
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
      // Tier 3+: second crossed strap + chest metal plate
      if (tier >= 3) {
        facet(
          [
            [x + 24, 94],
            [x + 15, 92],
            [x - 20, 126],
            [x - 11, 132],
            [x + 6, 116],
          ],
          accent,
          1.8
        );
        facet(
          [
            [x - 8, 104],
            [x + 8, 104],
            [x + 6, 116],
            [x - 6, 116],
          ],
          metal,
          1.6
        );
      }
      if (tier >= 4) {
        // Studded war plates across waist/thighs
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * 8, 136],
              [x + sign * 18, 136],
              [x + sign * 19, 148],
              [x + sign * 9, 148],
            ],
            tier === 5 ? metal : shade(metal, 0.85),
            1.6
          );
        }
      }
    }
    if (front && wears === 'ranger') {
      // Tier 2+: diagonal leather strap / bandolier
      if (tier >= 2) {
        facet(
          [
            [x - 20, 94],
            [x - 13, 92],
            [x + 16, 128],
            [x + 9, 131],
          ],
          accent,
          1.6
        );
        for (const k of [0, 1, 2]) {
          const px = x - 11 + k * 9,
            py = 103 + k * 9;
          facet(
            [
              [px - 2, py - 2],
              [px + 3, py - 2],
              [px + 3, py + 3],
              [px - 2, py + 3],
            ],
            tier >= 4 ? trim : metal,
            0.7
          );
        }
      }
      // Tier 3+: layered chest vest / brigandine flap
      if (tier >= 3) {
        facet(
          [
            [x - 14, 98],
            [x + 14, 98],
            [x + 11, 124],
            [x, 129],
            [x - 11, 124],
          ],
          tier >= 4 ? shade(cape, 1.1) : shade(cloth, 0.72),
          1.8
        );
        if (tier >= 4) {
          facet(
            [
              [x - 4, 102],
              [x + 4, 102],
              [x + 3, 122],
              [x - 3, 122],
            ],
            trim,
            0.9
          );
        }
      }
    }
    if (front && wears === 'bard') {
      // Sash from the shoulder, and a buckle on it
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
        accent,
        1
      );
      // Tier 3+: ornate double sash & collar diamond
      if (tier >= 3) {
        facet(
          [
            [x - 18, 93],
            [x - 23, 97],
            [x + 12, 131],
            [x + 18, 126],
          ],
          tier >= 4 ? metal : shade(trim, 0.8),
          1.3
        );
        facet(
          [
            [x - 5, 96],
            [x + 5, 96],
            [x, 106],
          ],
          tier === 5 ? '#f4f8ff' : trim,
          1
        );
      }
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
        accent,
        2
      );
      if (front) {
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
        // Tier 2+: apron chest straps & rivets
        if (tier >= 2) {
          for (const sign of [-1, 1]) {
            facet(
              [
                [x + sign * 8, 94],
                [x + sign * 13, 94],
                [x + sign * 10, 110],
                [x + sign * 6, 110],
              ],
              metal,
              1
            );
          }
        }
        // Tier 3+: riveted chest plate on the apron
        if (tier >= 3) {
          facet(
            [
              [x - 10, 104],
              [x + 9, 104],
              [x + 11, 124],
              [x - 11, 124],
            ],
            metal,
            1.8
          );
          if (tier >= 4) {
            facet(
              [
                [x - 5, 108],
                [x + 4, 108],
                [x + 4, 120],
                [x - 5, 120],
              ],
              trim,
              1
            );
          }
        }
      }
    }
    if (front && wears === 'bowman') {
      // Quilted brigandine chest panel with riveted studs + diagonal bolt-case strap
      facet(
        [
          [x - 14, 96],
          [x + 14, 96],
          [x + 12, 126],
          [x - 12, 126],
        ],
        accent,
        2
      );
      if (tier >= 2) {
        for (const row of [0, 1]) {
          for (const col of [-1, 0, 1]) {
            const rx = x + col * 7,
              ry = 104 + row * 10;
            facet(
              [
                [rx - 1.5, ry - 1.5],
                [rx + 1.5, ry - 1.5],
                [rx + 1.5, ry + 1.5],
                [rx - 1.5, ry + 1.5],
              ],
              tier >= 4 ? trim : metal
            );
          }
        }
      }
      // Diagonal bolt-case strap & fletching
      facet(
        [
          [x + 20, 93],
          [x + 13, 91],
          [x - 18, 128],
          [x - 11, 131],
        ],
        shade(accent, 0.8),
        1.6
      );
      for (const k of [0, 1, 2]) {
        const bx = x + 10 - k * 8,
          by = 98 + k * 9;
        facet(
          [
            [bx - 2, by - 3],
            [bx + 3, by - 2],
            [bx + 2, by + 3],
            [bx - 3, by + 2],
          ],
          trim,
          0.7
        );
      }
      if (tier >= 4) {
        // Half-tassets on high tiers
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * (waist - 2), 137],
              [x + sign * (waist + 6), 139],
              [x + sign * (waist + 7), 150],
              [x + sign * (waist - 2), 149],
            ],
            metal,
            1.6
          );
        }
      }
    }
    if (front && wears === 'nun') {
      // Crisp ivory wimple bib & long slate-navy central scapular panel (distinct from Cleric's gold and Beatrice's crimson)
      facet(
        [
          [x - 10, 95],
          [x + 10, 95],
          [x + 11, hemY - 2],
          [x - 11, hemY - 2],
        ],
        accent,
        1.8
      );
      facet(
        [
          [x - 14, 89],
          [x + 14, 89],
          [x + 11, 108],
          [x, 114],
          [x - 11, 108],
        ],
        trim,
        1.8
      );
      if (tier >= 3) {
        facet(
          [
            [x - 2, 114],
            [x + 2, 114],
            [x + 2, hemY - 4],
            [x - 2, hemY - 4],
          ],
          tier >= 4 ? trim : metal,
          0.8
        );
      }
      // Cross pendant at the bib tip
      facet(
        [
          [x - 1.5, 98],
          [x + 1.5, 98],
          [x + 1.5, 111],
          [x - 1.5, 111],
        ],
        tier >= 4 ? '#f2d478' : metal,
        0.7
      );
      facet(
        [
          [x - 5.5, 102],
          [x + 5.5, 102],
          [x + 5.5, 105],
          [x - 5.5, 105],
        ],
        tier >= 4 ? '#f2d478' : metal,
        0.7
      );
      // Knotted waist cord
      facet(
        [
          [x + 3, 136],
          [x + 7, 136],
          [x + 9, 152],
          [x + 4, 154],
        ],
        trim,
        1
      );
    }
    if (front && wears === 'musketeer') {
      // Folded regiment lapels, double button columns & powder-flask bandolier
      for (const sign of [-1, 1]) {
        facet(
          [
            [x + sign * 4, 96],
            [x + sign * 15, 94],
            [x + sign * 13, 122],
            [x + sign * 4, 126],
          ],
          shade(cape, 1.15),
          1.4
        );
        for (const by of [102, 110, 118]) {
          facet(
            [
              [x + sign * 8 - 1.5, by - 1.5],
              [x + sign * 8 + 1.5, by - 1.5],
              [x + sign * 8 + 1.5, by + 1.5],
              [x + sign * 8 - 1.5, by + 1.5],
            ],
            trim
          );
        }
      }
      // Diagonal powder-flask bandolier
      facet(
        [
          [x - 20, 94],
          [x - 13, 92],
          [x + 17, 129],
          [x + 10, 132],
        ],
        accent,
        1.6
      );
      if (tier >= 4) {
        // Demi-cuirass chest plate
        facet(
          [
            [x - 12, 98],
            [x + 12, 98],
            [x + 10, 120],
            [x, 125],
            [x - 10, 120],
          ],
          metal,
          1.8
        );
        facet(
          [
            [x - 3, 100],
            [x + 3, 100],
            [x + 2, 121],
            [x - 2, 121],
          ],
          trim
        );
      }
    }
    if (front && wears === 'mage_musketeer') {
      // Split-tail arcane guncoat with cyan rune cartridge bandolier & diamond rune charm
      for (const sign of [-1, 1]) {
        facet(
          [
            [x + sign * 6, 95],
            [x + sign * 15, 93],
            [x + sign * 10, 122],
            [x + sign * 4, 125],
          ],
          accent,
          1.5
        );
      }
      facet(
        [
          [x - 20, 94],
          [x - 13, 92],
          [x + 17, 129],
          [x + 10, 132],
        ],
        shade(accent, 1.3),
        1.6
      );
      for (const k of [0, 1, 2]) {
        const rx = x - 11 + k * 9,
          ry = 102 + k * 9;
        facet(
          [
            [rx - 2, ry - 2],
            [rx + 3, ry - 2],
            [rx + 3, ry + 3],
            [rx - 2, ry + 3],
          ],
          trim,
          0.7
        );
      }
      // Glowing diamond rune charm on chest
      facet(
        [
          [x, 99],
          [x + (tier >= 3 ? 6 : 4), 107],
          [x, 115],
          [x - (tier >= 3 ? 6 : 4), 107],
        ],
        trim,
        1
      );
      if (tier >= 3) {
        for (const sign of [-1, 1]) {
          facet(
            [
              [x + sign * 8, 142],
              [x + sign * 15, 142],
              [x + sign * 18, hemY - 6],
              [x + sign * 9, hemY - 6],
            ],
            shade(trim, 0.72),
            1
          );
        }
      }
    }
    if (wears === 'glyph_engineer') {
      // Artificer coat with rune-stamped slate apron, ink vials on belt & glowing geometric glyph sigil
      facet(
        [
          [x - 12, 99],
          [x + 10, 99],
          [x + 14, 128],
          [x + 19, 151],
          [x, 155],
          [x - 18, 151],
          [x - 13, 128],
        ],
        accent,
        2
      );
      if (front) {
        // Three small ink-vial pouches at waist
        for (const [vx, vc] of /** @type {[number, string][]} */ ([
          [-10, '#6ed8f2'],
          [-1, '#d882f2'],
          [8, '#f0d472'],
        ])) {
          facet(
            [
              [x + vx - 2.5, 134],
              [x + vx + 2.5, 134],
              [x + vx + 2.5, 143],
              [x + vx - 2.5, 143],
            ],
            vc,
            0.9
          );
        }
        // Geometric glyph sigil on chest apron
        facet(
          [
            [x - 7, 105],
            [x + 6, 105],
            [x + 9, 114],
            [x - 1, 123],
            [x - 10, 114],
          ],
          tier >= 4 ? metal : shade(metal, 0.8),
          1.4
        );
        facet(
          [
            [x - 4, 109],
            [x + 3, 109],
            [x - 1, 118],
          ],
          trim,
          0.9
        );
      }
    }
  }

  if (part === 'tunic') return;

  // Mantle / Shoulder Armor / Back Cloak pass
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

  // Helper: sculpted shoulder pauldrons/plates for T3-T5
  const drawPauldrons = () => {
    if (tier < 3) return;
    const pColor = ['knight', 'bowman', 'barbarian', 'engineer', 'carpenter', 'glyph_engineer'].includes(wears)
      ? metal
      : cape;
    const pTrim = trim;
    for (const sign of [-1, 1]) {
      const px = 64 + sign * (shoulder - 2);
      const lift = tier >= 5 ? -5 : tier === 4 ? -3 : 0;
      facet(
        [
          [px - sign * 8, 86 + lift],
          [px + sign * 8, 92 + lift],
          [px + sign * 10, 106],
          [px - sign * 6, 102],
        ],
        pColor,
        2.2
      );
      facet(
        [
          [px - sign * 6, 88 + lift],
          [px + sign * 7, 93 + lift],
          [px + sign * 8, 98 + lift],
          [px - sign * 5, 93 + lift],
        ],
        pTrim,
        0.9
      );
      if (tier === 5) {
        facet(
          [
            [px - sign * 10, 81],
            [px + sign * 4, 85],
            [px + sign * 9, 94],
            [px - sign * 5, 90],
          ],
          shade(pColor, 1.18),
          1.8
        );
      }
    }
  };

  if (front) {
    if (['barbarian', 'carpenter', 'engineer', 'glyph_engineer'].includes(wears)) {
      facet(
        mantle.slice(0, 6).concat([
          [x + 11, 103],
          [x, 91],
          [x - 11, 103],
        ]),
        cape,
        3
      );
      // Tier 2+: fur/trimmed collar band
      if (tier >= 2) {
        facet(
          [
            [64 - shoulder + 2, 92],
            [52, 82],
            [76, 82],
            [64 + shoulder - 2, 92],
            [x, 96],
          ],
          wears === 'barbarian' ? trim : shade(trim, 0.85),
          1.4
        );
      }
      drawPauldrons();
      return;
    }

    // Standard full mantle (knight, ranger, mage, cleric, darkpriest, bard)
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
    // Tier 4+: gilded/metallic high standing collar wings
    if (tier >= 4) {
      facet(
        [
          [48, 86],
          [44, tier === 5 ? 69 : 74],
          [56, 78],
          [72, 78],
          [84, tier === 5 ? 69 : 74],
          [80, 86],
          [x, 90],
        ],
        cape,
        2.2
      );
      facet(
        [
          [46, tier === 5 ? 71 : 75],
          [56, 79],
          [72, 79],
          [82, tier === 5 ? 71 : 75],
          [80, 82],
          [x, 86],
          [48, 82],
        ],
        trim,
        0.9
      );
    }
    drawPauldrons();
    // Cloak clasp brooch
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
    if (tier >= 5) {
      // Secondary symmetrical clasp on T5
      facet(
        [
          [x - 11, 86],
          [x - 17, 88],
          [x - 17, 94],
          [x - 11, 97],
          [x - 6, 94],
          [x - 6, 89],
        ],
        trim,
        2
      );
    }
  } else {
    // Back view cloak: grows longer and richer with higher tiers
    const backHem = tier === 5 ? 168 : tier === 4 ? 160 : tier === 3 ? 155 : 150;
    const split = tier >= 5;
    if (split) {
      facet(
        [
          [64 - shoulder - 3, 102],
          [64 - shoulder + 4, 88],
          [51, 79],
          [77, 79],
          [64 + shoulder - 4, 88],
          [64 + shoulder + 3, 102],
          [x + hem * 0.92, backHem - 4],
          [x + 10, backHem],
          [x, backHem - 18],
          [x - 10, backHem],
          [x - hem * 0.92, backHem - 4],
        ],
        cape,
        4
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
          [x + hem * 0.8 + (tier >= 3 ? 4 : 0), backHem - 5],
          [x, backHem],
          [x - hem * 0.8 - (tier >= 3 ? 4 : 0), backHem - 5],
        ],
        cape,
        4
      );
    }
    facet(
      [
        [x, 84],
        [x + shoulder, 98],
        [x + hem * 0.8, backHem - 6],
        [x, backHem - 2],
        [x + 7, 119],
      ],
      capeShadow
    );
    // Tier 2+: back cape border stripe
    if (tier >= 2) {
      facet(
        [
          [x - hem * 0.72, backHem - 13],
          [x, backHem - 8],
          [x + hem * 0.72, backHem - 13],
          [x + hem * 0.76, backHem - 7],
          [x, backHem - 2],
          [x - hem * 0.76, backHem - 7],
        ],
        capeLine,
        tier >= 4 ? 1.1 : 0
      );
    }
    // Tier 3+: central back emblem/sigil
    if (tier >= 3) {
      facet(
        [
          [x - 6, 106],
          [x, 99],
          [x + 6, 106],
          [x + 4, 122],
          [x, 129],
          [x - 4, 122],
        ],
        trim,
        1.2
      );
      if (tier === 5) {
        facet(
          [
            [x - 3, 107],
            [x, 103],
            [x + 3, 107],
            [x + 2, 119],
            [x, 124],
            [x - 2, 119],
          ],
          metal
        );
      }
    }
    drawPauldrons();
  }
}
