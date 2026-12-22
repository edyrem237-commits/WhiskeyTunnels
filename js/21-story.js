// Campaign mode (story): character creation, the home village, counted ventures out onto the world map (21-worldmap.js) with scripted events,
// the goblin dungeon with its main chest and exit block, and the dialogue box. Script and numbers: data/story.json.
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
  m.spellPicks = 0;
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
function makeCompanion(id) {
  const def = (STORY.companions || {})[id];
  if (!def || !CL[def.class]) return null;
  const m = makeMember({ cid: def.class, subclass: def.subclass || def.class, gender: def.gender }, true);
  m.name = def.name || id;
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
  story = {
    ventures: 0, // trips out onto the world map so far
    completed: 0, // ventures finished through the exit block
    done: {}, // event ids that already ran
    seeds: [],
    mainChest: null,
    exitBlock: null,
    gate: null,
    gateArmed: true,
    cleared: homeHexes(), // world map hexes already finished: key -> venture number (the home village is 0)
    hex: null, // the hex this venture is on
    won: false, // the lair has been cleared
    exitArmed: true,
    smokeT: 0,
  };
  dialogue = null;
  enterFloor();
  state = 'play';
  storyTrigger('villageStart');
}

// ---------- events ----------
function storyEventMatches(ev, on) {
  if (!ev || ev.on !== on) return false;
  if (ev.once !== false && story.done[ev.id]) return false;
  const n =
    on === 'villageReturn' || on === 'ventureComplete' || on === 'campaignWon' ? story.completed : story.ventures;
  if (typeof ev.venture === 'number' && ev.venture !== n) return false;
  if (typeof ev.fromVenture === 'number' && n < ev.fromVenture) return false;
  return true;
}
/** Run every scripted event for this trigger and the current venture count, one dialogue after another. */
function storyTrigger(on, then) {
  if (!story) return;
  const evs = (STORY.events || []).filter(ev => storyEventMatches(ev, on));
  const next = () => {
    const ev = evs.shift();
    if (!ev) {
      if (then) then();
      return;
    }
    story.done[ev.id] = true;
    if (Array.isArray(ev.lines) && ev.lines.length) openDialogue(ev.lines, next);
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
function openDialogue(lines, onEnd) {
  freezeInput();
  dialogue = { kind: 'talk', lines: lines.slice(), i: 0, onEnd: onEnd || null };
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
  if (dialogue.kind === 'map') return worldMapClick();
  if (dialogue.kind === 'talk') return advanceDialogue();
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
  return party.find(m => m.storyId === id) || null;
}
const portraitCache = new Map();
function speakerPortrait(m) {
  if (!m) return null;
  const key = m.storyId + '|' + m.cid + '|' + m.hair + '|' + m.hairColor;
  let cv2 = portraitCache.get(key);
  if (!cv2) {
    cv2 = document.createElement('canvas');
    cv2.width = 220;
    cv2.height = 220;
    const slotIdx = party.indexOf(m);
    drawPortrait(
      cv2,
      CL[m.cid].color,
      m.hair || defaultHair(m.gender, Math.max(0, slotIdx)),
      m.hairColor || defaultHairColor(Math.max(0, slotIdx)),
      m.cid,
      m.gender
    );
    portraitCache.set(key, cv2);
  }
  return cv2;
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
  const B = dialogueBox();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(0, 0, VW, VH);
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
    const name = (m && m.name) || ((STORY.companions || {})[line.speaker] || {}).name || line.speaker || '';
    // portrait on the right side of the box
    const P = B.h - 24,
      px = B.x + B.w - P - 12,
      py = B.y + 12;
    ctx.fillStyle = '#1e1e20';
    ctx.fillRect(px, py, P, P);
    const pc = speakerPortrait(m);
    if (pc) ctx.drawImage(pc, px, py, P, P);
    ctx.strokeStyle = UI.edge;
    ctx.strokeRect(px + 0.5, py + 0.5, P - 1, P - 1);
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
    const lines = wrapText(line.text || '', px - B.x - 48);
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
  const labels = ['YES  [' + keyName(KB.interact) + ']', 'NO  [ESC]'];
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

// ---------- home village ----------
const VILLAGE = { W: 60, H: 60, fx0: 8, fy0: 8, fx1: 51, fy1: 51, gateX: 29, cx: 29, cy: 29 };
function storyBurned() {
  const v = STORY.village || {};
  return !!story && story.completed >= (v.burnAfterVenture || 1);
}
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
function buildVillage(burned) {
  const V = VILLAGE;
  const keepRnd = rnd;
  rnd = mulberry32(((STORY.village && STORY.village.seed) || 1207) | 0); // same layout every time
  newMap(V.W, V.H, 0);
  for (const id of ['fountain', 'market_stall', 'village_fence', 'village_gate', 'timber_cabin', 'stone_outpost'])
    ensurePrefab(id);
  const inside = (x, y) => x > V.fx0 && x < V.fx1 && y > V.fy0 && y < V.fy1;
  const set = (x, y, t) => {
    if (x >= 0 && y >= 0 && x < V.W && y < V.H) map[y * V.W + x] = t;
  };
  // plaza around the fountain, and roads out to the fence on all four sides
  for (let y = V.cy - 5; y <= V.cy + 6; y++) for (let x = V.cx - 5; x <= V.cx + 6; x++) set(x, y, 3);
  for (let y = 0; y < V.H; y++)
    for (const x of [V.cx, V.cx + 1]) if (y < V.cy - 5 || (y > V.cy + 6 && y < V.fy1)) set(x, y, 9);
  for (let x = V.fx0 + 1; x < V.fx1; x++)
    for (const y of [V.cy, V.cy + 1]) if (x < V.cx - 5 || x > V.cx + 6) set(x, y, 9);
  // houses (doors face the plaza) and the market east of the plaza
  /** @type {[string, number, number, number][]} */
  const houses = [
    ['timber_cabin', 12, 12, 0],
    ['timber_cabin', 19, 12, 0],
    ['stone_outpost', 12, 19, 0],
    ['timber_cabin', 37, 12, 0],
    ['stone_outpost', 44, 12, 0],
    ['timber_cabin', 44, 19, 0],
    ['timber_cabin', 12, 38, 2],
    ['stone_outpost', 12, 45, 2],
    ['timber_cabin', 19, 45, 2],
    ['timber_cabin', 37, 45, 2],
    ['stone_outpost', 44, 45, 2],
  ];
  const stalls = [
    [37, 33],
    [41, 33],
    [37, 37],
    [41, 37],
  ];
  const blocked = new Uint8Array(V.W * V.H);
  const block = (x0, y0, w, d, pad) => {
    for (let y = y0 - pad; y < y0 + d + pad; y++)
      for (let x = x0 - pad; x < x0 + w + pad; x++)
        if (x >= 0 && y >= 0 && x < V.W && y < V.H) blocked[y * V.W + x] = 1;
  };
  const ruins = [];
  const fountain = addPrefabInstance('fountain', V.cx - 1, V.cy - 1, 0);
  block(V.cx - 1, V.cy - 1, 3, 3, 1);
  if (fountain && burned) for (const b of fountain.boxes) b.color = mixColor(b.color, '#2b2623', 0.4);
  for (const [id, x, y, rot] of houses) {
    const inst = addPrefabInstance(id, x, y, rot);
    block(x, y, 5, 5, 1);
    if (inst && burned) {
      burnPrefab(inst, 0.15);
      ruins.push(inst);
    }
  }
  for (const [x, y] of stalls) {
    const inst = addPrefabInstance('market_stall', x, y, 0);
    block(x, y, 3, 2, 1);
    if (inst && burned) {
      burnPrefab(inst, 0.1);
      ruins.push(inst);
    }
  }
  // fence around the village with a small gate on the north side, toward the dungeon road
  for (let x = V.fx0; x <= V.fx1; x++)
    for (const y of [V.fy0, V.fy1]) {
      if (y === V.fy0 && (x === V.gateX || x === V.gateX + 1)) continue;
      if (!burned) addPrefabInstance('village_fence', x, y, 0);
      else if (x % 4 === 0) burnPrefab(addPrefabInstance('village_fence', x, y, 0), 0);
      blocked[y * V.W + x] = 1;
    }
  for (let y = V.fy0 + 1; y < V.fy1; y++)
    for (const x of [V.fx0, V.fx1]) {
      if (!burned) addPrefabInstance('village_fence', x, y, 1);
      else if (y % 4 === 0) burnPrefab(addPrefabInstance('village_fence', x, y, 1), 0);
      blocked[y * V.W + x] = 1;
    }
  const gateInst = addPrefabInstance('village_gate', V.gateX, V.fy0, 0);
  if (gateInst && burned) burnPrefab(gateInst, 0);
  // market goods and a few household containers
  for (const [type, x, y] of [
    ['crate', 45, 34],
    ['barrel', 45, 35],
    ['crate', 45, 38],
    ['barrel', 36, 40],
  ])
    if (!burned) addProp(type, x, y);
  // trees: dense forest outside the fence (the north road stays clear), a few inside
  for (let y = 0; y < V.H; y++)
    for (let x = 0; x < V.W; x++) {
      const i = y * V.W + x;
      if (map[i] !== 0 || blocked[i]) continue;
      const out = !inside(x, y) && !(x >= V.fx0 && x <= V.fx1 && (y === V.fy0 || y === V.fy1));
      const edge = x === 0 || y === 0 || x === V.W - 1 || y === V.H - 1;
      const p = edge ? 1 : out ? 0.38 : 0.035;
      if (rnd() < p) map[i] = 2;
    }
  if (burned) {
    // scorched ground around the ruins and along the fence line, charred trees inside and near the fence
    for (let y = 0; y < V.H; y++)
      for (let x = 0; x < V.W; x++) {
        const i = y * V.W + x;
        const nearFence =
          x >= V.fx0 - 3 &&
          x <= V.fx1 + 3 &&
          y >= V.fy0 - 3 &&
          y <= V.fy1 + 3 &&
          !(inside(x, y) && x > V.fx0 + 3 && x < V.fx1 - 3 && y > V.fy0 + 3 && y < V.fy1 - 3);
        if (map[i] === 2 && (inside(x, y) || (nearFence && rnd() < 0.55))) map[i] = 13;
        else if (map[i] === 0 && (blocked[i] ? rnd() < 0.8 : inside(x, y) ? rnd() < 0.3 : nearFence && rnd() < 0.25))
          map[i] = 14;
      }
  }
  rnd = keepRnd;
  // the village is home: everything inside the fence starts explored
  for (let y = V.fy0 - 2; y <= V.fy1 + 2; y++) for (let x = V.fx0 - 2; x <= V.fx1 + 2; x++) seen[y * V.W + x] = 1;
  story.ruins = ruins;
  story.gate = { x: V.gateX + 1, y: V.fy0 + 0.5 };
  gate = { x: V.gateX + 1, y: V.fy0 + 0.5, label: 'GATE' };
  story.gateArmed = true;
  placeParty(V.cx, V.cy + 3);
}

/** After `trader.afterVenture` finished ventures, a trader waits by the market; its stock is restocked once per venture. */
function placeStoryTrader() {
  const T = STORY.trader;
  if (!T || story.completed < (T.afterVenture ?? 1)) return;
  const keep = story.traderStock && story.traderStock.venture === story.completed ? story.traderStock.inv : null;
  const p = addTrader(T.x ?? 39, T.y ?? 31, keep);
  if (!p) return;
  if (!keep) {
    story.traderStock = { venture: story.completed, inv: p.inv };
    texts.push({ x: p.x + 0.5, y: p.y + 0.5, z: 1.8, s: 'A trader has arrived', c: '#f0ede4', t: 3 });
  }
}

// ---------- goblin dungeon ----------
function storyDungeonSeed() {
  // randomised for now (the designer will fix this map later); kept per venture so a reload of the same venture matches
  if (!story.seeds[story.ventures]) story.seeds[story.ventures] = (rnd() * 0x7fffffff) | 0;
  return story.seeds[story.ventures];
}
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
function buildStoryDungeon() {
  const D = STORY.dungeon || {};
  const seed = storyDungeonSeed();
  const rooms = generateRoomDungeon(seed);
  const order = rooms.map((r, i) => i).sort((a, b) => rooms[a].cx + rooms[a].cy - (rooms[b].cx + rooms[b].cy));
  let r0 = rooms[order[0]];
  const boss = rooms.find(r => r.role === 'central') || rooms[order[order.length - 1]];
  if (r0 === boss) r0 = rooms[order[1]] || r0;
  boss.role = 'treasure_hall';
  placeParty(r0.cx, r0.cy);
  applyDungeonVerticalityAndArchitecture(rooms, seed, [r0.cx, r0.cy]);
  const foe = EN[D.enemy] ? D.enemy : 'grunt',
    bossType = EN[D.boss] ? D.boss : 'brute';
  const spawnIn = (type, r, x, y) => {
    spawnEnemy(type, x + 0.5, y + 0.5);
    const e = ents[ents.length - 1];
    e.z = elevAt(x, y);
    e.room = rooms.indexOf(r);
    return e;
  };
  const [lo, hi] = Array.isArray(D.enemiesPerRoom) ? D.enemiesPerRoom : [2, 3];
  const kinds = lootPropKinds().filter(k => k !== 'chest');
  for (const r of rooms) {
    if (r === r0) continue;
    if (r !== boss) {
      const n = ri(lo, hi);
      for (let k = 0; k < n; k++) {
        const t = storyFloorTile(r, ri(r.x + 2, r.x + r.w - 3), ri(r.y + 2, r.y + r.h - 3), 6);
        if (t) spawnIn(foe, r, t[0], t[1]);
      }
    }
    const pt = storyFloorTile(r, r.x + 1, r.y + r.h - 2, 4, (x, y) => !!propAt(x, y));
    if (pt && kinds.length && rnd() < 0.7) addProp(kinds[ri(0, kinds.length - 1)], pt[0], pt[1]);
  }
  // the big room: the main chest at the back, guarded by the troll and goblins
  const ct = storyFloorTile(boss, boss.cx, boss.y + 2, 99) || [boss.cx, boss.cy];
  const chest = addProp('chest', ct[0], ct[1]);
  if (chest) {
    chest.main = true;
    fillMainChest(chest, D.treasureRolls || 3);
  }
  story.mainChest = chest;
  story.mainChestOpened = false;
  story.exitBlock = null;
  story.exitArmed = true;
  story.bossRoom = boss;
  const bt = storyFloorTile(boss, boss.cx, boss.cy, 99, (x, y) => Math.hypot(x - ct[0], y - ct[1]) < 2);
  if (bt) spawnIn(bossType, boss, bt[0], bt[1]);
  for (let k = 0; k < (D.bossRoomEnemies || 0); k++) {
    const t = storyFloorTile(
      boss,
      ri(boss.x + 2, boss.x + boss.w - 3),
      ri(boss.y + 2, boss.y + boss.h - 3),
      6,
      (x, y) => !!propAt(x, y)
    );
    if (t) spawnIn(foe, boss, t[0], t[1]);
  }
  gate = null;
}
function spawnExitBlock() {
  const c = story.mainChest,
    r = story.bossRoom;
  if (!c || !r) return;
  const t = storyFloorTile(
    r,
    c.x + 0.5 + (r.cx - c.x) * 0.25,
    c.y + 0.5 + (r.cy - c.y) * 0.25,
    99,
    (x, y) => !!propAt(x, y) || Math.hypot(x - c.x, y - c.y) < 1.5
  ) || [c.x, c.y + 2];
  story.exitBlock = { x: t[0] + 0.5, y: t[1] + 0.5, z: elevAt(t[0], t[1]), t: 0 };
  banner('TREASURE LOOTED', '#7fe3ff');
  sfx('level_up');
}

// ---------- flow between village and dungeon ----------
/** Leave the village for a world map hex: one more venture, and the event counter moves with it. */
function startVenture(hex) {
  story.hex = hex;
  story.ventures++;
  depth = 1;
  enterFloor();
  storyTrigger('ventureStart');
}
function finishVenture() {
  story.completed = Math.max(story.completed, story.ventures);
  const lair = !!story.hex && story.hex.t === 'L' && !story.won;
  if (story.hex) story.cleared.set(hexKey(story.hex.c, story.hex.r), story.ventures);
  story.hex = null;
  if (lair) story.won = true;
  storyTrigger('ventureComplete', () => {
    // members who fell in the dungeon come home with the party at half health (memberDied keeps them in story.fallen)
    for (const m of story.fallen || []) {
      m.hp = Math.max(1, Math.round(m.maxhp * 0.5));
      m.burn = 0;
      m.stunT = 0;
      m.atk = null;
      m.ai = true;
      party.push(m);
    }
    story.fallen = [];
    depth = 0;
    enterFloor();
    const won = () => {
      if (!lair) return;
      banner('CAMPAIGN WON', '#f0ede4');
      storyTrigger('campaignWon');
    };
    storyTrigger('villageReturn', won);
  });
}
/** Called from enterFloor when a story run is active. */
function buildStoryFloor() {
  story.choiceRooms = story.pedestals = null; // the pedestal rooms belong to the first venture only
  if (depth === 0) {
    const burned = storyBurned();
    buildVillage(burned);
    placeStoryTrader();
    banner(burned ? 'THE VILLAGE · BURNED' : 'HOME VILLAGE', burned ? '#e14b4b' : '#f0ede4');
  } else {
    const first = (STORY.dungeon || {}).firstVenture;
    if (story.ventures === 1 && first && first.layout === 'pedestal_rooms') buildPedestalDungeon();
    else buildStoryDungeon();
    banner('VENTURE ' + story.ventures + (story.hex ? ' · ' + hexName(story.hex).toUpperCase() : ''), '#f0ede4');
  }
  if (ctrl) computeVis(); // a dialogue can freeze the first frame, so light the floor now
}
function updateStory(dt) {
  if (!story || !ctrl || dialogue) return;
  if (depth === 0 && story.gate) {
    const d = Math.hypot(ctrl.x - story.gate.x, ctrl.y - story.gate.y);
    if (d > 2.4) story.gateArmed = true;
    if (d < 1.3 && story.gateArmed) {
      story.gateArmed = false;
      openWorldMap();
    }
    if (story.ruins && story.ruins.length) {
      story.smokeT -= dt;
      if (story.smokeT <= 0) {
        story.smokeT = 0.35;
        const r = story.ruins[Math.floor(rnd() * story.ruins.length)];
        fx.push({
          kind: 'dark_smoke',
          x: r.x + rnd() * r.w,
          y: r.y + rnd() * r.d,
          z: 18 + rnd() * 10,
          vx: 0.3,
          vy: -0.1,
          vz: 18 + rnd() * 10,
          size: 14 + rnd() * 12,
          c: ['#1c1917', '#2b2623', '#3b3530'][Math.floor(rnd() * 3)],
          t: 2.4,
          dur: 2.4,
        });
      }
    }
  }
  if (depth > 0 && story.choiceRooms && !story.sealed) {
    const k = story.choiceRooms.findIndex(r => roomHas(r, ctrl.x, ctrl.y));
    if (k >= 0) sealChoiceRooms(k);
  }
  if (depth > 0) {
    const c = story.mainChest;
    if (c && openProp === c && !story.mainChestOpened) {
      story.mainChestOpened = true;
      story.mainChestCount = c.inv.length;
    }
    // looted: emptied, or closed after taking something (a full pack must not lock you in the dungeon)
    const looted =
      c && story.mainChestOpened && (c.inv.length === 0 || (openProp !== c && c.inv.length < story.mainChestCount));
    if (c && !story.exitBlock && looted) spawnExitBlock();
    const b = story.exitBlock;
    if (b) {
      b.t += dt;
      const d = Math.hypot(ctrl.x - b.x, ctrl.y - b.y);
      if (d > 1.8) story.exitArmed = true;
      if (d < 0.85 && story.exitArmed) {
        story.exitArmed = false;
        const P = STORY.prompts || {};
        openChoice(P.exitTitle || 'Venture complete', P.exit || 'Return to the village?', finishVenture);
      }
    }
  }
}
// The exit block is deliberately non-diegetic: a flat, glowing UI-colored cube that spins in place.
function drawStoryWorld() {
  if (story && depth > 0) drawPedestals();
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

// ---------- first venture: three rooms, three pedestals ----------
// A hub (spawn) with three hallways: west, north and east. Each room holds one pedestal, goblins, the troll and
// a main chest. Stepping into a room walls off the other two hallways, so the pedestal there decides your class.
function buildPedestalDungeon() {
  const W = 72,
    H = 58;
  newMap(W, H, 1);
  const carve = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) map[y * W + x] = 3;
  };
  const mk = (x, y, w, h, pal) => ({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), pal });
  const hub = mk(29, 42, 14, 12, 0);
  hub.role = 'spawn';
  const rooms = [mk(3, 20, 17, 14, 2), mk(28, 3, 16, 15, 3), mk(52, 20, 17, 14, 1)];
  rooms[0].dir = 'west';
  rooms[1].dir = 'north';
  rooms[2].dir = 'east';
  for (const r of [hub].concat(rooms)) carve(r.x, r.y, r.w, r.h);
  // hallways, 3 tiles wide; seals sit on the first tiles past the hub wall
  const seals = [[], [], []];
  // west: out of the hub's left side, then north into the west room's floor
  carve(10, 46, hub.x - 10, 3);
  carve(10, rooms[0].y + rooms[0].h, 3, 46 - (rooms[0].y + rooms[0].h));
  for (let y = 46; y < 49; y++) for (let x = hub.x - 2; x < hub.x; x++) seals[0].push([x, y]);
  // north: straight up from the hub's top side
  carve(35, rooms[1].y + rooms[1].h, 3, hub.y - (rooms[1].y + rooms[1].h));
  for (let y = hub.y - 2; y < hub.y; y++) for (let x = 35; x < 38; x++) seals[1].push([x, y]);
  // east: mirror of west
  carve(hub.x + hub.w, 46, 62 - (hub.x + hub.w), 3);
  carve(59, rooms[2].y + rooms[2].h, 3, 46 - (rooms[2].y + rooms[2].h));
  for (let y = 46; y < 49; y++) for (let x = hub.x + hub.w; x < hub.x + hub.w + 2; x++) seals[2].push([x, y]);
  dungeonRooms = [hub].concat(rooms).map(r => ({ ...r }));
  paintDungeonPalettes();
  placeParty(hub.cx, hub.cy + 2);
  const D = STORY.dungeon || {},
    F = D.firstVenture || {};
  const foe = EN[D.enemy] ? D.enemy : 'grunt',
    bossType = EN[D.boss] ? D.boss : 'brute';
  const defs = Array.isArray(STORY.pedestals) ? STORY.pedestals : [];
  story.pedestals = [];
  story.choiceRooms = rooms;
  story.seals = seals;
  story.sealed = false;
  story.mainChest = null;
  story.exitBlock = null;
  story.exitArmed = true;
  const [lo, hi] = Array.isArray(F.enemiesPerRoom) ? F.enemiesPerRoom : [2, 3];
  rooms.forEach((r, i) => {
    // the pedestal stands on the entrance side of the room, the treasure at the far side
    const def = defs[i % Math.max(1, defs.length)];
    const ex = r.dir === 'west' ? 11 : r.dir === 'east' ? 60 : 36;
    const ey = r.y + r.h - 1;
    const px = clamp(ex, r.x + 2, r.x + r.w - 3),
      py = r.dir === 'north' ? r.y + r.h - 5 : r.y + r.h - 5;
    if (def) {
      addPrefabInstance('pedestal', px, py, 0);
      story.pedestals.push({ x: px + 0.5, y: py + 0.5, def, taken: false, room: i, t: i });
    }
    const back = r.y + 2;
    const ct = storyFloorTile(r, r.cx, back, 99, (x, y) => !!propAt(x, y) || Math.hypot(x - px, y - py) < 3) || [
      r.cx,
      back,
    ];
    const chest = addProp('chest', ct[0], ct[1]);
    if (chest) {
      chest.main = true;
      fillMainChest(chest, D.treasureRolls || 3);
    }
    r.chest = chest;
    const spawn = (type, x, y) => {
      spawnEnemy(type, x + 0.5, y + 0.5);
      const e = ents[ents.length - 1];
      e.z = 0;
      e.room = i + 1;
    };
    const near = (x, y) => !!propAt(x, y) || Math.hypot(x - px, y - py) < 2.5 || Math.abs(y - ey) < 2;
    if (F.boss !== false) {
      const bt = storyFloorTile(r, r.cx, r.y + 4, 99, near);
      if (bt) spawn(bossType, bt[0], bt[1]);
    }
    const n = ri(lo, hi);
    for (let k = 0; k < n; k++) {
      const t = storyFloorTile(r, ri(r.x + 2, r.x + r.w - 3), ri(r.y + 2, r.y + 7), 6, near);
      if (t) spawn(foe, t[0], t[1]);
    }
  });
  gate = null;
}
/** Wall off every hallway but the one into room k, and bring stray companions along. */
function sealChoiceRooms(k) {
  story.sealed = true;
  story.chosenRoom = k;
  story.seals.forEach((tiles, i) => {
    if (i === k) return;
    for (const [x, y] of tiles) {
      map[y * MW + x] = 7;
      if (rnd() < 0.5) emitFireFx(x + 0.5, y + 0.5, 1);
    }
  });
  // enemies behind the new walls are gone for good
  keepIf(ents, e => e.room === undefined || e.room === k + 1 || e.room === 0);
  const r = story.choiceRooms[k];
  story.mainChest = r.chest;
  story.mainChestOpened = false;
  story.bossRoom = r;
  // anyone the walls cut off joins the player
  const reach = new Uint8Array(MW * MH),
    q = [Math.floor(ctrl.y) * MW + Math.floor(ctrl.x)];
  reach[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h],
      cx = c % MW,
      cy = (c / MW) | 0;
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      const ni = ny * MW + nx;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || reach[ni] || solid(nx, ny)) continue;
      reach[ni] = 1;
      q.push(ni);
    }
  }
  for (const m of party)
    if (m !== ctrl && !reach[Math.floor(m.y) * MW + Math.floor(m.x)]) {
      m.x = ctrl.x + 0.6;
      m.y = ctrl.y + 0.6;
      if (collides(m.x, m.y, m.r)) {
        m.x = ctrl.x;
        m.y = ctrl.y;
      }
      m.vx = m.vy = 0;
    }
  computeVis();
  banner(String((STORY.prompts || {}).sealed || 'The other paths close').toUpperCase(), '#e14b4b');
  sfx('tree_fall');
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
/** F near a pedestal (only while classless): ask before taking it, since it decides the class. */
function storyInteract() {
  const p = ctrl && ctrl.classless ? nearPedestal(ctrl) : null;
  if (!p) return false;
  const P = STORY.prompts || {};
  const cls = CL[p.def.class] ? CL[p.def.class].name : p.def.class;
  const text = String(P.pedestal || 'Take the {item}?')
    .replace('{item}', p.def.label || p.def.id)
    .replace('{class}', cls);
  openChoice(P.pedestalTitle || 'Pedestal', text, () => takePedestal(p));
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
    if (id === 'staff') {
      ctx.strokeStyle = '#7a5530';
      ctx.beginPath();
      ctx.moveTo(cx - 8 * ZS, cy + 22 * ZS);
      ctx.lineTo(cx + 6 * ZS, cy - 18 * ZS);
      ctx.stroke();
      ctx.fillStyle = '#7fe3ff';
      ctx.fillRect(cx + 1 * ZS, cy - 26 * ZS, 10 * ZS, 10 * ZS);
      ctx.fillStyle = '#e9e4d4';
      ctx.fillRect(cx + 9 * ZS, cy + 4 * ZS, 9 * ZS, 14 * ZS);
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
