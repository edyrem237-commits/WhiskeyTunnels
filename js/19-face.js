// Face features: eyes, eye colors, brows, mouths, blemishes and face accessories.
// ---------- face variations (eyes, brows, mouths, blemishes, accessories) ----------
const EYE_STYLES = {
  // male (15)
  m_default: { label: 'Classic (M)', group: 'male' },
  m_sharp: { label: 'Sharp', group: 'male' },
  m_narrow: { label: 'Narrow', group: 'male' },
  m_fierce: { label: 'Fierce', group: 'male' },
  m_tired: { label: 'Tired', group: 'male' },
  m_stoic: { label: 'Stoic', group: 'male' },
  m_wide: { label: 'Wide (M)', group: 'male' },
  m_scar_brow: { label: 'Brooding', group: 'male' },
  m_slanted: { label: 'Slanted', group: 'male' },
  m_round: { label: 'Round (M)', group: 'male' },
  m_sleepy: { label: 'Sleepy', group: 'male' },
  m_smirk: { label: 'Sly', group: 'male' },
  m_diamond: { label: 'Diamond', group: 'male' },
  m_hollow: { label: 'Hollow', group: 'male' },
  m_hawk: { label: 'Hawk', group: 'male' },
  // female (15)
  f_default: { label: 'Classic (F)', group: 'female' },
  f_doe: { label: 'Doe', group: 'female' },
  f_cat: { label: 'Cat Eye', group: 'female' },
  f_lash: { label: 'Long Lash', group: 'female' },
  f_sparkle: { label: 'Sparkle', group: 'female' },
  f_droopy: { label: 'Droopy', group: 'female' },
  f_almond: { label: 'Almond', group: 'female' },
  f_tsurime: { label: 'Tsurime', group: 'female' },
  f_shy: { label: 'Shy', group: 'female' },
  f_wide: { label: 'Wide (F)', group: 'female' },
  f_almond_sharp: { label: 'Sharp Almond', group: 'female' },
  f_star: { label: 'Starry', group: 'female' },
  f_crescent: { label: 'Happy Arc', group: 'female' },
  f_half_lid: { label: 'Half-Lid', group: 'female' },
  f_doll: { label: 'Doll', group: 'female' },
  // special
  nekomimi: { label: 'Nekomimi (>.<)', group: 'all' },
};
const EYE_IDS = Object.keys(EYE_STYLES);

const EYE_COLORS = {
  default: { label: 'Class Default', hex: null },
  amber: { label: 'Amber Gold', hex: '#d89638' },
  hazel: { label: 'Hazel', hex: '#8b6b3e' },
  chestnut: { label: 'Chestnut', hex: '#6d422c' },
  emerald: { label: 'Emerald', hex: '#4f9f72' },
  teal: { label: 'Teal', hex: '#56a399' },
  sapphire: { label: 'Sapphire', hex: '#4c82bd' },
  ice: { label: 'Ice Blue', hex: '#7eb8d6' },
  violet: { label: 'Violet', hex: '#8b6bb8' },
  rose: { label: 'Rose', hex: '#c96f8f' },
  crimson: { label: 'Crimson', hex: '#b8434a' },
  copper: { label: 'Copper', hex: '#c26a40' },
  olive: { label: 'Olive', hex: '#7a8c4e' },
  silver: { label: 'Silver', hex: '#9ea8b8' },
  slate: { label: 'Slate', hex: '#5a6778' },
  onyx: { label: 'Onyx', hex: '#3a3438' },
};
const EYE_COLOR_IDS = Object.keys(EYE_COLORS);

const BROW_STYLES = {
  default: { label: 'Default' },
  thick: { label: 'Thick' },
  thin: { label: 'Thin' },
  arched: { label: 'Arched' },
  straight: { label: 'Straight' },
  angry: { label: 'Angry' },
  sad: { label: 'Sad' },
  raised: { label: 'Raised' },
  slit: { label: 'Slit' },
  short: { label: 'Short' },
  bushy: { label: 'Bushy' },
  curved: { label: 'Curved' },
  sharp: { label: 'Sharp' },
  worried: { label: 'Worried' },
  mono: { label: 'Joined' },
  stub: { label: 'Stub' },
};
const BROW_IDS = Object.keys(BROW_STYLES);

const MOUTH_STYLES = {
  // male (15)
  m_default: { label: 'Classic (M)', group: 'male' },
  m_grin: { label: 'Grin (M)', group: 'male' },
  m_smirk: { label: 'Smirk (M)', group: 'male' },
  m_frown: { label: 'Frown (M)', group: 'male' },
  m_scowl: { label: 'Scowl', group: 'male' },
  m_line: { label: 'Flat Line', group: 'male' },
  m_open_grin: { label: 'Open Grin', group: 'male' },
  m_fang: { label: 'Fang (M)', group: 'male' },
  m_wry: { label: 'Wry', group: 'male' },
  m_snarl: { label: 'Snarl', group: 'male' },
  m_pursed: { label: 'Pursed', group: 'male' },
  m_shout: { label: 'Shout', group: 'male' },
  m_crooked: { label: 'Crooked', group: 'male' },
  m_clench: { label: 'Clenched', group: 'male' },
  m_yawn: { label: 'Yawn', group: 'male' },
  // female (15)
  f_default: { label: 'Classic (F)', group: 'female' },
  f_smile: { label: 'Smile', group: 'female' },
  f_grin: { label: 'Grin (F)', group: 'female' },
  f_pout: { label: 'Pout', group: 'female' },
  f_smirk: { label: 'Smirk (F)', group: 'female' },
  f_oh: { label: 'Surprised (o)', group: 'female' },
  f_shy: { label: 'Shy', group: 'female' },
  f_fang: { label: 'Fang (F)', group: 'female' },
  f_kiss: { label: 'Kiss', group: 'female' },
  f_wavy: { label: 'Wavy', group: 'female' },
  f_giggle: { label: 'Giggle', group: 'female' },
  f_frown: { label: 'Frown (F)', group: 'female' },
  f_parted: { label: 'Parted', group: 'female' },
  f_tiny: { label: 'Tiny Smile', group: 'female' },
  f_happy: { label: 'Beaming', group: 'female' },
  // special
  nekomimi: { label: 'Nekomimi (3)', group: 'all' },
};
const MOUTH_IDS = Object.keys(MOUTH_STYLES);

const BLEMISH_STYLES = {
  none: { label: 'None' },
  scar_eye_l: { label: 'Eye Scar (L)' },
  scar_eye_r: { label: 'Eye Scar (R)' },
  scar_cheek_l: { label: 'Cheek Scar (L)' },
  scar_cheek_r: { label: 'Cheek Scar (R)' },
  scar_cross: { label: 'Cross Scar' },
  scar_nose: { label: 'Nose Scar' },
  scar_lip: { label: 'Lip Scar' },
  freckles: { label: 'Freckles' },
  mole_eye_l: { label: 'Mole Eye (L)' },
  mole_eye_r: { label: 'Mole Eye (R)' },
  mole_lip: { label: 'Mole Lip' },
  blush_lines: { label: 'Anime Blush' },
  birthmark_cheek: { label: 'Birthmark' },
  bruise_cheek: { label: 'Bruise' },
  crack_paint: { label: 'War Paint' },
};
const BLEMISH_IDS = Object.keys(BLEMISH_STYLES);

const FACE_ACC_STYLES = {
  none: { label: 'None' },
  earring_hoop: { label: 'Hoop Earrings' },
  earring_stud: { label: 'Stud Earrings' },
  earring_drop: { label: 'Drop Earrings' },
  ear_cuff: { label: 'Ear Cuff' },
  nose_ring: { label: 'Nose Ring' },
  nose_stud: { label: 'Nose Stud' },
  lip_ring: { label: 'Lip Ring' },
  monocle: { label: 'Monocle' },
  glasses_round: { label: 'Round Glasses' },
  glasses_rect: { label: 'Rect Glasses' },
  eyepatch_l: { label: 'Eyepatch (L)' },
  eyepatch_r: { label: 'Eyepatch (R)' },
  bandage_nose: { label: 'Nose Bandage' },
  bandage_cheek: { label: 'Cheek Bandage' },
  hairpin_cross: { label: 'Cross Pin' },
};
const FACE_ACC_IDS = Object.keys(FACE_ACC_STYLES);

const eyeOf = o => (o.eyes && EYE_STYLES[o.eyes] ? o.eyes : o.gender === 'Female' ? 'f_default' : 'm_default');
const browOf = o => (o.brows && BROW_STYLES[o.brows] ? o.brows : 'default');
const mouthOf = o => (o.mouth && MOUTH_STYLES[o.mouth] ? o.mouth : o.gender === 'Female' ? 'f_default' : 'm_default');
const blemishOf = o => (o.blemish && BLEMISH_STYLES[o.blemish] ? o.blemish : 'none');
const faceAccOf = o =>
  Array.isArray(o.faceAcc) ? o.faceAcc.filter(id => id && id !== 'none' && FACE_ACC_STYLES[id]).slice(0, 3) : [];

function eyeColorOf(o, isFem) {
  if (o.eyeColor && o.eyeColor !== 'default') {
    if (EYE_COLORS[o.eyeColor]?.hex) return EYE_COLORS[o.eyeColor].hex;
    if (/^#[0-9a-f]{6}$/i.test(o.eyeColor)) return o.eyeColor;
  }
  return o.cid === 'knight' ? '#6099c0' : isFem ? '#c96f8f' : '#68a796';
}

function faceParseCol(col) {
  if (col[0] === '#') {
    const n = parseInt(col.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = col.match(/\d+/g);
  return m ? [+m[0], +m[1], +m[2]] : [36, 21, 18];
}

function faceMixCol(c1, c2, t) {
  const [r1, g1, b1] = faceParseCol(c1);
  const [r2, g2, b2] = faceParseCol(c2);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${b})`;
}

function faceEyeGeometry(center, side, profile) {
  const eyes = profile ? [0] : [-1, 1];
  return eyes.map(sign => ({
    sign,
    x: center + sign * (14 - Math.abs(side) * 6),
    dir: sign || -side || 1,
    scaleX: profile ? 0.68 : 1 - Math.max(0, -sign * side * 0.24),
  }));
}

function faceEyeSlot(center, side, profile, which) {
  if (profile) {
    const visible = side > 0 ? which === 'r' : which === 'l';
    return { x: center, dir: -side || 1, scaleX: 0.68, visible };
  }
  const sign = which === 'l' ? -1 : 1;
  return {
    x: center + sign * (14 - Math.abs(side) * 6),
    dir: sign,
    scaleX: 1 - Math.max(0, -sign * side * 0.24),
    visible: true,
  };
}

function faceEarPositions(i, side, profile) {
  if (profile) {
    return [{ x: side > 0 ? 59 : 69, y: 58, side: side > 0 ? -1 : 1 }];
  }
  if (Math.abs(side) < 0.1) {
    return [
      { x: 35, y: 58, side: -1 },
      { x: 93, y: 58, side: 1 },
    ];
  }
  return [{ x: 64 - side * 28, y: 58, side: -Math.sign(side) }];
}

function drawRoundRect(x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCustomEyes(styleId, o, eyes, center, side, profile, gaze, ink) {
  const isFem = styleId.startsWith('f_') || o.gender === 'Female';
  const irisCol = eyeColorOf(o, isFem);
  const irisDark = shade(irisCol, 0.52);
  const irisGlow = faceMixCol(irisCol, '#fff4dc', 0.52);
  const pupilCol = faceMixCol(shade(irisCol, 0.22), '#1e100e', 0.65);
  const geom = faceEyeGeometry(center, side, profile);

  if (styleId === 'nekomimi' || styleId === 'f_crescent') {
    for (const { x, sign, dir, scaleX } of geom) {
      ctx.save();
      if (styleId === 'nekomimi') {
        const inDir = -sign || side || 1;
        ctx.fillStyle = 'rgba(232, 118, 124, 0.36)';
        ctx.beginPath();
        ctx.ellipse(x - inDir * 1.5, 62.5, 4.4 * scaleX, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        const ox = x - inDir * 6.8 * scaleX;
        const ax = x + inDir * 5.2 * scaleX;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(ox, 49.2);
        ctx.quadraticCurveTo(x, 51.8, ax, 55);
        ctx.quadraticCurveTo(x, 58.2, ox, 60.8);
        ctx.quadraticCurveTo(x - inDir * 1.0 * scaleX, 56.6, ax - inDir * 3.1 * scaleX, 55);
        ctx.quadraticCurveTo(x - inDir * 1.0 * scaleX, 53.4, ox, 49.2);
        ctx.closePath();
        ctx.fill();
      } else {
        const hw = 7.4 * scaleX;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(x - hw, 56.4);
        ctx.quadraticCurveTo(x, 47.2, x + hw, 56.4);
        ctx.quadraticCurveTo(x, 51.0, x - hw, 56.4);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + dir * (hw - 0.8), 54.4);
        ctx.lineTo(x + dir * (hw + 2.4 * scaleX), 52.2);
        ctx.lineTo(x + dir * (hw - 0.3), 55.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    return;
  }

  for (const { x, dir, scaleX } of geom) {
    let w = (isFem ? 9.8 : 9.0) * scaleX;
    let top = 49.5;
    let bottom = isFem ? 62.8 : 61.0;
    let slant = 0;
    let lashThick = isFem ? 3.2 : 2.8;
    let irisScale = 1.0;
    let irisRatioY = 1.04;
    let pupilMode = 'round';
    let lidLevel = 0;
    let underBag = false;
    let smileLower = false;
    let wingStyle = 'none';
    let lowerLash = isFem;
    let crease = isFem;
    let sparkle = false;
    let star = false;
    let shyBlush = false;
    let broodingNick = false;
    let dollLashes = false;
    let squared = false;

    switch (styleId) {
      case 'm_default':
        crease = false;
        lowerLash = false;
        break;
      case 'm_sharp':
        top = 50.8;
        bottom = 59.8;
        slant = -2.4 * dir;
        lashThick = 3.2;
        wingStyle = 'sharp';
        irisScale = 0.94;
        break;
      case 'm_narrow':
        top = 52.8;
        bottom = 59.0;
        lashThick = 2.9;
        irisScale = 0.88;
        squared = true;
        break;
      case 'm_fierce':
        top = 50.8;
        bottom = 59.4;
        slant = -3.4 * dir;
        lashThick = 3.6;
        irisScale = 0.82;
        crease = true;
        break;
      case 'm_hawk':
        top = 50.5;
        bottom = 59.6;
        slant = -3.6 * dir;
        lashThick = 3.4;
        irisScale = 0.86;
        pupilMode = 'slit';
        wingStyle = 'sharp';
        break;
      case 'm_tired':
        top = 51.2;
        bottom = 61.8;
        lidLevel = 0.42;
        underBag = true;
        irisScale = 0.92;
        crease = true;
        break;
      case 'm_sleepy':
        top = 50.8;
        bottom = 61.5;
        lidLevel = 0.48;
        irisScale = 0.95;
        crease = true;
        slant = 0.8 * dir;
        break;
      case 'm_stoic':
        top = 51.2;
        bottom = 60.0;
        squared = true;
        crease = true;
        irisScale = 0.92;
        break;
      case 'm_wide':
        w *= 1.07;
        top = 47.4;
        bottom = 63.4;
        irisScale = 1.08;
        crease = true;
        break;
      case 'm_scar_brow':
        top = 51.0;
        bottom = 59.8;
        slant = -2.2 * dir;
        lashThick = 3.4;
        lidLevel = 0.22;
        broodingNick = true;
        irisScale = 0.86;
        break;
      case 'm_slanted':
        top = 50.4;
        bottom = 60.5;
        slant = -3.2 * dir;
        lashThick = 3.1;
        wingStyle = 'sharp';
        break;
      case 'm_round':
        top = 48.2;
        bottom = 62.8;
        irisScale = 1.12;
        irisRatioY = 1.08;
        crease = true;
        break;
      case 'm_smirk':
        top = 52.0;
        bottom = 60.2;
        slant = -1.6 * dir;
        lidLevel = 0.26;
        smileLower = true;
        irisScale = 0.92;
        break;
      case 'm_diamond':
        top = 49.0;
        bottom = 61.4;
        irisScale = 0.92;
        pupilMode = 'diamond';
        crease = true;
        break;
      case 'm_hollow':
        top = 48.8;
        bottom = 62.2;
        pupilMode = 'hollow';
        crease = true;
        break;
      case 'f_default':
        break;
      case 'f_doe':
        w *= 1.04;
        top = 47.8;
        bottom = 63.4;
        irisScale = 1.14;
        irisRatioY = 1.1;
        crease = true;
        break;
      case 'f_cat':
        top = 49.4;
        bottom = 61.8;
        slant = -2.4 * dir;
        lashThick = 3.5;
        wingStyle = 'cat';
        pupilMode = 'slit';
        break;
      case 'f_lash':
        top = 49.0;
        bottom = 62.8;
        lashThick = 3.7;
        wingStyle = 'lash';
        lowerLash = true;
        break;
      case 'f_sparkle':
        top = 48.0;
        bottom = 63.6;
        irisScale = 1.1;
        sparkle = true;
        break;
      case 'f_droopy':
        top = 50.6;
        bottom = 63.0;
        slant = 2.6 * dir;
        irisScale = 1.04;
        break;
      case 'f_shy':
        w *= 0.94;
        top = 51.0;
        bottom = 62.6;
        slant = 2.0 * dir;
        shyBlush = true;
        irisScale = 1.02;
        break;
      case 'f_almond':
        top = 50.0;
        bottom = 61.4;
        slant = -0.8 * dir;
        lashThick = 3.1;
        break;
      case 'f_tsurime':
        top = 49.8;
        bottom = 61.2;
        slant = -3.4 * dir;
        lashThick = 3.5;
        wingStyle = 'cat';
        irisScale = 0.96;
        break;
      case 'f_wide':
        w *= 1.08;
        top = 47.0;
        bottom = 64.0;
        irisScale = 1.12;
        crease = true;
        break;
      case 'f_almond_sharp':
        top = 50.8;
        bottom = 60.2;
        slant = -2.6 * dir;
        lashThick = 3.4;
        wingStyle = 'sharp';
        irisScale = 0.92;
        break;
      case 'f_star':
        top = 48.0;
        bottom = 63.6;
        irisScale = 1.1;
        star = true;
        break;
      case 'f_half_lid':
        top = 49.8;
        bottom = 62.6;
        lidLevel = 0.45;
        lashThick = 3.4;
        wingStyle = 'cat';
        lowerLash = true;
        break;
      case 'f_doll':
        w *= 1.06;
        top = 47.4;
        bottom = 64.0;
        irisScale = 1.18;
        irisRatioY = 1.12;
        dollLashes = true;
        break;
      default:
        break;
    }

    const leftY = top + 1.8 - slant;
    const rightY = top + 1.8 + slant;
    const apexY = top - (squared ? 3.2 : 5.6);
    const lowerMidY = smileLower ? bottom - 2.6 : bottom;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - w, leftY);
    ctx.quadraticCurveTo(x - w * 0.12, apexY, x + w, rightY);
    if (squared) {
      ctx.lineTo(x + w * 0.85, bottom - 0.6);
      ctx.quadraticCurveTo(x, lowerMidY + 0.5, x - w * 0.85, bottom - 0.6);
    } else {
      ctx.quadraticCurveTo(x + w * 0.92, bottom, x, lowerMidY);
      ctx.quadraticCurveTo(x - w * 0.92, bottom, x - w, leftY);
    }
    ctx.closePath();
    ctx.fillStyle = '#fff6ea';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = 'rgba(155, 118, 108, 0.28)';
    ctx.fillRect(x - w - 2, top - 8, w * 2 + 4, 11.2);

    if (shyBlush) {
      ctx.fillStyle = 'rgba(232, 130, 140, 0.22)';
      ctx.fillRect(x - w - 2, bottom - 3.2, w * 2 + 4, 4.5);
    }

    const irisX = x + (side * 1.8 + gaze * 1.8) * scaleX;
    const irisY = (top + bottom) * 0.5 + 0.6;
    const irx = 5.1 * irisScale * scaleX;
    const iry = Math.max(4.6, (bottom - top) * 0.52) * irisScale * irisRatioY;

    if (pupilMode === 'hollow') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(irisX, irisY, 2.7 * scaleX, 3.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff6ea';
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(irisX, irisY, 1.0 * scaleX, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.beginPath();
      if (pupilMode === 'diamond') {
        ctx.moveTo(irisX, irisY - iry);
        ctx.lineTo(irisX + irx * 1.05, irisY);
        ctx.lineTo(irisX, irisY + iry);
        ctx.lineTo(irisX - irx * 1.05, irisY);
        ctx.closePath();
      } else {
        ctx.ellipse(irisX, irisY, irx, iry, 0, 0, Math.PI * 2);
      }
      ctx.fillStyle = irisCol;
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = irisDark;
      ctx.fillRect(irisX - irx - 2, irisY - iry - 2, irx * 2 + 4, iry * 0.92);
      ctx.fillStyle = irisGlow;
      ctx.beginPath();
      ctx.ellipse(irisX, irisY + iry * 0.58, irx * 0.84, iry * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irisCol;
      ctx.beginPath();
      ctx.ellipse(irisX, irisY + iry * 0.25, irx * 0.62, iry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pupilCol;
      ctx.beginPath();
      if (pupilMode === 'slit') {
        ctx.moveTo(irisX, irisY - iry * 0.62);
        ctx.quadraticCurveTo(irisX + irx * 0.32, irisY, irisX, irisY + iry * 0.62);
        ctx.quadraticCurveTo(irisX - irx * 0.32, irisY, irisX, irisY - iry * 0.62);
        ctx.closePath();
      } else if (pupilMode === 'diamond') {
        ctx.moveTo(irisX, irisY - iry * 0.48);
        ctx.lineTo(irisX + irx * 0.45, irisY);
        ctx.lineTo(irisX, irisY + iry * 0.48);
        ctx.lineTo(irisX - irx * 0.45, irisY);
        ctx.closePath();
      } else {
        ctx.ellipse(irisX, irisY - iry * 0.04, irx * 0.44, iry * 0.44, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      if (star) {
        ctx.fillStyle = '#fff8cf';
        ctx.beginPath();
        const sr = irx * 0.82;
        const sy = irisY + 0.2;
        ctx.moveTo(irisX, sy - sr * 1.05);
        ctx.lineTo(irisX + sr * 0.28, sy - sr * 0.24);
        ctx.lineTo(irisX + sr * 0.95, sy);
        ctx.lineTo(irisX + sr * 0.28, sy + sr * 0.24);
        ctx.lineTo(irisX, sy + sr * 1.05);
        ctx.lineTo(irisX - sr * 0.28, sy + sr * 0.24);
        ctx.lineTo(irisX - sr * 0.95, sy);
        ctx.lineTo(irisX - sr * 0.28, sy - sr * 0.24);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#fffdf2';
      ctx.beginPath();
      ctx.ellipse(
        irisX - irx * 0.38,
        irisY - iry * 0.34,
        Math.max(1.1, irx * 0.34),
        Math.max(1.2, iry * 0.28),
        -0.35,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 250, 235, 0.88)';
      ctx.beginPath();
      ctx.arc(irisX + irx * 0.38, irisY + iry * 0.34, Math.max(0.75, irx * 0.16), 0, Math.PI * 2);
      ctx.fill();

      if (sparkle) {
        ctx.fillStyle = '#fffdf2';
        ctx.beginPath();
        ctx.arc(irisX + irx * 0.35, irisY - iry * 0.4, Math.max(0.8, irx * 0.17), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(irisX - irx * 0.1, irisY + iry * 0.24);
        ctx.lineTo(irisX + irx * 0.12, irisY + iry * 0.45);
        ctx.lineTo(irisX - irx * 0.1, irisY + iry * 0.66);
        ctx.lineTo(irisX - irx * 0.32, irisY + iry * 0.45);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.45;
      ctx.stroke();
      ctx.restore();
    }

    if (lidLevel > 0) {
      const lidY = top + (bottom - top) * lidLevel;
      ctx.beginPath();
      ctx.moveTo(x - w - 3, top - 10);
      ctx.lineTo(x + w + 3, top - 10);
      ctx.lineTo(x + w + 3, lidY + slant * 0.35);
      ctx.quadraticCurveTo(x, lidY - 1.4, x - w - 3, lidY - slant * 0.35);
      ctx.closePath();
      ctx.fillStyle = '#efbc91';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - w - 2, lidY - slant * 0.35);
      ctx.quadraticCurveTo(x, lidY - 1.4, x + w + 2, lidY + slant * 0.35);
      ctx.strokeStyle = '#c48763';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - w - 1, lidY - slant * 0.35);
      ctx.quadraticCurveTo(x, lidY - 1.6, x + w + 1, lidY + slant * 0.35);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }

    ctx.restore();

    const outerSide = dir;
    const lx0 = x - w - 0.8;
    const rx0 = x + w + 0.8;
    const tLeft = outerSide < 0 ? lashThick : lashThick * 0.55;
    const tRight = outerSide > 0 ? lashThick : lashThick * 0.55;
    const tMid = lashThick * 0.9;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(lx0, leftY + 0.4);
    ctx.quadraticCurveTo(x - w * 0.1, apexY - tMid * 0.55, rx0, rightY + 0.4);
    ctx.lineTo(rx0, rightY + tRight * 0.45);
    ctx.quadraticCurveTo(x - w * 0.1, apexY + tMid * 0.55, lx0, leftY + tLeft * 0.45);
    ctx.closePath();
    ctx.fill();

    const outerX = x + dir * (w + 0.4);
    const outerY = dir > 0 ? rightY : leftY;
    if (wingStyle === 'cat') {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(outerX - dir * 1.2, outerY - 0.8);
      ctx.quadraticCurveTo(outerX + dir * 2.2 * scaleX, outerY - 1.4, outerX + dir * 4.4 * scaleX, outerY - 3.8);
      ctx.quadraticCurveTo(outerX + dir * 2.1 * scaleX, outerY + 0.7, outerX - dir * 0.8, outerY + 1.4);
      ctx.closePath();
      ctx.fill();
    } else if (wingStyle === 'lash') {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(outerX - dir * 1.4, outerY - 1.0);
      ctx.quadraticCurveTo(outerX + dir * 2.4 * scaleX, outerY - 1.8, outerX + dir * 4.8 * scaleX, outerY - 4.4);
      ctx.quadraticCurveTo(outerX + dir * 2.2 * scaleX, outerY + 0.2, outerX - dir * 0.4, outerY + 1.0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(outerX - dir * 0.4, outerY + 0.6);
      ctx.quadraticCurveTo(outerX + dir * 2.0 * scaleX, outerY + 0.3, outerX + dir * 3.8 * scaleX, outerY - 1.1);
      ctx.quadraticCurveTo(outerX + dir * 1.5 * scaleX, outerY + 1.6, outerX - dir * 0.6, outerY + 1.8);
      ctx.closePath();
      ctx.fill();
    } else if (wingStyle === 'sharp') {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(outerX - dir * 0.8, outerY - 0.6);
      ctx.lineTo(outerX + dir * 3.2 * scaleX, outerY - 2.0);
      ctx.lineTo(outerX - dir * 0.5, outerY + 1.3);
      ctx.closePath();
      ctx.fill();
    }

    if (dollLashes) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      for (const f of [-0.55, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(x + f * w, bottom - 0.2);
        ctx.lineTo(x + f * (w + 1.5), bottom + 2.2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(outerX - dir * 1.2, outerY - 1.5);
      ctx.lineTo(outerX + dir * 3.2 * scaleX, outerY - 3.8);
      ctx.stroke();
    }

    if (lowerLash || smileLower) {
      ctx.strokeStyle = smileLower ? ink : '#4c2b22';
      ctx.lineWidth = smileLower ? 1.8 : 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (smileLower) {
        ctx.moveTo(x - w * 0.82, bottom - 0.4);
        ctx.quadraticCurveTo(x, bottom - 3.4, x + w * 0.82, bottom - 0.4);
      } else {
        ctx.moveTo(x + dir * w * 0.15, bottom + 0.2);
        ctx.quadraticCurveTo(x + dir * w * 0.65, bottom + 0.1, x + dir * w * 0.92, bottom - 1.5);
      }
      ctx.stroke();
    }

    if (crease) {
      const cy = apexY - 1.8;
      ctx.strokeStyle = 'rgba(128, 72, 54, 0.68)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.68, cy + 2.3 - slant * 0.4);
      ctx.quadraticCurveTo(x, cy - 0.8, x + w * 0.68, cy + 2.3 + slant * 0.4);
      ctx.stroke();
    }

    if (underBag) {
      ctx.strokeStyle = 'rgba(138, 82, 68, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.56, bottom + 2.2);
      ctx.quadraticCurveTo(x, bottom + 4.0, x + w * 0.56, bottom + 2.2);
      ctx.stroke();
    }

    if (broodingNick) {
      const sx = x + dir * (w * 0.45);
      ctx.strokeStyle = 'rgba(255, 224, 196, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx + 0.8, apexY - 4.2);
      ctx.lineTo(sx + 0.2, apexY + 0.5);
      ctx.stroke();
      ctx.strokeStyle = '#8b463d';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx, apexY - 4.2);
      ctx.lineTo(sx - 0.6, apexY + 0.5);
      ctx.stroke();
    }
  }
}

function drawTaperedBrow(pts, fill, outline, lw = 1.15) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawCustomBrows(styleId, eyes, center, side, profile, fierce, tired, ink, hairColor = '#3b2718') {
  const baseHair = hairColor || '#3b2718';
  const browFill = faceMixCol(shade(baseHair, 0.64), '#241512', 0.3);
  const browHi = faceMixCol(baseHair, '#fff0d6', 0.22);
  const geom = faceEyeGeometry(center, side, profile);

  if (styleId === 'mono' && !profile) {
    ctx.save();
    ctx.translate(center, 41.8);
    ctx.rotate(fierce ? 0.05 : 0);
    const hw = 21 - Math.abs(side) * 4.5;
    drawTaperedBrow(
      [
        [-hw, 0.6],
        [-hw * 0.55, -2.8],
        [0, -1.3],
        [hw * 0.55, -2.8],
        [hw, 0.6],
        [hw * 0.55, 1.8],
        [0, 2.3],
        [-hw * 0.55, 1.8],
      ],
      browFill,
      ink,
      1.2
    );
    ctx.restore();
    return;
  }

  for (const { x, dir, scaleX } of geom) {
    ctx.save();
    const yOff = styleId === 'raised' ? 38.2 : styleId === 'angry' ? 42.6 : 41.6;
    ctx.translate(x, yOff);
    ctx.scale(dir * scaleX, 1);

    let ang = fierce ? -0.34 : tired ? 0.3 : 0;
    if (styleId === 'angry') ang -= 0.34;
    else if (styleId === 'sharp') ang -= 0.22;
    else if (styleId === 'sad') ang += 0.3;
    else if (styleId === 'worried') ang += 0.26;
    else if (styleId === 'straight') ang = fierce ? -0.18 : 0;
    ctx.rotate(ang);

    if (styleId === 'stub') {
      ctx.beginPath();
      ctx.ellipse(-0.5, 0, 3.8, 2.6, -0.1, 0, Math.PI * 2);
      ctx.fillStyle = browFill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    } else if (styleId === 'thin') {
      ctx.beginPath();
      ctx.moveTo(-7.2, 0.6);
      ctx.quadraticCurveTo(-1.0, -2.5, 7.6, 0.9);
      ctx.quadraticCurveTo(-0.8, -0.5, -7.2, 1.8);
      ctx.closePath();
      ctx.fillStyle = browFill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    } else if (styleId === 'arched') {
      ctx.beginPath();
      ctx.moveTo(-7.6, 1.6);
      ctx.quadraticCurveTo(1.2, -5.0, 8.2, 1.5);
      ctx.quadraticCurveTo(1.0, -2.2, -7.2, 3.2);
      ctx.closePath();
      ctx.fillStyle = browFill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    } else if (styleId === 'curved') {
      ctx.beginPath();
      ctx.moveTo(-7.4, 1.5);
      ctx.quadraticCurveTo(-0.2, -3.4, 7.6, 1.8);
      ctx.quadraticCurveTo(-0.2, -0.8, -6.8, 3.1);
      ctx.closePath();
      ctx.fillStyle = browFill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.stroke();
    } else if (styleId === 'worried') {
      ctx.beginPath();
      ctx.moveTo(-7.5, -1.6);
      ctx.bezierCurveTo(-2.5, -3.2, 2.2, 0.6, 7.6, 1.2);
      ctx.bezierCurveTo(2.0, 2.2, -2.5, -0.6, -7.2, 0.8);
      ctx.closePath();
      ctx.fillStyle = browFill;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    } else if (styleId === 'sharp') {
      drawTaperedBrow(
        [
          [-7.6, 1.2],
          [2.4, -3.4],
          [8.4, 0.8],
          [2.2, -0.8],
          [-6.8, 2.8],
        ],
        browFill,
        ink,
        1.15
      );
    } else if (styleId === 'bushy') {
      drawTaperedBrow(
        [
          [-8.8, 1.6],
          [-7.2, -3.6],
          [-3.5, -2.4],
          [-0.5, -4.0],
          [3.2, -2.6],
          [6.4, -3.1],
          [9.2, 0.8],
          [6.0, 2.5],
          [0.8, 1.7],
          [-5.2, 2.8],
        ],
        browFill,
        ink,
        1.25
      );
      drawTaperedBrow(
        [
          [-6.0, -2.2],
          [-0.8, -2.8],
          [4.0, -1.8],
          [-0.5, -1.1],
        ],
        browHi,
        ink,
        0
      );
    } else if (styleId === 'slit') {
      drawTaperedBrow(
        [
          [-8.0, 0.6],
          [-6.8, -2.3],
          [1.6, -2.2],
          [0.3, 1.7],
          [-7.0, 2.2],
        ],
        browFill,
        ink,
        1.15
      );
      drawTaperedBrow(
        [
          [3.5, -2.0],
          [8.4, 0.4],
          [2.2, 1.5],
        ],
        browFill,
        ink,
        1.15
      );
    } else if (styleId === 'thick') {
      drawTaperedBrow(
        [
          [-8.4, 1.2],
          [-7.2, -3.2],
          [1.4, -3.0],
          [8.4, 0.2],
          [2.2, 2.2],
          [-7.0, 2.6],
        ],
        browFill,
        ink,
        1.25
      );
      drawTaperedBrow(
        [
          [-6.0, -2.0],
          [1.2, -2.0],
          [4.5, -0.6],
          [-5.6, -0.8],
        ],
        browHi,
        ink,
        0
      );
    } else if (styleId === 'short') {
      drawTaperedBrow(
        [
          [-5.2, 0.6],
          [-4.2, -2.1],
          [1.2, -2.0],
          [5.6, 0.3],
          [1.0, 1.6],
          [-4.4, 1.9],
        ],
        browFill,
        ink,
        1.1
      );
    } else if (styleId === 'straight') {
      drawTaperedBrow(
        [
          [-8.0, 0.4],
          [-7.2, -1.9],
          [3.5, -1.8],
          [8.2, -0.2],
          [3.2, 1.3],
          [-7.2, 1.7],
        ],
        browFill,
        ink,
        1.1
      );
    } else {
      drawTaperedBrow(
        [
          [-8.0, 0.8],
          [-6.8, -2.2],
          [1.8, -2.3],
          [8.2, 0.6],
          [2.0, 1.4],
          [-6.8, 2.1],
        ],
        browFill,
        ink,
        1.15
      );
    }
    ctx.restore();
  }
}

function drawLipShadow(x, y, w = 3.2) {
  ctx.strokeStyle = 'rgba(166, 98, 74, 0.52)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x, y + 1.0, x + w, y);
  ctx.stroke();
}

function drawOpenCavity(pathFn, x, topY, botY, w, ink, showTeeth = true, showTongue = true) {
  ctx.save();
  ctx.beginPath();
  pathFn();
  ctx.fillStyle = '#4c1d1c';
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (showTeeth) {
    ctx.fillStyle = '#fff7e6';
    ctx.fillRect(x - w - 2, topY - 1, w * 2 + 4, 2.4);
  }
  if (showTongue) {
    ctx.fillStyle = '#c85c5c';
    ctx.beginPath();
    ctx.ellipse(x, botY + 0.6, w * 0.72, Math.max(2.0, (botY - topY) * 0.44), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.55;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawCustomMouth(styleId, x, state, open, ink) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (state === 'low health' || state === 'hurt') {
    drawOpenCavity(
      () => {
        ctx.moveTo(x - 5.2, 71.5);
        ctx.quadraticCurveTo(x, 66.8, x + 5.2, 71.5);
        ctx.quadraticCurveTo(x, 70.2, x - 5.2, 71.5);
        ctx.closePath();
      },
      x,
      67.6,
      71.5,
      5.2,
      ink,
      true,
      false
    );
    ctx.restore();
    return;
  }
  if (styleId === 'nekomimi') {
    ctx.fillStyle = 'rgba(208, 102, 108, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x, 71.3, 1.8, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a261f';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 6.2, 68.4);
    ctx.quadraticCurveTo(x - 3.1, 73.6, x, 69.2);
    ctx.quadraticCurveTo(x + 3.1, 73.6, x + 6.2, 68.4);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (open) {
    drawOpenCavity(
      () => {
        ctx.roundRect(x - 4.4, 67.6, 8.8, 4.6, 2.2);
      },
      x,
      67.6,
      72.2,
      4.4,
      ink,
      true,
      true
    );
    ctx.restore();
    return;
  }

  const lineCol = '#4a261f';
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.9;

  switch (styleId) {
    case 'm_default':
      ctx.beginPath();
      ctx.moveTo(x - 4.5, 70.0);
      ctx.quadraticCurveTo(x, 71.6, x + 4.5, 69.6);
      ctx.stroke();
      drawLipShadow(x, 73.0, 2.4);
      break;
    case 'f_default':
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(x - 4.0, 69.8);
      ctx.quadraticCurveTo(x, 71.8, x + 4.0, 69.6);
      ctx.stroke();
      drawLipShadow(x, 73.1, 2.2);
      break;
    case 'm_grin':
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x - 6.8, 68.6);
      ctx.quadraticCurveTo(x, 74.0, x + 6.8, 68.4);
      ctx.stroke();
      drawLipShadow(x, 73.6, 3.0);
      break;
    case 'f_smile':
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(x - 5.2, 69.2);
      ctx.quadraticCurveTo(x, 73.2, x + 5.2, 69.2);
      ctx.stroke();
      drawLipShadow(x, 73.4, 2.4);
      break;
    case 'f_grin':
      ctx.lineWidth = 1.85;
      ctx.beginPath();
      ctx.moveTo(x - 6.4, 68.4);
      ctx.bezierCurveTo(x - 2.6, 73.2, x + 2.6, 73.2, x + 6.4, 68.0);
      ctx.stroke();
      drawLipShadow(x, 73.6, 2.6);
      break;
    case 'f_happy':
      drawOpenCavity(
        () => {
          ctx.moveTo(x - 6.4, 68.2);
          ctx.quadraticCurveTo(x, 69.2, x + 6.4, 68.2);
          ctx.quadraticCurveTo(x + 4.4, 75.4, x, 75.4);
          ctx.quadraticCurveTo(x - 4.4, 75.4, x - 6.4, 68.2);
          ctx.closePath();
        },
        x,
        68.2,
        75.2,
        6.4,
        ink,
        true,
        true
      );
      break;
    case 'm_smirk':
      ctx.beginPath();
      ctx.moveTo(x - 5.0, 70.6);
      ctx.quadraticCurveTo(x + 1.2, 71.4, x + 6.4, 67.2);
      ctx.stroke();
      drawLipShadow(x + 0.6, 73.0, 2.2);
      break;
    case 'f_smirk':
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(x - 4.2, 70.4);
      ctx.bezierCurveTo(x - 0.5, 71.4, x + 2.8, 70.6, x + 5.6, 68.0);
      ctx.stroke();
      drawLipShadow(x + 0.5, 72.8, 2.0);
      break;
    case 'm_wry':
      ctx.beginPath();
      ctx.moveTo(x - 5.4, 70.2);
      ctx.lineTo(x + 1.5, 70.2);
      ctx.quadraticCurveTo(x + 4.6, 70.2, x + 5.8, 68.0);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 6.8, 67.4);
      ctx.lineTo(x + 7.2, 69.5);
      ctx.stroke();
      break;
    case 'm_crooked':
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x - 6.0, 72.0);
      ctx.quadraticCurveTo(x - 1.5, 69.2, x + 1.5, 70.4);
      ctx.quadraticCurveTo(x + 4.2, 71.2, x + 6.0, 68.2);
      ctx.stroke();
      break;
    case 'm_frown':
      ctx.beginPath();
      ctx.moveTo(x - 5.6, 71.8);
      ctx.quadraticCurveTo(x, 68.4, x + 5.6, 71.8);
      ctx.stroke();
      drawLipShadow(x, 73.2, 2.5);
      break;
    case 'f_frown':
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(x - 4.2, 71.4);
      ctx.quadraticCurveTo(x, 69.0, x + 4.2, 71.4);
      ctx.stroke();
      drawLipShadow(x, 73.0, 2.0);
      break;
    case 'm_scowl':
      ctx.lineWidth = 2.15;
      ctx.beginPath();
      ctx.moveTo(x - 6.0, 72.6);
      ctx.lineTo(x - 1.6, 68.6);
      ctx.lineTo(x + 1.6, 68.6);
      ctx.lineTo(x + 6.0, 72.6);
      ctx.stroke();
      break;
    case 'm_line':
      ctx.beginPath();
      ctx.moveTo(x - 5.6, 70.2);
      ctx.lineTo(x + 5.6, 70.2);
      ctx.stroke();
      drawLipShadow(x, 72.6, 2.4);
      break;
    case 'm_clench':
      ctx.beginPath();
      ctx.roundRect(x - 6.2, 68.2, 12.4, 4.2, 1.8);
      ctx.fillStyle = '#fff7e6';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#6b473d';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(x - 5.2, 70.3);
      ctx.lineTo(x + 5.2, 70.3);
      for (const dx of [-2.4, 0, 2.4]) {
        ctx.moveTo(x + dx, 68.6);
        ctx.lineTo(x + dx, 72.0);
      }
      ctx.stroke();
      break;
    case 'm_open_grin':
      drawOpenCavity(
        () => {
          ctx.moveTo(x - 6.8, 68.0);
          ctx.lineTo(x + 6.8, 68.0);
          ctx.quadraticCurveTo(x + 5.4, 74.8, x, 74.8);
          ctx.quadraticCurveTo(x - 5.4, 74.8, x - 6.8, 68.0);
          ctx.closePath();
        },
        x,
        68.0,
        74.6,
        6.8,
        ink,
        true,
        true
      );
      break;
    case 'f_giggle':
      drawOpenCavity(
        () => {
          ctx.moveTo(x - 4.6, 68.5);
          ctx.quadraticCurveTo(x, 69.2, x + 4.6, 68.5);
          ctx.quadraticCurveTo(x + 3.6, 73.6, x, 73.6);
          ctx.quadraticCurveTo(x - 3.6, 73.6, x - 4.6, 68.5);
          ctx.closePath();
        },
        x,
        68.5,
        73.5,
        4.6,
        ink,
        true,
        true
      );
      break;
    case 'm_fang':
      ctx.beginPath();
      ctx.moveTo(x - 5.6, 69.4);
      ctx.quadraticCurveTo(x, 72.8, x + 5.6, 68.8);
      ctx.stroke();
      ctx.fillStyle = '#fff9eb';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(x + 2.0, 69.8);
      ctx.lineTo(x + 3.8, 73.8);
      ctx.lineTo(x + 5.2, 69.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'f_fang':
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(x - 4.6, 69.6);
      ctx.quadraticCurveTo(x, 72.4, x + 4.6, 69.2);
      ctx.stroke();
      ctx.fillStyle = '#fff9eb';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x + 1.6, 70.0);
      ctx.lineTo(x + 2.9, 72.8);
      ctx.lineTo(x + 4.0, 69.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'm_snarl':
      drawOpenCavity(
        () => {
          ctx.moveTo(x - 6.2, 72.2);
          ctx.quadraticCurveTo(x - 2.2, 67.2, x + 2.2, 68.0);
          ctx.lineTo(x + 6.2, 70.6);
          ctx.quadraticCurveTo(x + 1.2, 72.4, x - 6.2, 72.2);
          ctx.closePath();
        },
        x,
        67.8,
        72.2,
        6.2,
        ink,
        true,
        false
      );
      ctx.fillStyle = '#fff9eb';
      ctx.beginPath();
      ctx.moveTo(x - 3.6, 69.0);
      ctx.lineTo(x - 2.4, 71.6);
      ctx.lineTo(x - 1.2, 69.0);
      ctx.closePath();
      ctx.fill();
      break;
    case 'm_pursed':
      ctx.beginPath();
      ctx.moveTo(x - 3.4, 70.2);
      ctx.quadraticCurveTo(x, 69.0, x + 3.4, 70.2);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 4.2, 69.4);
      ctx.lineTo(x - 4.0, 71.0);
      ctx.moveTo(x + 4.2, 69.4);
      ctx.lineTo(x + 4.0, 71.0);
      ctx.stroke();
      break;
    case 'f_pout':
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 3.2, 70.4);
      ctx.quadraticCurveTo(x, 68.4, x + 3.2, 70.4);
      ctx.stroke();
      drawLipShadow(x, 72.6, 2.2);
      break;
    case 'm_shout':
      drawOpenCavity(
        () => {
          ctx.roundRect(x - 4.8, 67.2, 9.6, 7.2, 3.0);
        },
        x,
        67.2,
        74.4,
        4.8,
        ink,
        true,
        true
      );
      break;
    case 'm_yawn':
      drawOpenCavity(
        () => {
          ctx.ellipse(x, 70.8, 4.0, 4.8, 0, 0, Math.PI * 2);
        },
        x,
        66.0,
        75.6,
        4.0,
        ink,
        false,
        true
      );
      break;
    case 'f_oh':
      drawOpenCavity(
        () => {
          ctx.ellipse(x, 70.4, 2.9, 3.2, 0, 0, Math.PI * 2);
        },
        x,
        67.2,
        73.6,
        2.9,
        ink,
        false,
        true
      );
      break;
    case 'f_parted':
      ctx.fillStyle = 'rgba(216, 118, 120, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, 70.5, 4.4, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      drawOpenCavity(
        () => {
          ctx.ellipse(x, 70.3, 3.5, 1.9, 0, 0, Math.PI * 2);
        },
        x,
        68.4,
        72.2,
        3.5,
        ink,
        true,
        false
      );
      break;
    case 'f_shy':
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(x - 3.2, 70.6);
      ctx.quadraticCurveTo(x - 0.6, 71.8, x + 2.8, 69.6);
      ctx.stroke();
      break;
    case 'f_tiny':
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(x - 1.8, 70.2);
      ctx.quadraticCurveTo(x, 71.4, x + 1.8, 70.2);
      ctx.stroke();
      break;
    case 'f_kiss':
      ctx.fillStyle = 'rgba(220, 112, 122, 0.55)';
      ctx.beginPath();
      ctx.ellipse(x, 70.4, 3.4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b2c2a';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(x - 2.4, 68.6);
      ctx.quadraticCurveTo(x + 1.6, 69.2, x - 0.2, 70.3);
      ctx.quadraticCurveTo(x + 1.6, 71.4, x - 2.4, 72.0);
      ctx.stroke();
      break;
    case 'f_wavy':
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 5.6, 70.2);
      ctx.quadraticCurveTo(x - 2.8, 67.6, x, 70.2);
      ctx.quadraticCurveTo(x + 2.8, 72.8, x + 5.6, 70.2);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(x - 4.2, 70.0);
      ctx.quadraticCurveTo(x, 72.0, x + 4.2, 69.4);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawTaperedScar(x1, y1, x2, y2, width, notch = false) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * 0.9, y1 + ny * 0.9);
  ctx.quadraticCurveTo(mx + nx * (width + 1.1), my + ny * (width + 1.1), x2 + nx * 0.9, y2 + ny * 0.9);
  ctx.quadraticCurveTo(mx + nx * 0.3, my + ny * 0.3, x1 + nx * 0.9, y1 + ny * 0.9);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 224, 196, 0.72)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx + nx * width, my + ny * width, x2, y2);
  ctx.quadraticCurveTo(mx - nx * width, my - ny * width, x1, y1);
  ctx.closePath();
  ctx.fillStyle = '#994c42';
  ctx.fill();

  ctx.strokeStyle = '#6f322c';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(x1 + dx * 0.15, y1 + dy * 0.15);
  ctx.lineTo(x2 - dx * 0.15, y2 - dy * 0.15);
  ctx.stroke();

  if (notch) {
    ctx.strokeStyle = '#8b4238';
    ctx.lineWidth = 0.95;
    for (const f of [0.34, 0.66]) {
      const px = x1 + dx * f;
      const py = y1 + dy * f;
      ctx.beginPath();
      ctx.moveTo(px - nx * (width + 1.2), py - ny * (width + 1.2));
      ctx.lineTo(px + nx * (width + 1.2), py + ny * (width + 1.2));
      ctx.stroke();
    }
  }
}

function drawBlemish(id, i, center, side, profile) {
  if (!id || id === 'none' || i > 4) return;
  ctx.save();
  ctx.lineCap = 'round';
  const leftEye = faceEyeSlot(center, side, profile, 'l');
  const rightEye = faceEyeSlot(center, side, profile, 'r');
  const noseX = center + side * (profile ? 4 : 4.5);

  if (id === 'scar_eye_l' || id === 'scar_eye_r') {
    const slot = id === 'scar_eye_l' ? leftEye : rightEye;
    if (slot.visible) {
      drawTaperedScar(slot.x - 1.8 * slot.scaleX, 41.5, slot.x + 2.2 * slot.scaleX, 66.8, 1.35, true);
    }
  } else if (id === 'scar_cheek_l' || id === 'scar_cheek_r') {
    const slot = id === 'scar_cheek_l' ? leftEye : rightEye;
    if (slot.visible) {
      drawTaperedScar(slot.x - 5.2 * slot.scaleX, 60.4, slot.x + 5.2 * slot.scaleX, 65.4, 1.25, true);
    }
  } else if (id === 'scar_cross') {
    if (rightEye.visible) {
      const cx = rightEye.x - 0.8 * rightEye.scaleX;
      const sx = rightEye.scaleX;
      drawTaperedScar(cx - 4.8 * sx, 59.4, cx + 4.8 * sx, 65.8, 1.15, false);
      drawTaperedScar(cx + 4.6 * sx, 59.6, cx - 4.6 * sx, 65.6, 1.1, false);
    }
  } else if (id === 'scar_nose') {
    drawTaperedScar(noseX - 5.2 * (profile ? 0.6 : 1), 60.8, noseX + 5.2 * (profile ? 0.6 : 1), 59.6, 1.25, true);
  } else if (id === 'scar_lip') {
    const lx = noseX + (profile ? 1.5 : 3.2);
    drawTaperedScar(lx - 0.4, 65.6, lx + 0.6, 74.6, 1.1, false);
  } else if (id === 'freckles') {
    const spots = [
      [-13.5, 62.6, 0.95],
      [-10.8, 61.5, 1.25],
      [-9.0, 64.2, 0.85],
      [-14.6, 65.1, 1.05],
      [-11.8, 65.6, 0.78],
      [-3.2, 61.8, 0.8],
      [0.4, 61.2, 0.9],
      [3.4, 62.0, 0.78],
      [9.0, 62.4, 1.15],
      [11.6, 61.6, 0.9],
      [13.4, 64.3, 1.22],
      [10.4, 65.4, 0.82],
      [14.8, 65.6, 0.95],
    ];
    ctx.fillStyle = '#a66242';
    for (const [dx, dy, r] of spots) {
      if (profile && Math.sign(dx) === -Math.sign(side)) continue;
      const sx = profile ? 0.55 : 1 - Math.abs(side) * 0.22;
      ctx.beginPath();
      ctx.arc(center + dx * sx + side * 2.0, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'mole_eye_l' || id === 'mole_eye_r') {
    const slot = id === 'mole_eye_l' ? leftEye : rightEye;
    if (slot.visible) {
      ctx.fillStyle = 'rgba(130, 74, 58, 0.35)';
      ctx.beginPath();
      ctx.arc(slot.x + slot.dir * 1.4, 64.0, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#361e19';
      ctx.beginPath();
      ctx.arc(slot.x + slot.dir * 1.4, 64.0, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'mole_lip') {
    const mx = noseX + (profile ? 2.5 : 5.2);
    ctx.fillStyle = 'rgba(130, 74, 58, 0.35)';
    ctx.beginPath();
    ctx.arc(mx, 72.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#361e19';
    ctx.beginPath();
    ctx.arc(mx, 72.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'blush_lines') {
    const slots = faceEyeGeometry(center, side, profile);
    for (const { x, scaleX } of slots) {
      ctx.fillStyle = 'rgba(235, 118, 124, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, 64.6, 6.4 * scaleX, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 78, 90, 0.78)';
      ctx.lineWidth = 1.25;
      for (const dx of [-3.2, 0, 3.2]) {
        ctx.beginPath();
        ctx.moveTo(x + dx * scaleX, 63.0);
        ctx.lineTo(x + (dx - 1.5) * scaleX, 66.2);
        ctx.stroke();
      }
    }
  } else if (id === 'birthmark_cheek') {
    if (leftEye.visible) {
      const bx = leftEye.x + 1.0 * leftEye.scaleX;
      const sx = leftEye.scaleX;
      ctx.fillStyle = 'rgba(148, 72, 74, 0.28)';
      ctx.beginPath();
      ctx.ellipse(bx, 64.4, 6.2 * sx, 4.1, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(130, 58, 62, 0.44)';
      ctx.beginPath();
      ctx.moveTo(bx - 4.0 * sx, 63.5);
      ctx.quadraticCurveTo(bx, 61.0, bx + 4.4 * sx, 64.0);
      ctx.quadraticCurveTo(bx + 2.0 * sx, 67.4, bx - 3.6 * sx, 66.0);
      ctx.closePath();
      ctx.fill();
    }
  } else if (id === 'bruise_cheek') {
    if (rightEye.visible) {
      const bx = rightEye.x;
      const sx = rightEye.scaleX;
      ctx.fillStyle = 'rgba(146, 118, 64, 0.24)';
      ctx.beginPath();
      ctx.ellipse(bx, 63.6, 6.6 * sx, 4.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(96, 56, 108, 0.44)';
      ctx.beginPath();
      ctx.ellipse(bx - 0.5 * sx, 63.4, 4.6 * sx, 2.9, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(72, 38, 86, 0.35)';
      ctx.beginPath();
      ctx.ellipse(bx + 0.8 * sx, 64.0, 2.4 * sx, 1.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'crack_paint') {
    const slots = faceEyeGeometry(center, side, profile);
    for (const { x, dir, scaleX } of slots) {
      ctx.save();
      ctx.translate(x, 63.5);
      ctx.scale(dir * scaleX, 1);
      ctx.fillStyle = '#2d2120';
      ctx.beginPath();
      ctx.moveTo(-4.8, -0.8);
      ctx.lineTo(1.2, -1.8);
      ctx.lineTo(5.6, 0.6);
      ctx.lineTo(1.0, 0.4);
      ctx.lineTo(-4.4, 1.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9e3536';
      ctx.beginPath();
      ctx.moveTo(-3.2, 2.0);
      ctx.lineTo(1.2, 1.4);
      ctx.lineTo(4.4, 3.0);
      ctx.lineTo(0.8, 2.8);
      ctx.lineTo(-2.8, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawLensGlare(cx, cy, rx, ry, isRect) {
  ctx.save();
  ctx.beginPath();
  if (isRect) ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, 2.4);
  else ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.75, cy + ry * 0.9);
  ctx.lineTo(cx + rx * 0.1, cy - ry * 1.1);
  ctx.lineTo(cx + rx * 0.48, cy - ry * 1.1);
  ctx.lineTo(cx - rx * 0.38, cy + ry * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(cx + rx * 0.12, cy + ry * 0.9);
  ctx.lineTo(cx + rx * 0.65, cy - ry * 1.1);
  ctx.lineTo(cx + rx * 0.85, cy - ry * 1.1);
  ctx.lineTo(cx + rx * 0.32, cy + ry * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFaceAcc(ids, i, center, side, profile, ink) {
  if (!ids.length || i > 4) return;
  const geom = faceEyeGeometry(center, side, profile);
  const leftEye = faceEyeSlot(center, side, profile, 'l');
  const rightEye = faceEyeSlot(center, side, profile, 'r');
  const ears = faceEarPositions(i, side, profile);
  const mx = center + side * (profile ? 3 : 5);
  ctx.save();

  for (const id of ids) {
    if (id === 'hairpin_cross') continue; // Rendered after frontHair in drawFaceAccOverHair

    if (id === 'earring_hoop') {
      for (const ear of ears) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(ear.x, ear.y + 4.4, 3.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#e6be6a';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#fff5cf';
        ctx.beginPath();
        ctx.arc(ear.x - 1.4, ear.y + 2.6, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'earring_stud') {
      for (const ear of ears) {
        ctx.fillStyle = '#e8f4ff';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(ear.x, ear.y + 1.2, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ear.x - 0.6, ear.y + 0.6, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'earring_drop') {
      for (const ear of ears) {
        ctx.fillStyle = '#6ad4e8';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ear.x, ear.y + 1.4);
        ctx.lineTo(ear.x + 2.8, ear.y + 6.6);
        ctx.lineTo(ear.x, ear.y + 10.6);
        ctx.lineTo(ear.x - 2.8, ear.y + 6.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e6be6a';
        ctx.beginPath();
        ctx.arc(ear.x, ear.y + 1.6, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dffaff';
        ctx.beginPath();
        ctx.moveTo(ear.x, ear.y + 3.2);
        ctx.lineTo(ear.x - 1.3, ear.y + 6.4);
        ctx.lineTo(ear.x, ear.y + 6.4);
        ctx.closePath();
        ctx.fill();
      }
    } else if (id === 'ear_cuff') {
      for (const ear of ears) {
        const dir = ear.side;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ear.x - dir * 0.4, ear.y - 4.2, 3.8, dir > 0 ? -0.9 : Math.PI - 0.7, dir > 0 ? 0.7 : Math.PI + 0.9);
        ctx.stroke();
        ctx.strokeStyle = '#dde3ec';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
    } else if (id === 'nose_ring') {
      const nx = mx + (profile ? 2.5 : 2.0);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(nx, 65.2, 2.3, -0.4, Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (id === 'nose_stud') {
      const nx = mx + (profile ? 2.8 : 2.4);
      ctx.fillStyle = '#edf6ff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(nx, 63.8, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'lip_ring') {
      const lx = mx - (profile ? 1.5 : 3.2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(lx, 72.3, 2.1, -0.3, Math.PI * 1.35);
      ctx.stroke();
      ctx.strokeStyle = '#e2e6ee';
      ctx.lineWidth = 1.45;
      ctx.stroke();
    } else if (id === 'monocle') {
      if (rightEye.visible) {
        const rx = 8.4 * rightEye.scaleX;
        const ry = 8.2;
        const ex = rightEye.x;
        const ey = 55.2;
        ctx.fillStyle = 'rgba(186, 228, 255, 0.25)';
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        drawLensGlare(ex, ey, rx, ry, false);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#e6be6a';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#fff5cf';
        ctx.beginPath();
        ctx.arc(ex - rx * 0.55, ey - ry * 0.55, 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c89b44';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(ex + rx * 0.96, ey + 1.5);
        ctx.quadraticCurveTo(ex + rx + 3.2, ey + 13, ex + rx * 0.6, ey + 24);
        ctx.stroke();
        ctx.fillStyle = '#f2d382';
        for (const [bx, by] of [
          [ex + rx + 1.4, ey + 8],
          [ex + rx + 1.9, ey + 14.5],
          [ex + rx * 0.85, ey + 20.5],
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (id === 'glasses_round' || id === 'glasses_rect') {
      const isRect = id === 'glasses_rect';
      const ey = 55.2;
      const ry = isRect ? 6.6 : 8.2;

      ctx.strokeStyle = '#2d2320';
      ctx.lineWidth = 1.85;
      ctx.lineCap = 'round';
      if (profile) {
        const ex = geom[0].x;
        const rx = (isRect ? 8.6 : 8.4) * geom[0].scaleX;
        ctx.beginPath();
        ctx.moveTo(ex - side * rx, ey - 1.0);
        ctx.lineTo(ears[0].x, ears[0].y - 5.0);
        ctx.stroke();
      } else {
        const lrx = (isRect ? 8.6 : 8.4) * leftEye.scaleX;
        const rrx = (isRect ? 8.6 : 8.4) * rightEye.scaleX;
        ctx.beginPath();
        ctx.moveTo(leftEye.x + lrx, ey - 1.0);
        ctx.quadraticCurveTo((leftEye.x + lrx + rightEye.x - rrx) * 0.5, ey - 3.0, rightEye.x - rrx, ey - 1.0);
        ctx.stroke();
        for (const ear of ears) {
          const targetEye = ear.side < 0 ? leftEye : rightEye;
          const trx = (isRect ? 8.6 : 8.4) * targetEye.scaleX;
          ctx.beginPath();
          ctx.moveTo(targetEye.x + ear.side * trx, ey - 1.2);
          ctx.lineTo(ear.x, ear.y - 4.8);
          ctx.stroke();
        }
      }

      for (const { x, scaleX } of geom) {
        const rx = (isRect ? 8.6 : 8.4) * scaleX;
        ctx.fillStyle = 'rgba(198, 232, 255, 0.24)';
        ctx.beginPath();
        if (isRect) ctx.roundRect(x - rx, ey - ry, rx * 2, ry * 2, 2.4);
        else ctx.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        drawLensGlare(x, ey, rx, ry, isRect);

        ctx.strokeStyle = '#2d2320';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (isRect) ctx.roundRect(x - rx, ey - ry, rx * 2, ry * 2, 2.4);
        else ctx.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 240, 218, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x - rx * 0.55, ey - ry + 0.5);
        ctx.lineTo(x + rx * 0.35, ey - ry + 0.5);
        ctx.stroke();
      }
    } else if (id === 'eyepatch_l' || id === 'eyepatch_r') {
      const slot = id === 'eyepatch_l' ? leftEye : rightEye;
      if (slot.visible) {
        const ex = slot.x;
        const ey = 55.2;
        const sx = slot.scaleX;
        const rx = 9.0 * sx;
        const ry = 7.4;

        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        if (profile) {
          ctx.moveTo(ex + side * 4, ey - 1.5);
          ctx.quadraticCurveTo(ex - side * 8, ey - 4, ears[0].x, ears[0].y - 6);
        } else {
          const sgn = id === 'eyepatch_l' ? -1 : 1;
          ctx.moveTo(ex - sgn * 14, ey - 11.5);
          ctx.quadraticCurveTo(ex, ey - 2.0, ex + sgn * 15, ey + 2.0);
        }
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#2e2321';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#1b1312';
        ctx.fillRect(ex - rx - 2, ey + 0.5, rx * 2 + 4, ry + 2);
        ctx.fillStyle = '#56433d';
        ctx.beginPath();
        ctx.ellipse(ex - rx * 0.22, ey - ry * 0.42, rx * 0.52, ry * 0.25, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (id === 'bandage_nose') {
      const bx = center + side * 3.2;
      const bw = profile ? 11 : 16.5;
      ctx.save();
      ctx.translate(bx, 60.8);
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -2.8, bw, 5.6, 2.2);
      ctx.fillStyle = '#f2e4ca';
      ctx.fill();
      ctx.strokeStyle = '#9f835e';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = '#fff5e2';
      ctx.strokeStyle = '#c5ac87';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.22, -2.0, bw * 0.44, 4.0, 1.0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b99d77';
      for (const dx of [-bw * 0.36, bw * 0.36]) {
        for (const dy of [-0.9, 0.9]) {
          ctx.beginPath();
          ctx.arc(dx, dy, 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (id === 'bandage_cheek') {
      if (rightEye.visible) {
        ctx.save();
        ctx.translate(rightEye.x + 1.0 * rightEye.scaleX, 65.2);
        ctx.rotate(-0.22);
        const bw = 13.4 * rightEye.scaleX;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, -2.5, bw, 5.0, 2.0);
        ctx.fillStyle = '#f2e4ca';
        ctx.fill();
        ctx.strokeStyle = '#9f835e';
        ctx.lineWidth = 1.15;
        ctx.stroke();
        ctx.fillStyle = '#fff5e2';
        ctx.strokeStyle = '#c5ac87';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(-bw * 0.22, -1.7, bw * 0.44, 3.4, 0.9);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawFaceAccOverHair(ids, i, center, side, profile, ink) {
  if (!ids.length || i > 4 || !ids.includes('hairpin_cross')) return;
  ctx.save();
  const px = profile ? (side > 0 ? 78 : 50) : center + 16.5 - Math.abs(side) * 3.5;
  const py = 35.5;
  ctx.translate(px, py);
  ctx.rotate(profile ? (side > 0 ? 0.12 : -0.12) : 0.14);

  const drawBar = angle => {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.roundRect(-6.4, -1.6, 12.8, 3.2, 1.4);
    ctx.fillStyle = '#e8c166';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff6cf';
    ctx.fillRect(-4.2, -0.9, 6.2, 0.9);
    ctx.restore();
  };
  drawBar(0.46);
  drawBar(-0.46);
  ctx.restore();
}
