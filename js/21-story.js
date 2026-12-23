// Campaign mode: character creation, the home village, counted ventures with scripted events, the first venture's
// first venture, the main chest and exit block, and the dialogue box. Script and numbers: data/story.json.
// The hex world map, the terrain maps and the save are in js/28-campaign.js.
// The old generated dungeon run stays as "Dungeons Freeplay" (mode 'dungeon' with story === null).
const STORY = WT_STORY_DEFAULT || {};
/** The active story run, or null in every other mode. */
let story = null;
/** The open dialogue or prompt (time is frozen while it is open), or null. */
let dialogue = null;
// No class is chosen at creation: you start classless (startKit.startClass only supplies base stats)
// and take your class from a pedestal on the first venture.
const STORY_BASE_CLASS = CL[(STORY.startKit || {}).startClass] ? STORY.startKit.startClass : 'knight';
const storyPlayerSlot = {
  cid: STORY_BASE_CLASS,
  subclass: STORY_BASE_CLASS,
  gender: 'Unspecified',
  hair: null,
  hairColor: null,
  ...STORY.player, // the look character creation starts with
  name: '',
};

// ---------- start ----------
/** Classless start: only the dagger in hand, no magic of any kind. */
function applyClasslessKit(m) {
  const sec = (STORY.startKit || {}).secondary || 'dagger';
  m.inv = [];
  m.eq = { weapon: IT[sec] ? sec : null, secondary: null, offhand: null, body: null };
  m.hand = 'weapon';
  m.slots = m.slots.map(() => null);
  m.mem = [];
  m.spell = null;
  m.known = {};
  m.discovered = {}; // knows no magic yet (spell knowledge, js/23-progress.js)
  m.c.spells = false;
  m.c.glyphs = false;
  m.c.clerical = false;
  m.c.mana = 0;
  m.c.ink = 0;
  m.mana = 0;
  m.ink = 0;
  m.classless = true;
}
/** Strip a fresh member down to the level 1 story kit: main weapon, a dagger, and the most basic spell. */
function applyStoryStartKit(m) {
  const kit = STORY.startKit || {};
  const sec = kit.secondary || 'dagger';
  m.inv = [];
  m.eq.offhand = null;
  m.eq.body = null;
  if (IT[m.eq.weapon] && IT[m.eq.weapon].shape === 'dagger') m.eq.weapon = m.eq.secondary || m.eq.weapon;
  m.eq.secondary = IT[sec] ? sec : null;
  const n = Math.max(0, kit.spells === undefined ? 1 : kit.spells);
  const known = m.slots.filter(Boolean).concat(m.mem).slice(0, n);
  m.slots = m.slots.map((_, i) => known[i] || null);
  m.mem = [];
  m.spell = known[0] || null;
  m.known = {};
  for (const id of known) m.known[id] = true;
  m.discovered = {}; // only learned spells are known for now (spell knowledge, js/23-progress.js)
}
/** Spend a member's skill points on whatever the class board offers (used for companions above level 1). */
function autoSpendPoints(m) {
  const tree = classSkillTree(m.cid);
  for (let guard = 0; m.points > 0 && guard < 200; guard++) {
    let bought = false;
    if (tree)
      for (const n of tree.nodes)
        if (!treeNodeIsPlaceholder(n) && buyTreeNode(m, tree, n)) {
          bought = true;
          break;
        }
    if (!bought)
      for (const sk of parseSkills(m.c.skills))
        if (buySkill(m, sk)) {
          bought = true;
          break;
        }
    if (!bought) break;
  }
}
/** Companions look the way data/story.json says, also in older saves. */
function companionLook(id) {
  const def = STORY.companions[id];
  return {
    name: def.name || id,
    gender: def.gender,
    hair: def.hair || null,
    hairColor: def.hairColor || null,
    eyes: def.eyes || null,
    brows: def.brows || 'default',
    mouth: def.mouth || null,
    beard: def.beard || 'none',
    mustache: def.mustache || 'none',
    blemish: def.blemish || 'none',
    faceAcc: Array.isArray(def.faceAcc) ? def.faceAcc.slice(0, 3) : [],
    outfit: def.outfit || null,
  };
}
function makeCompanion(id) {
  const def = (STORY.companions || {})[id];
  if (!def || !CL[def.class]) return null;
  const m = makeMember(
    {
      cid: def.class,
      subclass: def.subclass || def.class,
      gender: def.gender,
      hair: def.hair,
      hairColor: def.hairColor,
      eyes: def.eyes || null,
      brows: def.brows || 'default',
      mouth: def.mouth || null,
      beard: def.beard || 'none',
      mustache: def.mustache || 'none',
      blemish: def.blemish || 'none',
      faceAcc: Array.isArray(def.faceAcc) ? def.faceAcc.slice(0, 3) : [],
    },
    true
  );
  m.name = def.name || id;
  m.outfit = def.outfit || null;
  const sec = (STORY.startKit || {}).secondary || 'dagger';
  if (!m.eq.secondary && IT[sec]) m.eq.secondary = sec;
  m.storyId = id;
  const lv = clamp(def.level || 1, 1, LV.maxLevel);
  m.level = lv;
  m.points = (lv - 1) * LV.pointsPerLevel;
  applyLevelGrowth(m, lv - 1);
  gainLevelPerks(m, 1, lv);
  autoSpendPoints(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  return m;
}
function startStory() {
  rnd = mulberry32((Date.now() ^ 0x5bd1e995) & 0xffffffff);
  mode = 'dungeon';
  const slot = storyPlayerSlot;
  const me = makeMember(slot, false);
  applyClasslessKit(me);
  me.name = (slot.name || '').trim() || 'You';
  me.storyId = 'player';
  downed = [];
  party = [me];
  for (const id of Object.keys(STORY.companions || {})) {
    const c = makeCompanion(id);
    if (c) party.push(c);
  }
  ctrl = me;
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  coins = 0;
  const seed = (rnd() * 0x7fffffff) | 0;
  story = {
    visits: 0, // ventures started so far
    completed: 0, // ventures finished through the exit block
    done: {}, // event ids that already ran
    seed, // draws the world map and, with a hex's position, that hex's level
    map: generateWorldMap(seed), // rows of the world map; evaluated before HOME_HEX below
    captured: [HOME_HEX], // hex ids ('column,row')
    hex: null, // the hex of the current or last venture
    burned: false,
    won: false, // the lair is captured
    pending: null, // home triggers whose events have not all played yet (kept in the save)
    overworld: false, // the current map is an open terrain map, not a dungeon
    mainChest: null,
    exitBlock: null,
    gate: null,
    exitArmed: true,
  };
  dialogue = null;
  enterFloor();
  state = 'play';
  arriveHome(['villageStart']);
}

// ---------- events ----------
function storyEventMatches(ev, on, group) {
  if (!ev || ev.on !== on) return false;
  if (ev.once !== false && story.done[ev.id]) return false;
  if (group && (ev.group || ev.door) !== group) return false;
  const n = on === 'villageReturn' || on === 'ventureComplete' || on === 'meet' ? story.completed : story.visits;
  if (typeof ev.venture === 'number' && ev.venture !== n) return false;
  if (typeof ev.fromVenture === 'number' && n < ev.fromVenture) return false;
  if (ev.hex && ev.hex !== story.hex) return false;
  if (ev.found && ev.found !== (stillMissingAfter() ? 'some' : 'all')) return false;
  if (ev.terrain && ev.terrain !== (HEXES.get(story.hex) || { t: '' }).t) return false;
  return true;
}
/** Run every scripted event for this trigger and the current venture count, one dialogue after another. `group` limits it to one residents group or one door. */
function storyTrigger(on, then, group) {
  if (!story) return;
  const evs = (STORY.events || []).filter(ev => storyEventMatches(ev, on, group));
  const next = () => {
    const ev = evs.shift();
    if (!ev) {
      if (then) then();
      return;
    }
    // `after` waits for an earlier event, which may have just played in this same batch
    if (ev.after && !story.done[ev.after]) return next();
    story.done[ev.id] = true;
    if (ev.effect === 'burnVillage') story.burned = true;
    if (ev.effect === 'startSearch') startSearch();
    if (ev.join) joinParty(ev.join);
    const key = raining() && ev.rainLines?.length ? 'rainLines' : 'lines';
    if (Array.isArray(ev[key]) && ev[key].length) openDialogue(ev[key], next, ['story', 'events', ev.id, key]);
    else next();
  };
  next();
}

// ---------- dialogue and prompts ----------
function freezeInput() {
  for (const k in keys) keys[k] = false;
  mouse.l = false;
  aiming = false;
  fireLay = null;
  if (ctrl) {
    ctrl.blocking = false;
    ctrl.aimTime = null;
    ctrl.bowDrawing = false;
    ctrl.bowDraw = null;
  }
  if (radial) closeRadial(false);
  invOpen = false;
  openProp = null;
}
/** src: where the lines come from (a path for edit mode); at: the index of the first one in there. */
function openDialogue(lines, onEnd, src = null, at = 0) {
  freezeInput();
  dialogue = { kind: 'talk', lines: lines.slice(), i: 0, onEnd: onEnd || null, src, at, preview: false };
}
function openChoice(title, text, onYes, onNo) {
  freezeInput();
  dialogue = { kind: 'choice', title, text, sel: 0, onYes, onNo: onNo || null, hover: -1 };
}
function closeDialogue(result) {
  const d = dialogue;
  dialogue = null;
  if (!d) return;
  if (d.kind === 'talk') {
    if (d.onEnd) d.onEnd();
  } else if (result ? d.onYes : d.onNo) (result ? d.onYes : d.onNo)();
}
function advanceDialogue() {
  if (!dialogue || dialogue.kind !== 'talk') return;
  dialogue.i++;
  sfx('ui_click');
  if (dialogue.i >= dialogue.lines.length) closeDialogue(true);
}
/** Keyboard while a dialogue or prompt is open. Returns true when the key was used. */
function dialogueKey(k) {
  if (!dialogue) return false;
  if (dialogue.kind === 'map') return worldMapKey(k);
  if (dialogue.kind === 'board') return boardKey(k);
  if (dialogue.kind === 'manage') return manageKey(k);
  if (dialogue.kind === 'quests') return questKey(k);
  if (dialogue.kind === 'talk') {
    if (k === KB.interact || k === ' ' || k === 'enter' || k === 'e') advanceDialogue();
    return true;
  }
  if (k === 'escape' || k === KB.settings || k === 'n') closeDialogue(false);
  else if (k === 'y') closeDialogue(true);
  else if (k === KB.interact || k === 'enter' || k === ' ') closeDialogue(dialogue.sel === 0);
  else if (k.startsWith('arrow') || k === KB.left || k === KB.right || k === KB.up || k === KB.down)
    dialogue.sel = 1 - dialogue.sel;
  return true;
}
function dialogueClick() {
  if (!dialogue) return;
  if (dialogue.kind === 'talk') return advanceDialogue();
  if (dialogue.kind === 'map') return worldMapClick();
  if (dialogue.kind === 'board') return boardClick();
  if (dialogue.kind === 'manage') return manageClick();
  if (dialogue.kind === 'quests') return questClick();
  const b = choiceButtons().findIndex(
    r => mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h
  );
  if (b >= 0) closeDialogue(b === 0);
}
function dialogueBox() {
  const w = Math.min(980, VW - 40),
    h = Math.min(190, Math.max(150, VH * 0.24));
  return { x: Math.round((VW - w) / 2), y: Math.round(VH - h - 22), w, h };
}
function choiceButtons() {
  const B = dialogueBox();
  return [0, 1].map(i => ({ x: B.x + 24 + i * 190, y: B.y + B.h - 58, w: 170, h: 38 }));
}
function speakerMember(id) {
  return party.find(m => m.storyId === id) || (story ? residentById(id) : null) || previewSpeaker(id);
}
// ---------- dialogue portraits ----------
// JRPG style: everyone in the conversation stands on the right behind the box; listeners are shaded, the speaker lights up and pops up.
/** The designer's drawings, by private outfit id. Anyone without one gets their in-game look, drawn large. */
const PORTRAIT_ART = {};
for (const id of ['beatrice', 'venor']) {
  PORTRAIT_ART[id] = new Image();
  PORTRAIT_ART[id].src = 'art/portraits/' + id + '.webp?v=' + WT_V;
}
const portraitCache = new Map();
/** The canvas cut down to what is painted on it, so every figure stands on its own feet. */
function trimCanvas(src) {
  const { width: w, height: h } = src,
    data = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 24) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = y;
      }
  if (x1 < 0) return src;
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(src, -x0, -y0);
  return out;
}
/** A full-body picture of a speaker: an image or a canvas, or null for a voice with nobody behind it. */
function speakerPortrait(m) {
  if (!m) return null;
  const outfit = characterOutfitId(m);
  const art = outfit && PORTRAIT_ART[outfit];
  if (art && art.complete && art.naturalWidth) return art;
  const tier = outfit ? characterOutfitTier(m) : 0;
  const accKey = Array.isArray(m.faceAcc) ? m.faceAcc.join(',') : '';
  const key = [
    m.storyId,
    m.c.color,
    m.cid,
    m.hair,
    m.hairColor,
    m.gender,
    m.beard || 'none',
    m.mustache || 'none',
    m.eyes || '',
    m.brows || 'default',
    m.mouth || '',
    m.blemish || 'none',
    accKey,
    outfit || '',
    tier,
  ].join('|');
  let cv2 = portraitCache.get(key);
  if (!cv2) {
    cv2 = document.createElement('canvas');
    cv2.width = 480;
    cv2.height = 720;
    const slotIdx = party.indexOf(m);
    drawPortrait(
      cv2,
      m.npc ? m.c.color : CL[m.cid].color,
      m.hair || defaultHair(m.gender, Math.max(0, slotIdx)),
      m.hairColor || defaultHairColor(Math.max(0, slotIdx)),
      m.cid,
      m.gender,
      1 / 110,
      0.9,
      undefined,
      m.beard || 'none',
      m.mustache || 'none',
      {
        eyes: m.eyes || null,
        brows: m.brows || 'default',
        mouth: m.mouth || null,
        blemish: m.blemish || 'none',
        faceAcc: Array.isArray(m.faceAcc) ? m.faceAcc.slice(0, 3) : [],
        outfit,
        outfitTier: tier,
      }
    );
    cv2 = trimCanvas(cv2);
    portraitCache.set(key, cv2);
  }
  return cv2;
}
const shadeCache = new WeakMap();
function shadedPortrait(pic) {
  let c = shadeCache.get(pic);
  if (!c) {
    c = document.createElement('canvas');
    c.width = pic.width;
    c.height = pic.height;
    const g = c.getContext('2d');
    g.drawImage(pic, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(10,10,14,.58)';
    g.fillRect(0, 0, c.width, c.height);
    shadeCache.set(pic, c);
  }
  return c;
}
/** How far each speaker has stepped forward (0 shaded, 1 lit). Real time, because the world is frozen while people talk. */
const talkPose = { of: null, at: 0, lit: new Map() };
function drawTalkPortraits(B, speaking) {
  const now = performance.now();
  if (talkPose.of !== dialogue) {
    talkPose.of = dialogue;
    talkPose.at = now;
    talkPose.lit.clear();
  }
  const step = 1 - Math.exp(-(now - talkPose.at) / 70);
  talkPose.at = now;
  /** @type {{ id: string, pic: any, lit: number, w?: number, h?: number, cx?: number }[]} */
  const cast = [];
  for (const id of new Set(dialogue.lines.map(l => l.speaker))) {
    // only party members are pictured, never the player character; others speak and the party stays shaded
    const m = id === 'player' ? null : party.find(p => p.storyId === id),
      pic = speakerPortrait(m);
    if (!pic) continue;
    const was = talkPose.lit.get(id) || 0,
      lit = was + ((id === speaking ? 1 : 0) - was) * step;
    talkPose.lit.set(id, lit);
    cast.push({ id, pic, lit });
  }
  if (!cast.length) return;
  // a full figure is taller than the room above the box, which hides the legs
  const tall = Math.max(200, Math.min(640, (B.y - 36) / 0.64));
  for (const c of cast) {
    // the sprite looks have big heads, so they stand a little shorter than the drawings
    c.h = c.pic instanceof HTMLImageElement ? tall : tall * 0.76;
    c.w = (c.h * c.pic.width) / c.pic.height;
  }
  // first speaker at the right edge; a crowd closes up so the last one still fits
  const gap = cast.length > 1 ? Math.min(tall * 0.34, (B.w - tall * 0.5) / (cast.length - 1)) : 0;
  cast.forEach((c, i) => (c.cx = B.x + B.w - tall * 0.26 - i * gap));
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  // the one speaking is drawn last, in front
  for (const c of cast.sort((a, b) => Number(a.id === speaking) - Number(b.id === speaking))) {
    const k = 1 + 0.05 * c.lit,
      w = c.w * k,
      h = c.h * k,
      x = Math.round(c.cx - w / 2),
      y = Math.round(B.y - tall * 0.64 + (tall - c.h) * 0.45 + 14 - 30 * c.lit);
    ctx.drawImage(shadedPortrait(c.pic), x, y, w, h);
    ctx.globalAlpha = c.lit;
    ctx.drawImage(c.pic, x, y, w, h);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function wrapText(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}
function drawDialogue() {
  if (!dialogue) return;
  if (dialogue.kind === 'map') return drawWorldMap();
  if (dialogue.kind === 'board') return drawBoard();
  if (dialogue.kind === 'quests') return drawQuests();
  const B = dialogueBox();
  // a line with an `area` cuts to the village map (js/54-search.js)
  if (dialogue.kind === 'talk' && (dialogue.lines[dialogue.i] || {}).area) drawScreamMap();
  else {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(0, 0, VW, VH);
    if (dialogue.kind === 'talk') drawTalkPortraits(B, (dialogue.lines[dialogue.i] || {}).speaker);
  }
  // charcoal card like Settings: thick slate border, side bars and a hard drop shadow
  ctx.fillStyle = '#000';
  ctx.fillRect(B.x + 8, B.y + 8, B.w, B.h);
  drawSlate(B.x, B.y, B.w, B.h);
  ctx.strokeStyle = '#343437';
  ctx.lineWidth = 7;
  ctx.strokeRect(B.x + 3.5, B.y + 3.5, B.w - 7, B.h - 7);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  if (dialogue.kind === 'talk') {
    const line = dialogue.lines[dialogue.i] || { speaker: '', text: '' };
    const m = speakerMember(line.speaker);
    const name =
      line.speaker === 'scream'
        ? 'A scream'
        : (m && m.name) || ((STORY.companions || {})[line.speaker] || {}).name || line.speaker || '';
    // name, top left: an ivory nameplate for the player, charcoal with a cyan strip for others
    const you = !!(m && m.storyId === 'player');
    ctx.font = uiDisplay(24);
    const nw = ctx.measureText(name.toUpperCase()).width + 30;
    drawUiTile(B.x + 14, B.y - 16, nw, 32, { on: you, accent: you ? '' : '#7fe3ff' });
    ctx.fillStyle = uiTileInk({ on: you });
    ctx.fillText(name.toUpperCase(), B.x + 29, B.y + 8);
    // text
    ctx.font = uiText(17);
    ctx.fillStyle = '#e9e4d4';
    const lines = wrapText(line.text || '', B.w - 52);
    lines.slice(0, 5).forEach((t, i) => ctx.fillText(t, B.x + 26, B.y + 48 + i * 24));
    ctx.font = uiText(12);
    ctx.fillStyle = UI.muted;
    ctx.fillText(
      dialogue.i + 1 + '/' + dialogue.lines.length + '  ·  ' + keyName(KB.interact) + ' / SPACE / CLICK: NEXT',
      B.x + 26,
      B.y + B.h - 16
    );
    return;
  }
  ctx.font = uiDisplay(24);
  const title = String(dialogue.title || '').toUpperCase();
  const nw = ctx.measureText(title).width + 30;
  drawUiTile(B.x + 14, B.y - 16, nw, 32, { cur: true });
  ctx.fillStyle = UI.paper;
  ctx.fillText(title, B.x + 25, B.y + 8);
  ctx.font = uiText(17);
  ctx.fillStyle = '#e9e4d4';
  wrapText(dialogue.text || '', B.w - 52)
    .slice(0, 3)
    .forEach((t, i) => ctx.fillText(t, B.x + 26, B.y + 44 + i * 24));
  const [yes, no] = dialogue.labels || ['YES', 'NO'],
    labels = [yes + '  [' + keyName(KB.interact) + ']', no + '  [ESC]'];
  dialogue.hover = -1;
  choiceButtons().forEach((r, i) => {
    const over = mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h;
    if (over) dialogue.sel = i;
    const on = dialogue.sel === i;
    drawUiTile(r.x, r.y, r.w, r.h, { on });
    ctx.fillStyle = uiTileInk({ on });
    ctx.font = uiDisplay(20);
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], r.x + r.w / 2, r.y + 25);
    ctx.textAlign = 'left';
  });
}

// ---------- home village (the map itself: js/31-village.js) ----------
function ensurePrefab(id) {
  if (!PREFABS[id] && WT_PREFABS_DEFAULT && WT_PREFABS_DEFAULT[id])
    PREFABS[id] = JSON.parse(JSON.stringify(WT_PREFABS_DEFAULT[id]));
  return !!PREFABS[id];
}
/** Char a placed prefab: drop most of the roof, break the walls down to stubs, blacken everything. */
function burnPrefab(inst, keepRoof) {
  const char = (c, k) => mixColor(mixColor(c, '#1c1917', 0.7), k > 1 ? '#3b3530' : '#000000', Math.abs(1 - k));
  inst.boxes = inst.boxes.filter(b => b.part !== 'roof' || rnd() < keepRoof);
  for (const b of inst.boxes) {
    if (b.part === 'wall' || b.part === 'prop') {
      const f = 0.25 + rnd() * 0.5;
      b.h = Math.max(0.12, b.h * f);
      b.z1 = b.z0 + b.h;
    } else if (b.part === 'roof') {
      // a collapsed roof section lying on the floor
      b.z0 = inst.z + 0.14;
      b.z1 = b.z0 + Math.min(b.h, 0.2);
      b.h = b.z1 - b.z0;
    }
    b.color = char(b.color, 0.75 + rnd() * 0.35);
  }
  inst.burned = true;
}
function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
/** After `trader.afterVisit` finished visits, the caravan's trader keeps shop by the wagons; its stock is restocked once per visit. */
function placeStoryTrader() {
  const T = STORY.trader;
  if (!T || story.completed < (T.afterVisit ?? 1)) return;
  const keep = story.traderStock && story.traderStock.visit === story.completed ? story.traderStock.inv : null;
  const p = addTrader(VILLAGE.trader.x, VILLAGE.trader.y, keep);
  if (!p) return;
  p.npc = true; // the figure is the trader from `residents`; the prop is only the rug and goods
  if (!keep) {
    story.traderStock = { visit: story.completed, inv: p.inv };
    texts.push({ x: p.x + 0.5, y: p.y + 0.5, z: 1.8, s: 'New stock', c: '#f0ede4', t: 3 });
  }
}

// ---------- venture floors ----------
function storyFloorTile(r, nearX, nearY, maxR, avoid) {
  let best = null,
    bd = Infinity;
  for (let y = r.y + 1; y < r.y + r.h - 1; y++)
    for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
      if (map[y * MW + x] !== 3 || decks.get(y * MW + x)) continue;
      if (avoid && avoid(x, y)) continue;
      // keep clear of steps: all four neighbours walkable at the same height
      let flat = true;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (map[(y + dy) * MW + x + dx] !== 3 || elev[(y + dy) * MW + x + dx] !== elev[y * MW + x]) flat = false;
      if (!flat) continue;
      const d = Math.hypot(x - nearX, y - nearY);
      if (d < bd && d <= maxR) {
        bd = d;
        best = [x, y];
      }
    }
  return best;
}
function spawnExitBlock(at = null, title = 'TREASURE LOOTED') {
  const c = at || story.mainChest,
    r = story.bossRoom;
  if (!c || (!r && !story.overworld)) return;
  const t = (story.overworld
    ? hexSpot(c.x, c.y, 1.5, 6)
    : storyFloorTile(
        r,
        c.x + 0.5 + (r.cx - c.x) * 0.25,
        c.y + 0.5 + (r.cy - c.y) * 0.25,
        99,
        (x, y) => !!propAt(x, y) || Math.hypot(x - c.x, y - c.y) < 1.5
      )) || [c.x, c.y + 2];
  story.exitBlock = { x: t[0] + 0.5, y: t[1] + 0.5, z: elevAt(t[0], t[1]), t: 0 };
  banner(title, '#7fe3ff');
  sfx('level_up');
}

// ---------- flow between village and dungeon ----------
function enterStoryDungeon() {
  story.visits++;
  story.inside = false;
  depth = 1;
  enterFloor();
  storyTrigger('ventureStart');
}
function finishStoryDungeon() {
  story.completed = Math.max(story.completed, story.visits);
  if (story.town) tickTown();
  // whoever is still down when the venture ends comes home like the rest of the fallen
  for (const d of downed) (story.fallen = story.fallen || []).push(d.m);
  downed = [];
  const failed = !!(story.venture && story.venture.failed),
    won = !failed && captureHex(story.hex);
  storyTrigger('ventureComplete', () => {
    // members who fell in the dungeon come home with the party at half health (memberDied keeps them in story.fallen)
    for (const m of story.fallen || []) {
      m.hp = Math.max(1, Math.round(m.maxhp * (hasBuilt('church') ? 1 : 0.5)));
      m.burn = 0;
      m.stunT = 0;
      m.atk = null;
      m.ai = m.storyId !== 'player';
      if (!m.ai) {
        ctrl.ai = true;
        ctrl = m;
      }
      party.push(m);
    }
    story.fallen = [];
    depth = 0;
    enterFloor();
    ventureSalvage();
    if (!failed) ventureReward();
    story.venture = null;
    restAtHome();
    if (won) banner('CAMPAIGN COMPLETE', '#f0ede4');
    arriveHome(won ? ['villageReturn', 'campaignComplete'] : ['villageReturn']);
  });
}
/** Called from enterFloor when a story run is active. */
function buildStoryFloor() {
  story.overworld = false;
  story.rules = null;
  story.pedestals = story.doors = story.entrance = story.bossRoom = story.mainChest = story.exitBlock = null;
  story.away = story.raid = null;
  story.mainChestOpened = false;
  residents = [];
  if (depth === 0) {
    dayTime = story.villageTime ?? dayTime;
    buildVillage(story.burned);
    startTown();
    migrateSearch();
    placeSearch();
    placeGroupProps();
    placeResidents();
    placeStoryTrader();
    banner(story.burned ? 'THE VILLAGE · BURNED' : 'HOME VILLAGE', story.burned ? '#e14b4b' : '#f0ede4');
  } else {
    const first = (STORY.dungeon || {}).firstVisit;
    // whoever still has no class gets the three doors again
    if (first && first.layout === 'three_doors' && party.some(m => m.classless)) {
      if (story.inside) buildDoorDungeon();
      else buildForestApproach();
    } else buildHexWorld(story.hex);
    banner(
      story.doors
        ? String((STORY.prompts || {}).inside || 'The dungeon').toUpperCase()
        : 'VENTURE ' + story.visits + ' · ' + hexName(story.hex).toUpperCase(),
      '#f0ede4'
    );
  }
  if (ctrl) computeVis(); // a dialogue can freeze the first frame, so light the floor now
}
function updateStory(dt) {
  if (!story || !ctrl || dialogue) return;
  updateResidents(dt);
  if (dialogue) return;
  updateSearch(dt);
  if (dialogue) return;
  if (depth === 0 && story.search && story.search.over && !story.search.priority) return openPriority();
  if (depth > 0 && story.doors && !story.doorsSeen && doorsInView()) {
    story.doorsSeen = true;
    storyTrigger('doorsSeen');
    if (dialogue) return;
  }
  updateVenture(dt);
  if (dialogue) return;
  updateRaid(dt);
  if (dialogue) return;
  updateMastery();
  if (dialogue) return;
  if (depth > 0) {
    const c = story.mainChest;
    if (c && openProp === c && !story.mainChestOpened) {
      story.mainChestOpened = true;
      story.mainChestCount = c.inv.length;
    }
    // looted: emptied, or closed after taking something (a full pack must not lock you in the dungeon)
    const looted =
      c && story.mainChestOpened && (c.inv.length === 0 || (openProp !== c && c.inv.length < story.mainChestCount));
    if (c && !story.exitBlock && looted && !party.some(m => m.classless)) {
      spawnExitBlock();
      if (story.overworld) ventureTalk('done', 'chest');
    }
    const b = story.exitBlock;
    if (b) {
      b.t += dt;
      const d = Math.hypot(ctrl.x - b.x, ctrl.y - b.y);
      if (d > 1.8) story.exitArmed = true;
      if (d < 0.85 && story.exitArmed) {
        story.exitArmed = false;
        const P = STORY.prompts || {};
        openChoice(
          story.away ? ACT1.villages[story.away].name : P.exitTitle || 'Venture finished',
          P.exit || 'Return to camp?',
          finishStoryDungeon
        );
      }
    }
  }
}
// The exit block is deliberately non-diegetic: a flat, glowing UI-colored cube that spins in place.
function drawStoryWorld() {
  if (story && (depth === 0 || story.away)) drawVillageSmoke();
  if (story && depth > 0) {
    drawPedestals();
    drawFirstMissionPrompts();
  }
  if (!command) drawGatePrompt();
  if (!command) {
    drawSearchPrompts();
    drawResidentPrompts();
    drawRebuildPrompts();
    drawInteriorPrompts();
  }
  drawCommand();
  drawVenture();
  drawAct1();
  if (!story || !story.exitBlock || depth === 0) return;
  const b = story.exitBlock;
  if (!seen[Math.floor(b.y) * MW + Math.floor(b.x)]) return;
  const bob = Math.sin(b.t * 3) * 6;
  const s = toScreenZ(b.x, b.y, b.z);
  const cy = s.y - 44 * ZS + bob,
    r = 24 * ZS,
    a = b.t * 1.6;
  const pts = [0, 1, 2, 3].map(i => [Math.cos(a + (i * Math.PI) / 2) * r, Math.sin(a + (i * Math.PI) / 2) * r * 0.5]);
  ctx.fillStyle = 'rgba(127,227,255,.22)';
  ctx.fillRect(s.x - 22 * ZS, s.y - 6, 44 * ZS, 12);
  const face = (top, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(s.x + px, cy + py + top) : ctx.moveTo(s.x + px, cy + py + top)));
    ctx.closePath();
    ctx.fill();
  };
  // sides
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = pts[i],
      [bx, by] = pts[(i + 1) % 4];
    if (ay + by < 0) continue;
    ctx.fillStyle = i % 2 ? '#3fb8d8' : '#5fd0ee';
    ctx.beginPath();
    ctx.moveTo(s.x + ax, cy + ay - r);
    ctx.lineTo(s.x + bx, cy + by - r);
    ctx.lineTo(s.x + bx, cy + by + r * 0.4);
    ctx.lineTo(s.x + ax, cy + ay + r * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  face(-r, '#bff3ff');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x - r - 4, cy - r * 1.8, r * 2 + 8, r * 2.6);
  ctx.lineWidth = 1;
  label(b.x, b.y, 104 * ZS + bob, 'FINISH EXPLORING', '#7fe3ff');
}
/** The story start kit for the character card: [[item id, count], ...]. */
function storyKitList(slot) {
  const m = makeMember(slot, false);
  applyClasslessKit(m);
  const out = [];
  for (const id of [m.eq.weapon, m.eq.secondary, m.eq.offhand, m.eq.body]) if (id) out.push([id, 1]);
  for (const e of m.inv) out.push([e.id, 1]);
  return out;
}

// ---------- first venture: a forest trail, a dungeon, three doors ----------
/** The forest: a quiet trail north to the dungeon entrance. */
function buildForestApproach() {
  const T = CAMPAIGN.terrain.f,
    S = ((STORY.dungeon || {}).firstVisit || {}).forestSize || 60,
    seed = story.seed ^ 0x2f6b1;
  let land = null;
  for (let k = 0; k < 6 && !(land && land.ok); k++) land = shapeHexTerrain(T, S, seed + k * 101, -Math.PI / 2, k === 5);
  const { start, goal } = land;
  const [gx, gy] = goal,
    level = elevAt(gx, gy);
  // the entrance: a stone front with stairs down between two towers, facing the trail
  for (let y = gy - 7; y <= gy - 2; y++)
    for (let x = gx - 6; x <= gx + 6; x++) {
      const i = y * MW + x;
      elev[i] = level;
      if (y <= gy - 5 && Math.abs(x - gx) <= 5) map[i] = 7;
      else if (map[i] !== 9) map[i] = 0;
    }
  map[(gy - 5) * MW + gx] = 5;
  map[(gy - 4) * MW + gx] = map[(gy - 3) * MW + gx] = map[(gy - 2) * MW + gx] = 9;
  map[(gy - 5) * MW + gx - 2] = map[(gy - 5) * MW + gx + 2] = 8;
  story.overworld = true;
  story.entrance = { x: gx + 0.5, y: gy - 3.6 };
  placeParty(start[0], start[1]);
  gate = null;
}
const atEntrance = m =>
  !!(story && story.entrance && m && Math.hypot(m.x - story.entrance.x, m.y - story.entrance.y) < 1.7);
function enterDoorDungeon() {
  story.inside = true;
  enterFloor();
  storyTrigger('dungeonEnter');
}
// An entry hall, a large central chamber with goblins, and three doors side by side in its north wall. Each door
// (`pedestals` in data/story.json) leads to its own vault with that item on a pedestal and the main chest.
// Opening one locks the other two for good.
function buildDoorDungeon() {
  const W = 64,
    H = 62,
    cx = W >> 1,
    doorY = 20;
  newMap(W, H, 1);
  const carve = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) map[y * W + x] = 3;
  };
  const mk = (x, y, w, h, pal) => ({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), pal });
  const hall = mk(cx - 6, 49, 12, 9, 0),
    chamber = mk(cx - 14, doorY + 1, 28, 20, 1),
    vaults = [mk(cx - 24, 3, 14, 11, 2), mk(cx - 7, 3, 14, 11, 3), mk(cx + 10, 3, 14, 11, 2)];
  for (const r of [hall, chamber].concat(vaults)) carve(r.x, r.y, r.w, r.h);
  carve(cx - 2, chamber.y + chamber.h, 4, hall.y - chamber.y - chamber.h);
  // behind the doors: the outer passages turn away to their vaults, the middle one runs straight
  const doorX = [cx - 4, cx - 1, cx + 2];
  vaults.forEach((r, i) => {
    const x = r.cx - 1,
      top = r.y + r.h;
    carve(x, top, 2, doorY - 1 - top);
    carve(Math.min(x, doorX[i]), doorY - 3, Math.abs(x - doorX[i]) + 2, 2);
    carve(doorX[i], doorY, 2, 1);
  });
  dungeonRooms = [hall, chamber].concat(vaults).map(r => ({ ...r }));
  paintDungeonPalettes();
  placeParty(hall.cx, hall.cy + 1);
  furnishDungeon([hall, chamber], story.seed | 0, hall.cx, hall.cy + 1);
  const D = STORY.dungeon || {},
    F = D.firstVisit || {};
  story.exitArmed = true;
  story.doorsSeen = false;
  story.chamber = chamber;
  story.pedestals = [];
  story.doors = (Array.isArray(STORY.pedestals) ? STORY.pedestals : []).slice(0, 3).map((def, i) => {
    const r = vaults[i],
      px = r.cx,
      py = r.y + 6;
    ensurePrefab(def.prefab);
    addPrefabInstance('pedestal', px, py, 0);
    story.pedestals.push({ x: px + 0.5, y: py + 0.5, def, taken: false, t: i });
    const chest = addProp('chest', r.cx, r.y + 2);
    if (chest) {
      chest.main = true;
      fillMainChest(chest, D.treasureRolls || 3);
    }
    return {
      def,
      x: doorX[i] + 1,
      y: doorY + 1,
      tx: doorX[i],
      ty: doorY,
      room: r,
      chest,
      state: 'closed',
      inst: addPrefabInstance(def.prefab, doorX[i], doorY, 0),
    };
  });
  for (const x of [chamber.x + 5, chamber.x + chamber.w - 6])
    for (const y of [chamber.y + 5, chamber.y + chamber.h - 6]) addPrefabInstance('stone_pillar', x, y, 0);
  const foe = EN[D.enemy] ? D.enemy : 'grunt',
    [lo, hi] = Array.isArray(F.enemies) ? F.enemies : [5, 7];
  for (let k = ri(lo, hi); k > 0; k--) {
    const t = storyFloorTile(
      chamber,
      ri(chamber.x + 3, chamber.x + chamber.w - 4),
      ri(chamber.y + 3, chamber.y + 11),
      6,
      (x, y) => prefabSolidCells[y * MW + x] || ents.some(e => Math.hypot(e.x - x - 0.5, e.y - y - 0.5) < 1)
    );
    if (t) spawnEnemy(foe, t[0] + 0.5, t[1] + 0.5);
  }
  gate = null;
}
/** The chamber is clear and someone stands near the doors. */
function doorsInView() {
  const D = story.doors[1] || story.doors[0];
  return (
    !!D && Math.hypot(ctrl.x - D.x, ctrl.y - D.y) < 6.5 && !ents.some(e => e.hp > 0 && roomHas(story.chamber, e.x, e.y))
  );
}
function nearDoor(m) {
  if (!story || !story.doors || depth === 0 || !m) return null;
  const near = story.doors.filter(d => d.state === 'closed' && Math.hypot(d.x - m.x, d.y - m.y) < 1.6);
  return near.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0] || null;
}
/** F at a door: the warning first if it has not been said yet, then ask, since it decides the class. */
function chooseDoor(d) {
  const P = STORY.prompts || {},
    ask = () =>
      openChoice(
        P.doorTitle || 'Three doors',
        String(P.door || 'Open the {item} door?').replace('{item}', String(d.def.label || d.def.id).toLowerCase()),
        () => openDoor(d)
      );
  if (story.doorsSeen) return ask();
  story.doorsSeen = true;
  storyTrigger('doorsSeen', ask);
}
/** Open one door and lock the others for good. */
function openDoor(d) {
  for (const o of story.doors) {
    if (o !== d) {
      o.state = 'locked';
      if (o.inst) for (const b of o.inst.boxes) b.color = mixColor(b.color, '#26231f', 0.72);
      continue;
    }
    o.state = 'open';
    for (let x = o.tx; x < o.tx + 2; x++) {
      map[(o.ty - 1) * MW + x] = 3;
      prefabSolidCells[o.ty * MW + x] = undefined;
    }
    worldPrefabs = worldPrefabs.filter(p => p !== o.inst);
  }
  paintDungeonPalettes();
  story.mainChest = d.chest;
  story.mainChestOpened = false;
  story.bossRoom = d.room;
  computeVis();
  banner(String((STORY.prompts || {}).sealed || 'The other doors lock').toUpperCase(), '#e14b4b');
  sfx('tree_fall');
  storyTrigger('doorOpened', null, d.def.id);
}
function drawFirstMissionPrompts() {
  if (dialogue) return;
  if (atEntrance(ctrl))
    label(story.entrance.x, story.entrance.y, 120 * ZS, '[' + keyName(KB.interact) + '] ENTER THE DUNGEON', '#7fe3ff');
  const d = nearDoor(ctrl);
  if (d)
    label(
      d.x,
      d.y,
      130 * ZS,
      '[' + keyName(KB.interact) + '] ' + String(d.def.label || d.def.id).toUpperCase() + ' DOOR',
      d.def.glow || '#f0ede4'
    );
}
function nearPedestal(m) {
  if (!story || !story.pedestals || depth === 0) return null;
  let best = null,
    bd = 1.6;
  for (const p of story.pedestals) {
    if (p.taken) continue;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}
/** F in the story: the gate, people, ruins, the first venture's entrance, doors and pedestal. Returns true when it did something. */
function storyInteract() {
  if (ventureInteract()) return true;
  if (siteInteract()) return true;
  if (searchInteract()) return true;
  if (interior && interiorInteract()) return true;
  if (atGate(ctrl)) {
    openWorldMap();
    return true;
  }
  const who = atBoard(ctrl) ? null : nearResident(ctrl);
  if (who) {
    if (!searchTalk(who) && !residentService(who)) talkTo(who);
    return true;
  }
  if (depth === 0 && (interiorInteract() || rebuildInteract())) return true;
  if (atEntrance(ctrl)) {
    enterDoorDungeon();
    return true;
  }
  const door = nearDoor(ctrl);
  if (door) {
    chooseDoor(door);
    return true;
  }
  const p = ctrl && ctrl.classless ? nearPedestal(ctrl) : null;
  if (!p) return false;
  takePedestal(p);
  storyTrigger('itemTaken', null, p.def.id);
  return true;
}
/** Turn the classless player into the pedestal's class, keeping level, XP, name, look and position. */
function takePedestal(p) {
  const old = ctrl,
    def = p.def;
  if (!CL[def.class]) return;
  const m = makeMember(
    {
      cid: def.class,
      subclass: def.subclass || def.class,
      gender: old.gender,
      hair: old.hair,
      hairColor: old.hairColor,
    },
    false
  );
  for (const k of ['x', 'y', 'z', 'face', 'dir', 'level', 'xp', 'name', 'storyId']) m[k] = old[k];
  m.points = (old.level - 1) * LV.pointsPerLevel;
  applyLevelGrowth(m, old.level - 1);
  applyStoryStartKit(m);
  m.spikeDone = false;
  gainLevelPerks(m, 1, old.level);
  const items = (def.items || []).filter(id => IT[id]);
  const weaponItem = items.find(id => IT[id].type === 'weapon');
  if (weaponItem) m.eq.weapon = weaponItem;
  for (const id of items) if (id !== weaponItem) autoPlace(m, id);
  m.hp = Math.max(1, (old.hp / old.maxhp) * m.maxhp);
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  party[party.indexOf(old)] = m;
  ctrl = m;
  faceTarget = m.face;
  p.taken = true;
  banner(String(def.label || def.id).toUpperCase() + ' · ' + CL[def.class].name.toUpperCase(), def.glow || '#f0ede4');
  fx.push({ kind: 'ring', x: m.x, y: m.y, r: 1.4, t: 0.6, c: def.glow || '#f3c76a' });
  sfx('level_up');
}
// Pedestal items float above their pedestals as flat glowing placeholder shapes.
function drawPedestals() {
  if (!story.pedestals) return;
  const near = ctrl && ctrl.classless ? nearPedestal(ctrl) : null;
  for (const p of story.pedestals) {
    if (p.taken || !seen[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
    const bob = Math.sin(time * 2.4 + p.t) * 5;
    const s = toScreen(p.x, p.y);
    const cx = s.x,
      cy = s.y - 62 * ZS + bob;
    const glow = p.def.glow || '#f3c76a';
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.22 + 0.1 * Math.sin(time * 4 + p.t);
    ctx.fillRect(cx - 22 * ZS, cy - 26 * ZS, 44 * ZS, 52 * ZS);
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(2, 4 * ZS);
    const id = p.def.id;
    if (id === 'tome') {
      ctx.fillStyle = '#7a3b2e';
      ctx.fillRect(cx - 14 * ZS, cy - 18 * ZS, 28 * ZS, 36 * ZS);
      ctx.fillStyle = '#e9e4d4';
      ctx.fillRect(cx + 10 * ZS, cy - 15 * ZS, 3 * ZS, 30 * ZS);
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 5 * ZS, cy - 5 * ZS, 10 * ZS, 10 * ZS);
    } else if (id === 'bow') {
      ctx.strokeStyle = '#bf9259';
      ctx.beginPath();
      ctx.arc(cx - 6 * ZS, cy, 20 * ZS, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#e9e4d4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 6 * ZS + Math.cos(-1.1) * 20 * ZS, cy + Math.sin(-1.1) * 20 * ZS);
      ctx.lineTo(cx - 6 * ZS + Math.cos(1.1) * 20 * ZS, cy + Math.sin(1.1) * 20 * ZS);
      ctx.stroke();
    } else {
      ctx.strokeStyle = glow;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 22 * ZS);
      ctx.lineTo(cx, cy - 24 * ZS);
      ctx.stroke();
      ctx.fillStyle = '#5e5850';
      ctx.fillRect(cx - 10 * ZS, cy + 10 * ZS, 20 * ZS, 4 * ZS);
    }
    ctx.lineWidth = 1;
    if (p === near)
      label(p.x, p.y, 110 * ZS + bob, keyName(KB.interact) + ': TAKE ' + String(p.def.label).toUpperCase(), glow);
  }
}
