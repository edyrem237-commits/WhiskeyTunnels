// Screen-facing paper dolls. All artwork uses a transparent 128 x 192 frame, feet at (64,192).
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
  const cache = new Map(),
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
    if (!c) {
      c = document.createElement('canvas');
      // Existing procedural styles have spikes, ribbons and tails beyond the PNG frame.
      c.width = 192;
      c.height = 256;
      const original = ctx;
      ctx = c.getContext('2d');
      ctx.translate(32, 48);
      try {
        draw();
      } finally {
        ctx = original;
      }
      if (cache.size >= 128) cache.delete(cache.keys().next().value);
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
  // Both atlases share the same layout. Rectangles are aligned to the collar and soles,
  // so the head can turn independently and the engine can still draw its own hands.
  const atlasFrames = [
    { x: 142, top: 7, collar: 127 },
    { x: 337, top: 7, collar: 116 },
    { x: 553, top: 7, collar: 128 },
    { x: 760, top: 7, collar: 116 },
  ];
  function drawAtlas(img, o, dir, head) {
    const frame = atlasFrames[(feminine(o) ? 0 : 1) + (dir === 2 ? 0 : 2)];
    const end = 430;
    ctx.save();
    ctx.translate(64, 0);
    if (dir >= 3) ctx.scale(-1, 1);
    if (dir === 0 || dir === 4) ctx.scale(0.87, 1);
    if (head) {
      ctx.drawImage(img, frame.x - 82, frame.top, 164, frame.collar - frame.top, -49, 0, 98, 84);
    } else {
      ctx.drawImage(img, frame.x - 82, frame.collar, 164, end - frame.collar, -49, 84, 98, 106);
    }
    ctx.restore();
  }
  function classClothes(o, i, width, side) {
    const knight = o.cid === 'knight';
    const shoulder = width * (feminine(o) ? 0.51 : 0.64);
    const waist = width * (feminine(o) ? 0.23 : 0.31);
    const hem = width * (feminine(o) ? 0.53 : 0.43);
    const x = 64 + side * 5;
    const front = i < 5;
    const cloth = knight ? '#9b403a' : '#efcc91';
    const clothShadow = knight ? '#4c1c23' : '#a25c35';
    const cape = knight ? '#6d3031' : '#375957';
    const capeShadow = knight ? '#32161c' : '#172829';
    facet(
      [
        [64 - shoulder, 102],
        [x - waist, 132],
        [x - hem, 155],
        [x - 5, 162],
        [x, 155],
        [x + 6, 162],
        [x + hem, 155],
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
        [x + hem, 155],
        [x + 6, 160],
        [x, 154],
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
            [x + sign * 19, 156],
            [x + sign * 16, 157],
            [x + sign * 6, 131],
            [64 + sign * 10, 97],
          ],
          '#845039'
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
        knight ? '#a85746' : '#76998a'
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
        '#e0bc77',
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
  // Eye regions of the front-facing painted faces, in half-size atlas pixels.
  const paintedEyes = {
    female: [
      [119, 88, 21, 17],
      [149, 88, 20, 17],
    ],
    male: [
      [314, 80, 22, 16],
      [340, 80, 23, 16],
    ],
  };
  function drawPaintedEye(atlas, o, x, sign, side, gaze) {
    const shape = feminine(o) ? 'female' : 'male';
    const [sx, sy, sw, sh] = paintedEyes[shape][sign < 0 || (!sign && side < 0) ? 0 : 1];
    const w = 11 - (sign * side < 0 ? Math.abs(side) * 3 : 0);
    const y = feminine(o) ? 63 : 61;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - w, 52);
    ctx.quadraticCurveTo(x - 4, 43, x + w, 49);
    ctx.quadraticCurveTo(x + w - 2, y, x, y);
    ctx.quadraticCurveTo(x - w + 2, y, x - w, 52);
    ctx.clip();
    ctx.drawImage(atlas, sx, sy, sw, sh, x - w - 1 + gaze, 45, 2 * w + 2, y - 44);
    ctx.restore();
  }
  function face(o, i, gaze, t, atlas) {
    if (i > 4) return;
    const v = design.views[i],
      side = Math.cos(i * step),
      state = mood(o),
      closed = state === 'blink' || state === 'death' || state === 'hurt' || (state !== 'aim' && t % 3.9 < 0.12),
      fierce = ['aim', 'attack', 'sprint'].includes(state),
      tired = ['low health', 'winded', 'hurt'].includes(state);
    ctx.save();
    ctx.translate(v.x, v.y);
    const eyes = i === 0 || i === 4 ? [0] : [-1, 1];
    const center = 64 + side * (eyes.length === 1 ? 24 : 15);
    ctx.save();

    if (closed || tired || state === 'aim') {
      ctx.translate(0, 54);
      ctx.scale(1, closed ? 0.15 : tired ? 0.54 : 0.72);
      ctx.translate(0, -54);
    }
    layer(v, 'eyes', () => {
      for (const sign of eyes) {
        const x = center + sign * (16 - Math.abs(side) * 6);
        if (atlas) {
          drawPaintedEye(atlas, o, x, sign, side, gaze);
          continue;
        }
        const wide = feminine(o) ? 12 : 11;
        const low = feminine(o) ? 62 : 60;
        facet(
          [
            [x - wide, 51],
            [x - 5, 46],
            [x + 3, 46],
            [x + wide, 49],
            [x + 5, low],
            [x - 5, low - 1],
          ],
          '#fff6e9',
          2
        );
        const iris = x + side * 2 + gaze * 1.4;
        facet(
          [
            [iris - 5, 48],
            [iris + 4, 48],
            [iris + 5, 54],
            [iris + 2, low - 1],
            [iris - 3, low - 2],
          ],
          o.cid === 'knight' ? '#4984af' : '#498f83',
          1.4
        );
        facet(
          [
            [iris - 2, 48],
            [iris + 2, 48],
            [iris + 2, 55],
            [iris - 2, 55],
          ],
          ink
        );
        facet(
          [
            [iris - 3, 50],
            [iris, 49],
            [iris, 52],
            [iris - 3, 52],
          ],
          '#fff9e6'
        );
        facet(
          [
            [x - wide - 2, 49],
            [x - 5, 45],
            [x + 3, 45],
            [x + wide + 1, 48],
            [x + 2, 48],
            [x - 5, 48],
            [x - wide, 52],
          ],
          ink
        );
      }
    });
    ctx.restore();
    ctx.save();
    ctx.translate(0, fierce ? 4 : tired ? 3 : 0);
    layer(v, 'brows', () => {
      for (const sign of eyes) {
        ctx.save();
        ctx.translate(center + sign * (16 - Math.abs(side) * 6), 42);
        ctx.rotate((sign || -side) * (fierce ? -0.4 : tired ? 0.38 : 0));
        box(-8, -2, 16, 4, 2, ink, false);
        ctx.restore();
      }
    });
    ctx.restore();
    const open =
      state === 'attack' ||
      state === 'hurt' ||
      (state === 'talk' && Math.sin(t * 21) > 0) ||
      state === 'winded' ||
      state === 'sprint';
    ctx.translate(0, 70);
    ctx.scale(1, state === 'sprint' ? 1.25 : state === 'attack' ? 2.8 : open ? 2 : 1);
    ctx.translate(0, -70);
    layer(v, 'mouth', () => {
      const x = center + side * 5;
      if (state === 'low health' || state === 'hurt') {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 6, 72);
        ctx.quadraticCurveTo(x, 66, x + 6, 72);
        ctx.stroke();
      } else if (state === 'winded') box(x - 4, 68, 8, 5, 3, ink, false);
      else box(x - 6, 68, 12, 4, 2, ink, false);
    });
    ctx.restore();
  }
  const states = new WeakMap();
  function body(o, h) {
    const p = toScreen(o.x, o.y),
      t = time + Math.max(0, party?.indexOf(o) ?? 0) * 0.76;
    const state = states.get(o) || {};
    states.set(o, state);
    const i = (state.body = facing(o.face, state.body)),
      v = design.views[i];
    const target =
      o === ctrl
        ? Math.atan2((mouse.sy - p.y + 32 + (o.z || 0) * Z_PX) / HH, (mouse.sx - p.x) / HW) - step
        : (o.gaze ?? o.face);
    const delta = Math.atan2(Math.sin(target - o.face), Math.cos(target - o.face));
    const a = o.face + clamp(delta, -step, step);
    const j = (state.head = facing(a, state.head)),
      hv = design.views[j],
      back = j > 4,
      mirror = j >= 3 && j <= 5;
    const style = HAIR_STYLES[hairOf(o)],
      color = hairColorOf(o),
      view = back ? 'back' : j === 0 || j === 4 ? 'side' : 'front';
    const hair = parts => {
      if (!o.eq.head)
        drawHairParts(parts?.[view], 64 + (view === 'front' ? Math.cos(j * step) * 4 : 0), 23, 32, mirror, color);
    };
    const sx = Math.cos(i * step),
      w = 66 - 17 * Math.abs(sx),
      c = o.c.color;
    const armoredSkin = o.cid === 'ranger' || o.cid === 'knight';
    const atlas = armoredSkin && characterImage('art/characters/' + o.cid + '.webp');
    const hasArt = (view, keys) => keys.some(k => view.art[k]);
    const rasterBody =
      atlas && i < 5 && !hasArt(v, ['clothing', 'armor', 'accessory']) && (!o.eq.body || o.eq.body === 'knight_gear');
    const hairId = hairOf(o);
    const naturalHair = feminine(o)
      ? hairId === 'f_bob' && color === HAIR_COLORS.auburn
      : hairId === 'm_spiky' && (color === HAIR_COLORS.brown || color === HAIR_COLORS.dark_brown);
    const rasterHead =
      atlas &&
      !back &&
      naturalHair &&
      !o.eq.head &&
      !hasArt(hv, ['head', 'backHair', 'frontHair', 'eyes', 'brows', 'mouth']);
    const id = [i, j, hairId, color, o.eq.head, o.eq.body, c, o.cid, feminine(o)].join('/');
    ctx.save();
    if (o.flash > 0 || o.hurtT > 0) ctx.filter = 'brightness(155%)';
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
    if (!rasterBody)
      for (const sign of [-1, 1]) {
        const stride = o.bobWalk
          ? (o.leftStep ? -1 : 1) * sign * 12 * Math.sin(((o.stride || 0) * Math.PI) / AUD.stepDistance)
          : 0;
        const x = 64 + sign * w * 0.26 + stride * sx;
        const y = -Math.max(0, stride);
        if (armoredSkin) {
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
            o.cid === 'knight' ? '#68747d' : '#85462c',
            3.5
          );
          facet(
            [
              [x - 9, 166 + y],
              [x + 8, 166 + y],
              [x + 8, 171 + y],
              [x - 9, 171 + y],
            ],
            o.cid === 'knight' ? '#abb8bb' : '#c4834e'
          );
        } else {
          box(x - 11, 142 + y, 22, 46, 7, '#392e2d');
          box(x - 12 + sx * 4, 172 + y, 24, 18, 6, '#211e23');
        }
      }
    ctx.translate(0, lift);
    const headTransform = () => {
      ctx.translate(64, 86);
      ctx.scale(design.head / design.body, design.head / design.body);
      ctx.translate(-64, -86);
    };
    if (!back && !rasterHead) {
      ctx.save();
      headTransform();
      cached('tail' + id, () => layer(hv, 'backHair', () => hair(style.behind)));
      ctx.restore();
    }
    if (rasterBody) drawAtlas(atlas, o, i, false);
    else
      cached('coat' + id, () => {
        layer(v, 'clothing', () => {
          if (armoredSkin) return classClothes(o, i, w, sx);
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
        if (o.eq.body && (o.eq.body !== 'knight_gear' || !armoredSkin || v.art.armor))
          layer(v, 'armor', () => {
            const metal = IT[o.eq.body]?.color || '#86878a';
            if (armoredSkin) {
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
    ctx.save();
    headTransform();
    if (rasterHead) {
      drawAtlas(atlas, o, j, true);
      ctx.restore();
      ctx.restore();
      return;
    }
    cached('skin' + id, () =>
      layer(hv, 'head', () => {
        const jaw = feminine(o) ? 16 : 19;
        const chin = 64 + Math.cos(j * step) * 16;
        facet(
          [
            [40, 20],
            [86, 20],
            [99, 35],
            [98, 58],
            [chin + jaw, 72],
            [chin + 7, 78],
            [chin - 6, 79],
            [chin - jaw, 73],
            [31, 61],
            [27, 37],
          ],
          '#efbc91',
          4
        );
        facet(
          [
            [31, 37],
            [39, 47],
            [40, 65],
            [chin - 6, 78],
            [chin - jaw, 72],
            [32, 59],
          ],
          '#b87657'
        );
        facet(
          [
            [44, 25],
            [83, 25],
            [94, 36],
            [92, 61],
            [chin + 8, 75],
            [chin - 6, 75],
            [40, 59],
            [36, 38],
          ],
          '#f6d3aa'
        );
        const earSide = Math.cos(j * step);
        if (Math.abs(earSide) > 0.1) {
          ctx.save();
          ctx.translate(64 - earSide * 33, 56);
          ctx.rotate(-earSide * 0.28);
          box(-4, -6, 9, 13, 4, '#efbc91');
          ctx.restore();
        }
      })
    );
    face(o, j, -Math.sin(delta), t, atlas);
    cached('hair' + id, () => {
      if (back) layer(hv, 'backHair', () => hair(style.behind));
      layer(hv, 'frontHair', () => {
        hair(style.parts);
        if (back && j !== 6 && !o.eq.head && !hv.art.head) box(57 + Math.cos(j * step) * 42, 52, 13, 16, 6, '#e3b994');
      });
    });
    ctx.restore();
    ctx.restore();
  }
  function offset(o, side) {
    return design.views[states.get(o)?.body ?? facing(o.face, null)][side === 1 ? 'primary' : 'secondary'].map(
      n => n * scale
    );
  }
  function hand(o, p, side) {
    const v = design.views[states.get(o)?.body ?? facing(o.face, null)];
    ctx.save();
    if (o.flash > 0 || o.hurtT > 0) ctx.filter = 'brightness(155%)';
    ctx.translate(p.x, p.y);
    ctx.scale(side * scale, scale);
    ctx.translate(-64, -96);
    layer(v, 'hands', () => {
      if (o.cid !== 'knight' && o.cid !== 'ranger') return box(53, 85, 22, 22, 9, '#edc7a4');
      const glove = o.cid === 'knight' ? '#73808a' : '#a8552d';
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
        '#34211e',
        2
      );
      facet(
        [
          [-9, -4],
          [1, -5],
          [-4, 1],
          [-10, 2],
        ],
        o.cid === 'knight' ? '#bfcbcf' : '#de9459'
      );
    });
    ctx.restore();
    if (o.markers) o.markers[side] = p;
  }
  function prepare(o) {
    const s = states.get(o) || {};
    s.body = facing(o.face, s.body);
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

if (new URLSearchParams(location.search).has('characterPreview')) {
  const actor = makeMember({ cid: 'knight', subclass: 'knight', school: 'defense', gender: 'Unspecified' }, false);
  Object.assign(window, {
    characterStudio: {
      dolls: Dolls,
      hair: HAIR_STYLES,
      colors: HAIR_COLORS,
      draw(canvas, settings, t) {
        const { dir, action, primary, secondary, expression, hair, color, armor, cid } = settings;
        const face = ((dir - 1) * Math.PI) / 4,
          phase = t % 1;
        const walk = action === 'walk' || action === 'sprint';
        const bow = IT[primary]?.shape === 'bow';
        const dual = action === 'dual wield';
        const o = {
          ...actor,
          face,
          markers: {},
          cid,
          c: CL[cid],
          hair,
          hairColor: color,
          eq: { weapon: primary, secondary, body: armor, offhand: null },
          hand: action === 'holster' ? 'offhand' : 'weapon',
          dualWieldOn: dual,
          abilities: { dualWield: dual },
          expression: expression === 'auto' ? null : expression,
          hp: expression === 'death' ? 0 : 100,
          blocking: action === 'block',
          aimBlend: action === 'aim' ? 1 : 0,
          bowDrawing: bow && action === 'aim',
          bowDraw: phase * BOW_DRAW.fullDraw,
          reloads: action === 'reload' ? { [primary]: 1 } : {},
          firedAt: action === 'fire' ? t - phase : -1,
          bayonetFixed: action === 'bayonet',
          bayonetMeleeT: action === 'bayonet' ? 0.45 - phase : 0,
          atk: ['left', 'right', 'over', 'thrust'].includes(action)
            ? { dir: action, t: phase, wind: 0.4, strike: 0.3, rec: 0.3, face }
            : null,
          sprint: action === 'sprint',
          bobWalk: walk,
          leftStep: Math.floor(t) % 2,
          stride: phase * AUD.stepDistance,
          bob: walk ? Math.sin(phase * Math.PI) * 5 : 0,
        };
        const reach = Math.max(IT[primary]?.reach || 1, IT[secondary]?.reach || 0);
        const width = action === 'bayonet' ? 350 : Math.max(130, reach * 130 + 30);
        const zoom =
            settings.zoom === 'detail'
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
        return { points, scale: zoom * Dolls.scale };
      },
    },
  });
}
