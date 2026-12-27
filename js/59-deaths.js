// How enemies die: which kind of death a killing blow is, and the painter its animation is drawn with. The animations
// themselves, five to a kind, are in js/59-deathlist.js. A death is a `foefall` effect: plain data that belongs to the
// run; everything seen is worked out from its age and seed, so drawing one never changes the game.
let deathTurn = 0; // counts deaths, for the dice below
/** @type {Object<string, number>} the last animation shown of each kind, so none plays twice in a row */
let deathLast = {};
const DEATH_CROWD = 90, // with this many dying at once, the next ones only topple over
  DEATH_BUSY = 24; // and from here on they throw fewer sparks

// ---------- which death ----------
const DEATH_OF_SHOT = {
  fire: 'fire',
  water: 'water',
  ice: 'ice',
  air: 'air',
  earth: 'earth',
  lightning: 'lightning',
  clerical: 'holy',
  light: 'holy',
  dark: 'dark',
  void: 'dark',
  bullet: 'musket',
  ballista: 'impale',
};
/** The kind of death a spell of element `el` deals. */
const spellDeath = (s, el) => (isLightningSpell(s, el) ? 'lightning' : DEATH_OF_SHOT[el] || 'arcane');
/** The kind of death a blow from `m`'s own hand deals: by the weapon it swings. */
function weaponDeath(m) {
  if (m.atk && m.atk.bayonet) return 'bayonet';
  const s = weapon(m).shape;
  if (s === 'light') return 'torch';
  if (s === 'musket' || s === 'bow' || s === 'crossbow') return 'staff'; // clubbed with it
  return DEATHS[s] ? s : 'fists';
}
/**
 * What killed `t`: `o.die` where the attack says so, else what flew at it, else the weapon in the killer's hand. '' for
 * nothing in particular. Whoever is frozen solid breaks, whatever hits them.
 */
function deathKind(t, src, o, att) {
  if (t.frozenT > 0) return 'ice';
  if (o.die) return o.die;
  if (o.proj === 'arrow') return att && att.c && weapon(att).shape === 'crossbow' ? 'crossbow' : 'bow';
  if (o.proj) return DEATH_OF_SHOT[o.proj] || 'arcane';
  return att && att === src && att.c ? weaponDeath(att) : '';
}
/** How far a body thrown along `a` slides before something stops it, in tiles. */
function deathSlide(e, a, far) {
  const z = e.z || 0;
  for (let d = 0.25; d <= far; d += 0.25) {
    const x = e.x + Math.cos(a) * d,
      y = e.y + Math.sin(a) * d;
    if (solidAt(x, y) || Math.abs(surfaceZAt(x, y) - z) > 0.3) return d - 0.25;
  }
  return far;
}
/** Start a death. `a` is the way the blow pushed; `pick` asks for one of the five, else the dice choose. */
function startDeath(e, kind, a, pick) {
  if (!FoeArt.has(e.type)) return;
  const set = DEATHS[kind];
  let dying = 0;
  for (const f of fx) if (f.kind === 'foefall') dying++;
  if (!set || dying >= DEATH_CROWD) return FoeArt.fall(e);
  const n = set.length,
    last = deathLast[kind],
    roll = Math.floor(hash2D(++deathTurn, Math.round(e.x * 8), 77) * 1e6);
  const i = pick ?? (last === undefined ? roll % n : (last + 1 + (roll % (n - 1))) % n);
  deathLast[kind] = i;
  const [, dur, far] = set[i],
    heavy = e.b.ai === 'heavy' || e.boss ? 0.5 : 1;
  fx.push({
    kind: 'foefall',
    x: e.x,
    y: e.y,
    z: e.z || 0,
    lift: e.lift || 0,
    t: dur,
    dur,
    type: e.type,
    c: e.b.color,
    big: e.b.big || 1,
    back: Math.cos(e.face) + Math.sin(e.face) < -0.1,
    flip: Math.cos(e.face) < Math.sin(e.face),
    look: e.look || 0,
    die: kind,
    n: i,
    a,
    far: far ? deathSlide(e, a, far * heavy) : 0,
    seed: roll % 9973,
    few: dying >= DEATH_BUSY,
  });
}
/** Called by damage() for every enemy that dies. */
function enemyDies(t, src, o, att) {
  const push = Math.hypot(t.x - src.x, t.y - src.y) > 0.01;
  startDeath(t, deathKind(t, src, o, att), push ? Math.atan2(t.y - src.y, t.x - src.x) : t.face + Math.PI);
}

// ---------- drawing ----------
/** The dead are sorted among the living, a little behind whoever stands on the same spot. */
function queueDeaths() {
  for (const f of fx) {
    if (f.kind !== 'foefall' || !vis[Math.floor(f.y) * MW + Math.floor(f.x)]) continue;
    const go = f.far ? f.far * (1 - (f.t / f.dur) ** 3) : 0;
    dpush(f.x + f.y + (f.far ? (Math.cos(f.a) + Math.sin(f.a)) * go : 0) - 0.1).held = { death: f, go };
  }
}
/**
 * The painter an animation gets. It draws in a space of its own: the ground under the body is 0,0, up is negative, the
 * body is 100 tall whatever its kind, and the blow always pushed it toward +x. `t` is seconds since the death, `u` the
 * same from 0 to 1.
 */
const DeathArt = (() => {
  const INK = '#17130f';
  const TINTS = {
    char: ['#191210', 0.88],
    soot: ['#191210', 0.62],
    glow: ['#ff9a3c', 0.8],
    white: ['#fffbe8', 0.95],
    ice: ['#a9dcf5', 0.78],
    stone: ['#8f8778', 0.86],
    gold: ['#ffe9a0', 0.82],
    shade: ['#1d1029', 0.9],
    violet: ['#9a7bff', 0.72],
    water: ['#5fb4e8', 0.75],
    paper: ['#efe6cc', 0.88],
    ink: ['#14131c', 0.96],
    grey: ['#6f6a62', 0.7],
    ghost: ['#e8f4ff', 0.96],
  };
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1),
    inn = k => k * k,
    out = k => 1 - (1 - k) * (1 - k);
  // the pictures made from a frame: tinted copies and pieces. Thrown away together when there are too many.
  let made = new Map();
  function keep(key, make) {
    let v = made.get(key);
    if (v) return v;
    if (made.size > 500) made = new Map();
    v = make();
    made.set(key, v);
    return v;
  }
  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  let nextId = 0;
  /** @type {WeakMap<object, number>} a number for each frame, to name what is made from it */
  const ids = new WeakMap();
  const idOf = f => {
    if (!ids.has(f)) ids.set(f, ++nextId);
    return ids.get(f);
  };
  /** The frame's picture coloured over, keeping its ink lines a little. `only`: the colour without the picture. */
  const tinted = (f, tint, only) =>
    keep(idOf(f) + tint + (only ? 'o' : ''), () => {
      const c = sheet(f.image.width, f.image.height),
        g = c.getContext('2d'),
        [col, k] = TINTS[tint];
      g.drawImage(f.image, 0, 0);
      g.globalCompositeOperation = only ? 'source-in' : 'source-atop';
      g.globalAlpha = k;
      g.fillStyle = col;
      g.fillRect(0, 0, c.width, c.height);
      return c;
    });
  const W = 300; // further than any body reaches
  const band = (y0, y1, tilt = 0) => [
    [-W, y0 - tilt * W],
    [W, y0 + tilt * W],
    [W, y1 + tilt * W],
    [-W, y1 - tilt * W],
  ];
  /** A net of crooked tiles over the body; the same every time, so the pieces can be kept. */
  function net(nx, ny, wobble) {
    const at = (i, j) => [
      -66 + (132 * i) / nx + (hash2D(i, j, 5) - 0.5) * wobble * (132 / nx),
      -112 + (120 * j) / ny + (hash2D(i, j, 9) - 0.5) * wobble * (120 / ny),
    ];
    const list = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) list.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    return list;
  }
  // how a body can come apart: top first, then down
  const CUTS = {
    // the hands float beside the hips, so they go with the upper half
    waist: [
      [[-W, -W], [W, -W], [W, 9], [31, 9], [27, -39], [-27, -45], [-31, 9], [-W, 9]],
      [[-27, -45], [27, -39], [31, 9], [W, 9], [W, W], [-W, W], [-W, 9], [-31, 9]],
    ], // prettier-ignore
    neck: [
      [
        [-60, -W],
        [60, -W],
        [60, -60],
        [-60, -60],
      ],
      [
        [-W, -W],
        [-60, -W],
        [-60, -60],
        [60, -60],
        [60, -W],
        [W, -W],
        [W, W],
        [-W, W],
      ],
    ],
    slant: [band(-W, -46, 0.5), band(-46, W, 0.5)],
    split: [
      [
        [-W, -W],
        [6, -W],
        [-3, W],
        [-W, W],
      ],
      [
        [6, -W],
        [W, -W],
        [W, W],
        [-3, W],
      ],
    ],
    thirds: [band(-W, -66, -0.06), band(-66, -34, -0.06), band(-34, W, -0.06)],
    boots: [band(-W, -13), band(-13, W)],
    shards: net(4, 4, 0.8),
    blocks: net(5, 6, 0),
  };
  /** The body in pieces: each a picture and where its middle was. */
  const pieces = (f, q, cut, tint) =>
    keep(idOf(f) + cut + (tint || ''), () => {
      const image = tint ? tinted(f, tint) : f.image,
        list = [];
      for (const area of CUTS[cut]) {
        const P = area.map(([x, y]) => [x / q + f.ox, y / q + f.oy]);
        const xs = P.map(p => p[0]),
          ys = P.map(p => p[1]),
          x0 = Math.floor(clamp(Math.min(...xs), 0, image.width)),
          x1 = Math.ceil(clamp(Math.max(...xs), 0, image.width)),
          y0 = Math.floor(clamp(Math.min(...ys), 0, image.height)),
          y1 = Math.ceil(clamp(Math.max(...ys), 0, image.height));
        if (x1 - x0 < 2 || y1 - y0 < 2) continue;
        const c = sheet(x1 - x0, y1 - y0),
          g = c.getContext('2d', { willReadFrequently: true });
        g.translate(-x0, -y0);
        g.beginPath();
        for (const [x, y] of P) g.lineTo(x, y);
        g.closePath();
        g.save();
        g.clip();
        g.drawImage(image, 0, 0);
        g.restore();
        g.globalCompositeOperation = 'source-atop'; // the cut gets an ink edge like the rest of the drawing
        g.strokeStyle = INK;
        g.lineWidth = CUTS[cut].length > 3 ? 1.6 : 3;
        g.stroke();
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let full = 0;
        for (let i = 3; i < px.length; i += 16) if (px[i] > 60) full++;
        if (full < 6) continue;
        list.push({ c, x: ((x0 + x1) / 2 - f.ox) * q, y: ((y0 + y1) / 2 - f.oy) * q });
      }
      return list;
    });

  /** @type {any} the death being drawn */
  let f = null;
  let flip = false,
    q = 1, // art units per picture pixel
    alpha = 1;
  const frameOf = (act, n) => FoeArt.frame(f.type, f.c, f.back, act, n, n && act !== 'walk' ? 'over' : '', p.v, flip);
  const rand = (i, j = 0) => hash2D(f.seed + i * 7, j + 1, 31);
  const pose = o => {
    ctx.translate(o.x || 0, o.y || 0);
    const px = o.px || 0,
      py = o.py ?? -50;
    if (o.r) {
      ctx.translate(px, py);
      ctx.rotate(o.r);
      ctx.translate(-px, -py);
    }
    if (o.sx !== undefined || o.sy !== undefined) {
      ctx.translate(px, o.sf ? 0 : py);
      ctx.scale(o.sx ?? 1, o.sy ?? 1);
      ctx.translate(-px, o.sf ? 0 : -py);
    }
  };
  /** Standing `o.sink` deep in the ground: what is below it is not drawn. */
  const sinkIn = o => {
    if (!o.sink) return;
    ctx.beginPath();
    ctx.rect(-W, -W * 2, W * 2, W * 2 + 5);
    ctx.clip();
    ctx.translate(0, o.sink);
  };
  const stamp = (image, fr) => ctx.drawImage(image, -fr.ox * q, -fr.oy * q, image.width * q, image.height * q);
  const shape = pts => {
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.closePath();
  };
  const p = {
    t: 0,
    u: 0,
    v: 0,
    seg,
    inn,
    out,
    rand,
    /** Fades everything drawn from now on. */
    set fade(k) {
      alpha = k;
      ctx.globalAlpha = k;
    },
    /**
     * The whole body. `r` turns it about px,py (its middle unless given; 0,0 is its feet), sx and sy stretch it (from
     * the ground up with `sf`), `tint` colours it by `k`, `sink` is how deep it stands in the ground, act and n its pose.
     */
    body(o = {}) {
      const fr = frameOf(o.act || 'hurt', o.n || 0),
        full = o.tint && (o.k ?? 1) >= 1;
      if ((o.y || 0) < -16) p.disc(o.x || 0, 0, 26, '#000000', 0.22);
      ctx.save();
      sinkIn(o);
      pose(o);
      ctx.globalAlpha = alpha * (o.a ?? 1);
      stamp(full ? tinted(fr, o.tint) : fr.image, fr);
      if (o.tint && !full && o.k > 0) {
        ctx.globalAlpha *= o.k * TINTS[o.tint][1];
        stamp(tinted(fr, o.tint, true), fr);
      }
      ctx.restore();
    },
    /** The skeleton inside, for lightning and fire. */
    bones(o = {}) {
      const was = [f.type, f.c, p.v, q];
      if (f.type !== 'bear') {
        f = { ...f, type: 'skeleton', c: '#eaf6ff' };
        p.v = 0;
        q = 100 / FoeArt.height('skeleton');
        p.body(o);
      } else p.body({ ...o, tint: o.tint || 'white' });
      f = { ...f, type: was[0], c: was[1] };
      p.v = was[2];
      q = was[3];
    },
    /** Draws every piece of a cut; `place(i, piece, n)` says where each has got to. */
    cut(name, place, tint) {
      const list = pieces(frameOf('hurt', 0), q, name, tint);
      list.forEach((b, i) => {
        const o = place(i, b, list.length);
        if (!o || o.a <= 0) return;
        ctx.save();
        ctx.translate(b.x + (o.x || 0), b.y + (o.y || 0));
        if (o.r) ctx.rotate(o.r);
        if (o.s !== undefined) ctx.scale(o.s, o.s);
        ctx.globalAlpha = alpha * (o.a ?? 1);
        ctx.drawImage(b.c, (-b.c.width * q) / 2, (-b.c.height * q) / 2, b.c.width * q, b.c.height * q);
        ctx.restore();
      });
    },
    /** The body wearing away with a ragged edge: `from` the top, the feet or the side the blow came from. */
    erode(k, from, tint, o = {}) {
      const fr = frameOf('hurt', 0),
        image = tint ? tinted(fr, tint) : fr.image,
        side = from === 'side',
        n = 11,
        w = image.width,
        h = image.height;
      ctx.save();
      sinkIn(o);
      pose(o);
      ctx.globalAlpha = alpha * (o.a ?? 1);
      for (let i = 0; i < n; i++) {
        const gone = clamp(k * 1.35 - rand(i, 3) * 0.35, 0, 1);
        if (gone >= 1) continue;
        if (side) {
          const y = (h * i) / n,
            x = w * gone;
          ctx.drawImage(image, x, y, w - x, h / n, (x - fr.ox) * q, (y - fr.oy) * q, (w - x) * q, (h / n + 0.5) * q);
        } else {
          const x = (w * i) / n,
            top = from === 'top' ? h * gone : 0,
            tall = h * (1 - gone);
          ctx.drawImage(image, x, top, w / n, tall, (x - fr.ox) * q, (top - fr.oy) * q, (w / n + 0.5) * q, tall * q);
        }
      }
      ctx.restore();
    },
    /** Where something thrown at vx, vy (up) is after `t` seconds: it lands, hops once and lies still. */
    fly(t, vx, vy, g = 620) {
      const T = (2 * vy) / g;
      if (t <= 0) return { x: 0, y: 0, land: 0, k: 0 };
      if (t < T) return { x: vx * t, y: -(vy * t - (g * t * t) / 2), land: 0, k: t / T };
      const s = t - T,
        v = vy * 0.32,
        T2 = (2 * v) / g;
      if (s < T2) return { x: vx * (T + s * 0.5), y: -(v * s - (g * s * s) / 2), land: s, k: 1 };
      return { x: vx * (T + T2 * 0.5), y: 0, land: s, k: 1 };
    },
    /** How far over a body that starts to fall at `a` and lies at `b` has come, with a small bounce: 0 to `r`. */
    topple(a, b, r = 1.5) {
      const k = seg(p.t, a, b);
      if (k < 1) return r * k * k * k;
      return r * (1 - 0.07 * Math.sin(seg(p.t, b, b + 0.16) * Math.PI));
    },
    // ---- what goes with it ----
    fill(pts, c, ink = 0, a = 1) {
      ctx.globalAlpha = alpha * a;
      shape(pts);
      if (ink) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = ink * 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.fillStyle = c;
      ctx.fill();
      ctx.globalAlpha = alpha;
    },
    /** A round flash. */
    glow(x, y, r, c, a = 1) {
      if (r <= 0 || a <= 0) return;
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.3);
      ctx.fill();
      ctx.globalAlpha = alpha;
    },
    /** A flat round patch on the ground. */
    disc(x, y, r, c, a = 1) {
      if (r <= 0 || a <= 0) return;
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.45, 0, 0, 6.3);
      ctx.fill();
      ctx.globalAlpha = alpha;
    },
    ring(x, y, r, c, w = 3, a = 1, squash = 0.45) {
      if (r <= 0 || a <= 0) return;
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * squash, 0, 0, 6.3);
      ctx.stroke();
      ctx.globalAlpha = alpha;
    },
    /** A ragged pool, drying edges and all. */
    pool(x, r, c, a = 1) {
      const pts = [];
      for (let i = 0; i < 14; i++) {
        const w = (i / 14) * 6.283,
          k = r * (0.8 + 0.3 * rand(i, 8));
        pts.push([x + Math.cos(w) * k, Math.sin(w) * k * 0.42]);
      }
      p.fill(pts, c, 0, a);
    },
    /** One small thing: a square spark, a drop, a cross of light, a page, a leaf, a bubble, a bird. */
    bit(kind, x, y, s, c, r = 0, a = 1) {
      ctx.save();
      ctx.translate(x, y);
      if (r) ctx.rotate(r);
      if (kind === 'bubble') p.ring(0, 0, s, c, 1.8, a, 1);
      else if (kind === 'cross') {
        p.fill([[-s, 0], [-s * 0.2, -s * 0.2], [0, -s * 1.5], [s * 0.2, -s * 0.2], [s, 0], [s * 0.2, s * 0.2], [0, s * 1.5], [-s * 0.2, s * 0.2]], c, 0, a); // prettier-ignore
      } else if (kind === 'drop') p.fill([[0, -s * 1.6], [s * 0.8, 0], [0, s], [-s * 0.8, 0]], c, 0, a); // prettier-ignore
      else if (kind === 'page') p.fill([[-s, -s * 0.7], [s * 0.9, -s], [s, s * 0.7], [-s * 0.9, s]], c, 1, a); // prettier-ignore
      else if (kind === 'bird') {
        const w = Math.sin(p.t * 26 + s * 9) * s;
        p.fill([[-s * 1.8, -w], [-s * 0.5, -s * 0.2], [0, -s * 0.6], [s * 0.5, -s * 0.2], [s * 1.8, -w], [s * 0.4, s * 0.6], [-s * 0.4, s * 0.6]], c, 0, a); // prettier-ignore
      } else p.fill([[-s, -s], [s, -s], [s, s], [-s, s]], c, 0, a); // prettier-ignore
      ctx.restore();
    },
    /** A burst at second `at`: n bits thrown out from x,y, pulled down by g. */
    burst(at, n, o) {
      const s = p.t - at,
        life = o.life || 0.6;
      if (s < 0 || s > life) return;
      const count = f.few ? Math.ceil(n * 0.35) : n;
      for (let i = 0; i < count; i++) {
        const a = o.dir === undefined ? rand(i, 11) * 6.283 : o.dir + (rand(i, 11) - 0.5) * (o.spread ?? 1.2),
          v = (o.v || 120) * (0.35 + 0.65 * rand(i, 12)),
          x = (o.x || 0) + Math.cos(a) * v * s,
          y = Math.min(0, (o.y ?? -50) + Math.sin(a) * v * s - (o.up || 0) * s + ((o.g ?? 420) * s * s) / 2);
        const c = Array.isArray(o.c) ? o.c[i % o.c.length] : o.c;
        p.bit(o.kind || 'spark', x, y, (o.s || 3) * (0.6 + 0.8 * rand(i, 13)), c, o.spin ? s * o.spin * (rand(i, 14) - 0.5) * 2 : 0, Math.min(1, (1 - s / life) * 2)); // prettier-ignore
      }
    },
    /** Bits that keep coming up from the body between two seconds: embers, bubbles, motes. */
    rise(from, to, n, o) {
      const life = o.life || 0.7,
        count = f.few ? Math.ceil(n * 0.35) : n;
      for (let i = 0; i < count; i++) {
        const born = from + rand(i, 21) * Math.max(0.01, to - from),
          s = p.t - born;
        if (s < 0 || s > life) continue;
        const x = (o.x || 0) + (rand(i, 22) - 0.5) * (o.w ?? 50) + (o.drift || 0) * s + Math.sin(s * 7 + i) * 3,
          y = (o.y ?? 0) - rand(i, 23) * (o.h ?? 80) - (o.v ?? 70) * s;
        const c = Array.isArray(o.c) ? o.c[i % o.c.length] : o.c;
        p.bit(o.kind || 'spark', x, Math.min(0, y), (o.s || 3) * (0.6 + 0.8 * rand(i, 24)), c, o.spin ? s * o.spin * (rand(i, 25) - 0.5) : 0, Math.min(1, (1 - s / life) * 2)); // prettier-ignore
      }
    },
    /** Dust or smoke puffing out along the ground at second `at`. */
    dust(at, x = 0, o = {}) {
      const life = o.life || 0.55,
        k = (p.t - at) / life,
        n = f.few ? 2 : o.n || 6;
      if (k < 0 || k > 1) return;
      ctx.globalAlpha = alpha * (1 - k) * 0.85;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + rand(i, 41),
          d = out(k) * (o.r || 42) * (0.6 + 0.5 * rand(i, 42));
        drawSmokeBlob(x + Math.cos(a) * d, (o.y || -4) + Math.sin(a) * d * 0.4 - k * (o.up ?? 10), (o.s || 9) * (0.7 + 0.6 * k), i + a, o.c || '#a8997f'); // prettier-ignore
      }
      ctx.globalAlpha = alpha;
    },
    flame(x, y, s, i = 0, blue = false) {
      const w = Math.sin(p.t * 17 + i * 2.3) * 0.25,
        h = s * (2 + 0.5 * Math.sin(p.t * 23 + i * 4.1));
      const tongue = k => [[x - s * 0.7 * k, y], [x - s * 0.55 * k, y - h * 0.4 * k], [x + w * s * k, y - h * k], [x + s * 0.5 * k, y - h * 0.45 * k], [x + s * 0.7 * k, y]]; // prettier-ignore
      p.fill(tongue(1), blue ? '#7a5cff' : '#e2571d', 1);
      p.fill(tongue(0.68), blue ? '#c9b8ff' : '#ff9d2e');
      p.fill(tongue(0.36), '#ffe9a0');
    },
    /** Flames over a body: n of them across w, up to h high on it, each of size s times k. */
    flames(n, w, h, s, k = 1, x = 0) {
      if (k <= 0) return;
      const count = f.few ? Math.ceil(n / 2) : n;
      for (let i = 0; i < count; i++)
        p.flame(x + ((i + 0.5) / count - 0.5) * w, -rand(i, 51) * h, s * k * (0.7 + 0.6 * rand(i, 52)), i);
    },
    /** A jagged spark between two points, never the same for two frames. */
    arc(x0, y0, x1, y1, c = '#cdf3ff', w = 3) {
      const tick = Math.floor(p.t * 24),
        n = 7;
      ctx.globalAlpha = alpha;
      for (const [col, wide] of /** @type {[string, number][]} */ ([
        [c, w],
        ['#ffffff', w * 0.4],
      ])) {
        ctx.strokeStyle = col;
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const j = i && i < n ? (rand(tick, i) - 0.5) * 22 : 0;
          ctx.lineTo(x0 + ((x1 - x0) * i) / n + j, y0 + ((y1 - y0) * i) / n + j * 0.5);
        }
        ctx.stroke();
      }
    },
    /** Sparks crawling over the body. */
    arcs(n, c) {
      const tick = Math.floor(p.t * 14);
      for (let i = 0; i < n; i++)
        p.arc((rand(tick, i) - 0.5) * 60, -rand(tick, i + 9) * 95, (rand(tick, i + 20) - 0.5) * 70, -rand(tick, i + 30) * 95, c, 2.4); // prettier-ignore
    },
    rock(x, y, s, i = 0, c = '#8a7a63', r = 0) {
      const pts = [],
        lit = [];
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * 6.283 + r,
          d = s * (0.78 + 0.34 * rand(i, 60 + k));
        pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86]);
        lit.push([x - s * 0.16 + Math.cos(a) * d * 0.5, y - s * 0.2 + Math.sin(a) * d * 0.42]);
      }
      p.fill(pts, c, 1.6);
      p.fill(lit, '#ffffff', 0, 0.2);
    },
    /** A spike standing on the ground, `h` high. */
    spike(x, h, w, c, lean = 0) {
      if (h <= 1) return;
      p.fill([[x - w, 3], [x + lean * h, -h], [x + w, 3], [x, 7]], c, 1.6); // prettier-ignore
      p.fill([[x - w * 0.7, 2], [x + lean * h, -h], [x - w * 0.1, 4]], '#ffffff', 0, 0.35); // prettier-ignore
    },
    /** An arrow or a bolt with its point at x,y, flying along `r`. */
    shaft(x, y, r, len = 46, c = '#8a6236', thick = 1.6, vane = '#e9e0c8') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r);
      p.fill([[-len, -thick], [0, -thick], [0, thick], [-len, thick]], c, 1.2); // prettier-ignore
      p.fill([[-len - 3, -thick * 3.4], [-len + 10, -thick], [-len + 10, thick], [-len - 3, thick * 3.4]], vane, 1); // prettier-ignore
      p.fill([[-2, -thick * 2.4], [8, 0], [-2, thick * 2.4]], '#c9d0d6', 1); // prettier-ignore
      ctx.restore();
    },
    /** The bright line a blade leaves, drawn through x,y at second `at`. */
    slash(at, x, y, r, len = 80, c = '#fffdf0') {
      const k = (p.t - at) / 0.16;
      if (k < 0 || k > 1) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r);
      const a = -len * (1 - 2 * inn(k)),
        b = -len + 2 * len * out(k);
      p.fill([[a, 0], [(a + b) / 2, -5 * (1 - k) - 1], [b, 0], [(a + b) / 2, 5 * (1 - k) + 1]], c, 1.2); // prettier-ignore
      ctx.restore();
    },
    /** A shaft of light or shadow standing on the body. */
    column(w, c, a, h = 230) {
      if (a <= 0 || w <= 0) return;
      p.fill([[-w, 0], [-w * 0.8, -h], [w * 0.8, -h], [w, 0], [0, w * 0.45]], c, 0, a); // prettier-ignore
      p.fill([[-w * 0.45, 0], [-w * 0.35, -h], [w * 0.35, -h], [w * 0.45, 0]], '#ffffff', 0, a * 0.5); // prettier-ignore
    },
  };
  /** Draws the death `d`, whose body has slid `go` tiles. */
  function draw(d, go) {
    const at = toScreenZ(d.x + Math.cos(d.a) * go, d.y + Math.sin(d.a) * go, d.z),
      way = Math.cos(d.a) - Math.sin(d.a) < 0 ? -1 : 1, // the push on the screen: left or right
      tall = FoeArt.height(d.type),
      size = (tall / 100) * d.big,
      variants = FoeArt.looks[d.type].variants;
    f = d;
    flip = d.flip !== way < 0;
    q = 100 / tall;
    p.t = d.dur - d.t;
    p.u = clamp(p.t / d.dur, 0, 1);
    p.v = variants ? d.look % variants : 0;
    ctx.save();
    ctx.translate(Math.round(at.x), Math.round(at.y) + 3);
    if (d.lift > 0) ctx.translate(0, -d.lift * ZS * (1 - inn(seg(p.t, 0, 0.25))));
    ctx.scale(way * size, size);
    p.fade = Math.min(1, d.t / Math.min(0.35, d.dur * 0.25));
    DEATHS[d.die][d.n][3](p);
    ctx.restore();
  }
  return { draw };
})();
function drawDeath({ death, go }) {
  if (death.die) DeathArt.draw(death, go);
  else FoeArt.drawFall(death);
}
