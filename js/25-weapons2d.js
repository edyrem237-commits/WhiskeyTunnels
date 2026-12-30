// Layered 2D anime-style weapon sprites, drawn procedurally to match the chibi party in js/24-characters.js.
// Every shape is built in a side view with its main grip at (0, 0) and its point or muzzle toward +X, using
// two or three flat tones per material and espresso outlines that thicken at the outer corners. The game turns
// the sprite to the weapon's projected direction (and flips it so it stays upright), so one drawing serves every facing.
// A weapon action can also carry `png`: a transparent side view (grip 25% in from the left, point to the right).
const Weapons2D = (() => {
  const INK = '#241512';
  // canonical length (local units) that maps onto the rigid weapon length, and the extent used for icons
  const CANON = {
    sword: 112,
    dagger: 70,
    axe: 126,
    mace: 108,
    book: 130,
    bow: 104,
    crossbow: 104,
    musket: 137,
    staff: 128,
  };
  const EXT = {
    sword: [-30, 112],
    dagger: [-23, 70],
    axe: [-36, 126],
    mace: [-27, 108],
    book: [-11, 50],
    bow: [-54, 54],
    crossbow: [-46, 112],
    musket: [-48, 137],
    staff: [-68, 138],
  };
  const HALF = { sword: 23, dagger: 18, axe: 40, mace: 25, book: 23, bow: 20, crossbow: 45, musket: 23, staff: 22 };
  const WOOD = ['#b87a47', '#8a5430', '#5c3820'];
  const BRASS = ['#f0cf82', '#c9a24a', '#8a6a2a'];
  const IRON = ['#a7b0b8', '#6f7a84', '#454d57'];
  const GRIP = ['#8a5a45', '#5e382c', '#3b221b'];
  const PAGE = ['#f4ead2', '#d9ccaa', '#a89977'];
  const hexOk = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const tonesOf = col => {
    const c = hexOk(col) ? col : '#cfd6de';
    return [shade(c, 1.3), c, shade(c, 0.62)];
  };
  const trace = pts => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  const edge = (pts, w = 1.8) => {
    trace(pts);
    ctx.strokeStyle = INK;
    ctx.lineWidth = w;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  const plane = (pts, fill) => {
    trace(pts);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const line = (x0, y0, x1, y1, w = 1.6) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  // outer outline (thick, mitered), flat mid tone, hard-edged light and shadow halves, crisp inner line
  function solid(pts, tone, w = 4.8, split = 0) {
    trace(pts);
    ctx.strokeStyle = INK;
    ctx.lineWidth = w;
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 6.5;
    ctx.stroke();
    ctx.fillStyle = tone[1];
    ctx.fill();
    ctx.save();
    trace(pts);
    ctx.clip();
    ctx.fillStyle = tone[0];
    ctx.fillRect(-300, -300, 700, 298.5 + split);
    ctx.fillStyle = tone[2];
    ctx.fillRect(-300, split + 2.5, 700, 300);
    ctx.restore();
    edge(pts, 1.8);
  }
  function rivet(x, y, r = 2.2) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = BRASS[0];
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  // wrapped leather grip: the clear spot for a mitten glove
  function grip(x0, x1, hw) {
    solid(
      [
        [x0, -hw],
        [x1, -hw],
        [x1, hw],
        [x0, hw],
      ],
      GRIP,
      4.6
    );
    const wraps = Math.max(2, Math.round((x1 - x0) / 8));
    for (let i = 1; i < wraps; i++) {
      const x = x0 + ((x1 - x0) * i) / wraps;
      line(x - 1.5, -hw + 1, x + 1.5, hw - 1, 1.5);
    }
  }
  function sword(look) {
    const t = tonesOf(look.col);
    const heavy = !!look.twoHanded;
    const bw = look.slim ? (heavy ? 8 : 6.5) : heavy ? 13 : 10.5,
      core = look.slim ? 0.6 : 1;
    const tip = (heavy ? 120 : 112) + (look.slim ? 16 : 0),
      mid = tip - (heavy ? 32 : 24);
    solid(
      [
        [21, -bw + 1],
        [34, -bw - 2],
        [mid, -bw],
        [tip, 0],
        [mid, bw],
        [34, bw + 2],
        [21, bw - 1],
      ],
      t,
      5.2
    );
    plane(
      [
        [30, -4 * core],
        [mid - 14, -3 * core],
        [mid - 10, 0],
        [mid - 14, 3 * core],
        [30, 4 * core],
      ],
      look.glow || t[1]
    );
    line(22, 0, tip - 2, 0, 1.6);
    grip(-13, 13, 5.2);
    solid(
      [
        [-30, 0],
        [-21, -9.5],
        [-12, -6],
        [-12, 6],
        [-21, 9.5],
      ],
      IRON,
      5
    );
    rivet(-20, 0, 2.4);
    solid(
      [
        [12, -8],
        [17, -23],
        [24, -20],
        [22, -9],
        [28, 0],
        [22, 9],
        [24, 20],
        [17, 23],
        [12, 8],
      ],
      IRON,
      5.2
    );
    solid(
      [
        [14, -6],
        [20, -8],
        [26, 0],
        [20, 8],
        [14, 6],
      ],
      BRASS,
      3.2
    );
  }
  function dagger(look) {
    const t = tonesOf(look.col);
    solid(
      [
        [16, -7.5],
        [27, -10.5],
        [48, -8.5],
        [70, 0],
        [50, 9.5],
        [25, 10],
        [21, 5.5],
        [16, 7.5],
      ],
      t,
      5
    );
    line(18, 0, 68, 0, 1.5);
    grip(-11, 11, 4.6);
    solid(
      [
        [-23, 0],
        [-16, -8],
        [-10, -5],
        [-10, 5],
        [-16, 8],
      ],
      IRON,
      4.8
    );
    solid(
      [
        [10, -6.5],
        [16, -18],
        [22, -14],
        [18, -6],
        [21, 0],
        [18, 7],
        [20, 14],
        [13, 15],
        [10, 6.5],
      ],
      BRASS,
      4.8
    );
  }
  function axe(look) {
    const t = tonesOf(look.col);
    if (look.twoHanded) {
      solid(
        [
          [-24, -5],
          [106, -5.5],
          [106, 5.5],
          [-24, 5],
        ],
        WOOD,
        4.8
      );
      grip(-11, 11, 5.6);
      grip(27, 49, 5.6);
      solid(
        [
          [-36, 0],
          [-28, -8.5],
          [-22, -5.5],
          [-22, 5.5],
          [-28, 8.5],
        ],
        IRON,
        4.8
      );
      solid(
        [
          [76, -5],
          [81, -23],
          [92, -19],
          [96, -5],
        ],
        IRON,
        5
      );
      solid(
        [
          [74, 5],
          [102, 5],
          [116, 16],
          [108, 34],
          [86, 40],
          [66, 33],
          [73, 22],
          [77, 13],
        ],
        t,
        5.4,
        22
      );
      solid(
        [
          [73, -9],
          [105, -9.5],
          [126, 0],
          [105, 9.5],
          [73, 9],
        ],
        IRON,
        5
      );
      rivet(81, 0);
      rivet(96, 0);
      return;
    }
    solid(
      [
        [-20, -4.6],
        [78, -5],
        [78, 5],
        [-20, 4.6],
      ],
      WOOD,
      4.8
    );
    grip(-11, 11, 5);
    solid(
      [
        [-30, 0],
        [-24, -7.5],
        [-18, -5],
        [-18, 5],
        [-24, 7.5],
      ],
      IRON,
      4.6
    );
    solid(
      [
        [56, -6],
        [82, -6],
        [96, -22],
        [100, 2],
        [96, 26],
        [82, 8],
        [56, 8],
      ],
      t,
      5.2
    );
    solid(
      [
        [52, -8],
        [66, -8],
        [66, 9],
        [52, 9],
      ],
      IRON,
      4.4
    );
  }
  function mace(look) {
    const t = tonesOf(look.col);
    solid(
      [
        [-16, -4.8],
        [56, -5.2],
        [56, 5.2],
        [-16, 4.8],
      ],
      WOOD,
      4.8
    );
    grip(-12, 12, 5.5);
    solid(
      [
        [-27, 0],
        [-20, -8.5],
        [-12, -6],
        [-12, 6],
        [-20, 8.5],
      ],
      BRASS,
      4.8
    );
    solid(
      [
        [56, -9],
        [66, -24],
        [83, -23],
        [90, -9],
      ],
      t,
      5.2,
      -16
    );
    solid(
      [
        [56, 9],
        [66, 24],
        [83, 23],
        [90, 9],
      ],
      t,
      5.2,
      16
    );
    solid(
      [
        [53, -12],
        [90, -12],
        [108, 0],
        [90, 12],
        [53, 12],
      ],
      IRON,
      5.2
    );
    solid(
      [
        [48, -8.5],
        [55, -8.5],
        [55, 8.5],
        [48, 8.5],
      ],
      BRASS,
      4.6
    );
  }
  function book(look, st) {
    const t = tonesOf(look.col);
    const open = st.open;
    const lift = open * 5.5;
    solid(
      [
        [-8, -22],
        [50, -20],
        [50, 23],
        [-8, 23],
      ],
      [t[1], t[2], t[2]],
      5.2
    );
    solid(
      [
        [-2, -18],
        [48, -16],
        [48, 19],
        [-2, 19],
      ],
      PAGE,
      4.2
    );
    line(6, -3, 45, -2, 1.3);
    line(6, 5, 45, 5.5, 1.3);
    if (open > 0.04) {
      const wob = Math.sin(time * 9) * 0.03;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.rotate(dir * (open * 0.16 + wob));
        solid(
          [
            [0, -14],
            [46, -12 + dir * 2],
            [44, 2],
          ],
          PAGE,
          3
        );
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(0, -lift * 0.45);
    solid(
      [
        [-9, -23],
        [46, -21],
        [46, 15],
        [-9, 17],
      ],
      t,
      5.2
    );
    solid(
      [
        [-11, -23],
        [-1, -23],
        [-1, 22],
        [-11, 22],
      ],
      GRIP,
      4.8
    );
    solid(
      [
        [13, -13],
        [24, -4],
        [13, 5],
        [2, -4],
      ],
      BRASS,
      3.6
    );
    solid(
      [
        [34, -21.5],
        [47, -21],
        [47, -10],
      ],
      BRASS,
      3.4
    );
    ctx.save();
    ctx.translate(46, -2);
    ctx.rotate(-open * 0.55);
    solid(
      [
        [-2, -6],
        [10, -4],
        [12, 0],
        [10, 5],
        [-2, 7],
      ],
      BRASS,
      4.6
    );
    ctx.restore();
    ctx.restore();
  }
  function bow(look, st) {
    const t = tonesOf(look.col);
    const draw = st.draw;
    const flex = draw * 0.24;
    const rot = (px, py, ox, oy, a) => {
      const dx = px - ox,
        dy = py - oy,
        c = Math.cos(a),
        s = Math.sin(a);
      return [ox + dx * c - dy * s, oy + dx * s + dy * c];
    };
    const up = rot(-16, -49, 4, -14, -flex);
    const lo = rot(-16, 49, 4, 14, flex);
    const pull = up[0] - draw * 28;
    ctx.beginPath();
    ctx.moveTo(up[0], up[1]);
    ctx.lineTo(pull, 0);
    ctx.lineTo(lo[0], lo[1]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#efe7d6';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(4, 14 * s);
      ctx.rotate(-s * flex);
      ctx.translate(-4, -14 * s);
      solid(
        [
          [0, 13 * s],
          [11, 15 * s],
          [14, 31 * s],
          [2, 45 * s],
          [-13, 53 * s],
          [-19, 48 * s],
          [-8, 38 * s],
          [2, 27 * s],
        ],
        [t[0], t[1], t[2]],
        5,
        s * 20
      );
      ctx.restore();
    }
    solid(
      [
        [-5, -16],
        [10, -17],
        [14, -8],
        [10, 0],
        [14, 8],
        [10, 17],
        [-5, 16],
        [-7, 0],
      ],
      BRASS,
      5
    );
    grip(-6, 9, 8.5);
    if (draw > 0.05 || st.icon) {
      const x0 = pull,
        x1 = pull + 68;
      solid(
        [
          [x0 + 2, -2],
          [x0 + 13, -8],
          [x0 + 18, -2],
        ],
        PAGE,
        3.6
      );
      solid(
        [
          [x0, -2.2],
          [x1 - 12, -2.2],
          [x1 - 12, 2.2],
          [x0, 2.2],
        ],
        WOOD,
        4
      );
      solid(
        [
          [x1 - 16, -8.5],
          [x1 + 4, 0],
          [x1 - 16, 8.5],
          [x1 - 11, 0],
        ],
        IRON,
        4.8
      );
    }
  }
  function musket(look, st) {
    const t = tonesOf(look.col);
    const seat = st.seat;
    if (seat > 0.02) {
      ctx.save();
      ctx.translate(-(1 - seat) * 28, 0);
      ctx.globalAlpha *= Math.min(1, seat * 2.5);
      solid(
        [
          [124, 5],
          [176, 8.5],
          [124, 15.5],
        ],
        [IRON[0], IRON[0], IRON[1]],
        4.8
      );
      solid(
        [
          [114, -7],
          [125, -7],
          [125, 13],
          [118, 13],
          [118, 4],
          [114, 4],
        ],
        IRON,
        4.6
      );
      ctx.restore();
    }
    // ramrod: in its slot under the barrel, or drawn out and pushed down the bore (the barrel covers the part inside)
    const p = st.rod || 0;
    const slide = !p
      ? 0
      : p < 0.15
        ? (p / 0.15) * 105
        : p > 0.85
          ? ((1 - p) / 0.15) * 105
          : 105 - 85 * Math.abs(Math.sin(((p - 0.15) / 0.35) * Math.PI));
    const rodY = p >= 0.15 && p <= 0.85 ? -5.6 : 3.5;
    solid(
      [
        [28 + slide, rodY],
        [118 + slide, rodY],
        [118 + slide, rodY + 3.3],
        [28 + slide, rodY + 3.3],
      ],
      IRON,
      3.8
    );
    // open trigger guard: a bow of brass with a clear finger loop
    solid(
      [
        [-5, 5],
        [-1, 5],
        [1, 10.5],
        [11, 10.5],
        [13, 5],
        [17, 5],
        [15, 14],
        [-2, 14],
      ],
      BRASS,
      4.2
    );
    solid(
      [
        [-46, 2],
        [-45, 22],
        [-34, 23],
        [-14, 11],
        [-10, 6],
        [8, 6],
        [14, 9],
        [86, 7],
        [90, 2],
        [14, 1],
        [5, -3],
        [-12, -4],
        [-25, -2],
      ],
      WOOD,
      5.2,
      6
    );
    solid(
      [
        [-48, 1.5],
        [-42, 1.8],
        [-41, 22.5],
        [-47, 22],
      ],
      BRASS,
      4.6
    );
    grip(-9, 7, 4.8);
    solid(
      [
        [10, -8.5],
        [126, -8.5],
        [134, -10.5],
        [137, -10.5],
        [137, 2.5],
        [134, 2.5],
        [126, 0.5],
        [10, 0.5],
      ],
      [t[0], IRON[1], IRON[2]],
      5.2,
      -4
    );
    for (const bx of [36, 72])
      solid(
        [
          [bx, -9.2],
          [bx + 6, -9.2],
          [bx + 6, 8.2],
          [bx, 8.2],
        ],
        BRASS,
        4.4
      );
    solid(
      [
        [8, -2],
        [28, -2],
        [30, 5],
        [10, 6],
      ],
      IRON,
      4.2
    );
    solid(
      [
        [19, -4],
        [27, -4],
        [26, 0],
        [20, 0],
      ],
      BRASS,
      3.4
    );
    ctx.save();
    ctx.translate(15, 1);
    ctx.rotate(-0.36 + 0.7 * st.hammer);
    solid(
      [
        [-3, 0],
        [-2, -13],
        [5, -16],
        [7, -11],
        [2, -8],
        [3, 0],
      ],
      IRON,
      4.4
    );
    solid(
      [
        [3, -15],
        [11, -14],
        [10, -10],
        [3, -11],
      ],
      PAGE,
      3.4
    );
    ctx.restore();
  }
  function staff(look) {
    const gem = tonesOf(look.glow || '#7fe3ff');
    solid(
      [
        [-68, 0],
        [-58, -7],
        [-52, -4.5],
        [-52, 4.5],
        [-58, 7],
      ],
      IRON,
      4.8
    );
    solid(
      [
        [-54, -4.5],
        [86, -5.2],
        [86, 5.2],
        [-54, 4.5],
      ],
      tonesOf(look.col),
      4.8
    );
    grip(-11, 11, 5.4);
    grip(-46, -26, 5.4);
    solid(
      [
        [84, -7],
        [96, -21],
        [115, -22],
        [108, -14],
        [97, -13],
        [92, -5],
      ],
      IRON,
      5
    );
    solid(
      [
        [84, 7],
        [96, 21],
        [115, 22],
        [108, 14],
        [97, 13],
        [92, 5],
      ],
      IRON,
      5
    );
    solid(
      [
        [80, -9],
        [91, -10],
        [94, 0],
        [91, 10],
        [80, 9],
      ],
      BRASS,
      4.8
    );
    const pulse = Math.sin(time * 3.8);
    ctx.save();
    ctx.translate(114 + pulse * 2.8, pulse * 1.4);
    solid(
      [
        [-15, 0],
        [-4, -12],
        [12, -9],
        [23, 0],
        [12, 9],
        [-4, 12],
      ],
      gem,
      5.2
    );
    ctx.restore();
  }
  /** Seen from above: stock, steel prod across the front, and a string that is drawn back while it is loaded. */
  function crossbow(look, st) {
    const t = tonesOf(look.col);
    solid(
      [
        [-46, -7],
        [-40, -10],
        [-16, -6],
        [96, -5],
        [100, 0],
        [96, 5],
        [-16, 6],
        [-40, 10],
        [-46, 7],
      ],
      WOOD,
      5,
      6
    );
    // the prod bends back as the string is drawn
    const back = 10 + 10 * st.draw,
      tip = 82 - back,
      nut = tip - 34 * st.draw;
    for (const s of [-1, 1])
      solid(
        [
          [80, 3 * s],
          [93, 3 * s],
          [90, 22 * s],
          [tip + 4, 45 * s],
          [tip - 4, 43 * s],
          [79, 20 * s],
        ],
        t,
        5,
        s * 18
      );
    ctx.beginPath();
    ctx.moveTo(tip, -43);
    ctx.lineTo(nut, 0);
    ctx.lineTo(tip, 43);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = '#efe7d6';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (st.draw > 0.95) {
      solid(
        [
          [nut, -2.4],
          [96, -2.4],
          [96, 2.4],
          [nut, 2.4],
        ],
        PAGE,
        3.4
      );
      solid(
        [
          [94, -6],
          [112, 0],
          [94, 6],
        ],
        IRON,
        4
      );
    }
    for (const bx of [22, 76])
      solid(
        [
          [bx, -7],
          [bx + 7, -7],
          [bx + 7, 7],
          [bx, 7],
        ],
        BRASS,
        4
      );
    grip(-8, 8, 6);
  }
  const SHAPES = { sword, dagger, axe, mace, book, bow, crossbow, musket, staff };
  const canonLen = look => (look.shape === 'axe' && !look.twoHanded ? 100 : CANON[look.shape]);

  // optional designer PNG (side view, grip 25% in from the left, point to the right)
  const pngs = new Map();
  function pngOf(src) {
    let img = pngs.get(src);
    if (!img) {
      img = new Image();
      img.src = src;
      pngs.set(src, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  /** How far back a crossbow's string is: 1 when it is ready to shoot. */
  function crossbowDrawn(o) {
    return crossbowDrawAmount(o, weaponId(o));
  }
  function stateOf(o, look) {
    const party = o.team === 'party';
    return {
      draw:
        look.shape === 'crossbow'
          ? crossbowDrawn(o)
          : o.bowDrawing
            ? clamp((o.bowDraw || 0) / BOW_DRAW.fullDraw, 0, 1)
            : 0,
      open: o.atk ? 1 : 0,
      seat: party && look.shape === 'musket' ? bayonetSeat(o) : 0,
      hammer: musketHammer(o),
      rod: party && look.shape === 'musket' ? musketRod(o) : 0,
    };
  }

  // Draw the weapon with its grip on the rig's hand and its point along the rig's tip. False for other shapes.
  function render(look, o, rig, alpha) {
    const fn = SHAPES[look.shape];
    const png = look.model && look.model.png ? pngOf(look.model.png) : null;
    if (!fn && !png) return false;
    const g = localPt(rig, 0, 0, 0),
      t = localPt(rig, rig.L, 0, 0);
    const dx = t.x - g.x,
      dy = t.y - g.y;
    const nominal = rig.L * rig.modelScale * 62;
    const size = Math.max(Math.hypot(dx, dy), nominal * 0.55);
    const flip = dx < -0.5 ? -1 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(g.x, g.y);
    ctx.rotate(Math.atan2(dy, dx));
    if (png) {
      const k = size / (png.naturalWidth * 0.75);
      ctx.scale(k, k * flip);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(png, -png.naturalWidth * 0.25, -png.naturalHeight / 2);
    } else {
      const sc = size / canonLen(look);
      ctx.scale(sc, sc * flip);
      const st = stateOf(o, look),
        at = ctx.getTransform(),
        // close to the size it has on screen, because shrinking a picture a lot eats its thin outlines
        fine = PIC_FINE.find(k => k >= Math.hypot(at.a, at.b)) || PIC_FINE.at(-1),
        c = pictureOf(fn, look, st, fine);
      if (c) ctx.drawImage(c, -PIC_X, -PIC_Y, c.width / fine, c.height / fine);
      else fn(look, st);
    }
    ctx.restore();
    return true;
  }

  // Side views painted once: a weapon is dozens of outlines and clips, the dearest thing there is for a graphics chip.
  const pictures = new Map(),
    PIC_MAX = 160, // about 0.07 MB each at the usual size; the least recently used go first
    PIC_FINE = [0.6, 1.2, 2.4, 4.8], // picture pixels per unit of the drawing
    PIC_X = 80, // where the grip is in the picture
    PIC_Y = 76;
  /** The picture of a weapon in this state (moving parts in sixteenths), or null while something on it is alive. */
  function pictureOf(fn, look, st, fine) {
    if (look.shape === 'staff' || (look.shape === 'book' && st.open)) return null;
    let key = fine + look.shape + look.col + (look.glow || '') + (look.twoHanded ? 1 : 0) + (look.slim ? 's' : '');
    if (look.shape === 'bow' || look.shape === 'crossbow') st.draw = Math.round(st.draw * 16) / 16;
    if (look.shape === 'musket')
      for (const k of ['seat', 'hammer', 'rod']) if (typeof st[k] === 'number') st[k] = Math.round(st[k] * 16) / 16;
    key += JSON.stringify(st);
    let c = pictures.get(key);
    if (c) {
      pictures.delete(key);
      pictures.set(key, c);
      return c;
    }
    if (pictures.size >= PIC_MAX) pictures.delete(pictures.keys().next().value);
    c = document.createElement('canvas');
    c.width = Math.ceil(300 * fine);
    c.height = Math.ceil(2 * PIC_Y * fine);
    const saved = ctx;
    ctx = c.getContext('2d');
    ctx.scale(fine, fine);
    ctx.translate(PIC_X, PIC_Y);
    try {
      fn(look, st);
    } finally {
      ctx = saved;
    }
    c.keep = true;
    pictures.set(key, c);
    return c;
  }

  // satchel and shelf picture: the weapon standing in a small canvas, point to the right
  const icons = new Map();
  function icon(id) {
    const it = IT[id];
    if (!it || !SHAPES[it.shape]) return null;
    const key = id + it.color + (it.glow || '');
    let c = icons.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const [lo, end] = EXT[it.shape],
      hi = end + (it.shape === 'sword' && it.weaponClass === 'knight' ? 24 : 0);
    const saved = ctx;
    ctx = c.getContext('2d');
    try {
      const look = {
        shape: it.shape,
        col: it.color,
        glow: it.glow || null,
        twoHanded: !!it.twoHanded,
        slim: it.weaponClass === 'knight',
      };
      if (it.shape === 'bow') ctx.translate(128, 64);
      else ctx.translate(128 - (lo + hi) / 2, 64);
      SHAPES[it.shape](look, { draw: it.shape === 'crossbow' ? 1 : 0, open: 0, seat: 0, hammer: 0, icon: true });
    } finally {
      ctx = saved;
    }
    c.span = it.shape === 'bow' ? 108 : hi - lo;
    c.half = HALF[it.shape] * 2;
    c.vertical = it.shape === 'bow';
    icons.set(key, c);
    return c;
  }
  // distance from the grip to the second hand, in rig lengths (so the glove lands on the right spot)
  function grip2(look, L) {
    if (look.shape === 'musket') return L * 0.38;
    if (look.shape === 'crossbow') return L * 0.42;
    if (look.shape === 'axe') return L * 0.3;
    if (look.shape === 'staff') return -L * 0.28;
    return Math.min(0.14, L * 0.14);
  }
  return { render, icon, grip2, shapes: Object.keys(SHAPES) };
})();
