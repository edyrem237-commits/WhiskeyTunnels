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
    const motion = movementPose(o);
    const animatedMantle = outfit && !v.art.clothing;
    const customHead = design.views.some(view =>
      ['head', 'eyes', 'brows', 'mouth', 'backHair', 'frontHair'].some(key => view.art[key])
    );
    const id = [i, j, hairId, color, o.eq.head, o.eq.body, c, o.cid, feminine(o)].join('/');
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
      if (outfit) {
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
      cached('tail' + id, () =>
        layer(hv, 'backHair', () => {
          hair(HAIR_CROWN[view]);
          hair(style.behind?.[view]);
        })
      );
      ctx.restore();
    }
    cached('coat' + id, () => {
      layer(v, 'clothing', () => {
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
      if (o.eq.body && (o.eq.body !== outfit?.kit || v.art.armor))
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
    if (animatedMantle) {
      ctx.save();
      rotateFrom(64, 85, motion.follow);
      cached('mantle' + id, () => classClothes(o, i, w, sx, 'mantle'));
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
      cached('rear-tail' + id, () => layer(hv, 'backHair', () => hair(style.behind?.[view])));
      ctx.restore();
    }
    cached('hair' + id, () => {
      layer(hv, 'frontHair', () => {
        if (!back) hair(hairSideLocks(hairId, view));
        hair(style.parts[view]);
        if (back && j !== 6 && !o.eq.head && !hv.art.head) box(57 + Math.cos(j * step) * 42, 52, 13, 16, 6, '#e3b994');
      });
    });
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
      const glove = outfits[o.cid]?.glove || '#a8552d';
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
