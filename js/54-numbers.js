// Damage numbers: what a hit writes in the air and how it is drawn. The designer's ask of 2026-12-26: larger and more
// gamey, reacting to bigger hits and to hits in a row, with a different type for each power tier (its digits).
// The look goes by the digits on screen, so it needs no level or mode: one and two digits are plain, three and four
// strong, five and six superhuman. Inside a look, a number grows with the share of the target's health it took and
// with the attacker's chain (hits less than `scaling.chainSeconds` apart).
// Glyphs are baked once per look and colour, and each number is put together from them once and then stamped as one
// picture, because a horde shows up to 150 numbers at a time.

/** One look per digit count. `heat` is top, middle and bottom of a plain hit's fill; coloured hits keep their colour. */
const NUMBER_LOOKS = [
  { px: 19, font: 'Germania One', heat: ['#ffffff', '#f7f4ea', '#cfcabb'], rim: 0, glow: '' },
  { px: 22, font: 'Germania One', heat: ['#ffffff', '#fff3cf', '#dcbf7c'], rim: 0, glow: '' },
  { px: 26, font: 'Germania One', heat: ['#fffbe6', '#ffd768', '#e08a1e'], rim: 0, glow: '' },
  { px: 31, font: 'Germania One', heat: ['#fff6d0', '#ffae38', '#dd4a12'], rim: 3, glow: '#ff8a2a' },
  { px: 36, font: 'Metal Mania', heat: ['#fff3c4', '#ff8a30', '#c81a12'], rim: 4, glow: '#ff4a1c' },
  { px: 40, font: 'Metal Mania', heat: ['#ffffff', '#ffd23c', '#e01a10'], rim: 5, glow: '#ff2a14' },
];
const NUMBER_GLYPHS = '0123456789,.kM-',
  NUMBER_BAKE = 72, // px the glyphs are drawn at, before `numberSheet` stores them at the size they are used
  NUMBER_PAD = 20,
  NUMBER_DULL = '#8fa3b8', // the colour of a hit that armour plate stopped
  NUMBER_MOST = 54; // px a number never grows past, whatever adds up
/** @type {Map<string, { back: HTMLCanvasElement, front: HTMLCanvasElement, at: Record<string, number[]> }>} */
const NUMBER_SHEETS = new Map();
/** Whole numbers, by look, colour and text. @type {Map<string, HTMLCanvasElement>} */
const NUMBER_PICTURES = new Map();
// numbers drawn before the fonts are in use the fallback; bake again once they are
for (const font of ['Germania One', 'Metal Mania'])
  document.fonts.load('20px "' + font + '"').then(
    () => {
      NUMBER_SHEETS.clear();
      NUMBER_PICTURES.clear();
    },
    () => {}
  );

/** Which look (an index in NUMBER_LOOKS) a number of this size gets. */
const numberLook = v => clamp(String(Math.max(1, Math.round(v))).length, 1, NUMBER_LOOKS.length) - 1;

/**
 * A hit on t shows its number. Hits by the same attacker within a moment add up to one ("x12 · 4,830"); later ones
 * within `scaling.chainSeconds` are links of a chain. `strike` is false for burning and other lasting damage, which
 * never makes a chain.
 */
function damageText(t, amount, att, color, strike = true) {
  const foe = t.team === 'enemy',
    prev = foe && att && att.dmgText,
    share = clamp(amount / Math.max(1, shown(t.maxhp, t)), 0, 1);
  if (prev && prev.t > 0 && time - att.dmgTextAt < SC.mergeSeconds && texts.includes(prev)) {
    prev.n++;
    prev.v += amount;
    prev.share = Math.max(prev.share, share);
    prev.s = 'x' + prev.n + ' · ' + fmtNum(prev.v);
    return;
  }
  const look = numberLook(amount),
    life = 0.75 + 0.07 * look;
  const text = {
    x: t.x,
    y: t.y,
    z: 1.4 + 0.14 * look, // the big ones stay clear of the target's face
    s: (foe ? '' : '-') + fmtNum(amount),
    c: color,
    t: life,
    num: true,
    n: 1,
    v: amount,
    life,
    share,
    chain: 1,
    lane: 0,
    tag: false,
    small: foe && (att !== ctrl || !strike), // your own hits stand out from your companions'
  };
  texts.push(text);
  if (!att || !foe) return;
  att.dmgText = text;
  att.dmgTextAt = time;
  if (!strike) return;
  att.hitChain = time - (att.hitChainAt ?? -99) < SC.chainSeconds ? att.hitChain + 1 : 1;
  att.hitChainAt = time;
  text.chain = att.hitChain;
  text.lane = att.hitChain % 5;
  if (att !== ctrl) return;
  // only the newest link says how long the chain is, and the one before it makes room
  if (att.chainText) {
    att.chainText.tag = false;
    att.chainText.t = Math.min(att.chainText.t, 0.3);
  }
  att.chainText = text;
  text.tag = text.chain >= 3;
}

/** The baked glyphs of a look in a colour: outline and glow on one sheet, fill on the other. */
function numberSheet(look, color) {
  const key = look + color,
    had = NUMBER_SHEETS.get(key);
  if (had) return had;
  if (NUMBER_SHEETS.size > 40) NUMBER_SHEETS.clear();
  const L = NUMBER_LOOKS[look],
    font = NUMBER_BAKE + 'px "' + L.font + '", system-ui',
    H = NUMBER_BAKE + NUMBER_PAD * 2,
    back = document.createElement('canvas'),
    front = document.createElement('canvas'),
    b = back.getContext('2d'),
    f = front.getContext('2d');
  b.font = font;
  /** @type {Record<string, number[]>} */
  const at = {};
  let w = 0;
  for (const ch of NUMBER_GLYPHS) {
    const adv = b.measureText(ch).width;
    at[ch] = [w, adv];
    w += Math.ceil(adv) + NUMBER_PAD * 2;
  }
  back.width = front.width = w;
  back.height = front.height = H;
  const base = NUMBER_PAD + NUMBER_BAKE * 0.8;
  for (const g of [b, f]) {
    g.font = font;
    g.lineJoin = 'round';
  }
  const heated = color === '#fff',
    glow = color === NUMBER_DULL ? '' : L.glow; // a hit the plate stopped doesn't shine
  for (const ch of NUMBER_GLYPHS) {
    const x = at[ch][0] + NUMBER_PAD;
    if (glow) {
      b.shadowColor = b.strokeStyle = heated ? glow : color;
      b.shadowBlur = 14;
      b.lineWidth = 13 + L.rim * 2;
      b.strokeText(ch, x, base);
      b.shadowBlur = 0;
    }
    b.lineWidth = 13;
    b.strokeStyle = '#19191a';
    b.strokeText(ch, x, base);
    f.fillStyle = heated ? '#fff' : color;
    f.fillText(ch, x, base);
  }
  // light from above: the heat ramp on plain hits, a lit top and a dark foot on coloured ones
  const ramp = f.createLinearGradient(0, base - NUMBER_BAKE * 0.72, 0, base + 4);
  (heated ? L.heat : ['rgba(255,255,255,0.65)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.3)']).forEach((c, i) =>
    ramp.addColorStop(i / 2, c)
  );
  f.globalCompositeOperation = 'source-atop';
  f.fillStyle = ramp;
  f.fillRect(0, 0, w, H);
  const sheet = { back, front, at };
  NUMBER_SHEETS.set(key, sheet);
  return sheet;
}
/** The picture of a number, half again as large as its look's size, so growing does not blur it. */
function numberPicture(look, color, str) {
  const key = look + color + str,
    had = NUMBER_PICTURES.get(key);
  if (had) return had;
  if (NUMBER_PICTURES.size > 300) NUMBER_PICTURES.clear();
  const sheet = numberSheet(look, color),
    k = (NUMBER_LOOKS[look].px * 1.5) / NUMBER_BAKE,
    H = sheet.back.height,
    pic = document.createElement('canvas');
  let wide = NUMBER_PAD * 2;
  for (const ch of str) wide += sheet.at[ch][1];
  pic.width = Math.ceil(wide * k);
  pic.height = Math.ceil(H * k);
  const g = pic.getContext('2d');
  g.scale(k, k);
  // every outline first, so none covers its neighbour's fill
  for (const layer of [sheet.back, sheet.front]) {
    let x = 0;
    for (const ch of str) {
      const [sx, adv] = sheet.at[ch],
        w = Math.ceil(adv) + NUMBER_PAD * 2;
      g.drawImage(layer, sx, 0, w, H, x, 0, w, H);
      x += adv;
    }
  }
  NUMBER_PICTURES.set(key, pic);
  return pic;
}
/** How many pixels tall a number stands once it has settled. */
function numberSize(t) {
  const px = NUMBER_LOOKS[numberLook(t.v)].px * (1 + 0.35 * t.share) * (1 + 0.05 * Math.min(10, t.chain - 1));
  return Math.min(NUMBER_MOST, px * (t.small ? 0.72 : 1));
}
/** Draw one damage number at a screen point: it slams in, drifts off to its lane and shrinks away. */
function drawNumber(t, x, y) {
  const look = numberLook(t.v),
    age = t.life - t.t,
    px = numberSize(t),
    fan = [0, 1, -1, 0.5, -0.5][t.lane],
    drift = 1 - Math.pow(1 - clamp(age / t.life, 0, 1), 2);
  // in from up to twice its size, a little too small, then settled
  const hit = age / 0.13,
    settle = hit < 1 ? 1 + (0.45 + 0.1 * look) * (1 - hit) ** 2 : 1 - 0.07 * Math.max(0, 1 - (hit - 1));
  const out = clamp(t.t / 0.22, 0, 1);
  ctx.save();
  ctx.globalAlpha = out;
  ctx.translate(x + fan * (px * 0.5 + 26 * drift), y - Math.abs(fan) * 4);
  // the superhuman ones tremble before they settle
  if (look >= 4 && age < 0.3) {
    const s = (1 - age / 0.3) * (look - 2);
    ctx.translate(Math.sin(age * 130) * s, Math.cos(age * 97) * s);
  }
  ctx.rotate(fan * 0.09 * Math.min(1, t.chain / 5));
  ctx.scale(settle * (0.7 + 0.3 * out), settle * (0.7 + 0.3 * out));
  const pic = numberPicture(look, t.c, (t.s[0] === '-' ? '-' : '') + fmtNum(t.v)),
    k = px / NUMBER_LOOKS[look].px / 1.5,
    wide = pic.width * k - (NUMBER_PAD * 2 * px) / NUMBER_BAKE;
  ctx.drawImage(pic, (-pic.width / 2) * k, (-pic.height / 2) * k, pic.width * k, pic.height * k);
  if (t.n > 1 || t.tag) {
    ctx.lineWidth = 3;
    ctx.fillStyle = '#f0ede4';
    ctx.font = Math.round(12 + Math.min(8, t.tag ? t.chain * 0.6 : 0)) + 'px "Germania One", system-ui';
    if (t.tag) {
      ctx.strokeText(t.chain + ' chain', 0, px * 0.5 + 12);
      ctx.fillText(t.chain + ' chain', 0, px * 0.5 + 12);
    }
    if (t.n > 1) {
      ctx.font = Math.round(Math.max(12, px * 0.5)) + 'px "Germania One", system-ui';
      ctx.textAlign = 'left';
      ctx.strokeText('×' + t.n, wide / 2 + 4, 0);
      ctx.fillText('×' + t.n, wide / 2 + 4, 0);
    }
  }
  ctx.restore();
}
