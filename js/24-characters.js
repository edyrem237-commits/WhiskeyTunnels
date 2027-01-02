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
  // A companion changes the side they look to only when well past the line, and not twice in quick succession.
  const mirrored = view => view >= 3 && view <= 5;
  function steadyView(o, angle, state, key) {
    const last = state[key],
      next = spriteFacing(angle, last, o.inspectAllViews);
    if (!o.ai || o.team !== 'party' || o.atk || last === undefined || mirrored(next) === mirrored(last)) return next;
    const off = Math.abs(Math.atan2(Math.sin(angle - (last - 1) * step), Math.cos(angle - (last - 1) * step)));
    if (off < step * 0.85 || time - (state[key + 'Flip'] ?? -9) < 0.5) return last;
    state[key + 'Flip'] = time;
    return next;
  }
  function mood(o) {
    if (o.fallPose) return o.fallPose.mood;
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
      c.keep = true;
      c.at = null;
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
    const facialColor = hairColorOf(o);
    drawBlemish(blemishOf(o), i, center, side, profile);
    ctx.save();

    if ((closed && eyeStyle !== 'nekomimi') || tired || state === 'aim') {
      ctx.translate(0, 54);
      ctx.scale(1, closed ? 0.15 : tired ? 0.54 : 0.72);
      ctx.translate(0, -54);
    }
    // painted once for each way they look; a step is under a third of a pixel on screen
    const look = Math.round(gaze * 3) / 3,
      eyeId = ['eyes', v.art.eyes || '', eyeStyle, o.gender, eyeColorOf(o, eyeStyle.startsWith('f_')), i, look];
    cached(eyeId.join('|'), () =>
      layer(v, 'eyes', () => drawCustomEyes(eyeStyle, o, eyesList, center, side, profile, look, ink))
    );
    ctx.restore();
    ctx.save();
    ctx.translate(0, fierce ? 4 : tired ? 3 : 0);
    cached(['brows', v.art.brows || '', browStyle, facialColor, i, fierce, tired].join('|'), () =>
      layer(v, 'brows', () =>
        drawCustomBrows(browStyle, eyesList, center, side, profile, fierce, tired, ink, facialColor)
      )
    );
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
    drawBeard(beardOf(o), i, facialColor);
    drawMustache(mustacheOf(o), i, facialColor);
    drawFaceAcc(faceAccOf(o), i, center, side, profile, ink);
    ctx.restore();
  }
  function faceOverHair(o, i) {
    if (i > 4) return;
    const acc = faceAccOf(o);
    if (!acc.length) return;
    const v = design.views[i],
      side = Math.cos(i * step),
      profile = i === 0 || i === 4,
      center = 64 + side * (profile ? 17 : 11);
    ctx.save();
    ctx.translate(v.x, v.y);
    drawFaceAccOverHair(acc, i, center, side, profile, ink);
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
  const crouchOf = o => (o.fallPose ? o.fallPose.crouch : o.hp > 0 && !o.previewMotion ? o.crouchPose || 0 : 0);
  function movementPose(o) {
    if (o.fallPose) return o.fallPose; // js/59-falls.js
    if (o.previewMotion) return o.previewMotion;
    if (o.hp <= 0) return { step: 0, lean: 0, head: 0, follow: 0 };
    // thrown forward behind a Void Circle (js/63-void.js)
    if (o.voidDash) return { step: 0.9, lean: (Math.cos(o.face + step) < 0 ? -1 : 1) * 0.42, head: 0, follow: -0.2 };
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
    if (attack && attack.fig) effort = swingEffort(attack);
    else if (attack) {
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
    // a combo step swings one leg through, alternating feet
    const stride =
      attack && attack.move && attack.t < attack.wind + attack.strike
        ? attack.move.foot * Math.sin((Math.PI * attack.t) / (attack.wind + attack.strike))
        : 0;
    const walk = stride || gait * weight * (o.sprint ? 1.22 : 1);
    const lean =
      weight *
      lead *
      (0.065 * gait +
        (o.sprint ? 0.11 : 0) +
        effort * (attack && attack.fig ? 0.34 : 0.19) + // a combo cut puts the whole body into it
        thrust * 0.21 -
        kick * 0.2 -
        draw * 0.06 -
        (o.blocking ? 0.06 : 0) -
        (o.recoilT > 0 ? 0.4 * Math.sin((Math.PI * o.recoilT) / SW.recoil.time) : 0) +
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
    if (o.fallPose || !(o.flash > 0 || o.hurtT > 0)) return draw();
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
    const i = (state.body = steadyView(o, o.face, state, 'body')),
      v = design.views[i];
    const target =
      o === ctrl && !o.fallPose
        ? Math.atan2((mouse.sy - p.y + 32 + (o.z || 0) * Z_PX) / HH, (mouse.sx - p.x) / HW) - step
        : (o.gaze ?? o.face);
    const delta = Math.atan2(Math.sin(target - o.face), Math.cos(target - o.face));
    const a = o.face + clamp(delta, -step, step);
    const j = (state.head = steadyView(o, a, state, 'head')),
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
    const wears = outfitOf(o);
    const oTier = outfitTierOf(o);
    const pal = outfitPalette(wears, oTier);
    const outfit = outfits[wears];
    const charOutfit = characterOutfitId(o);
    const charTier = charOutfit ? characterOutfitTier(o) : 0;
    const motion = movementPose(o);
    const animatedMantle = (outfit || charOutfit) && !v.art.clothing;
    const customHead = design.views.some(view =>
      ['head', 'eyes', 'brows', 'mouth', 'backHair', 'frontHair'].some(key => view.art[key])
    );
    const id = [
      i,
      j,
      hairId,
      color,
      o.eq.head,
      o.eq.body,
      c,
      o.cid,
      wears,
      oTier,
      feminine(o),
      charOutfit || '',
      charTier,
    ].join('/');
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, (scale * h) / (30 * ZS));
    ctx.translate(-64, -192);
    if (o.hp <= 0 && !o.fallPose) {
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
      const legX = 64 + sign * w * (0.26 + crouch * 0.1 + (o.guardT || 0) * 0.2) + swing * (7 + Math.abs(sx) * 5);
      const legY = -Math.max(0, swing * 12);
      ctx.save();
      rotateFrom(legX, 148 + legY, swing * 0.2);
      ctx.translate(legX - 64, legY);
      cached('leg' + sign + id, () => {
        const x = 64,
          y = 0;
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
            oTier >= 4 ? pal.accent : '#5d3529',
            3
          );
          // Tier 4+: armored greave / shin plate over the lower leg
          if (oTier >= 4) {
            facet(
              [
                [x - 9, 147 + y],
                [x + 9, 147 + y],
                [x + 7, 166 + y],
                [x - 7, 166 + y],
              ],
              pal.metal,
              1.6
            );
            if (oTier === 5) {
              facet(
                [
                  [x - 4, 146 + y],
                  [x + 4, 146 + y],
                  [x + 3, 154 + y],
                  [x - 3, 154 + y],
                ],
                pal.trim,
                1
              );
            }
          }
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
            pal.boots,
            3.5
          );
          facet(
            [
              [x - 9, 166 + y],
              [x + 8, 166 + y],
              [x + 8, 171 + y],
              [x - 9, 171 + y],
            ],
            oTier >= 2 ? (oTier >= 4 ? pal.trim : shade(pal.boots, 1.43)) : shade(pal.boots, 1.43),
            oTier >= 2 ? 1 : 0
          );
          // Tier 3+: boot buckle / strap accent
          if (oTier >= 3) {
            facet(
              [
                [x + sign * 3 - 2.5, 167 + y],
                [x + sign * 3 + 2.5, 167 + y],
                [x + sign * 3 + 2.5, 171 + y],
                [x + sign * 3 - 2.5, 171 + y],
              ],
              oTier === 5 ? '#f0f8ff' : pal.metal,
              0.8
            );
          }
        } else {
          box(x - 11, 142 + y, 22, 46, 7, '#392e2d');
          box(x - 12 + sx * 4, 172 + y, 24, 18, 6, '#211e23');
        }
      });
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
      if (o.eq.body && !charOutfit && ((!IT[o.eq.body]?.armorClass && o.eq.body !== outfit?.kit) || v.art.armor))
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
    if (!back) faceOverHair(o, j);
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
    const charOutfit = characterOutfitId(o);
    const oTier = outfitTierOf(o);
    const pal = outfitPalette(outfitOf(o), oTier);
    const vT = charOutfit === 'venor' ? VENOR_TIERS[characterOutfitTier(o)] || VENOR_TIERS[1] : null;
    const bT = charOutfit === 'beatrice' ? BEATRICE_TIERS[characterOutfitTier(o)] || BEATRICE_TIERS[1] : null;
    const glove = vT ? vT.glove : bT ? bT.glove : pal.glove || '#a8552d';
    const cuff = vT ? vT.gloveTrim : bT ? bT.gloveCuff : pal.cuff || '#34211e';
    const drawn = () => {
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
      if (!charOutfit && oTier >= 4)
        facet(
          [
            [-8, -10],
            [6, -10],
            [6, -8],
            [-8, -8],
          ],
          oTier === 5 ? pal.metal : pal.trim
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
    };
    cached(['hand', v.art.hands || '', glove, cuff, oTier, feminine(o)].join('|'), () => layer(v, 'hands', drawn));
    ctx.restore();
    if (o.markers) o.markers[side] = p;
  }
  function prepare(o) {
    const s = states.get(o) || { turn: 0, turnAt: time };
    const next = steadyView(o, o.face, s, 'body');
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
      eyeColors: EYE_COLORS,
      brows: BROW_STYLES,
      mouths: MOUTH_STYLES,
      blemishes: BLEMISH_STYLES,
      faceAccs: FACE_ACC_STYLES,
      // For the editor's Animations tab, which writes what is being edited into these before it draws.
      sword: SW,
      anims: AN,
      tile: { HW, HH },
      /** Every step of a melee style as swings with this weapon, each linked to the next as fast clicking does it. */
      combo(weapon, style, cid) {
        const w = IT[weapon] || UN,
          sp = (CL[cid].meleeSpeed || 1) * w.speed;
        let start = 0,
          gone = [0, 0],
          before = null;
        return style.steps.map((S, n) => {
          const a = {
            t: 0,
            wind: SW.windup / sp,
            strike: 0.13 / Math.sqrt(sp),
            rec: SW.recover / sp,
            dmg: 0,
            reach: 0,
          };
          applyStep(a, style, n);
          Object.assign(a, before, { move: { fwd: S.forward, side: S.side, foot: n % 2 ? -1 : 1 } });
          const hit = a.wind + a.strike,
            step = { a, start, link: hit + a.rec * style.link, end: hit + a.rec, gone, travel: t => stepGlide(a, t) };
          start += step.link;
          gone = [gone[0] + S.forward, gone[1] + S.side];
          a.t = step.link;
          before = { from: comboPose(a, a.t), fromEffort: swingEffort(a), fromCrouch: swingCrouch(a) };
          return step;
        });
      },
      /** The game's own picture of an enemy or an item. */
      picture(canvas, kind, id) {
        const saved = { ctx, camSX, camSY };
        ctx = canvas.getContext('2d');
        ctx.save();
        try {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (kind === 'enemy') {
            const figure = Object.hasOwn(FoeArt.looks, id),
              k = (canvas.height - 24) / Math.max(56, figure ? FoeArt.height(id) : 0);
            ctx.translate(canvas.width / 2, canvas.height - 14);
            ctx.scale(k, k);
            camSX = VW / 2;
            camSY = VH / 2;
            const origin = toScreen(0, 0);
            ctx.translate(-origin.x, -origin.y);
            if (figure) FoeArt.stand(id, D.enemies[id].color, 0, 0);
            else drawMimic({ type: id, b: D.enemies[id], x: 0, y: 0, st: 'wind' });
          } else {
            const it = IT[id],
              k = Math.min((canvas.width - 24) / it.w, (canvas.height - 24) / it.h, 64);
            itemBox((canvas.width - it.w * k) / 2, (canvas.height - it.h * k) / 2, it.w * k, it.h * k, id, 1);
          }
        } finally {
          ctx.restore();
          ctx = saved.ctx;
          camSX = saved.camSX;
          camSY = saved.camSY;
        }
      },
      draw(canvas, settings, t) {
        const {
          dir,
          action,
          expression,
          hair,
          color,
          beard,
          mustache,
          eyes,
          eyeColor,
          brows,
          mouth,
          blemish,
          acc1,
          acc2,
          acc3,
        } = settings;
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
          eyeColor: eyeColor || 'default',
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
          guardT: action === 'block' ? 1 : 0,
          aimBlend: demo?.aim ?? (action === 'aim' ? 1 : 0),
          bowDrawing: bow && action === 'aim',
          bowDraw: phase * BOW_DRAW.fullDraw,
          reloads: action === 'reload' ? { [primary]: 1 } : {},
          firedAt: demo?.firedAt ?? (action === 'fire' ? t - phase : -1),
          bayonetFixed: action === 'bayonet',
          bayonetMeleeT: action === 'bayonet' ? 0.45 - phase : 0,
          guardHit: settings.guardHit || null,
          atk: settings.atk
            ? { ...settings.atk, face }
            : ['left', 'right', 'over', 'thrust'].includes(action)
              ? { dir: action, t: phase, wind: 0.4, strike: 0.3, rec: 0.3, face }
              : null,
          sprint: action === 'sprint',
          bobWalk: walk,
          leftStep: Math.floor(t) % 2,
          stride: phase * AUD.stepDistance,
          bob: demo?.bob ?? (walk ? Math.sin(phase * Math.PI) * 5 : 0),
        };
        if (settings.atk || action === 'block') {
          // hips and knees, as drawActor does it
          const body = swingBody(o);
          o.face += body.twist;
          o.crouchPose = body.crouch;
        }
        const reach = Math.max(IT[primary]?.reach || 1, IT[secondary]?.reach || 0);
        const width = action === 'bayonet' ? 350 : Math.max(130, reach * 130 + 30);
        const zoom = demo
            ? Math.min(canvas.width / 162, canvas.height / 113)
            : settings.zoom === 'sheet'
              ? Math.min(canvas.width / 116, canvas.height / 105)
              : settings.zoom === 'stage'
                ? Math.min(canvas.width / (reach * 130 + 60), canvas.height / (reach * 45 + 88))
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
          zoom,
          feet,
          scale: zoom * Dolls.scale,
          caption: turntable ? Dolls.directions[Dolls.spriteFacing(face, null)] : demo?.caption,
        };
      },
    },
  });
}
