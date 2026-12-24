// Facial hair: beard and mustache styles and their drawing. Uses hair colours from js/19-hair.js.
// ---------- facial hair (10 beards + 10 mustaches) ----------
const BEARD_STYLES = {
  none: { label: 'None' },
  stubble: { label: 'Stubble' },
  goatee: { label: 'Goatee' },
  chin_curtain: { label: 'Chin Curtain' },
  van_dyke: { label: 'Van Dyke' },
  full_trim: { label: 'Full Trim' },
  lumberjack: { label: 'Lumberjack' },
  forked: { label: 'Forked' },
  braided: { label: 'Braided' },
  mutton_chops: { label: 'Mutton Chops' },
  wizard: { label: 'Wizard' },
};
const BEARD_IDS = Object.keys(BEARD_STYLES);

const MUSTACHE_STYLES = {
  none: { label: 'None' },
  pencil: { label: 'Pencil' },
  chevron: { label: 'Chevron' },
  handlebar: { label: 'Handlebar' },
  walrus: { label: 'Walrus' },
  horseshoe: { label: 'Horseshoe' },
  brush: { label: 'Brush' },
  imperial: { label: 'Imperial' },
  fu_manchu: { label: 'Fu Manchu' },
  scruff: { label: 'Scruff' },
  curl: { label: 'Curl' },
};
const MUSTACHE_IDS = Object.keys(MUSTACHE_STYLES);

const beardOf = o => (o.beard && BEARD_STYLES[o.beard] ? o.beard : 'none');
const mustacheOf = o => (o.mustache && MUSTACHE_STYLES[o.mustache] ? o.mustache : 'none');

function facialFacet(pts, fill, line = 0) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = '#241512';
    ctx.lineWidth = line;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawBeard(id, i, color) {
  if (!id || id === 'none' || i > 4) return;
  const step = Math.PI / 4;
  const profile = i === 0 || i === 4;
  const side = Math.cos(i * step);
  const dark = shade(color, 0.62);
  const hi = shade(color, 1.24);
  ctx.save();
  if (i === 4) {
    ctx.translate(128, 0);
    ctx.scale(-1, 1);
  }
  const cx = profile ? 79 : 64 + side * 13;
  const lw = 2.8;
  const pt = (lx, ly) => [
    profile ? (lx < 0 ? 79 + lx * 0.85 : 79 + lx * 0.42) : cx + lx * (1 - Math.abs(side) * 0.16),
    ly,
  ];
  const poly = (pts, fill = color, line = lw) =>
    facialFacet(
      pts.map(([x, y]) => pt(x, y)),
      fill,
      line
    );

  if (id === 'stubble') {
    ctx.globalAlpha = 0.34;
    poly(
      [
        [-23, 58],
        [-17, 69],
        [0, 77.5],
        [17, 69],
        [23, 58],
        [18, 63],
        [10, 70.5],
        [0, 72.5],
        [-10, 70.5],
        [-18, 63],
      ],
      dark,
      0
    );
    ctx.globalAlpha = 0.24;
    poly(
      [
        [-12, 72.5],
        [0, 77.5],
        [12, 72.5],
        [7, 70.8],
        [0, 72.0],
        [-7, 70.8],
      ],
      shade(color, 0.42),
      0
    );
    ctx.globalAlpha = 0.56;
    ctx.strokeStyle = shade(color, 0.44);
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    for (const [hx, hy, tilt] of [
      [-14, 67.5, -0.5],
      [-9.5, 71.2, -0.3],
      [-4.5, 73.6, -0.15],
      [0, 74.4, 0],
      [4.5, 73.6, 0.15],
      [9.5, 71.2, 0.3],
      [14, 67.5, 0.5],
    ]) {
      const [x1, y1] = pt(hx, hy);
      const [x2, y2] = pt(hx + tilt * 2.2, hy + 2.3);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (id === 'goatee') {
    poly(
      [
        [-9, 71],
        [9, 71],
        [6, 82],
        [0, 88],
        [-6, 82],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [8, 72],
        [5, 81],
        [0, 86],
      ],
      dark,
      0
    );
    poly(
      [
        [-6, 73],
        [-2, 73],
        [-2, 81],
        [-4, 79],
      ],
      hi,
      0
    );
  } else if (id === 'chin_curtain') {
    poly(
      [
        [-25, 55],
        [-21, 56],
        [-17, 68],
        [0, 74],
        [17, 68],
        [21, 56],
        [25, 55],
        [22, 69],
        [11, 79],
        [0, 81],
        [-11, 79],
        [-22, 69],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 74],
        [17, 68],
        [21, 56],
        [24, 56],
        [21, 69],
        [11, 79],
        [0, 80],
      ],
      dark,
      0
    );
  } else if (id === 'van_dyke') {
    poly(
      [
        [-3, 71],
        [3, 71],
        [2, 76],
        [-2, 76],
      ],
      color,
      2.1
    );
    poly(
      [
        [-10, 74],
        [10, 74],
        [5, 83],
        [0, 91],
        [-5, 83],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 75],
        [8, 75],
        [4, 83],
        [0, 89],
      ],
      dark,
      0
    );
    poly(
      [
        [-6, 76],
        [-2, 76],
        [-2, 82],
      ],
      hi,
      0
    );
  } else if (id === 'full_trim') {
    poly(
      [
        [-26, 56],
        [-19, 61],
        [-10, 71],
        [10, 71],
        [19, 61],
        [26, 56],
        [23, 72],
        [13, 83],
        [0, 86],
        [-13, 83],
        [-23, 72],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [11, 72],
        [20, 62],
        [25, 58],
        [22, 72],
        [13, 83],
        [0, 85],
      ],
      dark,
      0
    );
    poly(
      [
        [-19, 65],
        [-10, 73],
        [-6, 79],
        [-14, 77],
      ],
      hi,
      0
    );
  } else if (id === 'lumberjack') {
    poly(
      [
        [-27, 56],
        [-19, 62],
        [-9, 71],
        [9, 71],
        [19, 62],
        [27, 56],
        [28, 74],
        [20, 90],
        [9, 96],
        [-9, 96],
        [-20, 90],
        [-28, 74],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [10, 72],
        [20, 63],
        [26, 58],
        [27, 74],
        [19, 89],
        [9, 95],
        [0, 95],
      ],
      dark,
      0
    );
    poly(
      [
        [-21, 66],
        [-11, 74],
        [-9, 87],
        [-17, 81],
      ],
      hi,
      0
    );
  } else if (id === 'forked') {
    poly(
      [
        [-25, 56],
        [-17, 63],
        [-8, 71],
        [8, 71],
        [17, 63],
        [25, 56],
        [23, 74],
        [17, 90],
        [10, 102],
        [4, 88],
        [0, 83],
        [-4, 88],
        [-10, 102],
        [-17, 90],
        [-23, 74],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [9, 72],
        [18, 64],
        [24, 58],
        [22, 74],
        [16, 89],
        [10, 100],
        [4, 87],
        [0, 82],
      ],
      dark,
      0
    );
    poly(
      [
        [-18, 66],
        [-10, 74],
        [-10, 91],
        [-15, 82],
      ],
      hi,
      0
    );
  } else if (id === 'braided') {
    poly(
      [
        [-24, 57],
        [-17, 63],
        [-9, 71],
        [9, 71],
        [17, 63],
        [24, 57],
        [21, 72],
        [10, 83],
        [6, 106],
        [0, 111],
        [-6, 106],
        [-10, 83],
        [-21, 72],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [10, 72],
        [20, 62],
        [23, 59],
        [20, 72],
        [9, 83],
        [5, 105],
        [0, 109],
      ],
      dark,
      0
    );
    poly(
      [
        [-7, 94],
        [7, 94],
        [6, 99],
        [-6, 99],
      ],
      '#d4a353',
      2.0
    );
    poly(
      [
        [-6, 85],
        [6, 89],
        [-6, 93],
      ],
      dark,
      0
    );
  } else if (id === 'mutton_chops') {
    poly(
      [
        [-28, 52],
        [-18, 56],
        [-12, 66],
        [-10, 78],
        [-22, 81],
        [-29, 69],
      ],
      color,
      lw
    );
    poly(
      [
        [-18, 58],
        [-13, 67],
        [-12, 77],
        [-18, 78],
      ],
      dark,
      0
    );
    if (!profile) {
      poly(
        [
          [28, 52],
          [18, 56],
          [12, 66],
          [10, 78],
          [22, 81],
          [29, 69],
        ],
        color,
        lw
      );
      poly(
        [
          [18, 58],
          [13, 67],
          [12, 77],
          [18, 78],
        ],
        dark,
        0
      );
    }
  } else if (id === 'wizard') {
    poly(
      [
        [-25, 57],
        [-17, 64],
        [-8, 71],
        [8, 71],
        [17, 64],
        [25, 57],
        [24, 75],
        [16, 95],
        [8, 110],
        [0, 121],
        [-8, 110],
        [-16, 95],
        [-24, 75],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [9, 72],
        [18, 65],
        [24, 59],
        [23, 75],
        [15, 94],
        [7, 109],
        [0, 119],
      ],
      dark,
      0
    );
    poly(
      [
        [-17, 69],
        [-7, 77],
        [-4, 106],
        [-11, 95],
        [-16, 81],
      ],
      hi,
      0
    );
  }
  ctx.restore();
}

function drawMustache(id, i, color) {
  if (!id || id === 'none' || i > 4) return;
  const step = Math.PI / 4;
  const profile = i === 0 || i === 4;
  const side = Math.cos(i * step);
  const dark = shade(color, 0.62);
  const hi = shade(color, 1.24);
  ctx.save();
  if (i === 4) {
    ctx.translate(128, 0);
    ctx.scale(-1, 1);
  }
  const mx = profile ? 87 : 64 + side * 11 + side * 5;
  ctx.translate(mx, 65.5);
  ctx.scale(profile ? 0.62 : 1 - Math.abs(side) * 0.14, 1);
  const lw = 2.4;

  if (id === 'pencil') {
    facialFacet(
      [
        [-11, 1],
        [-5, -2.5],
        [0, -1],
        [5, -2.5],
        [11, 1],
        [6, 1.5],
        [0, 0.6],
        [-6, 1.5],
      ],
      color,
      2.0
    );
  } else if (id === 'chevron') {
    facialFacet(
      [
        [-14, 3],
        [-10, -3],
        [0, -4],
        [10, -3],
        [14, 3],
        [8, 3.5],
        [0, 2],
        [-8, 3.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -3.5],
        [9, -2.5],
        [13, 2.5],
        [7, 3],
        [0, 1.8],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-10, -1.5],
        [-3, -2.5],
        [-3, 0.2],
        [-9, 0.6],
      ],
      hi,
      0
    );
  } else if (id === 'handlebar') {
    facialFacet(
      [
        [-20, -4],
        [-17, -6],
        [-13, 0],
        [-6, -3],
        [0, -1.5],
        [6, -3],
        [13, 0],
        [17, -6],
        [20, -4],
        [16, 4],
        [7, 3],
        [0, 1.5],
        [-7, 3],
        [-16, 4],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.2],
        [6, -2.8],
        [13, 0.5],
        [17, -5.2],
        [19.5, -3.5],
        [15.5, 3.5],
        [7, 2.5],
        [0, 1.2],
      ],
      dark,
      0
    );
  } else if (id === 'walrus') {
    facialFacet(
      [
        [-15, 7],
        [-14, -2],
        [-6, -4.5],
        [6, -4.5],
        [14, -2],
        [15, 7],
        [9, 8.5],
        [0, 6.5],
        [-9, 8.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -4],
        [6, -4],
        [13.5, -1.5],
        [14.5, 6.5],
        [8.5, 8],
        [0, 6],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-11, -1],
        [-4, -3],
        [-3, 3],
        [-10, 4],
      ],
      hi,
      0
    );
  } else if (id === 'horseshoe') {
    facialFacet(
      [
        [-14, 14],
        [-13, -2],
        [-6, -4],
        [6, -4],
        [13, -2],
        [14, 14],
        [9, 14],
        [8.5, 2],
        [0, 1.5],
        [-8.5, 2],
        [-9, 14],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -3.5],
        [12.5, -1.5],
        [13.5, 13.5],
        [9.5, 13.5],
        [9, 1.5],
        [0, 1],
      ],
      dark,
      0
    );
  } else if (id === 'brush') {
    facialFacet(
      [
        [-9, -3],
        [9, -3],
        [9.5, 3],
        [-9.5, 3],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -2.8],
        [8.8, -2.8],
        [9.2, 2.8],
        [0, 2.8],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-7, -1.8],
        [-2, -1.8],
        [-2, 0.4],
        [-7, 0.4],
      ],
      hi,
      0
    );
  } else if (id === 'imperial') {
    facialFacet(
      [
        [-21, -7],
        [-15, -3],
        [-8, -3.5],
        [0, -2],
        [8, -3.5],
        [15, -3],
        [21, -7],
        [17, 1],
        [10, 4],
        [0, 2],
        [-10, 4],
        [-17, 1],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.8],
        [8, -3.2],
        [15, -2.8],
        [20, -6.2],
        [16.5, 0.8],
        [10, 3.6],
        [0, 1.8],
      ],
      dark,
      0
    );
  } else if (id === 'fu_manchu') {
    facialFacet(
      [
        [-14, 21],
        [-12, 1],
        [-5, -3],
        [5, -3],
        [12, 1],
        [14, 21],
        [10, 19],
        [8, 2.5],
        [0, 1],
        [-8, 2.5],
        [-10, 19],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -2.8],
        [5, -2.8],
        [11.5, 1],
        [13.5, 20],
        [10.3, 18.5],
        [8.2, 2.2],
        [0, 0.8],
      ],
      dark,
      0
    );
  } else if (id === 'scruff') {
    facialFacet(
      [
        [-12, 2],
        [-9, -2.5],
        [-4, -1.5],
        [0, -3.5],
        [4, -1.5],
        [9, -2.5],
        [12, 2],
        [7, 3],
        [2, 1.5],
        [-2, 3],
        [-7, 2],
      ],
      color,
      2.0
    );
  } else if (id === 'curl') {
    facialFacet(
      [
        [-16, -2],
        [-13, -5],
        [-10, -1],
        [-4, -3],
        [0, -1.5],
        [4, -3],
        [10, -1],
        [13, -5],
        [16, -2],
        [12, 3.5],
        [6, 2],
        [0, 1.5],
        [-6, 2],
        [-12, 3.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.2],
        [4, -2.8],
        [10, -0.8],
        [13, -4.5],
        [15.5, -1.8],
        [11.8, 3.2],
        [6, 1.8],
        [0, 1.2],
      ],
      dark,
      0
    );
  }
  ctx.restore();
}
