// Campaign mode: character creation, the home village, counted ventures with scripted events, the weapon pedestal,
// the main chest and exit block, and the dialogue box. Script and numbers: data/story.json.
// The hex world map, the terrain maps and the save are in js/28-campaign.js.
// The old generated dungeon run stays as "Dungeons" (mode 'dungeon' with story === null).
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
  // a Nun's prayers are known but never on the wheel
  const known = [...new Set(m.slots.filter(Boolean).concat(m.mem, Object.keys(m.known)))].slice(0, n),
    wheel = known.filter(id => !(SP[id] && SP[id].prayer));
  m.slots = m.slots.map((_, i) => wheel[i] || null);
  m.mem = [];
  m.spell = wheel[0] || null;
  m.known = {};
  for (const id of known) m.known[id] = true;
  m.discovered = {}; // only learned spells are known for now (spell knowledge, js/23-progress.js)
}
/** Spend everything a companion has: path points on skills (the furthest along a path first), perk points on perks, spell points on spells. */
function autoSpendPoints(m) {
  const tree = !m.classless && classSkillTree(treeClass(m));
  if (tree) {
    const order = [...tree.nodes].sort((a, b) => (b.level || 1) - (a.level || 1));
    while (m.pathPts > 0 && order.some(n => buyTreeNode(m, tree, n)));
  }
  while (
    m.points > 0 &&
    (classPerks(m).some(pk => buyClassPerk(m, pk)) || generalSkills(m).some(sk => buySkill(m, sk)))
  );
  autoSpendTree(m);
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
    eyeColor: def.eyeColor || 'default',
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
      eyeColor: def.eyeColor || 'default',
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
  grantLevelPoints(m, 1, lv);
  applyLevelGrowth(m, lv - 1);
  gainLevelPerks(m, 1, lv);
  autoSpendPoints(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  return m;
}
function startStory() {
  rnd = seededDice(((Math.random() * 2 ** 32) ^ 0x5bd1e995) & 0xffffffff);
  mode = 'dungeon';
  const slot = storyPlayerSlot;
  const me = makeMember(slot, false);
  applyClasslessKit(me);
  me.name = (slot.name || '').trim() || 'You';
  me.storyId = 'player';
  downed = [];
  resetTally();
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
    opening: { seen: [], teachers: {}, musician: true }, // musician: see musicianMet
    visits: 0, // ventures started so far
    completed: 0, // ventures finished through the exit block
    done: {}, // event ids that already ran
    seed, // draws the world map and, with a hex's position, that hex's level
    map: generateWorldMap(seed), // rows of the world map; evaluated before HOME_HEX below
    captured: [HOME_HEX], // hex ids ('column,row')
    hex: null, // the hex of the current or last venture
    burned: false,
    won: false, // the lair is captured
    lairOpen: false, // see migrateLair
    pending: null, // home triggers whose events have not all played yet (kept in the save)
    overworld: false, // the current map is an open terrain map, not a dungeon
    mainChest: null,
    exitBlock: null,
    gate: null,
    exitArmed: true,
  };
  dialogue = null;
  cutscene = null;
  enterFloor();
  state = 'play';
  arriveHome(['villageStart']);
}

// ---------- events ----------
function storyEventMatches(ev, on, group) {
  if (!ev || ev.on !== on) return false;
  if (ev.once !== false && story.done[ev.id]) return false;
  if (group && ev.group !== group) return false;
  const n = on === 'villageReturn' || on === 'ventureComplete' || on === 'meet' ? story.completed : story.visits;
  if (typeof ev.venture === 'number' && ev.venture !== n) return false;
  if (typeof ev.fromVenture === 'number' && n < ev.fromVenture) return false;
  if (ev.hex && ev.hex !== story.hex) return false;
  if (ev.found && ev.found !== (stillMissingAfter() ? 'some' : 'all')) return false;
  if (ev.relic && ev.relic !== (story.venture || {}).relic) return false;
  if (ev.first !== undefined && ev.first !== !!(story.venture || {}).first) return false;
  if (ev.opening !== undefined && ev.opening !== !!(story.venture || {}).opening) return false;
  if (ev.ran !== undefined && ev.ran !== !!(story.lastRun || {}).ran) return false;
  if (ev.terrain && ev.terrain !== (HEXES.get(story.hex) || { t: '' }).t) return false;
  return true;
}
/** Run every scripted event for this trigger and the current venture count, one dialogue after another. `group` limits it to one residents group. */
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
    const lines = (ev[key] || []).map(l =>
      l.text.includes('{missing}') ? { ...l, text: l.text.replace('{missing}', lostNames()) } : l
    );
    if (lines.length && typeof cutsceneShouldPlayEvent === 'function' && cutsceneShouldPlayEvent(ev))
      playCutscene(ev.id, next, { src: ['story', 'events', ev.id, key] });
    else if (lines.length) openDialogue(lines, next, ['story', 'events', ev.id, key]);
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
  logDialogue();
}
function openChoice(title, text, onYes, onNo) {
  freezeInput();
  dialogue = { kind: 'choice', title, text, sel: 0, onYes, onNo: onNo || null, hover: -1 };
}
/** Numbered replies under a line, Fallout style. options: [{ text, pick }]. */
function openReplies(speaker, text, options) {
  freezeInput();
  dialogue = { kind: 'replies', lines: [{ speaker, text }], options, sel: 0 };
}
function pickReply(i) {
  const d = dialogue,
    o = d?.kind === 'replies' && d.options[i];
  if (!o) return;
  dialogue = null;
  sfx('ui_click');
  o.pick();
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
  else logDialogue();
}
/** Keyboard while a dialogue or prompt is open. Returns true when the key was used. */
function dialogueKey(k) {
  if (!dialogue) return false;
  if (historyKey(k)) return true;
  if (dialogue.kind === 'map') return worldMapKey(k);
  if (dialogue.kind === 'board') return boardKey(k);
  if (dialogue.kind === 'manage') return manageKey(k);
  if (dialogue.kind === 'quests') return questKey(k);
  if (dialogue.kind === 'practice') return true;
  if (dialogue.kind === 'replies') return replyKey(k);
  if (dialogue.kind === 'talk') {
    if (k === KB.interact || k === ' ' || k === 'enter' || k === 'e') advanceDialogue();
    return true;
  }
  if (k === 'escape' || k === KB.settings) {
    if (dialogue.cancelChoice) dialogue = null;
    else closeDialogue(false);
  } else if (k === 'n') closeDialogue(false);
  else if (k === 'y') closeDialogue(true);
  else if (k === KB.interact || k === 'enter' || k === ' ') closeDialogue(dialogue.sel === 0);
  else if (k.startsWith('arrow') || k === KB.left || k === KB.right || k === KB.up || k === KB.down)
    dialogue.sel = 1 - dialogue.sel;
  return true;
}
function replyKey(k) {
  const n = dialogue.options.length;
  if (k === 'escape' || k === KB.settings) dialogue = null;
  else if (k >= '1' && k <= String(n)) pickReply(Number(k) - 1);
  else if (k === 'arrowup' || k === KB.up) dialogue.sel = (dialogue.sel + n - 1) % n;
  else if (k === 'arrowdown' || k === KB.down) dialogue.sel = (dialogue.sel + 1) % n;
  else if (k === KB.interact || k === 'enter' || k === ' ') pickReply(dialogue.sel);
  return true;
}
function dialogueClick() {
  if (cutscene && dialogue?.cutscene) return advanceDialogue();
  if (cutscene && typeof cutsceneClick === 'function') return cutsceneClick();
  if (!dialogue || dialogue.kind === 'practice' || historyClick()) return;
  if (dialogue.kind === 'talk') return advanceDialogue();
  if (dialogue.kind === 'replies') return pickReply(replyRows(replyBox()).findIndex(overRect));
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
/** The reply list's box grows with what was said and how many answers there are. */
function replyBox() {
  const w = Math.min(980, VW - 40),
    x = Math.round((VW - w) / 2);
  ctx.font = uiText(17);
  const estH = 62 + dialogue.options.length * 32 + 80,
    inset = dialoguePortraitLayout({ x, y: 0, w, h: estH }, dialogue.lines[0].speaker).inset,
    said = wrapText(dialogue.lines[0].text, w - 52 - inset),
    h = Math.max(inset ? 156 : 0, 62 + said.length * 24 + dialogue.options.length * 32);
  return { x, y: Math.round(VH - h - 22), w, h, said, inset };
}
const replyRows = B =>
  dialogue.options.map((_, i) => ({
    x: B.x + 18 + (B.inset || 0),
    y: B.y + 36 + B.said.length * 24 + i * 32,
    w: B.w - 36 - (B.inset || 0),
    h: 30,
  }));
function drawReplies(B, textX = B.x + 26, textW = B.w - 52) {
  ctx.font = uiText(17);
  ctx.fillStyle = '#e9e4d4';
  B.said.forEach((t, i) => ctx.fillText(t, textX, B.y + 44 + i * 24));
  replyRows(B).forEach((r, i) => {
    if (overRect(r)) dialogue.sel = i;
    const on = dialogue.sel === i;
    if (on) drawUiTile(r.x, r.y, r.w, r.h, { on });
    ctx.fillStyle = on ? uiTileInk({ on }) : '#7fe3ff';
    ctx.font = uiText(16);
    ctx.fillText(i + 1 + '.  ' + dialogue.options[i].text, r.x + 10, r.y + 21);
  });
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  ctx.fillText(touchWords('1-' + dialogue.options.length + ' / CLICK: ANSWER  ·  ESC: LEAVE'), textX, B.y + B.h - 12);
}
function speakerMember(id) {
  return party.find(m => m.storyId === id) || (story ? residentById(id) : null) || previewSpeaker(id);
}
function dialogueName(id) {
  if (id === 'scream') return 'A scream';
  const m = speakerMember(id);
  return (m && m.name) || ((STORY.companions || {})[id] || {}).name || venturePerson(id)?.name || id || '';
}
// ---------- dialogue portraits ----------
/** The designer's drawings, keyed by private outfit id (`CHARACTER_OUTFIT_TIERS`). Missing files fall back to the in-game look, drawn large. */
const PORTRAIT_ART = /** @type {Record<string, HTMLImageElement> & { _ready?: boolean }} */ ({});
function ensurePortraitArt() {
  if (PORTRAIT_ART._ready) return;
  PORTRAIT_ART._ready = true;
  for (const id of Object.keys(CHARACTER_OUTFIT_TIERS)) {
    const im = new Image();
    im.src = 'art/portraits/' + id + '.webp?v=' + WT_V;
    PORTRAIT_ART[id] = im;
  }
}
/** Speakers who should appear in the dialogue box: party members (never the player) and anyone with a private outfit portrait. */
function dialoguePortraitSpeaker(id) {
  if (!id || id === 'player' || id === 'scream') return null;
  const m = speakerMember(id);
  if (!m) return null;
  if (characterOutfitId(m)) return m;
  return party.some(p => p.storyId === id) ? m : null;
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
/** A full-body picture of a speaker: an image or a canvas, or null when this person is not pictured in dialogue. */
function speakerPortrait(m) {
  if (!m || !dialoguePortraitSpeaker(m.storyId)) return null;
  ensurePortraitArt();
  const outfit = characterOutfitId(m);
  const art = outfit && PORTRAIT_ART[outfit];
  if (art && art.complete && art.naturalWidth) return art;
  const tier = outfit ? characterOutfitTier(m) : 0;
  const accKey = Array.isArray(m.faceAcc) ? m.faceAcc.join(',') : '';
  const expr = m.cutsceneExpr || '';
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
    m.eyeColor || 'default',
    m.brows || 'default',
    m.mouth || '',
    m.blemish || 'none',
    accKey,
    outfit || '',
    tier,
    expr,
  ].join('|');
  const exprMap = {
    angry: { brows: 'furrowed', mouth: 'frown' },
    grim: { brows: 'furrowed', mouth: 'frown' },
    surprised: { brows: 'raised', mouth: 'open' },
    sad: { brows: 'worried', mouth: 'frown' },
    happy: { brows: 'relaxed', mouth: 'smile' },
  };
  const exprOv = exprMap[expr] || null;
  let cv2 = portraitCache.get(key);
  if (!cv2) {
    cv2 = document.createElement('canvas');
    cv2.width = 480;
    cv2.height = 720;
    const slotIdx = party.indexOf(m);
    drawPortrait(
      cv2,
      m.npc ? m.c.color : m.c.color || CL[m.cid].color,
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
        eyeColor: m.eyeColor || 'default',
        brows: (exprOv && exprOv.brows) || m.brows || 'default',
        mouth: (exprOv && exprOv.mouth) || m.mouth || null,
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
/** Layout for the speaking character's portrait inside the dialogue box; `{ inset: 0 }` when nobody is pictured. */
function dialoguePortraitLayout(B, speaking) {
  const pic = speakerPortrait(dialoguePortraitSpeaker(speaking));
  if (!pic) return { inset: 0 };
  const compact = VW < 720;
  const frameH = Math.min(B.h - 18, compact ? 88 : Math.max(96, Math.min(124, B.h * 0.82)));
  const frameW = Math.round(frameH * (compact ? 0.68 : 0.74));
  return { inset: frameW + 20, pic, frameW, frameH };
}
/** How far the current speaker has popped forward (0–1). Real time, because the world is frozen while people talk. */
const talkPose = { of: null, speaking: null, at: 0, pop: 0, lit: new Map() };
/** Draw the speaking character's portrait in the dialogue box and reserve `inset` pixels for the text. */
function drawTalkPortraits(B, speaking) {
  const lay = dialoguePortraitLayout(B, speaking);
  if (dialogue && dialogue.lines) {
    for (const id of new Set(dialogue.lines.map(l => l.speaker))) {
      if (dialoguePortraitSpeaker(id)) talkPose.lit.set(id, id === speaking ? talkPose.pop : 0);
      else talkPose.lit.delete(id);
    }
  }
  if (!lay.pic) return 0;
  const now = performance.now();
  if (talkPose.of !== dialogue || talkPose.speaking !== speaking) {
    talkPose.of = dialogue;
    talkPose.speaking = speaking;
    talkPose.at = now;
    talkPose.pop = 0;
  }
  const step = 1 - Math.exp(-(now - talkPose.at) / 70);
  talkPose.at = now;
  talkPose.pop += (1 - talkPose.pop) * step;
  if (dialoguePortraitSpeaker(speaking)) talkPose.lit.set(speaking, talkPose.pop);
  const pop = talkPose.pop,
    k = 1 + 0.04 * pop,
    fw = lay.frameW * k,
    fh = lay.frameH * k,
    x = Math.round(B.x + 14 + (lay.frameW - fw) / 2),
    y = Math.round(B.y + (B.h - fh) / 2 - 6 * pop);
  ctx.save();
  drawSlate(x - 3, y - 3, fw + 6, fh + 6, UI.line);
  ctx.fillStyle = UI.frame;
  ctx.fillRect(x - 3, y - 3, 5, fh + 6);
  ctx.fillRect(x + fw - 2, y - 3, 5, fh + 6);
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 0.5, y + 0.5, fw - 1, fh - 1);
  ctx.lineWidth = 1;
  ctx.imageSmoothingEnabled = true;
  const pad = 4,
    iw = fw - pad * 2,
    ih = (iw * lay.pic.height) / lay.pic.width,
    drawH = Math.min(ih, fh - pad * 2);
  ctx.drawImage(lay.pic, x + pad, y + fh - pad - drawH, iw, drawH);
  ctx.restore();
  return lay.inset;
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
  if (dialogue.kind === 'practice') {
    ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, (performance.now() - dialogue.started) / 360) + ')';
    ctx.fillRect(0, 0, VW, VH);
    return;
  }
  if (dialogue.kind === 'map') return drawWorldMap();
  if (dialogue.kind === 'board') return drawBoard();
  if (dialogue.log !== undefined) return drawHistory();
  if (dialogue.kind === 'quests') {
    drawQuests();
    return drawHistoryButton();
  }
  const B = dialogue.kind === 'replies' ? replyBox() : dialogueBox();
  const speaking =
    dialogue.kind === 'replies'
      ? dialogue.lines[0].speaker
      : dialogue.kind === 'talk'
        ? (dialogue.lines[dialogue.i] || {}).speaker
        : '';
  // a line with an `area` cuts to the village map (js/54-search.js)
  if (dialogue.kind === 'talk' && (dialogue.lines[dialogue.i] || {}).area) drawScreamMap();
  else {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(0, 0, VW, VH);
  }
  // charcoal card like Settings: thick slate border, side bars and a hard drop shadow
  ctx.fillStyle = '#000';
  ctx.fillRect(B.x + 8, B.y + 8, B.w, B.h);
  drawSlate(B.x, B.y, B.w, B.h);
  ctx.strokeStyle = UI.frame;
  ctx.lineWidth = 7;
  ctx.strokeRect(B.x + 3.5, B.y + 3.5, B.w - 7, B.h - 7);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  const textInset = dialogue.kind === 'talk' || dialogue.kind === 'replies' ? drawTalkPortraits(B, speaking) : 0;
  const textX = B.x + 26 + textInset,
    textW = B.w - 52 - textInset;
  if (dialogue.kind === 'replies') {
    const name = dialogueName(dialogue.lines[0].speaker).toUpperCase();
    ctx.font = uiDisplay(24);
    drawUiTile(B.x + 14, B.y - 16, ctx.measureText(name).width + 30, 32, { accent: '#7fe3ff' });
    ctx.fillStyle = uiTileInk({});
    ctx.fillText(name, B.x + 29, B.y + 8);
    return drawReplies(B, textX, textW);
  }
  if (dialogue.kind === 'talk') {
    const line = dialogue.lines[dialogue.i] || { speaker: '', text: '' };
    const m = speakerMember(line.speaker);
    const name = dialogueName(line.speaker);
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
    const lines = wrapText(line.text || '', textW);
    lines.slice(0, 5).forEach((t, i) => ctx.fillText(t, textX, B.y + 48 + i * 24));
    ctx.font = uiText(12);
    ctx.fillStyle = UI.muted;
    ctx.fillText(
      dialogue.i +
        1 +
        '/' +
        dialogue.lines.length +
        '  ·  ' +
        (touchOn ? '' : keyName(KB.interact) + ' / SPACE / ') +
        touchWords('CLICK: NEXT'),
      B.x + 26,
      B.y + B.h - 16
    );
    drawHistoryButton();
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
    labels = touchOn ? [yes, no] : [yes + '  [' + keyName(KB.interact) + ']', no + '  [ESC]'];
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
  if (story.venture?.opening) openingOnArrival();
  else storyTrigger('ventureStart');
}
/** Members who fell (memberDied keeps them in story.fallen) rejoin the party with this share of their health. */
function bringFallenBack(share) {
  for (const m of story.fallen || []) {
    m.hp = Math.max(1, Math.round(m.maxhp * share));
    m.burn = 0;
    m.stunT = 0;
    m.atk = null;
    m.ai = m.storyId !== 'player';
    if (!m.ai) {
      ctrl.ai = true;
      ctrl = m;
      m.ai = false; // they may already have been `ctrl`, carried home
    } else Object.assign(m, { x: ctrl.x, y: ctrl.y, z: ctrl.z });
    party.push(m);
  }
  story.fallen = [];
}
/** onward: called instead of the homecoming, for travelling straight on from a village (quickTravel). */
function finishStoryDungeon(onward = null) {
  const v = story.venture;
  const openingTrip = !!v?.opening;
  const firstReturn = openingTrip && !!v.interrupted;
  if (firstReturn) {
    story.opening.hex = story.hex;
    story.burned = true;
  }
  if (!openingTrip || firstReturn) {
    if (story.opening) story.completed++;
    else story.completed = Math.max(story.completed, story.visits);
  }
  if (story.town) tickTown();
  if (openingTrip) v.extraction = openingExtraction(v);
  // whoever is still down when the venture ends comes home like the rest of the fallen
  for (const d of downed) (story.fallen = story.fallen || []).push(d.m);
  downed = [];
  // leaving a weapon behind: the hex stays open for another try
  if (v && v.type === 'relic') v.failed = !v.got;
  const hurt = openingTrip && v.extraction.lenient;
  story.lastRun = { ran: !!(v && v.ran) && !hurt };
  const failed = !!(v && v.failed),
    // going back to a village only pays when there was a raid to beat
    paid = !story.away || !story.captured.includes(story.hex) || raidPay(story.away),
    won = (!failed || firstReturn) && captureHex(story.hex);
  const returnHome = () => {
    bringFallenBack(hasBuilt('church') ? 1 : 0.5);
    depth = 0;
    enterFloor();
    if (paid) ventureSalvage();
    if (!failed) ventureReward();
    story.venture = null;
    restAtHome();
    if (onward) {
      story.pending = ['villageReturn']; // a save made now still has the homecoming to play
      return onward();
    }
    if (won) banner('CAMPAIGN COMPLETE', '#f0ede4');
    arriveHome(openingTrip && !firstReturn ? [] : won ? ['villageReturn', 'campaignComplete'] : ['villageReturn']);
  };
  if (openingTrip) finishOpeningTrip(v, returnHome);
  else storyTrigger('ventureComplete', returnHome);
}
/** Called from enterFloor when a story run is active. */
function buildStoryFloor() {
  story.overworld = false;
  story.rules = null;
  story.pedestals = story.bossRoom = story.mainChest = story.exitBlock = null;
  story.away = story.raid = null;
  story.mainChestOpened = false;
  residents = [];
  if (depth === 0) {
    dayTime = story.villageTime ?? dayTime;
    buildVillage(story.burned);
    // a campaign that did the first venture before the sword was taken there
    if (story.opening?.hex && !story.opening.sword && storyPlayer()?.classless) openingSword(storyPlayer());
    startTown();
    migrateSearch();
    placeSearch();
    placeGroupProps();
    placeResidents();
    placeStoryTrader();
    placePatrols();
    banner('VILLAGE', story.burned ? '#e14b4b' : '#f0ede4');
  } else {
    const relic = !siteAt(story.hex) && relicAt(story.hex);
    if (relic) buildRelicHex(story.hex, relic);
    else buildHexWorld(story.hex);
    placeApprenticeshipTeachers();
    const where = relic ? relicPlace(relic) : hexName(story.hex);
    banner('VENTURE ' + story.visits + ' · ' + where.toUpperCase(), '#f0ede4');
  }
  if (ctrl) computeVis(); // a dialogue can freeze the first frame, so light the floor now
}
function updateStory(dt) {
  if (!story || !ctrl || dialogue) return;
  updateResidents(dt);
  if (dialogue) return;
  updatePatrols(dt);
  if (dialogue) return;
  updateSearch(dt);
  if (dialogue) return;
  if (depth === 0 && story.search && story.search.over && !story.search.priority) return openPriority();
  updateVenture(dt);
  if (dialogue) return;
  updateDig(dt);
  updateRaid(dt);
  arriveAtSite();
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
    if (c && !story.exitBlock && looted && campaignCanVenture()) {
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
          story.venture?.opening
            ? openingExitText()
            : story.venture && story.venture.type === 'relic' && !story.venture.got
              ? P.exitEmpty || 'Head home without it?'
              : P.exit || 'Return to camp?',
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
    drawStrike();
    drawOpeningSmoke();
    drawApprenticeshipPrompt();
    drawPedestals();
  }
  drawStealth();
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
  label(
    b.x,
    b.y,
    104 * ZS + bob,
    story.venture && story.venture.type === 'relic' ? 'HEAD HOME' : 'FINISH EXPLORING',
    '#7fe3ff'
  );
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
  if (openingInteract() || apprenticeshipInteract()) return true;
  if (storyUse()) return true;
  return openingInteract(true) || apprenticeshipInteract(true);
}
/** Everything else F does in the story. */
function storyUse() {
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
  const p = ctrl && depth > 0 ? nearPedestal(ctrl) : null;
  if (!p) return false;
  if (story.venture?.opening) {
    takeArmorySword(p);
    return true;
  }
  const first = !!ctrl.classless;
  if (!first && !(p.def.items || []).filter(id => IT[id]).every(id => autoPlace(ctrl, id))) {
    say(ctrl, 'No room in your pack', '#8c8578');
    sfx('ui_denied');
    return true;
  }
  if (story.venture) story.venture.first = first;
  if (first) takePedestal(p);
  else p.taken = true;
  relicTaken(p.def.id);
  storyTrigger('itemTaken');
  return true;
}
/** Turn the classless player into the pedestal's class, keeping level, XP, name, look and position. */
function takePedestal(p) {
  if (story.venture?.opening) return takeArmorySword(p);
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
  grantLevelPoints(m, 1, old.level);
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
  const near = ctrl ? nearPedestal(ctrl) : null;
  for (const p of story.pedestals) {
    if (p.taken || !seen[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
    // a thing that is really there needs no icon over it, only the key when you can reach it
    if (p.def.diegetic) {
      if (p === near)
        label(p.x, p.y, 66 * ZS, keyName(KB.interact) + ': TAKE ' + String(p.def.label).toUpperCase(), p.def.glow);
      continue;
    }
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
