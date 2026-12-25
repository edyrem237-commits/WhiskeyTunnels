// The stand-alone character creator (creator.html): build a character, say what should change, and save one file that
// holds the look, the comment, pictures of the character and any reference pictures. `node tools/read-character.js <file>`
// unpacks it. The look uses the same fields and picker as character creation (js/49-looks.js).

const CREATOR_KEY = 'wt-creator-v1';
const CREATOR_PLAIN = 'villager'; // clothes that belong to no class
const CREATOR_GENDERS = ['Unspecified', 'Female', 'Male', 'Nonbinary'];
const CREATOR_VIEWS = [0, 1, 2, 4, 5, 6].map(i => (i * Math.PI) / 4); // the six directions the game draws
const CREATOR_MAX_PICS = 6;

const creatorEl = id => /** @type {any} */ (document.getElementById(id));
let creatorFace = Math.PI / 4;
let creator = creatorBlank();
let creatorPicker = null;

function creatorBlank() {
  return {
    look: {
      name: '',
      cid: CREATOR_PLAIN,
      color: '#7a6a55',
      gender: 'Unspecified',
      hair: defaultHair('Unspecified', 0),
      hairColor: defaultHairColor(0),
      eyes: 'm_default',
      eyeColor: 'default',
      brows: 'default',
      mouth: 'm_default',
      beard: 'none',
      mustache: 'none',
      blemish: 'none',
      faceAcc: /** @type {string[]} */ ([]),
    },
    comment: '',
    pictures: /** @type {string[]} */ ([]),
  };
}

const creatorPicture = url => typeof url === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url);

/** A saved file or draft, taken field by field: anything this build doesn't know keeps the default. */
function creatorRead(data) {
  const next = creatorBlank(),
    from = (data && (data.character || data.look)) || {},
    L = next.look;
  const known = (field, ok) => {
    if (typeof from[field] === 'string' && ok(from[field])) L[field] = from[field];
  };
  const color = v => /^#[0-9a-f]{6}$/i.test(v);
  known('name', () => true);
  L.name = L.name.slice(0, 24);
  known('cid', v => v === CREATOR_PLAIN || CLASS_IDS.includes(v));
  known('color', color);
  known('gender', v => CREATOR_GENDERS.includes(v));
  known('hair', v => HAIR_IDS.includes(v));
  known('hairColor', v => HAIR_COLOR_IDS.includes(v) || color(v));
  known('eyes', v => Object.keys(EYE_STYLES).includes(v));
  known('eyeColor', v => EYE_COLOR_IDS.includes(v) || color(v));
  known('brows', v => BROW_IDS.includes(v));
  known('mouth', v => Object.keys(MOUTH_STYLES).includes(v));
  known('beard', v => BEARD_IDS.includes(v));
  known('mustache', v => MUSTACHE_IDS.includes(v));
  known('blemish', v => BLEMISH_IDS.includes(v));
  if (Array.isArray(from.faceAcc))
    L.faceAcc = from.faceAcc.filter(v => v !== 'none' && FACE_ACC_IDS.includes(v)).slice(0, LOOK_MAX_ACC);
  if (typeof data?.comment === 'string') next.comment = data.comment;
  const pics = data?.pictures?.references || data?.pictures;
  if (Array.isArray(pics)) next.pictures = pics.filter(creatorPicture).slice(0, CREATOR_MAX_PICS);
  return next;
}

function creatorSay(text) {
  creatorEl('status').textContent = text;
}

/** Keep the draft in this browser, so closing the tab loses nothing. Pictures may be too big for that. */
function creatorKeep() {
  try {
    localStorage.setItem(CREATOR_KEY, JSON.stringify(creator));
  } catch (e) {
    try {
      localStorage.setItem(CREATOR_KEY, JSON.stringify({ ...creator, pictures: [] }));
      creatorSay('The pictures are too big to keep after you close this page. Save the file before leaving.');
    } catch (e2) {}
  }
}

function creatorDraw() {
  const L = creator.look;
  drawSlotLook(creatorEl('big'), L, {}, 1 / 73, 0.93, creatorFace);
  [...creatorEl('views').children].forEach((c, i) => drawSlotLook(c, L, {}, 1 / 72, 0.93, CREATOR_VIEWS[i]));
  creatorEl('hairCustom').value = hairHex(L.hairColor);
  creatorEl('clothesRow').hidden = L.cid !== CREATOR_PLAIN;
  creatorPicker.sync();
}

/** After any change to the look. */
function creatorChanged() {
  creatorDraw();
  creatorKeep();
}

/** Put the whole draft on the page (first load, a file opened, Start over). */
function creatorShow() {
  const L = creator.look;
  creatorEl('name').value = L.name;
  creatorEl('gender').value = L.gender;
  creatorEl('outfit').value = L.cid;
  creatorEl('clothes').value = L.color;
  creatorEl('comment').value = creator.comment;
  const parts = creatorEl('parts');
  creatorPicker = looksPicker(L, creatorEl('big'), creatorChanged);
  parts.replaceChildren(creatorPicker.el);
  creatorThumbs();
  creatorDraw();
}

function creatorThumbs() {
  creatorEl('thumbs').replaceChildren(
    ...creator.pictures.map((src, i) => {
      const figure = document.createElement('figure'),
        img = document.createElement('img'),
        remove = document.createElement('button');
      img.src = src;
      img.alt = 'Reference picture ' + (i + 1);
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.onclick = () => {
        creator.pictures.splice(i, 1);
        creatorThumbs();
        creatorKeep();
      };
      figure.append(img, remove);
      return figure;
    })
  );
}

/** Add picture files, scaled to at most 1400 px so the saved file stays small enough to send. */
async function creatorAddPictures(files) {
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    if (creator.pictures.length >= CREATOR_MAX_PICS) {
      creatorSay('Only ' + CREATOR_MAX_PICS + ' pictures fit. Remove one to add another.');
      break;
    }
    try {
      const bitmap = await createImageBitmap(file),
        k = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height)),
        c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bitmap.width * k));
      c.height = Math.max(1, Math.round(bitmap.height * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; // see-through drawings would turn black in a JPEG
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bitmap, 0, 0, c.width, c.height);
      creator.pictures.push(c.toDataURL('image/jpeg', 0.9));
    } catch (e) {
      creatorSay('Could not read ' + file.name + '.');
    }
  }
  creatorThumbs();
  creatorKeep();
}

/** One picture of the character from all six directions. */
function creatorSheet() {
  const w = 220,
    h = 260,
    sheet = document.createElement('canvas'),
    one = document.createElement('canvas');
  sheet.width = w * 3;
  sheet.height = h * 2;
  one.width = w;
  one.height = h;
  const g = sheet.getContext('2d');
  g.fillStyle = '#39393c';
  g.fillRect(0, 0, sheet.width, sheet.height);
  CREATOR_VIEWS.forEach((face, i) => {
    drawSlotLook(one, creator.look, {}, 1 / 70, 0.93, face);
    g.drawImage(one, (i % 3) * w, Math.floor(i / 3) * h);
  });
  return sheet.toDataURL('image/png');
}

/** The comment and the look as text a person can read. */
function creatorText() {
  const L = creator.look;
  const label = (styles, id) => (styles[id] ? styles[id].label + ' (' + id + ')' : id);
  return [
    'Whiskey Tunnels character' + (L.name ? ': ' + L.name : ''),
    '',
    'Comment:',
    creator.comment.trim() || '(none)',
    '',
    'Gender: ' + L.gender,
    'Clothes: ' + (L.cid === CREATOR_PLAIN ? 'plain, ' + L.color : CL[L.cid].name),
    'Hair: ' + label(HAIR_STYLES, L.hair) + ', ' + L.hairColor,
    'Eyes: ' +
      label(EYE_STYLES, L.eyes) +
      (L.eyeColor && L.eyeColor !== 'default' ? ', ' + (EYE_COLORS[L.eyeColor]?.label || L.eyeColor) : ''),
    'Brows: ' + label(BROW_STYLES, L.brows),
    'Mouth: ' + label(MOUTH_STYLES, L.mouth),
    'Beard: ' + label(BEARD_STYLES, L.beard),
    'Mustache: ' + label(MUSTACHE_STYLES, L.mustache),
    'Marks: ' + label(BLEMISH_STYLES, L.blemish),
    'Extras: ' + (L.faceAcc.map(id => label(FACE_ACC_STYLES, id)).join(', ') || 'none'),
  ].join('\n');
}

function creatorFile() {
  return {
    whiskeytunnelsCharacter: 1,
    madeAt: new Date().toISOString(),
    build: WT_BUILD,
    summary: creatorText().split('\n'),
    comment: creator.comment,
    character: creator.look,
    pictures: { sheet: creatorSheet(), references: creator.pictures },
  };
}

function creatorSave() {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([JSON.stringify(creatorFile(), null, 1)], { type: 'application/json' }));
  const slug = creator.look.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  a.href = url;
  a.download = 'whiskeytunnels-character-' + (slug || 'unnamed') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  creatorSay('Saved ' + a.download + '. Attach it to a message to Claude.');
}

function creatorStart() {
  for (const g of CREATOR_GENDERS) creatorEl('gender').add(new Option(g, g));
  creatorEl('outfit').add(new Option('Plain clothes', CREATOR_PLAIN));
  for (const id of OPEN_CLASS_IDS) creatorEl('outfit').add(new Option(CL[id].name, id));
  for (let i = 0; i < CREATOR_VIEWS.length; i++) {
    const c = document.createElement('canvas');
    c.width = 90;
    c.height = 130;
    creatorEl('views').append(c);
  }
  try {
    const saved = localStorage.getItem(CREATOR_KEY);
    if (saved) creator = creatorRead(JSON.parse(saved));
  } catch (e) {}

  const L = () => creator.look;
  creatorEl('name').oninput = e => {
    L().name = e.target.value;
    creatorKeep();
  };
  creatorEl('gender').onchange = e => {
    L().gender = e.target.value;
    // Female and Male offer only their own hairstyles
    if (!hairIdsFor(hairGroupFor(L().gender)).includes(L().hair)) L().hair = defaultHair(L().gender, 0);
    creatorChanged();
  };
  creatorEl('outfit').onchange = e => {
    L().cid = e.target.value;
    creatorChanged();
  };
  creatorEl('clothes').oninput = e => {
    L().color = e.target.value;
    creatorChanged();
  };
  creatorEl('hairCustom').oninput = e => {
    L().hairColor = e.target.value;
    creatorChanged();
  };
  creatorEl('randomize').onclick = () => {
    randomizeLook(L());
    creatorChanged();
  };
  creatorEl('neko').onclick = () => {
    Object.assign(L(), { eyes: 'nekomimi', mouth: 'nekomimi' });
    creatorChanged();
  };
  const turn = by => {
    creatorFace += (by * Math.PI) / 4;
    creatorDraw();
  };
  creatorEl('turnLeft').onclick = () => turn(-1);
  creatorEl('turnRight').onclick = () => turn(1);
  creatorEl('comment').oninput = e => {
    creator.comment = e.target.value;
    creatorKeep();
  };
  creatorEl('pics').onchange = async e => {
    await creatorAddPictures([...e.target.files]);
    e.target.value = '';
  };
  addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) {
      e.preventDefault();
      creatorAddPictures(files);
    }
  });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => {
    e.preventDefault(); // a dropped picture must not replace the page
    creatorAddPictures([...(e.dataTransfer?.files || [])]);
  });
  creatorEl('save').onclick = creatorSave;
  creatorEl('copy').onclick = () =>
    navigator.clipboard.writeText(creatorText()).then(
      () => creatorSay('Copied. Paste it into a message to Claude.'),
      () => creatorSay('The browser would not copy. Use Save file instead.')
    );
  creatorEl('open').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.whiskeytunnelsCharacter !== 1) throw new Error('not a character file');
      creator = creatorRead(data);
      creatorShow();
      creatorKeep();
      creatorSay('Opened ' + file.name + '.');
    } catch (err) {
      creatorSay(file.name + ' is not a character file from this page.');
    }
  };
  creatorEl('reset').onclick = () => {
    if (!confirm('Clear the character, the comment and the pictures?')) return;
    creator = creatorBlank();
    creatorShow();
    creatorKeep();
  };
  creatorShow();
}
creatorStart();
