// Face features: eyes, brows, mouths, blemishes and face accessories.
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

function drawRoundRect(x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCustomEyes(styleId, o, eyes, center, side, profile, gaze, ink) {
  const isFem = styleId.startsWith('f_') || o.gender === 'Female';
  const irisCol = o.cid === 'knight' ? '#6099c0' : isFem ? '#c96f8f' : '#68a796';

  if (styleId === 'nekomimi' || styleId === 'f_crescent') {
    for (const sign of eyes) {
      const x = center + sign * (14 - Math.abs(side) * 6);
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = styleId === 'nekomimi' ? 3.2 : 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (styleId === 'nekomimi') {
        const dir = -sign || side || 1; // points inward: > <
        // >.< squeezed happy anime eyes
        ctx.moveTo(x - dir * 7, 49);
        ctx.lineTo(x + dir * 5, 55);
        ctx.lineTo(x - dir * 7, 61);
      } else {
        ctx.moveTo(x - 7, 56);
        ctx.quadraticCurveTo(x, 46, x + 7, 56);
      }
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  for (const sign of eyes) {
    const x = center + sign * (14 - Math.abs(side) * 6);
    const dir = sign || -side || 1;
    let w = profile ? 7 : (isFem ? 10 : 9) - Math.max(0, -sign * side * 2);
    let top = 50;
    let bottom = isFem ? 63 : 61;
    let slant = 0;
    let lash = isFem ? 2.6 : 2.5;
    let irisScale = 1;
    let sparkle = false;
    let star = false;
    let pupilOnly = false;
    let lid = false;

    switch (styleId) {
      case 'm_sharp':
      case 'f_almond_sharp':
        top = 51;
        bottom = 60;
        slant = -2.5 * dir;
        lash = 3.1;
        break;
      case 'm_narrow':
        top = 53;
        bottom = 59;
        lash = 2.8;
        break;
      case 'm_fierce':
      case 'm_hawk':
        top = 51;
        bottom = 59;
        slant = -3.8 * dir;
        lash = 3.2;
        irisScale = 0.85;
        break;
      case 'm_tired':
      case 'm_sleepy':
      case 'f_half_lid':
        top = 54;
        bottom = 62;
        lid = true;
        break;
      case 'm_stoic':
        top = 52;
        bottom = 60;
        break;
      case 'm_wide':
      case 'f_wide':
      case 'f_doll':
        w += 1;
        top = 47;
        bottom = 64;
        irisScale = 1.15;
        break;
      case 'm_scar_brow':
        top = 51;
        bottom = 60;
        slant = -2 * dir;
        break;
      case 'm_slanted':
      case 'f_tsurime':
        top = 50;
        bottom = 61;
        slant = -3.5 * dir;
        lash = 3.0;
        break;
      case 'm_round':
      case 'f_doe':
        top = 48;
        bottom = 63;
        irisScale = 1.12;
        break;
      case 'm_smirk':
        top = 53;
        bottom = 60;
        slant = -1.8 * dir;
        break;
      case 'm_diamond':
        top = 49;
        bottom = 61;
        irisScale = 0.8;
        break;
      case 'm_hollow':
        top = 49;
        bottom = 62;
        pupilOnly = true;
        break;
      case 'f_cat':
        top = 49;
        bottom = 62;
        slant = -2.2 * dir;
        lash = 3.4;
        break;
      case 'f_lash':
        top = 49;
        bottom = 63;
        lash = 3.5;
        break;
      case 'f_sparkle':
        top = 48;
        bottom = 64;
        sparkle = true;
        break;
      case 'f_droopy':
      case 'f_shy':
        top = 51;
        bottom = 63;
        slant = 2.6 * dir;
        break;
      case 'f_almond':
        top = 50;
        bottom = 62;
        break;
      case 'f_star':
        top = 48;
        bottom = 64;
        star = true;
        break;
      default:
        break;
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - w, top + 2 - slant);
    ctx.quadraticCurveTo(x - 1, top - 7, x + w, top + slant);
    ctx.quadraticCurveTo(x + w - 1, bottom, x, bottom);
    ctx.quadraticCurveTo(x - w + 2, bottom, x - w, top + 2 - slant);
    ctx.closePath();
    ctx.fillStyle = '#fff5e7';
    ctx.fill();
    ctx.clip();

    const iris = x + side * 2 + gaze * 2;
    const iw = 10 * irisScale;
    const ih = Math.max(8, bottom - top + 1) * irisScale;
    if (pupilOnly) {
      drawRoundRect(iris - 2.5, (top + bottom) / 2 - 3, 5, 6, 2.5, ink);
    } else {
      drawRoundRect(iris - iw / 2, top - 2, iw, ih, 4, ink);
      drawRoundRect(iris - iw * 0.35, top + 2, iw * 0.7, ih * 0.72, 2, irisCol);
      drawRoundRect(iris - 2, top + 1, 4, Math.min(8, ih * 0.55), 2, ink);
      drawRoundRect(iris - 3, top + 1, 3, 3, 1, '#fff9e6');
      if (sparkle) drawRoundRect(iris + 1.2, bottom - 5, 2.2, 2.2, 1, '#fff9e6');
      if (star) {
        ctx.fillStyle = '#fff6c2';
        ctx.beginPath();
        ctx.moveTo(iris, top + 3);
        ctx.lineTo(iris + 1.6, top + 6.5);
        ctx.lineTo(iris + 4.5, top + 7.5);
        ctx.lineTo(iris + 1.6, top + 8.5);
        ctx.lineTo(iris, top + 12);
        ctx.lineTo(iris - 1.6, top + 8.5);
        ctx.lineTo(iris - 4.5, top + 7.5);
        ctx.lineTo(iris - 1.6, top + 6.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (lid) {
      ctx.fillStyle = '#e7af84';
      ctx.fillRect(x - w - 2, top - 8, w * 2 + 4, 12);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(x - w - 1, top + 1 - slant);
    ctx.quadraticCurveTo(x - 1, top - 8, x + w + 1, top - 1 + slant);
    ctx.strokeStyle = ink;
    ctx.lineWidth = lash;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (styleId === 'f_cat' || styleId === 'f_lash') {
      ctx.beginPath();
      ctx.moveTo(x + dir * (w + 0.5), top + (dir > 0 ? slant : -slant));
      ctx.lineTo(x + dir * (w + 4.5), top - 3.5);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    if (styleId === 'm_tired' || styleId === 'm_sleepy') {
      ctx.beginPath();
      ctx.moveTo(x - 5, bottom + 2.2);
      ctx.quadraticCurveTo(x, bottom + 3.8, x + 5, bottom + 2.2);
      ctx.strokeStyle = '#9a654b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
}

function drawCustomBrows(styleId, eyes, center, side, profile, fierce, tired, ink) {
  if (styleId === 'mono' && !profile) {
    ctx.save();
    ctx.translate(center, 42);
    ctx.rotate(fierce ? 0.08 : 0);
    drawRoundRect(-22, -2.5, 44, 5, 2, ink);
    ctx.restore();
    return;
  }
  for (const sign of eyes) {
    const dir = sign || -side || 1;
    ctx.save();
    ctx.translate(center + sign * (14 - Math.abs(side) * 6), styleId === 'raised' ? 38.5 : 42);
    let ang = dir * (fierce ? -0.4 : tired ? 0.38 : 0);
    let bw = profile ? 12 : 16;
    let bh = 4;
    if (styleId === 'thick') bh = 6;
    else if (styleId === 'thin') bh = 2.2;
    else if (styleId === 'bushy') {
      bw += 2;
      bh = 6.5;
    } else if (styleId === 'short' || styleId === 'stub') bw = 9;
    else if (styleId === 'angry' || styleId === 'sharp') ang += -0.35 * dir;
    else if (styleId === 'sad' || styleId === 'worried') ang += 0.34 * dir;
    else if (styleId === 'straight') ang = 0;

    ctx.rotate(ang);
    if (styleId === 'arched' || styleId === 'curved') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = styleId === 'arched' ? 3.2 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bw / 2, 1.5);
      ctx.quadraticCurveTo(0, -4.5, bw / 2, 1.5);
      ctx.stroke();
    } else if (styleId === 'slit') {
      drawRoundRect(-bw / 2, -bh / 2, bw * 0.56, bh, 2, ink);
      drawRoundRect(bw * 0.22, -bh / 2, bw * 0.28, bh, 2, ink);
    } else {
      drawRoundRect(-bw / 2, -bh / 2, bw, bh, 2, ink);
    }
    ctx.restore();
  }
}

function drawCustomMouth(styleId, x, state, open, ink) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (state === 'low health' || state === 'hurt') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 6, 72);
    ctx.quadraticCurveTo(x, 66, x + 6, 72);
    ctx.stroke();
    return;
  }
  if (styleId === 'nekomimi') {
    // Classic anime :3 / ω cat mouth
    ctx.strokeStyle = '#57322a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 6, 68.5);
    ctx.quadraticCurveTo(x - 3, 73.5, x, 69);
    ctx.quadraticCurveTo(x + 3, 73.5, x + 6, 68.5);
    ctx.stroke();
    return;
  }
  if (open) {
    drawRoundRect(x - 4, 68, 8, 4, 2, ink);
    return;
  }
  ctx.strokeStyle = '#57322a';
  ctx.lineWidth = 1.9;
  switch (styleId) {
    case 'm_grin':
    case 'f_grin':
    case 'f_happy':
    case 'f_smile':
      ctx.beginPath();
      ctx.moveTo(x - 6, 69);
      ctx.quadraticCurveTo(x, styleId === 'f_happy' ? 75.5 : 73.5, x + 6, 69);
      ctx.stroke();
      break;
    case 'm_smirk':
    case 'f_smirk':
    case 'm_wry':
    case 'm_crooked':
      ctx.beginPath();
      ctx.moveTo(x - 5, 70.5);
      ctx.quadraticCurveTo(x + 1, 71.5, x + 6, 67.5);
      ctx.stroke();
      break;
    case 'm_frown':
    case 'f_frown':
    case 'm_scowl':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 72);
      ctx.quadraticCurveTo(x, styleId === 'm_scowl' ? 67 : 68.5, x + 5.5, 72);
      ctx.stroke();
      break;
    case 'm_line':
    case 'm_clench':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 70);
      ctx.lineTo(x + 5.5, 70);
      ctx.stroke();
      if (styleId === 'm_clench') {
        ctx.beginPath();
        ctx.moveTo(x - 3, 68.5);
        ctx.lineTo(x - 3, 71.5);
        ctx.moveTo(x + 3, 68.5);
        ctx.lineTo(x + 3, 71.5);
        ctx.stroke();
      }
      break;
    case 'm_open_grin':
    case 'f_giggle':
      ctx.fillStyle = '#5a2422';
      ctx.beginPath();
      ctx.moveTo(x - 6, 68);
      ctx.lineTo(x + 6, 68);
      ctx.quadraticCurveTo(x, 75, x - 6, 68);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    case 'm_fang':
    case 'f_fang':
      ctx.beginPath();
      ctx.moveTo(x - 5, 69.5);
      ctx.quadraticCurveTo(x, 72.5, x + 5, 69);
      ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.moveTo(x + 2.5, 70);
      ctx.lineTo(x + 4, 73.5);
      ctx.lineTo(x + 5.2, 69.5);
      ctx.closePath();
      ctx.fill();
      break;
    case 'm_snarl':
      ctx.beginPath();
      ctx.moveTo(x - 6, 72);
      ctx.lineTo(x - 2, 68.5);
      ctx.lineTo(x + 2, 71.5);
      ctx.lineTo(x + 6, 69);
      ctx.stroke();
      break;
    case 'm_pursed':
    case 'f_pout':
      ctx.beginPath();
      ctx.moveTo(x - 3.5, 70.5);
      ctx.quadraticCurveTo(x, 68.5, x + 3.5, 70.5);
      ctx.stroke();
      break;
    case 'm_shout':
    case 'm_yawn':
      drawRoundRect(x - 4.5, 67.5, 9, styleId === 'm_shout' ? 6.5 : 7.5, 3, '#4c1e1d');
      break;
    case 'f_oh':
    case 'f_parted':
      ctx.fillStyle = '#5a2422';
      ctx.beginPath();
      ctx.ellipse(x, 70.2, styleId === 'f_oh' ? 3.2 : 3.8, styleId === 'f_oh' ? 3.6 : 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'f_shy':
    case 'f_tiny':
      ctx.beginPath();
      ctx.moveTo(x - 2.8, 70);
      ctx.quadraticCurveTo(x, 71.8, x + 2.8, 69.8);
      ctx.stroke();
      break;
    case 'f_kiss':
      ctx.beginPath();
      ctx.moveTo(x - 2.5, 69);
      ctx.lineTo(x + 1.5, 70);
      ctx.lineTo(x - 2.5, 71);
      ctx.stroke();
      break;
    case 'f_wavy':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 70);
      ctx.quadraticCurveTo(x - 2.8, 67.8, x, 70);
      ctx.quadraticCurveTo(x + 2.8, 72.2, x + 5.5, 70);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(x - 4, 70);
      ctx.quadraticCurveTo(x, 72, x + 4, 69);
      ctx.stroke();
      break;
  }
}

function drawBlemish(id, i, center, side, profile) {
  if (!id || id === 'none' || i > 4) return;
  ctx.save();
  ctx.lineCap = 'round';
  const lx = center - (profile ? 12 : 13);
  const rx = center + (profile ? 4 : 13);
  if (id === 'scar_eye_l' || id === 'scar_eye_r') {
    const x = id === 'scar_eye_l' ? lx : rx;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 2, 42);
    ctx.lineTo(x + 2.5, 66);
    ctx.stroke();
  } else if (id === 'scar_cheek_l' || id === 'scar_cheek_r') {
    const x = id === 'scar_cheek_l' ? lx : rx;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x - 5, 60);
    ctx.lineTo(x + 5, 65);
    ctx.stroke();
  } else if (id === 'scar_cross') {
    const x = rx - 2;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 4.5, 59);
    ctx.lineTo(x + 4.5, 65);
    ctx.moveTo(x + 4.5, 59);
    ctx.lineTo(x - 4.5, 65);
    ctx.stroke();
  } else if (id === 'scar_nose') {
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(center + side * 4 - 5, 61);
    ctx.lineTo(center + side * 4 + 5, 60);
    ctx.stroke();
  } else if (id === 'scar_lip') {
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(center + side * 4 + 3, 66);
    ctx.lineTo(center + side * 4 + 3, 74);
    ctx.stroke();
  } else if (id === 'freckles') {
    ctx.fillStyle = '#a36548';
    for (const [dx, dy] of [
      [-12, 62],
      [-9, 64],
      [-14, 65],
      [9, 62],
      [12, 64],
      [14, 65],
    ]) {
      ctx.beginPath();
      ctx.arc(center + dx * (profile ? 0.5 : 1), dy, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'mole_eye_l' || id === 'mole_eye_r') {
    ctx.fillStyle = '#3a221c';
    ctx.beginPath();
    ctx.arc(id === 'mole_eye_l' ? lx : rx, 63.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'mole_lip') {
    ctx.fillStyle = '#3a221c';
    ctx.beginPath();
    ctx.arc(center + side * 4 + 5, 72.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'blush_lines') {
    ctx.strokeStyle = 'rgba(218, 92, 102, 0.72)';
    ctx.lineWidth = 1.5;
    for (const base of profile ? [center + 2] : [lx, rx]) {
      for (const dx of [-3.5, 0, 3.5]) {
        ctx.beginPath();
        ctx.moveTo(base + dx, 63);
        ctx.lineTo(base + dx - 1.5, 66.5);
        ctx.stroke();
      }
    }
  } else if (id === 'birthmark_cheek') {
    ctx.fillStyle = 'rgba(130, 62, 66, 0.45)';
    ctx.beginPath();
    ctx.ellipse(lx + 1, 64, 5, 3.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bruise_cheek') {
    ctx.fillStyle = 'rgba(92, 58, 98, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx, 63, 5.5, 3.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'crack_paint') {
    ctx.strokeStyle = '#352725';
    ctx.lineWidth = 2.2;
    for (const base of profile ? [center - 2] : [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(base - 4, 62);
      ctx.lineTo(base + 4, 64);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFaceAcc(ids, i, center, side, profile, ink) {
  if (!ids.length || i > 4) return;
  const lx = center - (profile ? 11 : 13);
  const rx = center + (profile ? 4 : 13);
  const earX = profile ? 59 : 64 - side * 28;
  const mx = center + side * (profile ? 3 : 5);
  ctx.save();
  for (const id of ids) {
    if (id === 'earring_hoop') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(earX, 62, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'earring_stud') {
      ctx.fillStyle = '#e8f0ff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(earX, 58, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'earring_drop') {
      ctx.fillStyle = '#7ad4e6';
      ctx.strokeStyle = '#d4a353';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(earX, 60);
      ctx.lineTo(earX + 2.8, 65.5);
      ctx.lineTo(earX, 69);
      ctx.lineTo(earX - 2.8, 65.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 'ear_cuff') {
      ctx.strokeStyle = '#d8dce3';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(earX, 52, 4.2, -0.8, 1.3);
      ctx.stroke();
    } else if (id === 'nose_ring') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mx + 2, 65.5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'nose_stud') {
      ctx.fillStyle = '#e8f0ff';
      ctx.beginPath();
      ctx.arc(mx + 2.5, 64, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'lip_ring') {
      ctx.strokeStyle = '#d8dce3';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mx - 3, 72.2, 2.2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'monocle') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.0;
      ctx.fillStyle = 'rgba(180,225,255,0.28)';
      ctx.beginPath();
      ctx.arc(rx, 55, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx + 8.5, 57);
      ctx.quadraticCurveTo(rx + 12, 70, rx + 7, 82);
      ctx.stroke();
    } else if (id === 'glasses_round' || id === 'glasses_rect') {
      ctx.strokeStyle = '#2d2522';
      ctx.lineWidth = 2.0;
      ctx.fillStyle = 'rgba(200,235,255,0.22)';
      for (const ex of profile ? [rx] : [lx, rx]) {
        if (id === 'glasses_round') {
          ctx.beginPath();
          ctx.arc(ex, 55, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.rect(ex - 8.5, 48.5, 17, 13);
          ctx.fill();
          ctx.stroke();
        }
      }
      if (!profile) {
        ctx.beginPath();
        ctx.moveTo(lx + 8.5, 54);
        ctx.lineTo(rx - 8.5, 54);
        ctx.stroke();
      }
    } else if (id === 'eyepatch_l' || id === 'eyepatch_r') {
      const ex = id === 'eyepatch_l' ? lx : rx;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 16, 44);
      ctx.lineTo(ex + 16, 54);
      ctx.stroke();
      ctx.fillStyle = '#2c2220';
      ctx.beginPath();
      ctx.ellipse(ex, 55, 9, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'bandage_nose') {
      drawRoundRect(center + side * 3 - 8, 59, 16, 5.5, 2, '#f0e2c8');
      ctx.strokeStyle = '#b59d78';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(center + side * 3 - 8, 59, 16, 5.5);
    } else if (id === 'bandage_cheek') {
      ctx.save();
      ctx.translate(rx, 65);
      ctx.rotate(-0.2);
      drawRoundRect(-6.5, -2.5, 13, 5, 1.5, '#f0e2c8');
      ctx.strokeStyle = '#b59d78';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-6.5, -2.5, 13, 5);
      ctx.restore();
    } else if (id === 'hairpin_cross') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(center + 14, 34);
      ctx.lineTo(center + 24, 42);
      ctx.moveTo(center + 23, 35);
      ctx.lineTo(center + 15, 41);
      ctx.stroke();
    }
  }
  ctx.restore();
}
